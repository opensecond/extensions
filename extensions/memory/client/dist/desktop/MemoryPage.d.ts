import { type ComponentType, type ReactNode } from "react";
import type { FactsPage, SettingsChange, TrialRule } from "@opensecond/api-types";
import { type MemoryTeammateRole } from "./memoryDemo.js";
/** Toast notification payload dispatched via [`MemoryPageHost.pushToast`]. */
export interface MemoryPageToastInput {
    readonly title: string;
    readonly description?: string;
    readonly tone?: "info" | "success" | "warn" | "danger";
}
/** Work header tabs shown on the Desktop Memory page. */
export type MemoryWorkTab = "goals" | "people" | "review" | "memory";
export interface MemoryWorkHeaderTabOption<T extends string = string> {
    readonly id: T;
    readonly label: ReactNode;
    readonly count?: number;
    readonly testId?: string;
}
export interface MemoryWorkHeaderProps<T extends string = string> {
    readonly title?: ReactNode;
    readonly tabs?: readonly MemoryWorkHeaderTabOption<T>[];
    readonly active?: T | null;
    readonly onTabChange?: (next: T) => void;
    readonly action?: ReactNode;
    readonly trailing?: ReactNode;
    readonly testId?: string;
    readonly className?: string;
}
export interface MemoryWarmPageProps {
    readonly children: ReactNode;
    readonly className?: string;
    readonly testId?: string;
    readonly look?: string;
}
export interface MemoryWarmButtonProps {
    readonly tone?: "default" | "sun" | "ink" | "quiet";
    readonly size?: "sm" | "md" | "lg";
    readonly icon?: ReactNode;
    readonly disabled?: boolean;
    readonly onClick?: () => void;
    readonly className?: string;
    readonly children?: ReactNode;
    readonly "data-testid"?: string;
}
export interface MemoryWarmTagProps {
    readonly tone?: "neutral" | "sun" | "ok";
    readonly dot?: boolean;
    readonly strong?: boolean;
    readonly testId?: string;
    readonly className?: string;
    readonly children?: ReactNode;
}
export interface MemoryWarmProgressProps {
    readonly value: number;
    readonly color?: string;
    readonly label: string;
    readonly thin?: boolean;
}
export interface MemoryCastTileProps {
    readonly role: MemoryTeammateRole;
    readonly size?: number;
    readonly radius?: number;
    readonly className?: string;
}
export interface MemoryInitialsTileProps {
    readonly name: string;
    readonly size?: number;
    readonly radius?: number;
    readonly className?: string;
}
export interface MemoryPageIconProps {
    readonly name: "search";
    readonly className?: string;
    readonly "aria-hidden"?: boolean | "true" | "false";
}
/** UI primitives injected by the Desktop host shell into [`MemoryPage`]. */
export interface MemoryPageUiKit {
    readonly WarmPage: ComponentType<MemoryWarmPageProps>;
    readonly WorkHeader: <T extends string = string>(props: MemoryWorkHeaderProps<T>) => ReactNode;
    readonly WarmButton: ComponentType<MemoryWarmButtonProps>;
    readonly WarmTag: ComponentType<MemoryWarmTagProps>;
    readonly WarmProgress: ComponentType<MemoryWarmProgressProps>;
    readonly CastTile: ComponentType<MemoryCastTileProps>;
    readonly InitialsTile: ComponentType<MemoryInitialsTileProps>;
    readonly Icon: ComponentType<MemoryPageIconProps>;
}
/** Host capabilities injected by the Desktop shell into [`MemoryPage`]. */
export interface MemoryPageHost {
    readonly ownerName?: string;
    readonly isPreview?: boolean;
    readonly demo?: boolean;
    readonly previewFacts?: FactsPage;
    readonly tasksEnabled?: boolean;
    readonly initialPage?: FactsPage;
    readonly loadFacts?: () => Promise<FactsPage | null>;
    readonly applySettings?: (patch: SettingsChange) => Promise<void>;
    readonly exportMemory?: (page: FactsPage) => Promise<void>;
    readonly openAboutYou?: () => void;
    readonly onSelectWorkTab?: (tab: MemoryWorkTab) => void;
    readonly pushToast?: (toast: MemoryPageToastInput) => void;
    readonly headerTrailing?: ReactNode;
    readonly now?: () => number;
}
/** Props accepted by the colocated Desktop [`MemoryPage`] component. */
export interface MemoryPageProps {
    readonly host?: MemoryPageHost;
    readonly uiKit?: Partial<MemoryPageUiKit>;
}
/** Minimal framework-only fallback UI kit used when a host shell omits custom design-system primitives. */
export declare const DEFAULT_MEMORY_PAGE_UI_KIT: MemoryPageUiKit;
/** Which day of its trial a habit is on, and how long the trial runs. */
export declare function trialDays(trial: Pick<TrialRule, "at" | "ends">, now?: number): {
    day: number;
    total: number;
};
/**
 * Work › Memory (W3.4): what OpenSecond heard and wants confirmed, what it always keeps in mind, the habits it is
 * trying out, and your data. Live mode maps the facts page; anything the server does not send stays hidden.
 */
export declare function MemoryPage({ host, uiKit }?: MemoryPageProps): import("react").JSX.Element;
