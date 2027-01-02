import { useState } from "react";
import type { SpaceView } from "@opensecond/api-types";
import {
  PERSONAL_SPACE_ID,
  newTeammatePrompt,
  spaceNameOf,
  teammateSlugFromName,
  userSpaces,
  type ChiefOfStaff,
} from "./spaceTeammates.js";
import { TeammateAvatar } from "./TeammateAvatar.js";
import {
  resolveAgentsMobileTheme,
  useAgentsMobileHost,
  useOptionalAgentsMobileHost,
  type AgentsMobileHost,
  type AgentsMobileUiKit,
} from "./types.js";

export interface NewTeammateSheetContentProps {
  readonly chief: ChiefOfStaff;
  readonly spaces: readonly SpaceView[];
  readonly defaultSpaceId: number;
  readonly mode: "ask" | "manual";
  readonly onModeChange: (mode: "ask" | "manual") => void;
  readonly name: string;
  readonly onNameChange: (value: string) => void;
  readonly spaceId: number;
  readonly onSpaceIdChange: (id: number) => void;
  readonly summary: string;
  readonly onSummaryChange: (value: string) => void;
  readonly busy?: boolean;
  readonly error?: string | null;
  readonly onAskChief: (prompt: string, spaceName: string) => void;
  readonly onCreateManual: () => void;
  readonly onImport: () => void;
  readonly ui?: AgentsMobileUiKit;
}

/**
 * Conversation-first "+ New teammate" body: leads with asking the Chief of Staff,
 * with quiet secondary links for manual setup or importing a shared teammate.
 */
export function NewTeammateSheetContent({
  chief,
  spaces,
  defaultSpaceId,
  mode,
  onModeChange,
  name,
  onNameChange,
  spaceId,
  onSpaceIdChange,
  summary,
  onSummaryChange,
  busy = false,
  error,
  onAskChief,
  onCreateManual,
  onImport,
  ui: uiOverride,
}: NewTeammateSheetContentProps) {
  const host = useOptionalAgentsMobileHost();
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("NewTeammateSheetContent requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const { colors, hairlineWidth, radii } = resolveAgentsMobileTheme(ui.theme);
  const { Button, PickChip, Pressable, ScrollView, Text, TextField, TextInput, View } = ui;
  const visibleSpaces = userSpaces(spaces);
  const currentSpaceName = spaceNameOf(mode === "manual" ? spaceId : defaultSpaceId, visibleSpaces);

  const renderField = (props: {
    value: string;
    onChangeText: (next: string) => void;
    placeholder: string;
    accessibilityLabel: string;
    autoFocus?: boolean;
    multiline?: boolean;
  }) =>
    TextField ? (
      <TextField {...props} />
    ) : (
      <TextInput
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel={props.accessibilityLabel}
        autoFocus={props.autoFocus}
        multiline={props.multiline}
        style={{
          borderWidth: hairlineWidth,
          borderColor: colors.borderDefault,
          backgroundColor: colors.surfaceRaised,
          borderRadius: radii.md,
          color: colors.text,
          paddingHorizontal: 12,
          paddingVertical: 10,
          minHeight: props.multiline ? 80 : 44,
          fontSize: 15,
        }}
      />
    );

  if (mode === "ask") {
    return (
      <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 18, gap: 20 }}>
        <View style={{ alignItems: "center", gap: 10, paddingHorizontal: 8 }}>
          <TeammateAvatar role="lead" name={chief.name} lead size={60} ui={ui} />
          <Text
            style={{ fontSize: 22, lineHeight: 28, fontWeight: "700", letterSpacing: -0.45, textAlign: "center", color: colors.text }}
            accessibilityRole="header"
          >
            {`Tell ${chief.name} who you need`}
          </Text>
          <Text style={{ fontSize: 15, lineHeight: 21, textAlign: "center", color: colors.textSecondary }}>
            {`Describe what they should help with. ${chief.name} will set up their role, approvals, and limits in ${currentSpaceName}.`}
          </Text>
        </View>

        <View testID="new-teammate-ask-chief">
          <Button
            label={`Ask ${chief.name}`}
            icon="chatbubble-outline"
            block
            onPress={() => onAskChief(newTeammatePrompt(currentSpaceName), currentSpaceName)}
          />
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 }}>
          <Pressable
            testID="new-teammate-manual-link"
            onPress={() => onModeChange("manual")}
            accessibilityRole="button"
            style={{ paddingVertical: 6, paddingHorizontal: 4 }}
          >
            <Text style={{ fontSize: 14, lineHeight: 19, fontWeight: "500", color: colors.textSecondary }}>Or set up manually</Text>
          </Pressable>
          <Text style={{ color: colors.textTertiary }}>·</Text>
          <Pressable
            testID="new-teammate-import-link"
            onPress={onImport}
            accessibilityRole="button"
            style={{ paddingVertical: 6, paddingHorizontal: 4 }}
          >
            <Text style={{ fontSize: 14, lineHeight: 19, fontWeight: "500", color: colors.textSecondary }}>Import</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 20, gap: 14 }}
      keyboardShouldPersistTaps="handled"
    >
      {renderField({
        value: name,
        onChangeText: onNameChange,
        placeholder: "Name (e.g. Scout)",
        accessibilityLabel: "Teammate name",
        autoFocus: true,
      })}

      {visibleSpaces.length > 1 ? (
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 13, lineHeight: 17, fontWeight: "600", paddingHorizontal: 4, color: colors.textSecondary }}>Space</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {visibleSpaces.map((space) =>
              PickChip ? (
                <PickChip
                  key={space.id}
                  label={space.name}
                  selected={spaceId === space.id}
                  check
                  accessibilityLabel={`Space ${space.name}`}
                  onPress={() => onSpaceIdChange(space.id)}
                />
              ) : (
                <Pressable
                  key={space.id}
                  onPress={() => onSpaceIdChange(space.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Space ${space.name}`}
                  accessibilityState={{ selected: spaceId === space.id }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 999,
                    borderWidth: hairlineWidth,
                    backgroundColor: spaceId === space.id ? colors.brand : colors.surfaceRaised,
                    borderColor: spaceId === space.id ? colors.brand : colors.borderDefault,
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: "600", color: spaceId === space.id ? colors.onBrand : colors.text }}>
                    {space.name}
                  </Text>
                </Pressable>
              ),
            )}
          </View>
        </View>
      ) : null}

      {renderField({
        value: summary,
        onChangeText: onSummaryChange,
        placeholder: "What should they help with? (optional)",
        accessibilityLabel: "Teammate summary",
        multiline: true,
      })}

      {error ? (
        <Text variant="footnote" tone="danger">
          {error}
        </Text>
      ) : null}

      <Button label="Create teammate" block disabled={!teammateSlugFromName(name)} loading={busy} onPress={onCreateManual} />
      <Button label={`Back to asking ${chief.name}`} variant="plain" onPress={() => onModeChange("ask")} />
    </ScrollView>
  );
}

export interface NewTeammateSheetProps {
  readonly visible: boolean;
  readonly chief: ChiefOfStaff;
  readonly spaces: readonly SpaceView[];
  readonly defaultSpaceId?: number;
  readonly onClose: () => void;
  readonly onAskChief: (prompt: string, spaceName: string) => void;
  readonly onCreated?: (agent: { id: string; name: string }) => void;
  readonly onImport: () => void;
  readonly host?: AgentsMobileHost;
}

/** Bottom sheet for adding a teammate, leading with a conversation with the Chief of Staff. */
export function NewTeammateSheet({
  visible,
  chief,
  spaces,
  defaultSpaceId = PERSONAL_SPACE_ID,
  onClose,
  onAskChief,
  onCreated,
  onImport,
  host: hostOverride,
}: NewTeammateSheetProps) {
  const host = useAgentsMobileHost(hostOverride);
  const { Sheet } = host.ui;
  const [mode, setMode] = useState<"ask" | "manual">("ask");
  const [name, setName] = useState("");
  const [spaceId, setSpaceId] = useState(defaultSpaceId);
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetAndClose = () => {
    setMode("ask");
    setName("");
    setSummary("");
    setSpaceId(defaultSpaceId);
    setError(null);
    setBusy(false);
    onClose();
  };

  const handleCreate = () => {
    const cleanName = name.trim();
    const id = teammateSlugFromName(cleanName);
    if (!id || busy || !host.client) return;
    setBusy(true);
    setError(null);
    host.client
      .create({
        id,
        name: cleanName,
        principal: `agent:${id}`,
        homeSpace: spaceId,
        principalKind: "internal_specialist",
        persona: summary.trim() || null,
        enabled: true,
      })
      .then((page) => {
        host.store?.upsertAgents([page.agent]);
        resetAndClose();
        onCreated?.({ id: page.agent.id, name: page.agent.name });
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not create teammate.");
      })
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <Sheet
      visible={visible}
      title={mode === "ask" ? "New teammate" : "Set up manually"}
      onClose={resetAndClose}
      right={{ label: "Close", onPress: resetAndClose }}
    >
      <NewTeammateSheetContent
        chief={chief}
        spaces={spaces}
        defaultSpaceId={defaultSpaceId}
        mode={mode}
        onModeChange={setMode}
        name={name}
        onNameChange={setName}
        spaceId={spaceId}
        onSpaceIdChange={setSpaceId}
        summary={summary}
        onSummaryChange={setSummary}
        busy={busy}
        error={error}
        ui={host.ui}
        onAskChief={(prompt, spaceName) => {
          resetAndClose();
          onAskChief(prompt, spaceName);
        }}
        onCreateManual={handleCreate}
        onImport={() => {
          resetAndClose();
          onImport();
        }}
      />
    </Sheet>
  );
}
