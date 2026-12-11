
import { useEffect, useState } from "react";
import { getStudentBusInformation } from "../../services/bussService.js";
import { apiRequest } from "../../services/api.js";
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

function FacultyDashboard({ user, onLogout }) {
    const confirm = useConfirm();
    const [activeSection, setActiveSection] = useState("home");

    const [buses, setBuses] = useState([]);
    const [busLoading, setBusLoading] = useState(true);
    const [busError, setBusError] = useState("");

    const [schedules, setSchedules] = useState([]);
    const [scheduleLoading, setScheduleLoading] = useState(true);
    const [scheduleError, setScheduleError] = useState("");
    const [scheduleDirectionFilter, setScheduleDirectionFilter] = useState("all");
    const [scheduleDayFilter, setScheduleDayFilter] = useState("all");

    const [selectedScheduleId, setSelectedScheduleId] = useState("");
    const [selectedTravelDate, setSelectedTravelDate] = useState(getLocalDateString());

    const [availableSeats, setAvailableSeats] = useState([]);
    const [bookedSeats, setBookedSeats] = useState([]);
    const [seatLoading, setSeatLoading] = useState(false);
    const [seatError, setSeatError] = useState("");
    const [selectedSeatNumber, setSelectedSeatNumber] = useState("");

    const [reservations, setReservations] = useState([]);
    const [reservationLoading, setReservationLoading] = useState(true);
    const [reservationError, setReservationError] = useState("");
    const [reservationActionLoading, setReservationActionLoading] = useState(false);
    const [reservationMessage, setReservationMessage] = useState("");
    const [reservationActionError, setReservationActionError] = useState("");

    const selectedSchedule = schedules.find(function (schedule) {
        return schedule._id === selectedScheduleId;
    });

    const assignedBusId = selectedSchedule?.bus?._id || selectedSchedule?.bus;

    const assignedBus = buses.find(function (bus) {
        return String(bus._id) === String(assignedBusId);
    }) || (
        selectedSchedule?.bus &&
        typeof selectedSchedule.bus === "object" &&
        selectedSchedule.bus._id
            ? selectedSchedule.bus
            : null
    );

    async function loadBuses(showLoading) {
        try {
            if (showLoading) setBusLoading(true);
            setBusError("");

            const result = await getStudentBusInformation();
            setBuses(result);
        } catch (error) {
            setBusError(error.message || "Unable to load assigned bus information.");
        } finally {
            if (showLoading) setBusLoading(false);
        }
    }

    async function loadSchedules() {
        try {
            setScheduleLoading(true);
            setScheduleError("");

            const result = await apiRequest("/schedules");

            setSchedules((result.schedules || []).filter(function (schedule) {
                return schedule.facultyEligible === true;
            }));
        } catch (error) {
            setScheduleError(error.message || "Unable to load faculty schedules.");
        } finally {
            setScheduleLoading(false);
        }
    }

    async function loadMyReservations() {
        try {
            setReservationLoading(true);
            setReservationError("");

            const result = await apiRequest("/faculty-reservations/my-reservations");
            setReservations(result.reservations || []);
        } catch (error) {
            setReservationError(error.message || "Unable to load reservations.");
        } finally {
            setReservationLoading(false);
        }
    }

    async function loadAvailableSeats() {
        if (!selectedScheduleId || !selectedTravelDate) {
            setAvailableSeats([]);
            setBookedSeats([]);
            setSelectedSeatNumber("");
            setSeatError("");
            return;
        }

        try {
            setSeatLoading(true);
            setSeatError("");
            setSelectedSeatNumber("");

            const result = await apiRequest(
                `/faculty-reservations/available-seats/${selectedScheduleId}/${selectedTravelDate}`
            );

            setAvailableSeats(result.availableSeats || []);
            setBookedSeats(result.bookedSeats || []);
        } catch (error) {
            setAvailableSeats([]);
            setBookedSeats([]);
            setSeatError(error.message || "Unable to load available seats.");
        } finally {
            setSeatLoading(false);
        }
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

            await Promise.all([loadAvailableSeats(), loadMyReservations()]);
        } catch (error) {
            setReservationActionError(error.message || "Unable to reserve this seat.");
            await loadAvailableSeats();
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

            await Promise.all([loadMyReservations(), loadAvailableSeats()]);
        } catch (error) {
            setReservationActionError(error.message || "Unable to cancel reservation.");
        } finally {
            setReservationActionLoading(false);
        }
    }

    useEffect(function () {
        loadBuses(true);

        const interval = setInterval(function () {
            loadBuses(false);
        }, 10000);

        return function () {
            clearInterval(interval);
        };
    }, []);

    useEffect(function () {
        loadSchedules();
        loadMyReservations();
    }, []);

    useEffect(function () {
        loadAvailableSeats();
    }, [selectedScheduleId, selectedTravelDate]);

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
        const location = bus?.mapLocation;

        if (
            !location ||
            location.latitude === null ||
            location.latitude === undefined ||
            location.longitude === null ||
            location.longitude === undefined
        ) {
            return "Not available";
        }

        return `${location.latitude}, ${location.longitude}`;
    }

    function getLastGpsUpdate(bus) {
        const updatedAt = bus?.mapLocation?.updatedAt;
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

    const filteredSchedules = schedules.filter(function (schedule) {
        return (
            schedule.isActive !== false &&
            schedule.facultyEligible === true &&
            (scheduleDirectionFilter === "all" || schedule.direction === scheduleDirectionFilter) &&
            (scheduleDayFilter === "all" || schedule.dayType === scheduleDayFilter)
        );
    });

    const activeFacultySchedules = schedules.filter(s => s.isActive !== false && s.facultyEligible === true);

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
        return activeFacultySchedules.map(function (schedule) {
            return (
                <option key={schedule._id} value={schedule._id}>
                    {schedule.route?.routeNumber || "Route"} - {schedule.route?.routeName || "Unnamed"} | {getScheduleDirection(schedule.direction)} | {formatScheduleTime(schedule.departureTime)}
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
                    "Available Faculty Schedules",
                    "Explore departure times and buses assigned by the Transport Admin."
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
                    <div className="txd-field">
                        <label className="txd-field-label" htmlFor="fac-day-filter">Day</label>
                        <select id="fac-day-filter" value={scheduleDayFilter} onChange={e => setScheduleDayFilter(e.target.value)}>
                            <option value="all">All days</option>
                            <option value="regular">Regular days</option>
                            <option value="friday">Friday</option>
                        </select>
                    </div>
                    <Button variant="secondary" icon="refresh" onClick={loadSchedules} disabled={scheduleLoading}>
                        {scheduleLoading ? "Loading..." : "Refresh schedules"}
                    </Button>
                </div>

                {scheduleLoading && <DashboardState variant="loading" compact title="Loading schedules..." />}
                {scheduleError && <DashboardState variant="error" compact title="Schedules unavailable" message={scheduleError} />}
                {!scheduleLoading && !scheduleError && filteredSchedules.length === 0 && (
                    <DashboardState variant="empty" compact message="No faculty-eligible schedules are available for these filters." />
                )}

                <div className="fac-card-grid">
                    {filteredSchedules.map(function (schedule) {
                        const route = schedule.route || {};
                        const bus = schedule.bus || {};
                        const details = Array.isArray(route.routeDetails) ? route.routeDetails : [];
                        return (
                            <article className="fac-card" key={schedule._id}>
                                <div className="fac-card-head">
                                    <div>
                                        <span className="fac-card-kicker">{route.routeNumber || "ROUTE"}</span>
                                        <h2 className="fac-card-title">{route.routeName || "Unnamed route"}</h2>
                                    </div>
                                    <StatusBadge tone="success">Faculty eligible</StatusBadge>
                                </div>
                                <p className="fac-time">
                                    <Icon name="calendar" size={18} />
                                    <strong>{formatScheduleTime(schedule.departureTime)}</strong>
                                    <span>{getScheduleDirection(schedule.direction)}</span>
                                </p>
                                <dl className="fac-details">
                                    <div><dt>Direction</dt><dd>{getScheduleDirection(schedule.direction)}</dd></div>
                                    <div><dt>Departure</dt><dd>{formatScheduleTime(schedule.departureTime)}</dd></div>
                                    <div><dt>Day</dt><dd>{schedule.dayType === "friday" ? "Friday" : "Regular days"}</dd></div>
                                    <div><dt>Assigned bus</dt><dd>{bus.busNumber ? `Bus ${bus.busNumber}` : "Not specified"}</dd></div>
                                </dl>
                                <div className="fac-route">
                                    <h3 className="fac-route-title">Route details</h3>
                                    {details.length ? (
                                        <ol className="fac-stops">{details.map((point, index) => <li key={`${schedule._id}-${index}`}>{point}</li>)}</ol>
                                    ) : <p className="fac-muted">Route details not available.</p>}
                                </div>
                                <div className="fac-card-actions">
                                    <Button
                                        variant="secondary"
                                        icon="arrowRight"
                                        iconPosition="end"
                                        onClick={function () {
                                            setSelectedScheduleId(schedule._id);
                                            setSelectedSeatNumber("");
                                            navigateTo("bus");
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
                        <label className="txd-field-label" htmlFor="fac-bus-schedule">Select schedule</label>
                        <select id="fac-bus-schedule" value={selectedScheduleId} onChange={e => setSelectedScheduleId(e.target.value)}>
                            <option value="">Choose a schedule</option>
                            {renderScheduleOptions()}
                        </select>
                    </div>
                    <Button variant="secondary" icon="refresh" onClick={() => loadBuses(true)} disabled={busLoading}>
                        {busLoading ? "Refreshing..." : "Refresh bus location"}
                    </Button>
                </div>

                {!selectedScheduleId && <DashboardState variant="empty" compact message="Choose a schedule to view its assigned bus." />}
                {selectedScheduleId && busLoading && !assignedBus && <DashboardState variant="loading" compact title="Loading assigned bus..." />}
                {selectedScheduleId && busError && !assignedBus && <DashboardState variant="error" compact title="Bus unavailable" message={busError} />}
                {selectedScheduleId && assignedBus && (
                    <div className="fac-bus-layout">
                        <article className="fac-card">
                            <div className="fac-card-head">
                                <div>
                                    <span className="fac-card-kicker">Assigned bus</span>
                                    <h2 className="fac-card-title">{assignedBus.busNumber ? `Bus ${assignedBus.busNumber}` : "DIU Transport Bus"}</h2>
                                    <p className="fac-muted">{assignedBus.busName || "Bus name not specified"}</p>
                                </div>
                                <StatusBadge tone={assignedBus.mapLocation?.isLocationSharing === true ? "success" : "neutral"}>
                                    {getGpsStatus(assignedBus)}
                                </StatusBadge>
                            </div>
                            <dl className="fac-details">
                                <div className="fac-details-wide"><dt>Selected route</dt><dd>{selectedSchedule?.route?.routeName || "Not specified"}</dd></div>
                                <div><dt>Direction</dt><dd>{getScheduleDirection(selectedSchedule?.direction)}</dd></div>
                                <div><dt>Departure</dt><dd>{formatScheduleTime(selectedSchedule?.departureTime)}</dd></div>
                                <div><dt>GPS status</dt><dd>{getGpsStatus(assignedBus)}</dd></div>
                                <div><dt>GPS direction</dt><dd>{getGpsDirection(assignedBus)}</dd></div>
                                <div className="fac-details-wide"><dt>GPS coordinates</dt><dd>{getGpsCoordinates(assignedBus)}</dd></div>
                                <div className="fac-details-wide"><dt>Last GPS update</dt><dd>{getLastGpsUpdate(assignedBus)}</dd></div>
                                <div className="fac-details-wide"><dt>Reserved faculty/admin seats</dt><dd>{assignedBus.reservedSeats ?? 6}</dd></div>
                            </dl>
                        </article>
                        <section className="fac-card fac-map" aria-labelledby="fac-map-title">
                            <h2 id="fac-map-title" className="fac-card-title">Live Bus Location</h2>
                            <GoogleParkingMap buses={[assignedBus]} onSelectBus={function () {}} selectedBusId={assignedBus._id} />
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
                    "Choose a faculty-eligible schedule, travel date and one of the six reserved seats."
                )}

                <div className="fac-reserve">
                    <section className="fac-card fac-reserve-form" aria-labelledby="fac-trip-title">
                        <h2 id="fac-trip-title" className="fac-card-title">1. Choose your trip</h2>
                        <div className="txd-field">
                            <label className="txd-field-label" htmlFor="fac-reserve-schedule">Selected schedule</label>
                            <select id="fac-reserve-schedule" value={selectedScheduleId} onChange={e => {
                                setSelectedScheduleId(e.target.value);
                                setSelectedSeatNumber("");
                                setReservationMessage("");
                                setReservationActionError("");
                            }}>
                                <option value="">Choose a schedule</option>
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
                            </dl>
                        )}
                    </section>

                    <section className="fac-card fac-reserve-seats" aria-labelledby="fac-seat-title">
                        <h2 id="fac-seat-title" className="fac-card-title">2. Pick a faculty seat</h2>

                        {!selectedScheduleId && <DashboardState variant="empty" compact message="Select a schedule to check seat availability." />}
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
                                        <div className="fac-details-wide"><dt>Assigned bus</dt><dd>{getReservationBusName(reservation)}</dd></div>
                                    </dl>
                                    {active && (
                                        <div className="fac-card-actions">
                                            <Button
                                                variant="danger"
                                                icon="close"
                                                disabled={reservationActionLoading}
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

    const services = [
        { id: "schedules", icon: "calendar", title: "Transport Schedules", text: "Explore available routes, departure times, directions and assigned buses.", link: "Explore schedules" },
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
                            View schedules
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
