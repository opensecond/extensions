import { type CSSProperties, type ReactNode } from "react";
import type { GoalHealth } from "@opensecond/api-types";
import { type TasksDesktopIconName } from "./icons.js";
/** Default hold duration (ms) for [`HoldToConfirmButton`]. */
export declare const HOLD_DURATION_MS = 900;
/** Default undo window duration (ms) for [`UndoStrip`]. */
export declare const UNDO_WINDOW_MS = 6000;
export type DesktopButtonVariant = "primary" | "secondary" | "ghost" | "sun" | "danger" | "link";
export type DesktopTone = "neutral" | "accent" | "success" | "warn" | "danger" | "info";
export interface DesktopButtonProps {
    readonly children: ReactNode;
    readonly variant?: DesktopButtonVariant;
    readonly size?: "sm" | "md";
    readonly icon?: TasksDesktopIconName;
    readonly disabled?: boolean;
    readonly active?: boolean;
    readonly type?: "button" | "submit";
    readonly testId?: string;
    readonly ariaLabel?: string;
    readonly style?: CSSProperties;
    readonly onClick?: () => void;
}
export declare function DesktopButton({ children, variant, size, icon, disabled, active, type, testId, ariaLabel, style, onClick, }: DesktopButtonProps): import("react").JSX.Element;
export declare function DesktopBadge({ children, tone, dot, testId, style, }: {
    readonly children: ReactNode;
    readonly tone?: DesktopTone;
    readonly dot?: boolean;
    readonly testId?: string;
    readonly style?: CSSProperties;
}): import("react").JSX.Element;
export declare function DesktopCard({ children, testId, style, }: {
    readonly children: ReactNode;
    readonly testId?: string;
    readonly style?: CSSProperties;
}): import("react").JSX.Element;
export declare function DesktopSegmentedControl<T extends string>({ value, options, onChange, ariaLabel, testId, }: {
    readonly value: T;
    readonly options: readonly {
        readonly value: T;
        readonly label: string;
    }[];
    readonly onChange: (next: T) => void;
    readonly ariaLabel?: string;
    readonly testId?: string;
}): import("react").JSX.Element;
export declare function DesktopModal({ open, title, description, onClose, footer, testId, maxWidth, children, }: {
    readonly open: boolean;
    readonly title: ReactNode;
    readonly description?: string;
    readonly onClose: () => void;
    readonly footer?: ReactNode;
    readonly testId?: string;
    readonly maxWidth?: number;
    readonly children: ReactNode;
}): import("react").JSX.Element | null;
export declare function DesktopEmptyState({ icon, title, description, action, testId, }: {
    readonly icon?: TasksDesktopIconName;
    readonly title: string;
    readonly description?: string;
    readonly action?: ReactNode;
    readonly testId?: string;
}): import("react").JSX.Element;
export declare function DesktopProgressBar({ value, tone, height, }: {
    readonly value: number;
    readonly tone?: DesktopTone;
    readonly height?: number;
}): import("react").JSX.Element;
export declare function DesktopPageHeader({ title, subtitle, icon, left, right, }: {
    readonly title: string;
    readonly subtitle?: string;
    readonly icon?: TasksDesktopIconName;
    readonly left?: ReactNode;
    readonly right?: ReactNode;
}): import("react").JSX.Element;
export interface ProgressRingProps {
    readonly value: number;
    readonly max: number;
    readonly size?: number;
    readonly strokeWidth?: number;
    readonly color?: string;
    readonly health?: GoalHealth | null;
    readonly label?: string;
}
/** Crisp SVG circular progress ring. */
export declare function ProgressRing({ value, max, size, strokeWidth, color, health, label }: ProgressRingProps): import("react").JSX.Element;
export interface MomentumSparklineProps {
    readonly trend: readonly number[];
    readonly weekStarts?: readonly string[];
    readonly label?: string;
}
/** Compact 8-week bar sparkline for Goals Compass momentum. */
export declare function MomentumSparkline({ trend, weekStarts, label }: MomentumSparklineProps): import("react").JSX.Element;
export interface HoldToConfirmButtonProps {
    readonly label: string;
    readonly holdingLabel?: string;
    readonly durationMs?: number;
    readonly disabled?: boolean;
    readonly testId?: string;
    readonly onConfirm: () => void;
}
/** Press-and-hold confirmation control for high-stakes (`hard_confirm`) decisions and approvals. */
export declare function HoldToConfirmButton({ label, holdingLabel, durationMs, disabled, testId, onConfirm, }: HoldToConfirmButtonProps): import("react").JSX.Element;
export interface UndoStripProps {
    readonly message: string;
    readonly onUndo: () => void;
    readonly onDismiss: () => void;
    readonly durationMs?: number;
    readonly testId?: string;
}
/** Floating undo confirmation strip shown after reversible (`soft_confirm`) decisions. */
export declare function UndoStrip({ message, onUndo, onDismiss, durationMs, testId }: UndoStripProps): import("react").JSX.Element;
