
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../../services/api.js";
import { expireLiveLocations } from "../../utils/liveLocation.js";
import GoogleParkingMap from "../../components/bus/GoogleParkingMap.jsx";
import "../../styles/dashboard.css";
import "../../styles/faculty.css";
import DashboardLayout from "../../components/layout/DashboardLayout.jsx";
import DashboardPhotoBanner from "../../components/layout/DashboardPhotoBanner.jsx";
import { FACULTY_NAV, PORTAL_LABELS, prefersReducedMotion } from "../../components/layout/dashboardNav.js";
import Button from "../../components/common/Button.jsx";
import { useConfirm } from "../../components/common/useConfirm.js";
import DashboardPageHeader from "../../components/layout/DashboardPageHeader.jsx";
import DashboardState from "../../components/common/DashboardState.jsx";
import DashboardFeedback from "../../components/common/DashboardFeedback.jsx";
import StatusBadge from "../../components/common/StatusBadge.jsx";
import Icon from "../../components/common/Icon.jsx";
import "../../styles/faculty-dashboard.css";

function getLocalDateString() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Dhaka",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    return `${parts.find(p => p.type === "year").value}-${parts.find(p => p.type === "month").value}-${parts.find(p => p.type === "day").value}`;
}

const TRIP_STATUS_ORDER = ["in_progress", "boarding", "scheduled", "completed"];
const TRIP_STATUS_LABELS = {
    scheduled: "Scheduled",
    boarding: "Boarding",
    in_progress: "In progress",
    completed: "Completed"
};
const TRIP_STATUS_TONES = {
    scheduled: "info",
    boarding: "warning",
    in_progress: "success",
    completed: "neutral"
};
const NO_LIVE_LOCATION = {
    isLocationSharing: false,
    status: null,
    direction: null,
    latitude: null,
    longitude: null,
    updatedAt: null
};

function getTripLiveNote(trip) {
    if (!trip) {
        return "This departure has no trip today, so there is no live location to show.";
    }

    if (trip.status === "completed") {
        return "Today's trip has been completed. The bus is no longer shown as live.";
    }

    if (trip.status === "scheduled") {
        return "Today's trip has not started yet. The live location appears once boarding begins.";
    }

    if (trip.lastKnownLocation) {
        return `The last GPS update (${new Date(trip.lastKnownLocation.updatedAt).toLocaleString()}) is more than 5 minutes old, so the bus is not shown as live.`;
    }

    return "The trip is active, but the bus is not sharing a valid GPS location right now.";
}

function FacultyDashboard({ user, onLogout }) {
    const confirm = useConfirm();
    const [activeSection, setActiveSection] = useState("home");

    const [tripData, setTripData] = useState({ trips: [], requestedAt: 0 });
    const [locationClock, setLocationClock] = useState(0);
    const todayTrips = expireLiveLocations(
        tripData.trips,
        locationClock - tripData.requestedAt
    );
    const [tripsTravelDate, setTripsTravelDate] = useState("");
    const [tripsLoading, setTripsLoading] = useState(true);
    const [tripsError, setTripsError] = useState("");
    const tripsRequestRef = useRef({ id: 0, inFlight: false, mounted: false });

    const [scheduleDirectionFilter, setScheduleDirectionFilter] = useState("all");

    const [chosenScheduleId, setSelectedScheduleId] = useState("");
    const [selectedTravelDate, setSelectedTravelDate] = useState(getLocalDateString());

    const [availableSeats, setAvailableSeats] = useState([]);
    const [bookedSeats, setBookedSeats] = useState([]);
    const [seatReload, setSeatReload] = useState(0);
    const [checkedSeats, setCheckedSeats] = useState({ seatKey: "", seatReload: 0 });
    const [seatLoading, setSeatLoading] = useState(false);
    const [seatError, setSeatError] = useState("");
    const [selectedSeatNumber, setSelectedSeatNumber] = useState("");

    const [reservations, setReservations] = useState([]);
    const [reservationLoading, setReservationLoading] = useState(true);
    const [reservationError, setReservationError] = useState("");
    const [reservationsReload, setReservationsReload] = useState(0);
    const [reservationActionLoading, setReservationActionLoading] = useState(false);
    const [reservationMessage, setReservationMessage] = useState("");
    const [reservationActionError, setReservationActionError] = useState("");

    const selectedTrip = todayTrips.find(function (trip) {
        return chosenScheduleId && String(trip.schedule?.id) === chosenScheduleId;
    }) || null;
    const selectedScheduleId = selectedTrip ? chosenScheduleId : "";
    const seatKey = selectedScheduleId && selectedTravelDate
        ? `${selectedScheduleId}/${selectedTravelDate}`
        : "";

    if (checkedSeats.seatKey !== seatKey || checkedSeats.seatReload !== seatReload) {
        setCheckedSeats({ seatKey, seatReload });
        setAvailableSeats([]);
        setBookedSeats([]);
        setSelectedSeatNumber("");
        setSeatError("");
        setSeatLoading(Boolean(seatKey));
    }

    const assignedBus = selectedTrip?.bus
        ? {
            _id: selectedTrip.bus.id,
            busNumber: selectedTrip.bus.busNumber,
            busName: selectedTrip.bus.busName,
            reservedSeats: selectedTrip.bus.reservedSeats
        }
        : null;

    const assignedMapBus = assignedBus
        ? {
            _id: assignedBus._id,
            busNumber: assignedBus.busNumber,
            busName: assignedBus.busName,
            mapLocation: selectedTrip?.liveLocation
                ? { ...selectedTrip.liveLocation, isLocationSharing: true }
                : NO_LIVE_LOCATION,
            lastKnownLocation: selectedTrip?.lastKnownLocation || null
        }
        : null;

    function loadTodayTrips() {
        const tracker = tripsRequestRef.current;

        if (tracker.inFlight) return Promise.resolve();

        tracker.inFlight = true;
        tracker.id += 1;
        const requestId = tracker.id;
        const requestedAt = Date.now();

        return apiRequest("/faculty-reservations/trips/today").then(function (result) {
            if (tracker.mounted && requestId === tracker.id) {
                setTripData({
                    trips: Array.isArray(result.trips) ? result.trips : [],
                    requestedAt
                });
                setLocationClock(Date.now());
                setTripsTravelDate(result.travelDate || "");
                setTripsError("");
            }
        }).catch(function (error) {
            if (tracker.mounted && requestId === tracker.id) {
                setTripsError(error.message || "Unable to load today's trips.");
            }
        }).finally(function () {
            tracker.inFlight = false;

            if (tracker.mounted && requestId === tracker.id) {
                setTripsLoading(false);
            }
        });
    }

    function retryTodayTrips() {
        setTripsLoading(true);
        setTripsError("");
        loadTodayTrips();
    }

    function loadMyReservations() {
        setReservationLoading(true);
        setReservationError("");
        setReservationsReload(function (count) {
            return count + 1;
        });
    }

    function loadAvailableSeats() {
        setSeatReload(function (count) {
            return count + 1;
        });
    }

    async function handleReserveSeat() {
        if (!selectedScheduleId || !selectedTravelDate || !selectedSeatNumber) {
            setReservationActionError("Please select a schedule, date and seat.");
            return;
        }

        try {
            setReservationActionLoading(true);
            setReservationMessage("");
            setReservationActionError("");

            const result = await apiRequest("/faculty-reservations", {
                method: "POST",
                body: JSON.stringify({
                    scheduleId: selectedScheduleId,
                    travelDate: selectedTravelDate,
                    seatNumber: Number(selectedSeatNumber)
                })
            });

            setReservationMessage(result.message || "Your seat has been reserved.");
            setSelectedSeatNumber("");

            loadAvailableSeats();
            loadMyReservations();
        } catch (error) {
            setReservationActionError(error.message || "Unable to reserve this seat.");
            loadAvailableSeats();
        } finally {
            setReservationActionLoading(false);
        }
    }

    async function handleCancelReservation(reservationId) {
        const confirmed = await confirm({
            title: "Cancel reservation",
            message: "Are you sure you want to cancel this reservation?",
            confirmLabel: "Cancel reservation",
            cancelLabel: "Keep reservation",
            tone: "danger"
        });

        if (!confirmed) {
            return;
        }

        try {
            setReservationActionLoading(true);
            setReservationMessage("");
            setReservationActionError("");

            const result = await apiRequest(
                `/faculty-reservations/${reservationId}/cancel`,
                { method: "PATCH" }
            );

            setReservationMessage(result.message || "Reservation cancelled successfully.");

            loadMyReservations();
            loadAvailableSeats();
        } catch (error) {
            setReservationActionError(error.message || "Unable to cancel reservation.");
        } finally {
            setReservationActionLoading(false);
        }
    }

    useEffect(function () {
        const tracker = tripsRequestRef.current;
        tracker.mounted = true;

        loadTodayTrips();

        const interval = setInterval(function () {
            setLocationClock(Date.now());
            loadTodayTrips();
        }, 10000);

        return function () {
            tracker.mounted = false;
            clearInterval(interval);
        };
    }, []);

    useEffect(function () {
        let isCurrent = true;

        apiRequest("/faculty-reservations/my-reservations").then(function (result) {
            if (isCurrent) {
                setReservations(result.reservations || []);
            }
        }).catch(function (error) {
            if (isCurrent) {
                setReservationError(error.message || "Unable to load reservations.");
            }
        }).finally(function () {
            if (isCurrent) {
                setReservationLoading(false);
            }
        });

        return function () {
            isCurrent = false;
        };
    }, [reservationsReload]);

    useEffect(function () {
        if (!seatKey) {
            return;
        }

        let isCurrent = true;

        apiRequest(`/faculty-reservations/available-seats/${seatKey}`).then(function (result) {
            if (isCurrent) {
                setAvailableSeats(result.availableSeats || []);
                setBookedSeats(result.bookedSeats || []);
            }
        }).catch(function (error) {
            if (isCurrent) {
                setSeatError(error.message || "Unable to load available seats.");
            }
        }).finally(function () {
            if (isCurrent) {
                setSeatLoading(false);
            }
        });

        return function () {
            isCurrent = false;
        };
    }, [seatKey, seatReload]);

    function navigateTo(section) {
        setActiveSection(section);
        setReservationMessage("");
        setReservationActionError("");
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }

    function formatScheduleTime(time) {
        if (!time) return "Not specified";

        const parts = time.split(":");
        if (parts.length !== 2) return time;

        const hours = Number(parts[0]);
        if (!Number.isInteger(hours) || hours < 0 || hours > 23) return time;

        return `${hours % 12 || 12}:${parts[1]} ${hours >= 12 ? "PM" : "AM"}`;
    }

    function getScheduleDirection(direction) {
        if (direction === "to_diu") return "Home to DIU";
        if (direction === "from_diu") return "DIU to Home";
        return "Not specified";
    }

    function formatTravelDate(date) {
        if (!date) return "Not specified";

        return new Date(`${String(date).slice(0, 10)}T00:00:00`).toLocaleDateString();
    }

    function getGpsStatus(bus) {
        const location = bus?.mapLocation;

        if (bus?.lastKnownLocation) return "Not live (last update over 5 minutes ago)";
        if (!location || location.isLocationSharing !== true) return "Not sharing location";
        if (location.status === "offline") return "Offline";
        if (location.status === "parked") return "Parked";
        if (location.status === "on_route") return "On route";

        return location.status || "Unknown";
    }

    function getGpsDirection(bus) {
        const direction = bus?.mapLocation?.direction;

        if (direction === "to_diu") return "Going to DIU";
        if (direction === "from_diu") return "Leaving DIU";

        return "Not specified";
    }

    function getGpsCoordinates(bus) {
        const location = bus?.lastKnownLocation || bus?.mapLocation;

        if (
            !location ||
            location.latitude === null ||
            location.latitude === undefined ||
            location.longitude === null ||
            location.longitude === undefined
        ) {
            return "Not available";
        }

        return `${location.latitude}, ${location.longitude}${bus.lastKnownLocation ? " (last known, not live)" : ""}`;
    }

    function getLastGpsUpdate(bus) {
        const updatedAt = (bus?.lastKnownLocation || bus?.mapLocation)?.updatedAt;
        return updatedAt ? new Date(updatedAt).toLocaleString() : "Not available";
    }

    function getReservationScheduleName(reservation) {
        const route = reservation.schedule?.route;

        if (!route) return "Schedule information unavailable";

        return `${route.routeNumber || "Route"} - ${route.routeName || "Unnamed route"}`;
    }

    function getReservationBusName(reservation) {
        const bus = reservation.schedule?.bus;

        if (!bus) return "Bus information unavailable";

        return bus.busNumber
            ? `Bus ${bus.busNumber}${bus.busName ? ` - ${bus.busName}` : ""}`
            : bus.busName || "Bus information unavailable";
    }

    function getSeatClass(seatNumber) {
        if (bookedSeats.includes(seatNumber)) return "fac-seat is-booked";
        if (Number(selectedSeatNumber) === seatNumber) return "fac-seat is-selected";
        if (!availableSeats.includes(seatNumber)) return "fac-seat is-unavailable";
        return "fac-seat is-available";
    }

    const filteredTrips = todayTrips.filter(function (trip) {
        return scheduleDirectionFilter === "all" || trip.direction === scheduleDirectionFilter;
    });

    function renderHeading(eyebrow, title, description, actions) {
        return (
            <DashboardPageHeader
                eyebrow={eyebrow}
                title={title}
                description={description}
                actions={actions}
            />
        );
    }

    function renderScheduleOptions() {
        return todayTrips.map(function (trip) {
            return (
                <option key={trip.id} value={trip.schedule.id}>
                    {trip.route?.routeNumber || "Route"} - {trip.route?.routeName || "Unnamed"} | {getScheduleDirection(trip.direction)} | {formatScheduleTime(trip.departureTime)}
                </option>
            );
        });
    }

    function renderActionFeedback() {
        if (!reservationMessage && !reservationActionError) return null;
        return (
            <div className="fac-feedback">
                {reservationMessage && <DashboardFeedback tone="success">{reservationMessage}</DashboardFeedback>}
                {reservationActionError && <DashboardFeedback tone="error">{reservationActionError}</DashboardFeedback>}
            </div>
        );
    }

    function renderSchedules() {
        return (
            <>
                {renderHeading(
                    "Transport information",
                    "Today's Faculty Departures",
                    "Today's faculty-eligible departures and the buses assigned to them."
                )}

                <div className="fac-toolbar">
                    <div className="txd-field">
                        <label className="txd-field-label" htmlFor="fac-direction-filter">Direction</label>
                        <select id="fac-direction-filter" value={scheduleDirectionFilter} onChange={e => setScheduleDirectionFilter(e.target.value)}>
                            <option value="all">All directions</option>
                            <option value="to_diu">Home to DIU</option>
                            <option value="from_diu">DIU to Home</option>
                        </select>
                    </div>
                    <Button variant="secondary" icon="refresh" onClick={retryTodayTrips} disabled={tripsLoading}>
                        {tripsLoading ? "Loading..." : "Refresh departures"}
                    </Button>
                </div>

                {tripsLoading && todayTrips.length === 0 && <DashboardState variant="loading" compact title="Loading today's departures..." />}
                {tripsError && (
                    <DashboardState
                        variant="error"
                        compact
                        title="Today's departures unavailable"
                        message={todayTrips.length > 0 ? `${tripsError} Showing the last update.` : tripsError}
                    />
                )}
                {!tripsLoading && !tripsError && filteredTrips.length === 0 && (
                    <DashboardState
                        variant="empty"
                        compact
                        message={todayTrips.length === 0
                            ? "No faculty departures are available today."
                            : "No departures today match the selected direction."}
                    />
                )}

                <div className="fac-card-grid">
                    {filteredTrips.map(function (trip) {
                        const route = trip.route || {};
                        const bus = trip.bus || {};
                        const details = Array.isArray(route.routeDetails) ? route.routeDetails : [];
                        return (
                            <article className="fac-card" key={trip.id}>
                                <div className="fac-card-head">
                                    <div>
                                        <span className="fac-card-kicker">{route.routeNumber || "ROUTE"}</span>
                                        <h2 className="fac-card-title">{route.routeName || "Unnamed route"}</h2>
                                    </div>
                                    <StatusBadge tone={TRIP_STATUS_TONES[trip.status] || "neutral"}>{TRIP_STATUS_LABELS[trip.status] || trip.status}</StatusBadge>
                                </div>
                                <p className="fac-time">
                                    <Icon name="calendar" size={18} />
                                    <strong>{formatScheduleTime(trip.departureTime)}</strong>
                                    <span>{getScheduleDirection(trip.direction)}</span>
                                </p>
                                <dl className="fac-details">
                                    <div><dt>Direction</dt><dd>{getScheduleDirection(trip.direction)}</dd></div>
                                    <div><dt>Departure</dt><dd>{formatScheduleTime(trip.departureTime)}</dd></div>
                                    <div><dt>Assigned bus</dt><dd>{bus.busNumber ? `Bus ${bus.busNumber}` : "Not specified"}</dd></div>
                                    <div><dt>Your seat today</dt><dd>{trip.myReservation ? `Seat ${trip.myReservation.seatNumber}` : "None"}</dd></div>
                                </dl>
                                <div className="fac-route">
                                    <h3 className="fac-route-title">Route details</h3>
                                    {details.length ? (
                                        <ol className="fac-stops">{details.map((point, index) => <li key={`${trip.id}-${index}`}>{point}</li>)}</ol>
                                    ) : <p className="fac-muted">Route details not available.</p>}
                                </div>
                                <div className="fac-card-actions">
                                    <Button
                                        variant="secondary"
                                        icon="arrowRight"
                                        iconPosition="end"
                                        onClick={function () {
                                            trackTrip(trip);
                                        }}
                                    >
                                        View assigned bus
                                    </Button>
                                </div>
                            </article>
                        );
                    })}
                </div>
            </>
        );
    }

    function renderAssignedBus() {
        return (
            <>
                {renderHeading(
                    "Live transport tracking",
                    "Assigned Bus & Live Map",
                    "View the physical bus assigned to your selected departure and monitor its GPS location."
                )}

                <div className="fac-toolbar">
                    <div className="txd-field fac-toolbar-grow">
                        <label className="txd-field-label" htmlFor="fac-bus-schedule">Select today's departure</label>
                        <select id="fac-bus-schedule" value={selectedScheduleId} onChange={e => setSelectedScheduleId(e.target.value)}>
                            <option value="">Choose a departure</option>
                            {renderScheduleOptions()}
                        </select>
                    </div>
                    <Button variant="secondary" icon="refresh" onClick={retryTodayTrips} disabled={tripsLoading}>
                        {tripsLoading ? "Refreshing..." : "Refresh bus location"}
                    </Button>
                </div>

                {!selectedScheduleId && <DashboardState variant="empty" compact message={tripsLoading || tripsError || todayTrips.length > 0 ? "Choose a departure to view its assigned bus." : "No faculty departures are available today."} />}
                {tripsError && (
                    <DashboardState
                        variant="error"
                        compact
                        title="Today's trip status unavailable"
                        message={todayTrips.length > 0 ? `${tripsError} Showing the last update.` : tripsError}
                        action={<Button variant="secondary" icon="refresh" onClick={retryTodayTrips}>Try again</Button>}
                    />
                )}
                {assignedBus && (
                    <div className="fac-bus-layout">
                        <article className="fac-card">
                            <div className="fac-card-head">
                                <div>
                                    <span className="fac-card-kicker">Assigned bus</span>
                                    <h2 className="fac-card-title">{assignedBus.busNumber ? `Bus ${assignedBus.busNumber}` : "DIU Transport Bus"}</h2>
                                    <p className="fac-muted">{assignedBus.busName || "Bus name not specified"}</p>
                                </div>
                                <StatusBadge tone={TRIP_STATUS_TONES[selectedTrip.status] || "neutral"}>
                                    {TRIP_STATUS_LABELS[selectedTrip.status] || selectedTrip.status}
                                </StatusBadge>
                            </div>
                            <dl className="fac-details">
                                <div className="fac-details-wide"><dt>Selected route</dt><dd>{selectedTrip.route?.routeName || "Not specified"}</dd></div>
                                <div><dt>Direction</dt><dd>{getScheduleDirection(selectedTrip.direction)}</dd></div>
                                <div><dt>Departure</dt><dd>{formatScheduleTime(selectedTrip.departureTime)}</dd></div>
                                <div><dt>Today's trip</dt><dd>{TRIP_STATUS_LABELS[selectedTrip.status] || selectedTrip.status}</dd></div>
                                <div><dt>Destination</dt><dd>{selectedTrip?.destination?.name || "Not available"}</dd></div>
                                {selectedTrip?.startedAt && (
                                    <div><dt>Started</dt><dd>{new Date(selectedTrip.startedAt).toLocaleTimeString()}</dd></div>
                                )}
                                {selectedTrip?.completedAt && (
                                    <div><dt>Completed</dt><dd>{new Date(selectedTrip.completedAt).toLocaleTimeString()}</dd></div>
                                )}
                                <div><dt>GPS status</dt><dd>{getGpsStatus(assignedMapBus)}</dd></div>
                                <div><dt>GPS direction</dt><dd>{getGpsDirection(assignedMapBus)}</dd></div>
                                <div className="fac-details-wide"><dt>GPS coordinates</dt><dd>{getGpsCoordinates(assignedMapBus)}</dd></div>
                                <div className="fac-details-wide"><dt>Last GPS update</dt><dd>{getLastGpsUpdate(assignedMapBus)}</dd></div>
                                <div className="fac-details-wide"><dt>Your reservation</dt><dd>{selectedTrip?.myReservation ? `Seat ${selectedTrip.myReservation.seatNumber}` : "No reservation on today's trip"}</dd></div>
                                <div className="fac-details-wide"><dt>Reserved faculty/admin seats</dt><dd>{assignedBus.reservedSeats ?? 6}</dd></div>
                            </dl>
                        </article>
                        <section className="fac-card fac-map" aria-labelledby="fac-map-title">
                            <h2 id="fac-map-title" className="fac-card-title">Live Bus Location</h2>
                            {selectedTrip?.liveLocation ? (
                                <GoogleParkingMap buses={[assignedMapBus]} onSelectBus={function () {}} selectedBusId={assignedMapBus._id} />
                            ) : (
                                <DashboardState variant="empty" compact title="Live location unavailable" message={getTripLiveNote(selectedTrip)} />
                            )}
                        </section>
                    </div>
                )}
            </>
        );
    }

    function renderReservation() {
        return (
            <>
                {renderHeading(
                    "Faculty seat booking",
                    "Reserve Your Seat",
                    "Choose one of today's faculty departures, a travel date and one of the six reserved seats."
                )}

                <div className="fac-reserve">
                    <section className="fac-card fac-reserve-form" aria-labelledby="fac-trip-title">
                        <h2 id="fac-trip-title" className="fac-card-title">1. Choose your trip</h2>
                        <div className="txd-field">
                            <label className="txd-field-label" htmlFor="fac-reserve-schedule">Selected departure</label>
                            <select id="fac-reserve-schedule" value={selectedScheduleId} onChange={e => {
                                setSelectedScheduleId(e.target.value);
                                setSelectedSeatNumber("");
                                setReservationMessage("");
                                setReservationActionError("");
                            }}>
                                <option value="">Choose a departure</option>
                                {renderScheduleOptions()}
                            </select>
                        </div>
                        <div className="txd-field">
                            <label className="txd-field-label" htmlFor="fac-travel-date">Travel date</label>
                            <input id="fac-travel-date" type="date" min={getLocalDateString()} value={selectedTravelDate} onChange={e => {
                                setSelectedTravelDate(e.target.value);
                                setReservationMessage("");
                                setReservationActionError("");
                            }} />
                        </div>

                        {selectedScheduleId && !seatLoading && !seatError && (
                            <dl className="fac-summary">
                                <div><dt>Travel date</dt><dd>{formatTravelDate(selectedTravelDate)}</dd></div>
                                <div><dt>Available faculty seats</dt><dd>{availableSeats.length} of 6</dd></div>
                                <div><dt>Booked faculty seats</dt><dd>{bookedSeats.length} of 6</dd></div>
                                {selectedTrip && selectedTravelDate === tripsTravelDate && (
                                    <div><dt>Today's trip</dt><dd>{TRIP_STATUS_LABELS[selectedTrip.status] || selectedTrip.status}</dd></div>
                                )}
                            </dl>
                        )}
                    </section>

                    <section className="fac-card fac-reserve-seats" aria-labelledby="fac-seat-title">
                        <h2 id="fac-seat-title" className="fac-card-title">2. Pick a faculty seat</h2>

                        {!selectedScheduleId && <DashboardState variant="empty" compact message={tripsLoading || tripsError || todayTrips.length > 0 ? "Select a departure to check seat availability." : "No faculty departures are available today."} />}
                        {seatLoading && <DashboardState variant="loading" compact title="Checking seat availability..." />}
                        {seatError && (
                            <DashboardState
                                variant="error"
                                compact
                                title="Seat availability unavailable"
                                message={seatError}
                                action={<Button variant="secondary" icon="refresh" onClick={loadAvailableSeats}>Try again</Button>}
                            />
                        )}

                        {selectedScheduleId && !seatLoading && !seatError && (
                            <>
                                <div className="fac-bus-map">
                                    <div className="fac-bus-front">
                                        <span>Front of bus</span>
                                        <span className="fac-driver"><Icon name="bus" size={16} /> Driver</span>
                                    </div>
                                    <div className="fac-seat-grid" role="group" aria-label="Faculty seats">
                                        {[1, 2, 3, 4, 5, 6].map(function (seatNumber) {
                                            const available = availableSeats.includes(seatNumber);
                                            const booked = bookedSeats.includes(seatNumber);
                                            const selected = Number(selectedSeatNumber) === seatNumber;
                                            const label = booked ? "Booked" : selected ? "Selected" : available ? "Available" : "Unavailable";
                                            return (
                                                <button
                                                    key={seatNumber}
                                                    type="button"
                                                    disabled={!available || reservationActionLoading}
                                                    onClick={() => {
                                                        setSelectedSeatNumber(selected ? "" : String(seatNumber));
                                                        setReservationActionError("");
                                                        setReservationMessage("");
                                                    }}
                                                    className={getSeatClass(seatNumber)}
                                                    aria-pressed={selected}
                                                    aria-label={`Seat ${seatNumber}, ${label.toLowerCase()}`}
                                                >
                                                    <span className="fac-seat-number">{seatNumber}</span>
                                                    <span className="fac-seat-status">{label}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                                <ul className="fac-legend" aria-label="Seat legend">
                                    <li><i className="fac-legend-dot is-available" aria-hidden="true" />Available</li>
                                    <li><i className="fac-legend-dot is-selected" aria-hidden="true" />Selected</li>
                                    <li><i className="fac-legend-dot is-booked" aria-hidden="true" />Booked</li>
                                    <li><i className="fac-legend-dot is-unavailable" aria-hidden="true" />Unavailable</li>
                                </ul>
                                <div className="fac-reserve-bar">
                                    <p className="fac-selection" aria-live="polite">
                                        {selectedSeatNumber ? `You selected seat ${selectedSeatNumber}.` : "Click an available seat to select it."}
                                    </p>
                                    <Button
                                        variant="primary"
                                        icon="check"
                                        onClick={handleReserveSeat}
                                        disabled={!selectedSeatNumber || reservationActionLoading}
                                        loading={reservationActionLoading}
                                    >
                                        {reservationActionLoading ? "Processing..." : "Reserve Seat"}
                                    </Button>
                                </div>
                            </>
                        )}
                    </section>
                </div>

                {renderActionFeedback()}
            </>
        );
    }

    function renderMyReservations() {
        return (
            <>
                {renderHeading(
                    "Your bookings",
                    "My Reservations",
                    "Review your faculty seat reservations and their current status.",
                    <Button variant="secondary" icon="refresh" onClick={loadMyReservations} disabled={reservationLoading}>
                        {reservationLoading ? "Loading..." : "Refresh reservations"}
                    </Button>
                )}

                {renderActionFeedback()}

                {reservationLoading && <DashboardState variant="loading" compact title="Loading reservations..." />}
                {reservationError && <DashboardState variant="error" compact title="Reservations unavailable" message={reservationError} />}
                {!reservationLoading && !reservationError && reservations.length === 0 && (
                    <DashboardState variant="empty" compact message="You have not made any faculty seat reservations yet." />
                )}

                <div className="fac-card-grid">
                    {reservations.map(function (reservation) {
                        const active = reservation.status === "active";
                        const todayTrip = todayTrips.find(function (trip) {
                            return String(trip.myReservation?.id) === String(reservation._id);
                        });
                        return (
                            <article className={`fac-card fac-ticket${active ? "" : " is-cancelled"}`} key={reservation._id}>
                                <div className="fac-ticket-seat" aria-hidden="true">
                                    <span>Seat</span>
                                    <strong>{reservation.seatNumber}</strong>
                                </div>
                                <div className="fac-ticket-body">
                                    <div className="fac-card-head">
                                        <div>
                                            <span className="fac-card-kicker">Seat {reservation.seatNumber}</span>
                                            <h2 className="fac-card-title">{getReservationScheduleName(reservation)}</h2>
                                        </div>
                                        <StatusBadge tone={active ? "success" : "error"}>{active ? "Active" : "Cancelled"}</StatusBadge>
                                    </div>
                                    <dl className="fac-details">
                                        <div><dt>Travel date</dt><dd>{formatTravelDate(reservation.travelDate)}</dd></div>
                                        <div><dt>Departure</dt><dd>{formatScheduleTime(reservation.departureTime || reservation.schedule?.departureTime)}</dd></div>
                                        <div><dt>Direction</dt><dd>{getScheduleDirection(reservation.direction)}</dd></div>
                                        <div><dt>Status</dt><dd>{reservation.status}</dd></div>
                                        {todayTrip && (
                                            <div><dt>Today's trip</dt><dd>{TRIP_STATUS_LABELS[todayTrip.status] || todayTrip.status}</dd></div>
                                        )}
                                        <div className="fac-details-wide"><dt>Assigned bus</dt><dd>{getReservationBusName(reservation)}</dd></div>
                                    </dl>
                                    {active && (
                                        <div className="fac-card-actions">
                                            <Button
                                                variant="danger"
                                                icon="close"
                                                disabled={reservationActionLoading || reservationLoading}
                                                onClick={() => handleCancelReservation(reservation._id)}
                                            >
                                                {reservationActionLoading ? "Processing..." : "Cancel reservation"}
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>
            </>
        );
    }

    const orderedTrips = TRIP_STATUS_ORDER.flatMap(function (status) {
        return todayTrips.filter(function (trip) {
            return trip.status === status;
        });
    });

    function trackTrip(trip) {
        setSelectedScheduleId(trip.schedule?.id || "");
        setSelectedSeatNumber("");
        navigateTo("bus");
    }

    const services = [
        { id: "schedules", icon: "calendar", title: "Transport Schedules", text: "See today's departures, directions and assigned buses.", link: "See today's departures" },
        { id: "bus", icon: "bus", title: "Live Bus Tracking", text: "View your assigned bus information and follow its latest GPS location.", link: "Track your bus" },
        { id: "reservation", icon: "seat", title: "Seat Reservation", text: "Choose a travel date and reserve one of the available faculty seats.", link: "Reserve a seat" },
        { id: "my-reservations", icon: "ticket", title: "My Reservations", text: "Check your booking details, travel dates and reservation status.", link: "View reservations" }
    ];

    return (
        <DashboardLayout
            user={user}
            onLogout={onLogout}
            portalLabel={PORTAL_LABELS.faculty}
            navGroups={FACULTY_NAV}
            activeNavId={activeSection}
            onNavigate={navigateTo}
        >
        <div className="fac-page">
            {activeSection === "home" ? (
                <>
                    <DashboardPhotoBanner
                        eyebrow="Daffodil International University"
                        title={<>Your Journey.<br />Connected with DIU.</>}
                        description={
                            `Welcome, ${user?.name?.split(" ")[0] || "Faculty"}. ` +
                            "Access your transport schedules, track your assigned bus " +
                            "and reserve your faculty seat in one place."
                        }
                        actions={
                            <Button
                                variant="primary"
                                icon="arrowRight"
                                iconPosition="end"
                                onClick={() => navigateTo("schedules")}
                            >
                                Explore Transport Services
                            </Button>
                        }
                    />

                    <section className="fac-card fac-trips" aria-labelledby="fac-trips-title">
                        <div className="fac-card-head">
                            <div>
                                <span className="fac-card-kicker">Today</span>
                                <h2 id="fac-trips-title" className="fac-card-title">Today's trips</h2>
                                <p className="fac-muted">Faculty-eligible trips with their current status. Updates every 10 seconds.</p>
                            </div>
                        </div>

                        {tripsLoading && todayTrips.length === 0 && (
                            <DashboardState variant="loading" compact title="Loading today's trips..." />
                        )}
                        {tripsError && (
                            <DashboardState
                                variant="error"
                                compact
                                title="Today's trips unavailable"
                                message={todayTrips.length > 0 ? `${tripsError} Showing the last update.` : tripsError}
                                action={<Button variant="secondary" icon="refresh" onClick={retryTodayTrips}>Try again</Button>}
                            />
                        )}
                        {!tripsLoading && !tripsError && todayTrips.length === 0 && (
                            <DashboardState
                                variant="empty"
                                compact
                                title="No eligible trips yet today"
                                message="Trips appear here once they are created for today."
                            />
                        )}
                        {orderedTrips.length > 0 && (
                            <ol className="fac-trip-list">
                                {orderedTrips.map(function (trip) {
                                    const isCompleted = trip.status === "completed";
                                    return (
                                        <li key={trip.id} className={`fac-trip${isCompleted ? " is-completed" : ""}`}>
                                            <div className="fac-trip-time">
                                                <strong>{formatScheduleTime(trip.departureTime)}</strong>
                                                <span>{getScheduleDirection(trip.direction)}</span>
                                            </div>
                                            <div className="fac-trip-main">
                                                <strong>{trip.route?.routeNumber || "Route"} — {trip.route?.routeName || "Route details unavailable"}</strong>
                                                <span className="fac-muted">
                                                    {trip.bus?.busNumber ? `Bus ${trip.bus.busNumber}` : "Bus unavailable"}
                                                    {trip.destination?.name ? ` · To ${trip.destination.name}` : ""}
                                                </span>
                                                <span className="fac-trip-tags">
                                                    <StatusBadge tone={TRIP_STATUS_TONES[trip.status] || "neutral"}>{TRIP_STATUS_LABELS[trip.status] || trip.status}</StatusBadge>
                                                    {trip.liveLocation && <StatusBadge tone="success">Live location</StatusBadge>}
                                                    {trip.lastKnownLocation && <StatusBadge tone="neutral">Location not live</StatusBadge>}
                                                    {trip.myReservation && <StatusBadge tone="info">Your seat {trip.myReservation.seatNumber}</StatusBadge>}
                                                </span>
                                            </div>
                                            {!isCompleted && trip.schedule?.id && (
                                                <Button variant="secondary" size="sm" icon="pin" onClick={() => trackTrip(trip)} aria-label={`View bus ${trip.bus?.busNumber || ""} for the ${formatScheduleTime(trip.departureTime)} trip`}>
                                                    View bus
                                                </Button>
                                            )}
                                        </li>
                                    );
                                })}
                            </ol>
                        )}
                    </section>

                    <section className="fac-home" aria-labelledby="fac-home-title">
                        <div className="fac-home-heading">
                            <span className="fac-card-kicker">Your transport portal</span>
                            <h2 id="fac-home-title">How can we help you today?</h2>
                            <p>Everything you need for your university transportation, in one place.</p>
                        </div>
                        <div className="fac-service-grid">
                            {services.map(function (service, index) {
                                return (
                                    <button key={service.id} type="button" className="fac-service" onClick={() => navigateTo(service.id)}>
                                        <span className="fac-service-top">
                                            <span className="fac-service-icon"><Icon name={service.icon} size={22} /></span>
                                            <span className="fac-service-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                                        </span>
                                        <span className="fac-service-title">{service.title}</span>
                                        <span className="fac-service-text">{service.text}</span>
                                        <span className="fac-service-link">{service.link} <Icon name="arrowRight" size={16} /></span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section className="fac-cta" aria-labelledby="fac-cta-title">
                        <div>
                            <span className="fac-card-kicker">Built for the DIU community</span>
                            <h2 id="fac-cta-title">A simpler way to manage your campus journey.</h2>
                            <p>Find transport information, check your assigned bus and manage faculty seat reservations through DIU TransportX.</p>
                        </div>
                        <Button variant="secondary" icon="arrowRight" iconPosition="end" onClick={() => navigateTo("schedules")}>
                            View today's departures
                        </Button>
                    </section>
                </>
            ) : (
                <section className="fac-view">
                    {activeSection === "schedules" && renderSchedules()}
                    {activeSection === "bus" && renderAssignedBus()}
                    {activeSection === "reservation" && renderReservation()}
                    {activeSection === "my-reservations" && renderMyReservations()}
                </section>
            )}
        </div>
        </DashboardLayout>
    );
}

export default FacultyDashboard;
