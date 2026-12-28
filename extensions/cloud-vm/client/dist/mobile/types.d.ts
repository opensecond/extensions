import type { ComponentType, ReactNode } from "react";
import type { CloudVmStatusTone } from "../model.js";
export interface CloudVmMobileTheme {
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
export interface CloudVmMobileUiKit {
    readonly theme: CloudVmMobileTheme;
    readonly View: ComponentType<{
        readonly testID?: string;
        readonly style?: Record<string, unknown>;
        readonly children?: ReactNode;
    }>;
    readonly Text: ComponentType<{
        readonly testID?: string;
        readonly variant?: "headline" | "callout" | "footnote" | "caption";
        readonly tone?: "primary" | "secondary" | "tertiary" | "danger";
        readonly numberOfLines?: number;
        readonly children?: ReactNode;
    }>;
    readonly Card: ComponentType<{
        readonly testID?: string;
        readonly children?: ReactNode;
    }>;
    readonly Chip: ComponentType<{
        readonly testID?: string;
        readonly label: string;
        readonly tone?: CloudVmStatusTone;
        readonly icon?: string;
    }>;
    readonly Button: ComponentType<{
        readonly testID?: string;
        readonly label: string;
        readonly icon?: string;
        readonly variant?: "primary" | "secondary" | "plain";
        readonly disabled?: boolean;
        readonly block?: boolean;
        readonly onPress: () => void;
    }>;
    readonly Screen: ComponentType<{
        readonly scroll?: boolean;
        readonly children?: ReactNode;
    }>;
}
