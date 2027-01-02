import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { useState } from "react";
import { castRoleFor } from "./cast.js";
import { LeadStar, SpaceIcon } from "./SpaceTeammateList.js";
import { CORE_LOCKED_POLICIES, MONTHLY_LIMIT_PRESETS, adjustTeammatePrompt, approvalsSummary, formatCompactUsd, humanRoleSummary, monthlyLimitSummary, waitingSummaryOf, } from "./spaceTeammates.js";
import { PolicySelectRows, TeammateAdvancedView } from "./TeammateAdvancedView.js";
import { BotIconMark, CastTile } from "./TeammateAvatar.js";
import { cn, useAgentsDesktopUiKit } from "./types.js";
export { PolicySelectRows };
const PILL = "inline-flex h-[34px] items-center gap-1.5 rounded-full border border-[var(--eh-border)] bg-[var(--eh-surface-raised)] px-3 text-list";
const ROW = "flex items-center justify-between gap-2";
const inkFg = { color: "var(--eh-cta-fg)" };
function SubHead({ name, title, onBack }) {
    return (_jsxs("div", { className: ROW, children: [_jsxs("button", { type: "button", className: "wk-xs wk-mt", onClick: onBack, children: ["\u2190 Back to ", name] }), _jsx("span", { className: "wk-xs font-semibold", children: title })] }));
}
function SummaryRow({ icon, title, sub, testId, onClick, ui: uiOverride, }) {
    const { Icon } = useAgentsDesktopUiKit(uiOverride);
    return (_jsxs("button", { type: "button", "data-testid": testId, onClick: onClick, className: "flex w-full items-center gap-3.5 px-4 py-3.5 text-left hover:bg-[var(--eh-hover)]", children: [_jsx("span", { className: "grid h-9 w-9 shrink-0 place-items-center rounded-[11px] border border-[var(--eh-border-subtle)] bg-[var(--eh-card-bg)]", children: _jsx(Icon, { name: icon, className: "h-4 w-4", "aria-hidden": "true" }) }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("div", { className: "text-row font-semibold", children: title }), _jsx("div", { className: "wk-xs wk-mt truncate", children: sub })] }), _jsx(Icon, { name: "chevron-right", className: "wk-ft h-4 w-4 shrink-0", "aria-hidden": "true" })] }));
}
/** Calm minimal Teammate profile matching W11.4L/D (bare on glowing canvas in split view, carded inside Drawer/Settings). */
export function TeammateProfilePanel(p) {
    const { agent, room, spaceName, isPersonalSpace = agent.id === "main" || (agent.homeSpace ?? 1) === 1, bare = false, chief, policies, approvers, busy = false, ops, host, ui: uiOverride, } = p;
    const { Badge, Button, Icon, Input, Switch } = useAgentsDesktopUiKit(uiOverride);
    const [sub, setSub] = useState("home");
    const isMain = agent.id === "main";
    const savedLimit = agent.budget?.limitCents ?? agent.budgetLimitCents ?? null;
    const spent = agent.budget?.subtreeSpentCents ?? agent.budgetSpentCents ?? 0;
    const isPreset = MONTHLY_LIMIT_PRESETS.some((x) => x.cents === savedLimit);
    const [custom, setCustom] = useState(!isPreset && savedLimit !== null);
    const [limitCents, setLimitCents] = useState(savedLimit);
    const [draft, setDraft] = useState(savedLimit != null ? String(savedLimit / 100) : "");
    const waiting = waitingSummaryOf(agent, room);
    const home = () => setSub("home");
    if (sub === "advanced") {
        return (_jsx("div", { className: bare ? "w-full max-w-[560px]" : undefined, children: _jsx(TeammateAdvancedView, { ...p, host: host, ui: uiOverride, onBack: home }) }));
    }
    if (sub === "approvals") {
        return (_jsxs("div", { "data-testid": "teammate-approvals-view", className: cn("tm-sec gap-4 p-5", bare && "w-full max-w-[460px]"), children: [_jsx(SubHead, { name: agent.name, title: "Approvals", onBack: home }), (agent.pendingApprovals ?? 0) > 0 && (_jsxs(Button, { size: "sm", variant: "primary", style: inkFg, onClick: ops.history, children: ["Review ", agent.pendingApprovals, " waiting for your OK"] })), _jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("span", { className: "wk-lbl", children: "Always asks you" }), _jsx("div", { className: "overflow-hidden rounded-[12px] border border-[var(--eh-border-subtle)] bg-[var(--eh-surface)]", children: CORE_LOCKED_POLICIES.map((x, i) => (_jsxs("div", { className: cn(ROW, "wk-xs px-3 py-2", i > 0 && "border-t border-[var(--eh-border-subtle)]"), children: [_jsx("span", { children: x.label }), _jsx(Badge, { tone: "neutral", children: "Always you" })] }, x.kind))) })] }), !isMain && (_jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("span", { className: "wk-lbl", children: "Other actions" }), _jsx(PolicySelectRows, { policies: policies, approvers: approvers, onSave: ops.policy, ui: uiOverride })] }))] }));
    }
    if (sub === "limit") {
        const save = () => {
            if (!custom) {
                ops.limit(limitCents);
                return home();
            }
            const clean = draft.trim();
            const parsed = Number(clean);
            if (!clean || (Number.isFinite(parsed) && parsed >= 0)) {
                ops.limit(clean ? Math.round(parsed * 100) : null);
                home();
            }
        };
        const presets = [
            ...MONTHLY_LIMIT_PRESETS.map((x) => ({ ...x, testId: `limit-preset-${x.cents ?? "none"}` })),
            { label: "Custom", cents: "custom", testId: "limit-preset-custom" },
        ];
        return (_jsxs("div", { "data-testid": "teammate-limit-view", className: cn("tm-sec gap-4 p-5", bare && "w-full max-w-[460px]"), children: [_jsx(SubHead, { name: agent.name, title: "Monthly limit", onBack: home }), spent > 0 && (_jsxs("div", { className: cn(ROW, "wk-meta rounded-[12px] border border-[var(--eh-border-subtle)] bg-[var(--eh-surface)] px-3.5 py-2.5"), children: [_jsx("span", { className: "wk-mt", children: "Used this month" }), _jsx("span", { className: "wk-num font-semibold", children: formatCompactUsd(spent) })] })), _jsx("div", { className: "flex flex-wrap gap-2", children: presets.map((x) => {
                        const on = x.cents === "custom" ? custom : !custom && limitCents === x.cents;
                        return (_jsx("button", { type: "button", "data-testid": x.testId, onClick: () => (x.cents === "custom" ? setCustom(true) : (setCustom(false), setLimitCents(x.cents))), className: cn("wk-xs rounded-full border px-3 py-1 font-semibold", on ? "border-[var(--eh-text)] bg-[var(--eh-text)]" : "wk-mt border-[var(--eh-border)] bg-[var(--eh-surface)]"), style: on ? inkFg : undefined, children: x.label }, x.testId));
                    }) }), custom && (_jsx(Input, { label: "Monthly limit (USD)", "data-testid": "teammate-limit-input", value: draft, onChange: (e) => setDraft(e.target.value), placeholder: "e.g. 40" })), _jsx("p", { className: "wk-xs wk-mt", children: "Pauses automatically and asks you if the monthly limit is reached." }), _jsx(Button, { size: "sm", variant: "primary", style: inkFg, "data-testid": "teammate-limit-save", disabled: busy, onClick: save, children: "Save limit" })] }));
    }
    return (_jsxs("div", { "data-testid": "teammate-profile", className: cn("relative z-10 flex w-full flex-col items-center", bare ? "max-w-[460px]" : "tm-sec p-6"), children: [_jsxs("div", { className: "flex flex-col items-center gap-3 text-center", children: [_jsxs("span", { className: cn("relative", !agent.enabled && "opacity-75"), children: [_jsx(CastTile, { role: isMain ? "lead" : castRoleFor({ id: agent.id, name: agent.name }), size: 80, radius: 22, state: !agent.enabled ? "resting" : "idle" }), isMain && _jsx(LeadStar, {})] }), _jsx("h2", { className: "text-screen-title mt-1 font-bold tracking-[-0.03em]", children: agent.name }), _jsxs("div", { className: "flex flex-wrap items-center justify-center gap-2", children: [_jsxs("span", { "data-testid": "teammate-space-pill", className: cn(PILL, "wk-mt"), children: [_jsx(SpaceIcon, { personal: isPersonalSpace }), _jsx("span", { children: spaceName })] }), _jsxs("div", { className: cn(PILL, "tm-sw pr-2", agent.enabled && "font-semibold"), children: [_jsx("span", { "aria-hidden": "true", className: cn("wk-dot", agent.enabled && "ok") }), _jsx("span", { children: agent.enabled ? "Active" : "Paused" }), !isMain && (_jsx(Switch, { "data-testid": "teammate-active-switch", checked: agent.enabled, onCheckedChange: ops.toggle, "aria-label": `Enable ${agent.name}` }))] })] }), _jsx("p", { className: "wk-meta wk-mt max-w-[340px]", children: humanRoleSummary(agent, spaceName) })] }), waiting && (_jsxs("button", { type: "button", "data-testid": "teammate-waiting-banner", className: "wk-sunbox mt-4 inline-flex max-w-full items-center gap-2 rounded-full px-4 py-2 text-list text-[var(--eh-sun-text)]", onClick: ops.history, children: [_jsx("span", { "aria-hidden": "true", className: "wk-dot sun" }), _jsxs("span", { className: "truncate", children: [_jsx("b", { children: waiting.label }), waiting.detail && _jsxs("span", { className: "opacity-85", children: [" \u00B7 ", waiting.detail] })] }), _jsx(Icon, { name: "chevron-right", className: "h-3.5 w-3.5 shrink-0", "aria-hidden": "true" })] })), _jsxs("div", { className: "mt-5 flex flex-wrap justify-center gap-2.5", children: [_jsxs("button", { type: "button", className: "wk-btn ink lg", style: inkFg, "data-testid": "teammate-message-btn", onClick: ops.msg, children: [_jsx(Icon, { name: "message", className: "h-4 w-4", "aria-hidden": "true" }), _jsx("span", { children: "Message" })] }), _jsxs("button", { type: "button", className: "wk-btn lg", "data-testid": "teammate-adjust-btn", onClick: () => ops.adjust(adjustTeammatePrompt(agent)), children: [_jsx(BotIconMark, { role: "lead", size: 18 }), _jsxs("span", { children: ["Ask ", chief.name, " to adjust"] })] })] }), _jsxs("div", { "data-testid": "teammate-summary-card", className: "wk-card mt-6 w-full overflow-hidden", children: [_jsx(SummaryRow, { icon: "shield-check", title: "Approvals", sub: approvalsSummary(agent, policies), testId: "teammate-open-approvals", onClick: () => setSub("approvals"), ui: uiOverride }), _jsx("div", { className: "border-t border-[var(--eh-border-subtle)]", children: _jsx(SummaryRow, { icon: "credit-card", title: "Monthly limit", sub: monthlyLimitSummary(agent), testId: "teammate-open-limit", onClick: () => {
                                setCustom(!isPreset && savedLimit !== null);
                                setLimitCents(savedLimit);
                                setDraft(savedLimit != null ? String(savedLimit / 100) : "");
                                setSub("limit");
                            }, ui: uiOverride }) })] }), _jsxs("button", { type: "button", "data-testid": "teammate-open-advanced", onClick: () => setSub("advanced"), className: "wk-mt mt-3 flex h-11 w-full items-center justify-between rounded-[14px] border border-[var(--eh-border-subtle)] px-4 text-list font-medium hover:bg-[var(--eh-hover)] hover:text-[var(--eh-text)]", children: [_jsxs("span", { className: "flex items-center gap-2.5", children: [_jsx(Icon, { name: "sliders", className: "h-4 w-4", "aria-hidden": "true" }), _jsx("span", { children: "Manual & advanced settings" })] }), _jsx(Icon, { name: "chevron-right", className: "wk-ft h-4 w-4", "aria-hidden": "true" })] }), _jsxs("p", { className: "wk-xs wk-ft mt-4 text-center", children: ["Prefer plain English? Just ask ", chief.name, " to change how ", isMain ? "they work" : `${agent.name} works`, "."] })] }));
}
