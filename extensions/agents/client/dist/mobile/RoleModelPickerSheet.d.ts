import type { PickerInstance } from "@opensecond/api-types";
import { type AgentModelRole } from "./agentModels.js";
import { type AgentsMobileHost, type AgentsMobileUiKit } from "./types.js";
export interface RoleModelPickerSheetProps {
    readonly visible: boolean;
    readonly role: AgentModelRole;
    readonly instances: readonly PickerInstance[];
    readonly selectedModelId: string | null;
    readonly selectedDriver?: string | null;
    readonly selectedThinkingLevel: string | null;
    readonly busy?: boolean;
    readonly onClose: () => void;
    readonly onPick: (picked: {
        instance: PickerInstance;
        modelId: string;
        thinkingLevel: string | null;
    }) => void;
    readonly onClearWork?: () => void;
    readonly ui?: AgentsMobileUiKit;
    readonly host?: AgentsMobileHost;
}
/**
 * Pure inner content of the role model picker sub-sheet: renders the 1-line role explanation, connected engine groups,
 * active checkmark, and inline `Thinking` segmented pill bar underneath the selected model.
 */
export declare function RoleModelPickerContent({ role, instances, selectedModelId, selectedDriver, selectedThinkingLevel, busy, onPick, onClearWork, ui: uiOverride, host: hostOverride, }: Omit<RoleModelPickerSheetProps, "visible" | "onClose">): import("react").JSX.Element;
/** Role Model Picker Sub-Sheet (`Chat & Orchestration` or `Threads & Deep Work`). */
export declare function RoleModelPickerSheet({ visible, onClose, ui: uiOverride, host: hostOverride, ...rest }: RoleModelPickerSheetProps): import("react").JSX.Element;
