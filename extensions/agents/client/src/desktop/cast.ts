import {
  BOT_CAST,
  BOT_CAST_ROLES,
  BOT_FACE_INK,
  BOT_FACE_SPARK,
  SIGNATURE_HAIRSTYLES,
  resolveCoreBotIcon,
  resolveCoreBotPreset,
  resolveCoreBotRole,
  type BotCastRole,
  type BotDesignRole,
  type BotGradientStops,
  type BotHairstyle,
  type BotHairstyleCode,
} from "../icons/index.js";

export {
  SIGNATURE_HAIRSTYLES,
  resolveCoreBotIcon as resolveBotIcon,
  resolveCoreBotPreset as resolveBotPreset,
  resolveCoreBotRole as resolveBotRole,
  type BotDesignRole,
  type BotGradientStops,
  type BotHairstyle,
  type BotHairstyleCode,
};

/**
 * The cast: five teammates drawn from the official OpenSecond character set. Each role pairs a signature colour with
 * its default hairstyle from the 25-style library, matching desktop, mobile, and web in every theme.
 */
export type TeammateRole = BotCastRole;

export interface TeammateCastMember {
  /** What the teammate is called when nobody has named it. */
  label: string;
  /** Corresponding role name used by the website and design presets. */
  designRole: BotDesignRole;
  /** The disc. */
  disc: string;
  /** The hairstyle, hands, and marks it makes (thinking dots, a question, sleep). */
  deep: string;
  /** Soft accent tint from the official palette. */
  hint: string;
  /** Signature hairstyle code for this role. */
  style: BotHairstyleCode;
  /** SVG path for this role's signature hairstyle, drawn behind the disc. */
  hairPath: string;
  /** Gradient stop triplets/pairs matching the official vector exports. */
  gradients: BotGradientStops;
}

export const TEAMMATE_ROLES: readonly TeammateRole[] = BOT_CAST_ROLES;

function toCastMember(role: TeammateRole): TeammateCastMember {
  const member = BOT_CAST[role];
  const hairstyle = SIGNATURE_HAIRSTYLES[role];
  return {
    label: member.label,
    designRole: member.designRole,
    disc: member.disc,
    deep: member.deep,
    hint: member.hint,
    style: member.defaultStyle,
    hairPath: hairstyle.path,
    gradients: member.gradients,
  };
}

export const TEAMMATE_CAST: Readonly<Record<TeammateRole, TeammateCastMember>> = {
  lead: toCastMember("lead"),
  coder: toCastMember("coder"),
  scout: toCastMember("scout"),
  everyday: toCastMember("everyday"),
  guard: toCastMember("guard"),
};

/** The eyes and closed-eye strokes. */
export const TEAMMATE_FACE_INK = BOT_FACE_INK;

/** The glint in each eye. */
export const TEAMMATE_FACE_SPARK = BOT_FACE_SPARK;

/**
 * Which character of the cast draws a teammate. The main assistant is always the Lead; a teammate matching a cast
 * role, design role, or preset uses that character; anyone else keeps the same character for the same id.
 */
export function castRoleFor(
  agent: { id: string; name?: string | null; principal?: string | null; preset?: string | null } | null | undefined,
): TeammateRole {
  return resolveCoreBotRole(agent);
}

/** A teammate's tile tint: its colour washed into the tile ground (the wash is off by night). */
export function castTileBackground(role: TeammateRole): string {
  return `color-mix(in srgb, ${TEAMMATE_CAST[role].disc} var(--eh-cast-tint), var(--eh-cast-tile))`;
}

export type MentionChipRole = TeammateRole | "human";
export type MentionPresence = "online" | "busy" | "waiting";

export interface MentionToneTokens {
  fill: string;
  userFill: string;
  hoverFill: string;
  border: string;
  borderStrong: string;
  ink: string;
}

export interface MentionPaletteEntry {
  disc: string;
  deep: string;
  light: MentionToneTokens;
  dark: MentionToneTokens;
}

/** Warm Light & Evening Dark accent-tinted chip tokens (WCAG AA >= 4.5:1 ink contrast on every role). */
export const MENTION_CHIP_PALETTE: Readonly<Record<MentionChipRole, MentionPaletteEntry>> = {
  lead: {
    disc: TEAMMATE_CAST.lead.disc,
    deep: TEAMMATE_CAST.lead.deep,
    light: {
      fill: "rgba(255,184,77,0.18)",
      userFill: "rgba(255,184,77,0.22)",
      hoverFill: "rgba(255,184,77,0.24)",
      border: "rgba(240,138,60,0.24)",
      borderStrong: "rgba(240,138,60,0.40)",
      ink: "#7A4600",
    },
    dark: {
      fill: "rgba(255,184,77,0.16)",
      userFill: "rgba(255,184,77,0.20)",
      hoverFill: "rgba(255,184,77,0.22)",
      border: "rgba(255,184,77,0.30)",
      borderStrong: "rgba(255,184,77,0.46)",
      ink: "#FFD58E",
    },
  },
  coder: {
    disc: TEAMMATE_CAST.coder.disc,
    deep: TEAMMATE_CAST.coder.deep,
    light: {
      fill: "rgba(124,196,248,0.20)",
      userFill: "rgba(124,196,248,0.24)",
      hoverFill: "rgba(124,196,248,0.26)",
      border: "rgba(63,143,219,0.24)",
      borderStrong: "rgba(63,143,219,0.40)",
      ink: "#15528A",
    },
    dark: {
      fill: "rgba(124,196,248,0.17)",
      userFill: "rgba(124,196,248,0.21)",
      hoverFill: "rgba(124,196,248,0.23)",
      border: "rgba(124,196,248,0.30)",
      borderStrong: "rgba(124,196,248,0.46)",
      ink: "#A8DBFC",
    },
  },
  scout: {
    disc: TEAMMATE_CAST.scout.disc,
    deep: TEAMMATE_CAST.scout.deep,
    light: {
      fill: "rgba(185,167,248,0.20)",
      userFill: "rgba(185,167,248,0.24)",
      hoverFill: "rgba(185,167,248,0.26)",
      border: "rgba(127,105,222,0.24)",
      borderStrong: "rgba(127,105,222,0.40)",
      ink: "#4A34A3",
    },
    dark: {
      fill: "rgba(185,167,248,0.18)",
      userFill: "rgba(185,167,248,0.22)",
      hoverFill: "rgba(185,167,248,0.24)",
      border: "rgba(185,167,248,0.30)",
      borderStrong: "rgba(185,167,248,0.46)",
      ink: "#D4C8FC",
    },
  },
  everyday: {
    disc: TEAMMATE_CAST.everyday.disc,
    deep: TEAMMATE_CAST.everyday.deep,
    light: {
      fill: "rgba(255,141,122,0.18)",
      userFill: "rgba(255,141,122,0.22)",
      hoverFill: "rgba(255,141,122,0.24)",
      border: "rgba(221,90,76,0.24)",
      borderStrong: "rgba(221,90,76,0.40)",
      ink: "#8F2F24",
    },
    dark: {
      fill: "rgba(255,141,122,0.17)",
      userFill: "rgba(255,141,122,0.21)",
      hoverFill: "rgba(255,141,122,0.23)",
      border: "rgba(255,141,122,0.30)",
      borderStrong: "rgba(255,141,122,0.46)",
      ink: "#FFB5A8",
    },
  },
  guard: {
    disc: TEAMMATE_CAST.guard.disc,
    deep: TEAMMATE_CAST.guard.deep,
    light: {
      fill: "rgba(127,217,174,0.20)",
      userFill: "rgba(127,217,174,0.24)",
      hoverFill: "rgba(127,217,174,0.26)",
      border: "rgba(54,169,122,0.24)",
      borderStrong: "rgba(54,169,122,0.40)",
      ink: "#145E3E",
    },
    dark: {
      fill: "rgba(127,217,174,0.17)",
      userFill: "rgba(127,217,174,0.21)",
      hoverFill: "rgba(127,217,174,0.23)",
      border: "rgba(127,217,174,0.30)",
      borderStrong: "rgba(127,217,174,0.46)",
      ink: "#A9EBD0",
    },
  },
  human: {
    disc: "#E7DFD1",
    deep: "#9A928B",
    light: {
      fill: "#F4EFE6",
      userFill: "#ECE5D8",
      hoverFill: "#EAE2D3",
      border: "rgba(154,146,139,0.28)",
      borderStrong: "rgba(154,146,139,0.44)",
      ink: "#1C1917",
    },
    dark: {
      fill: "#262420",
      userFill: "#302D28",
      hoverFill: "#33302B",
      border: "rgba(231,223,209,0.22)",
      borderStrong: "rgba(231,223,209,0.38)",
      ink: "#F7F4EE",
    },
  },
};

export const MENTION_TAG_COLORS: Readonly<Record<"light" | "dark", Readonly<Record<MentionChipRole, string>>>> = {
  dark: {
    lead: "#FFB84D",
    coder: "#7CC4F8",
    scout: "#B9A7F8",
    guard: "#7FD9AE",
    everyday: "#FF8D7A",
    human: "#A9CBF6",
  },
  light: {
    lead: "#8B4C04",
    coder: "#1E5296",
    scout: "#4A34A3",
    guard: "#15603C",
    everyday: "#8F2F24",
    human: "#1E5296",
  },
};

export function mentionTagColor(role: MentionChipRole, scheme: "light" | "dark"): string {
  return MENTION_TAG_COLORS[scheme][role];
}

export const MENTION_AVATAR_COLORS = {
  light: { ring: "#FFFFFF", humanBg: "#E7DFD1", humanInk: "#1C1917" },
  dark: { ring: "#1A1917", humanBg: "#34302A", humanInk: "#F7F4EE" },
} as const;

export function mentionPresenceColor(presence: MentionPresence, scheme: "light" | "dark"): string {
  if (presence === "waiting") return "#FFB84D";
  if (presence === "busy") return scheme === "dark" ? "#7CC4F8" : "#2F7FCB";
  return scheme === "dark" ? "#7FD3A3" : "#1F7A4D";
}
