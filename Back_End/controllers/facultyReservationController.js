
const mongoose = require("mongoose");
const FacultyReservation = require("../models/FacultyReservation");
const Schedule = require("../models/Schedule");
const Trip = require("../models/Trip");
const User = require("../models/User");
const { classifyLocation } = require("../utils/locationFreshness");
require("../models/Bus");
require("../models/Route");
require("../models/Destination");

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
                select: "route bus direction departureTime",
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

const FACULTY_TRIP_STATUSES = ["scheduled", "boarding", "in_progress", "completed"];
const FACULTY_LIVE_TRIP_STATUSES = ["boarding", "in_progress"];

function isValidCoordinate(value, limit) {
    return typeof value === "number" &&
        Number.isFinite(value) &&
        Math.abs(value) <= limit;
}

function getFacultyTripDestination(trip, bus) {
    if (trip.direction === "to_diu") {
        return { id: null, name: "DIU", source: "direction" };
    }

    if (trip.direction === "from_diu" && bus.destination?.name) {
        return {
            id: bus.destination._id,
            name: bus.destination.name,
            source: "bus"
        };
    }

    return null;
}

// The shared position of a boarding or in-progress trip, before its age is checked.
function getFacultySharedPosition(trip, bus) {
    const location = bus.mapLocation;

    if (
        !FACULTY_LIVE_TRIP_STATUSES.includes(trip.status) ||
        !location ||
        location.isLocationSharing !== true ||
        !isValidCoordinate(location.latitude, 90) ||
        !isValidCoordinate(location.longitude, 180)
    ) {
        return null;
    }

    return {
        latitude: location.latitude,
        longitude: location.longitude,
        status: location.status ?? null,
        direction: location.direction ?? null,
        updatedAt: location.updatedAt ?? null
    };
}

async function getFacultyTodayTrips(req, res, next) {
    try {
        const travelDate = getBangladeshToday();
        const travelDay = new Date(`${travelDate}T00:00:00.000Z`);

        const trips = await Trip.find({
            travelDate: travelDay,
            status: { $in: FACULTY_TRIP_STATUSES }
        })
            .select("schedule route bus travelDate direction departureTime status startedAt completedAt")
            .populate("schedule", "dayType isActive facultyEligible")
            .populate("route", "routeNumber routeName routeDetails")
            .populate({
                path: "bus",
                select: "busNumber busName totalSeats reservedSeats destination mapLocation isActive",
                populate: {
                    path: "destination",
                    select: "name"
                }
            })
            .sort({ departureTime: 1, _id: 1 })
            .lean();

        const visibleTrips = trips.filter(function (trip) {
            return trip.schedule?._id &&
                trip.schedule.isActive === true &&
                trip.schedule.facultyEligible === true &&
                trip.bus?._id &&
                trip.bus.isActive === true;
        });

        const reservations = visibleTrips.length === 0
            ? []
            : await FacultyReservation.find({
                faculty: req.user.id,
                travelDate: travelDay,
                status: "active",
                $or: [
                    {
                        trip: {
                            $in: visibleTrips.map(function (trip) {
                                return trip._id;
                            })
                        }
                    },
                    {
                        schedule: {
                            $in: visibleTrips.map(function (trip) {
                                return trip.schedule._id;
                            })
                        }
                    }
                ]
            })
                .select("schedule trip direction seatNumber status createdAt")
                .lean();

        const reservationsByTrip = new Map();
        const reservationsBySchedule = new Map();

        for (const reservation of reservations) {
            if (reservation.trip) {
                reservationsByTrip.set(String(reservation.trip), reservation);
            } else {
                reservationsBySchedule.set(
                    `${reservation.schedule}|${reservation.direction}`,
                    reservation
                );
            }
        }

        // Read after the queries so a position saved meanwhile is not "in the future".
        const now = Date.now();

        const facultyTrips = visibleTrips.map(function (trip) {
            const bus = trip.bus;
            const route = trip.route && trip.route._id ? trip.route : null;
            const reservation =
                reservationsByTrip.get(String(trip._id)) ||
                reservationsBySchedule.get(`${trip.schedule._id}|${trip.direction}`) ||
                null;
            const reservedSeats = bus.reservedSeats ?? 6;
            const { liveLocation, lastKnownLocation } = classifyLocation(
                getFacultySharedPosition(trip, bus),
                now
            );

            return {
                id: trip._id,
                travelDate,
                status: trip.status,
                direction: trip.direction,
                departureTime: trip.departureTime,
                startedAt: trip.startedAt || null,
                completedAt: trip.completedAt || null,
                schedule: {
                    id: trip.schedule._id,
                    dayType: trip.schedule.dayType || null
                },
                route: route
                    ? {
                        id: route._id,
                        routeNumber: route.routeNumber,
                        routeName: route.routeName,
                        routeDetails: route.routeDetails || []
                    }
                    : null,
                bus: {
                    id: bus._id,
                    busNumber: bus.busNumber,
                    busName: bus.busName,
                    totalSeats: bus.totalSeats,
                    reservedSeats
                },
                destination: getFacultyTripDestination(trip, bus),
                liveLocation,
                lastKnownLocation,
                myReservation: reservation
                    ? {
                        id: reservation._id,
                        seatNumber: reservation.seatNumber,
                        status: reservation.status,
                        reservedAt: reservation.createdAt || null
                    }
                    : null
            };
        });

        return res.status(200).json({
            success: true,
            message: "Today's faculty trips retrieved successfully",
            travelDate,
            count: facultyTrips.length,
            trips: facultyTrips
        });
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    createReservation,
    getMyReservations,
    getAvailableSeats,
    cancelReservation,
    getFacultyTodayTrips
};
