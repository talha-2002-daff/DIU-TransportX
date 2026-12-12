
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../../services/api.js";
import Button from "../common/Button.jsx";
import DashboardFeedback from "../common/DashboardFeedback.jsx";
import StatusBadge from "../common/StatusBadge.jsx";
import { useConfirm } from "../common/useConfirm.js";
import {
    DIRECTIONS,
    DIRECTION_LABELS,
    buildStopRequest,
    createDraftFromRoute,
    createEmptyDraft,
    isSameDraft,
    validateDraft
} from "../../utils/routeStops.js";
import RouteStopEditor from "./RouteStopEditor.jsx";

function createEmptyRouteForm() {
    return {
        routeNumber: "",
        routeName: "",
        routeDetails: ""
    };
}

function joinRouteDetails(route) {
    return Array.isArray(route.routeDetails)
        ? route.routeDetails.join(", ")
        : "";
}

function createEmptyScheduleForm() {
    return {
        route: "",
        bus: "",
        direction: "to_diu",
        departureTime: "07:30",
        dayType: "regular",
        facultyEligible: true
    };
}

function RouteScheduleManagement({ buses }) {
    const confirm = useConfirm();
    const [routes, setRoutes] = useState([]);
    const [schedules, setSchedules] = useState([]);

    const [routeForm, setRouteForm] = useState(createEmptyRouteForm);
    const [scheduleForm, setScheduleForm] = useState(createEmptyScheduleForm);

    const [editingRouteId, setEditingRouteId] = useState(null);
    const [editingScheduleId, setEditingScheduleId] = useState(null);

    // Structured stops. null means the route has none (a legacy route).
    const [stopDraft, setStopDraft] = useState(null);
    const [savedStopDraft, setSavedStopDraft] = useState(null);
    const [savedRouteDetails, setSavedRouteDetails] = useState("");
    const [showStopProblems, setShowStopProblems] = useState(false);
    // { message }: a new object each time, so a repeated error is focused again.
    const [stopSaveError, setStopSaveError] = useState(null);
    const [openingRouteId, setOpeningRouteId] = useState(null);
    const routePanelRef = useRef(null);
    const stopSaveErrorRef = useRef(null);

    const stopsChanged = !isSameDraft(stopDraft, savedStopDraft);

    const [loading, setLoading] = useState(true);
    const [savingRoute, setSavingRoute] = useState(false);
    const [savingSchedule, setSavingSchedule] = useState(false);

    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const dataRequestRef = useRef(0);

    function requestRouteScheduleData() {
        dataRequestRef.current += 1;
        const requestId = dataRequestRef.current;

        return Promise.all([
            apiRequest("/routes"),
            apiRequest("/schedules")
        ]).then(function (results) {
            if (requestId === dataRequestRef.current) {
                setRoutes(results[0].routes || []);
                setSchedules(results[1].schedules || []);
            }
        }).catch(function (requestError) {
            if (requestId === dataRequestRef.current) {
                setError(
                    requestError.message || "Failed to load routes and schedules"
                );
            }
        }).finally(function () {
            if (requestId === dataRequestRef.current) {
                setLoading(false);
            }
        });
    }

    async function loadRouteScheduleData() {
        setLoading(true);
        setError("");

        await requestRouteScheduleData();
    }

    useEffect(function () {
        requestRouteScheduleData();
    }, []);

    // Warn before the browser closes or reloads the page with unsaved stops.
    useEffect(function () {
        if (!stopsChanged) {
            return undefined;
        }

        function handleBeforeUnload(event) {
            event.preventDefault();
        }

        window.addEventListener("beforeunload", handleBeforeUnload);

        return function () {
            window.removeEventListener("beforeunload", handleBeforeUnload);
        };
    }, [stopsChanged]);

    useEffect(function () {
        if (stopSaveError) {
            stopSaveErrorRef.current?.focus();
        }
    }, [stopSaveError]);

    function handleRouteFormChange(event) {
        const { name, value } = event.target;

        setRouteForm(function (previousForm) {
            return {
                ...previousForm,
                [name]: value
            };
        });
    }

    function handleScheduleFormChange(event) {
        const { name, value } = event.target;

        setScheduleForm(function (previousForm) {
            return {
                ...previousForm,
                [name]: value
            };
        });
    }

    function resetRouteForm() {
        setRouteForm(createEmptyRouteForm());
        setEditingRouteId(null);
        setSavedRouteDetails("");
        loadStopDraft(null);
    }

    function loadStopDraft(draft) {
        setStopDraft(draft);
        setSavedStopDraft(draft);
        setShowStopProblems(false);
        setStopSaveError(null);
    }

    function changeStopDraft(draft) {
        setStopDraft(draft);
        setStopSaveError(null);
    }

    // Resolves true when there is nothing to lose or the admin agrees to lose it.
    async function confirmDiscardStops() {
        if (!stopsChanged || isSameDraft(stopDraft, createEmptyDraft())) {
            return true;
        }

        return confirm({
            title: "Discard stop changes",
            message: "The directional stops have unsaved changes. Discard them?",
            confirmLabel: "Discard changes",
            cancelLabel: "Keep editing",
            tone: "danger"
        });
    }

    async function handleCancelEditing() {
        if (await confirmDiscardStops()) {
            resetRouteForm();
        }
    }

    async function handleResetStops() {
        if (await confirmDiscardStops()) {
            loadStopDraft(savedStopDraft);
        }
    }

    function resetScheduleForm() {
        setScheduleForm(createEmptyScheduleForm());
        setEditingScheduleId(null);
    }

    async function handleRouteSubmit(event) {
        event.preventDefault();

        const routeDetails = routeForm.routeDetails
            .split(",")
            .map(function (point) {
                return point.trim();
            })
            .filter(function (point) {
                return point.length > 0;
            });

        if (routeDetails.length === 0) {
            setError("Please enter at least one route point.");
            setMessage("");
            return;
        }

        // Stops are sent only when they changed, so other edits cannot affect them.
        const sendStops = stopDraft !== null && stopsChanged;

        setMessage("");
        setError("");
        setStopSaveError(null);

        if (sendStops && validateDraft(stopDraft).length > 0) {
            setShowStopProblems(true);
            setStopSaveError({
                message: "Not saved. Correct the problems shown in Directional stops."
            });
            return;
        }

        setSavingRoute(true);

        try {
            const routeData = {
                routeNumber: routeForm.routeNumber.trim().toUpperCase(),
                routeName: routeForm.routeName.trim(),
                routeDetails
            };

            if (sendStops) {
                Object.assign(routeData, buildStopRequest(stopDraft, savedStopDraft));

                // Saving stops must not rewrite route points nobody edited.
                if (editingRouteId && routeForm.routeDetails === savedRouteDetails) {
                    delete routeData.routeDetails;
                }
            }

            const result = await apiRequest(
                editingRouteId
                    ? "/routes/" + editingRouteId
                    : "/routes",
                {
                    method: editingRouteId ? "PATCH" : "POST",
                    body: JSON.stringify(routeData)
                }
            );

            setMessage(
                result.message || "Route saved successfully"
            );

            resetRouteForm();

            if (sendStops) {
                // The button is far below the success message when the editor is open.
                routePanelRef.current?.scrollIntoView();
            }

            await loadRouteScheduleData();
        } catch (requestError) {
            const reason = requestError.message || "Failed to save route";

            if (stopDraft) {
                setStopSaveError({ message: reason });
            } else {
                setError(reason);
            }
        } finally {
            setSavingRoute(false);
        }
    }

    async function handleEditRoute(listedRoute) {
        if (!(await confirmDiscardStops())) {
            return;
        }

        setMessage("");
        setError("");
        setOpeningRouteId(listedRoute._id);

        try {
            // The list may be old; editing must start from the stored stops.
            const { route } = await apiRequest("/routes/" + listedRoute._id);

            setEditingRouteId(route._id);

            setRouteForm({
                routeNumber: route.routeNumber || "",
                routeName: route.routeName || "",
                routeDetails: joinRouteDetails(route)
            });

            setSavedRouteDetails(joinRouteDetails(route));
            loadStopDraft(createDraftFromRoute(route));
        } catch (requestError) {
            setError(requestError.message || "Failed to load route");
        } finally {
            setOpeningRouteId(null);
            // Show the filled form, or the error above it.
            routePanelRef.current?.scrollIntoView();
        }
    }

    async function handleDeactivateRoute(route) {
        const confirmed = await confirm({
            title: "Deactivate route",
            message: "Deactivate route " + route.routeNumber + "?",
            confirmLabel: "Deactivate",
            tone: "danger"
        });

        if (!confirmed) {
            return;
        }

        setMessage("");
        setError("");

        try {
            const result = await apiRequest(
                "/routes/" + route._id + "/deactivate",
                {
                    method: "PATCH"
                }
            );

            setMessage(result.message || "Route deactivated successfully");

            if (editingRouteId === route._id) {
                resetRouteForm();
            }

            await loadRouteScheduleData();
        } catch (requestError) {
            setError(requestError.message || "Failed to deactivate route");
        }
    }

    async function handleScheduleSubmit(event) {
        event.preventDefault();

        setSavingSchedule(true);
        setMessage("");
        setError("");

        try {
            const scheduleData = {
                route: scheduleForm.route,
                bus: scheduleForm.bus,
                direction: scheduleForm.direction,
                departureTime: scheduleForm.departureTime,
                dayType: scheduleForm.dayType,
                facultyEligible: scheduleForm.facultyEligible
            };

            const result = await apiRequest(
                editingScheduleId
                    ? "/schedules/" + editingScheduleId
                    : "/schedules",
                {
                    method: editingScheduleId ? "PATCH" : "POST",
                    body: JSON.stringify(scheduleData)
                }
            );

            setMessage(
                result.message || "Schedule saved successfully"
            );

            resetScheduleForm();
            await loadRouteScheduleData();
        } catch (requestError) {
            setError(requestError.message || "Failed to save schedule");
        } finally {
            setSavingSchedule(false);
        }
    }

    function handleEditSchedule(schedule) {
        setEditingScheduleId(schedule._id);

        setScheduleForm({
            route: schedule.route?._id || "",
            bus: schedule.bus?._id || "",
            direction: schedule.direction || "to_diu",
            departureTime: schedule.departureTime || "07:30",
            dayType: schedule.dayType || "regular",
            facultyEligible: schedule.facultyEligible !== false
        });

        setMessage("");
        setError("");
    }

    async function handleDeactivateSchedule(schedule) {
        const confirmed = await confirm({
            title: "Deactivate schedule",
            message: "Deactivate this schedule?",
            confirmLabel: "Deactivate",
            tone: "danger"
        });

        if (!confirmed) {
            return;
        }

        setMessage("");
        setError("");

        try {
            const result = await apiRequest(
                "/schedules/" + schedule._id + "/deactivate",
                {
                    method: "PATCH"
                }
            );

            setMessage(
                result.message || "Schedule deactivated successfully"
            );

            if (editingScheduleId === schedule._id) {
                resetScheduleForm();
            }

            await loadRouteScheduleData();
        } catch (requestError) {
            setError(
                requestError.message || "Failed to deactivate schedule"
            );
        }
    }

    const activeRoutes = routes.filter(function (route) {
        return route.isActive !== false;
    });

    const activeBuses = buses.filter(function (bus) {
        return bus.isActive !== false;
    });

    const routeFormBusy = savingRoute || openingRouteId !== null;

    if (loading) {
        return (
            <section className="panel">
                <p>Loading routes and schedules...</p>
            </section>
        );
    }

    return (
        <>
            <section className="panel admin-form-panel" ref={routePanelRef}>
                <div className="section-heading">
                    <div>
                        <h2>Route Management</h2>
                        <p>
                            Create and manage transport routes and their pickup points.
                        </p>
                    </div>
                </div>

                {message && (
                    <section className="admin-success">
                        <p>{message}</p>
                        <button
                            type="button"
                            onClick={function () {
                                setMessage("");
                            }}
                        >
                            Dismiss
                        </button>
                    </section>
                )}

                {error && (
                    <section className="error-message">
                        <p>{error}</p>
                        <button
                            type="button"
                            onClick={function () {
                                setError("");
                            }}
                        >
                            Dismiss
                        </button>
                    </section>
                )}

                <form onSubmit={handleRouteSubmit}>
                    <fieldset className="route-form-fieldset" disabled={routeFormBusy}>
                        <div className="admin-form-grid">
                            <div className="admin-form-field">
                                <label htmlFor="routeNumber">Route Number</label>
                                <input
                                    id="routeNumber"
                                    name="routeNumber"
                                    value={routeForm.routeNumber}
                                    onChange={handleRouteFormChange}
                                    placeholder="Example: R1"
                                    required
                                />
                            </div>

                            <div className="admin-form-field">
                                <label htmlFor="routeName">Route Name</label>
                                <input
                                    id="routeName"
                                    name="routeName"
                                    value={routeForm.routeName}
                                    onChange={handleRouteFormChange}
                                    placeholder="Example: Dhanmondi to DSC"
                                    required
                                />
                            </div>

                            <div className="admin-form-field">
                                <label htmlFor="routeDetails">Route Points</label>
                                <textarea
                                    id="routeDetails"
                                    name="routeDetails"
                                    value={routeForm.routeDetails}
                                    onChange={handleRouteFormChange}
                                    placeholder="Dhanmondi, Shyamoli, Technical Mor, DSC"
                                    rows="3"
                                    required
                                />
                                <span>
                                    Separate each pickup point with a comma.
                                </span>
                            </div>
                        </div>

                        <section className="route-stops-panel" aria-labelledby="route-stops-title">
                            <div className="route-stops-panel-header">
                                <div>
                                    <h3 id="route-stops-title">Directional stops</h3>
                                    <p className="route-stops-help">
                                        {stopDraft
                                            ? "Saved together with the route. Route Points above are separate and are not changed by these stops."
                                            : "Optional. No directional stops are set up for this route, so it uses only the Route Points above."}
                                    </p>
                                </div>

                                {!stopDraft && (
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        icon="route"
                                        onClick={function () {
                                            changeStopDraft(createEmptyDraft());
                                        }}
                                    >
                                        Configure directional stops
                                    </Button>
                                )}

                                {stopDraft && stopsChanged && (
                                    <Button variant="ghost" size="sm" onClick={handleResetStops}>
                                        {savedStopDraft ? "Undo stop changes" : "Cancel stop setup"}
                                    </Button>
                                )}
                            </div>

                            {stopDraft && (
                                <RouteStopEditor
                                    draft={stopDraft}
                                    onChange={changeStopDraft}
                                    showProblems={showStopProblems}
                                />
                            )}
                        </section>

                        {stopSaveError && (
                            <div className="route-stops-save-error" ref={stopSaveErrorRef} tabIndex={-1}>
                                <DashboardFeedback tone="error">{stopSaveError.message}</DashboardFeedback>
                            </div>
                        )}

                        <div className="admin-form-actions">
                            <button
                                type="submit"
                                className="admin-primary-button"
                                disabled={savingRoute}
                            >
                                {savingRoute
                                    ? "Saving..."
                                    : editingRouteId
                                        ? "Update Route"
                                        : "Create Route"}
                            </button>

                            {editingRouteId && (
                                <button
                                    type="button"
                                    className="admin-edit-button"
                                    onClick={handleCancelEditing}
                                >
                                    Cancel Editing
                                </button>
                            )}
                        </div>
                    </fieldset>
                </form>

                <div className="section-heading">
                    <div>
                        <h3>Registered Routes</h3>
                        <p>{activeRoutes.length} active routes</p>
                    </div>
                </div>

                {activeRoutes.length === 0 ? (
                    <p>No active routes found.</p>
                ) : (
                    <div className="table-wrapper">
                        <table className="admin-table">
                            <thead>
                                <tr>
                                    <th>Route Number</th>
                                    <th>Route Name</th>
                                    <th>Route Points</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>

                            <tbody>
                                {activeRoutes.map(function (route) {
                                    return (
                                        <tr key={route._id}>
                                            <td>
                                                <strong>{route.routeNumber}</strong>
                                            </td>
                                            <td>{route.routeName}</td>
                                            <td>
                                                {Array.isArray(route.routeDetails)
                                                    ? route.routeDetails.join(" → ")
                                                    : ""}
                                                {route.directions && (
                                                    <div className="route-stops-table-badge">
                                                        <StatusBadge tone="success">
                                                            Directional stops: {DIRECTIONS
                                                                .filter(function (direction) {
                                                                    return route.directions[direction];
                                                                })
                                                                .map(function (direction) {
                                                                    return DIRECTION_LABELS[direction];
                                                                })
                                                                .join(", ")}
                                                        </StatusBadge>
                                                    </div>
                                                )}
                                            </td>
                                            <td>
                                                <div className="admin-row-actions">
                                                    <button
                                                        type="button"
                                                        className="admin-edit-button"
                                                        disabled={routeFormBusy}
                                                        onClick={function () {
                                                            handleEditRoute(route);
                                                        }}
                                                    >
                                                        {openingRouteId === route._id ? "Loading..." : "Edit"}
                                                    </button>

                                                    <button
                                                        type="button"
                                                        className="admin-deactivate-button"
                                                        onClick={function () {
                                                            handleDeactivateRoute(route);
                                                        }}
                                                    >
                                                        Deactivate
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            <section className="panel admin-form-panel">
                <div className="section-heading">
                    <div>
                        <h2>Schedule Management</h2>
                        <p>
                            Create departure schedules and assign physical buses
                            to individual departures.
                        </p>
                    </div>
                </div>

                <form onSubmit={handleScheduleSubmit}>
                    <div className="admin-form-grid">
                        <div className="admin-form-field">
                            <label htmlFor="scheduleRoute">Route</label>
                            <select
                                id="scheduleRoute"
                                name="route"
                                value={scheduleForm.route}
                                onChange={handleScheduleFormChange}
                                required
                            >
                                <option value="">Select a route</option>

                                {activeRoutes.map(function (route) {
                                    return (
                                        <option
                                            key={route._id}
                                            value={route._id}
                                        >
                                            {route.routeNumber} - {route.routeName}
                                        </option>
                                    );
                                })}
                            </select>
                        </div>

                        <div className="admin-form-field">
                            <label htmlFor="scheduleBus">Physical Bus</label>
                            <select
                                id="scheduleBus"
                                name="bus"
                                value={scheduleForm.bus}
                                onChange={handleScheduleFormChange}
                                required
                            >
                                <option value="">Select a bus</option>

                                {activeBuses.map(function (bus) {
                                    return (
                                        <option
                                            key={bus._id}
                                            value={bus._id}
                                        >
                                            {bus.busNumber} - {bus.busName}
                                        </option>
                                    );
                                })}
                            </select>
                        </div>

                        <div className="admin-form-field">
                            <label htmlFor="scheduleDirection">Direction</label>
                            <select
                                id="scheduleDirection"
                                name="direction"
                                value={scheduleForm.direction}
                                onChange={handleScheduleFormChange}
                                required
                            >
                                <option value="to_diu">Home to DIU</option>
                                <option value="from_diu">DIU to Home</option>
                            </select>
                        </div>

                        <div className="admin-form-field">
                            <label htmlFor="scheduleTime">Departure Time</label>
                            <input
                                id="scheduleTime"
                                name="departureTime"
                                type="time"
                                value={scheduleForm.departureTime}
                                onChange={handleScheduleFormChange}
                                required
                            />
                        </div>

                        <div className="admin-form-field">
                            <label htmlFor="scheduleDayType">Day Type</label>
                            <select
                                id="scheduleDayType"
                                name="dayType"
                                value={scheduleForm.dayType}
                                onChange={handleScheduleFormChange}
                                required
                            >
                                <option value="regular">Regular Day</option>
                                <option value="friday">Friday</option>
                            </select>
                        </div>

                        <div className="admin-form-field">
                            <label htmlFor="facultyEligible">
                                Faculty Access
                            </label>
                            <select
                                id="facultyEligible"
                                value={scheduleForm.facultyEligible ? "true" : "false"}
                                onChange={function (event) {
                                    setScheduleForm(function (previousForm) {
                                        return {
                                            ...previousForm,
                                            facultyEligible: event.target.value === "true"
                                        };
                                    });
                                }}
                            >
                                <option value="true">Allowed</option>
                                <option value="false">Not Allowed</option>
                            </select>
                        </div>
                    </div>

                    <div className="admin-form-actions">
                        <button
                            type="submit"
                            className="admin-primary-button"
                            disabled={
                                savingSchedule ||
                                activeRoutes.length === 0 ||
                                activeBuses.length === 0
                            }
                        >
                            {savingSchedule
                                ? "Saving..."
                                : editingScheduleId
                                    ? "Update Schedule"
                                    : "Create Schedule"}
                        </button>

                        {editingScheduleId && (
                            <button
                                type="button"
                                className="admin-edit-button"
                                onClick={resetScheduleForm}
                            >
                                Cancel Editing
                            </button>
                        )}
                    </div>
                </form>

                <div className="section-heading">
                    <div>
                        <h3>Registered Schedules</h3>
                        <p>{schedules.length} active schedules</p>
                    </div>

                    <button
                        type="button"
                        className="admin-edit-button"
                        onClick={loadRouteScheduleData}
                    >
                        Refresh
                    </button>
                </div>

                {schedules.length === 0 ? (
                    <p>No active schedules found.</p>
                ) : (
                    <div className="table-wrapper">
                        <table className="admin-table">
                            <thead>
                                <tr>
                                    <th>Route</th>
                                    <th>Bus</th>
                                    <th>Direction</th>
                                    <th>Departure</th>
                                    <th>Day</th>
                                    <th>Faculty</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>

                            <tbody>
                                {schedules.map(function (schedule) {
                                    return (
                                        <tr key={schedule._id}>
                                            <td>
                                                {schedule.route
                                                    ? schedule.route.routeNumber +
                                                        " - " +
                                                        schedule.route.routeName
                                                    : "Route unavailable"}
                                            </td>

                                            <td>
                                                {schedule.bus
                                                    ? schedule.bus.busNumber +
                                                        " - " +
                                                        schedule.bus.busName
                                                    : "Bus unavailable"}
                                            </td>

                                            <td>
                                                {schedule.direction === "to_diu"
                                                    ? "Home to DIU"
                                                    : "DIU to Home"}
                                            </td>

                                            <td>{schedule.departureTime}</td>

                                            <td>
                                                {schedule.dayType === "friday"
                                                    ? "Friday"
                                                    : "Regular"}
                                            </td>

                                            <td>
                                                {schedule.facultyEligible
                                                    ? "Allowed"
                                                    : "Not allowed"}
                                            </td>

                                            <td>
                                                <div className="admin-row-actions">
                                                    <button
                                                        type="button"
                                                        className="admin-edit-button"
                                                        onClick={function () {
                                                            handleEditSchedule(schedule);
                                                        }}
                                                    >
                                                        Edit
                                                    </button>

                                                    <button
                                                        type="button"
                                                        className="admin-deactivate-button"
                                                        onClick={function () {
                                                            handleDeactivateSchedule(schedule);
                                                        }}
                                                    >
                                                        Deactivate
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </>
    );
}

export default RouteScheduleManagement;
