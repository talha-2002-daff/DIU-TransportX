const MAX_RANGE_DAYS = 92;
const DAY_MS = 24 * 60 * 60 * 1000;

function toValidDate(value) {
    if (!value) {
        return null;
    }

    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
}

function formatDateTime(value) {
    const date = toValidDate(value);

    if (!date) {
        return "—";
    }

    return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Dhaka",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    }).format(date);
}

function formatDate(value) {
    const date = toValidDate(value);

    if (!date) {
        return "—";
    }

    return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Dhaka",
        day: "2-digit",
        month: "short",
        year: "numeric"
    }).format(date);
}

const DIRECTION_LABELS = {
    to_diu: "To DIU",
    from_diu: "From DIU"
};

const TRIP_STATUS_LABELS = {
    scheduled: "Scheduled",
    boarding: "Boarding",
    in_progress: "In progress",
    completed: "Completed",
    cancelled: "Cancelled"
};

function formatDirection(value) {
    return DIRECTION_LABELS[value] || "—";
}

function formatTripStatus(value) {
    return TRIP_STATUS_LABELS[value] || "—";
}

function validateDateRange(from, to) {
    if (!from && !to) {
        return "";
    }

    if (!from || !to) {
        return "Select both a from date and a to date.";
    }

    if (from > to) {
        return "The from date cannot be after the to date.";
    }

    const days =
        Math.round(
            (new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) /
            DAY_MS
        ) + 1;

    if (days > MAX_RANGE_DAYS) {
        return `The date range cannot exceed ${MAX_RANGE_DAYS} days.`;
    }

    return "";
}

export {
    MAX_RANGE_DAYS,
    formatDateTime,
    formatDate,
    formatDirection,
    formatTripStatus,
    validateDateRange
};