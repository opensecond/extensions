import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useLayoutEffect, useState } from "react";
import { days, diaryListItemKey, flattenDiaryGroups, getDiaryListItemType, isRightToLeft, isUnsent, noteTime, olderServerText, refusal, refusedMark, spokenNote, dayTitle, emptyText, } from "../model.js";
/** Confirms note deletion via [`HostUiBridge.confirm`] before invoking `onRemoveNote`. */
export async function confirmDeleteNote(uid, ui, onRemoveNote) {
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
export function DiaryScreen({ uiKit, book, problem, older, loading, refreshing = false, emberName, navigation, ui, onRefresh, onRemoveNote, onDismissProblem, onSetHeaderOptions, connectionBanner, now, }) {
    const { colors, radius, spacing } = uiKit.theme;
    const { View, Pressable, Text, ScrollView, RefreshControl, Button, EmptyState, Face, Icon, Loading, ActionSheet, FlashList } = uiKit;
    const [menu, setMenu] = useState(null);
    const currentNow = now ?? new Date();
    const groups = days(book).map((d) => ({ key: d.day, title: dayTitle(d.day, currentNow), data: d.notes }));
    const flatItems = flattenDiaryGroups(groups);
    const hairline = uiKit.hairlineWidth ?? 1;
    useLayoutEffect(() => {
        if (!onSetHeaderOptions)
            return;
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
            headerRight: () => (_jsx(Pressable, { onPress: write, accessibilityRole: "button", accessibilityLabel: "New note", hitSlop: 8, children: _jsx(Icon, { name: "create-outline", size: 24, color: colors.text }) })),
        });
    }, [Icon, Pressable, colors.text, navigation, onSetHeaderOptions, uiKit.isNativeBarItems]);
    if (groups.length === 0 && loading) {
        return _jsx(Loading, { label: "Reading your diary\u2026" });
    }
    const handleConfirmDelete = (uid) => {
        confirmDeleteNote(uid, ui, onRemoveNote).catch(() => undefined);
    };
    const banner = (_jsxs(View, { style: { gap: spacing.xs }, children: [connectionBanner, problem !== null ? (_jsxs(Pressable, { testID: "diary-problem-banner", onPress: onDismissProblem, accessibilityRole: "button", accessibilityHint: "Hides this", style: {
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.sm,
                    padding: spacing.md,
                    borderRadius: radius.md,
                    backgroundColor: colors.surface,
                }, children: [_jsx(Icon, { name: "warning-outline", size: 18, color: colors.danger }), _jsx(Text, { variant: "footnote", tone: "danger", style: { flex: 1 }, accessibilityLiveRegion: "polite", children: problem }), _jsx(Icon, { name: "close", size: 16, color: colors.textTertiary })] })) : older ? (_jsx(Text, { variant: "footnote", tone: "secondary", style: { paddingHorizontal: spacing.xs }, children: olderServerText })) : null] }));
    const empty = (_jsx(EmptyState, { icon: "create-outline", title: "No notes yet", message: emptyText(emberName), action: _jsx(Button, { label: "New note", icon: "create-outline", onPress: () => navigation.openRoute("QuickNote") }) }));
    const renderItem = ({ item }) => {
        if (item.kind === "header") {
            return (_jsx(Text, { variant: "headline", weight: "600", accessibilityRole: "header", style: { paddingHorizontal: spacing.xs, paddingTop: spacing.lg, paddingBottom: spacing.sm }, children: item.title }));
        }
        if (item.kind === "entry") {
            return (_jsxs(View, { testID: `diary-entry-${item.note.uid}`, accessible: true, accessibilityLabel: `${emberName} on the day: ${item.note.text}`, style: {
                    gap: spacing.sm,
                    marginTop: item.first ? 0 : spacing.sm,
                    padding: spacing.md,
                    borderRadius: radius.lg,
                    backgroundColor: colors.accentSoft,
                }, children: [_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: spacing.sm }, children: [_jsx(Face, { size: 22, tint: uiKit.emberTint }), _jsx(Text, { variant: "callout", weight: "600", children: emberName }), _jsx(Text, { variant: "callout", tone: "secondary", children: "on the day" })] }), _jsx(Text, { variant: "callout", selectable: true, style: isRightToLeft(item.note.text) ? { writingDirection: "rtl", textAlign: "right" } : undefined, children: item.note.text })] }));
        }
        const noteUnsent = isUnsent(book, item.note.uid);
        const noteRefused = refusal(book, item.note.uid);
        const rtlStyle = isRightToLeft(item.note.text) ? { writingDirection: "rtl", textAlign: "right" } : undefined;
        return (_jsxs(View, { style: {
                backgroundColor: colors.surface,
                overflow: "hidden",
                borderTopLeftRadius: item.first ? radius.lg : 0,
                borderTopRightRadius: item.first ? radius.lg : 0,
                borderBottomLeftRadius: item.last ? radius.lg : 0,
                borderBottomRightRadius: item.last ? radius.lg : 0,
            }, children: [item.first ? null : _jsx(View, { style: { height: hairline, backgroundColor: colors.border, marginLeft: spacing.lg } }), _jsxs(Pressable, { testID: `diary-note-${item.note.uid}`, onPress: () => navigation.openRoute("QuickNote", { uid: item.note.uid }), onLongPress: () => setMenu(item.note), accessibilityRole: "button", accessibilityLabel: spokenNote(item.note, noteUnsent, noteRefused), accessibilityHint: "Opens it to edit; long press to delete it", accessibilityActions: [{ name: "delete", label: "Delete" }], onAccessibilityAction: (event) => {
                        if (event.nativeEvent.actionName === "delete")
                            handleConfirmDelete(item.note.uid);
                    }, style: ({ pressed }) => ({
                        flexDirection: "row",
                        alignItems: "flex-start",
                        gap: spacing.md,
                        paddingHorizontal: spacing.lg,
                        paddingVertical: spacing.md,
                        backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
                    }), children: [_jsx(Text, { variant: "footnote", tone: "secondary", style: { width: 64, fontVariant: ["tabular-nums"], paddingTop: 2 }, children: noteTime(item.note) }), _jsxs(View, { style: { flex: 1, gap: spacing.xs }, children: [_jsx(Text, { style: rtlStyle, children: item.note.text }), noteRefused ? (_jsx(Text, { variant: "footnote", tone: "danger", children: refusedMark(noteRefused) })) : null] }), noteUnsent ? _jsx(Icon, { name: "cloud-offline-outline", size: 16, color: colors.textSecondary }) : null, noteRefused ? _jsx(Icon, { name: "warning-outline", size: 16, color: colors.danger }) : null] })] }));
    };
    const refreshControl = _jsx(RefreshControl, { refreshing: refreshing, onRefresh: onRefresh, tintColor: colors.accent });
    const containerStyle = {
        padding: spacing.lg,
        paddingBottom: spacing.xxl,
        ...(flatItems.length === 0 ? { flexGrow: 1 } : {}),
    };
    return (_jsxs(_Fragment, { children: [FlashList ? (_jsx(FlashList, { data: flatItems, extraData: { book, emberName }, contentInsetAdjustmentBehavior: "automatic", contentContainerStyle: containerStyle, keyExtractor: diaryListItemKey, getItemType: getDiaryListItemType, refreshControl: refreshControl, ListHeaderComponent: banner, ListEmptyComponent: empty, renderItem: renderItem })) : (_jsxs(ScrollView, { contentInsetAdjustmentBehavior: "automatic", contentContainerStyle: containerStyle, refreshControl: refreshControl, children: [banner, flatItems.length === 0
                        ? empty
                        : flatItems.map((item, index) => _jsx(View, { children: renderItem({ item, index }) }, diaryListItemKey(item)))] })), _jsx(ActionSheet, { visible: menu !== null, title: menu ? `${noteTime(menu)} · ${menu.text}` : undefined, actions: menu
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
                    : [], onClose: () => setMenu(null) })] }));
}
export { diaryListItemKey, flattenDiaryGroups, getDiaryListItemType };
