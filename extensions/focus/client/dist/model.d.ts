import type { FocusConfigUpdate, FocusConfigView, FocusExtractionMode, FocusExtractionStatusView, FocusReadingMode, FocusRoomStateResponse, FocusStepView } from "@opensecond/api-types";
import type { ClientLiveEvent } from "@opensecond/client-kernel/host";
/** Platform-neutral semantic tone for Focus status chips. */
export type FocusChipTone = "muted" | "warning" | "done";
/** What Focus is, in two plain lines. */
export declare const focusExplainer: readonly ["Focus keeps track of what you're working on in each channel.", "It follows your messages, task plans and anything you pin, so replies stay on track."];
/** The one action while Focus is off. */
export declare const turnOnFocus = "Turn on Focus";
/** The quiet link to where how Focus reads messages is chosen. */
export declare const builtinAiLinkLabel = "Uses Built-in AI & Privacy settings \u2192";
/** Where that link goes: the Privacy group, opened at its Built-in AI section. */
export declare const builtinAiPlace: {
    readonly group: "privacy";
    readonly focus: "builtin-ai";
};
/** A mode in effect as one of the four ways: an older server's `llm_structured` is a custom model. */
export declare function readingMode(mode: FocusExtractionMode): FocusReadingMode;
/** The label a way goes by. */
export declare function modeLabel(mode: FocusExtractionMode): string;
/** Whether Focus is on: the config and its status agree, and an older status without the flag counts as on. */
export declare function focusOn(config: Pick<FocusConfigView, "enabled" | "status">): boolean;
/** What turning Focus on or off sends. */
export declare function toggleUpdate(on: boolean): FocusConfigUpdate;
export interface FocusStatusLine {
    /** `Using Ember Lite`, `Manual only · task plans and pins`, `Off`. */
    text: string;
    tone: FocusChipTone;
    /** Why what runs isn't what was picked, when it isn't. */
    hint: string | null;
}
/** How Focus stands, in a line: what reads messages now, and a hint when that isn't what was picked. */
export declare function focusStatusLine(status: FocusExtractionStatusView): FocusStatusLine;
/** The health line: how many messages Focus passed over lately, and why; null when none. */
export declare function focusHealthLine(status: Pick<FocusExtractionStatusView, "abstainedTurns" | "lastAbstainReason">): string | null;
export interface ReadingNotice {
    title: string;
    line: string;
    /** The one button, and where it goes: the Account screen to sign in, or Privacy's Built-in AI section. */
    action: {
        label: string;
        to: "Account" | typeof builtinAiPlace;
    };
}
/**
 * Why Focus isn't reading messages on its own, with one tap to fix it: while the picked Built-in AI can't run
 * (Ember Lite without a sign-in, a custom model without an address) and nothing else reads them. Null when
 * Focus is off, or something reads messages (signed in, or local on this device).
 */
export declare function readingNotice(status: FocusExtractionStatusView, hasAccount: boolean): ReadingNotice | null;
/** Returns `true` when a Focus step has reached a terminal completed or skipped state. */
export declare function isStepDone(step: Pick<FocusStepView, "status">): boolean;
/** Preview Mode demo Focus state used when a host shell has no connected server. */
export declare function previewFocusState(roomId: number): FocusRoomStateResponse;
/** Extracts a finite numeric `roomId` from a live Focus event payload, or `undefined` for global/unscoped events. */
export declare function extractEventRoomId(event: ClientLiveEvent): number | undefined;
