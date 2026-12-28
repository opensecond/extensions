import type { MemoryConceptLinkKind, MemoryGraphLinkRequest, MemoryRetentionOutcome, SpaceView } from "@opensecond/api-types";
import type { HostUiBridge } from "@opensecond/client-kernel/host";
import { type MemoryClientLike } from "./primitives.js";
export type MemoryCognitionTab = "grounding" | "graph" | "retention";
export interface MemoryLinkFormState {
    readonly fromConcept: string;
    readonly fromTitle: string;
    readonly toConcept: string;
    readonly toTitle: string;
    readonly weight: string;
    readonly rationale: string;
}
export declare const INITIAL_LINK_FORM: MemoryLinkFormState;
export declare const LINK_KINDS: readonly {
    readonly value: MemoryConceptLinkKind;
    readonly label: string;
}[];
export declare const REVIEW_OUTCOMES: readonly {
    readonly value: MemoryRetentionOutcome;
    readonly label: string;
}[];
export declare const GROUNDING_OPTIONS: {
    value: string;
    label: string;
}[];
export declare const REVISION_OPTIONS: {
    value: string;
    label: string;
}[];
export declare const HEALTH_OPTIONS: {
    value: string;
    label: string;
}[];
/** Clamps a user-entered graph link weight string into `[0.1, 2.0]`, defaulting to `1`. */
export declare function clampMemoryLinkWeight(raw: string): number;
/** Builds a normalized graph-link upsert payload, or `null` when either endpoint ID is empty. */
export declare function buildMemoryGraphLinkPayload(options: {
    readonly form: MemoryLinkFormState;
    readonly kind: MemoryConceptLinkKind;
    readonly shared: boolean;
    readonly spaceId?: number;
}): MemoryGraphLinkRequest | null;
/** Props for the Desktop 3-tab Memory & Cognition inspector. */
export interface MemoryCognitionPanelProps {
    readonly tab: MemoryCognitionTab;
    readonly client: MemoryClientLike | null;
    readonly spaceId?: number;
    readonly spaces: readonly SpaceView[];
    readonly onMutated: () => void;
    readonly ui?: HostUiBridge;
}
/** Inspector for Grounding & Revisions, Space-partitioned Concept Graph, and FSRS-5 Retention. */
export declare function MemoryCognitionPanel({ tab, client: clientProp, spaceId, onMutated, ui }: MemoryCognitionPanelProps): import("react").JSX.Element | null;
export default MemoryCognitionPanel;
