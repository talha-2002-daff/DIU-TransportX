// Label + control + hint/error wiring. children is a function receiving the ids to spread on the control.
function FormField({ id, label, hint, error, required = false, children }) {
    const hintId = hint ? `${id}-hint` : undefined;
    const errorId = error ? `${id}-error` : undefined;
    const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

    return (
        <div className={`txd-field${error ? " txd-field--invalid" : ""}`}>
            <label className="txd-field-label" htmlFor={id}>
                {label}
                {required && <span className="txd-field-required" aria-hidden="true"> *</span>}
            </label>
            {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined, required })}
            {hint && <p id={hintId} className="txd-field-hint">{hint}</p>}
            {error && <p id={errorId} className="txd-field-error">{error}</p>}
        </div>
    );
}

export default FormField;
