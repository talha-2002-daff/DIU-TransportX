import { createContext, useContext } from "react";

// Context shared by ConfirmProvider (ConfirmDialog.jsx) and useConfirm().
export const ConfirmContext = createContext(null);

// Falls back to the native dialog when rendered outside a ConfirmProvider.
function nativeConfirm(options) {
    const message = typeof options === "string" ? options : options?.message;
    return Promise.resolve(window.confirm(message));
}

// const confirm = useConfirm(); if (!(await confirm({ message }))) return;
export function useConfirm() {
    return useContext(ConfirmContext) || nativeConfirm;
}
