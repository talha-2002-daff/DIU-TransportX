import { useState } from "react";
import { apiRequest } from "../../services/api.js";
import { loginUser } from "../../services/authService.js";
import "../../styles/auth.css";
import "../../styles/register.css";

function Register({ onRegister, onNavigateToLogin }) {
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [studentId, setStudentId] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const passwordRules = [
        {
            label: "At least 8 characters",
            valid: password.length >= 8
        },
        {
            label: "At least one letter (A-Z)",
            valid: /[A-Za-z]/.test(password)
        },
        {
            label: "At least one number (0-9)",
            valid: /[0-9]/.test(password)
        },
        {
            label: "At least one special character (!@#$%)",
            valid: /[^A-Za-z0-9\s]/.test(password)
        }
    ];

    const isPasswordValid = passwordRules.every(function (rule) {
        return rule.valid;
    });

    const passwordsMatch = password === confirmPassword;

    async function handleRegister(event) {
        event.preventDefault();
        setError("");

        if (!isPasswordValid) {
            setError("Please satisfy all password requirements.");
            return;
        }

        if (!passwordsMatch) {
            setError("Passwords do not match.");
            return;
        }

        setLoading(true);

        try {
            const result = await apiRequest("/auth/register", {
                method: "POST",
                body: JSON.stringify({
                    name: name.trim(),
                    email: email.trim(),
                    studentId: studentId.trim(),
                    password
                })
            });

            if (!result.success || !result.user) {
                throw new Error(result.message || "Registration failed.");
            }

            let session;

            try {
                session = await loginUser(email.trim(), password);
            } catch {
                throw new Error(
                    "Your account was created, but we could not sign you in. Please sign in with your email and password."
                );
            }

            onRegister(session.user);
        } catch (error) {
            setError(error.message || "Unable to register. Please try again.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="auth-page register-page">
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
                    <span className="auth-nav-label">Already a member?</span>
                    <button
                        type="button"
                        className="auth-nav-button"
                        onClick={onNavigateToLogin}
                    >
                        Sign In
                    </button>
                </nav>
            </header>

            <section className="auth-panel">
                <form className="auth-card register-card" onSubmit={handleRegister}>
                    <div className="auth-card-heading">
                        <span className="auth-eyebrow">JOIN THE JOURNEY</span>
                        <h1>Create your account</h1>
                        <p className="auth-description">
                            Join DIU TransportX to access your student transport
                            information.
                        </p>
                    </div>

                    <div className="register-fields">
                        <div className="auth-field">
                            <label htmlFor="name">Full name</label>
                            <input
                                id="name"
                                type="text"
                                value={name}
                                onChange={(event) => setName(event.target.value)}
                                placeholder="Enter your full name"
                                autoComplete="name"
                                required
                            />
                        </div>

                        <div className="auth-field">
                            <label htmlFor="studentId">Student ID</label>
                            <input
                                id="studentId"
                                type="text"
                                value={studentId}
                                onChange={(event) => setStudentId(event.target.value)}
                                placeholder="Enter your DIU student ID"
                                required
                            />
                        </div>

                        <div className="auth-field register-field-wide">
                            <label htmlFor="registerEmail">Email address</label>
                            <input
                                id="registerEmail"
                                type="email"
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                placeholder="Enter your email"
                                autoComplete="email"
                                required
                            />
                        </div>

                        <div className="auth-field register-field-wide">
                            <label htmlFor="registerPassword">Password</label>

                            <div className="password-input-wrapper">
                                <input
                                    id="registerPassword"
                                    type={showPassword ? "text" : "password"}
                                    value={password}
                                    onChange={(event) => setPassword(event.target.value)}
                                    placeholder="Create a strong password"
                                    autoComplete="new-password"
                                    aria-describedby="password-requirements"
                                    required
                                />

                                <button
                                    type="button"
                                    className="password-toggle"
                                    onClick={() => setShowPassword(function (previous) {
                                        return !previous;
                                    })}
                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                >
                                    {showPassword ? "Hide" : "Show"}
                                </button>
                            </div>
                        </div>

                        <div className="password-rules" id="password-requirements">
                            <p className="password-rules-title">Password must contain:</p>

                            <ul>
                                {passwordRules.map((rule) => (
                                    <li
                                        key={rule.label}
                                        className={rule.valid ? "password-rule valid" : "password-rule"}
                                    >
                                        <span
                                            className="password-rule-indicator"
                                            aria-hidden="true"
                                        ></span>
                                        <span className="auth-sr-only">
                                            {rule.valid ? "Met: " : "Not met: "}
                                        </span>
                                        {rule.label}
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="auth-field register-field-wide">
                            <label htmlFor="confirmPassword">
                                Confirm password
                            </label>

                            <div className="password-input-wrapper">
                                <input
                                    id="confirmPassword"
                                    type={showConfirmPassword ? "text" : "password"}
                                    value={confirmPassword}
                                    onChange={(event) => setConfirmPassword(event.target.value)}
                                    placeholder="Re-enter your password"
                                    autoComplete="new-password"
                                    aria-invalid={confirmPassword.length > 0 && !passwordsMatch}
                                    aria-describedby={
                                        confirmPassword.length > 0
                                            ? "password-match-message"
                                            : undefined
                                    }
                                    required
                                />

                                <button
                                    type="button"
                                    className="password-toggle"
                                    onClick={() => setShowConfirmPassword(function (previous) {
                                        return !previous;
                                    })}
                                    aria-label={
                                        showConfirmPassword
                                            ? "Hide confirm password"
                                            : "Show confirm password"
                                    }
                                >
                                    {showConfirmPassword ? "Hide" : "Show"}
                                </button>
                            </div>
                        </div>

                        {confirmPassword.length > 0 && (
                            <p
                                id="password-match-message"
                                className={
                                    passwordsMatch
                                        ? "password-match valid"
                                        : "password-match"
                                }
                            >
                                {passwordsMatch
                                    ? "Passwords match."
                                    : "Passwords do not match."}
                            </p>
                        )}
                    </div>

                    {error && (
                        <p className="auth-error" role="alert">
                            {error}
                        </p>
                    )}

                    <button
                        className={loading ? "auth-submit is-loading" : "auth-submit"}
                        type="submit"
                        disabled={
                            loading ||
                            !isPasswordValid ||
                            !passwordsMatch ||
                            !confirmPassword
                        }
                    >
                        {loading ? "Creating account..." : "Create Account"}
                    </button>

                    <p className="auth-footer">
                        Already have an account?{" "}
                        <button
                            type="button"
                            className="auth-link"
                            onClick={onNavigateToLogin}
                        >
                            Sign in
                        </button>
                    </p>
                </form>
            </section>
        </main>
    );
}

export default Register;