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
export function agentPath(id) {
    return `${AGENTS_PATH}/${encodeURIComponent(id)}`;
}
/** Path helper for `GET` / `POST /api/agents/{id}/dm`. */
export function agentDmPath(id) {
    return `${agentPath(id)}/dm`;
}
/** Path helper for `PUT /api/agents/{id}/channels`. */
export function agentChannelsPath(id) {
    return `${agentPath(id)}/channels`;
}
/** Path helper for `PUT /api/agents/{id}/tools`. */
export function agentToolsPath(id) {
    return `${agentPath(id)}/tools`;
}
/** Path helper for `PUT /api/agents/{id}/accounts`. */
export function agentAccountsPath(id) {
    return `${agentPath(id)}/accounts`;
}
/** Path helper for `PUT /api/agents/{id}/policies`. */
export function agentPoliciesPath(id) {
    return `${agentPath(id)}/policies`;
}
/** Path helper for `GET` / `PUT /api/agents/{id}/exemptions`. */
export function agentExemptionsPath(id) {
    return `${agentPath(id)}/exemptions`;
}
/** Path helper for `PATCH /api/agents/{id}/supervision`. */
export function agentSupervisionPath(id) {
    return `${agentPath(id)}/supervision`;
}
/** Path helper for `POST /api/agents/{id}/supervision/action`. */
export function agentSupervisionActionPath(id) {
    return `${agentSupervisionPath(id)}/action`;
}
/** Path helper for `GET` / `PUT /api/agents/{id}/brain`. */
export function agentBrainPath(id) {
    return `${agentPath(id)}/brain`;
}
/** Path helper for `GET` / `PATCH /api/agents/{id}/info`. */
export function agentInfoPath(id) {
    return `${agentPath(id)}/info`;
}
/** Path helper for `POST /api/agents/{id}/groups`. */
export function agentGroupsPath(id) {
    return `${agentPath(id)}/groups`;
}
/** Path helper for `POST /api/agents/{id}/inbound`. */
export function agentInboundPath(id) {
    return `${agentPath(id)}/inbound`;
}
/** Path helper for `POST /api/agents/{id}/notes`. */
export function agentNotesPath(id) {
    return `${agentPath(id)}/notes`;
}
/** Path helper for `POST /api/agents/{id}/slack-actions`. */
export function agentSlackActionsPath(id) {
    return `${agentPath(id)}/slack-actions`;
}
/** Path helper for `PATCH` / `DELETE /api/approvers/{id}`. */
export function approverPath(id) {
    return `${APPROVERS_PATH}/${encodeURIComponent(id)}`;
}
function encodeThreadRef(threadRef) {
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
export function threadDelegationsPath(id) {
    return `/api/threads/${encodeThreadRef(id)}/delegations`;
}
/** Path helper for `POST /api/threads/{id}/delegation/cancel`. */
export function threadCancelDelegationPath(id) {
    return `/api/threads/${encodeThreadRef(id)}/delegation/cancel`;
}
/** Strips `undefined` keys from a query dictionary, returning `undefined` when empty. */
export function cleanQueryParams(query) {
    if (!query)
        return undefined;
    let cleaned;
    for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) {
            if (!cleaned)
                cleaned = {};
            cleaned[key] = value;
        }
    }
    return cleaned;
}
/** Builds a clean [`AgentsHttpOptions`] object, returning `undefined` when no option is set. */
export function buildAgentsHttpOptions(input) {
    if (!input)
        return undefined;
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
export function buildAgentsQuery(query) {
    if (!query)
        return undefined;
    return cleanQueryParams({
        space: query.space,
        principalKind: query.principalKind,
        includeGuests: query.includeGuests,
        includeDisabled: query.includeDisabled,
    });
}
function toLegacyOptions(options) {
    if (!options)
        return undefined;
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
export function adaptClientHttpToAgentsHttp(http) {
    return {
        get(path, options) {
            const query = cleanQueryParams(options?.query);
            const rest = toLegacyOptions(options ? { ...options, query: undefined } : undefined);
            return rest !== undefined ? http.get(path, query, rest) : query !== undefined ? http.get(path, query) : http.get(path);
        },
        post(path, body, options) {
            const legacy = toLegacyOptions(options);
            return legacy !== undefined ? http.post(path, body, legacy) : http.post(path, body);
        },
        put(path, body, options) {
            const legacy = toLegacyOptions(options);
            return legacy !== undefined ? http.put(path, body, legacy) : http.put(path, body);
        },
        patch(path, body, options) {
            const legacy = toLegacyOptions(options);
            return legacy !== undefined ? http.patch(path, body, legacy) : http.patch(path, body);
        },
        delete(path, options) {
            const legacy = toLegacyOptions(options);
            return legacy !== undefined ? http.delete(path, legacy) : http.delete(path);
        },
    };
}
/** Structural check matching HTTP error objects carrying a numeric `status` (including `ApiError`). */
export function isHttpStatusError(error) {
    return typeof error === "object" && error !== null && "status" in error && typeof error.status === "number";
}
/** Returns `true` when an error indicates an older server lacking an optional agent route (`404`/`405`/`501`). */
export function isMissingAgentRoute(error) {
    return isHttpStatusError(error) && (error.status === 404 || error.status === 405 || error.status === 501);
}
/**
 * Creates a typed, zero-I/O Agents API client backed by the host-injected HTTP port.
 * Covers agents CRUD, hatch, teammate import, DMs, channels/tools/accounts/policies/exemptions,
 * supervision, brain, info/groups, inbound bridge, thread delegations, approvers, trusted requesters,
 * provider configuration, and agent permissions.
 */
export function createAgentsClient(http) {
    const listPage = (query = {}, signal) => {
        const options = buildAgentsHttpOptions({ query: buildAgentsQuery(query), signal });
        return options ? http.get(AGENTS_PATH, options) : http.get(AGENTS_PATH);
    };
    const getBrain = (id, signal) => {
        const options = buildAgentsHttpOptions({ signal });
        return options ? http.get(agentBrainPath(id), options) : http.get(agentBrainPath(id));
    };
    return {
        /** GET /api/agents: returns the raw `AgentsPage` envelope. */
        listPage,
        /** GET /api/agents: every agent matching `query`, the default agent first. */
        list: async (query = {}, signal) => (await listPage(query, signal)).agents,
        /** POST /api/agents: creates a configured agent. */
        create: (request) => http.post(AGENTS_PATH, request),
        /** POST /api/agents/hatch: creates a bot from a single natural-language prompt with its DM room. */
        hatch: (request) => http.post(AGENTS_HATCH_PATH, request, { timeoutMs: AGENTS_MUTATION_TIMEOUT_MS }),
        /** POST /api/teammates/import: installs a ready-made teammate by slug. */
        importTeammate: (slug) => http.post(TEAMMATES_IMPORT_PATH, { slug }, {
            timeoutMs: AGENTS_MUTATION_TIMEOUT_MS,
        }),
        /** GET /api/agents/{id}: reads one agent with its channels, tools, accounts, and policies. */
        get: (id, signal) => {
            const options = buildAgentsHttpOptions({ signal });
            return options ? http.get(agentPath(id), options) : http.get(agentPath(id));
        },
        /** PATCH /api/agents/{id}: updates a configured agent's persona, enabled state, or settings. */
        update: (id, change) => http.patch(agentPath(id), change),
        /** DELETE /api/agents/{id}: removes a configured agent. */
        delete: (id) => http.delete(agentPath(id)),
        /** GET /api/agents/{id}/dm: returns an agent's private `direct` DM room id, or null if none yet. */
        getDm: (id, signal) => {
            const options = buildAgentsHttpOptions({ signal });
            return options ? http.get(agentDmPath(id), options) : http.get(agentDmPath(id));
        },
        /** POST /api/agents/{id}/dm: lazily creates/opens a `direct` DM room (and optionally spins out a bounded Thread). */
        openDm: (id, request = {}) => http.post(agentDmPath(id), request),
        /** PUT /api/agents/{id}/channels: replaces an agent's channels in one transaction. */
        replaceChannels: (id, request) => http.put(agentChannelsPath(id), request),
        /** PUT /api/agents/{id}/tools: replaces an agent's tools in one transaction. */
        replaceTools: (id, request) => http.put(agentToolsPath(id), request),
        /** PUT /api/agents/{id}/accounts: replaces an agent's accounts in one transaction. */
        replaceAccounts: (id, request) => http.put(agentAccountsPath(id), request),
        /** PUT /api/agents/{id}/policies: replaces an agent's approval policies in one transaction. */
        replacePolicies: (id, request) => http.put(agentPoliciesPath(id), request),
        /** GET /api/agents/{id}/exemptions: lists an agent's approval exemptions. */
        getExemptions: (id, signal) => {
            const options = buildAgentsHttpOptions({ signal });
            return options ? http.get(agentExemptionsPath(id), options) : http.get(agentExemptionsPath(id));
        },
        /** PUT /api/agents/{id}/exemptions: replaces an agent's approval exemptions in one transaction. */
        replaceExemptions: (id, request) => http.put(agentExemptionsPath(id), request),
        /** PATCH /api/agents/{id}/supervision: updates hierarchy, budget, visibility, and escalation policy. */
        updateSupervision: (id, change) => http.patch(agentSupervisionPath(id), change),
        /** POST /api/agents/{id}/supervision/action: runs pause, resume, escalate, takeover, or resolve. */
        supervisionAction: (id, request) => http.post(agentSupervisionActionPath(id), request),
        /** GET /api/agents/{id}/brain: reads an agent's two-role model configuration. */
        getBrain,
        /** GET /api/agents/{id}/brain: reads an agent's two-role model configuration, returning `null` on older servers. */
        getBrainOrNull: async (id, signal) => {
            try {
                return await getBrain(id, signal);
            }
            catch (error) {
                if (isMissingAgentRoute(error))
                    return null;
                throw error;
            }
        },
        /** PUT /api/agents/{id}/brain: updates an agent's two-role model configuration. */
        setBrain: (id, body) => http.put(agentBrainPath(id), body),
        /** GET /api/agents/{id}/info: complete Agent Info payload. */
        getInfo: (id, signal) => {
            const options = buildAgentsHttpOptions({ signal });
            return options ? http.get(agentInfoPath(id), options) : http.get(agentInfoPath(id));
        },
        /** PATCH /api/agents/{id}/info: partial update for Agent Info controls. */
        updateInfo: (id, request) => http.patch(agentInfoPath(id), request),
        /** POST /api/agents/{id}/groups: adds an agent to a group channel from Agent Info. */
        addToGroup: (id, request) => http.post(agentGroupsPath(id), request),
        /** POST /api/agents/{id}/inbound: delivers an inbound channel message from an agent's bridge. */
        postInbound: (id, message, options) => options ? http.post(agentInboundPath(id), message, options) : http.post(agentInboundPath(id), message),
        /** POST /api/agents/{id}/notes: delivers a bridge operational note to an agent's room. */
        postNote: (id, note, options) => options ? http.post(agentNotesPath(id), note, options) : http.post(agentNotesPath(id), note),
        /** POST /api/agents/{id}/slack-actions: forwards a bridged Slack approval button click. */
        postSlackAction: (id, payload, options) => options ? http.post(agentSlackActionsPath(id), payload, options) : http.post(agentSlackActionsPath(id), payload),
        /** GET /api/threads/{id}/delegations: lists delegation groups created under a Thread. */
        listDelegations: (threadId, signal) => {
            const options = buildAgentsHttpOptions({ signal });
            return options
                ? http.get(threadDelegationsPath(threadId), options)
                : http.get(threadDelegationsPath(threadId));
        },
        /** POST /api/threads/{id}/delegation/cancel: cancels delegated work under a Thread. */
        cancelDelegation: (threadId, request = { mode: "cascade" }) => http.post(threadCancelDelegationPath(threadId), request),
        /** GET /api/approvers: lists every external approver. */
        listApprovers: async (signal) => {
            const options = buildAgentsHttpOptions({ signal });
            const page = options ? await http.get(APPROVERS_PATH, options) : await http.get(APPROVERS_PATH);
            return page.approvers;
        },
        /** POST /api/approvers: creates an external approver. */
        createApprover: (approver) => http.post(APPROVERS_PATH, approver),
        /** PATCH /api/approvers/{id}: updates an external approver. */
        updateApprover: (id, change) => http.patch(approverPath(id), change),
        /** DELETE /api/approvers/{id}: deletes an unused external approver. */
        deleteApprover: async (id) => (await http.delete(approverPath(id))).approvers,
        /** GET /api/trusted-requesters: reads every trusted requester. */
        getTrustedRequesters: (signal) => {
            const options = buildAgentsHttpOptions({ signal });
            return options
                ? http.get(TRUSTED_REQUESTERS_PATH, options)
                : http.get(TRUSTED_REQUESTERS_PATH);
        },
        /** PUT /api/trusted-requesters: replaces the trusted requesters list. */
        replaceTrustedRequesters: (request) => http.put(TRUSTED_REQUESTERS_PATH, request),
        /** GET /api/agent/provider/claude: probes local Claude CLI status. */
        getClaudeCliStatus: (query, signal) => {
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
                ? http.get(AGENT_PROVIDER_CLAUDE_PATH, options)
                : http.get(AGENT_PROVIDER_CLAUDE_PATH);
        },
        /** GET /api/agent/provider: reads the active default agent provider. */
        getAgentProvider: (signal) => {
            const options = buildAgentsHttpOptions({ signal });
            return options ? http.get(AGENT_PROVIDER_PATH, options) : http.get(AGENT_PROVIDER_PATH);
        },
        /** PUT /api/agent/provider: saves the active default agent provider. */
        saveAgentProvider: (request) => http.put(AGENT_PROVIDER_PATH, request, { timeoutMs: AGENTS_MUTATION_TIMEOUT_MS }),
        /** DELETE /api/agent/provider: clears the saved agent provider. */
        forgetAgentProvider: () => http.delete(AGENT_PROVIDER_PATH),
        /** POST /api/agent/provider/test: verifies a provider configuration against the server. */
        testAgentProvider: (request, timeoutMs = AGENTS_MUTATION_TIMEOUT_MS) => http.post(AGENT_PROVIDER_TEST_PATH, request, { timeoutMs }),
        /** GET /api/agent/permissions: reads default agent permissions. */
        getAgentPermissions: (signal) => {
            const options = buildAgentsHttpOptions({ signal });
            return options ? http.get(AGENT_PERMISSIONS_PATH, options) : http.get(AGENT_PERMISSIONS_PATH);
        },
        /** PUT /api/agent/permissions: updates default agent permissions. */
        setAgentPermissions: (request) => http.put(AGENT_PERMISSIONS_PATH, request),
    };
}
