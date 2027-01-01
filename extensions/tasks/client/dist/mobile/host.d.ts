import { type ComponentType, type ReactNode } from "react";
import type { DecisionCardBlock, OpenSecondState } from "@opensecond/api-types";
import { type HostHttpClient, type HostNavigation, type HostUiBridge } from "@opensecond/client-kernel/host";
import { type TasksDomainApi, type TasksHttpClient } from "../api.js";
import type { TasksMirrorStore } from "../mirror.js";
/** Canonical route identifiers owned by the Tasks Mobile vertical UI. */
export declare const TASKS_MOBILE_ROUTE_IDS: {
    readonly tasks: "tasks.list";
    readonly taskDetail: "tasks.detail";
    readonly issuesBoard: "tasks.issues_board";
    readonly issueDetail: "tasks.issue_detail";
    readonly olderIssues: "tasks.older_issues";
    readonly needsYou: "tasks.needs_you";
    readonly projects: "tasks.projects";
    readonly projectDetail: "tasks.project_detail";
    readonly goals: "tasks.goals";
    readonly goalDetail: "tasks.goal_detail";
    readonly weeklyReport: "tasks.weekly_report";
};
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
export declare function resolveTasksMobileTheme(theme: TasksMobileTheme): ResolvedTasksMobileTheme;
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
        readonly accessibilityValue?: {
            readonly min?: number;
            readonly max?: number;
            readonly now?: number;
        };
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
        readonly style?: TasksMobileStyleProp<TasksMobileViewStyle> | ((state: {
            readonly pressed: boolean;
        }) => TasksMobileStyleProp<TasksMobileViewStyle>);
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
    readonly Loading?: ComponentType<{
        readonly label?: string;
    }>;
    readonly ErrorState?: ComponentType<{
        readonly message: string;
        readonly onRetry?: () => void;
    }>;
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
    readonly onOpenThread?: (roomId: number, options?: {
        readonly push?: boolean;
        readonly draft?: string;
    }) => void;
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
    readonly onBranchMessage?: (messageId: number, request: {
        readonly title?: string;
        readonly brief?: string;
        readonly start?: boolean;
    }) => Promise<{
        readonly room: number;
    }>;
    readonly onHaptic?: (kind: "select" | "impact" | "success") => void | Promise<void>;
}
/** Resolved host context returned by [`useTasksMobileHost`]. */
export interface ResolvedTasksMobileHost extends TasksMobileHostBridge {
    readonly api: TasksDomainApi;
    readonly hostUi: HostUiBridge;
    readonly gone: ReadonlySet<number>;
    readonly theme: ResolvedTasksMobileTheme;
}
/** Resolves a [`TasksMobileHostBridge`] into a memoizable [`ResolvedTasksMobileHost`]. */
export declare function resolveTasksMobileHost(host: TasksMobileHostBridge): ResolvedTasksMobileHost;
/** Context provider injecting [`TasksMobileHostBridge`] into all Tasks Mobile screens and chat widgets. */
export declare function TasksMobileHostProvider({ host, children }: {
    readonly host: TasksMobileHostBridge;
    readonly children?: ReactNode;
}): import("react").JSX.Element;
/** Returns the active [`ResolvedTasksMobileHost`] from [`TasksMobileHostProvider`] or an explicit override. */
export declare function useTasksMobileHost(override?: TasksMobileHostBridge): ResolvedTasksMobileHost;
/** Returns the active [`ResolvedTasksMobileHost`] when mounted inside a provider, or `null` outside one. */
export declare function useOptionalTasksMobileHost(override?: TasksMobileHostBridge): ResolvedTasksMobileHost | null;
/** Triggers a host haptic safely without leaking unhandled promise rejections. */
export declare function triggerHostHaptic(host: Pick<TasksMobileHostBridge, "onHaptic">, kind?: "select" | "impact" | "success"): void;
/** Opens a Tasks Mobile route through host callbacks or [`HostNavigation`]. */
export declare function openTasksMobileRoute(host: Pick<TasksMobileHostBridge, "navigation">, routeId: TasksMobileRouteId | (string & {}), params?: Readonly<Record<string, unknown>>): void;
