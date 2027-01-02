import { type CSSProperties, type ChangeEvent, type ComponentType, type ForwardRefExoticComponent, type KeyboardEvent, type ReactNode, type RefAttributes } from "react";
import type { Agent, AgentBrainView, AgentMode, ComputePolicyView, DelegationState, Live, OpenSecondState, Policy, ProviderInstance, RoomRow, RosterAgent, SpaceComputeView, SpaceView, ThreadDetail } from "@opensecond/api-types";
import type { AgentsClient } from "../api.js";
import type { LiveWorkInput } from "./liveAgentWork.js";
/** Concatenates truthy CSS class tokens. */
export declare function cn(...parts: readonly (string | false | null | undefined)[]): string;
/** Extracts a machine-readable `code` field from an HTTP error payload, when present. */
export declare function apiErrorCode(error: unknown): string | null;
/** True when a delegated child thread has reached a terminal state. */
export declare function isDelegationTerminal(state: DelegationState): boolean;
/** Canonical icon names used across Agents desktop components. */
export type AgentsIconName = "activity" | "alert-triangle" | "arrow-left" | "arrow-right" | "bell" | "bot" | "check" | "check-circle" | "chevron-down" | "chevron-right" | "chevron-up" | "clock" | "compass" | "cpu" | "credit-card" | "file-text" | "flame" | "git-branch" | "hand" | "history" | "info" | "layers" | "layout-grid" | "lock" | "message" | "mic" | "plug" | "plus" | "refresh" | "search" | "shield-check" | "sliders" | "sparkles" | "star" | "sun" | "target" | "trash" | "user" | "user-plus" | "users" | "wifi-off" | "x" | "zap" | (string & {});
/** Toast notification payload dispatched via {@link AgentsDesktopHost.toast}. */
export interface AgentsToastInput {
    readonly title: string;
    readonly description?: string;
    readonly tone?: "info" | "success" | "warn" | "danger";
    readonly durationMs?: number;
}
/** Navigation target for opening a thread or session inside a desktop pane. */
export type AgentsThreadOpenTarget = {
    readonly kind: "threadRoom";
    readonly threadRoomId: number;
    readonly hostRoomId?: number;
} | {
    readonly kind: "task";
    readonly taskId: number;
    readonly roomId?: number;
} | {
    readonly kind: "session";
    readonly sessionId: string;
    readonly roomId?: number;
};
/** Optional lock status snapshot for W6 privacy controls. */
export interface AgentsLockSnapshot {
    readonly enabled: boolean;
    readonly lockOnHide: boolean;
    readonly idleTimeoutMs: number;
    readonly biometricAvailable?: boolean;
}
/** Optional quiet-hours preferences for W6 notification controls. */
export interface AgentsQuietHoursConfig {
    readonly enabled: boolean;
    readonly start: string;
    readonly end: string;
}
/** Optional app-lock bridge adapter injected by Desktop for W6 privacy settings. */
export interface AgentsLockBridge {
    getStatus(): Promise<AgentsLockSnapshot>;
    updatePrefs(patch: Partial<Pick<AgentsLockSnapshot, "enabled" | "lockOnHide" | "idleTimeoutMs">>): Promise<AgentsLockSnapshot>;
    onChange(listener: (snapshot: AgentsLockSnapshot) => void): () => void;
}
/** Host capabilities injected by the Desktop shell into Agents desktop views. */
export interface AgentsDesktopHost {
    /** Typed Agents HTTP client (full or subset). */
    readonly api?: Partial<AgentsClient> | null;
    /** Preview/demo mode toggle (skips live server mutations). */
    readonly preview?: boolean;
    /** Active color scheme for mention chips and avatars (`"light"` by default). */
    readonly scheme?: "light" | "dark";
    /** Reduced motion preference. */
    readonly reducedMotion?: boolean;
    /** Workspace snapshot used by roster, profile, supervision, and live-work views. */
    readonly state?: OpenSecondState | null;
    /** Optional explicit agent roster override. */
    readonly agents?: readonly Agent[];
    /** Optional explicit room list override. */
    readonly rooms?: readonly RoomRow[];
    /** Optional explicit space list override. */
    readonly spaces?: readonly SpaceView[];
    /** Currently active space id in the workspace shell. */
    readonly activeSpaceId?: number | null;
    /** Currently active room id in the workspace shell, when viewing a room. */
    readonly activeRoomId?: number | null;
    /** Whether any agent work is currently running. */
    readonly running?: boolean;
    /** Whether the active room's island already surfaces its live agent items. */
    readonly activeRoomIslandVisible?: boolean;
    /** Live work input powering {@link LiveAgentPill}. */
    readonly liveWorkInput?: LiveWorkInput;
    /** Live running turns keyed by room id then agent id (powers {@link AgentRosterPopover}). */
    readonly liveAgentsByRoom?: Readonly<Record<number, ReadonlyMap<string, Live>>>;
    /** Optional initial policy map keyed by agent id (for preview/offline states). */
    readonly policiesByAgent?: Readonly<Record<string, readonly Policy[]>>;
    /** Optional cached compute policies for brain & manual teammate creation forms. */
    readonly computePolicies?: readonly ComputePolicyView[];
    /** Optional cached space compute grants keyed by space id. */
    readonly spaceComputeBySpace?: Readonly<Record<number, SpaceComputeView>>;
    /** Optional cached provider instances for {@link AgentBrainEditor}. */
    readonly providerInstances?: readonly ProviderInstance[];
    /** Optional cached agent brains keyed by agent id. */
    readonly agentBrainsById?: Readonly<Record<string, AgentBrainView>>;
    /** Optional room icon lookup by room id (for {@link LiveAgentPill}). */
    readonly roomIconsByRoom?: Readonly<Record<number, RoomRow["notifications"] extends {
        icon?: infer T;
    } ? T : unknown>>;
    /** Optional host-managed lock bridge (for {@link W6TeammatesPrivacy}). */
    readonly lockBridge?: AgentsLockBridge;
    /** Optional host-managed quiet-hours loader (for {@link W6TeammatesPrivacy}). */
    readonly loadQuietHours?: () => AgentsQuietHoursConfig;
    /** Optional host-managed quiet-hours saver (for {@link W6TeammatesPrivacy}). */
    readonly saveQuietHours?: (config: AgentsQuietHoursConfig) => AgentsQuietHoursConfig;
    /** Navigation callbacks. */
    readonly openRoom?: (roomId: number) => void;
    readonly openThread?: (target: AgentsThreadOpenTarget) => void;
    readonly openTeammates?: () => void;
    readonly openSettings?: (pane?: string) => void;
    readonly openApprovals?: (agentId?: string) => void;
    readonly openConnections?: () => void;
    readonly openTeammateImport?: (code?: string) => void;
    readonly openGroupInfo?: (roomId: number) => void;
    readonly openRoomSidebarTab?: (roomId: number, tab: string) => void;
    readonly closeRoomSidebar?: () => void;
    /** Workspace interaction callbacks. */
    readonly setDraft?: (roomId: number, text: string) => void;
    readonly sendPrompt?: (roomId: number, text: string) => Promise<void> | void;
    readonly refreshRoomState?: (roomId?: number) => Promise<void>;
    readonly refreshSpaces?: () => Promise<void>;
    /** Host-owned auxiliary endpoints outside `/api/agents`. */
    readonly getThread?: (threadId: number, signal?: AbortSignal) => Promise<ThreadDetail>;
    readonly updateGroupMember?: (roomId: number, agentId: string, patch: {
        mode: AgentMode;
    }) => Promise<unknown>;
    readonly setRoomRoster?: (roomId: number, roster: readonly RosterAgent[]) => Promise<void>;
    readonly inviteRoomGuest?: (roomId: number, guest: {
        agent: string;
        mode: AgentMode;
    }) => Promise<void>;
    readonly removeExternalFromRoom?: (roomId: number, externalId: number) => Promise<void>;
    readonly renderInviteOutsideDialog?: (props: {
        open: boolean;
        onOpenChange: (open: boolean) => void;
        roomId: number;
    }) => ReactNode;
    /** User feedback callbacks. */
    readonly toast?: (toast: AgentsToastInput) => void;
    readonly confirm?: (message: string) => Promise<boolean> | boolean;
}
export interface AgentsBadgeProps {
    readonly tone?: "neutral" | "info" | "warn" | "success" | "danger";
    readonly variant?: "soft" | "solid" | "outline";
    readonly className?: string;
    readonly children?: ReactNode;
}
export interface AgentsButtonProps {
    readonly variant?: "primary" | "yes" | "secondary" | "outline" | "ghost" | "danger" | "danger-outline" | "subtle" | "link";
    readonly size?: "sm" | "md" | "lg";
    readonly disabled?: boolean;
    readonly loading?: boolean;
    readonly iconLeft?: ReactNode;
    readonly onClick?: () => void;
    readonly style?: CSSProperties;
    readonly className?: string;
    readonly "data-testid"?: string;
    readonly children?: ReactNode;
}
export interface AgentsIconButtonProps {
    readonly size?: "sm" | "md";
    readonly variant?: "ghost" | "secondary";
    readonly icon: ReactNode;
    readonly "aria-label": string;
    readonly disabled?: boolean;
    readonly onClick?: () => void;
    readonly className?: string;
}
export interface AgentsIconProps {
    readonly name: AgentsIconName;
    readonly className?: string;
    readonly "aria-hidden"?: boolean | "true" | "false";
}
export interface AgentsInputProps {
    readonly label?: string;
    readonly value?: string;
    readonly onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
    readonly onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
    readonly placeholder?: string;
    readonly error?: string;
    readonly inputSize?: "sm" | "md";
    readonly monospace?: boolean;
    readonly spellCheck?: boolean;
    readonly autoComplete?: string;
    readonly "aria-label"?: string;
    readonly "data-testid"?: string;
    readonly className?: string;
}
export interface AgentsTextareaProps {
    readonly label?: string;
    readonly value?: string;
    readonly onChange?: (event: ChangeEvent<HTMLTextAreaElement>) => void;
    readonly placeholder?: string;
    readonly rows?: number;
    readonly "aria-label"?: string;
    readonly "data-testid"?: string;
    readonly className?: string;
}
export interface AgentsSelectOption<T extends string = string> {
    readonly value: T;
    readonly label: string;
    readonly disabled?: boolean;
}
export interface AgentsSelectProps<T extends string = string> {
    readonly label?: string;
    readonly value: T;
    readonly onChange: (value: T) => void;
    readonly options: readonly AgentsSelectOption<T>[];
    readonly disabled?: boolean;
    readonly className?: string;
}
export interface AgentsSwitchProps {
    readonly checked: boolean;
    readonly onCheckedChange: (checked: boolean) => void;
    readonly label?: string;
    readonly disabled?: boolean;
    readonly className?: string;
    readonly "aria-label"?: string;
    readonly "data-testid"?: string;
}
export interface AgentsSegmentedOption<T extends string = string> {
    readonly value: T;
    readonly label: ReactNode;
    readonly icon?: ReactNode;
    readonly disabled?: boolean;
}
export interface AgentsSegmentedControlProps<T extends string = string> {
    readonly options: readonly AgentsSegmentedOption<T>[];
    readonly value: T;
    readonly onChange: (value: T) => void;
    readonly size?: "sm" | "md";
    readonly fullWidth?: boolean;
    readonly "aria-label"?: string;
    readonly className?: string;
}
export interface AgentsTabsProps {
    readonly value: string;
    readonly onValueChange: (value: string) => void;
    readonly children: ReactNode;
    readonly className?: string;
}
export interface AgentsTabListProps {
    readonly "aria-label"?: string;
    readonly children: ReactNode;
    readonly className?: string;
}
export interface AgentsTabProps {
    readonly value: string;
    readonly children: ReactNode;
    readonly disabled?: boolean;
    readonly className?: string;
}
export interface AgentsTabPanelProps {
    readonly value: string;
    readonly children: ReactNode;
    readonly className?: string;
}
export interface AgentsDialogProps {
    readonly open: boolean;
    readonly onOpenChange: (open: boolean) => void;
    readonly size?: "sm" | "md" | "lg";
    readonly title: ReactNode;
    readonly description?: ReactNode;
    readonly footer?: ReactNode;
    readonly "data-testid"?: string;
    readonly children: ReactNode;
}
export interface AgentsDrawerProps {
    readonly open: boolean;
    readonly onOpenChange: (open: boolean) => void;
    readonly title: ReactNode;
    readonly subtitle?: ReactNode;
    readonly widthPx?: number;
    readonly footer?: ReactNode;
    readonly children: ReactNode;
}
export interface AgentsPopoverTriggerArgs {
    readonly toggle: () => void;
    readonly "aria-expanded": boolean;
    readonly "aria-controls": string;
}
export interface AgentsPopoverProps {
    readonly align?: "start" | "center" | "end";
    readonly side?: "top" | "bottom" | "left" | "right";
    readonly className?: string;
    readonly triggerClassName?: string;
    readonly trigger: (args: AgentsPopoverTriggerArgs) => ReactNode;
    readonly children: (close: () => void) => ReactNode;
}
export type AgentsDropdownMenuItem = {
    readonly kind: "label";
    readonly id: string;
    readonly label: string;
} | {
    readonly kind?: "item";
    readonly id: string;
    readonly label: string;
    readonly icon?: ReactNode;
    readonly onSelect: () => void;
};
export interface AgentsDropdownMenuProps {
    readonly align?: "start" | "end";
    readonly "aria-label"?: string;
    readonly items: readonly AgentsDropdownMenuItem[];
    readonly trigger: (args: AgentsPopoverTriggerArgs) => ReactNode;
}
export interface AgentsEmptyStateProps {
    readonly icon?: ReactNode;
    readonly title: string;
    readonly description?: string;
    readonly action?: ReactNode;
    readonly className?: string;
}
export interface AgentsTooltipProps {
    readonly content: ReactNode;
    readonly side?: "top" | "bottom" | "left" | "right";
    readonly delayMs?: number;
    readonly children: ReactNode;
}
export interface AgentsProgressBarProps {
    readonly value: number;
    readonly className?: string;
}
export interface AgentsCircularProgressRingProps {
    readonly done: number;
    readonly total: number;
    readonly state?: "running" | "waiting" | "done";
    readonly size?: number;
}
export interface AgentsMarkdownProps {
    readonly source: string;
    readonly className?: string;
}
export interface AgentsWarmPageProps {
    readonly testId?: string;
    readonly look?: string;
    readonly className?: string;
    readonly children: ReactNode;
}
export interface AgentsWarmPageHeaderProps {
    readonly icon?: AgentsIconName;
    readonly title: string;
    readonly subtitle?: string;
    readonly actions?: ReactNode;
}
export interface AgentsWarmButtonProps {
    readonly tone?: "ink" | "quiet" | "default";
    readonly size?: "sm" | "md" | "lg";
    readonly icon?: ReactNode;
    readonly style?: CSSProperties;
    readonly onClick?: () => void;
    readonly "data-testid"?: string;
    readonly className?: string;
    readonly children?: ReactNode;
}
export interface AgentsWarmLabelProps {
    readonly className?: string;
    readonly children: ReactNode;
}
export interface AgentsWarmSettingRowProps {
    readonly lead?: ReactNode;
    readonly title: string;
    readonly detail?: string;
    readonly control: ReactNode;
}
export interface AgentsWarmSelectProps<T extends string = string> {
    readonly label: string;
    readonly value: T;
    readonly disabled?: boolean;
    readonly onChange: (value: T) => void;
    readonly options: readonly AgentsSelectOption<T>[];
}
export interface AgentsWarmSwitchProps {
    readonly checked: boolean;
    readonly disabled?: boolean;
    readonly onChange: (checked: boolean) => void;
    readonly label: string;
    readonly testId?: string;
}
export interface AgentsWarmDotProps {
    readonly tone?: "ok" | "sun" | "quiet";
    readonly ring?: boolean;
}
export interface AgentsRoomIconBadgeProps {
    readonly icon?: RoomRow["notifications"] extends {
        icon?: infer T;
    } ? T : unknown;
    readonly roomName: string;
    readonly roomKey: string;
    readonly size?: "xs" | "sm" | "md";
}
/** UI primitive kit injected by a Desktop host shell (compatible with the Desktop design system). */
export interface AgentsDesktopUiKit {
    readonly Badge: ComponentType<AgentsBadgeProps>;
    readonly Button: ComponentType<AgentsButtonProps>;
    readonly IconButton: ComponentType<AgentsIconButtonProps>;
    readonly Icon: ComponentType<AgentsIconProps>;
    readonly Input: ForwardRefExoticComponent<AgentsInputProps & RefAttributes<HTMLInputElement>>;
    readonly Textarea: ComponentType<AgentsTextareaProps>;
    readonly Select: <T extends string = string>(props: AgentsSelectProps<T>) => ReactNode;
    readonly Switch: ComponentType<AgentsSwitchProps>;
    readonly SegmentedControl: <T extends string = string>(props: AgentsSegmentedControlProps<T>) => ReactNode;
    readonly Tabs: ComponentType<AgentsTabsProps>;
    readonly TabList: ComponentType<AgentsTabListProps>;
    readonly Tab: ComponentType<AgentsTabProps>;
    readonly TabPanel: ComponentType<AgentsTabPanelProps>;
    readonly Dialog: ComponentType<AgentsDialogProps>;
    readonly Drawer: ComponentType<AgentsDrawerProps>;
    readonly Popover: ComponentType<AgentsPopoverProps>;
    readonly DropdownMenu: ComponentType<AgentsDropdownMenuProps>;
    readonly EmptyState: ComponentType<AgentsEmptyStateProps>;
    readonly Tooltip: ComponentType<AgentsTooltipProps>;
    readonly ProgressBar: ComponentType<AgentsProgressBarProps>;
    readonly CircularProgressRing: ComponentType<AgentsCircularProgressRingProps>;
    readonly Markdown: ComponentType<AgentsMarkdownProps>;
    readonly WarmPage: ComponentType<AgentsWarmPageProps>;
    readonly WarmPageHeader: ComponentType<AgentsWarmPageHeaderProps>;
    readonly WarmButton: ComponentType<AgentsWarmButtonProps>;
    readonly WarmLabel: ComponentType<AgentsWarmLabelProps>;
    readonly WarmSettingRow: ComponentType<AgentsWarmSettingRowProps>;
    readonly WarmSelect: <T extends string = string>(props: AgentsWarmSelectProps<T>) => ReactNode;
    readonly WarmSwitch: ComponentType<AgentsWarmSwitchProps>;
    readonly WarmDot: ComponentType<AgentsWarmDotProps>;
    readonly RoomIconBadge: ComponentType<AgentsRoomIconBadgeProps>;
}
/** Minimal framework-only fallback UI kit used when a host shell omits custom design-system primitives. */
export declare const DEFAULT_AGENTS_DESKTOP_UI_KIT: AgentsDesktopUiKit;
export interface AgentsDesktopProviderProps {
    readonly host?: AgentsDesktopHost;
    readonly ui?: Partial<AgentsDesktopUiKit>;
    readonly children: ReactNode;
}
/** Provides host capabilities and design-system primitives to all nested Agents desktop views. */
export declare function AgentsDesktopProvider({ host, ui, children }: AgentsDesktopProviderProps): import("react").JSX.Element;
/** Resolves the effective {@link AgentsDesktopHost}, preferring an explicit prop override over context. */
export declare function useAgentsDesktopHost(override?: AgentsDesktopHost): AgentsDesktopHost;
/** Resolves the effective {@link AgentsDesktopUiKit}, merging optional partial overrides over defaults. */
export declare function useAgentsDesktopUiKit(override?: Partial<AgentsDesktopUiKit>): AgentsDesktopUiKit;
