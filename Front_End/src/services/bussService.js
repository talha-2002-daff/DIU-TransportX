
import { apiRequest } from "./api.js";

const REFRESH_TIMEOUT_MS = 15000;

async function getWithTimeout(endpoint) {
    try {
        return await apiRequest(endpoint, {
            method: "GET",
            signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS)
        });
    } catch (error) {
        if (error.name === "TimeoutError") {
            throw new Error("The server took too long to respond.", { cause: error });
        }

        throw error;
    }
}

async function getStudentBusInformation() {
    const result = await getWithTimeout("/buses/student/information");

    if (!result.success) {
        throw new Error(
            result.message || "Failed to retrieve bus information."
        );
    }

    return result.buses;
}

async function getStudentTodayTrips() {
    const result = await getWithTimeout("/buses/student/trips/today");

    if (!result.success) {
        throw new Error(
            result.message || "Failed to retrieve today's trips."
        );
    }

    return result;
}

export { getStudentBusInformation, getStudentTodayTrips };
