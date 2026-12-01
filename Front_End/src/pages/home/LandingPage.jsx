
import "../../styles/landing.css";

function LandingPage({ onNavigateToLogin, onNavigateToRegister }) {
    function scrollToSection(sectionId) {
        const section = document.getElementById(sectionId);

        if (section) {
            section.scrollIntoView({
                behavior: "smooth"
            });
        }
    }

    return (
        <main className="landing-page">
            <header className="landing-navbar">
                <a
                    href="#home"
                    className="landing-brand"
                    onClick={function (event) {
                        event.preventDefault();
                        window.scrollTo({
                            top: 0,
                            behavior: "smooth"
                        });
                    }}
                >
                    <img
                        src="/images/transportx-logo.png"
                        alt="DIU TransportX logo"
                    />

                    <span>DIU TransportX</span>
                </a>

                <nav className="landing-navigation">
                    <button
                        type="button"
                        className="landing-nav-link active"
                        onClick={function () {
                            window.scrollTo({
                                top: 0,
                                behavior: "smooth"
                            });
                        }}
                    >
                        Home
                    </button>

                    <button
                        type="button"
                        className="landing-nav-link"
                        onClick={function () {
                            scrollToSection("about");
                        }}
                    >
                        About
                    </button>

                    <button
                        type="button"
                        className="landing-nav-link"
                        onClick={function () {
                            scrollToSection("contact");
                        }}
                    >
                        Contact
                    </button>
                </nav>

                <div className="landing-auth-actions">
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

            <section className="landing-hero" id="home">
                <img
                    className="landing-hero-background"
                    src="/images/Background.png"
                    alt="Daffodil International University campus"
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
                        <div className="landing-feature-icon">⌖</div>
                        <h3>Live Bus Tracking</h3>
                        <p>
                            View bus locations on an interactive map
                            and follow their journeys.
                        </p>
                    </article>

                    <article className="landing-feature-card">
                        <div className="landing-feature-icon">▦</div>
                        <h3>Bus Information</h3>
                        <p>
                            Access bus, route and schedule information
                            from one place.
                        </p>
                    </article>

                    <article className="landing-feature-card">
                        <div className="landing-feature-icon">✓</div>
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
                    <span>GET IN TOUCH</span>

                    <h2>Need transportation assistance?</h2>

                    <p>
                        Have questions or need assistance? Feel free to
                        contact us through phone or email.
                    </p>

                    <div className="landing-contact-details">
                        <a
                            href="tel:01305628606"
                            className="landing-contact-link"
                        >
                            <span className="landing-contact-icon">
                                ☎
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
                            <span className="landing-contact-icon">
                                ✉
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

            <footer className="landing-footer">
                <div className="landing-footer-main">
                    <div className="landing-footer-brand">
                        <img
                            src="/images/transportx-logo.png"
                            alt="DIU TransportX logo"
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
                                    behavior: "smooth"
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
        </main>
    );
}

export default LandingPage;
