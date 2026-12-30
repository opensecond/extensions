import type {
  CloseScreenSessionResponse,
  CreateScreenSessionResponse,
  ScreenControlActionResponse,
  ScreenSessionSnapshot,
  ScreenSignalRequest,
  ScreenSignalResponse,
  SignedViewerTokenDto,
} from "@opensecond/api-types";
import { validateClientManifest, type HostHttpClient, type HostHttpOptions } from "@opensecond/client-kernel";
import { describe, expect, it, vi } from "vitest";
import { SCREEN_PLUGIN_ID, createScreenManifest, createScreenSessionClient } from "./index.js";

const SAMPLE_TOKEN: SignedViewerTokenDto = {
  claims: {
    tokenId: "tok-1",
    vmId: "vm-cloud-01",
    sessionId: "scr-1",
    viewerId: "owner-mobile",
    principal: { kind: "human", id: "owner" },
    mode: "interactive",
    issuedAt: 1000,
    expiresAt: 1120,
  },
  mac: "aa".repeat(32),
};

function makeSession(controlState: ScreenSessionSnapshot["controlState"]): ScreenSessionSnapshot {
  return {
    id: "scr/1",
    vmId: "vm-cloud-01",
    owner: "owner",
    sidecarState: "running",
    displayBind: "127.0.0.1:8080",
    width: 1440,
    height: 900,
    maxFps: 30,
    enableWebrtc: true,
    controlState,
    activeController: controlState === "owner_in_control" ? "owner-mobile" : null,
    activeViewerCount: 1,
    maxConcurrentViewers: 4,
    viewers: [],
    createdAt: "2026-12-22T12:00:00.000Z",
    updatedAt: "2026-12-22T12:00:00.000Z",
  };
}

function makeMockHttp() {
  const get = vi.fn<(path: string, options?: HostHttpOptions) => Promise<unknown>>();
  const post = vi.fn<(path: string, body?: unknown, options?: HostHttpOptions) => Promise<unknown>>();
  const put = vi.fn<(path: string, body?: unknown, options?: HostHttpOptions) => Promise<unknown>>();
  const patch = vi.fn<(path: string, body?: unknown, options?: HostHttpOptions) => Promise<unknown>>();
  const del = vi.fn<(path: string, options?: HostHttpOptions) => Promise<unknown>>();
  const http: HostHttpClient = {
    get: <T>(path: string, options?: HostHttpOptions) => (options === undefined ? get(path) : get(path, options)) as Promise<T>,
    post: <T>(path: string, body?: unknown, options?: HostHttpOptions) =>
      (options === undefined ? post(path, body) : post(path, body, options)) as Promise<T>,
    put: <T>(path: string, body?: unknown, options?: HostHttpOptions) =>
      (options === undefined ? put(path, body) : put(path, body, options)) as Promise<T>,
    patch: <T>(path: string, body?: unknown, options?: HostHttpOptions) =>
      (options === undefined ? patch(path, body) : patch(path, body, options)) as Promise<T>,
    delete: <T>(path: string, options?: HostHttpOptions) => (options === undefined ? del(path) : del(path, options)) as Promise<T>,
  };
  return { http, post, del };
}

describe("manifest", () => {
  it("produces a valid default Live Screen manifest and merges overrides without mutating defaults", () => {
    const manifest = createScreenManifest();
    expect(manifest).toEqual({
      id: SCREEN_PLUGIN_ID,
      name: "Live Screen",
      version: "0.1.0",
      description: "Live-screen sessions, single-use viewer tokens, Selkies WebRTC signaling, and owner takeover.",
      capabilities: ["ui_slots", "lifecycle", "services"],
      serverManaged: false,
      defaultEnabled: true,
      activationEvents: ["onSlot:settings_panel"],
    });
    expect(() => validateClientManifest(manifest)).not.toThrow();

    const customized = createScreenManifest({
      platforms: ["desktop"],
      defaultEnabled: false,
      activationEvents: [],
    });
    expect(() => validateClientManifest(customized)).not.toThrow();
    expect(customized.platforms).toEqual(["desktop"]);
    expect(customized.defaultEnabled).toBe(false);
    expect(customized.activationEvents).toEqual([]);

    expect(createScreenManifest().defaultEnabled).toBe(true);
    expect(createScreenManifest().activationEvents).toEqual(["onSlot:settings_panel"]);
  });
});

describe("createScreenSessionClient", () => {
  it("calls all five screen session endpoints with URI-encoded session ids", async () => {
    const offerSignal: ScreenSignalRequest = {
      viewerId: "owner-mobile",
      viewerToken: SAMPLE_TOKEN,
      seq: 1,
      message: { type: "offer", sdp: "v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\ns=opensecond-mobile\r\nt=0 0\r\n" },
    };
    const created: CreateScreenSessionResponse = {
      session: makeSession("agent_in_control"),
      signalingEndpoint: "/api/screen/sessions/scr%2F1/signal",
      transport: "webrtc_selkies",
      viewerToken: SAMPLE_TOKEN,
    };
    const signaled: ScreenSignalResponse = {
      accepted: true,
      seq: 1,
      tokenRedeemed: true,
      session: makeSession("agent_in_control"),
      reply: { type: "answer", sdp: "v=0\r\ns=selkies\r\n" },
    };
    const takeover: ScreenControlActionResponse = { session: makeSession("owner_in_control") };
    const handback: ScreenControlActionResponse = { session: makeSession("agent_in_control") };
    const closed: CloseScreenSessionResponse = { closed: true, id: "scr/1", session: makeSession("observing") };

    const { http, post, del } = makeMockHttp();
    post.mockResolvedValueOnce(created).mockResolvedValueOnce(signaled).mockResolvedValueOnce(takeover).mockResolvedValueOnce(handback);
    del.mockResolvedValueOnce(closed);

    const client = createScreenSessionClient(http);
    await expect(client.createScreenSession({ vmId: "vm-cloud-01", mode: "interactive", enableWebrtc: true })).resolves.toEqual(created);
    await expect(client.sendScreenSignal("scr/1", offerSignal)).resolves.toEqual(signaled);
    await expect(client.takeoverScreenSession("scr/1", { viewerId: "owner-mobile" })).resolves.toEqual(takeover);
    await expect(client.handbackScreenSession("scr/1", { viewerId: "owner-mobile" })).resolves.toEqual(handback);
    await expect(client.closeScreenSession("scr/1")).resolves.toEqual(closed);

    expect(post).toHaveBeenNthCalledWith(1, "/api/screen/sessions", { vmId: "vm-cloud-01", mode: "interactive", enableWebrtc: true });
    expect(post).toHaveBeenNthCalledWith(2, "/api/screen/sessions/scr%2F1/signal", offerSignal);
    expect(post).toHaveBeenNthCalledWith(3, "/api/screen/sessions/scr%2F1/takeover", { viewerId: "owner-mobile" });
    expect(post).toHaveBeenNthCalledWith(4, "/api/screen/sessions/scr%2F1/handback", { viewerId: "owner-mobile" });
    expect(del).toHaveBeenCalledWith("/api/screen/sessions/scr%2F1");
  });
});
