import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from "react";
import { AgentBrainEditor } from "./AgentBrainEditor.js";
import { buildOrgTree } from "./agentSupervision.js";
import { CONFIGURABLE_POLICY_KINDS, PERSONAL_SPACE_ID, spaceNameOf, userSpaces } from "./spaceTeammates.js";
import { useAgentsDesktopUiKit } from "./types.js";
const VIS_MODES = [
    ["auto", "Auto"],
    ["home_direct", "Home"],
    ["team_drawer", "Drawer"],
];
const ESC_POLICIES = [
    ["one_hop", "1-hop (Manager first)"],
    ["direct_owner", "Direct to owner"],
    ["manager_only", "Manager only"],
];
function findNode(nodes, id) {
    for (const n of nodes) {
        if (n.agent.id === id)
            return n;
        const hit = findNode(n.children, id);
        if (hit)
            return hit;
    }
    return null;
}
const row = "flex items-center justify-between gap-2";
const sel = "wk-meta h-8 rounded-md border border-[var(--eh-border)] bg-[var(--eh-surface)] px-2";
const inkFg = { color: "var(--eh-cta-fg)" };
/** Shared configurable action approval rows used by both Approvals subview and Advanced settings. */
export function PolicySelectRows({ policies, approvers, onSave, ui: uiOverride, }) {
    const { Select } = useAgentsDesktopUiKit(uiOverride);
    const opts = [
        { value: "owner", label: "Ask you" },
        { value: "none", label: "Auto-allow" },
        ...approvers.map((a) => ({ value: a.id, label: a.name })),
    ];
    return (_jsx(_Fragment, { children: CONFIGURABLE_POLICY_KINDS.map((p) => (_jsxs("div", { className: row, children: [_jsx("span", { className: "wk-xs", children: p.label }), _jsx("div", { className: "w-[160px] shrink-0", children: _jsx(Select, { value: policies.find((x) => x.kind === p.kind)?.approver ?? "owner", onChange: (v) => onSave(p.kind, v), options: opts }) })] }, p.kind))) }));
}
function SimpleListSection({ title, items, placeholder, extraPlaceholder, onAdd, ui: uiOverride, }) {
    const { Button, Input } = useAgentsDesktopUiKit(uiOverride);
    const [a, setA] = useState("");
    const [b, setB] = useState("");
    const submit = () => {
        if (!a.trim())
            return;
        onAdd(a.trim(), b.trim());
        setA("");
        setB("");
    };
    const addBtn = (_jsx(Button, { size: "sm", variant: "secondary", disabled: !a.trim(), onClick: submit, children: "Add" }));
    return (_jsxs("section", { className: "tm-sec", children: [_jsx("h3", { className: "text-list font-semibold", children: title }), items.map((x) => (_jsxs("div", { className: `${row} wk-xs`, children: [_jsx("span", { className: "truncate font-medium", children: x.label }), _jsx(Button, { size: "sm", variant: "ghost", onClick: x.onRemove, children: "Remove" })] }, x.key))), extraPlaceholder ? (_jsxs(_Fragment, { children: [_jsx(Input, { placeholder: placeholder, value: a, onChange: (e) => setA(e.target.value) }), _jsxs("div", { className: "flex gap-2", children: [_jsx(Input, { placeholder: extraPlaceholder, value: b, onChange: (e) => setB(e.target.value) }), addBtn] })] })) : (_jsxs("div", { className: "flex gap-2", children: [_jsx(Input, { placeholder: placeholder, value: a, onChange: (e) => setA(e.target.value) }), addBtn] }))] }));
}
/** Power-user surface keeping manual settings off the calm primary teammate profile. */
export function TeammateAdvancedView(p) {
    const { agent, busy = false, ops, host, ui: uiOverride } = p;
    const { Badge, Button, Icon, Select, Textarea } = useAgentsDesktopUiKit(uiOverride);
    const isMain = agent.id === "main";
    const savedPersona = agent.persona ?? "";
    const [personaDraft, setPersonaDraft] = useState(savedPersona);
    const spaceLabel = spaceNameOf(agent.homeSpace ?? PERSONAL_SPACE_ID, userSpaces(p.spaces));
    const candidates = findNode(buildOrgTree(p.allAgents), agent.id)?.managerCandidates ?? [];
    const vis = agent.visibilityMode ?? "auto";
    const esc = agent.escalationPolicy ?? "one_hop";
    return (_jsxs("div", { className: "flex flex-col gap-4", "data-testid": "teammate-advanced-view", children: [_jsxs("div", { className: row, children: [_jsxs("button", { type: "button", className: "wk-xs wk-mt", onClick: p.onBack, children: ["\u2190 Back to ", agent.name] }), _jsx(Badge, { tone: "neutral", children: agent.id })] }), !isMain && (_jsxs("section", { className: "tm-sec", children: [_jsx("h3", { className: "text-list font-semibold", children: "Instructions" }), _jsx(Textarea, { "aria-label": "System instructions", value: personaDraft, onChange: (e) => setPersonaDraft(e.target.value), placeholder: "System prompt and instructions" }), personaDraft !== savedPersona && (_jsx(Button, { size: "sm", variant: "primary", style: inkFg, disabled: busy, onClick: () => ops.persona(personaDraft.trim() || null), children: "Save instructions" }))] })), _jsxs("section", { className: "tm-sec", children: [_jsx("h3", { className: "text-list font-semibold", children: "Space & reporting" }), _jsxs("div", { className: "grid grid-cols-1 gap-3 sm:grid-cols-2", children: [!isMain && (_jsx(Select, { label: "Principal kind", value: agent.principalKind ?? "internal_specialist", onChange: ops.kind, options: [
                                    { value: "internal_specialist", label: "Internal specialist" },
                                    { value: "external_principal", label: "External principal", disabled: (agent.homeSpace ?? 1) === 1 },
                                ] })), _jsxs("label", { className: "wk-xs wk-mt flex flex-col gap-1", children: ["Reports to", _jsxs("select", { "data-testid": `org-reports-to-${agent.id}`, disabled: isMain || busy, value: agent.reportsTo ?? "", onChange: (e) => ops.sup({ reportsTo: e.target.value || null }), className: sel, children: [_jsx("option", { value: "", children: "Owner (Home)" }), candidates.map((c) => (_jsx("option", { value: c.id, children: c.name }, c.id)))] })] }), _jsxs("label", { className: "wk-xs wk-mt flex flex-col gap-1", children: ["Escalation policy", _jsx("select", { "data-testid": `org-escalation-${agent.id}`, disabled: busy, value: esc, onChange: (e) => ops.sup({ escalationPolicy: e.target.value }), className: sel, children: ESC_POLICIES.map(([val, label]) => (_jsx("option", { value: val, children: label }, val))) })] })] }), _jsxs("div", { className: `${row} flex-wrap`, children: [_jsx("div", { className: "flex gap-1", role: "group", "aria-label": `Visibility for ${agent.name}`, children: VIS_MODES.map(([mode, label]) => (_jsx(Button, { size: "sm", variant: vis === mode ? "primary" : "ghost", style: vis === mode ? inkFg : undefined, "data-testid": `org-vis-${agent.id}-${mode}`, disabled: busy || (isMain && mode === "team_drawer"), onClick: () => ops.sup({ visibilityMode: mode }), children: label }, mode))) }), _jsxs("div", { className: "flex gap-1.5", children: [!isMain && (_jsx(Button, { size: "sm", variant: "secondary", disabled: busy, "data-testid": `org-toggle-${agent.id}`, onClick: () => ops.supAct(agent.enabled ? "pause" : "resume"), children: agent.enabled ? "Pause" : "Resume" })), agent.reportsTo && (_jsx(Button, { size: "sm", variant: "secondary", disabled: busy, "data-testid": `org-takeover-${agent.id}`, onClick: () => ops.supAct("takeover"), children: "Take over" })), agent.escalationNote && (_jsx(Button, { size: "sm", variant: "ghost", disabled: busy, "data-testid": `org-resolve-${agent.id}`, onClick: () => ops.supAct("resolve"), children: "Resolve" }))] })] })] }), _jsx("section", { className: "tm-sec pt-0", children: _jsx(AgentBrainEditor, { agent: agent, spaceName: spaceLabel, onSaved: ops.brain, host: host, ui: uiOverride }) }), !isMain && (_jsxs("section", { className: "tm-sec", children: [_jsx("h3", { className: "text-list font-semibold", children: "Individual action rules" }), _jsx(PolicySelectRows, { policies: p.policies, approvers: p.approvers, onSave: ops.policy, ui: uiOverride })] })), _jsxs("div", { className: "grid grid-cols-1 gap-3 lg:grid-cols-2", children: [_jsx(SimpleListSection, { title: "External approvers", placeholder: "Approver name", extraPlaceholder: "Webhook URL (optional)", items: p.approvers.map((a) => ({ key: a.id, label: a.name, onRemove: () => ops.rmApp(a.id) })), onAdd: ops.addApp, ui: uiOverride }), _jsx(SimpleListSection, { title: "Trusted senders", placeholder: "Trusted sender label", items: p.requesters.map((r, i) => ({ key: `${r.requester}-${i}`, label: r.requester, onRemove: () => ops.rmReq(i) })), onAdd: (label) => ops.addReq(label), ui: uiOverride })] }), _jsx("section", { className: "tm-sec", children: _jsxs("div", { className: `${row} wk-xs`, children: [_jsxs("div", { className: "min-w-0", children: [_jsxs("div", { className: "font-semibold", children: ["Principal: ", agent.principal] }), _jsxs("div", { className: "wk-ft", children: ["Internal ID: ", agent.id] })] }), !isMain && (_jsx(Button, { size: "sm", variant: "ghost", iconLeft: _jsx(Icon, { name: "trash", className: "h-3.5 w-3.5", "aria-hidden": "true" }), onClick: ops.del, children: "Delete teammate" }))] }) })] }));
}
export default TeammateAdvancedView;
