import { accountKey, type DialAccountInfo, type ShareableAccountOption, type SpaceAccountView } from "./modelPickerDial.js";
import { resolveAgentsMobileTheme, useAgentsSafeAreaInsets, useOptionalAgentsMobileHost, type AgentsMobileUiKit } from "./types.js";

export interface ProviderAccountSheetProps {
  readonly visible: boolean;
  readonly mode: "accounts" | "add";
  readonly agentName: string;
  readonly accountView: SpaceAccountView;
  readonly isDark: boolean;
  readonly busy?: boolean;
  readonly onClose: () => void;
  readonly onPickAccount: (spaceId: number, selected: { device: string; instanceId: string } | null) => void;
  readonly onSignInAccount: (account: DialAccountInfo) => void;
  readonly onAddNewAccount: (spaceId: number) => void;
  readonly onShareAccount: (spaceId: number, option: ShareableAccountOption) => void;
  readonly ui?: AgentsMobileUiKit;
}

const SUN = "#FFB84D";
const SUN_INK = "#1B1712";

function CheckTick({ ui }: { readonly ui: AgentsMobileUiKit }) {
  const { Path, Svg, View } = ui;
  return (
    <View
      style={{
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: SUN,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
        <Path d="M5 12.5 9.5 17 19 7.5" stroke={SUN_INK} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

/**
 * Pure sheet body rendered inside `ProviderAccountSheet` and directly in UI tests.
 * Covers single-Space selection, multi-Space grouped selection, signed-out inline Sign in,
 * and Add-provider-to-Space (`Sign in to an account` / `Share <Account>`).
 */
export function ProviderAccountSheetContent({
  mode,
  agentName,
  accountView,
  isDark,
  busy = false,
  onPickAccount,
  onSignInAccount,
  onAddNewAccount,
  onShareAccount,
  ui: uiOverride,
}: Omit<ProviderAccountSheetProps, "visible" | "onClose">) {
  const host = useOptionalAgentsMobileHost();
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("ProviderAccountSheetContent requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const { hairlineWidth } = resolveAgentsMobileTheme(ui.theme);
  const { Pressable, Text, View } = ui;

  const ink = isDark ? "#F5F2EC" : "#1B1712";
  const muted = isDark ? "#B2ABA1" : "#645B50";
  const line = isDark ? "rgba(255, 248, 238, 0.1)" : "rgba(40, 28, 12, 0.09)";
  const well = isDark ? "rgba(255, 248, 238, 0.08)" : "rgba(40, 28, 12, 0.07)";
  const bar = isDark ? "rgba(245, 242, 236, 0.34)" : "rgba(27, 23, 18, 0.28)";

  if (mode === "add") {
    const space = accountView.targetSpace;
    return (
      <View testID="provider-add-sheet">
        <View style={{ width: 38, height: 5, borderRadius: 9, alignSelf: "center", marginBottom: 16, backgroundColor: bar }} />
        <Text
          accessibilityRole="header"
          style={{ fontSize: 21, lineHeight: 26, fontWeight: "600", letterSpacing: -0.6, paddingHorizontal: 24, color: ink }}
        >
          {`Add ${accountView.providerLabel} to ${space.name}`}
        </Text>
        <Text style={{ fontSize: 15, lineHeight: 20, paddingHorizontal: 24, paddingTop: 4, paddingBottom: 10, color: muted }}>
          {`${space.name} has no ${accountView.providerLabel} account yet.`}
        </Text>

        <Pressable
          testID="add-sheet-sign-in"
          disabled={busy}
          onPress={() => onAddNewAccount(space.id)}
          accessibilityRole="button"
          style={({ pressed }) => ({
            minHeight: 62,
            paddingHorizontal: 24,
            paddingVertical: 10,
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
            opacity: pressed ? 0.72 : 1,
          })}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 16.5, lineHeight: 22, fontWeight: "600", color: ink }}>Sign in to an account</Text>
            <Text style={{ fontSize: 14, lineHeight: 19, marginTop: 2, color: muted }}>{`Only ${space.name} will use it`}</Text>
          </View>
        </Pressable>

        {accountView.shareableFromOtherSpaces.map((option) => (
          <Pressable
            key={accountKey(option.device, option.instanceId)}
            testID={`add-sheet-share-${option.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
            disabled={busy}
            onPress={() => onShareAccount(space.id, option)}
            accessibilityRole="button"
            style={({ pressed }) => ({
              minHeight: 62,
              paddingHorizontal: 24,
              paddingVertical: 10,
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              borderTopWidth: hairlineWidth,
              borderTopColor: line,
              opacity: pressed ? 0.72 : 1,
            })}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 16.5, lineHeight: 22, fontWeight: "600", color: ink }}>{`Share ${option.name}`}</Text>
              <Text style={{ fontSize: 14, lineHeight: 19, marginTop: 2, color: muted }}>{`${space.name} chats will use it up too`}</Text>
            </View>
          </Pressable>
        ))}
      </View>
    );
  }

  const multi = accountView.multiSpace;
  return (
    <View testID="provider-account-sheet">
      <View style={{ width: 38, height: 5, borderRadius: 9, alignSelf: "center", marginBottom: 16, backgroundColor: bar }} />
      <Text
        accessibilityRole="header"
        style={{ fontSize: 21, lineHeight: 26, fontWeight: "600", letterSpacing: -0.6, paddingHorizontal: 24, color: ink }}
      >
        {multi ? `${accountView.providerLabel} accounts` : `${accountView.providerLabel} account`}
      </Text>
      <Text style={{ fontSize: 15, lineHeight: 20, paddingHorizontal: 24, paddingTop: 4, paddingBottom: 10, color: muted }}>
        {multi ? "Each Space only uses its own." : `When one runs out, ${agentName} uses another.`}
      </Text>

      {accountView.spaces.map((spaceGroup) => {
        const showAuto = spaceGroup.accounts.length > 1;
        const autoChecked = spaceGroup.pinnedKey === null;
        const autoSub = spaceGroup.activeAccount
          ? spaceGroup.pinnedKey
            ? "Picks one with room"
            : `On ${spaceGroup.activeAccount.name} now`
          : "None has room now";

        return (
          <View key={spaceGroup.spaceId} testID={`account-sheet-space-${spaceGroup.spaceId}`}>
            {multi ? (
              <Text
                style={{
                  fontSize: 13.5,
                  lineHeight: 18,
                  fontWeight: "600",
                  paddingHorizontal: 24,
                  paddingTop: 14,
                  paddingBottom: 2,
                  color: muted,
                }}
              >
                {`${spaceGroup.spaceName} Space`}
              </Text>
            ) : null}

            <View accessibilityRole={showAuto ? "radiogroup" : undefined} accessibilityLabel={spaceGroup.spaceName}>
              {spaceGroup.accounts.length === 0 ? (
                <Pressable
                  testID={`account-sheet-add-${spaceGroup.spaceId}`}
                  disabled={busy}
                  onPress={() => onAddNewAccount(spaceGroup.spaceId)}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    minHeight: 62,
                    paddingHorizontal: 24,
                    paddingVertical: 10,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 14,
                    opacity: pressed ? 0.72 : 1,
                  })}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 16.5, lineHeight: 22, fontWeight: "600", color: ink }}>
                      {`Add ${accountView.providerLabel} to ${spaceGroup.spaceName}`}
                    </Text>
                    <Text style={{ fontSize: 14, lineHeight: 19, marginTop: 2, color: muted }}>
                      {`Sign in to use ${accountView.providerLabel} in ${spaceGroup.spaceName}`}
                    </Text>
                  </View>
                </Pressable>
              ) : null}

              {showAuto ? (
                <Pressable
                  testID={`account-option-${spaceGroup.spaceId}-auto`}
                  disabled={busy}
                  onPress={() => onPickAccount(spaceGroup.spaceId, null)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: autoChecked }}
                  style={({ pressed }) => ({
                    minHeight: 62,
                    paddingHorizontal: 24,
                    paddingVertical: 10,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 14,
                    opacity: pressed ? 0.72 : 1,
                  })}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 16.5, lineHeight: 22, fontWeight: "600", color: ink }}>Automatic</Text>
                    <Text style={{ fontSize: 14, lineHeight: 19, marginTop: 2, color: muted }}>{autoSub}</Text>
                  </View>
                  {autoChecked ? <CheckTick ui={ui} /> : null}
                </Pressable>
              ) : null}

              {spaceGroup.accounts.map((acct, index) => {
                const key = accountKey(acct.device, acct.instanceId);
                const checked = spaceGroup.pinnedKey === key;
                const needsTopRule = showAuto || index > 0;
                const ruleStyle = needsTopRule ? { borderTopWidth: hairlineWidth, borderTopColor: line } : undefined;

                if (acct.signedOut) {
                  return (
                    <View
                      key={key}
                      testID={`account-option-signed-out-${index}`}
                      style={[
                        {
                          minHeight: 62,
                          paddingHorizontal: 24,
                          paddingVertical: 10,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 14,
                        },
                        ruleStyle,
                      ]}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={{ fontSize: 16.5, lineHeight: 22, fontWeight: "600", color: ink }}>
                          {acct.name}
                        </Text>
                        <Text style={{ fontSize: 14, lineHeight: 19, marginTop: 2, color: muted }}>Signed out</Text>
                      </View>
                      <Pressable
                        testID={`account-signin-pill-${index}`}
                        disabled={busy}
                        onPress={() => onSignInAccount(acct)}
                        accessibilityRole="button"
                        accessibilityLabel={`Sign in to ${acct.name}`}
                        style={({ pressed }) => ({
                          minHeight: 44,
                          paddingHorizontal: 16,
                          borderRadius: 999,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: well,
                          opacity: pressed ? 0.72 : 1,
                        })}
                      >
                        <Text style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600", color: ink }}>Sign in</Text>
                      </Pressable>
                    </View>
                  );
                }

                if (spaceGroup.accounts.length < 2) {
                  return (
                    <View
                      key={key}
                      testID={`account-option-single-${spaceGroup.spaceId}`}
                      style={[
                        {
                          minHeight: 62,
                          paddingHorizontal: 24,
                          paddingVertical: 10,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 14,
                        },
                        ruleStyle,
                      ]}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={{ fontSize: 16.5, lineHeight: 22, fontWeight: "600", color: ink }}>
                          {acct.name}
                        </Text>
                        <Text style={{ fontSize: 14, lineHeight: 19, marginTop: 2, color: muted }}>{acct.roomLabel}</Text>
                      </View>
                    </View>
                  );
                }

                return (
                  <Pressable
                    key={key}
                    testID={`account-option-${spaceGroup.spaceId}-${index}`}
                    disabled={busy}
                    onPress={() => onPickAccount(spaceGroup.spaceId, { device: acct.device, instanceId: acct.instanceId })}
                    accessibilityRole="radio"
                    accessibilityState={{ checked }}
                    style={({ pressed }) => [
                      {
                        minHeight: 62,
                        paddingHorizontal: 24,
                        paddingVertical: 10,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 14,
                        opacity: pressed ? 0.72 : 1,
                      },
                      ruleStyle,
                    ]}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontSize: 16.5, lineHeight: 22, fontWeight: "600", color: ink }}>
                        {acct.name}
                      </Text>
                      <Text style={{ fontSize: 14, lineHeight: 19, marginTop: 2, color: muted }}>{acct.roomLabel}</Text>
                    </View>
                    {checked ? <CheckTick ui={ui} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Modal bottom sheet wrapping `ProviderAccountSheetContent` with scrim dismiss. */
export function ProviderAccountSheet({ visible, onClose, isDark, ui: uiOverride, ...rest }: ProviderAccountSheetProps) {
  const host = useOptionalAgentsMobileHost();
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("ProviderAccountSheet requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const insets = useAgentsSafeAreaInsets(ui);
  const { Modal, Pressable, ScrollView, View } = ui;
  const sheetBg = isDark ? "#211E1B" : "#FFFFFF";
  const scrim = isDark ? "rgba(0, 0, 0, 0.6)" : "rgba(40, 28, 12, 0.34)";

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close sheet"
          onPress={onClose}
          style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: scrim }}
        />
        <View
          style={{
            maxHeight: "88%",
            borderTopLeftRadius: 30,
            borderTopRightRadius: 30,
            paddingTop: 10,
            overflow: "hidden",
            backgroundColor: sheetBg,
            paddingBottom: Math.max(insets.bottom, 20) + 14,
          }}
        >
          <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
            <ProviderAccountSheetContent isDark={isDark} ui={ui} {...rest} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
