import type { AgentBrainView, PickerInstance } from "@opensecond/api-types";
import { type AgentModelRole } from "./agentModels.js";
import { type AgentsMobileHost, type AgentsMobileUiKit } from "./types.js";
export interface AgentModelsSectionViewProps {
    readonly brain: AgentBrainView | null;
    readonly instances: readonly PickerInstance[];
    readonly busy?: boolean;
    readonly error?: string | null;
    readonly onOpenRole: (role: AgentModelRole) => void;
    readonly onToggleLowEffort: (value: boolean) => void;
    readonly onToggleStrictProvider: (value: boolean) => void;
    readonly ui?: AgentsMobileUiKit;
}
/**
 * Pure warm `MODELS` grouped card showing an agent's two model roles (`Chat & Orchestration`, `Threads & Deep Work`),
 * `Fast background checks` (low thinking on quiet watch/event checks), and `Stay on selected provider` lock.
 */
export declare function AgentModelsSectionView({ brain, instances, busy, error, onOpenRole, onToggleLowEffort, onToggleStrictProvider, ui: uiOverride, }: AgentModelsSectionViewProps): import("react").JSX.Element;
export interface AgentModelsSectionProps {
    readonly agentId: string;
    readonly room: number;
    readonly enabled?: boolean;
    readonly initialBrain?: AgentBrainView | null;
    readonly instances?: readonly PickerInstance[];
    readonly host?: AgentsMobileHost;
}
/** Wired `MODELS` section backed by `AgentsMobileHost` (`client.getBrainOrNull` / `client.setBrain`). */
export declare function AgentModelsSection({ agentId, room, enabled, initialBrain, instances: instancesProp, host: hostOverride, }: AgentModelsSectionProps): import("react").JSX.Element | null;
