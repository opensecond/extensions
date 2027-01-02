import type { AgentBrainView, AgentBrainWrite, AgentPreferredAccountDto, ComputeTargetDto, ConnectionView, ProviderInstance, SpaceComputeView } from "@opensecond/api-types";
/** The 4 provider choices presented in Option C ("One dial"). */
export type DialProvider = "auto" | "gemini" | "claude" | "codex";
/** Human label for each provider tab. */
export declare const DIAL_PROVIDER_LABEL: Readonly<Record<DialProvider, string>>;
/** Ordered provider buttons shown inside the dial card. */
export declare const DIAL_PROVIDERS: readonly DialProvider[];
/** The 5-stop Quick-to-Deep headline copy matching the approved design. */
export declare const DIAL_FEEL: readonly [string, string, string, string, string];
/** Subtitle copy when Auto is selected at each stop. */
export declare const AUTO_STOP_COPY: readonly [string, string, string, string, string];
/** Compute driver corresponding to each non-Auto provider choice. */
export declare function driverForDialProvider(provider: Exclude<DialProvider, "auto">): ComputeTargetDto["driver"];
/** Provider choice inferred from a `ComputeTargetDto.driver` or raw driver string. */
export declare function dialProviderForDriver(driver?: string | null): DialProvider;
/** Returns whether `instance` belongs to `provider`. */
export declare function instanceMatchesProvider(instance: ProviderInstance, provider: Exclude<DialProvider, "auto">): boolean;
/**
 * Sanitizes an account label into a friendly human name.
 * Never returns raw IDs, paths, UUIDs, or email addresses.
 */
export declare function friendlyAccountName(label: string | null | undefined, fallbackIndex?: number): string;
/** Formats a timestamp as short local clock time (e.g. `3:40 PM`). */
export declare function formatResetClock(ms: number): string;
export interface DialAccountInfo {
    device: string;
    instanceId: string;
    name: string;
    driver: ComputeTargetDto["driver"];
    signedOut: boolean;
    limitedUntilMs: number | null;
    roomLeftPct: number | null;
    roomLabel: string;
    available: boolean;
}
export interface SpaceDescriptor {
    id: number;
    name: string;
}
export interface SpaceAccountGroup {
    spaceId: number;
    spaceName: string;
    /** `null` means Automatic; otherwise `device::instanceId`. */
    pinnedKey: string | null;
    pinnedName: string | null;
    activeAccount: DialAccountInfo | null;
    accounts: DialAccountInfo[];
}
export interface ShareableAccountOption {
    device: string;
    instanceId: string;
    name: string;
    sourceSpaces: number[];
}
export type StuckProviderState = {
    kind: "all_out";
    message: string;
    backAt: string;
    ctaLabel: "Use Auto for now";
} | {
    kind: "signed_out";
    message: string;
    ctaLabel: "Sign in";
};
export interface SpaceAccountView {
    provider: DialProvider;
    providerLabel: string;
    multiSpace: boolean;
    /** Total account slots usable across the agent's Spaces for the selected provider. */
    totalAccounts: number;
    /** Whether the `"<Provider> account(s)"` row should be shown. */
    showAccountRow: boolean;
    rowLabel: string;
    rowValue: string;
    rowSubtitle: string | null;
    /** Populated when the selected provider has accounts, but none can currently run. */
    stuck: StuckProviderState | null;
    /** Populated when the selected provider has zero accounts in the agent's Space(s). */
    needsAccount: boolean;
    targetSpace: SpaceDescriptor;
    spaces: SpaceAccountGroup[];
    /** Existing accounts of this provider in other Spaces that can be shared into `targetSpace`. */
    shareableFromOtherSpaces: ShareableAccountOption[];
}
/** Unique account key used strictly internally (never shown to users). */
export declare function accountKey(device: string, instanceId: string): string;
/** Computes plain-language room-left text for one account. */
export declare function formatRoomLeft(input: {
    signedOut: boolean;
    limitedUntilMs: number | null;
    roomLeftPct: number | null;
}, nowMs: number): string;
/** Filters enabled provider instances belonging to `provider` that are granted in `spaceId`. */
export declare function accountsPermittedInSpace(spaceId: number, provider: Exclude<DialProvider, "auto">, instances: readonly ProviderInstance[], spaceCompute: SpaceComputeView | null | undefined, connections: readonly ConnectionView[] | null | undefined, nowMs: number): DialAccountInfo[];
/** Returns whether any account for `provider` is permitted in one specific Space. */
export declare function providerHasAccountInSpace(provider: Exclude<DialProvider, "auto">, spaceId: number, instances: readonly ProviderInstance[], spaceCompute: SpaceComputeView | null | undefined, connections: readonly ConnectionView[] | null | undefined, nowMs: number): boolean;
/** Returns whether any account for `provider` is permitted across `spaces`. */
export declare function providerHasAccountsInSpaces(provider: Exclude<DialProvider, "auto">, spaces: readonly SpaceDescriptor[], instances: readonly ProviderInstance[], spaceComputes: ReadonlyMap<number, SpaceComputeView | null | undefined>, connections: readonly ConnectionView[] | null | undefined, nowMs: number): boolean;
export interface BuildSpaceAccountViewInput {
    provider: DialProvider;
    spaces: readonly SpaceDescriptor[];
    brain: AgentBrainView | null | undefined;
    instances: readonly ProviderInstance[];
    spaceComputes: ReadonlyMap<number, SpaceComputeView | null | undefined>;
    connections?: readonly ConnectionView[] | null;
    nowMs?: number;
}
/** Builds all account display and sheet state for all 9 approved Option C cases. */
export declare function buildSpaceAccountView({ provider, spaces, brain, instances, spaceComputes, connections, nowMs, }: BuildSpaceAccountViewInput): SpaceAccountView;
export interface ResolvedDialCatalog {
    feel: string;
    subtitle: string;
    modelId: string | null;
    effort: string;
    instance: ProviderInstance | null;
}
/** Resolves the headline feel, exact friendly model name, model ID, and effort for `(provider, stop)`. */
export declare function resolveDialCatalog(provider: DialProvider, rawStop: number, instances: readonly ProviderInstance[]): ResolvedDialCatalog;
export interface DialState {
    provider: DialProvider;
    stop: 0 | 1 | 2 | 3 | 4;
    goDeeperInThreads: boolean;
}
/** Derives Option C dial state losslessly from a persisted `AgentBrainView`. */
export declare function deriveDialStateFromBrain(brain: AgentBrainView | null | undefined): DialState;
export interface BuildDialBrainWriteInput {
    current: AgentBrainView | null | undefined;
    provider: DialProvider;
    stop: number;
    goDeeperInThreads: boolean;
    homeSpaceId: number;
    instances: readonly ProviderInstance[];
    preferredAccounts?: readonly AgentPreferredAccountDto[];
    spaceIds?: readonly number[];
    spaceComputes?: ReadonlyMap<number, SpaceComputeView | null | undefined>;
    connections?: readonly ConnectionView[] | null;
    nowMs?: number;
}
/**
 * Builds a full `AgentBrainWrite` persisting provider, dial stop, deeper-threads flag, and per-Space accounts.
 * Returns `null` when `spaceComputes` is supplied and `homeSpaceId` has no permitted account for `provider`.
 */
export declare function buildDialBrainWrite({ current, provider, stop, goDeeperInThreads, homeSpaceId, instances, preferredAccounts, spaceIds, spaceComputes, connections, nowMs, }: BuildDialBrainWriteInput): AgentBrainWrite | null;
/** Upserts one `(spaceId, driver)` account preference (`null` = Automatic). */
export declare function upsertPreferredAccount(existing: readonly AgentPreferredAccountDto[] | undefined, spaceId: number, provider: Exclude<DialProvider, "auto">, selected: {
    device: string;
    instanceId: string;
} | null): AgentPreferredAccountDto[];
/** Human-friendly 1-line model summary for `AgentInfoScreen` (never shows raw IDs or emails). */
export declare function formatBrainSummaryForRow(brain: AgentBrainView | null | undefined, instances: readonly ProviderInstance[]): string;
