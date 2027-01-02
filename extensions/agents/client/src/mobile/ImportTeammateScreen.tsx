import { useState } from "react";
import type { TeammateImportResult } from "@opensecond/api-types";
import { teammateImportSlug, teammateSlug } from "./teammateLink.js";
import { TeammateAvatar, castRoleFor } from "./TeammateAvatar.js";
import { resolveAgentsMobileTheme, useAgentsMobileHost, type AgentsMobileHost } from "./types.js";

export interface ImportTeammateScreenProps {
  /** Initial teammate slug passed from a deep link or route param. */
  readonly slug?: string | null;
  /** Optional custom import handler; defaults to `host.client.importTeammate(slug)`. */
  readonly onImportTeammate?: (slug: string) => Promise<TeammateImportResult>;
  /** Optional callback invoked after a successful import; defaults to opening the room or navigating back. */
  readonly onImported?: (result: TeammateImportResult) => void;
  readonly host?: AgentsMobileHost;
}

/**
 * Shared teammate import screen: opened via `opensecond://import/teammate/<slug>` or pasted `opensecond:teammate/<slug>`.
 * Nothing is added until confirmed; once added, its conversation opens.
 */
export function ImportTeammateScreen({ slug: initialSlug, onImportTeammate, onImported, host: hostOverride }: ImportTeammateScreenProps) {
  const host = useAgentsMobileHost(hostOverride);
  const { ui } = host;
  const { colors, hairlineWidth, radii, spacing } = resolveAgentsMobileTheme(ui.theme);
  const { Button, CastLineup, ScrollView, Text, TextField, TextInput, View } = ui;

  const given = teammateSlug(initialSlug);
  const [text, setText] = useState(given ?? "");
  const [problem, setProblem] = useState<string | null>(null);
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
    } else {
      setProblem("That isn't a teammate link. It reads like opensecond:teammate/name.");
    }
  };

  const submit = () => {
    if (!slug || pending) return;
    const runImport = onImportTeammate ? () => onImportTeammate(slug) : host.client ? () => host.client!.importTeammate(slug) : null;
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
        } else if (result.teammate?.room != null) {
          host.navigation.openRoom(result.teammate.room);
        } else {
          host.navigation.goBack();
        }
      })
      .catch((error: unknown) => {
        setProblem(error instanceof Error ? error.message : "Couldn't add the teammate.");
      })
      .finally(() => {
        setPending(false);
      });
  };

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.xl, gap: spacing.lg }} keyboardShouldPersistTaps="handled">
      <View style={{ gap: spacing.md, alignItems: "center", paddingVertical: spacing.lg }}>
        {CastLineup ? (
          <CastLineup highlight={role} />
        ) : (
          <TeammateAvatar role={role ?? "scout"} name={slug ?? "Teammate"} size={64} ui={ui} />
        )}
        <Text variant="title" align="center" accessibilityRole="header">
          {slug ? `Add ${slug} to your team?` : "Add a teammate"}
        </Text>
        <Text tone="secondary" align="center">
          A teammate someone shared with you. It joins your team with its own conversation; you can let it go any time.
        </Text>
      </View>

      {TextField ? (
        <TextField
          value={text}
          onChangeText={(typed) => {
            setText(typed);
            setProblem(null);
          }}
          placeholder="opensecond:teammate/name"
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Teammate link or name"
        />
      ) : (
        <TextInput
          value={text}
          onChangeText={(typed) => {
            setText(typed);
            setProblem(null);
          }}
          placeholder="opensecond:teammate/name"
          placeholderTextColor={colors.textTertiary}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Teammate link or name"
          style={{
            borderWidth: hairlineWidth,
            borderColor: colors.borderDefault,
            backgroundColor: colors.surfaceRaised,
            borderRadius: radii.md,
            color: colors.text,
            paddingHorizontal: 12,
            paddingVertical: 10,
            minHeight: 44,
            fontSize: 15,
          }}
        />
      )}

      {host.readClipboard ? (
        <Button
          label="Paste a teammate link"
          icon="clipboard-outline"
          variant="secondary"
          onPress={() => {
            paste().catch(() => undefined);
          }}
        />
      ) : null}

      {problem ? (
        <Text variant="callout" tone="danger" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      ) : null}

      <Button label="Add to my team" variant="yes" onPress={submit} disabled={!slug} loading={pending} block />
    </ScrollView>
  );
}
