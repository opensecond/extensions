import type { BrowserInfo } from "@opensecond/api-types";
import { createMemoryHostStorage } from "@opensecond/client-kernel";
import { describe, expect, it } from "vitest";
import {
  BROWSER_DEVICE_KEY,
  DEMO_BROWSER,
  DEMO_BROWSER_THREAD,
  DEMO_SEAT_ROWS,
  EMPTY_BROWSER_INFO,
  PREVIEW_BROWSER,
  address,
  addressParts,
  applyLocalBrowserInput,
  browserStatus,
  cidrOf,
  driverName,
  firstPictureMs,
  formatBrowserTaskKey,
  formatBrowserTimestamp,
  getOrCreateBrowserDevice,
  handoffLine,
  injected,
  isLocalHost,
  isMine,
  isSecure,
  isUnclaimed,
  keyScript,
  liveViewFailure,
  normalizeBrowserGoUrl,
  noteStream,
  openGapMs,
  parseStreamReport,
  pasteScript,
  privateIpv4Ranges,
  privateIpv6Ranges,
  resetZoomScript,
  screenSize,
  site,
  splitUrl,
  statusText,
  streamStalled,
  textScript,
  typedChange,
  waitsOnYou,
  watchStream,
} from "./index.js";
import { BrowserDemoPage, BrowserPage } from "./desktop/index.js";
import { AddressRow, BrowserBar, BrowserScreen, DriveKeys, FileRequestNote, LiveView } from "./mobile/index.js";

function info(extra: Partial<BrowserInfo> = {}): BrowserInfo {
  return {
    connected: true,
    url: "https://www.example.com/book?ref=1",
    title: "Book a room",
    control: "agent",
    tabs: [{ id: 1, url: "https://www.example.com/book?ref=1", title: "Book a room", active: true }],
    ...extra,
  };
}

describe("Browser pure view helpers", () => {
  it("evaluates ownership, handoff status, URL parsing, and local network checks", () => {
    const owned = info({ control: "owner", device: "dev-1", handoff: "Enter 2FA code", driver: "Scout" });
    expect(isMine(owned, "dev-1")).toBe(true);
    expect(isMine(owned, "dev-2")).toBe(false);
    expect(isUnclaimed(info({ control: "owner", device: "" }))).toBe(true);
    expect(waitsOnYou(owned, "dev-1")).toBe(true);
    expect(browserStatus(owned, "dev-1")).toEqual({ text: "Paused · waiting on you", tone: "waiting" });
    expect(handoffLine(owned, "dev-1")).toBe("OpenSecond handed you the browser: Enter 2FA code");
    expect(handoffLine(info({ control: "agent" }), "dev-1")).toBeNull();
    expect(statusText(info({ driver: "Scout", task: 42 }), "dev-1")).toBe(`Scout is driving · ${formatBrowserTaskKey(42)}`);
    expect(driverName({ driver: "  " })).toBe("OpenSecond");

    expect(site(info())).toBe("example.com");
    expect(addressParts(info())).toEqual({ host: "example.com", rest: "/book" });
    expect(isSecure(info())).toBe(true);
    expect(address(info({ url: "about:blank", tabs: [] }))).toBe("");
    expect(splitUrl("https://airline.example.com/seats?row=14")).toEqual({
      host: "airline.example.com",
      path: "/seats?row=14",
      secure: true,
    });
    expect(splitUrl("not a url")).toEqual({ host: "not a url", path: "", secure: false });
    expect(formatBrowserTimestamp("2026-12-28T14:05:00.000Z")).toMatch(/^\d{1,2}:\d{2}\s?[AP]M$/);
    expect(formatBrowserTimestamp("invalid")).toBe("");

    expect(privateIpv4Ranges.map(cidrOf)).toContain("100.64.0.0/10");
    expect(privateIpv6Ranges).toEqual(["::1/128", "fc00::/7"]);
    expect(isLocalHost("localhost")).toBe(true);
    expect(isLocalHost("192.168.1.10")).toBe(true);
    expect(isLocalHost("[::1]")).toBe(true);
    expect(isLocalHost("[fd00::1]")).toBe(true);
    expect(isLocalHost("example.com")).toBe(false);

    expect(liveViewFailure("http://public.example.com:8080", "Blocked", "ios")).toContain("needs https");
    expect(liveViewFailure("https://stream.example.com", 401, "ios")).toContain("HTTP 401");
    expect(liveViewFailure("https://stream.example.com", 502, "android")).toContain("HTTP 502");
  });

  it("tracks stream watchdog state and parses health messages", () => {
    const start = watchStream(1_000);
    expect(streamStalled(start, 1_000 + firstPictureMs - 1)).toBe(false);
    expect(streamStalled(start, 1_000 + firstPictureMs)).toBe(true);

    const parsed = parseStreamReport('{"type":"opensecond-stream","chunks":3,"open":true}');
    expect(parsed).toEqual({ chunks: 3, open: true });
    expect(parseStreamReport('{"type":"other"}')).toBeNull();
    expect(parseStreamReport("bad json")).toBeNull();

    const active = noteStream(start, parsed!, 5_000);
    expect(active.pictures).toBe(true);
    expect(streamStalled(active, 5_000 + openGapMs - 1)).toBe(false);
    expect(streamStalled(active, 5_000 + openGapMs)).toBe(true);
  });

  it("builds WebView scripts cleanly without bare DOM globals and computes typing diffs", () => {
    expect(screenSize(0, 800)).toBe("");
    expect(screenSize(1280, 720)).toContain("stream_resolution");

    const viewScript = injected("view", { width: 1280, height: 720 });
    expect(viewScript).toContain("globalThis.selkiesTransport");
    expect(viewScript).toContain("1280");
    expect(viewScript).not.toContain("__opensecondKey");

    const controlScript = injected("control", null);
    expect(controlScript).toContain("globalThis.__opensecondKey");
    expect(controlScript).toContain("globalThis.__opensecondResetZoom");
    expect(controlScript).toContain("globalThis.document");

    expect(keyScript("f", "KeyF", 70, { ctrl: true })).toContain('"ctrl":true');
    expect(textScript("hello")).toContain('"hello"');
    expect(pasteScript("clip")).toContain('"clip"');
    expect(resetZoomScript).toContain("__opensecondResetZoom");

    expect(typedChange("abc", "abcdef")).toEqual({ backspaces: 0, text: "def" });
    expect(typedChange("abcdef", "abc")).toEqual({ backspaces: 3, text: "" });
    expect(typedChange("abc", "xyz")).toEqual({ backspaces: 3, text: "xyz" });
  });

  it("reduces local browser inputs, persists device IDs in HostStorage, and exports UI components", () => {
    expect(normalizeBrowserGoUrl("https://example.com")).toBe("https://example.com");
    expect(normalizeBrowserGoUrl("opensecond")).toBe("https://duckduckgo.com/?q=opensecond");

    const base = { ...EMPTY_BROWSER_INFO, ...PREVIEW_BROWSER };
    const taken = applyLocalBrowserInput(base, { kind: "takeover", device: "dev-1" }, null);
    expect(taken.info.control).toBe("owner");
    expect(taken.info.device).toBe("dev-1");
    expect(taken.agentDriver).toBe("OpenSecond");

    const addedTab = applyLocalBrowserInput(taken.info, { kind: "newtab" }, taken.agentDriver);
    expect(addedTab.info.tabs).toHaveLength(2);
    const closedTab = applyLocalBrowserInput(addedTab.info, { kind: "closetab", id: 2 }, addedTab.agentDriver);
    expect(closedTab.info.tabs).toHaveLength(1);
    const chromeOn = applyLocalBrowserInput(closedTab.info, { kind: "chrome", show: true }, closedTab.agentDriver);
    expect(chromeOn.info.chromeUI).toBe(true);
    const back = applyLocalBrowserInput(chromeOn.info, { kind: "handback" }, chromeOn.agentDriver);
    expect(back.info.control).toBe("agent");
    expect(back.info.driver).toBe("OpenSecond");

    const storage = createMemoryHostStorage();
    const id1 = getOrCreateBrowserDevice(storage);
    expect(id1).toMatch(/^zd-[0-9a-f]{32}$/);
    expect(storage.get(BROWSER_DEVICE_KEY)).toBe(id1);
    expect(getOrCreateBrowserDevice(storage)).toBe(id1);

    expect(DEMO_BROWSER.url).toContain("airline.example.com");
    expect(DEMO_BROWSER_THREAD.steps).toHaveLength(4);
    expect(DEMO_SEAT_ROWS.length).toBeGreaterThan(10);

    expect(typeof BrowserPage).toBe("function");
    expect(typeof BrowserDemoPage).toBe("function");
    expect(typeof BrowserScreen).toBe("function");
    expect(typeof BrowserBar).toBe("function");
    expect(typeof AddressRow).toBe("function");
    expect(typeof DriveKeys).toBe("function");
    expect(typeof FileRequestNote).toBe("function");
    expect(typeof LiveView).toBe("function");
  });
});
