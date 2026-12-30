import type { ThemeChange, ThemePage, ThemeSetReply } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";

/** Creates a typed, zero-I/O Theme API client backed by the host-injected HTTP port (`GET`/`POST /api/theme`). */
export function createThemeClient(http: HostHttpClient) {
  return {
    getTheme(signal?: AbortSignal): Promise<ThemePage> {
      return signal ? http.get<ThemePage>("/api/theme", { signal }) : http.get<ThemePage>("/api/theme");
    },
    setTheme(change: ThemeChange): Promise<ThemeSetReply> {
      return http.post<ThemeSetReply>("/api/theme", change);
    },
    previewTheme(change: Omit<ThemeChange, "preview">): Promise<ThemeSetReply> {
      return http.post<ThemeSetReply>("/api/theme", { ...change, preview: true });
    },
  };
}

/** Typed Theme API client returned by [`createThemeClient`]. */
export type ThemeClient = ReturnType<typeof createThemeClient>;
