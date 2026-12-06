import { useEffect, useRef, useState } from "react";
import {
    getRequestErrorMessage,
    isAbortError
} from "../../../services/adminRecordsService.js";

function saveBlobAsFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(function () {
        URL.revokeObjectURL(url);
    }, 1000);
}

function ExportCsvButton({ download, disabled }) {
    const [state, setState] = useState({
        busy: false,
        error: ""
    });
    const controllerRef = useRef(null);

    useEffect(function () {
        return function () {
            if (controllerRef.current) {
                controllerRef.current.abort();
            }
        };
    }, []);

    async function handleExport() {
        if (controllerRef.current) {
            controllerRef.current.abort();
        }

        const controller = new AbortController();

        controllerRef.current = controller;
        setState({ busy: true, error: "" });

        try {
            const file = await download(controller.signal);

            if (controller.signal.aborted) {
                return;
            }

            saveBlobAsFile(file.blob, file.filename);
            setState({ busy: false, error: "" });
        } catch (exportError) {
            if (isAbortError(exportError) || controller.signal.aborted) {
                return;
            }

            setState({
                busy: false,
                error: getRequestErrorMessage(exportError)
            });
        }
    }

    return (
        <div className="rr-export">
            <button
                type="button"
                className="admin-edit-button"
                onClick={handleExport}
                disabled={disabled || state.busy}
            >
                {state.busy ? "Exporting..." : "Export CSV"}
            </button>

            {state.error && (
                <p className="rr-field-error" role="alert">
                    Export failed: {state.error}
                </p>
            )}
        </div>
    );
}

export default ExportCsvButton;