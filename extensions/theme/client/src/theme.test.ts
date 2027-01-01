import type { ThemePage, ThemeSetReply, ThemeTokens } from "@opensecond/api-types";
import {
  HOST_HTTP_TOKEN,
  createClientKernel,
  validateClientManifest,
  type HostHttpClient,
  type HostHttpOptions,
} from "@opensecond/client-kernel";
import { validateExtensionViewDocument, type ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import { describe, expect, it, vi } from "vitest";
import {
  THEME_DESKTOP_ACTIVATION_EVENTS,
  THEME_DESKTOP_UI_SLOTS,
  THEME_PLUGIN_ID,
  THEME_VIEW_ACTIONS,
  buildThemeSettingsView,
  createThemeClient,
  createThemeDeclarativeViewProvider,
  createThemeDesktopManifest,
  createThemeExtension,
  createThemeManifest,
  createThemeStore,
  findThemePreset,
  formatAppearanceLabel,
  formatThemeContrastLabel,
  getThemeContrastTone,
  isThemeAppearance,
  isValidHexColor,
  normalizeHexColor,
} from "./index.js";

function makeTokens(accent: string): ThemeTokens {
  return {
    accent,
    accentSoft: "#eef2ff",
    onAccent: "#ffffff",
    background: "#ffffff",
    surface: "#f8fafc",
    surfaceRaised: "#ffffff",
    border: "#e2e8f0",
    text: "#0f172a",
    muted: "#475569",
    faint: "#94a3b8",
    success: "#16a34a",
    warn: "#d97706",
    danger: "#dc2626",
    info: "#2563eb",
  };
}

function makeThemePage(overrides?: Partial<ThemePage>): ThemePage {
  const light = makeTokens("#2563eb");
  const dark = makeTokens("#60a5fa");
  return {
    version: 1,
    choice: {
      preset: "monochrome",
      appearance: "system",
      accent: null,
      emberTint: "ember",
      density: "comfortable",
      radius: "balanced",
      font: "sans",
      contrast: "standard",
      chatStyle: "open",
      at: null,
    },
    tokens: { light, dark },
    contrast: {
      aa: true,
      light: { accentOnBackground: 5.2, accentOnSurface: 4.9, onAccent: 5.2, adjusted: false, asked: "#2563eb" },
      dark: { accentOnBackground: 6.1, accentOnSurface: 5.6, onAccent: 4.8, adjusted: false, asked: "#60a5fa" },
    },
    presets: [
      { id: "monochrome", name: "Monochrome", light, dark },
      { id: "paper", name: "Paper", light, dark },
    ],
    names: ["accent", "background", "surface"],
    tints: [
      { id: "ember", name: "Ember" },
      { id: "coral", name: "Coral" },
    ],
    ...overrides,
  };
}

function createMockHttp() {
  const get = vi.fn<(path: string, options?: HostHttpOptions) => Promise<unknown>>();
  const post = vi.fn<(path: string, body?: unknown, options?: HostHttpOptions) => Promise<unknown>>();
  const put = vi.fn<(path: string, body?: unknown, options?: HostHttpOptions) => Promise<unknown>>();
  const patch = vi.fn<(path: string, body?: unknown, options?: HostHttpOptions) => Promise<unknown>>();
  const del = vi.fn<(path: string, options?: HostHttpOptions) => Promise<unknown>>();
  const http: HostHttpClient = {
    get: (path, options) => (options !== undefined ? get(path, options) : get(path)) as Promise<never>,
    post: (path, body, options) => (options !== undefined ? post(path, body, options) : post(path, body)) as Promise<never>,
    put: (path, body, options) => (options !== undefined ? put(path, body, options) : put(path, body)) as Promise<never>,
    patch: (path, body, options) => (options !== undefined ? patch(path, body, options) : patch(path, body)) as Promise<never>,
    delete: (path, options) => (options !== undefined ? del(path, options) : del(path)) as Promise<never>,
  };
  return { http, get, post };
}

function findNode(doc: ExtensionViewDocument, id: string): unknown {
  const walk = (nodes: readonly unknown[]): unknown => {
    for (const node of nodes) {
      if (typeof node !== "object" || node === null) continue;
      const record = node as { readonly id?: string; readonly children?: readonly unknown[] };
      if (record.id === id) return record;
      if (Array.isArray(record.children)) {
        const hit = walk(record.children);
        if (hit !== undefined) return hit;
      }
    }
    return undefined;
  };
  return walk(doc.nodes);
}

describe("@opensecond/ext-theme", () => {
  it("produces a valid manifest with lazy settings_panel activation", () => {
    const manifest = createThemeManifest();
    expect(manifest.id).toBe(THEME_PLUGIN_ID);
    expect(manifest.activationEvents).toEqual(["onSlot:settings_panel"]);
    expect(() => validateClientManifest(manifest)).not.toThrow();

    const desktop = createThemeDesktopManifest();
    expect(THEME_DESKTOP_UI_SLOTS).toEqual([]);
    expect(THEME_DESKTOP_ACTIVATION_EVENTS).toEqual(["onSlot:settings_panel", "onEvent:theme.*"]);
    expect(desktop.platforms).toEqual(["desktop"]);
    expect(desktop.serverManaged).toBe(true);
    expect(desktop.defaultEnabled).toBe(true);
    expect(desktop.capabilities).toEqual(["lifecycle", "services", "events"]);
    expect(desktop.activationEvents).toEqual(["onSlot:settings_panel", "onEvent:theme.*"]);
    expect(() => validateClientManifest(desktop)).not.toThrow();
  });

  it("calls GET and POST /api/theme matching backend routes", async () => {
    const { http, get, post } = createMockHttp();
    const page = makeThemePage();
    const reply: ThemeSetReply = { ok: true, ...page, choice: { ...page.choice, appearance: "dark" } };
    get.mockResolvedValueOnce(page);
    post.mockResolvedValueOnce(reply).mockResolvedValueOnce(reply);

    const client = createThemeClient(http);
    expect(await client.getTheme()).toEqual(page);
    expect(await client.setTheme({ appearance: "dark" })).toEqual(reply);
    expect(await client.previewTheme({ preset: "paper" })).toEqual(reply);

    expect(get).toHaveBeenCalledWith("/api/theme");
    expect(post).toHaveBeenNthCalledWith(1, "/api/theme", { appearance: "dark" });
    expect(post).toHaveBeenNthCalledWith(2, "/api/theme", { preset: "paper", preview: true });
  });

  it("validates hex colors, normalizes shorthand, and formats contrast", () => {
    expect(isValidHexColor("#36f")).toBe(true);
    expect(isValidHexColor("3366FF")).toBe(true);
    expect(isValidHexColor("blue")).toBe(false);
    expect(normalizeHexColor(" #36F ")).toBe("#3366ff");
    expect(normalizeHexColor("#zzzzzz")).toBeNull();
    expect(isThemeAppearance("dark")).toBe(true);
    expect(isThemeAppearance("sepia")).toBe(false);
    expect(formatAppearanceLabel("system")).toBe("System");

    const page = makeThemePage();
    expect(findThemePreset(page, "paper")?.name).toBe("Paper");
    expect(formatThemeContrastLabel(page)).toBe("Light 5.2:1 · Dark 6.1:1");
    expect(getThemeContrastTone(page)).toBe("success");
    expect(getThemeContrastTone({ contrast: { ...page.contrast, aa: false } })).toBe("warn");
  });

  it("updates store on setTheme and leaves stored page untouched on previewTheme", async () => {
    const { http, get, post } = createMockHttp();
    const page = makeThemePage();
    const darkPage = makeThemePage({ choice: { ...page.choice, appearance: "dark" } });
    const paperPage = makeThemePage({ choice: { ...page.choice, preset: "paper" } });
    get.mockResolvedValueOnce(page);
    post.mockResolvedValueOnce({ ok: true, ...darkPage }).mockResolvedValueOnce({ ok: true, ...paperPage });

    const store = createThemeStore();
    await store.refresh(http);
    expect(store.getSnapshot().page?.choice.appearance).toBe("system");

    await store.setTheme({ appearance: "dark" }, http);
    expect(store.getSnapshot().page?.choice.appearance).toBe("dark");

    const previewed = await store.previewTheme({ preset: "paper" }, http);
    expect(previewed?.choice.preset).toBe("paper");
    expect(store.getSnapshot().page?.choice.preset).toBe("monochrome");

    store.reset();
    expect(store.getSnapshot().page).toBeNull();
  });

  it("builds a valid declarative JSON view and validates custom accent actions", async () => {
    const { http, get, post } = createMockHttp();
    const page = makeThemePage();
    const updated = makeThemePage({ choice: { ...page.choice, accent: "#3366ff" } });
    get.mockResolvedValueOnce(page);
    post.mockResolvedValueOnce({ ok: true, ...updated });

    const store = createThemeStore();
    await store.refresh(http);

    const doc = buildThemeSettingsView(store.getSnapshot());
    expect(() => validateExtensionViewDocument(doc)).not.toThrow();
    expect(findNode(doc, "theme-appearance")).toBeDefined();
    expect(findNode(doc, "theme-ember-tint")).toBeDefined();

    const provider = createThemeDeclarativeViewProvider({ store, getHttp: () => http });
    await provider.onAction?.({ actionId: THEME_VIEW_ACTIONS.setAccentDraft, value: "not-a-color" });
    await provider.onAction?.({ actionId: THEME_VIEW_ACTIONS.applyAccent });
    expect(findNode(provider.getDocument(), "theme-validation-error")).toBeDefined();
    expect(post).not.toHaveBeenCalled();

    await provider.onAction?.({ actionId: THEME_VIEW_ACTIONS.setAccentDraft, value: "#36F" });
    await provider.onAction?.({ actionId: THEME_VIEW_ACTIONS.applyAccent });
    expect(post).toHaveBeenCalledWith("/api/theme", { accent: "#3366ff" });
    expect(store.getSnapshot().page?.choice.accent).toBe("#3366ff");
  });

  it("refreshes on theme plugin events via client kernel", async () => {
    const { http, get } = createMockHttp();
    get.mockResolvedValue(makeThemePage());

    const store = createThemeStore();
    const kernel = createClientKernel({ platform: "desktop" });
    kernel.registerService(HOST_HTTP_TOKEN, http);
    kernel.registerPlugin(createThemeExtension({ store }));

    kernel.emitEvent({ topic: "theme_changed", pluginId: THEME_PLUGIN_ID });
    await Promise.resolve();
    await Promise.resolve();

    expect(get).toHaveBeenCalledWith("/api/theme");
    expect(store.getSnapshot().page).not.toBeNull();
  });
});
