// Draft model for the admin route stop editor, and its mapping to /api/routes.
// The backend (Back_End/utils/routeStops.js) stays authoritative; the checks
// here mirror its rules so problems can be shown before saving.
//
// draft = {
//     stops: [{ ref, name, isCampus }],
//     directions: { to_diu: null | [{ ref, stopFunction }], from_diu: ... }
// }
// ref is the saved _id of a stop, or a temporary key for a new one.
// A direction is null until it is set up.

export const DIRECTIONS = ["to_diu", "from_diu"];

export const DIRECTION_LABELS = {
    to_diu: "To DIU",
    from_diu: "From DIU"
};

export const STOP_FUNCTIONS = [
    { value: "pickup", label: "Pickup" },
    { value: "dropoff", label: "Drop-off" },
    { value: "both", label: "Both" }
];

let newStopCount = 0;

export function createStop() {
    newStopCount += 1;
    return { ref: `new-stop-${newStopCount}`, name: "", isCampus: false };
}

export function createEmptyDraft() {
    return { stops: [], directions: { to_diu: null, from_diu: null } };
}

// Returns null for a legacy route, which has no structured stops.
export function createDraftFromRoute(route) {
    if (!Array.isArray(route?.stops) || route.stops.length === 0) {
        return null;
    }

    const draft = createEmptyDraft();

    draft.stops = route.stops.map(function (stop) {
        return { ref: stop._id, name: stop.name, isCampus: stop.isCampus === true };
    });

    for (const direction of DIRECTIONS) {
        const entries = route.directions?.[direction];

        if (Array.isArray(entries)) {
            draft.directions[direction] = entries.map(function (entry) {
                return { ref: entry.stop, stopFunction: entry.stopFunction };
            });
        }
    }

    return draft;
}

export function isSameDraft(first, second) {
    return JSON.stringify(first) === JSON.stringify(second);
}

function normalizeStopName(name) {
    return name.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

// Returns the direction's stops with one more. While DIU is last in to_diu the
// new stop goes just before it; stops already listed keep their order.
export function addStopToDirection(direction, entries, stop, campusRef) {
    const towardsCampus = direction === "to_diu";
    const endsAtCampus = towardsCampus && entries.length > 0 && entries.at(-1).ref === campusRef;
    const position = endsAtCampus ? entries.length - 1 : entries.length;

    const entry = {
        ref: stop.ref,
        // Usual choice: board on the way to campus, get off on the way home.
        stopFunction: towardsCampus === stop.isCampus ? "dropoff" : "pickup"
    };

    return [...entries.slice(0, position), entry, ...entries.slice(position)];
}

// Returns [{ area, ref, message }]. area is "stops", "directions", "to_diu" or "from_diu".
export function validateDraft(draft) {
    const problems = [];
    const stopsByRef = new Map();
    const names = new Set();

    function report(area, message, ref = null) {
        problems.push({ area, ref, message });
    }

    if (draft.stops.length === 0) {
        report("stops", "Add the stops of this route.");
    }

    draft.stops.forEach(function (stop, index) {
        const name = normalizeStopName(stop.name);
        stopsByRef.set(stop.ref, stop);

        if (!name) {
            report("stops", `Stop ${index + 1} needs a name.`, stop.ref);
        } else if (names.has(name)) {
            report("stops", `"${stop.name.trim()}" is listed more than once.`, stop.ref);
        }

        names.add(name);
    });

    const campusCount = draft.stops.filter(function (stop) {
        return stop.isCampus;
    }).length;

    if (draft.stops.length > 0 && campusCount !== 1) {
        report("stops", "Mark exactly one stop as the DIU campus.");
    }

    const configured = DIRECTIONS.filter(function (direction) {
        return draft.directions[direction] !== null;
    });

    if (configured.length === 0) {
        report("directions", "Set up at least one direction: To DIU or From DIU.");
    }

    for (const direction of configured) {
        validateDirection(direction, draft.directions[direction], stopsByRef, report);
    }

    return problems;
}

function validateDirection(direction, entries, stopsByRef, report) {
    if (entries.length < 2) {
        report(direction, "Add at least two stops, or remove this direction.");
        return;
    }

    const used = new Set();

    for (const entry of entries) {
        const name = stopsByRef.get(entry.ref)?.name.trim() || "an unnamed stop";

        if (!stopsByRef.has(entry.ref)) {
            report(direction, "Remove the stop that is no longer in the route's stop list.", entry.ref);
        }

        if (used.has(entry.ref)) {
            report(direction, `Use ${name} only once in this direction.`, entry.ref);
        }

        used.add(entry.ref);

        const isSupported = STOP_FUNCTIONS.some(function (option) {
            return option.value === entry.stopFunction;
        });

        if (!isSupported) {
            report(direction, `Choose Pickup, Drop-off or Both for ${name}.`, entry.ref);
        }
    }

    const first = entries[0];
    const last = entries[entries.length - 1];

    if (direction === "to_diu" && !stopsByRef.get(last.ref)?.isCampus) {
        report(direction, "DIU must be the last stop in this direction.");
    }

    if (direction === "from_diu" && !stopsByRef.get(first.ref)?.isCampus) {
        report(direction, "DIU must be the first stop in this direction.");
    }

    if (first.stopFunction === "dropoff") {
        report(direction, "The first stop must allow pickup. Choose Pickup or Both.", first.ref);
    }

    if (last.stopFunction === "pickup") {
        report(direction, "The last stop must allow drop-off. Choose Drop-off or Both.", last.ref);
    }
}

// Builds the stops and directions of a POST or PATCH request.
// savedDraft is the draft of the stored route, or null.
export function buildStopRequest(draft, savedDraft) {
    const savedStops = savedDraft?.stops || [];

    const savedRefs = new Set(savedStops.map(function (stop) {
        return stop.ref;
    }));

    const currentRefs = new Set(draft.stops.map(function (stop) {
        return stop.ref;
    }));

    // A saved stop that was removed and then typed in again is still the same
    // physical stop, so it keeps its saved ID.
    const removedIdsByName = new Map(
        savedStops
            .filter(function (stop) {
                return !currentRefs.has(stop.ref);
            })
            .map(function (stop) {
                return [normalizeStopName(stop.name), stop.ref];
            })
    );

    const requestRefs = new Map();

    const stops = draft.stops.map(function (stop) {
        const savedId = savedRefs.has(stop.ref)
            ? stop.ref
            : removedIdsByName.get(normalizeStopName(stop.name));

        requestRefs.set(stop.ref, savedId || stop.ref);

        return {
            ...(savedId ? { _id: savedId } : { key: stop.ref }),
            name: stop.name.trim(),
            isCampus: stop.isCampus
        };
    });

    const directions = {};

    for (const direction of DIRECTIONS) {
        const entries = draft.directions[direction];

        if (entries) {
            directions[direction] = entries.map(function (entry) {
                return {
                    stop: requestRefs.get(entry.ref),
                    stopFunction: entry.stopFunction
                };
            });
        } else if (savedDraft?.directions[direction]) {
            // The backend removes a saved direction only when it is sent as null.
            directions[direction] = null;
        }
    }

    return { stops, directions };
}
