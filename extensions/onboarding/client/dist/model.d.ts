import type { OnboardingStage, OnboardingStateResponse, OnboardingStepState, OnboardingStepStatus } from "@opensecond/api-types";
/** Visual tone hints for Onboarding step and stage badges. */
export type OnboardingBadgeTone = "success" | "warn" | "neutral";
/** Computes required-step completion percentage (`0..100`). */
export declare function getOnboardingProgressPercent(state: Pick<OnboardingStateResponse, "requiredDoneCount" | "requiredTotalCount">): number;
/** Formats required progress as `done / total`. */
export declare function formatOnboardingProgressLabel(state: Pick<OnboardingStateResponse, "requiredDoneCount" | "requiredTotalCount">): string;
/** Returns remaining `todo` steps in canonical order. */
export declare function getRemainingOnboardingSteps(state: Pick<OnboardingStateResponse, "steps">): OnboardingStepState[];
/** Returns the next `todo` step matching `nextStepId`, falling back to the first `todo` step. */
export declare function getNextOnboardingStep(state: Pick<OnboardingStateResponse, "nextStepId" | "steps">): OnboardingStepState | undefined;
/** Formats a concise stage summary for headers and badges. */
export declare function formatOnboardingStageSummary(state: Pick<OnboardingStateResponse, "stage" | "completed" | "dismissed">): string;
/** Maps an onboarding stage to its badge tone. */
export declare function getOnboardingStageTone(stage: OnboardingStage): OnboardingBadgeTone;
/** Maps a step status to its semantic badge tone. */
export declare function getOnboardingStepTone(status: OnboardingStepStatus): OnboardingBadgeTone;
/** Formats a step status for badge display. */
export declare function formatOnboardingStepStatus(status: OnboardingStepStatus, optional: boolean): string;
/** Whether a step can be skipped in the UI (not already live-done or skipped). */
export declare function canSkipOnboardingStep(step: Pick<OnboardingStepState, "liveDone" | "status">): boolean;
/** Whether a step can be reset (has a non-live override: skipped or acknowledged done). */
export declare function canResetOnboardingStep(step: Pick<OnboardingStepState, "liveDone" | "status">): boolean;
