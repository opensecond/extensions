import type { ComponentType, ReactNode } from "react";
import type { FocusConfigUpdate, FocusConfigView } from "@opensecond/api-types";
import type { HostNavigation, HostUiBridge } from "@opensecond/client-kernel/host";
import { type FocusChipTone } from "../model.js";
/** Navigation targets emitted by Focus Mobile views. */
export type FocusMobileNavigationTarget = {
    readonly kind: "account";
} | {
    readonly kind: "settingsGroup";
    readonly group: "privacy";
    readonly focus?: "builtin-ai";
} | {
    readonly kind: "focus";
};
/** Theme tokens injected by a React Native host into Focus Mobile views. */
export interface FocusMobileTheme {
    readonly colors: {
        readonly surfaceL2: string;
        readonly borderDefault: string;
        readonly accent: string;
    };
    readonly spacing: {
        readonly xs: number;
        readonly sm: number;
        readonly md: number;
        readonly lg: number;
    };
    readonly radius: {
        readonly lg: number;
    };
    readonly scheme?: "light" | "dark";
}
/** Narrow React-Native-compatible view style subset used by Focus Mobile views. */
export interface FocusMobileViewStyle {
    readonly gap?: number;
    readonly padding?: number;
    readonly borderRadius?: number;
    readonly borderWidth?: number;
    readonly borderColor?: string;
    readonly backgroundColor?: string;
    readonly alignSelf?: "flex-start";
    readonly opacity?: number;
}
/** Narrow React-Native-compatible text style subset used by Focus Mobile views. */
export interface FocusMobileTextStyle {
    readonly color?: string;
}
/** Host-provided native primitives and theme required by Focus Mobile views. */
export interface FocusMobileUiKit {
    readonly View: ComponentType<{
        readonly testID?: string;
        readonly accessibilityRole?: "summary";
        readonly style?: FocusMobileViewStyle;
        readonly children?: ReactNode;
    }>;
    readonly Text: ComponentType<{
        readonly variant?: "headline" | "footnote";
        readonly tone?: "secondary" | "warning";
        readonly style?: FocusMobileTextStyle;
        readonly children?: ReactNode;
    }>;
    readonly Pressable: ComponentType<{
        readonly accessibilityRole?: "link";
        readonly hitSlop?: number;
        readonly onPress?: () => void;
        readonly style?: FocusMobileViewStyle | ((state: {
            readonly pressed: boolean;
        }) => FocusMobileViewStyle);
        readonly children?: ReactNode;
    }>;
    readonly Screen: ComponentType<{
        readonly scroll?: boolean;
        readonly refreshing?: boolean;
        readonly onRefresh?: () => void;
        readonly children?: ReactNode;
    }>;
    readonly Section: ComponentType<{
        readonly title?: string;
        readonly footer?: string;
        readonly children?: ReactNode;
    }>;
    readonly ListRow: ComponentType<{
        readonly icon?: "layers-outline";
        readonly title: string;
        readonly subtitle?: string;
        readonly trailing?: ReactNode;
        readonly onPress?: () => void;
    }>;
    readonly Toggle: ComponentType<{
        readonly value: boolean;
        readonly onChange: (next: boolean) => void;
        readonly label: string;
        readonly disabled?: boolean;
    }>;
    readonly Button: ComponentType<{
        readonly label: string;
        readonly variant?: "primary" | "secondary";
        readonly loading?: boolean;
        readonly disabled?: boolean;
        readonly onPress: () => void;
    }>;
    readonly Chip: ComponentType<{
        readonly label: string;
        readonly tone?: FocusChipTone;
        readonly accessibilityLabel?: string;
    }>;
    readonly Loading: ComponentType<{
        readonly label?: string;
    }>;
    readonly ErrorState: ComponentType<{
        readonly message: string;
        readonly onRetry?: () => void;
    }>;
    readonly usePullRefresh: (refetch: () => Promise<unknown>) => {
        readonly refreshing: boolean;
        readonly onRefresh: () => void;
    };
    readonly theme: FocusMobileTheme;
}
/** Query state passed to [`FocusScreen`]. */
export interface FocusScreenConfigState {
    readonly data?: FocusConfigView;
    readonly isPending: boolean;
    readonly isError: boolean;
    readonly error?: {
        readonly message: string;
    } | null;
    readonly refetch: () => Promise<unknown>;
}
/** Save mutation state passed to [`FocusScreen`]. */
export interface FocusScreenSaveState {
    readonly isPending: boolean;
    readonly isError: boolean;
    readonly error?: {
        readonly message: string;
    } | null;
    readonly variables?: FocusConfigUpdate;
    readonly mutate: (update: FocusConfigUpdate) => void;
}
/** Props for the Mobile Focus settings screen. */
export interface FocusScreenProps {
    readonly ui: FocusMobileUiKit;
    readonly config: FocusScreenConfigState;
    readonly save: FocusScreenSaveState;
    readonly hasAccount: boolean;
    readonly onNavigate?: (target: FocusMobileNavigationTarget) => void;
    readonly navigation?: HostNavigation;
    readonly onHapticSelect?: () => void | Promise<void>;
    readonly hostUi?: HostUiBridge;
}
/** Dispatches a typed Focus Mobile navigation target through `onNavigate` or `HostNavigation`. */
export declare function navigateFocusMobile(target: FocusMobileNavigationTarget, onNavigate?: (next: FocusMobileNavigationTarget) => void, navigation?: HostNavigation): void;
/** Settings -> Connections -> Focus screen: explainer, toggle, reading notice, status chip, health line, and Privacy link. */
export declare function FocusScreen({ ui, config, save, hasAccount, onNavigate, navigation, onHapticSelect, hostUi }: FocusScreenProps): import("react").JSX.Element;
export default FocusScreen;
