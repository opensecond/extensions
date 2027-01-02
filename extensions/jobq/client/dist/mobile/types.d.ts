import type { ComponentType, ReactNode } from "react";
/** Minimal injected native UI kit primitives for `@opensecond/ext-jobq/mobile` (zero DOM or react-native direct imports). */
export interface JobqMobileUiKit {
    readonly ScrollView: ComponentType<{
        readonly children?: ReactNode;
        readonly contentContainerStyle?: Record<string, unknown>;
    }>;
    readonly View: ComponentType<{
        readonly children?: ReactNode;
        readonly style?: Record<string, unknown>;
    }>;
    readonly Text: ComponentType<{
        readonly children?: ReactNode;
        readonly variant?: "title" | "headline" | "body" | "caption" | "mono";
        readonly tone?: "primary" | "secondary" | "warn" | "error" | "ok";
    }>;
    readonly Card: ComponentType<{
        readonly children?: ReactNode;
        readonly testID?: string;
    }>;
    readonly Chip: ComponentType<{
        readonly label: string;
        readonly tone?: "default" | "ok" | "warn" | "error" | "muted";
        readonly onPress?: () => void;
        readonly testID?: string;
    }>;
    readonly Button: ComponentType<{
        readonly label: string;
        readonly variant?: "primary" | "secondary" | "danger";
        readonly disabled?: boolean;
        readonly onPress: () => void;
        readonly testID?: string;
    }>;
    readonly theme: {
        readonly spacing: {
            readonly xs: number;
            readonly sm: number;
            readonly md: number;
            readonly lg: number;
        };
    };
}
