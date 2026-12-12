import Icon from "../common/Icon.jsx";

// Dashboard top bar: menu button (below 1024px, only when there is navigation), brand, portal label, user, log out.
function Navbar({ portalLabel, userName, onLogout, hasNav, drawerOpen, onOpenDrawer, menuButtonRef }) {
    const displayName = userName || "User";

    return (
        <header className="txd-navbar">
            <div className="txd-navbar-start">
                {hasNav && (
                    <button
                        ref={menuButtonRef}
                        type="button"
                        className="txd-icon-btn txd-menu-btn"
                        aria-label="Open navigation menu"
                        aria-expanded={drawerOpen}
                        aria-controls="txd-nav"
                        onClick={onOpenDrawer}
                    >
                        <Icon name="menu" size={22} />
                    </button>
                )}

                <div className="txd-brand">
                    <img
                        className="txd-brand-logo"
                        src="/images/transportx-logo-optimized.webp"
                        width="54"
                        height="36"
                        alt=""
                    />
                    <span className="txd-brand-text">
                        <span className="txd-brand-name">DIU TransportX</span>
                        <span className="txd-brand-portal">{portalLabel}</span>
                    </span>
                </div>
            </div>

            <div className="txd-navbar-end">
                <div className="txd-user">
                    <span className="txd-avatar" aria-hidden="true">
                        {displayName.trim().charAt(0).toUpperCase() || "U"}
                    </span>
                    <span className="txd-user-name">{displayName}</span>
                </div>

                <button type="button" className="txd-btn txd-btn--inverse txd-btn--sm txd-logout" onClick={onLogout}>
                    <Icon name="logout" size={18} />
                    <span>Log out</span>
                </button>
            </div>
        </header>
    );
}

export default Navbar;
