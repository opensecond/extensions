import type { AccountsRequest, AddAgentToGroupRequest, Agent, AgentBrainView, AgentBrainWrite, AgentChange, AgentDmRequest, AgentDmResponse, AgentInfoResponse, AgentInfoUpdateRequest, AgentPage, AgentPermissions, AgentPermissionsRequest, AgentProvider, AgentRow, AgentSupervisionActionRequest, AgentSupervisionActionResponse, AgentSupervisionChange, AgentsPage, AgentsQuery, Approver, ApproverChange, CancelDelegationRequest, CancelDelegationResponse, ChannelsRequest, ClaudeCliStatus, ClaudeStatusQuery, DelegationGroupListResponse, ExemptionsPage, ExemptionsRequest, InboundMessage, InboundNote, InboundReply, NewAgentRequest, PoliciesRequest, ProviderRequest, ProviderTest, TeammateImportResult, ToolsRequest, TrustedRequestersPage } from "@opensecond/api-types";
import type { HostHttpClient, HostHttpOptions, HostQueryValue } from "@opensecond/client-kernel";
/** HTTP request options accepted by Agents extension API helpers (superset of [`HostHttpOptions`]). */
export interface AgentsHttpOptions extends HostHttpOptions {
    readonly headers?: Readonly<Record<string, string>>;
}
/**
 * Structural HTTP transport required by Agents extension API clients.
 * Compatible with [`HostHttpClient`] from `@opensecond/client-kernel` while also forwarding
 * optional per-request `headers` (for example, bridge bearer tokens) when supported by the host transport.
 */
export interface AgentsHttpClient {
    get<T>(path: string, options?: AgentsHttpOptions): Promise<T>;
    post<T>(path: string, body?: unknown, options?: AgentsHttpOptions): Promise<T>;
    put<T>(path: string, body?: unknown, options?: AgentsHttpOptions): Promise<T>;
    patch<T>(path: string, body?: unknown, options?: AgentsHttpOptions): Promise<T>;
    delete<T>(path: string, options?: AgentsHttpOptions): Promise<T>;
}
/** Convenience alias confirming [`HostHttpClient`] is directly assignable to [`AgentsHttpClient`]. */
export type AgentsHostHttpClient = HostHttpClient;
/** Structural options shape accepted by legacy three-argument HTTP transports (e.g. `OpenSecondHttp`). */
export interface LegacyAgentsClientHttpOptions {
    readonly query?: Readonly<Record<string, HostQueryValue>>;
    readonly signal?: AbortSignal;
    readonly timeoutMs?: number;
    readonly headers?: Record<string, string>;
}
/** Structural interface matching legacy `OpenSecondHttp`-style transports with `(path, query, options)` GETs. */
export interface LegacyAgentsClientHttp {
    get<T>(path: string, query?: Record<string, HostQueryValue>, options?: LegacyAgentsClientHttpOptions): Promise<T>;
    post<T>(path: string, body?: unknown, options?: LegacyAgentsClientHttpOptions): Promise<T>;
    put<T>(path: string, body?: unknown, options?: LegacyAgentsClientHttpOptions): Promise<T>;
    patch<T>(path: string, body?: unknown, options?: LegacyAgentsClientHttpOptions): Promise<T>;
    delete<T>(path: string, options?: LegacyAgentsClientHttpOptions): Promise<T>;
}
/** Lightweight inline card confirming a newly hatched bot (`POST /api/agents/hatch`). */
export interface BotHatchedBlock {
    readonly accent?: string | null;
    readonly agentId: string;
    readonly avatar?: string | null;
    readonly dmRoomId?: number | null;
    readonly name: string;
    readonly purpose: string;
    readonly suggestedConnector?: string | null;
}
/** Request body for `POST /api/agents/hatch`: zero-form bot creation from a natural-language prompt. */
export interface HatchAgentRequest {
    readonly prompt: string;
    readonly roomId?: number | null;
    readonly spaceId?: number | null;
}
/** Response body for `POST /api/agents/hatch`. */
export interface HatchAgentResponse {
    readonly agent: AgentRow;
    readonly block: BotHatchedBlock;
    readonly dmRoomId: number;
    readonly messageId?: number | null;
}
/** Route for listing or creating configured agents (`GET` / `POST /api/agents`). */
export declare const AGENTS_PATH = "/api/agents";
/** Route for zero-form natural-language bot creation (`POST /api/agents/hatch`). */
export declare const AGENTS_HATCH_PATH = "/api/agents/hatch";
/** Route for importing a ready-made teammate by slug (`POST /api/teammates/import`). */
export declare const TEAMMATES_IMPORT_PATH = "/api/teammates/import";
/** Route for listing or creating external approvers (`GET` / `POST /api/approvers`). */
export declare const APPROVERS_PATH = "/api/approvers";
/** Route for reading or replacing trusted requesters (`GET` / `PUT /api/trusted-requesters`). */
export declare const TRUSTED_REQUESTERS_PATH = "/api/trusted-requesters";
/** Route for reading, saving, or forgetting the default agent provider (`GET` / `PUT` / `DELETE /api/agent/provider`). */
export declare const AGENT_PROVIDER_PATH = "/api/agent/provider";
/** Route for testing an agent provider configuration (`POST /api/agent/provider/test`). */
export declare const AGENT_PROVIDER_TEST_PATH = "/api/agent/provider/test";
/** Route for probing local Claude CLI status (`GET /api/agent/provider/claude`). */
export declare const AGENT_PROVIDER_CLAUDE_PATH = "/api/agent/provider/claude";
/** Route for reading or updating agent permission policy (`GET` / `PUT /api/agent/permissions`). */
export declare const AGENT_PERMISSIONS_PATH = "/api/agent/permissions";
/** Default timeout for long-running mutations (hatch, teammate import, provider save/test). */
export declare const AGENTS_MUTATION_TIMEOUT_MS = 30000;
/** Default timeout for probing Claude CLI status. */
export declare const AGENTS_CLAUDE_STATUS_TIMEOUT_MS = 15000;
/** Path helper for `GET` / `PATCH` / `DELETE /api/agents/{id}`. */
export declare function agentPath(id: string): string;
/** Path helper for `GET` / `POST /api/agents/{id}/dm`. */
export declare function agentDmPath(id: string): string;
/** Path helper for `PUT /api/agents/{id}/channels`. */
export declare function agentChannelsPath(id: string): string;
/** Path helper for `PUT /api/agents/{id}/tools`. */
export declare function agentToolsPath(id: string): string;
/** Path helper for `PUT /api/agents/{id}/accounts`. */
export declare function agentAccountsPath(id: string): string;
/** Path helper for `PUT /api/agents/{id}/policies`. */
export declare function agentPoliciesPath(id: string): string;
/** Path helper for `GET` / `PUT /api/agents/{id}/exemptions`. */
export declare function agentExemptionsPath(id: string): string;
/** Path helper for `PATCH /api/agents/{id}/supervision`. */
export declare function agentSupervisionPath(id: string): string;
/** Path helper for `POST /api/agents/{id}/supervision/action`. */
export declare function agentSupervisionActionPath(id: string): string;
/** Path helper for `GET` / `PUT /api/agents/{id}/brain`. */
export declare function agentBrainPath(id: string): string;
/** Path helper for `GET` / `PATCH /api/agents/{id}/info`. */
export declare function agentInfoPath(id: string): string;
/** Path helper for `POST /api/agents/{id}/groups`. */
export declare function agentGroupsPath(id: string): string;
/** Path helper for `POST /api/agents/{id}/inbound`. */
export declare function agentInboundPath(id: string): string;
/** Path helper for `POST /api/agents/{id}/notes`. */
export declare function agentNotesPath(id: string): string;
/** Path helper for `POST /api/agents/{id}/slack-actions`. */
export declare function agentSlackActionsPath(id: string): string;
/** Path helper for `PATCH` / `DELETE /api/approvers/{id}`. */
export declare function approverPath(id: string): string;
/** Path helper for `GET /api/threads/{id}/delegations`. */
export declare function threadDelegationsPath(id: string | number): string;
/** Path helper for `POST /api/threads/{id}/delegation/cancel`. */
export declare function threadCancelDelegationPath(id: string | number): string;
/** Strips `undefined` keys from a query dictionary, returning `undefined` when empty. */
export declare function cleanQueryParams(query: Readonly<Record<string, HostQueryValue>> | undefined): Record<string, HostQueryValue> | undefined;
/** Builds a clean [`AgentsHttpOptions`] object, returning `undefined` when no option is set. */
export declare function buildAgentsHttpOptions(input?: {
    readonly query?: Readonly<Record<string, HostQueryValue>>;
    readonly signal?: AbortSignal;
    readonly timeoutMs?: number;
    readonly headers?: Readonly<Record<string, string>>;
}): AgentsHttpOptions | undefined;
/** Encodes an [`AgentsQuery`] into a clean query dictionary, or `undefined` when empty. */
export declare function buildAgentsQuery(query?: AgentsQuery): Record<string, HostQueryValue> | undefined;
/** Adapts a legacy `(path, query, options)` HTTP client onto the framework-neutral [`AgentsHttpClient`] port. */
export declare function adaptClientHttpToAgentsHttp(http: LegacyAgentsClientHttp): AgentsHttpClient;
/** Structural check matching HTTP error objects carrying a numeric `status` (including `ApiError`). */
export declare function isHttpStatusError(error: unknown): error is {
    readonly status: number;
    readonly message?: string;
    readonly body?: unknown;
    readonly unreachable?: boolean;
};
/** Returns `true` when an error indicates an older server lacking an optional agent route (`404`/`405`/`501`). */
export declare function isMissingAgentRoute(error: unknown): boolean;
/**
 * Creates a typed, zero-I/O Agents API client backed by the host-injected HTTP port.
 * Covers agents CRUD, hatch, teammate import, DMs, channels/tools/accounts/policies/exemptions,
 * supervision, brain, info/groups, inbound bridge, thread delegations, approvers, trusted requesters,
 * provider configuration, and agent permissions.
 */
export declare function createAgentsClient(http: AgentsHttpClient): {
    /** GET /api/agents: returns the raw `AgentsPage` envelope. */
    listPage: (query?: AgentsQuery, signal?: AbortSignal) => Promise<AgentsPage>;
    /** GET /api/agents: every agent matching `query`, the default agent first. */
    list: (query?: AgentsQuery, signal?: AbortSignal) => Promise<Agent[]>;
    /** POST /api/agents: creates a configured agent. */
    create: (request: NewAgentRequest) => Promise<AgentPage>;
    /** POST /api/agents/hatch: creates a bot from a single natural-language prompt with its DM room. */
    hatch: (request: HatchAgentRequest) => Promise<HatchAgentResponse>;
    /** POST /api/teammates/import: installs a ready-made teammate by slug. */
    importTeammate: (slug: string) => Promise<TeammateImportResult>;
    /** GET /api/agents/{id}: reads one agent with its channels, tools, accounts, and policies. */
    get: (id: string, signal?: AbortSignal) => Promise<AgentPage>;
    /** PATCH /api/agents/{id}: updates a configured agent's persona, enabled state, or settings. */
    update: (id: string, change: AgentChange) => Promise<AgentPage>;
    /** DELETE /api/agents/{id}: removes a configured agent. */
    delete: (id: string) => Promise<AgentsPage>;
    /** GET /api/agents/{id}/dm: returns an agent's private `direct` DM room id, or null if none yet. */
    getDm: (id: string, signal?: AbortSignal) => Promise<AgentDmResponse>;
    /** POST /api/agents/{id}/dm: lazily creates/opens a `direct` DM room (and optionally spins out a bounded Thread). */
    openDm: (id: string, request?: AgentDmRequest) => Promise<AgentDmResponse>;
    /** PUT /api/agents/{id}/channels: replaces an agent's channels in one transaction. */
    replaceChannels: (id: string, request: ChannelsRequest) => Promise<AgentPage>;
    /** PUT /api/agents/{id}/tools: replaces an agent's tools in one transaction. */
    replaceTools: (id: string, request: ToolsRequest) => Promise<AgentPage>;
    /** PUT /api/agents/{id}/accounts: replaces an agent's accounts in one transaction. */
    replaceAccounts: (id: string, request: AccountsRequest) => Promise<AgentPage>;
    /** PUT /api/agents/{id}/policies: replaces an agent's approval policies in one transaction. */
    replacePolicies: (id: string, request: PoliciesRequest) => Promise<AgentPage>;
    /** GET /api/agents/{id}/exemptions: lists an agent's approval exemptions. */
    getExemptions: (id: string, signal?: AbortSignal) => Promise<ExemptionsPage>;
    /** PUT /api/agents/{id}/exemptions: replaces an agent's approval exemptions in one transaction. */
    replaceExemptions: (id: string, request: ExemptionsRequest) => Promise<ExemptionsPage>;
    /** PATCH /api/agents/{id}/supervision: updates hierarchy, budget, visibility, and escalation policy. */
    updateSupervision: (id: string, change: AgentSupervisionChange) => Promise<AgentPage>;
    /** POST /api/agents/{id}/supervision/action: runs pause, resume, escalate, takeover, or resolve. */
    supervisionAction: (id: string, request: AgentSupervisionActionRequest) => Promise<AgentSupervisionActionResponse>;
    /** GET /api/agents/{id}/brain: reads an agent's two-role model configuration. */
    getBrain: (id: string, signal?: AbortSignal) => Promise<AgentBrainView>;
    /** GET /api/agents/{id}/brain: reads an agent's two-role model configuration, returning `null` on older servers. */
    getBrainOrNull: (id: string, signal?: AbortSignal) => Promise<AgentBrainView | null>;
    /** PUT /api/agents/{id}/brain: updates an agent's two-role model configuration. */
    setBrain: (id: string, body: AgentBrainWrite) => Promise<AgentBrainView>;
    /** GET /api/agents/{id}/info: complete Agent Info payload. */
    getInfo: (id: string, signal?: AbortSignal) => Promise<AgentInfoResponse>;
    /** PATCH /api/agents/{id}/info: partial update for Agent Info controls. */
    updateInfo: (id: string, request: AgentInfoUpdateRequest) => Promise<AgentInfoResponse>;
    /** POST /api/agents/{id}/groups: adds an agent to a group channel from Agent Info. */
    addToGroup: (id: string, request: AddAgentToGroupRequest) => Promise<AgentInfoResponse>;
    /** POST /api/agents/{id}/inbound: delivers an inbound channel message from an agent's bridge. */
    postInbound: (id: string, message: InboundMessage, options?: AgentsHttpOptions) => Promise<InboundReply>;
    /** POST /api/agents/{id}/notes: delivers a bridge operational note to an agent's room. */
    postNote: (id: string, note: InboundNote, options?: AgentsHttpOptions) => Promise<InboundReply>;
    /** POST /api/agents/{id}/slack-actions: forwards a bridged Slack approval button click. */
    postSlackAction: (id: string, payload: Readonly<Record<string, unknown>>, options?: AgentsHttpOptions) => Promise<void>;
    /** GET /api/threads/{id}/delegations: lists delegation groups created under a Thread. */
    listDelegations: (threadId: string | number, signal?: AbortSignal) => Promise<DelegationGroupListResponse>;
    /** POST /api/threads/{id}/delegation/cancel: cancels delegated work under a Thread. */
    cancelDelegation: (threadId: string | number, request?: CancelDelegationRequest) => Promise<CancelDelegationResponse>;
    /** GET /api/approvers: lists every external approver. */
    listApprovers: (signal?: AbortSignal) => Promise<Approver[]>;
    /** POST /api/approvers: creates an external approver. */
    createApprover: (approver: Approver) => Promise<Approver>;
    /** PATCH /api/approvers/{id}: updates an external approver. */
    updateApprover: (id: string, change: ApproverChange) => Promise<Approver>;
    /** DELETE /api/approvers/{id}: deletes an unused external approver. */
    deleteApprover: (id: string) => Promise<Approver[]>;
    /** GET /api/trusted-requesters: reads every trusted requester. */
    getTrustedRequesters: (signal?: AbortSignal) => Promise<TrustedRequestersPage>;
    /** PUT /api/trusted-requesters: replaces the trusted requesters list. */
    replaceTrustedRequesters: (request: TrustedRequestersPage) => Promise<TrustedRequestersPage>;
    /** GET /api/agent/provider/claude: probes local Claude CLI status. */
    getClaudeCliStatus: (query?: ClaudeStatusQuery, signal?: AbortSignal) => Promise<ClaudeCliStatus>;
    /** GET /api/agent/provider: reads the active default agent provider. */
    getAgentProvider: (signal?: AbortSignal) => Promise<AgentProvider>;
    /** PUT /api/agent/provider: saves the active default agent provider. */
    saveAgentProvider: (request: ProviderRequest) => Promise<AgentProvider>;
    /** DELETE /api/agent/provider: clears the saved agent provider. */
    forgetAgentProvider: () => Promise<AgentProvider>;
    /** POST /api/agent/provider/test: verifies a provider configuration against the server. */
    testAgentProvider: (request: ProviderRequest, timeoutMs?: number) => Promise<ProviderTest>;
    /** GET /api/agent/permissions: reads default agent permissions. */
    getAgentPermissions: (signal?: AbortSignal) => Promise<AgentPermissions>;
    /** PUT /api/agent/permissions: updates default agent permissions. */
    setAgentPermissions: (request: AgentPermissionsRequest) => Promise<AgentPermissions>;
};
/** Typed Agents API client returned by [`createAgentsClient`]. */
export type AgentsClient = ReturnType<typeof createAgentsClient>;
