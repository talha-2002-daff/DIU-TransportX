
import { useEffect, useState } from "react";
import { apiRequest } from "../../services/api.js";
import { useConfirm } from "../common/useConfirm.js";

function createEmptyRouteForm() {
    return {
        routeNumber: "",
        routeName: "",
        routeDetails: ""
    };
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

    const [loading, setLoading] = useState(true);
    const [savingRoute, setSavingRoute] = useState(false);
    const [savingSchedule, setSavingSchedule] = useState(false);

    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    async function loadRouteScheduleData() {
        setLoading(true);
        setError("");

        try {
            const results = await Promise.all([
                apiRequest("/routes"),
                apiRequest("/schedules")
            ]);

            setRoutes(results[0].routes || []);
            setSchedules(results[1].schedules || []);
        } catch (requestError) {
            setError(
                requestError.message || "Failed to load routes and schedules"
            );
        } finally {
            setLoading(false);
        }
    }

    useEffect(function () {
        loadRouteScheduleData();
    }, []);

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

        setSavingRoute(true);
        setMessage("");
        setError("");

        try {
            const routeData = {
                routeNumber: routeForm.routeNumber.trim().toUpperCase(),
                routeName: routeForm.routeName.trim(),
                routeDetails
            };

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
            await loadRouteScheduleData();
        } catch (requestError) {
            setError(requestError.message || "Failed to save route");
        } finally {
            setSavingRoute(false);
        }
    }

    function handleEditRoute(route) {
        setEditingRouteId(route._id);

        setRouteForm({
            routeNumber: route.routeNumber || "",
            routeName: route.routeName || "",
            routeDetails: Array.isArray(route.routeDetails)
                ? route.routeDetails.join(", ")
                : ""
        });

        setMessage("");
        setError("");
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

    if (loading) {
        return (
            <section className="panel">
                <p>Loading routes and schedules...</p>
            </section>
        );
    }

    return (
        <>
            <section className="panel admin-form-panel">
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
                                onClick={resetRouteForm}
                            >
                                Cancel Editing
                            </button>
                        )}
                    </div>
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
                                            </td>
                                            <td>
                                                <div className="admin-row-actions">
                                                    <button
                                                        type="button"
                                                        className="admin-edit-button"
                                                        onClick={function () {
                                                            handleEditRoute(route);
                                                        }}
                                                    >
                                                        Edit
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
