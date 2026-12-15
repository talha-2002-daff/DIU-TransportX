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
    Trip: require("../models/Trip"),
    User: require("../models/User")
};

const { ObjectId } = mongoose.Types;
const TODAY = "2031-01-06";

let data;
let people;
let destination;
let busA;
let busB;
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

function addBus(letter, fields = {}) {
    return add("Bus", {
        busNumber: `BUS-${letter}`,
        busName: `Bus ${letter}`,
        destination: destination._id,
        departureTime: "08:30 AM",
        totalSeats: 40,
        reservedSeats: 6,
        studentOccupancy: 0,
        assignedDriver: null,
        qrToken: letter.toLowerCase().repeat(64),
        ...fields
    });
}

const assign = (bus, driver) => api("PATCH", `/buses/${bus._id}/assign-driver`, people.admin, { driverId: String(driver._id) });
const driverOf = (bus) => String(data.Bus.find((item) => String(item._id) === String(bus._id)).assignedDriver);

before(async function () {
    for (const [name, model] of Object.entries(models)) {
        useMemoryCollection(name, model.collection);
    }

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api/buses", require("../routers/busRoutes"));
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
    people.student.transportEligibility = { isEligible: true, semester: "Fall", validUntil: null };
    people.secondDriver = add("User", { name: "Second driver", email: "driver2@example.test", role: "driver" });
    destination = add("Destination", { name: "Sample destination" });
    busA = addBus("A", { assignedDriver: people.driver._id });
    busB = addBus("B");
});

afterEach(() => mock.timers.reset());

describe("bus list and bus details (mocked database)", function () {
    test("only an admin can read them, with driver names and emails", async function () {
        for (const path of ["/buses", `/buses/${busA._id}`]) {
            for (const role of ["student", "faculty", "driver"]) {
                const result = await api("GET", path, people[role]);
                assert.equal(result.status, 403, `${role} ${path}`);
                assert.deepEqual(Object.keys(result.body).sort(), ["message", "success"]);
            }
        }

        const list = await api("GET", "/buses", people.admin);
        assert.equal(list.status, 200, list.body.message);
        assert.equal(list.body.count, 2);
        const listed = list.body.buses.find((bus) => bus.busNumber === "BUS-A");
        assert.equal(listed.assignedDriver.name, "Sample driver");
        assert.equal(listed.assignedDriver.email, "driver@example.test");

        const details = await api("GET", `/buses/${busA._id}`, people.admin);
        assert.equal(details.status, 200, details.body.message);
        assert.equal(details.body.bus.assignedDriver.email, "driver@example.test");

        for (const result of [list, details]) {
            assert.doesNotMatch(JSON.stringify(result.body), /qrToken|a{64}/);
        }
    });

    test("student bus information, the driver's assigned bus and QR boarding still work", async function () {
        for (const role of ["student", "faculty"]) {
            const result = await api("GET", "/buses/student/information", people[role]);
            assert.equal(result.status, 200, `${role}: ${result.body.message}`);
            assert.equal(result.body.count, 2);
            assert.doesNotMatch(JSON.stringify(result.body), /assignedDriver|@example\.test|qrToken/);
        }

        const assigned = await api("GET", "/buses/driver/assigned-bus", people.driver);
        assert.equal(assigned.status, 200, assigned.body.message);
        assert.equal(assigned.body.bus.busNumber, "BUS-A");

        add("Trip", {
            schedule: new ObjectId(),
            route: new ObjectId(),
            bus: busA._id,
            travelDate: new Date(`${TODAY}T00:00:00.000Z`),
            direction: "to_diu",
            departureTime: "09:00",
            status: "boarding"
        });

        const boarding = await api("POST", "/buses/student/verify-qr", people.student, { token: "a".repeat(64) });
        assert.equal(boarding.status, 200, boarding.body.message);
        assert.equal(boarding.body.occupancy.studentOccupancy, 1);
        assert.equal(data.Boarding.length, 1);
    });
});

describe("driver assignment (mocked database)", function () {
    test("a driver already on an active bus cannot be assigned to a second one", async function () {
        const result = await assign(busB, people.driver);

        assert.equal(result.status, 409);
        assert.match(result.body.message, /already assigned to active bus BUS-A/);
        assert.equal(driverOf(busB), "null");
        assert.equal(driverOf(busA), String(people.driver._id));
    });

    test("assigning the same driver to the same bus again still works", async function () {
        const result = await assign(busA, people.driver);

        assert.equal(result.status, 200, result.body.message);
        assert.equal(driverOf(busA), String(people.driver._id));
    });

    test("a bus's driver can be replaced, which frees the previous driver", async function () {
        const replaced = await assign(busA, people.secondDriver);
        assert.equal(replaced.status, 200, replaced.body.message);
        assert.equal(driverOf(busA), String(people.secondDriver._id));

        const moved = await assign(busB, people.driver);
        assert.equal(moved.status, 200, moved.body.message);
        assert.equal(driverOf(busB), String(people.driver._id));
    });

    test("a driver on an inactive bus can be assigned to an active bus", async function () {
        addBus("C", { assignedDriver: people.secondDriver._id, isActive: false });

        const result = await assign(busB, people.secondDriver);

        assert.equal(result.status, 200, result.body.message);
        assert.equal(driverOf(busB), String(people.secondDriver._id));
    });
});
