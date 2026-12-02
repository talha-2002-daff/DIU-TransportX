
const mongoose = require("mongoose");
const FacultyReservation = require("../models/FacultyReservation");
const Schedule = require("../models/Schedule");
const Trip = require("../models/Trip");
const User = require("../models/User");

const BANGLADESH_OFFSET_MINUTES = 6 * 60;

function validateTravelDate(date) {
    if (
        typeof date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)
    ) {
        return false;
    }

    const parsedDate = new Date(`${date}T00:00:00.000Z`);

    return (
        !Number.isNaN(parsedDate.getTime()) &&
        parsedDate.toISOString().slice(0, 10) === date
    );
}

function getBangladeshToday() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Dhaka",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const year = parts.find(function (part) {
        return part.type === "year";
    }).value;

    const month = parts.find(function (part) {
        return part.type === "month";
    }).value;

    const day = parts.find(function (part) {
        return part.type === "day";
    }).value;

    return `${year}-${month}-${day}`;
}

function getBangladeshDepartureDate(travelDate, departureTime) {
    const [year, month, day] = travelDate.split("-").map(Number);
    const [hours, minutes] = departureTime.split(":").map(Number);

    const departureUtc = Date.UTC(
        year,
        month - 1,
        day,
        hours,
        minutes
    );

    return new Date(
        departureUtc -
        BANGLADESH_OFFSET_MINUTES * 60 * 1000
    );
}

async function checkFacultyAccount(facultyId) {
    const faculty = await User.findOne({
        _id: facultyId,
        role: "faculty",
        isActive: true
    });

    if (!faculty) {
        return {
            eligible: false,
            message: "Active faculty account not found"
        };
    }

    return {
        eligible: true,
        faculty
    };
}

async function getEligibleSchedule(scheduleId) {
    if (!mongoose.isValidObjectId(scheduleId)) {
        return {
            valid: false,
            statusCode: 400,
            message: "Invalid schedule ID"
        };
    }

    const schedule = await Schedule.findOne({
        _id: scheduleId,
        isActive: true,
        facultyEligible: true
    }).populate(
        "bus",
        "busNumber busName totalSeats reservedSeats isActive"
    );

    if (!schedule) {
        return {
            valid: false,
            statusCode: 404,
            message: "Active faculty-eligible schedule not found"
        };
    }

    if (!schedule.bus || !schedule.bus.isActive) {
        return {
            valid: false,
            statusCode: 404,
            message: "The physical bus assigned to this schedule is unavailable"
        };
    }

    return {
        valid: true,
        schedule
    };
}

async function createReservation(req, res, next) {
    try {
        if (req.user.role !== "faculty") {
            return res.status(403).json({
                success: false,
                message: "Faculty access is required"
            });
        }

        const {
            scheduleId,
            travelDate,
            seatNumber
        } = req.body;

        if (!scheduleId || !travelDate || seatNumber === undefined) {
            return res.status(400).json({
                success: false,
                message: "Schedule, travel date and seat number are required"
            });
        }

        if (!validateTravelDate(travelDate)) {
            return res.status(400).json({
                success: false,
                message: "Travel date must be a valid date in YYYY-MM-DD format"
            });
        }

        if (
            !Number.isInteger(seatNumber) ||
            seatNumber < 1 ||
            seatNumber > 6
        ) {
            return res.status(400).json({
                success: false,
                message: "Seat number must be between 1 and 6"
            });
        }

        const today = getBangladeshToday();

        if (travelDate < today) {
            return res.status(400).json({
                success: false,
                message: "Reservations cannot be made for a past date"
            });
        }

        const facultyAccount = await checkFacultyAccount(req.user.id);

        if (!facultyAccount.eligible) {
            return res.status(403).json({
                success: false,
                message: facultyAccount.message
            });
        }

        const scheduleResult = await getEligibleSchedule(scheduleId);

        if (!scheduleResult.valid) {
            return res.status(scheduleResult.statusCode).json({
                success: false,
                message: scheduleResult.message
            });
        }

        const schedule = scheduleResult.schedule;

        const departureDate = getBangladeshDepartureDate(
            travelDate,
            schedule.departureTime
        );

        if (departureDate <= new Date()) {
            return res.status(400).json({
                success: false,
                message: "Reservations cannot be made after the scheduled departure time"
            });
        }

        const trip = await Trip.findOne({
            schedule: schedule._id,
            travelDate: new Date(`${travelDate}T00:00:00.000Z`)
        });

        if (!trip) {
            return res.status(409).json({
                success: false,
                message: "A trip has not been generated for this schedule and date yet. Please contact the Transport Admin."
            });
        }

        if (["completed", "cancelled"].includes(trip.status)) {
            return res.status(400).json({
                success: false,
                message: "Reservations are not available for this trip"
            });
        }

        const reservation = await FacultyReservation.create({
            faculty: req.user.id,
            schedule: schedule._id,
            trip: trip._id,
            travelDate: new Date(`${travelDate}T00:00:00.000Z`),
            direction: schedule.direction,
            departureTime: trip.departureTime,
            seatNumber
        });

        await reservation.populate([
            {
                path: "faculty",
                select: "name email"
            },
            {
                path: "schedule",
                populate: [
                    {
                        path: "route",
                        select: "routeNumber routeName"
                    },
                    {
                        path: "bus",
                        select: "busNumber busName"
                    }
                ]
            },
            {
                path: "trip"
            }
        ]);

        return res.status(201).json({
            success: true,
            message: "Faculty seat reserved successfully",
            reservation
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "This seat is already reserved, or you already have an active reservation for this trip"
            });
        }

        return next(error);
    }
}

async function getMyReservations(req, res, next) {
    try {
        if (req.user.role !== "faculty") {
            return res.status(403).json({
                success: false,
                message: "Faculty access is required"
            });
        }

        const reservations = await FacultyReservation.find({
            faculty: req.user.id
        })
            .populate({
                path: "schedule",
                populate: [
                    {
                        path: "route",
                        select: "routeNumber routeName routeDetails"
                    },
                    {
                        path: "bus",
                        select: "busNumber busName"
                    }
                ]
            })
            .populate("trip")
            .sort({
                travelDate: -1,
                createdAt: -1
            });

        return res.status(200).json({
            success: true,
            count: reservations.length,
            reservations
        });
    } catch (error) {
        return next(error);
    }
}

async function getAvailableSeats(req, res, next) {
    try {
        if (req.user.role !== "faculty") {
            return res.status(403).json({
                success: false,
                message: "Faculty access is required"
            });
        }

        const { scheduleId, date } = req.params;

        if (!validateTravelDate(date)) {
            return res.status(400).json({
                success: false,
                message: "Travel date must be a valid date in YYYY-MM-DD format"
            });
        }

        const facultyAccount = await checkFacultyAccount(req.user.id);

        if (!facultyAccount.eligible) {
            return res.status(403).json({
                success: false,
                message: facultyAccount.message
            });
        }

        const scheduleResult = await getEligibleSchedule(scheduleId);

        if (!scheduleResult.valid) {
            return res.status(scheduleResult.statusCode).json({
                success: false,
                message: scheduleResult.message
            });
        }

        const reservations = await FacultyReservation.find({
            schedule: scheduleId,
            travelDate: new Date(`${date}T00:00:00.000Z`),
            direction: scheduleResult.schedule.direction,
            status: "active"
        }).select("seatNumber");

        const bookedSeats = reservations.map(function (reservation) {
            return reservation.seatNumber;
        });

        const availableSeats = [1, 2, 3, 4, 5, 6].filter(
            function (seatNumber) {
                return !bookedSeats.includes(seatNumber);
            }
        );

        return res.status(200).json({
            success: true,
            scheduleId,
            travelDate: date,
            direction: scheduleResult.schedule.direction,
            bookedSeats,
            availableSeats
        });
    } catch (error) {
        return next(error);
    }
}

async function cancelReservation(req, res, next) {
    try {
        if (req.user.role !== "faculty") {
            return res.status(403).json({
                success: false,
                message: "Faculty access is required"
            });
        }

        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid reservation ID"
            });
        }

        const reservation = await FacultyReservation.findOne({
            _id: id,
            faculty: req.user.id,
            status: "active"
        });

        if (!reservation) {
            return res.status(404).json({
                success: false,
                message: "Active reservation not found"
            });
        }

        const travelDate = reservation.travelDate
            .toISOString()
            .slice(0, 10);

        const departureDate = getBangladeshDepartureDate(
            travelDate,
            reservation.departureTime
        );

        const cancellationDeadline = new Date(
            departureDate.getTime() - 10 * 60 * 1000
        );

        if (new Date() >= cancellationDeadline) {
            return res.status(400).json({
                success: false,
                message: "Reservations can only be cancelled at least 10 minutes before departure"
            });
        }

        reservation.status = "cancelled";
        reservation.cancelledAt = new Date();

        await reservation.save();

        return res.status(200).json({
            success: true,
            message: "Faculty reservation cancelled successfully",
            reservation
        });
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    createReservation,
    getMyReservations,
    getAvailableSeats,
    cancelReservation
};
