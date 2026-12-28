import type { ComponentType, ReactNode } from "react";
export type OpsMobileStyle = Record<string, unknown> | readonly (Record<string, unknown> | false | null | undefined)[];
export interface OpsMobileTheme {
    readonly scheme: "light" | "dark";
    readonly colors: {
        readonly background: string;
        readonly surface: string;
        readonly surfaceRaised: string;
        readonly border: string;
        readonly text: string;
        readonly textSecondary: string;
        readonly textTertiary: string;
        readonly accent: string;
        readonly done: string;
        readonly needsYou: string;
        readonly danger: string;
    };
    readonly spacing: {
        readonly xs: number;
        readonly sm: number;
        readonly md: number;
        readonly lg: number;
    };
    readonly radius: {
        readonly md: number;
        readonly lg: number;
        readonly pill?: number;
    };
}
export interface OpsMobileUiKit {
    readonly theme: OpsMobileTheme;
    readonly hairlineWidth?: number;
    readonly announce?: (text: string) => void;
    readonly View: ComponentType<{
        readonly testID?: string;
        readonly accessibilityLiveRegion?: "none" | "polite" | "assertive";
        readonly style?: OpsMobileStyle;
        readonly children?: ReactNode;
    }>;
    readonly ScrollView: ComponentType<{
        readonly keyboardShouldPersistTaps?: "always" | "never" | "handled";
        readonly contentContainerStyle?: Record<string, unknown>;
        readonly children?: ReactNode;
    }>;
    readonly Pressable: ComponentType<{
        readonly testID?: string;
        readonly hitSlop?: {
            readonly top: number;
            readonly bottom: number;
            readonly left: number;
            readonly right: number;
        };
        readonly disabled?: boolean;
        readonly accessibilityRole?: "button" | "text";
        readonly accessibilityLabel?: string;
        readonly accessibilityState?: {
            readonly expanded?: boolean;
        };
        readonly onPress?: () => void;
        readonly style?: OpsMobileStyle;
        readonly children?: ReactNode;
    }>;
    readonly Switch: ComponentType<{
        readonly testID?: string;
        readonly accessibilityLabel?: string;
        readonly accessibilityState?: {
            readonly checked?: boolean;
        };
        readonly value: boolean;
        readonly onValueChange: (next: boolean) => void;
    }>;
    readonly TextInput: ComponentType<{
        readonly testID?: string;
        readonly accessibilityLabel?: string;
        readonly value: string;
        readonly multiline?: boolean;
        readonly placeholder?: string;
        readonly placeholderTextColor?: string;
        readonly onChangeText: (next: string) => void;
        readonly style?: OpsMobileStyle;
    }>;
    readonly ActivityIndicator: ComponentType<{
        readonly size?: "small" | "large";
        readonly color?: string;
        readonly style?: OpsMobileStyle;
    }>;
    readonly Text: ComponentType<{
        readonly testID?: string;
        readonly variant?: "footnote" | "caption";
        readonly tone?: "primary" | "secondary" | "tertiary" | "danger";
        readonly weight?: "400" | "500" | "600" | "700";
        readonly numberOfLines?: number;
        readonly accessibilityLiveRegion?: "none" | "polite" | "assertive";
        readonly style?: OpsMobileStyle;
        readonly children?: ReactNode;
    }>;
    readonly Button: ComponentType<{
        readonly testID?: string;
        readonly label: string;
        readonly variant?: "primary" | "secondary" | "plain" | "destructive";
        readonly block?: boolean;
        readonly loading?: boolean;
        readonly disabled?: boolean;
        readonly onPress: () => void;
    }>;
    readonly Icon: ComponentType<{
        readonly name: string;
        readonly size: number;
        readonly color: string;
    }>;
    readonly Sheet: ComponentType<{
        readonly visible: boolean;
        readonly title: string;
        readonly onClose: () => void;
        readonly left?: {
            readonly label: string;
            readonly onPress: () => void;
            readonly disabled?: boolean;
        };
        readonly footer?: ReactNode;
        readonly children?: ReactNode;
    }>;
}
