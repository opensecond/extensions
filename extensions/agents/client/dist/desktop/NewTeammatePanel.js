import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { EXT_PERSONAL_MSG, PERSONAL_SPACE_ID, newTeammatePrompt, spaceNameOf, userSpaces } from "./spaceTeammates.js";
import { CastTile } from "./TeammateAvatar.js";
import { useAgentsDesktopUiKit } from "./types.js";
/** Conversation-first "+ New teammate" flow leading with asking the Chief of Staff, plus quiet manual/import links. */
export function NewTeammatePanel({ chief, spaces, defaultSpaceId, policies, busy = false, error, onAskChief, onCreateManual, onImport, onClose, ui: uiOverride, }) {
    const { Button, Icon, Input, Select, Textarea } = useAgentsDesktopUiKit(uiOverride);
    const [manual, setManual] = useState(false);
    const [name, setName] = useState("");
    const [homeSpace, setHomeSpace] = useState(String(defaultSpaceId || PERSONAL_SPACE_ID));
    const [principalKind, setPrincipalKind] = useState("internal_specialist");
    const [policyId, setPolicyId] = useState("");
    const [persona, setPersona] = useState("");
    const visibleSpaces = userSpaces(spaces);
    const activeSpaceName = spaceNameOf(manual ? Number(homeSpace) : defaultSpaceId, visibleSpaces);
    const blockedExternal = Number(homeSpace) === PERSONAL_SPACE_ID && principalKind === "external_principal";
    const inkFg = { color: "var(--eh-cta-fg)" };
    return (_jsxs("section", { "data-testid": "new-teammate-panel", "aria-label": "New teammate", className: "tm-sec gap-5 p-6", children: [_jsxs("div", { className: "flex items-center justify-between gap-2", children: [_jsx("span", { className: "wk-lbl", children: manual ? "Set up manually" : "New teammate" }), onClose && (_jsx("button", { type: "button", "aria-label": "Close", onClick: onClose, className: "wk-mt", children: _jsx(Icon, { name: "x", className: "h-4 w-4", "aria-hidden": "true" }) }))] }), !manual ? (_jsxs("div", { className: "flex flex-col items-center gap-4 py-3 text-center", children: [_jsx(CastTile, { role: "lead", size: 56, radius: 16 }), _jsxs("div", { className: "flex max-w-[340px] flex-col gap-1.5", children: [_jsxs("h2", { className: "text-page-title font-bold", children: ["Tell ", chief.name, " who you need"] }), _jsxs("p", { className: "wk-meta wk-mt", children: ["Describe what they should handle, and ", chief.name, " will set up their role, approvals, and limits in ", activeSpaceName, "."] })] }), _jsxs(Button, { size: "md", variant: "primary", className: "w-full max-w-[320px]", style: inkFg, "data-testid": "new-teammate-ask-chief", iconLeft: _jsx(Icon, { name: "message", className: "h-4 w-4", "aria-hidden": "true" }), onClick: () => onAskChief(newTeammatePrompt(activeSpaceName)), children: ["Tell ", chief.name, " who you need"] }), _jsxs("div", { className: "wk-xs wk-mt flex items-center gap-2.5", children: [_jsx("button", { type: "button", "data-testid": "new-teammate-manual-toggle", onClick: () => setManual(true), children: "Or set up manually" }), _jsx("span", { "aria-hidden": "true", children: "\u00B7" }), _jsx("button", { type: "button", "data-testid": "new-teammate-import", onClick: onImport, children: "Import" })] })] })) : (_jsxs("div", { className: "flex flex-col gap-3", children: [_jsx(Input, { label: "Name", value: name, onChange: (e) => setName(e.target.value), placeholder: "e.g. Scout" }), _jsxs("div", { className: "grid grid-cols-1 gap-3 sm:grid-cols-2", children: [_jsx("div", { "data-testid": "new-agent-space", children: _jsx(Select, { label: "Home Space", value: homeSpace, onChange: setHomeSpace, options: visibleSpaces.length > 0
                                        ? visibleSpaces.map((s) => ({ value: String(s.id), label: s.id === 1 ? "Personal Space" : s.name }))
                                        : [{ value: "1", label: "Personal Space" }] }) }), _jsx("div", { "data-testid": "new-agent-principal-kind", children: _jsx(Select, { label: "Principal kind", value: principalKind, onChange: setPrincipalKind, options: [
                                        { value: "internal_specialist", label: "Internal specialist" },
                                        { value: "external_principal", label: "External principal" },
                                    ] }) })] }), blockedExternal && (_jsx("p", { "data-testid": "external-personal-space-block", className: "wk-xs rounded-md border border-[var(--eh-border)] bg-[var(--eh-warn-soft)] px-2.5 py-1.5 text-[var(--eh-warn)]", children: EXT_PERSONAL_MSG })), policies.length > 0 && (_jsx(Select, { label: "Initial compute policy (optional)", value: policyId, onChange: setPolicyId, options: [{ value: "", label: "Space default" }, ...policies.map((p) => ({ value: p.id, label: p.label }))] })), _jsx(Textarea, { label: "Instructions (optional)", value: persona, onChange: (e) => setPersona(e.target.value), placeholder: "What should they handle?" }), error && (_jsx("p", { "data-testid": "create-agent-error", className: "wk-xs text-[var(--eh-danger)]", children: error })), _jsxs("div", { className: "flex items-center justify-between pt-1", children: [_jsx(Button, { size: "sm", variant: "ghost", onClick: () => setManual(false), children: "Back" }), _jsx(Button, { size: "sm", variant: "primary", style: inkFg, loading: busy, disabled: !name.trim() || blockedExternal, onClick: () => onCreateManual({
                                    name: name.trim(),
                                    homeSpace: Number(homeSpace) || PERSONAL_SPACE_ID,
                                    principalKind,
                                    ...(policyId ? { policyId } : {}),
                                    persona: persona.trim() || null,
                                }), children: "Create" })] })] }))] }));
}
