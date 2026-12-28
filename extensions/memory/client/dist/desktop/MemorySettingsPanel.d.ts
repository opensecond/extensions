import type { MemorySummaryResponse, PluginDescriptor, SpaceView } from "@opensecond/api-types";
import type { ClientLiveEvent, HostUiBridge } from "@opensecond/client-kernel/host";
import type { MemorySummaryStore } from "../store.js";
import { type MemoryBadgeTone, type MemoryClientLike, type MemoryNavigationTarget } from "./primitives.js";
/** Filters out the Personal Space and Agent Spaces for the Space filter dropdown. */
export declare function getNonAgentSpaces(spaces: readonly SpaceView[]): SpaceView[];
/** Builds dropdown options for the Space filter when non-agent shared Spaces exist. */
export declare function buildMemorySpaceOptions(spaces: readonly SpaceView[]): {
    value: string;
    label: string;
}[];
/** Builds the 4 KPI tiles shown in Memory settings. */
export declare function buildMemorySettingsKpis(summary: MemorySummaryResponse | null): {
    label: string;
    value: string | number;
}[];
/** Builds footer summary badges reflecting budget, conflicts, graph size, and FSRS-5 due counts. */
export declare function buildMemorySettingsBadges(summary: MemorySummaryResponse | null): {
    key: string;
    label: string;
    tone: MemoryBadgeTone;
}[];
/** Props for the Desktop `settings.panel` Memory & Cognition card. */
export interface MemorySettingsPanelProps {
    readonly plugin: PluginDescriptor;
    readonly client?: MemoryClientLike | null;
    readonly summaryStore?: MemorySummaryStore;
    readonly summary?: MemorySummaryResponse | null;
    readonly loading?: boolean;
    readonly spaces?: readonly SpaceView[];
    readonly events?: readonly ClientLiveEvent[];
    readonly onRefresh?: () => void;
    readonly onRefreshPlugins?: () => void | Promise<void>;
    readonly onNavigate?: (target: MemoryNavigationTarget) => void;
    readonly ui?: HostUiBridge;
}
/** Desktop `settings.panel` card inside Settings -> Connections displaying Memory & Cognition controls. */
export declare function MemorySettingsPanel({ plugin, client, summaryStore, summary: summaryProp, loading: loadingProp, spaces, events, onRefresh, onRefreshPlugins, ui, }: MemorySettingsPanelProps): import("react").JSX.Element;
export default MemorySettingsPanel;
