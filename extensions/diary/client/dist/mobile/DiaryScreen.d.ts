import { type ComponentType, type ReactNode } from "react";
import type { HostNavigation, HostUiBridge } from "@opensecond/client-kernel";
import { diaryListItemKey, flattenDiaryGroups, getDiaryListItemType, type DiaryBook, type DiaryGroup, type DiaryListItem } from "../model.js";
/** Native style object passed to host-supplied mobile UI primitives. */
export type DiaryNativeStyle = Readonly<Record<string, unknown>> | readonly (Readonly<Record<string, unknown>> | null | undefined | false)[];
/** Theme palette subset consumed by mobile Diary screens. */
export interface DiaryMobileThemeColors {
    readonly accent: string;
    readonly accentSoft: string;
    readonly background?: string;
    readonly border: string;
    readonly danger: string;
    readonly surface: string;
    readonly surfaceRaised: string;
    readonly text: string;
    readonly textSecondary: string;
    readonly textTertiary: string;
}
/** Theme tokens injected by the mobile host into Diary views. */
export interface DiaryMobileTheme {
    readonly colors: DiaryMobileThemeColors;
    readonly spacing: {
        readonly xs: number;
        readonly sm: number;
        readonly md: number;
        readonly lg: number;
        readonly xxl: number;
    };
    readonly radius: {
        readonly md: number;
        readonly lg: number;
    };
    readonly scheme?: "light" | "dark";
    readonly bodyFontSize?: number;
}
/** Action item displayed in a mobile action sheet. */
export interface DiarySheetAction {
    readonly label: string;
    readonly icon?: string;
    readonly destructive?: boolean;
    readonly onPress: () => void;
}
/** Header configuration pushed to the host mobile navigator. */
export interface DiaryScreenHeaderOptions {
    readonly title?: string;
    readonly actionId?: string;
    readonly actionSymbol?: string;
    readonly actionLabel?: string;
    readonly onAction?: () => void;
    readonly headerRight?: () => ReactNode;
}
/** Header configuration pushed by [`QuickNoteScreen`] to the host mobile navigator. */
export interface QuickNoteHeaderOptions {
    readonly title: string;
    readonly leftLabel: string;
    readonly onLeftPress: () => void;
    readonly rightLabel: "Save" | "Delete";
    readonly rightDisabled: boolean;
    readonly onRightPress: () => void;
    readonly headerLeft?: () => ReactNode;
    readonly headerRight?: () => ReactNode;
}
/** Host-provided virtualized list props matching FlashList's API. */
export interface DiaryFlashListProps<T> {
    readonly data: readonly T[];
    readonly extraData?: unknown;
    readonly contentInsetAdjustmentBehavior?: string;
    readonly contentContainerStyle?: DiaryNativeStyle;
    readonly keyExtractor: (item: T, index: number) => string;
    readonly getItemType?: (item: T, index: number) => string;
    readonly refreshControl?: ReactNode;
    readonly ListHeaderComponent?: ReactNode;
    readonly ListEmptyComponent?: ReactNode;
    readonly renderItem: (info: {
        item: T;
        index: number;
    }) => ReactNode;
}
/** Host native primitives and theme injected into mobile Diary screens. */
export interface DiaryMobileUiKit {
    readonly theme: DiaryMobileTheme;
    readonly hairlineWidth?: number;
    readonly isNativeBarItems?: boolean;
    readonly emberTint?: string;
    readonly onAppStateBackground?: (listener: () => void) => () => void;
    readonly View: ComponentType<{
        readonly testID?: string;
        readonly accessible?: boolean;
        readonly accessibilityLabel?: string;
        readonly style?: DiaryNativeStyle;
        readonly children?: ReactNode;
    }>;
    readonly Pressable: ComponentType<{
        readonly testID?: string;
        readonly disabled?: boolean;
        readonly hitSlop?: number;
        readonly onPress?: () => void;
        readonly onLongPress?: () => void;
        readonly accessibilityRole?: string;
        readonly accessibilityLabel?: string;
        readonly accessibilityHint?: string;
        readonly accessibilityState?: {
            readonly disabled?: boolean;
        };
        readonly accessibilityActions?: readonly {
            readonly name: string;
            readonly label: string;
        }[];
        readonly onAccessibilityAction?: (event: {
            readonly nativeEvent: {
                readonly actionName: string;
            };
        }) => void;
        readonly style?: DiaryNativeStyle | ((state: {
            readonly pressed: boolean;
        }) => DiaryNativeStyle);
        readonly children?: ReactNode;
    }>;
    readonly Text: ComponentType<{
        readonly testID?: string;
        readonly variant?: string;
        readonly tone?: string;
        readonly weight?: string;
        readonly numberOfLines?: number;
        readonly selectable?: boolean;
        readonly accessibilityRole?: string;
        readonly accessibilityLiveRegion?: string;
        readonly style?: DiaryNativeStyle;
        readonly children?: ReactNode;
    }>;
    readonly TextInput: ComponentType<{
        readonly testID?: string;
        readonly value: string;
        readonly onChangeText: (text: string) => void;
        readonly placeholder?: string;
        readonly placeholderTextColor?: string;
        readonly selectionColor?: string;
        readonly accessibilityLabel?: string;
        readonly multiline?: boolean;
        readonly autoFocus?: boolean;
        readonly scrollEnabled?: boolean;
        readonly textAlignVertical?: string;
        readonly style?: DiaryNativeStyle;
    }>;
    readonly ScrollView: ComponentType<{
        readonly keyboardShouldPersistTaps?: string;
        readonly contentInsetAdjustmentBehavior?: string;
        readonly contentContainerStyle?: DiaryNativeStyle;
        readonly refreshControl?: ReactNode;
        readonly children?: ReactNode;
    }>;
    readonly KeyboardAvoider: ComponentType<{
        readonly children?: ReactNode;
    }>;
    readonly RefreshControl: ComponentType<{
        readonly refreshing: boolean;
        readonly onRefresh: () => void;
        readonly tintColor?: string;
    }>;
    readonly Button: ComponentType<{
        readonly testID?: string;
        readonly label: string;
        readonly variant?: string;
        readonly icon?: string;
        readonly onPress: () => void;
    }>;
    readonly EmptyState: ComponentType<{
        readonly icon?: string;
        readonly title: string;
        readonly message: string;
        readonly action?: ReactNode;
    }>;
    readonly Face: ComponentType<{
        readonly size: number;
        readonly tint?: string;
    }>;
    readonly Icon: ComponentType<{
        readonly name: string;
        readonly size: number;
        readonly color: string;
    }>;
    readonly Loading: ComponentType<{
        readonly label: string;
    }>;
    readonly SectionHeading: ComponentType<{
        readonly children?: ReactNode;
    }>;
    readonly ActionSheet: ComponentType<{
        readonly visible: boolean;
        readonly title?: string;
        readonly actions: readonly DiarySheetAction[];
        readonly onClose: () => void;
    }>;
    readonly FlashList?: ComponentType<DiaryFlashListProps<DiaryListItem>>;
}
/** Props accepted by the colocated mobile [`DiaryScreen`] component. */
export interface DiaryScreenProps {
    readonly uiKit: DiaryMobileUiKit;
    readonly book: DiaryBook;
    readonly problem: string | null;
    readonly older: boolean;
    readonly loading: boolean;
    readonly refreshing?: boolean;
    readonly emberName: string;
    readonly navigation: HostNavigation;
    readonly ui: HostUiBridge;
    readonly onRefresh: () => void;
    readonly onRemoveNote: (uid: string) => void;
    readonly onDismissProblem: () => void;
    readonly onSetHeaderOptions?: (options: DiaryScreenHeaderOptions) => void;
    readonly connectionBanner?: ReactNode;
    readonly now?: Date;
}
/** Confirms note deletion via [`HostUiBridge.confirm`] before invoking `onRemoveNote`. */
export declare function confirmDeleteNote(uid: string, ui: HostUiBridge, onRemoveNote: (uid: string) => void): Promise<boolean>;
/**
 * Mobile Diary screen: one section per day, newest on top, owner notes grouped in rounded cards with unsent/refused
 * marks, assistant entry set apart with its avatar, RTL alignment, action sheet, delete confirmation, and optional
 * FlashList virtualization provided by the host.
 */
export declare function DiaryScreen({ uiKit, book, problem, older, loading, refreshing, emberName, navigation, ui, onRefresh, onRemoveNote, onDismissProblem, onSetHeaderOptions, connectionBanner, now, }: DiaryScreenProps): import("react").JSX.Element;
export { diaryListItemKey, flattenDiaryGroups, getDiaryListItemType, type DiaryGroup, type DiaryListItem };
