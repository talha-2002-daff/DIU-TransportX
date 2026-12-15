
const mongoose = require("mongoose");
const Bus = require("../models/Bus");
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

async function assignDriver(req, res, next) {
    try {
        const busId = req.params.id;
        const driverId = req.body.driverId;

        if (!mongoose.Types.ObjectId.isValid(busId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid bus ID."
            });
        }

        if (!driverId || !mongoose.Types.ObjectId.isValid(driverId)) {
            return res.status(400).json({
                success: false,
                message: "A valid driver ID is required."
            });
        }

        const bus = await Bus.findOne({
            _id: busId,
            isActive: true
        });

        if (!bus) {
            return res.status(404).json({
                success: false,
                message: "Active bus not found."
            });
        }

        const driver = await User.findOne({
            _id: driverId,
            role: "driver",
            isActive: true
        });

        if (!driver) {
            return res.status(404).json({
                success: false,
                message: "Active driver not found."
            });
        }

        const otherBus = await Bus.findOne({
            _id: { $ne: bus._id },
            assignedDriver: driver._id,
            isActive: true
        }).select("busNumber");

        if (otherBus) {
            return res.status(409).json({
                success: false,
                message: `This driver is already assigned to active bus ${otherBus.busNumber}. A driver can be assigned to only one active bus.`
            });
        }

        bus.assignedDriver = driver._id;
        await bus.save();

        return res.status(200).json({
            success: true,
            message: "Driver assigned successfully.",
            bus
        });
    } catch (error) {
        return next(error);
    }
}

async function updateBusLocation(req, res, next) {
    try {
        const busId = req.params.id;
        const mapLocation = req.body.mapLocation;

        if (!mongoose.Types.ObjectId.isValid(busId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid bus ID."
            });
        }

        if (!mapLocation || typeof mapLocation !== "object") {
            return res.status(400).json({
                success: false,
                message: "Location information is required."
            });
        }

        if (typeof mapLocation.isLocationSharing !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "Location sharing status is required."
            });
        }

        const bus = await Bus.findOne({
            _id: busId,
            isActive: true,
            assignedDriver: req.user.id
        }).populate("destination", "name");

        if (!bus) {
            return res.status(404).json({
                success: false,
                message: "No active bus assigned to your driver account was found."
            });
        }

        if (!bus.mapLocation) {
            bus.mapLocation = {};
        }

        if (!mapLocation.isLocationSharing) {
            bus.mapLocation.status = "offline";
            bus.mapLocation.direction = null;
            bus.mapLocation.isLocationSharing = false;
            bus.mapLocation.updatedAt = new Date();
            bus.currentLocation = "Location sharing stopped";

            await bus.save();

            return res.status(200).json({
                success: true,
                message: "Bus location sharing stopped.",
                bus
            });
        }

        const latitude = Number(mapLocation.latitude);
        const longitude = Number(mapLocation.longitude);
        const status = mapLocation.status;
        const direction = mapLocation.direction;

        if (
            mapLocation.latitude === undefined ||
            mapLocation.latitude === null ||
            mapLocation.longitude === undefined ||
            mapLocation.longitude === null ||
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            latitude < -90 ||
            latitude > 90 ||
            longitude < -180 ||
            longitude > 180
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid GPS coordinates are required."
            });
        }

        if (!["parked", "on_route"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Status must be parked or on_route."
            });
        }

        if (
            status === "on_route" &&
            !["to_diu", "from_diu"].includes(direction)
        ) {
            return res.status(400).json({
                success: false,
                message: "Select a valid route direction."
            });
        }

        if (
            status === "parked" &&
            direction !== null &&
            direction !== undefined &&
            !["to_diu", "from_diu"].includes(direction)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid route direction."
            });
        }

        bus.mapLocation.latitude = latitude;
        bus.mapLocation.longitude = longitude;
        bus.mapLocation.status = status;
        bus.mapLocation.direction = direction || null;
        bus.mapLocation.isLocationSharing = true;
        bus.mapLocation.bayId = null;
        bus.mapLocation.x = null;
        bus.mapLocation.y = null;

        if (status === "parked") {
            bus.mapLocation.label = "Bus parked at current GPS location";
        } else if (direction === "to_diu") {
            bus.mapLocation.label = "Bus travelling towards DIU";
        } else {
            bus.mapLocation.label = "Bus travelling from DIU";
        }

        bus.mapLocation.updatedAt = new Date();
        bus.currentLocation = bus.mapLocation.label;

        await bus.save();

        return res.status(200).json({
            success: true,
            message: "Bus GPS location updated successfully.",
            bus
        });
    } catch (error) {
        return next(error);
    }
}

async function getAssignedBus(req, res, next) {
    try {
        const bus = await Bus.findOne({
            assignedDriver: req.user.id,
            isActive: true
        }).populate("destination", "name");

        if (!bus) {
            return res.status(404).json({
                success: false,
                message: "No active bus is assigned to your account."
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

async function getDriverTrips(req, res, next) {
    try {
        const bus = await Bus.findOne({
            assignedDriver: req.user.id,
            isActive: true
        }).select("_id busNumber busName totalSeats reservedSeats");

        if (!bus) {
            return res.status(404).json({
                success: false,
                message: "No active bus is assigned to your account."
            });
        }

        const travelDate = req.query.travelDate || getBangladeshDate();

        if (
            typeof travelDate !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(travelDate) ||
            Number.isNaN(Date.parse(`${travelDate}T00:00:00.000Z`)) ||
            new Date(`${travelDate}T00:00:00.000Z`).toISOString().slice(0, 10) !== travelDate
        ) {
            return res.status(400).json({
                success: false,
                message: "Travel date must be a valid date in YYYY-MM-DD format."
            });
        }

        const trips = await Trip.find({
            bus: bus._id,
            travelDate: getTravelDate(travelDate)
        })
            .populate("route", "routeNumber routeName routeDetails")
            .populate("schedule", "dayType")
            .sort({ departureTime: 1 });

        const tripsWithOccupancy = await Promise.all(
            trips.map(async function (trip) {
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

                return {
                    ...trip.toObject(),
                    occupancy: {
                        totalSeats: bus.totalSeats,
                        reservedFacultySeats: bus.reservedSeats,
                        studentCapacity,
                        studentOccupancy,
                        facultyOccupancy,
                        totalOccupancy: studentOccupancy + facultyOccupancy,
                        availableStudentSeats: Math.max(
                            0,
                            studentCapacity - studentOccupancy
                        )
                    }
                };
            })
        );

        return res.status(200).json({
            success: true,
            bus,
            travelDate,
            count: tripsWithOccupancy.length,
            trips: tripsWithOccupancy
        });
    } catch (error) {
        return next(error);
    }
}

async function updateDriverTripStatus(req, res, next) {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid trip ID."
            });
        }

        const allowedTransitions = {
            scheduled: ["boarding"],
            boarding: ["in_progress"],
            in_progress: ["completed"]
        };

        if (
            typeof status !== "string" ||
            !["boarding", "in_progress", "completed"].includes(status)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid trip status."
            });
        }

        const bus = await Bus.findOne({
            assignedDriver: req.user.id,
            isActive: true
        }).select("_id");

        if (!bus) {
            return res.status(404).json({
                success: false,
                message: "No active bus is assigned to your account."
            });
        }

        const trip = await Trip.findOne({
            _id: id,
            bus: bus._id
        });

        if (!trip) {
            return res.status(404).json({
                success: false,
                message: "Trip not found for your assigned bus."
            });
        }

        const allowedNextStatuses = allowedTransitions[trip.status] || [];

        if (!allowedNextStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: `Trip cannot change from ${trip.status} to ${status}.`
            });
        }

        if (status === "in_progress") {
            trip.startedAt = new Date();
        }

        if (status === "completed") {
            trip.completedAt = new Date();
        }

        trip.status = status;

        await trip.save();

        return res.status(200).json({
            success: true,
            message: "Trip status updated successfully.",
            trip
        });
    } catch (error) {
        return next(error);
    }
}

async function getDriverBoardings(req, res, next) {
    try {
        const { tripId } = req.query;

        if (!tripId || !mongoose.isValidObjectId(tripId)) {
            return res.status(400).json({
                success: false,
                message: "A valid trip ID is required."
            });
        }

        const bus = await Bus.findOne({
            assignedDriver: req.user.id,
            isActive: true
        }).select("_id busNumber busName totalSeats reservedSeats");

        if (!bus) {
            return res.status(404).json({
                success: false,
                message: "No active bus is assigned to your account."
            });
        }

        const trip = await Trip.findOne({
            _id: tripId,
            bus: bus._id
        }).populate("route", "routeNumber routeName");

        if (!trip) {
            return res.status(404).json({
                success: false,
                message: "Trip not found for your assigned bus."
            });
        }

        const boardings = await Boarding.find({
            trip: trip._id
        })
            .populate("passenger", "name studentId email")
            .sort({ boardedAt: 1 });

        const studentOccupancy = boardings.filter(function (boarding) {
            return boarding.passengerType === "student";
        }).length;

        const facultyOccupancy = boardings.filter(function (boarding) {
            return boarding.passengerType === "faculty";
        }).length;

        const studentCapacity = Math.max(
            0,
            bus.totalSeats - bus.reservedSeats
        );

        return res.status(200).json({
            success: true,
            bus,
            trip,
            occupancy: {
                totalSeats: bus.totalSeats,
                reservedFacultySeats: bus.reservedSeats,
                studentCapacity,
                studentOccupancy,
                facultyOccupancy,
                totalOccupancy: studentOccupancy + facultyOccupancy,
                availableStudentSeats: Math.max(
                    0,
                    studentCapacity - studentOccupancy
                )
            },
            count: boardings.length,
            boardings: boardings.map(function (boarding) {
                return {
                    id: boarding._id,
                    passengerName: boarding.passenger
                        ? boarding.passenger.name
                        : "Passenger account unavailable",
                    studentId: boarding.passenger
                        ? boarding.passenger.studentId || null
                        : null,
                    passengerType: boarding.passengerType,
                    boardedAt: boarding.boardedAt
                };
            })
        });
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    assignDriver,
    updateBusLocation,
    getAssignedBus,
    getDriverTrips,
    updateDriverTripStatus,
    getDriverBoardings
};
