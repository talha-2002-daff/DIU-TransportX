
const mongoose = require("mongoose");

const tripSchema = new mongoose.Schema(
    {
        schedule: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Schedule",
            required: true
        },
        route: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Route",
            required: true
        },
        bus: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Bus",
            required: true
        },
        travelDate: {
            type: Date,
            required: true
        },
        direction: {
            type: String,
            enum: ["to_diu", "from_diu"],
            required: true
        },
        departureTime: {
            type: String,
            required: true,
            match: /^([01]\d|2[0-3]):[0-5]\d$/
        },
        status: {
            type: String,
            enum: [
                "scheduled",
                "boarding",
                "in_progress",
                "completed",
                "cancelled"
            ],
            default: "scheduled"
        },
        startedAt: {
            type: Date,
            default: null
        },
        completedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

tripSchema.index(
    {
        schedule: 1,
        travelDate: 1
    },
    {
        unique: true
    }
);

tripSchema.index({
    bus: 1,
    travelDate: 1,
    status: 1
});

const Trip = mongoose.model("Trip", tripSchema);

module.exports = Trip;
