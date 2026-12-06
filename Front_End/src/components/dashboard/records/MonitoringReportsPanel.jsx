import { useEffect, useState } from "react";
import RecordsState from "./RecordsState.jsx";
import ExportCsvButton from "./ExportCsvButton.jsx";
import {
    DailyBarChart,
    HorizontalBarChart
} from "./RecordsCharts.jsx";
import {
    downloadMonitoringReportCsv,
    fetchBoardingSummary,
    fetchFacultyReservations,
    fetchStudentRecords,
    getRequestErrorMessage
} from "../../../services/adminRecordsService.js";
import { validateDateRange } from "./recordFormatters.js";

const tripStatuses = [
    { key: "scheduled", label: "Scheduled" },
    { key: "boarding", label: "Boarding" },
    { key: "in_progress", label: "In progress" },
    { key: "completed", label: "Completed" },
    { key: "cancelled", label: "Cancelled" }
];

function createEmptyFilters() {
    return {
        from: "",
        to: "",
        direction: ""
    };
}

function hasAnyFilter(filters) {
    return Object.keys(filters).some(function (key) {
        return Boolean(filters[key]);
    });
}

function readTotal(data) {
    return data && data.pagination ? data.pagination.total : 0;
}

async function loadStudentTotals(signal) {
    const [all, eligible, active] = await Promise.all([
        fetchStudentRecords({ page: 1, limit: 1 }, signal),
        fetchStudentRecords({ eligible: "true", page: 1, limit: 1 }, signal),
        fetchStudentRecords({ active: "true", page: 1, limit: 1 }, signal)
    ]);

    const total = readTotal(all);
    const eligibleTotal = readTotal(eligible);
    const activeTotal = readTotal(active);

    return {
        total,
        eligible: eligibleTotal,
        notEligible: total - eligibleTotal,
        active: activeTotal,
        inactive: total - activeTotal
    };
}

const UNEXPECTED_RESPONSE = "The server returned an unexpected response.";

function isValidSummary(data) {
    return Boolean(
        data &&
            data.range &&
            data.totals &&
            data.tripStatusCounts &&
            data.boardingsByTripStatus &&
            data.otherRecordCounts &&
            Array.isArray(data.daily) &&
            data.daily.length > 0 &&
            Array.isArray(data.byBus) &&
            Array.isArray(data.byRoute)
    );
}

function isValidReservations(data) {
    return Boolean(data && data.range && data.reservationSummary);
}

async function loadMonitoring(filters, signal) {
    const rangeParams = {
        from: filters.from,
        to: filters.to,
        direction: filters.direction
    };

    const settled = await Promise.allSettled([
        loadStudentTotals(signal),
        fetchBoardingSummary(rangeParams, signal),
        fetchFacultyReservations(
            { ...rangeParams, page: 1, limit: 1 },
            signal
        )
    ]);

    const names = ["students", "summary", "reservations"];
    const parts = {};

    const validators = [
        function (data) {
            return Boolean(data);
        },
        isValidSummary,
        isValidReservations
    ];

    settled.forEach(function (outcome, index) {
        if (outcome.status === "rejected") {
            parts[names[index]] = {
                data: null,
                error: getRequestErrorMessage(outcome.reason)
            };
            return;
        }

        parts[names[index]] = validators[index](outcome.value)
            ? { data: outcome.value, error: "" }
            : { data: null, error: UNEXPECTED_RESPONSE };
    });

    return parts;
}

function StatCard({ label, value }) {
    return (
        <article className="stat-card">
            <p>{label}</p>
            <h2>{value}</h2>
        </article>
    );
}

function MonitoringReportsPanel() {
    const [draftFilters, setDraftFilters] = useState(createEmptyFilters);
    const [filterError, setFilterError] = useState("");
    const [request, setRequest] = useState({
        id: 1,
        filters: createEmptyFilters()
    });
    const [result, setResult] = useState({ id: 0, parts: null });

    useEffect(
        function () {
            const controller = new AbortController();

            loadMonitoring(request.filters, controller.signal).then(
                function (parts) {
                    if (controller.signal.aborted) {
                        return;
                    }

                    setResult({ id: request.id, parts });
                }
            );

            return function () {
                controller.abort();
            };
        },
        [request]
    );

    const loading = result.id !== request.id;
    const parts = result.parts;

    function startRequest(filters) {
        setRequest(function (previous) {
            return {
                id: previous.id + 1,
                filters: filters || previous.filters
            };
        });
    }

    function handleFieldChange(event) {
        const { name, value } = event.target;

        setDraftFilters(function (previous) {
            return {
                ...previous,
                [name]: value
            };
        });
    }

    function handleApplyFilters(event) {
        event.preventDefault();

        const rangeError = validateDateRange(
            draftFilters.from,
            draftFilters.to
        );

        if (rangeError) {
            setFilterError(rangeError);
            return;
        }

        setFilterError("");
        startRequest({ ...draftFilters });
    }

    function handleResetFilters() {
        setDraftFilters(createEmptyFilters());
        setFilterError("");
        startRequest(createEmptyFilters());
    }

    function handleRefresh() {
        startRequest();
    }

    const filtersApplied = hasAnyFilter(request.filters);

    function renderPartError(title, part) {
        return (
            <RecordsState
                type="error"
                title={title}
                message={part.error}
                actionLabel="Retry"
                onAction={handleRefresh}
            />
        );
    }

    function renderStudents() {
        if (!parts) {
            return (
                <RecordsState type="loading" message="Loading students..." />
            );
        }

        if (parts.students.error) {
            return renderPartError(
                "Student totals could not be loaded",
                parts.students
            );
        }

        const students = parts.students.data;

        return (
            <>
                <div className="rr-kpi-grid">
                    <StatCard
                        label="Registered students"
                        value={students.total}
                    />
                    <StatCard label="Eligible" value={students.eligible} />
                    <StatCard
                        label="Not eligible"
                        value={students.notEligible}
                    />
                    <StatCard
                        label="Active accounts"
                        value={students.active}
                    />
                    <StatCard
                        label="Inactive accounts"
                        value={students.inactive}
                    />
                </div>

                <p className="rr-note">
                    Current student account figures. They are not affected by
                    the date range or direction filter.
                </p>
            </>
        );
    }

    function renderBoardings() {
        if (!parts) {
            return (
                <RecordsState
                    type="loading"
                    message="Loading boarding activity..."
                />
            );
        }

        if (parts.summary.error) {
            return renderPartError(
                "Boarding activity could not be loaded",
                parts.summary
            );
        }

        const summary = parts.summary.data;
        const totals = summary.totals;

        return (
            <>
                <p className="rr-note">
                    Travel dates {summary.range.from} to {summary.range.to}
                    {request.filters.from ? "" : " (today by default)"}
                    {summary.direction
                        ? ", " +
                          (summary.direction === "to_diu"
                              ? "to DIU"
                              : "from DIU") +
                          " trips only"
                        : ""}
                    . {summary.basis}
                </p>

                <div className="rr-kpi-grid">
                    <StatCard
                        label="Student boardings"
                        value={totals.studentBoardings}
                    />
                    <StatCard label="Trips" value={totals.tripsInRange} />
                    <StatCard
                        label="Trips with boardings"
                        value={totals.tripsWithBoardings}
                    />
                </div>

                {totals.tripsInRange === 0 ? (
                    <RecordsState
                        type="empty"
                        title="No trips in this range"
                        message="No trips exist for the selected travel dates, so there is no boarding activity to chart."
                    />
                ) : (
                    <>
                        <DailyBarChart days={summary.daily} />

                        <div className="rr-chart-grid">
                            <HorizontalBarChart
                                title="Boardings by bus"
                                unit="boardings"
                                items={summary.byBus.map(function (entry) {
                                    return {
                                        key: entry.id || "unknown-bus",
                                        label: entry.bus
                                            ? entry.bus.busNumber +
                                              (entry.bus.busName
                                                  ? " · " + entry.bus.busName
                                                  : "")
                                            : "Bus not found",
                                        detail:
                                            entry.trips +
                                            (entry.trips === 1
                                                ? " trip"
                                                : " trips"),
                                        value: entry.boardings
                                    };
                                })}
                            />

                            <HorizontalBarChart
                                title="Boardings by route"
                                unit="boardings"
                                items={summary.byRoute.map(function (entry) {
                                    return {
                                        key: entry.id || "unknown-route",
                                        label: entry.route
                                            ? entry.route.routeNumber +
                                              (entry.route.routeName
                                                  ? " · " +
                                                    entry.route.routeName
                                                  : "")
                                            : "Route not found",
                                        detail:
                                            entry.trips +
                                            (entry.trips === 1
                                                ? " trip"
                                                : " trips"),
                                        value: entry.boardings
                                    };
                                })}
                            />
                        </div>

                        <div className="rr-chart">
                            <h4 className="rr-chart-title">
                                Trip status and actual boardings
                            </h4>

                            <div className="table-wrapper">
                                <table className="admin-table">
                                    <thead>
                                        <tr>
                                            <th>Trip status</th>
                                            <th>Trips</th>
                                            <th>Student boardings</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {tripStatuses.map(function (status) {
                                            return (
                                                <tr key={status.key}>
                                                    <td>{status.label}</td>
                                                    <td className="rr-count-cell">
                                                        {
                                                            summary
                                                                .tripStatusCounts[
                                                                status.key
                                                            ]
                                                        }
                                                    </td>
                                                    <td className="rr-count-cell">
                                                        {
                                                            summary
                                                                .boardingsByTripStatus[
                                                                status.key
                                                            ]
                                                        }
                                                    </td>
                                                </tr>
                                            );
                                        })}

                                        <tr>
                                            <td>
                                                <strong>Total</strong>
                                            </td>
                                            <td className="rr-count-cell">
                                                {
                                                    summary.tripStatusCounts
                                                        .total
                                                }
                                            </td>
                                            <td className="rr-count-cell">
                                                {
                                                    summary
                                                        .boardingsByTripStatus
                                                        .total
                                                }
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>

                            <p className="rr-note">
                                Boardings on trips that were cancelled
                                afterwards are real boarding events and stay in
                                the totals. Trip status is shown separately.
                            </p>
                        </div>
                    </>
                )}
            </>
        );
    }

    function renderOtherBoardings() {
        if (!parts || parts.summary.error) {
            return null;
        }

        const others = parts.summary.data.otherRecordCounts;

        return (
            <section className="rr-section">
                <h4 className="rr-section-title">
                    Other boarding records (all-time counts)
                </h4>

                <div className="rr-kpi-grid">
                    <StatCard
                        label="Legacy boardings, no trip (all-time)"
                        value={others.legacy}
                    />
                    <StatCard
                        label="Orphaned boardings, trip missing (all-time)"
                        value={others.orphaned}
                    />
                    <StatCard
                        label="Faculty boardings (all-time)"
                        value={others.faculty}
                    />
                </div>

                <p className="rr-note">
                    These all-time counts ignore the date range and are not
                    part of the student boarding figures above. Faculty
                    boardings are boarding events, not seat reservations.
                </p>
            </section>
        );
    }

    function renderReservations() {
        if (!parts) {
            return (
                <RecordsState
                    type="loading"
                    message="Loading reservations..."
                />
            );
        }

        if (parts.reservations.error) {
            return renderPartError(
                "Faculty reservations could not be loaded",
                parts.reservations
            );
        }

        const data = parts.reservations.data;
        const summary = data.reservationSummary;

        return (
            <>
                <div className="rr-kpi-grid">
                    <StatCard
                        label="Active reservations"
                        value={summary.active}
                    />
                    <StatCard
                        label="Cancelled reservations"
                        value={summary.cancelled}
                    />
                    <StatCard
                        label="Total reservations"
                        value={summary.total}
                    />
                </div>

                <p className="rr-note">
                    Travel dates {data.range.from} to {data.range.to}
                    {request.filters.from ? "" : " (today by default)"}.{" "}
                    {data.summaryBasis} {data.recordsBasis}
                </p>
            </>
        );
    }

    return (
        <div>
            <div className="section-heading">
                <div>
                    <h3>Monitoring & Reports</h3>
                    <p>
                        Transport activity overview based on actual boarding
                        and reservation records.
                    </p>
                </div>

                <div className="rr-header-actions">
                    <ExportCsvButton
                        disabled={loading || !parts}
                        download={function (signal) {
                            return downloadMonitoringReportCsv(
                                request.filters,
                                signal
                            );
                        }}
                    />

                    <button
                        type="button"
                        className="admin-edit-button"
                        onClick={handleRefresh}
                        disabled={loading}
                    >
                        {loading ? "Loading..." : "Refresh"}
                    </button>
                </div>
            </div>

            <form className="rr-filter-form" onSubmit={handleApplyFilters}>
                <div className="rr-filter-grid">
                    <div className="admin-form-field">
                        <label htmlFor="rrMonitoringFrom">
                            Travel date from
                        </label>
                        <input
                            id="rrMonitoringFrom"
                            name="from"
                            type="date"
                            value={draftFilters.from}
                            onChange={handleFieldChange}
                        />
                    </div>

                    <div className="admin-form-field">
                        <label htmlFor="rrMonitoringTo">Travel date to</label>
                        <input
                            id="rrMonitoringTo"
                            name="to"
                            type="date"
                            value={draftFilters.to}
                            onChange={handleFieldChange}
                        />
                    </div>

                    <div className="admin-form-field">
                        <label htmlFor="rrMonitoringDirection">
                            Direction
                        </label>
                        <select
                            id="rrMonitoringDirection"
                            name="direction"
                            value={draftFilters.direction}
                            onChange={handleFieldChange}
                        >
                            <option value="">All directions</option>
                            <option value="to_diu">To DIU</option>
                            <option value="from_diu">From DIU</option>
                        </select>
                    </div>
                </div>

                {filterError && (
                    <p className="rr-field-error" role="alert">
                        {filterError}
                    </p>
                )}

                <div className="admin-form-actions">
                    <button
                        type="submit"
                        className="admin-primary-button"
                        disabled={loading}
                    >
                        Apply filters
                    </button>

                    {(filtersApplied || hasAnyFilter(draftFilters)) && (
                        <button
                            type="button"
                            className="admin-edit-button"
                            onClick={handleResetFilters}
                        >
                            Reset
                        </button>
                    )}
                </div>
            </form>

            <div className={loading && parts ? "rr-table-busy" : undefined}>
                <section className="rr-section">
                    <h4 className="rr-section-title">Students</h4>
                    {renderStudents()}
                </section>

                <section className="rr-section">
                    <h4 className="rr-section-title">
                        Student boarding activity
                    </h4>
                    {renderBoardings()}
                </section>

                {renderOtherBoardings()}

                <section className="rr-section">
                    <h4 className="rr-section-title">
                        Faculty seat reservations
                    </h4>
                    {renderReservations()}
                </section>
            </div>

            <p className="rr-note">
                This overview is read-only. Student boardings and faculty
                reservations are counted separately and never combined.
            </p>
        </div>
    );
}

export default MonitoringReportsPanel;