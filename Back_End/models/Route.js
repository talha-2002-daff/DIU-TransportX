
const mongoose = require("mongoose");
const { STOP_FUNCTIONS } = require("../utils/routeStops");

const routeStopSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, "Stop name is required"],
        trim: true
    },
    // Marks DIU, so its position can be checked whatever it is called.
    isCampus: {
        type: Boolean,
        default: false
    }
});

// "stop" is the _id of an entry in the route's own stops list.
const directionStopSchema = new mongoose.Schema(
    {
        stop: {
            type: mongoose.Schema.Types.ObjectId,
            required: [true, "Stop reference is required"]
        },
        stopFunction: {
            type: String,
            enum: STOP_FUNCTIONS,
            required: [true, "Stop function is required"]
        }
    },
    {
        _id: false
    }
);

// List position is travel order. The two directions are independent.
const routeDirectionsSchema = new mongoose.Schema(
    {
        to_diu: {
            type: [directionStopSchema],
            default: undefined
        },
        from_diu: {
            type: [directionStopSchema],
            default: undefined
        }
    },
    {
        _id: false
    }
);

const routeSchema = new mongoose.Schema(
    {
        routeNumber: {
            type: String,
            required: [true, "Route number is required"],
            unique: true,
            trim: true,
            uppercase: true
        },
        routeName: {
            type: String,
            required: [true, "Route name is required"],
            trim: true
        },
        routeDetails: {
            type: [String],
            required: [true, "Route details are required"],
            validate: {
                validator: function (value) {
                    return value.length > 0 &&
                        value.every(function (point) {
                            return typeof point === "string" &&
                                point.trim().length > 0;
                        });
                },
                message: "At least one valid route point is required"
            }
        },
        // Optional structured stops. They stay undefined, not empty, on routes
        // without them, so reading or saving such a route adds nothing.
        // Order and reference rules are in utils/routeStops.js.
        stops: {
            type: [routeStopSchema],
            default: undefined
        },
        directions: {
            type: routeDirectionsSchema,
            default: undefined
        },
        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true
    }
);

const Route = mongoose.model("Route", routeSchema);

module.exports = Route;
