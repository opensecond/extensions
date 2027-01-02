import type {
  AccountsRequest,
  AddAgentToGroupRequest,
  Agent,
  AgentBrainView,
  AgentBrainWrite,
  AgentChange,
  AgentDmRequest,
  AgentDmResponse,
  AgentInfoResponse,
  AgentInfoUpdateRequest,
  AgentPage,
  AgentPermissions,
  AgentPermissionsRequest,
  AgentProvider,
  AgentRow,
  AgentSupervisionActionRequest,
  AgentSupervisionActionResponse,
  AgentSupervisionChange,
  AgentsPage,
  AgentsQuery,
  Approver,
  ApproverChange,
  ApproversPage,
  CancelDelegationRequest,
  CancelDelegationResponse,
  ChannelsRequest,
  ClaudeCliStatus,
  ClaudeStatusQuery,
  DelegationGroupListResponse,
  ExemptionsPage,
  ExemptionsRequest,
  InboundMessage,
  InboundNote,
  InboundReply,
  NewAgentRequest,
  PoliciesRequest,
  ProviderRequest,
  ProviderTest,
  TeammateImportRequest,
  TeammateImportResult,
  ToolsRequest,
  TrustedRequestersPage,
} from "@opensecond/api-types";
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
export const AGENTS_PATH = "/api/agents";

/** Route for zero-form natural-language bot creation (`POST /api/agents/hatch`). */
export const AGENTS_HATCH_PATH = "/api/agents/hatch";

/** Route for importing a ready-made teammate by slug (`POST /api/teammates/import`). */
export const TEAMMATES_IMPORT_PATH = "/api/teammates/import";

/** Route for listing or creating external approvers (`GET` / `POST /api/approvers`). */
export const APPROVERS_PATH = "/api/approvers";

/** Route for reading or replacing trusted requesters (`GET` / `PUT /api/trusted-requesters`). */
export const TRUSTED_REQUESTERS_PATH = "/api/trusted-requesters";

/** Route for reading, saving, or forgetting the default agent provider (`GET` / `PUT` / `DELETE /api/agent/provider`). */
export const AGENT_PROVIDER_PATH = "/api/agent/provider";

/** Route for testing an agent provider configuration (`POST /api/agent/provider/test`). */
export const AGENT_PROVIDER_TEST_PATH = "/api/agent/provider/test";

/** Route for probing local Claude CLI status (`GET /api/agent/provider/claude`). */
export const AGENT_PROVIDER_CLAUDE_PATH = "/api/agent/provider/claude";

/** Route for reading or updating agent permission policy (`GET` / `PUT /api/agent/permissions`). */
export const AGENT_PERMISSIONS_PATH = "/api/agent/permissions";

/** Default timeout for long-running mutations (hatch, teammate import, provider save/test). */
export const AGENTS_MUTATION_TIMEOUT_MS = 30_000;

/** Default timeout for probing Claude CLI status. */
export const AGENTS_CLAUDE_STATUS_TIMEOUT_MS = 15_000;

/** Path helper for `GET` / `PATCH` / `DELETE /api/agents/{id}`. */
export function agentPath(id: string): string {
  return `${AGENTS_PATH}/${encodeURIComponent(id)}`;
}

/** Path helper for `GET` / `POST /api/agents/{id}/dm`. */
export function agentDmPath(id: string): string {
  return `${agentPath(id)}/dm`;
}

/** Path helper for `PUT /api/agents/{id}/channels`. */
export function agentChannelsPath(id: string): string {
  return `${agentPath(id)}/channels`;
}

/** Path helper for `PUT /api/agents/{id}/tools`. */
export function agentToolsPath(id: string): string {
  return `${agentPath(id)}/tools`;
}

/** Path helper for `PUT /api/agents/{id}/accounts`. */
export function agentAccountsPath(id: string): string {
  return `${agentPath(id)}/accounts`;
}

/** Path helper for `PUT /api/agents/{id}/policies`. */
export function agentPoliciesPath(id: string): string {
  return `${agentPath(id)}/policies`;
}

/** Path helper for `GET` / `PUT /api/agents/{id}/exemptions`. */
export function agentExemptionsPath(id: string): string {
  return `${agentPath(id)}/exemptions`;
}

/** Path helper for `PATCH /api/agents/{id}/supervision`. */
export function agentSupervisionPath(id: string): string {
  return `${agentPath(id)}/supervision`;
}

/** Path helper for `POST /api/agents/{id}/supervision/action`. */
export function agentSupervisionActionPath(id: string): string {
  return `${agentSupervisionPath(id)}/action`;
}

/** Path helper for `GET` / `PUT /api/agents/{id}/brain`. */
export function agentBrainPath(id: string): string {
  return `${agentPath(id)}/brain`;
}

/** Path helper for `GET` / `PATCH /api/agents/{id}/info`. */
export function agentInfoPath(id: string): string {
  return `${agentPath(id)}/info`;
}

/** Path helper for `POST /api/agents/{id}/groups`. */
export function agentGroupsPath(id: string): string {
  return `${agentPath(id)}/groups`;
}

/** Path helper for `POST /api/agents/{id}/inbound`. */
export function agentInboundPath(id: string): string {
  return `${agentPath(id)}/inbound`;
}

/** Path helper for `POST /api/agents/{id}/notes`. */
export function agentNotesPath(id: string): string {
  return `${agentPath(id)}/notes`;
}

/** Path helper for `POST /api/agents/{id}/slack-actions`. */
export function agentSlackActionsPath(id: string): string {
  return `${agentPath(id)}/slack-actions`;
}

/** Path helper for `PATCH` / `DELETE /api/approvers/{id}`. */
export function approverPath(id: string): string {
  return `${APPROVERS_PATH}/${encodeURIComponent(id)}`;
}

function encodeThreadRef(threadRef: string | number): string {
  if (typeof threadRef === "number") {
    if (!Number.isSafeInteger(threadRef) || threadRef <= 0) {
      throw new RangeError(`threadRef must be a positive safe integer, got ${String(threadRef)}`);
    }
    return String(threadRef);
  }
  const trimmed = threadRef.trim();
  if (trimmed === "") {
    throw new RangeError("threadRef must be a non-empty string or positive safe integer");
  }
  return encodeURIComponent(trimmed);
}

/** Path helper for `GET /api/threads/{id}/delegations`. */
export function threadDelegationsPath(id: string | number): string {
  return `/api/threads/${encodeThreadRef(id)}/delegations`;
}

/** Path helper for `POST /api/threads/{id}/delegation/cancel`. */
export function threadCancelDelegationPath(id: string | number): string {
  return `/api/threads/${encodeThreadRef(id)}/delegation/cancel`;
}

/** Strips `undefined` keys from a query dictionary, returning `undefined` when empty. */
export function cleanQueryParams(query: Readonly<Record<string, HostQueryValue>> | undefined): Record<string, HostQueryValue> | undefined {
  if (!query) return undefined;
  let cleaned: Record<string, HostQueryValue> | undefined;
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      if (!cleaned) cleaned = {};
      cleaned[key] = value;
    }
  }
  return cleaned;
}

/** Builds a clean [`AgentsHttpOptions`] object, returning `undefined` when no option is set. */
export function buildAgentsHttpOptions(input?: {
  readonly query?: Readonly<Record<string, HostQueryValue>>;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
  readonly headers?: Readonly<Record<string, string>>;
}): AgentsHttpOptions | undefined {
  if (!input) return undefined;
  const query = cleanQueryParams(input.query);
  const headers = input.headers && Object.keys(input.headers).length > 0 ? { ...input.headers } : undefined;
  if (!query && input.signal === undefined && input.timeoutMs === undefined && !headers) {
    return undefined;
  }
  return {
    ...(query ? { query } : {}),
    ...(input.signal !== undefined ? { signal: input.signal } : {}),
    ...(input.timeoutMs !== undefined ? { timeoutMs: input.timeoutMs } : {}),
    ...(headers ? { headers } : {}),
  };
}

/** Encodes an [`AgentsQuery`] into a clean query dictionary, or `undefined` when empty. */
export function buildAgentsQuery(query?: AgentsQuery): Record<string, HostQueryValue> | undefined {
  if (!query) return undefined;
  return cleanQueryParams({
    space: query.space,
    principalKind: query.principalKind,
    includeGuests: query.includeGuests,
    includeDisabled: query.includeDisabled,
  });
}

function toLegacyOptions(options?: AgentsHttpOptions): LegacyAgentsClientHttpOptions | undefined {
  if (!options) return undefined;
  const query = cleanQueryParams(options.query);
  const headers = options.headers && Object.keys(options.headers).length > 0 ? { ...options.headers } : undefined;
  if (!query && options.signal === undefined && options.timeoutMs === undefined && !headers) {
    return undefined;
  }
  return {
    ...(query ? { query } : {}),
    ...(options.signal !== undefined ? { signal: options.signal } : {}),
    ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    ...(headers ? { headers } : {}),
  };
}

/** Adapts a legacy `(path, query, options)` HTTP client onto the framework-neutral [`AgentsHttpClient`] port. */
export function adaptClientHttpToAgentsHttp(http: LegacyAgentsClientHttp): AgentsHttpClient {
  return {
    get<T>(path: string, options?: AgentsHttpOptions): Promise<T> {
      const query = cleanQueryParams(options?.query);
      const rest = toLegacyOptions(options ? { ...options, query: undefined } : undefined);
      return rest !== undefined ? http.get<T>(path, query, rest) : query !== undefined ? http.get<T>(path, query) : http.get<T>(path);
    },
    post<T>(path: string, body?: unknown, options?: AgentsHttpOptions): Promise<T> {
      const legacy = toLegacyOptions(options);
      return legacy !== undefined ? http.post<T>(path, body, legacy) : http.post<T>(path, body);
    },
    put<T>(path: string, body?: unknown, options?: AgentsHttpOptions): Promise<T> {
      const legacy = toLegacyOptions(options);
      return legacy !== undefined ? http.put<T>(path, body, legacy) : http.put<T>(path, body);
    },
    patch<T>(path: string, body?: unknown, options?: AgentsHttpOptions): Promise<T> {
      const legacy = toLegacyOptions(options);
      return legacy !== undefined ? http.patch<T>(path, body, legacy) : http.patch<T>(path, body);
    },
    delete<T>(path: string, options?: AgentsHttpOptions): Promise<T> {
      const legacy = toLegacyOptions(options);
      return legacy !== undefined ? http.delete<T>(path, legacy) : http.delete<T>(path);
    },
  };
}

/** Structural check matching HTTP error objects carrying a numeric `status` (including `ApiError`). */
export function isHttpStatusError(
  error: unknown,
): error is { readonly status: number; readonly message?: string; readonly body?: unknown; readonly unreachable?: boolean } {
  return typeof error === "object" && error !== null && "status" in error && typeof error.status === "number";
}

/** Returns `true` when an error indicates an older server lacking an optional agent route (`404`/`405`/`501`). */
export function isMissingAgentRoute(error: unknown): boolean {
  return isHttpStatusError(error) && (error.status === 404 || error.status === 405 || error.status === 501);
}

/**
 * Creates a typed, zero-I/O Agents API client backed by the host-injected HTTP port.
 * Covers agents CRUD, hatch, teammate import, DMs, channels/tools/accounts/policies/exemptions,
 * supervision, brain, info/groups, inbound bridge, thread delegations, approvers, trusted requesters,
 * provider configuration, and agent permissions.
 */
export function createAgentsClient(http: AgentsHttpClient) {
  const listPage = (query: AgentsQuery = {}, signal?: AbortSignal): Promise<AgentsPage> => {
    const options = buildAgentsHttpOptions({ query: buildAgentsQuery(query), signal });
    return options ? http.get<AgentsPage>(AGENTS_PATH, options) : http.get<AgentsPage>(AGENTS_PATH);
  };

  const getBrain = (id: string, signal?: AbortSignal): Promise<AgentBrainView> => {
    const options = buildAgentsHttpOptions({ signal });
    return options ? http.get<AgentBrainView>(agentBrainPath(id), options) : http.get<AgentBrainView>(agentBrainPath(id));
  };

  return {
    /** GET /api/agents: returns the raw `AgentsPage` envelope. */
    listPage,
    /** GET /api/agents: every agent matching `query`, the default agent first. */
    list: async (query: AgentsQuery = {}, signal?: AbortSignal): Promise<Agent[]> => (await listPage(query, signal)).agents,
    /** POST /api/agents: creates a configured agent. */
    create: (request: NewAgentRequest): Promise<AgentPage> => http.post<AgentPage>(AGENTS_PATH, request),
    /** POST /api/agents/hatch: creates a bot from a single natural-language prompt with its DM room. */
    hatch: (request: HatchAgentRequest): Promise<HatchAgentResponse> =>
      http.post<HatchAgentResponse>(AGENTS_HATCH_PATH, request, { timeoutMs: AGENTS_MUTATION_TIMEOUT_MS }),
    /** POST /api/teammates/import: installs a ready-made teammate by slug. */
    importTeammate: (slug: string): Promise<TeammateImportResult> =>
      http.post<TeammateImportResult>(TEAMMATES_IMPORT_PATH, { slug } satisfies TeammateImportRequest, {
        timeoutMs: AGENTS_MUTATION_TIMEOUT_MS,
      }),
    /** GET /api/agents/{id}: reads one agent with its channels, tools, accounts, and policies. */
    get: (id: string, signal?: AbortSignal): Promise<AgentPage> => {
      const options = buildAgentsHttpOptions({ signal });
      return options ? http.get<AgentPage>(agentPath(id), options) : http.get<AgentPage>(agentPath(id));
    },
    /** PATCH /api/agents/{id}: updates a configured agent's persona, enabled state, or settings. */
    update: (id: string, change: AgentChange): Promise<AgentPage> => http.patch<AgentPage>(agentPath(id), change),
    /** DELETE /api/agents/{id}: removes a configured agent. */
    delete: (id: string): Promise<AgentsPage> => http.delete<AgentsPage>(agentPath(id)),
    /** GET /api/agents/{id}/dm: returns an agent's private `direct` DM room id, or null if none yet. */
    getDm: (id: string, signal?: AbortSignal): Promise<AgentDmResponse> => {
      const options = buildAgentsHttpOptions({ signal });
      return options ? http.get<AgentDmResponse>(agentDmPath(id), options) : http.get<AgentDmResponse>(agentDmPath(id));
    },
    /** POST /api/agents/{id}/dm: lazily creates/opens a `direct` DM room (and optionally spins out a bounded Thread). */
    openDm: (id: string, request: AgentDmRequest = {}): Promise<AgentDmResponse> => http.post<AgentDmResponse>(agentDmPath(id), request),
    /** PUT /api/agents/{id}/channels: replaces an agent's channels in one transaction. */
    replaceChannels: (id: string, request: ChannelsRequest): Promise<AgentPage> => http.put<AgentPage>(agentChannelsPath(id), request),
    /** PUT /api/agents/{id}/tools: replaces an agent's tools in one transaction. */
    replaceTools: (id: string, request: ToolsRequest): Promise<AgentPage> => http.put<AgentPage>(agentToolsPath(id), request),
    /** PUT /api/agents/{id}/accounts: replaces an agent's accounts in one transaction. */
    replaceAccounts: (id: string, request: AccountsRequest): Promise<AgentPage> => http.put<AgentPage>(agentAccountsPath(id), request),
    /** PUT /api/agents/{id}/policies: replaces an agent's approval policies in one transaction. */
    replacePolicies: (id: string, request: PoliciesRequest): Promise<AgentPage> => http.put<AgentPage>(agentPoliciesPath(id), request),
    /** GET /api/agents/{id}/exemptions: lists an agent's approval exemptions. */
    getExemptions: (id: string, signal?: AbortSignal): Promise<ExemptionsPage> => {
      const options = buildAgentsHttpOptions({ signal });
      return options ? http.get<ExemptionsPage>(agentExemptionsPath(id), options) : http.get<ExemptionsPage>(agentExemptionsPath(id));
    },
    /** PUT /api/agents/{id}/exemptions: replaces an agent's approval exemptions in one transaction. */
    replaceExemptions: (id: string, request: ExemptionsRequest): Promise<ExemptionsPage> =>
      http.put<ExemptionsPage>(agentExemptionsPath(id), request),
    /** PATCH /api/agents/{id}/supervision: updates hierarchy, budget, visibility, and escalation policy. */
    updateSupervision: (id: string, change: AgentSupervisionChange): Promise<AgentPage> =>
      http.patch<AgentPage>(agentSupervisionPath(id), change),
    /** POST /api/agents/{id}/supervision/action: runs pause, resume, escalate, takeover, or resolve. */
    supervisionAction: (id: string, request: AgentSupervisionActionRequest): Promise<AgentSupervisionActionResponse> =>
      http.post<AgentSupervisionActionResponse>(agentSupervisionActionPath(id), request),
    /** GET /api/agents/{id}/brain: reads an agent's two-role model configuration. */
    getBrain,
    /** GET /api/agents/{id}/brain: reads an agent's two-role model configuration, returning `null` on older servers. */
    getBrainOrNull: async (id: string, signal?: AbortSignal): Promise<AgentBrainView | null> => {
      try {
        return await getBrain(id, signal);
      } catch (error) {
        if (isMissingAgentRoute(error)) return null;
        throw error;
      }
    },
    /** PUT /api/agents/{id}/brain: updates an agent's two-role model configuration. */
    setBrain: (id: string, body: AgentBrainWrite): Promise<AgentBrainView> => http.put<AgentBrainView>(agentBrainPath(id), body),
    /** GET /api/agents/{id}/info: complete Agent Info payload. */
    getInfo: (id: string, signal?: AbortSignal): Promise<AgentInfoResponse> => {
      const options = buildAgentsHttpOptions({ signal });
      return options ? http.get<AgentInfoResponse>(agentInfoPath(id), options) : http.get<AgentInfoResponse>(agentInfoPath(id));
    },
    /** PATCH /api/agents/{id}/info: partial update for Agent Info controls. */
    updateInfo: (id: string, request: AgentInfoUpdateRequest): Promise<AgentInfoResponse> =>
      http.patch<AgentInfoResponse>(agentInfoPath(id), request),
    /** POST /api/agents/{id}/groups: adds an agent to a group channel from Agent Info. */
    addToGroup: (id: string, request: AddAgentToGroupRequest): Promise<AgentInfoResponse> =>
      http.post<AgentInfoResponse>(agentGroupsPath(id), request),
    /** POST /api/agents/{id}/inbound: delivers an inbound channel message from an agent's bridge. */
    postInbound: (id: string, message: InboundMessage, options?: AgentsHttpOptions): Promise<InboundReply> =>
      options ? http.post<InboundReply>(agentInboundPath(id), message, options) : http.post<InboundReply>(agentInboundPath(id), message),
    /** POST /api/agents/{id}/notes: delivers a bridge operational note to an agent's room. */
    postNote: (id: string, note: InboundNote, options?: AgentsHttpOptions): Promise<InboundReply> =>
      options ? http.post<InboundReply>(agentNotesPath(id), note, options) : http.post<InboundReply>(agentNotesPath(id), note),
    /** POST /api/agents/{id}/slack-actions: forwards a bridged Slack approval button click. */
    postSlackAction: (id: string, payload: Readonly<Record<string, unknown>>, options?: AgentsHttpOptions): Promise<void> =>
      options ? http.post<void>(agentSlackActionsPath(id), payload, options) : http.post<void>(agentSlackActionsPath(id), payload),
    /** GET /api/threads/{id}/delegations: lists delegation groups created under a Thread. */
    listDelegations: (threadId: string | number, signal?: AbortSignal): Promise<DelegationGroupListResponse> => {
      const options = buildAgentsHttpOptions({ signal });
      return options
        ? http.get<DelegationGroupListResponse>(threadDelegationsPath(threadId), options)
        : http.get<DelegationGroupListResponse>(threadDelegationsPath(threadId));
    },
    /** POST /api/threads/{id}/delegation/cancel: cancels delegated work under a Thread. */
    cancelDelegation: (
      threadId: string | number,
      request: CancelDelegationRequest = { mode: "cascade" },
    ): Promise<CancelDelegationResponse> => http.post<CancelDelegationResponse>(threadCancelDelegationPath(threadId), request),
    /** GET /api/approvers: lists every external approver. */
    listApprovers: async (signal?: AbortSignal): Promise<Approver[]> => {
      const options = buildAgentsHttpOptions({ signal });
      const page = options ? await http.get<ApproversPage>(APPROVERS_PATH, options) : await http.get<ApproversPage>(APPROVERS_PATH);
      return page.approvers;
    },
    /** POST /api/approvers: creates an external approver. */
    createApprover: (approver: Approver): Promise<Approver> => http.post<Approver>(APPROVERS_PATH, approver),
    /** PATCH /api/approvers/{id}: updates an external approver. */
    updateApprover: (id: string, change: ApproverChange): Promise<Approver> => http.patch<Approver>(approverPath(id), change),
    /** DELETE /api/approvers/{id}: deletes an unused external approver. */
    deleteApprover: async (id: string): Promise<Approver[]> => (await http.delete<ApproversPage>(approverPath(id))).approvers,
    /** GET /api/trusted-requesters: reads every trusted requester. */
    getTrustedRequesters: (signal?: AbortSignal): Promise<TrustedRequestersPage> => {
      const options = buildAgentsHttpOptions({ signal });
      return options
        ? http.get<TrustedRequestersPage>(TRUSTED_REQUESTERS_PATH, options)
        : http.get<TrustedRequestersPage>(TRUSTED_REQUESTERS_PATH);
    },
    /** PUT /api/trusted-requesters: replaces the trusted requesters list. */
    replaceTrustedRequesters: (request: TrustedRequestersPage): Promise<TrustedRequestersPage> =>
      http.put<TrustedRequestersPage>(TRUSTED_REQUESTERS_PATH, request),
    /** GET /api/agent/provider/claude: probes local Claude CLI status. */
    getClaudeCliStatus: (query?: ClaudeStatusQuery, signal?: AbortSignal): Promise<ClaudeCliStatus> => {
      const trimmedBinary = query?.binaryPath?.trim();
      const trimmedConfig = query?.configDir?.trim();
      const options = buildAgentsHttpOptions({
        query: {
          binaryPath: trimmedBinary && trimmedBinary.length > 0 ? trimmedBinary : undefined,
          configDir: trimmedConfig && trimmedConfig.length > 0 ? trimmedConfig : undefined,
        },
        signal,
        timeoutMs: AGENTS_CLAUDE_STATUS_TIMEOUT_MS,
      });
      return options
        ? http.get<ClaudeCliStatus>(AGENT_PROVIDER_CLAUDE_PATH, options)
        : http.get<ClaudeCliStatus>(AGENT_PROVIDER_CLAUDE_PATH);
    },
    /** GET /api/agent/provider: reads the active default agent provider. */
    getAgentProvider: (signal?: AbortSignal): Promise<AgentProvider> => {
      const options = buildAgentsHttpOptions({ signal });
      return options ? http.get<AgentProvider>(AGENT_PROVIDER_PATH, options) : http.get<AgentProvider>(AGENT_PROVIDER_PATH);
    },
    /** PUT /api/agent/provider: saves the active default agent provider. */
    saveAgentProvider: (request: ProviderRequest): Promise<AgentProvider> =>
      http.put<AgentProvider>(AGENT_PROVIDER_PATH, request, { timeoutMs: AGENTS_MUTATION_TIMEOUT_MS }),
    /** DELETE /api/agent/provider: clears the saved agent provider. */
    forgetAgentProvider: (): Promise<AgentProvider> => http.delete<AgentProvider>(AGENT_PROVIDER_PATH),
    /** POST /api/agent/provider/test: verifies a provider configuration against the server. */
    testAgentProvider: (request: ProviderRequest, timeoutMs = AGENTS_MUTATION_TIMEOUT_MS): Promise<ProviderTest> =>
      http.post<ProviderTest>(AGENT_PROVIDER_TEST_PATH, request, { timeoutMs }),
    /** GET /api/agent/permissions: reads default agent permissions. */
    getAgentPermissions: (signal?: AbortSignal): Promise<AgentPermissions> => {
      const options = buildAgentsHttpOptions({ signal });
      return options ? http.get<AgentPermissions>(AGENT_PERMISSIONS_PATH, options) : http.get<AgentPermissions>(AGENT_PERMISSIONS_PATH);
    },
    /** PUT /api/agent/permissions: updates default agent permissions. */
    setAgentPermissions: (request: AgentPermissionsRequest): Promise<AgentPermissions> =>
      http.put<AgentPermissions>(AGENT_PERMISSIONS_PATH, request),
  };
}

/** Typed Agents API client returned by [`createAgentsClient`]. */
export type AgentsClient = ReturnType<typeof createAgentsClient>;
