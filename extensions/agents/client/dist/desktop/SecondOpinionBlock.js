import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { castRoleFor } from "./cast.js";
import { CastTile } from "./TeammateAvatar.js";
import { useAgentsDesktopHost, useAgentsDesktopUiKit } from "./types.js";
/**
 * The chips under an answer ("Second opinion", "Why?") and the second opinion they open. Both views stay in the thread;
 * going with one says so in the chat.
 */
export function SecondOpinionCard({ block, roomId, host: hostOverride, ui: uiOverride }) {
    const host = useAgentsDesktopHost(hostOverride);
    const { Icon, Markdown } = useAgentsDesktopUiKit(uiOverride);
    const lead = host.state?.emberName?.name?.trim() || "OpenSecond";
    const [open, setOpen] = useState(true);
    const [chosen, setChosen] = useState(null);
    const who = block.teammate.name;
    const send = (text) => {
        void Promise.resolve(host.sendPrompt?.(roomId, text)).catch(() => undefined);
    };
    const go = (name) => {
        setChosen(name);
        send(name === lead ? `Let\u2019s go with your answer, ${lead}.` : `Let\u2019s go with ${name}\u2019s view.`);
    };
    return (_jsxs("div", { "data-testid": "second-opinion", children: [_jsxs("div", { className: "ma-chips", children: [_jsxs("button", { type: "button", className: "ma-chip", "aria-expanded": open, "data-testid": "second-opinion-toggle", onClick: () => setOpen((o) => !o), children: [_jsx(Icon, { name: "users", className: "h-4 w-4", "aria-hidden": "true" }), _jsx("b", { children: "Second opinion" })] }), _jsxs("button", { type: "button", className: "ma-chip", "data-testid": "second-opinion-why", onClick: () => send("Why?"), children: [_jsx(Icon, { name: "sparkles", className: "h-4 w-4", "aria-hidden": "true" }), _jsx("u", { children: "Why?" })] })] }), open && (_jsxs("section", { className: "ma-card", "aria-label": `Second opinion from ${who}`, children: [_jsxs("div", { className: "ma-card-h", children: [_jsx(CastTile, { role: castRoleFor(block.teammate), size: 24, radius: 7 }), _jsxs("b", { children: ["Second opinion from ", who] }), block.askedBy && _jsxs("span", { children: ["asked by ", block.askedBy] })] }), _jsx("div", { className: "ma-card-body", children: _jsx(Markdown, { source: block.text }) }), _jsxs("div", { className: "ma-acts", children: [_jsxs("button", { type: "button", className: "ma-btn", "aria-pressed": chosen === lead, "data-testid": "second-opinion-lead", onClick: () => go(lead), children: ["Go with ", lead] }), _jsxs("button", { type: "button", className: "ma-btn", "aria-pressed": chosen === who, "data-testid": "second-opinion-teammate", onClick: () => go(who), children: ["Go with ", who] }), _jsx("span", { children: "Both stay in the thread" })] })] }))] }));
}
