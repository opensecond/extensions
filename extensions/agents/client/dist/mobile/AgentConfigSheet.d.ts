import type { AgentBrainView, PickerInstance } from "@opensecond/api-types";
import type { AgentModelRole } from "./agentModels.js";
import { type AgentsMobileHost, type AgentsMobileUiKit } from "./types.js";
export interface AgentConfigSheetViewProps {
    readonly agentId: string;
    readonly agentName: string;
    readonly roleLine?: string;
    readonly brain: AgentBrainView | null;
    readonly instances: readonly PickerInstance[];
    readonly busy?: boolean;
    readonly error?: string | null;
    readonly onOpenRole: (role: AgentModelRole) => void;
    readonly onToggleLowEffort: (value: boolean) => void;
    readonly onToggleStrictProvider: (value: boolean) => void;
    readonly onOpenDetails?: () => void;
    readonly ui?: AgentsMobileUiKit;
}
/**
 * Pure body of the Mobile Agent Configuration Sheet: warm identity card, `MODELS` two-role section, and deeper
 * settings shortcuts (persona & approval policies).
 */
export declare function AgentConfigSheetContent({ agentId, agentName, roleLine, brain, instances, busy, error, onOpenRole, onToggleLowEffort, onToggleStrictProvider, onOpenDetails, ui: uiOverride, }: AgentConfigSheetViewProps): import("react").JSX.Element;
export interface AgentConfigSheetProps {
    readonly visible: boolean;
    readonly agentId: string;
    readonly agentName: string;
    readonly room: number;
    readonly onClose: () => void;
    readonly onOpenDetails?: (agent: {
        id: string;
        name: string;
    }) => void;
    readonly host?: AgentsMobileHost;
}
/**
 * Mobile Agent Configuration Sheet: hosts the two-role `MODELS` section and links to `AgentDetail`.
 */
export declare function AgentConfigSheet({ visible, agentId, agentName, room, onClose, onOpenDetails, host: hostOverride }: AgentConfigSheetProps): import("react").JSX.Element;
