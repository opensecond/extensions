import type { HostHttpClient } from "@opensecond/client-kernel";
import type { DeclarativeViewProvider, ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import type { MemorySummarySnapshot, MemorySummaryStore } from "./store.js";
/** Canonical action IDs emitted by Memory declarative views. */
export declare const MEMORY_VIEW_ACTIONS: {
    readonly refresh: "refresh";
};
/** Union of action IDs emitted by Memory declarative views. */
export type MemoryViewActionId = (typeof MEMORY_VIEW_ACTIONS)[keyof typeof MEMORY_VIEW_ACTIONS];
/** Pure snapshot input accepted by [`buildMemoryDeclarativeView`]. */
export interface MemoryViewState extends MemorySummarySnapshot {
    readonly disabled?: boolean;
}
/** Options wiring a [`MemorySummaryStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface MemoryDeclarativeViewOptions {
    readonly store: MemorySummaryStore;
    readonly disabled?: boolean;
    readonly getHttp?: () => HostHttpClient | undefined;
    readonly onRefresh?: () => void | Promise<void>;
}
/** Builds a pure JSON-serializable declarative overview document for the Memory extension. */
export declare function buildMemoryDeclarativeView(state: MemoryViewState): ExtensionViewDocument;
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`MemorySummaryStore`]. */
export declare function createMemoryDeclarativeViewProvider(options: MemoryDeclarativeViewOptions): DeclarativeViewProvider;
