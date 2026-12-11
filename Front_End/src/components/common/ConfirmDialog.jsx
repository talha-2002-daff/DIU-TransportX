import { useCallback, useEffect, useRef, useState } from "react";
import { ConfirmContext } from "./useConfirm.js";

// Shared, accessible replacement for window.confirm().
// Usage (see useConfirm.js): const confirm = useConfirm(); if (!(await confirm({ message }))) return;
// Resolves true only for the confirm button; Escape, backdrop click and Cancel resolve false.
function ConfirmDialog({ request, onResolve }) {
    const dialogRef = useRef(null);
    const cancelRef = useRef(null);

    useEffect(function () {
        const dialog = dialogRef.current;
        if (!dialog || !request) return undefined;

        const previouslyFocused = document.activeElement;
        if (!dialog.open) dialog.showModal();
        // Safe default: focus the non-destructive choice.
        cancelRef.current?.focus();

        return function () {
            if (dialog.open) dialog.close();
            if (previouslyFocused && typeof previouslyFocused.focus === "function" && previouslyFocused.isConnected) {
                previouslyFocused.focus();
            }
        };
    }, [request]);

    if (!request) return null;

    const {
        title = "Please confirm",
        message,
        confirmLabel = "Confirm",
        cancelLabel = "Cancel",
        tone = "danger"
    } = request;

    return (
        <dialog
            ref={dialogRef}
            className="txd-dialog txd-confirm"
            aria-labelledby="txd-confirm-title"
            aria-describedby="txd-confirm-message"
            onCancel={function (event) {
                event.preventDefault();
                onResolve(false);
            }}
            onClick={function (event) {
                if (event.target === dialogRef.current) onResolve(false);
            }}
        >
            <div className="txd-dialog-body">
                <h2 id="txd-confirm-title" className="txd-dialog-title">{title}</h2>
                <p id="txd-confirm-message" className="txd-dialog-message">{message}</p>
                <div className="txd-dialog-actions">
                    <button
                        ref={cancelRef}
                        type="button"
                        className="txd-btn txd-btn--secondary"
                        data-confirm="no"
                        onClick={function () { onResolve(false); }}
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        className={`txd-btn ${tone === "danger" ? "txd-btn--danger" : "txd-btn--primary"}`}
                        data-confirm="yes"
                        onClick={function () { onResolve(true); }}
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </dialog>
    );
}

export function ConfirmProvider({ children }) {
    const [request, setRequest] = useState(null);
    const resolverRef = useRef(null);

    const confirm = useCallback(function (options) {
        return new Promise(function (resolve) {
            // A new request supersedes an unanswered one (treated as "no").
            if (resolverRef.current) resolverRef.current(false);
            resolverRef.current = resolve;
            setRequest(typeof options === "string" ? { message: options } : options);
        });
    }, []);

    const handleResolve = useCallback(function (value) {
        const resolve = resolverRef.current;
        resolverRef.current = null;
        setRequest(null);
        if (resolve) resolve(value);
    }, []);

    // If the provider unmounts (e.g. logout) while a dialog is open, answer "no".
    useEffect(function () {
        return function () {
            if (resolverRef.current) resolverRef.current(false);
        };
    }, []);

    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            <ConfirmDialog request={request} onResolve={handleResolve} />
        </ConfirmContext.Provider>
    );
}

export default ConfirmDialog;
