import {
  createContext,
  forwardRef,
  useContext,
  useId,
  useState,
  type CSSProperties,
  type ChangeEvent,
  type ComponentType,
  type ForwardRefExoticComponent,
  type KeyboardEvent,
  type ReactNode,
  type RefAttributes,
} from "react";
import type {
  Agent,
  AgentBrainView,
  AgentMode,
  ComputePolicyView,
  DelegationState,
  Live,
  OpenSecondState,
  Policy,
  ProviderInstance,
  RoomRow,
  RosterAgent,
  SpaceComputeView,
  SpaceView,
  ThreadDetail,
} from "@opensecond/api-types";
import type { AgentsClient } from "../api.js";
import type { LiveWorkInput } from "./liveAgentWork.js";

/** Concatenates truthy CSS class tokens. */
export function cn(...parts: readonly (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

/** Extracts a machine-readable `code` field from an HTTP error payload, when present. */
export function apiErrorCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const body = "body" in error ? error.body : null;
  if (typeof body === "object" && body !== null && "code" in body && typeof body.code === "string") {
    return body.code;
  }
  if ("code" in error && typeof error.code === "string") {
    return error.code;
  }
  return null;
}

/** True when a delegated child thread has reached a terminal state. */
export function isDelegationTerminal(state: DelegationState): boolean {
  return state === "completed" || state === "failed" || state === "canceled";
}

/** Canonical icon names used across Agents desktop components. */
export type AgentsIconName =
  | "activity"
  | "alert-triangle"
  | "arrow-left"
  | "arrow-right"
  | "bell"
  | "bot"
  | "check"
  | "check-circle"
  | "chevron-down"
  | "chevron-right"
  | "chevron-up"
  | "clock"
  | "compass"
  | "cpu"
  | "credit-card"
  | "file-text"
  | "flame"
  | "git-branch"
  | "hand"
  | "history"
  | "info"
  | "layers"
  | "layout-grid"
  | "lock"
  | "message"
  | "mic"
  | "plug"
  | "plus"
  | "refresh"
  | "search"
  | "shield-check"
  | "sliders"
  | "sparkles"
  | "star"
  | "sun"
  | "target"
  | "trash"
  | "user"
  | "user-plus"
  | "users"
  | "wifi-off"
  | "x"
  | "zap"
  | (string & {});

/** Toast notification payload dispatched via {@link AgentsDesktopHost.toast}. */
export interface AgentsToastInput {
  readonly title: string;
  readonly description?: string;
  readonly tone?: "info" | "success" | "warn" | "danger";
  readonly durationMs?: number;
}

/** Navigation target for opening a thread or session inside a desktop pane. */
export type AgentsThreadOpenTarget =
  | { readonly kind: "threadRoom"; readonly threadRoomId: number; readonly hostRoomId?: number }
  | { readonly kind: "task"; readonly taskId: number; readonly roomId?: number }
  | { readonly kind: "session"; readonly sessionId: string; readonly roomId?: number };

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
  readonly roomIconsByRoom?: Readonly<Record<number, RoomRow["notifications"] extends { icon?: infer T } ? T : unknown>>;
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
  readonly updateGroupMember?: (roomId: number, agentId: string, patch: { mode: AgentMode }) => Promise<unknown>;
  readonly setRoomRoster?: (roomId: number, roster: readonly RosterAgent[]) => Promise<void>;
  readonly inviteRoomGuest?: (roomId: number, guest: { agent: string; mode: AgentMode }) => Promise<void>;
  readonly removeExternalFromRoom?: (roomId: number, externalId: number) => Promise<void>;
  readonly renderInviteOutsideDialog?: (props: { open: boolean; onOpenChange: (open: boolean) => void; roomId: number }) => ReactNode;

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

export type AgentsDropdownMenuItem =
  | { readonly kind: "label"; readonly id: string; readonly label: string }
  | {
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
  readonly icon?: RoomRow["notifications"] extends { icon?: infer T } ? T : unknown;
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

function FallbackBadge({ tone = "neutral", variant = "soft", className, children }: AgentsBadgeProps) {
  return (
    <span data-tone={tone} data-variant={variant} className={className}>
      {children}
    </span>
  );
}

function FallbackButton({ disabled, loading, iconLeft, onClick, style, className, "data-testid": testId, children }: AgentsButtonProps) {
  return (
    <button type="button" data-testid={testId} disabled={disabled || loading} onClick={onClick} style={style} className={className}>
      {iconLeft}
      {children}
    </button>
  );
}

function FallbackIconButton({ icon, "aria-label": ariaLabel, disabled, onClick, className }: AgentsIconButtonProps) {
  return (
    <button type="button" aria-label={ariaLabel} disabled={disabled} onClick={onClick} className={className}>
      {icon}
    </button>
  );
}

function FallbackIcon({ name, className, "aria-hidden": ariaHidden = true }: AgentsIconProps) {
  const glyph = (() => {
    switch (name) {
      case "plus":
        return (
          <>
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </>
        );
      case "x":
        return (
          <>
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </>
        );
      case "chevron-right":
        return <polyline points="9 18 15 12 9 6" />;
      case "chevron-up":
        return <polyline points="18 15 12 9 6 15" />;
      case "chevron-down":
        return <polyline points="6 9 12 15 18 9" />;
      case "arrow-left":
        return (
          <>
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </>
        );
      case "arrow-right":
        return (
          <>
            <line x1="5" y1="12" x2="19" y2="12" />
            <polyline points="12 5 19 12 12 19" />
          </>
        );
      case "check":
        return <polyline points="20 6 9 17 4 12" />;
      case "lock":
        return (
          <>
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </>
        );
      case "search":
        return (
          <>
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </>
        );
      case "info":
        return (
          <>
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </>
        );
      case "trash":
        return (
          <>
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          </>
        );
      default:
        return <circle cx="12" cy="12" r="7" />;
    }
  })();
  return (
    <svg
      aria-hidden={ariaHidden}
      data-icon={name}
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {glyph}
    </svg>
  );
}

const FallbackInput = forwardRef<HTMLInputElement, AgentsInputProps>(function FallbackInput(
  {
    label,
    value,
    onChange,
    onKeyDown,
    placeholder,
    error,
    spellCheck,
    autoComplete,
    "aria-label": ariaLabel,
    "data-testid": testId,
    className,
  },
  ref,
) {
  const id = useId();
  return (
    <div className={className}>
      {label && <label htmlFor={id}>{label}</label>}
      <input
        ref={ref}
        id={id}
        data-testid={testId}
        value={value ?? ""}
        onChange={onChange}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        spellCheck={spellCheck}
        autoComplete={autoComplete}
        aria-label={ariaLabel ?? label}
      />
      {error && <span role="alert">{error}</span>}
    </div>
  );
});

function FallbackTextarea({
  label,
  value,
  onChange,
  placeholder,
  rows,
  "aria-label": ariaLabel,
  "data-testid": testId,
  className,
}: AgentsTextareaProps) {
  const id = useId();
  return (
    <div className={className}>
      {label && <label htmlFor={id}>{label}</label>}
      <textarea
        id={id}
        data-testid={testId}
        value={value ?? ""}
        onChange={onChange}
        placeholder={placeholder}
        rows={rows}
        aria-label={ariaLabel ?? label}
      />
    </div>
  );
}

function FallbackSelect<T extends string = string>({ label, value, onChange, options, disabled, className }: AgentsSelectProps<T>) {
  const id = useId();
  return (
    <div className={className}>
      {label && <label htmlFor={id}>{label}</label>}
      <select id={id} value={value} disabled={disabled} aria-label={label} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function FallbackSwitch({
  checked,
  onCheckedChange,
  label,
  disabled,
  className,
  "aria-label": ariaLabel,
  "data-testid": testId,
}: AgentsSwitchProps) {
  const id = useId();
  return (
    <div className={className}>
      <button
        id={id}
        type="button"
        role="switch"
        data-testid={testId}
        aria-checked={checked}
        aria-label={ariaLabel ?? label}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
      >
        {checked ? "On" : "Off"}
      </button>
      {label && <label htmlFor={id}>{label}</label>}
    </div>
  );
}

function FallbackSegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  "aria-label": ariaLabel,
  className,
}: AgentsSegmentedControlProps<T>) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={className}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={opt.value === value}
          disabled={opt.disabled}
          onClick={() => onChange(opt.value)}
        >
          {opt.icon}
          {opt.label}
        </button>
      ))}
    </div>
  );
}

const FallbackTabsContext = createContext<{ value: string; onValueChange: (value: string) => void } | null>(null);

function FallbackTabs({ value, onValueChange, children, className }: AgentsTabsProps) {
  return (
    <FallbackTabsContext.Provider value={{ value, onValueChange }}>
      <div className={className}>{children}</div>
    </FallbackTabsContext.Provider>
  );
}

function FallbackTabList({ "aria-label": ariaLabel, children, className }: AgentsTabListProps) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={className}>
      {children}
    </div>
  );
}

function FallbackTab({ value, children, disabled, className }: AgentsTabProps) {
  const ctx = useContext(FallbackTabsContext);
  return (
    <button
      type="button"
      role="tab"
      aria-selected={ctx?.value === value}
      disabled={disabled}
      onClick={() => ctx?.onValueChange(value)}
      className={className}
    >
      {children}
    </button>
  );
}

function FallbackTabPanel({ value, children, className }: AgentsTabPanelProps) {
  const ctx = useContext(FallbackTabsContext);
  if (ctx && ctx.value !== value) return null;
  return (
    <div role="tabpanel" className={className}>
      {children}
    </div>
  );
}

function FallbackDialog({ open, onOpenChange, title, description, footer, "data-testid": testId, children }: AgentsDialogProps) {
  if (!open) return null;
  return (
    <div role="dialog" aria-modal="true" data-testid={testId}>
      <div>
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
          <button type="button" aria-label="Close" onClick={() => onOpenChange(false)}>
            ×
          </button>
        </div>
        <div>{children}</div>
        {footer && <div>{footer}</div>}
      </div>
    </div>
  );
}

function FallbackDrawer({ open, onOpenChange, title, subtitle, footer, children }: AgentsDrawerProps) {
  if (!open) return null;
  return (
    <aside role="dialog" aria-modal="true">
      <div>
        <div>
          <h2>{title}</h2>
          {subtitle && <div>{subtitle}</div>}
          <button type="button" aria-label="Close" onClick={() => onOpenChange(false)}>
            ×
          </button>
        </div>
        <div>{children}</div>
        {footer && <div>{footer}</div>}
      </div>
    </aside>
  );
}

function FallbackPopover({ className, triggerClassName, trigger, children }: AgentsPopoverProps) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  return (
    <div className={triggerClassName}>
      {trigger({ toggle: () => setOpen((o) => !o), "aria-expanded": open, "aria-controls": contentId })}
      {open && (
        <div id={contentId} className={className}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

function FallbackDropdownMenu({ "aria-label": ariaLabel, items, trigger }: AgentsDropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  return (
    <div>
      {trigger({ toggle: () => setOpen((o) => !o), "aria-expanded": open, "aria-controls": contentId })}
      {open && (
        <div id={contentId} role="menu" aria-label={ariaLabel}>
          {items.map((item) =>
            item.kind === "label" ? (
              <div key={item.id}>{item.label}</div>
            ) : (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  item.onSelect();
                  setOpen(false);
                }}
              >
                {item.icon}
                {item.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

function FallbackEmptyState({ icon, title, description, action, className }: AgentsEmptyStateProps) {
  return (
    <div className={className}>
      {icon}
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

function FallbackTooltip({ content, children }: AgentsTooltipProps) {
  const title = typeof content === "string" ? content : undefined;
  return <span title={title}>{children}</span>;
}

function FallbackProgressBar({ value, className }: AgentsProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return <progress max={100} value={clamped} className={className} />;
}

function FallbackCircularProgressRing({ done, total, size = 16 }: AgentsCircularProgressRingProps) {
  const pct = total > 0 ? Math.min(1, Math.max(0, done / total)) : 0.25;
  const r = 6;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r={r} fill="none" stroke="currentColor" strokeOpacity={0.2} strokeWidth={2} />
      <circle
        cx="8"
        cy="8"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeDasharray={c}
        strokeDashoffset={c * (1 - pct)}
        transform="rotate(-90 8 8)"
      />
    </svg>
  );
}

function FallbackMarkdown({ source, className }: AgentsMarkdownProps) {
  return <div className={className}>{source}</div>;
}

function FallbackWarmPage({ testId, className, children }: AgentsWarmPageProps) {
  return (
    <div data-testid={testId} className={className}>
      {children}
    </div>
  );
}

function FallbackWarmPageHeader({ title, subtitle, actions }: AgentsWarmPageHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-3 px-5 py-3">
      <div className="flex items-baseline gap-2">
        <h1 className="text-header font-semibold">{title}</h1>
        {subtitle && <span className="wk-xs wk-mt">{subtitle}</span>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}

function FallbackWarmButton({ icon, style, onClick, "data-testid": testId, className, children }: AgentsWarmButtonProps) {
  return (
    <button type="button" data-testid={testId} style={style} onClick={onClick} className={className}>
      {icon}
      {children}
    </button>
  );
}

function FallbackWarmLabel({ className, children }: AgentsWarmLabelProps) {
  return <div className={className}>{children}</div>;
}

function FallbackWarmSettingRow({ lead, title, detail, control }: AgentsWarmSettingRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
      <div className="flex min-w-0 items-center gap-2">
        {lead}
        <div className="min-w-0">
          <div className="text-list font-medium">{title}</div>
          {detail && <div className="wk-xs wk-mt">{detail}</div>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">{control}</div>
    </div>
  );
}

function FallbackWarmSelect<T extends string = string>({ label, value, disabled, onChange, options }: AgentsWarmSelectProps<T>) {
  return (
    <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((opt) => (
        <option key={opt.value} value={opt.value} disabled={opt.disabled}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

function FallbackWarmSwitch({ checked, disabled, onChange, label, testId }: AgentsWarmSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      data-testid={testId}
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      {checked ? "On" : "Off"}
    </button>
  );
}

function FallbackWarmDot({ tone = "ok" }: AgentsWarmDotProps) {
  return <span aria-hidden="true" className={cn("wk-dot", tone)} />;
}

function FallbackRoomIconBadge({ icon, roomName }: AgentsRoomIconBadgeProps) {
  return <span aria-hidden="true">{typeof icon === "string" && icon ? icon : roomName.charAt(0).toUpperCase()}</span>;
}

/** Minimal framework-only fallback UI kit used when a host shell omits custom design-system primitives. */
export const DEFAULT_AGENTS_DESKTOP_UI_KIT: AgentsDesktopUiKit = {
  Badge: FallbackBadge,
  Button: FallbackButton,
  IconButton: FallbackIconButton,
  Icon: FallbackIcon,
  Input: FallbackInput,
  Textarea: FallbackTextarea,
  Select: FallbackSelect,
  Switch: FallbackSwitch,
  SegmentedControl: FallbackSegmentedControl,
  Tabs: FallbackTabs,
  TabList: FallbackTabList,
  Tab: FallbackTab,
  TabPanel: FallbackTabPanel,
  Dialog: FallbackDialog,
  Drawer: FallbackDrawer,
  Popover: FallbackPopover,
  DropdownMenu: FallbackDropdownMenu,
  EmptyState: FallbackEmptyState,
  Tooltip: FallbackTooltip,
  ProgressBar: FallbackProgressBar,
  CircularProgressRing: FallbackCircularProgressRing,
  Markdown: FallbackMarkdown,
  WarmPage: FallbackWarmPage,
  WarmPageHeader: FallbackWarmPageHeader,
  WarmButton: FallbackWarmButton,
  WarmLabel: FallbackWarmLabel,
  WarmSettingRow: FallbackWarmSettingRow,
  WarmSelect: FallbackWarmSelect,
  WarmSwitch: FallbackWarmSwitch,
  WarmDot: FallbackWarmDot,
  RoomIconBadge: FallbackRoomIconBadge,
};

interface AgentsDesktopContextValue {
  readonly host: AgentsDesktopHost;
  readonly ui: AgentsDesktopUiKit;
}

const AgentsDesktopContext = createContext<AgentsDesktopContextValue>({
  host: {},
  ui: DEFAULT_AGENTS_DESKTOP_UI_KIT,
});

export interface AgentsDesktopProviderProps {
  readonly host?: AgentsDesktopHost;
  readonly ui?: Partial<AgentsDesktopUiKit>;
  readonly children: ReactNode;
}

/** Provides host capabilities and design-system primitives to all nested Agents desktop views. */
export function AgentsDesktopProvider({ host, ui, children }: AgentsDesktopProviderProps) {
  const mergedUi: AgentsDesktopUiKit = ui ? { ...DEFAULT_AGENTS_DESKTOP_UI_KIT, ...ui } : DEFAULT_AGENTS_DESKTOP_UI_KIT;
  return <AgentsDesktopContext.Provider value={{ host: host ?? {}, ui: mergedUi }}>{children}</AgentsDesktopContext.Provider>;
}

/** Resolves the effective {@link AgentsDesktopHost}, preferring an explicit prop override over context. */
export function useAgentsDesktopHost(override?: AgentsDesktopHost): AgentsDesktopHost {
  const ctx = useContext(AgentsDesktopContext);
  return override ? { ...ctx.host, ...override } : ctx.host;
}

/** Resolves the effective {@link AgentsDesktopUiKit}, merging optional partial overrides over defaults. */
export function useAgentsDesktopUiKit(override?: Partial<AgentsDesktopUiKit>): AgentsDesktopUiKit {
  const ctx = useContext(AgentsDesktopContext);
  return override ? { ...ctx.ui, ...override } : ctx.ui;
}
