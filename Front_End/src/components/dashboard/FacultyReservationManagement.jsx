
import { useEffect, useState } from "react";
import { apiRequest } from "../../services/api.js";

function getBangladeshToday() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Dhaka",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const year = parts.find(function (part) {
        return part.type === "year";
    }).value;

    const month = parts.find(function (part) {
        return part.type === "month";
    }).value;

    const day = parts.find(function (part) {
        return part.type === "day";
    }).value;

    return `${year}-${month}-${day}`;
}

function formatScheduleTime(time) {
    if (!time) {
        return "Not specified";
    }

    const [hours, minutes] = time.split(":").map(Number);

    if (
        !Number.isInteger(hours) ||
        !Number.isInteger(minutes) ||
        hours < 0 ||
        hours > 23 ||
        minutes < 0 ||
        minutes > 59
    ) {
        return time;
    }

    const period = hours >= 12 ? "PM" : "AM";
    const formattedHour = hours % 12 || 12;

    return `${formattedHour}:${String(minutes).padStart(2, "0")} ${period}`;
}

function FacultyReservationManagement({ schedules }) {
    const [selectedScheduleId, setSelectedScheduleId] = useState("");
    const [travelDate, setTravelDate] = useState(getBangladeshToday());
    const [availableSeats, setAvailableSeats] = useState([]);
    const [bookedSeats, setBookedSeats] = useState([]);
    const [selectedSeat, setSelectedSeat] = useState(null);
    const [seatReload, setSeatReload] = useState(0);
    const [checkedSeats, setCheckedSeats] = useState({ seatKey: "", seatReload: 0 });

    const [reservations, setReservations] = useState([]);
    const [reservationsReload, setReservationsReload] = useState(0);
    const [loadingSeats, setLoadingSeats] = useState(false);
    const [loadingReservations, setLoadingReservations] = useState(true);
    const [booking, setBooking] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const selectedSchedule = schedules.find(function (schedule) {
        return schedule._id === selectedScheduleId;
    });

    const seatKey = selectedScheduleId && travelDate
        ? `${selectedScheduleId}/${travelDate}`
        : "";

    if (checkedSeats.seatKey !== seatKey || checkedSeats.seatReload !== seatReload) {
        setCheckedSeats({ seatKey, seatReload });
        setAvailableSeats([]);
        setBookedSeats([]);
        setSelectedSeat(null);
        setLoadingSeats(Boolean(seatKey));

        if (seatKey) {
            setError("");
            setSuccess("");
        }
    }

    function loadMyReservations() {
        setLoadingReservations(true);
        setReservationsReload(function (count) {
            return count + 1;
        });
    }

    function loadAvailableSeats() {
        setSeatReload(function (count) {
            return count + 1;
        });
    }

    useEffect(function () {
        let isCurrent = true;

        apiRequest("/faculty-reservations/my-reservations").then(function (result) {
            if (isCurrent) {
                setReservations(result.reservations || []);
            }
        }).catch(function (requestError) {
            if (isCurrent) {
                setError(
                    requestError.message ||
                    "Unable to load your reservations."
                );
            }
        }).finally(function () {
            if (isCurrent) {
                setLoadingReservations(false);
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
        }).catch(function (requestError) {
            if (isCurrent) {
                setError(
                    requestError.message ||
                    "Unable to check available seats."
                );
            }
        }).finally(function () {
            if (isCurrent) {
                setLoadingSeats(false);
            }
        });

        return function () {
            isCurrent = false;
        };
    }, [seatKey, seatReload]);

    async function handleReservation() {
        if (!selectedScheduleId || !travelDate || selectedSeat === null) {
            setError("Please select a schedule, travel date and seat.");
            return;
        }

        try {
            setBooking(true);
            setError("");
            setSuccess("");

            const result = await apiRequest(
                "/faculty-reservations",
                {
                    method: "POST",
                    body: JSON.stringify({
                        scheduleId: selectedScheduleId,
                        travelDate: travelDate,
                        seatNumber: selectedSeat
                    })
                }
            );

            setSuccess(
                result.message || "Your seat has been reserved successfully."
            );

            setSelectedSeat(null);

            loadAvailableSeats();
            loadMyReservations();
        } catch (requestError) {
            setError(
                requestError.message ||
                "Unable to reserve this seat."
            );

            loadAvailableSeats();
        } finally {
            setBooking(false);
        }
    }

    async function handleCancellation(reservationId) {
        const confirmed = window.confirm(
            "Are you sure you want to cancel this reservation?"
        );

        if (!confirmed) {
            return;
        }

        try {
            setError("");
            setSuccess("");

            const result = await apiRequest(
                `/faculty-reservations/${reservationId}/cancel`,
                {
                    method: "PATCH"
                }
            );

            setSuccess(
                result.message || "Reservation cancelled successfully."
            );

            loadMyReservations();
            loadAvailableSeats();
        } catch (requestError) {
            setError(
                requestError.message ||
                "Unable to cancel this reservation."
            );
        }
    }

    function getScheduleName(schedule) {
        const route = schedule.route || {};
        const bus = schedule.bus || {};

        return `${route.routeNumber || "Route"} - ${
            route.routeName || "Unnamed route"
        } | ${formatScheduleTime(schedule.departureTime)} | ${
            bus.busNumber ? `Bus ${bus.busNumber}` : "Bus not assigned"
        }`;
    }

    function getDirection(direction) {
        if (direction === "to_diu") {
            return "Home to DIU";
        }

        if (direction === "from_diu") {
            return "DIU to Home";
        }

        return "Not specified";
    }

    function formatTravelDate(date) {
        if (!date) {
            return "Not specified";
        }

        return new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString();
    }

    return (
        <section className="dashboard-buses faculty-reservation-section">
            <div className="dashboard-section-heading">
                <div>
                    <h2>Faculty Seat Reservation</h2>

                    <p>
                        Reserve one of the six seats allocated for
                        faculty and administration.
                    </p>
                </div>
            </div>

            {error && (
                <div className="dashboard-error" role="alert">
                    {error}
                </div>
            )}

            {success && (
                <p className="dashboard-message" role="status">
                    {success}
                </p>
            )}

            <div className="dashboard-route-filters">
                <label>
                    Select schedule

                    <select
                        value={selectedScheduleId}
                        onChange={function (event) {
                            setSelectedScheduleId(event.target.value);
                        }}
                    >
                        <option value="">Choose a schedule</option>

                        {schedules
                            .filter(function (schedule) {
                                return (
                                    schedule.isActive !== false &&
                                    schedule.facultyEligible === true
                                );
                            })
                            .map(function (schedule) {
                                return (
                                    <option
                                        key={schedule._id}
                                        value={schedule._id}
                                    >
                                        {getScheduleName(schedule)}
                                    </option>
                                );
                            })}
                    </select>
                </label>

                <label>
                    Travel date

                    <input
                        type="date"
                        min={getBangladeshToday()}
                        value={travelDate}
                        onChange={function (event) {
                            setTravelDate(event.target.value);
                        }}
                    />
                </label>
            </div>

            {selectedSchedule && (
                <div className="dashboard-bus-extra">
                    <p>
                        <strong>Route:</strong>{" "}
                        {selectedSchedule.route?.routeName || "Not specified"}
                    </p>

                    <p>
                        <strong>Direction:</strong>{" "}
                        {getDirection(selectedSchedule.direction)}
                    </p>

                    <p>
                        <strong>Departure:</strong>{" "}
                        {formatScheduleTime(selectedSchedule.departureTime)}
                    </p>

                    <p>
                        <strong>Assigned bus:</strong>{" "}
                        {selectedSchedule.bus?.busNumber
                            ? `Bus ${selectedSchedule.bus.busNumber}`
                            : "Not specified"}
                    </p>
                </div>
            )}

            {selectedScheduleId && travelDate && (
                <div className="faculty-reservation-seats">
                    <h3>Select your seat</h3>

                    <p>
                        Six seats are reserved for faculty and administration.
                    </p>

                    {loadingSeats ? (
                        <p className="dashboard-message">
                            Checking seat availability...
                        </p>
                    ) : (
                        <>
                            <div className="faculty-seat-grid">
                                {[1, 2, 3, 4, 5, 6].map(function (seatNumber) {
                                    const isBooked = bookedSeats.includes(seatNumber);
                                    const isAvailable = availableSeats.includes(seatNumber);
                                    const isSelected = selectedSeat === seatNumber;

                                    return (
                                        <button
                                            key={seatNumber}
                                            type="button"
                                            disabled={!isAvailable || booking}
                                            className={[
                                                "faculty-seat-button",
                                                isBooked ? "booked" : "",
                                                isSelected ? "selected" : "",
                                                isAvailable ? "available" : ""
                                            ].filter(Boolean).join(" ")}
                                            onClick={function () {
                                                setSelectedSeat(
                                                    isSelected ? null : seatNumber
                                                );
                                            }}
                                        >
                                            Seat {seatNumber}
                                            <span>
                                                {isBooked
                                                    ? "Booked"
                                                    : isSelected
                                                        ? "Selected"
                                                        : isAvailable
                                                            ? "Available"
                                                            : "Unavailable"}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="faculty-seat-legend">
                                <span>Available</span>
                                <span>Selected</span>
                                <span>Booked</span>
                            </div>

                            <button
                                type="button"
                                className="dashboard-view-button"
                                disabled={
                                    selectedSeat === null ||
                                    booking ||
                                    loadingSeats
                                }
                                onClick={handleReservation}
                            >
                                {booking
                                    ? "Reserving..."
                                    : selectedSeat === null
                                        ? "Select a seat first"
                                        : `Reserve Seat ${selectedSeat}`}
                            </button>
                        </>
                    )}
                </div>
            )}

            <div className="faculty-reservation-history">
                <div className="dashboard-section-heading">
                    <div>
                        <h3>My Reservations</h3>
                        <p>
                            View your active and cancelled faculty reservations.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={loadMyReservations}
                        disabled={loadingReservations}
                    >
                        {loadingReservations ? "Loading..." : "Refresh"}
                    </button>
                </div>

                {loadingReservations && (
                    <p className="dashboard-message">
                        Loading your reservations...
                    </p>
                )}

                {!loadingReservations && reservations.length === 0 && (
                    <p className="dashboard-message">
                        You have not made any reservations yet.
                    </p>
                )}

                {!loadingReservations && reservations.length > 0 && (
                    <div className="dashboard-bus-grid">
                        {reservations.map(function (reservation) {
                            const schedule = reservation.schedule || {};
                            const route = schedule.route || {};
                            const bus = schedule.bus || {};

                            return (
                                <article
                                    className="dashboard-bus-card"
                                    key={reservation._id}
                                >
                                    <div className="dashboard-bus-card-top">
                                        <div>
                                            <span className="dashboard-bus-label">
                                                SEAT {reservation.seatNumber}
                                            </span>

                                            <h3>
                                                {route.routeName || "Faculty reservation"}
                                            </h3>
                                        </div>

                                        <span
                                            className={
                                                reservation.status === "active"
                                                    ? "dashboard-status available"
                                                    : "dashboard-status full"
                                            }
                                        >
                                            {reservation.status}
                                        </span>
                                    </div>

                                    <div className="dashboard-bus-details">
                                        <p>
                                            <strong>Route number</strong>
                                            <span>
                                                {route.routeNumber || "Not available"}
                                            </span>
                                        </p>

                                        <p>
                                            <strong>Travel date</strong>
                                            <span>
                                                {formatTravelDate(reservation.travelDate)}
                                            </span>
                                        </p>

                                        <p>
                                            <strong>Direction</strong>
                                            <span>
                                                {getDirection(reservation.direction)}
                                            </span>
                                        </p>

                                        <p>
                                            <strong>Departure</strong>
                                            <span>
                                                {formatScheduleTime(
                                                    reservation.departureTime ||
                                                    schedule.departureTime
                                                )}
                                            </span>
                                        </p>

                                        <p>
                                            <strong>Assigned bus</strong>
                                            <span>
                                                {bus.busNumber
                                                    ? `Bus ${bus.busNumber}`
                                                    : "Not available"}
                                            </span>
                                        </p>

                                        <p>
                                            <strong>Reservation status</strong>
                                            <span>{reservation.status}</span>
                                        </p>
                                    </div>

                                    {reservation.status === "active" && (
                                        <button
                                            type="button"
                                            className="dashboard-view-button"
                                            onClick={function () {
                                                handleCancellation(reservation._id);
                                            }}
                                        >
                                            Cancel reservation
                                        </button>
                                    )}

                                    {reservation.status === "cancelled" && (
                                        <p className="dashboard-message">
                                            Cancelled on{" "}
                                            {reservation.cancelledAt
                                                ? new Date(
                                                    reservation.cancelledAt
                                                ).toLocaleString()
                                                : "Not available"}
                                        </p>
                                    )}
                                </article>
                            );
                        })}
                    </div>
                )}
            </div>
        </section>
    );
}

export default FacultyReservationManagement;
