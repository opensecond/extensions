import { describe, expect, it } from "vitest";
import { ProactiveApiClient, createProactiveDesktopManifest, createProactiveMobileManifest } from "./index.js";

describe("@opensecond/ext-proactive", () => {
  it("declares serverManaged defaultEnabled=false manifests for Desktop and Mobile", () => {
    const desktop = createProactiveDesktopManifest();
    expect(desktop.id).toBe("proactive");
    expect(desktop.serverManaged).toBe(true);
    expect(desktop.defaultEnabled).toBe(false);

    const mobile = createProactiveMobileManifest();
    expect(mobile.id).toBe("proactive");
    expect(mobile.defaultEnabled).toBe(false);
  });

  it("calls proactive plugin endpoints cleanly", async () => {
    const calls: Array<{ method: string; path: string; body?: unknown }> = [];
    const api = new ProactiveApiClient({
      request<T>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
        calls.push({ method, path, body });
        return Promise.resolve({ proactive_enabled: true } as T);
      },
    });

    await api.getStatus("personal");
    await api.setEnabled(false);
    await api.recordFeedback("dec-1", "noisy", "too loud");

    expect(calls).toHaveLength(3);
    expect(calls[0]?.path).toBe("/api/plugins/proactive/status?space=personal");
    expect(calls[1]?.path).toBe("/api/plugins/proactive/toggle");
    expect(calls[2]?.path).toBe("/api/plugins/proactive/feedback");
  });
});
