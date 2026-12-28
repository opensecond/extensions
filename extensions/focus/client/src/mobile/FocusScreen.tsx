import type { ComponentType, ReactNode } from "react";
import type { FocusConfigUpdate, FocusConfigView } from "@opensecond/api-types";
import type { HostNavigation, HostUiBridge } from "@opensecond/client-kernel/host";
import {
  builtinAiLinkLabel,
  builtinAiPlace,
  focusExplainer,
  focusHealthLine,
  focusOn,
  focusStatusLine,
  readingNotice,
  toggleUpdate,
  type FocusChipTone,
} from "../model.js";

/** Navigation targets emitted by Focus Mobile views. */
export type FocusMobileNavigationTarget =
  | { readonly kind: "account" }
  | { readonly kind: "settingsGroup"; readonly group: "privacy"; readonly focus?: "builtin-ai" }
  | { readonly kind: "focus" };

/** Theme tokens injected by a React Native host into Focus Mobile views. */
export interface FocusMobileTheme {
  readonly colors: {
    readonly surfaceL2: string;
    readonly borderDefault: string;
    readonly accent: string;
  };
  readonly spacing: {
    readonly xs: number;
    readonly sm: number;
    readonly md: number;
    readonly lg: number;
  };
  readonly radius: {
    readonly lg: number;
  };
  readonly scheme?: "light" | "dark";
}

/** Narrow React-Native-compatible view style subset used by Focus Mobile views. */
export interface FocusMobileViewStyle {
  readonly gap?: number;
  readonly padding?: number;
  readonly borderRadius?: number;
  readonly borderWidth?: number;
  readonly borderColor?: string;
  readonly backgroundColor?: string;
  readonly alignSelf?: "flex-start";
  readonly opacity?: number;
}

/** Narrow React-Native-compatible text style subset used by Focus Mobile views. */
export interface FocusMobileTextStyle {
  readonly color?: string;
}

/** Host-provided native primitives and theme required by Focus Mobile views. */
export interface FocusMobileUiKit {
  readonly View: ComponentType<{
    readonly testID?: string;
    readonly accessibilityRole?: "summary";
    readonly style?: FocusMobileViewStyle;
    readonly children?: ReactNode;
  }>;
  readonly Text: ComponentType<{
    readonly variant?: "headline" | "footnote";
    readonly tone?: "secondary" | "warning";
    readonly style?: FocusMobileTextStyle;
    readonly children?: ReactNode;
  }>;
  readonly Pressable: ComponentType<{
    readonly accessibilityRole?: "link";
    readonly hitSlop?: number;
    readonly onPress?: () => void;
    readonly style?: FocusMobileViewStyle | ((state: { readonly pressed: boolean }) => FocusMobileViewStyle);
    readonly children?: ReactNode;
  }>;
  readonly Screen: ComponentType<{
    readonly scroll?: boolean;
    readonly refreshing?: boolean;
    readonly onRefresh?: () => void;
    readonly children?: ReactNode;
  }>;
  readonly Section: ComponentType<{
    readonly title?: string;
    readonly footer?: string;
    readonly children?: ReactNode;
  }>;
  readonly ListRow: ComponentType<{
    readonly icon?: "layers-outline";
    readonly title: string;
    readonly subtitle?: string;
    readonly trailing?: ReactNode;
    readonly onPress?: () => void;
  }>;
  readonly Toggle: ComponentType<{
    readonly value: boolean;
    readonly onChange: (next: boolean) => void;
    readonly label: string;
    readonly disabled?: boolean;
  }>;
  readonly Button: ComponentType<{
    readonly label: string;
    readonly variant?: "primary" | "secondary";
    readonly loading?: boolean;
    readonly disabled?: boolean;
    readonly onPress: () => void;
  }>;
  readonly Chip: ComponentType<{
    readonly label: string;
    readonly tone?: FocusChipTone;
    readonly accessibilityLabel?: string;
  }>;
  readonly Loading: ComponentType<{ readonly label?: string }>;
  readonly ErrorState: ComponentType<{ readonly message: string; readonly onRetry?: () => void }>;
  readonly usePullRefresh: (refetch: () => Promise<unknown>) => {
    readonly refreshing: boolean;
    readonly onRefresh: () => void;
  };
  readonly theme: FocusMobileTheme;
}

/** Query state passed to [`FocusScreen`]. */
export interface FocusScreenConfigState {
  readonly data?: FocusConfigView;
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly error?: { readonly message: string } | null;
  readonly refetch: () => Promise<unknown>;
}

/** Save mutation state passed to [`FocusScreen`]. */
export interface FocusScreenSaveState {
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly error?: { readonly message: string } | null;
  readonly variables?: FocusConfigUpdate;
  readonly mutate: (update: FocusConfigUpdate) => void;
}

/** Props for the Mobile Focus settings screen. */
export interface FocusScreenProps {
  readonly ui: FocusMobileUiKit;
  readonly config: FocusScreenConfigState;
  readonly save: FocusScreenSaveState;
  readonly hasAccount: boolean;
  readonly onNavigate?: (target: FocusMobileNavigationTarget) => void;
  readonly navigation?: HostNavigation;
  readonly onHapticSelect?: () => void | Promise<void>;
  readonly hostUi?: HostUiBridge;
}

/** Dispatches a typed Focus Mobile navigation target through `onNavigate` or `HostNavigation`. */
export function navigateFocusMobile(
  target: FocusMobileNavigationTarget,
  onNavigate?: (next: FocusMobileNavigationTarget) => void,
  navigation?: HostNavigation,
): void {
  if (onNavigate) {
    onNavigate(target);
    return;
  }
  if (!navigation) return;
  if (target.kind === "account") {
    navigation.openRoute("Account");
    return;
  }
  if (target.kind === "focus") {
    navigation.openRoute("Focus");
    return;
  }
  navigation.openSettings({ pane: target.group, ...(target.focus ? { section: target.focus } : {}) });
}

/** Settings -> Connections -> Focus screen: explainer, toggle, reading notice, status chip, health line, and Privacy link. */
export function FocusScreen({ ui, config, save, hasAccount, onNavigate, navigation, onHapticSelect, hostUi }: FocusScreenProps) {
  const pull = ui.usePullRefresh(config.refetch);

  if (config.isPending) return <ui.Loading />;
  if (config.isError || !config.data) {
    const message = config.error?.message ?? "Failed to load Focus settings";
    return (
      <ui.ErrorState
        message={message}
        onRetry={() => {
          config.refetch().catch(() => undefined);
        }}
      />
    );
  }

  return (
    <ui.Screen scroll refreshing={pull.refreshing} onRefresh={pull.onRefresh}>
      <FocusScreenContent
        ui={ui}
        config={config.data}
        save={save}
        hasAccount={hasAccount}
        onNavigate={onNavigate}
        navigation={navigation}
        onHapticSelect={onHapticSelect}
        hostUi={hostUi}
      />
    </ui.Screen>
  );
}

function FocusScreenContent({
  ui,
  config,
  save,
  hasAccount,
  onNavigate,
  navigation,
  onHapticSelect,
  hostUi,
}: {
  readonly ui: FocusMobileUiKit;
  readonly config: FocusConfigView;
  readonly save: FocusScreenSaveState;
  readonly hasAccount: boolean;
  readonly onNavigate?: (target: FocusMobileNavigationTarget) => void;
  readonly navigation?: HostNavigation;
  readonly onHapticSelect?: () => void | Promise<void>;
  readonly hostUi?: HostUiBridge;
}) {
  const { colors, radius, spacing } = ui.theme;
  const on = save.isPending && save.variables ? save.variables.enabled : focusOn(config);
  const line = focusStatusLine({ ...config.status, enabled: on });
  const health = on ? focusHealthLine(config.status) : null;
  const notice = readingNotice({ ...config.status, enabled: on }, hasAccount);

  const toggle = (next: boolean): void => {
    const hapticResult = onHapticSelect?.();
    if (hapticResult && typeof hapticResult.then === "function") {
      hapticResult.catch(() => undefined);
    }
    if (save.isError && hostUi) {
      hostUi.notify({ title: "Focus setting update pending", tone: "neutral" });
    }
    save.mutate(toggleUpdate(next));
  };

  return (
    <ui.View style={{ gap: spacing.lg }}>
      <ui.View style={{ gap: spacing.xs }}>
        <ui.Text>{focusExplainer[0]}</ui.Text>
        <ui.Text tone="secondary">{focusExplainer[1]}</ui.Text>
      </ui.View>

      <ui.Section footer={save.isError ? `Not saved: ${save.error?.message ?? "Request failed"}` : undefined}>
        <ui.ListRow
          key="on"
          icon="layers-outline"
          title="Focus"
          subtitle={on ? "On in every channel" : "Off"}
          trailing={<ui.Toggle value={on} onChange={toggle} label="Focus" disabled={save.isPending} />}
        />
      </ui.Section>

      {notice ? (
        <ui.View
          testID="focus-reading-notice"
          accessibilityRole="summary"
          style={{
            gap: spacing.sm,
            padding: spacing.md,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.borderDefault,
            backgroundColor: colors.surfaceL2,
          }}
        >
          <ui.View style={{ gap: spacing.xs }}>
            <ui.Text variant="headline">{notice.title}</ui.Text>
            <ui.Text variant="footnote" tone="secondary">
              {notice.line}
            </ui.Text>
          </ui.View>
          <ui.View style={{ alignSelf: "flex-start" }}>
            <ui.Button
              label={notice.action.label}
              variant="secondary"
              onPress={() => {
                const to = notice.action.to;
                if (to === "Account") {
                  navigateFocusMobile({ kind: "account" }, onNavigate, navigation);
                } else {
                  navigateFocusMobile({ kind: "settingsGroup", group: to.group, focus: to.focus }, onNavigate, navigation);
                }
              }}
            />
          </ui.View>
        </ui.View>
      ) : null}

      <ui.View style={{ gap: spacing.xs }}>
        <ui.Chip label={line.text} tone={line.tone} accessibilityLabel={`Focus now: ${line.text}`} />
        {on && line.hint && !notice ? (
          <ui.Text variant="footnote" tone="warning">
            {line.hint}
          </ui.Text>
        ) : null}
        {health ? (
          <ui.Text variant="footnote" tone="secondary">
            {health}
          </ui.Text>
        ) : null}
      </ui.View>

      <ui.Pressable
        accessibilityRole="link"
        hitSlop={8}
        onPress={() =>
          navigateFocusMobile({ kind: "settingsGroup", group: builtinAiPlace.group, focus: builtinAiPlace.focus }, onNavigate, navigation)
        }
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, alignSelf: "flex-start" })}
      >
        <ui.Text variant="footnote" style={{ color: colors.accent }}>
          {builtinAiLinkLabel}
        </ui.Text>
      </ui.Pressable>
    </ui.View>
  );
}

export default FocusScreen;
