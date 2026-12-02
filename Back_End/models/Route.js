
const mongoose = require("mongoose");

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
