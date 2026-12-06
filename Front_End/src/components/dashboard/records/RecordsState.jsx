function RecordsState({ type, title, message, actionLabel, onAction }) {
    if (type === "loading") {
        return (
            <div
                className="rr-state rr-state-loading"
                role="status"
                aria-live="polite"
            >
                <span className="rr-spinner" aria-hidden="true"></span>
                <p className="rr-state-message">
                    {message || "Loading records..."}
                </p>
            </div>
        );
    }

    const isError = type === "error";

    return (
        <div
            className={
                isError
                    ? "rr-state rr-state-error"
                    : "rr-state rr-state-empty"
            }
            role={isError ? "alert" : undefined}
        >
            {title && <p className="rr-state-title">{title}</p>}

            {message && <p className="rr-state-message">{message}</p>}

            {actionLabel && onAction && (
                <button
                    type="button"
                    className="admin-edit-button"
                    onClick={onAction}
                >
                    {actionLabel}
                </button>
            )}
        </div>
    );
}

export default RecordsState;