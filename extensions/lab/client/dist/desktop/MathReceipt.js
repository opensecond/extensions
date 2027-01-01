import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { promptOf } from "../model.js";
import { previewTrace } from "../preview.js";
import { LabReceiptCard } from "./LabReceiptCard.js";
import { DEFAULT_LAB_DESKTOP_UI_KIT } from "./types.js";
export { promptOf };
/** Developer Mode: a quiet disclosure under a message's trace with the gates' math for the turn. */
export function MathReceipt({ messageId, chat, promptMessageId, host, ui = DEFAULT_LAB_DESKTOP_UI_KIT }) {
    const { Icon } = ui;
    const api = host?.api ?? null;
    const preview = host?.preview ?? false;
    const prompt = promptMessageId !== undefined ? promptMessageId : promptOf(chat, messageId);
    const [open, setOpen] = useState(false);
    const [receipts, setReceipts] = useState(null);
    const [error, setError] = useState(null);
    const target = prompt ?? messageId;
    useEffect(() => {
        if (!open)
            return undefined;
        const controller = new AbortController();
        Promise.resolve()
            .then(() => preview || !api ? previewTrace({ message: 412 }) : api.getTrace({ message: target, days: 90, limit: 20 }, controller.signal))
            .then((trace) => setReceipts(trace.receipts))
            .catch((err) => {
            if (!controller.signal.aborted)
                setError(err instanceof Error ? err.message : "Not read.");
        })
            .catch(() => undefined);
        return () => controller.abort();
    }, [open, api, preview, target]);
    return (_jsxs("section", { className: "lab-math", "data-testid": "math-receipt", children: [_jsxs("button", { type: "button", className: "lab-math-toggle", "aria-expanded": open, onClick: () => setOpen((v) => !v), children: [_jsx(Icon, { name: "activity", className: "lab-math-icon", "aria-hidden": "true" }), "Math receipt", _jsxs("span", { className: "lab-muted", children: ["message ", target] }), _jsx(Icon, { name: open ? "chevron-up" : "chevron-down", className: "lab-chevron", "aria-hidden": "true" })] }), open && (_jsxs("div", { className: "lab-math-body", children: [error && _jsx("p", { className: "lab-error", children: error }), !error && receipts === null && _jsx("p", { className: "lab-muted", children: "Reading\u2026" }), receipts?.length === 0 && _jsx("p", { className: "lab-muted", children: "No gate kept a receipt for this turn." }), receipts?.map((r) => (_jsx(LabReceiptCard, { receipt: r, defaultOpen: true, ui: ui }, r.id)))] }))] }));
}
