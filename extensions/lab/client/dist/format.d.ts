import type { LabBadgeTone, LabNumber, LabReceipt, LabStage, LabVerdict } from "./model.js";
/** Human-readable label for each Lab pipeline stage. */
export declare const STAGE_LABEL: Record<LabStage, string>;
/** The pipeline, in reading order. */
export declare const PIPELINE: readonly LabStage[];
/** Formats a raw gate decision identifier into a human-readable pill label. */
export declare function decisionLabel(decision: string): string;
/** Derives a semantic badge tone from a receipt's decision, action, and anomaly flags. */
export declare function decisionTone(receipt: Pick<LabReceipt, "decision" | "acted" | "anomaly">): LabBadgeTone;
/** Maps a receipt number key to its display label. */
export declare function numberLabel(key: string): string;
/** Whether a number lives on the unit interval (so it gets a meter). */
export declare function isUnit(n: LabNumber): boolean;
/** Formats a single Lab receipt metric value according to its key's unit conventions. */
export declare function formatNumber(n: LabNumber): string;
/** Formats a 0..1 ratio as a percentage string, or an em dash when nullish. */
export declare function pct(value: number | null | undefined, digits?: number): string;
/** Formats a number to fixed decimal digits, or an em dash when nullish. */
export declare function fixed(value: number | null | undefined, digits?: number): string;
/** Formats an integer count using `en-US` grouping. */
export declare function count(value: number): string;
/** Formats a Unix epoch timestamp (in seconds) relative to `now` (in milliseconds). */
export declare function formatAt(epochSeconds: number, now?: number): string;
/** A selectable verdict chip offered on a Lab receipt. */
export interface VerdictChoice {
    verdict: LabVerdict;
    label: string;
}
/** The one-click labels a receipt offers: Wrong link where something was linked, Wrong revision where a belief was revised. */
export declare function verdictChoices(stage: LabStage): VerdictChoice[];
/** Human-readable label for each owner verdict. */
export declare const VERDICT_LABEL: Record<LabVerdict, string>;
