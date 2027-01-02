import type { Agent, RoomRow, SpaceView } from "@opensecond/api-types";
import { type ChiefOfStaff, type SpaceTeammateGroup } from "./spaceTeammates.js";
import type { TeammateChatContext } from "./teammateChatContext.js";
import { type AgentsDesktopUiKit } from "./types.js";
/** Crisp 14px house (Personal) or briefcase (shared/client) glyph. */
export declare function SpaceIcon({ personal }: {
    personal: boolean;
}): import("react").JSX.Element;
/** Small corner star badge marking the Personal Space main assistant. */
export declare function LeadStar(): import("react").JSX.Element;
export interface SpaceTeammateListProps {
    groups: readonly SpaceTeammateGroup[];
    spaces: readonly SpaceView[];
    rooms: readonly RoomRow[];
    selectedSpaceId: number | null;
    selectedAgentId: string | null;
    chief: ChiefOfStaff;
    layout?: "split" | "embedded";
    showSpacePills?: boolean;
    onSelectSpace: (spaceId: number | null) => void;
    onSelectAgent: (id: string) => void;
    onOpenChat: (roomId: number) => void;
    onOpenAgentChat?: (agent: Agent) => void;
    onNewTeammate: () => void;
    onAskChiefNew?: (prompt: string, context: TeammateChatContext) => void;
    ui?: Partial<AgentsDesktopUiKit>;
}
/** Space-native teammates list matching W11.4L/D in split mode and compact embedded mode inside Settings/Drawer. */
export declare function SpaceTeammateList({ groups, spaces, rooms, selectedSpaceId, selectedAgentId, chief, layout, showSpacePills, onSelectSpace, onSelectAgent, onOpenChat, onOpenAgentChat, onNewTeammate, onAskChiefNew, ui: uiOverride, }: SpaceTeammateListProps): import("react").JSX.Element;
