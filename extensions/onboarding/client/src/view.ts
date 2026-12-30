import type { OnboardingStateResponse, OnboardingStepAction, OnboardingStepId } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import type {
  DeclarativeViewProvider,
  ExtensionViewAction,
  ExtensionViewActionEvent,
  ExtensionViewDocument,
  ExtensionViewNode,
} from "@opensecond/client-kernel/ui";
import {
  canResetOnboardingStep,
  canSkipOnboardingStep,
  formatOnboardingProgressLabel,
  formatOnboardingStageSummary,
  formatOnboardingStepStatus,
  getNextOnboardingStep,
  getOnboardingProgressPercent,
  getOnboardingStageTone,
  getOnboardingStepTone,
  getRemainingOnboardingSteps,
} from "./model.js";
import type { OnboardingSnapshot, OnboardingStore } from "./store.js";

/** Canonical action IDs emitted by Onboarding declarative views. */
export const ONBOARDING_VIEW_ACTIONS = {
  refresh: "refresh",
  openStep: "open_step",
  skipStep: "skip_step",
  ackStep: "ack_step",
  resetStep: "reset_step",
  dismiss: "dismiss",
} as const;

/** Union of action IDs emitted by Onboarding declarative views. */
export type OnboardingViewActionId = (typeof ONBOARDING_VIEW_ACTIONS)[keyof typeof ONBOARDING_VIEW_ACTIONS];

/** Pure snapshot input accepted by [`buildOnboardingView`]. */
export interface OnboardingViewState extends OnboardingSnapshot {
  readonly disabled?: boolean;
}

/** Options wiring an [`OnboardingStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface OnboardingDeclarativeViewProviderOptions {
  readonly store: OnboardingStore;
  readonly disabled?: boolean;
  readonly getHttp?: () => HostHttpClient | undefined;
  readonly onRefresh?: () => void | Promise<void>;
  readonly onOpenStep?: (stepId: OnboardingStepId) => void | Promise<void>;
  readonly onStepAction?: (
    stepId: OnboardingStepId,
    action: OnboardingStepAction,
  ) => void | OnboardingStateResponse | Promise<void | OnboardingStateResponse>;
  readonly onDismiss?: () => void | OnboardingStateResponse | Promise<void | OnboardingStateResponse>;
}

const VALID_STEP_IDS = new Set<string>([
  "connect_ai",
  "connect_apps",
  "first_task",
  "meet_agents",
  "memory",
  "hosting_devices",
  "phone_app",
  "spaces",
  "goals",
]);

function resolveStepId(event: ExtensionViewActionEvent, fallback?: OnboardingStepId | null): OnboardingStepId | undefined {
  if (typeof event.value === "string" && VALID_STEP_IDS.has(event.value)) {
    return event.value as OnboardingStepId;
  }
  if (typeof event.payload === "object" && event.payload !== null && "stepId" in event.payload) {
    const candidate = (event.payload as { readonly stepId?: unknown }).stepId;
    if (typeof candidate === "string" && VALID_STEP_IDS.has(candidate)) {
      return candidate as OnboardingStepId;
    }
  }
  return fallback ?? undefined;
}

/** Builds a pure JSON-serializable declarative checklist view for the Onboarding extension. */
export function buildOnboardingView(state: OnboardingViewState): ExtensionViewDocument {
  const { state: onboarding, loading, mutating, error } = state;
  const controlsDisabled = Boolean(state.disabled) || mutating;
  const nodes: ExtensionViewNode[] = [];

  if (error) {
    nodes.push({
      kind: "notice",
      id: "onboarding-error",
      tone: "danger",
      title: "Could not load onboarding checklist",
      body: error,
      action: { id: ONBOARDING_VIEW_ACTIONS.refresh, label: "Retry", variant: "secondary", loading },
    });
  } else if (!onboarding && loading) {
    nodes.push({
      kind: "notice",
      id: "onboarding-loading",
      tone: "neutral",
      title: "Loading First Steps…",
    });
  }

  const nextStep = onboarding ? getNextOnboardingStep(onboarding) : undefined;
  const remaining = onboarding ? getRemainingOnboardingSteps(onboarding) : [];
  const progressPercent = onboarding ? getOnboardingProgressPercent(onboarding) : 0;

  nodes.push({
    kind: "section",
    id: "onboarding-overview",
    title: "First Steps",
    subtitle: onboarding ? formatOnboardingStageSummary(onboarding) : "Check workspace setup progress.",
    badge: onboarding ? `${progressPercent}%` : "Pending",
    action: { id: ONBOARDING_VIEW_ACTIONS.refresh, label: "Refresh", variant: "secondary", loading },
    children: [
      {
        kind: "kpi_grid",
        id: "onboarding-kpis",
        items: [
          {
            id: "onboarding-required",
            label: "Required progress",
            value: onboarding ? formatOnboardingProgressLabel(onboarding) : "—",
            tone: onboarding?.completed ? "success" : "neutral",
          },
          {
            id: "onboarding-total",
            label: "Steps done",
            value: onboarding ? `${onboarding.doneCount} / ${onboarding.totalCount}` : "—",
            tone: "neutral",
          },
          {
            id: "onboarding-remaining",
            label: "Remaining",
            value: onboarding ? String(remaining.length) : "—",
            tone: onboarding && remaining.length === 0 ? "success" : "warn",
          },
          {
            id: "onboarding-stage",
            label: "Stage",
            value: onboarding ? onboarding.stage : "—",
            tone: onboarding ? getOnboardingStageTone(onboarding.stage) : "neutral",
          },
        ],
      },
    ],
  });

  if (onboarding) {
    if (nextStep && !onboarding.dismissed) {
      const nextActions: ExtensionViewAction[] = [
        {
          id: ONBOARDING_VIEW_ACTIONS.openStep,
          label: `Open: ${nextStep.title}`,
          variant: "primary",
          disabled: controlsDisabled,
          loading: mutating,
        },
      ];
      if (nextStep.canAck && nextStep.status === "todo") {
        nextActions.push({
          id: ONBOARDING_VIEW_ACTIONS.ackStep,
          label: "Mark reviewed",
          variant: "secondary",
          disabled: controlsDisabled,
        });
      }
      if (canSkipOnboardingStep(nextStep)) {
        nextActions.push({
          id: ONBOARDING_VIEW_ACTIONS.skipStep,
          label: "Skip step",
          variant: "ghost",
          disabled: controlsDisabled,
        });
      }
      if (canResetOnboardingStep(nextStep)) {
        nextActions.push({
          id: ONBOARDING_VIEW_ACTIONS.resetStep,
          label: "Reset step",
          variant: "ghost",
          disabled: controlsDisabled,
        });
      }
      nodes.push({
        kind: "section",
        id: "onboarding-next-step",
        title: "Next Step",
        subtitle: nextStep.summary,
        badge: nextStep.optional ? "Optional" : "Required",
        children: [
          {
            kind: "metric_row",
            id: `onboarding-next-${nextStep.id}`,
            label: nextStep.title,
            value: formatOnboardingStepStatus(nextStep.status, nextStep.optional),
            detail: nextStep.detail,
            tone: getOnboardingStepTone(nextStep.status),
          },
          {
            kind: "action_row",
            id: "onboarding-next-actions",
            actions: nextActions,
          },
        ],
      });
    }

    nodes.push({
      kind: "section",
      id: "onboarding-checklist",
      title: "Checklist",
      children: onboarding.steps.map((step) => ({
        kind: "list_row" as const,
        id: `onboarding-step-${step.id}`,
        title: step.title,
        subtitle: step.detail.length > 0 ? step.detail : step.summary,
        badge: formatOnboardingStepStatus(step.status, step.optional),
        tone: getOnboardingStepTone(step.status),
        actionId: `${ONBOARDING_VIEW_ACTIONS.openStep}:${step.id}`,
      })),
    });

    if (!onboarding.dismissed) {
      nodes.push({
        kind: "action_row",
        id: "onboarding-footer-actions",
        actions: [
          {
            id: ONBOARDING_VIEW_ACTIONS.dismiss,
            label: "Dismiss checklist",
            variant: "ghost",
            disabled: controlsDisabled,
          },
        ],
      });
    }
  }

  return {
    id: "onboarding.checklist",
    title: "First Steps",
    nodes,
  };
}

/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by an [`OnboardingStore`]. */
export function createOnboardingDeclarativeViewProvider(options: OnboardingDeclarativeViewProviderOptions): DeclarativeViewProvider {
  const { store, disabled = false, getHttp, onRefresh, onOpenStep, onStepAction, onDismiss } = options;
  let cachedSnapshot: OnboardingSnapshot | null = null;
  let cachedViewDoc: ExtensionViewDocument | null = null;

  const getDocument = (): ExtensionViewDocument => {
    const snap = store.getSnapshot();
    if (cachedSnapshot === snap && cachedViewDoc !== null) {
      return cachedViewDoc;
    }
    const nextDoc = buildOnboardingView({
      ...snap,
      ...(disabled ? { disabled: true } : {}),
    });
    cachedSnapshot = snap;
    cachedViewDoc = nextDoc;
    return nextDoc;
  };

  const runOpenStep = async (stepId: OnboardingStepId): Promise<void> => {
    if (onOpenStep) {
      await onOpenStep(stepId);
      return;
    }
    const http = getHttp?.();
    if (!http) return;
    await store.openStep(stepId, http);
  };

  const runStepAction = async (stepId: OnboardingStepId, action: OnboardingStepAction): Promise<void> => {
    if (onStepAction) {
      const updated = await onStepAction(stepId, action);
      if (updated) {
        store.setState(updated);
      }
      return;
    }
    const http = getHttp?.();
    if (!http) return;
    await store.applyStepAction(stepId, action, http);
  };

  const onAction = (event: ExtensionViewActionEvent): void | Promise<void> => {
    const current = store.getSnapshot().state;
    const nextStepId = current ? getNextOnboardingStep(current)?.id : undefined;

    if (event.actionId.startsWith(`${ONBOARDING_VIEW_ACTIONS.openStep}:`)) {
      const rawStepId = event.actionId.slice(ONBOARDING_VIEW_ACTIONS.openStep.length + 1);
      if (VALID_STEP_IDS.has(rawStepId)) {
        return runOpenStep(rawStepId as OnboardingStepId);
      }
      return;
    }

    switch (event.actionId) {
      case ONBOARDING_VIEW_ACTIONS.refresh: {
        if (onRefresh) return onRefresh();
        const http = getHttp?.();
        return http ? store.refresh(http) : undefined;
      }
      case ONBOARDING_VIEW_ACTIONS.openStep: {
        const stepId = resolveStepId(event, nextStepId);
        return stepId ? runOpenStep(stepId) : undefined;
      }
      case ONBOARDING_VIEW_ACTIONS.skipStep: {
        const stepId = resolveStepId(event, nextStepId);
        return stepId ? runStepAction(stepId, "skip") : undefined;
      }
      case ONBOARDING_VIEW_ACTIONS.ackStep: {
        const stepId = resolveStepId(event, nextStepId);
        return stepId ? runStepAction(stepId, "ack") : undefined;
      }
      case ONBOARDING_VIEW_ACTIONS.resetStep: {
        const stepId = resolveStepId(event, nextStepId);
        return stepId ? runStepAction(stepId, "reset") : undefined;
      }
      case ONBOARDING_VIEW_ACTIONS.dismiss: {
        if (onDismiss) {
          return Promise.resolve(onDismiss()).then((updated) => {
            if (updated) store.setState(updated);
          });
        }
        const http = getHttp?.();
        return http ? store.dismiss(http).then(() => undefined) : undefined;
      }
      default:
        return;
    }
  };

  return {
    subscribe: (listener) => store.subscribe(listener),
    getDocument,
    onAction,
  };
}
