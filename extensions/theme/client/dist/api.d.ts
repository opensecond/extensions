import type { ThemeChange, ThemePage, ThemeSetReply } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Creates a typed, zero-I/O Theme API client backed by the host-injected HTTP port (`GET`/`POST /api/theme`). */
export declare function createThemeClient(http: HostHttpClient): {
    getTheme(signal?: AbortSignal): Promise<ThemePage>;
    setTheme(change: ThemeChange): Promise<ThemeSetReply>;
    previewTheme(change: Omit<ThemeChange, "preview">): Promise<ThemeSetReply>;
};
/** Typed Theme API client returned by [`createThemeClient`]. */
export type ThemeClient = ReturnType<typeof createThemeClient>;
