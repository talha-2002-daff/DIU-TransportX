// A GPS position counts as live for at most five minutes after its own
// update time (Bus.mapLocation.updatedAt). Exactly five minutes is still live.
const LIVE_LOCATION_MAX_AGE_MS = 5 * 60 * 1000;

// Age in milliseconds, or null when the timestamp is missing, invalid or in
// the future. Only Date and string values are read: new Date(null) would
// otherwise turn a missing timestamp into 1970.
function getLocationAgeMs(updatedAt, now) {
    let timestamp = NaN;

    if (updatedAt instanceof Date) {
        timestamp = updatedAt.getTime();
    } else if (typeof updatedAt === "string") {
        timestamp = Date.parse(updatedAt);
    }

    const ageMs = now - timestamp;

    return Number.isFinite(ageMs) && ageMs >= 0 ? ageMs : null;
}

// Puts a position into exactly one place: liveLocation when it is fresh,
// lastKnownLocation when it is too old, neither when its age is unknown.
function classifyLocation(position, now) {
    const ageMs = position ? getLocationAgeMs(position.updatedAt, now) : null;

    if (ageMs === null) {
        return { liveLocation: null, lastKnownLocation: null };
    }

    if (ageMs <= LIVE_LOCATION_MAX_AGE_MS) {
        return {
            liveLocation: { ...position, ageMs },
            lastKnownLocation: null
        };
    }

    return { liveLocation: null, lastKnownLocation: position };
}

module.exports = {
    LIVE_LOCATION_MAX_AGE_MS,
    classifyLocation
};
