import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  BOT_BODY_GRADIENT_GEOMETRY,
  BOT_BODY_RADIUS,
  BOT_CAST,
  BOT_DOT_RADIUS,
  BOT_FACE_INK,
  BOT_FACE_SPARK,
  BOT_FLOOR_CLIP_RECT,
  BOT_HAPPY_EYES_PATH,
  BOT_MOTION_VIEW_BOX,
  BOT_VIEW_BOX,
  SPACE_BUN_LEFT_PATH,
  SPACE_BUN_RIGHT_PATH,
  advanceThinkingRig,
  botGradients,
  createThinkingRig,
  dotMatrix,
  eyeMatrix,
  formatMatrixSvg,
  hairMatrix,
  isSpaceBunsStyle,
  resolveBotIcon,
  rigMatrix,
  sampleThinkingFrame,
  setThinkingRigPhase,
  staticThinkingFrame,
  translateMatrix,
  type BotHairstyleCode,
  type ThinkingFrame,
  type ThinkingMoveCode,
  type ThinkingPhase,
  type ThinkingRigState,
} from "../icons/index.js";
import type { CastRole } from "./TeammateAvatar.js";
import { resolveAgentsMobileTheme, useAgentsReducedMotion, useOptionalAgentsMobileHost, type AgentsMobileUiKit } from "./types.js";

export interface LivingHairBotProps {
  readonly role: CastRole;
  readonly hairstyle?: BotHairstyleCode;
  readonly name: string;
  /** Character viewport size in points (46 solo, 42 pair, 38 triple). */
  readonly size?: number;
  /** Outer orb frame size in points. */
  readonly orbSize?: number;
  /** Index in the waiting cast for staggered move seeds. */
  readonly index?: number;
  /** Phase: `"thinking"` (character moves), `"typing"` (plain dots), `"done"` (happy settle). */
  readonly phase?: ThinkingPhase;
  /** Convenience alias for `phase="done"`. */
  readonly happy?: boolean;
  /** Renders a calm static character inside compact badges. */
  readonly still?: boolean;
  /** Pauses animation playback when off screen, unfocused, or covered. */
  readonly paused?: boolean;
  /** Optional explicit move override for tests and previews. */
  readonly initialMove?: ThinkingMoveCode;
  /** Optional initial move clock offset in seconds for deterministic pose seeding. */
  readonly clockOffset?: number;
  /** Optional ambient aura ring. */
  readonly showAura?: boolean;
  readonly testID?: string;
  readonly ui?: AgentsMobileUiKit;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, "") || "lhb";
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = Number.parseInt(clean.slice(0, 2), 16) || 0;
  const g = Number.parseInt(clean.slice(2, 4), 16) || 0;
  const b = Number.parseInt(clean.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function hairBotPalette(
  role: CastRole,
  scheme: "light" | "dark",
): {
  aura: string;
  auraSoft: string;
  ring: string;
  dot: string;
  badgeBg: string;
  badgeLine: string;
} {
  const dark = scheme === "dark";
  if (role === "lead") {
    return {
      aura: dark ? "rgba(255, 184, 77, 0.36)" : "rgba(255, 184, 77, 0.42)",
      auraSoft: dark ? "rgba(240, 138, 60, 0.13)" : "rgba(240, 138, 60, 0.18)",
      ring: dark ? "rgba(255, 184, 77, 0.40)" : "rgba(224, 148, 30, 0.36)",
      dot: "#FFB84D",
      badgeBg: dark ? "rgba(255, 184, 77, 0.14)" : "#FFF6E4",
      badgeLine: dark ? "rgba(255, 184, 77, 0.36)" : "rgba(224, 148, 30, 0.40)",
    };
  }
  if (role === "coder") {
    return {
      aura: dark ? "rgba(124, 196, 248, 0.30)" : "rgba(124, 196, 248, 0.38)",
      auraSoft: dark ? "rgba(63, 143, 219, 0.12)" : "rgba(63, 143, 219, 0.16)",
      ring: dark ? "rgba(124, 196, 248, 0.40)" : "rgba(47, 127, 203, 0.36)",
      dot: dark ? "#7CC4F8" : "#55AEF2",
      badgeBg: dark ? "rgba(124, 196, 248, 0.16)" : "#EAF5FE",
      badgeLine: dark ? "rgba(124, 196, 248, 0.40)" : "rgba(47, 127, 203, 0.36)",
    };
  }
  if (role === "scout") {
    return {
      aura: dark ? "rgba(185, 167, 248, 0.30)" : "rgba(185, 167, 248, 0.38)",
      auraSoft: dark ? "rgba(127, 105, 222, 0.12)" : "rgba(127, 105, 222, 0.16)",
      ring: dark ? "rgba(185, 167, 248, 0.42)" : "rgba(127, 105, 222, 0.38)",
      dot: dark ? "#B9A7F8" : "#927DE6",
      badgeBg: dark ? "rgba(185, 167, 248, 0.16)" : "#F2EEFE",
      badgeLine: dark ? "rgba(185, 167, 248, 0.42)" : "rgba(127, 105, 222, 0.36)",
    };
  }
  const member = BOT_CAST[role];
  return {
    aura: hexToRgba(member.disc, dark ? 0.32 : 0.4),
    auraSoft: hexToRgba(member.deep, dark ? 0.13 : 0.16),
    ring: hexToRgba(member.disc, dark ? 0.4 : 0.38),
    dot: member.disc,
    badgeBg: hexToRgba(member.disc, dark ? 0.15 : 0.18),
    badgeLine: hexToRgba(member.deep, dark ? 0.38 : 0.36),
  };
}

/**
 * Animated Hair Bot running shared `@opensecond/ext-agents/icons` motion rig over host-injected SVG primitives.
 * Zero direct `react-native-reanimated` or `react-native-svg` imports.
 */
export function LivingHairBot({
  role,
  hairstyle,
  name,
  size = 46,
  orbSize = 46,
  index = 0,
  phase,
  happy = false,
  still = false,
  paused = false,
  initialMove,
  clockOffset,
  showAura = false,
  testID,
  ui: uiOverride,
}: LivingHairBotProps) {
  const host = useOptionalAgentsMobileHost();
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("LivingHairBot requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const theme = resolveAgentsMobileTheme(ui.theme);
  const reduced = useAgentsReducedMotion(ui);
  const { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop, Svg, View } = ui;

  const uid = sanitizeId(useId());
  const resolved = resolveBotIcon({ role, hairstyle });
  const member = BOT_CAST[resolved.role];
  const gradients = botGradients(member.disc, member.deep);
  const [bodyTop, bodyMid, bodyBot] = gradients.body;
  const [hairTop, hairBot] = gradients.hair;
  const palette = hairBotPalette(resolved.role, theme.scheme);
  const activePhase: ThinkingPhase = phase ?? (happy ? "done" : "thinking");
  const isBuns = isSpaceBunsStyle(resolved.style);
  const shouldAnimate = !reduced && !still && !paused;

  const rigRef = useRef<ThinkingRigState | null>(null);
  const [frame, setFrame] = useState<ThinkingFrame>(() => {
    if (reduced || still) {
      return staticThinkingFrame(resolved.role, activePhase);
    }
    const initial = createThinkingRig(resolved.role, {
      phase: activePhase,
      initialMove,
      seed: 17 + index * 97,
      clockOffset,
    });
    rigRef.current = initial;
    return sampleThinkingFrame(initial);
  });

  const rigSeedKey = `${resolved.role}:${initialMove ?? ""}:${index}:${clockOffset ?? ""}`;
  const lastSeedKeyRef = useRef(rigSeedKey);

  useEffect(() => {
    if (reduced || still) {
      setFrame(staticThinkingFrame(resolved.role, activePhase));
      return;
    }
    if (lastSeedKeyRef.current !== rigSeedKey || !rigRef.current) {
      lastSeedKeyRef.current = rigSeedKey;
      const fresh = createThinkingRig(resolved.role, {
        phase: activePhase,
        initialMove,
        seed: 17 + index * 97,
        clockOffset,
      });
      rigRef.current = fresh;
      setFrame(sampleThinkingFrame(fresh));
      return;
    }
    setThinkingRigPhase(rigRef.current, activePhase);
    setFrame(sampleThinkingFrame(rigRef.current));
  }, [activePhase, clockOffset, index, initialMove, reduced, resolved.role, rigSeedKey, still]);

  useEffect(() => {
    if (!shouldAnimate) return undefined;
    let lastTime = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const dtSec = Math.min(0.1, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const rig = rigRef.current;
      if (!rig) return;
      advanceThinkingRig(rig, dtSec);
      setFrame(sampleThinkingFrame(rig));
    }, 33);
    return () => clearInterval(timer);
  }, [shouldAnimate]);

  const expanded = !still && !reduced;
  const svgSize = expanded ? size * (152 / 104) : size;
  const svgViewBox = expanded ? BOT_MOTION_VIEW_BOX : BOT_VIEW_BOX;
  const svgStyle = useMemo(
    () =>
      expanded
        ? {
            position: "absolute" as const,
            left: (orbSize - size) / 2 - size * (24 / 104),
            top: (orbSize - size) / 2 - size * (43 / 104),
          }
        : undefined,
    [expanded, orbSize, size],
  );

  const accessibilityLabel = activePhase === "done" ? `${name}, done` : activePhase === "typing" ? `${name}, typing` : `${name}, thinking`;

  const rigTransform = formatMatrixSvg(rigMatrix(frame));
  const hairTransform = formatMatrixSvg(hairMatrix(frame));
  const bun1Transform = formatMatrixSvg(translateMatrix(frame.bun1X, frame.bun1Y));
  const bun2Transform = formatMatrixSvg(translateMatrix(frame.bun2X, frame.bun2Y));
  const leftEyeTransform = formatMatrixSvg(eyeMatrix(frame.leftEye));
  const rightEyeTransform = formatMatrixSvg(eyeMatrix(frame.rightEye));
  const happyTransform = formatMatrixSvg(translateMatrix(frame.happyTx, frame.happyTy));
  const dot2Transform = formatMatrixSvg(dotMatrix(frame.dot2));
  const dot3Transform = formatMatrixSvg(dotMatrix(frame.dot3));
  const showStaticDots = reduced && activePhase === "typing";

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={{
        alignItems: "center",
        justifyContent: "center",
        overflow: "visible",
        width: orbSize,
        height: orbSize,
      }}
    >
      {showAura ? (
        <>
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              left: -4,
              top: -4,
              right: -4,
              bottom: -4,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Svg width={orbSize + 8} height={orbSize + 8} viewBox="0 0 100 100">
              <Defs>
                {RadialGradient ? (
                  <RadialGradient id={`${uid}-aura`} cx="50%" cy="50%" r="50%">
                    <Stop offset="0" stopColor={palette.aura} />
                    <Stop offset="0.55" stopColor={palette.auraSoft} />
                    <Stop offset="0.76" stopColor={palette.auraSoft} stopOpacity={0} />
                  </RadialGradient>
                ) : (
                  <LinearGradient id={`${uid}-aura`} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={palette.aura} />
                    <Stop offset="1" stopColor={palette.auraSoft} stopOpacity={0} />
                  </LinearGradient>
                )}
              </Defs>
              <Circle cx={50} cy={50} r={50} fill={`url(#${uid}-aura)`} />
            </Svg>
          </View>
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              right: 0,
              bottom: 0,
              borderWidth: 1,
              borderColor: palette.ring,
              borderRadius: orbSize / 2,
            }}
          />
        </>
      ) : null}

      <View pointerEvents="none" style={svgStyle}>
        <Svg width={svgSize} height={svgSize} viewBox={svgViewBox}>
          <Defs>
            <ClipPath id={`${uid}-floor`}>
              <Rect
                x={BOT_FLOOR_CLIP_RECT.x}
                y={BOT_FLOOR_CLIP_RECT.y}
                width={BOT_FLOOR_CLIP_RECT.width}
                height={BOT_FLOOR_CLIP_RECT.height}
              />
            </ClipPath>
            {RadialGradient ? (
              <RadialGradient
                id={`${uid}-body`}
                cx={BOT_BODY_GRADIENT_GEOMETRY.cx}
                cy={BOT_BODY_GRADIENT_GEOMETRY.cy}
                rx={BOT_BODY_GRADIENT_GEOMETRY.r}
                ry={BOT_BODY_GRADIENT_GEOMETRY.r}
                fx={BOT_BODY_GRADIENT_GEOMETRY.cx}
                fy={BOT_BODY_GRADIENT_GEOMETRY.cy}
              >
                <Stop offset="0" stopColor={bodyTop} />
                <Stop offset="0.5" stopColor={bodyMid} />
                <Stop offset="1" stopColor={bodyBot} />
              </RadialGradient>
            ) : (
              <LinearGradient id={`${uid}-body`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={bodyTop} />
                <Stop offset="0.5" stopColor={bodyMid} />
                <Stop offset="1" stopColor={bodyBot} />
              </LinearGradient>
            )}
            <LinearGradient id={`${uid}-hair`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={hairTop} />
              <Stop offset="1" stopColor={hairBot} />
            </LinearGradient>
          </Defs>

          <G clipPath={!reduced && !still && frame.clipFloor ? `url(#${uid}-floor)` : undefined}>
            <G transform={dot2Transform} opacity={showStaticDots ? 0.72 : frame.dot2.visible ? 1 : 0}>
              <Circle r={BOT_DOT_RADIUS} fill={`url(#${uid}-body)`} />
            </G>
            <G transform={dot3Transform} opacity={showStaticDots ? 0.48 : frame.dot3.visible ? 1 : 0}>
              <Circle r={BOT_DOT_RADIUS} fill={`url(#${uid}-body)`} />
            </G>
            <G transform={rigTransform}>
              <G transform={hairTransform} opacity={frame.hairOpacity}>
                {isBuns ? (
                  <>
                    <G transform={bun1Transform}>
                      <Path d={SPACE_BUN_LEFT_PATH} fill={`url(#${uid}-hair)`} />
                    </G>
                    <G transform={bun2Transform}>
                      <Path d={SPACE_BUN_RIGHT_PATH} fill={`url(#${uid}-hair)`} />
                    </G>
                  </>
                ) : (
                  <Path d={resolved.hairstyle.path} fill={`url(#${uid}-hair)`} />
                )}
              </G>
              <Circle r={BOT_BODY_RADIUS} fill={`url(#${uid}-body)`} />
              <G transform={leftEyeTransform} opacity={frame.leftEye.opacity}>
                {Ellipse ? <Ellipse rx={5.2} ry={6.6} fill={BOT_FACE_INK} /> : <Circle r={5.6} fill={BOT_FACE_INK} />}
                <Circle cx={-1.7} cy={-2.6} r={1.86} fill={BOT_FACE_SPARK} />
              </G>
              <G transform={rightEyeTransform} opacity={frame.rightEye.opacity}>
                {Ellipse ? <Ellipse rx={5.2} ry={6.6} fill={BOT_FACE_INK} /> : <Circle r={5.6} fill={BOT_FACE_INK} />}
                <Circle cx={-1.7} cy={-2.6} r={1.86} fill={BOT_FACE_SPARK} />
              </G>
              <G transform={happyTransform} opacity={frame.happyOpacity}>
                <Path
                  testID={activePhase === "done" ? (testID ? `${testID}-happy-eyes` : "living-hair-bot-happy-eyes") : undefined}
                  d={BOT_HAPPY_EYES_PATH}
                  stroke={BOT_FACE_INK}
                  strokeWidth={3.6}
                  strokeLinecap="round"
                  fill="none"
                />
              </G>
            </G>
          </G>
        </Svg>
      </View>
    </View>
  );
}
