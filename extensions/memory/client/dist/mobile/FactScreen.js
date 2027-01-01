import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { useLayoutEffect, useState } from "react";
import { forgetEverywhere, whyIKnow } from "../aboutYou.js";
/** Fix a fact (your assistant uses your version from then on), wake your assistant for a person's messages, or forget it. */
export function FactScreen({ factId, uiKit, host }) {
    const { EmptyState, Loading, Text } = uiKit;
    const fact = host.data?.facts.find((f) => f.id === factId);
    const close = () => host.goBack?.();
    const send = (body) => host.change.mutate(body, { onSuccess: close });
    const failed = host.change.isError && host.change.error ? (_jsxs(Text, { variant: "footnote", tone: "danger", children: ["Not saved: ", host.change.error.message] })) : null;
    if (host.isPending)
        return _jsx(Loading, {});
    if (!fact) {
        if (host.change.isPending)
            return _jsx(Loading, {});
        return _jsx(EmptyState, { icon: "person-circle-outline", title: "Forgotten", message: "Your assistant doesn't keep this one anymore." });
    }
    return (_jsx(FactEditor, { uiKit: uiKit, fact: fact, send: send, sending: Boolean(host.change.isPending), failed: failed, inlineChange: host.inlineChange ?? host.change, confirm: host.confirm, setTitle: (title) => host.setTitle?.(title) }));
}
function FactEditor({ uiKit, fact, send, sending, failed, inlineChange, confirm, setTitle }) {
    const { spacing } = uiKit.theme;
    const { Button, ListRow, Screen, Section, Text, TextField, Toggle, View } = uiKit;
    const [text, setText] = useState(fact.text);
    useLayoutEffect(() => setTitle(fact.title), [fact.title, setTitle]);
    const unchanged = text.trim() === "" || text.trim() === fact.text.trim();
    const save = () => send({ factSet: { id: fact.id, category: fact.category, title: fact.title, text: text.trim() } });
    const forget = () => {
        Promise.resolve(confirm({
            title: `Forget "${fact.title}" everywhere?`,
            message: forgetEverywhere,
            cancelLabel: "Cancel",
            confirmLabel: "Forget",
            destructive: true,
        }))
            .then((confirmed) => {
            if (confirmed)
                send({ factDrop: fact.id });
        })
            .catch(() => undefined);
    };
    return (_jsxs(Screen, { scroll: true, children: [_jsxs(View, { style: { gap: spacing.sm }, children: [_jsx(TextField, { value: text, onChangeText: setText, multiline: true, accessibilityLabel: `What's true about ${fact.title}`, placeholder: "What's true" }), _jsxs(Text, { variant: "footnote", tone: "secondary", style: { paddingHorizontal: spacing.xs }, children: [whyIKnow(fact) ?? `From ${fact.source || "your assistant"}`, ". Your assistant will use your version from now on."] }), _jsx(Button, { label: "Save", onPress: save, disabled: unchanged || sending }), failed] }), fact.category === "people" ? (_jsxs(Section, { title: "What's going on now", footer: "Your assistant keeps this note from your chats. Important people's messages reach it at once instead of every 15 minutes.", children: [fact.now ? (_jsx(View, { style: { padding: spacing.lg }, children: _jsx(Text, { selectable: true, children: fact.now }) }, "now")) : null, _jsx(ListRow, { title: "Wake assistant when they write", trailing: _jsx(Toggle, { value: fact.important === true, onChange: (important) => inlineChange.mutate({ personSet: { id: fact.id, important } }), label: "Wake assistant when they write" }) }, "wake")] })) : null, _jsxs(Section, { title: "What your assistant always knows", footer: "A few lines about you are in front of your assistant every time it starts. Pin this to keep it there, or leave it out.", children: [fact.pending ? (_jsx(ListRow, { title: "Waiting for you to confirm it", trailing: _jsx(Button, { label: "Confirm", onPress: () => inlineChange.mutate({ factConfirm: fact.id }), disabled: Boolean(inlineChange.isPending) }) }, "confirm")) : null, _jsx(ListRow, { title: "Always keep this in mind", trailing: _jsx(Toggle, { value: fact.profile === "pin", onChange: (on) => inlineChange.mutate({ factProfile: { id: fact.id, profile: on ? "pin" : null } }), label: "Always keep this in mind" }) }, "pin"), _jsx(ListRow, { title: "Leave it out", trailing: _jsx(Toggle, { value: fact.profile === "hide", onChange: (on) => inlineChange.mutate({ factProfile: { id: fact.id, profile: on ? "hide" : null } }), label: "Leave it out" }) }, "hide")] }), inlineChange !== undefined && inlineChange.isError && inlineChange.error ? (_jsxs(Text, { variant: "footnote", tone: "danger", children: ["Not saved: ", inlineChange.error.message] })) : null, _jsx(Button, { label: "Forget this everywhere", variant: "destructive", icon: "trash-outline", onPress: forget, disabled: sending })] }));
}
