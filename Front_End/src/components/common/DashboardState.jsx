import Icon from "./Icon.jsx";

// Loading / empty / error placeholder for a page or a section.
// variant: loading | empty | error. "action" is an optional element (e.g. a Button).
function DashboardState({ variant = "empty", title, message, action, compact = false }) {
    const isError = variant === "error";
    const isLoading = variant === "loading";

    return (
        <div
            className={`txd-state txd-state--${variant}${compact ? " txd-state--compact" : ""}`}
            role={isError ? "alert" : isLoading ? "status" : undefined}
        >
            {isLoading
                ? <span className="txd-spinner txd-spinner--lg" aria-hidden="true" />
                : <Icon name={isError ? "alert" : "info"} size={28} className="txd-state-icon" />}
            {title && <p className="txd-state-title">{title}</p>}
            {message && <p className="txd-state-message">{message}</p>}
            {action && <div className="txd-state-action">{action}</div>}
        </div>
    );
}

export default DashboardState;
