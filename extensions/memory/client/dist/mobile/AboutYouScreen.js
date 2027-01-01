import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useState, useSyncExternalStore } from "react";
import { CantKeepEarly, categoryChips, changeProblem, decideBy, factGroups, forgetEverywhere, groupsShown, learningFold, lessonText, lessonsToReview, searchPlaceholder, toConfirm, toConfirmFooter, trialsShown, whyIKnow, } from "../aboutYou.js";
function defaultFormatShortDate(instant) {
    if (!instant)
        return null;
    const ms = Date.parse(instant);
    if (Number.isNaN(ms))
        return null;
    return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
function toErrorObject(error) {
    if (error instanceof Error)
        return error;
    return new Error(typeof error === "string" && error.length > 0 ? error : "Could not load facts");
}
/**
 * What your assistant knows about you. Under the search, "Learning from you" folded into one line: the lessons from your
 * corrections, each to keep or drop before its days are up. Then "To confirm": what your assistant kept from someone else's
 * message, unused until you confirm it. Then the facts by category, with a chip per category to narrow them; a tap (or the
 * pencil) fixes a fact, the bin forgets it everywhere after asking once.
 */
export function AboutYouScreen({ uiKit, host }) {
    const { EmptyState, ErrorState, Loading, Screen, Section, Text, TextField } = uiKit;
    const hasServer = host.hasServer ?? true;
    const [query, setQuery] = useState("");
    const [chip, setChip] = useState(null);
    const foldStore = host.foldStore ?? learningFold;
    const subscribeFold = useCallback((listener) => foldStore.subscribe(listener), [foldStore]);
    const foldState = useSyncExternalStore(subscribeFold, () => foldStore.getState(), () => foldStore.getState());
    const formatDate = host.formatShortDate ?? defaultFormatShortDate;
    if (!hasServer) {
        return (_jsx(Screen, { children: _jsx(EmptyState, { icon: "person-circle-outline", title: "Link a Home computer", message: "Your assistant learns facts and lessons about you once a Home computer is linked." }) }));
    }
    if (host.isPending)
        return _jsx(Loading, {});
    if (host.isError) {
        const err = toErrorObject(host.error);
        return (_jsx(ErrorState, { message: err.message, onRetry: () => {
                Promise.resolve(host.onRefresh?.()).catch(() => undefined);
            } }));
    }
    const page = host.data ?? { facts: [], trials: [] };
    const groups = factGroups(page.facts, query);
    const chips = categoryChips(page.facts, query);
    const shown = groupsShown(groups, chip);
    const active = shown.length === groups.length ? null : chip;
    const trials = trialsShown(page.trials ?? [], query);
    const waiting = toConfirm(page.facts, query);
    const forget = (fact) => {
        Promise.resolve(host.confirm({
            title: `Forget "${fact.title}" everywhere?`,
            message: forgetEverywhere,
            cancelLabel: "Cancel",
            confirmLabel: "Forget",
            destructive: true,
        }))
            .then((confirmed) => {
            if (confirmed)
                host.change.mutate({ factDrop: fact.id });
        })
            .catch(() => undefined);
    };
    const drop = (rule) => {
        Promise.resolve(host.confirm({
            title: "Drop this lesson?",
            message: "Your assistant stops following it.",
            cancelLabel: "Cancel",
            confirmLabel: "Drop",
            destructive: true,
        }))
            .then((confirmed) => {
            if (confirmed)
                host.change.mutate({ trialDrop: rule.id });
        })
            .catch(() => undefined);
    };
    const nothingYet = groups.length === 0 && (page.trials ?? []).length === 0 && query.trim() === "";
    const changeError = host.change.isError && host.change.error ? host.change.error : null;
    return (_jsxs(Screen, { scroll: true, refreshing: host.refreshing, onRefresh: host.onRefresh
            ? () => {
                Promise.resolve(host.onRefresh?.()).catch(() => undefined);
            }
            : undefined, children: [_jsx(TextField, { value: query, onChangeText: setQuery, placeholder: searchPlaceholder, accessibilityLabel: searchPlaceholder, autoCorrect: false }), nothingYet ? (_jsx(EmptyState, { icon: "person-circle-outline", title: "Nothing yet", message: "As your assistant learns about you, short facts show up here, and you can fix or forget any of them." })) : null, changeError ? (_jsx(Text, { variant: "footnote", tone: changeError instanceof CantKeepEarly ? "secondary" : "danger", children: changeProblem(changeError) })) : null, trials.length > 0 ? (_jsx(LearningFromYou, { uiKit: uiKit, trials: trials, open: foldState.open, onToggle: foldState.toggle, onKeep: (rule) => host.change.mutate({ trialKeep: rule.id }), onDrop: drop, formatDate: formatDate })) : null, waiting.length > 0 ? (_jsx(Section, { title: "To confirm", count: waiting.length, footer: toConfirmFooter, children: waiting.map((fact) => (_jsx(FactRow, { uiKit: uiKit, fact: fact, onEdit: () => host.openFact?.(fact.id), onForget: () => forget(fact), onConfirm: () => host.change.mutate({ factConfirm: fact.id }), formatDate: formatDate }, fact.id))) })) : null, groups.length > 0 ? _jsx(Chips, { uiKit: uiKit, chips: chips, active: active, onChoose: setChip }) : null, shown.map((group) => (_jsx(Section, { title: group.name, count: group.facts.length, children: group.facts.map((fact) => (_jsx(FactRow, { uiKit: uiKit, fact: fact, onEdit: () => host.openFact?.(fact.id), onForget: () => forget(fact), formatDate: formatDate }, fact.id))) }, group.key))), groups.length === 0 && trials.length === 0 && query.trim() !== "" ? (_jsxs(Text, { tone: "secondary", children: ["Nothing matches \u201C", query.trim(), "\u201D."] })) : null] }));
}
/** "Learning from you": one line with how many lessons wait and the day to decide by, opening in place to each lesson. */
function LearningFromYou({ uiKit, trials, open, onToggle, onKeep, onDrop, formatDate }) {
    const { colors, radius, spacing } = uiKit.theme;
    const minTap = uiKit.minTap ?? uiKit.theme.minTap ?? 44;
    const { Icon, Pressable, Text, View } = uiKit;
    const by = decideBy(trials);
    const byDay = by ? formatDate(by) : null;
    const summary = [lessonsToReview(trials.length), byDay ? `decide by ${byDay}` : null].filter(Boolean).join(" · ");
    return (_jsxs(View, { style: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: "hidden" }, children: [_jsxs(Pressable, { onPress: onToggle, accessibilityRole: "button", accessibilityLabel: `Learning from you, ${summary}`, accessibilityState: { expanded: open }, style: ({ pressed }) => ({
                    minHeight: minTap,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.sm,
                    paddingHorizontal: spacing.lg,
                    paddingVertical: spacing.sm,
                    backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
                }), children: [_jsx(Icon, { name: open ? "chevron-down" : "chevron-forward", size: 16, color: colors.textTertiary }), _jsxs(View, { style: { flex: 1 }, children: [_jsx(Text, { variant: "callout", weight: "600", children: "Learning from you" }), _jsx(Text, { variant: "footnote", tone: "secondary", children: summary })] })] }), open
                ? trials.map((rule) => (_jsx(View, { style: { borderTopWidth: 1, borderTopColor: colors.border }, children: _jsx(LessonRow, { uiKit: uiKit, rule: rule, onKeep: () => onKeep(rule), onDrop: () => onDrop(rule), formatDate: formatDate }) }, rule.id)))
                : null] }));
}
/** A lesson: your own words as a quote, the lesson in plain words, until when it's on trial, Keep and Drop. */
function LessonRow({ uiKit, rule, onKeep, onDrop, formatDate, }) {
    const { colors, radius, spacing } = uiKit.theme;
    const minTap = uiKit.minTap ?? uiKit.theme.minTap ?? 44;
    const { Pressable, Text, View } = uiKit;
    const ends = formatDate(rule.ends);
    const said = rule.said.trim();
    const lesson = lessonText(rule);
    return (_jsxs(View, { style: { padding: spacing.lg, gap: spacing.sm }, children: [said ? (_jsx(View, { style: { borderLeftWidth: 2, borderLeftColor: colors.accent, paddingLeft: spacing.md }, children: _jsxs(Text, { style: { fontStyle: "italic" }, children: ["\u201C", said, "\u201D"] }) })) : null, _jsx(Text, { tone: said ? "secondary" : "primary", children: lesson }), _jsxs(Text, { variant: "caption", tone: "tertiary", children: ["On trial until ", ends ?? "?", ". If you don\u2019t choose, your assistant keeps it then, unless the same mistake came back."] }), _jsx(View, { style: { flexDirection: "row", gap: spacing.sm }, children: [
                    ["Keep", onKeep, "primary", `Keep the lesson: ${lesson}`],
                    ["Drop", onDrop, "danger", `Drop the lesson: ${lesson}`],
                ].map(([label, onPress, tone, a11y]) => (_jsx(Pressable, { onPress: onPress, accessibilityRole: "button", accessibilityLabel: a11y, style: ({ pressed }) => ({
                        minHeight: minTap,
                        paddingHorizontal: spacing.lg,
                        justifyContent: "center",
                        borderRadius: radius.md,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
                    }), children: _jsx(Text, { variant: "callout", weight: "600", tone: tone, children: label }) }, label))) })] }));
}
/** The category chips: All, then each category and how many; the chosen one filled. */
function Chips({ uiKit, chips, active, onChoose, }) {
    const { colors, radius, spacing } = uiKit.theme;
    const { Pressable, ScrollView, Text } = uiKit;
    return (_jsx(ScrollView, { horizontal: true, showsHorizontalScrollIndicator: false, contentContainerStyle: { gap: spacing.sm }, children: chips.map((chip) => {
            const chosen = chip.key === active;
            return (_jsx(Pressable, { onPress: () => onChoose(chip.key), accessibilityRole: "button", accessibilityLabel: `${chip.label}: ${chip.count} facts`, accessibilityState: { selected: chosen }, hitSlop: { top: 6, bottom: 6 }, style: {
                    minHeight: 32,
                    justifyContent: "center",
                    paddingHorizontal: spacing.md,
                    borderRadius: radius.pill,
                    borderWidth: 1,
                    borderColor: chosen ? colors.primary : colors.border,
                    backgroundColor: chosen ? colors.primary : colors.surface,
                }, children: _jsx(Text, { variant: "footnote", weight: "600", style: { color: chosen ? colors.onPrimary : colors.textSecondary }, children: chip.key === null ? chip.label : `${chip.label} ${chip.count}` }) }, chip.key ?? "all"));
        }) }));
}
/** A small square button with an icon, as tall as a tap needs. */
function RowButton({ uiKit, icon, label, onPress, color, }) {
    const { colors, radius } = uiKit.theme;
    const minTap = uiKit.minTap ?? uiKit.theme.minTap ?? 44;
    const { Icon, Pressable } = uiKit;
    return (_jsx(Pressable, { onPress: onPress, accessibilityRole: "button", accessibilityLabel: label, style: ({ pressed }) => ({
            width: minTap,
            height: minTap,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: radius.sm,
            backgroundColor: pressed ? colors.surfaceRaised : "transparent",
        }), children: _jsx(Icon, { name: icon, size: 18, color: color }) }));
}
/** A fact: a tap or the pencil fixes it, the bin forgets it; one waiting for you also has a tick to confirm it. */
function FactRow({ uiKit, fact, onEdit, onForget, onConfirm, formatDate, }) {
    const { colors, spacing } = uiKit.theme;
    const { Icon, Pressable, Text, View } = uiKit;
    const updated = fact.updated ? formatDate(fact.updated) : null;
    const meta = [whyIKnow(fact) ?? fact.source, updated].filter(Boolean).join(" · ");
    return (_jsxs(View, { style: { flexDirection: "row", alignItems: "flex-start", backgroundColor: colors.surface }, children: [_jsxs(Pressable, { onPress: onEdit, accessibilityRole: "button", accessibilityLabel: `${fact.title}: ${fact.text}`, accessibilityHint: "Fix it", style: ({ pressed }) => ({
                    flex: 1,
                    paddingVertical: spacing.lg,
                    paddingLeft: spacing.lg,
                    gap: spacing.xs,
                    backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
                }), children: [_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: spacing.xs }, children: [_jsx(Text, { variant: "callout", weight: "600", children: fact.title }), fact.profile === "pin" ? (_jsx(Icon, { name: "pin", size: 13, color: colors.textTertiary, accessibilityLabel: "Always in what your assistant knows" })) : null, fact.important ? (_jsx(Icon, { name: "notifications", size: 13, color: colors.warning, accessibilityLabel: "Tells you right away when they write" })) : null] }), fact.text ? _jsx(Text, { children: fact.text }) : null, fact.now ? (_jsxs(Text, { variant: "footnote", tone: "secondary", children: ["Now: ", fact.now] })) : null, meta ? (_jsx(Text, { variant: "caption", tone: "tertiary", children: meta })) : null] }), _jsxs(View, { style: { flexDirection: "row", paddingTop: spacing.sm, paddingRight: spacing.xs }, children: [onConfirm ? (_jsx(RowButton, { uiKit: uiKit, icon: "checkmark-circle-outline", label: `Confirm ${fact.title}`, onPress: onConfirm, color: colors.primary })) : null, _jsx(RowButton, { uiKit: uiKit, icon: "create-outline", label: `Edit ${fact.title}`, onPress: onEdit, color: colors.textSecondary }), _jsx(RowButton, { uiKit: uiKit, icon: "trash-outline", label: `Forget ${fact.title}`, onPress: onForget, color: colors.danger })] })] }));
}
