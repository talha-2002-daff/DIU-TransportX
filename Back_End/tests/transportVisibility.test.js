const { after, afterEach, before, beforeEach, describe, mock, test } = require("node:test");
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
const YESTERDAY = "2031-01-05";
const TODAY = "2031-01-06";
const TOMORROW = "2031-01-07";

let data;
let people;
let route;
let buses;
let openSchedule;
let closedSchedule;
let server;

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
        if (field === "$or") return expected.some((item) => matches(document, item));

        const actual = String(document[field]);

        if (expected && expected.$ne) return actual !== String(expected.$ne);
        if (expected && expected.$in) return expected.$in.some((item) => String(item) === actual);

        return actual === String(expected);
    });
}

function project(document, projection = {}) {
    const included = Object.keys(projection).filter((field) => projection[field]);

    return clone(Object.fromEntries(Object.entries(document).filter(function ([field]) {
        if (included.length > 0) return field === "_id" || included.includes(field);
        return !(field in projection);
    })));
}

function useMemoryCollection(name, collection) {
    const select = (filter) => data[name].filter((item) => matches(item, filter));

    collection.findOne = async function (filter, options = {}) {
        const document = select(filter)[0];
        return document ? project(document, options.projection) : null;
    };
    collection.find = (filter, options = {}) => ({
        toArray: async () => select(filter).map((item) => project(item, options.projection))
    });
    collection.countDocuments = async (filter) => select(filter).length;
    collection.distinct = async (field, filter) => select(filter).map((item) => item[field]);
    collection.aggregate = () => ({ toArray: async () => [] });
    collection.insertOne = async (document) => {
        data[name].push(clone(document));
        return { acknowledged: true, insertedId: document._id };
    };
}

async function api(method, path, user, body) {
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

function addTrip(schedule, date, fields = {}) {
    return add("Trip", {
        schedule: schedule._id,
        route: schedule.route,
        bus: schedule.bus,
        travelDate: new Date(`${date}T00:00:00.000Z`),
        direction: schedule.direction,
        departureTime: schedule.departureTime,
        status: "scheduled",
        ...fields
    });
}

const setBangladeshTime = (date, time) => mock.timers.setTime(Date.parse(`${date}T${time}+06:00`));
const ids = (trips) => trips.map((trip) => String(trip.id || trip._id)).sort();
const studentTrips = (query = "") => api("GET", `/buses/student/trips/today${query}`, people.student);
const facultyTrips = (query = "") => api("GET", `/faculty-reservations/trips/today${query}`, people.faculty);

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
        res.status(500).json({ success: false, message: error.message });
    });

    await new Promise((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
});

after(() => server.close());

beforeEach(function () {
    mock.timers.enable({ apis: ["Date"], now: Date.parse(`${TODAY}T08:00:00+06:00`) });
    data = Object.fromEntries(Object.keys(models).map((name) => [name, []]));
    people = Object.fromEntries(["admin", "driver", "faculty", "student"].map((role) => [
        role,
        add("User", { name: `Sample ${role}`, email: `${role}@example.test`, role })
    ]));
    people.student.studentId = "S-1";

    const home = { _id: new ObjectId(), name: "Home", isCampus: false };
    const campus = { _id: new ObjectId(), name: "DIU", isCampus: true };
    route = add("Route", {
        routeNumber: "T1",
        routeName: "Sample route",
        routeDetails: ["Home", "DIU"],
        stops: [home, campus],
        directions: { to_diu: [{ stop: home._id, stopFunction: "pickup" }, { stop: campus._id, stopFunction: "dropoff" }] }
    });
    buses = ["A", "B"].map((letter) => add("Bus", {
        busNumber: `BUS-${letter}`,
        busName: `Bus ${letter}`,
        totalSeats: 40,
        reservedSeats: 6,
        studentOccupancy: 0,
        assignedDriver: people.driver._id,
        qrToken: letter.toLowerCase().repeat(64)
    }));
    openSchedule = add("Schedule", { route: route._id, bus: buses[0]._id, direction: "to_diu", departureTime: "11:00", dayType: "regular", facultyEligible: true });
    closedSchedule = add("Schedule", { route: route._id, bus: buses[1]._id, direction: "to_diu", departureTime: "12:00", dayType: "regular", facultyEligible: false });
});

afterEach(() => mock.timers.reset());

describe("schedule configurations (mocked database)", function () {
    test("only an admin can read them", async function () {
        for (const path of ["/schedules", "/schedules?dayType=regular", `/schedules/${openSchedule._id}`, `/schedules/${closedSchedule._id}`]) {
            for (const role of ["student", "faculty", "driver"]) {
                const result = await api("GET", path, people[role]);
                assert.equal(result.status, 403, `${role} ${path}`);
                assert.deepEqual(Object.keys(result.body).sort(), ["message", "success"]);
            }
        }

        const list = await api("GET", "/schedules", people.admin);
        assert.equal(list.status, 200);
        assert.equal(list.body.count, 2);
        assert.equal((await api("GET", `/schedules/${closedSchedule._id}`, people.admin)).status, 200);
    });
});

describe("student trips (mocked database)", function () {
    test("only today's trips are returned, whatever the request asks for", async function () {
        addTrip(openSchedule, YESTERDAY);
        const today = [addTrip(openSchedule, TODAY), addTrip(closedSchedule, TODAY)];
        addTrip(openSchedule, TOMORROW);

        for (const query of ["", `?travelDate=${TOMORROW}`, `?travelDate=${YESTERDAY}`, `?date=${TOMORROW}`]) {
            const result = await studentTrips(query);
            assert.equal(result.status, 200, result.body.message);
            assert.equal(result.body.travelDate, TODAY);
            assert.deepEqual(ids(result.body.trips), ids(today));
        }
    });

    test("students and faculty cannot use the admin trip list or each other's trips", async function () {
        addTrip(openSchedule, TOMORROW);

        for (const role of ["student", "faculty"]) {
            assert.equal((await api("GET", `/trips?travelDate=${TOMORROW}`, people[role])).status, 403);
            assert.equal((await api("POST", "/trips/generate", people[role], { travelDate: TOMORROW })).status, 403);
        }

        assert.equal((await api("GET", "/faculty-reservations/trips/today", people.student)).status, 403);
        assert.equal((await api("GET", "/buses/student/trips/today", people.faculty)).status, 403);
    });

    test("no internal or secret fields are returned", async function () {
        addTrip(openSchedule, TODAY, { driver: people.driver._id, routeSnapshot: { routeNumber: "T1", routeName: "Sample route" } });

        for (const result of [await studentTrips(), await facultyTrips()]) {
            assert.equal(result.body.trips.length, 1);
            assert.doesNotMatch(JSON.stringify(result.body), /qrToken|routeSnapshot|assignedDriver|"driver"|facultyEligible|isActive|a{64}/);
        }
    });
});

describe("faculty trips (mocked database)", function () {
    test("only today's trips with faculty access are returned", async function () {
        addTrip(openSchedule, YESTERDAY);
        const visible = addTrip(openSchedule, TODAY);
        addTrip(closedSchedule, TODAY);
        addTrip(openSchedule, TOMORROW);

        for (const query of ["", `?travelDate=${TOMORROW}`, `?travelDate=${YESTERDAY}`]) {
            const result = await facultyTrips(query);
            assert.equal(result.status, 200, result.body.message);
            assert.deepEqual(ids(result.body.trips), ids([visible]));
        }
    });

    test("my reservations keep the booking details without trip records or schedule settings", async function () {
        const trip = addTrip(openSchedule, YESTERDAY);
        add("FacultyReservation", {
            faculty: people.faculty._id,
            schedule: openSchedule._id,
            trip: trip._id,
            travelDate: trip.travelDate,
            direction: "to_diu",
            departureTime: "11:00",
            seatNumber: 3,
            status: "active"
        });

        const result = await api("GET", "/faculty-reservations/my-reservations", people.faculty);
        assert.equal(result.status, 200, result.body.message);

        const [reservation] = result.body.reservations;
        assert.equal(reservation.trip, String(trip._id));
        assert.equal(reservation.seatNumber, 3);
        assert.equal(reservation.departureTime, "11:00");
        assert.equal(reservation.schedule.route.routeNumber, "T1");
        assert.equal(reservation.schedule.bus.busNumber, "BUS-A");
        assert.deepEqual(Object.keys(reservation.schedule).sort(), ["_id", "bus", "departureTime", "direction", "route"]);
    });

    test("reserving today's and a later generated trip still works", async function () {
        addTrip(openSchedule, TODAY);
        addTrip(openSchedule, TOMORROW);
        addTrip(closedSchedule, TODAY);
        const reserve = (schedule, travelDate) => api("POST", "/faculty-reservations", people.faculty, { scheduleId: String(schedule._id), travelDate, seatNumber: 1 });

        assert.equal((await reserve(openSchedule, TODAY)).status, 201);
        assert.equal((await reserve(openSchedule, TOMORROW)).status, 201);
        assert.equal((await reserve(closedSchedule, TODAY)).status, 404);

        const seats = await api("GET", `/faculty-reservations/available-seats/${openSchedule._id}/${TODAY}`, people.faculty);
        assert.deepEqual(seats.body.bookedSeats, [1]);
    });
});

describe("admin access and date changes (mocked database)", function () {
    test("admin can generate and view future trips, and view past ones", async function () {
        const past = addTrip(openSchedule, YESTERDAY);

        for (const date of [TOMORROW, "2031-03-03"]) {
            const generated = await api("POST", "/trips/generate", people.admin, { travelDate: date });
            assert.equal(generated.status, 201, generated.body.message);
            assert.equal(generated.body.createdCount, 2);
            assert.equal((await api("GET", `/trips?travelDate=${date}`, people.admin)).body.count, 2);
        }

        assert.deepEqual(ids((await api("GET", `/trips?travelDate=${YESTERDAY}`, people.admin)).body.trips), ids([past]));
        assert.equal((await api("GET", "/trips", people.admin)).body.count, 5);
        assert.equal((await studentTrips()).body.count, 0);
        assert.equal((await facultyTrips()).body.trips.length, 0);
    });

    test("a trip generated for tomorrow appears exactly at midnight in Bangladesh and leaves a day later", async function () {
        await api("POST", "/trips/generate", people.admin, { travelDate: TOMORROW });
        const counts = async () => [(await studentTrips()).body.trips.length, (await facultyTrips()).body.trips.length];

        setBangladeshTime(TODAY, "23:59:59");
        assert.deepEqual(await counts(), [0, 0]);

        setBangladeshTime(TOMORROW, "00:00:00");
        assert.equal(new Date().toISOString().slice(0, 10), TODAY);
        assert.deepEqual(await counts(), [2, 1]);
        assert.equal((await studentTrips()).body.travelDate, TOMORROW);

        setBangladeshTime(TOMORROW, "06:00:00");
        assert.deepEqual(await counts(), [2, 1]);

        setBangladeshTime(TOMORROW, "23:59:59");
        assert.deepEqual(await counts(), [2, 1]);

        setBangladeshTime("2031-01-08", "00:00:00");
        assert.deepEqual(await counts(), [0, 0]);
    });
});
