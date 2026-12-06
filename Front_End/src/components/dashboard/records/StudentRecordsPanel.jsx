import { useEffect, useState } from "react";
import RecordsState from "./RecordsState.jsx";
import RecordsPagination from "./RecordsPagination.jsx";
import ExportCsvButton from "./ExportCsvButton.jsx";
import {
    downloadStudentRecordsCsv,
    fetchStudentRecords,
    getRequestErrorMessage,
    isAbortError
} from "../../../services/adminRecordsService.js";
import {
    formatDate,
    formatDateTime,
    validateDateRange
} from "./recordFormatters.js";

const DEFAULT_LIMIT = 20;

function createEmptyFilters() {
    return {
        search: "",
        eligible: "",
        active: "",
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

function StudentRecordsPanel() {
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

            fetchStudentRecords(
                {
                    ...request.filters,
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

    const filtersApplied = hasAnyFilter(request.filters);
    const students = data ? data.students || [] : [];

    function renderResults() {
        if (error) {
            return (
                <RecordsState
                    type="error"
                    title="Student records could not be loaded"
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
                    message="Loading student records..."
                />
            );
        }

        if (students.length === 0) {
            return (
                <RecordsState
                    type="empty"
                    title={
                        filtersApplied
                            ? "No students match these filters"
                            : "No students found"
                    }
                    message={
                        filtersApplied
                            ? "Try changing or clearing the filters."
                            : "No student accounts are registered yet."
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
                                <th>Student</th>
                                <th>Student ID</th>
                                <th>Transport eligibility</th>
                                <th>Actual boardings</th>
                                <th>Last boarded</th>
                                <th>Account</th>
                            </tr>
                        </thead>

                        <tbody>
                            {students.map(function (student) {
                                const eligibility =
                                    student.transportEligibility || {};

                                const boardings =
                                    student.actualBoardings || {};

                                return (
                                    <tr key={student.id}>
                                        <td>
                                            <strong>{student.name}</strong>
                                            <p>{student.email}</p>
                                        </td>

                                        <td>{student.studentId || "—"}</td>

                                        <td>
                                            <span
                                                className={
                                                    eligibility.isEligible
                                                        ? "status-badge active"
                                                        : "status-badge inactive"
                                                }
                                            >
                                                {eligibility.isEligible
                                                    ? "Eligible"
                                                    : "Not Eligible"}
                                            </span>

                                            {eligibility.semester && (
                                                <p>{eligibility.semester}</p>
                                            )}

                                            {eligibility.validUntil && (
                                                <p>
                                                    Valid until{" "}
                                                    {formatDate(
                                                        eligibility.validUntil
                                                    )}
                                                </p>
                                            )}
                                        </td>

                                        <td className="rr-count-cell">
                                            {boardings.total ?? 0}
                                        </td>

                                        <td>
                                            {formatDateTime(
                                                boardings.lastBoardedAt
                                            )}
                                        </td>

                                        <td>
                                            <span
                                                className={
                                                    student.isActive === false
                                                        ? "status-badge inactive"
                                                        : "status-badge active"
                                                }
                                            >
                                                {student.isActive === false
                                                    ? "Inactive"
                                                    : "Active"}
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
                    <h3>Student Records</h3>
                    <p>
                        {data && data.pagination
                            ? data.pagination.total +
                              (data.pagination.total === 1
                                  ? " student found"
                                  : " students found")
                            : "Search students and review their actual boardings."}
                    </p>
                </div>

                <div className="rr-header-actions">
                    <ExportCsvButton
                        disabled={loading || !data || !data.pagination || data.pagination.total === 0}
                        download={function (signal) {
                            return downloadStudentRecordsCsv(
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
                    <div className="admin-form-field rr-field-wide">
                        <label htmlFor="rrStudentSearch">Search</label>
                        <input
                            id="rrStudentSearch"
                            name="search"
                            type="search"
                            value={draftFilters.search}
                            onChange={handleFieldChange}
                            placeholder="Name, email or student ID"
                            maxLength={100}
                            autoComplete="off"
                        />
                    </div>

                    <div className="admin-form-field">
                        <label htmlFor="rrStudentEligible">
                            Eligibility
                        </label>
                        <select
                            id="rrStudentEligible"
                            name="eligible"
                            value={draftFilters.eligible}
                            onChange={handleFieldChange}
                        >
                            <option value="">All students</option>
                            <option value="true">Eligible</option>
                            <option value="false">Not eligible</option>
                        </select>
                    </div>

                    <div className="admin-form-field">
                        <label htmlFor="rrStudentActive">Account</label>
                        <select
                            id="rrStudentActive"
                            name="active"
                            value={draftFilters.active}
                            onChange={handleFieldChange}
                        >
                            <option value="">All accounts</option>
                            <option value="true">Active</option>
                            <option value="false">Inactive</option>
                        </select>
                    </div>

                    <div className="admin-form-field">
                        <label htmlFor="rrStudentFrom">
                            Boardings from
                        </label>
                        <input
                            id="rrStudentFrom"
                            name="from"
                            type="date"
                            value={draftFilters.from}
                            onChange={handleFieldChange}
                        />
                    </div>

                    <div className="admin-form-field">
                        <label htmlFor="rrStudentTo">Boardings to</label>
                        <input
                            id="rrStudentTo"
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
                    {data.statsBasis}{" "}
                    {data.range
                        ? "Boardings counted from " +
                          data.range.from +
                          " to " +
                          data.range.to +
                          "."
                        : "Boardings counted across all time."}
                </p>
            )}

            {renderResults()}

            <p className="rr-note">
                This list is read-only. To change a student's transport
                eligibility, use Student Management above.
            </p>
        </div>
    );
}

export default StudentRecordsPanel;