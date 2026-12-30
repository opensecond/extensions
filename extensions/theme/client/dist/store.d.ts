import type { ThemeChange, ThemePage } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Immutable snapshot emitted by [`ThemeStore`]. */
export interface ThemeSnapshot {
    readonly page: ThemePage | null;
    readonly loading: boolean;
    readonly saving: boolean;
    readonly error: string | null;
}
/** Framework-neutral external store caching the workspace Theme choice and presets. */
export interface ThemeStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): ThemeSnapshot;
    shouldFetch(http: HostHttpClient): boolean;
    refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
    setTheme(change: ThemeChange, httpOverride?: HostHttpClient): Promise<ThemePage | null>;
    previewTheme(change: Omit<ThemeChange, "preview">, httpOverride?: HostHttpClient): Promise<ThemePage | null>;
    setPage(page: ThemePage): void;
    reset(): void;
}
/** Creates a deduplicating, generation-guarded store for `/api/theme`. */
export declare function createThemeStore(getHttp?: () => HostHttpClient | undefined): ThemeStore;
