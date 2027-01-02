import { useState } from "react";
import { TeammateAvatar, castRoleFor } from "./TeammateAvatar.js";
import { resolveAgentsMobileTheme, useAgentsMobileHost, useAgentsSafeAreaInsets, type AgentsMobileHost } from "./types.js";

/** Default zero-form hatch starter chips shown inside `HatchBotSheet`. */
export const HATCH_SUGGESTION_CHIPS: readonly string[] = [
  "Watch my Stripe account and alert me on churn",
  "Review open PRs every morning and flag risks",
  "Summarize urgent inbox threads and calendar conflicts",
];

/** Normalized `bot_hatched` message block returned after hatching a bot. */
export interface BotHatchedBlockData {
  readonly kind: "bot_hatched";
  readonly agentId: string;
  readonly name: string;
  readonly avatar?: string | null;
  readonly accent?: string | null;
  readonly purpose: string;
  readonly dmRoomId?: number | null;
  readonly suggestedConnector?: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readOptionalNullableString(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return typeof value === "string" ? value : undefined;
}

function readOptionalNullablePositiveInt(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

/** Safely normalizes a raw flat or `{ kind, payload }` `bot_hatched` message block. */
export function parseBotHatchedBlock(raw: unknown): BotHatchedBlockData | null {
  if (!isRecord(raw)) return null;
  if (raw.kind !== "bot_hatched") return null;
  const obj = "payload" in raw && raw.payload !== undefined ? (isRecord(raw.payload) ? raw.payload : null) : raw;
  if (!obj) return null;

  const agentId = readNonEmptyString(obj.agentId);
  const name = readNonEmptyString(obj.name);
  const purpose = readNonEmptyString(obj.purpose);
  if (!agentId || !name || !purpose) return null;

  const avatar = readOptionalNullableString(obj.avatar);
  const accent = readOptionalNullableString(obj.accent);
  const dmRoomId = readOptionalNullablePositiveInt(obj.dmRoomId);
  const suggestedConnector = readOptionalNullableString(obj.suggestedConnector);

  return {
    kind: "bot_hatched",
    agentId,
    name,
    purpose,
    ...(avatar !== undefined ? { avatar } : {}),
    ...(accent !== undefined ? { accent } : {}),
    ...(dmRoomId !== undefined ? { dmRoomId } : {}),
    ...(suggestedConnector !== undefined ? { suggestedConnector } : {}),
  };
}

export interface HatchBotSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  /** Optional owning Space id sent when calling `POST /api/agents/hatch`. */
  readonly spaceId?: number;
  /** Optional room id where the inline `bot_hatched` card should be posted. */
  readonly roomId?: number;
  /** Optional custom hatch handler; defaults to `host.client.hatch(...)`. */
  readonly onHatch?: (prompt: string) => Promise<BotHatchedBlockData>;
  /** Optional callbacks for the inline hatched bot preview actions. */
  readonly onConnect?: (bot: BotHatchedBlockData) => void;
  readonly onOpenChat?: (bot: BotHatchedBlockData) => void;
  readonly onLater?: (bot: BotHatchedBlockData) => void;
  /** Optional initial hatched preview state (useful for pre-populated views/tests). */
  readonly initialHatched?: BotHatchedBlockData | null;
  readonly host?: AgentsMobileHost;
}

/** Zero-form `+ New bot` chat sheet with starter chips and an inline hatched bot preview. */
export function HatchBotSheet({
  visible,
  onClose,
  spaceId,
  roomId,
  onHatch,
  onConnect,
  onOpenChat,
  onLater,
  initialHatched = null,
  host: hostOverride,
}: HatchBotSheetProps) {
  const host = useAgentsMobileHost(hostOverride);
  const { ui } = host;
  const theme = resolveAgentsMobileTheme(ui.theme);
  const insets = useAgentsSafeAreaInsets(ui);
  const { ActivityIndicator, Icon, Modal, Pressable, ScrollView, Text, TextInput, View } = ui;
  const { colors, hairlineWidth, minTap, radii, spacing, warm } = theme;

  const [prompt, setPrompt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hatched, setHatched] = useState<BotHatchedBlockData | null>(initialHatched);

  const resetAndClose = () => {
    setError(null);
    setSubmitting(false);
    setPrompt("");
    setHatched(initialHatched);
    onClose();
  };

  const hatchViaClient = async (trimmed: string): Promise<BotHatchedBlockData> => {
    if (!host.client) {
      throw new Error("No Agents API client is configured.");
    }
    const response = await host.client.hatch({
      prompt: trimmed,
      ...(spaceId !== undefined ? { spaceId } : {}),
      ...(roomId !== undefined ? { roomId } : {}),
    });
    const parsed = parseBotHatchedBlock(response.block) ?? parseBotHatchedBlock({ kind: "bot_hatched", payload: response.block });
    if (parsed) return parsed;
    return {
      kind: "bot_hatched",
      agentId: response.agent.id,
      name: response.agent.name,
      purpose: trimmed,
      dmRoomId: response.dmRoomId ?? null,
    };
  };

  const handleSubmit = async (overridePrompt?: string) => {
    const trimmed = (overridePrompt ?? prompt).trim();
    if (!trimmed || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const result = onHatch ? await onHatch(trimmed) : await hatchViaClient(trimmed);
      setHatched(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not hatch bot");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLater = () => {
    if (hatched && onLater) onLater(hatched);
    resetAndClose();
  };

  const borderColor = colors.borderDefault;
  const sunFill = warm.sun;
  const sunInk = warm.sunInk;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={resetAndClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1 }}>
        <Pressable
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }}
          onPress={resetAndClose}
          accessibilityLabel="Close"
          accessibilityRole="button"
        />
        <View
          testID="mobile-hatch-bot-sheet"
          style={{
            maxHeight: "86%",
            backgroundColor: colors.surface,
            borderTopLeftRadius: radii.lg,
            borderTopRightRadius: radii.lg,
            paddingTop: spacing.md,
            paddingBottom: insets.bottom + spacing.md,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              borderBottomWidth: hairlineWidth,
              paddingHorizontal: spacing.lg,
              paddingBottom: spacing.sm,
              borderBottomColor: borderColor,
            }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="headline">What should your new bot do?</Text>
              <Text variant="footnote" tone="secondary">
                Describe it in one sentence — no forms required.
              </Text>
            </View>
            <Pressable
              onPress={resetAndClose}
              accessibilityRole="button"
              accessibilityLabel="Close new bot sheet"
              hitSlop={8}
              style={({ pressed }) => ({
                width: 32,
                height: 32,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.surfaceRaised,
                borderRadius: radii.pill,
                opacity: pressed ? 0.65 : 1,
              })}
            >
              <Icon name="close" size={16} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
            {hatched ? (
              <View
                testID="mobile-hatch-bot-preview"
                style={{
                  borderWidth: hairlineWidth,
                  backgroundColor: colors.surfaceRaised,
                  borderColor,
                  borderRadius: radii.md,
                  padding: spacing.md,
                  gap: spacing.md,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      backgroundColor: colors.surface,
                      borderRadius: radii.sm,
                    }}
                  >
                    <TeammateAvatar role={castRoleFor({ id: hatched.agentId, name: hatched.name })} name={hatched.name} size={32} ui={ui} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="callout" weight="600" numberOfLines={1} style={{ color: colors.text }}>
                      {hatched.name}
                    </Text>
                    <Text variant="footnote" tone="secondary">
                      {hatched.purpose}
                    </Text>
                  </View>
                </View>

                {hatched.suggestedConnector ? (
                  <Text variant="caption" tone="tertiary">
                    {`Suggested connector: ${hatched.suggestedConnector}`}
                  </Text>
                ) : null}

                <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
                  <Pressable
                    testID="mobile-hatch-bot-connect"
                    onPress={() => {
                      onConnect?.(hatched);
                      resetAndClose();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Connect ${hatched.name}`}
                    style={({ pressed }) => ({
                      flexGrow: 1,
                      minWidth: 96,
                      minHeight: minTap,
                      borderWidth: hairlineWidth,
                      alignItems: "center",
                      justifyContent: "center",
                      paddingHorizontal: 14,
                      backgroundColor: sunFill,
                      borderColor: "transparent",
                      borderRadius: radii.pill,
                      opacity: pressed ? 0.78 : 1,
                    })}
                  >
                    <Text variant="footnote" weight="600" style={{ color: sunInk }}>
                      Connect
                    </Text>
                  </Pressable>
                  <Pressable
                    testID="mobile-hatch-bot-open-chat"
                    onPress={() => {
                      onOpenChat?.(hatched);
                      resetAndClose();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Open chat with ${hatched.name}`}
                    style={({ pressed }) => ({
                      flexGrow: 1,
                      minWidth: 96,
                      minHeight: minTap,
                      borderWidth: hairlineWidth,
                      alignItems: "center",
                      justifyContent: "center",
                      paddingHorizontal: 14,
                      backgroundColor: colors.surface,
                      borderColor,
                      borderRadius: radii.pill,
                      opacity: pressed ? 0.72 : 1,
                    })}
                  >
                    <Text variant="footnote" weight="600" style={{ color: colors.text }}>
                      Open chat
                    </Text>
                  </Pressable>
                  <Pressable
                    testID="mobile-hatch-bot-later"
                    onPress={handleLater}
                    accessibilityRole="button"
                    accessibilityLabel="Later"
                    style={({ pressed }) => ({
                      minHeight: minTap,
                      alignItems: "center",
                      justifyContent: "center",
                      paddingHorizontal: 12,
                      opacity: pressed ? 0.65 : 1,
                    })}
                  >
                    <Text variant="footnote" weight="600" tone="secondary">
                      Later
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <>
                <View testID="mobile-hatch-bot-chips" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
                  {HATCH_SUGGESTION_CHIPS.slice(0, 3).map((chip, idx) => (
                    <Pressable
                      key={chip}
                      testID={`mobile-hatch-bot-chip-${idx}`}
                      onPress={() => setPrompt(chip)}
                      accessibilityRole="button"
                      accessibilityLabel={chip}
                      style={({ pressed }) => ({
                        borderWidth: hairlineWidth,
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        minHeight: 36,
                        justifyContent: "center",
                        backgroundColor: colors.surfaceRaised,
                        borderColor,
                        borderRadius: radii.pill,
                        opacity: pressed ? 0.72 : 1,
                      })}
                    >
                      <Text variant="footnote" tone="primary" numberOfLines={1}>
                        {chip}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <TextInput
                  testID="mobile-hatch-bot-input"
                  value={prompt}
                  onChangeText={setPrompt}
                  multiline
                  editable={!submitting}
                  placeholder="e.g. Watch my inbox and draft replies before 9am"
                  placeholderTextColor={colors.textTertiary}
                  style={{
                    borderWidth: hairlineWidth,
                    minHeight: 88,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    fontSize: 15,
                    lineHeight: 21,
                    textAlignVertical: "top",
                    color: colors.text,
                    backgroundColor: colors.surfaceRaised,
                    borderColor,
                    borderRadius: radii.md,
                  }}
                  accessibilityLabel="Describe what your new bot should do"
                />

                {error ? (
                  <Text testID="mobile-hatch-bot-error" variant="footnote" tone="danger">
                    {error}
                  </Text>
                ) : null}

                {submitting ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                    <ActivityIndicator size="small" color={colors.accent} />
                    <Text variant="footnote" tone="secondary">
                      Hatching your bot…
                    </Text>
                  </View>
                ) : null}

                <Pressable
                  testID="mobile-hatch-bot-submit"
                  disabled={submitting || prompt.trim() === ""}
                  onPress={() => {
                    handleSubmit().catch(() => undefined);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Create bot"
                  accessibilityState={{ disabled: submitting || prompt.trim() === "", busy: submitting }}
                  style={({ pressed }) => ({
                    minHeight: minTap,
                    alignSelf: "stretch",
                    alignItems: "center",
                    justifyContent: "center",
                    paddingHorizontal: 24,
                    paddingVertical: 8,
                    backgroundColor: pressed ? warm.sunPressed : sunFill,
                    borderRadius: radii.pill,
                    opacity: submitting || prompt.trim() === "" ? 0.5 : 1,
                  })}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color={sunInk} />
                  ) : (
                    <Text variant="headline" align="center" style={{ color: sunInk }}>
                      Create bot
                    </Text>
                  )}
                </Pressable>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
