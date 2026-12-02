
const mongoose = require("mongoose");

const scheduleSchema = new mongoose.Schema(
    {
        route: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Route",
            required: [true, "Route is required"]
        },
        bus: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Bus",
            required: [true, "Physical bus assignment is required"]
        },
        direction: {
            type: String,
            enum: ["to_diu", "from_diu"],
            required: [true, "Travel direction is required"]
        },
        departureTime: {
            type: String,
            required: [true, "Departure time is required"],
            match: [
                /^([01]\d|2[0-3]):[0-5]\d$/,
                "Departure time must use HH:mm format"
            ]
        },
        dayType: {
            type: String,
            enum: ["regular", "friday"],
            required: [true, "Schedule day type is required"]
        },
        facultyEligible: {
            type: Boolean,
            default: true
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

scheduleSchema.index({
    route: 1,
    direction: 1,
    departureTime: 1,
    dayType: 1
});

const Schedule = mongoose.model("Schedule", scheduleSchema);

module.exports = Schedule;
