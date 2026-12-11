
import { useCallback, useEffect, useRef, useState } from "react";
import { getStudentBusInformation } from "../../services/bussService.js";
import { apiRequest } from "../../services/api.js";
import GoogleParkingMap from "../../components/bus/GoogleParkingMap.jsx";
import QrScanner from "../../components/bus/QrScanner.jsx";
import "../../styles/dashboard.css";
import "../../styles/qr.css";
import DashboardLayout from "../../components/layout/DashboardLayout.jsx";
import DashboardPhotoBanner from "../../components/layout/DashboardPhotoBanner.jsx";
import { PORTAL_LABELS, STUDENT_NAV, prefersReducedMotion } from "../../components/layout/dashboardNav.js";
import DashboardPageHeader from "../../components/layout/DashboardPageHeader.jsx";
import Button from "../../components/common/Button.jsx";
import Icon from "../../components/common/Icon.jsx";
import StatusBadge from "../../components/common/StatusBadge.jsx";
import DashboardState from "../../components/common/DashboardState.jsx";
import DashboardFeedback from "../../components/common/DashboardFeedback.jsx";
import "../../styles/student-home.css";

function getDhakaClock() {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Dhaka",
        weekday: "long",
        hour: "numeric",
        minute: "numeric",
        hourCycle: "h23"
    }).formatToParts(new Date());
    const read = type => parts.find(part => part.type === type)?.value;
    return {
        weekday: read("weekday"),
        minutes: Number(read("hour")) * 60 + Number(read("minute"))
    };
}

function formatHomeDate() {
    return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Dhaka",
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    }).format(new Date());
}

function getGreeting(minutes) {
    if (minutes < 12 * 60) return "Good morning";
    if (minutes < 17 * 60) return "Good afternoon";
    return "Good evening";
}

function getScheduleMinutes(time) {
    const match = /^(\d{2}):(\d{2})$/.exec(time || "");
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function formatLiveStatus(status) {
    if (status === "on_route") return "On route";
    if (status === "parked") return "Parked";
    if (status === "offline") return "Offline";
    return status || "Unknown";
}

function StudentDashboard({ user, onLogout }) {
    const [buses, setBuses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [destination, setDestination] = useState("");
    const [selectedBus, setSelectedBus] = useState(null);

    const [schedules, setSchedules] = useState([]);
    const [scheduleLoading, setScheduleLoading] = useState(true);
    const [scheduleError, setScheduleError] = useState("");
    const [scheduleDirectionFilter, setScheduleDirectionFilter] = useState("all");
    const [scheduleDayFilter, setScheduleDayFilter] = useState("all");

    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [activeSection, setActiveSection] = useState("home");
    const [scannedToken, setScannedToken] = useState("");
    const [scanMessage, setScanMessage] = useState("");
    const [isVerifying, setIsVerifying] = useState(false);
    const [verifiedBus, setVerifiedBus] = useState(null);

    const origin = "DIU";

    function normalizePoint(point) {
        return String(point || "").trim().toLowerCase();
    }

    function getBusPoints(bus) {
        const pickupPoints = Array.isArray(bus.pickupPoints)
            ? bus.pickupPoints
            : [];

        const routePoints = String(bus.route || "")
            .split(/\s*(?:→|->|\bto\b|\s[-–—]\s|,|\|)\s*/i)
            .filter(Boolean);

        return pickupPoints.concat(routePoints);
    }

    const destinations = buses
        .flatMap(getBusPoints)
        .map(function (point) {
            return String(point || "").trim();
        })
        .filter(function (point) {
            return point && normalizePoint(point) !== "diu";
        })
        .reduce(function (uniquePoints, point) {
            const alreadyExists = uniquePoints.some(function (existingPoint) {
                return normalizePoint(existingPoint) === normalizePoint(point);
            });

            if (!alreadyExists) {
                uniquePoints.push(point);
            }

            return uniquePoints;
        }, [])
        .sort(function (first, second) {
            return first.localeCompare(second);
        });

    async function loadBuses(showLoading) {
        try {
            if (showLoading) {
                setLoading(true);
            }

            setError("");

            const result = await getStudentBusInformation();

            setBuses(result);

            setSelectedBus(function (currentBus) {
                if (!currentBus) {
                    return null;
                }

                return result.find(function (bus) {
                    return bus._id === currentBus._id;
                }) || null;
            });

            setVerifiedBus(function (currentBus) {
                if (!currentBus) {
                    return null;
                }

                return result.find(function (bus) {
                    return bus._id === currentBus._id;
                }) || currentBus;
            });
        } catch (requestError) {
            setError(
                requestError.message || "Unable to load bus information."
            );
        } finally {
            if (showLoading) {
                setLoading(false);
            }
        }
    }

    async function loadSchedules() {
        try {
            setScheduleLoading(true);
            setScheduleError("");

            const result = await apiRequest("/schedules");

            setSchedules(result.schedules || []);
        } catch (requestError) {
            setScheduleError(
                requestError.message || "Unable to load transport schedules."
            );
        } finally {
            setScheduleLoading(false);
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
    }, []);

    function matchesDestination(bus) {
        if (!destination) {
            return true;
        }

        const selectedDestination = normalizePoint(destination);

        return getBusPoints(bus).some(function (point) {
            const normalizedPoint = normalizePoint(point);

            return (
                normalizedPoint === selectedDestination ||
                normalizedPoint.includes(selectedDestination)
            );
        });
    }

    const routeBuses = buses.filter(matchesDestination);

    const filteredBuses = routeBuses.filter(function (bus) {
        const text = search.trim().toLowerCase();

        return (
            String(bus.busNumber || "").toLowerCase().includes(text) ||
            String(bus.busName || "").toLowerCase().includes(text) ||
            String(bus.route || "").toLowerCase().includes(text) ||
            String(bus.currentLocation || "").toLowerCase().includes(text) ||
            getBusPoints(bus).some(function (point) {
                return String(point).toLowerCase().includes(text);
            })
        );
    });

    const filteredSchedules = schedules.filter(function (schedule) {
        const matchesDirection =
            scheduleDirectionFilter === "all" ||
            schedule.direction === scheduleDirectionFilter;

        const matchesDay =
            scheduleDayFilter === "all" ||
            schedule.dayType === scheduleDayFilter;

        return (
            schedule.isActive !== false &&
            matchesDirection &&
            matchesDay
        );
    });

    useEffect(function () {
        if (!selectedBus) {
            return;
        }

        const stillVisible = filteredBuses.some(function (bus) {
            return bus._id === selectedBus._id;
        });

        if (!stillVisible) {
            setSelectedBus(null);
        }
    }, [destination, search, buses]);

    function getStudentCapacity(bus) {
        const total = Number(bus.totalSeats || 0);
        const reserved = Number(bus.reservedSeats ?? 6);

        return Math.max(0, total - reserved);
    }

    function getAvailableSeats(bus) {
        return Math.max(
            0,
            getStudentCapacity(bus) -
                Number(bus.studentOccupancy || 0)
        );
    }

    function getOccupancyPercentage(bus) {
        const capacity = getStudentCapacity(bus);

        if (capacity === 0) {
            return 0;
        }

        return Math.min(
            100,
            Math.round(
                (Number(bus.studentOccupancy || 0) / capacity) * 100
            )
        );
    }

    async function refreshBuses() {
        await loadBuses(true);
    }

    async function refreshSchedules() {
        await loadSchedules();
    }

    function clearFilters() {
        setDestination("");
        setSearch("");
        setSelectedBus(null);
    }

    function selectBus(bus) {
        setSelectedBus(bus);
    }

    function getGpsStatus(bus) {
        return bus.mapLocation?.status || "Unknown";
    }

    function getGpsDirection(bus) {
        const direction = bus.mapLocation?.direction;

        if (direction === "to_diu") {
            return "Going to DIU";
        }

        if (direction === "from_diu") {
            return "Leaving DIU";
        }

        return "Not specified";
    }

    function getGpsCoordinates(bus) {
        const location = bus.mapLocation;

        if (
            location?.latitude == null ||
            location?.longitude == null
        ) {
            return "Not available";
        }

        return `${location.latitude}, ${location.longitude}`;
    }

    function getLastGpsUpdate(bus) {
        const updatedAt = bus.mapLocation?.updatedAt;

        if (!updatedAt) {
            return "Not available";
        }

        return new Date(updatedAt).toLocaleString();
    }

    function formatScheduleTime(time) {
        if (!time) {
            return "Not specified";
        }

        const parts = time.split(":");

        if (parts.length !== 2) {
            return time;
        }

        const hours = Number(parts[0]);
        const minutes = parts[1];

        if (!Number.isInteger(hours) || hours < 0 || hours > 23) {
            return time;
        }

        const period = hours >= 12 ? "PM" : "AM";
        const formattedHour = hours % 12 || 12;

        return `${formattedHour}:${minutes} ${period}`;
    }

    function getScheduleDirection(direction) {
        if (direction === "to_diu") {
            return "Home to DIU";
        }

        if (direction === "from_diu") {
            return "DIU to Home";
        }

        return "Not specified";
    }

    const handleQrScan = useCallback(async function (decodedText) {
        const token = decodedText.trim();

        setScannedToken(token);
        setIsScannerOpen(false);
        setVerifiedBus(null);
        setIsVerifying(true);
        setScanMessage("Verifying bus QR code...");

        try {
            const result = await apiRequest(
                "/buses/student/verify-qr",
                {
                    method: "POST",
                    body: JSON.stringify({
                        token: token
                    })
                }
            );

            setVerifiedBus(result.bus);

            setBuses(function (previousBuses) {
                return previousBuses.map(function (bus) {
                    if (bus._id === result.bus._id) {
                        return {
                            ...bus,
                            ...result.bus
                        };
                    }

                    return bus;
                });
            });

            setSelectedBus(function (previousBus) {
                if (previousBus?._id === result.bus._id) {
                    return {
                        ...previousBus,
                        ...result.bus
                    };
                }

                return previousBus;
            });

            setScanMessage(
                result.message || "Bus QR code verified successfully."
            );
        } catch (requestError) {
            setVerifiedBus(null);
            setScanMessage(
                requestError.message || "Unable to verify bus QR code."
            );
        } finally {
            setIsVerifying(false);
        }
    }, []);

    function openQrScanner() {
        setScannedToken("");
        setScanMessage("");
        setVerifiedBus(null);
        setIsVerifying(false);
        setIsScannerOpen(true);
    }

    function closeQrScanner() {
        setIsScannerOpen(false);
    }

    // Sidebar navigation. The scanner lives in Home, so leaving Home closes it
    // (unmounting QrScanner stops the camera through its own cleanup).
    function navigateTo(section) {
        if (section !== "home") {
            closeQrScanner();
        }

        setActiveSection(section);
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }

    const scanAreaRef = useRef(null);

    useEffect(function () {
        if (isScannerOpen && scanAreaRef.current) {
            scanAreaRef.current.scrollIntoView({
                behavior: prefersReducedMotion() ? "auto" : "smooth",
                block: "start"
            });
        }
    }, [isScannerOpen]);

    const clock = getDhakaClock();
    const todayDayType = clock.weekday === "Friday" ? "friday" : "regular";
    const firstName = user?.name?.split(" ")[0] || "Student";
    const upcomingSchedules = schedules
        .filter(function (schedule) {
            const minutes = getScheduleMinutes(schedule.departureTime);
            return (
                schedule.isActive !== false &&
                schedule.dayType === todayDayType &&
                minutes !== null &&
                minutes >= clock.minutes
            );
        })
        .sort(function (first, second) {
            return getScheduleMinutes(first.departureTime) - getScheduleMinutes(second.departureTime);
        });
    const nextSchedule = upcomingSchedules[0];
    const liveBuses = buses.filter(function (bus) {
        return bus.mapLocation?.isLocationSharing === true;
    });
    const openStudentSeats = buses.reduce(function (total, bus) {
        return total + getAvailableSeats(bus);
    }, 0);

    function findScheduleBus(schedule) {
        const busId = schedule.bus?._id || schedule.bus;
        return buses.find(function (bus) {
            return String(bus._id) === String(busId);
        });
    }

    function trackBus(bus) {
        selectBus(bus);
        navigateTo("buses");
    }

    return (
        <DashboardLayout
            user={user}
            onLogout={onLogout}
            portalLabel={PORTAL_LABELS.student}
            navGroups={STUDENT_NAV}
            activeNavId={activeSection}
            onNavigate={navigateTo}
        >
        <div className="dashboard-page">
            <div hidden={activeSection !== "home"}>
                <div className="stu-home">
                    <DashboardPhotoBanner
                        eyebrow="Student Dashboard"
                        title={`${getGreeting(clock.minutes)}, ${firstName}!`}
                        description="Your DIU transport in one place: upcoming departures, live buses and quick QR boarding."
                        meta={
                            <>
                                <span className="txd-chip">
                                    <Icon name="calendar" size={14} />
                                    {formatHomeDate()}
                                </span>
                                {user?.studentId && (
                                    <span className="txd-chip">
                                        <Icon name="idCard" size={14} />
                                        ID {user.studentId}
                                    </span>
                                )}
                            </>
                        }
                        actions={
                            <>
                                <Button variant="primary" icon="qr" onClick={openQrScanner}>
                                    Scan Bus QR Code
                                </Button>
                                <Button variant="inverse" icon="bus" onClick={() => navigateTo("buses")}>
                                    Find a Bus
                                </Button>
                            </>
                        }
                    />
                    <div ref={scanAreaRef} className="stu-scan-anchor" />
                </div>

                {isScannerOpen && (
                    <QrScanner
                        onScan={handleQrScan}
                        onClose={closeQrScanner}
                    />
                )}

                {scanMessage && (
                    <section className="dashboard-buses qr-verification-section">

                        {verifiedBus && !isVerifying && (
                            <div className="qr-success-animation" role="status">
                                <div className="qr-success-circle">
                                    <svg
                                        className="qr-success-check"
                                        viewBox="0 0 52 52"
                                        aria-hidden="true"
                                    >
                                        <path
                                            d="M14 27 L22 35 L39 17"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="5"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        />
                                    </svg>
                                </div>

                                <h2>Verification Successful!</h2>

                                <p>
                                    Bus QR verified and student transport
                                    eligibility confirmed. Your boarding has
                                    been recorded.
                                </p>
                            </div>
                        )}

                        {!verifiedBus && !isVerifying && (
                            <div className="qr-error-animation" role="alert">
                                <div className="qr-error-circle">
                                    <svg
                                        className="qr-error-cross"
                                        viewBox="0 0 52 52"
                                        aria-hidden="true"
                                    >
                                        <path
                                            d="M16 16 L36 36 M36 16 L16 36"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="5"
                                            strokeLinecap="round"
                                        />
                                    </svg>
                                </div>

                                <h2>Verification Failed!</h2>

                                <p>{scanMessage}</p>
                            </div>
                        )}

                        <div className="dashboard-section-heading">
                            <div>
                                <h2>Bus QR Verification</h2>
                                <p>{scanMessage}</p>
                            </div>
                        </div>

                        {isVerifying && (
                            <p className="dashboard-message">
                                Please wait while we verify the QR code...
                            </p>
                        )}

                        {verifiedBus && (
                            <div className="dashboard-bus-extra">
                                <p>
                                    <strong>Bus number:</strong>{" "}
                                    {verifiedBus.busNumber}
                                </p>

                                <p>
                                    <strong>Bus name:</strong>{" "}
                                    {verifiedBus.busName || "Not specified"}
                                </p>

                                <p>
                                    <strong>Destination:</strong>{" "}
                                    {verifiedBus.destination?.name ||
                                        "Not specified"}
                                </p>

                                <p>
                                    <strong>Verification status:</strong>{" "}
                                    Verified
                                </p>

                                {verifiedBus.studentOccupancy !== undefined && (
                                    <>
                                        <p>
                                            <strong>Current student occupancy:</strong>{" "}
                                            {verifiedBus.studentOccupancy}
                                        </p>

                                        <p>
                                            <strong>Available student seats:</strong>{" "}
                                            {Math.max(
                                                0,
                                                verifiedBus.totalSeats -
                                                verifiedBus.reservedSeats -
                                                verifiedBus.studentOccupancy
                                            )}
                                        </p>
                                    </>
                                )}
                            </div>
                        )}
                    </section>
                )}
            </div>

            <div hidden={activeSection !== "schedules"}>
                <DashboardPageHeader
                    eyebrow="Student Dashboard"
                    title="Transport Schedules"
                    description="Departure times and the buses assigned to each route."
                />
                <section className="dashboard-buses">
                    <div className="dashboard-section-heading">
                        <div>
                            <h2>Available Transport Schedules</h2>
                            <p>
                                View departure times and the buses assigned to
                                each route.
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={refreshSchedules}
                            disabled={scheduleLoading}
                        >
                            {scheduleLoading ? "Loading..." : "Refresh schedules"}
                        </button>
                    </div>

                    <div className="dashboard-route-filters">
                        <label>
                            Direction
                            <select
                                value={scheduleDirectionFilter}
                                onChange={function (event) {
                                    setScheduleDirectionFilter(event.target.value);
                                }}
                            >
                                <option value="all">All directions</option>
                                <option value="to_diu">Home to DIU</option>
                                <option value="from_diu">DIU to Home</option>
                            </select>
                        </label>

                        <label>
                            Day
                            <select
                                value={scheduleDayFilter}
                                onChange={function (event) {
                                    setScheduleDayFilter(event.target.value);
                                }}
                            >
                                <option value="all">All days</option>
                                <option value="regular">Regular days</option>
                                <option value="friday">Friday</option>
                            </select>
                        </label>
                    </div>

                    {scheduleLoading && (
                        <p className="dashboard-message">
                            Loading transport schedules...
                        </p>
                    )}

                    {!scheduleLoading && scheduleError && (
                        <div className="dashboard-error" role="alert">
                            <p>{scheduleError}</p>
                            <button
                                type="button"
                                onClick={refreshSchedules}
                            >
                                Try again
                            </button>
                        </div>
                    )}

                    {!scheduleLoading &&
                        !scheduleError &&
                        filteredSchedules.length === 0 && (
                            <p className="dashboard-message">
                                No schedules are available for the selected
                                filters.
                            </p>
                        )}

                    {!scheduleLoading &&
                        !scheduleError &&
                        filteredSchedules.length > 0 && (
                            <div className="dashboard-bus-grid">
                                {filteredSchedules.map(function (schedule) {
                                    const route = schedule.route || {};
                                    const bus = schedule.bus || {};
                                    const routeDetails = Array.isArray(
                                        route.routeDetails
                                    )
                                        ? route.routeDetails
                                        : [];

                                    return (
                                        <article
                                            className="dashboard-bus-card"
                                            key={schedule._id}
                                        >
                                            <div className="dashboard-bus-card-top">
                                                <div>
                                                    <span className="dashboard-bus-label">
                                                        {route.routeNumber || "ROUTE"}
                                                    </span>
                                                    <h3>
                                                        {route.routeName ||
                                                            "Unnamed route"}
                                                    </h3>
                                                </div>

                                                <span className="dashboard-status available">
                                                    Active
                                                </span>
                                            </div>

                                            <div className="dashboard-bus-details">
                                                <p>
                                                    <strong>Direction</strong>
                                                    <span>
                                                        {getScheduleDirection(
                                                            schedule.direction
                                                        )}
                                                    </span>
                                                </p>

                                                <p>
                                                    <strong>Departure</strong>
                                                    <span>
                                                        {formatScheduleTime(
                                                            schedule.departureTime
                                                        )}
                                                    </span>
                                                </p>

                                                <p>
                                                    <strong>Day</strong>
                                                    <span>
                                                        {schedule.dayType === "friday"
                                                            ? "Friday"
                                                            : "Regular days"}
                                                    </span>
                                                </p>

                                                <p>
                                                    <strong>Assigned bus</strong>
                                                    <span>
                                                        {bus.busNumber
                                                            ? `Bus ${bus.busNumber}`
                                                            : "Not specified"}
                                                    </span>
                                                </p>

                                                <p>
                                                    <strong>Bus name</strong>
                                                    <span>
                                                        {bus.busName ||
                                                            "Not specified"}
                                                    </span>
                                                </p>
                                            </div>

                                            <div className="dashboard-bus-extra">
                                                <p>
                                                    <strong>Route details:</strong>
                                                </p>

                                                {routeDetails.length > 0 ? (
                                                    <ol>
                                                        {routeDetails.map(
                                                            function (point, index) {
                                                                return (
                                                                    <li key={`${schedule._id}-${index}`}>
                                                                        {point}
                                                                    </li>
                                                                );
                                                            }
                                                        )}
                                                    </ol>
                                                ) : (
                                                    <p>
                                                        Route details not available.
                                                    </p>
                                                )}
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        )}
                </section>
            </div>

            <div hidden={activeSection !== "home"}>
                <div className="stu-home">
                    <section className="stu-glance" aria-label="Transport at a glance">
                        <article className="stu-glance-card stu-glance-card--feature">
                            <span className="stu-glance-icon"><Icon name="calendar" size={20} /></span>
                            <span className="stu-glance-label">Next departure today</span>
                            <strong className="stu-glance-value">
                                {scheduleLoading
                                    ? "Loading..."
                                    : nextSchedule
                                        ? formatScheduleTime(nextSchedule.departureTime)
                                        : "None left"}
                            </strong>
                            <span className="stu-glance-note">
                                {nextSchedule
                                    ? `${nextSchedule.route?.routeNumber || "Route"} · ${getScheduleDirection(nextSchedule.direction)}`
                                    : "Check the full timetable"}
                            </span>
                        </article>
                        <article className="stu-glance-card">
                            <span className="stu-glance-icon"><Icon name="bus" size={20} /></span>
                            <span className="stu-glance-label">Buses in service</span>
                            <strong className="stu-glance-value">{loading ? "…" : buses.length}</strong>
                            <span className="stu-glance-note">Active DIU buses</span>
                        </article>
                        <article className="stu-glance-card">
                            <span className="stu-glance-icon"><Icon name="gps" size={20} /></span>
                            <span className="stu-glance-label">Sharing live location</span>
                            <strong className="stu-glance-value">{loading ? "…" : liveBuses.length}</strong>
                            <span className="stu-glance-note">Buses visible on the map</span>
                        </article>
                        <article className="stu-glance-card">
                            <span className="stu-glance-icon"><Icon name="seat" size={20} /></span>
                            <span className="stu-glance-label">Student seats open</span>
                            <strong className="stu-glance-value">{loading ? "…" : openStudentSeats}</strong>
                            <span className="stu-glance-note">Across all active buses</span>
                        </article>
                    </section>

                    {error && (
                        <DashboardFeedback tone="error">{error}</DashboardFeedback>
                    )}

                    <div className="stu-home-grid">
                        <div className="stu-home-main">
                            <section className="stu-panel" aria-labelledby="stu-upcoming-title">
                                <div className="stu-panel-head">
                                    <div>
                                        <h2 id="stu-upcoming-title">Upcoming departures today</h2>
                                        <p>{clock.weekday} · {todayDayType === "friday" ? "Friday" : "Regular day"} timetable</p>
                                    </div>
                                    <Button variant="ghost" size="sm" icon="arrowRight" iconPosition="end" onClick={() => navigateTo("schedules")}>
                                        All schedules
                                    </Button>
                                </div>

                                {scheduleLoading && (
                                    <DashboardState variant="loading" compact title="Loading schedules..." />
                                )}
                                {!scheduleLoading && scheduleError && (
                                    <DashboardState variant="error" compact title="Schedules unavailable" message={scheduleError} />
                                )}
                                {!scheduleLoading && !scheduleError && upcomingSchedules.length === 0 && (
                                    <DashboardState
                                        variant="empty"
                                        compact
                                        title="No more departures today"
                                        message="See the full timetable for other days and directions."
                                        action={
                                            <Button variant="secondary" icon="calendar" onClick={() => navigateTo("schedules")}>
                                                View Transport Schedules
                                            </Button>
                                        }
                                    />
                                )}
                                {!scheduleLoading && !scheduleError && upcomingSchedules.length > 0 && (
                                    <ol className="stu-departures">
                                        {upcomingSchedules.slice(0, 4).map(function (schedule) {
                                            const bus = findScheduleBus(schedule);
                                            const busNumber = bus?.busNumber || schedule.bus?.busNumber;
                                            return (
                                                <li key={schedule._id} className="stu-departure">
                                                    <div className="stu-departure-time">
                                                        <strong>{formatScheduleTime(schedule.departureTime)}</strong>
                                                        <span>{getScheduleDirection(schedule.direction)}</span>
                                                    </div>
                                                    <div className="stu-departure-route">
                                                        <strong>
                                                            {schedule.route?.routeNumber || "Route"} — {schedule.route?.routeName || "Unnamed route"}
                                                        </strong>
                                                        <span>
                                                            <Icon name="bus" size={14} />
                                                            {busNumber ? `Bus ${busNumber}` : "Bus not assigned"}
                                                            {schedule.bus?.busName ? ` · ${schedule.bus.busName}` : ""}
                                                        </span>
                                                    </div>
                                                    {bus && (
                                                        <span className={`stu-seats${getAvailableSeats(bus) === 0 ? " is-full" : ""}`}>
                                                            {getAvailableSeats(bus) === 0
                                                                ? "Bus full now"
                                                                : `${getAvailableSeats(bus)} seats open now`}
                                                        </span>
                                                    )}
                                                </li>
                                            );
                                        })}
                                    </ol>
                                )}
                            </section>

                            <section className="stu-panel" aria-labelledby="stu-live-title">
                                <div className="stu-panel-head">
                                    <div>
                                        <h2 id="stu-live-title">Live buses</h2>
                                        <p>Buses currently sharing their GPS location</p>
                                    </div>
                                    <Button variant="ghost" size="sm" icon="arrowRight" iconPosition="end" onClick={() => navigateTo("buses")}>
                                        Open live map
                                    </Button>
                                </div>

                                {loading && (
                                    <DashboardState variant="loading" compact title="Loading bus information..." />
                                )}
                                {!loading && !error && liveBuses.length === 0 && (
                                    <DashboardState
                                        variant="empty"
                                        compact
                                        title="No buses are sharing their location"
                                        message="Live positions appear here as soon as a driver starts GPS sharing."
                                    />
                                )}
                                {!loading && liveBuses.length > 0 && (
                                    <ul className="stu-live-list">
                                        {liveBuses.slice(0, 4).map(function (bus) {
                                            const occupancy = getOccupancyPercentage(bus);
                                            return (
                                                <li key={bus._id} className="stu-live">
                                                    <div className="stu-live-head">
                                                        <span className="stu-live-dot" aria-hidden="true" />
                                                        <div className="stu-live-name">
                                                            <strong>{bus.busNumber}</strong>
                                                            <span>{bus.busName || "DIU Transport Bus"}</span>
                                                        </div>
                                                        <StatusBadge tone={getGpsStatus(bus) === "on_route" ? "success" : "neutral"}>
                                                            {formatLiveStatus(getGpsStatus(bus))}
                                                        </StatusBadge>
                                                    </div>
                                                    <p className="stu-live-meta">
                                                        {getGpsDirection(bus)} · Updated {getLastGpsUpdate(bus)}
                                                    </p>
                                                    <div className="stu-live-seats">
                                                        <div
                                                            className="stu-meter"
                                                            role="img"
                                                            aria-label={`${occupancy}% of student seats taken`}
                                                        >
                                                            <span style={{ width: `${occupancy}%` }} />
                                                        </div>
                                                        <span>{getAvailableSeats(bus)} of {getStudentCapacity(bus)} seats open</span>
                                                    </div>
                                                    <Button
                                                        variant="secondary"
                                                        size="sm"
                                                        icon="pin"
                                                        onClick={() => trackBus(bus)}
                                                        aria-label={`Track bus ${bus.busNumber} on the live map`}
                                                    >
                                                        Track on map
                                                    </Button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </section>
                        </div>

                        <aside className="stu-home-side" aria-label="Quick actions and boarding help">
                            <section className="stu-panel" aria-labelledby="stu-actions-title">
                                <h2 id="stu-actions-title" className="stu-panel-title">Quick actions</h2>
                                <div className="stu-actions">
                                    <button type="button" className="stu-action stu-action--primary" onClick={openQrScanner}>
                                        <span className="stu-action-icon"><Icon name="qr" size={22} /></span>
                                        <span className="stu-action-text">
                                            <strong>Scan Bus QR Code</strong>
                                            <span>Verify and record your boarding</span>
                                        </span>
                                        <Icon name="arrowRight" size={18} />
                                    </button>
                                    <button type="button" className="stu-action" onClick={() => navigateTo("buses")}>
                                        <span className="stu-action-icon"><Icon name="bus" size={22} /></span>
                                        <span className="stu-action-text">
                                            <strong>Find a Bus</strong>
                                            <span>Search by destination and track it live</span>
                                        </span>
                                        <Icon name="arrowRight" size={18} />
                                    </button>
                                    <button type="button" className="stu-action" onClick={() => navigateTo("schedules")}>
                                        <span className="stu-action-icon"><Icon name="calendar" size={22} /></span>
                                        <span className="stu-action-text">
                                            <strong>View Transport Schedules</strong>
                                            <span>Departure times and assigned buses</span>
                                        </span>
                                        <Icon name="arrowRight" size={18} />
                                    </button>
                                </div>
                            </section>

                            <section className="stu-panel" aria-labelledby="stu-boarding-title">
                                <h2 id="stu-boarding-title" className="stu-panel-title">How boarding works</h2>
                                <ol className="stu-steps">
                                    <li>
                                        <strong>Find your bus</strong>
                                        <span>Choose your destination to see matching buses and seats.</span>
                                    </li>
                                    <li>
                                        <strong>Scan the bus QR code</strong>
                                        <span>Use the QR code displayed on the bus when you board.</span>
                                    </li>
                                    <li>
                                        <strong>Get verified</strong>
                                        <span>Your transport eligibility is checked and your boarding is recorded.</span>
                                    </li>
                                </ol>
                            </section>
                        </aside>
                    </div>
                </div>
            </div>

            <div hidden={activeSection !== "buses"}>
                <DashboardPageHeader
                    eyebrow="Student Dashboard"
                    title="Find Your Bus"
                    description="Choose your destination, track buses on the map and check available seats."
                />
                <section className="dashboard-buses">
                    <div className="dashboard-section-heading">
                        <div>
                            <h2>Find Your Bus</h2>
                            <p>Choose your starting point and destination.</p>
                        </div>

                        <button type="button" onClick={clearFilters}>
                            Clear filters
                        </button>
                    </div>

                    <div className="dashboard-route-filters">
                        <label>
                            From
                            <select value={origin} disabled>
                                <option value="DIU">DIU</option>
                            </select>
                        </label>

                        <label>
                            To
                            <select
                                value={destination}
                                onChange={function (event) {
                                    setDestination(event.target.value);
                                    setSelectedBus(null);
                                }}
                            >
                                <option value="">Select destination</option>

                                {destinations.map(function (location) {
                                    return (
                                        <option key={location} value={location}>
                                            {location}
                                        </option>
                                    );
                                })}
                            </select>
                        </label>
                    </div>

                    {destination && (
                        <p className="dashboard-message">
                            {filteredBuses.length} matching bus
                            {filteredBuses.length === 1 ? "" : "es"} from{" "}
                            {origin} to {destination}.
                        </p>
                    )}
                </section>

                {loading && (
                    <p className="dashboard-message">
                        Loading bus information...
                    </p>
                )}

                {!loading && error && (
                    <div className="dashboard-error" role="alert">
                        <p>{error}</p>
                        <button type="button" onClick={refreshBuses}>
                            Try again
                        </button>
                    </div>
                )}

                {!loading && !error && filteredBuses.length > 0 && (
                    <section className="dashboard-map-section">
                        <GoogleParkingMap
                            buses={filteredBuses}
                            selectedBusId={selectedBus?._id}
                            onSelectBus={selectBus}
                        />
                    </section>
                )}

                {!loading && !error && destination &&
                    filteredBuses.length === 0 && (
                        <p className="dashboard-message">
                            No buses were found for {destination}. Check the
                            routes and pickup points saved in the database.
                        </p>
                    )}

                {selectedBus && (
                    <section className="dashboard-buses">
                        <div className="dashboard-section-heading">
                            <div>
                                <h2>Selected Bus: {selectedBus.busNumber}</h2>
                                <p>
                                    {selectedBus.busName || "DIU Bus"} —{" "}
                                    {selectedBus.route || "Route not specified"}
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={function () {
                                    setSelectedBus(null);
                                }}
                            >
                                Close
                            </button>
                        </div>

                        <div className="dashboard-bus-extra">
                            <p>
                                <strong>Current location:</strong>{" "}
                                {selectedBus.currentLocation ||
                                    "Location not updated"}
                            </p>

                            <p>
                                <strong>GPS status:</strong>{" "}
                                {getGpsStatus(selectedBus)}
                            </p>

                            <p>
                                <strong>Location sharing:</strong>{" "}
                                {selectedBus.mapLocation?.isLocationSharing
                                    ? "Active"
                                    : "Inactive"}
                            </p>

                            <p>
                                <strong>Direction:</strong>{" "}
                                {getGpsDirection(selectedBus)}
                            </p>

                            <p>
                                <strong>GPS coordinates:</strong>{" "}
                                {getGpsCoordinates(selectedBus)}
                            </p>

                            <p>
                                <strong>Last GPS update:</strong>{" "}
                                {getLastGpsUpdate(selectedBus)}
                            </p>

                            <p>
                                <strong>Departure:</strong>{" "}
                                {selectedBus.departureTime || "Not specified"}
                            </p>

                            <p>
                                <strong>Student occupancy:</strong>{" "}
                                {Number(selectedBus.studentOccupancy || 0)} /{" "}
                                {getStudentCapacity(selectedBus)}
                            </p>

                            <p>
                                <strong>Available student seats:</strong>{" "}
                                {getAvailableSeats(selectedBus)}
                            </p>
                        </div>
                    </section>
                )}

                <section className="dashboard-buses">
                    <div className="dashboard-section-heading">
                        <div>
                            <h2>Available Buses</h2>
                            <p>
                                {destination
                                    ? "Buses matching your selected destination."
                                    : "Select a destination to find matching buses."}
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={refreshBuses}
                            disabled={loading}
                        >
                            {loading ? "Loading..." : "Refresh"}
                        </button>
                    </div>

                    <input
                        className="dashboard-search"
                        type="search"
                        placeholder="Search buses..."
                        value={search}
                        onChange={function (event) {
                            setSearch(event.target.value);
                        }}
                    />

                    {!loading && !error && filteredBuses.length === 0 && (
                        <p className="dashboard-message">
                            {buses.length === 0
                                ? "No active buses are available yet."
                                : destination
                                    ? "No buses match this destination and search."
                                    : "No buses match your search."}
                        </p>
                    )}

                    {!loading && !error && filteredBuses.length > 0 && (
                        <div className="dashboard-bus-grid">
                            {filteredBuses.map(function (bus) {
                                const capacity = getStudentCapacity(bus);
                                const available = getAvailableSeats(bus);
                                const occupancy = Number(
                                    bus.studentOccupancy || 0
                                );
                                const percentage = getOccupancyPercentage(bus);
                                const isSelected = selectedBus?._id === bus._id;

                                return (
                                    <article
                                        className="dashboard-bus-card"
                                        key={bus._id}
                                    >
                                        <div className="dashboard-bus-card-top">
                                            <div>
                                                <span className="dashboard-bus-label">
                                                    BUS {bus.busNumber}
                                                </span>
                                                <h3>{bus.busName || "DIU Bus"}</h3>
                                            </div>

                                            <span
                                                className={
                                                    available > 0
                                                        ? "dashboard-status available"
                                                        : "dashboard-status full"
                                                }
                                            >
                                                {available > 0
                                                    ? "Available"
                                                    : "Full"}
                                            </span>
                                        </div>

                                        <div className="dashboard-bus-details">
                                            <p>
                                                <strong>Route</strong>
                                                <span>
                                                    {bus.route || "Not specified"}
                                                </span>
                                            </p>

                                            <p>
                                                <strong>Departure</strong>
                                                <span>
                                                    {bus.departureTime ||
                                                        "Not specified"}
                                                </span>
                                            </p>

                                            <p>
                                                <strong>Current location</strong>
                                                <span>
                                                    {bus.currentLocation ||
                                                        "Location not updated"}
                                                </span>
                                            </p>

                                            <p>
                                                <strong>Pickup points</strong>
                                                <span>
                                                    {getBusPoints(bus).join(", ") ||
                                                        "Not specified"}
                                                </span>
                                            </p>
                                        </div>

                                        <div className="dashboard-seat-section">
                                            <div className="dashboard-seat-heading">
                                                <strong>Student occupancy</strong>
                                                <span>
                                                    {occupancy} / {capacity}
                                                </span>
                                            </div>

                                            <div
                                                className="dashboard-seat-track"
                                                role="progressbar"
                                                aria-label="Student seat occupancy"
                                                aria-valuemin={0}
                                                aria-valuemax={capacity}
                                                aria-valuenow={Math.min(
                                                    occupancy,
                                                    capacity
                                                )}
                                            >
                                                <div
                                                    className="dashboard-seat-fill"
                                                    style={{
                                                        width: `${percentage}%`
                                                    }}
                                                />
                                            </div>

                                            <p>
                                                {available} student seat
                                                {available === 1 ? "" : "s"} available
                                            </p>
                                        </div>

                                        <button
                                            className="dashboard-view-button"
                                            type="button"
                                            onClick={function () {
                                                setSelectedBus(
                                                    isSelected ? null : bus
                                                );
                                            }}
                                        >
                                            {isSelected
                                                ? "Hide details"
                                                : "View details"}
                                        </button>

                                        {isSelected && (
                                            <div className="dashboard-bus-extra">
                                                <p>
                                                    <strong>Total seats:</strong>{" "}
                                                    {bus.totalSeats ?? "Not specified"}
                                                </p>

                                                <p>
                                                    <strong>
                                                        Reserved faculty/admin seats:
                                                    </strong>{" "}
                                                    {bus.reservedSeats ?? 6}
                                                </p>

                                                <p>
                                                    <strong>Student capacity:</strong>{" "}
                                                    {capacity}
                                                </p>
                                            </div>
                                        )}
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </section>
            </div>
        </div>
        </DashboardLayout>
    );
}

export default StudentDashboard;
