import type { Agent, AgentRow, Approver, Policy, RoomRow, SpaceView, TrustedRequester } from "@opensecond/api-types";
import { type ChiefOfStaff } from "./spaceTeammates.js";
import { PolicySelectRows, type TeammateProfileOps } from "./TeammateAdvancedView.js";
import { type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";
export { PolicySelectRows, type TeammateProfileOps };
export interface TeammateProfilePanelProps {
    agent: Agent;
    allAgents: readonly AgentRow[];
    room?: RoomRow;
    spaceName: string;
    isPersonalSpace?: boolean;
    bare?: boolean;
    chief: ChiefOfStaff;
    policies: readonly Policy[];
    approvers: readonly Approver[];
    requesters: readonly TrustedRequester[];
    spaces: readonly SpaceView[];
    busy?: boolean;
    ops: TeammateProfileOps;
    host?: AgentsDesktopHost;
    ui?: Partial<AgentsDesktopUiKit>;
}
/** Calm minimal Teammate profile matching W11.4L/D (bare on glowing canvas in split view, carded inside Drawer/Settings). */
export declare function TeammateProfilePanel(p: TeammateProfilePanelProps): import("react").JSX.Element;
