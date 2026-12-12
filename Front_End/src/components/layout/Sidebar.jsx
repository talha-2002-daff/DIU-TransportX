import Icon from "../common/Icon.jsx";

// One navigation landmark: a sticky sidebar at >= 1024px, an off-canvas drawer below.
function Sidebar({ groups, activeId, onNavigate, isDesktop, open, onClose, drawerRef, portalLabel }) {
    const hiddenDrawer = !isDesktop && !open;

    return (
        <>
            {!isDesktop && open && (
                <div className="txd-drawer-backdrop" onClick={onClose} aria-hidden="true" />
            )}

            <aside
                ref={drawerRef}
                className={`txd-sidebar${!isDesktop ? " txd-sidebar--drawer" : ""}${open ? " is-open" : ""}`}
                inert={hiddenDrawer ? true : undefined}
                aria-hidden={hiddenDrawer ? true : undefined}
                role={!isDesktop && open ? "dialog" : undefined}
                aria-modal={!isDesktop && open ? true : undefined}
                aria-label={!isDesktop && open ? "Navigation menu" : undefined}
            >
                {!isDesktop && (
                    <div className="txd-drawer-header">
                        <span className="txd-drawer-title">{portalLabel}</span>
                        <button type="button" className="txd-icon-btn" onClick={onClose} aria-label="Close navigation menu">
                            <Icon name="close" size={22} />
                        </button>
                    </div>
                )}

                <nav id="txd-nav" className="txd-nav" aria-label="Dashboard">
                    {groups.map(function (group) {
                        return (
                            <div className="txd-nav-group" key={group.group}>
                                <p className="txd-nav-group-label">{group.group}</p>
                                <ul>
                                    {group.items.map(function (item) {
                                        const active = item.id === activeId;
                                        return (
                                            <li key={item.id}>
                                                <button
                                                    type="button"
                                                    className={`txd-nav-item${active ? " is-active" : ""}`}
                                                    aria-current={active ? "page" : undefined}
                                                    onClick={function () { onNavigate(item.id); }}
                                                >
                                                    <Icon name={item.icon} />
                                                    <span>{item.label}</span>
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        );
                    })}
                </nav>
            </aside>
        </>
    );
}

export default Sidebar;
