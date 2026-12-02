const mongoose = require("mongoose");

const boardingSchema = new mongoose.Schema(
    {
        trip: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Trip",
            default: null
        },
        passenger: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        passengerType: {
            type: String,
            enum: ["student", "faculty"],
            default: undefined
        },
        student: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        bus: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Bus",
            required: true
        },
        boardedAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: true
    }
);

boardingSchema.index(
    { trip: 1, passenger: 1 },
    {
        unique: true,
        partialFilterExpression: {
            trip: { $type: "objectId" },
            passenger: { $type: "objectId" }
        }
    }
);

boardingSchema.index({
    trip: 1,
    passengerType: 1
});

const Boarding = mongoose.model("Boarding", boardingSchema);

module.exports = Boarding;