
import { useCallback, useEffect, useRef, useState } from "react";
import { getStudentBusInformation, getStudentTodayTrips } from "../../services/bussService.js";
import { apiRequest } from "../../services/api.js";
import { expireLiveLocations } from "../../utils/liveLocation.js";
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

function formatLiveStatus(status) {
    if (status === "on_route") return "On route";
    if (status === "parked") return "Parked";
    if (status === "offline") return "Offline";
    return status || "Unknown";
}

const QR_VERIFY_TIMEOUT_MS = 20000;
const LIVE_TRIP_STATUSES = ["boarding", "in_progress"];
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

function getValidLiveLocation(trip) {
    const location = trip?.liveLocation;

    if (!location || !LIVE_TRIP_STATUSES.includes(trip.status)) {
        return null;
    }

    const latitude = Number(location.latitude);
    const longitude = Number(location.longitude);

    if (
        location.latitude === null ||
        location.longitude === null ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
    ) {
        return null;
    }

    return location;
}

function StudentDashboard({ user, onLogout }) {
    const [buses, setBuses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [destination, setDestination] = useState("");
    const [selectedBus, setSelectedBus] = useState(null);
    const [checkedFilters, setCheckedFilters] = useState({ destination, search, buses });

    const [tripData, setTripData] = useState({ trips: [], requestedAt: 0 });
    const [locationClock, setLocationClock] = useState(0);
    const todayTrips = expireLiveLocations(
        tripData.trips,
        locationClock - tripData.requestedAt
    );
    const [tripsLoading, setTripsLoading] = useState(true);
    const [tripsError, setTripsError] = useState("");
    const busesRequestRef = useRef({ inFlight: false, mounted: false });
    const tripsRequestRef = useRef({ id: 0, inFlight: false, mounted: false });

    const [scheduleDirectionFilter, setScheduleDirectionFilter] = useState("all");

    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [activeSection, setActiveSection] = useState("home");
    const [scanMessage, setScanMessage] = useState("");
    const [isVerifying, setIsVerifying] = useState(false);
    const [verifiedBus, setVerifiedBus] = useState(null);
    const verifyingRef = useRef(false);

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

    function requestBuses() {
        const tracker = busesRequestRef.current;

        if (tracker.inFlight) {
            return Promise.resolve();
        }

        tracker.inFlight = true;

        return getStudentBusInformation().then(function (result) {
            if (!tracker.mounted) {
                return;
            }

            setBuses(result);
            setError("");

            setSelectedBus(function (currentBus) {
                if (!currentBus) {
                    return null;
                }

                return result.find(function (bus) {
                    return bus._id === currentBus._id;
                }) || null;
            });
        }).catch(function (requestError) {
            if (tracker.mounted) {
                setError(
                    requestError.message || "Unable to load bus information."
                );
            }
        }).finally(function () {
            tracker.inFlight = false;

            if (tracker.mounted) {
                setLoading(false);
            }
        });
    }

    function loadTodayTrips(replaceCurrent = false) {
        const tracker = tripsRequestRef.current;

        if (!tracker.mounted || (tracker.inFlight && !replaceCurrent)) {
            return Promise.resolve();
        }

        tracker.inFlight = true;
        tracker.id += 1;
        const requestId = tracker.id;
        const requestedAt = Date.now();

        return getStudentTodayTrips().then(function (result) {
            if (tracker.mounted && requestId === tracker.id) {
                setTripData({
                    trips: Array.isArray(result.trips) ? result.trips : [],
                    requestedAt
                });
                setLocationClock(Date.now());
                setTripsError("");
            }
        }).catch(function (requestError) {
            if (tracker.mounted && requestId === tracker.id) {
                setTripsError(
                    requestError.message || "Unable to load today's trips."
                );
            }
        }).finally(function () {
            if (requestId === tracker.id) {
                tracker.inFlight = false;

                if (tracker.mounted) {
                    setTripsLoading(false);
                }
            }
        });
    }

    function retryTodayTrips() {
        setTripsLoading(true);
        loadTodayTrips();
    }

    function retryFindYourBus() {
        if (error) {
            requestBuses();
        }

        retryTodayTrips();
    }

    useEffect(function () {
        const tracker = tripsRequestRef.current;
        const busesTracker = busesRequestRef.current;
        tracker.mounted = true;
        busesTracker.mounted = true;

        requestBuses();
        loadTodayTrips();

        const interval = setInterval(function () {
            setLocationClock(Date.now());
            requestBuses();
            loadTodayTrips();
        }, 10000);

        return function () {
            tracker.mounted = false;
            busesTracker.mounted = false;
            clearInterval(interval);
        };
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

    function getBusTrip(busId) {
        const busTrips = todayTrips.filter(function (trip) {
            return trip.bus?.id && String(trip.bus.id) === String(busId);
        });

        return (
            busTrips.find(function (trip) { return trip.status === "in_progress"; }) ||
            busTrips.find(function (trip) { return trip.status === "boarding"; }) ||
            busTrips.find(function (trip) { return trip.status === "scheduled"; }) ||
            null
        );
    }

    function withTripData(bus) {
        const trip = getBusTrip(bus._id);
        const live = getValidLiveLocation(trip);
        const lastKnownLocation = trip?.lastKnownLocation || null;

        return {
            ...bus,
            todayTrip: trip,
            lastKnownLocation,
            studentOccupancy: trip ? trip.occupancy?.studentOccupancy ?? 0 : null,
            currentLocation: live
                ? bus.currentLocation
                : lastKnownLocation
                    ? "Live location unavailable (last GPS update over 5 minutes ago)"
                    : "Live location unavailable",
            mapLocation: live
                ? { ...live, isLocationSharing: true }
                : NO_LIVE_LOCATION
        };
    }

    const hasTripData = tripData.requestedAt > 0;
    const tripsPending = !hasTripData && tripsLoading;
    const tripsUnavailable = !hasTripData && !tripsLoading;
    const tripsOutdated = hasTripData && Boolean(tripsError);
    const busesUnavailable = Boolean(error) && buses.length === 0;
    const busesOutdated = Boolean(error) && buses.length > 0;
    const noTripLabel = tripsPending
        ? "Loading trip..."
        : tripsUnavailable
            ? "Trip data unavailable"
            : "No trip today";

    const tripBuses = buses.map(withTripData);
    const routeBuses = tripBuses.filter(matchesDestination);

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

    const filteredTodayTrips = todayTrips.filter(function (trip) {
        return (
            scheduleDirectionFilter === "all" ||
            trip.direction === scheduleDirectionFilter
        );
    });

    if (
        checkedFilters.destination !== destination ||
        checkedFilters.search !== search ||
        checkedFilters.buses !== buses
    ) {
        setCheckedFilters({ destination, search, buses });

        const stillVisible = selectedBus && filteredBuses.some(function (bus) {
            return bus._id === selectedBus._id;
        });

        if (selectedBus && !stillVisible) {
            setSelectedBus(null);
        }
    }

    function getStudentCapacity(bus) {
        const total = Number(bus.totalSeats || 0);
        const reserved = Number(bus.reservedSeats ?? 6);

        return Math.max(0, total - reserved);
    }

    function getAvailableSeats(bus) {
        if (bus.studentOccupancy === null || bus.studentOccupancy === undefined) {
            return null;
        }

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

    function refreshBuses() {
        setLoading(true);
        requestBuses();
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
        if (bus.lastKnownLocation) {
            return "Not live (last update over 5 minutes ago)";
        }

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
        const location = bus.lastKnownLocation || bus.mapLocation;

        if (
            location?.latitude == null ||
            location?.longitude == null
        ) {
            return "Not available";
        }

        return `${location.latitude}, ${location.longitude}${bus.lastKnownLocation ? " (last known, not live)" : ""}`;
    }

    function getLastGpsUpdate(bus) {
        const updatedAt = (bus.lastKnownLocation || bus.mapLocation)?.updatedAt;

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

    function getBoardingAvailability(trip) {
        if (trip.status === "boarding") {
            const seats = trip.occupancy?.availableStudentSeats;

            if (seats === 0) {
                return "Bus full";
            }

            return typeof seats === "number"
                ? `Open, ${seats} ${seats === 1 ? "seat" : "seats"} available`
                : "Open";
        }

        return trip.status === "scheduled" ? "Not open yet" : "Closed";
    }

    const handleQrScan = useCallback(async function (decodedText) {
        if (verifyingRef.current) {
            return;
        }

        verifyingRef.current = true;

        const token = decodedText.trim();

        setIsScannerOpen(false);
        setVerifiedBus(null);
        setIsVerifying(true);
        setScanMessage("Verifying bus QR code...");

        try {
            const result = await apiRequest(
                "/buses/student/verify-qr",
                {
                    method: "POST",
                    signal: AbortSignal.timeout(QR_VERIFY_TIMEOUT_MS),
                    body: JSON.stringify({
                        token: token
                    })
                }
            );

            if (!result.success || !result.bus) {
                throw new Error(
                    result.message || "Unable to verify bus QR code."
                );
            }

            setVerifiedBus({
                ...result.bus,
                trip: result.trip || null,
                occupancy: result.occupancy || null
            });

            setTripData(function (previousData) {
                return {
                    ...previousData,
                    trips: previousData.trips.map(function (trip) {
                        if (!result.trip?.id || String(trip.id) !== String(result.trip.id)) {
                            return trip;
                        }

                        return {
                            ...trip,
                            hasBoarded: true,
                            occupancy: { ...trip.occupancy, ...result.occupancy }
                        };
                    })
                };
            });

            setScanMessage(
                result.message || "Bus QR code verified successfully."
            );
        } catch (requestError) {
            setVerifiedBus(null);
            setScanMessage(
                requestError.name === "TimeoutError"
                    ? "Verification took too long. Check your boarding status before scanning again."
                    : requestError.message || "Unable to verify bus QR code."
            );
        } finally {
            verifyingRef.current = false;
            setIsVerifying(false);
            loadTodayTrips(true);
        }
    }, []);

    function openQrScanner() {
        if (verifyingRef.current) {
            return;
        }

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
    const firstName = user?.name?.split(" ")[0] || "Student";
    const activeTrips = todayTrips.filter(function (trip) {
        return LIVE_TRIP_STATUSES.includes(trip.status);
    });
    const liveTrips = activeTrips.filter(function (trip) {
        return getValidLiveLocation(trip) !== null;
    });
    const staleLocationTrip = activeTrips.find(function (trip) {
        return Boolean(trip.lastKnownLocation);
    });
    const nextTrip = todayTrips.find(function (trip) {
        if (trip.status === "boarding") {
            return true;
        }

        const [hours, minutes] = String(trip.departureTime).split(":").map(Number);

        return trip.status === "scheduled" && hours * 60 + minutes >= clock.minutes;
    });
    const scannedTrip = verifiedBus?.trip
        ? todayTrips.find(function (trip) {
            return String(trip.id) === String(verifiedBus.trip.id);
        })
        : null;
    const boardedTrips = activeTrips.filter(function (trip) {
        return trip.hasBoarded === true;
    });
    const myActiveTrip = boardedTrips.includes(scannedTrip)
        ? scannedTrip
        : boardedTrips[0];
    const scannedOccupancy = scannedTrip?.occupancy || verifiedBus?.occupancy;
    const isBoarded = Boolean(myActiveTrip || (verifiedBus?.trip && !scannedTrip));
    const boardedBusNumber = myActiveTrip
        ? myActiveTrip.bus?.busNumber
        : verifiedBus?.busNumber;
    const boardedStatus = myActiveTrip?.status || verifiedBus?.trip?.status;
    const boardedCompletedTrips = todayTrips.filter(function (trip) {
        return trip.status === "completed" && trip.hasBoarded === true;
    });
    const completedTripCount = todayTrips.filter(function (trip) {
        return trip.status === "completed";
    }).length;
    const orderedTrips = TRIP_STATUS_ORDER.flatMap(function (status) {
        return todayTrips.filter(function (trip) {
            return trip.status === status;
        });
    });

    const selectedRawBus = selectedBus
        ? buses.find(function (bus) {
            return String(bus._id) === String(selectedBus._id);
        }) || selectedBus
        : null;
    const selectedView = selectedRawBus ? withTripData(selectedRawBus) : null;

    function findListBus(busId) {
        return buses.find(function (bus) {
            return busId && String(bus._id) === String(busId);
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
                                <Button variant="primary" icon="qr" onClick={openQrScanner} disabled={isVerifying}>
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
                                    {scannedTrip?.destination?.name ||
                                        (verifiedBus.trip?.direction === "to_diu"
                                            ? "DIU"
                                            : verifiedBus.destination?.name) ||
                                        "Not specified"}
                                </p>

                                {scannedTrip?.route && (
                                    <p>
                                        <strong>Route:</strong>{" "}
                                        {scannedTrip.route.routeNumber} — {scannedTrip.route.routeName}
                                    </p>
                                )}

                                {verifiedBus.trip && (
                                    <p>
                                        <strong>Trip:</strong>{" "}
                                        {getScheduleDirection(verifiedBus.trip.direction)} ·{" "}
                                        {formatScheduleTime(verifiedBus.trip.departureTime)}
                                    </p>
                                )}

                                <p>
                                    <strong>Verification status:</strong>{" "}
                                    Verified
                                </p>

                                {scannedOccupancy && (
                                    <>
                                        <p>
                                            <strong>Current student occupancy:</strong>{" "}
                                            {scannedOccupancy.studentOccupancy} / {scannedOccupancy.studentCapacity}
                                        </p>

                                        <p>
                                            <strong>Available student seats:</strong>{" "}
                                            {scannedOccupancy.availableStudentSeats}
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
                    description="Today's departures and the buses assigned to them."
                />
                <section className="dashboard-buses">
                    <div className="dashboard-section-heading">
                        <div>
                            <h2>Today's Departures</h2>
                            <p>{formatHomeDate()}</p>
                        </div>

                        <button
                            type="button"
                            onClick={retryTodayTrips}
                            disabled={tripsLoading}
                        >
                            {tripsLoading ? "Loading..." : "Refresh departures"}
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
                    </div>

                    {tripsPending && (
                        <p className="dashboard-message">
                            Loading today's departures...
                        </p>
                    )}

                    {!tripsPending && tripsError && (
                        <div className="dashboard-error" role="alert">
                            <p>
                                {hasTripData
                                    ? `${tripsError} Showing the last update.`
                                    : tripsError}
                            </p>
                            <button
                                type="button"
                                onClick={retryTodayTrips}
                            >
                                Try again
                            </button>
                        </div>
                    )}

                    {hasTripData && filteredTodayTrips.length === 0 && (
                            <p className="dashboard-message">
                                {todayTrips.length === 0
                                    ? "No departures are available today."
                                    : "No departures today match the selected direction."}
                            </p>
                        )}

                    {filteredTodayTrips.length > 0 && (
                            <div className="dashboard-bus-grid">
                                {filteredTodayTrips.map(function (trip) {
                                    const route = trip.route || {};
                                    const bus = trip.bus || {};
                                    const routeDetails = Array.isArray(
                                        route.routeDetails
                                    )
                                        ? route.routeDetails
                                        : [];

                                    return (
                                        <article
                                            className="dashboard-bus-card"
                                            key={trip.id}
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

                                                <StatusBadge tone={TRIP_STATUS_TONES[trip.status] || "neutral"}>
                                                    {TRIP_STATUS_LABELS[trip.status] || trip.status}
                                                </StatusBadge>
                                            </div>

                                            <div className="dashboard-bus-details">
                                                <p>
                                                    <strong>Direction</strong>
                                                    <span>
                                                        {getScheduleDirection(
                                                            trip.direction
                                                        )}
                                                    </span>
                                                </p>

                                                <p>
                                                    <strong>Departure</strong>
                                                    <span>
                                                        {formatScheduleTime(
                                                            trip.departureTime
                                                        )}
                                                    </span>
                                                </p>

                                                <p>
                                                    <strong>Boarding</strong>
                                                    <span>
                                                        {getBoardingAvailability(trip)}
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
                                                                    <li key={`${trip.id}-${index}`}>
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
                    {boardedCompletedTrips.length > 0 && (
                        <div className="stu-completions">
                            {boardedCompletedTrips.map(function (trip) {
                                return (
                                    <DashboardFeedback key={trip.id} tone="success">
                                        {trip.destination?.name
                                            ? `Your bus trip to ${trip.destination.name} has been completed.`
                                            : "Your bus trip has been completed."}
                                    </DashboardFeedback>
                                );
                            })}
                        </div>
                    )}

                    <section className="stu-glance" aria-label="Transport at a glance">
                        <article className="stu-glance-card stu-glance-card--feature">
                            <span className="stu-glance-icon"><Icon name="calendar" size={20} /></span>
                            <span className="stu-glance-label">Next departure today</span>
                            <strong className="stu-glance-value">
                                {tripsLoading && todayTrips.length === 0
                                    ? "Loading..."
                                    : nextTrip
                                        ? formatScheduleTime(nextTrip.departureTime)
                                        : tripsUnavailable
                                            ? "Unavailable"
                                            : "None"}
                            </strong>
                            <span className="stu-glance-note">
                                {nextTrip
                                    ? `${nextTrip.route?.routeNumber || "Route"} · ${getScheduleDirection(nextTrip.direction)} · ${TRIP_STATUS_LABELS[nextTrip.status]}`
                                    : tripsPending
                                        ? "Checking today's departures"
                                        : tripsUnavailable
                                            ? "Today's departures could not be loaded."
                                            : "No upcoming departures available today."}
                            </span>
                        </article>
                        <article className="stu-glance-card">
                            <span className="stu-glance-icon"><Icon name="bus" size={20} /></span>
                            <span className="stu-glance-label">Trips today</span>
                            <strong className="stu-glance-value">{tripsLoading && todayTrips.length === 0 ? "…" : todayTrips.length}</strong>
                            <span className="stu-glance-note">{completedTripCount} completed</span>
                        </article>
                        <article className="stu-glance-card">
                            <span className="stu-glance-icon"><Icon name="gps" size={20} /></span>
                            <span className="stu-glance-label">Live now</span>
                            <strong className="stu-glance-value">{tripsLoading && todayTrips.length === 0 ? "…" : liveTrips.length}</strong>
                            <span className="stu-glance-note">Trips sharing live location</span>
                        </article>
                        <article className="stu-glance-card">
                            <span className="stu-glance-icon"><Icon name="check" size={20} /></span>
                            <span className="stu-glance-label">Your boarding</span>
                            <strong className="stu-glance-value">{isBoarded ? "Boarded" : "Not boarded"}</strong>
                            <span className="stu-glance-note">
                                {isBoarded
                                    ? `Bus ${boardedBusNumber || ""} · ${TRIP_STATUS_LABELS[boardedStatus]}`.trim()
                                    : "Scan the bus QR code when you board"}
                            </span>
                        </article>
                    </section>

                    {tripsError && todayTrips.length > 0 && (
                        <DashboardFeedback tone="error">
                            {`Could not refresh today's trips: ${tripsError} Showing the last update.`}
                        </DashboardFeedback>
                    )}

                    <div className="stu-home-grid">
                        <div className="stu-home-main">
                            <section className="stu-panel" aria-labelledby="stu-upcoming-title">
                                <div className="stu-panel-head">
                                    <div>
                                        <h2 id="stu-upcoming-title">Today's trips</h2>
                                        <p>{clock.weekday} · live trip status from the transport office</p>
                                    </div>
                                    <Button variant="ghost" size="sm" icon="arrowRight" iconPosition="end" onClick={() => navigateTo("schedules")}>
                                        Today's departures
                                    </Button>
                                </div>

                                {tripsLoading && todayTrips.length === 0 && (
                                    <DashboardState variant="loading" compact title="Loading today's trips..." />
                                )}
                                {!tripsLoading && tripsError && todayTrips.length === 0 && (
                                    <DashboardState
                                        variant="error"
                                        compact
                                        title="Today's trips unavailable"
                                        message={tripsError}
                                        action={<Button variant="secondary" icon="refresh" onClick={retryTodayTrips}>Try again</Button>}
                                    />
                                )}
                                {!tripsLoading && !tripsError && todayTrips.length === 0 && (
                                    <DashboardState
                                        variant="empty"
                                        compact
                                        title="No trips today"
                                        message="Trips appear here once today's trips are published."
                                    />
                                )}
                                {orderedTrips.length > 0 && (
                                    <ol className="stu-departures">
                                        {orderedTrips.map(function (trip) {
                                            const isCompleted = trip.status === "completed";
                                            const available = trip.occupancy?.availableStudentSeats;
                                            return (
                                                <li key={trip.id} className={`stu-departure${isCompleted ? " is-completed" : ""}`}>
                                                    <div className="stu-departure-time">
                                                        <strong>{formatScheduleTime(trip.departureTime)}</strong>
                                                        <span>{getScheduleDirection(trip.direction)}</span>
                                                    </div>
                                                    <div className="stu-departure-route">
                                                        <strong>
                                                            {trip.route?.routeNumber || "Route"} — {trip.route?.routeName || "Route details unavailable"}
                                                        </strong>
                                                        <span>
                                                            <Icon name="bus" size={14} />
                                                            {trip.bus?.busNumber ? `Bus ${trip.bus.busNumber}` : "Bus unavailable"}
                                                            {trip.bus?.busName ? ` · ${trip.bus.busName}` : ""}
                                                            {trip.destination?.name ? ` · To ${trip.destination.name}` : ""}
                                                        </span>
                                                        <span className="stu-trip-tags">
                                                            <StatusBadge tone={TRIP_STATUS_TONES[trip.status] || "neutral"}>
                                                                {TRIP_STATUS_LABELS[trip.status] || trip.status}
                                                            </StatusBadge>
                                                            {trip.hasBoarded && (
                                                                <StatusBadge tone="success">You boarded</StatusBadge>
                                                            )}
                                                            {trip.lastKnownLocation && (
                                                                <StatusBadge tone="neutral">Location not live</StatusBadge>
                                                            )}
                                                        </span>
                                                    </div>
                                                    {!isCompleted && typeof available === "number" && (
                                                        <span className={`stu-seats${available === 0 ? " is-full" : ""}`}>
                                                            {available === 0 ? "Bus full" : `${available} seats open`}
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
                                        <h2 id="stu-live-title">Live trips</h2>
                                        <p>Boarding or in-progress trips sharing their GPS location</p>
                                    </div>
                                    <Button variant="ghost" size="sm" icon="arrowRight" iconPosition="end" onClick={() => navigateTo("buses")}>
                                        Open live map
                                    </Button>
                                </div>

                                {tripsLoading && todayTrips.length === 0 && (
                                    <DashboardState variant="loading" compact title="Loading live trips..." />
                                )}
                                {!(tripsLoading && todayTrips.length === 0) && liveTrips.length === 0 && (
                                    <DashboardState
                                        variant="empty"
                                        compact
                                        title="No live trips right now"
                                        message={staleLocationTrip
                                            ? `A trip is active, but its last GPS update (${new Date(staleLocationTrip.lastKnownLocation.updatedAt).toLocaleString()}) is more than 5 minutes old.`
                                            : activeTrips.length > 0
                                            ? "A trip is active, but its driver is not sharing GPS location at the moment."
                                            : "Live positions appear here while a trip is boarding or in progress."}
                                    />
                                )}
                                {liveTrips.length > 0 && (
                                    <ul className="stu-live-list">
                                        {liveTrips.map(function (trip) {
                                            const capacity = trip.occupancy?.studentCapacity;
                                            const onBoard = trip.occupancy?.studentOccupancy ?? 0;
                                            const occupancy = capacity > 0 ? Math.min(100, Math.round((onBoard / capacity) * 100)) : 0;
                                            const listBus = findListBus(trip.bus?.id);
                                            return (
                                                <li key={trip.id} className="stu-live">
                                                    <div className="stu-live-head">
                                                        <span className="stu-live-dot" aria-hidden="true" />
                                                        <div className="stu-live-name">
                                                            <strong>{trip.bus?.busNumber || "Bus"}</strong>
                                                            <span>{trip.bus?.busName || "DIU Transport Bus"}</span>
                                                        </div>
                                                        <StatusBadge tone={TRIP_STATUS_TONES[trip.status]}>
                                                            {TRIP_STATUS_LABELS[trip.status]}
                                                        </StatusBadge>
                                                    </div>
                                                    <p className="stu-live-meta">
                                                        {getScheduleDirection(trip.direction)}
                                                        {trip.destination?.name ? ` · To ${trip.destination.name}` : ""}
                                                        {" · "}GPS {formatLiveStatus(trip.liveLocation.status)}
                                                        {trip.liveLocation.updatedAt ? ` · Updated ${new Date(trip.liveLocation.updatedAt).toLocaleTimeString()}` : ""}
                                                    </p>
                                                    {typeof capacity === "number" && (
                                                        <div className="stu-live-seats">
                                                            <div
                                                                className="stu-meter"
                                                                role="img"
                                                                aria-label={`${occupancy}% of student seats taken`}
                                                            >
                                                                <span style={{ width: `${occupancy}%` }} />
                                                            </div>
                                                            <span>{trip.occupancy.availableStudentSeats} of {capacity} seats open</span>
                                                        </div>
                                                    )}
                                                    {listBus && (
                                                        <Button
                                                            variant="secondary"
                                                            size="sm"
                                                            icon="pin"
                                                            onClick={() => trackBus(listBus)}
                                                            aria-label={`Track bus ${trip.bus?.busNumber || ""} on the live map`}
                                                        >
                                                            Track on map
                                                        </Button>
                                                    )}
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
                                    <button type="button" className="stu-action stu-action--primary" onClick={openQrScanner} disabled={isVerifying}>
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

                {!loading && busesUnavailable && (
                    <div className="dashboard-error" role="alert">
                        <p>{error}</p>
                        <button type="button" onClick={refreshBuses}>
                            Try again
                        </button>
                    </div>
                )}

                {(tripsOutdated || busesOutdated) && (
                    <div className="dashboard-error stu-refresh-warning" role="alert">
                        <p>
                            {tripsOutdated && busesOutdated
                                ? "Today's trips and the bus list could not be refreshed."
                                : tripsOutdated
                                    ? "Today's trips could not be refreshed."
                                    : "The bus list could not be refreshed."}{" "}
                            The information below may be outdated.
                            {tripsOutdated && (
                                <>
                                    {" "}Trips last updated:{" "}
                                    {new Date(tripData.requestedAt).toLocaleString()}.
                                    Live bus locations are removed when they are
                                    more than 5 minutes old.
                                </>
                            )}
                        </p>
                        <button type="button" onClick={retryFindYourBus} disabled={tripsLoading}>
                            {tripsLoading ? "Retrying..." : "Try again"}
                        </button>
                    </div>
                )}

                {tripsUnavailable && (
                    <div className="dashboard-error" role="alert">
                        <p>Today's trips could not be loaded. {tripsError}</p>
                        <button type="button" onClick={retryFindYourBus}>
                            Try again
                        </button>
                    </div>
                )}

                {!loading && tripsPending && (
                    <p className="dashboard-message">
                        Loading today's trips...
                    </p>
                )}

                {hasTripData && !tripsError && todayTrips.length === 0 && (
                    <p className="dashboard-message">
                        There are no trips today yet, so seat counts and live
                        locations are not available.
                    </p>
                )}

                {!loading && !busesUnavailable && hasTripData && filteredBuses.length > 0 && (
                    <section className="dashboard-map-section">
                        <GoogleParkingMap
                            buses={filteredBuses}
                            selectedBusId={selectedBus?._id}
                            onSelectBus={selectBus}
                        />
                    </section>
                )}

                {!loading && !busesUnavailable && destination &&
                    filteredBuses.length === 0 && (
                        <p className="dashboard-message">
                            No buses were found for {destination}. Check the
                            routes and pickup points saved in the database.
                        </p>
                    )}

                {selectedView && (
                    <section className="dashboard-buses">
                        <div className="dashboard-section-heading">
                            <div>
                                <h2>Selected Bus: {selectedView.busNumber}</h2>
                                <p>
                                    {selectedView.busName || "DIU Bus"} —{" "}
                                    {selectedView.route || "Route not specified"}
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
                                {selectedView.currentLocation ||
                                    "Location not updated"}
                            </p>

                            <p>
                                <strong>GPS status:</strong>{" "}
                                {getGpsStatus(selectedView)}
                            </p>

                            <p>
                                <strong>Location sharing:</strong>{" "}
                                {selectedView.mapLocation?.isLocationSharing
                                    ? "Active"
                                    : selectedView.lastKnownLocation
                                        ? "No recent update"
                                        : "Inactive"}
                            </p>

                            <p>
                                <strong>Direction:</strong>{" "}
                                {getGpsDirection(selectedView)}
                            </p>

                            <p>
                                <strong>GPS coordinates:</strong>{" "}
                                {getGpsCoordinates(selectedView)}
                            </p>

                            <p>
                                <strong>Last GPS update:</strong>{" "}
                                {getLastGpsUpdate(selectedView)}
                            </p>

                            <p>
                                <strong>Departure:</strong>{" "}
                                {selectedView.departureTime || "Not specified"}
                            </p>

                            <p>
                                <strong>Today's trip:</strong>{" "}
                                {selectedView.todayTrip
                                    ? `${TRIP_STATUS_LABELS[selectedView.todayTrip.status]} · ${formatScheduleTime(selectedView.todayTrip.departureTime)}`
                                    : hasTripData ? "No upcoming or active trip today" : noTripLabel}
                            </p>

                            <p>
                                <strong>Student occupancy:</strong>{" "}
                                {selectedView.studentOccupancy === null
                                    ? `Not available (${noTripLabel.toLowerCase()})`
                                    : `${selectedView.studentOccupancy} / ${getStudentCapacity(selectedView)}`}
                            </p>

                            <p>
                                <strong>Available student seats:</strong>{" "}
                                {getAvailableSeats(selectedView) ?? `Not available (${noTripLabel.toLowerCase()})`}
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

                    {!loading && !busesUnavailable && filteredBuses.length === 0 && (
                        <p className="dashboard-message">
                            {buses.length === 0
                                ? "No active buses are available yet."
                                : destination
                                    ? "No buses match this destination and search."
                                    : "No buses match your search."}
                        </p>
                    )}

                    {!loading && !busesUnavailable && filteredBuses.length > 0 && (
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
                                                    available === null
                                                        ? "dashboard-status"
                                                        : available > 0
                                                            ? "dashboard-status available"
                                                            : "dashboard-status full"
                                                }
                                            >
                                                {available === null
                                                    ? noTripLabel
                                                    : available > 0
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
                                                <strong>Today's trip</strong>
                                                <span>
                                                    {bus.todayTrip
                                                        ? `${TRIP_STATUS_LABELS[bus.todayTrip.status]} · ${formatScheduleTime(bus.todayTrip.departureTime)}`
                                                        : hasTripData ? "None upcoming" : noTripLabel}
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

                                        {available === null ? (
                                            <div className="dashboard-seat-section">
                                                <p>
                                                    {tripsPending
                                                        ? "Loading today's seat counts..."
                                                        : tripsUnavailable
                                                        ? "Today's trip data could not be loaded, so seat counts are not available."
                                                        : "No upcoming or active trip for this bus today, so seat counts are not available."}
                                                </p>
                                            </div>
                                        ) : (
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
                                        )}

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
