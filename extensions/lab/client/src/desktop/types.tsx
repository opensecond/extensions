import { createContext, useContext, useId, type ChangeEvent, type ComponentType, type ReactNode } from "react";
import type { LabApiClient } from "../api.js";
import type { LabBadgeTone } from "../model.js";

/** Icon names required by Lab desktop views. */
export type LabIconName = "activity" | "chevron-up" | "chevron-down" | "rotate-ccw" | "arrow-right" | "search" | "refresh";

/** Toast notification payload dispatched via [`LabDesktopHost.toast`]. */
export interface LabToastInput {
  readonly title: string;
  readonly description?: string;
  readonly tone?: "info" | "success" | "warn" | "danger";
  readonly durationMs?: number;
}

/** Host capabilities injected by the desktop shell into Lab desktop views. */
export interface LabDesktopHost {
  readonly api?: LabApiClient | null;
  readonly preview?: boolean;
  readonly developerMode?: boolean;
  readonly navigate?: (routeId: string, params?: Readonly<Record<string, unknown>>) => void;
  readonly toast?: (toast: LabToastInput) => void;
}

export interface LabBadgeProps {
  readonly tone?: LabBadgeTone;
  readonly variant?: "soft" | "solid" | "outline";
  readonly className?: string;
  readonly children?: ReactNode;
}

export interface LabButtonProps {
  readonly variant?: "primary" | "yes" | "secondary" | "outline" | "ghost" | "danger" | "danger-outline" | "subtle" | "link";
  readonly size?: "sm" | "md" | "lg";
  readonly disabled?: boolean;
  readonly iconLeft?: ReactNode;
  readonly onClick?: () => void;
  readonly className?: string;
  readonly children?: ReactNode;
}

export interface LabEmptyStateProps {
  readonly icon?: ReactNode;
  readonly title: string;
  readonly description?: string;
  readonly action?: ReactNode;
  readonly className?: string;
}

export interface LabIconProps {
  readonly name: LabIconName;
  readonly className?: string;
  readonly "aria-hidden"?: boolean | "true" | "false";
}

export interface LabInputProps {
  readonly leading?: ReactNode;
  readonly value?: string;
  readonly onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  readonly onClear?: () => void;
  readonly placeholder?: string;
  readonly "aria-label"?: string;
  readonly className?: string;
}

export interface LabSegmentedOption<T extends string = string> {
  readonly value: T;
  readonly label: ReactNode;
  readonly icon?: ReactNode;
  readonly disabled?: boolean;
}

export interface LabSegmentedControlProps<T extends string = string> {
  readonly options: readonly LabSegmentedOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly size?: "sm" | "md";
  readonly fullWidth?: boolean;
  readonly "aria-label"?: string;
  readonly className?: string;
}

export interface LabSwitchProps {
  readonly checked: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
  readonly label?: string;
  readonly disabled?: boolean;
  readonly className?: string;
  readonly "aria-label"?: string;
}

export interface LabTabsProps {
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly children: ReactNode;
  readonly className?: string;
}

export interface LabTabListProps {
  readonly "aria-label"?: string;
  readonly children: ReactNode;
  readonly className?: string;
}

export interface LabTabProps {
  readonly value: string;
  readonly children: ReactNode;
  readonly disabled?: boolean;
  readonly className?: string;
}

export interface LabTabPanelProps {
  readonly value: string;
  readonly children: ReactNode;
  readonly className?: string;
}

/** UI primitive kit injected by a Desktop host shell (compatible with the Desktop design system). */
export interface LabDesktopUiKit {
  readonly Badge: ComponentType<LabBadgeProps>;
  readonly Button: ComponentType<LabButtonProps>;
  readonly EmptyState: ComponentType<LabEmptyStateProps>;
  readonly Icon: ComponentType<LabIconProps>;
  readonly Input: ComponentType<LabInputProps>;
  readonly SegmentedControl: <T extends string>(props: LabSegmentedControlProps<T>) => ReactNode;
  readonly Switch: ComponentType<LabSwitchProps>;
  readonly Tabs: ComponentType<LabTabsProps>;
  readonly TabList: ComponentType<LabTabListProps>;
  readonly Tab: ComponentType<LabTabProps>;
  readonly TabPanel: ComponentType<LabTabPanelProps>;
}

function FallbackBadge({ tone = "neutral", variant = "soft", className, children }: LabBadgeProps) {
  return (
    <span data-tone={tone} data-variant={variant} className={className}>
      {children}
    </span>
  );
}

function FallbackButton({ disabled, iconLeft, onClick, className, children }: LabButtonProps) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={className}>
      {iconLeft}
      {children}
    </button>
  );
}

function FallbackEmptyState({ icon, title, description, action, className }: LabEmptyStateProps) {
  return (
    <div className={className}>
      {icon}
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

function FallbackIcon({ name, className, "aria-hidden": ariaHidden = true }: LabIconProps) {
  const path = (() => {
    switch (name) {
      case "activity":
        return <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />;
      case "chevron-up":
        return <polyline points="18 15 12 9 6 15" />;
      case "chevron-down":
        return <polyline points="6 9 12 15 18 9" />;
      case "rotate-ccw":
        return (
          <>
            <polyline points="1 4 1 10 7 10" />
            <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
          </>
        );
      case "arrow-right":
        return (
          <>
            <line x1="5" y1="12" x2="19" y2="12" />
            <polyline points="12 5 19 12 12 19" />
          </>
        );
      case "search":
        return (
          <>
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </>
        );
      case "refresh":
        return (
          <>
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
          </>
        );
    }
  })();
  return (
    <svg
      aria-hidden={ariaHidden}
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
      {path}
    </svg>
  );
}

function FallbackInput({ leading, value, onChange, onClear, placeholder, "aria-label": ariaLabel, className }: LabInputProps) {
  return (
    <div className={className}>
      {leading}
      <input value={value ?? ""} onChange={onChange} placeholder={placeholder} aria-label={ariaLabel} />
      {onClear && value && (
        <button type="button" aria-label="Clear input" onClick={onClear}>
          ×
        </button>
      )}
    </div>
  );
}

function FallbackSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  "aria-label": ariaLabel,
  className,
}: LabSegmentedControlProps<T>) {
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

function FallbackSwitch({ checked, onCheckedChange, label, disabled, className, "aria-label": ariaLabel }: LabSwitchProps) {
  const id = useId();
  return (
    <div className={className}>
      <button
        id={id}
        type="button"
        role="switch"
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

const FallbackTabsContext = createContext<{ value: string; onValueChange: (value: string) => void } | null>(null);

function FallbackTabs({ value, onValueChange, children, className }: LabTabsProps) {
  return (
    <FallbackTabsContext.Provider value={{ value, onValueChange }}>
      <div className={className}>{children}</div>
    </FallbackTabsContext.Provider>
  );
}

function FallbackTabList({ "aria-label": ariaLabel, children, className }: LabTabListProps) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={className}>
      {children}
    </div>
  );
}

function FallbackTab({ value, children, disabled, className }: LabTabProps) {
  const ctx = useContext(FallbackTabsContext);
  const selected = ctx?.value === value;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      disabled={disabled}
      onClick={() => ctx?.onValueChange(value)}
      className={className}
    >
      {children}
    </button>
  );
}

function FallbackTabPanel({ value, children, className }: LabTabPanelProps) {
  const ctx = useContext(FallbackTabsContext);
  if (ctx && ctx.value !== value) return null;
  return (
    <div role="tabpanel" className={className}>
      {children}
    </div>
  );
}

/** Minimal framework-only fallback UI kit used when a host shell omits custom design-system primitives. */
export const DEFAULT_LAB_DESKTOP_UI_KIT: LabDesktopUiKit = {
  Badge: FallbackBadge,
  Button: FallbackButton,
  EmptyState: FallbackEmptyState,
  Icon: FallbackIcon,
  Input: FallbackInput,
  SegmentedControl: FallbackSegmentedControl,
  Switch: FallbackSwitch,
  Tabs: FallbackTabs,
  TabList: FallbackTabList,
  Tab: FallbackTab,
  TabPanel: FallbackTabPanel,
};
