import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MAX_NOTE_LEN, canSave, dayOf, editorTitle, isRightToLeft, noteLength, noteOf, noteTime, ownNotesOf, roomLeft, saveLabel, tooLong, } from "../model.js";
/**
 * Mobile Quick Note / Edit Note screen: preserves unsaved quick-note drafts across close/background, enforces note
 * length limits, confirms destructive deletion via `HostUiBridge.confirm`, and lists today's notes underneath.
 */
export function QuickNoteScreen({ uiKit, uid, book, navigation, ui, onSaveNote, onRemoveNote, onKeepDraft, onRefreshNotes, onSetHeaderOptions, now, }) {
    const { colors, spacing, bodyFontSize } = uiKit.theme;
    const { View, Pressable, Text, TextInput, ScrollView, KeyboardAvoider, Button, EmptyState, SectionHeading } = uiKit;
    const editing = uid === null ? null : (noteOf(book, uid) ?? null);
    const [text, setText] = useState(() => (uid === null ? book.draft : (editing?.text ?? "")));
    const kept = useRef({ text, saved: false });
    const keepDraftRef = useRef(onKeepDraft);
    keepDraftRef.current = onKeepDraft;
    useEffect(() => {
        onRefreshNotes?.();
    }, [onRefreshNotes]);
    const write = (next) => {
        kept.current.text = next;
        setText(next);
    };
    const over = noteLength(text) - MAX_NOTE_LEN;
    const ready = canSave(text, uid !== null);
    const label = saveLabel(text, uid !== null);
    useEffect(() => {
        if (uid !== null)
            return undefined;
        const keep = () => {
            if (!kept.current.saved) {
                keepDraftRef.current(kept.current.text);
            }
        };
        const unsubscribe = uiKit.onAppStateBackground?.(keep);
        return () => {
            unsubscribe?.();
            keep();
        };
    }, [uid, uiKit]);
    const goBack = () => {
        navigation.goBack?.();
    };
    const save = () => {
        if (kept.current.saved || !ready)
            return;
        const finish = () => {
            kept.current.saved = true;
            onSaveNote(text, uid);
            if (uid === null)
                keepDraftRef.current("");
            goBack();
        };
        if (label === "Delete") {
            ui.confirm({
                title: "Delete this note?",
                message: "It goes from your diary on every device.",
                cancelLabel: "Cancel",
                confirmLabel: "Delete",
                destructive: true,
            })
                .then((confirmed) => {
                if (confirmed)
                    finish();
            })
                .catch(() => undefined);
            return;
        }
        finish();
    };
    const savingRef = useRef(save);
    useEffect(() => {
        savingRef.current = save;
    });
    const currentNow = now ?? new Date();
    const title = editorTitle(editing?.day ?? null, currentNow);
    useLayoutEffect(() => {
        if (!onSetHeaderOptions)
            return;
        const onCancel = () => goBack();
        const onRight = () => savingRef.current();
        onSetHeaderOptions({
            title,
            leftLabel: "Cancel",
            onLeftPress: onCancel,
            rightLabel: label,
            rightDisabled: !ready,
            onRightPress: onRight,
            headerLeft: () => (_jsx(Pressable, { onPress: onCancel, accessibilityRole: "button", accessibilityLabel: "Cancel", hitSlop: 12, children: _jsx(Text, { style: { color: colors.accent }, children: "Cancel" }) })),
            headerRight: () => (_jsx(Pressable, { onPress: onRight, disabled: !ready, accessibilityRole: "button", accessibilityLabel: label, accessibilityState: { disabled: !ready }, hitSlop: 12, children: _jsx(Text, { weight: "600", style: { color: !ready ? colors.textTertiary : label === "Delete" ? colors.danger : colors.accent }, children: label }) })),
        });
    });
    if (uid !== null && editing === null) {
        return _jsx(EmptyState, { icon: "create-outline", title: "This note is gone", message: "It was deleted, here or on another device." });
    }
    const today = uid === null ? ownNotesOf(book, dayOf(currentNow)) : [];
    const room = over > 0 ? null : roomLeft(noteLength(text), MAX_NOTE_LEN);
    const handleDelete = () => {
        if (!editing)
            return;
        ui.confirm({
            title: "Delete this note?",
            message: "It goes from your diary on every device.",
            cancelLabel: "Cancel",
            confirmLabel: "Delete",
            destructive: true,
        })
            .then((confirmed) => {
            if (!confirmed)
                return;
            kept.current.saved = true;
            onRemoveNote(editing.uid);
            goBack();
        })
            .catch(() => undefined);
    };
    return (_jsx(KeyboardAvoider, { children: _jsxs(ScrollView, { keyboardShouldPersistTaps: "handled", contentInsetAdjustmentBehavior: "automatic", contentContainerStyle: { padding: spacing.lg, gap: spacing.md }, children: [_jsx(TextInput, { testID: "quick-note-input", value: text, onChangeText: write, placeholder: uid === null ? "What's on your mind?" : "Note", placeholderTextColor: colors.textTertiary, selectionColor: colors.accent, accessibilityLabel: uid === null ? "Quick note" : "Note", multiline: true, autoFocus: true, scrollEnabled: false, textAlignVertical: "top", style: [
                        {
                            minHeight: 140,
                            padding: 0,
                            color: colors.text,
                            ...(bodyFontSize !== undefined ? { fontSize: bodyFontSize } : {}),
                        },
                        isRightToLeft(text) ? { writingDirection: "rtl", textAlign: "right" } : null,
                    ] }), over > 0 ? (_jsx(Text, { variant: "footnote", tone: "danger", accessibilityLiveRegion: "polite", children: tooLong(over, MAX_NOTE_LEN) })) : room ? (_jsx(Text, { variant: "footnote", tone: "secondary", accessibilityLiveRegion: "polite", children: room })) : null, editing ? (_jsx(Button, { testID: "quick-note-delete-btn", label: "Delete note", variant: "destructive", icon: "trash-outline", onPress: handleDelete })) : null, today.length > 0 ? (_jsxs(View, { style: { gap: spacing.sm, paddingTop: spacing.md }, children: [_jsx(SectionHeading, { children: "Today" }), today.map((note) => (_jsxs(View, { style: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, paddingHorizontal: spacing.xs }, children: [_jsx(Text, { variant: "footnote", tone: "tertiary", style: { width: 64, fontVariant: ["tabular-nums"] }, children: noteTime(note) }), _jsx(Text, { variant: "callout", tone: "secondary", numberOfLines: 2, style: [{ flex: 1 }, isRightToLeft(note.text) ? { writingDirection: "rtl", textAlign: "right" } : null], children: note.text })] }, note.uid)))] })) : null] }) }));
}
