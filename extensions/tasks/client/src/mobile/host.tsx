import { createContext, useContext, useMemo, type ComponentType, type ReactNode } from "react";
import type { DecisionCardBlock, OpenSecondState } from "@opensecond/api-types";
import { createNoopHostUi, type HostHttpClient, type HostNavigation, type HostUiBridge } from "@opensecond/client-kernel/host";
import { createTasksDomainApi, type TasksDomainApi, type TasksHttpClient } from "../api.js";
import type { TasksMirrorStore } from "../mirror.js";

/** Canonical route identifiers owned by the Tasks Mobile vertical UI. */
export const TASKS_MOBILE_ROUTE_IDS = {
  tasks: "tasks.list",
  taskDetail: "tasks.detail",
  issuesBoard: "tasks.issues_board",
  issueDetail: "tasks.issue_detail",
  olderIssues: "tasks.older_issues",
  needsYou: "tasks.needs_you",
  projects: "tasks.projects",
  projectDetail: "tasks.project_detail",
  goals: "tasks.goals",
  goalDetail: "tasks.goal_detail",
  weeklyReport: "tasks.weekly_report",
} as const;

/** Union of canonical Mobile route identifiers for the Tasks extension. */
export type TasksMobileRouteId = (typeof TASKS_MOBILE_ROUTE_IDS)[keyof typeof TASKS_MOBILE_ROUTE_IDS];

/** Narrow React-Native-compatible style value supporting single style, falsy, or nested arrays. */
export type TasksMobileStyleProp<T> = T | false | null | undefined | readonly TasksMobileStyleProp<T>[];

/** Narrow React-Native-compatible view style subset used by Tasks Mobile views. */
export interface TasksMobileViewStyle {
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
  readonly borderRadius?: number;
  readonly borderTopLeftRadius?: number;
  readonly borderTopRightRadius?: number;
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
  readonly top?: number;
  readonly bottom?: number;
  readonly left?: number;
  readonly right?: number;
}

/** Narrow React-Native-compatible text style subset used by Tasks Mobile views. */
export interface TasksMobileTextStyle {
  readonly flex?: number;
  readonly flexShrink?: number;
  readonly color?: string;
  readonly fontSize?: number;
  readonly lineHeight?: number;
  readonly fontWeight?: "400" | "500" | "600" | "700";
  readonly letterSpacing?: number;
  readonly textAlign?: "left" | "center" | "right";
  readonly textDecorationLine?: "none" | "underline" | "line-through";
  readonly marginTop?: number;
  readonly marginBottom?: number;
  readonly paddingLeft?: number;
  readonly paddingVertical?: number;
  readonly opacity?: number;
}

/** Semantic color palette injected by a React Native host into Tasks Mobile views. */
export interface TasksMobileColors {
  readonly background?: string;
  readonly surface?: string;
  readonly surfaceL2?: string;
  readonly surfaceL3?: string;
  readonly surfaceRaised?: string;
  readonly border?: string;
  readonly borderDefault?: string;
  readonly borderHeavy?: string;
  readonly text?: string;
  readonly textSecondary?: string;
  readonly textTertiary?: string;
  readonly accent?: string;
  readonly accentSoft?: string;
  readonly done?: string;
  readonly warning?: string;
  readonly danger?: string;
  readonly statusSuccess?: string;
  readonly statusErrorBg?: string;
  readonly statusWarningBg?: string;
}

/** Warm semantic accent subset injected by the Mobile host theme. */
export interface TasksMobileWarmPalette {
  readonly sun?: string;
  readonly sunPressed?: string;
  readonly sunInk?: string;
  readonly sunFill?: string;
  readonly sunLine?: string;
  readonly waitingInk?: string;
  readonly chipSelectedInk?: string;
  readonly ringNeeds?: string;
  readonly ringMoving?: string;
  readonly ringUpNext?: string;
  readonly okDot?: string;
  readonly track?: string;
  readonly work?: string;
  readonly mintBg?: string;
  readonly mintLine?: string;
  readonly mintInk?: string;
}

/** Theme subset injected by a React Native host into Tasks Mobile views. */
export interface TasksMobileTheme {
  readonly scheme?: "light" | "dark";
  readonly colors?: TasksMobileColors;
  readonly warm?: TasksMobileWarmPalette;
  readonly spacing: {
    readonly xs: number;
    readonly sm: number;
    readonly md: number;
    readonly lg?: number;
    readonly xl?: number;
  };
  readonly radius?: {
    readonly sm?: number;
    readonly md?: number;
    readonly lg?: number;
    readonly pill?: number;
  };
}

/** Resolved non-null palette with safe light/dark defaults for Tasks Mobile views. */
export interface ResolvedTasksMobileTheme {
  readonly scheme: "light" | "dark";
  readonly colors: Required<TasksMobileColors>;
  readonly warm: Required<TasksMobileWarmPalette>;
  readonly spacing: {
    readonly xs: number;
    readonly sm: number;
    readonly md: number;
    readonly lg: number;
    readonly xl: number;
  };
  readonly radius: {
    readonly sm: number;
    readonly md: number;
    readonly lg: number;
    readonly pill: number;
  };
}

/** Resolves partial host themes into complete, contrast-safe light/dark defaults. */
export function resolveTasksMobileTheme(theme: TasksMobileTheme): ResolvedTasksMobileTheme {
  const scheme = theme.scheme ?? "light";
  const dark = scheme === "dark";
  const c = theme.colors ?? {};
  const w = theme.warm ?? {};
  return {
    scheme,
    colors: {
      background: c.background ?? (dark ? "#111214" : "#FAF9F7"),
      surface: c.surface ?? (dark ? "#1A1C1F" : "#FFFFFF"),
      surfaceL2: c.surfaceL2 ?? (dark ? "#22252A" : "#F3F1ED"),
      surfaceL3: c.surfaceL3 ?? (dark ? "#2A2E35" : "#ECEAE4"),
      surfaceRaised: c.surfaceRaised ?? (dark ? "#252930" : "#F5F3EF"),
      border: c.border ?? (dark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.09)"),
      borderDefault: c.borderDefault ?? c.border ?? (dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.10)"),
      borderHeavy: c.borderHeavy ?? (dark ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.22)"),
      text: c.text ?? (dark ? "#F5F5F7" : "#161618"),
      textSecondary: c.textSecondary ?? (dark ? "#A6ABB5" : "#5F636B"),
      textTertiary: c.textTertiary ?? (dark ? "#7A808C" : "#8A8F99"),
      accent: c.accent ?? (dark ? "#38BDF8" : "#0284C7"),
      accentSoft: c.accentSoft ?? (dark ? "rgba(56,189,248,0.16)" : "rgba(2,132,199,0.12)"),
      done: c.done ?? (dark ? "#5FC48D" : "#2B8A59"),
      warning: c.warning ?? (dark ? "#F5B841" : "#B45309"),
      danger: c.danger ?? (dark ? "#F47F6E" : "#C4382A"),
      statusSuccess: c.statusSuccess ?? c.done ?? (dark ? "#5FC48D" : "#2B8A59"),
      statusErrorBg: c.statusErrorBg ?? (dark ? "rgba(244,127,110,0.18)" : "rgba(196,56,42,0.10)"),
      statusWarningBg: c.statusWarningBg ?? (dark ? "#261E11" : "#FFF6E4"),
    },
    warm: {
      sun: w.sun ?? "#F5B841",
      sunPressed: w.sunPressed ?? "#E0A42F",
      sunInk: w.sunInk ?? "#1C1404",
      sunFill: w.sunFill ?? (dark ? "#261E11" : "#FFF6E4"),
      sunLine: w.sunLine ?? (dark ? "rgba(245,184,65,0.38)" : "rgba(224,148,30,0.45)"),
      waitingInk: w.waitingInk ?? (dark ? "#FFC872" : "#8A5200"),
      chipSelectedInk: w.chipSelectedInk ?? (dark ? "#FFC872" : "#8A5200"),
      ringNeeds: w.ringNeeds ?? w.sun ?? "#F5B841",
      ringMoving: w.ringMoving ?? w.okDot ?? (dark ? "#5FC48D" : "#2B8A59"),
      ringUpNext: w.ringUpNext ?? (dark ? "#6B7280" : "#9CA3AF"),
      okDot: w.okDot ?? (dark ? "#5FC48D" : "#2B8A59"),
      track: w.track ?? (dark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.10)"),
      work: w.work ?? (dark ? "#38BDF8" : "#0284C7"),
      mintBg: w.mintBg ?? (dark ? "#13291F" : "#E8F8EF"),
      mintLine: w.mintLine ?? (dark ? "rgba(95,196,141,0.35)" : "rgba(43,138,89,0.30)"),
      mintInk: w.mintInk ?? (dark ? "#8CE0B0" : "#1C6B43"),
    },
    spacing: {
      xs: theme.spacing.xs,
      sm: theme.spacing.sm,
      md: theme.spacing.md,
      lg: theme.spacing.lg ?? theme.spacing.md + 4,
      xl: theme.spacing.xl ?? theme.spacing.md + 10,
    },
    radius: {
      sm: theme.radius?.sm ?? 8,
      md: theme.radius?.md ?? 12,
      lg: theme.radius?.lg ?? 18,
      pill: theme.radius?.pill ?? 999,
    },
  };
}

/** Action item accepted by the injected Mobile `ActionSheet` primitive. */
export interface TasksMobileSheetAction {
  readonly label: string;
  readonly icon?: string;
  readonly destructive?: boolean;
  readonly dividerBefore?: boolean;
  readonly disabled?: boolean;
  readonly onPress: () => void;
}

/** Option item accepted by the injected Mobile `Segmented` primitive. */
export interface TasksMobileSegmentedOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
}

/** Minimal UI kit required by the legacy [`TasksSummaryCard`] adapter (zero breaking changes). */
export interface TasksSummaryCardUiKit {
  readonly theme: TasksMobileTheme;
  readonly View: ComponentType<{
    readonly testID?: string;
    readonly accessibilityRole?: string;
    readonly accessibilityLabel?: string;
    readonly accessibilityLiveRegion?: "none" | "polite" | "assertive";
    readonly accessibilityValue?: { readonly min?: number; readonly max?: number; readonly now?: number };
    readonly style?: TasksMobileStyleProp<TasksMobileViewStyle>;
    readonly children?: ReactNode;
  }>;
  readonly Text: ComponentType<{
    readonly testID?: string;
    readonly variant?: "title" | "headline" | "callout" | "body" | "footnote" | "caption";
    readonly tone?: "primary" | "secondary" | "tertiary" | "warning" | "danger" | "success" | "accent";
    readonly weight?: "400" | "500" | "600" | "700";
    readonly align?: "left" | "center" | "right";
    readonly numberOfLines?: number;
    readonly ellipsizeMode?: "head" | "middle" | "tail" | "clip";
    readonly style?: TasksMobileStyleProp<TasksMobileTextStyle>;
    readonly children?: ReactNode;
  }>;
  readonly Section: ComponentType<{
    readonly title?: string;
    readonly count?: number;
    readonly tone?: string;
    readonly footer?: string;
    readonly children?: ReactNode;
  }>;
  readonly ListRow: ComponentType<{
    readonly testID?: string;
    readonly icon?: string;
    readonly title: string;
    readonly subtitle?: string;
    readonly trailing?: ReactNode;
    readonly onPress?: () => void;
    readonly onLongPress?: () => void;
  }>;
  readonly Button: ComponentType<{
    readonly testID?: string;
    readonly label: string;
    readonly icon?: string;
    readonly variant?: "primary" | "secondary" | "plain" | "danger";
    readonly block?: boolean;
    readonly loading?: boolean;
    readonly disabled?: boolean;
    readonly accessibilityLabel?: string;
    readonly onPress: () => void;
  }>;
}

/** Full host-provided native primitives and theme required by Tasks Mobile vertical UI views. */
export interface TasksMobileUiKit extends TasksSummaryCardUiKit {
  readonly Pressable: ComponentType<{
    readonly testID?: string;
    readonly disabled?: boolean;
    readonly hitSlop?: number;
    readonly accessibilityRole?: string;
    readonly accessibilityLabel?: string;
    readonly accessibilityHint?: string;
    readonly accessibilityState?: {
      readonly selected?: boolean;
      readonly expanded?: boolean;
      readonly disabled?: boolean;
      readonly busy?: boolean;
    };
    readonly onPress?: () => void;
    readonly onLongPress?: () => void;
    readonly style?:
      TasksMobileStyleProp<TasksMobileViewStyle> | ((state: { readonly pressed: boolean }) => TasksMobileStyleProp<TasksMobileViewStyle>);
    readonly children?: ReactNode;
  }>;
  readonly ScrollView: ComponentType<{
    readonly testID?: string;
    readonly horizontal?: boolean;
    readonly showsHorizontalScrollIndicator?: boolean;
    readonly keyboardShouldPersistTaps?: "always" | "never" | "handled";
    readonly style?: TasksMobileStyleProp<TasksMobileViewStyle>;
    readonly contentContainerStyle?: TasksMobileStyleProp<TasksMobileViewStyle>;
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
    readonly returnKeyType?: "done" | "go" | "next" | "search" | "send";
    readonly accessibilityLabel?: string;
    readonly onSubmitEditing?: () => void;
    readonly style?: TasksMobileStyleProp<TasksMobileViewStyle & TasksMobileTextStyle>;
  }>;
  readonly Modal?: ComponentType<{
    readonly visible: boolean;
    readonly transparent?: boolean;
    readonly animationType?: "none" | "slide" | "fade";
    readonly onRequestClose?: () => void;
    readonly children?: ReactNode;
  }>;
  readonly Screen: ComponentType<{
    readonly testID?: string;
    readonly scroll?: boolean;
    readonly padded?: boolean;
    readonly refreshing?: boolean;
    readonly onRefresh?: () => void;
    readonly children?: ReactNode;
  }>;
  readonly Card: ComponentType<{
    readonly testID?: string;
    readonly style?: TasksMobileStyleProp<TasksMobileViewStyle>;
    readonly children?: ReactNode;
  }>;
  readonly Chip: ComponentType<{
    readonly testID?: string;
    readonly label: string;
    readonly icon?: string;
    readonly tone?: "neutral" | "accent" | "success" | "warn" | "warning" | "danger" | "needsYou" | "running" | "done";
    readonly selected?: boolean;
    readonly accessibilityLabel?: string;
    readonly onPress?: () => void;
  }>;
  readonly StageTag: ComponentType<{
    readonly word: string;
  }>;
  readonly Segmented: ComponentType<{
    readonly options: readonly TasksMobileSegmentedOption[];
    readonly value: string;
    readonly onChange: (next: string) => void;
    readonly accessibilityLabel?: string;
  }>;
  readonly Sheet: ComponentType<{
    readonly visible: boolean;
    readonly title?: string;
    readonly onClose: () => void;
    readonly children?: ReactNode;
  }>;
  readonly ActionSheet: ComponentType<{
    readonly visible: boolean;
    readonly title?: string;
    readonly actions: readonly TasksMobileSheetAction[];
    readonly onClose: () => void;
  }>;
  readonly HoldToConfirmButton: ComponentType<{
    readonly testID?: string;
    readonly label: string;
    readonly onConfirm: () => void;
    readonly disabled?: boolean;
    readonly loading?: boolean;
    readonly durationMs?: number;
    readonly hint?: string;
    readonly holdingNote?: string;
  }>;
  readonly MintUndoStrip: ComponentType<{
    readonly testID?: string;
    readonly label: string;
    readonly remainingSec: number;
    readonly onUndo: () => void;
  }>;
  readonly NeedsYouHeader: ComponentType<{
    readonly agentName: string;
    readonly role?: string;
    readonly context?: string | null;
    readonly askedAt?: string | null;
    readonly trailing?: ReactNode;
  }>;
  readonly Icon: ComponentType<{
    readonly name: string;
    readonly size?: number;
    readonly color?: string;
  }>;
  readonly Toggle?: ComponentType<{
    readonly value: boolean;
    readonly onChange: (next: boolean) => void;
    readonly label: string;
    readonly disabled?: boolean;
  }>;
  readonly Loading?: ComponentType<{ readonly label?: string }>;
  readonly ErrorState?: ComponentType<{ readonly message: string; readonly onRetry?: () => void }>;
  readonly EmptyState?: ComponentType<{
    readonly icon?: string;
    readonly title: string;
    readonly message?: string;
    readonly action?: ReactNode;
  }>;
  readonly TeammateAvatar?: ComponentType<{
    readonly name: string;
    readonly role?: string;
    readonly size?: number;
  }>;
  readonly Markdown?: ComponentType<{
    readonly text: string;
    readonly onLink?: (url: string) => void;
  }>;
  readonly usePullRefresh?: (refetch: () => Promise<unknown>) => {
    readonly refreshing: boolean;
    readonly onRefresh: () => void;
  };
}

/** Outbox mutation payload queued while offline or while the user's home computer sleeps. */
export interface TasksMobileQueuedMutation {
  readonly kind: "task_create" | "task_done" | "task_snooze" | "task_archive" | "issue_track" | "proposal_settle" | "work_item_mutation";
  readonly text?: string;
  readonly payload?: Readonly<Record<string, unknown>>;
}

/** Host bridge injected into Tasks Mobile screens and chat surfaces via [`TasksMobileHostProvider`]. */
export interface TasksMobileHostBridge {
  readonly ui: TasksMobileUiKit;
  readonly state: OpenSecondState | null | undefined;
  readonly http: TasksHttpClient | HostHttpClient;
  readonly domainApi?: TasksDomainApi;
  readonly mirror?: TasksMirrorStore;
  readonly serverId?: string;
  readonly navigation: HostNavigation;
  readonly hostUi?: HostUiBridge;
  readonly goneIds?: ReadonlySet<number>;
  readonly homeName?: string;
  readonly queueMode?: boolean;
  readonly enqueueMutation?: (mutation: TasksMobileQueuedMutation) => void | Promise<void>;
  readonly refreshState?: () => Promise<unknown>;
  readonly onOpenThread?: (roomId: number, options?: { readonly push?: boolean; readonly draft?: string }) => void;
  readonly onOpenIssue?: (threadId: number, key?: string, title?: string, spaceId?: number | null, hostRoomId?: number) => void;
  readonly onOpenTask?: (taskId: number, threadRoom?: number | null) => void;
  readonly onOpenOlderIssues?: (spaceId?: number | null, hostRoomId?: number) => void;
  readonly onMarkTaskDone?: (taskId: number, done: boolean) => Promise<void> | void;
  readonly onSnoozeTask?: (taskId: number, untilIso?: string) => Promise<void> | void;
  readonly onArchiveTask?: (taskId: number) => Promise<void> | void;
  readonly onCreatePersonalTask?: (input: {
    readonly title: string;
    readonly projectId?: number | null;
    readonly size?: string | null;
    readonly deadline?: string | null;
  }) => Promise<void> | void;
  readonly onDecideApproval?: (approvalId: number, decision: "approve" | "reject", note?: string) => Promise<void> | void;
  readonly onPickDecision?: (block: DecisionCardBlock, choice: string) => Promise<void> | void;
  readonly onBranchMessage?: (
    messageId: number,
    request: { readonly title?: string; readonly brief?: string; readonly start?: boolean },
  ) => Promise<{ readonly room: number }>;
  readonly onHaptic?: (kind: "select" | "impact" | "success") => void | Promise<void>;
}

/** Resolved host context returned by [`useTasksMobileHost`]. */
export interface ResolvedTasksMobileHost extends TasksMobileHostBridge {
  readonly api: TasksDomainApi;
  readonly hostUi: HostUiBridge;
  readonly gone: ReadonlySet<number>;
  readonly theme: ResolvedTasksMobileTheme;
}

const EMPTY_GONE: ReadonlySet<number> = new Set();

const TasksMobileHostContext = createContext<ResolvedTasksMobileHost | null>(null);

/** Resolves a [`TasksMobileHostBridge`] into a memoizable [`ResolvedTasksMobileHost`]. */
export function resolveTasksMobileHost(host: TasksMobileHostBridge): ResolvedTasksMobileHost {
  return {
    ...host,
    api: host.domainApi ?? createTasksDomainApi(host.http),
    hostUi: host.hostUi ?? createNoopHostUi(),
    gone: host.goneIds ?? EMPTY_GONE,
    theme: resolveTasksMobileTheme(host.ui.theme),
  };
}

/** Context provider injecting [`TasksMobileHostBridge`] into all Tasks Mobile screens and chat widgets. */
export function TasksMobileHostProvider({ host, children }: { readonly host: TasksMobileHostBridge; readonly children?: ReactNode }) {
  const resolved = useMemo(() => resolveTasksMobileHost(host), [host]);
  return <TasksMobileHostContext.Provider value={resolved}>{children}</TasksMobileHostContext.Provider>;
}

/** Returns the active [`ResolvedTasksMobileHost`] from [`TasksMobileHostProvider`] or an explicit override. */
export function useTasksMobileHost(override?: TasksMobileHostBridge): ResolvedTasksMobileHost {
  const fromContext = useContext(TasksMobileHostContext);
  const resolvedOverride = useMemo(() => (override ? resolveTasksMobileHost(override) : null), [override]);
  const active = resolvedOverride ?? fromContext;
  if (!active) {
    throw new Error("useTasksMobileHost must be called within <TasksMobileHostProvider> or passed an explicit `host` prop.");
  }
  return active;
}

/** Returns the active [`ResolvedTasksMobileHost`] when mounted inside a provider, or `null` outside one. */
export function useOptionalTasksMobileHost(override?: TasksMobileHostBridge): ResolvedTasksMobileHost | null {
  const fromContext = useContext(TasksMobileHostContext);
  const resolvedOverride = useMemo(() => (override ? resolveTasksMobileHost(override) : null), [override]);
  return resolvedOverride ?? fromContext;
}

/** Triggers a host haptic safely without leaking unhandled promise rejections. */
export function triggerHostHaptic(host: Pick<TasksMobileHostBridge, "onHaptic">, kind: "select" | "impact" | "success" = "select"): void {
  const result = host.onHaptic?.(kind);
  if (result && typeof result.then === "function") {
    result.catch(() => undefined);
  }
}

/** Opens a Tasks Mobile route through host callbacks or [`HostNavigation`]. */
export function openTasksMobileRoute(
  host: Pick<TasksMobileHostBridge, "navigation">,
  routeId: TasksMobileRouteId | (string & {}),
  params?: Readonly<Record<string, unknown>>,
): void {
  host.navigation.openRoute(routeId, params);
}
