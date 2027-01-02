import { useState } from "react";
import { DIAL_FEEL } from "./modelPickerDial.js";
import {
  resolveAgentsMobileTheme,
  triggerAgentsHaptic,
  useOptionalAgentsMobileHost,
  type AgentsMobileHost,
  type AgentsMobileLayoutEvent,
  type AgentsMobileUiKit,
} from "./types.js";

export interface QuickToDeepDialProps {
  readonly value: 0 | 1 | 2 | 3 | 4;
  readonly disabled?: boolean;
  readonly isDark: boolean;
  readonly onChange: (next: 0 | 1 | 2 | 3 | 4) => void;
  readonly testID?: string;
  readonly ui?: AgentsMobileUiKit;
  readonly host?: AgentsMobileHost;
}

const SUN = "#FFB84D";
const THUMB = 44;
const STOPS: readonly (0 | 1 | 2 | 3 | 4)[] = [0, 1, 2, 3, 4];

function clampStop(raw: number): 0 | 1 | 2 | 3 | 4 {
  const rounded = Math.round(raw);
  if (rounded <= 0) return 0;
  if (rounded >= 4) return 4;
  return rounded as 0 | 1 | 2 | 3 | 4;
}

/**
 * Tactile 5-stop Quick-to-Deep pill dial for the agent model picker.
 * Supports direct stop taps, host haptic detents, and screen-reader adjustable actions
 * without direct `react-native` PanResponder or `expo-haptics` imports.
 */
export function QuickToDeepDial({
  value,
  disabled = false,
  isDark,
  onChange,
  testID = "quick-to-deep-dial",
  ui: uiOverride,
  host: hostOverride,
}: QuickToDeepDialProps) {
  const ctxHost = useOptionalAgentsMobileHost(hostOverride);
  const ui = uiOverride ?? ctxHost?.ui;
  if (!ui) {
    throw new Error("QuickToDeepDial requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const { hairlineWidth } = resolveAgentsMobileTheme(ui.theme);
  const { Pressable, View } = ui;
  const [trackWidth, setTrackWidth] = useState(0);

  const commit = (next: 0 | 1 | 2 | 3 | 4) => {
    if (disabled || next === value) return;
    triggerAgentsHaptic(ctxHost, "select");
    onChange(next);
  };

  const onLayout = (event: AgentsMobileLayoutEvent) => {
    const w = event.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - trackWidth) > 0.5) setTrackWidth(w);
  };

  const usable = Math.max(0, trackWidth - THUMB);
  const thumbLeft = trackWidth > 0 ? (value / 4) * usable : undefined;
  const fillWidth: number | `${number}%` = thumbLeft !== undefined ? thumbLeft + THUMB : `${Math.max(14, (value / 4) * 100)}%`;
  const trackBg = isDark ? "rgba(255, 248, 238, 0.08)" : "rgba(40, 28, 12, 0.07)";
  const dotBg = isDark ? "#8F887E" : "#7A7065";

  return (
    <View
      testID={testID}
      onLayout={onLayout}
      accessibilityRole="adjustable"
      accessibilityLabel="Quick to deep"
      accessibilityValue={{ min: 0, max: 4, now: value, text: DIAL_FEEL[value] }}
      accessibilityActions={[
        { name: "increment", label: "Go deeper" },
        { name: "decrement", label: "Go quicker" },
      ]}
      onAccessibilityAction={(event) => {
        if (disabled) return;
        if (event.nativeEvent.actionName === "increment") commit(clampStop(value + 1));
        if (event.nativeEvent.actionName === "decrement") commit(clampStop(value - 1));
      }}
      style={{
        height: THUMB,
        width: "100%",
        borderRadius: 999,
        justifyContent: "center",
        position: "relative",
        overflow: "visible",
        backgroundColor: trackBg,
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          borderRadius: 999,
          backgroundColor: SUN,
          width: fillWidth,
        }}
      />

      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 10,
        }}
      >
        {STOPS.map((idx) => (
          <Pressable
            key={idx}
            testID={`${testID}-stop-${idx}`}
            disabled={disabled}
            onPress={() => commit(idx)}
            accessibilityRole="button"
            accessibilityLabel={DIAL_FEEL[idx]}
            accessibilityState={{ selected: idx === value }}
            style={{
              width: 28,
              height: THUMB,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <View
              style={{
                width: 5,
                height: 5,
                borderRadius: 2.5,
                backgroundColor: dotBg,
                opacity: idx <= value ? 0.55 : 0.85,
              }}
            />
          </Pressable>
        ))}
      </View>

      <View
        pointerEvents="none"
        testID={`${testID}-thumb`}
        style={[
          {
            position: "absolute",
            top: 0,
            width: THUMB,
            height: THUMB,
            borderRadius: THUMB / 2,
            backgroundColor: "#FFFFFF",
            shadowColor: "#000000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.32,
            shadowRadius: 6,
            elevation: 4,
            borderWidth: hairlineWidth,
            borderColor: "rgba(0, 0, 0, 0.08)",
          },
          thumbLeft !== undefined
            ? { left: thumbLeft }
            : {
                left: `${value * 25}%`,
                marginLeft: value === 0 ? 0 : value === 4 ? -THUMB : -THUMB / 2,
              },
        ]}
      />
    </View>
  );
}
