import { useEffect, useState } from "react";
import RecordsState from "./RecordsState.jsx";
import RecordsPagination from "./RecordsPagination.jsx";
import ExportCsvButton from "./ExportCsvButton.jsx";
import {
    downloadBoardingRecordsCsv,
    fetchBoardingRecords,
    getRequestErrorMessage,
    isAbortError
} from "../../../services/adminRecordsService.js";
import {
    formatDate,
    formatDateTime,
    formatDirection,
    formatTripStatus,
    validateDateRange
} from "./recordFormatters.js";

const DEFAULT_LIMIT = 20;
const DEFAULT_SOURCE = "trip";

const sourceOptions = [
    { value: "trip", label: "Trip boardings" },
    { value: "legacy", label: "Legacy (no trip)" },
    { value: "orphaned", label: "Orphaned (trip missing)" },
    { value: "faculty", label: "Faculty boardings" }
];

const recordTypeDetails = {
    trip: { label: "Trip boarding", className: "status-badge active" },
    legacy: {
        label: "Legacy",
        className: "status-badge rr-badge-legacy"
    },
    orphaned: {
        label: "Orphaned",
        className: "status-badge rr-badge-orphaned"
    },
    faculty: {
        label: "Faculty",
        className: "status-badge rr-badge-faculty"
    }
};

function createEmptyFilters() {
    return {
        source: DEFAULT_SOURCE,
        search: "",
        direction: "",
        tripStatus: "",
        from: "",
        to: ""
    };
}

function createInitialRequest() {
    return {
        id: 1,
        filters: createEmptyFilters(),
        page: 1,
        limit: DEFAULT_LIMIT
    };
}

function hasAnyFilter(filters) {
    const defaults = createEmptyFilters();

    return Object.keys(defaults).some(function (key) {
        return filters[key] !== defaults[key];
    });
}

function buildParams(request) {
    const filters = request.filters;
    const tripFilters = filters.source === DEFAULT_SOURCE;

    return {
        source: filters.source,
        search: filters.search,
        from: filters.from,
        to: filters.to,
        direction: tripFilters ? filters.direction : "",
        tripStatus: tripFilters ? filters.tripStatus : "",
        page: request.page,
        limit: request.limit
    };
}

function getRangeNote(data) {
    if (!data) {
        return "";
    }

    if (data.range) {
        return data.source === DEFAULT_SOURCE
            ? "Showing trips with travel dates from " +
                  data.range.from +
                  " to " +
                  data.range.to +
                  "."
            : "Showing records boarded from " +
                  data.range.from +
                  " to " +
                  data.range.to +
                  ".";
    }

    return "Showing records from all dates.";
}

function BoardingRecordsPanel() {
    const [draftFilters, setDraftFilters] = useState(createEmptyFilters);
    const [filterError, setFilterError] = useState("");
    const [request, setRequest] = useState(createInitialRequest);
    const [result, setResult] = useState({
        id: 0,
        data: null,
        error: ""
    });

    useEffect(
        function () {
            const controller = new AbortController();

            fetchBoardingRecords(buildParams(request), controller.signal)
                .then(function (data) {
                    if (controller.signal.aborted) {
                        return;
                    }

                    setResult({
                        id: request.id,
                        data,
                        error: ""
                    });
                })
                .catch(function (requestError) {
                    if (
                        isAbortError(requestError) ||
                        controller.signal.aborted
                    ) {
                        return;
                    }

                    setResult({
                        id: request.id,
                        data: null,
                        error: getRequestErrorMessage(requestError)
                    });
                });

            return function () {
                controller.abort();
            };
        },
        [request]
    );

    const isCurrent = result.id === request.id;
    const loading = !isCurrent;
    const error = isCurrent ? result.error : "";
    const data = result.data;

    function startRequest(changes) {
        setRequest(function (previous) {
            return {
                ...previous,
                ...changes,
                id: previous.id + 1
            };
        });
    }

    function handleFieldChange(event) {
        const { name, value } = event.target;

        setDraftFilters(function (previous) {
            const next = {
                ...previous,
                [name]: value
            };

            if (name === "source" && value !== DEFAULT_SOURCE) {
                next.direction = "";
                next.tripStatus = "";
            }

            return next;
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

        startRequest({
            filters: {
                ...draftFilters,
                search: draftFilters.search.trim()
            },
            page: 1
        });
    }

    function handleResetFilters() {
        setDraftFilters(createEmptyFilters());
        setFilterError("");

        startRequest({
            filters: createEmptyFilters(),
            page: 1
        });
    }

    function handleRefresh() {
        startRequest({});
    }

    function handlePageChange(page) {
        startRequest({ page });
    }

    function handleLimitChange(limit) {
        startRequest({ limit, page: 1 });
    }

    const filtersApplied = hasAnyFilter(request.filters);
    const boardings = data ? data.boardings || [] : [];
    const tripFiltersEnabled = draftFilters.source === DEFAULT_SOURCE;
    const dateLabel = tripFiltersEnabled ? "Travel date" : "Boarded";
    const others = data ? data.otherRecordCounts : null;

    function renderPassenger(boarding) {
        const passenger = boarding.passenger;

        if (!passenger) {
            return <span className="rr-cell-muted">Passenger not found</span>;
        }

        return (
            <>
                <strong>{passenger.name}</strong>
                <p>{passenger.email}</p>
                {passenger.studentId && <p>ID: {passenger.studentId}</p>}
            </>
        );
    }

    function renderBus(boarding) {
        const bus = boarding.bus;

        if (!bus) {
            return <span className="rr-cell-muted">—</span>;
        }

        return (
            <>
                <strong>{bus.busNumber || "—"}</strong>
                {bus.busName && <p>{bus.busName}</p>}
            </>
        );
    }

    function renderRoute(boarding) {
        const route = boarding.trip ? boarding.trip.route : null;

        if (!route) {
            return <span className="rr-cell-muted">—</span>;
        }

        return (
            <>
                <strong>{route.routeNumber || "—"}</strong>
                {route.routeName && <p>{route.routeName}</p>}
            </>
        );
    }

    function renderTrip(boarding) {
        const trip = boarding.trip;

        if (!trip) {
            return (
                <span className="rr-cell-muted">
                    {boarding.recordType === "orphaned"
                        ? "Trip record not found"
                        : "No trip linked"}
                </span>
            );
        }

        return (
            <>
                <strong className="rr-nowrap">
                    {formatDate(trip.travelDate)}
                </strong>
                <p>
                    {trip.departureTime || "—"} ·{" "}
                    {formatDirection(trip.direction)}
                </p>
                <p>{formatTripStatus(trip.status)}</p>
            </>
        );
    }

    function renderResults() {
        if (error) {
            return (
                <RecordsState
                    type="error"
                    title="Boarding records could not be loaded"
                    message={error}
                    actionLabel="Retry"
                    onAction={handleRefresh}
                />
            );
        }

        if (!data) {
            return (
                <RecordsState
                    type="loading"
                    message="Loading boarding records..."
                />
            );
        }

        if (boardings.length === 0) {
            return (
                <RecordsState
                    type="empty"
                    title={
                        filtersApplied
                            ? "No boarding records match these filters"
                            : "No boarding records found"
                    }
                    message={
                        filtersApplied
                            ? "Try changing or clearing the filters."
                            : "No boardings were recorded for today. Choose a date range to look at other days."
                    }
                    actionLabel={filtersApplied ? "Clear filters" : undefined}
                    onAction={filtersApplied ? handleResetFilters : undefined}
                />
            );
        }

        return (
            <>
                <div
                    className={
                        loading
                            ? "table-wrapper rr-table-busy"
                            : "table-wrapper"
                    }
                    aria-busy={loading}
                >
                    <table className="admin-table">
                        <thead>
                            <tr>
                                <th>Passenger</th>
                                <th>Bus</th>
                                <th>Route</th>
                                <th>Trip</th>
                                <th>Boarded at</th>
                                <th>Record type</th>
                            </tr>
                        </thead>

                        <tbody>
                            {boardings.map(function (boarding) {
                                const type =
                                    recordTypeDetails[boarding.recordType] ||
                                    recordTypeDetails.legacy;

                                return (
                                    <tr key={boarding.id}>
                                        <td>{renderPassenger(boarding)}</td>
                                        <td>{renderBus(boarding)}</td>
                                        <td>{renderRoute(boarding)}</td>
                                        <td>{renderTrip(boarding)}</td>
                                        <td className="rr-nowrap">
                                            {formatDateTime(
                                                boarding.boardedAt
                                            )}
                                        </td>
                                        <td>
                                            <span className={type.className}>
                                                {boarding.recordType in
                                                recordTypeDetails
                                                    ? type.label
                                                    : "Unknown"}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                <RecordsPagination
                    pagination={data.pagination}
                    disabled={loading}
                    onPageChange={handlePageChange}
                    onLimitChange={handleLimitChange}
                />
            </>
        );
    }

    return (
        <div>
            <div className="section-heading">
                <div>
                    <h3>Boarding Records</h3>
                    <p>
                        {data && data.pagination
                            ? data.pagination.total +
                              (data.pagination.total === 1
                                  ? " record found"
                                  : " records found")
                            : "Review actual boardings recorded by drivers."}
                    </p>
                </div>

                <div className="rr-header-actions">
                    <ExportCsvButton
                        disabled={loading || !data || !data.pagination || data.pagination.total === 0}
                        download={function (signal) {
                            return downloadBoardingRecordsCsv(
                                {
                                    ...buildParams(request),
                                    page: "",
                                    limit: ""
                                },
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
                    <div className="admin-form-field rr-field-wide">
                        <label htmlFor="rrBoardingSearch">Search</label>
                        <input
                            id="rrBoardingSearch"
                            name="search"
                            type="search"
                            value={draftFilters.search}
                            onChange={handleFieldChange}
                            placeholder="Passenger name, email or ID"
                            maxLength={100}
                            autoComplete="off"
                        />
                    </div>

                    <div className="admin-form-field">
                        <label htmlFor="rrBoardingSource">Record type</label>
                        <select
                            id="rrBoardingSource"
                            name="source"
                            value={draftFilters.source}
                            onChange={handleFieldChange}
                        >
                            {sourceOptions.map(function (option) {
                                return (
                                    <option
                                        key={option.value}
                                        value={option.value}
                                    >
                                        {option.label}
                                    </option>
                                );
                            })}
                        </select>
                    </div>

                    <div
                        className={
                            tripFiltersEnabled
                                ? "admin-form-field"
                                : "admin-form-field rr-field-disabled"
                        }
                    >
                        <label htmlFor="rrBoardingDirection">Direction</label>
                        <select
                            id="rrBoardingDirection"
                            name="direction"
                            value={draftFilters.direction}
                            onChange={handleFieldChange}
                            disabled={!tripFiltersEnabled}
                        >
                            <option value="">All directions</option>
                            <option value="to_diu">To DIU</option>
                            <option value="from_diu">From DIU</option>
                        </select>
                    </div>

                    <div
                        className={
                            tripFiltersEnabled
                                ? "admin-form-field"
                                : "admin-form-field rr-field-disabled"
                        }
                    >
                        <label htmlFor="rrBoardingTripStatus">
                            Trip status
                        </label>
                        <select
                            id="rrBoardingTripStatus"
                            name="tripStatus"
                            value={draftFilters.tripStatus}
                            onChange={handleFieldChange}
                            disabled={!tripFiltersEnabled}
                        >
                            <option value="">All statuses</option>
                            <option value="scheduled">Scheduled</option>
                            <option value="boarding">Boarding</option>
                            <option value="in_progress">In progress</option>
                            <option value="completed">Completed</option>
                            <option value="cancelled">Cancelled</option>
                        </select>
                    </div>

                    <div className="admin-form-field">
                        <label htmlFor="rrBoardingFrom">
                            {dateLabel} from
                        </label>
                        <input
                            id="rrBoardingFrom"
                            name="from"
                            type="date"
                            value={draftFilters.from}
                            onChange={handleFieldChange}
                        />
                    </div>

                    <div className="admin-form-field">
                        <label htmlFor="rrBoardingTo">{dateLabel} to</label>
                        <input
                            id="rrBoardingTo"
                            name="to"
                            type="date"
                            value={draftFilters.to}
                            onChange={handleFieldChange}
                        />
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

            {data && (
                <p className="rr-note">
                    {getRangeNote(data)}
                </p>
            )}

            {others && (
                <p className="rr-note">
                    Record counts across all dates: legacy {others.legacy},
                    orphaned {others.orphaned}, faculty {others.faculty}.
                    These are shown only when Record type is changed.
                </p>
            )}

            {renderResults()}

            <p className="rr-note">
                This list is read-only. Boarding records are separate from
                faculty seat reservations.
            </p>
        </div>
    );
}

export default BoardingRecordsPanel;