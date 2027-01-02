import { BOT_CAST, BOT_FACE_INK, BOT_VIEW_BOX } from "../icons/index.js";
import { helperHueColor, type HelperGlyph } from "./agentSurfaces.js";
import { MAIN_AGENT_ID, liveRowText } from "./liveAgents.js";
import { CastFace, castRoleFor } from "./TeammateAvatar.js";
import { resolveAgentsMobileTheme, useOptionalAgentsMobileHost, type AgentsMobileUiKit } from "./types.js";

const GRID = [0, 1, 2] as const;
const CUTOUT = 2;
const STACK_OVERLAP = 6;
const STATIC_TYPING_OPACITIES = [0.4, 0.7, 1] as const;

function useUi(override?: AgentsMobileUiKit): AgentsMobileUiKit {
  const host = useOptionalAgentsMobileHost();
  const ui = override ?? host?.ui;
  if (!ui) {
    throw new Error("AgentMarks components require an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  return ui;
}

/** The quiet dotted live mark: a 3×3 grid indicating active work. */
export function LiveMark({ working = true, ui: uiOverride }: { readonly working?: boolean; readonly ui?: AgentsMobileUiKit }) {
  const ui = useUi(uiOverride);
  const { colors } = resolveAgentsMobileTheme(ui.theme);
  const { View } = ui;
  return (
    <View
      style={{ width: 18, height: 18, justifyContent: "space-between", padding: 2 }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {GRID.map((row) => (
        <View key={row} style={{ flexDirection: "row", justifyContent: "space-between" }}>
          {GRID.map((col) => (
            <View
              key={col}
              style={{
                width: 3,
                height: 3,
                borderRadius: 1.5,
                backgroundColor: working ? colors.text : colors.textTertiary,
                opacity: working ? 0.35 + ((row + col) % 3) * 0.25 : 0.5,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

/** A quiet ring around an Agent's emblem while it runs a live turn. */
export function ActivityRing({
  size,
  reduced = false,
  ui: uiOverride,
}: {
  readonly size: number;
  readonly reduced?: boolean;
  readonly ui?: AgentsMobileUiKit;
}) {
  const ui = useUi(uiOverride);
  const { colors } = resolveAgentsMobileTheme(ui.theme);
  const { View } = ui;
  const ring = size + 6;
  return (
    <View
      testID="agent-activity-ring"
      pointerEvents="none"
      style={{
        position: "absolute",
        borderWidth: 1.25,
        width: ring,
        height: ring,
        borderRadius: ring / 2,
        left: -3,
        top: -3,
        borderColor: colors.textSecondary,
        opacity: reduced ? 0.5 : 0.72,
      }}
    />
  );
}

/** An Agent's compact emblem: its official character icon on a soft tinted disc, with a ring while active. */
export function AgentEmblem({
  id,
  name,
  size = 18,
  active = false,
  ui: uiOverride,
}: {
  readonly id: string;
  readonly name: string;
  readonly size?: number;
  readonly active?: boolean;
  readonly ui?: AgentsMobileUiKit;
}) {
  const ui = useUi(uiOverride);
  const { scheme } = resolveAgentsMobileTheme(ui.theme);
  const { Svg, View } = ui;
  const role = castRoleFor({ id, name, lead: id === MAIN_AGENT_ID });
  const member = BOT_CAST[role];
  const bg = scheme === "dark" ? `${member.disc}26` : `${member.disc}33`;
  const iconSize = Math.round(size * 0.9);
  return (
    <View testID={`agent-emblem-${id}`} style={{ width: size, height: size }} importantForAccessibility="no-hide-descendants">
      {active ? <ActivityRing size={size} ui={ui} /> : null}
      <View
        style={{
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
        }}
      >
        <Svg
          width={iconSize}
          height={iconSize}
          viewBox={BOT_VIEW_BOX}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <CastFace role={role} ink={{ fill: member.disc, deep: member.deep, eye: BOT_FACE_INK, asleep: false }} centered={false} ui={ui} />
        </Svg>
      </View>
    </View>
  );
}

/** Initials sized to sit crisply inside a disc: two letters a touch smaller and tighter than one. */
export function initialsStyle(initials: string, size: number): { fontSize: number; lineHeight: number; letterSpacing: number } {
  const pair = [...initials].length > 1;
  return {
    fontSize: pair ? Math.max(8, Math.round(size * 0.4)) : Math.max(9, Math.round(size * 0.5)),
    lineHeight: size,
    letterSpacing: pair ? -0.3 : 0,
  };
}

/** An Agent's face in an overlapping stack with a 2pt cutout border. */
export function StackedFace({
  id,
  name,
  size = 24,
  first = false,
  ui: uiOverride,
}: {
  readonly id: string;
  readonly name: string;
  readonly size?: number;
  readonly first?: boolean;
  readonly ui?: AgentsMobileUiKit;
}) {
  const ui = useUi(uiOverride);
  const { colors } = resolveAgentsMobileTheme(ui.theme);
  const { View } = ui;
  const outer = size + CUTOUT * 2;
  return (
    <View
      testID={`stacked-face-${id}`}
      style={{
        borderWidth: CUTOUT,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        width: outer,
        height: outer,
        borderRadius: outer / 2,
        borderColor: colors.background,
        marginLeft: first ? 0 : -STACK_OVERLAP,
      }}
    >
      <AgentEmblem id={id} name={name} size={size} ui={ui} />
    </View>
  );
}

/** The quiet `+N` disc that ends a stack of more faces than it shows. */
export function OverflowFace({
  count,
  size = 24,
  ui: uiOverride,
}: {
  readonly count: number;
  readonly size?: number;
  readonly ui?: AgentsMobileUiKit;
}) {
  const ui = useUi(uiOverride);
  const { colors } = resolveAgentsMobileTheme(ui.theme);
  const { Text, View } = ui;
  const outer = size + CUTOUT * 2;
  const label = `+${count}`;
  return (
    <View
      testID="stacked-face-overflow"
      style={{
        borderWidth: CUTOUT,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        width: outer,
        height: outer,
        borderRadius: outer / 2,
        borderColor: colors.background,
        marginLeft: -STACK_OVERLAP,
      }}
    >
      <View
        style={{
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.controlFill,
        }}
      >
        <Text tone="secondary" weight="600" style={initialsStyle(label, size)}>
          {label}
        </Text>
      </View>
    </View>
  );
}

/** Three monochrome typing dots. */
export function TypingDots({ ui: uiOverride }: { readonly ui?: AgentsMobileUiKit }) {
  const ui = useUi(uiOverride);
  const { colors } = resolveAgentsMobileTheme(ui.theme);
  const { View } = ui;
  return (
    <View
      testID="typing-dots"
      style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 12 }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {GRID.map((i) => (
        <View
          key={i}
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: colors.textSecondary,
            opacity: STATIC_TYPING_OPACITIES[i] ?? 0.7,
          }}
        />
      ))}
    </View>
  );
}

/** Plain muted phase word beside the live mark, or beside the working Agent's emblem and name. */
export function PhaseWord({
  label,
  agent,
  ui: uiOverride,
}: {
  readonly label: string;
  readonly agent?: { readonly id: string; readonly name: string } | null;
  readonly ui?: AgentsMobileUiKit;
}) {
  const ui = useUi(uiOverride);
  const { Text, View } = ui;
  if (agent) {
    return (
      <View
        testID="phase-word"
        style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
        accessibilityRole="text"
        accessibilityLabel={`Working: ${liveRowText(agent.name, label)}`}
        accessibilityLiveRegion="polite"
      >
        <AgentEmblem id={agent.id} name={agent.name} active ui={ui} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 0, flexShrink: 1, minWidth: 0 }}>
          <Text testID="phase-agent" variant="chat" weight="600" numberOfLines={1} style={{ flexShrink: 0, maxWidth: "60%" }}>
            {agent.name}
          </Text>
          <Text variant="chat" tone="tertiary">
            {" · "}
          </Text>
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            <Text variant="chat" tone="secondary" numberOfLines={1}>
              {label}
            </Text>
          </View>
        </View>
      </View>
    );
  }
  return (
    <View
      testID="phase-word"
      style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
      accessibilityRole="text"
      accessibilityLabel={`Working: ${label}`}
      accessibilityLiveRegion="polite"
    >
      <LiveMark ui={ui} />
      <View style={{ flexShrink: 1, minWidth: 0 }}>
        <Text variant="chat" tone="secondary" numberOfLines={1}>
          {label}
        </Text>
      </View>
    </View>
  );
}

/** A helper: a 28pt pill with its hue disc and glyph, then a plain status word. */
export function HelperChip({
  name,
  hue,
  glyph,
  status,
  ui: uiOverride,
}: {
  readonly name: string;
  readonly hue: number;
  readonly glyph: HelperGlyph;
  readonly status: string;
  readonly ui?: AgentsMobileUiKit;
}) {
  const ui = useUi(uiOverride);
  const { colors, hairlineWidth } = resolveAgentsMobileTheme(ui.theme);
  const { Icon, Text, View } = ui;
  return (
    <View
      testID="helper-chip"
      style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
      accessibilityLabel={`Helper ${name}, ${status}`}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          height: 28,
          maxWidth: 192,
          borderRadius: 999,
          borderWidth: hairlineWidth,
          paddingLeft: 6,
          paddingRight: 8,
          backgroundColor: colors.surfaceL3,
          borderColor: colors.border,
        }}
      >
        <View
          style={{
            width: 16,
            height: 16,
            borderRadius: 8,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: helperHueColor(colors, hue),
          }}
        >
          <Icon name={glyph} size={10} color={colors.background} />
        </View>
        <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
          {name}
        </Text>
      </View>
      <Text variant="footnote" tone="tertiary">
        {status}
      </Text>
    </View>
  );
}
