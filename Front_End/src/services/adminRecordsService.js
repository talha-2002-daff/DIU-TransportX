import { API_BASE_URL, apiRequest } from "./api.js";

function buildQueryString(params) {
    const query = new URLSearchParams();

    Object.keys(params).forEach(function (key) {
        const value = params[key];

        if (value === undefined || value === null || value === "") {
            return;
        }

        query.set(key, String(value));
    });

    const text = query.toString();

    return text ? "?" + text : "";
}

async function fetchStudentRecords(params, signal) {
    return apiRequest(
        "/admin/student-records" + buildQueryString(params),
        { signal }
    );
}

async function fetchBoardingRecords(params, signal) {
    return apiRequest(
        "/admin/boarding-records" + buildQueryString(params),
        { signal }
    );
}

async function fetchFacultyReservations(params, signal) {
    return apiRequest(
        "/admin/faculty-reservations" + buildQueryString(params),
        { signal }
    );
}

async function fetchBoardingSummary(params, signal) {
    return apiRequest(
        "/admin/monitoring/boarding-summary" + buildQueryString(params),
        { signal }
    );
}

function getDownloadFilename(response, fallback) {
    const header = response.headers.get("Content-Disposition") || "";
    const match = header.match(/filename="?([^";]+)"?/i);

    return match ? match[1] : fallback;
}

async function downloadCsv(path, params, signal, fallbackFilename) {
    const response = await fetch(
        API_BASE_URL + path + buildQueryString(params),
        {
            credentials: "include",
            signal
        }
    );

    if (!response.ok) {
        let message = "The export could not be created.";

        try {
            const result = await response.json();

            if (result && result.message) {
                message = result.message;
            }
        } catch {
            message = "The export could not be created.";
        }

        throw new Error(message);
    }

    return {
        blob: await response.blob(),
        filename: getDownloadFilename(response, fallbackFilename)
    };
}

async function downloadFacultyReservationsCsv(params, signal) {
    return downloadCsv(
        "/admin/faculty-reservations/export",
        params,
        signal,
        "transportx-faculty-reservations.csv"
    );
}

async function downloadStudentRecordsCsv(params, signal) {
    return downloadCsv(
        "/admin/student-records/export",
        params,
        signal,
        "transportx-student-records.csv"
    );
}

async function downloadBoardingRecordsCsv(params, signal) {
    return downloadCsv(
        "/admin/boarding-records/export",
        params,
        signal,
        "transportx-boarding-records.csv"
    );
}

async function downloadMonitoringReportCsv(params, signal) {
    return downloadCsv(
        "/admin/monitoring/export",
        params,
        signal,
        "transportx-monitoring-report.csv"
    );
}

function isAbortError(error) {
    return Boolean(error) && error.name === "AbortError";
}

function getRequestErrorMessage(error) {
    if (error instanceof SyntaxError || error instanceof TypeError) {
        return "Could not reach the server. Please check your connection and try again.";
    }

    return error && error.message
        ? error.message
        : "Something went wrong while loading records.";
}

export {
    fetchStudentRecords,
    fetchBoardingRecords,
    fetchFacultyReservations,
    fetchBoardingSummary,
    downloadFacultyReservationsCsv,
    downloadStudentRecordsCsv,
    downloadBoardingRecordsCsv,
    downloadMonitoringReportCsv,
    isAbortError,
    getRequestErrorMessage
};