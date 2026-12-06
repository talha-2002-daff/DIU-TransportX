import { useEffect, useRef, useState } from "react";
import RecordsState from "./RecordsState.jsx";
import RecordsPagination from "./RecordsPagination.jsx";
import {
    downloadFacultyReservationsCsv,
    fetchFacultyReservations,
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
const seatNumbers = [1, 2, 3, 4, 5, 6];

const tripLinkDetails = {
    linked: { label: "Linked", className: "status-badge active" },
    unlinked: {
        label: "Unlinked",
        className: "status-badge rr-badge-unlinked"
    },
    missing: {
        label: "Trip missing",
        className: "status-badge rr-badge-missing"
    }
};

function createEmptyFilters() {
    return {
        search: "",
        status: "",
        seatNumber: "",
        direction: "",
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
    return Object.keys(filters).some(function (key) {
        return Boolean(filters[key]);
    });
}

function buildFilterParams(filters) {
    return {
        search: filters.search,
        status: filters.status,
        seatNumber: filters.seatNumber,
        direction: filters.direction,
        from: filters.from,
        to: filters.to
    };
}

function formatDayType(value) {
    if (value === "friday") {
        return "Friday";
    }

    return value === "regular" ? "Regular" : "";
}

function saveBlobAsFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(function () {
        URL.revokeObjectURL(url);
    }, 1000);
}

function FacultyReservationsPanel() {
    const [draftFilters, setDraftFilters] = useState(createEmptyFilters);
    const [filterError, setFilterError] = useState("");
    const [request, setRequest] = useState(createInitialRequest);
    const [result, setResult] = useState({
        id: 0,
        data: null,
        error: ""
    });
    const [exportState, setExportState] = useState({
        busy: false,
        error: ""
    });
    const exportController = useRef(null);

    useEffect(
        function () {
            const controller = new AbortController();

            fetchFacultyReservations(
                {
                    ...buildFilterParams(request.filters),
                    page: request.page,
                    limit: request.limit
                },
                controller.signal
            )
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

    useEffect(function () {
        return function () {
            if (exportController.current) {
                exportController.current.abort();
            }
        };
    }, []);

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

    async function handleExport() {
        if (exportController.current) {
            exportController.current.abort();
        }

        const controller = new AbortController();

        exportController.current = controller;
        setExportState({ busy: true, error: "" });

        try {
            const file = await downloadFacultyReservationsCsv(
                buildFilterParams(request.filters),
                controller.signal
            );

            if (controller.signal.aborted) {
                return;
            }

            saveBlobAsFile(file.blob, file.filename);
            setExportState({ busy: false, error: "" });
        } catch (exportError) {
            if (isAbortError(exportError) || controller.signal.aborted) {
                return;
            }

            setExportState({
                busy: false,
                error: getRequestErrorMessage(exportError)
            });
        }
    }

    const filtersApplied = hasAnyFilter(request.filters);
    const reservations = data ? data.reservations || [] : [];
    const summary = data ? data.reservationSummary : null;

    function renderFaculty(reservation) {
        const faculty = reservation.faculty;

        if (!faculty) {
            return <span className="rr-cell-muted">Faculty not found</span>;
        }

        return (
            <>
                <strong>{faculty.name}</strong>
                <p>{faculty.email}</p>
            </>
        );
    }

    function renderSchedule(reservation) {
        const schedule = reservation.schedule;

        if (!schedule) {
            return (
                <span className="rr-cell-muted">Schedule not found</span>
            );
        }

        const route = schedule.route;
        const bus = schedule.bus;
        const dayType = formatDayType(schedule.dayType);

        return (
            <>
                <strong>
                    {route ? route.routeNumber || "—" : "—"}
                </strong>
                {route && route.routeName && <p>{route.routeName}</p>}
                <p>
                    {bus
                        ? "Bus " + (bus.busNumber || "—")
                        : "No bus assigned"}
                    {bus && bus.busName ? " · " + bus.busName : ""}
                </p>
                {dayType && <p>{dayType} schedule</p>}
                {schedule.isActive === false && <p>Schedule inactive</p>}
            </>
        );
    }

    function renderTripLink(reservation) {
        const details =
            tripLinkDetails[reservation.tripLinkStatus] ||
            tripLinkDetails.unlinked;
        const trip = reservation.trip;

        return (
            <>
                <span className={details.className}>{details.label}</span>

                {trip && (
                    <>
                        <p>{formatTripStatus(trip.status)}</p>
                        {trip.bus && trip.bus.busNumber && (
                            <p>Bus {trip.bus.busNumber}</p>
                        )}
                    </>
                )}

                {reservation.tripLinkStatus === "unlinked" && (
                    <p>No trip created yet</p>
                )}

                {reservation.tripLinkStatus === "missing" && (
                    <p>Trip record not found</p>
                )}
            </>
        );
    }

    function renderResults() {
        if (error) {
            return (
                <RecordsState
                    type="error"
                    title="Faculty reservations could not be loaded"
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
                    message="Loading faculty reservations..."
                />
            );
        }

        if (reservations.length === 0) {
            return (
                <RecordsState
                    type="empty"
                    title={
                        filtersApplied
                            ? "No reservations match these filters"
                            : "No faculty reservations found"
                    }
                    message={
                        filtersApplied
                            ? "Try changing or clearing the filters."
                            : "There are no reservations for today. Choose a date range to look at other days."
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
                                <th>Faculty</th>
                                <th>Travel</th>
                                <th>Seat</th>
                                <th>Schedule</th>
                                <th>Reservation</th>
                                <th>Trip link</th>
                            </tr>
                        </thead>

                        <tbody>
                            {reservations.map(function (reservation) {
                                const cancelled =
                                    reservation.status === "cancelled";

                                return (
                                    <tr key={reservation.id}>
                                        <td>{renderFaculty(reservation)}</td>

                                        <td>
                                            <strong className="rr-nowrap">
                                                {formatDate(
                                                    reservation.travelDate
                                                )}
                                            </strong>
                                            <p>
                                                {reservation.departureTime ||
                                                    "—"}{" "}
                                                ·{" "}
                                                {formatDirection(
                                                    reservation.direction
                                                )}
                                            </p>
                                        </td>

                                        <td className="rr-count-cell">
                                            {reservation.seatNumber ?? "—"}
                                        </td>

                                        <td>{renderSchedule(reservation)}</td>

                                        <td>
                                            <span
                                                className={
                                                    cancelled
                                                        ? "status-badge inactive"
                                                        : "status-badge active"
                                                }
                                            >
                                                {cancelled
                                                    ? "Cancelled"
                                                    : "Active"}
                                            </span>
                                            <p>
                                                Reserved{" "}
                                                {formatDateTime(
                                                    reservation.reservedAt
                                                )}
                                            </p>
                                            {cancelled && (
                                                <p>
                                                    Cancelled{" "}
                                                    {formatDateTime(
                                                        reservation.cancelledAt
                                                    )}
                                                </p>
                                            )}
                                        </td>

                                        <td>{renderTripLink(reservation)}</td>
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
                    <h3>Faculty Reservations</h3>
                    <p>
                        {data && data.pagination
                            ? data.pagination.total +
                              (data.pagination.total === 1
                                  ? " reservation found"
                                  : " reservations found")
                            : "Review faculty seat reservations."}
                    </p>
                </div>

                <div className="rr-header-actions">
                    <button
                        type="button"
                        className="admin-edit-button"
                        onClick={handleExport}
                        disabled={
                            exportState.busy ||
                            loading ||
                            !data ||
                            !data.pagination ||
                            data.pagination.total === 0
                        }
                    >
                        {exportState.busy ? "Exporting..." : "Export CSV"}
                    </button>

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

            {exportState.error && (
                <p className="rr-field-error" role="alert">
                    Export failed: {exportState.error}
                </p>
            )}

            <form className="rr-filter-form" onSubmit={handleApplyFilters}>
                <div className="rr-filter-grid">
                    <div className="admin-form-field rr-field-wide">
                        <label htmlFor="rrReservationSearch">Search</label>
                        <input
                            id="rrReservationSearch"
                            name="search"
                            type="search"
                            value={draftFilters.search}
                            onChange={handleFieldChange}
                            placeholder="Faculty name or email"
                            maxLength={100}
                            autoComplete="off"
                        />
                    </div>

                    <div className="admin-form-field">
                        <label htmlFor="rrReservationStatus">Status</label>
                        <select
                            id="rrReservationStatus"
                            name="status"
                            value={draftFilters.status}
                            onChange={handleFieldChange}
                        >
                            <option value="">All statuses</option>
                            <option value="active">Active</option>
                            <option value="cancelled">Cancelled</option>
                        </select>
                    </div>

                    <div className="admin-form-field">
                        <label htmlFor="rrReservationSeat">Seat</label>
                        <select
                            id="rrReservationSeat"
                            name="seatNumber"
                            value={draftFilters.seatNumber}
                            onChange={handleFieldChange}
                        >
                            <option value="">All seats</option>
                            {seatNumbers.map(function (seat) {
                                return (
                                    <option key={seat} value={String(seat)}>
                                        Seat {seat}
                                    </option>
                                );
                            })}
                        </select>
                    </div>

                    <div className="admin-form-field">
                        <label htmlFor="rrReservationDirection">
                            Direction
                        </label>
                        <select
                            id="rrReservationDirection"
                            name="direction"
                            value={draftFilters.direction}
                            onChange={handleFieldChange}
                        >
                            <option value="">All directions</option>
                            <option value="to_diu">To DIU</option>
                            <option value="from_diu">From DIU</option>
                        </select>
                    </div>

                    <div className="admin-form-field">
                        <label htmlFor="rrReservationFrom">
                            Travel date from
                        </label>
                        <input
                            id="rrReservationFrom"
                            name="from"
                            type="date"
                            value={draftFilters.from}
                            onChange={handleFieldChange}
                        />
                    </div>

                    <div className="admin-form-field">
                        <label htmlFor="rrReservationTo">
                            Travel date to
                        </label>
                        <input
                            id="rrReservationTo"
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

            {data && data.range && (
                <p className="rr-note">
                    Showing reservations with travel dates from{" "}
                    {data.range.from} to {data.range.to}
                    {request.filters.from ? "." : " (today by default)."}
                </p>
            )}

            {summary && (
                <div className="rr-summary">
                    <section className="stats-grid" aria-label="Reservation summary">
                        <article className="stat-card">
                            <p>Active reservations</p>
                            <h2>{summary.active}</h2>
                        </article>

                        <article className="stat-card">
                            <p>Cancelled reservations</p>
                            <h2>{summary.cancelled}</h2>
                        </article>

                        <article className="stat-card">
                            <p>Total reservations</p>
                            <h2>{summary.total}</h2>
                        </article>
                    </section>

                    <p className="rr-note">
                        {data.summaryBasis} {data.recordsBasis}
                    </p>
                </div>
            )}

            {renderResults()}

            <p className="rr-note">
                This list is read-only. Export CSV uses the filters that are
                currently applied and is limited to 5,000 records.
            </p>
        </div>
    );
}

export default FacultyReservationsPanel;