const { after, before, beforeEach, describe, mock, test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

process.env.JWT_SECRET = "test-secret-only";
mongoose.set("autoIndex", false);
mongoose.set("autoCreate", false);
mongoose.set("bufferCommands", false);

const models = {
    Boarding: require("../models/Boarding"),
    Bus: require("../models/Bus"),
    Destination: require("../models/Destination"),
    FacultyReservation: require("../models/FacultyReservation"),
    Route: require("../models/Route"),
    Schedule: require("../models/Schedule"),
    Trip: require("../models/Trip"),
    User: require("../models/User")
};

const { ObjectId } = mongoose.Types;
const MONDAY = "2031-01-06";
const FRIDAY = "2031-01-10";

let data;
let people;
let toDiuRoute;
let bothWaysRoute;
let legacyRoute;
let busA;
let busB;
let server;
let serverErrors;

function clone(value) {
    if (Array.isArray(value)) return value.map(clone);
    if (value instanceof Date) return new Date(value);
    if (value && typeof value === "object" && !(value instanceof ObjectId)) {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)]));
    }
    return value;
}

function matches(document, filter) {
    return Object.entries(filter).every(function ([field, expected]) {
        const actual = String(document[field]);

        if (expected && expected.$ne) return actual !== String(expected.$ne);
        if (expected && expected.$in) return expected.$in.some((item) => String(item) === actual);

        return actual === String(expected);
    });
}

function useMemoryCollection(name, collection) {
    const select = (filter) => data[name].filter((item) => matches(item, filter));

    collection.findOne = async (filter) => clone(select(filter)[0] || null);
    collection.find = (filter) => ({ toArray: async () => select(filter).map(clone) });
    collection.countDocuments = async (filter) => select(filter).length;
    collection.distinct = async (field, filter) => select(filter).map((item) => item[field]);
    collection.aggregate = () => ({ toArray: async () => [] });
    collection.insertOne = async (document) => {
        data[name].push(clone(document));
        return { acknowledged: true, insertedId: document._id };
    };
    collection.updateOne = async (filter, update) => {
        const document = select(filter)[0];
        if (document) Object.assign(document, clone(update.$set || {}));
        return { acknowledged: true, matchedCount: document ? 1 : 0, modifiedCount: document ? 1 : 0 };
    };
}

async function api(method, path, body, user = people.admin) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
        method,
        headers: {
            ...(body === undefined ? {} : { "Content-Type": "application/json" }),
            cookie: `transportx_token=${jwt.sign({ id: String(user._id) }, process.env.JWT_SECRET)}`
        },
        body: body === undefined ? undefined : JSON.stringify(body)
    });

    return { status: response.status, body: await response.json() };
}

function add(name, fields) {
    const document = { _id: new ObjectId(), isActive: true, __v: 0, ...fields };
    data[name].push(document);
    return document;
}

function addRoute(routeNumber, directionNames) {
    const home = { _id: new ObjectId(), name: "Home", isCampus: false };
    const campus = { _id: new ObjectId(), name: "DIU", isCampus: true };
    const sequences = {
        to_diu: [{ stop: home._id, stopFunction: "pickup" }, { stop: campus._id, stopFunction: "dropoff" }],
        from_diu: [{ stop: campus._id, stopFunction: "pickup" }, { stop: home._id, stopFunction: "dropoff" }]
    };

    return add("Route", {
        routeNumber,
        routeName: `Sample ${routeNumber}`,
        routeDetails: ["Home", "DIU"],
        ...(directionNames.length === 0 ? {} : {
            stops: [home, campus],
            directions: Object.fromEntries(directionNames.map((name) => [name, sequences[name]]))
        })
    });
}

function addSchedule(fields = {}) {
    return add("Schedule", {
        route: toDiuRoute._id,
        bus: busA._id,
        direction: "to_diu",
        departureTime: "07:30",
        dayType: "regular",
        facultyEligible: true,
        ...fields
    });
}

function addReservation(schedule, status) {
    return add("FacultyReservation", {
        faculty: people.faculty._id,
        schedule: schedule._id,
        trip: null,
        travelDate: new Date(`${MONDAY}T00:00:00.000Z`),
        direction: schedule.direction,
        departureTime: schedule.departureTime,
        seatNumber: 1,
        status,
        cancelledAt: status === "cancelled" ? new Date() : null
    });
}

const scheduleBody = (fields = {}) => ({
    route: String(toDiuRoute._id),
    bus: String(busA._id),
    direction: "to_diu",
    departureTime: "07:30",
    dayType: "regular",
    facultyEligible: true,
    ...fields
});
const createSchedule = (fields) => api("POST", "/schedules", scheduleBody(fields));
const updateSchedule = (schedule, body) => api("PATCH", `/schedules/${schedule._id}`, body);
const generateTrips = (travelDate = MONDAY) => api("POST", "/trips/generate", { travelDate });
const savedSchedule = (schedule) => data.Schedule.find((item) => item._id.equals(schedule._id));

function assertRejected(result, status, message) {
    assert.equal(result.status, status, result.body.message);
    assert.equal(result.body.success, false);
    assert.match(result.body.message, message);
}

before(async function () {
    for (const [name, model] of Object.entries(models)) {
        useMemoryCollection(name, model.collection);
    }

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api/schedules", require("../routers/scheduleRoutes"));
    app.use("/api/trips", require("../routers/tripRoutes"));
    app.use("/api/buses", require("../routers/busRoutes"));
    app.use("/api/faculty-reservations", require("../routers/facultyReservationRoutes"));
    app.use(function (error, req, res, next) {
        serverErrors.push(error);
        res.status(error.statusCode || 500).json({ success: false, message: error.message });
    });

    await new Promise((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
});

after(() => server.close());

beforeEach(function () {
    serverErrors = [];
    data = Object.fromEntries(Object.keys(models).map((name) => [name, []]));
    people = Object.fromEntries(["admin", "driver", "faculty", "student"].map((role) => [
        role,
        add("User", { name: `Sample ${role}`, email: `${role}@example.test`, role })
    ]));
    people.student.studentId = "S-1";
    people.student.transportEligibility = { isEligible: true };
    toDiuRoute = addRoute("T1", ["to_diu"]);
    bothWaysRoute = addRoute("T2", ["to_diu", "from_diu"]);
    legacyRoute = addRoute("T3", []);
    busA = add("Bus", { busNumber: "BUS-A", busName: "Bus A", totalSeats: 40, reservedSeats: 6, studentOccupancy: 0, assignedDriver: people.driver._id, qrToken: "a".repeat(64) });
    busB = add("Bus", { busNumber: "BUS-B", busName: "Bus B", totalSeats: 40, reservedSeats: 6, studentOccupancy: 0, assignedDriver: null, qrToken: "b".repeat(64) });
});

describe("duplicate active schedules (mocked database)", function () {
    test("creating a duplicate is rejected, even on another route", async function () {
        const existing = addSchedule();
        const before = clone(existing);

        for (const route of [toDiuRoute, bothWaysRoute]) {
            assertRejected(
                await createSchedule({ route: String(route._id) }),
                409,
                /^Bus BUS-A already has an active schedule at 07:30 on regular days for route T1 \(Sample T1\)$/
            );
        }

        assert.deepEqual(data.Schedule, [before]);
    });

    test("updating into a conflict is rejected for bus, time and day type", async function () {
        addSchedule();

        for (const [field, different, conflicting] of [
            ["bus", busB._id, String(busA._id)],
            ["departureTime", "08:00", "07:30"],
            ["dayType", "friday", "regular"]
        ]) {
            const schedule = addSchedule({ [field]: different });
            const before = clone(schedule);

            assertRejected(await updateSchedule(schedule, { [field]: conflicting }), 409, /already has an active schedule/);
            assert.deepEqual(savedSchedule(schedule), before);
        }
    });

    test("a schedule does not conflict with itself", async function () {
        const schedule = addSchedule();

        assert.equal((await updateSchedule(schedule, { facultyEligible: false })).status, 200);
        assert.equal(savedSchedule(schedule).facultyEligible, false);
        assert.equal((await updateSchedule(schedule, scheduleBody())).status, 200);
        assert.equal(savedSchedule(schedule).facultyEligible, true);
    });

    test("inactive schedules do not block creating or updating", async function () {
        addSchedule({ isActive: false });

        assert.equal((await createSchedule()).status, 201);

        addSchedule({ isActive: false, departureTime: "09:00" });
        const schedule = addSchedule({ departureTime: "10:00" });
        assert.equal((await updateSchedule(schedule, { departureTime: "09:00" })).status, 200);
    });

    test("a different bus, departure time or day type is allowed", async function () {
        addSchedule();

        for (const fields of [{ bus: String(busB._id) }, { departureTime: "07:31" }, { dayType: "friday" }]) {
            const result = await createSchedule(fields);
            assert.equal(result.status, 201, result.body.message);
        }
    });

    test("trip generation names the conflict when old duplicates exist", async function () {
        const first = addSchedule();
        const second = addSchedule({ route: bothWaysRoute._id });
        const result = await generateTrips();

        assert.equal(result.status, 201);
        assert.equal(result.body.createdCount, 1);
        assert.equal(result.body.skippedCount, 1);
        assert.deepEqual(result.body.skippedTrips, [{
            scheduleId: String(second._id),
            reason: "Another trip uses the same bus at this departure time: bus BUS-A at 07:30",
            conflictingScheduleId: String(first._id)
        }]);

        const repeated = await generateTrips();
        assert.deepEqual(repeated.body.skippedTrips.map((item) => item.reason), [
            "Trip already exists",
            "Another trip uses the same bus at this departure time: bus BUS-A at 07:30"
        ]);
        assert.equal(repeated.body.skippedTrips[1].conflictingScheduleId, String(first._id));
        assert.equal(data.Trip.length, 1);
    });
});

describe("configured route directions (mocked database)", function () {
    test("configured directions can be scheduled", async function () {
        assert.equal((await createSchedule()).status, 201);
        assert.equal((await createSchedule({
            route: String(bothWaysRoute._id),
            direction: "from_diu",
            departureTime: "16:20"
        })).status, 201);
        assert.equal(data.Schedule.length, 2);
    });

    test("an unconfigured direction is rejected and names the route", async function () {
        assertRejected(
            await createSchedule({ direction: "from_diu" }),
            400,
            /^Route T1 \(Sample T1\) does not have a valid from_diu direction configured$/
        );
        assertRejected(await createSchedule({ route: String(legacyRoute._id) }), 400, /Route T3 .* to_diu/);
        assert.equal(data.Schedule.length, 0);
    });

    test("a missing or malformed direction is rejected", async function () {
        assertRejected(await createSchedule({ direction: undefined }), 400, /direction.*required/);

        for (const direction of [null, "", "sideways", ["to_diu"], { $ne: null }]) {
            assertRejected(await createSchedule({ direction }), 400, /Invalid direction/);
        }

        assert.equal(data.Schedule.length, 0);
    });

    for (const [name, breakRoute] of [
        ["null", (route) => { route.directions.to_diu = null; }],
        ["empty", (route) => { route.directions.to_diu = []; }],
        ["pointing to an unknown stop", (route) => { route.directions.to_diu[0].stop = new ObjectId(); }],
        ["not ending at DIU", (route) => { route.directions.to_diu.reverse(); }],
        ["without a campus stop", (route) => { route.stops[1].isCampus = false; }]
    ]) {
        test(`a saved direction that is ${name} is treated as not configured`, async function () {
            breakRoute(toDiuRoute);
            addSchedule({ departureTime: "09:00" });

            assertRejected(await createSchedule(), 400, /valid to_diu direction/);
            assert.equal((await generateTrips()).body.createdCount, 0);
            assert.equal(data.Trip.length, 0);
        });
    }

    test("updating to an unconfigured direction or route is rejected", async function () {
        const schedule = addSchedule();
        const returning = addSchedule({ route: bothWaysRoute._id, direction: "from_diu", departureTime: "16:20" });
        const before = clone(data.Schedule);

        assertRejected(await updateSchedule(schedule, { direction: "from_diu" }), 400, /Route T1 .* from_diu/);
        assertRejected(await updateSchedule(schedule, { route: String(legacyRoute._id) }), 400, /Route T3 .* to_diu/);
        assertRejected(await updateSchedule(returning, { route: String(toDiuRoute._id) }), 400, /Route T1 .* from_diu/);
        assert.deepEqual(data.Schedule, before);
    });

    test("unrelated edits still work on an old unconfigured direction", async function () {
        const schedule = addSchedule({ direction: "from_diu" });

        assert.equal((await updateSchedule(schedule, { departureTime: "08:15" })).status, 200);
        assert.equal((await updateSchedule(schedule, scheduleBody({
            direction: "from_diu",
            departureTime: "08:30",
            facultyEligible: false
        }))).status, 200);
        assert.equal(savedSchedule(schedule).departureTime, "08:30");
        assert.equal(savedSchedule(schedule).direction, "from_diu");
    });

    test("trip generation skips invalid directions and continues", async function () {
        const invalid = addSchedule({ direction: "from_diu" });
        const sameSlot = addSchedule();
        const returning = addSchedule({ route: bothWaysRoute._id, bus: busB._id, direction: "from_diu" });
        const result = await generateTrips();

        assert.equal(result.status, 201);
        assert.deepEqual(result.body.skippedTrips, [{
            scheduleId: String(invalid._id),
            reason: "Route T1 (Sample T1) does not have a valid from_diu direction configured"
        }]);
        assert.equal(result.body.createdCount, 2);
        assert.deepEqual(data.Trip.map((trip) => String(trip.schedule)), [String(sameSlot._id), String(returning._id)]);
        assert.deepEqual(data.Trip[0].routeSnapshot, { routeNumber: "T1", routeName: "Sample T1" });
        assert.equal(String(data.Trip[0].driver), String(people.driver._id));
    });
});

describe("direction changes with faculty reservations (mocked database)", function () {
    for (const status of ["active", "cancelled"]) {
        test(`a direction change is rejected when a ${status} reservation exists`, async function () {
            const schedule = addSchedule({ route: bothWaysRoute._id });
            addReservation(schedule, status);
            const before = clone(data);

            assertRejected(
                await updateSchedule(schedule, { direction: "from_diu" }),
                409,
                /^Schedule direction cannot be changed because faculty reservations are associated with this schedule$/
            );
            assert.deepEqual(data, before);
        });
    }

    test("a direction change succeeds without reservations for this schedule", async function () {
        const schedule = addSchedule({ route: bothWaysRoute._id });
        addReservation(addSchedule({ departureTime: "09:00" }), "active");

        const result = await updateSchedule(schedule, { direction: "from_diu" });
        assert.equal(result.status, 200, result.body.message);
        assert.equal(savedSchedule(schedule).direction, "from_diu");
    });

    test("unrelated fields can be updated when reservations exist", async function () {
        const schedule = addSchedule();
        addReservation(schedule, "active");
        const before = clone(data.FacultyReservation);

        assert.equal((await updateSchedule(schedule, { bus: String(busB._id) })).status, 200);
        assert.equal((await updateSchedule(schedule, scheduleBody({ departureTime: "08:00" }))).status, 200);
        assert.equal(savedSchedule(schedule).departureTime, "08:00");
        assert.deepEqual(data.FacultyReservation, before);
    });

    test("partial or manipulated requests cannot bypass the check", async function () {
        const schedule = addSchedule({ route: bothWaysRoute._id });
        addReservation(schedule, "active");
        const before = clone(data);

        for (const extra of [
            {},
            { currentDirection: "from_diu", hasReservations: false, force: true },
            { _id: String(new ObjectId()), schedule: String(new ObjectId()) },
            { route: String(bothWaysRoute._id), bus: String(busB._id), departureTime: "20:00", dayType: "friday" },
            { isActive: false, facultyReservations: [] }
        ]) {
            assertRejected(await updateSchedule(schedule, { direction: "from_diu", ...extra }), 409, /faculty reservations/);
        }

        for (const direction of [null, ["from_diu"], { $set: "from_diu" }]) {
            assertRejected(await updateSchedule(schedule, { direction }), 400, /Invalid direction/);
        }

        assert.deepEqual(data, before);
    });
});

describe("daily workflow regression (mocked database)", function () {
    test("schedule, trip, dashboards, reservation and QR boarding still work together", async function (context) {
        mock.timers.enable({ apis: ["Date"], now: new Date(`${MONDAY}T00:00:00.000Z`) });
        context.after(() => mock.timers.reset());

        assert.equal((await createSchedule()).status, 201);
        assert.equal((await createSchedule({ dayType: "friday" })).status, 201);

        const generated = await generateTrips();
        assert.equal(generated.body.createdCount, 1);
        assert.deepEqual(generated.body.skippedTrips, []);
        assert.equal((await generateTrips(FRIDAY)).body.createdCount, 1);
        const trip = generated.body.trips[0];

        const studentTrips = await api("GET", "/buses/student/trips/today", undefined, people.student);
        assert.equal(studentTrips.status, 200, studentTrips.body.message);
        assert.equal(studentTrips.body.trips.length, 1);

        const facultyTrips = await api("GET", "/faculty-reservations/trips/today", undefined, people.faculty);
        assert.equal(facultyTrips.status, 200, facultyTrips.body.message);
        assert.equal(facultyTrips.body.trips.length, 1);

        const reserved = await api("POST", "/faculty-reservations", { scheduleId: trip.schedule, travelDate: MONDAY, seatNumber: 2 }, people.faculty);
        assert.equal(reserved.status, 201, reserved.body.message);

        const scan = () => api("POST", "/buses/student/verify-qr", { token: busA.qrToken }, people.student);
        assertRejected(await scan(), 409, /not currently open/);

        const opened = await api("PATCH", `/buses/driver/trips/${trip._id}/status`, { status: "boarding" }, people.driver);
        assert.equal(opened.status, 200, opened.body.message);
        assert.equal((await scan()).status, 200);
        assertRejected(await scan(), 409, /already boarded/);

        assert.equal(data.Boarding.length, 1);
        assert.deepEqual(serverErrors, []);
    });
});
