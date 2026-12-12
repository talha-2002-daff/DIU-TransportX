
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../../services/api.js";
import "../../styles/dashboard.css";
import DashboardLayout from "../../components/layout/DashboardLayout.jsx";
import DashboardPhotoBanner from "../../components/layout/DashboardPhotoBanner.jsx";
import { PORTAL_LABELS } from "../../components/layout/dashboardNav.js";
import { useConfirm } from "../../components/common/useConfirm.js";
import DashboardPageHeader from "../../components/layout/DashboardPageHeader.jsx";
import Section from "../../components/common/Section.jsx";
import StatusBadge from "../../components/common/StatusBadge.jsx";
import StatCard from "../../components/common/StatCard.jsx";
import DataTable from "../../components/common/DataTable.jsx";
import DashboardState from "../../components/common/DashboardState.jsx";
import DashboardFeedback from "../../components/common/DashboardFeedback.jsx";
import Button from "../../components/common/Button.jsx";
import Icon from "../../components/common/Icon.jsx";
import "../../styles/driver-dashboard.css";

const TRIP_STATUS_TONES = {
    scheduled: "info",
    boarding: "warning",
    in_progress: "success",
    completed: "neutral",
    cancelled: "error"
};

const TRIP_STEPS = [
    { status: "scheduled", label: "Scheduled" },
    { status: "boarding", label: "Boarding" },
    { status: "in_progress", label: "In progress" },
    { status: "completed", label: "Completed" }
];

function formatDirection(direction) {
    if (direction === "to_diu") return "Towards DIU";
    if (direction === "from_diu") return "From DIU";
    return "Not selected";
}

function DriverDashboard({ user, onLogout }) {
    const confirm = useConfirm();
    const [bus, setBus] = useState(null);
    const [trips, setTrips] = useState([]);
    const [selectedTripId, setSelectedTripId] = useState("");
    const [checkedTripId, setCheckedTripId] = useState("");
    const [boardings, setBoardings] = useState([]);
    const [tripOccupancy, setTripOccupancy] = useState(null);

    const [loading, setLoading] = useState(true);
    const [tripsLoading, setTripsLoading] = useState(true);
    const [boardingsLoading, setBoardingsLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [tripActionLoading, setTripActionLoading] = useState(false);
    const [isTracking, setIsTracking] = useState(false);

    const [direction, setDirection] = useState("");
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [tripsError, setTripsError] = useState("");
    const [boardingsError, setBoardingsError] = useState("");

    const watchIdRef = useRef(null);
    const tripsRequestRef = useRef({ sent: 0, settled: 0 });

    if (checkedTripId !== selectedTripId) {
        setCheckedTripId(selectedTripId);
        setBoardings([]);
        setTripOccupancy(null);
        setBoardingsError("");
        setBoardingsLoading(Boolean(selectedTripId));
    }

    function requestDriverTrips() {
        const tracker = tripsRequestRef.current;

        tracker.sent += 1;
        const requestId = tracker.sent;

        return apiRequest("/buses/driver/trips").then(function (result) {
            if (!result.success) {
                throw new Error(
                    result.message || "Could not load today's trips."
                );
            }

            if (requestId < tracker.settled) {
                return;
            }

            tracker.settled = requestId;

            const loadedTrips = result.trips || [];

            setTrips(loadedTrips);

            setBus(function (previousBus) {
                if (!previousBus) {
                    return previousBus;
                }

                return {
                    ...previousBus,
                    ...result.bus
                };
            });

            setSelectedTripId(function (previousId) {
                if (
                    previousId &&
                    loadedTrips.some(function (trip) {
                        return trip._id === previousId;
                    })
                ) {
                    return previousId;
                }

                return loadedTrips.length > 0
                    ? loadedTrips[0]._id
                    : "";
            });

            setTripsError("");
            setTripsLoading(false);
        }).catch(function (err) {
            if (requestId < tracker.settled) {
                return;
            }

            tracker.settled = requestId;
            setTripsError(err.message);
            setTripsLoading(false);
        });
    }

    async function loadDriverTrips(showLoader = true) {
        if (showLoader) {
            setTripsLoading(true);
        }

        setTripsError("");

        await requestDriverTrips();
    }

    useEffect(function () {
        async function loadAssignedBus() {
            try {
                setLoading(true);
                setError("");

                const result = await apiRequest(
                    "/buses/driver/assigned-bus"
                );

                if (!result.success) {
                    throw new Error(
                        result.message || "Could not load your assigned bus."
                    );
                }

                setBus(result.bus);

                if (result.bus.mapLocation?.direction) {
                    setDirection(result.bus.mapLocation.direction);
                }

                setIsTracking(false);
            } catch (err) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        }

        loadAssignedBus();

        return function () {
            if (watchIdRef.current !== null) {
                navigator.geolocation.clearWatch(watchIdRef.current);
                watchIdRef.current = null;
            }
        };
    }, []);

    useEffect(function () {
        if (!bus?._id) {
            return;
        }

        requestDriverTrips();

        const intervalId = setInterval(function () {
            setTripsError("");
            requestDriverTrips();
        }, 10000);

        return function () {
            clearInterval(intervalId);
        };
    }, [bus?._id]);

    useEffect(function () {
        if (!selectedTripId) {
            return;
        }

        let isCurrent = true;
        let sent = 0;
        let settled = 0;

        function requestTripBoardings() {
            sent += 1;
            const requestId = sent;

            apiRequest(
                `/buses/driver/boardings?tripId=${encodeURIComponent(selectedTripId)}`
            ).then(function (result) {
                if (!result.success) {
                    throw new Error(
                        result.message || "Could not load boarding records."
                    );
                }

                if (!isCurrent || requestId < settled) {
                    return;
                }

                settled = requestId;
                setBoardings(result.boardings || []);
                setTripOccupancy(result.occupancy || null);
                setBoardingsError("");
                setBoardingsLoading(false);
            }).catch(function (err) {
                if (!isCurrent || requestId < settled) {
                    return;
                }

                settled = requestId;
                setBoardingsError(err.message);
                setBoardingsLoading(false);
            });
        }

        requestTripBoardings();

        const intervalId = setInterval(function () {
            setBoardingsError("");
            requestTripBoardings();
        }, 10000);

        return function () {
            isCurrent = false;
            clearInterval(intervalId);
        };
    }, [selectedTripId]);

    async function handleTripStatusChange(newStatus) {
        if (!selectedTripId) {
            setError("Please select a trip first.");
            return;
        }

        const selectedTrip = trips.find(function (trip) {
            return trip._id === selectedTripId;
        });

        if (!selectedTrip) {
            setError("Selected trip could not be found.");
            return;
        }

        const actionLabels = {
            boarding: "open boarding for",
            in_progress: "start",
            completed: "complete"
        };

        const confirmLabels = {
            boarding: "Open boarding",
            in_progress: "Start trip",
            completed: "Complete trip"
        };

        const confirmed = await confirm({
            title: "Update trip status",
            message: `Are you sure you want to ${actionLabels[newStatus]} this trip?`,
            confirmLabel: confirmLabels[newStatus] || "Confirm",
            tone: "primary"
        });

        if (!confirmed) {
            return;
        }

        try {
            setTripActionLoading(true);
            setError("");
            setMessage("");

            const result = await apiRequest(
                `/buses/driver/trips/${selectedTripId}/status`,
                {
                    method: "PATCH",
                    body: JSON.stringify({
                        status: newStatus
                    })
                }
            );

            if (!result.success) {
                throw new Error(
                    result.message || "Could not update trip status."
                );
            }

            setMessage(result.message || "Trip status updated successfully.");

            await loadDriverTrips(false);
        } catch (err) {
            setError(err.message);
        } finally {
            setTripActionLoading(false);
        }
    }

    async function sendGpsLocation(position, status, selectedDirection) {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        const result = await apiRequest(
            `/buses/${bus._id}/location`,
            {
                method: "PATCH",
                body: JSON.stringify({
                    mapLocation: {
                        latitude,
                        longitude,
                        status,
                        direction: selectedDirection || null,
                        isLocationSharing: true
                    }
                })
            }
        );

        if (!result.success) {
            throw new Error(
                result.message || "Could not update bus GPS location."
            );
        }

        setBus(result.bus);
    }

    function handleParkedLocation() {
        if (!bus) {
            setError("No assigned bus was found.");
            return;
        }

        if (!navigator.geolocation) {
            setError("Geolocation is not supported by this browser.");
            return;
        }

        if (watchIdRef.current !== null) {
            navigator.geolocation.clearWatch(watchIdRef.current);
            watchIdRef.current = null;
        }

        setIsTracking(false);
        setSaving(true);
        setMessage("");
        setError("");

        navigator.geolocation.getCurrentPosition(
            async function (position) {
                try {
                    await sendGpsLocation(position, "parked", null);
                    setMessage(
                        "Your parked bus GPS location has been saved."
                    );
                } catch (err) {
                    setError(err.message);
                } finally {
                    setSaving(false);
                }
            },
            function (geoError) {
                setError(geoError.message);
                setSaving(false);
            },
            {
                enableHighAccuracy: true,
                timeout: 15000,
                maximumAge: 0
            }
        );
    }

    function handleStartTracking() {
        if (!bus) {
            setError("No assigned bus was found.");
            return;
        }

        if (!navigator.geolocation) {
            setError("Geolocation is not supported by this browser.");
            return;
        }

        if (!direction) {
            setError("Please select your route direction.");
            return;
        }

        if (watchIdRef.current !== null) {
            navigator.geolocation.clearWatch(watchIdRef.current);
        }

        setMessage("");
        setError("");
        setIsTracking(true);

        const selectedDirection = direction;

        const watchId = navigator.geolocation.watchPosition(
            async function (position) {
                try {
                    await sendGpsLocation(
                        position,
                        "on_route",
                        selectedDirection
                    );

                    setError("");
                } catch (err) {
                    setError(err.message);
                }
            },
            function (geoError) {
                setError(geoError.message);
                setIsTracking(false);

                if (watchIdRef.current !== null) {
                    navigator.geolocation.clearWatch(watchIdRef.current);
                    watchIdRef.current = null;
                }
            },
            {
                enableHighAccuracy: true,
                timeout: 15000,
                maximumAge: 0
            }
        );

        watchIdRef.current = watchId;
    }

    async function handleStopTracking() {
        if (!bus) {
            return;
        }

        if (watchIdRef.current !== null) {
            navigator.geolocation.clearWatch(watchIdRef.current);
            watchIdRef.current = null;
        }

        setIsTracking(false);
        setSaving(true);
        setMessage("");
        setError("");

        try {
            const result = await apiRequest(
                `/buses/${bus._id}/location`,
                {
                    method: "PATCH",
                    body: JSON.stringify({
                        mapLocation: {
                            isLocationSharing: false
                        }
                    })
                }
            );

            if (!result.success) {
                throw new Error(
                    result.message || "Could not stop location sharing."
                );
            }

            setBus(result.bus);
            setMessage("Bus location sharing has been stopped.");
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    function formatDateTime(date) {
        if (!date) {
            return "Not available";
        }

        return new Date(date).toLocaleString("en-BD", {
            dateStyle: "medium",
            timeStyle: "short"
        });
    }

    if (loading) {
        return (
        <DashboardLayout
            user={user}
            onLogout={onLogout}
            portalLabel={PORTAL_LABELS.driver}
        >
            <div className="drv-page">
                <DashboardState
                    variant="loading"
                    title="Loading your assigned bus..."
                />
            </div>
        </DashboardLayout>
        );
    }

    if (!bus) {
        return (
        <DashboardLayout
            user={user}
            onLogout={onLogout}
            portalLabel={PORTAL_LABELS.driver}
        >
            <div className="drv-page">
                <DashboardPageHeader
                    eyebrow="Driver Portal"
                    title="Driver Dashboard"
                />
                <DashboardState
                    variant="error"
                    title="No bus available"
                    message={error || "No assigned bus was found."}
                />
            </div>
        </DashboardLayout>
        );
    }

    const mapLocation = bus.mapLocation || {};

    const studentCapacity =
        tripOccupancy?.studentCapacity ??
        bus.studentCapacity ??
        Math.max(0, bus.totalSeats - (bus.reservedSeats || 0));

    const studentOccupancy =
        tripOccupancy?.studentOccupancy ??
        bus.studentOccupancy ??
        0;

    const availableStudentSeats =
        tripOccupancy?.availableStudentSeats ??
        Math.max(0, studentCapacity - studentOccupancy);

    const selectedTrip = trips.find(function (trip) {
        return trip._id === selectedTripId;
    });

    function getNextAction(status) {
        if (status === "scheduled") {
            return {
                label: "Start Boarding",
                nextStatus: "boarding"
            };
        }

        if (status === "boarding") {
            return {
                label: "Start Trip",
                nextStatus: "in_progress"
            };
        }

        if (status === "in_progress") {
            return {
                label: "Complete Trip",
                nextStatus: "completed"
            };
        }

        return null;
    }

    const nextAction = selectedTrip ? getNextAction(selectedTrip.status) : null;
    const tripCapacity = selectedTrip?.occupancy?.studentCapacity ?? studentCapacity;
    const tripOnBoard = selectedTrip?.occupancy?.studentOccupancy ?? 0;
    const tripAvailable = selectedTrip?.occupancy?.availableStudentSeats ?? studentCapacity;
    const tripFill = tripCapacity > 0
        ? Math.min(100, Math.round((tripOnBoard / tripCapacity) * 100))
        : 0;
    const currentStepIndex = selectedTrip
        ? TRIP_STEPS.findIndex(function (step) {
            return step.status === selectedTrip.status;
        })
        : -1;

    const boardingColumns = [
        { key: "passengerName", header: "Passenger Name" },
        {
            key: "studentId",
            header: "Student ID",
            render: function (boarding) {
                return boarding.studentId || "Not available";
            }
        },
        {
            key: "passengerType",
            header: "Passenger Type",
            render: function (boarding) {
                return boarding.passengerType || "Not available";
            }
        },
        {
            key: "boardedAt",
            header: "Boarding Time",
            render: function (boarding) {
                return formatDateTime(boarding.boardedAt);
            }
        }
    ];

    return (
        <DashboardLayout
            user={user}
            onLogout={onLogout}
            portalLabel={PORTAL_LABELS.driver}
        >
        <div className="drv-page">
            <DashboardPhotoBanner
                eyebrow="DIU TransportX · Driver Portal"
                title="Your journey, your dashboard."
                description="Manage your assigned bus, monitor student boarding, manage trips, and share your GPS location with passengers."
                meta={
                    <>
                        <span className="txd-chip">{bus.busNumber}</span>
                        <span className="txd-chip">{bus.busName}</span>
                        <span className={`txd-chip${isTracking ? " txd-chip--live" : ""}`}>
                            <span className="txd-chip-dot" aria-hidden="true"></span>
                            {isTracking ? "GPS LIVE" : "DRIVER ONLINE"}
                        </span>
                    </>
                }
            />

            {(message || error) && (
                <div className="drv-feedback">
                    {message && (
                        <DashboardFeedback tone="success">{message}</DashboardFeedback>
                    )}
                    {error && (
                        <DashboardFeedback tone="error">{error}</DashboardFeedback>
                    )}
                </div>
            )}

            <div className="drv-columns">
                <div className="drv-col">
                    <Section
                        id="drv-trips"
                        className="drv-area-trips"
                        title="Today's Trips"
                        description="Select a trip to manage boarding and journey status."
                        actions={<StatusBadge tone="info">{trips.length} Trips</StatusBadge>}
                    >
                        {tripsLoading && (
                            <DashboardState
                                variant="loading"
                                compact
                                title="Loading today's trips..."
                            />
                        )}

                        {tripsError && (
                            <DashboardFeedback tone="error">{tripsError}</DashboardFeedback>
                        )}

                        {!tripsLoading && !tripsError && trips.length === 0 && (
                            <DashboardState
                                variant="empty"
                                compact
                                title="No trips found for today"
                                message="Ask the Transport Admin to generate today's trips from the active schedules."
                                action={
                                    <Button
                                        variant="primary"
                                        icon="refresh"
                                        onClick={function () {
                                            loadDriverTrips();
                                        }}
                                    >
                                        Refresh Trips
                                    </Button>
                                }
                            />
                        )}

                        {trips.length > 0 && (
                            <>
                                <div className="txd-field drv-trip-select">
                                    <label className="txd-field-label" htmlFor="driver-trip-select">
                                        Select Trip
                                    </label>
                                    <select
                                        id="driver-trip-select"
                                        value={selectedTripId}
                                        onChange={function (event) {
                                            setSelectedTripId(event.target.value);
                                            setMessage("");
                                            setError("");
                                        }}
                                    >
                                        {trips.map(function (trip) {
                                            return (
                                                <option
                                                    key={trip._id}
                                                    value={trip._id}
                                                >
                                                    {trip.departureTime} — {trip.route?.routeNumber || "Route"} — {trip.direction === "to_diu" ? "Towards DIU" : "From DIU"}
                                                </option>
                                            );
                                        })}
                                    </select>
                                </div>

                                {selectedTrip && (
                                    <div className="drv-trip">
                                        <div className="drv-trip-head">
                                            <div>
                                                <p className="drv-trip-route">
                                                    {selectedTrip.route?.routeNumber || "Not available"}
                                                    {" — "}
                                                    {selectedTrip.route?.routeName || ""}
                                                </p>
                                                <p className="drv-trip-meta">
                                                    <span>
                                                        <Icon name="calendar" size={16} />
                                                        Departure {selectedTrip.departureTime}
                                                    </span>
                                                    <span>
                                                        <Icon name="route" size={16} />
                                                        {selectedTrip.direction === "to_diu"
                                                            ? "Towards DIU"
                                                            : "From DIU"}
                                                    </span>
                                                </p>
                                            </div>
                                            <div className="drv-trip-status">
                                                <span className="drv-label">Trip Status</span>
                                                <StatusBadge tone={TRIP_STATUS_TONES[selectedTrip.status] || "neutral"}>
                                                    {selectedTrip.status.replace("_", " ").toUpperCase()}
                                                </StatusBadge>
                                            </div>
                                        </div>

                                        {currentStepIndex >= 0 && (
                                            <ol className="drv-steps" aria-label="Trip progress">
                                                {TRIP_STEPS.map(function (step, index) {
                                                    const state = index < currentStepIndex
                                                        ? "is-done"
                                                        : index === currentStepIndex
                                                            ? "is-current"
                                                            : "";
                                                    return (
                                                        <li
                                                            key={step.status}
                                                            className={`drv-step ${state}`.trim()}
                                                            aria-current={index === currentStepIndex ? "step" : undefined}
                                                        >
                                                            <span className="drv-step-dot" aria-hidden="true" />
                                                            <span className="drv-step-label">{step.label}</span>
                                                        </li>
                                                    );
                                                })}
                                            </ol>
                                        )}

                                        <div className="drv-trip-occupancy">
                                            <div className="drv-occupancy-figures">
                                                <div>
                                                    <span className="drv-label">Student Capacity</span>
                                                    <strong>{tripCapacity}</strong>
                                                </div>
                                                <div>
                                                    <span className="drv-label">Students On Board</span>
                                                    <strong>{tripOnBoard}</strong>
                                                </div>
                                                <div>
                                                    <span className="drv-label">Available Seats</span>
                                                    <strong>{tripAvailable}</strong>
                                                </div>
                                            </div>
                                            <div className="drv-meter" aria-hidden="true">
                                                <span style={{ width: `${tripFill}%` }} />
                                            </div>
                                        </div>

                                        {nextAction && (
                                            <div className="drv-trip-action">
                                                <Button
                                                    variant="primary"
                                                    icon={selectedTrip.status === "in_progress" ? "check" : "arrowRight"}
                                                    iconPosition={selectedTrip.status === "in_progress" ? "start" : "end"}
                                                    loading={tripActionLoading}
                                                    onClick={function () {
                                                        handleTripStatusChange(nextAction.nextStatus);
                                                    }}
                                                >
                                                    {tripActionLoading
                                                        ? "Updating Trip..."
                                                        : nextAction.label}
                                                </Button>
                                            </div>
                                        )}

                                        {selectedTrip.status === "completed" && (
                                            <DashboardFeedback tone="success">
                                                This trip has been completed.
                                            </DashboardFeedback>
                                        )}

                                        {selectedTrip.status === "cancelled" && (
                                            <DashboardFeedback tone="error">
                                                This trip has been cancelled.
                                            </DashboardFeedback>
                                        )}
                                    </div>
                                )}
                            </>
                        )}
                    </Section>

                    <Section
                        id="drv-boarding"
                        className="drv-area-boarding"
                        title="Successful Boarding Records"
                        description="Passengers who successfully scan the bus QR code for the selected trip appear here."
                        actions={<StatusBadge tone="success">{boardings.length} Passengers</StatusBadge>}
                    >
                        {selectedTripId && boardingsLoading && boardings.length === 0 && (
                            <DashboardState
                                variant="loading"
                                compact
                                title="Loading boarding records..."
                            />
                        )}

                        {boardingsError && (
                            <DashboardFeedback tone="error">{boardingsError}</DashboardFeedback>
                        )}

                        {!boardingsLoading &&
                            !boardingsError &&
                            selectedTripId &&
                            boardings.length === 0 && (
                                <DashboardState
                                    variant="empty"
                                    compact
                                    title="No boarding records yet"
                                    message="Successful QR scans for this trip will appear here."
                                />
                            )}

                        {!selectedTripId && (
                            <DashboardState
                                variant="empty"
                                compact
                                message="Select a trip to view its boarding records."
                            />
                        )}

                        {boardings.length > 0 && (
                            <DataTable
                                caption="Successful boarding records"
                                columns={boardingColumns}
                                rows={boardings}
                                getRowKey={function (boarding) {
                                    return boarding.id;
                                }}
                            />
                        )}
                    </Section>
                </div>

                <div className="drv-col drv-col--side">
                    <Section
                        id="drv-gps"
                        className="drv-area-gps"
                        title="Live Bus Tracking"
                        description="Select your journey direction before starting continuous GPS sharing."
                        actions={
                            <StatusBadge tone={mapLocation.isLocationSharing ? "success" : "neutral"}>
                                {mapLocation.isLocationSharing
                                    ? "GPS Sharing Active"
                                    : "GPS Offline"}
                            </StatusBadge>
                        }
                    >
                        {isTracking && (
                            <div className="drv-live driver-tracking-notice" role="status">
                                <span className="drv-live-dot" aria-hidden="true"></span>
                                Live GPS tracking is active. Your location is being shared.
                            </div>
                        )}

                        <div className="txd-field">
                            <label className="txd-field-label" htmlFor="bus-direction">
                                Route Direction
                            </label>
                            <select
                                id="bus-direction"
                                value={direction}
                                onChange={function (event) {
                                    setDirection(event.target.value);
                                    setMessage("");
                                    setError("");
                                }}
                                disabled={isTracking || saving}
                            >
                                <option value="">Select direction</option>
                                <option value="to_diu">Towards DIU</option>
                                <option value="from_diu">From DIU</option>
                            </select>
                        </div>

                        <div className="drv-gps-action">
                            {!isTracking ? (
                                <Button
                                    variant="primary"
                                    icon="gps"
                                    onClick={handleStartTracking}
                                    disabled={saving || !direction}
                                >
                                    Start Live Tracking
                                </Button>
                            ) : (
                                <Button
                                    variant="danger"
                                    icon="close"
                                    onClick={handleStopTracking}
                                    disabled={saving}
                                >
                                    {saving ? "Stopping..." : "Stop Live Tracking"}
                                </Button>
                            )}
                        </div>

                        <div className="drv-subsection">
                            <h3 className="drv-subtitle">GPS Information</h3>
                            <dl className="drv-details">
                                <div>
                                    <dt>GPS Status</dt>
                                    <dd>{mapLocation.status || "offline"}</dd>
                                </div>
                                <div>
                                    <dt>Route Direction</dt>
                                    <dd>{formatDirection(mapLocation.direction)}</dd>
                                </div>
                                <div>
                                    <dt>Latitude</dt>
                                    <dd>{mapLocation.latitude ?? "Not available"}</dd>
                                </div>
                                <div>
                                    <dt>Longitude</dt>
                                    <dd>{mapLocation.longitude ?? "Not available"}</dd>
                                </div>
                                <div className="drv-details-wide">
                                    <dt>Last GPS Update</dt>
                                    <dd>
                                        {mapLocation.updatedAt
                                            ? formatDateTime(mapLocation.updatedAt)
                                            : "Not available"}
                                    </dd>
                                </div>
                            </dl>
                        </div>

                        <div className="drv-subsection">
                            <h3 className="drv-subtitle">Update Parked Location</h3>
                            <p className="drv-subtext">
                                Save your phone's current GPS position once when
                                your bus is parked.
                            </p>
                            <Button
                                variant="secondary"
                                icon="pin"
                                onClick={handleParkedLocation}
                                disabled={saving || isTracking}
                            >
                                {saving ? "Updating Location..." : "Get Parked Location"}
                            </Button>
                        </div>
                    </Section>

                    <Section
                        id="drv-seats"
                        className="drv-area-seats"
                        title="Seat Availability"
                    >
                        <div className="drv-stat-grid">
                            <StatCard
                                label="Total Bus Seats"
                                value={tripOccupancy?.totalSeats ?? bus.totalSeats}
                            />
                            <StatCard
                                label="Reserved Faculty/Admin Seats"
                                value={tripOccupancy?.reservedFacultySeats ?? bus.reservedSeats ?? 6}
                            />
                            <StatCard
                                label="Student Capacity"
                                value={studentCapacity}
                            />
                            <StatCard
                                label="Students On Board"
                                value={studentOccupancy}
                                tone="info"
                            />
                            <StatCard
                                label="Faculty On Board"
                                value={tripOccupancy?.facultyOccupancy ?? 0}
                            />
                            <StatCard
                                label="Available Student Seats"
                                value={availableStudentSeats}
                                tone="success"
                            />
                        </div>
                    </Section>

                    <Section
                        id="drv-vehicle"
                        className="drv-area-vehicle"
                        title={`${bus.busNumber} — ${bus.busName}`}
                        description="Your assigned vehicle"
                        actions={
                            <StatusBadge tone={bus.isActive ? "success" : "error"}>
                                {bus.isActive ? "Active Bus" : "Inactive"}
                            </StatusBadge>
                        }
                    >
                        <dl className="drv-details">
                            <div className="drv-details-wide">
                                <dt>Destination</dt>
                                <dd>{bus.destination?.name || "Not assigned"}</dd>
                            </div>
                            <div>
                                <dt>Total Seats</dt>
                                <dd>{bus.totalSeats ?? "Not available"}</dd>
                            </div>
                            <div>
                                <dt>Reserved Faculty/Admin Seats</dt>
                                <dd>{bus.reservedSeats ?? 6}</dd>
                            </div>
                        </dl>
                    </Section>
                </div>
            </div>
        </div>
        </DashboardLayout>
    );
}

export default DriverDashboard;
