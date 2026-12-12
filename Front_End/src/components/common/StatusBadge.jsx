// Status pill that always carries a text label (never colour alone).
function StatusBadge({ tone = "neutral", children }) {
    return (
        <span className={`txd-badge txd-badge--${tone}`}>
            <span className="txd-badge-dot" aria-hidden="true" />
            {children}
        </span>
    );
}

export default StatusBadge;
