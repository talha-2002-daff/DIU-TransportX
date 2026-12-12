const mongoose = require("mongoose");

const DIRECTIONS = ["to_diu", "from_diu"];
const STOP_FUNCTIONS = ["pickup", "dropoff", "both"];
const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/i;

function invalid(message) {
    return { valid: false, message };
}

function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalizeStopName(name) {
    return name.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

// Checks the physical stops and gives every stop its permanent ID.
// idsByReference maps what a direction may refer to (a saved _id, or the
// temporary key of a new stop) to that ID.
function validateStops(stops, savedStops) {
    if (!Array.isArray(stops) || stops.length === 0) {
        return invalid("Stops must be a list with at least one stop");
    }

    const savedIds = new Set(
        savedStops.map(function (stop) {
            return String(stop._id);
        })
    );

    const idsByReference = new Map();
    const names = new Set();
    const newStopNames = new Set();
    const cleanStops = [];
    let campusId = null;

    for (const [index, stop] of stops.entries()) {
        const label = `Stop ${index + 1}`;

        if (!isPlainObject(stop)) {
            return invalid(`${label} must be an object`);
        }

        if (typeof stop.name !== "string" || !stop.name.trim()) {
            return invalid(`${label} needs a name`);
        }

        const name = stop.name.trim();
        const normalizedName = normalizeStopName(name);

        if (names.has(normalizedName)) {
            return invalid(`Stop "${name}" is listed more than once`);
        }

        names.add(normalizedName);

        if (stop.isCampus !== undefined && typeof stop.isCampus !== "boolean") {
            return invalid(`Stop "${name}": isCampus must be true or false`);
        }

        const hasId = stop._id !== undefined;
        const hasKey = stop.key !== undefined;

        if (hasId === hasKey) {
            return invalid(
                `Stop "${name}" needs either its saved _id or, for a new stop, a temporary key`
            );
        }

        let reference;
        let id;

        if (hasId) {
            reference = typeof stop._id === "string" ? stop._id.toLowerCase() : "";

            if (!savedIds.has(reference)) {
                return invalid(`Stop "${name}" has an ID that does not belong to this route`);
            }

            id = reference;
        } else {
            if (typeof stop.key !== "string" || !stop.key.trim()) {
                return invalid(`Stop "${name}": key must be a non-empty string`);
            }

            reference = stop.key.trim();

            if (OBJECT_ID_PATTERN.test(reference)) {
                return invalid(`Stop "${name}": key must not look like a saved stop ID`);
            }

            id = String(new mongoose.Types.ObjectId());
            newStopNames.add(normalizedName);
        }

        if (idsByReference.has(reference)) {
            return invalid(`Stop "${name}" repeats the ID or key of another stop`);
        }

        idsByReference.set(reference, id);

        if (stop.isCampus === true) {
            if (campusId) {
                return invalid("Only one stop can be marked as the DIU campus");
            }

            campusId = id;
        }

        cleanStops.push({
            _id: id,
            name,
            isCampus: stop.isCampus === true
        });
    }

    // Sending a saved stop without its _id would silently give it a new ID.
    const replacedStop = savedStops.find(function (stop) {
        return (
            newStopNames.has(normalizeStopName(stop.name)) &&
            !idsByReference.has(String(stop._id))
        );
    });

    if (replacedStop) {
        return invalid(
            `Stop "${replacedStop.name}" already exists on this route. Send its _id instead of a new key`
        );
    }

    if (!campusId) {
        return invalid("One stop must be marked as the DIU campus (isCampus: true)");
    }

    return { valid: true, stops: cleanStops, idsByReference, campusId };
}

// List position is travel order.
function validateDirection(direction, entries, idsByReference, campusId) {
    if (!Array.isArray(entries) || entries.length < 2) {
        return invalid(`Direction ${direction} needs at least two stops`);
    }

    const usedIds = new Set();
    const sequence = [];

    for (const [index, entry] of entries.entries()) {
        const label = `Direction ${direction}, stop ${index + 1}`;

        if (!isPlainObject(entry) || typeof entry.stop !== "string" || !entry.stop.trim()) {
            return invalid(`${label} needs a stop ID or key`);
        }

        const reference = entry.stop.trim();
        const stopId = idsByReference.get(
            OBJECT_ID_PATTERN.test(reference) ? reference.toLowerCase() : reference
        );

        if (!stopId) {
            return invalid(`${label} refers to a stop that is not in the stops list`);
        }

        if (usedIds.has(stopId)) {
            return invalid(`${label} repeats a stop already used in this direction`);
        }

        usedIds.add(stopId);

        if (!STOP_FUNCTIONS.includes(entry.stopFunction)) {
            return invalid(`${label}: stopFunction must be pickup, dropoff or both`);
        }

        sequence.push({ stop: stopId, stopFunction: entry.stopFunction });
    }

    const first = sequence[0];
    const last = sequence[sequence.length - 1];

    if (direction === "to_diu" && last.stop !== campusId) {
        return invalid("DIU must be the final stop for to_diu");
    }

    if (direction === "from_diu" && first.stop !== campusId) {
        return invalid("DIU must be the first stop for from_diu");
    }

    if (first.stopFunction === "dropoff") {
        return invalid(`The first stop for ${direction} must allow pickup`);
    }

    if (last.stopFunction === "pickup") {
        return invalid(`The final stop for ${direction} must allow drop-off`);
    }

    return { valid: true, sequence };
}

// Validates the complete structured stop information of one request.
// savedRoute is the stored route when updating, or null when creating.
function validateRouteStops(stops, directions, savedRoute) {
    if (stops === undefined || directions === undefined) {
        return invalid("Stops and directions must be sent together");
    }

    const stopResult = validateStops(stops, savedRoute?.stops || []);

    if (!stopResult.valid) {
        return stopResult;
    }

    if (!isPlainObject(directions)) {
        return invalid("Directions must be an object with to_diu and/or from_diu");
    }

    const unknownDirection = Object.keys(directions).find(function (direction) {
        return !DIRECTIONS.includes(direction);
    });

    if (unknownDirection !== undefined) {
        return invalid(`Unknown direction "${unknownDirection}". Use to_diu or from_diu`);
    }

    const cleanDirections = {};

    for (const direction of DIRECTIONS) {
        const entries = directions[direction];

        // null removes a direction. Leaving out a saved one is rejected, so it
        // cannot be lost by accident.
        if (entries === undefined && savedRoute?.directions?.[direction]) {
            return invalid(
                `Direction ${direction} is already set up. Send its stops, or null to remove it`
            );
        }

        if (entries === undefined || entries === null) {
            continue;
        }

        const result = validateDirection(
            direction,
            entries,
            stopResult.idsByReference,
            stopResult.campusId
        );

        if (!result.valid) {
            return result;
        }

        cleanDirections[direction] = result.sequence;
    }

    if (Object.keys(cleanDirections).length === 0) {
        return invalid("Set up at least one direction: to_diu or from_diu");
    }

    return {
        valid: true,
        stops: stopResult.stops,
        directions: cleanDirections
    };
}

function isDirectionConfigured(route, direction) {
    const entries = route?.directions?.[direction];
    const stops = Array.from(route?.stops || []);
    const campus = stops.find(function (stop) {
        return stop.isCampus === true;
    });

    if (!DIRECTIONS.includes(direction) || !Array.isArray(entries) || !campus) {
        return false;
    }

    const idsByReference = new Map(
        stops.map(function (stop) {
            return [String(stop._id), String(stop._id)];
        })
    );

    const savedEntries = Array.from(entries, function (entry) {
        return {
            stop: String(entry?.stop),
            stopFunction: entry?.stopFunction
        };
    });

    return validateDirection(
        direction,
        savedEntries,
        idsByReference,
        String(campus._id)
    ).valid;
}

function getDirectionError(route, direction) {
    if (isDirectionConfigured(route, direction)) {
        return null;
    }

    return `Route ${route.routeNumber} (${route.routeName}) does not have a valid ${direction} direction configured`;
}

module.exports = {
    STOP_FUNCTIONS,
    validateRouteStops,
    getDirectionError
};
