
import { useEffect, useRef, useState } from "react";
import "../../styles/landing.css";

const iconProps = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round"
};

function getScrollBehavior() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth";
}

function LandingPage({ onNavigateToLogin, onNavigateToRegister }) {
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isScrolled, setIsScrolled] = useState(false);
    const headerRef = useRef(null);
    const menuButtonRef = useRef(null);

    function scrollToSection(sectionId) {
        const section = document.getElementById(sectionId);

        if (section) {
            section.scrollIntoView({
                behavior: getScrollBehavior()
            });
        }
    }

    function closeMenu() {
        setIsMenuOpen(false);
    }

    // Solid navbar background once the page is scrolled.
    useEffect(function () {
        function handleScroll() {
            setIsScrolled(window.scrollY > 8);
        }

        handleScroll();
        window.addEventListener("scroll", handleScroll, { passive: true });

        return function () {
            window.removeEventListener("scroll", handleScroll);
        };
    }, []);

    // Mobile menu: Escape closes it (focus returns to the menu button),
    // a click/tap outside the navbar closes it.
    useEffect(function () {
        if (!isMenuOpen) {
            return undefined;
        }

        function handleKeyDown(event) {
            if (event.key === "Escape") {
                setIsMenuOpen(false);

                if (menuButtonRef.current) {
                    menuButtonRef.current.focus();
                }
            }
        }

        function handlePointerDown(event) {
            if (headerRef.current && !headerRef.current.contains(event.target)) {
                setIsMenuOpen(false);
            }
        }

        document.addEventListener("keydown", handleKeyDown);
        document.addEventListener("pointerdown", handlePointerDown);

        return function () {
            document.removeEventListener("keydown", handleKeyDown);
            document.removeEventListener("pointerdown", handlePointerDown);
        };
    }, [isMenuOpen]);

    const navbarClassName =
        "landing-navbar" +
        (isScrolled ? " is-scrolled" : "") +
        (isMenuOpen ? " is-menu-open" : "");

    return (
        <div className="landing-page">
            <header className={navbarClassName} ref={headerRef}>
                <a
                    href="#home"
                    className="landing-brand"
                    onClick={function (event) {
                        event.preventDefault();
                        closeMenu();
                        window.scrollTo({
                            top: 0,
                            behavior: getScrollBehavior()
                        });
                    }}
                >
                    <img src="/images/transportx-logo-optimized.webp" alt="" />

                    <span>DIU TransportX</span>
                </a>

                <button
                    type="button"
                    className="landing-menu-toggle"
                    ref={menuButtonRef}
                    aria-expanded={isMenuOpen}
                    aria-controls="landing-navigation landing-auth-actions"
                    aria-label={isMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                    onClick={function () {
                        setIsMenuOpen(!isMenuOpen);
                    }}
                >
                    <span className="landing-menu-icon" aria-hidden="true"></span>
                </button>

                <nav
                    id="landing-navigation"
                    className="landing-navigation"
                    aria-label="Main navigation"
                >
                    <button
                        type="button"
                        className="landing-nav-link active"
                        onClick={function () {
                            closeMenu();
                            window.scrollTo({
                                top: 0,
                                behavior: getScrollBehavior()
                            });
                        }}
                    >
                        Home
                    </button>

                    <button
                        type="button"
                        className="landing-nav-link"
                        onClick={function () {
                            closeMenu();
                            scrollToSection("about");
                        }}
                    >
                        About
                    </button>

                    <button
                        type="button"
                        className="landing-nav-link"
                        onClick={function () {
                            closeMenu();
                            scrollToSection("contact");
                        }}
                    >
                        Contact
                    </button>
                </nav>

                <div
                    id="landing-auth-actions"
                    className="landing-auth-actions"
                >
                    <button
                        type="button"
                        className="landing-signin"
                        onClick={onNavigateToLogin}
                    >
                        Sign In
                    </button>

                    <button
                        type="button"
                        className="landing-signup"
                        onClick={onNavigateToRegister}
                    >
                        Get Started
                    </button>
                </div>
            </header>

            <main>
                <section className="landing-hero" id="home">
                    <img
                        className="landing-hero-background"
                        src="/images/Background-optimized.webp"
                        alt="Daffodil International University campus"
                        fetchPriority="high"
                    />

                    <div className="landing-hero-overlay"></div>

                    <div className="landing-hero-content">
                        <span className="landing-eyebrow">
                            DAFFODIL INTERNATIONAL UNIVERSITY
                        </span>

                        <h1>
                            Your Campus Journey,
                            <span> Smarter.</span>
                        </h1>

                        <p>
                            A Smart Transportation System for a Smarter Campus.
                            Find your bus, track its live location and access
                            your university transport information with ease.
                        </p>

                        <div className="landing-hero-actions">
                            <button
                                type="button"
                                className="landing-primary-button"
                                onClick={onNavigateToLogin}
                            >
                                Explore TransportX
                                <span aria-hidden="true">→</span>
                            </button>

                            <button
                                type="button"
                                className="landing-secondary-button"
                                onClick={function () {
                                    scrollToSection("about");
                                }}
                            >
                                Learn More
                            </button>
                        </div>
                    </div>

                    <div className="landing-hero-bottom">
                        <span>SMARTER CAMPUS TRANSPORTATION</span>
                        <span>DIU TRANSPORTX</span>
                    </div>
                </section>

                <section className="landing-about" id="about">
                    <div className="landing-section-heading">
                        <span>ABOUT THE PLATFORM</span>
                        <h2>Moving the DIU community forward</h2>
                        <p>
                            DIU TransportX helps students, faculty and
                            transport operators access useful transportation
                            information through one convenient platform.
                        </p>
                    </div>

                    <div className="landing-feature-grid">
                        <article className="landing-feature-card">
                            <div className="landing-feature-icon" aria-hidden="true">
                                <svg {...iconProps}>
                                    <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
                                    <circle cx="12" cy="9.5" r="2.5" />
                                </svg>
                            </div>
                            <h3>Live Bus Tracking</h3>
                            <p>
                                View bus locations on an interactive map
                                and follow their journeys.
                            </p>
                        </article>

                        <article className="landing-feature-card">
                            <div className="landing-feature-icon" aria-hidden="true">
                                <svg {...iconProps}>
                                    <rect x="4" y="3" width="16" height="15" rx="3" />
                                    <path d="M4 10h16M7.5 18v2.5M16.5 18v2.5M8 14h.01M16 14h.01" />
                                </svg>
                            </div>
                            <h3>Bus Information</h3>
                            <p>
                                Access bus, route and schedule information
                                from one place.
                            </p>
                        </article>

                        <article className="landing-feature-card">
                            <div className="landing-feature-icon" aria-hidden="true">
                                <svg {...iconProps}>
                                    <rect x="3" y="3" width="7" height="7" rx="1" />
                                    <rect x="14" y="3" width="7" height="7" rx="1" />
                                    <rect x="3" y="14" width="7" height="7" rx="1" />
                                    <path d="M14 14h3v3h-3zM21 14v.01M14 21h.01M17.5 21H21v-3.5" />
                                </svg>
                            </div>
                            <h3>Smart Boarding</h3>
                            <p>
                                Use bus QR verification to support
                                authorized student boarding.
                            </p>
                        </article>
                    </div>
                </section>

                <section className="landing-contact" id="contact">
                    <div className="landing-contact-content">
                        <div className="landing-contact-intro">
                            <span>GET IN TOUCH</span>

                            <h2>Need transportation assistance?</h2>

                            <p>
                                Have questions or need assistance? Feel free to
                                contact us through phone or email.
                            </p>
                        </div>

                        <div className="landing-contact-details">
                            <a
                                href="tel:01305628606"
                                className="landing-contact-link"
                            >
                                <span className="landing-contact-icon" aria-hidden="true">
                                    <svg {...iconProps}>
                                        <path d="M5 4h3.5l2 5-2.5 1.5a11 11 0 0 0 5.5 5.5l1.5-2.5 5 2V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
                                    </svg>
                                </span>

                                <span>
                                    <strong>Call Us</strong>
                                    <small>01305628606</small>
                                </span>
                            </a>

                            <a
                                href="mailto:tbk17916@gmail.com"
                                className="landing-contact-link"
                            >
                                <span className="landing-contact-icon" aria-hidden="true">
                                    <svg {...iconProps}>
                                        <rect x="3" y="5" width="18" height="14" rx="2" />
                                        <path d="m3 7 9 6 9-6" />
                                    </svg>
                                </span>

                                <span>
                                    <strong>Email Us</strong>
                                    <small>tbk17916@gmail.com</small>
                                </span>
                            </a>
                        </div>

                        <button
                            type="button"
                            onClick={onNavigateToLogin}
                        >
                            Access TransportX
                        </button>
                    </div>
                </section>
            </main>

            <footer className="landing-footer">
                <div className="landing-footer-main">
                    <div className="landing-footer-brand">
                        <img
                            src="/images/transportx-logo-optimized.webp"
                            alt=""
                            loading="lazy"
                        />

                        <div>
                            <h3>DIU TransportX</h3>
                            <p>
                                A Smart Transportation System for a
                                Smarter Campus.
                            </p>
                        </div>
                    </div>

                    <div className="landing-footer-links">
                        <h4>Explore</h4>

                        <button
                            type="button"
                            onClick={function () {
                                window.scrollTo({
                                    top: 0,
                                    behavior: getScrollBehavior()
                                });
                            }}
                        >
                            Home
                        </button>

                        <button
                            type="button"
                            onClick={function () {
                                scrollToSection("about");
                            }}
                        >
                            About
                        </button>

                        <button
                            type="button"
                            onClick={function () {
                                scrollToSection("contact");
                            }}
                        >
                            Contact
                        </button>
                    </div>

                    <div className="landing-footer-links">
                        <h4>Account</h4>

                        <button
                            type="button"
                            onClick={onNavigateToLogin}
                        >
                            Sign In
                        </button>

                        <button
                            type="button"
                            onClick={onNavigateToRegister}
                        >
                            Sign Up
                        </button>
                    </div>
                </div>

                <div className="landing-footer-bottom">
                    <p>
                        © {new Date().getFullYear()} DIU TransportX.
                        All rights reserved.
                    </p>

                    <p>Designed for a smarter campus journey.</p>
                </div>
            </footer>
        </div>
    );
}

export default LandingPage;
