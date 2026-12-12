import Icon from "./Icon.jsx";

// Single metric tile. tone: neutral | success | warning | error | info.
function StatCard({ label, value, hint, icon, tone = "neutral" }) {
    return (
        <div className={`txd-stat txd-stat--${tone}`}>
            {icon && <span className="txd-stat-icon"><Icon name={icon} /></span>}
            <div>
                <p className="txd-stat-label">{label}</p>
                <p className="txd-stat-value">{value}</p>
                {hint && <p className="txd-stat-hint">{hint}</p>}
            </div>
        </div>
    );
}

export default StatCard;
