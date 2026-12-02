
const mongoose = require("mongoose");
const QRCode = require("qrcode");
const Bus = require("../models/Bus");
const Destination = require("../models/Destination");
const User = require("../models/User");
const Boarding = require("../models/Boarding");
const Trip = require("../models/Trip");

function getBangladeshDate() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Dhaka",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const values = {};

    for (const part of parts) {
        values[part.type] = part.value;
    }

    return `${values.year}-${values.month}-${values.day}`;
}

function getTravelDate(date) {
    return new Date(`${date}T00:00:00.000Z`);
}

async function createBus(req, res, next) {
    try {
        const {
            busNumber,
            busName,
            destination,
            pickupPoints,
            departureTime,
            totalSeats,
            currentLocation
        } = req.body;

        if (
            typeof busNumber !== "string" ||
            !busNumber.trim() ||
            typeof busName !== "string" ||
            !busName.trim() ||
            typeof destination !== "string" ||
            !mongoose.isValidObjectId(destination) ||
            typeof departureTime !== "string" ||
            !departureTime.trim() ||
            !Number.isInteger(totalSeats) ||
            totalSeats < 7
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide valid bus details"
            });
        }

        if (
            pickupPoints !== undefined &&
            (!Array.isArray(pickupPoints) ||
                !pickupPoints.every(function (point) {
                    return typeof point === "string" && point.trim();
                }))
        ) {
            return res.status(400).json({
                success: false,
                message: "Pickup points must be an array of non-empty strings"
            });
        }

        const selectedDestination = await Destination.findOne({
            _id: destination,
            isActive: true
        });

        if (!selectedDestination) {
            return res.status(404).json({
                success: false,
                message: "Selected destination was not found or is inactive"
            });
        }

        const bus = await Bus.create({
            busNumber: busNumber.trim(),
            busName: busName.trim(),
            destination: selectedDestination._id,
            pickupPoints: (pickupPoints || []).map(function (point) {
                return point.trim();
            }),
            departureTime: departureTime.trim(),
            totalSeats,
            currentLocation:
                typeof currentLocation === "string" && currentLocation.trim()
                    ? currentLocation.trim()
                    : "Location not updated"
        });

        await bus.populate("destination", "name");

        return res.status(201).json({
            success: true,
            message: "Bus created successfully",
            bus
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "A bus with this bus number already exists"
            });
        }

        if (error.name === "ValidationError") {
            return res.status(400).json({
                success: false,
                message: "Bus validation failed",
                errors: Object.values(error.errors).map(function (item) {
                    return item.message;
                })
            });
        }

        return next(error);
    }
}

async function getAllBuses(req, res, next) {
    try {
        const buses = await Bus.find({ isActive: true })
            .populate("assignedDriver", "name email")
            .populate("destination", "name")
            .sort({ busNumber: 1 });

        return res.status(200).json({
            success: true,
            count: buses.length,
            buses
        });
    } catch (error) {
        return next(error);
    }
}

async function getBusById(req, res, next) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid bus ID"
            });
        }

        const bus = await Bus.findOne({
            _id: req.params.id,
            isActive: true
        })
            .populate("assignedDriver", "name email")
            .populate("destination", "name");

        if (!bus) {
            return res.status(404).json({
                success: false,
                message: "Bus not found"
            });
        }

        return res.status(200).json({
            success: true,
            bus
        });
    } catch (error) {
        return next(error);
    }
}

async function getBusQrCode(req, res, next) {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid bus ID"
            });
        }

        const bus = await Bus.findOne({
            _id: id,
            isActive: true
        }).select("+qrToken");

        if (!bus) {
            return res.status(404).json({
                success: false,
                message: "Active bus not found"
            });
        }

        if (!bus.qrToken) {
            return res.status(404).json({
                success: false,
                message: "QR token not found for this bus"
            });
        }

        const qrCodeImage = await QRCode.toDataURL(bus.qrToken);

        return res.status(200).json({
            success: true,
            message: "Bus QR code generated successfully",
            busNumber: bus.busNumber,
            qrCode: qrCodeImage
        });
    } catch (error) {
        return next(error);
    }
}

async function verifyBusQrToken(req, res, next) {
    try {
        const { token } = req.body;

        if (
            typeof token !== "string" ||
            !/^[a-f0-9]{64}$/i.test(token.trim())
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid QR code"
            });
        }

        const bus = await Bus.findOne({
            qrToken: token.trim(),
            isActive: true
        })
            .select("_id busNumber busName destination totalSeats reservedSeats")
            .populate("destination", "name");

        if (!bus) {
            return res.status(404).json({
                success: false,
                message: "Invalid QR code or inactive bus"
            });
        }

        const student = await User.findById(req.user.id)
            .select("name studentId transportEligibility");

        if (!student) {
            return res.status(404).json({
                success: false,
                message: "Student account not found"
            });
        }

        const eligibility = student.transportEligibility;

        if (!eligibility || !eligibility.isEligible) {
            return res.status(403).json({
                success: false,
                message: "Your transport registration has not been approved by the admin"
            });
        }

        if (
            eligibility.validUntil &&
            new Date(eligibility.validUntil).getTime() < Date.now()
        ) {
            return res.status(403).json({
                success: false,
                message: "Your transport eligibility has expired. Please contact the transport admin"
            });
        }

        const travelDate = getTravelDate(getBangladeshDate());

        const boardingTrips = await Trip.find({
            bus: bus._id,
            travelDate,
            status: "boarding"
        }).select("_id schedule route direction departureTime status");

        if (boardingTrips.length === 0) {
            return res.status(409).json({
                success: false,
                message: "Boarding is not currently open for this bus"
            });
        }

        if (boardingTrips.length > 1) {
            return res.status(409).json({
                success: false,
                message: "Multiple boarding trips are active for this bus. Please contact the driver"
            });
        }

        const trip = boardingTrips[0];

        const existingBoarding = await Boarding.findOne({
            trip: trip._id,
            passenger: student._id
        }).select("_id");

        if (existingBoarding) {
            return res.status(409).json({
                success: false,
                message: "You have already boarded this trip"
            });
        }

        const studentOccupancy = await Boarding.countDocuments({
            trip: trip._id,
            passengerType: "student"
        });

        const facultyOccupancy = await Boarding.countDocuments({
            trip: trip._id,
            passengerType: "faculty"
        });

        const studentCapacity = Math.max(
            0,
            bus.totalSeats - bus.reservedSeats
        );

        if (studentOccupancy >= studentCapacity) {
            return res.status(409).json({
                success: false,
                message: "No student seats are available on this trip"
            });
        }

        const boarding = await Boarding.create({
            trip: trip._id,
            passenger: student._id,
            passengerType: "student",
            bus: bus._id
        });

        const updatedStudentOccupancy = studentOccupancy + 1;

        return res.status(200).json({
            success: true,
            message: "Boarding verified successfully",
            bus: {
                id: bus._id,
                busNumber: bus.busNumber,
                busName: bus.busName,
                destination: bus.destination
            },
            trip: {
                id: trip._id,
                travelDate: trip.travelDate,
                direction: trip.direction,
                departureTime: trip.departureTime,
                status: trip.status
            },
            boarding: {
                id: boarding._id,
                studentName: student.name,
                passengerType: "student",
                boardedAt: boarding.boardedAt
            },
            occupancy: {
                totalSeats: bus.totalSeats,
                reservedFacultySeats: bus.reservedSeats,
                studentCapacity,
                studentOccupancy: updatedStudentOccupancy,
                facultyOccupancy,
                totalOccupancy: updatedStudentOccupancy + facultyOccupancy,
                availableStudentSeats: Math.max(
                    0,
                    studentCapacity - updatedStudentOccupancy
                )
            },
            eligibility: {
                isEligible: eligibility.isEligible,
                semester: eligibility.semester,
                validUntil: eligibility.validUntil
            }
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "You have already boarded this trip"
            });
        }

        return next(error);
    }
}

async function updateBus(req, res, next) {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid bus ID"
            });
        }

        const allowedFields = [
            "busNumber",
            "busName",
            "destination",
            "pickupPoints",
            "departureTime",
            "totalSeats"
        ];

        const updates = {};

        for (const field of allowedFields) {
            if (Object.prototype.hasOwnProperty.call(req.body, field)) {
                updates[field] = req.body[field];
            }
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: "Please provide at least one valid field to update"
            });
        }

        if (
            updates.busNumber !== undefined &&
            (typeof updates.busNumber !== "string" ||
                !updates.busNumber.trim())
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid bus number"
            });
        }

        if (
            updates.busName !== undefined &&
            (typeof updates.busName !== "string" ||
                !updates.busName.trim())
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid bus name"
            });
        }

        if (updates.destination !== undefined) {
            if (
                typeof updates.destination !== "string" ||
                !mongoose.isValidObjectId(updates.destination)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Please select a valid destination"
                });
            }

            const selectedDestination = await Destination.findOne({
                _id: updates.destination,
                isActive: true
            });

            if (!selectedDestination) {
                return res.status(404).json({
                    success: false,
                    message: "Selected destination was not found or is inactive"
                });
            }

            updates.destination = selectedDestination._id;
        }

        if (
            updates.departureTime !== undefined &&
            (typeof updates.departureTime !== "string" ||
                !updates.departureTime.trim())
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid departure time"
            });
        }

        if (
            updates.pickupPoints !== undefined &&
            (!Array.isArray(updates.pickupPoints) ||
                !updates.pickupPoints.every(function (point) {
                    return typeof point === "string" && point.trim();
                }))
        ) {
            return res.status(400).json({
                success: false,
                message: "Pickup points must be an array of non-empty strings"
            });
        }

        if (
            updates.totalSeats !== undefined &&
            (!Number.isInteger(updates.totalSeats) ||
                updates.totalSeats < 7)
        ) {
            return res.status(400).json({
                success: false,
                message: "Total seats must be a whole number of at least 7"
            });
        }

        for (const field of Object.keys(updates)) {
            if (typeof updates[field] === "string") {
                updates[field] = updates[field].trim();
            }
        }

        if (updates.pickupPoints !== undefined) {
            updates.pickupPoints = updates.pickupPoints.map(
                function (point) {
                    return point.trim();
                }
            );
        }

        const bus = await Bus.findOne({
            _id: id,
            isActive: true
        });

        if (!bus) {
            return res.status(404).json({
                success: false,
                message: "Bus not found"
            });
        }

        if (
            updates.totalSeats !== undefined &&
            updates.totalSeats - bus.reservedSeats < bus.studentOccupancy
        ) {
            return res.status(400).json({
                success: false,
                message: "Total seats cannot be lower than current occupancy plus reserved seats"
            });
        }

        Object.assign(bus, updates);

        await bus.save();

        await bus.populate("assignedDriver", "name email");
        await bus.populate("destination", "name");

        return res.status(200).json({
            success: true,
            message: "Bus information updated successfully",
            bus
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "A bus with this bus number already exists"
            });
        }

        if (error.name === "ValidationError") {
            return res.status(400).json({
                success: false,
                message: "Bus validation failed",
                errors: Object.values(error.errors).map(function (item) {
                    return item.message;
                })
            });
        }

        return next(error);
    }
}

async function deactivateBus(req, res, next) {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid bus ID"
            });
        }

        const bus = await Bus.findOne({
            _id: id,
            isActive: true
        });

        if (!bus) {
            return res.status(404).json({
                success: false,
                message: "Active bus not found"
            });
        }

        bus.isActive = false;

        await bus.save();

        return res.status(200).json({
            success: true,
            message: "Bus deactivated successfully",
            bus
        });
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    createBus,
    getAllBuses,
    getBusById,
    getBusQrCode,
    verifyBusQrToken,
    updateBus,
    deactivateBus
};
