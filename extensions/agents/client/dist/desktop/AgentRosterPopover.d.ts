import { type ReactNode } from "react";
import type { Live } from "@opensecond/api-types";
import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
/** What a custom roster trigger gets: the popover's toggle and aria, who works now and a ready label. */
export interface RosterTriggerProps {
    toggle: () => void;
    aria: {
        "aria-expanded": boolean;
        "aria-controls": string;
    };
    working: boolean;
    label: string;
}
export interface AgentRosterPopoverProps {
    roomId: number;
    /** Draws the trigger in place of the default pill (the W1 header's cast stack). */
    renderTrigger?: (props: RosterTriggerProps) => ReactNode;
    /** Adds "What they own & routines" at the foot of the roster. */
    onShowRoutines?: () => void;
    /** Optional map of currently working agents in this room (overrides `host.liveAgentsByRoom`). */
    workingAgents?: ReadonlyMap<string, Live>;
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
}
/**
 * The Channel header's Agents: an avatar stack that opens the roster. Each Agent with its mode (Active, Smart, Mention
 * only), its lane, Remove; `+ Add agent`; and in a Thread or Task, `Invite agent as guest` and `Invite someone outside…`.
 */
export declare function AgentRosterPopover({ roomId, renderTrigger, onShowRoutines, workingAgents, host: hostOverride, ui: uiOverride, }: AgentRosterPopoverProps): import("react").JSX.Element;
