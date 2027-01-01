import type {
  CheckDuplicateRequest,
  CheckDuplicateResponse,
  EnsureIssuesChannelRequest,
  EnsureIssuesChannelResponse,
  IssuesBoardQuery,
  IssuesBoardResponse,
  ResolveDuplicateRequest,
  TrackIssueReply,
  TrackIssueRequest,
} from "@opensecond/api-types";
import type { TasksHttpClient } from "./http.js";
import { getIssuesBoard, type WorkItemRequestOptions } from "./workItems.js";

/** Structural HTTP surface required by the Space `# issues` tracker client helpers. */
export type IssuesHttp = Pick<TasksHttpClient, "get" | "post">;

/** Route for idempotently ensuring a Space's `# issues` channel exists (`POST /api/issues/channel`). */
export const ISSUES_CHANNEL_PATH = "/api/issues/channel";

/** Route for checking candidate text against open issues (`POST /api/issues/check-duplicate`). */
export const ISSUES_CHECK_DUPLICATE_PATH = "/api/issues/check-duplicate";

/** Route for tracking a message or report in `# issues` (`POST /api/issues/track`). */
export const ISSUES_TRACK_PATH = "/api/issues/track";

/** Route for resolving an inline duplicate-check prompt (`POST /api/issues/resolve-duplicate`). */
export const ISSUES_RESOLVE_DUPLICATE_PATH = "/api/issues/resolve-duplicate";

/** Timeout used for issue tracking and duplicate resolution mutations. */
export const ISSUES_TRACK_TIMEOUT_MS = 30_000;

/** Creates a typed client facade bound to `http` covering Space `# issues` tracker and board endpoints. */
export function createIssuesEndpoints(http: IssuesHttp) {
  return {
    /** POST /api/issues/channel: ensures the Space's `# issues` channel exists (restoring if archived). */
    ensureChannel: (request: EnsureIssuesChannelRequest = {}): Promise<EnsureIssuesChannelResponse> =>
      http.post<EnsureIssuesChannelResponse>(ISSUES_CHANNEL_PATH, request),
    /** POST /api/issues/check-duplicate: checks candidate text against open issues. */
    checkDuplicate: (request: CheckDuplicateRequest, signal?: AbortSignal): Promise<CheckDuplicateResponse> =>
      signal !== undefined
        ? http.post<CheckDuplicateResponse>(ISSUES_CHECK_DUPLICATE_PATH, request, { signal })
        : http.post<CheckDuplicateResponse>(ISSUES_CHECK_DUPLICATE_PATH, request),
    /** POST /api/issues/track: tracks a message or report in `# issues` (or pauses when a duplicate matches). */
    track: (request: TrackIssueRequest): Promise<TrackIssueReply> =>
      http.post<TrackIssueReply>(ISSUES_TRACK_PATH, request, { timeoutMs: ISSUES_TRACK_TIMEOUT_MS }),
    /** POST /api/issues/resolve-duplicate: resolves an inline `issue_duplicate` prompt in `# issues`. */
    resolveDuplicate: (request: ResolveDuplicateRequest): Promise<TrackIssueReply> =>
      http.post<TrackIssueReply>(ISSUES_RESOLVE_DUPLICATE_PATH, request, { timeoutMs: ISSUES_TRACK_TIMEOUT_MS }),
    /** GET /api/issues/board: fetches the grouped Space issues board projection. */
    getBoard: (query?: IssuesBoardQuery, options?: WorkItemRequestOptions): Promise<IssuesBoardResponse> =>
      getIssuesBoard(
        {
          get: http.get.bind(http),
          post: http.post.bind(http),
          patch: () => Promise.reject(new Error("PATCH not used by getBoard")),
          delete: () => Promise.reject(new Error("DELETE not used by getBoard")),
        },
        query,
        options,
      ),
  };
}

/** Alias for [`createIssuesEndpoints`] matching the legacy `@opensecond/client-api` factory name. */
export const createIssuesClient = createIssuesEndpoints;

/** Typed Issues endpoints client returned by [`createIssuesEndpoints`]. */
export type IssuesEndpoints = ReturnType<typeof createIssuesEndpoints>;

/** Typed Issues client alias returned by [`createIssuesClient`]. */
export type IssuesClient = IssuesEndpoints;
