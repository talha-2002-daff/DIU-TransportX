const mongoose = require("mongoose");
const Boarding = require("../models/Boarding");
const Trip = require("../models/Trip");
const User = require("../models/User");
const Bus = require("../models/Bus");
const FacultyReservation = require("../models/FacultyReservation");
const Schedule = require("../models/Schedule");
const Route = require("../models/Route");

const MAX_RANGE_DAYS = 92;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MAX_PAGE = 1000000;
const EXPORT_LIMIT = 5000;
const MAX_SEARCH_LENGTH = 100;
const BANGLADESH_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const SOURCES = ["trip", "legacy", "orphaned", "faculty"];
const DIRECTIONS = ["to_diu", "from_diu"];
const TRIP_STATUSES = [
    "scheduled",
    "boarding",
    "in_progress",
    "completed",
    "cancelled"
];

const TRIP_ONLY_FILTERS = ["routeId", "tripId", "direction", "tripStatus"];
const BOARDING_SORT = { boardedAt: -1, _id: -1 };

const STATS_BASIS =
    "Actual trip-linked boarding records, including trips cancelled afterwards. These are not occupancy or capacity figures.";

function isValidDateString(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
    }

    const parsedDate = new Date(`${date}T00:00:00.000Z`);

    return (
        !Number.isNaN(parsedDate.getTime()) &&
        parsedDate.toISOString().slice(0, 10) === date
    );
}

function isObjectIdString(value) {
    return /^[a-f0-9]{24}$/i.test(value);
}

function getBangladeshToday() {
    return new Date(Date.now() + BANGLADESH_OFFSET_MS)
        .toISOString()
        .slice(0, 10);
}

function getTravelDayStart(date) {
    return new Date(`${date}T00:00:00.000Z`);
}

function getBangladeshDayStart(date) {
    return new Date(`${date}T00:00:00.000+06:00`);
}

function getDayCount(from, to) {
    return (
        Math.round(
            (getTravelDayStart(to) - getTravelDayStart(from)) / DAY_MS
        ) + 1
    );
}

function formatBangladeshDateTime(date) {
    return new Date(new Date(date).getTime() + BANGLADESH_OFFSET_MS)
        .toISOString()
        .replace("T", " ")
        .slice(0, 19);
}

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function readQueryValues(query, names) {
    const values = {};

    for (const name of names) {
        const raw = query[name];

        if (raw === undefined) {
            values[name] = undefined;
            continue;
        }

        if (typeof raw !== "string") {
            return { error: `${name} must be a single value` };
        }

        const trimmed = raw.trim();

        values[name] = trimmed === "" ? undefined : trimmed;
    }

    return { values };
}

function parseDateRange(from, to, defaultToToday) {
    if (!from && !to) {
        if (defaultToToday) {
            const today = getBangladeshToday();

            return { from: today, to: today };
        }

        return { from: undefined, to: undefined };
    }

    if (!from || !to) {
        return { error: "Both from and to dates are required" };
    }

    if (!isValidDateString(from) || !isValidDateString(to)) {
        return { error: "Dates must be valid and in YYYY-MM-DD format" };
    }

    if (from > to) {
        return { error: "From date cannot be after to date" };
    }

    if (getDayCount(from, to) > MAX_RANGE_DAYS) {
        return { error: `Date range cannot exceed ${MAX_RANGE_DAYS} days` };
    }

    return { from, to };
}

function parsePositiveInteger(value, name, fallback, max) {
    if (value === undefined) {
        return { number: fallback };
    }

    const number = Number(value);

    if (
        !/^\d+$/.test(value) ||
        !Number.isSafeInteger(number) ||
        number < 1 ||
        number > max
    ) {
        return { error: `${name} must be a whole number from 1 to ${max}` };
    }

    return { number };
}

function parsePagination(pageValue, limitValue) {
    const page = parsePositiveInteger(pageValue, "Page", 1, MAX_PAGE);

    if (page.error) {
        return { error: page.error };
    }

    const limit = parsePositiveInteger(
        limitValue,
        "Limit",
        DEFAULT_LIMIT,
        MAX_LIMIT
    );

    if (limit.error) {
        return { error: limit.error };
    }

    return { page: page.number, limit: limit.number };
}

function parseBooleanValue(value, name) {
    if (value === undefined) {
        return { value: undefined };
    }

    if (value !== "true" && value !== "false") {
        return { error: `${name} must be true or false` };
    }

    return { value: value === "true" };
}

function parseBoardingQuery(query, paginated) {
    const read = readQueryValues(query, [
        "source",
        "search",
        "passengerId",
        "busId",
        "routeId",
        "tripId",
        "direction",
        "tripStatus",
        "from",
        "to",
        "page",
        "limit"
    ]);

    if (read.error) {
        return { error: read.error };
    }

    const values = read.values;
    const source = values.source || "trip";

    if (!SOURCES.includes(source)) {
        return { error: `Source must be one of: ${SOURCES.join(", ")}` };
    }

    if (values.search && values.search.length > MAX_SEARCH_LENGTH) {
        return {
            error: `Search cannot be longer than ${MAX_SEARCH_LENGTH} characters`
        };
    }

    const idFields = [
        ["passengerId", "passenger"],
        ["busId", "bus"],
        ["routeId", "route"],
        ["tripId", "trip"]
    ];

    for (const [field, label] of idFields) {
        if (values[field] && !isObjectIdString(values[field])) {
            return { error: `Invalid ${label} ID` };
        }
    }

    if (values.direction && !DIRECTIONS.includes(values.direction)) {
        return { error: "Invalid trip direction" };
    }

    if (values.tripStatus && !TRIP_STATUSES.includes(values.tripStatus)) {
        return { error: "Invalid trip status" };
    }

    if (source !== "trip") {
        const unsupported = TRIP_ONLY_FILTERS.filter(function (field) {
            return values[field] !== undefined;
        });

        if (unsupported.length > 0) {
            return {
                error: `${unsupported.join(", ")} can only be used with source=trip`
            };
        }
    }

    const range = parseDateRange(values.from, values.to, source === "trip");

    if (range.error) {
        return { error: range.error };
    }

    const params = {
        source,
        search: values.search,
        passengerId: values.passengerId,
        busId: values.busId,
        routeId: values.routeId,
        tripId: values.tripId,
        direction: values.direction,
        tripStatus: values.tripStatus,
        from: range.from,
        to: range.to
    };

    if (paginated) {
        const pagination = parsePagination(values.page, values.limit);

        if (pagination.error) {
            return { error: pagination.error };
        }

        params.page = pagination.page;
        params.limit = pagination.limit;
    }

    return { params };
}

function parseStudentQuery(query) {
    const read = readQueryValues(query, [
        "search",
        "eligible",
        "active",
        "from",
        "to",
        "page",
        "limit"
    ]);

    if (read.error) {
        return { error: read.error };
    }

    const values = read.values;

    if (values.search && values.search.length > MAX_SEARCH_LENGTH) {
        return {
            error: `Search cannot be longer than ${MAX_SEARCH_LENGTH} characters`
        };
    }

    const eligible = parseBooleanValue(values.eligible, "Eligible");

    if (eligible.error) {
        return { error: eligible.error };
    }

    const active = parseBooleanValue(values.active, "Active");

    if (active.error) {
        return { error: active.error };
    }

    const range = parseDateRange(values.from, values.to, false);

    if (range.error) {
        return { error: range.error };
    }

    const pagination = parsePagination(values.page, values.limit);

    if (pagination.error) {
        return { error: pagination.error };
    }

    return {
        params: {
            search: values.search,
            eligible: eligible.value,
            active: active.value,
            from: range.from,
            to: range.to,
            page: pagination.page,
            limit: pagination.limit
        }
    };
}

function buildUserSearchFilter(search) {
    const pattern = new RegExp(escapeRegex(search), "i");

    return {
        $or: [
            { name: pattern },
            { email: pattern },
            { studentId: pattern }
        ]
    };
}

async function findPassengerIds(params) {
    let userIds = null;

    if (params.search) {
        const users = await User.find(buildUserSearchFilter(params.search))
            .select("_id")
            .lean();

        userIds = users.map(function (user) {
            return user._id;
        });
    }

    if (params.passengerId) {
        if (userIds) {
            userIds = userIds.filter(function (id) {
                return id.toString() === params.passengerId.toLowerCase();
            });
        } else {
            userIds = [new mongoose.Types.ObjectId(params.passengerId)];
        }
    }

    return userIds;
}

async function buildBoardingFilter(params) {
    const filter = {
        passengerType:
            params.source === "faculty" ? "faculty" : { $ne: "faculty" }
    };

    if (params.source === "legacy") {
        filter.trip = null;
    }

    if (params.source === "orphaned") {
        filter.trip = { $type: "objectId" };
    }

    if (params.source === "trip") {
        const tripFilter = {
            travelDate: {
                $gte: getTravelDayStart(params.from),
                $lte: getTravelDayStart(params.to)
            }
        };

        if (params.routeId) {
            tripFilter.route = new mongoose.Types.ObjectId(params.routeId);
        }

        if (params.tripId) {
            tripFilter._id = new mongoose.Types.ObjectId(params.tripId);
        }

        if (params.direction) {
            tripFilter.direction = params.direction;
        }

        if (params.tripStatus) {
            tripFilter.status = params.tripStatus;
        }

        const trips = await Trip.find(tripFilter).select("_id").lean();

        if (trips.length === 0) {
            return { empty: true };
        }

        filter.trip = {
            $in: trips.map(function (trip) {
                return trip._id;
            })
        };
    } else if (params.from) {
        filter.boardedAt = {
            $gte: getBangladeshDayStart(params.from),
            $lt: new Date(getBangladeshDayStart(params.to).getTime() + DAY_MS)
        };
    }

    if (params.busId) {
        filter.bus = new mongoose.Types.ObjectId(params.busId);
    }

    const userIds = await findPassengerIds(params);

    if (userIds) {
        if (userIds.length === 0) {
            return { empty: true };
        }

        filter.$or = [
            { passenger: { $in: userIds } },
            { student: { $in: userIds } }
        ];
    }

    return { filter };
}

function getOrphanPipeline(filter) {
    return [
        { $match: filter },
        {
            $lookup: {
                from: Trip.collection.name,
                let: { tripId: "$trip" },
                pipeline: [
                    { $match: { $expr: { $eq: ["$_id", "$$tripId"] } } },
                    { $project: { _id: 1 } }
                ],
                as: "matchedTrip"
            }
        },
        { $match: { matchedTrip: { $size: 0 } } },
        { $project: { matchedTrip: 0 } }
    ];
}

async function fetchBoardingPage(filter, source, skip, limit) {
    if (source === "orphaned") {
        const results = await Boarding.aggregate([
            ...getOrphanPipeline(filter),
            {
                $facet: {
                    rows: [
                        { $sort: BOARDING_SORT },
                        { $skip: skip },
                        { $limit: limit }
                    ],
                    total: [{ $count: "count" }]
                }
            }
        ]);

        const result = results[0] || { rows: [], total: [] };

        return {
            rows: result.rows,
            total: result.total[0] ? result.total[0].count : 0
        };
    }

    const [rows, total] = await Promise.all([
        Boarding.find(filter)
            .sort(BOARDING_SORT)
            .skip(skip)
            .limit(limit)
            .lean(),
        Boarding.countDocuments(filter)
    ]);

    return { rows, total };
}

async function getOtherRecordCounts() {
    const [legacy, faculty, orphanResult] = await Promise.all([
        Boarding.countDocuments({
            trip: null,
            passengerType: { $ne: "faculty" }
        }),
        Boarding.countDocuments({ passengerType: "faculty" }),
        Boarding.aggregate([
            ...getOrphanPipeline({
                trip: { $type: "objectId" },
                passengerType: { $ne: "faculty" }
            }),
            { $count: "count" }
        ])
    ]);

    return {
        legacy,
        orphaned: orphanResult[0] ? orphanResult[0].count : 0,
        faculty
    };
}

function collectIds(boardings, readers) {
    const ids = new Set();

    for (const boarding of boardings) {
        for (const read of readers) {
            const value = read(boarding);

            if (value) {
                ids.add(value.toString());
            }
        }
    }

    return Array.from(ids);
}

function toMap(documents) {
    const map = new Map();

    for (const document of documents) {
        map.set(document._id.toString(), document);
    }

    return map;
}

function getBoardingRecordType(boarding, trip) {
    if (boarding.passengerType === "faculty") {
        return "faculty";
    }

    if (!boarding.trip) {
        return "legacy";
    }

    return trip ? "trip" : "orphaned";
}

function formatBoarding(boarding, maps) {
    const passengerRef = boarding.passenger || boarding.student;
    const user = passengerRef ? maps.users.get(passengerRef.toString()) : null;
    const bus = boarding.bus ? maps.buses.get(boarding.bus.toString()) : null;
    const trip = boarding.trip ? maps.trips.get(boarding.trip.toString()) : null;
    const recordType = getBoardingRecordType(boarding, trip);

    return {
        id: boarding._id,
        recordType,
        isLegacy: recordType === "legacy",
        boardedAt: boarding.boardedAt || null,
        passengerType: boarding.passengerType || null,
        passenger: user
            ? {
                  id: user._id,
                  name: user.name,
                  email: user.email,
                  studentId: user.studentId || null,
                  role: user.role
              }
            : null,
        bus: bus
            ? {
                  id: bus._id,
                  busNumber: bus.busNumber,
                  busName: bus.busName
              }
            : null,
        tripId: boarding.trip || null,
        trip: trip
            ? {
                  id: trip._id,
                  travelDate: trip.travelDate.toISOString().slice(0, 10),
                  departureTime: trip.departureTime,
                  direction: trip.direction,
                  status: trip.status,
                  route: trip.route
                      ? {
                            id: trip.route._id,
                            routeNumber: trip.route.routeNumber,
                            routeName: trip.route.routeName
                        }
                      : null
              }
            : null
    };
}

async function buildBoardingRecords(boardings) {
    if (boardings.length === 0) {
        return [];
    }

    const userIds = collectIds(boardings, [
        function (boarding) {
            return boarding.passenger;
        },
        function (boarding) {
            return boarding.student;
        }
    ]);

    const busIds = collectIds(boardings, [
        function (boarding) {
            return boarding.bus;
        }
    ]);

    const tripIds = collectIds(boardings, [
        function (boarding) {
            return boarding.trip;
        }
    ]);

    const [users, buses, trips] = await Promise.all([
        User.find({ _id: { $in: userIds } })
            .select("name email studentId role")
            .lean(),
        Bus.find({ _id: { $in: busIds } })
            .select("busNumber busName")
            .lean(),
        Trip.find({ _id: { $in: tripIds } })
            .select("route travelDate departureTime direction status")
            .populate("route", "routeNumber routeName")
            .lean()
    ]);

    const maps = {
        users: toMap(users),
        buses: toMap(buses),
        trips: toMap(trips)
    };

    return boardings.map(function (boarding) {
        return formatBoarding(boarding, maps);
    });
}

async function getBoardingStats(studentIds, range) {
    const stats = new Map();

    if (studentIds.length === 0) {
        return stats;
    }

    const tripMatch = { $expr: { $eq: ["$_id", "$$tripId"] } };

    if (range.from) {
        tripMatch.travelDate = {
            $gte: getTravelDayStart(range.from),
            $lte: getTravelDayStart(range.to)
        };
    }

    const results = await Boarding.aggregate([
        {
            $match: {
                passenger: { $in: studentIds },
                trip: { $type: "objectId" },
                passengerType: { $ne: "faculty" }
            }
        },
        {
            $lookup: {
                from: Trip.collection.name,
                let: { tripId: "$trip" },
                pipeline: [{ $match: tripMatch }, { $project: { _id: 1 } }],
                as: "matchedTrip"
            }
        },
        { $match: { "matchedTrip.0": { $exists: true } } },
        {
            $group: {
                _id: "$passenger",
                total: { $sum: 1 },
                lastBoardedAt: { $max: "$boardedAt" }
            }
        }
    ]);

    for (const result of results) {
        stats.set(result._id.toString(), {
            total: result.total,
            lastBoardedAt: result.lastBoardedAt || null
        });
    }

    return stats;
}

function buildStudentFilter(params) {
    const filter = { role: "student" };

    if (params.search) {
        filter.$or = buildUserSearchFilter(params.search).$or;
    }

    if (params.eligible !== undefined) {
        filter["transportEligibility.isEligible"] = params.eligible
            ? true
            : { $ne: true };
    }

    if (params.active !== undefined) {
        filter.isActive = params.active ? true : { $ne: true };
    }

    return filter;
}

async function getStudentRecords(req, res, next) {
    try {
        const parsed = parseStudentQuery(req.query);

        if (parsed.error) {
            return res.status(400).json({
                success: false,
                message: parsed.error
            });
        }

        const params = parsed.params;
        const filter = buildStudentFilter(params);

        const skip = (params.page - 1) * params.limit;

        const [students, total] = await Promise.all([
            User.find(filter)
                .select("name email studentId isActive transportEligibility")
                .sort({ name: 1, _id: 1 })
                .skip(skip)
                .limit(params.limit)
                .lean(),
            User.countDocuments(filter)
        ]);

        const stats = await getBoardingStats(
            students.map(function (student) {
                return student._id;
            }),
            params
        );

        return res.status(200).json({
            success: true,
            count: students.length,
            statsBasis: STATS_BASIS,
            range: params.from ? { from: params.from, to: params.to } : null,
            pagination: {
                page: params.page,
                limit: params.limit,
                total,
                totalPages: Math.ceil(total / params.limit)
            },
            students: students.map(function (student) {
                const eligibility = student.transportEligibility || {};
                const stat = stats.get(student._id.toString());

                return {
                    id: student._id,
                    name: student.name,
                    email: student.email,
                    studentId: student.studentId || null,
                    isActive: student.isActive,
                    transportEligibility: {
                        isEligible: eligibility.isEligible === true,
                        semester: eligibility.semester || null,
                        validUntil: eligibility.validUntil || null
                    },
                    actualBoardings: {
                        total: stat ? stat.total : 0,
                        lastBoardedAt: stat ? stat.lastBoardedAt : null
                    }
                };
            })
        });
    } catch (error) {
        return next(error);
    }
}

async function getBoardingRecords(req, res, next) {
    try {
        const parsed = parseBoardingQuery(req.query, true);

        if (parsed.error) {
            return res.status(400).json({
                success: false,
                message: parsed.error
            });
        }

        const params = parsed.params;
        const built = await buildBoardingFilter(params);

        let rows = [];
        let total = 0;

        if (!built.empty) {
            const page = await fetchBoardingPage(
                built.filter,
                params.source,
                (params.page - 1) * params.limit,
                params.limit
            );

            rows = page.rows;
            total = page.total;
        }

        const [boardings, otherRecordCounts] = await Promise.all([
            buildBoardingRecords(rows),
            getOtherRecordCounts()
        ]);

        return res.status(200).json({
            success: true,
            source: params.source,
            count: boardings.length,
            range: params.from ? { from: params.from, to: params.to } : null,
            pagination: {
                page: params.page,
                limit: params.limit,
                total,
                totalPages: Math.ceil(total / params.limit)
            },
            otherRecordCounts,
            boardings
        });
    } catch (error) {
        return next(error);
    }
}

function toCsvCell(value) {
    if (value === null || value === undefined) {
        return "";
    }

    let text = String(value);

    if (/^[=+\-@\t\r]/.test(text)) {
        text = `'${text}`;
    }

    return `"${text.replace(/"/g, '""')}"`;
}

function buildCsv(records) {
    const header = [
        "Record Type",
        "Boarding ID",
        "Boarded At (Dhaka)",
        "Boarded At (UTC)",
        "Passenger Type",
        "Passenger Name",
        "Passenger Email",
        "Student ID",
        "Bus Number",
        "Bus Name",
        "Trip ID",
        "Travel Date",
        "Departure Time",
        "Direction",
        "Trip Status",
        "Route Number",
        "Route Name"
    ];

    const lines = [header.map(toCsvCell).join(",")];

    for (const record of records) {
        const trip = record.trip;
        const route = trip ? trip.route : null;

        const cells = [
            record.recordType,
            record.id,
            record.boardedAt ? formatBangladeshDateTime(record.boardedAt) : "",
            record.boardedAt ? new Date(record.boardedAt).toISOString() : "",
            record.passengerType,
            record.passenger ? record.passenger.name : "",
            record.passenger ? record.passenger.email : "",
            record.passenger ? record.passenger.studentId : "",
            record.bus ? record.bus.busNumber : "",
            record.bus ? record.bus.busName : "",
            record.tripId,
            trip ? trip.travelDate : "",
            trip ? trip.departureTime : "",
            trip ? trip.direction : "",
            trip ? trip.status : "",
            route ? route.routeNumber : "",
            route ? route.routeName : ""
        ];

        lines.push(cells.map(toCsvCell).join(","));
    }

    return `﻿${lines.join("\r\n")}\r\n`;
}

async function exportBoardingRecords(req, res, next) {
    try {
        const parsed = parseBoardingQuery(req.query, false);

        if (parsed.error) {
            return res.status(400).json({
                success: false,
                message: parsed.error
            });
        }

        const params = parsed.params;
        const built = await buildBoardingFilter(params);

        let rows = [];

        if (!built.empty) {
            const page = await fetchBoardingPage(
                built.filter,
                params.source,
                0,
                EXPORT_LIMIT + 1
            );

            rows = page.rows;
        }

        if (rows.length > EXPORT_LIMIT) {
            return res.status(400).json({
                success: false,
                message: `Export is limited to ${EXPORT_LIMIT} records. Narrow the filters and try again`
            });
        }

        const records = await buildBoardingRecords(rows);

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="transportx-boarding-records-${getBangladeshToday()}.csv"`
        );
        res.setHeader("Cache-Control", "no-store");

        return res.status(200).send(buildCsv(records));
    } catch (error) {
        return next(error);
    }
}

const RESERVATION_STATUSES = ["active", "cancelled"];
const RESERVATION_SORT = {
    travelDate: -1,
    departureTime: 1,
    seatNumber: 1,
    _id: 1
};

const RESERVATIONS_BASIS =
    "Faculty seat reservations. A reservation is a booking, not a boarding event, and is never counted in student boarding statistics.";

const RESERVATION_SUMMARY_BASIS =
    "Counts every reservation matching the filters except status.";

function parseReservationQuery(query, paginated) {
    const read = readQueryValues(query, [
        "search",
        "facultyId",
        "scheduleId",
        "tripId",
        "routeId",
        "direction",
        "status",
        "seatNumber",
        "from",
        "to",
        "page",
        "limit"
    ]);

    if (read.error) {
        return { error: read.error };
    }

    const values = read.values;

    if (values.search && values.search.length > MAX_SEARCH_LENGTH) {
        return {
            error: `Search cannot be longer than ${MAX_SEARCH_LENGTH} characters`
        };
    }

    const idFields = [
        ["facultyId", "faculty"],
        ["scheduleId", "schedule"],
        ["tripId", "trip"],
        ["routeId", "route"]
    ];

    for (const [field, label] of idFields) {
        if (values[field] && !isObjectIdString(values[field])) {
            return { error: `Invalid ${label} ID` };
        }
    }

    if (values.direction && !DIRECTIONS.includes(values.direction)) {
        return { error: "Invalid trip direction" };
    }

    if (values.status && !RESERVATION_STATUSES.includes(values.status)) {
        return {
            error: `Status must be one of: ${RESERVATION_STATUSES.join(", ")}`
        };
    }

    if (values.seatNumber && !/^[1-6]$/.test(values.seatNumber)) {
        return { error: "Seat number must be between 1 and 6" };
    }

    const range = parseDateRange(values.from, values.to, true);

    if (range.error) {
        return { error: range.error };
    }

    const params = {
        search: values.search,
        facultyId: values.facultyId,
        scheduleId: values.scheduleId,
        tripId: values.tripId,
        routeId: values.routeId,
        direction: values.direction,
        status: values.status,
        seatNumber: values.seatNumber,
        from: range.from,
        to: range.to
    };

    if (paginated) {
        const pagination = parsePagination(values.page, values.limit);

        if (pagination.error) {
            return { error: pagination.error };
        }

        params.page = pagination.page;
        params.limit = pagination.limit;
    }

    return { params };
}

async function findFacultyIds(params) {
    let userIds = null;

    if (params.search) {
        const users = await User.find({
            role: "faculty",
            ...buildUserSearchFilter(params.search)
        })
            .select("_id")
            .lean();

        userIds = users.map(function (user) {
            return user._id;
        });
    }

    if (params.facultyId) {
        if (userIds) {
            userIds = userIds.filter(function (id) {
                return id.toString() === params.facultyId.toLowerCase();
            });
        } else {
            userIds = [new mongoose.Types.ObjectId(params.facultyId)];
        }
    }

    return userIds;
}

async function buildReservationFilter(params) {
    const filter = {
        travelDate: {
            $gte: getTravelDayStart(params.from),
            $lte: getTravelDayStart(params.to)
        }
    };

    if (params.direction) {
        filter.direction = params.direction;
    }

    if (params.seatNumber) {
        filter.seatNumber = Number(params.seatNumber);
    }

    if (params.tripId) {
        filter.trip = new mongoose.Types.ObjectId(params.tripId);
    }

    if (params.routeId) {
        const schedules = await Schedule.find({
            route: new mongoose.Types.ObjectId(params.routeId)
        })
            .select("_id")
            .lean();

        let scheduleIds = schedules.map(function (schedule) {
            return schedule._id;
        });

        if (params.scheduleId) {
            scheduleIds = scheduleIds.filter(function (id) {
                return id.toString() === params.scheduleId.toLowerCase();
            });
        }

        if (scheduleIds.length === 0) {
            return { empty: true };
        }

        filter.schedule = { $in: scheduleIds };
    } else if (params.scheduleId) {
        filter.schedule = new mongoose.Types.ObjectId(params.scheduleId);
    }

    const facultyIds = await findFacultyIds(params);

    if (facultyIds) {
        if (facultyIds.length === 0) {
            return { empty: true };
        }

        filter.faculty = { $in: facultyIds };
    }

    return { filter };
}

async function getReservationSummary(filter) {
    const results = await FacultyReservation.aggregate([
        { $match: filter },
        { $group: { _id: "$status", count: { $sum: 1 } } }
    ]);

    const summary = { active: 0, cancelled: 0, total: 0 };

    for (const result of results) {
        if (RESERVATION_STATUSES.includes(result._id)) {
            summary[result._id] = result.count;
        }
    }

    summary.total = summary.active + summary.cancelled;

    return summary;
}

function formatRouteSummary(route) {
    return route
        ? {
              id: route._id,
              routeNumber: route.routeNumber,
              routeName: route.routeName
          }
        : null;
}

function formatBusSummary(bus) {
    return bus
        ? {
              id: bus._id,
              busNumber: bus.busNumber,
              busName: bus.busName
          }
        : null;
}

function getTripLinkStatus(reservation, trip) {
    if (!reservation.trip) {
        return "unlinked";
    }

    return trip ? "linked" : "missing";
}

function formatReservation(reservation, maps) {
    const faculty = reservation.faculty
        ? maps.users.get(reservation.faculty.toString())
        : null;

    const schedule = reservation.schedule
        ? maps.schedules.get(reservation.schedule.toString())
        : null;

    const trip = reservation.trip
        ? maps.trips.get(reservation.trip.toString())
        : null;

    return {
        id: reservation._id,
        recordKind: "faculty_reservation",
        status: reservation.status,
        seatNumber: reservation.seatNumber,
        travelDate: reservation.travelDate.toISOString().slice(0, 10),
        direction: reservation.direction,
        departureTime: reservation.departureTime,
        reservedAt: reservation.createdAt || null,
        cancelledAt: reservation.cancelledAt || null,
        faculty: faculty
            ? {
                  id: faculty._id,
                  name: faculty.name,
                  email: faculty.email,
                  role: faculty.role
              }
            : null,
        scheduleId: reservation.schedule || null,
        schedule: schedule
            ? {
                  id: schedule._id,
                  direction: schedule.direction,
                  departureTime: schedule.departureTime,
                  dayType: schedule.dayType,
                  isActive: schedule.isActive,
                  route: formatRouteSummary(schedule.route),
                  bus: formatBusSummary(schedule.bus)
              }
            : null,
        tripLinkStatus: getTripLinkStatus(reservation, trip),
        tripId: reservation.trip || null,
        trip: trip
            ? {
                  id: trip._id,
                  travelDate: trip.travelDate.toISOString().slice(0, 10),
                  departureTime: trip.departureTime,
                  direction: trip.direction,
                  status: trip.status,
                  route: formatRouteSummary(trip.route),
                  bus: formatBusSummary(trip.bus)
              }
            : null
    };
}

async function buildReservationRecords(reservations) {
    if (reservations.length === 0) {
        return [];
    }

    const facultyIds = collectIds(reservations, [
        function (reservation) {
            return reservation.faculty;
        }
    ]);

    const scheduleIds = collectIds(reservations, [
        function (reservation) {
            return reservation.schedule;
        }
    ]);

    const tripIds = collectIds(reservations, [
        function (reservation) {
            return reservation.trip;
        }
    ]);

    const [users, schedules, trips] = await Promise.all([
        User.find({ _id: { $in: facultyIds } })
            .select("name email role")
            .lean(),
        Schedule.find({ _id: { $in: scheduleIds } })
            .select("route bus direction departureTime dayType isActive")
            .populate("route", "routeNumber routeName")
            .populate("bus", "busNumber busName")
            .lean(),
        Trip.find({ _id: { $in: tripIds } })
            .select("route bus travelDate departureTime direction status")
            .populate("route", "routeNumber routeName")
            .populate("bus", "busNumber busName")
            .lean()
    ]);

    const maps = {
        users: toMap(users),
        schedules: toMap(schedules),
        trips: toMap(trips)
    };

    return reservations.map(function (reservation) {
        return formatReservation(reservation, maps);
    });
}

async function getFacultyReservationRecords(req, res, next) {
    try {
        const parsed = parseReservationQuery(req.query, true);

        if (parsed.error) {
            return res.status(400).json({
                success: false,
                message: parsed.error
            });
        }

        const params = parsed.params;
        const built = await buildReservationFilter(params);

        let rows = [];
        let total = 0;
        let reservationSummary = { active: 0, cancelled: 0, total: 0 };

        if (!built.empty) {
            const listFilter = params.status
                ? { ...built.filter, status: params.status }
                : built.filter;

            const [pageRows, pageTotal, summary] = await Promise.all([
                FacultyReservation.find(listFilter)
                    .sort(RESERVATION_SORT)
                    .skip((params.page - 1) * params.limit)
                    .limit(params.limit)
                    .lean(),
                FacultyReservation.countDocuments(listFilter),
                getReservationSummary(built.filter)
            ]);

            rows = pageRows;
            total = pageTotal;
            reservationSummary = summary;
        }

        const reservations = await buildReservationRecords(rows);

        return res.status(200).json({
            success: true,
            recordsBasis: RESERVATIONS_BASIS,
            count: reservations.length,
            range: { from: params.from, to: params.to },
            pagination: {
                page: params.page,
                limit: params.limit,
                total,
                totalPages: Math.ceil(total / params.limit)
            },
            reservationSummary,
            summaryBasis: RESERVATION_SUMMARY_BASIS,
            reservations
        });
    } catch (error) {
        return next(error);
    }
}

function buildReservationCsv(records) {
    const header = [
        "Reservation ID",
        "Status",
        "Faculty Name",
        "Faculty Email",
        "Travel Date",
        "Direction",
        "Departure Time",
        "Seat Number",
        "Reserved At (Dhaka)",
        "Cancelled At (Dhaka)",
        "Schedule ID",
        "Schedule Route Number",
        "Schedule Route Name",
        "Schedule Bus Number",
        "Trip ID",
        "Trip Link Status",
        "Trip Status",
        "Trip Route Number",
        "Trip Bus Number"
    ];

    const lines = [header.map(toCsvCell).join(",")];

    for (const record of records) {
        const schedule = record.schedule;
        const trip = record.trip;

        const cells = [
            record.id,
            record.status,
            record.faculty ? record.faculty.name : "",
            record.faculty ? record.faculty.email : "",
            record.travelDate,
            record.direction,
            record.departureTime,
            record.seatNumber,
            record.reservedAt
                ? formatBangladeshDateTime(record.reservedAt)
                : "",
            record.cancelledAt
                ? formatBangladeshDateTime(record.cancelledAt)
                : "",
            record.scheduleId,
            schedule && schedule.route ? schedule.route.routeNumber : "",
            schedule && schedule.route ? schedule.route.routeName : "",
            schedule && schedule.bus ? schedule.bus.busNumber : "",
            record.tripId,
            record.tripLinkStatus,
            trip ? trip.status : "",
            trip && trip.route ? trip.route.routeNumber : "",
            trip && trip.bus ? trip.bus.busNumber : ""
        ];

        lines.push(cells.map(toCsvCell).join(","));
    }

    return `﻿${lines.join("\r\n")}\r\n`;
}

async function exportFacultyReservationRecords(req, res, next) {
    try {
        const parsed = parseReservationQuery(req.query, false);

        if (parsed.error) {
            return res.status(400).json({
                success: false,
                message: parsed.error
            });
        }

        const params = parsed.params;
        const built = await buildReservationFilter(params);

        let rows = [];

        if (!built.empty) {
            const listFilter = params.status
                ? { ...built.filter, status: params.status }
                : built.filter;

            rows = await FacultyReservation.find(listFilter)
                .sort(RESERVATION_SORT)
                .limit(EXPORT_LIMIT + 1)
                .lean();
        }

        if (rows.length > EXPORT_LIMIT) {
            return res.status(400).json({
                success: false,
                message: `Export is limited to ${EXPORT_LIMIT} records. Narrow the filters and try again`
            });
        }

        const records = await buildReservationRecords(rows);

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="transportx-faculty-reservations-${getBangladeshToday()}.csv"`
        );
        res.setHeader("Cache-Control", "no-store");

        return res.status(200).send(buildReservationCsv(records));
    } catch (error) {
        return next(error);
    }
}

const SUMMARY_BASIS =
    "Actual trip-linked student boarding records grouped by the trip's travel date, bus and route. Boardings on trips cancelled afterwards are included. Faculty, legacy and orphaned boardings and faculty reservations are excluded.";

function createStatusCounts() {
    return {
        scheduled: 0,
        boarding: 0,
        in_progress: 0,
        completed: 0,
        cancelled: 0,
        total: 0
    };
}

function addToGroup(groups, key, boardings) {
    const group = groups.get(key) || { boardings: 0, trips: 0 };

    group.boardings += boardings;
    group.trips += 1;
    groups.set(key, group);
}

function sortGroups(entries) {
    return entries.sort(function (first, second) {
        if (second.boardings !== first.boardings) {
            return second.boardings - first.boardings;
        }

        return second.trips - first.trips;
    });
}

function parseSummaryQuery(query) {
    const read = readQueryValues(query, ["from", "to", "direction"]);

    if (read.error) {
        return { error: read.error };
    }

    const values = read.values;

    if (values.direction && !DIRECTIONS.includes(values.direction)) {
        return { error: "Invalid trip direction" };
    }

    const range = parseDateRange(values.from, values.to, true);

    if (range.error) {
        return { error: range.error };
    }

    return { range, direction: values.direction };
}

async function computeBoardingSummary(range, direction) {
    const tripFilter = {
        travelDate: {
            $gte: getTravelDayStart(range.from),
            $lte: getTravelDayStart(range.to)
        }
    };

    if (direction) {
        tripFilter.direction = direction;
    }

    const trips = await Trip.find(tripFilter)
        .select("route bus travelDate status")
        .lean();

    const boardingCounts = new Map();

    if (trips.length > 0) {
        const grouped = await Boarding.aggregate([
            {
                $match: {
                    trip: {
                        $in: trips.map(function (trip) {
                            return trip._id;
                        })
                    },
                    passengerType: { $ne: "faculty" }
                }
            },
            { $group: { _id: "$trip", count: { $sum: 1 } } }
        ]);

        for (const row of grouped) {
            boardingCounts.set(row._id.toString(), row.count);
        }
    }

    const dailyMap = new Map();
    const busGroups = new Map();
    const routeGroups = new Map();
    const tripStatusCounts = createStatusCounts();
    const boardingsByTripStatus = createStatusCounts();
    let studentBoardings = 0;
    let tripsWithBoardings = 0;

    for (let day = 0; day < getDayCount(range.from, range.to); day += 1) {
        const date = new Date(
            getTravelDayStart(range.from).getTime() + day * DAY_MS
        )
            .toISOString()
            .slice(0, 10);

        dailyMap.set(date, {
            date,
            boardings: 0,
            trips: 0,
            tripsWithBoardings: 0
        });
    }

    for (const trip of trips) {
        const boardings = boardingCounts.get(trip._id.toString()) || 0;
        const date = trip.travelDate.toISOString().slice(0, 10);
        const day = dailyMap.get(date);

        studentBoardings += boardings;

        if (boardings > 0) {
            tripsWithBoardings += 1;
        }

        if (day) {
            day.boardings += boardings;
            day.trips += 1;

            if (boardings > 0) {
                day.tripsWithBoardings += 1;
            }
        }

        if (trip.status in tripStatusCounts) {
            tripStatusCounts[trip.status] += 1;
            boardingsByTripStatus[trip.status] += boardings;
        }

        tripStatusCounts.total += 1;
        boardingsByTripStatus.total += boardings;

        addToGroup(
            busGroups,
            trip.bus ? trip.bus.toString() : "",
            boardings
        );

        addToGroup(
            routeGroups,
            trip.route ? trip.route.toString() : "",
            boardings
        );
    }

    const busIds = [...busGroups.keys()].filter(Boolean);
    const routeIds = [...routeGroups.keys()].filter(Boolean);

    const [buses, routes, otherRecordCounts] = await Promise.all([
        busIds.length > 0
            ? Bus.find({ _id: { $in: busIds } })
                  .select("busNumber busName")
                  .lean()
            : [],
        routeIds.length > 0
            ? Route.find({ _id: { $in: routeIds } })
                  .select("routeNumber routeName")
                  .lean()
            : [],
        getOtherRecordCounts()
    ]);

    const busMap = toMap(buses);
    const routeMap = toMap(routes);

    const byBus = sortGroups(
        [...busGroups.entries()].map(function ([id, group]) {
            return {
                id: id || null,
                bus: formatBusSummary(busMap.get(id)),
                boardings: group.boardings,
                trips: group.trips
            };
        })
    );

    const byRoute = sortGroups(
        [...routeGroups.entries()].map(function ([id, group]) {
            return {
                id: id || null,
                route: formatRouteSummary(routeMap.get(id)),
                boardings: group.boardings,
                trips: group.trips
            };
        })
    );

    return {
        basis: SUMMARY_BASIS,
        range: { from: range.from, to: range.to },
        direction: direction || null,
        totals: {
            studentBoardings,
            tripsInRange: trips.length,
            tripsWithBoardings
        },
        tripStatusCounts,
        boardingsByTripStatus,
        daily: [...dailyMap.values()],
        byBus,
        byRoute,
        otherRecordCounts
    };
}

async function getBoardingSummary(req, res, next) {
    try {
        const parsed = parseSummaryQuery(req.query);

        if (parsed.error) {
            return res.status(400).json({
                success: false,
                message: parsed.error
            });
        }

        const summary = await computeBoardingSummary(
            parsed.range,
            parsed.direction
        );

        return res.status(200).json({
            success: true,
            ...summary
        });
    } catch (error) {
        return next(error);
    }
}

function formatBangladeshDate(date) {
    return formatBangladeshDateTime(date).slice(0, 10);
}

function buildStudentCsv(students, stats, params) {
    const header = [
        "Student Name",
        "Email",
        "Student ID",
        "Account Status",
        "Transport Eligible",
        "Eligibility Semester",
        "Eligible Until (Dhaka)",
        "Actual Boardings",
        "Last Boarded At (Dhaka)",
        "Boardings Counted"
    ];

    const basis = params.from
        ? `Travel dates ${params.from} to ${params.to}`
        : "All dates";

    const lines = [header.map(toCsvCell).join(",")];

    for (const student of students) {
        const eligibility = student.transportEligibility || {};
        const stat = stats.get(student._id.toString());

        const cells = [
            student.name,
            student.email,
            student.studentId || "",
            student.isActive === false ? "Inactive" : "Active",
            eligibility.isEligible === true ? "Yes" : "No",
            eligibility.semester || "",
            eligibility.validUntil
                ? formatBangladeshDate(eligibility.validUntil)
                : "",
            stat ? stat.total : 0,
            stat && stat.lastBoardedAt
                ? formatBangladeshDateTime(stat.lastBoardedAt)
                : "",
            basis
        ];

        lines.push(cells.map(toCsvCell).join(","));
    }

    return `\uFEFF${lines.join("\r\n")}\r\n`;
}

async function exportStudentRecords(req, res, next) {
    try {
        const parsed = parseStudentQuery(req.query);

        if (parsed.error) {
            return res.status(400).json({
                success: false,
                message: parsed.error
            });
        }

        const params = parsed.params;

        const students = await User.find(buildStudentFilter(params))
            .select("name email studentId isActive transportEligibility")
            .sort({ name: 1, _id: 1 })
            .limit(EXPORT_LIMIT + 1)
            .lean();

        if (students.length > EXPORT_LIMIT) {
            return res.status(400).json({
                success: false,
                message: `Export is limited to ${EXPORT_LIMIT} records. Narrow the filters and try again`
            });
        }

        const stats = await getBoardingStats(
            students.map(function (student) {
                return student._id;
            }),
            params
        );

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="transportx-student-records-${getBangladeshToday()}.csv"`
        );
        res.setHeader("Cache-Control", "no-store");

        return res.status(200).send(buildStudentCsv(students, stats, params));
    } catch (error) {
        return next(error);
    }
}

async function getStudentAccountTotals() {
    const [total, eligible, active] = await Promise.all([
        User.countDocuments(buildStudentFilter({})),
        User.countDocuments(buildStudentFilter({ eligible: true })),
        User.countDocuments(buildStudentFilter({ active: true }))
    ]);

    return {
        total,
        eligible,
        notEligible: total - eligible,
        active,
        inactive: total - active
    };
}

async function getReservationTotals(range, direction) {
    const built = await buildReservationFilter({
        from: range.from,
        to: range.to,
        direction
    });

    if (built.empty) {
        return { active: 0, cancelled: 0, total: 0 };
    }

    return getReservationSummary(built.filter);
}

function buildMonitoringCsv(report) {
    const summary = report.summary;
    const students = report.students;
    const reservations = report.reservations;
    const rows = [];

    function addRow(cells) {
        rows.push(cells.map(toCsvCell).join(","));
    }

    function addBlank() {
        rows.push("");
    }

    function addSection(title, columns) {
        if (rows.length > 0) {
            addBlank();
        }

        addRow([title]);

        if (columns) {
            addRow(columns);
        }
    }

    addRow(["DIU TransportX - Monitoring & Reports"]);
    addRow(["Generated At (Dhaka)", formatBangladeshDateTime(new Date())]);
    addRow(["Travel Date From", summary.range.from]);
    addRow(["Travel Date To", summary.range.to]);
    addRow([
        "Direction",
        summary.direction === "to_diu"
            ? "To DIU"
            : summary.direction === "from_diu"
              ? "From DIU"
              : "All directions"
    ]);

    addSection(
        "STUDENT ACCOUNTS (current figures, not affected by the date range or direction)",
        ["Metric", "Count"]
    );
    addRow(["Registered students", students.total]);
    addRow(["Eligible students", students.eligible]);
    addRow(["Not eligible students", students.notEligible]);
    addRow(["Active accounts", students.active]);
    addRow(["Inactive accounts", students.inactive]);

    addSection("STUDENT BOARDINGS", ["Metric", "Count"]);
    addRow(["Basis", summary.basis]);
    addRow(["Student boardings", summary.totals.studentBoardings]);
    addRow(["Trips in range", summary.totals.tripsInRange]);
    addRow(["Trips with boardings", summary.totals.tripsWithBoardings]);

    addSection("TRIP STATUS AND ACTUAL STUDENT BOARDINGS", [
        "Trip Status",
        "Trips",
        "Student Boardings"
    ]);

    for (const status of TRIP_STATUSES) {
        addRow([
            status,
            summary.tripStatusCounts[status],
            summary.boardingsByTripStatus[status]
        ]);
    }

    addRow([
        "total",
        summary.tripStatusCounts.total,
        summary.boardingsByTripStatus.total
    ]);

    addSection("DAILY STUDENT BOARDINGS (by travel date)", [
        "Travel Date",
        "Trips",
        "Trips With Boardings",
        "Student Boardings"
    ]);

    for (const day of summary.daily) {
        addRow([day.date, day.trips, day.tripsWithBoardings, day.boardings]);
    }

    addSection("STUDENT BOARDINGS BY BUS", [
        "Bus Number",
        "Bus Name",
        "Trips",
        "Student Boardings"
    ]);

    for (const entry of summary.byBus) {
        addRow([
            entry.bus ? entry.bus.busNumber : "Bus not found",
            entry.bus ? entry.bus.busName : "",
            entry.trips,
            entry.boardings
        ]);
    }

    addSection("STUDENT BOARDINGS BY ROUTE", [
        "Route Number",
        "Route Name",
        "Trips",
        "Student Boardings"
    ]);

    for (const entry of summary.byRoute) {
        addRow([
            entry.route ? entry.route.routeNumber : "Route not found",
            entry.route ? entry.route.routeName : "",
            entry.trips,
            entry.boardings
        ]);
    }

    addSection(
        "OTHER BOARDING RECORDS (all-time counts, not part of the student boardings above)",
        ["Record Type", "Count"]
    );
    addRow(["Legacy boardings (no trip)", summary.otherRecordCounts.legacy]);
    addRow([
        "Orphaned boardings (trip missing)",
        summary.otherRecordCounts.orphaned
    ]);
    addRow(["Faculty boarding events", summary.otherRecordCounts.faculty]);

    addSection(
        "FACULTY SEAT RESERVATIONS (separate from student boardings)",
        ["Metric", "Count"]
    );
    addRow(["Basis", `${RESERVATION_SUMMARY_BASIS} ${RESERVATIONS_BASIS}`]);
    addRow(["Active reservations", reservations.active]);
    addRow(["Cancelled reservations", reservations.cancelled]);
    addRow(["Total reservations", reservations.total]);

    return `\uFEFF${rows.join("\r\n")}\r\n`;
}

async function exportMonitoringReport(req, res, next) {
    try {
        const parsed = parseSummaryQuery(req.query);

        if (parsed.error) {
            return res.status(400).json({
                success: false,
                message: parsed.error
            });
        }

        const [summary, students, reservations] = await Promise.all([
            computeBoardingSummary(parsed.range, parsed.direction),
            getStudentAccountTotals(),
            getReservationTotals(parsed.range, parsed.direction)
        ]);

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="transportx-monitoring-report-${getBangladeshToday()}.csv"`
        );
        res.setHeader("Cache-Control", "no-store");

        return res
            .status(200)
            .send(buildMonitoringCsv({ summary, students, reservations }));
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    getStudentRecords,
    getBoardingRecords,
    exportBoardingRecords,
    getFacultyReservationRecords,
    exportFacultyReservationRecords,
    getBoardingSummary,
    exportStudentRecords,
    exportMonitoringReport
};