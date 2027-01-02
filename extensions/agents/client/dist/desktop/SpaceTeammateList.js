import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { castRoleFor } from "./cast.js";
import { PERSONAL_SPACE_ID, calmStatusOf, humanRoleSummary, newTeammateContext, newTeammatePrompt, spaceNameOf, userSpaces, } from "./spaceTeammates.js";
import { BotIconMark, CastTile } from "./TeammateAvatar.js";
import { cn, useAgentsDesktopUiKit } from "./types.js";
/** Crisp 14px house (Personal) or briefcase (shared/client) glyph. */
export function SpaceIcon({ personal }) {
    return (_jsx("svg", { width: 14, height: 14, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", className: "shrink-0", children: personal ? (_jsx("path", { d: "M2.5 7 8 2.5 13.5 7v6a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1z" })) : (_jsxs(_Fragment, { children: [_jsx("rect", { x: "2", y: "4.5", width: "12", height: "9", rx: "1.5" }), _jsx("path", { d: "M5.5 4.5V3a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.5" })] })) }));
}
/** Small corner star badge marking the Personal Space main assistant. */
export function LeadStar() {
    return (_jsx("span", { "aria-hidden": "true", className: "tm-star", children: _jsx("svg", { width: 8, height: 8, viewBox: "0 0 12 12", fill: "currentColor", children: _jsx("path", { d: "M6 .8 7.5 4.2l3.7.3-2.8 2.5.9 3.6L6 8.7 2.7 10.6l.9-3.6L.8 4.5l3.7-.3z" }) }) }));
}
/** Space-native teammates list matching W11.4L/D in split mode and compact embedded mode inside Settings/Drawer. */
export function SpaceTeammateList({ groups, spaces, rooms, selectedSpaceId, selectedAgentId, chief, layout = "embedded", showSpacePills = layout !== "split", onSelectSpace, onSelectAgent, onOpenChat, onOpenAgentChat, onNewTeammate, onAskChiefNew, ui: uiOverride, }) {
    const { Icon } = useAgentsDesktopUiKit(uiOverride);
    const visibleSpaces = userSpaces(spaces);
    const split = layout === "split";
    const renderPills = (showSpacePills || selectedSpaceId !== null || visibleSpaces.length > 2) && visibleSpaces.length > 1;
    const activeSpaceName = spaceNameOf(selectedSpaceId ?? PERSONAL_SPACE_ID, visibleSpaces);
    const listBody = (_jsxs("div", { className: "flex flex-col gap-5", "data-testid": "space-teammate-list", children: [split && (_jsxs("header", { children: [_jsxs("h1", { className: "wk-h1", children: ["Your ", _jsx("span", { className: "eh-serif-accent text-[1.12em]", children: "teammates" })] }), _jsxs("p", { className: "wk-sub", children: ["Grouped by Space. Ask ", chief.name, " to adjust anyone."] })] })), renderPills && (_jsx("div", { role: "tablist", "aria-label": "Spaces", className: "flex flex-wrap gap-1.5", "data-testid": "teammate-space-pills", children: [{ id: null, name: "All Spaces" }, ...visibleSpaces.map((s) => ({ id: s.id, name: s.name }))].map((chip) => {
                    const active = chip.id === selectedSpaceId;
                    return (_jsx("button", { type: "button", role: "tab", "aria-selected": active, "data-testid": chip.id === null ? "teammate-space-pill-all" : `teammate-space-pill-${chip.id}`, onClick: () => onSelectSpace(chip.id), className: cn("wk-xs rounded-full border px-3 py-1 font-semibold", active ? "border-[var(--eh-text)] bg-[var(--eh-text)]" : "wk-mt border-[var(--eh-border)] bg-[var(--eh-surface-raised)]"), style: active ? { color: "var(--eh-cta-fg)" } : undefined, children: chip.name }, chip.id ?? "all"));
                }) })), groups.map((group) => (_jsxs("section", { "data-testid": `space-group-${group.spaceId}`, className: "flex flex-col gap-1", children: [_jsxs("h3", { className: "wk-mt flex items-center gap-1.5 px-1.5 pb-1 text-list font-semibold", children: [_jsx(SpaceIcon, { personal: group.personal }), _jsx("span", { children: group.spaceName }), _jsx("span", { className: "wk-ft wk-num font-medium", children: group.teammates.length })] }), _jsx("div", { className: "flex flex-col gap-1", children: group.teammates.length === 0 ? (_jsxs("p", { className: "tm-sec wk-meta wk-mt text-center", children: ["No teammates in ", group.spaceName, " yet. Tell ", chief.name, " who you need."] })) : (group.teammates.map((agent) => {
                            const isMain = agent.id === "main";
                            const active = agent.id === selectedAgentId;
                            const dmId = agent.dmRoomId ?? agent.room;
                            const room = dmId != null ? rooms.find((r) => r.id === dmId) : undefined;
                            const status = calmStatusOf(agent, room);
                            const roleLine = humanRoleSummary(agent, group.spaceName);
                            const badge = isMain ? "Main assistant" : !agent.enabled ? "Paused" : null;
                            return (_jsxs("div", { "data-testid": `teammate-row-${agent.id}`, role: "button", tabIndex: 0, "aria-pressed": active, onClick: () => onSelectAgent(agent.id), onKeyDown: (e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        onSelectAgent(agent.id);
                                    }
                                }, className: cn("tm-row", active && "on"), children: [_jsxs("span", { className: cn("relative shrink-0", !agent.enabled && "opacity-70"), children: [_jsx(CastTile, { role: isMain ? "lead" : castRoleFor({ id: agent.id, name: agent.name }), size: 42, radius: 12, state: !agent.enabled ? "resting" : "idle" }), isMain && _jsx(LeadStar, {})] }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("span", { className: cn("truncate text-row font-semibold", !agent.enabled && "wk-mt"), children: agent.name }), badge && _jsx("span", { className: "wk-tg", children: badge })] }), _jsx("p", { className: "wk-xs wk-mt truncate", children: roleLine }), status?.tone === "needs" && (_jsxs("div", { "data-testid": `teammate-status-${agent.id}`, className: "wk-xs mt-0.5 flex items-center gap-1.5 font-semibold text-[var(--eh-sun-text)]", children: [_jsx("span", { "aria-hidden": "true", className: "wk-dot sun" }), _jsx("span", { className: "truncate", children: status.label })] }))] }), _jsx("button", { type: "button", className: "wk-btn sm", "data-testid": `teammate-chat-${agent.id}`, onClick: (e) => {
                                            e.stopPropagation();
                                            if (onOpenAgentChat) {
                                                onOpenAgentChat(agent);
                                            }
                                            else if (dmId != null) {
                                                onOpenChat(dmId);
                                            }
                                        }, children: "Chat" })] }, agent.id));
                        })) })] }, group.spaceId)))] }));
    const footerBar = (_jsxs("button", { type: "button", className: "wk-dash flex h-12 w-full items-center gap-2.5 px-3.5 text-left hover:bg-[var(--eh-hover)]", "data-testid": onAskChiefNew ? "space-teammates-ask-new" : "space-teammates-new", onClick: () => onAskChiefNew ? onAskChiefNew(newTeammatePrompt(activeSpaceName), newTeammateContext(activeSpaceName)) : onNewTeammate(), children: [_jsx("span", { className: "grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--eh-selected-bg)]", children: _jsx(Icon, { name: "plus", className: "h-3.5 w-3.5", "aria-hidden": "true" }) }), _jsxs("span", { className: "min-w-0 flex-1 truncate text-list", children: [_jsx("b", { className: "font-semibold", children: "New teammate" }), _jsxs("span", { className: "wk-mt", children: [" \u00B7 Tell ", chief.name, " who you need"] })] }), _jsx(BotIconMark, { role: "lead", size: 22 })] }));
    if (split) {
        return (_jsxs("div", { className: "tm-left", children: [_jsx("div", { className: "min-h-0 flex-1 overflow-y-auto px-5 pt-6 pb-4", children: listBody }), _jsx("div", { className: "shrink-0 px-5 pt-3 pb-4", children: footerBar })] }));
    }
    return (_jsxs("div", { className: "flex flex-col gap-4", children: [listBody, footerBar] }));
}
