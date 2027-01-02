import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { TEAMMATE_CAST, castRoleFor, castTileBackground } from "./cast.js";
import { MAIN_AGENT_ID } from "./liveAgents.js";
import { BotIconMark } from "./TeammateAvatar.js";
import { cn } from "./types.js";
/** An Agent's compact emblem: its official character icon on a soft tinted disc. */
export function AgentEmblem({ id, name, size = 18, active = false, cutout = false, className }) {
    const role = castRoleFor(id === MAIN_AGENT_ID ? { id, name, principal: "owner" } : { id, name });
    const ring = active && !cutout;
    return (_jsxs("span", { "data-testid": `agent-emblem-${id}`, "data-role": role, "data-hairstyle": TEAMMATE_CAST[role].style, "data-active": active ? "true" : undefined, "data-cutout": cutout ? "true" : undefined, style: { width: size, height: size, background: castTileBackground(role) }, className: cn("relative inline-flex shrink-0 items-center justify-center rounded-full", cutout && "ring-2 ring-[var(--eh-bg)]", className), children: [ring && (_jsx("span", { "aria-hidden": "true", "data-slot": "agent-ring", className: "eh-agent-ring pointer-events-none absolute -inset-[3px] rounded-full" })), _jsx(BotIconMark, { role: role, size: Math.round(size * 0.9) })] }));
}
