
const mongoose = require("mongoose");
const Trip = require("../models/Trip");
const Schedule = require("../models/Schedule");
const Bus = require("../models/Bus");
const { getDirectionError } = require("../utils/routeStops");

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

function getDayType(date) {
    const [year, month, day] = date.split("-").map(Number);

    const weekday = new Date(
        Date.UTC(year, month - 1, day)
    ).getUTCDay();

    return weekday === 5 ? "friday" : "regular";
}

function getTravelDate(date) {
    return new Date(`${date}T00:00:00.000Z`);
}

async function generateDailyTrips(req, res, next) {
    try {
        const { travelDate } = req.body;

        if (!validateTravelDate(travelDate)) {
            return res.status(400).json({
                success: false,
                message: "Travel date must be a valid date in YYYY-MM-DD format"
            });
        }

        const dayType = getDayType(travelDate);
        const date = getTravelDate(travelDate);

        const schedules = await Schedule.find({
            isActive: true,
            dayType
        }).populate("route", "routeNumber routeName stops directions");

        if (schedules.length === 0) {
            return res.status(200).json({
                success: true,
                message: "No active schedules found for this date",
                travelDate,
                dayType,
                createdCount: 0,
                skippedCount: 0,
                skippedTrips: [],
                trips: []
            });
        }

        const existingTrips = await Trip.find({
            travelDate: date
        }).select("schedule bus departureTime");

        const existingScheduleIds = new Set(
            existingTrips.map(function (trip) {
                return trip.schedule.toString();
            })
        );

        const occupiedBusTimes = new Map(
            existingTrips.map(function (trip) {
                return [
                    `${trip.bus.toString()}_${trip.departureTime}`,
                    trip.schedule.toString()
                ];
            })
        );

        const createdTrips = [];
        const skippedTrips = [];

        for (const schedule of schedules) {
            const scheduleId = schedule._id.toString();

            if (existingScheduleIds.has(scheduleId)) {
                skippedTrips.push({
                    scheduleId,
                    reason: "Trip already exists"
                });

                continue;
            }

            if (!schedule.bus || !schedule.route) {
                skippedTrips.push({
                    scheduleId,
                    reason: "Schedule has an invalid bus or route"
                });

                continue;
            }

            const directionError = getDirectionError(
                schedule.route,
                schedule.direction
            );

            if (directionError) {
                skippedTrips.push({
                    scheduleId,
                    reason: directionError
                });

                continue;
            }

            const bus = await Bus.findOne({
                _id: schedule.bus,
                isActive: true
            }).select("_id busNumber assignedDriver");

            if (!bus) {
                skippedTrips.push({
                    scheduleId,
                    reason: "Assigned bus is inactive or unavailable"
                });

                continue;
            }

            const departureKey = `${schedule.bus.toString()}_${schedule.departureTime}`;

            if (occupiedBusTimes.has(departureKey)) {
                skippedTrips.push({
                    scheduleId,
                    reason: `Another trip uses the same bus at this departure time: bus ${bus.busNumber} at ${schedule.departureTime}`,
                    conflictingScheduleId: occupiedBusTimes.get(departureKey)
                });

                continue;
            }

            const tripData = {
                schedule: schedule._id,
                route: schedule.route._id,
                bus: schedule.bus,
                travelDate: date,
                direction: schedule.direction,
                departureTime: schedule.departureTime,
                driver: bus.assignedDriver || null,
                routeSnapshot: {
                    routeNumber: schedule.route.routeNumber,
                    routeName: schedule.route.routeName
                }
            };

            try {
                const trip = await Trip.create(tripData);

                createdTrips.push(trip);

                existingScheduleIds.add(scheduleId);
                occupiedBusTimes.set(departureKey, scheduleId);
            } catch (error) {
                if (error.code === 11000) {
                    skippedTrips.push({
                        scheduleId,
                        reason: "A matching trip already exists"
                    });

                    continue;
                }

                throw error;
            }
        }

        return res.status(201).json({
            success: true,
            message: "Daily trip generation completed",
            travelDate,
            dayType,
            createdCount: createdTrips.length,
            skippedCount: skippedTrips.length,
            skippedTrips,
            trips: createdTrips
        });
    } catch (error) {
        return next(error);
    }
}

async function getAllTrips(req, res, next) {
    try {
        const {
            travelDate,
            busId,
            status
        } = req.query;

        const filter = {};

        if (travelDate) {
            if (!validateTravelDate(travelDate)) {
                return res.status(400).json({
                    success: false,
                    message: "Travel date must be a valid date in YYYY-MM-DD format"
                });
            }

            filter.travelDate = getTravelDate(travelDate);
        }

        if (busId) {
            if (!mongoose.isValidObjectId(busId)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid bus ID"
                });
            }

            filter.bus = busId;
        }

        if (status) {
            const allowedStatuses = [
                "scheduled",
                "boarding",
                "in_progress",
                "completed",
                "cancelled"
            ];

            if (!allowedStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid trip status"
                });
            }

            filter.status = status;
        }

        const trips = await Trip.find(filter)
            .populate(
                "bus",
                "busNumber busName totalSeats reservedSeats studentOccupancy"
            )
            .populate(
                "route",
                "routeNumber routeName routeDetails"
            )
            .populate(
                "schedule",
                "departureTime dayType"
            )
            .sort({
                travelDate: -1,
                departureTime: 1
            });

        return res.status(200).json({
            success: true,
            count: trips.length,
            trips
        });
    } catch (error) {
        return next(error);
    }
}

async function updateTripStatus(req, res, next) {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid trip ID"
            });
        }

        const allowedStatuses = [
            "scheduled",
            "boarding",
            "in_progress",
            "completed",
            "cancelled"
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid trip status"
            });
        }

        const trip = await Trip.findById(id);

        if (!trip) {
            return res.status(404).json({
                success: false,
                message: "Trip not found"
            });
        }

        if (
            ["completed", "cancelled"].includes(trip.status)
        ) {
            return res.status(400).json({
                success: false,
                message: "Completed or cancelled trips cannot be changed"
            });
        }

        if (status === "in_progress") {
            if (!["boarding", "scheduled"].includes(trip.status)) {
                return res.status(400).json({
                    success: false,
                    message: "Trip cannot start from its current status"
                });
            }

            trip.startedAt = new Date();
        }

        if (status === "completed") {
            if (trip.status !== "in_progress") {
                return res.status(400).json({
                    success: false,
                    message: "Only an in-progress trip can be completed"
                });
            }

            trip.completedAt = new Date();
        }

        trip.status = status;

        await trip.save();

        return res.status(200).json({
            success: true,
            message: "Trip status updated successfully",
            trip
        });
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    generateDailyTrips,
    getAllTrips,
    updateTripStatus
};
