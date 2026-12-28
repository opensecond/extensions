import { useEffect, useRef, useState } from "react";
import type { BrowserInfo, BrowserInput, BrowserSession } from "@opensecond/api-types";
import type { HostNavigation } from "@opensecond/client-kernel";
import {
  BROWSER_OWNER_CONTROL,
  browserStatus,
  driverName,
  isMine as isOwnedByDevice,
  isUnclaimed as isHandoffUnclaimed,
  keyScript,
  pasteScript,
  resetZoomScript,
  waitsOnYou,
} from "../model.js";
import { AddressRow, BrowserBar, type BrowserMobileUiKit, type BrowserSheetAction, type WebViewHandle } from "./BrowserBar.js";
import { DriveKeys } from "./DriveKeys.js";
import { FileRequestNote } from "./FileRequestNote.js";
import { LiveView } from "./LiveView.js";

const PAGE_RADIUS = 26;

/** Props accepted by the colocated mobile [`BrowserScreen`] component. */
export interface BrowserScreenProps {
  readonly uiKit: BrowserMobileUiKit;
  readonly info: BrowserInfo;
  readonly device: string | null;
  readonly session?: BrowserSession;
  readonly sessionError?: boolean;
  readonly stateLoaded?: boolean;
  readonly inputPending?: boolean;
  readonly inputError?: string | null;
  readonly navigation: HostNavigation;
  readonly onInput: (input: BrowserInput) => void;
  readonly onResetInputError?: () => void;
  readonly onRetrySession: () => void;
  readonly onUploadFile?: (uri: string, name: string) => Promise<void>;
  readonly onFileUploaded?: () => void;
  readonly onPasteText?: () => Promise<string | null>;
  readonly nowFn?: () => number;
}

/**
 * Mobile Live Browser screen: floating chrome, status pill, rounded page card with address row and embedded live view,
 * agent badge, handoff decision card, upload prompt, typing keys, shortcuts sheet, and Take over / Give back controls.
 */
export function BrowserScreen({
  uiKit,
  info,
  device,
  session,
  sessionError = false,
  stateLoaded = true,
  inputPending = false,
  inputError = null,
  navigation,
  onInput,
  onResetInputError,
  onRetrySession,
  onUploadFile,
  onFileUploaded,
  onPasteText,
  nowFn,
}: BrowserScreenProps) {
  const { colors, spacing, scheme, circleSize = 44 } = uiKit.theme;
  const {
    View,
    Pressable,
    Text,
    KeyboardStickyView,
    StatusBar,
    ActionSheet,
    FloatingTopBar,
    GlassCircle,
    GlassPill,
    Icon,
    PillButton,
    TeammateAvatar,
    TitleCapsule,
  } = uiKit;
  const insets = uiKit.insets ?? { top: 0, bottom: 0, left: 0, right: 0 };
  const okDot = colors.okDot ?? "#3BA56E";
  const glassShadow = colors.glassShadow ?? "#3C280A";
  const sun = colors.sun ?? "#FFB84D";
  const sunInk = colors.sunInk ?? "#1B1712";
  const sunFill = colors.sunFill ?? "#FFF6E4";
  const sunLine = colors.sunLine ?? "rgba(224, 148, 30, 0.42)";
  const work = colors.work ?? "#2F7FCB";

  const mine = isOwnedByDevice(info, device);
  const web = useRef<WebViewHandle | null>(null);
  const [typing, setTyping] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const keyboardOffset = { closed: 0, opened: insets.bottom };

  const takeOver = () => {
    if (device) onInput({ kind: "takeover", device });
  };

  const unclaimed = isHandoffUnclaimed(info);
  const checkedOnOpen = useRef(false);
  useEffect(() => {
    if (checkedOnOpen.current || !device || !stateLoaded) return;
    checkedOnOpen.current = true;
    if (unclaimed) onInput({ kind: "takeover", device });
  }, [device, onInput, stateLoaded, unclaimed]);

  const run = (script: string) => {
    web.current?.injectJavaScript(script);
  };

  const shortcutActions: BrowserSheetAction[] = [
    { label: "Find (Ctrl F)", icon: "search", onPress: () => run(keyScript("f", "KeyF", 70, { ctrl: true })) },
    { label: "Select all (Ctrl A)", icon: "scan-outline", onPress: () => run(keyScript("a", "KeyA", 65, { ctrl: true })) },
    { label: "Copy (Ctrl C)", icon: "copy-outline", onPress: () => run(keyScript("c", "KeyC", 67, { ctrl: true })) },
    { label: "Undo (Ctrl Z)", icon: "arrow-undo-outline", onPress: () => run(keyScript("z", "KeyZ", 90, { ctrl: true })) },
    { label: "Zoom in", icon: "add-circle-outline", onPress: () => run(keyScript("=", "Equal", 187, { ctrl: true })) },
    { label: "Zoom out", icon: "remove-circle-outline", onPress: () => run(keyScript("-", "Minus", 189, { ctrl: true })) },
    { label: "Whole page (undo pinch)", icon: "contract-outline", onPress: () => run(resetZoomScript) },
    {
      label: info.chromeUI ? "Hide Chrome's controls" : "Show Chrome's controls",
      icon: "browsers-outline",
      onPress: () => onInput({ kind: "chrome", show: !info.chromeUI }),
    },
  ];

  const handlePaste = () => {
    const readText = onPasteText ?? uiKit.clipboard?.getString;
    if (!readText) return;
    readText()
      .then((text) => {
        if (text) run(pasteScript(text));
      })
      .catch(() => undefined);
  };

  const status = browserStatus(info, device);
  const waiting = waitsOnYou(info, device);
  const live = Boolean(info.connected && session?.url);
  const driving = info.control !== BROWSER_OWNER_CONTROL && Boolean(info.driver);
  const who = driverName(info);
  const whoRole = uiKit.castRoleFor ? uiKit.castRoleFor({ name: who, lead: who === "OpenSecond" }) : who.toLowerCase();
  const top = uiKit.floatingTopInset ? uiKit.floatingTopInset(insets.top, circleSize) : insets.top + 4 + circleSize + 12;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingBottom: insets.bottom }}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <View style={{ flex: 1, paddingTop: top }}>
        <View style={{ alignItems: "center", marginTop: -4, marginBottom: 10 }}>
          <StatusPill
            uiKit={uiKit}
            text={status.text}
            tone={status.tone}
            sun={sun}
            sunInk={sunInk}
            sunFill={sunFill}
            sunLine={sunLine}
            okDot={okDot}
            work={work}
          />
        </View>

        <View
          style={{
            flex: 1,
            marginHorizontal: 14,
            borderRadius: PAGE_RADIUS,
            shadowColor: glassShadow,
            shadowOpacity: scheme === "dark" ? 0.5 : 0.16,
            shadowOffset: { width: 0, height: 14 },
            shadowRadius: 22,
            elevation: 6,
          }}
        >
          <View
            testID="browser-page"
            style={{
              flex: 1,
              borderRadius: PAGE_RADIUS,
              borderWidth: 1,
              borderColor: colors.borderHeavy,
              backgroundColor: colors.surfaceL2,
              overflow: "hidden",
            }}
          >
            <AddressRow uiKit={uiKit} info={info} mine={mine} act={onInput} />
            <View style={{ flex: 1 }}>
              <LiveView uiKit={uiKit} ref={web} session={session} failed={sessionError} onRetry={onRetrySession} nowFn={nowFn} />
              {driving ? (
                <View
                  testID="browser-agent-badge"
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    right: 10,
                    bottom: 10,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    height: 26,
                    paddingLeft: 5,
                    paddingRight: 10,
                    borderRadius: 999,
                    backgroundColor: "#1B1712",
                  }}
                >
                  <TeammateAvatar role={whoRole} name={who} size={18} />
                  <Text style={{ fontSize: 13, fontWeight: "600", color: "#FFFFFF" }}>{who}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        <KeyboardStickyView offset={keyboardOffset}>
          {inputError && (
            <Pressable
              onPress={() => onResetInputError?.()}
              accessibilityRole="button"
              accessibilityLabel={`${inputError}. Tap to hide.`}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.sm,
                marginHorizontal: 14,
                marginTop: 8,
                padding: 14,
                borderRadius: 22,
                borderWidth: 1,
                borderColor: colors.borderDefault,
                backgroundColor: colors.surfaceL2,
              }}
            >
              <Icon name="alert-circle" color={colors.danger} weight="duotone" />
              <Text variant="callout" tone="danger" style={{ flex: 1 }}>
                {inputError}
              </Text>
            </Pressable>
          )}

          {waiting || info.fileRequest ? (
            <View style={{ gap: 8, paddingHorizontal: 14, paddingTop: 12 }}>
              {waiting && (
                <GlassPill testID="browser-ask" style={{ borderRadius: PAGE_RADIUS, padding: 14, gap: 12 }}>
                  <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                    <TeammateAvatar role={whoRole} name={who} size={30} />
                    <Text style={{ flex: 1, fontSize: 14.5, lineHeight: 20, color: colors.text }}>
                      <Text style={{ fontSize: 14.5, lineHeight: 20, fontWeight: "600" }}>{`${who} paused.`}</Text>
                      {info.handoff ? ` ${info.handoff}` : " It handed you the browser."}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    {mine ? (
                      <View style={{ flex: 1 }}>
                        <PillButton
                          label="Yes, continue"
                          height={46}
                          onPress={() => onInput({ kind: "handback" })}
                          accessibilityLabel={`Give back: ${who} continues`}
                        />
                      </View>
                    ) : (
                      <>
                        <View style={{ flex: 1 }}>
                          <PillButton
                            testID="browser-dismiss"
                            label="Dismiss"
                            variant="outline"
                            height={46}
                            disabled={inputPending}
                            onPress={() => onInput({ kind: "handback" })}
                            accessibilityLabel={`Dismiss: gives the browser back to ${who}`}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <PillButton label="Take over" height={46} disabled={inputPending} onPress={takeOver} />
                        </View>
                      </>
                    )}
                  </View>
                </GlassPill>
              )}
              {info.fileRequest && <FileRequestNote uiKit={uiKit} onUploadFile={onUploadFile} onSent={() => onFileUploaded?.()} />}
            </View>
          ) : null}

          {typing && mine && (
            <View
              style={{
                marginHorizontal: 14,
                marginTop: 8,
                padding: spacing.sm,
                borderRadius: 22,
                borderWidth: 1,
                borderColor: colors.borderDefault,
                backgroundColor: colors.surfaceL2,
              }}
            >
              <DriveKeys uiKit={uiKit} run={run} />
            </View>
          )}

          <BrowserBar
            uiKit={uiKit}
            info={info}
            mine={mine}
            act={onInput}
            onTakeOver={takeOver}
            primary={!waiting}
            typing={typing}
            onTyping={() => setTyping((t) => !t)}
            onPaste={handlePaste}
            onShortcuts={() => setShortcuts(true)}
          />
        </KeyboardStickyView>
      </View>

      <ActionSheet visible={shortcuts} title="Shortcuts" actions={shortcutActions} onClose={() => setShortcuts(false)} />
      <FloatingTopBar
        testID="browser-top-bar"
        left={<GlassCircle icon="chevron-back" label="Close the browser" onPress={() => navigation.goBack?.()} />}
        center={
          <TitleCapsule
            title="Live browser"
            leading={<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: live ? okDot : colors.textTertiary }} />}
            accessibilityLabel={live ? "Live browser, live" : "Live browser"}
          />
        }
      />
    </View>
  );
}

function StatusPill({
  uiKit,
  text,
  tone,
  sun,
  sunInk,
  sunFill,
  sunLine,
  okDot,
  work,
}: {
  readonly uiKit: BrowserMobileUiKit;
  readonly text: string;
  readonly tone: "waiting" | "you" | "agent" | "idle";
  readonly sun: string;
  readonly sunInk: string;
  readonly sunFill: string;
  readonly sunLine: string;
  readonly okDot: string;
  readonly work: string;
}) {
  const { colors } = uiKit.theme;
  const { View, Text, GlassPill } = uiKit;
  const dotColor = tone === "waiting" ? sun : tone === "you" ? okDot : tone === "agent" ? work : colors.textTertiary;
  const body = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dotColor }} />
      <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: tone === "waiting" ? sunInk : colors.text }}>
        {text}
      </Text>
    </View>
  );

  if (tone === "waiting") {
    return (
      <View
        testID="browser-status"
        accessibilityLiveRegion="polite"
        style={{
          height: 32,
          borderRadius: 999,
          borderWidth: 1,
          paddingHorizontal: 12,
          justifyContent: "center",
          backgroundColor: sunFill,
          borderColor: sunLine,
        }}
      >
        {body}
      </View>
    );
  }

  return (
    <GlassPill testID="browser-status" style={{ height: 32, paddingHorizontal: 12, justifyContent: "center" }}>
      {body}
    </GlassPill>
  );
}
