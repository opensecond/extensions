import type { FocusSummaryResponse, PluginDescriptor } from "@opensecond/api-types";
import type { ClientLiveEvent, HostUiBridge } from "@opensecond/client-kernel/host";
import { type FocusClientLike, type FocusNavigationTarget, type FocusSummaryStore } from "./primitives.js";
/** Props for the Desktop `settings.panel` Focus card. */
export interface FocusSettingsPanelProps {
    readonly plugin: PluginDescriptor;
    readonly client?: FocusClientLike | null;
    readonly preview?: boolean;
    readonly events?: readonly ClientLiveEvent[];
    readonly summary?: FocusSummaryResponse | null;
    readonly summaryStore?: FocusSummaryStore;
    readonly loading?: boolean;
    readonly onRefresh?: () => void;
    readonly onRefreshPlugins?: () => void | Promise<void>;
    readonly onNavigate?: (target: FocusNavigationTarget) => void;
    readonly ui?: HostUiBridge;
}
/** Desktop `settings.panel` card inside Settings -> Connections: Focus toggle, active reading engine, KPIs, and health. */
export declare function FocusSettingsPanel({ plugin, client, preview, events, summary: summaryProp, summaryStore, loading: loadingProp, onRefresh, onRefreshPlugins, onNavigate, ui, }: FocusSettingsPanelProps): import("react").JSX.Element;
export default FocusSettingsPanel;
