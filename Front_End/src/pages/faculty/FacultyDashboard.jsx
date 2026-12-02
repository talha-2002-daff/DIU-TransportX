
import { useEffect, useState } from "react";
import { getStudentBusInformation } from "../../services/bussService.js";
import { apiRequest } from "../../services/api.js";
import GoogleParkingMap from "../../components/bus/GoogleParkingMap.jsx";
import "../../styles/dashboard.css";
import "../../styles/faculty.css";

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
    const [activeSection, setActiveSection] = useState("home");
    const [sidebarOpen, setSidebarOpen] = useState(false);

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
        if (!window.confirm("Are you sure you want to cancel this reservation?")) {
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

    useEffect(function () {
        function handleEscape(event) {
            if (event.key === "Escape") setSidebarOpen(false);
        }

        window.addEventListener("keydown", handleEscape);

        return function () {
            window.removeEventListener("keydown", handleEscape);
        };
    }, []);

    function navigateTo(section) {
        setActiveSection(section);
        setSidebarOpen(false);
        setReservationMessage("");
        setReservationActionError("");
        window.scrollTo({ top: 0, behavior: "smooth" });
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
        if (bookedSeats.includes(seatNumber)) return "faculty-seat booked";
        if (Number(selectedSeatNumber) === seatNumber) return "faculty-seat selected";

        return "faculty-seat available";
    }

    const filteredSchedules = schedules.filter(function (schedule) {
        return (
            schedule.isActive !== false &&
            schedule.facultyEligible === true &&
            (scheduleDirectionFilter === "all" || schedule.direction === scheduleDirectionFilter) &&
            (scheduleDayFilter === "all" || schedule.dayType === scheduleDayFilter)
        );
    });

    const navigationItems = [
        { id: "home", icon: "⌂", label: "Home" },
        { id: "schedules", icon: "▤", label: "Transport Schedules" },
        { id: "bus", icon: "🚌", label: "Assigned Bus & Live Map" },
        { id: "reservation", icon: "▦", label: "Seat Reservation" },
        { id: "my-reservations", icon: "▣", label: "My Reservations" }
    ];

    function renderSchedules() {
        return (
            <>
                <div className="faculty-view-heading">
                    <span>TRANSPORT INFORMATION</span>
                    <h1>Available Faculty Schedules</h1>
                    <p>Explore departure times and buses assigned by the Transport Admin.</p>
                </div>

                <div className="dashboard-route-filters">
                    <label>
                        Direction
                        <select value={scheduleDirectionFilter} onChange={e => setScheduleDirectionFilter(e.target.value)}>
                            <option value="all">All directions</option>
                            <option value="to_diu">Home to DIU</option>
                            <option value="from_diu">DIU to Home</option>
                        </select>
                    </label>

                    <label>
                        Day
                        <select value={scheduleDayFilter} onChange={e => setScheduleDayFilter(e.target.value)}>
                            <option value="all">All days</option>
                            <option value="regular">Regular days</option>
                            <option value="friday">Friday</option>
                        </select>
                    </label>

                    <button type="button" onClick={loadSchedules} disabled={scheduleLoading}>
                        {scheduleLoading ? "Loading..." : "Refresh schedules"}
                    </button>
                </div>

                {scheduleLoading && <p className="dashboard-message">Loading schedules...</p>}
                {scheduleError && <div className="dashboard-error" role="alert">{scheduleError}</div>}

                {!scheduleLoading && !scheduleError && filteredSchedules.length === 0 && (
                    <p className="dashboard-message">No faculty-eligible schedules are available for these filters.</p>
                )}

                <div className="dashboard-bus-grid">
                    {filteredSchedules.map(function (schedule) {
                        const route = schedule.route || {};
                        const bus = schedule.bus || {};
                        const details = Array.isArray(route.routeDetails) ? route.routeDetails : [];

                        return (
                            <article className="dashboard-bus-card" key={schedule._id}>
                                <div className="dashboard-bus-card-top">
                                    <div>
                                        <span className="dashboard-bus-label">{route.routeNumber || "ROUTE"}</span>
                                        <h3>{route.routeName || "Unnamed route"}</h3>
                                    </div>
                                    <span className="dashboard-status available">Faculty eligible</span>
                                </div>

                                <div className="dashboard-bus-details">
                                    <p><strong>Direction</strong><span>{getScheduleDirection(schedule.direction)}</span></p>
                                    <p><strong>Departure</strong><span>{formatScheduleTime(schedule.departureTime)}</span></p>
                                    <p><strong>Day</strong><span>{schedule.dayType === "friday" ? "Friday" : "Regular days"}</span></p>
                                    <p><strong>Assigned bus</strong><span>{bus.busNumber ? `Bus ${bus.busNumber}` : "Not specified"}</span></p>
                                </div>

                                <div className="dashboard-bus-extra">
                                    <strong>Route details</strong>
                                    {details.length ? (
                                        <ol>{details.map((point, index) => <li key={`${schedule._id}-${index}`}>{point}</li>)}</ol>
                                    ) : <p>Route details not available.</p>}
                                </div>

                                <button
                                    type="button"
                                    className="dashboard-view-button"
                                    onClick={function () {
                                        setSelectedScheduleId(schedule._id);
                                        setSelectedSeatNumber("");
                                        navigateTo("bus");
                                    }}
                                >
                                    View assigned bus
                                </button>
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
                <div className="faculty-view-heading">
                    <span>LIVE TRANSPORT TRACKING</span>
                    <h1>Assigned Bus & Live Map</h1>
                    <p>View the physical bus assigned to your selected departure and monitor its GPS location.</p>
                </div>

                <div className="dashboard-route-filters">
                    <label>
                        Select schedule
                        <select value={selectedScheduleId} onChange={e => setSelectedScheduleId(e.target.value)}>
                            <option value="">Choose a schedule</option>
                            {schedules.filter(s => s.isActive !== false && s.facultyEligible === true).map(function (schedule) {
                                return (
                                    <option key={schedule._id} value={schedule._id}>
                                        {schedule.route?.routeNumber || "Route"} - {schedule.route?.routeName || "Unnamed"} | {getScheduleDirection(schedule.direction)} | {formatScheduleTime(schedule.departureTime)}
                                    </option>
                                );
                            })}
                        </select>
                    </label>

                    <button type="button" onClick={() => loadBuses(true)} disabled={busLoading}>
                        {busLoading ? "Refreshing..." : "Refresh bus location"}
                    </button>
                </div>

                {!selectedScheduleId && <p className="dashboard-message">Choose a schedule to view its assigned bus.</p>}
                {selectedScheduleId && busLoading && !assignedBus && <p className="dashboard-message">Loading assigned bus...</p>}
                {selectedScheduleId && busError && !assignedBus && <div className="dashboard-error">{busError}</div>}

                {selectedScheduleId && assignedBus && (
                    <>
                        <article className="dashboard-bus-card faculty-assigned-bus-card">
                            <div className="dashboard-bus-card-top">
                                <div>
                                    <span className="dashboard-bus-label">ASSIGNED BUS</span>
                                    <h3>{assignedBus.busNumber ? `Bus ${assignedBus.busNumber}` : "DIU Transport Bus"}</h3>
                                    <p>{assignedBus.busName || "Bus name not specified"}</p>
                                </div>
                                <span className="dashboard-status available">{getGpsStatus(assignedBus)}</span>
                            </div>

                            <div className="dashboard-bus-details">
                                <p><strong>Selected route</strong><span>{selectedSchedule?.route?.routeName || "Not specified"}</span></p>
                                <p><strong>Direction</strong><span>{getScheduleDirection(selectedSchedule?.direction)}</span></p>
                                <p><strong>Departure</strong><span>{formatScheduleTime(selectedSchedule?.departureTime)}</span></p>
                                <p><strong>GPS status</strong><span>{getGpsStatus(assignedBus)}</span></p>
                                <p><strong>GPS direction</strong><span>{getGpsDirection(assignedBus)}</span></p>
                                <p><strong>GPS coordinates</strong><span>{getGpsCoordinates(assignedBus)}</span></p>
                                <p><strong>Last GPS update</strong><span>{getLastGpsUpdate(assignedBus)}</span></p>
                                <p><strong>Reserved faculty/admin seats</strong><span>{assignedBus.reservedSeats ?? 6}</span></p>
                            </div>
                        </article>

                        <div className="dashboard-map-section">
                            <h2>Live Bus Location</h2>
                            <GoogleParkingMap buses={[assignedBus]} onSelectBus={function () {}} selectedBusId={assignedBus._id} />
                        </div>
                    </>
                )}
            </>
        );
    }

    function renderReservation() {
        return (
            <>
                <div className="faculty-view-heading">
                    <span>FACULTY SEAT BOOKING</span>
                    <h1>Reserve Your Seat</h1>
                    <p>Choose a faculty-eligible schedule, travel date and one of the six reserved seats.</p>
                </div>

                <div className="dashboard-route-filters">
                    <label>
                        Selected schedule
                        <select value={selectedScheduleId} onChange={e => {
                            setSelectedScheduleId(e.target.value);
                            setSelectedSeatNumber("");
                            setReservationMessage("");
                            setReservationActionError("");
                        }}>
                            <option value="">Choose a schedule</option>
                            {schedules.filter(s => s.isActive !== false && s.facultyEligible === true).map(function (schedule) {
                                return (
                                    <option key={schedule._id} value={schedule._id}>
                                        {schedule.route?.routeNumber || "Route"} - {schedule.route?.routeName || "Unnamed"} | {getScheduleDirection(schedule.direction)} | {formatScheduleTime(schedule.departureTime)}
                                    </option>
                                );
                            })}
                        </select>
                    </label>

                    <label>
                        Travel date
                        <input type="date" min={getLocalDateString()} value={selectedTravelDate} onChange={e => {
                            setSelectedTravelDate(e.target.value);
                            setReservationMessage("");
                            setReservationActionError("");
                        }} />
                    </label>
                </div>

                {!selectedScheduleId && <p className="dashboard-message">Select a schedule to check seat availability.</p>}
                {seatLoading && <p className="dashboard-message">Checking seat availability...</p>}
                {seatError && <div className="dashboard-error" role="alert">{seatError}<button type="button" onClick={loadAvailableSeats}>Try again</button></div>}

                {selectedScheduleId && !seatLoading && !seatError && (
                    <>
                        <div className="dashboard-bus-extra">
                            <p><strong>Travel date:</strong> {formatTravelDate(selectedTravelDate)}</p>
                            <p><strong>Available faculty seats:</strong> {availableSeats.length} of 6</p>
                            <p><strong>Booked faculty seats:</strong> {bookedSeats.length} of 6</p>
                        </div>

                        <div className="faculty-seat-layout">
                            <div className="faculty-seat-front">
                                <span>FRONT OF BUS</span>
                                <span className="faculty-driver-area"><span className="faculty-steering-icon">◉</span> DRIVER</span>
                            </div>

                            <div className="faculty-seat-grid">
                                {[1, 2, 3, 4, 5, 6].map(function (seatNumber) {
                                    const available = availableSeats.includes(seatNumber);
                                    const booked = bookedSeats.includes(seatNumber);
                                    const selected = Number(selectedSeatNumber) === seatNumber;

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
                                            aria-label={`Seat ${seatNumber}, ${booked ? "booked" : selected ? "selected" : "available"}`}
                                        >
                                            <span className="faculty-seat-back"><span className="faculty-seat-number">{seatNumber}</span></span>
                                            <span className="faculty-seat-cushion" />
                                            <span className="faculty-seat-status">{booked ? "Booked" : selected ? "Selected" : "Available"}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="faculty-seat-legend">
                                <span><i className="faculty-legend-dot available-dot" />Available</span>
                                <span><i className="faculty-legend-dot booked-dot" />Booked</span>
                                <span><i className="faculty-legend-dot selected-dot" />Selected</span>
                            </div>
                        </div>

                        <p className="dashboard-message">
                            {selectedSeatNumber ? `You selected seat ${selectedSeatNumber}.` : "Click an available seat to select it."}
                        </p>

                        <button type="button" onClick={handleReserveSeat} disabled={!selectedSeatNumber || reservationActionLoading}>
                            {reservationActionLoading ? "Processing..." : "Reserve Seat"}
                        </button>
                    </>
                )}

                {reservationMessage && <p className="dashboard-message" role="status">{reservationMessage}</p>}
                {reservationActionError && <p className="dashboard-error" role="alert">{reservationActionError}</p>}
            </>
        );
    }

    function renderMyReservations() {
        return (
            <>
                <div className="faculty-view-heading">
                    <span>YOUR BOOKINGS</span>
                    <h1>My Reservations</h1>
                    <p>Review your faculty seat reservations and their current status.</p>
                </div>

                <div className="faculty-refresh-row">
                    <button type="button" onClick={loadMyReservations} disabled={reservationLoading}>
                        {reservationLoading ? "Loading..." : "Refresh reservations"}
                    </button>
                </div>

                {reservationLoading && <p className="dashboard-message">Loading reservations...</p>}
                {reservationError && <div className="dashboard-error" role="alert">{reservationError}</div>}

                {!reservationLoading && !reservationError && reservations.length === 0 && (
                    <p className="dashboard-message">You have not made any faculty seat reservations yet.</p>
                )}

                <div className="dashboard-bus-grid">
                    {reservations.map(function (reservation) {
                        const active = reservation.status === "active";

                        return (
                            <article className="dashboard-bus-card" key={reservation._id}>
                                <div className="dashboard-bus-card-top">
                                    <div>
                                        <span className="dashboard-bus-label">SEAT {reservation.seatNumber}</span>
                                        <h3>{getReservationScheduleName(reservation)}</h3>
                                    </div>
                                    <span className={active ? "dashboard-status available" : "dashboard-status full"}>
                                        {active ? "Active" : "Cancelled"}
                                    </span>
                                </div>

                                <div className="dashboard-bus-details">
                                    <p><strong>Travel date</strong><span>{formatTravelDate(reservation.travelDate)}</span></p>
                                    <p><strong>Direction</strong><span>{getScheduleDirection(reservation.direction)}</span></p>
                                    <p><strong>Assigned bus</strong><span>{getReservationBusName(reservation)}</span></p>
                                    <p><strong>Departure</strong><span>{formatScheduleTime(reservation.departureTime || reservation.schedule?.departureTime)}</span></p>
                                    <p><strong>Status</strong><span>{reservation.status}</span></p>
                                </div>

                                {active && (
                                    <button
                                        type="button"
                                        className="dashboard-view-button"
                                        disabled={reservationActionLoading}
                                        onClick={() => handleCancelReservation(reservation._id)}
                                    >
                                        {reservationActionLoading ? "Processing..." : "Cancel reservation"}
                                    </button>
                                )}
                            </article>
                        );
                    })}
                </div>

                {reservationMessage && <p className="dashboard-message" role="status">{reservationMessage}</p>}
                {reservationActionError && <p className="dashboard-error" role="alert">{reservationActionError}</p>}
            </>
        );
    }

    return (
        <main className="faculty-dashboard faculty-landing-page">
            {sidebarOpen && (
                <div className="faculty-sidebar-overlay" onClick={() => setSidebarOpen(false)} />
            )}

            <aside className={`faculty-sidebar ${sidebarOpen ? "open" : ""}`} aria-hidden={!sidebarOpen} inert={!sidebarOpen}>
                <div className="faculty-sidebar-header">
                    <div>
                        <span className="faculty-sidebar-brand">DIU TransportX</span>
                        <p>Faculty Portal</p>
                    </div>
                    <button type="button" className="faculty-sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
                        &times;
                    </button>
                </div>

                <nav className="faculty-sidebar-nav">
                    {navigationItems.map(item => (
                        <button
                            type="button"
                            key={item.id}
                            className={activeSection === item.id ? "active" : ""}
                            onClick={() => navigateTo(item.id)}
                        >
                            <span className="faculty-nav-icon">{item.icon}</span>
                            {item.label}
                        </button>
                    ))}
                </nav>

                <div className="faculty-sidebar-footer">
                    <span>{user?.name || "Faculty Member"}</span>
                    <button type="button" onClick={onLogout}>Log out</button>
                </div>
            </aside>

            <header className="faculty-landing-header">
                <button
                    type="button"
                    className="faculty-menu-button"
                    onClick={() => setSidebarOpen(true)}
                    aria-label="Open navigation menu"
                    aria-expanded={sidebarOpen}
                >
                    <span />
                    <span />
                    <span />
                </button>

                <button type="button" className="faculty-brand" onClick={() => navigateTo("home")}>
                    <span className="faculty-brand-mark">T</span>
                    <span>DIU <strong>TransportX</strong></span>
                </button>

                <nav className="faculty-header-nav">
                    <button type="button" onClick={() => navigateTo("home")}>Home</button>
                    <button type="button" onClick={() => navigateTo("schedules")}>Schedules</button>
                    <button type="button" onClick={() => navigateTo("reservation")}>Reservations</button>
                </nav>

                <div className="faculty-header-user">
                    <span className="faculty-user-avatar">{(user?.name || "F").charAt(0).toUpperCase()}</span>
                    <span>{user?.name || "Faculty"}</span>
                </div>
            </header>

            {activeSection === "home" ? (
                <>
                    <section className="faculty-hero">
                        <div className="faculty-hero-overlay" />
                        <div className="faculty-hero-content">
                            <span className="faculty-hero-tag">DAFFODIL INTERNATIONAL UNIVERSITY</span>
                            <h1>Your Journey.<br />Connected with DIU.</h1>
                            <p>
                                Welcome, {user?.name?.split(" ")[0] || "Faculty"}.
                                Access your transport schedules, track your assigned bus
                                and reserve your faculty seat in one place.
                            </p>
                            <button type="button" onClick={() => navigateTo("schedules")}>
                                Explore Transport Services <span>→</span>
                            </button>
                        </div>
                        <div className="faculty-hero-bottom">
                            <span>DIU TRANSPORTX</span>
                            <span>SMART CAMPUS TRANSPORT EXPERIENCE</span>
                        </div>
                    </section>

                    <section className="faculty-home-services">
                        <div className="faculty-home-heading">
                            <span>YOUR TRANSPORT PORTAL</span>
                            <h2>How can we help you today?</h2>
                            <p>Everything you need for your university transportation, in one place.</p>
                        </div>

                        <div className="faculty-service-grid">
                            <button type="button" className="faculty-service-card" onClick={() => navigateTo("schedules")}>
                                <span className="faculty-service-icon">▤</span>
                                <span className="faculty-service-number">01</span>
                                <h3>Transport Schedules</h3>
                                <p>Explore available routes, departure times, directions and assigned buses.</p>
                                <span className="faculty-service-link">Explore schedules →</span>
                            </button>

                            <button type="button" className="faculty-service-card" onClick={() => navigateTo("bus")}>
                                <span className="faculty-service-icon">🚌</span>
                                <span className="faculty-service-number">02</span>
                                <h3>Live Bus Tracking</h3>
                                <p>View your assigned bus information and follow its latest GPS location.</p>
                                <span className="faculty-service-link">Track your bus →</span>
                            </button>

                            <button type="button" className="faculty-service-card" onClick={() => navigateTo("reservation")}>
                                <span className="faculty-service-icon">▦</span>
                                <span className="faculty-service-number">03</span>
                                <h3>Seat Reservation</h3>
                                <p>Choose a travel date and reserve one of the available faculty seats.</p>
                                <span className="faculty-service-link">Reserve a seat →</span>
                            </button>

                            <button type="button" className="faculty-service-card" onClick={() => navigateTo("my-reservations")}>
                                <span className="faculty-service-icon">▣</span>
                                <span className="faculty-service-number">04</span>
                                <h3>My Reservations</h3>
                                <p>Check your booking details, travel dates and reservation status.</p>
                                <span className="faculty-service-link">View reservations →</span>
                            </button>
                        </div>
                    </section>

                    <section className="faculty-home-info">
                        <div>
                            <span>BUILT FOR THE DIU COMMUNITY</span>
                            <h2>A simpler way to manage your campus journey.</h2>
                            <p>Find transport information, check your assigned bus and manage faculty seat reservations through DIU TransportX.</p>
                        </div>
                        <button type="button" onClick={() => navigateTo("schedules")}>View schedules →</button>
                    </section>
                </>
            ) : (
                <section className="faculty-content-view">
                    <div className="faculty-content-topbar">
                        <button type="button" onClick={() => navigateTo("home")}>← Back to Home</button>
                        <span>DIU TransportX / {navigationItems.find(item => item.id === activeSection)?.label}</span>
                    </div>

                    {activeSection === "schedules" && renderSchedules()}
                    {activeSection === "bus" && renderAssignedBus()}
                    {activeSection === "reservation" && renderReservation()}
                    {activeSection === "my-reservations" && renderMyReservations()}
                </section>
            )}

            <footer className="faculty-landing-footer">
                <div className="faculty-footer-main">
                    <div>
                        <div className="faculty-footer-brand">DIU <strong>TransportX</strong></div>
                        <p>Making university transportation information easier to access for the DIU community.</p>
                    </div>

                    <div className="faculty-footer-links">
                        <strong>Quick Links</strong>
                        <button type="button" onClick={() => navigateTo("home")}>Home</button>
                        <button type="button" onClick={() => navigateTo("schedules")}>Transport Schedules</button>
                        <button type="button" onClick={() => navigateTo("reservation")}>Seat Reservation</button>
                    </div>

                    <div className="faculty-footer-links">
                        <strong>Faculty Services</strong>
                        <button type="button" onClick={() => navigateTo("bus")}>Live Bus Tracking</button>
                        <button type="button" onClick={() => navigateTo("my-reservations")}>My Reservations</button>
                    </div>
                </div>

                <div className="faculty-footer-bottom">
                    <span>© {new Date().getFullYear()} DIU TransportX</span>
                    <span>Daffodil International University</span>
                </div>
            </footer>
        </main>
    );
}

export default FacultyDashboard;
