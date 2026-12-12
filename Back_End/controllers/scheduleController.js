
const mongoose = require("mongoose");
const Schedule = require("../models/Schedule");
const Route = require("../models/Route");
const Bus = require("../models/Bus");
const FacultyReservation = require("../models/FacultyReservation");
const { getDirectionError } = require("../utils/routeStops");

function validateScheduleData(data) {
    const {
        route,
        bus,
        direction,
        departureTime,
        dayType,
        facultyEligible
    } = data;

    if (route !== undefined && !mongoose.isValidObjectId(route)) {
        return "Invalid route ID";
    }

    if (bus !== undefined && !mongoose.isValidObjectId(bus)) {
        return "Invalid bus ID";
    }

    if (
        direction !== undefined &&
        !["to_diu", "from_diu"].includes(direction)
    ) {
        return "Invalid direction";
    }

    if (
        departureTime !== undefined &&
        (
            typeof departureTime !== "string" ||
            !/^([01]\d|2[0-3]):[0-5]\d$/.test(departureTime)
        )
    ) {
        return "Departure time must use HH:mm format";
    }

    if (
        dayType !== undefined &&
        !["regular", "friday"].includes(dayType)
    ) {
        return "Invalid day type";
    }

    if (
        facultyEligible !== undefined &&
        typeof facultyEligible !== "boolean"
    ) {
        return "Faculty eligibility must be true or false";
    }

    return null;
}

async function validateRouteAndBus(routeId, busId) {
    const [route, bus] = await Promise.all([
        Route.findOne({
            _id: routeId,
            isActive: true
        }),
        Bus.findOne({
            _id: busId,
            isActive: true
        })
    ]);

    if (!route) {
        return {
            valid: false,
            message: "Active route not found"
        };
    }

    if (!bus) {
        return {
            valid: false,
            message: "Active physical bus not found"
        };
    }

    return {
        valid: true,
        route,
        bus
    };
}

async function getScheduleConflictError(
    bus,
    departureTime,
    dayType,
    currentScheduleId
) {
    const filter = {
        bus: bus._id,
        departureTime,
        dayType,
        isActive: true
    };

    if (currentScheduleId) {
        filter._id = {
            $ne: currentScheduleId
        };
    }

    const conflict = await Schedule.findOne(filter)
        .populate("route", "routeNumber routeName");

    if (!conflict) {
        return null;
    }

    const dayLabel = dayType === "friday" ? "Fridays" : "regular days";
    const routeLabel = conflict.route
        ? ` for route ${conflict.route.routeNumber} (${conflict.route.routeName})`
        : "";

    return `Bus ${bus.busNumber} already has an active schedule at ${departureTime} on ${dayLabel}${routeLabel}`;
}

async function createSchedule(req, res, next) {
    try {
        const {
            route,
            bus,
            direction,
            departureTime,
            dayType,
            facultyEligible
        } = req.body;

        const validationError = validateScheduleData(req.body);

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        if (
            !route ||
            !bus ||
            !direction ||
            !departureTime ||
            !dayType
        ) {
            return res.status(400).json({
                success: false,
                message: "Route, bus, direction, departure time and day type are required"
            });
        }

        const references = await validateRouteAndBus(route, bus);

        if (!references.valid) {
            return res.status(404).json({
                success: false,
                message: references.message
            });
        }

        const directionError = getDirectionError(references.route, direction);

        if (directionError) {
            return res.status(400).json({
                success: false,
                message: directionError
            });
        }

        const conflictError = await getScheduleConflictError(
            references.bus,
            departureTime,
            dayType
        );

        if (conflictError) {
            return res.status(409).json({
                success: false,
                message: conflictError
            });
        }

        const schedule = await Schedule.create({
            route,
            bus,
            direction,
            departureTime,
            dayType,
            facultyEligible
        });

        await schedule.populate([
            {
                path: "route"
            },
            {
                path: "bus",
                select: "busNumber busName totalSeats reservedSeats"
            }
        ]);

        return res.status(201).json({
            success: true,
            message: "Schedule created and physical bus assigned successfully",
            schedule
        });
    } catch (error) {
        return next(error);
    }
}

async function getAllSchedules(req, res, next) {
    try {
        const {
            route,
            direction,
            dayType
        } = req.query;

        const filter = {
            isActive: true
        };

        if (route) {
            if (!mongoose.isValidObjectId(route)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid route ID"
                });
            }

            filter.route = route;
        }

        if (direction) {
            if (!["to_diu", "from_diu"].includes(direction)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid direction"
                });
            }

            filter.direction = direction;
        }

        if (dayType) {
            if (!["regular", "friday"].includes(dayType)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid day type"
                });
            }

            filter.dayType = dayType;
        }

        if (req.user.role === "faculty") {
            filter.facultyEligible = true;
        }

        const schedules = await Schedule.find(filter)
            .populate("route", "routeNumber routeName routeDetails")
            .populate("bus", "busNumber busName totalSeats reservedSeats")
            .sort({
                departureTime: 1
            });

        return res.status(200).json({
            success: true,
            count: schedules.length,
            schedules
        });
    } catch (error) {
        return next(error);
    }
}

async function getScheduleById(req, res, next) {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid schedule ID"
            });
        }

        const schedule = await Schedule.findOne({
            _id: id,
            isActive: true
        })
            .populate("route", "routeNumber routeName routeDetails")
            .populate("bus", "busNumber busName totalSeats reservedSeats");

        if (!schedule) {
            return res.status(404).json({
                success: false,
                message: "Active schedule not found"
            });
        }

        if (
            req.user.role === "faculty" &&
            !schedule.facultyEligible
        ) {
            return res.status(403).json({
                success: false,
                message: "This schedule is not available for faculty"
            });
        }

        return res.status(200).json({
            success: true,
            schedule
        });
    } catch (error) {
        return next(error);
    }
}

async function updateSchedule(req, res, next) {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid schedule ID"
            });
        }

        const validationError = validateScheduleData(req.body);

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        const schedule = await Schedule.findOne({
            _id: id,
            isActive: true
        });

        if (!schedule) {
            return res.status(404).json({
                success: false,
                message: "Active schedule not found"
            });
        }

        const updatedRoute = req.body.route || schedule.route;
        const updatedBus = req.body.bus || schedule.bus;

        const references = await validateRouteAndBus(
            updatedRoute,
            updatedBus
        );

        if (!references.valid) {
            return res.status(404).json({
                success: false,
                message: references.message
            });
        }

        const updatedDirection = req.body.direction ?? schedule.direction;
        const directionChanged = updatedDirection !== schedule.direction;
        const routeChanged = !references.route._id.equals(schedule.route);

        if (routeChanged || directionChanged) {
            const directionError = getDirectionError(
                references.route,
                updatedDirection
            );

            if (directionError) {
                return res.status(400).json({
                    success: false,
                    message: directionError
                });
            }
        }

        if (directionChanged) {
            const reservation = await FacultyReservation.exists({
                schedule: schedule._id
            });

            if (reservation) {
                return res.status(409).json({
                    success: false,
                    message: "Schedule direction cannot be changed because faculty reservations are associated with this schedule"
                });
            }
        }

        const conflictError = await getScheduleConflictError(
            references.bus,
            req.body.departureTime ?? schedule.departureTime,
            req.body.dayType ?? schedule.dayType,
            schedule._id
        );

        if (conflictError) {
            return res.status(409).json({
                success: false,
                message: conflictError
            });
        }

        if (req.body.route !== undefined) {
            schedule.route = req.body.route;
        }

        if (req.body.bus !== undefined) {
            schedule.bus = req.body.bus;
        }

        if (req.body.direction !== undefined) {
            schedule.direction = req.body.direction;
        }

        if (req.body.departureTime !== undefined) {
            schedule.departureTime = req.body.departureTime;
        }

        if (req.body.dayType !== undefined) {
            schedule.dayType = req.body.dayType;
        }

        if (req.body.facultyEligible !== undefined) {
            schedule.facultyEligible = req.body.facultyEligible;
        }

        await schedule.save();

        await schedule.populate([
            {
                path: "route",
                select: "routeNumber routeName routeDetails"
            },
            {
                path: "bus",
                select: "busNumber busName totalSeats reservedSeats"
            }
        ]);

        return res.status(200).json({
            success: true,
            message: "Schedule updated successfully",
            schedule
        });
    } catch (error) {
        return next(error);
    }
}

async function deactivateSchedule(req, res, next) {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid schedule ID"
            });
        }

        const schedule = await Schedule.findOne({
            _id: id,
            isActive: true
        });

        if (!schedule) {
            return res.status(404).json({
                success: false,
                message: "Active schedule not found"
            });
        }

        schedule.isActive = false;

        await schedule.save();

        return res.status(200).json({
            success: true,
            message: "Schedule deactivated successfully",
            schedule
        });
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    createSchedule,
    getAllSchedules,
    getScheduleById,
    updateSchedule,
    deactivateSchedule
};
