import { type ChangeEvent, type ComponentType, type ReactNode } from "react";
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
/** Minimal framework-only fallback UI kit used when a host shell omits custom design-system primitives. */
export declare const DEFAULT_LAB_DESKTOP_UI_KIT: LabDesktopUiKit;
