import type { OnboardingStage, OnboardingStateResponse, OnboardingStepState, OnboardingStepStatus } from "@opensecond/api-types";

/** Visual tone hints for Onboarding step and stage badges. */
export type OnboardingBadgeTone = "success" | "warn" | "neutral";

/** Computes required-step completion percentage (`0..100`). */
export function getOnboardingProgressPercent(state: Pick<OnboardingStateResponse, "requiredDoneCount" | "requiredTotalCount">): number {
  if (state.requiredTotalCount <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round((state.requiredDoneCount / state.requiredTotalCount) * 100)));
}

/** Formats required progress as `done / total`. */
export function formatOnboardingProgressLabel(state: Pick<OnboardingStateResponse, "requiredDoneCount" | "requiredTotalCount">): string {
  return `${state.requiredDoneCount} / ${state.requiredTotalCount} required`;
}

/** Returns remaining `todo` steps in canonical order. */
export function getRemainingOnboardingSteps(state: Pick<OnboardingStateResponse, "steps">): OnboardingStepState[] {
  return state.steps.filter((step) => step.status === "todo");
}

/** Returns the next `todo` step matching `nextStepId`, falling back to the first `todo` step. */
export function getNextOnboardingStep(state: Pick<OnboardingStateResponse, "nextStepId" | "steps">): OnboardingStepState | undefined {
  if (state.nextStepId) {
    const exact = state.steps.find((step) => step.id === state.nextStepId);
    if (exact) return exact;
  }
  return state.steps.find((step) => step.status === "todo");
}

/** Formats a concise stage summary for headers and badges. */
export function formatOnboardingStageSummary(state: Pick<OnboardingStateResponse, "stage" | "completed" | "dismissed">): string {
  if (state.dismissed) return "Dismissed";
  if (state.completed) return "Complete";
  return state.stage === "active" ? "Active workspace" : "Getting started";
}

/** Maps an onboarding stage to its badge tone. */
export function getOnboardingStageTone(stage: OnboardingStage): OnboardingBadgeTone {
  return stage === "active" ? "success" : "warn";
}

/** Maps a step status to its semantic badge tone. */
export function getOnboardingStepTone(status: OnboardingStepStatus): OnboardingBadgeTone {
  if (status === "done") return "success";
  if (status === "skipped") return "neutral";
  return "warn";
}

/** Formats a step status for badge display. */
export function formatOnboardingStepStatus(status: OnboardingStepStatus, optional: boolean): string {
  if (status === "done") return "Done";
  if (status === "skipped") return "Skipped";
  return optional ? "Optional" : "Todo";
}

/** Whether a step can be skipped in the UI (not already live-done or skipped). */
export function canSkipOnboardingStep(step: Pick<OnboardingStepState, "liveDone" | "status">): boolean {
  return !step.liveDone && step.status === "todo";
}

/** Whether a step can be reset (has a non-live override: skipped or acknowledged done). */
export function canResetOnboardingStep(step: Pick<OnboardingStepState, "liveDone" | "status">): boolean {
  return !step.liveDone && step.status !== "todo";
}
