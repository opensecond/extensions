import type { CloudVmSnapshot, SignedViewerTokenDto } from "@opensecond/api-types";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { CloudVmCard as DesktopCloudVmCard, LiveScreenModal, useLiveScreenSession } from "./desktop/index.js";
import { CLOUD_VM_FALLBACK_OFFER_SDP, MOBILE_FALLBACK_OFFER_SDP, buildSelkiesOfferSignal } from "./index.js";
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

describe("buildSelkiesOfferSignal", () => {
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
