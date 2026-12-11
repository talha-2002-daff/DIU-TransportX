import Icon from "./Icon.jsx";

// Inline success / error / info / warning message. Errors are announced assertively.
function DashboardFeedback({ tone = "info", children, onDismiss }) {
    if (!children) return null;
    const icon = tone === "success" ? "check" : tone === "error" || tone === "warning" ? "alert" : "info";

    return (
        <div className={`txd-feedback txd-feedback--${tone}`} role={tone === "error" ? "alert" : "status"}>
            <Icon name={icon} size={20} />
            <div className="txd-feedback-text">{children}</div>
            {onDismiss && (
                <button type="button" className="txd-feedback-dismiss" onClick={onDismiss} aria-label="Dismiss message">
                    <Icon name="close" size={18} />
                </button>
            )}
        </div>
    );
}

export default DashboardFeedback;
