import { createContext, createElement, useContext, useMemo, type ComponentType, type ReactNode } from "react";
import type {
  Agent,
  AgentBrainView,
  AgentInfoResponse,
  AgentMode,
  AgentPage,
  Approver,
  ConnectionView,
  OpenSecondState,
  PickerInstance,
  ProviderInstance,
  RoomRow,
  SpaceComputeView,
  SpaceView,
  TrustedRequester,
} from "@opensecond/api-types";
import { createAgentsClient, type AgentsClient, type AgentsHttpClient } from "../api.js";
import type { AgentsStore } from "../store.js";
import type { BotCastRole } from "../icons/index.js";

/** Narrow React-Native-compatible style prop supporting single objects, falsy values, and nested arrays. */
export type AgentsMobileStyleProp<T> = T | false | null | undefined | readonly AgentsMobileStyleProp<T>[];

/** Narrow React-Native-compatible view style subset used across Agents Mobile views. */
export interface AgentsMobileViewStyle {
  readonly flex?: number;
  readonly flexGrow?: number;
  readonly flexShrink?: number;
  readonly flexDirection?: "row" | "column";
  readonly flexWrap?: "wrap" | "nowrap";
  readonly alignItems?: "flex-start" | "flex-end" | "center" | "stretch";
  readonly alignSelf?: "auto" | "flex-start" | "flex-end" | "center" | "stretch";
  readonly justifyContent?: "flex-start" | "flex-end" | "center" | "space-between" | "space-around";
  readonly gap?: number;
  readonly rowGap?: number;
  readonly columnGap?: number;
  readonly padding?: number;
  readonly paddingHorizontal?: number;
  readonly paddingVertical?: number;
  readonly paddingTop?: number;
  readonly paddingBottom?: number;
  readonly paddingLeft?: number;
  readonly paddingRight?: number;
  readonly margin?: number;
  readonly marginTop?: number;
  readonly marginBottom?: number;
  readonly marginLeft?: number;
  readonly marginRight?: number;
  readonly marginHorizontal?: number;
  readonly marginVertical?: number;
  readonly width?: number | `${number}%`;
  readonly height?: number | `${number}%`;
  readonly minWidth?: number;
  readonly maxWidth?: number | `${number}%`;
  readonly minHeight?: number;
  readonly maxHeight?: number | `${number}%`;
  readonly borderRadius?: number;
  readonly borderTopLeftRadius?: number;
  readonly borderTopRightRadius?: number;
  readonly borderBottomLeftRadius?: number;
  readonly borderBottomRightRadius?: number;
  readonly borderWidth?: number;
  readonly borderTopWidth?: number;
  readonly borderBottomWidth?: number;
  readonly borderColor?: string;
  readonly borderTopColor?: string;
  readonly borderBottomColor?: string;
  readonly backgroundColor?: string;
  readonly opacity?: number;
  readonly overflow?: "hidden" | "visible" | "scroll";
  readonly position?: "relative" | "absolute";
  readonly top?: number | `${number}%`;
  readonly bottom?: number | `${number}%`;
  readonly left?: number | `${number}%`;
  readonly right?: number | `${number}%`;
  readonly zIndex?: number;
  readonly verticalAlign?: "auto" | "top" | "bottom" | "middle";
  readonly shadowColor?: string;
  readonly shadowOffset?: { readonly width: number; readonly height: number };
  readonly shadowOpacity?: number;
  readonly shadowRadius?: number;
  readonly elevation?: number;
  readonly transform?: readonly Readonly<Record<string, number | string>>[];
}

/** Narrow React-Native-compatible text style subset used across Agents Mobile views. */
export interface AgentsMobileTextStyle {
  readonly flex?: number;
  readonly flexShrink?: number;
  readonly color?: string;
  readonly fontSize?: number;
  readonly lineHeight?: number;
  readonly fontWeight?: "400" | "500" | "600" | "700";
  readonly letterSpacing?: number;
  readonly textAlign?: "left" | "center" | "right";
  readonly textAlignVertical?: "auto" | "top" | "bottom" | "center";
  readonly textTransform?: "none" | "uppercase" | "lowercase" | "capitalize";
  readonly textDecorationLine?: "none" | "underline" | "line-through";
  readonly fontVariant?: readonly string[];
  readonly marginTop?: number;
  readonly marginBottom?: number;
  readonly paddingHorizontal?: number;
  readonly paddingVertical?: number;
  readonly paddingTop?: number;
  readonly paddingBottom?: number;
  readonly paddingLeft?: number;
  readonly paddingRight?: number;
  readonly borderRadius?: number;
  readonly backgroundColor?: string;
  readonly opacity?: number;
  readonly maxWidth?: number | `${number}%`;
  readonly minWidth?: number;
}

/** Semantic color palette injected by a React Native host into Agents Mobile views. */
export interface AgentsMobileColors {
  readonly background?: string;
  readonly surface?: string;
  readonly surfaceL1?: string;
  readonly surfaceL2?: string;
  readonly surfaceL3?: string;
  readonly surfaceRaised?: string;
  readonly controlFill?: string;
  readonly border?: string;
  readonly borderDefault?: string;
  readonly borderLight?: string;
  readonly borderHeavy?: string;
  readonly text?: string;
  readonly textSecondary?: string;
  readonly textTertiary?: string;
  readonly brand?: string;
  readonly onBrand?: string;
  readonly accent?: string;
  readonly accentSoft?: string;
  readonly bubbleMine?: string;
  readonly working?: string;
  readonly done?: string;
  readonly warning?: string;
  readonly danger?: string;
  readonly statusSuccess?: string;
  readonly statusInfo?: string;
  readonly statusWarning?: string;
  readonly statusWarningBg?: string;
  readonly statusWarningText?: string;
  readonly statusError?: string;
  readonly statusErrorBg?: string;
  readonly statusErrorText?: string;
  readonly agentHue1?: string;
  readonly agentHue2?: string;
  readonly agentHue3?: string;
  readonly agentHue4?: string;
  readonly agentHue5?: string;
  readonly agentHue6?: string;
}

/** Warm semantic accent subset injected by the Mobile host theme. */
export interface AgentsMobileWarmPalette {
  readonly paper?: string;
  readonly sun?: string;
  readonly sunPressed?: string;
  readonly sunInk?: string;
  readonly sunFill?: string;
  readonly sunLine?: string;
  readonly waitingInk?: string;
  readonly okDot?: string;
  readonly work?: string;
  readonly glassEdge?: string;
  readonly cast?: Readonly<Partial<Record<BotCastRole, string>>>;
}

/** Spacing scale tokens injected by the Mobile host theme. */
export interface AgentsMobileSpacing {
  readonly xs: number;
  readonly sm: number;
  readonly md: number;
  readonly lg?: number;
  readonly xl?: number;
}

/** Radius scale tokens injected by the Mobile host theme. */
export interface AgentsMobileRadii {
  readonly sm?: number;
  readonly md?: number;
  readonly lg?: number;
  readonly pill?: number;
  readonly bubble?: number;
  readonly composer?: number;
}

/** Typography scale tokens optionally injected by the Mobile host theme. */
export interface AgentsMobileTypography {
  readonly titleSize?: number;
  readonly headlineSize?: number;
  readonly bodySize?: number;
  readonly footnoteSize?: number;
  readonly captionSize?: number;
}

/** Theme tokens injected by a React Native host into Agents Mobile views. */
export interface AgentsMobileTheme {
  readonly scheme?: "light" | "dark";
  readonly colors?: AgentsMobileColors;
  readonly warm?: AgentsMobileWarmPalette;
  readonly spacing: AgentsMobileSpacing;
  readonly radii?: AgentsMobileRadii;
  readonly radius?: AgentsMobileRadii;
  readonly typography?: AgentsMobileTypography;
  readonly minTap?: number;
  readonly hairlineWidth?: number;
}

/** Complete resolved theme with contrast-safe Morning Light & Evening Dark defaults. */
export interface ResolvedAgentsMobileTheme {
  readonly scheme: "light" | "dark";
  readonly colors: Required<AgentsMobileColors>;
  readonly warm: Omit<Required<AgentsMobileWarmPalette>, "cast"> & {
    readonly cast: Readonly<Partial<Record<BotCastRole, string>>>;
  };
  readonly spacing: {
    readonly xs: number;
    readonly sm: number;
    readonly md: number;
    readonly lg: number;
    readonly xl: number;
  };
  readonly radii: {
    readonly sm: number;
    readonly md: number;
    readonly lg: number;
    readonly pill: number;
    readonly bubble: number;
    readonly composer: number;
  };
  readonly typography: Required<AgentsMobileTypography>;
  readonly minTap: number;
  readonly hairlineWidth: number;
}

/** Resolves a partial host theme into complete, contrast-safe light/dark tokens. */
export function resolveAgentsMobileTheme(theme: AgentsMobileTheme): ResolvedAgentsMobileTheme {
  const scheme = theme.scheme ?? "light";
  const dark = scheme === "dark";
  const c = theme.colors ?? {};
  const w = theme.warm ?? {};
  const r = theme.radii ?? theme.radius ?? {};
  const t = theme.typography ?? {};

  return {
    scheme,
    colors: {
      background: c.background ?? (dark ? "#111214" : "#FAF9F7"),
      surface: c.surface ?? (dark ? "#1A1C1F" : "#FFFFFF"),
      surfaceL1: c.surfaceL1 ?? c.surface ?? (dark ? "#1A1C1F" : "#FFFFFF"),
      surfaceL2: c.surfaceL2 ?? (dark ? "#22252A" : "#F3F1ED"),
      surfaceL3: c.surfaceL3 ?? (dark ? "#2A2E35" : "#ECEAE4"),
      surfaceRaised: c.surfaceRaised ?? (dark ? "#252930" : "#F5F3EF"),
      controlFill: c.controlFill ?? (dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)"),
      border: c.border ?? (dark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.09)"),
      borderDefault: c.borderDefault ?? c.border ?? (dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.10)"),
      borderLight: c.borderLight ?? c.border ?? (dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)"),
      borderHeavy: c.borderHeavy ?? (dark ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.22)"),
      text: c.text ?? (dark ? "#F5F5F7" : "#161618"),
      textSecondary: c.textSecondary ?? (dark ? "#A6ABB5" : "#5F636B"),
      textTertiary: c.textTertiary ?? (dark ? "#7A808C" : "#8A8F99"),
      brand: c.brand ?? (dark ? "#F5F2EC" : "#1B1712"),
      onBrand: c.onBrand ?? (dark ? "#1B1712" : "#FFFFFF"),
      accent: c.accent ?? (dark ? "#38BDF8" : "#0284C7"),
      accentSoft: c.accentSoft ?? (dark ? "rgba(56,189,248,0.16)" : "rgba(2,132,199,0.12)"),
      bubbleMine: c.bubbleMine ?? (dark ? "#2B2926" : "#EFEBE3"),
      working: c.working ?? (dark ? "#38BDF8" : "#0284C7"),
      done: c.done ?? (dark ? "#5FC48D" : "#2B8A59"),
      warning: c.warning ?? (dark ? "#F5B841" : "#B45309"),
      danger: c.danger ?? (dark ? "#F47F6E" : "#C4382A"),
      statusSuccess: c.statusSuccess ?? c.done ?? (dark ? "#5FC48D" : "#2B8A59"),
      statusInfo: c.statusInfo ?? c.accent ?? (dark ? "#38BDF8" : "#0284C7"),
      statusWarning: c.statusWarning ?? c.warning ?? (dark ? "#F5B841" : "#D97706"),
      statusWarningBg: c.statusWarningBg ?? (dark ? "#261E11" : "#FFF6E4"),
      statusWarningText: c.statusWarningText ?? (dark ? "#FFC872" : "#8A5200"),
      statusError: c.statusError ?? c.danger ?? (dark ? "#F47F6E" : "#C4382A"),
      statusErrorBg: c.statusErrorBg ?? (dark ? "rgba(244,127,110,0.18)" : "rgba(196,56,42,0.10)"),
      statusErrorText: c.statusErrorText ?? (dark ? "#FCA5A5" : "#991B1B"),
      agentHue1: c.agentHue1 ?? "#FFB84D",
      agentHue2: c.agentHue2 ?? "#7CC4F8",
      agentHue3: c.agentHue3 ?? "#B9A7F8",
      agentHue4: c.agentHue4 ?? "#FF8D7A",
      agentHue5: c.agentHue5 ?? "#7FD9AE",
      agentHue6: c.agentHue6 ?? "#E5A9E6",
    },
    warm: {
      paper: w.paper ?? (dark ? "#161513" : "#FAF7F2"),
      sun: w.sun ?? "#FFB84D",
      sunPressed: w.sunPressed ?? "#E0A42F",
      sunInk: w.sunInk ?? "#1B1712",
      sunFill: w.sunFill ?? (dark ? "#261E11" : "#FFF6E4"),
      sunLine: w.sunLine ?? (dark ? "rgba(245,184,65,0.38)" : "rgba(224,148,30,0.45)"),
      waitingInk: w.waitingInk ?? (dark ? "#FFC872" : "#9A5B00"),
      okDot: w.okDot ?? (dark ? "#5FC48D" : "#2B8A59"),
      work: w.work ?? (dark ? "#38BDF8" : "#0284C7"),
      glassEdge: w.glassEdge ?? (dark ? "rgba(255,248,238,0.10)" : "rgba(40,28,12,0.09)"),
      cast: w.cast ?? {},
    },
    spacing: {
      xs: theme.spacing.xs,
      sm: theme.spacing.sm,
      md: theme.spacing.md,
      lg: theme.spacing.lg ?? theme.spacing.md + 4,
      xl: theme.spacing.xl ?? theme.spacing.md + 10,
    },
    radii: {
      sm: r.sm ?? 8,
      md: r.md ?? 12,
      lg: r.lg ?? 18,
      pill: r.pill ?? 999,
      bubble: r.bubble ?? 22,
      composer: r.composer ?? 28,
    },
    typography: {
      titleSize: t.titleSize ?? 22,
      headlineSize: t.headlineSize ?? 17,
      bodySize: t.bodySize ?? 15,
      footnoteSize: t.footnoteSize ?? 13,
      captionSize: t.captionSize ?? 12,
    },
    minTap: theme.minTap ?? 44,
    hairlineWidth: theme.hairlineWidth ?? 0.5,
  };
}

/** Layout event shape passed to `View.onLayout`. */
export interface AgentsMobileLayoutEvent {
  readonly nativeEvent: {
    readonly layout: {
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    };
  };
}

/** Accessibility action event shape passed to `View.onAccessibilityAction`. */
export interface AgentsMobileAccessibilityActionEvent {
  readonly nativeEvent: {
    readonly actionName: string;
  };
}

/** Press event shape passed to `Pressable.onPress`. */
export interface AgentsMobilePressEvent {
  stopPropagation?: () => void;
}

/** Safe area insets shape returned by an injected `useSafeAreaInsets` hook. */
export interface AgentsMobileSafeAreaInsets {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/** Common SVG container props accepted by injected SVG primitives. */
export interface AgentsMobileSvgProps {
  readonly width?: number | string;
  readonly height?: number | string;
  readonly viewBox?: string;
  readonly fill?: string;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly strokeLinecap?: "butt" | "round" | "square";
  readonly strokeLinejoin?: "miter" | "round" | "bevel";
  readonly accessibilityElementsHidden?: boolean;
  readonly importantForAccessibility?: string;
  readonly children?: ReactNode;
}

/** Props accepted by injected SVG `<G>` primitive. */
export interface AgentsMobileSvgGProps {
  readonly testID?: string;
  readonly transform?: string;
  readonly opacity?: number;
  readonly clipPath?: string;
  readonly children?: ReactNode;
}

/** Props accepted by injected SVG `<Path>` primitive. */
export interface AgentsMobileSvgPathProps {
  readonly testID?: string;
  readonly d: string;
  readonly fill?: string;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly strokeLinecap?: "butt" | "round" | "square";
  readonly strokeLinejoin?: "miter" | "round" | "bevel";
  readonly opacity?: number;
}

/** Props accepted by injected SVG `<Circle>` primitive. */
export interface AgentsMobileSvgCircleProps {
  readonly testID?: string;
  readonly cx?: number;
  readonly cy?: number;
  readonly r: number;
  readonly fill?: string;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly opacity?: number;
}

/** Props accepted by injected SVG `<Ellipse>` primitive. */
export interface AgentsMobileSvgEllipseProps {
  readonly testID?: string;
  readonly cx?: number;
  readonly cy?: number;
  readonly rx: number;
  readonly ry: number;
  readonly fill?: string;
  readonly opacity?: number;
}

/** Props accepted by injected SVG `<LinearGradient>` primitive. */
export interface AgentsMobileSvgLinearGradientProps {
  readonly id: string;
  readonly x1?: string | number;
  readonly y1?: string | number;
  readonly x2?: string | number;
  readonly y2?: string | number;
  readonly children?: ReactNode;
}

/** Props accepted by injected SVG `<RadialGradient>` primitive. */
export interface AgentsMobileSvgRadialGradientProps {
  readonly id: string;
  readonly cx?: string | number;
  readonly cy?: string | number;
  readonly r?: string | number;
  readonly rx?: string | number;
  readonly ry?: string | number;
  readonly fx?: string | number;
  readonly fy?: string | number;
  readonly children?: ReactNode;
}

/** Props accepted by injected SVG `<Stop>` primitive. */
export interface AgentsMobileSvgStopProps {
  readonly offset: string | number;
  readonly stopColor: string;
  readonly stopOpacity?: number;
}

/** Props accepted by injected SVG `<ClipPath>` primitive. */
export interface AgentsMobileSvgClipPathProps {
  readonly id: string;
  readonly children?: ReactNode;
}

/** Props accepted by injected SVG `<Rect>` primitive. */
export interface AgentsMobileSvgRectProps {
  readonly x?: number;
  readonly y?: number;
  readonly width: number;
  readonly height: number;
  readonly rx?: number;
  readonly ry?: number;
  readonly fill?: string;
}

/** Option accepted by the injected `Segmented` primitive. */
export interface AgentsMobileSegmentedOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
}

/** Right header action accepted by the injected `Sheet` primitive. */
export interface AgentsMobileSheetRightAction {
  readonly label: string;
  readonly strong?: boolean;
  readonly onPress: () => void;
}

/** FlatList props accepted by the injected `FlatList` primitive. */
export interface AgentsMobileFlatListProps<ItemT = unknown> {
  readonly testID?: string;
  readonly data: readonly ItemT[];
  readonly keyExtractor?: (item: ItemT, index: number) => string;
  readonly renderItem: (info: { readonly item: ItemT; readonly index: number }) => ReactNode;
  readonly style?: AgentsMobileStyleProp<AgentsMobileViewStyle>;
  readonly contentContainerStyle?: AgentsMobileStyleProp<AgentsMobileViewStyle>;
  readonly horizontal?: boolean;
  readonly showsHorizontalScrollIndicator?: boolean;
  readonly showsVerticalScrollIndicator?: boolean;
  readonly keyboardShouldPersistTaps?: "always" | "never" | "handled";
  readonly ListHeaderComponent?: ReactNode;
  readonly ListFooterComponent?: ReactNode;
  readonly ListEmptyComponent?: ReactNode;
}

/** Host-provided native primitives, UI components, SVG elements, and theme injected into Agents Mobile views. */
export interface AgentsMobileUiKit {
  readonly theme: AgentsMobileTheme;

  // Core React Native primitives
  readonly View: ComponentType<{
    readonly testID?: string;
    readonly accessible?: boolean;
    readonly accessibilityRole?: string;
    readonly accessibilityLabel?: string;
    readonly accessibilityLiveRegion?: "none" | "polite" | "assertive";
    readonly accessibilityElementsHidden?: boolean;
    readonly importantForAccessibility?: string;
    readonly accessibilityValue?: { readonly min?: number; readonly max?: number; readonly now?: number; readonly text?: string };
    readonly accessibilityActions?: readonly { readonly name: string; readonly label?: string }[];
    readonly onAccessibilityAction?: (event: AgentsMobileAccessibilityActionEvent) => void;
    readonly onLayout?: (event: AgentsMobileLayoutEvent) => void;
    readonly pointerEvents?: "box-none" | "none" | "box-only" | "auto";
    readonly style?: AgentsMobileStyleProp<AgentsMobileViewStyle>;
    readonly children?: ReactNode;
  }>;
  readonly Text: ComponentType<{
    readonly testID?: string;
    readonly variant?: "largeTitle" | "title" | "headline" | "callout" | "body" | "chat" | "footnote" | "caption" | (string & {});
    readonly tone?: "primary" | "secondary" | "tertiary" | "warning" | "danger" | "success" | "accent" | (string & {});
    readonly weight?: "400" | "500" | "600" | "700";
    readonly align?: "left" | "center" | "right";
    readonly numberOfLines?: number;
    readonly ellipsizeMode?: "head" | "middle" | "tail" | "clip";
    readonly accessibilityRole?: string;
    readonly accessibilityLabel?: string;
    readonly accessibilityLiveRegion?: "none" | "polite" | "assertive";
    readonly style?: AgentsMobileStyleProp<AgentsMobileTextStyle>;
    readonly children?: ReactNode;
  }>;
  readonly Pressable: ComponentType<{
    readonly testID?: string;
    readonly disabled?: boolean;
    readonly hitSlop?: number | { readonly top?: number; readonly bottom?: number; readonly left?: number; readonly right?: number };
    readonly accessibilityRole?: string;
    readonly accessibilityLabel?: string;
    readonly accessibilityHint?: string;
    readonly accessibilityState?: {
      readonly selected?: boolean;
      readonly checked?: boolean;
      readonly expanded?: boolean;
      readonly disabled?: boolean;
      readonly busy?: boolean;
    };
    readonly onPress?: (event?: AgentsMobilePressEvent) => void;
    readonly onPressIn?: () => void;
    readonly onPressOut?: () => void;
    readonly onLongPress?: () => void;
    readonly style?:
      | AgentsMobileStyleProp<AgentsMobileViewStyle>
      | ((state: { readonly pressed: boolean }) => AgentsMobileStyleProp<AgentsMobileViewStyle>);
    readonly children?: ReactNode;
  }>;
  readonly TextInput: ComponentType<{
    readonly testID?: string;
    readonly value: string;
    readonly onChangeText: (text: string) => void;
    readonly placeholder?: string;
    readonly placeholderTextColor?: string;
    readonly multiline?: boolean;
    readonly editable?: boolean;
    readonly autoFocus?: boolean;
    readonly autoCorrect?: boolean;
    readonly autoCapitalize?: "none" | "sentences" | "words" | "characters";
    readonly keyboardType?: "default" | "decimal-pad" | "numeric" | "email-address" | "url";
    readonly returnKeyType?: "done" | "go" | "next" | "search" | "send";
    readonly accessibilityLabel?: string;
    readonly onSubmitEditing?: () => void;
    readonly style?: AgentsMobileStyleProp<AgentsMobileViewStyle & AgentsMobileTextStyle>;
  }>;
  readonly ScrollView: ComponentType<{
    readonly testID?: string;
    readonly horizontal?: boolean;
    readonly bounces?: boolean;
    readonly nestedScrollEnabled?: boolean;
    readonly showsHorizontalScrollIndicator?: boolean;
    readonly showsVerticalScrollIndicator?: boolean;
    readonly keyboardShouldPersistTaps?: "always" | "never" | "handled";
    readonly accessibilityRole?: string;
    readonly refreshing?: boolean;
    readonly onRefresh?: () => void;
    readonly style?: AgentsMobileStyleProp<AgentsMobileViewStyle>;
    readonly contentContainerStyle?: AgentsMobileStyleProp<AgentsMobileViewStyle>;
    readonly children?: ReactNode;
  }>;
  readonly FlatList: ComponentType<AgentsMobileFlatListProps>;
  readonly Switch: ComponentType<{
    readonly testID?: string;
    readonly value: boolean;
    readonly disabled?: boolean;
    readonly onValueChange: (next: boolean) => void;
    readonly trackColor?: { readonly false?: string; readonly true?: string };
    readonly thumbColor?: string;
    readonly accessibilityLabel?: string;
  }>;
  readonly ActivityIndicator: ComponentType<{
    readonly testID?: string;
    readonly size?: "small" | "large" | number;
    readonly color?: string;
  }>;
  readonly Modal: ComponentType<{
    readonly visible: boolean;
    readonly transparent?: boolean;
    readonly animationType?: "none" | "slide" | "fade";
    readonly statusBarTranslucent?: boolean;
    readonly navigationBarTranslucent?: boolean;
    readonly onRequestClose?: () => void;
    readonly children?: ReactNode;
  }>;

  // High-level Mobile UI primitives
  readonly Icon: ComponentType<{
    readonly name: string;
    readonly size?: number;
    readonly color?: string;
    readonly weight?: string;
    readonly accessibilityLabel?: string;
  }>;
  readonly EmptyState: ComponentType<{
    readonly icon?: string;
    readonly title: string;
    readonly message?: string;
    readonly action?: ReactNode;
  }>;
  readonly Card: ComponentType<{
    readonly testID?: string;
    readonly style?: AgentsMobileStyleProp<AgentsMobileViewStyle>;
    readonly children?: ReactNode;
  }>;
  readonly Button: ComponentType<{
    readonly testID?: string;
    readonly label: string;
    readonly icon?: string;
    readonly variant?: "primary" | "secondary" | "plain" | "destructive" | "danger" | "yes" | (string & {});
    readonly block?: boolean;
    readonly loading?: boolean;
    readonly disabled?: boolean;
    readonly accessibilityLabel?: string;
    readonly onPress: () => void;
  }>;
  readonly Badge: ComponentType<{
    readonly testID?: string;
    readonly label: string;
    readonly tone?: "neutral" | "accent" | "success" | "warning" | "danger" | (string & {});
    readonly style?: AgentsMobileStyleProp<AgentsMobileViewStyle>;
  }>;
  readonly Sheet: ComponentType<{
    readonly visible: boolean;
    readonly title?: string;
    readonly right?: AgentsMobileSheetRightAction;
    readonly onClose: () => void;
    readonly children?: ReactNode;
  }>;

  // Optional rich host components (clean built-in fallbacks are provided when omitted)
  readonly ErrorState?: ComponentType<{
    readonly message: string;
    readonly onRetry?: () => void;
  }>;
  readonly Loading?: ComponentType<{
    readonly label?: string;
  }>;
  readonly Section?: ComponentType<{
    readonly title?: string;
    readonly subtitle?: string;
    readonly count?: number;
    readonly children?: ReactNode;
  }>;
  readonly ListRow?: ComponentType<{
    readonly testID?: string;
    readonly icon?: string;
    readonly title: string;
    readonly subtitle?: string;
    readonly trailing?: ReactNode;
    readonly onPress?: () => void;
  }>;
  readonly Chip?: ComponentType<{
    readonly testID?: string;
    readonly label: string;
    readonly tone?: string;
  }>;
  readonly PickChip?: ComponentType<{
    readonly testID?: string;
    readonly label: string;
    readonly selected?: boolean;
    readonly check?: boolean;
    readonly dim?: boolean;
    readonly accessibilityLabel?: string;
    readonly onPress: () => void;
  }>;
  readonly TextField?: ComponentType<{
    readonly testID?: string;
    readonly value: string;
    readonly onChangeText: (text: string) => void;
    readonly placeholder?: string;
    readonly multiline?: boolean;
    readonly autoFocus?: boolean;
    readonly autoCorrect?: boolean;
    readonly autoCapitalize?: "none" | "sentences" | "words" | "characters";
    readonly keyboardType?: "default" | "decimal-pad" | "numeric" | "email-address" | "url";
    readonly accessibilityLabel?: string;
    readonly style?: AgentsMobileStyleProp<AgentsMobileViewStyle & AgentsMobileTextStyle>;
  }>;
  readonly Toggle?: ComponentType<{
    readonly value: boolean;
    readonly onChange: (next: boolean) => void;
    readonly label: string;
    readonly disabled?: boolean;
  }>;
  readonly Segmented?: ComponentType<{
    readonly options: readonly AgentsMobileSegmentedOption[];
    readonly value: string;
    readonly onChange: (next: string) => void;
    readonly accessibilityLabel?: string;
  }>;
  readonly ProgressBar?: ComponentType<{
    readonly value: number;
  }>;
  readonly SettingsCard?: ComponentType<{
    readonly testID?: string;
    readonly inset?: number;
    readonly children?: ReactNode;
  }>;
  readonly SettingsRow?: ComponentType<{
    readonly testID?: string;
    readonly icon?: string;
    readonly title: string;
    readonly subtitle?: string;
    readonly meta?: ReactNode;
    readonly chevron?: boolean;
    readonly onPress?: () => void;
  }>;
  readonly SettingsSwitch?: ComponentType<{
    readonly testID?: string;
    readonly value: boolean;
    readonly disabled?: boolean;
    readonly label: string;
    readonly onChange: (next: boolean) => void;
  }>;
  readonly IconTile?: ComponentType<{
    readonly icon: string;
    readonly size?: number;
  }>;
  readonly GlassCircle?: ComponentType<{
    readonly testID?: string;
    readonly icon: string;
    readonly label: string;
    readonly onPress: () => void;
  }>;
  readonly GlassPill?: ComponentType<{
    readonly interactive?: boolean;
    readonly style?: AgentsMobileStyleProp<AgentsMobileViewStyle>;
    readonly children?: ReactNode;
  }>;
  readonly FloatingPage?: ComponentType<{
    readonly testID?: string;
    readonly title: string;
    readonly onBack: () => void;
    readonly right?: ReactNode;
    readonly footSpace?: number;
    readonly overlay?: ReactNode;
    readonly refreshing?: boolean;
    readonly onRefresh?: () => void;
    readonly children?: ReactNode;
  }>;
  readonly EditorialHeading?: ComponentType<{
    readonly testID?: string;
    readonly lead: string;
    readonly serif: string;
    readonly size?: number;
  }>;
  readonly WarmGlow?: ComponentType<{
    readonly height?: number;
  }>;
  readonly CastLineup?: ComponentType<{
    readonly highlight?: BotCastRole;
  }>;
  readonly BrandLogo?: ComponentType<{
    readonly brand: string;
    readonly size?: number;
    readonly ink?: string;
  }>;

  // SVG primitives
  readonly Svg: ComponentType<AgentsMobileSvgProps>;
  readonly G: ComponentType<AgentsMobileSvgGProps>;
  readonly Path: ComponentType<AgentsMobileSvgPathProps>;
  readonly Circle: ComponentType<AgentsMobileSvgCircleProps>;
  readonly Ellipse?: ComponentType<AgentsMobileSvgEllipseProps>;
  readonly Defs: ComponentType<{ readonly children?: ReactNode }>;
  readonly LinearGradient: ComponentType<AgentsMobileSvgLinearGradientProps>;
  readonly RadialGradient?: ComponentType<AgentsMobileSvgRadialGradientProps>;
  readonly Stop: ComponentType<AgentsMobileSvgStopProps>;
  readonly ClipPath: ComponentType<AgentsMobileSvgClipPathProps>;
  readonly Rect: ComponentType<AgentsMobileSvgRectProps>;

  // Optional host environment hooks
  readonly useSafeAreaInsets?: () => AgentsMobileSafeAreaInsets;
  readonly useWindowDimensions?: () => { readonly width: number; readonly height: number };
  readonly useReducedMotion?: () => boolean;
  readonly usePullRefresh?: (refetch: () => Promise<unknown>) => {
    readonly refreshing: boolean;
    readonly onRefresh: () => void;
  };
}

/** Conversational context metadata passed when opening Chief of Staff chat to create or adjust a teammate. */
export interface AgentsChatTeammateContext {
  readonly kind: "adjust" | "create";
  readonly spaceName: string;
  readonly agentId?: string;
  readonly agentName?: string;
}

/** Parameters accepted by `AgentsMobileNavigation.openRoom`. */
export interface AgentsOpenRoomOptions {
  readonly draft?: string;
  readonly teammateContext?: AgentsChatTeammateContext;
  readonly push?: boolean;
}

/** Confirmation dialog request passed to `AgentsMobileHost.confirm`. */
export interface AgentsMobileConfirmRequest {
  readonly title: string;
  readonly message?: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly destructive?: boolean;
}

/** Navigation bridge injected by the Mobile host into Agents screens. */
export interface AgentsMobileNavigation {
  readonly navigate: (routeId: string, params?: Readonly<Record<string, unknown>>) => void;
  readonly goBack: () => void;
  readonly openRoom: (roomId: number, options?: AgentsOpenRoomOptions) => void;
  readonly openAgentDetail: (params: { readonly id: string; readonly name?: string }) => void;
  readonly openAgentInfo: (params: { readonly id: string; readonly name?: string; readonly room?: number }) => void;
  readonly openAgentThinking: (params: { readonly id: string; readonly name?: string; readonly room?: number }) => void;
  readonly openImportTeammate: (params?: { readonly slug?: string }) => void;
  readonly openApprovals?: (params?: { readonly agent?: string }) => void;
  readonly openProviders?: () => void;
  readonly openProviderDetail?: (params: { readonly device: string; readonly id: string; readonly label?: string }) => void;
  readonly openAddProvider?: () => void;
}

/** Input passed to `AgentsMobileHost.shareProviderToSpace`. */
export interface ShareProviderToSpaceInput {
  readonly device: string;
  readonly instanceId: string;
  readonly targetSpaceId: number;
  readonly currentSpaces: readonly number[];
  readonly spaceCompute?: SpaceComputeView | null;
}

/** Host bridge injected into Agents Mobile screens and widgets via [`AgentsMobileHostProvider`]. */
export interface AgentsMobileHost {
  readonly ui: AgentsMobileUiKit;
  readonly client?: AgentsClient | null;
  readonly http?: AgentsHttpClient;
  readonly store?: AgentsStore;

  // Workspace state snapshots
  readonly state?: OpenSecondState | null;
  readonly agents?: readonly Agent[];
  readonly spaces?: readonly SpaceView[];
  readonly rooms?: readonly RoomRow[];
  readonly approvers?: readonly Approver[];
  readonly trustedRequesters?: readonly TrustedRequester[];
  readonly providers?: readonly ProviderInstance[];
  readonly pickerInstances?: readonly PickerInstance[];
  readonly spaceComputes?: ReadonlyMap<number, SpaceComputeView | null | undefined>;
  readonly connections?: readonly ConnectionView[] | null;

  // Optional async data loaders & cross-domain callbacks
  readonly refreshState?: () => Promise<unknown>;
  readonly fetchAgents?: () => Promise<readonly Agent[]>;
  readonly fetchAgent?: (id: string) => Promise<AgentPage>;
  readonly fetchAgentInfo?: (id: string) => Promise<AgentInfoResponse>;
  readonly fetchAgentBrain?: (id: string) => Promise<AgentBrainView | null>;
  readonly fetchPickerInstances?: (roomId: number) => Promise<readonly PickerInstance[]>;
  readonly fetchProviders?: () => Promise<readonly ProviderInstance[]>;
  readonly fetchSpaceCompute?: (spaceId: number) => Promise<SpaceComputeView | null>;
  readonly updateGroupMemberMode?: (roomId: number, agentId: string, mode: AgentMode) => Promise<void>;
  readonly shareProviderToSpace?: (input: ShareProviderToSpaceInput) => Promise<SpaceComputeView | null | void>;

  // Navigation & host UI feedback
  readonly navigation: AgentsMobileNavigation;
  readonly confirm?: (request: AgentsMobileConfirmRequest) => Promise<boolean>;
  readonly alert?: (title: string, message?: string) => void | Promise<void>;
  readonly toast?: (message: string, tone?: "info" | "success" | "warning" | "error") => void;
  readonly haptic?: (kind: "select" | "impact" | "success") => void | Promise<void>;
  readonly readClipboard?: () => Promise<string | null>;

  // Formatting & clock helpers
  readonly formatDateTime?: (isoOrMs: string | number) => string;
  readonly formatTime?: (ms: number) => string;
  readonly now?: () => number;
}

/** Resolved host context returned by [`useAgentsMobileHost`]. */
export interface ResolvedAgentsMobileHost extends AgentsMobileHost {
  readonly client: AgentsClient | null;
  readonly theme: ResolvedAgentsMobileTheme;
}

const AgentsMobileHostContext = createContext<ResolvedAgentsMobileHost | null>(null);

/** Resolves an [`AgentsMobileHost`] into a memoizable [`ResolvedAgentsMobileHost`]. */
export function resolveAgentsMobileHost(host: AgentsMobileHost): ResolvedAgentsMobileHost {
  const client = host.client ?? (host.http ? createAgentsClient(host.http) : null);
  return {
    ...host,
    client,
    theme: resolveAgentsMobileTheme(host.ui.theme),
  };
}

/** Context provider injecting [`AgentsMobileHost`] into all Agents Mobile screens and widgets. */
export function AgentsMobileHostProvider({
  host,
  children,
}: {
  readonly host: AgentsMobileHost;
  readonly children?: ReactNode;
}): ReactNode {
  const resolved = useMemo(() => resolveAgentsMobileHost(host), [host]);
  return createElement(AgentsMobileHostContext.Provider, { value: resolved }, children);
}

/** Returns the active [`ResolvedAgentsMobileHost`] from [`AgentsMobileHostProvider`] or an explicit override. */
export function useAgentsMobileHost(override?: AgentsMobileHost): ResolvedAgentsMobileHost {
  const fromContext = useContext(AgentsMobileHostContext);
  const resolvedOverride = useMemo(() => (override ? resolveAgentsMobileHost(override) : null), [override]);
  const active = resolvedOverride ?? fromContext;
  if (!active) {
    throw new Error("useAgentsMobileHost must be called within <AgentsMobileHostProvider> or passed an explicit `host` prop.");
  }
  return active;
}

/** Returns the active [`ResolvedAgentsMobileHost`] when mounted inside a provider, or `null` outside one. */
export function useOptionalAgentsMobileHost(override?: AgentsMobileHost): ResolvedAgentsMobileHost | null {
  const fromContext = useContext(AgentsMobileHostContext);
  const resolvedOverride = useMemo(() => (override ? resolveAgentsMobileHost(override) : null), [override]);
  return resolvedOverride ?? fromContext;
}

/** Safely triggers an optional host haptic callback without leaking unhandled promise rejections. */
export function triggerAgentsHaptic(
  host: Pick<AgentsMobileHost, "haptic"> | null | undefined,
  kind: "select" | "impact" | "success" = "select",
): void {
  const result = host?.haptic?.(kind);
  if (result && typeof result.then === "function") {
    result.catch(() => undefined);
  }
}

/** Safely triggers an optional host alert callback. */
export function triggerAgentsAlert(host: Pick<AgentsMobileHost, "alert"> | null | undefined, title: string, message?: string): void {
  const result = host?.alert?.(title, message);
  if (result && typeof result.then === "function") {
    result.catch(() => undefined);
  }
}

/** Reads safe area insets from the injected UI kit or falls back to zeroed insets. */
export function useAgentsSafeAreaInsets(ui: AgentsMobileUiKit): AgentsMobileSafeAreaInsets {
  if (ui.useSafeAreaInsets) {
    return ui.useSafeAreaInsets();
  }
  return { top: 0, bottom: 0, left: 0, right: 0 };
}

/** Reads viewport dimensions from the injected UI kit or falls back to standard phone bounds. */
export function useAgentsWindowDimensions(ui: AgentsMobileUiKit): { readonly width: number; readonly height: number } {
  if (ui.useWindowDimensions) {
    return ui.useWindowDimensions();
  }
  return { width: 390, height: 844 };
}

/** Reads reduced motion preference from the injected UI kit or defaults to `false`. */
export function useAgentsReducedMotion(ui: AgentsMobileUiKit): boolean {
  if (ui.useReducedMotion) {
    return ui.useReducedMotion();
  }
  return false;
}
