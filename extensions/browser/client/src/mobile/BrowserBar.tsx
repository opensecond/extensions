import { useState, type ComponentType, type ReactNode, type RefObject } from "react";
import type { BrowserInfo, BrowserInput } from "@opensecond/api-types";
import { activeTab, address, addressParts, isSecure, site } from "../model.js";

/** Native style object or array accepted by host mobile primitives. */
export type BrowserNativeStyle =
  Readonly<Record<string, unknown>> | readonly (Readonly<Record<string, unknown>> | null | undefined | false)[];

/** Theme palette subset consumed by mobile Browser views. */
export interface BrowserMobileThemeColors {
  readonly background: string;
  readonly text: string;
  readonly textSecondary: string;
  readonly textTertiary: string;
  readonly surface: string;
  readonly surfaceRaised: string;
  readonly surfaceL2: string;
  readonly surfaceL3: string;
  readonly border: string;
  readonly borderDefault: string;
  readonly borderHeavy: string;
  readonly danger: string;
  readonly working: string;
  readonly sun?: string;
  readonly sunInk?: string;
  readonly sunFill?: string;
  readonly sunLine?: string;
  readonly glassShadow?: string;
  readonly okDot?: string;
  readonly work?: string;
}

/** Theme tokens injected by the mobile host into Browser views. */
export interface BrowserMobileTheme {
  readonly colors: BrowserMobileThemeColors;
  readonly spacing: {
    readonly xs: number;
    readonly sm: number;
    readonly md: number;
    readonly lg: number;
    readonly xl: number;
  };
  readonly radius: {
    readonly sm: number;
    readonly lg: number;
    readonly md?: number;
  };
  readonly scheme: "light" | "dark";
  readonly minTap?: number;
  readonly circleSize?: number;
  readonly calloutFontSize?: number;
}

/** Action entry displayed in a mobile action sheet. */
export interface BrowserSheetAction {
  readonly label: string;
  readonly icon?: string;
  readonly destructive?: boolean;
  readonly onPress: () => void;
}

/** Imperative handle exposed by the host WebView component. */
export interface WebViewHandle {
  injectJavaScript(script: string): void;
}

/** Minimal picked file descriptor returned by host media/document pickers. */
export interface BrowserPickedFile {
  readonly uri: string;
  readonly name?: string | null;
  readonly mimeType?: string | null;
}

/** Props passed to the host-supplied native WebView primitive. */
export interface BrowserWebViewProps {
  readonly source: { readonly uri: string };
  readonly basicAuthCredential?: { readonly username: string; readonly password: string };
  readonly injectedJavaScriptBeforeContentLoaded?: string;
  readonly incognito?: boolean;
  readonly cacheEnabled?: boolean;
  readonly scrollEnabled?: boolean;
  readonly setBuiltInZoomControls?: boolean;
  readonly overScrollMode?: string;
  readonly allowsBackForwardNavigationGestures?: boolean;
  readonly mediaPlaybackRequiresUserAction?: boolean;
  readonly allowsInlineMediaPlayback?: boolean;
  readonly setSupportMultipleWindows?: boolean;
  readonly accessibilityLabel?: string;
  readonly style?: BrowserNativeStyle;
  readonly onMessage?: (event: { readonly nativeEvent: { readonly data: string } }) => void;
  readonly onError?: (event: { readonly nativeEvent: { readonly description?: string } }) => void;
  readonly onHttpError?: (event: { readonly nativeEvent: { readonly statusCode?: number } }) => void;
}

/** Host native primitives, theme, and platform capabilities injected into mobile Browser views. */
export interface BrowserMobileUiKit {
  readonly theme: BrowserMobileTheme;
  readonly platformOs?: string;
  readonly insets?: { readonly top: number; readonly bottom: number; readonly left: number; readonly right: number };
  readonly absoluteFillStyle?: Readonly<Record<string, unknown>>;
  readonly clipboard?: { readonly getString: () => Promise<string> };
  readonly filePicker?: {
    readonly pickPhoto: () => Promise<BrowserPickedFile | null>;
    readonly pickFile: () => Promise<BrowserPickedFile | null>;
  };
  readonly validateUploadUri?: (uri: string) => string | null;
  readonly formatUploadName?: (picked: BrowserPickedFile, nowMs: number) => string;
  readonly floatingTopInset?: (top: number, circle: number) => number;
  readonly castRoleFor?: (who: { readonly name: string; readonly lead: boolean }) => string;
  readonly View: ComponentType<{
    readonly testID?: string;
    readonly pointerEvents?: string;
    readonly accessibilityLiveRegion?: string;
    readonly style?: BrowserNativeStyle;
    readonly children?: ReactNode;
  }>;
  readonly Pressable: ComponentType<{
    readonly testID?: string;
    readonly disabled?: boolean;
    readonly onPress?: () => void;
    readonly accessibilityRole?: string;
    readonly accessibilityLabel?: string;
    readonly accessibilityHint?: string;
    readonly accessibilityState?: { readonly disabled?: boolean };
    readonly style?: BrowserNativeStyle | ((state: { readonly pressed: boolean }) => BrowserNativeStyle);
    readonly children?: ReactNode;
  }>;
  readonly Text: ComponentType<{
    readonly testID?: string;
    readonly variant?: string;
    readonly tone?: string;
    readonly weight?: string;
    readonly align?: string;
    readonly numberOfLines?: number;
    readonly accessibilityLiveRegion?: string;
    readonly style?: BrowserNativeStyle;
    readonly children?: ReactNode;
  }>;
  readonly TextInput: ComponentType<{
    readonly value: string;
    readonly onChangeText: (text: string) => void;
    readonly autoFocus?: boolean;
    readonly selectTextOnFocus?: boolean;
    readonly autoCapitalize?: string;
    readonly autoCorrect?: boolean;
    readonly keyboardType?: string;
    readonly returnKeyType?: string;
    readonly submitBehavior?: string;
    readonly onSubmitEditing?: () => void;
    readonly placeholder?: string;
    readonly placeholderTextColor?: string;
    readonly accessibilityLabel?: string;
    readonly style?: BrowserNativeStyle;
  }>;
  readonly ActivityIndicator: ComponentType<{ readonly color?: string }>;
  readonly KeyboardStickyView: ComponentType<{
    readonly offset?: { readonly closed: number; readonly opened: number };
    readonly children?: ReactNode;
  }>;
  readonly StatusBar: ComponentType<{ readonly style: "light" | "dark" }>;
  readonly ActionSheet: ComponentType<{
    readonly visible: boolean;
    readonly title?: string;
    readonly actions: readonly BrowserSheetAction[];
    readonly onClose: () => void;
  }>;
  readonly Button: ComponentType<{
    readonly label: string;
    readonly icon?: string;
    readonly variant?: string;
    readonly loading?: boolean;
    readonly onPress: () => void;
  }>;
  readonly PillButton: ComponentType<{
    readonly testID?: string;
    readonly label: string;
    readonly variant?: string;
    readonly height?: number;
    readonly disabled?: boolean;
    readonly accessibilityLabel?: string;
    readonly onPress: () => void;
  }>;
  readonly FloatingTopBar: ComponentType<{
    readonly testID?: string;
    readonly left?: ReactNode;
    readonly center?: ReactNode;
  }>;
  readonly GlassCircle: ComponentType<{
    readonly icon: string;
    readonly label: string;
    readonly onPress: () => void;
  }>;
  readonly GlassPill: ComponentType<{
    readonly testID?: string;
    readonly style?: BrowserNativeStyle;
    readonly children?: ReactNode;
  }>;
  readonly Icon: ComponentType<{
    readonly name: string;
    readonly size?: number;
    readonly color?: string;
    readonly weight?: string;
  }>;
  readonly TeammateAvatar: ComponentType<{
    readonly role: string;
    readonly name: string;
    readonly size: number;
  }>;
  readonly TitleCapsule: ComponentType<{
    readonly title: string;
    readonly leading?: ReactNode;
    readonly accessibilityLabel?: string;
  }>;
  readonly WebView?: ComponentType<BrowserWebViewProps & { readonly ref?: RefObject<WebViewHandle | null> }>;
}

/** Props for [`BrowserBar`]. */
export interface BrowserBarProps {
  readonly uiKit: BrowserMobileUiKit;
  readonly info: BrowserInfo;
  readonly mine: boolean;
  readonly act: (input: BrowserInput) => void;
  readonly onTakeOver: () => void;
  readonly typing: boolean;
  readonly onTyping: () => void;
  readonly onPaste: () => void;
  readonly onShortcuts: () => void;
  readonly primary?: boolean;
}

/** Address bar row sitting above the mobile live browser card. */
export function AddressRow({
  uiKit,
  info,
  mine,
  act,
}: {
  readonly uiKit: BrowserMobileUiKit;
  readonly info: BrowserInfo;
  readonly mine: boolean;
  readonly act: (input: BrowserInput) => void;
}) {
  const { colors, calloutFontSize } = uiKit.theme;
  const { View, Pressable, Text, TextInput, Button, Icon } = uiKit;
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState("");
  const { host, rest } = addressParts(info);

  if (editing) {
    return (
      <View
        style={{
          minHeight: 46,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 14,
          borderBottomWidth: 1,
          borderBottomColor: colors.borderDefault,
        }}
      >
        <TextInput
          value={typed}
          onChangeText={setTyped}
          autoFocus
          selectTextOnFocus
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="go"
          onSubmitEditing={() => {
            act({ kind: "go", url: typed });
            setEditing(false);
          }}
          placeholder="Search or enter website"
          placeholderTextColor={colors.textTertiary}
          accessibilityLabel="Address"
          style={{
            flex: 1,
            minHeight: 40,
            color: colors.text,
            ...(calloutFontSize !== undefined ? { fontSize: calloutFontSize } : {}),
          }}
        />
        <Button label="Cancel" variant="plain" onPress={() => setEditing(false)} />
      </View>
    );
  }

  return (
    <Pressable
      testID="browser-address"
      onPress={() => {
        setTyped(address(info));
        setEditing(true);
      }}
      disabled={!mine}
      accessibilityRole="button"
      accessibilityLabel={`Address ${site(info)}`}
      accessibilityHint={mine ? "Type an address" : undefined}
      style={{
        minHeight: 46,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 14,
        borderBottomWidth: 1,
        borderBottomColor: colors.borderDefault,
      }}
    >
      <Icon name={isSecure(info) ? "lock-closed-outline" : "globe-outline"} size={15} color={colors.textSecondary} />
      <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, color: colors.textSecondary }}>
        <Text style={{ fontSize: 14, fontWeight: "500", color: colors.text }}>{host}</Text>
        {rest}
      </Text>
      {mine && <BarIcon uiKit={uiKit} icon="refresh" label="Reload" size={18} onPress={() => act({ kind: "reload" })} />}
    </Pressable>
  );
}

/** Bottom toolbar offering navigation, typing toggle, paste, shortcuts, tabs, and Take over / Give back. */
export function BrowserBar({
  uiKit,
  info,
  mine,
  act,
  onTakeOver,
  typing,
  onTyping,
  onPaste,
  onShortcuts,
  primary = true,
}: BrowserBarProps) {
  const { spacing } = uiKit.theme;
  const { View, Button, ActionSheet } = uiKit;
  const [tabsOpen, setTabsOpen] = useState(false);

  const currentTab = activeTab(info);
  const tabActions: BrowserSheetAction[] = [
    ...(info.tabs ?? []).map((t) => ({
      label: `${t.active ? "✓ " : ""}${t.title || t.url}`,
      icon: "browsers-outline",
      onPress: () => act({ kind: "tab", id: t.id }),
    })),
    { label: "New tab", icon: "add", onPress: () => act({ kind: "newtab" }) },
    ...(currentTab
      ? [
          {
            label: "Close this tab",
            icon: "close",
            destructive: true,
            onPress: () => act({ kind: "closetab", id: currentTab.id }),
          },
        ]
      : []),
  ];

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: 14, paddingTop: spacing.sm }}>
      <BarIcon uiKit={uiKit} icon="chevron-back" label="Back" onPress={() => act({ kind: "back" })} disabled={!mine} />
      <BarIcon uiKit={uiKit} icon="chevron-forward" label="Forward" onPress={() => act({ kind: "forward" })} disabled={!mine} />
      <View style={{ flex: 1 }} />
      {mine && (
        <>
          <BarIcon
            uiKit={uiKit}
            icon={typing ? "chevron-down-circle-outline" : "keypad-outline"}
            label={typing ? "Hide the keyboard row" : "Type into the page"}
            onPress={onTyping}
          />
          <BarIcon uiKit={uiKit} icon="clipboard-outline" label="Paste from the phone" onPress={onPaste} />
          <BarIcon uiKit={uiKit} icon="options-outline" label="Shortcuts" onPress={onShortcuts} />
        </>
      )}
      <BarIcon
        uiKit={uiKit}
        icon="copy-outline"
        label={`Tabs, ${info.tabs?.length ?? 1}`}
        onPress={() => setTabsOpen(true)}
        disabled={!mine}
      />
      {primary ? (
        <>
          <View style={{ flex: 1 }} />
          {mine ? (
            <Button label="Give back" icon="arrow-undo" onPress={() => act({ kind: "handback" })} />
          ) : (
            <Button label="Take over" icon="hand-left-outline" variant="secondary" onPress={onTakeOver} />
          )}
        </>
      ) : null}
      <ActionSheet visible={tabsOpen} title="Tabs" actions={tabActions} onClose={() => setTabsOpen(false)} />
    </View>
  );
}

function BarIcon({
  uiKit,
  icon,
  label,
  onPress,
  disabled = false,
  size = 22,
}: {
  readonly uiKit: BrowserMobileUiKit;
  readonly icon: string;
  readonly label: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly size?: number;
}) {
  const { colors, minTap = 44 } = uiKit.theme;
  const { Pressable, Icon } = uiKit;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={{ width: minTap - 4, height: minTap, alignItems: "center", justifyContent: "center" }}
    >
      <Icon name={icon} size={size} color={disabled ? colors.textTertiary : colors.text} />
    </Pressable>
  );
}
