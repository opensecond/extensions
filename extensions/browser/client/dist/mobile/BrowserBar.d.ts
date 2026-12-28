import { type ComponentType, type ReactNode, type RefObject } from "react";
import type { BrowserInfo, BrowserInput } from "@opensecond/api-types";
/** Native style object or array accepted by host mobile primitives. */
export type BrowserNativeStyle = Readonly<Record<string, unknown>> | readonly (Readonly<Record<string, unknown>> | null | undefined | false)[];
/** Theme palette subset consumed by mobile Browser views. */
export interface BrowserMobileThemeColors {
    readonly background: string;
    readonly text: string;
    readonly textSecondary: string;
    readonly textTertiary: string;
    readonly surface: string;
    readonly surfaceRaised: string;
    readonly surfaceL2: string;
    readonly surfaceL3: string;
    readonly border: string;
    readonly borderDefault: string;
    readonly borderHeavy: string;
    readonly danger: string;
    readonly working: string;
    readonly sun?: string;
    readonly sunInk?: string;
    readonly sunFill?: string;
    readonly sunLine?: string;
    readonly glassShadow?: string;
    readonly okDot?: string;
    readonly work?: string;
}
/** Theme tokens injected by the mobile host into Browser views. */
export interface BrowserMobileTheme {
    readonly colors: BrowserMobileThemeColors;
    readonly spacing: {
        readonly xs: number;
        readonly sm: number;
        readonly md: number;
        readonly lg: number;
        readonly xl: number;
    };
    readonly radius: {
        readonly sm: number;
        readonly lg: number;
        readonly md?: number;
    };
    readonly scheme: "light" | "dark";
    readonly minTap?: number;
    readonly circleSize?: number;
    readonly calloutFontSize?: number;
}
/** Action entry displayed in a mobile action sheet. */
export interface BrowserSheetAction {
    readonly label: string;
    readonly icon?: string;
    readonly destructive?: boolean;
    readonly onPress: () => void;
}
/** Imperative handle exposed by the host WebView component. */
export interface WebViewHandle {
    injectJavaScript(script: string): void;
}
/** Minimal picked file descriptor returned by host media/document pickers. */
export interface BrowserPickedFile {
    readonly uri: string;
    readonly name?: string | null;
    readonly mimeType?: string | null;
}
/** Props passed to the host-supplied native WebView primitive. */
export interface BrowserWebViewProps {
    readonly source: {
        readonly uri: string;
    };
    readonly basicAuthCredential?: {
        readonly username: string;
        readonly password: string;
    };
    readonly injectedJavaScriptBeforeContentLoaded?: string;
    readonly incognito?: boolean;
    readonly cacheEnabled?: boolean;
    readonly scrollEnabled?: boolean;
    readonly setBuiltInZoomControls?: boolean;
    readonly overScrollMode?: string;
    readonly allowsBackForwardNavigationGestures?: boolean;
    readonly mediaPlaybackRequiresUserAction?: boolean;
    readonly allowsInlineMediaPlayback?: boolean;
    readonly setSupportMultipleWindows?: boolean;
    readonly accessibilityLabel?: string;
    readonly style?: BrowserNativeStyle;
    readonly onMessage?: (event: {
        readonly nativeEvent: {
            readonly data: string;
        };
    }) => void;
    readonly onError?: (event: {
        readonly nativeEvent: {
            readonly description?: string;
        };
    }) => void;
    readonly onHttpError?: (event: {
        readonly nativeEvent: {
            readonly statusCode?: number;
        };
    }) => void;
}
/** Host native primitives, theme, and platform capabilities injected into mobile Browser views. */
export interface BrowserMobileUiKit {
    readonly theme: BrowserMobileTheme;
    readonly platformOs?: string;
    readonly insets?: {
        readonly top: number;
        readonly bottom: number;
        readonly left: number;
        readonly right: number;
    };
    readonly absoluteFillStyle?: Readonly<Record<string, unknown>>;
    readonly clipboard?: {
        readonly getString: () => Promise<string>;
    };
    readonly filePicker?: {
        readonly pickPhoto: () => Promise<BrowserPickedFile | null>;
        readonly pickFile: () => Promise<BrowserPickedFile | null>;
    };
    readonly validateUploadUri?: (uri: string) => string | null;
    readonly formatUploadName?: (picked: BrowserPickedFile, nowMs: number) => string;
    readonly floatingTopInset?: (top: number, circle: number) => number;
    readonly castRoleFor?: (who: {
        readonly name: string;
        readonly lead: boolean;
    }) => string;
    readonly View: ComponentType<{
        readonly testID?: string;
        readonly pointerEvents?: string;
        readonly accessibilityLiveRegion?: string;
        readonly style?: BrowserNativeStyle;
        readonly children?: ReactNode;
    }>;
    readonly Pressable: ComponentType<{
        readonly testID?: string;
        readonly disabled?: boolean;
        readonly onPress?: () => void;
        readonly accessibilityRole?: string;
        readonly accessibilityLabel?: string;
        readonly accessibilityHint?: string;
        readonly accessibilityState?: {
            readonly disabled?: boolean;
        };
        readonly style?: BrowserNativeStyle | ((state: {
            readonly pressed: boolean;
        }) => BrowserNativeStyle);
        readonly children?: ReactNode;
    }>;
    readonly Text: ComponentType<{
        readonly testID?: string;
        readonly variant?: string;
        readonly tone?: string;
        readonly weight?: string;
        readonly align?: string;
        readonly numberOfLines?: number;
        readonly accessibilityLiveRegion?: string;
        readonly style?: BrowserNativeStyle;
        readonly children?: ReactNode;
    }>;
    readonly TextInput: ComponentType<{
        readonly value: string;
        readonly onChangeText: (text: string) => void;
        readonly autoFocus?: boolean;
        readonly selectTextOnFocus?: boolean;
        readonly autoCapitalize?: string;
        readonly autoCorrect?: boolean;
        readonly keyboardType?: string;
        readonly returnKeyType?: string;
        readonly submitBehavior?: string;
        readonly onSubmitEditing?: () => void;
        readonly placeholder?: string;
        readonly placeholderTextColor?: string;
        readonly accessibilityLabel?: string;
        readonly style?: BrowserNativeStyle;
    }>;
    readonly ActivityIndicator: ComponentType<{
        readonly color?: string;
    }>;
    readonly KeyboardStickyView: ComponentType<{
        readonly offset?: {
            readonly closed: number;
            readonly opened: number;
        };
        readonly children?: ReactNode;
    }>;
    readonly StatusBar: ComponentType<{
        readonly style: "light" | "dark";
    }>;
    readonly ActionSheet: ComponentType<{
        readonly visible: boolean;
        readonly title?: string;
        readonly actions: readonly BrowserSheetAction[];
        readonly onClose: () => void;
    }>;
    readonly Button: ComponentType<{
        readonly label: string;
        readonly icon?: string;
        readonly variant?: string;
        readonly loading?: boolean;
        readonly onPress: () => void;
    }>;
    readonly PillButton: ComponentType<{
        readonly testID?: string;
        readonly label: string;
        readonly variant?: string;
        readonly height?: number;
        readonly disabled?: boolean;
        readonly accessibilityLabel?: string;
        readonly onPress: () => void;
    }>;
    readonly FloatingTopBar: ComponentType<{
        readonly testID?: string;
        readonly left?: ReactNode;
        readonly center?: ReactNode;
    }>;
    readonly GlassCircle: ComponentType<{
        readonly icon: string;
        readonly label: string;
        readonly onPress: () => void;
    }>;
    readonly GlassPill: ComponentType<{
        readonly testID?: string;
        readonly style?: BrowserNativeStyle;
        readonly children?: ReactNode;
    }>;
    readonly Icon: ComponentType<{
        readonly name: string;
        readonly size?: number;
        readonly color?: string;
        readonly weight?: string;
    }>;
    readonly TeammateAvatar: ComponentType<{
        readonly role: string;
        readonly name: string;
        readonly size: number;
    }>;
    readonly TitleCapsule: ComponentType<{
        readonly title: string;
        readonly leading?: ReactNode;
        readonly accessibilityLabel?: string;
    }>;
    readonly WebView?: ComponentType<BrowserWebViewProps & {
        readonly ref?: RefObject<WebViewHandle | null>;
    }>;
}
/** Props for [`BrowserBar`]. */
export interface BrowserBarProps {
    readonly uiKit: BrowserMobileUiKit;
    readonly info: BrowserInfo;
    readonly mine: boolean;
    readonly act: (input: BrowserInput) => void;
    readonly onTakeOver: () => void;
    readonly typing: boolean;
    readonly onTyping: () => void;
    readonly onPaste: () => void;
    readonly onShortcuts: () => void;
    readonly primary?: boolean;
}
/** Address bar row sitting above the mobile live browser card. */
export declare function AddressRow({ uiKit, info, mine, act, }: {
    readonly uiKit: BrowserMobileUiKit;
    readonly info: BrowserInfo;
    readonly mine: boolean;
    readonly act: (input: BrowserInput) => void;
}): import("react").JSX.Element;
/** Bottom toolbar offering navigation, typing toggle, paste, shortcuts, tabs, and Take over / Give back. */
export declare function BrowserBar({ uiKit, info, mine, act, onTakeOver, typing, onTyping, onPaste, onShortcuts, primary, }: BrowserBarProps): import("react").JSX.Element;
