import type { CheckDuplicateRequest, CheckDuplicateResponse, EnsureIssuesChannelRequest, EnsureIssuesChannelResponse, IssuesBoardQuery, IssuesBoardResponse, ResolveDuplicateRequest, TrackIssueReply, TrackIssueRequest } from "@opensecond/api-types";
import type { TasksHttpClient } from "./http.js";
import { type WorkItemRequestOptions } from "./workItems.js";
/** Structural HTTP surface required by the Space `# issues` tracker client helpers. */
export type IssuesHttp = Pick<TasksHttpClient, "get" | "post">;
/** Route for idempotently ensuring a Space's `# issues` channel exists (`POST /api/issues/channel`). */
export declare const ISSUES_CHANNEL_PATH = "/api/issues/channel";
/** Route for checking candidate text against open issues (`POST /api/issues/check-duplicate`). */
export declare const ISSUES_CHECK_DUPLICATE_PATH = "/api/issues/check-duplicate";
/** Route for tracking a message or report in `# issues` (`POST /api/issues/track`). */
export declare const ISSUES_TRACK_PATH = "/api/issues/track";
/** Route for resolving an inline duplicate-check prompt (`POST /api/issues/resolve-duplicate`). */
export declare const ISSUES_RESOLVE_DUPLICATE_PATH = "/api/issues/resolve-duplicate";
/** Timeout used for issue tracking and duplicate resolution mutations. */
export declare const ISSUES_TRACK_TIMEOUT_MS = 30000;
/** Creates a typed client facade bound to `http` covering Space `# issues` tracker and board endpoints. */
export declare function createIssuesEndpoints(http: IssuesHttp): {
    /** POST /api/issues/channel: ensures the Space's `# issues` channel exists (restoring if archived). */
    ensureChannel: (request?: EnsureIssuesChannelRequest) => Promise<EnsureIssuesChannelResponse>;
    /** POST /api/issues/check-duplicate: checks candidate text against open issues. */
    checkDuplicate: (request: CheckDuplicateRequest, signal?: AbortSignal) => Promise<CheckDuplicateResponse>;
    /** POST /api/issues/track: tracks a message or report in `# issues` (or pauses when a duplicate matches). */
    track: (request: TrackIssueRequest) => Promise<TrackIssueReply>;
    /** POST /api/issues/resolve-duplicate: resolves an inline `issue_duplicate` prompt in `# issues`. */
    resolveDuplicate: (request: ResolveDuplicateRequest) => Promise<TrackIssueReply>;
    /** GET /api/issues/board: fetches the grouped Space issues board projection. */
    getBoard: (query?: IssuesBoardQuery, options?: WorkItemRequestOptions) => Promise<IssuesBoardResponse>;
};
/** Alias for [`createIssuesEndpoints`] matching the legacy `@opensecond/client-api` factory name. */
export declare const createIssuesClient: typeof createIssuesEndpoints;
/** Typed Issues endpoints client returned by [`createIssuesEndpoints`]. */
export type IssuesEndpoints = ReturnType<typeof createIssuesEndpoints>;
/** Typed Issues client alias returned by [`createIssuesClient`]. */
export type IssuesClient = IssuesEndpoints;
