import { type HelperGlyph } from "./agentSurfaces.js";
import { type AgentsMobileUiKit } from "./types.js";
/** The quiet dotted live mark: a 3×3 grid indicating active work. */
export declare function LiveMark({ working, ui: uiOverride }: {
    readonly working?: boolean;
    readonly ui?: AgentsMobileUiKit;
}): import("react").JSX.Element;
/** A quiet ring around an Agent's emblem while it runs a live turn. */
export declare function ActivityRing({ size, reduced, ui: uiOverride, }: {
    readonly size: number;
    readonly reduced?: boolean;
    readonly ui?: AgentsMobileUiKit;
}): import("react").JSX.Element;
/** An Agent's compact emblem: its official character icon on a soft tinted disc, with a ring while active. */
export declare function AgentEmblem({ id, name, size, active, ui: uiOverride, }: {
    readonly id: string;
    readonly name: string;
    readonly size?: number;
    readonly active?: boolean;
    readonly ui?: AgentsMobileUiKit;
}): import("react").JSX.Element;
/** Initials sized to sit crisply inside a disc: two letters a touch smaller and tighter than one. */
export declare function initialsStyle(initials: string, size: number): {
    fontSize: number;
    lineHeight: number;
    letterSpacing: number;
};
/** An Agent's face in an overlapping stack with a 2pt cutout border. */
export declare function StackedFace({ id, name, size, first, ui: uiOverride, }: {
    readonly id: string;
    readonly name: string;
    readonly size?: number;
    readonly first?: boolean;
    readonly ui?: AgentsMobileUiKit;
}): import("react").JSX.Element;
/** The quiet `+N` disc that ends a stack of more faces than it shows. */
export declare function OverflowFace({ count, size, ui: uiOverride, }: {
    readonly count: number;
    readonly size?: number;
    readonly ui?: AgentsMobileUiKit;
}): import("react").JSX.Element;
/** Three monochrome typing dots. */
export declare function TypingDots({ ui: uiOverride }: {
    readonly ui?: AgentsMobileUiKit;
}): import("react").JSX.Element;
/** Plain muted phase word beside the live mark, or beside the working Agent's emblem and name. */
export declare function PhaseWord({ label, agent, ui: uiOverride, }: {
    readonly label: string;
    readonly agent?: {
        readonly id: string;
        readonly name: string;
    } | null;
    readonly ui?: AgentsMobileUiKit;
}): import("react").JSX.Element;
/** A helper: a 28pt pill with its hue disc and glyph, then a plain status word. */
export declare function HelperChip({ name, hue, glyph, status, ui: uiOverride, }: {
    readonly name: string;
    readonly hue: number;
    readonly glyph: HelperGlyph;
    readonly status: string;
    readonly ui?: AgentsMobileUiKit;
}): import("react").JSX.Element;
