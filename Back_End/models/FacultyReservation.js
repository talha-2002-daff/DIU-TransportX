
const mongoose = require("mongoose");

const facultyReservationSchema = new mongoose.Schema(
    {
        faculty: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: [true, "Faculty member is required"]
        },
        schedule: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Schedule",
            required: [true, "Schedule is required"]
        },
        trip: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Trip",
            default: null
        },
        travelDate: {
            type: Date,
            required: [true, "Travel date is required"]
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
        seatNumber: {
            type: Number,
            required: [true, "Seat number is required"],
            min: 1,
            max: 6,
            validate: {
                validator: Number.isInteger,
                message: "Seat number must be a whole number"
            }
        },
        status: {
            type: String,
            enum: ["active", "cancelled"],
            default: "active"
        },
        cancelledAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

facultyReservationSchema.index(
    {
        schedule: 1,
        travelDate: 1,
        direction: 1,
        seatNumber: 1
    },
    {
        unique: true,
        partialFilterExpression: {
            status: "active"
        }
    }
);

facultyReservationSchema.index(
    {
        faculty: 1,
        schedule: 1,
        travelDate: 1,
        direction: 1
    },
    {
        unique: true,
        partialFilterExpression: {
            status: "active"
        }
    }
);

facultyReservationSchema.index({
    trip: 1
});

const FacultyReservation = mongoose.model(
    "FacultyReservation",
    facultyReservationSchema
);

module.exports = FacultyReservation;
