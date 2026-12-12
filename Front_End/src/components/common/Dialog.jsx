import { useEffect, useRef } from "react";
import Icon from "./Icon.jsx";

// Generic modal built on the native <dialog> (focus trap, Escape and top layer come from the browser).
function Dialog({ open, title, onClose, children, actions, size = "md" }) {
    const dialogRef = useRef(null);

    useEffect(function () {
        const dialog = dialogRef.current;
        if (!dialog) return undefined;
        if (!open) return undefined;

        const previouslyFocused = document.activeElement;
        if (!dialog.open) dialog.showModal();

        return function () {
            if (dialog.open) dialog.close();
            if (previouslyFocused?.isConnected) previouslyFocused.focus();
        };
    }, [open]);

    if (!open) return null;

    return (
        <dialog
            ref={dialogRef}
            className={`txd-dialog txd-dialog--${size}`}
            aria-labelledby="txd-dialog-title"
            onCancel={function (event) { event.preventDefault(); onClose(); }}
            onClick={function (event) { if (event.target === dialogRef.current) onClose(); }}
        >
            <div className="txd-dialog-body">
                <div className="txd-dialog-header">
                    <h2 id="txd-dialog-title" className="txd-dialog-title">{title}</h2>
                    <button type="button" className="txd-icon-btn" onClick={onClose} aria-label="Close dialog">
                        <Icon name="close" />
                    </button>
                </div>
                <div className="txd-dialog-content">{children}</div>
                {actions && <div className="txd-dialog-actions">{actions}</div>}
            </div>
        </dialog>
    );
}

export default Dialog;
