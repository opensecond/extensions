import { type ComponentType, type ReactNode } from "react";
import type { FactsPage, SettingsChange } from "@opensecond/api-types";
import { type LearningFoldStore } from "../aboutYou.js";
/** Native style object passed to host-supplied mobile UI primitives. */
export type MemoryNativeStyle = Readonly<Record<string, unknown>> | readonly (Readonly<Record<string, unknown>> | null | undefined | false)[];
/** Theme color palette subset consumed by mobile Memory screens. */
export interface MemoryMobileThemeColors {
    readonly accent: string;
    readonly border: string;
    readonly danger: string;
    readonly onPrimary: string;
    readonly primary: string;
    readonly surface: string;
    readonly surfaceRaised: string;
    readonly textSecondary: string;
    readonly textTertiary: string;
    readonly warning: string;
}
/** Theme tokens injected by the mobile host into Memory screens. */
export interface MemoryMobileTheme {
    readonly colors: MemoryMobileThemeColors;
    readonly radius: {
        readonly sm: number;
        readonly md: number;
        readonly lg: number;
        readonly pill: number;
    };
    readonly spacing: {
        readonly xs: number;
        readonly sm: number;
        readonly md: number;
        readonly lg: number;
    };
    readonly minTap?: number;
}
/** Host native primitives and theme injected into mobile Memory screens. */
export interface MemoryMobileUiKit {
    readonly theme: MemoryMobileTheme;
    readonly minTap?: number;
    readonly View: ComponentType<{
        readonly testID?: string;
        readonly style?: MemoryNativeStyle;
        readonly children?: ReactNode;
    }>;
    readonly Pressable: ComponentType<{
        readonly testID?: string;
        readonly onPress?: () => void;
        readonly accessibilityRole?: string;
        readonly accessibilityLabel?: string;
        readonly accessibilityHint?: string;
        readonly accessibilityState?: {
            readonly expanded?: boolean;
            readonly selected?: boolean;
            readonly disabled?: boolean;
        };
        readonly hitSlop?: number | {
            readonly top?: number;
            readonly bottom?: number;
            readonly left?: number;
            readonly right?: number;
        };
        readonly style?: MemoryNativeStyle | ((state: {
            readonly pressed: boolean;
        }) => MemoryNativeStyle);
        readonly children?: ReactNode;
    }>;
    readonly ScrollView: ComponentType<{
        readonly horizontal?: boolean;
        readonly showsHorizontalScrollIndicator?: boolean;
        readonly contentContainerStyle?: MemoryNativeStyle;
        readonly children?: ReactNode;
    }>;
    readonly Screen: ComponentType<{
        readonly scroll?: boolean;
        readonly refreshing?: boolean;
        readonly onRefresh?: () => void;
        readonly children?: ReactNode;
    }>;
    readonly Section: ComponentType<{
        readonly title: string;
        readonly count?: number;
        readonly footer?: string;
        readonly children?: ReactNode;
    }>;
    readonly Text: ComponentType<{
        readonly variant?: string;
        readonly tone?: string;
        readonly weight?: string;
        readonly selectable?: boolean;
        readonly style?: MemoryNativeStyle;
        readonly children?: ReactNode;
    }>;
    readonly TextField: ComponentType<{
        readonly value: string;
        readonly onChangeText: (text: string) => void;
        readonly placeholder?: string;
        readonly accessibilityLabel?: string;
        readonly autoCorrect?: boolean;
        readonly multiline?: boolean;
    }>;
    readonly Button: ComponentType<{
        readonly label: string;
        readonly onPress: () => void;
        readonly disabled?: boolean;
        readonly variant?: string;
        readonly icon?: string;
    }>;
    readonly Toggle: ComponentType<{
        readonly value: boolean;
        readonly onChange: (value: boolean) => void;
        readonly label: string;
    }>;
    readonly ListRow: ComponentType<{
        readonly title: string;
        readonly trailing?: ReactNode;
    }>;
    readonly Icon: ComponentType<{
        readonly name: string;
        readonly size?: number;
        readonly color?: string;
        readonly accessibilityLabel?: string;
    }>;
    readonly EmptyState: ComponentType<{
        readonly icon?: string;
        readonly title: string;
        readonly message: string;
        readonly action?: ReactNode;
    }>;
    readonly ErrorState: ComponentType<{
        readonly message: string;
        readonly onRetry: () => void;
    }>;
    readonly Loading: ComponentType<{
        readonly label?: string;
    }>;
}
/** Mutation state and trigger injected by the mobile host for fact and trial updates. */
export interface MemoryFactChangeState {
    readonly mutate: (change: SettingsChange, options?: {
        readonly onSuccess?: () => void;
    }) => void;
    readonly isPending?: boolean;
    readonly isError?: boolean;
    readonly error?: Error | null;
}
/** Confirmation prompt request passed to [`MemoryMobileHost.confirm`]. */
export interface MemoryConfirmRequest {
    readonly title: string;
    readonly message: string;
    readonly cancelLabel?: string;
    readonly confirmLabel: string;
    readonly destructive?: boolean;
}
/** Host capabilities injected by the mobile shell into [`AboutYouScreen`] and [`FactScreen`]. */
export interface MemoryMobileHost {
    readonly hasServer?: boolean;
    readonly data?: FactsPage;
    readonly isPending?: boolean;
    readonly isError?: boolean;
    readonly error?: Error | string | null;
    readonly refreshing?: boolean;
    readonly onRefresh?: () => void | Promise<void>;
    readonly change: MemoryFactChangeState;
    readonly inlineChange?: MemoryFactChangeState;
    readonly openFact?: (factId: string) => void;
    readonly goBack?: () => void;
    readonly setTitle?: (title: string) => void;
    readonly confirm: (request: MemoryConfirmRequest) => Promise<boolean> | boolean;
    readonly foldStore?: LearningFoldStore;
    readonly formatShortDate?: (isoInstant: string) => string | null;
}
/** Props accepted by the colocated mobile [`AboutYouScreen`] component. */
export interface AboutYouScreenProps {
    readonly uiKit: MemoryMobileUiKit;
    readonly host: MemoryMobileHost;
}
/**
 * What your assistant knows about you. Under the search, "Learning from you" folded into one line: the lessons from your
 * corrections, each to keep or drop before its days are up. Then "To confirm": what your assistant kept from someone else's
 * message, unused until you confirm it. Then the facts by category, with a chip per category to narrow them; a tap (or the
 * pencil) fixes a fact, the bin forgets it everywhere after asking once.
 */
export declare function AboutYouScreen({ uiKit, host }: AboutYouScreenProps): import("react").JSX.Element;
