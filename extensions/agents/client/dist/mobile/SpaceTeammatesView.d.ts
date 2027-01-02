import type { Agent, SpaceView } from "@opensecond/api-types";
import { type ChiefOfStaff, type SpaceTeammateGroup } from "./spaceTeammates.js";
import { type AgentsMobileHost, type AgentsMobileUiKit } from "./types.js";
export interface SpaceTeammatesContentProps {
    readonly groups: readonly SpaceTeammateGroup[];
    readonly spaces: readonly SpaceView[];
    readonly selectedSpaceId: number | null;
    readonly chief: ChiefOfStaff;
    readonly onSelectSpace: (spaceId: number | null) => void;
    readonly onOpenTeammate: (agent: Agent) => void;
    readonly onOpenChat: (room: number) => void;
    readonly onMessageAgent?: (agent: Agent) => void;
    readonly onNewTeammate?: () => void;
    readonly ui?: AgentsMobileUiKit;
}
/**
 * Pure Space-native teammates body: warm editorial heading, Space section headers with icons & counts,
 * rounded-square tinted avatar tiles, inline `Main assistant`/`Paused` badges, amber waiting line, and `Chat` pills.
 */
export declare function SpaceTeammatesContent({ groups, spaces, selectedSpaceId, chief, onSelectSpace, onOpenTeammate, onOpenChat, onMessageAgent, ui: uiOverride, }: SpaceTeammatesContentProps): import("react").JSX.Element;
/** Floating bottom bar: 1-tap straight to Chief of Staff chat to add a teammate. */
export declare function FloatingNewTeammateBar({ chief, spaceName, onPress, ui: uiOverride, }: {
    readonly chief: ChiefOfStaff;
    readonly spaceName: string;
    readonly onPress: () => void;
    readonly ui?: AgentsMobileUiKit;
}): import("react").JSX.Element;
export interface SpaceTeammatesViewProps {
    readonly host?: AgentsMobileHost;
}
/** Connected Space-native Teammates screen backed by `AgentsMobileHost`. */
export declare function SpaceTeammatesView({ host: hostOverride }: SpaceTeammatesViewProps): import("react").JSX.Element;
