import { useState } from "react";
import { keyScript, textScript, typedChange } from "../model.js";
import type { BrowserMobileUiKit } from "./BrowserBar.js";

/** Keyboard relay row used while driving the remote browser from a mobile device. */
export function DriveKeys({ uiKit, run }: { readonly uiKit: BrowserMobileUiKit; readonly run: (script: string) => void }) {
  const { colors, radius, spacing, calloutFontSize } = uiKit.theme;
  const { View, Pressable, Text, TextInput, Icon } = uiKit;
  const [text, setText] = useState("");

  const change = (next: string) => {
    const { backspaces, text: added } = typedChange(text, next);
    for (let i = 0; i < backspaces; i += 1) run(keyScript("Backspace", "Backspace", 8));
    if (added) run(textScript(added));
    setText(next);
  };

  const keys: readonly { readonly label: string; readonly icon?: string; readonly key: readonly [string, string, number] }[] = [
    { label: "Tab", key: ["Tab", "Tab", 9] },
    { label: "Enter", key: ["Enter", "Enter", 13] },
    { label: "Esc", key: ["Escape", "Escape", 27] },
    { label: "Left", icon: "arrow-back", key: ["ArrowLeft", "ArrowLeft", 37] },
    { label: "Up", icon: "arrow-up", key: ["ArrowUp", "ArrowUp", 38] },
    { label: "Down", icon: "arrow-down", key: ["ArrowDown", "ArrowDown", 40] },
    { label: "Right", icon: "arrow-forward", key: ["ArrowRight", "ArrowRight", 39] },
  ];

  return (
    <View style={{ gap: spacing.sm }}>
      <TextInput
        value={text}
        onChangeText={change}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        onSubmitEditing={() => {
          run(keyScript("Enter", "Enter", 13));
          setText("");
        }}
        submitBehavior="submit"
        placeholder="Type into the page"
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel="Type into the page"
        style={{
          minHeight: 40,
          paddingHorizontal: spacing.md,
          borderRadius: radius.sm,
          color: colors.text,
          backgroundColor: colors.surfaceRaised,
          ...(calloutFontSize !== undefined ? { fontSize: calloutFontSize } : {}),
        }}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
        {keys.map((k) => (
          <Pressable
            key={k.label}
            onPress={() => run(keyScript(k.key[0], k.key[1], k.key[2]))}
            accessibilityRole="button"
            accessibilityLabel={k.label}
            style={({ pressed }) => ({
              minWidth: 44,
              height: 36,
              paddingHorizontal: 10,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: radius.sm,
              backgroundColor: pressed ? colors.border : colors.surfaceRaised,
            })}
          >
            {k.icon ? <Icon name={k.icon} size={16} color={colors.text} /> : <Text variant="footnote">{k.label}</Text>}
          </Pressable>
        ))}
      </View>
    </View>
  );
}
