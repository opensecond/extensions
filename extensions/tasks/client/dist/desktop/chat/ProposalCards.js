import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { useState } from "react";
import { RADII, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost } from "../host.js";
import { DesktopButton, DesktopCard } from "../primitives.js";
import { TASKS_TOKENS } from "../theme.js";
/** Inline cards for assistant-proposed tasks/routines: Start or Not now, then Started · View thread or Skipped. */
export function ProposalCards({ message, roomId, host: hostProp, onSettled }) {
    const { api, ui, actions, isPreview } = useTasksDesktopHost(hostProp);
    const [busy, setBusy] = useState(null);
    const [localProposals, setLocalProposals] = useState({});
    const proposals = message.proposals ?? [];
    if (proposals.length === 0)
        return null;
    const settle = (proposal, action) => {
        if (busy !== null)
            return;
        setBusy(`${action}:${proposal.id}`);
        const run = async () => {
            if (isPreview || !api) {
                return action === "start"
                    ? { ...proposal, state: "started", taskKey: `T-${900 + proposal.id}`, threadRoom: roomId }
                    : { ...proposal, state: "dismissed" };
            }
            const reply = await api.proposals.settle(roomId, proposal.id, action);
            return reply.proposal;
        };
        run()
            .then((next) => {
            setLocalProposals((prev) => ({ ...prev, [next.id]: next }));
            onSettled?.(next);
            actions.refreshState?.(roomId).catch(() => undefined);
        })
            .catch(() => {
            ui.notify({ title: "Couldn't reach the server", tone: "danger" });
        })
            .finally(() => {
            setBusy(null);
        });
    };
    return (_jsx("div", { "data-testid": `proposal-cards-${message.id}`, style: { display: "flex", maxWidth: 520, flexDirection: "column", gap: 8 }, children: proposals.map((raw) => {
            const p = localProposals[raw.id] ?? raw;
            if (p.state === "dismissed") {
                return (_jsxs("p", { "data-testid": `proposal-skipped-${p.id}`, style: {
                        margin: 0,
                        fontSize: TYPOGRAPHY.caption.fontSize,
                        color: TASKS_TOKENS.textFaint,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                    }, children: ["Skipped \u00B7 ", p.title] }, p.id));
            }
            return (_jsxs(DesktopCard, { testId: `proposal-card-${p.id}`, style: { display: "flex", flexDirection: "column", gap: 4, padding: "10px 14px", borderRadius: RADII.lg }, children: [_jsxs("span", { style: {
                            fontSize: TYPOGRAPHY.micro.fontSize,
                            fontWeight: 600,
                            textTransform: "uppercase",
                            letterSpacing: "0.04em",
                            color: TASKS_TOKENS.textFaint,
                        }, children: ["Proposed ", p.kind === "routine" ? "routine" : "thread"] }), _jsx("div", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize, fontWeight: 600, color: TASKS_TOKENS.text }, children: p.title }), p.scope || p.summary ? (_jsx("div", { style: { fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: p.scope ?? p.summary })) : null, p.state === "started" ? (_jsx("div", { style: { paddingTop: 4 }, children: _jsx(DesktopButton, { variant: "link", testId: `proposal-open-${p.id}`, onClick: () => {
                                if (p.taskId != null && actions.openThread) {
                                    actions.openThread({ kind: "task", taskId: p.taskId, roomId });
                                }
                                else if (p.threadRoom != null) {
                                    if (actions.openThread) {
                                        actions.openThread({ kind: "threadRoom", threadRoomId: p.threadRoom, hostRoomId: roomId });
                                    }
                                    else {
                                        actions.openRoom(p.threadRoom);
                                    }
                                }
                                else {
                                    actions.openRoom(roomId);
                                }
                            }, children: "Started \u00B7 View thread \u2192" }) })) : (_jsxs("div", { style: { display: "flex", justifyContent: "flex-end", gap: 6, paddingTop: 6 }, children: [_jsx(DesktopButton, { variant: "ghost", testId: `proposal-dismiss-${p.id}`, disabled: busy !== null, onClick: () => settle(p, "dismiss"), children: "Not now" }), _jsx(DesktopButton, { variant: "primary", testId: `proposal-start-${p.id}`, disabled: busy !== null, onClick: () => settle(p, "start"), children: busy === `start:${p.id}` ? "Starting…" : "Start" })] }))] }, p.id));
        }) }));
}
