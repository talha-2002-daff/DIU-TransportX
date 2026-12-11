import { useEffect, useState } from "react";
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

function App() {
    const [user, setUser] = useState(null);
    const [authPage, setAuthPage] = useState("home");
    const [loading, setLoading] = useState(true);

    useEffect(function () {
        async function checkSession() {
            try {
                const result = await apiRequest("/auth/me");

                if (result.success && result.user) {
                    setUser(result.user);

                    localStorage.setItem(
                        "user",
                        JSON.stringify(result.user)
                    );
                } else {
                    setUser(null);
                    localStorage.removeItem("user");
                }
            } catch (error) {
                setUser(null);
                localStorage.removeItem("user");
            } finally {
                setLoading(false);
            }
        }

        checkSession();
    }, []);

    function handleLogin(newUser) {
        const normalizedUser = {
            ...newUser,
            role: typeof newUser.role === "string"
                ? newUser.role.trim().toLowerCase()
                : newUser.role
        };

        localStorage.setItem(
            "user",
            JSON.stringify(normalizedUser)
        );

        setUser(normalizedUser);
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
        <ConfirmProvider>
            {dashboard}
        </ConfirmProvider>
    );
}

export default App;