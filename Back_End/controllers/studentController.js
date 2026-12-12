
const Bus = require("../models/Bus");
const Trip = require("../models/Trip");
const Boarding = require("../models/Boarding");
const { classifyLocation } = require("../utils/locationFreshness");
require("../models/Route");
require("../models/Destination");

const STUDENT_TRIP_STATUSES = ["scheduled", "boarding", "in_progress", "completed"];
const LIVE_TRIP_STATUSES = ["boarding", "in_progress"];
const DIU_DESTINATION_NAME = "DIU";

function getBangladeshDate() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Dhaka",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const values = {};

    for (const part of parts) {
        values[part.type] = part.value;
    }

    return `${values.year}-${values.month}-${values.day}`;
}

function getTravelDate(date) {
    return new Date(`${date}T00:00:00.000Z`);
}

async function getStudentBusInformation(req, res, next) {
    try {
        const buses = await Bus.find({ isActive: true })
            .select(
                "busNumber busName route pickupPoints departureTime totalSeats reservedSeats studentOccupancy currentLocation mapLocation latitude longitude status direction isLocationSharing"
            )
            .sort({ departureTime: 1 });

        const busInformation = buses.map(function (bus) {
            const studentCapacity = Math.max(
                0,
                bus.totalSeats - bus.reservedSeats
            );

            const availableStudentSeats = Math.max(
                0,
                studentCapacity - bus.studentOccupancy
            );

            return {
                ...bus.toJSON(),
                studentCapacity,
                availableStudentSeats
            };
        });

        return res.status(200).json({
            success: true,
            message: "Bus information retrieved successfully",
            count: busInformation.length,
            buses: busInformation
        });
    } catch (error) {
        return next(error);
    }
}

// A to_diu trip ends at DIU. A from_diu trip ends at its bus's destination,
// the only destination link in the current schema; null when unavailable.
function resolveTripDestination(trip, bus) {
    if (trip.direction === "to_diu") {
        return {
            id: null,
            name: DIU_DESTINATION_NAME,
            source: "direction"
        };
    }

    if (trip.direction === "from_diu" && bus?.destination?.name) {
        return {
            id: bus.destination._id,
            name: bus.destination.name,
            source: "bus"
        };
    }

    return null;
}

// The shared position of a boarding or in-progress trip, before its age is checked.
function getSharedPosition(trip, bus) {
    const location = bus?.mapLocation;

    if (
        !LIVE_TRIP_STATUSES.includes(trip.status) ||
        !location ||
        location.isLocationSharing !== true
    ) {
        return null;
    }

    return {
        latitude: location.latitude ?? null,
        longitude: location.longitude ?? null,
        status: location.status ?? null,
        direction: location.direction ?? null,
        updatedAt: location.updatedAt ?? null
    };
}

async function getStudentTodayTrips(req, res, next) {
    try {
        const travelDate = getBangladeshDate();

        const trips = await Trip.find({
            travelDate: getTravelDate(travelDate),
            status: { $in: STUDENT_TRIP_STATUSES }
        })
            .select("schedule route bus travelDate direction departureTime status startedAt completedAt")
            .populate("route", "routeNumber routeName routeDetails")
            .populate({
                path: "bus",
                select: "busNumber busName totalSeats reservedSeats destination mapLocation",
                populate: {
                    path: "destination",
                    select: "name"
                }
            })
            .sort({ departureTime: 1, _id: 1 })
            .lean();

        const tripIds = trips.map(function (trip) {
            return trip._id;
        });

        const [occupancyRows, boardedTripIds] = tripIds.length === 0
            ? [[], []]
            : await Promise.all([
                Boarding.aggregate([
                    {
                        $match: {
                            trip: { $in: tripIds },
                            passengerType: { $in: ["student", "faculty"] }
                        }
                    },
                    {
                        $group: {
                            _id: {
                                trip: "$trip",
                                passengerType: "$passengerType"
                            },
                            count: { $sum: 1 }
                        }
                    }
                ]),
                Boarding.distinct("trip", {
                    trip: { $in: tripIds },
                    passenger: req.user.id
                })
            ]);

        const occupancyByTrip = new Map();

        for (const row of occupancyRows) {
            const key = String(row._id.trip);
            const counts = occupancyByTrip.get(key) || { student: 0, faculty: 0 };
            counts[row._id.passengerType] = row.count;
            occupancyByTrip.set(key, counts);
        }

        const boardedTrips = new Set(
            boardedTripIds.map(function (tripId) {
                return String(tripId);
            })
        );

        // Read after the queries so a position saved meanwhile is not "in the future".
        const now = Date.now();

        const studentTrips = trips.map(function (trip) {
            const bus = trip.bus && trip.bus._id ? trip.bus : null;
            const route = trip.route && trip.route._id ? trip.route : null;
            const counts = occupancyByTrip.get(String(trip._id)) || { student: 0, faculty: 0 };
            const reservedSeats = bus ? bus.reservedSeats ?? 6 : null;
            const studentCapacity = bus
                ? Math.max(0, bus.totalSeats - reservedSeats)
                : null;
            const { liveLocation, lastKnownLocation } = classifyLocation(
                getSharedPosition(trip, bus),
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
                scheduleId: trip.schedule || null,
                routeId: route ? route._id : trip.route || null,
                route: route
                    ? {
                        routeNumber: route.routeNumber,
                        routeName: route.routeName,
                        routeDetails: route.routeDetails || []
                    }
                    : null,
                bus: bus
                    ? {
                        id: bus._id,
                        busNumber: bus.busNumber,
                        busName: bus.busName,
                        totalSeats: bus.totalSeats,
                        reservedSeats,
                        studentCapacity
                    }
                    : null,
                destination: resolveTripDestination(trip, bus),
                liveLocation,
                lastKnownLocation,
                occupancy: {
                    studentOccupancy: counts.student,
                    facultyOccupancy: counts.faculty,
                    totalOccupancy: counts.student + counts.faculty,
                    studentCapacity,
                    availableStudentSeats: studentCapacity === null
                        ? null
                        : Math.max(0, studentCapacity - counts.student)
                },
                hasBoarded: boardedTrips.has(String(trip._id))
            };
        });

        return res.status(200).json({
            success: true,
            message: "Today's trips retrieved successfully",
            travelDate,
            count: studentTrips.length,
            trips: studentTrips
        });
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    getStudentBusInformation,
    getStudentTodayTrips
};
