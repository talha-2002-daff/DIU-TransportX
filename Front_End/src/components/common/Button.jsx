import Icon from "./Icon.jsx";

// Dashboard button. variant: primary | secondary | ghost | danger | inverse; size: md | sm.
function Button({
    variant = "primary",
    size = "md",
    icon,
    iconPosition = "start",
    loading = false,
    className = "",
    children,
    type = "button",
    disabled,
    ...rest
}) {
    const classes = [
        "txd-btn",
        `txd-btn--${variant}`,
        size === "sm" ? "txd-btn--sm" : "",
        className
    ].filter(Boolean).join(" ");

    return (
        <button
            type={type}
            className={classes}
            disabled={disabled || loading}
            aria-busy={loading || undefined}
            {...rest}
        >
            {loading && <span className="txd-spinner" aria-hidden="true" />}
            {!loading && icon && iconPosition === "start" && <Icon name={icon} size={18} />}
            <span>{children}</span>
            {!loading && icon && iconPosition === "end" && <Icon name={icon} size={18} />}
        </button>
    );
}

export default Button;
