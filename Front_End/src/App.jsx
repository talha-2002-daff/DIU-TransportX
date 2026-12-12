import { useEffect, useRef, useState } from "react";
import "./App.css";

import LandingPage from "./pages/home/LandingPage.jsx";
import Login from "./pages/login/Login.jsx";
import Register from "./pages/register/Register.jsx";
import StudentDashboard from "./pages/student/StudentDashboard.jsx";
import DriverDashboard from "./pages/driver/DriverDashboard.jsx";
import AdminDashboard from "./pages/admin/AdminDashboard.jsx";
import FacultyDashboard from "./pages/faculty/FacultyDashboard.jsx";

import DashboardLayout from "./components/layout/DashboardLayout.jsx";
import { PORTAL_LABELS } from "./components/layout/dashboardNav.js";
import { ConfirmProvider } from "./components/common/ConfirmDialog.jsx";
import DashboardState from "./components/common/DashboardState.jsx";
import Button from "./components/common/Button.jsx";

import { logoutUser } from "./services/authService.js";
import { apiRequest } from "./services/api.js";

const SESSION_REQUEST_TIMEOUT_MS = 10000;
const SESSION_RETRY_DELAYS_MS = [1000, 3000];
const SESSION_FOCUS_INTERVAL_MS = 2000;

function normalizeUser(newUser) {
    return {
        ...newUser,
        role: typeof newUser.role === "string"
            ? newUser.role.trim().toLowerCase()
            : newUser.role
    };
}

function isValidUser(value) {
    return (
        value !== null &&
        typeof value === "object" &&
        Boolean(value.id) &&
        typeof value.role === "string"
    );
}

function App() {
    const [user, setUser] = useState(null);
    const [authPage, setAuthPage] = useState("home");
    const [loading, setLoading] = useState(true);
    const sessionVersionRef = useRef(0);

    useEffect(function () {
        let active = true;
        let checking = false;
        let checkAgain = false;
        let lastCheckedAt = 0;

        function applyUser(sessionUser, shouldStore) {
            const nextUser = normalizeUser(sessionUser);
            const serializedUser = JSON.stringify(nextUser);

            if (shouldStore) {
                localStorage.setItem("user", serializedUser);
            }

            setUser(function (previousUser) {
                return JSON.stringify(previousUser) === serializedUser
                    ? previousUser
                    : nextUser;
            });
            setAuthPage("login");
        }

        async function verifySession(shouldStore) {
            const version = sessionVersionRef.current;

            function isOutdated() {
                return !active || version !== sessionVersionRef.current;
            }

            for (let attempt = 0; attempt <= SESSION_RETRY_DELAYS_MS.length; attempt++) {
                try {
                    const result = await apiRequest("/auth/me", {
                        cache: "no-store",
                        signal: AbortSignal.timeout(SESSION_REQUEST_TIMEOUT_MS)
                    });

                    if (!isOutdated() && result.success && isValidUser(result.user)) {
                        applyUser(result.user, shouldStore);
                    }

                    return;
                } catch (error) {
                    if (isOutdated()) {
                        return;
                    }

                    if (error.status === 401) {
                        if (shouldStore) {
                            localStorage.removeItem("user");
                        }

                        setUser(null);
                        return;
                    }

                    const isTemporary = !error.status || error.status >= 500;
                    const retryDelay = SESSION_RETRY_DELAYS_MS[attempt];

                    if (!isTemporary || retryDelay === undefined) {
                        return;
                    }

                    await new Promise(function (resolve) {
                        window.setTimeout(resolve, retryDelay);
                    });

                    if (isOutdated()) {
                        return;
                    }
                }
            }
        }

        async function checkSession(startedByAnotherTab = false) {
            if (checking) {
                return;
            }

            checking = true;

            // Storing the result of a check that another tab started would
            // trigger that tab again, so the tabs could keep alerting each other.
            let shouldStore = !startedByAnotherTab;

            do {
                checkAgain = false;
                await verifySession(shouldStore);
                shouldStore = false;
            } while (active && checkAgain);

            checking = false;
            lastCheckedAt = Date.now();

            if (active) {
                setLoading(false);
            }
        }

        function handleReturnToTab() {
            if (
                document.visibilityState === "visible" &&
                Date.now() - lastCheckedAt >= SESSION_FOCUS_INTERVAL_MS
            ) {
                checkSession();
            }
        }

        function handleStorage(event) {
            if (event.key !== "user" && event.key !== null) {
                return;
            }

            sessionVersionRef.current += 1;
            checkAgain = true;
            checkSession(true);
        }

        window.addEventListener("focus", handleReturnToTab);
        document.addEventListener("visibilitychange", handleReturnToTab);
        window.addEventListener("storage", handleStorage);
        checkSession();

        return function () {
            active = false;
            window.removeEventListener("focus", handleReturnToTab);
            document.removeEventListener("visibilitychange", handleReturnToTab);
            window.removeEventListener("storage", handleStorage);
        };
    }, []);

    function handleLogin(newUser) {
        if (!isValidUser(newUser)) {
            throw new Error("Unable to load your account. Please sign in again.");
        }

        const normalizedUser = normalizeUser(newUser);

        sessionVersionRef.current += 1;

        localStorage.setItem(
            "user",
            JSON.stringify(normalizedUser)
        );

        setUser(normalizedUser);
        setAuthPage("login");
    }

    function handleRegister(newUser) {
        handleLogin(newUser);
    }

    async function handleLogout() {
        try {
            await logoutUser();
        } catch (error) {
            console.error("Logout failed:", error.message);
        } finally {
            localStorage.removeItem("user");
            localStorage.removeItem("token");

            sessionVersionRef.current += 1;
            setUser(null);
            setAuthPage("home");
        }
    }

    if (loading) {
        return (
            <div className="txd-app-loading" role="status">
                <img
                    className="txd-app-loading-logo"
                    src="/images/transportx-logo-optimized.webp"
                    width="72"
                    height="48"
                    alt=""
                />
                <span className="txd-spinner" aria-hidden="true" />
                <p>Loading DIU TransportX...</p>
            </div>
        );
    }

    if (!user) {
        if (authPage === "login") {
            return (
                <Login
                    onLogin={handleLogin}
                    onNavigateToRegister={function () {
                        setAuthPage("register");
                    }}
                    onNavigateToHome={function () {
                        setAuthPage("home");
                    }}
                />
            );
        }

        if (authPage === "register") {
            return (
                <Register
                    onRegister={handleRegister}
                    onNavigateToLogin={function () {
                        setAuthPage("login");
                    }}
                    onNavigateToHome={function () {
                        setAuthPage("home");
                    }}
                />
            );
        }

        return (
            <LandingPage
                onNavigateToLogin={function () {
                    setAuthPage("login");
                }}
                onNavigateToRegister={function () {
                    setAuthPage("register");
                }}
            />
        );
    }

    const role = typeof user.role === "string"
        ? user.role.trim().toLowerCase()
        : "";

    let dashboard;

    if (role === "student") {
        dashboard = (
            <StudentDashboard
                user={user}
                onLogout={handleLogout}
            />
        );
    } else if (role === "driver") {
        dashboard = (
            <DriverDashboard
                user={user}
                onLogout={handleLogout}
            />
        );
    } else if (role === "admin") {
        dashboard = (
            <AdminDashboard
                user={user}
                onLogout={handleLogout}
            />
        );
    } else if (role === "faculty") {
        dashboard = (
            <FacultyDashboard
                user={user}
                onLogout={handleLogout}
            />
        );
    } else {
        dashboard = (
            <DashboardLayout
                user={user}
                onLogout={handleLogout}
                portalLabel={PORTAL_LABELS.unknown}
            >
                <div className="txd-page">
                    <DashboardState
                        variant="error"
                        title="Dashboard not available"
                        message="Your account role is not recognized. Please log out and sign in again, or contact the transport administrator."
                        action={
                            <Button variant="primary" onClick={handleLogout}>
                                Logout
                            </Button>
                        }
                    />
                </div>
            </DashboardLayout>
        );
    }

    return (
        <ConfirmProvider key={user.id}>
            {dashboard}
        </ConfirmProvider>
    );
}

export default App;