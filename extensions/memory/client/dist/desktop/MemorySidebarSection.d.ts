import type { MemoryCueView, MemorySummaryResponse } from "@opensecond/api-types";
import type { ClientLiveEvent } from "@opensecond/client-kernel/host";
import type { MemorySummaryStore } from "../store.js";
import { type MemoryClientLike, type MemoryNavigationTarget } from "./primitives.js";
/** Derived view model for the Memory sidebar cues section. */
export interface MemorySidebarViewModel {
    readonly visibleCues: readonly MemoryCueView[];
    readonly totalBadge: number | undefined;
    readonly openConflicts: number;
    readonly dueItems: number;
    readonly belowItems: number;
    readonly superseded: number;
    readonly hasAlerts: boolean;
    readonly emptyLabel: string;
}
/** Computes visible cues (capped at 4), badge count, alerts, and empty label for the active Space. */
export declare function deriveMemorySidebarModel(summary: MemorySummaryResponse | null, activeSpaceId?: number | null): MemorySidebarViewModel;
/** Props for the Desktop `sidebar.section` Memory cues list. */
export interface MemorySidebarSectionProps {
    readonly summaryStore?: MemorySummaryStore;
    readonly summary?: MemorySummaryResponse | null;
    readonly client?: MemoryClientLike | null;
    readonly activeSpaceId?: number | null;
    readonly events?: readonly ClientLiveEvent[];
    readonly onNavigate?: (target: MemoryNavigationTarget) => void;
}
/** Desktop `sidebar.section` component showing active pinned memory cues and cognition alerts. */
export declare function MemorySidebarSection({ summaryStore, summary: summaryProp, client, activeSpaceId, events, onNavigate, }: MemorySidebarSectionProps): import("react").JSX.Element;
export default MemorySidebarSection;
