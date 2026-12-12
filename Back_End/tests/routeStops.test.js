// Runs the real route API, auth middleware and Route model. Only the MongoDB
// driver calls are replaced by an in-memory list: no database is used.
const { after, before, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

process.env.JWT_SECRET = "test-secret-only";
mongoose.set("autoIndex", false);
mongoose.set("autoCreate", false);
mongoose.set("bufferCommands", false);

const Route = require("../models/Route");
const User = require("../models/User");
const routeRoutes = require("../routers/routeRoutes");

const { ObjectId } = mongoose.Types;
const admin = { _id: new ObjectId(), name: "Sample Admin", email: "admin@example.test", role: "admin", isActive: true };
const student = { _id: new ObjectId(), name: "Sample Student", email: "student@example.test", role: "student", studentId: "S-1", isActive: true };

let stored = [];
let updates = [];
let server;
let serverErrors = [];

function matches(document, filter) {
    return Object.entries(filter).every(function ([field, expected]) {
        if (expected && expected.$ne) {
            return String(document[field]) !== String(expected.$ne);
        }

        return String(document[field]) === String(expected);
    });
}

function useMemoryCollection(model, getDocuments) {
    const collection = model.collection;

    collection.findOne = async (filter) =>
        structuredCloneBson(getDocuments().find((item) => matches(item, filter)) || null);
    collection.find = (filter) => ({
        toArray: async () => getDocuments().filter((item) => matches(item, filter)).map(structuredCloneBson)
    });
    collection.insertOne = async (document) => {
        getDocuments().push(structuredCloneBson(document));
        return { acknowledged: true, insertedId: document._id };
    };
    collection.updateOne = async (filter, update) => {
        updates.push(update);
        const document = getDocuments().find((item) => matches(item, filter));
        if (document) Object.assign(document, structuredCloneBson(update.$set || {}));
        return { acknowledged: true, matchedCount: document ? 1 : 0, modifiedCount: document ? 1 : 0 };
    };
}

function structuredCloneBson(value) {
    if (Array.isArray(value)) return value.map(structuredCloneBson);
    if (value instanceof Date) return new Date(value);
    if (value && typeof value === "object" && !(value instanceof ObjectId)) {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, structuredCloneBson(item)]));
    }
    return value;
}

async function api(method, path = "", body, user = admin) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/routes${path}`, {
        method,
        headers: {
            ...(body === undefined ? {} : { "Content-Type": "application/json" }),
            cookie: `transportx_token=${jwt.sign({ id: String(user._id) }, process.env.JWT_SECRET)}`
        },
        body: body === undefined ? undefined : JSON.stringify(body)
    });

    return { status: response.status, body: await response.json() };
}

const legacyBody = () => ({ routeNumber: "r1", routeName: "Savar to DSC", routeDetails: ["Savar", "Nabinagar", "DSC"] });

const structuredBody = () => ({
    ...legacyBody(),
    stops: [
        { key: "savar", name: "Savar" },
        { key: "nabinagar", name: "Nabinagar" },
        { key: "baipail", name: "Baipail" },
        { key: "diu", name: "DIU", isCampus: true }
    ],
    directions: {
        to_diu: [
            { stop: "savar", stopFunction: "pickup" },
            { stop: "nabinagar", stopFunction: "both" },
            { stop: "diu", stopFunction: "dropoff" }
        ],
        from_diu: [
            { stop: "diu", stopFunction: "pickup" },
            { stop: "baipail", stopFunction: "dropoff" },
            { stop: "savar", stopFunction: "dropoff" }
        ]
    }
});

function addOldRoute(fields = {}) {
    const route = { _id: new ObjectId(), routeNumber: "OLD", routeName: "Old route", routeDetails: ["Uttara", "DSC"], isActive: true, __v: 0, ...fields };
    stored.push(route);
    return route;
}

async function createStructured() {
    const result = await api("POST", "", structuredBody());
    assert.equal(result.status, 201, result.body.message);
    return result.body.route;
}

const idOf = (route, name) => route.stops.find((stop) => stop.name === name)._id;

before(async function () {
    useMemoryCollection(Route, () => stored);
    useMemoryCollection(User, () => [admin, student]);

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api/routes", routeRoutes);
    app.use(function (error, req, res, next) {
        serverErrors.push(error);
        res.status(error.statusCode || 500).json({ success: false, message: error.message });
    });

    await new Promise((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
});

after(() => server.close());

beforeEach(function () {
    stored = [];
    updates = [];
    serverErrors = [];
});

// ---------- Backward compatibility ----------

test("the existing admin form creates a route exactly as before", async function () {
    const { status, body } = await api("POST", "", legacyBody());

    assert.equal(status, 201);
    assert.equal(body.message, "Route created successfully");
    assert.equal(body.route.routeNumber, "R1");
    assert.deepEqual(body.route.routeDetails, ["Savar", "Nabinagar", "DSC"]);
    assert.ok(!("stops" in body.route) && !("directions" in body.route));
    assert.ok(!("stops" in stored[0]) && !("directions" in stored[0]));
});

test("old routes are read, edited and deactivated without gaining stop fields", async function () {
    const old = addOldRoute();

    const list = await api("GET", "", undefined, student);
    assert.deepEqual(Object.keys(list.body.routes[0]).sort(), ["__v", "_id", "isActive", "routeDetails", "routeName", "routeNumber"]);
    const single = await api("GET", `/${old._id}`, undefined, student);
    assert.ok(!("stops" in single.body.route) && !("directions" in single.body.route));

    const edit = await api("PATCH", `/${old._id}`, { routeNumber: "OLD", routeName: "New name", routeDetails: ["Uttara", "DSC"] });
    assert.equal(edit.status, 200);
    assert.deepEqual(Object.keys(updates[0].$set).sort(), ["routeName", "updatedAt"]);

    assert.equal((await api("PATCH", `/${old._id}/deactivate`)).status, 200);
    assert.ok(!("stops" in stored[0]) && !("directions" in stored[0]));
});

test("the existing form can edit a structured route without changing its stops", async function () {
    const route = await createStructured();
    const { status, body } = await api("PATCH", `/${route._id}`, { routeNumber: "R1", routeName: "Renamed", routeDetails: ["Typed", "Text"] });

    assert.equal(status, 200);
    assert.deepEqual(body.route.routeDetails, ["Typed", "Text"]);
    assert.deepEqual(body.route.stops, route.stops);
    assert.deepEqual(body.route.directions, route.directions);
    assert.ok(!("stops" in updates[0].$set) && !("directions" in updates[0].$set));
});

test("saving structured stops never changes routeDetails", async function () {
    const old = addOldRoute();
    const { stops, directions } = structuredBody();
    const { status, body } = await api("PATCH", `/${old._id}`, { stops, directions });

    assert.equal(status, 200);
    assert.deepEqual(body.route.routeDetails, ["Uttara", "DSC"]);
    assert.deepEqual(stored[0].routeDetails, ["Uttara", "DSC"]);
    assert.ok(!("routeDetails" in updates[0].$set));
});

test("existing checks still apply: access, required text fields, duplicate number", async function () {
    assert.equal((await api("POST", "", structuredBody(), student)).status, 403);
    assert.equal((await api("POST", "", { ...structuredBody(), routeDetails: undefined })).status, 400);
    await createStructured();
    assert.equal((await api("POST", "", structuredBody())).status, 409);
});

// ---------- Structured routes ----------

test("one request creates stops and uses them in both directions", async function () {
    const route = await createStructured();

    assert.equal(route.stops.length, 4);
    assert.ok(route.stops.every((stop) => ObjectId.isValid(stop._id) && !("key" in stop)));
    assert.equal(route.directions.to_diu[0].stop, idOf(route, "Savar"));
    assert.equal(route.directions.from_diu[2].stop, idOf(route, "Savar"));
    assert.equal(route.directions.to_diu[0].stopFunction, "pickup");
    assert.equal(route.directions.from_diu[2].stopFunction, "dropoff");

    const names = (direction) => route.directions[direction].map((entry) => route.stops.find((stop) => stop._id === entry.stop).name);
    assert.deepEqual(names("to_diu"), ["Savar", "Nabinagar", "DIU"]);
    assert.deepEqual(names("from_diu"), ["DIU", "Baipail", "Savar"]);

    const read = await api("GET", `/${route._id}`, undefined, student);
    assert.deepEqual(read.body.route.stops, route.stops);
    assert.deepEqual(read.body.route.directions, route.directions);
});

test("a route may have only one direction", async function () {
    const body = structuredBody();
    delete body.directions.from_diu;
    const result = await api("POST", "", body);

    assert.equal(result.status, 201);
    assert.deepEqual(Object.keys(result.body.route.directions), ["to_diu"]);
});

test("sending a response back unchanged keeps everything the same", async function () {
    const route = await createStructured();
    const { status, body } = await api("PATCH", `/${route._id}`, { stops: route.stops, directions: route.directions });

    assert.equal(status, 200, body.message);
    assert.deepEqual(body.route.stops, route.stops);
    assert.deepEqual(body.route.directions, route.directions);
});

test("rename, reorder, add and remove keep the remaining stop IDs", async function () {
    const route = await createStructured();
    const stops = route.stops.filter((stop) => stop.name !== "Baipail").map((stop) => stop.name === "Savar" ? { ...stop, name: "Savar Stand" } : stop).reverse();
    stops.push({ key: "new-1", name: "Hemayetpur" });

    const { status, body } = await api("PATCH", `/${route._id}`, {
        stops,
        directions: {
            to_diu: [
                { stop: "new-1", stopFunction: "pickup" },
                { stop: idOf(route, "Nabinagar").toUpperCase(), stopFunction: "pickup" },
                { stop: idOf(route, "Savar"), stopFunction: "pickup" },
                { stop: idOf(route, "DIU"), stopFunction: "dropoff" }
            ],
            from_diu: [
                { stop: idOf(route, "DIU"), stopFunction: "pickup" },
                { stop: "new-1", stopFunction: "dropoff" }
            ]
        }
    });

    assert.equal(status, 200, body.message);
    assert.equal(idOf(body.route, "Savar Stand"), idOf(route, "Savar"));
    assert.equal(idOf(body.route, "Nabinagar"), idOf(route, "Nabinagar"));
    assert.equal(idOf(body.route, "DIU"), idOf(route, "DIU"));
    assert.ok(!body.route.stops.some((stop) => stop.name === "Baipail"));
    assert.equal(body.route.directions.to_diu[0].stop, idOf(body.route, "Hemayetpur"));
    assert.equal(body.route.directions.to_diu[1].stop, idOf(route, "Nabinagar"));
});

test("a saved direction is removed only with null", async function () {
    const route = await createStructured();
    const { to_diu } = route.directions;

    const omitted = await api("PATCH", `/${route._id}`, { stops: route.stops, directions: { to_diu } });
    assert.equal(omitted.status, 400);
    assert.match(omitted.body.message, /from_diu is already set up/);

    const removed = await api("PATCH", `/${route._id}`, { stops: route.stops, directions: { to_diu, from_diu: null } });
    assert.equal(removed.status, 200);
    assert.deepEqual(Object.keys(removed.body.route.directions), ["to_diu"]);
});

test("Bangla stop names work, including duplicate detection", async function () {
    const body = structuredBody();
    body.stops[0].name = "সাভার";
    const created = await api("POST", "", body);
    assert.equal(created.status, 201);
    assert.equal(created.body.route.stops[0].name, "সাভার");

    const duplicate = structuredBody();
    duplicate.routeNumber = "R2";
    duplicate.stops[0].name = "সাভার";
    duplicate.stops[1].name = " সাভার ";
    assert.equal((await api("POST", "", duplicate)).status, 400);
});

// ---------- Rejected input: each case breaks one rule of a valid request ----------

const invalidCases = [
    ["stops without directions", (b) => { delete b.directions; }, /sent together/],
    ["directions without stops", (b) => { delete b.stops; }, /sent together/],
    ["stops null", (b) => { b.stops = null; }, /at least one stop/],
    ["stops empty", (b) => { b.stops = []; }, /at least one stop/],
    ["stops not a list", (b) => { b.stops = { name: "Savar" }; }, /at least one stop/],
    ["stop not an object", (b) => { b.stops[0] = "Savar"; }, /must be an object/],
    ["stop without a name", (b) => { b.stops[0].name = "  "; }, /needs a name/],
    ["stop name not text", (b) => { b.stops[0].name = 5; }, /needs a name/],
    ["duplicate name, other case and spacing", (b) => { b.stops[0].name = "New  Market"; b.stops[1].name = "new market"; }, /listed more than once/],
    ["duplicate key", (b) => { b.stops[1].key = "savar"; }, /repeats the ID or key/],
    ["new stop without a key", (b) => { delete b.stops[0].key; }, /temporary key/],
    ["both _id and key", (b) => { b.stops[0]._id = String(new ObjectId()); }, /temporary key/],
    ["empty key", (b) => { b.stops[0].key = " "; }, /non-empty string/],
    ["key that looks like an ID", (b) => { b.stops[0].key = "a".repeat(24); }, /look like a saved stop ID/],
    ["unknown stop _id", (b) => { delete b.stops[0].key; b.stops[0]._id = String(new ObjectId()); }, /does not belong to this route/],
    ["malformed stop _id", (b) => { delete b.stops[0].key; b.stops[0]._id = { $ne: 1 }; }, /does not belong to this route/],
    ["stop _id that cannot become text", (b) => { delete b.stops[0].key; b.stops[0]._id = { toString: 1, valueOf: 1 }; }, /does not belong to this route/],
    ["isCampus not true or false", (b) => { b.stops[0].isCampus = "yes"; }, /isCampus must be/],
    ["no campus stop", (b) => { b.stops[3].isCampus = false; }, /must be marked as the DIU campus/],
    ["two campus stops", (b) => { b.stops[0].isCampus = true; }, /Only one stop/],
    ["directions not an object", (b) => { b.directions = []; }, /must be an object/],
    ["directions null", (b) => { b.directions = null; }, /must be an object/],
    ["no direction set up", (b) => { b.directions = {}; }, /at least one direction/],
    ["unknown direction", (b) => { b.directions.to_home = b.directions.from_diu; }, /Unknown direction/],
    ["direction not a list", (b) => { b.directions.to_diu = "savar"; }, /at least two stops/],
    ["direction with one stop", (b) => { b.directions.to_diu = [b.directions.to_diu[2]]; }, /at least two stops/],
    ["direction entry null", (b) => { b.directions.to_diu[0] = null; }, /needs a stop ID or key/],
    ["missing stop reference", (b) => { delete b.directions.to_diu[0].stop; }, /needs a stop ID or key/],
    ["unknown stop reference", (b) => { b.directions.to_diu[0].stop = "nowhere"; }, /not in the stops list/],
    ["same stop twice in a direction", (b) => { b.directions.to_diu[1].stop = "savar"; }, /repeats a stop/],
    ["missing stop function", (b) => { delete b.directions.to_diu[0].stopFunction; }, /pickup, dropoff or both/],
    ["unknown stop function", (b) => { b.directions.to_diu[0].stopFunction = "parking"; }, /pickup, dropoff or both/],
    ["DIU not last for to_diu", (b) => { b.directions.to_diu.reverse(); }, /DIU must be the final stop/],
    ["DIU not first for from_diu", (b) => { b.directions.from_diu.reverse(); }, /DIU must be the first stop/],
    ["to_diu starts with drop-off only", (b) => { b.directions.to_diu[0].stopFunction = "dropoff"; }, /must allow pickup/],
    ["to_diu ends with pickup only", (b) => { b.directions.to_diu[2].stopFunction = "pickup"; }, /must allow drop-off/],
    ["from_diu starts with drop-off only", (b) => { b.directions.from_diu[0].stopFunction = "dropoff"; }, /must allow pickup/],
    ["from_diu ends with pickup only", (b) => { b.directions.from_diu[2].stopFunction = "pickup"; }, /must allow drop-off/]
];

for (const [name, breakRule, message] of invalidCases) {
    test(`rejected with 400 on create and update: ${name}`, async function () {
        const body = structuredBody();
        breakRule(body);

        const created = await api("POST", "", body);
        assert.equal(created.status, 400);
        assert.match(created.body.message, message);
        assert.equal(stored.length, 0);

        const old = addOldRoute();
        const updated = await api("PATCH", `/${old._id}`, { routeName: "Changed", stops: body.stops, directions: body.directions });
        assert.equal(updated.status, 400);
        assert.match(updated.body.message, message);
        assert.equal(updates.length, 0);
        assert.equal(serverErrors.length, 0);
    });
}

test("updates reject lost IDs, other routes' IDs and references to removed stops", async function () {
    const route = await createStructured();
    const other = await api("POST", "", { ...structuredBody(), routeNumber: "R2" });

    const withoutId = route.stops.map(({ _id, ...stop }) => stop.name === "Nabinagar" ? { ...stop, key: "again" } : { _id, ...stop });
    const lostId = await api("PATCH", `/${route._id}`, { stops: withoutId, directions: route.directions });
    assert.equal(lostId.status, 400);
    assert.match(lostId.body.message, /already exists on this route/);

    const foreign = await api("PATCH", `/${route._id}`, { stops: other.body.route.stops, directions: other.body.route.directions });
    assert.equal(foreign.status, 400);
    assert.match(foreign.body.message, /does not belong to this route/);

    const removed = await api("PATCH", `/${route._id}`, { stops: route.stops.filter((stop) => stop.name !== "Savar"), directions: route.directions });
    assert.equal(removed.status, 400);
    assert.match(removed.body.message, /not in the stops list/);

    assert.equal(updates.length, 0);
});

test("a missing request body gives 400, not 500", async function () {
    assert.equal((await api("POST")).status, 400);
    assert.equal(serverErrors.length, 0);
});
