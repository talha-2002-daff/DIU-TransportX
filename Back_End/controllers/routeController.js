
const mongoose = require("mongoose");
const Route = require("../models/Route");
const { validateRouteStops } = require("../utils/routeStops");

async function createRoute(req, res, next) {
    try {
        const { routeNumber, routeName, routeDetails, stops, directions } = req.body || {};

        if (typeof routeNumber !== "string" || !routeNumber.trim()) {
            return res.status(400).json({
                success: false,
                message: "Route number is required"
            });
        }

        if (typeof routeName !== "string" || !routeName.trim()) {
            return res.status(400).json({
                success: false,
                message: "Route name is required"
            });
        }

        if (
            !Array.isArray(routeDetails) ||
            routeDetails.length === 0 ||
            !routeDetails.every(function (point) {
                return typeof point === "string" && point.trim();
            })
        ) {
            return res.status(400).json({
                success: false,
                message: "At least one valid route point is required"
            });
        }

        let structuredStops = {};

        if (stops !== undefined || directions !== undefined) {
            const result = validateRouteStops(stops, directions, null);

            if (!result.valid) {
                return res.status(400).json({
                    success: false,
                    message: result.message
                });
            }

            structuredStops = {
                stops: result.stops,
                directions: result.directions
            };
        }

        const normalizedRouteNumber = routeNumber.trim().toUpperCase();

        const existingRoute = await Route.findOne({
            routeNumber: normalizedRouteNumber
        });

        if (existingRoute) {
            return res.status(409).json({
                success: false,
                message: "This route number already exists"
            });
        }

        const route = await Route.create({
            routeNumber: normalizedRouteNumber,
            routeName: routeName.trim(),
            routeDetails: routeDetails.map(function (point) {
                return point.trim();
            }),
            ...structuredStops
        });

        return res.status(201).json({
            success: true,
            message: "Route created successfully",
            route
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "This route number already exists"
            });
        }

        if (error.name === "ValidationError") {
            return res.status(400).json({
                success: false,
                message: Object.values(error.errors)[0]?.message || "Route validation failed"
            });
        }

        return next(error);
    }
}

async function getAllRoutes(req, res, next) {
    try {
        const routes = await Route.find({
            isActive: true
        }).sort({ routeNumber: 1 });

        return res.status(200).json({
            success: true,
            count: routes.length,
            routes
        });
    } catch (error) {
        return next(error);
    }
}

async function getRouteById(req, res, next) {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid route ID"
            });
        }

        const route = await Route.findOne({
            _id: id,
            isActive: true
        });

        if (!route) {
            return res.status(404).json({
                success: false,
                message: "Active route not found"
            });
        }

        return res.status(200).json({
            success: true,
            route
        });
    } catch (error) {
        return next(error);
    }
}

async function updateRoute(req, res, next) {
    try {
        const { id } = req.params;
        const { routeNumber, routeName, routeDetails, stops, directions } = req.body || {};

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid route ID"
            });
        }

        const route = await Route.findOne({
            _id: id,
            isActive: true
        });

        if (!route) {
            return res.status(404).json({
                success: false,
                message: "Active route not found"
            });
        }

        if (routeNumber !== undefined) {
            if (typeof routeNumber !== "string" || !routeNumber.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Please provide a valid route number"
                });
            }

            const normalizedRouteNumber = routeNumber.trim().toUpperCase();

            const existingRoute = await Route.findOne({
                routeNumber: normalizedRouteNumber,
                _id: { $ne: id }
            });

            if (existingRoute) {
                return res.status(409).json({
                    success: false,
                    message: "Another route with this number already exists"
                });
            }

            route.routeNumber = normalizedRouteNumber;
        }

        if (routeName !== undefined) {
            if (typeof routeName !== "string" || !routeName.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Please provide a valid route name"
                });
            }

            route.routeName = routeName.trim();
        }

        if (routeDetails !== undefined) {
            if (
                !Array.isArray(routeDetails) ||
                routeDetails.length === 0 ||
                !routeDetails.every(function (point) {
                    return typeof point === "string" && point.trim();
                })
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Please provide valid route details"
                });
            }

            route.routeDetails = routeDetails.map(function (point) {
                return point.trim();
            });
        }

        if (stops !== undefined || directions !== undefined) {
            const result = validateRouteStops(stops, directions, route);

            if (!result.valid) {
                return res.status(400).json({
                    success: false,
                    message: result.message
                });
            }

            route.stops = result.stops;
            route.directions = result.directions;
        }

        await route.save();

        return res.status(200).json({
            success: true,
            message: "Route updated successfully",
            route
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "This route number already exists"
            });
        }

        if (error.name === "ValidationError") {
            return res.status(400).json({
                success: false,
                message: Object.values(error.errors)[0]?.message || "Route validation failed"
            });
        }

        return next(error);
    }
}

async function deactivateRoute(req, res, next) {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid route ID"
            });
        }

        const route = await Route.findOne({
            _id: id,
            isActive: true
        });

        if (!route) {
            return res.status(404).json({
                success: false,
                message: "Active route not found"
            });
        }

        route.isActive = false;

        await route.save();

        return res.status(200).json({
            success: true,
            message: "Route deactivated successfully",
            route
        });
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    createRoute,
    getAllRoutes,
    getRouteById,
    updateRoute,
    deactivateRoute
};
