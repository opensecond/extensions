import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { CastTile } from "./TeammateAvatar.js";
import { useAgentsDesktopHost, useAgentsDesktopUiKit } from "./types.js";
export const DEMO_RAISED_HANDS = [
    { id: "coder", name: "Coder", role: "coder", what: "found something", room: 11 },
    { id: "everyday", name: "Everyday", role: "everyday", what: "has a different view", room: 13 },
];
/**
 * Inline ask just above the composer when mentioning a teammate not yet in the chat.
 */
export function AddTeammateAsk({ name, role, channelLabel, onOnce, onAdd, ui: uiOverride }) {
    const { Button } = useAgentsDesktopUiKit(uiOverride);
    const title = channelLabel ? `Add ${name} to ${channelLabel}?` : `Invite ${name} to this thread?`;
    return (_jsxs("section", { role: "dialog", "aria-label": title, "data-testid": "mention-add-agent", className: "mx-auto mb-3 flex w-full max-w-column items-center gap-3.5 rounded-[18px] border border-[var(--eh-border-subtle)] bg-[var(--eh-sidebar-bg)] px-4 py-3.5", children: [_jsx(CastTile, { role: role, size: 36, radius: 11 }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("b", { className: "block text-list font-semibold text-[var(--eh-text)]", children: title }), _jsx("p", { className: "mt-0.5 text-meta text-[var(--eh-text-muted)]", children: channelLabel
                            ? "It will read this chat from now on and answer when you @ it. It won\u2019t see your other chats."
                            : "It joins as a guest here only, and answers when you @ it." })] }), _jsx(Button, { size: "sm", variant: "secondary", "data-testid": "mention-add-agent-once", onClick: onOnce, children: "Just this once" }), _jsx(Button, { size: "sm", variant: "yes", "data-testid": "mention-add-agent-confirm", onClick: onAdd, children: channelLabel ? `Yes, add ${name}` : `Yes, invite ${name}` })] }));
}
/**
 * Over the composer in a chat with several teammates (W4.3): the ask to add the teammate just
 * @mentioned, and the raised hands of teammates who have something to say and stay quiet until asked.
 */
export function MultiAgentDock({ roomName, hands = DEMO_RAISED_HANDS, host: hostOverride, ui: uiOverride }) {
    const host = useAgentsDesktopHost(hostOverride);
    const { Icon } = useAgentsDesktopUiKit(uiOverride);
    const [asking, setAsking] = useState(true);
    return (_jsxs("div", { className: "ma-dock", "data-testid": "multi-agent-dock", children: [asking && (_jsx(AddTeammateAsk, { name: "Guard", role: "guard", channelLabel: roomName, ui: uiOverride, onOnce: () => setAsking(false), onAdd: () => setAsking(false) })), _jsxs("div", { className: "ma-hands", role: "group", "aria-label": "Raised hands", "data-testid": "raised-hands", children: [_jsx("span", { className: "ma-hand-ic", "aria-hidden": "true", children: _jsx(Icon, { name: "hand", className: "h-[18px] w-[18px]" }) }), hands.map((h) => (_jsxs("button", { type: "button", className: "ma-chip face", "data-testid": `raised-hand-${h.id}`, onClick: () => host.openRoom?.(h.room), children: [_jsx(CastTile, { role: h.role, size: 22, radius: 7 }), _jsx("b", { children: h.name }), " ", h.what, " \u00B7 ", _jsx("u", { children: "Hear it" })] }, h.id))), _jsx("span", { className: "ma-quiet", children: "Quiet until you ask" })] })] }));
}
