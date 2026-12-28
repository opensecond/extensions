import type {
  CloseScreenSessionResponse,
  CloudVmSnapshot,
  CreateScreenSessionResponse,
  ScreenControlActionResponse,
  ScreenSessionSnapshot,
  ScreenSignalResponse,
  SignedViewerTokenDto,
} from "@opensecond/api-types";
import type { HostHttpClient, HostHttpOptions } from "@opensecond/client-kernel";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { CloudVmCard as DesktopCloudVmCard, LiveScreenModal, useLiveScreenSession } from "./desktop/index.js";
import { CLOUD_VM_FALLBACK_OFFER_SDP, MOBILE_FALLBACK_OFFER_SDP, buildSelkiesOfferSignal, createScreenSessionClient } from "./index.js";
import { CloudVmCard as MobileCloudVmCard, LiveScreenScreen, type CloudVmMobileUiKit } from "./mobile/index.js";

const SAMPLE_VM: CloudVmSnapshot = {
  id: "vm-cloud-01",
  hostname: "cloud-vm-01",
  state: "running",
  openInboundPorts: [],
  zeroOpenPorts: true,
  sshDisabled: true,
  relayEndpoint: "wss://relay.opensecond.example/v1/uplink",
  encryptionMode: "luks2_local_keyfile",
  hasDisplay: true,
  displayBind: "127.0.0.1:8080",
  displayWidth: 1440,
  displayHeight: 900,
  displayMaxFps: 30,
  displayWebrtc: true,
  activeTasks: 0,
  activeViewers: 1,
  isBilledCompute: true,
  canHibernate: true,
  displayIdleTimeoutSecs: 120,
  trueIdleTimeoutSecs: 900,
  cloudInitBytes: 2048,
  createdAt: "2026-12-22T12:00:00.000Z",
  updatedAt: "2026-12-22T12:00:00.000Z",
};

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

type AnyProps = Record<string, unknown>;

function collectElements(node: ReactNode, out: ReactElement<AnyProps>[] = []): ReactElement<AnyProps>[] {
  if (Array.isArray(node)) {
    for (const child of node as readonly ReactNode[]) collectElements(child, out);
    return out;
  }
  if (!isValidElement(node)) return out;
  const el = node as ReactElement<AnyProps>;
  out.push(el);
  if (el.props.children !== undefined) {
    collectElements(el.props.children as ReactNode, out);
  }
  return out;
}

function collectText(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return (node as readonly ReactNode[]).map((child) => collectText(child)).join("");
  if (isValidElement(node)) {
    const props = (node as ReactElement<AnyProps>).props;
    const label = typeof props.label === "string" ? props.label : "";
    return label + collectText(props.children as ReactNode);
  }
  return "";
}

function makeMobileUiKit(): CloudVmMobileUiKit {
  const passthrough = () => null;
  return {
    theme: {
      scheme: "light",
      colors: {
        background: "#FFFFFF",
        surface: "#FFFFFF",
        surfaceRaised: "#F7F3EA",
        border: "#DDDDDD",
        text: "#1B1712",
        textSecondary: "#5F564B",
        textTertiary: "#756B5F",
        accent: "#FFB84D",
        done: "#1F7A4D",
        needsYou: "#B86A0A",
        danger: "#C4382A",
      },
      spacing: { xs: 4, sm: 8, md: 12, lg: 16 },
      radius: { md: 10, lg: 14, pill: 9999 },
    },
    View: passthrough,
    Text: passthrough,
    Card: passthrough,
    Chip: passthrough,
    Button: passthrough,
    Screen: passthrough,
  };
}

describe("buildSelkiesOfferSignal & screen session client", () => {
  it("constructs default mobile and custom desktop Selkies offer envelopes", () => {
    const mobileSig = buildSelkiesOfferSignal("owner-mobile", SAMPLE_TOKEN, 1);
    expect(mobileSig).toEqual({
      viewerId: "owner-mobile",
      viewerToken: SAMPLE_TOKEN,
      seq: 1,
      message: { type: "offer", sdp: MOBILE_FALLBACK_OFFER_SDP },
    });

    const desktopSig = buildSelkiesOfferSignal("owner-tab", SAMPLE_TOKEN, 2, CLOUD_VM_FALLBACK_OFFER_SDP);
    expect(desktopSig.message).toEqual({ type: "offer", sdp: CLOUD_VM_FALLBACK_OFFER_SDP });
  });

  it("calls all five screen session endpoints with URI-encoded session ids", async () => {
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
    await expect(client.sendScreenSignal("scr/1", buildSelkiesOfferSignal("owner-mobile", SAMPLE_TOKEN, 1))).resolves.toEqual(signaled);
    await expect(client.takeoverScreenSession("scr/1", { viewerId: "owner-mobile" })).resolves.toEqual(takeover);
    await expect(client.handbackScreenSession("scr/1", { viewerId: "owner-mobile" })).resolves.toEqual(handback);
    await expect(client.closeScreenSession("scr/1")).resolves.toEqual(closed);

    expect(post).toHaveBeenNthCalledWith(1, "/api/screen/sessions", { vmId: "vm-cloud-01", mode: "interactive", enableWebrtc: true });
    expect(post).toHaveBeenNthCalledWith(
      2,
      "/api/screen/sessions/scr%2F1/signal",
      buildSelkiesOfferSignal("owner-mobile", SAMPLE_TOKEN, 1),
    );
    expect(post).toHaveBeenNthCalledWith(3, "/api/screen/sessions/scr%2F1/takeover", { viewerId: "owner-mobile" });
    expect(post).toHaveBeenNthCalledWith(4, "/api/screen/sessions/scr%2F1/handback", { viewerId: "owner-mobile" });
    expect(del).toHaveBeenCalledWith("/api/screen/sessions/scr%2F1");
  });
});

describe("cloud-vm Desktop & Mobile views", () => {
  it("renders Desktop CloudVmCard testids, badges, and wake/sleep/screen callbacks", () => {
    const onWake = vi.fn();
    const onSleep = vi.fn();
    const onOpenScreen = vi.fn();

    const runningTree = DesktopCloudVmCard({ vm: SAMPLE_VM, onWake, onSleep, onOpenScreen });
    const runningEls = collectElements(runningTree);
    expect(runningEls.some((el) => el.props["data-testid"] === "cloud-vm-card-vm-cloud-01")).toBe(true);
    expect(collectText(runningEls.find((el) => el.props["data-testid"] === "cloud-vm-state-vm-cloud-01"))).toBe("Running");
    expect(collectText(runningTree)).toContain("Zero open ports");
    expect(collectText(runningTree)).toContain("1 viewer");

    const sleepBtn = runningEls.find((el) => el.props["data-testid"] === "cloud-vm-sleep-vm-cloud-01");
    (sleepBtn?.props.onClick as (() => void) | undefined)?.();
    expect(onSleep).toHaveBeenCalledWith("vm-cloud-01", "hibernate");

    const screenBtn = runningEls.find((el) => el.props["data-testid"] === "cloud-vm-screen-vm-cloud-01");
    (screenBtn?.props.onClick as (() => void) | undefined)?.();
    expect(onOpenScreen).toHaveBeenCalledWith(SAMPLE_VM);

    const sleepingTree = DesktopCloudVmCard({
      vm: { ...SAMPLE_VM, state: "hibernated", activeViewers: 2 },
      onWake,
      onSleep,
      onOpenScreen,
    });
    const sleepingEls = collectElements(sleepingTree);
    expect(collectText(sleepingEls.find((el) => el.props["data-testid"] === "cloud-vm-state-vm-cloud-01"))).toBe("Sleeping");
    expect(collectText(sleepingTree)).toContain("2 viewers");
    const wakeBtn = sleepingEls.find((el) => el.props["data-testid"] === "cloud-vm-wake-vm-cloud-01");
    (wakeBtn?.props.onClick as (() => void) | undefined)?.();
    expect(onWake).toHaveBeenCalledWith("vm-cloud-01");
  });

  it("renders Mobile CloudVmCard testIDs, badges, and wake/sleep/screen callbacks", () => {
    const ui = makeMobileUiKit();
    const onWake = vi.fn();
    const onSleep = vi.fn();
    const onOpenScreen = vi.fn();

    const runningTree = MobileCloudVmCard({ vm: SAMPLE_VM, ui, onWake, onSleep, onOpenScreen });
    const runningEls = collectElements(runningTree);
    expect(runningEls.some((el) => el.props.testID === "cloud-vm-card-vm-cloud-01")).toBe(true);
    expect(runningEls.find((el) => el.props.testID === "cloud-vm-state-vm-cloud-01")?.props.label).toBe("Running");
    expect(runningEls.some((el) => el.props.label === "Zero open ports")).toBe(true);

    (runningEls.find((el) => el.props.testID === "cloud-vm-sleep-vm-cloud-01")?.props.onPress as (() => void) | undefined)?.();
    expect(onSleep).toHaveBeenCalledWith("vm-cloud-01");

    (runningEls.find((el) => el.props.testID === "cloud-vm-screen-vm-cloud-01")?.props.onPress as (() => void) | undefined)?.();
    expect(onOpenScreen).toHaveBeenCalledWith(SAMPLE_VM);

    const sleepingEls = collectElements(
      MobileCloudVmCard({ vm: { ...SAMPLE_VM, state: "hibernated" }, ui, onWake, onSleep, onOpenScreen }),
    );
    expect(sleepingEls.find((el) => el.props.testID === "cloud-vm-state-vm-cloud-01")?.props.label).toBe("Sleeping");
    (sleepingEls.find((el) => el.props.testID === "cloud-vm-wake-vm-cloud-01")?.props.onPress as (() => void) | undefined)?.();
    expect(onWake).toHaveBeenCalledWith("vm-cloud-01");
  });

  it("exports LiveScreenModal, useLiveScreenSession, and LiveScreenScreen", () => {
    expect(typeof LiveScreenModal).toBe("function");
    expect(typeof useLiveScreenSession).toBe("function");
    expect(typeof LiveScreenScreen).toBe("function");
  });
});
