import type { BrowserInfo, BrowserInput, BrowserSession, BrowserTab } from "@opensecond/api-types";
import type { ClientLiveEvent, HostStorage } from "@opensecond/client-kernel";

/** Wire value reported in `BrowserInfo.control` when the workspace owner drives the browser. */
export const BROWSER_OWNER_CONTROL = "owner";

/** Wire value reported in `BrowserSession.mode` when this device holds interactive control. */
export const BROWSER_CONTROL_MODE = "control";

/** Wire value reported in `BrowserSession.mode` when this device is viewing read-only. */
export const BROWSER_VIEW_MODE = "view";

/** Storage key for persisting the client's stable browser control device identifier. */
export const BROWSER_DEVICE_KEY = "opensecond.browser.deviceId";

/** Empty idle [`BrowserInfo`] state used when no session is active. */
export const EMPTY_BROWSER_INFO: BrowserInfo = {
  connected: false,
  url: "",
  title: "Remote Browser",
  control: "agent",
  driver: null,
  handoff: null,
  device: null,
  tabs: [],
  fileRequest: null,
  chromeUI: false,
};

/** Semantic display tone for the live Browser status badge. */
export type BrowserSessionTone = "waiting" | "you" | "agent" | "idle";

/** Text and semantic tone descriptor for displaying Browser control status. */
export interface BrowserStatusDisplay {
  readonly text: string;
  readonly tone: BrowserSessionTone;
}

/** An IPv4 range expressed as its starting octets and prefix length. */
export interface Ipv4Range {
  readonly start: readonly [number, number, number, number];
  readonly bits: number;
  readonly why: string;
}

/** Private, loopback, and CGNAT IPv4 ranges allowed over plain HTTP on mobile ATS. */
export const privateIpv4Ranges: readonly Ipv4Range[] = [
  { start: [127, 0, 0, 0], bits: 8, why: "loopback" },
  { start: [10, 0, 0, 0], bits: 8, why: "private (RFC 1918)" },
  { start: [172, 16, 0, 0], bits: 12, why: "private (RFC 1918)" },
  { start: [192, 168, 0, 0], bits: 16, why: "private (RFC 1918)" },
  { start: [100, 64, 0, 0], bits: 10, why: "shared address space (RFC 6598)" },
];

/** Loopback and unique local IPv6 ranges allowed over plain HTTP. */
export const privateIpv6Ranges = ["::1/128", "fc00::/7"] as const;

/** Formats an [`Ipv4Range`] in CIDR notation. */
export const cidrOf = (range: Ipv4Range): string => `${range.start.join(".")}/${range.bits}`;

function parseIpv4(host: string): number | null {
  const parts = host.split(".");
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255)) return null;
  return parts.reduce((n, p) => n * 256 + Number(p), 0);
}

function inIpv4Range(addressValue: number, range: Ipv4Range): boolean {
  const start = range.start.reduce((n, p) => n * 256 + p, 0);
  const size = 2 ** (32 - range.bits);
  return addressValue >= start && addressValue < start + size;
}

function isPrivateIpv6(host: string): boolean {
  const normalized = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (!/^[0-9a-f:]+$/.test(normalized) || !normalized.includes(":")) return false;
  const groups = normalized.split(":").filter((g) => g !== "");
  const whole = normalized.includes("::") || groups.length === 8;
  const last = groups.at(-1);
  if (whole && last !== undefined && Number.parseInt(last, 16) === 1 && groups.slice(0, -1).every((g) => Number.parseInt(g, 16) === 0)) {
    return true;
  }
  const first = normalized.startsWith("::") ? 0 : Number.parseInt(groups[0] ?? "", 16);
  return (first & 0xfe00) === 0xfc00;
}

/** Returns `true` when `host` is localhost or a loopback/private/CGNAT IP literal. */
export function isLocalHost(host: string): boolean {
  const h = host.toLowerCase();
  if (h === "localhost") return true;
  const v4 = parseIpv4(h);
  if (v4 !== null) return privateIpv4Ranges.some((range) => inIpv4Range(v4, range));
  return h.startsWith("[") && isPrivateIpv6(h);
}

/** Formats a numeric task identifier with a configurable prefix. */
export function formatBrowserTaskKey(id: number | string, prefix = "T-"): string {
  return `${prefix}${id}`;
}

/** Returns `true` when this device holds owner control (or control has not yet been claimed by a specific device). */
export function isBrowserControlledByDevice(info: Pick<BrowserInfo, "control" | "device">, device: string | null): boolean {
  return info.control === BROWSER_OWNER_CONTROL && (info.device === null || info.device === undefined || info.device === device);
}

/** Alias matching mobile Browser modules. */
export const isMine = (info: Pick<BrowserInfo, "control" | "device">, device: string | null): boolean =>
  isBrowserControlledByDevice(info, device);

/** Returns `true` when the assistant handed control to the owner and no device has claimed it yet. */
export function isBrowserHandoffUnclaimed(info: Pick<BrowserInfo, "control" | "device">): boolean {
  return info.control === BROWSER_OWNER_CONTROL && info.device === "";
}

/** Alias matching mobile Browser modules. */
export const isUnclaimed = (info: Pick<BrowserInfo, "control" | "device">): boolean => isBrowserHandoffUnclaimed(info);

/** Returns `true` when the browser is paused waiting on the owner on this device. */
export function isBrowserWaitingOnOwner(info: Pick<BrowserInfo, "control" | "device" | "handoff">, device: string | null): boolean {
  return isBrowserHandoffUnclaimed(info) || (isBrowserControlledByDevice(info, device) && Boolean(info.handoff));
}

/** Alias matching mobile Browser modules. */
export const waitsOnYou = (info: Pick<BrowserInfo, "control" | "device" | "handoff">, device: string | null): boolean =>
  isBrowserWaitingOnOwner(info, device);

/** Returns `true` when the session advertises a non-empty live-view stream URL. */
export function isBrowserSessionAvailable(session: Pick<BrowserSession, "url"> | null | undefined): boolean {
  return Boolean(session?.url && session.url.trim().length > 0);
}

/** Returns `true` when the session has an available URL and interactive control mode. */
export function isBrowserSessionInteractive(session: Pick<BrowserSession, "mode" | "url"> | null | undefined): boolean {
  return isBrowserSessionAvailable(session) && session?.mode === BROWSER_CONTROL_MODE;
}

/** Formats the current live-view session access level into a concise label. */
export function formatBrowserSessionMode(session: Pick<BrowserSession, "mode" | "url"> | null | undefined): string {
  if (!isBrowserSessionAvailable(session)) return "Unavailable";
  if (session?.mode === BROWSER_CONTROL_MODE) return "Interactive control";
  if (session?.mode === BROWSER_VIEW_MODE) return "View only";
  const trimmed = session?.mode.trim() ?? "";
  return trimmed.length > 0 ? trimmed : "View only";
}

/** Human-readable status text describing who currently controls the remote browser. */
export function statusText(
  info: Pick<BrowserInfo, "control" | "device" | "driver" | "task">,
  device: string | null,
  taskKeyPrefix = "T-",
): string {
  if (isUnclaimed(info)) return "OpenSecond asked you to take over";
  if (isMine(info, device)) return "You're driving";
  if (info.control === BROWSER_OWNER_CONTROL) return "Driving on your other device";
  if (!info.driver) return "Watching";
  const who = info.driver === "OpenSecond" ? "OpenSecond is driving" : `${info.driver} is driving`;
  return `${who}${info.task ? ` · ${formatBrowserTaskKey(info.task, taskKeyPrefix)}` : ""}`;
}

/** Chat summary line shown while the browser waits on the owner, or `null` otherwise. */
export function handoffLine(info: BrowserInfo | null | undefined, device: string | null): string | null {
  if (!info || info.control !== BROWSER_OWNER_CONTROL) return null;
  if (!isUnclaimed(info) && !(isMine(info, device) && info.handoff)) return null;
  return info.handoff ? `OpenSecond handed you the browser: ${info.handoff}` : "OpenSecond handed you the browser";
}

/** Computes the status pill label and tone for the remote browser relative to `device`. */
export function formatBrowserStatus(
  info: Pick<BrowserInfo, "control" | "device" | "driver" | "handoff" | "task">,
  device: string | null,
): BrowserStatusDisplay {
  if (isBrowserWaitingOnOwner(info, device)) {
    return { text: "Paused · waiting on you", tone: "waiting" };
  }
  if (info.control === BROWSER_OWNER_CONTROL) {
    return {
      text: isBrowserControlledByDevice(info, device) ? "You're driving" : "Driving on your other device",
      tone: "you",
    };
  }
  if (!info.driver) {
    return { text: "Watching", tone: "idle" };
  }
  const text = info.driver === "OpenSecond" ? "OpenSecond is driving" : `${info.driver} is driving`;
  return { text, tone: "agent" };
}

/** Computes the mobile status pill label and tone including task key when driving. */
export function browserStatus(
  info: Pick<BrowserInfo, "control" | "device" | "driver" | "handoff" | "task">,
  device: string | null,
  taskKeyPrefix = "T-",
): BrowserStatusDisplay {
  if (waitsOnYou(info, device)) return { text: "Paused · waiting on you", tone: "waiting" };
  if (info.control === BROWSER_OWNER_CONTROL) return { text: statusText(info, device, taskKeyPrefix), tone: "you" };
  return { text: statusText(info, device, taskKeyPrefix), tone: info.driver ? "agent" : "idle" };
}

/** Display name for the teammate driving or handing off the browser. */
export const driverName = (info: Pick<BrowserInfo, "driver">): string => info.driver?.trim() || "OpenSecond";

/** Returns the currently active tab from `BrowserInfo`, if reported. */
export function getActiveBrowserTab(info: Pick<BrowserInfo, "tabs">): BrowserTab | undefined {
  return info.tabs?.find((tab) => tab.active);
}

/** Alias matching mobile Browser modules. */
export const activeTab = getActiveBrowserTab;

/** Extracts a concise site hostname or page title label for the active tab. */
export function extractBrowserSiteLabel(info: Pick<BrowserInfo, "tabs" | "url">): string {
  const tab = getActiveBrowserTab(info);
  const url = tab?.url ?? info.url ?? "";
  if (url === "" || url === "about:blank") return "New tab";
  const match = /^https?:\/\/([^/?#:]+)/.exec(url);
  if (match?.[1]) {
    return match[1].replace(/^www\./, "");
  }
  return tab?.title || url;
}

/** Alias matching mobile Browser modules. */
export const site = extractBrowserSiteLabel;

/** Splits the active tab URL into highlighted site host and muted path suffix. */
export function addressParts(info: Pick<BrowserInfo, "tabs" | "url">): { readonly host: string; readonly rest: string } {
  const url = getActiveBrowserTab(info)?.url ?? info.url ?? "";
  const match = /^https?:\/\/[^/?#]+(\/[^?#]*)?/.exec(url);
  const path = match?.[1] ?? "";
  return { host: site(info), rest: path === "/" ? "" : path };
}

/** Returns `true` when the active tab URL uses HTTPS. */
export const isSecure = (info: Pick<BrowserInfo, "tabs" | "url">): boolean =>
  (getActiveBrowserTab(info)?.url ?? info.url ?? "").startsWith("https://");

/** Full editable URL string for the active tab (empty for `about:blank`). */
export function address(info: Pick<BrowserInfo, "tabs" | "url">): string {
  const url = getActiveBrowserTab(info)?.url ?? info.url ?? "";
  return url === "about:blank" ? "" : url;
}

/** Splits an arbitrary URL string into host, path+query, and HTTPS flag. */
export function splitUrl(url: string): { readonly host: string; readonly path: string; readonly secure: boolean } {
  try {
    const parsed = new URL(url);
    return {
      host: parsed.host,
      path: `${parsed.pathname === "/" ? "" : parsed.pathname}${parsed.search}`,
      secure: parsed.protocol === "https:",
    };
  } catch {
    return { host: url, path: "", secure: false };
  }
}

/** Formats a browser event timestamp for compact display. */
export function formatBrowserTimestamp(at: string | null | undefined): string {
  if (!at) return "";
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

/** Explains why the live view stream failed to open on the current platform. */
export function liveViewFailure(url: string, why: string | number | undefined, os: string): string {
  const match = /^(https?):\/\/(\[[^\]]+\]|[^/?#:]+)/i.exec(url);
  const host = match?.[2] ?? url;
  if (os === "ios" && match?.[1]?.toLowerCase() === "http" && !isLocalHost(host)) {
    return `The live view's address (${host}) can't be opened: it needs https, or a private IP over http.`;
  }
  if (why === 401) {
    return `The live view (${host}) refused the sign-in the server gave (HTTP 401): its user or password isn't the one the stream was set up with.`;
  }
  const detail = typeof why === "number" ? `HTTP ${why}` : why?.trim();
  return `The live view (${host}) didn't load${detail ? `: ${detail}` : "."}`;
}

/** Health tracking state for the embedded live-view stream. */
export interface StreamWatch {
  readonly since: number;
  readonly pictures: boolean;
  readonly open: number;
}

/** Grace period before a stream with zero frames is treated as stalled. */
export const firstPictureMs = 12_000;

/** Grace period after a stream's socket stops reporting open before treating it as stalled. */
export const openGapMs = 8_000;

/** Initializes a [`StreamWatch`] at `now`. */
export const watchStream = (now: number): StreamWatch => ({ since: now, pictures: false, open: 0 });

/** Updates [`StreamWatch`] with a health report emitted by the live-view script. */
export function noteStream(watch: StreamWatch, report: { readonly chunks: number; readonly open: boolean }, now: number): StreamWatch {
  return { since: watch.since, pictures: watch.pictures || report.chunks > 0, open: report.open ? now : watch.open };
}

/** Returns `true` when the live-view stream failed to render frames or lost its open connection. */
export function streamStalled(watch: StreamWatch, now: number): boolean {
  return watch.pictures ? now - watch.open >= openGapMs : now - watch.since >= firstPictureMs;
}

/** Parses a JSON stream-health message posted by the injected WebView script. */
export function parseStreamReport(data: string): { readonly chunks: number; readonly open: boolean } | null {
  try {
    const parsed = JSON.parse(data) as { type?: unknown; chunks?: unknown; open?: unknown };
    return parsed.type === "opensecond-stream" && typeof parsed.chunks === "number" && typeof parsed.open === "boolean"
      ? { chunks: parsed.chunks, open: parsed.open }
      : null;
  } catch {
    return null;
  }
}

/** Extracts a non-empty trimmed `device` string from a live Browser event payload when present. */
export function extractBrowserEventDevice(event: ClientLiveEvent): string | undefined {
  const payload = event.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return undefined;
  }
  const device = (payload as Record<string, unknown>).device;
  if (typeof device !== "string") {
    return undefined;
  }
  const trimmed = device.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Normalizes text typed into the desktop address bar into an absolute navigation URL. */
export function normalizeBrowserGoUrl(input: string): string {
  const trimmed = input.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://duckduckgo.com/?q=${encodeURIComponent(trimmed)}`;
}

/** Applies a [`BrowserInput`] locally for preview and demo sessions. */
export function applyLocalBrowserInput(
  prev: BrowserInfo,
  input: BrowserInput,
  agentDriver: string | null,
): { readonly info: BrowserInfo; readonly agentDriver: string | null } {
  if (input.kind === "takeover") {
    const remembered = prev.driver && prev.driver !== "You" ? prev.driver : agentDriver;
    return { info: { ...prev, control: BROWSER_OWNER_CONTROL, device: input.device, driver: "You" }, agentDriver: remembered };
  }
  if (input.kind === "handback") {
    return { info: { ...prev, control: "agent", device: null, driver: agentDriver ?? "OpenSecond", handoff: null }, agentDriver };
  }
  if (input.kind === "go") {
    return { info: { ...prev, url: normalizeBrowserGoUrl(input.url), title: input.url }, agentDriver };
  }
  if (input.kind === "tab") {
    const nextTabs = (prev.tabs ?? []).map((t) => ({ ...t, active: t.id === input.id }));
    const active = nextTabs.find((t) => t.active);
    return { info: { ...prev, tabs: nextTabs, url: active?.url ?? prev.url, title: active?.title ?? prev.title }, agentDriver };
  }
  if (input.kind === "newtab") {
    const nextId = Math.max(0, ...(prev.tabs ?? []).map((t) => t.id)) + 1;
    const nextTabs: BrowserTab[] = [
      ...(prev.tabs ?? []).map((t) => ({ ...t, active: false })),
      { id: nextId, url: "about:blank", title: "New Tab", active: true },
    ];
    return { info: { ...prev, tabs: nextTabs, url: "about:blank", title: "New Tab" }, agentDriver };
  }
  if (input.kind === "closetab") {
    const targetId = input.id ?? prev.tabs?.find((t) => t.active)?.id;
    const kept = (prev.tabs ?? []).filter((t) => t.id !== targetId);
    if (kept[0]) kept[0] = { ...kept[0], active: true };
    return { info: { ...prev, tabs: kept, url: kept[0]?.url ?? "about:blank", title: kept[0]?.title ?? "New Tab" }, agentDriver };
  }
  if (input.kind === "chrome") {
    return { info: { ...prev, chromeUI: input.show }, agentDriver };
  }
  return { info: prev, agentDriver };
}

/** Reads or creates a stable random device ID persisted inside injected [`HostStorage`]. */
export function getOrCreateBrowserDevice(storage: HostStorage): string {
  const existing = storage.get<unknown>(BROWSER_DEVICE_KEY);
  if (typeof existing === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) {
    return existing;
  }
  const bytes = new Uint8Array(16);
  const cryptoApi = (globalThis as { crypto?: { getRandomValues?: (target: Uint8Array) => Uint8Array } }).crypto;
  if (typeof cryptoApi?.getRandomValues === "function") {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const id = `zd-${hex}`;
  storage.set(BROWSER_DEVICE_KEY, id);
  return id;
}

const STREAM_ONLY_SCRIPT = `
(() => {
  const doc = globalThis.document;
  const s = doc.createElement("style");
  s.textContent = ".virtual-keyboard-button, .keyboard-toggle-button, .toggle-handle { display: none !important; }";
  (doc.head || doc.documentElement).appendChild(s);
})();
`;

/** Generates a script informing the view-only stream client of the remote virtual screen dimensions. */
export function screenSize(width: number, height: number): string {
  const w = Math.round(Number(width));
  const h = Math.round(Number(height));
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return "";
  return `
(() => {
  let transport = null;
  Object.defineProperty(globalThis, "selkiesTransport", { configurable: true, get: () => transport, set: (t) => {
    transport = t;
    if (!t) return;
    let handler = null, told = false;
    Object.defineProperty(t, "onmessage", { configurable: true, get: () => handler, set: (fn) => {
      handler = fn && ((e) => { if (typeof e.data === "string" && e.data.includes('"stream_resolution"')) told = true; return fn.call(t, e); });
      if (fn) for (const ms of [1000, 2500, 5000, 9000]) setTimeout(() => {
        if (!told && handler) fn.call(t, { data: JSON.stringify({ type: "stream_resolution", width: ${w}, height: ${h}, displayId: "primary" }) });
      }, ms);
    } });
  } });
})();
`;
}

const STREAM_REPORT_SCRIPT = `
(() => {
  const report = () => {
    const t = globalThis.selkiesTransport;
    try {
      globalThis.ReactNativeWebView.postMessage(JSON.stringify({ type: "opensecond-stream", chunks: Number(globalThis.videoChunksReceived) || 0, open: !!t && t.readyState === 1 }));
    } catch (e) {}
  };
  report();
  setInterval(report, 2000);
})();
`;

const DRIVE_HELPERS_SCRIPT = `
(() => {
  const doc = globalThis.document;
  const send = (t, type, init) => t.dispatchEvent(new KeyboardEvent(type, Object.assign({ bubbles: true, cancelable: true, composed: true }, init)));
  const where = () => doc.activeElement || doc.body;
  const mods = [["ctrl", { key: "Control", code: "ControlLeft", keyCode: 17 }], ["shift", { key: "Shift", code: "ShiftLeft", keyCode: 16 }], ["alt", { key: "Alt", code: "AltLeft", keyCode: 18 }]];
  globalThis.__opensecondKey = (key, code, keyCode, m) => {
    const t = where(), on = mods.filter(([n]) => m && m[n]), flags = { ctrlKey: !!(m && m.ctrl), shiftKey: !!(m && m.shift), altKey: !!(m && m.alt) };
    for (const [, k] of on) send(t, "keydown", { ...k, ...flags });
    send(t, "keydown", { key, code, keyCode, which: keyCode, ...flags }); send(t, "keyup", { key, code, keyCode, which: keyCode, ...flags });
    for (const [, k] of on.reverse()) send(t, "keyup", { ...k });
  };
  globalThis.__opensecondText = (s) => { for (const ch of s) { const c = ch.toUpperCase().charCodeAt(0); globalThis.__opensecondKey(ch, "", c, { shift: ch !== ch.toLowerCase() }); } };
  globalThis.__opensecondPaste = (text) => {
    const d = new DataTransfer(); d.setData("text/plain", text);
    globalThis.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }));
    setTimeout(() => globalThis.__opensecondKey("v", "KeyV", 86, { ctrl: true }), 300);
  };
})();
`;

const TOUCH_AS_MOUSE_SCRIPT = `
(() => {
  const doc = globalThis.document;
  let zoom = 1, tx = 0, ty = 0, one = null, two = null, spin = null;
  const apply = () => { const b = doc.body; b.style.transformOrigin = "0 0"; b.style.transform = zoom === 1 ? "" : \`translate(\${tx}px, \${ty}px) scale(\${zoom})\`; };
  const at = (x, y) => doc.elementFromPoint(x, y) || doc.body;
  const mouse = (type, x, y, button, buttons, detail) => (type === "mousedown" ? at(x, y) : globalThis).dispatchEvent(new MouseEvent(type,
    { clientX: x, clientY: y, button, buttons, detail, bubbles: true, cancelable: true, view: globalThis }));
  const click = (x, y, button, detail) => { mouse("mousemove", x, y, 0, 0, 0); mouse("mousedown", x, y, button, button === 2 ? 2 : 1, detail); mouse("mouseup", x, y, button, 0, detail); };
  const wheel = (x, y, dx, dy) => at(x, y).dispatchEvent(new WheelEvent("wheel", { clientX: x, clientY: y, deltaX: dx, deltaY: dy, deltaMode: 0, bubbles: true, cancelable: true }));
  let lastTap = 0;
  const own = (e) => !e.target.closest || e.target.id === "overlayInput" || !e.target.closest("button, input, select, textarea, a, [role=button], .sidebar, .menu");
  const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  globalThis.addEventListener("touchstart", (e) => {
    if (!own(e)) return; stop(e);
    if (spin) { cancelAnimationFrame(spin); spin = null; }
    if (e.touches.length === 1) {
      const t = e.touches[0];
      one = { x: t.clientX, y: t.clientY, lx: t.clientX, ly: t.clientY, t: Date.now(), moved: false, mode: "tap", vy: 0, vx: 0, lt: Date.now() };
      one.timer = setTimeout(() => { if (one && !one.moved) one.mode = "long"; }, 500);
    } else if (e.touches.length === 2) {
      if (one) clearTimeout(one.timer); one = null;
      const [a, b] = e.touches, mx = (a.clientX + b.clientX) / 2, my = (a.clientY + b.clientY) / 2;
      two = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: zoom, mx, my, tx, ty };
    }
  }, { capture: true, passive: false });
  globalThis.addEventListener("touchmove", (e) => {
    if (!own(e)) return; stop(e);
    if (two && e.touches.length === 2) {
      const [a, b] = e.touches, mx = (a.clientX + b.clientX) / 2, my = (a.clientY + b.clientY) / 2;
      zoom = Math.min(4, Math.max(1, two.z * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / two.d));
      tx = mx - (two.mx - two.tx) * zoom / two.z; ty = my - (two.my - two.ty) * zoom / two.z;
      if (zoom === 1) { tx = 0; ty = 0; }
      apply(); return;
    }
    if (!one) return;
    const t = e.touches[0], dx = t.clientX - one.lx, dy = t.clientY - one.ly, now = Date.now();
    if (!one.moved && Math.hypot(t.clientX - one.x, t.clientY - one.y) > 10) {
      one.moved = true; clearTimeout(one.timer);
      if (one.mode === "long") { one.mode = "select"; mouse("mousedown", one.x, one.y, 0, 1, 1); } else one.mode = "scroll";
    }
    if (one.mode === "select") mouse("mousemove", t.clientX, t.clientY, 0, 1, 0);
    if (one.mode === "scroll") { wheel(t.clientX, t.clientY, -dx / zoom, -dy / zoom); const dt = Math.max(1, now - one.lt); one.vx = -dx / dt; one.vy = -dy / dt; }
    one.lx = t.clientX; one.ly = t.clientY; one.lt = now;
  }, { capture: true, passive: false });
  const end = (e) => {
    if (!own(e)) return; stop(e);
    if (two && e.touches.length < 2) { two = null; return; }
    if (!one) return;
    clearTimeout(one.timer);
    const g = one; one = null;
    if (g.mode === "long") click(g.x, g.y, 2, 1);
    else if (g.mode === "select") mouse("mouseup", g.lx, g.ly, 0, 0, 1);
    else if (g.mode === "tap") { const now = Date.now(), n = now - lastTap < 350 ? 2 : 1; lastTap = now; click(g.x, g.y, 0, n); }
    else if (g.mode === "scroll" && (Math.abs(g.vy) > 0.3 || Math.abs(g.vx) > 0.3)) {
      let vx = g.vx * 16, vy = g.vy * 16;
      const step = () => { vx *= 0.94; vy *= 0.94; if (Math.abs(vx) + Math.abs(vy) < 1) { spin = null; return; } wheel(g.lx, g.ly, vx / zoom, vy / zoom); spin = requestAnimationFrame(step); };
      spin = requestAnimationFrame(step);
    }
  };
  globalThis.addEventListener("touchend", end, { capture: true, passive: false });
  globalThis.addEventListener("touchcancel", end, { capture: true, passive: false });
  globalThis.__opensecondResetZoom = () => { zoom = 1; tx = 0; ty = 0; apply(); };
  let wait = null;
  globalThis.screen.orientation.addEventListener("change", () => {
    clearTimeout(wait);
    wait = setTimeout(() => {
      const t = globalThis.selkiesTransport, r = globalThis.devicePixelRatio, w = Math.round(globalThis.innerWidth * r / 2) * 2, h = Math.round(globalThis.innerHeight * r / 2) * 2;
      if (t && t.readyState === 1) { t.send(\`r,\${w}x\${h},primary\`); }
    }, 400);
  });
})();
`;

/** Generates the JavaScript snippet that synthesizes a key press inside the live view WebView. */
export function keyScript(key: string, code: string, keyCode: number, mods: { ctrl?: boolean; shift?: boolean } = {}): string {
  return `globalThis.__opensecondKey && globalThis.__opensecondKey(${JSON.stringify(key)}, ${JSON.stringify(code)}, ${keyCode}, ${JSON.stringify({ ctrl: !!mods.ctrl, shift: !!mods.shift })}); true;`;
}

/** Generates the JavaScript snippet that types literal characters into the live view WebView. */
export const textScript = (text: string): string =>
  `globalThis.__opensecondText && globalThis.__opensecondText(${JSON.stringify(text)}); true;`;

/** Generates the JavaScript snippet that pastes text into the live view WebView. */
export const pasteScript = (text: string): string =>
  `globalThis.__opensecondPaste && globalThis.__opensecondPaste(${JSON.stringify(text)}); true;`;

/** JavaScript snippet resetting pinch zoom inside the live view WebView. */
export const resetZoomScript = "globalThis.__opensecondResetZoom && globalThis.__opensecondResetZoom(); true;";

/** Builds the pre-content WebView injection script for view-only or interactive control mode. */
export function injected(mode: "control" | "view", screen: { width: number; height: number } | null | undefined): string {
  const parts = [
    STREAM_ONLY_SCRIPT,
    STREAM_REPORT_SCRIPT,
    mode === "view" && screen ? screenSize(screen.width, screen.height) : "",
    mode === "control" ? DRIVE_HELPERS_SCRIPT + TOUCH_AS_MOUSE_SCRIPT : "",
  ];
  return `${parts.join("\n")}\ntrue;`;
}

/** Computes backspace count and appended text between two consecutive typing-field values. */
export function typedChange(before: string, after: string): { readonly backspaces: number; readonly text: string } {
  if (after.startsWith(before)) return { backspaces: 0, text: after.slice(before.length) };
  if (before.startsWith(after)) return { backspaces: before.length - after.length, text: "" };
  return { backspaces: before.length, text: after };
}

/** Demo browser snapshot shown only when desktop demo mode (`?demo=1`) is enabled. */
export const DEMO_BROWSER: BrowserInfo = {
  connected: true,
  url: "https://airline.example.com/booking/seats",
  title: "Choose your seat",
  driver: "Scout",
  task: null,
  control: "agent",
  handoff: null,
  chromeUI: false,
  device: null,
  tabs: [{ id: 1, url: "https://airline.example.com/booking/seats", title: "Choose your seat", active: true }],
  fileRequest: null,
};

/** Demo conversation thread paired with [`DEMO_BROWSER`]. */
export const DEMO_BROWSER_THREAD = {
  role: "scout",
  subtitle: "Toronto flight · thread",
  ask: "Book me Seattle → Toronto on Jan 8, aisle seat, under $300.",
  who: "Prices, quotes and research · 9:20 AM",
  reply: "Found a nonstop at 7:05 AM for **$248** and held it. I’m picking an aisle seat now, you can watch on the right.",
  steps: [
    { text: "Search fares, Jan 8", state: "done" },
    { text: "Hold the best nonstop", state: "done" },
    { text: "Pick seat 14C, aisle", state: "now" },
    { text: "Pay with card ending 4421", state: "needs" },
  ] as const,
  turn: {
    tag: "Your turn · sign-in code",
    title: "The airline sent a 6-digit code to your phone.",
    body: "Take over to type it. Scout waits, then picks up right where you left off.",
  },
  footer: { step: "Step 3 of 4 · picking seat 14C, aisle", next: "Payment needs you next" },
} as const;

/** Taken/free/selected seat rows rendered by the desktop demo booking page (`x` taken, `.` free, `S` selected). */
export const DEMO_SEAT_ROWS: readonly (readonly [number, string])[] = [
  [8, "... x.."],
  [9, "xx. .xx"],
  [10, "x.. ..x"],
  [11, "xx. .xx"],
  [12, "..x ..."],
  [13, "... x.."],
  [14, "..S .x."],
  [15, "x.. ..x"],
  [16, "xx. .xx"],
  [17, "..x ..."],
  [18, "... x.."],
  [19, "xx. .xx"],
  [20, "x.. ..x"],
  [21, ".x. ..."],
];

/** Default preview snapshot used when running desktop Browser without a live backend. */
export const PREVIEW_BROWSER: BrowserInfo = {
  connected: true,
  url: "https://docs.opensecond.ai/architecture/overview",
  title: "Architecture Overview — OpenSecond",
  driver: "OpenSecond",
  task: 204,
  control: "agent",
  handoff: null,
  chromeUI: false,
  device: null,
  tabs: [{ id: 1, url: "https://docs.opensecond.ai/architecture/overview", title: "Architecture Overview", active: true }],
  fileRequest: null,
};
