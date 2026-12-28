import type { IncidentReportBlock, OpsReportReceiptBlock } from "@opensecond/api-types";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { OpsReportReceiptPill as DesktopOpsReportReceiptPill, ReportToOpsDialog } from "./desktop/index.js";
import {
  OPS_REPORT_DIGEST_VERSION,
  OPS_REPORT_NOTE_MAX_CHARS,
  buildOpsDetailChips,
  buildOpsMenuDescriptor,
  createClientReportId,
  extractOpsErrorInfo,
  formatOpsAppLabel,
  formatOpsNetworkState,
  formatOpsPlatform,
  formatOpsTime,
  formatOpsTransport,
  getIncidentReportBlock,
  getOpsReportReceiptBlock,
  hasIncidentReportBlock,
  opsMismatchBanner,
  opsMismatchParts,
  opsStatusLabel,
  truncateOpsTarget,
  type OpsOutboxEntry,
} from "./index.js";
import { OpsReportReceiptPill as MobileOpsReportReceiptPill, ReportToOpsSheet, type OpsMobileUiKit } from "./mobile/index.js";

const SAMPLE_RECEIPT: OpsReportReceiptBlock = {
  reportId: 7,
  targetRoomId: 20,
  targetRoomName: "ops",
  reportMessageId: 500,
  reportedAt: "2026-12-24T19:30:00.000Z",
  status: "open",
};

const SAMPLE_INCIDENT: IncidentReportBlock = {
  reportId: 7,
  status: "open",
  reportedAt: "2026-12-24T19:30:00.000Z",
  reportedBy: "Owner",
  note: "Reply stalled right after model switch",
  source: {
    spaceId: 2,
    spaceName: "Workspace",
    roomId: 14,
    roomName: "general",
    roomKind: "ongoing",
    messageId: 42,
    messageAt: "2026-12-24T19:25:00.000Z",
    authorKind: "assistant",
    authorLabel: "Lead",
    authorIsGuest: false,
    excerpt: "Partial response [secret: sk-…]",
    deepLink: "opensecond://room/14?message=42",
  },
  runtime: {
    runId: 8,
    sessionId: "sess-8",
    model: "model-a",
    driver: "acp",
    machine: "Studio Mini",
    traceSteps: 3,
  },
  telemetry: {
    appVersion: "0.1.0",
    platform: "darwin",
    networkState: "online",
    transport: "direct",
  },
  context: [],
};

const LOCAL_BASE: OpsOutboxEntry = {
  clientId: "cid-1",
  status: "pending",
  lastError: null,
  payload: {
    roomId: 14,
    messageId: 99,
    targetRoomName: "ops",
    includeContext: false,
    digestVersion: 1,
    previewDigest: "digest-1",
    clientReportId: "cid-1",
    clientReportedAt: "2026-12-24T19:30:00.000Z",
  },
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
  if (isValidElement(node)) return collectText((node as ReactElement<AnyProps>).props.children as ReactNode);
  return "";
}

function makeMobileUiKit(): OpsMobileUiKit {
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
    ScrollView: passthrough,
    Pressable: passthrough,
    Switch: passthrough,
    TextInput: passthrough,
    ActivityIndicator: passthrough,
    Text: passthrough,
    Button: passthrough,
    Icon: passthrough,
    Sheet: passthrough,
  };
}

describe("ops shared pure helpers", () => {
  it("exposes constants, block extractors, formatters, mismatch banners, and id generator", () => {
    expect(OPS_REPORT_DIGEST_VERSION).toBe(1);
    expect(OPS_REPORT_NOTE_MAX_CHARS).toBe(280);
    expect(hasIncidentReportBlock([{ kind: "incident_report", payload: SAMPLE_INCIDENT }])).toBe(true);
    expect(getIncidentReportBlock([{ kind: "incident_report", payload: SAMPLE_INCIDENT }])?.reportId).toBe(7);
    expect(getOpsReportReceiptBlock([{ kind: "ops_report_receipt", payload: SAMPLE_RECEIPT }])?.targetRoomName).toBe("ops");
    expect(hasIncidentReportBlock([])).toBe(false);

    expect(formatOpsTime(null)).toBe("");
    expect(formatOpsTime("not-a-date")).toBe("");
    expect(formatOpsTime("2026-12-24T19:30:00.000Z").length).toBeGreaterThan(0);

    expect(opsStatusLabel("open")).toBe("Open");
    expect(opsStatusLabel("investigating")).toBe("Investigating");
    expect(opsStatusLabel("resolved")).toBe("Resolved");
    expect(opsStatusLabel("custom")).toBe("Open");

    expect(formatOpsNetworkState("no_internet")).toBe("Offline");
    expect(formatOpsNetworkState("offline")).toBe("Server unreachable");
    expect(formatOpsNetworkState("degraded")).toBe("Reconnecting");
    expect(formatOpsNetworkState("online")).toBe("Online");
    expect(formatOpsTransport("direct")).toBe("Direct");
    expect(formatOpsTransport("fallback")).toBe("Fallback");
    expect(formatOpsTransport("preview")).toBe("Preview");
    expect(formatOpsPlatform("ios")).toBe("iOS");
    expect(formatOpsPlatform("android")).toBe("Android");
    expect(formatOpsPlatform("darwin")).toBe("macOS");
    expect(formatOpsPlatform("win32")).toBe("Windows");
    expect(formatOpsPlatform("linux")).toBe("Linux");
    expect(formatOpsAppLabel("0.1.0", "ios")).toBe("0.1.0 on iOS");
    expect(formatOpsAppLabel("  ", "darwin")).toBe("macOS");

    expect(opsMismatchParts("message_deleted")).toEqual({ title: "The message was deleted.", body: "" });
    expect(opsMismatchBanner("message_deleted")).toBe("The message was deleted.");
    expect(opsMismatchBanner("note_redacted")).toContain("hidden in your note");

    expect(truncateOpsTarget("short")).toBe("short");
    expect(truncateOpsTarget("a-very-long-incident-channel-name", 12)).toBe("a-very-long…");

    const idA = createClientReportId();
    const idB = createClientReportId();
    expect(idA.length).toBeGreaterThan(0);
    expect(idA).not.toBe(idB);
  });

  it("builds detail chips, dynamic menu descriptors, and extracts structural API errors", () => {
    const agentChips = buildOpsDetailChips({
      source: SAMPLE_INCIDENT.source,
      runtime: SAMPLE_INCIDENT.runtime,
      linked: { taskKey: "OPS-1", taskTitle: "Fix stall", taskStatus: "open", parentRoomName: "eng" },
      telemetry: SAMPLE_INCIDENT.telemetry,
    });
    expect(agentChips.map((chip) => chip.id)).toEqual(["room", "task", "model", "run", "app", "network"]);
    expect(agentChips.find((chip) => chip.id === "run")?.rows).toContainEqual({ label: "Steps", value: "3 (only the number)" });
    expect(agentChips.find((chip) => chip.id === "app")?.label).toBe("0.1.0 on macOS");

    const minimalChips = buildOpsDetailChips({ source: null, runtime: null, telemetry: null });
    expect(minimalChips).toEqual([{ id: "room", label: "Chat", rows: [{ label: "Room", value: "Chat" }] }]);

    expect(buildOpsMenuDescriptor(null, null)).toMatchObject({ kind: "new", label: "Report to Ops", icon: "bug" });
    expect(buildOpsMenuDescriptor(SAMPLE_RECEIPT, null)).toMatchObject({ kind: "open", label: "Open the report" });
    expect(buildOpsMenuDescriptor({ ...SAMPLE_RECEIPT, status: "investigating" }, null)).toMatchObject({ kind: "investigating" });
    expect(buildOpsMenuDescriptor({ ...SAMPLE_RECEIPT, status: "resolved", resolvedAt: "2026-12-24T19:45:00Z" }, null)).toMatchObject({
      kind: "report_again",
      label: "Report again",
    });
    expect(buildOpsMenuDescriptor(null, { ...LOCAL_BASE, status: "sending" })).toMatchObject({
      kind: "sending",
      subtitle: "Sending now",
      disabled: true,
    });
    expect(buildOpsMenuDescriptor(null, LOCAL_BASE)).toMatchObject({
      kind: "pending",
      subtitle: "Waiting to send. Open or discard",
    });
    expect(buildOpsMenuDescriptor(null, { ...LOCAL_BASE, status: "failed" })).toMatchObject({
      kind: "failed",
      subtitle: "Didn't send. Your note is kept",
    });
    expect(
      buildOpsMenuDescriptor(null, {
        ...LOCAL_BASE,
        status: "review",
        payload: { ...LOCAL_BASE.payload, reviewMessage: "The message changed." },
      }),
    ).toMatchObject({ kind: "review", label: "Review before sending", subtitle: "The message changed." });

    const extracted = extractOpsErrorInfo({
      status: 409,
      message: "Conflict",
      body: { code: "preview_mismatch", mismatch: { reason: "note_redacted" } },
    });
    expect(extracted).toMatchObject({
      status: 409,
      code: "preview_mismatch",
      mismatch: { reason: "note_redacted" },
      message: "Conflict",
    });
    expect(extractOpsErrorInfo("boom").message).toBe("boom");
  });
});

describe("ops Desktop & Mobile views", () => {
  it("renders Desktop OpsReportReceiptPill states, testids, ARIA labels, and handlers", async () => {
    const notify = vi.fn();
    const onOpenReview = vi.fn();
    const onRetryLocal = vi.fn();
    const onJumpToMessage = vi.fn().mockResolvedValue(false);

    expect(DesktopOpsReportReceiptPill({})).toBeNull();

    const sendingTree = DesktopOpsReportReceiptPill({ localEntry: { ...LOCAL_BASE, status: "sending" } });
    expect(collectElements(sendingTree)[0]?.props["data-testid"]).toBe("ops-local-pill-99");
    expect(collectText(sendingTree)).toContain("Sending to #ops");

    const offlinePending = DesktopOpsReportReceiptPill({ localEntry: LOCAL_BASE, serverUnreachable: true });
    expect(collectText(offlinePending)).toContain("Can't reach your server");

    const reviewTree = DesktopOpsReportReceiptPill({
      localEntry: {
        ...LOCAL_BASE,
        status: "review",
        payload: { ...LOCAL_BASE.payload, reviewReason: "message_changed", reviewMessage: "The message changed." },
      },
      onOpenReview,
    });
    const reviewBtn = collectElements(reviewTree)[0];
    expect(reviewBtn?.props["data-testid"]).toBe("ops-review-pill-99");
    expect(reviewBtn?.props["aria-label"]).toBe("Review before sending. The message changed.");
    (reviewBtn?.props.onClick as (() => void) | undefined)?.();
    expect(onOpenReview).toHaveBeenCalledTimes(1);

    const failedTree = DesktopOpsReportReceiptPill({ localEntry: { ...LOCAL_BASE, status: "failed" }, onRetryLocal });
    const failedBtn = collectElements(failedTree)[0];
    expect(failedBtn?.props["data-testid"]).toBe("ops-failed-pill-99");
    expect(collectText(failedTree)).toContain("Try again");
    (failedBtn?.props.onClick as (() => void) | undefined)?.();
    expect(onRetryLocal).toHaveBeenCalledTimes(1);

    const receiptTree = DesktopOpsReportReceiptPill({
      receipt: { ...SAMPLE_RECEIPT, status: "resolved" },
      ui: { notify },
      onJumpToMessage,
    });
    const receiptBtn = collectElements(receiptTree)[0];
    expect(receiptBtn?.props["data-testid"]).toBe("ops-receipt-pill-7");
    expect(collectText(receiptTree)).toContain("Resolved in #ops");
    (receiptBtn?.props.onClick as (() => void) | undefined)?.();
    await Promise.resolve();
    expect(onJumpToMessage).toHaveBeenCalledWith(20, 500);
    expect(notify).toHaveBeenCalledWith({ title: "The message was deleted", tone: "neutral" });
  });

  it("renders Mobile OpsReportReceiptPill states, testIDs, hitSlop, and handlers", () => {
    const ui = makeMobileUiKit();
    const onPress = vi.fn();
    const onOpenReview = vi.fn();
    const onRetryLocal = vi.fn();

    expect(MobileOpsReportReceiptPill({ ui })).toBeNull();

    const pendingTree = MobileOpsReportReceiptPill({ localEntry: LOCAL_BASE, ui });
    const pendingEl = collectElements(pendingTree)[0];
    expect(pendingEl?.props.testID).toBe("ops-local-pill-99");
    expect(pendingEl?.props.hitSlop).toEqual({ top: 11, bottom: 11, left: 6, right: 6 });
    expect(collectText(pendingTree)).toContain("Will send when you're back online");

    const reviewTree = MobileOpsReportReceiptPill({
      localEntry: {
        ...LOCAL_BASE,
        status: "review",
        payload: { ...LOCAL_BASE.payload, reviewMessage: "Check it." },
      },
      ui,
      onOpenReview,
    });
    const reviewEl = collectElements(reviewTree)[0];
    expect(reviewEl?.props.testID).toBe("ops-review-pill-99");
    expect(reviewEl?.props.accessibilityLabel).toBe("Review before sending. Check it.");
    (reviewEl?.props.onPress as (() => void) | undefined)?.();
    expect(onOpenReview).toHaveBeenCalledTimes(1);

    const failedTree = MobileOpsReportReceiptPill({ localEntry: { ...LOCAL_BASE, status: "failed" }, ui, onRetryLocal });
    const failedEl = collectElements(failedTree)[0];
    expect(failedEl?.props.testID).toBe("ops-failed-pill-99");
    (failedEl?.props.onPress as (() => void) | undefined)?.();
    expect(onRetryLocal).toHaveBeenCalledTimes(1);

    const receiptTree = MobileOpsReportReceiptPill({
      receipt: { ...SAMPLE_RECEIPT, status: "investigating" },
      ui,
      onPress,
    });
    const receiptEl = collectElements(receiptTree)[0];
    expect(receiptEl?.props.testID).toBe("ops-receipt-pill-7");
    expect(collectText(receiptTree)).toContain("Investigating in #ops");
    (receiptEl?.props.onPress as (() => void) | undefined)?.();
    expect(onPress).toHaveBeenCalledWith(20, 500);
  });

  it("exports ReportToOpsDialog and guards ReportToOpsSheet when message is null", () => {
    expect(typeof ReportToOpsDialog).toBe("function");
    expect(typeof ReportToOpsSheet).toBe("function");
    const ui = makeMobileUiKit();
    const sheetResult = ReportToOpsSheet({
      message: null,
      roomId: 14,
      noInternet: false,
      serverUnreachable: false,
      onFallback: false,
      ui,
      digest: {
        clipUnicodeChars: (s, max) => Array.from(s).slice(0, max).join(""),
        trimOpsWhitespace: (s) => s.trim(),
        opsDigestAuthorKindFromSource: (kind) => (kind === "owner" ? "human" : "agent"),
        computeOpsReportDigest: () => "digest",
        computeOpsExcerptDigest: () => "excerpt",
      },
      onClose: () => undefined,
      onJumpToRoomMessage: () => undefined,
    });
    expect(sheetResult).toBeNull();
  });
});
