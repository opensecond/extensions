import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { teammateImportSlug, teammateSlug } from "./teammateLink.js";
import { TeammateAvatar, castRoleFor } from "./TeammateAvatar.js";
import { resolveAgentsMobileTheme, useAgentsMobileHost } from "./types.js";
/**
 * Shared teammate import screen: opened via `opensecond://import/teammate/<slug>` or pasted `opensecond:teammate/<slug>`.
 * Nothing is added until confirmed; once added, its conversation opens.
 */
export function ImportTeammateScreen({ slug: initialSlug, onImportTeammate, onImported, host: hostOverride }) {
    const host = useAgentsMobileHost(hostOverride);
    const { ui } = host;
    const { colors, hairlineWidth, radii, spacing } = resolveAgentsMobileTheme(ui.theme);
    const { Button, CastLineup, ScrollView, Text, TextField, TextInput, View } = ui;
    const given = teammateSlug(initialSlug);
    const [text, setText] = useState(given ?? "");
    const [problem, setProblem] = useState(null);
    const [pending, setPending] = useState(false);
    const slug = teammateImportSlug(text) ?? teammateSlug(text);
    const role = slug ? castRoleFor({ id: slug, name: slug }) : undefined;
    const paste = async () => {
        if (!host.readClipboard) {
            setProblem("Clipboard access is unavailable.");
            return;
        }
        const pasted = await host.readClipboard();
        const found = teammateImportSlug(pasted) ?? teammateSlug(pasted);
        if (found) {
            setText(found);
            setProblem(null);
        }
        else {
            setProblem("That isn't a teammate link. It reads like opensecond:teammate/name.");
        }
    };
    const submit = () => {
        if (!slug || pending)
            return;
        const runImport = onImportTeammate ? () => onImportTeammate(slug) : host.client ? () => host.client.importTeammate(slug) : null;
        if (!runImport) {
            setProblem("No Agents API client is configured.");
            return;
        }
        setProblem(null);
        setPending(true);
        runImport()
            .then((result) => {
            if (onImported) {
                onImported(result);
            }
            else if (result.teammate?.room != null) {
                host.navigation.openRoom(result.teammate.room);
            }
            else {
                host.navigation.goBack();
            }
        })
            .catch((error) => {
            setProblem(error instanceof Error ? error.message : "Couldn't add the teammate.");
        })
            .finally(() => {
            setPending(false);
        });
    };
    return (_jsxs(ScrollView, { contentContainerStyle: { padding: spacing.xl, gap: spacing.lg }, keyboardShouldPersistTaps: "handled", children: [_jsxs(View, { style: { gap: spacing.md, alignItems: "center", paddingVertical: spacing.lg }, children: [CastLineup ? (_jsx(CastLineup, { highlight: role })) : (_jsx(TeammateAvatar, { role: role ?? "scout", name: slug ?? "Teammate", size: 64, ui: ui })), _jsx(Text, { variant: "title", align: "center", accessibilityRole: "header", children: slug ? `Add ${slug} to your team?` : "Add a teammate" }), _jsx(Text, { tone: "secondary", align: "center", children: "A teammate someone shared with you. It joins your team with its own conversation; you can let it go any time." })] }), TextField ? (_jsx(TextField, { value: text, onChangeText: (typed) => {
                    setText(typed);
                    setProblem(null);
                }, placeholder: "opensecond:teammate/name", autoCapitalize: "none", autoCorrect: false, accessibilityLabel: "Teammate link or name" })) : (_jsx(TextInput, { value: text, onChangeText: (typed) => {
                    setText(typed);
                    setProblem(null);
                }, placeholder: "opensecond:teammate/name", placeholderTextColor: colors.textTertiary, autoCapitalize: "none", autoCorrect: false, accessibilityLabel: "Teammate link or name", style: {
                    borderWidth: hairlineWidth,
                    borderColor: colors.borderDefault,
                    backgroundColor: colors.surfaceRaised,
                    borderRadius: radii.md,
                    color: colors.text,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    minHeight: 44,
                    fontSize: 15,
                } })), host.readClipboard ? (_jsx(Button, { label: "Paste a teammate link", icon: "clipboard-outline", variant: "secondary", onPress: () => {
                    paste().catch(() => undefined);
                } })) : null, problem ? (_jsx(Text, { variant: "callout", tone: "danger", accessibilityLiveRegion: "polite", children: problem })) : null, _jsx(Button, { label: "Add to my team", variant: "yes", onPress: submit, disabled: !slug, loading: pending, block: true })] }));
}
