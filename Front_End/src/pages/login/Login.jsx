import { useState } from "react";
import { loginUser } from "../../services/authService.js";
import "../../styles/auth.css";
import "../../styles/login.css";

function Login({ onLogin, onNavigateToRegister }) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    async function handleLogin(event) {
        event.preventDefault();

        setError("");
        setLoading(true);

        try {
            const result = await loginUser(email, password);
            onLogin(result.user);
        } catch (error) {
            setError(error.message || "Login failed. Please try again.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="auth-page login-page">
            <section className="auth-visual">
                <img
                    src="/images/Background-optimized.webp"
                    alt="DIU campus transport bus"
                />

                <div className="auth-visual-overlay">
                    <div className="hero-content">
                        <span className="hero-eyebrow">WELCOME TO</span>
                        <h2>Travel smarter with DIU TransportX</h2>
                        <p>
                            A Smart Transportation System for a Smarter Campus.
                        </p>
                    </div>
                </div>
            </section>

            <header className="auth-navbar">
                <a className="auth-brand" href="/" aria-label="DIU TransportX">
                    <img
                        src="/images/transportx-logo-optimized.webp"
                        alt="DIU TransportX"
                    />
                    <span>DIU TransportX</span>
                </a>

                <nav className="auth-nav-actions" aria-label="Authentication">
                    <span className="auth-nav-label">New to TransportX?</span>
                    <button
                        type="button"
                        className="auth-nav-button"
                        onClick={onNavigateToRegister}
                    >
                        Sign Up
                    </button>
                </nav>
            </header>

            <section className="auth-panel">
                <form className="auth-card login-card" onSubmit={handleLogin}>
                    <div className="auth-card-heading">
                        <span className="auth-eyebrow">YOUR JOURNEY STARTS HERE</span>
                        <h1>Welcome back</h1>
                        <p className="auth-description">
                            Sign in to find your bus and travel smarter.
                        </p>
                    </div>

                    <div className="auth-field">
                        <label htmlFor="email">Email address</label>
                        <input
                            id="email"
                            type="email"
                            value={email}
                            onChange={function (event) {
                                setEmail(event.target.value);
                            }}
                            placeholder="Enter your email"
                            autoComplete="username"
                            required
                        />
                    </div>

                    <div className="auth-field">
                        <label htmlFor="password">Password</label>

                        <div className="password-input-wrapper">
                            <input
                                id="password"
                                type={showPassword ? "text" : "password"}
                                value={password}
                                onChange={function (event) {
                                    setPassword(event.target.value);
                                }}
                                placeholder="Enter your password"
                                autoComplete="current-password"
                                required
                            />

                            <button
                                type="button"
                                className="password-toggle"
                                onClick={function () {
                                    setShowPassword(function (previous) {
                                        return !previous;
                                    });
                                }}
                                aria-label={showPassword ? "Hide password" : "Show password"}
                            >
                                {showPassword ? "Hide" : "Show"}
                            </button>
                        </div>
                    </div>

                    {error && (
                        <p className="auth-error" role="alert">
                            {error}
                        </p>
                    )}

                    <button
                        className={loading ? "auth-submit is-loading" : "auth-submit"}
                        type="submit"
                        disabled={loading}
                    >
                        {loading ? "Signing in..." : "Sign In"}
                    </button>

                    <p className="auth-footer">
                        Don't have an account?{" "}
                        <button
                            type="button"
                            className="auth-link"
                            onClick={onNavigateToRegister}
                        >
                            Create an account
                        </button>
                    </p>
                </form>
            </section>
        </main>
    );
}

export default Login;