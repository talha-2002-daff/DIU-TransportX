// Same limit as Back_End/utils/locationFreshness.js.
const LIVE_LOCATION_MAX_AGE_MS = 5 * 60 * 1000;

// The server decides what is live and sends the position's age. This keeps
// ageing it on the open page, so a marker expires even when refreshes fail.
// Only elapsed time is used, so a wrong device clock does not matter.
function expireLiveLocations(trips, elapsedMs) {
    return trips.map(function (trip) {
        if (!trip.liveLocation) {
            return trip;
        }

        const { ageMs, ...position } = trip.liveLocation;
        const currentAgeMs = ageMs + Math.max(0, elapsedMs);

        if (Number.isFinite(ageMs) && currentAgeMs <= LIVE_LOCATION_MAX_AGE_MS) {
            return trip;
        }

        return { ...trip, liveLocation: null, lastKnownLocation: position };
    });
}

export { LIVE_LOCATION_MAX_AGE_MS, expireLiveLocations };
