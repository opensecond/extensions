import { useLayoutEffect, useState, type ComponentType, type ReactNode } from "react";
import type { Note } from "@opensecond/api-types";
import type { HostNavigation, HostUiBridge } from "@opensecond/client-kernel";
import {
  days,
  diaryListItemKey,
  flattenDiaryGroups,
  getDiaryListItemType,
  isRightToLeft,
  isUnsent,
  noteTime,
  olderServerText,
  refusal,
  refusedMark,
  spokenNote,
  dayTitle,
  emptyText,
  type DiaryBook,
  type DiaryGroup,
  type DiaryListItem,
} from "../model.js";

/** Native style object passed to host-supplied mobile UI primitives. */
export type DiaryNativeStyle =
  Readonly<Record<string, unknown>> | readonly (Readonly<Record<string, unknown>> | null | undefined | false)[];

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
  readonly renderItem: (info: { item: T; index: number }) => ReactNode;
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
    readonly accessibilityState?: { readonly disabled?: boolean };
    readonly accessibilityActions?: readonly { readonly name: string; readonly label: string }[];
    readonly onAccessibilityAction?: (event: { readonly nativeEvent: { readonly actionName: string } }) => void;
    readonly style?: DiaryNativeStyle | ((state: { readonly pressed: boolean }) => DiaryNativeStyle);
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
  readonly KeyboardAvoider: ComponentType<{ readonly children?: ReactNode }>;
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
  readonly Face: ComponentType<{ readonly size: number; readonly tint?: string }>;
  readonly Icon: ComponentType<{ readonly name: string; readonly size: number; readonly color: string }>;
  readonly Loading: ComponentType<{ readonly label: string }>;
  readonly SectionHeading: ComponentType<{ readonly children?: ReactNode }>;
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
export async function confirmDeleteNote(uid: string, ui: HostUiBridge, onRemoveNote: (uid: string) => void): Promise<boolean> {
  const confirmed = await ui.confirm({
    title: "Delete this note?",
    message: "It goes from your diary on every device.",
    cancelLabel: "Cancel",
    confirmLabel: "Delete",
    destructive: true,
  });
  if (confirmed) {
    onRemoveNote(uid);
  }
  return confirmed;
}

/**
 * Mobile Diary screen: one section per day, newest on top, owner notes grouped in rounded cards with unsent/refused
 * marks, assistant entry set apart with its avatar, RTL alignment, action sheet, delete confirmation, and optional
 * FlashList virtualization provided by the host.
 */
export function DiaryScreen({
  uiKit,
  book,
  problem,
  older,
  loading,
  refreshing = false,
  emberName,
  navigation,
  ui,
  onRefresh,
  onRemoveNote,
  onDismissProblem,
  onSetHeaderOptions,
  connectionBanner,
  now,
}: DiaryScreenProps) {
  const { colors, radius, spacing } = uiKit.theme;
  const { View, Pressable, Text, ScrollView, RefreshControl, Button, EmptyState, Face, Icon, Loading, ActionSheet, FlashList } = uiKit;
  const [menu, setMenu] = useState<Note | null>(null);

  const currentNow = now ?? new Date();
  const groups: DiaryGroup[] = days(book).map((d) => ({ key: d.day, title: dayTitle(d.day, currentNow), data: d.notes }));
  const flatItems = flattenDiaryGroups(groups);
  const hairline = uiKit.hairlineWidth ?? 1;

  useLayoutEffect(() => {
    if (!onSetHeaderOptions) return;
    const write = () => navigation.openRoute("QuickNote");
    if (uiKit.isNativeBarItems) {
      onSetHeaderOptions({
        actionId: "new-note",
        actionSymbol: "square.and.pencil",
        actionLabel: "New note",
        onAction: write,
      });
      return;
    }
    onSetHeaderOptions({
      headerRight: () => (
        <Pressable onPress={write} accessibilityRole="button" accessibilityLabel="New note" hitSlop={8}>
          <Icon name="create-outline" size={24} color={colors.text} />
        </Pressable>
      ),
    });
  }, [Icon, Pressable, colors.text, navigation, onSetHeaderOptions, uiKit.isNativeBarItems]);

  if (groups.length === 0 && loading) {
    return <Loading label="Reading your diary…" />;
  }

  const handleConfirmDelete = (uid: string) => {
    confirmDeleteNote(uid, ui, onRemoveNote).catch(() => undefined);
  };

  const banner = (
    <View style={{ gap: spacing.xs }}>
      {connectionBanner}
      {problem !== null ? (
        <Pressable
          testID="diary-problem-banner"
          onPress={onDismissProblem}
          accessibilityRole="button"
          accessibilityHint="Hides this"
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.sm,
            padding: spacing.md,
            borderRadius: radius.md,
            backgroundColor: colors.surface,
          }}
        >
          <Icon name="warning-outline" size={18} color={colors.danger} />
          <Text variant="footnote" tone="danger" style={{ flex: 1 }} accessibilityLiveRegion="polite">
            {problem}
          </Text>
          <Icon name="close" size={16} color={colors.textTertiary} />
        </Pressable>
      ) : older ? (
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: spacing.xs }}>
          {olderServerText}
        </Text>
      ) : null}
    </View>
  );

  const empty = (
    <EmptyState
      icon="create-outline"
      title="No notes yet"
      message={emptyText(emberName)}
      action={<Button label="New note" icon="create-outline" onPress={() => navigation.openRoute("QuickNote")} />}
    />
  );

  const renderItem = ({ item }: { item: DiaryListItem; index: number }): ReactNode => {
    if (item.kind === "header") {
      return (
        <Text
          variant="headline"
          weight="600"
          accessibilityRole="header"
          style={{ paddingHorizontal: spacing.xs, paddingTop: spacing.lg, paddingBottom: spacing.sm }}
        >
          {item.title}
        </Text>
      );
    }
    if (item.kind === "entry") {
      return (
        <View
          testID={`diary-entry-${item.note.uid}`}
          accessible
          accessibilityLabel={`${emberName} on the day: ${item.note.text}`}
          style={{
            gap: spacing.sm,
            marginTop: item.first ? 0 : spacing.sm,
            padding: spacing.md,
            borderRadius: radius.lg,
            backgroundColor: colors.accentSoft,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Face size={22} tint={uiKit.emberTint} />
            <Text variant="callout" weight="600">
              {emberName}
            </Text>
            <Text variant="callout" tone="secondary">
              on the day
            </Text>
          </View>
          <Text
            variant="callout"
            selectable
            style={isRightToLeft(item.note.text) ? { writingDirection: "rtl", textAlign: "right" } : undefined}
          >
            {item.note.text}
          </Text>
        </View>
      );
    }

    const noteUnsent = isUnsent(book, item.note.uid);
    const noteRefused = refusal(book, item.note.uid);
    const rtlStyle = isRightToLeft(item.note.text) ? { writingDirection: "rtl", textAlign: "right" } : undefined;

    return (
      <View
        style={{
          backgroundColor: colors.surface,
          overflow: "hidden",
          borderTopLeftRadius: item.first ? radius.lg : 0,
          borderTopRightRadius: item.first ? radius.lg : 0,
          borderBottomLeftRadius: item.last ? radius.lg : 0,
          borderBottomRightRadius: item.last ? radius.lg : 0,
        }}
      >
        {item.first ? null : <View style={{ height: hairline, backgroundColor: colors.border, marginLeft: spacing.lg }} />}
        <Pressable
          testID={`diary-note-${item.note.uid}`}
          onPress={() => navigation.openRoute("QuickNote", { uid: item.note.uid })}
          onLongPress={() => setMenu(item.note)}
          accessibilityRole="button"
          accessibilityLabel={spokenNote(item.note, noteUnsent, noteRefused)}
          accessibilityHint="Opens it to edit; long press to delete it"
          accessibilityActions={[{ name: "delete", label: "Delete" }]}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === "delete") handleConfirmDelete(item.note.uid);
          }}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "flex-start",
            gap: spacing.md,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
            backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
          })}
        >
          <Text variant="footnote" tone="secondary" style={{ width: 64, fontVariant: ["tabular-nums"], paddingTop: 2 }}>
            {noteTime(item.note)}
          </Text>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text style={rtlStyle}>{item.note.text}</Text>
            {noteRefused ? (
              <Text variant="footnote" tone="danger">
                {refusedMark(noteRefused)}
              </Text>
            ) : null}
          </View>
          {noteUnsent ? <Icon name="cloud-offline-outline" size={16} color={colors.textSecondary} /> : null}
          {noteRefused ? <Icon name="warning-outline" size={16} color={colors.danger} /> : null}
        </Pressable>
      </View>
    );
  };

  const refreshControl = <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />;
  const containerStyle = {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    ...(flatItems.length === 0 ? { flexGrow: 1 } : {}),
  };

  return (
    <>
      {FlashList ? (
        <FlashList
          data={flatItems}
          extraData={{ book, emberName }}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={containerStyle}
          keyExtractor={diaryListItemKey}
          getItemType={getDiaryListItemType}
          refreshControl={refreshControl}
          ListHeaderComponent={banner}
          ListEmptyComponent={empty}
          renderItem={renderItem}
        />
      ) : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={containerStyle} refreshControl={refreshControl}>
          {banner}
          {flatItems.length === 0
            ? empty
            : flatItems.map((item, index) => <View key={diaryListItemKey(item)}>{renderItem({ item, index })}</View>)}
        </ScrollView>
      )}
      <ActionSheet
        visible={menu !== null}
        title={menu ? `${noteTime(menu)} · ${menu.text}` : undefined}
        actions={
          menu
            ? [
                {
                  label: "Edit",
                  icon: "create-outline",
                  onPress: () => navigation.openRoute("QuickNote", { uid: menu.uid }),
                },
                {
                  label: "Delete",
                  icon: "trash-outline",
                  destructive: true,
                  onPress: () => handleConfirmDelete(menu.uid),
                },
              ]
            : []
        }
        onClose={() => setMenu(null)}
      />
    </>
  );
}

export { diaryListItemKey, flattenDiaryGroups, getDiaryListItemType, type DiaryGroup, type DiaryListItem };
