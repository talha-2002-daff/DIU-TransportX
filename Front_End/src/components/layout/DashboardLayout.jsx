import { useEffect, useRef, useState } from "react";
import Navbar from "./Navbar.jsx";
import Sidebar from "./Sidebar.jsx";
import DashboardFooter from "./DashboardFooter.jsx";
import { prefersReducedMotion } from "./dashboardNav.js";

const DESKTOP_QUERY = "(min-width: 1024px)";

function useIsDesktop() {
    const [isDesktop, setIsDesktop] = useState(function () {
        return typeof window.matchMedia === "function"
            ? window.matchMedia(DESKTOP_QUERY).matches
            : true;
    });

    useEffect(function () {
        if (typeof window.matchMedia !== "function") return undefined;
        const query = window.matchMedia(DESKTOP_QUERY);
        const update = function () { setIsDesktop(query.matches); };
        query.addEventListener("change", update);
        return function () { query.removeEventListener("change", update); };
    }, []);

    return isDesktop;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Shared dashboard shell: skip link, top bar, optional sidebar/drawer, <main>, footer.
// navGroups/activeNavId/onNavigate are optional; without them the shell renders no navigation.
function DashboardLayout({ user, onLogout, portalLabel, navGroups, activeNavId, onNavigate, children }) {
    const hasNav = Array.isArray(navGroups) && navGroups.length > 0;
    const isDesktop = useIsDesktop();
    const [drawerOpen, setDrawerOpen] = useState(false);
    const drawerVisible = hasNav && !isDesktop && drawerOpen;

    const menuButtonRef = useRef(null);
    const drawerRef = useRef(null);
    const mainRef = useRef(null);
    const restoreFocusRef = useRef(false);
    const previousNavIdRef = useRef(activeNavId);

    // Widening to the sidebar breakpoint closes the drawer, so it does not
    // reappear when the window is narrowed again. State is set from the
    // media-query listener (an external event), not from the effect body.
    useEffect(function () {
        if (typeof window.matchMedia !== "function") return undefined;
        const query = window.matchMedia(DESKTOP_QUERY);
        const closeOnDesktop = function () {
            if (query.matches) setDrawerOpen(false);
        };
        query.addEventListener("change", closeOnDesktop);
        return function () { query.removeEventListener("change", closeOnDesktop); };
    }, []);

    // Drawer: move focus in, trap Tab, close on Escape, lock page scroll; restore focus on close.
    useEffect(function () {
        if (!drawerVisible) {
            if (restoreFocusRef.current) {
                restoreFocusRef.current = false;
                menuButtonRef.current?.focus();
            }
            return undefined;
        }

        const drawer = drawerRef.current;
        const current = drawer?.querySelector('[aria-current="page"]');
        (current || drawer?.querySelector(FOCUSABLE))?.focus();

        function handleKeyDown(event) {
            if (event.key === "Escape") {
                event.preventDefault();
                restoreFocusRef.current = true;
                setDrawerOpen(false);
                return;
            }
            if (event.key !== "Tab" || !drawer) return;
            const items = [...drawer.querySelectorAll(FOCUSABLE)];
            if (items.length === 0) return;
            const first = items[0];
            const last = items[items.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        document.addEventListener("keydown", handleKeyDown);

        return function () {
            document.removeEventListener("keydown", handleKeyDown);
            document.body.style.overflow = previousOverflow;
        };
    }, [drawerVisible]);

    // After a section change, move focus to the visible page heading
    // (inactive sections stay mounted but hidden, so skip hidden headings).
    useEffect(function () {
        if (previousNavIdRef.current === activeNavId) return;
        previousNavIdRef.current = activeNavId;
        const frame = window.requestAnimationFrame(function () {
            const headings = mainRef.current ? [...mainRef.current.querySelectorAll("h1")] : [];
            const heading = headings.find(function (element) {
                return element.getClientRects().length > 0;
            });
            if (!heading) return;
            if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
            heading.focus({ preventScroll: true });
        });
        return function () { window.cancelAnimationFrame(frame); };
    }, [activeNavId]);

    function closeDrawer() {
        restoreFocusRef.current = true;
        setDrawerOpen(false);
    }

    function handleNavigate(id) {
        // Focus goes to the new heading, not back to the menu button.
        restoreFocusRef.current = false;
        setDrawerOpen(false);
        if (onNavigate) onNavigate(id);
    }

    function handleSkip(event) {
        event.preventDefault();
        mainRef.current?.focus({ preventScroll: true });
        mainRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    }

    return (
        <div className={`txd-shell${hasNav ? " txd-shell--with-nav" : ""}`}>
            <a className="txd-skip-link" href="#txd-main" onClick={handleSkip}>
                Skip to main content
            </a>

            <div className="txd-navbar-slot" inert={drawerVisible ? true : undefined}>
                <Navbar
                    portalLabel={portalLabel}
                    userName={user?.name}
                    onLogout={onLogout}
                    hasNav={hasNav}
                    drawerOpen={drawerVisible}
                    onOpenDrawer={function () { setDrawerOpen(true); }}
                    menuButtonRef={menuButtonRef}
                />
            </div>

            <div className="txd-body">
                {hasNav && (
                    <Sidebar
                        groups={navGroups}
                        activeId={activeNavId}
                        onNavigate={handleNavigate}
                        isDesktop={isDesktop}
                        open={drawerVisible}
                        onClose={closeDrawer}
                        drawerRef={drawerRef}
                        portalLabel={portalLabel}
                    />
                )}

                <div className="txd-main-col" inert={drawerVisible ? true : undefined}>
                    <main id="txd-main" ref={mainRef} className="txd-main" tabIndex={-1}>
                        {children}
                    </main>
                    <DashboardFooter />
                </div>
            </div>
        </div>
    );
}

export default DashboardLayout;
