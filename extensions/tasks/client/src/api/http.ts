import type { ChatFile } from "@opensecond/api-types";
import type { HostHttpClient, HostHttpOptions, HostQueryValue } from "@opensecond/client-kernel";

/** How the server names the person OpenSecond works for in task ownership and message delivery. */
export const OWNER = "owner";

/** How the server names the assistant in task ownership and message delivery. */
export const ASSISTANT = "assistant";

/** Who a task, line, or step is from. */
export type Author = typeof OWNER | typeof ASSISTANT;

/** Request header carrying the caller's Space/room scope for canonical thread and work-item routes. */
export const CALLER_SCOPE_HEADER = "x-opensecond-scope";

/** HTTP request options accepted by Tasks extension API helpers (superset of [`HostHttpOptions`]). */
export interface TasksHttpOptions extends HostHttpOptions {
  readonly headers?: Readonly<Record<string, string>>;
}

/**
 * Structural HTTP transport required by Tasks extension API clients.
 * Compatible with [`HostHttpClient`] from `@opensecond/client-kernel` while also forwarding
 * optional per-request `headers` (such as `x-opensecond-scope`) when supported by the host transport.
 */
export interface TasksHttpClient {
  get<T>(path: string, options?: TasksHttpOptions): Promise<T>;
  post<T>(path: string, body?: unknown, options?: TasksHttpOptions): Promise<T>;
  put<T>(path: string, body?: unknown, options?: TasksHttpOptions): Promise<T>;
  patch<T>(path: string, body?: unknown, options?: TasksHttpOptions): Promise<T>;
  delete<T>(path: string, options?: TasksHttpOptions): Promise<T>;
}

/** Structural options shape accepted by legacy three-argument HTTP transports (e.g. `OpenSecondHttp`). */
export interface LegacyClientHttpOptions {
  readonly query?: Readonly<Record<string, HostQueryValue>>;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
  readonly headers?: Record<string, string>;
}

/** Structural interface matching legacy `OpenSecondHttp`-style transports with `(path, query, options)` GETs. */
export interface LegacyClientHttp {
  get<T>(path: string, query?: Record<string, HostQueryValue>, options?: LegacyClientHttpOptions): Promise<T>;
  post<T>(path: string, body?: unknown, options?: LegacyClientHttpOptions): Promise<T>;
  put<T>(path: string, body?: unknown, options?: LegacyClientHttpOptions): Promise<T>;
  patch<T>(path: string, body?: unknown, options?: LegacyClientHttpOptions): Promise<T>;
  delete<T>(path: string, options?: LegacyClientHttpOptions): Promise<T>;
}

/** Normalized attachment shape sent back to server message and steering endpoints. */
export type SendChatFile = Required<Pick<ChatFile, "name" | "url" | "kind" | "path">> & Pick<ChatFile, "width" | "height" | "thumbhash">;

/** Normalizes a `ChatFile` for send endpoints, preserving valid image dimensions and ThumbHash metadata. */
export function fileForSend(file: ChatFile): SendChatFile {
  return {
    name: file.name,
    url: file.url,
    kind: file.kind,
    path: file.path ?? "",
    ...(typeof file.width === "number" && Number.isFinite(file.width) && file.width > 0 ? { width: file.width } : {}),
    ...(typeof file.height === "number" && Number.isFinite(file.height) && file.height > 0 ? { height: file.height } : {}),
    ...(typeof file.thumbhash === "string" && file.thumbhash.length > 0 ? { thumbhash: file.thumbhash } : {}),
  };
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

/** Builds a clean [`TasksHttpOptions`] object, returning `undefined` when no option is set. */
export function buildTasksHttpOptions(input?: {
  readonly query?: Readonly<Record<string, HostQueryValue>>;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
  readonly headers?: Readonly<Record<string, string>>;
}): TasksHttpOptions | undefined {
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

function toLegacyOptions(options?: TasksHttpOptions): LegacyClientHttpOptions | undefined {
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

/** Adapts a legacy `(path, query, options)` HTTP client onto the framework-neutral [`TasksHttpClient`] port. */
export function adaptClientHttpToTasksHttp(http: LegacyClientHttp): TasksHttpClient {
  return {
    get<T>(path: string, options?: TasksHttpOptions): Promise<T> {
      const query = cleanQueryParams(options?.query);
      const rest = toLegacyOptions(options ? { ...options, query: undefined } : undefined);
      return rest !== undefined ? http.get<T>(path, query, rest) : query !== undefined ? http.get<T>(path, query) : http.get<T>(path);
    },
    post<T>(path: string, body?: unknown, options?: TasksHttpOptions): Promise<T> {
      const legacy = toLegacyOptions(options);
      return legacy !== undefined ? http.post<T>(path, body, legacy) : http.post<T>(path, body);
    },
    put<T>(path: string, body?: unknown, options?: TasksHttpOptions): Promise<T> {
      const legacy = toLegacyOptions(options);
      return legacy !== undefined ? http.put<T>(path, body, legacy) : http.put<T>(path, body);
    },
    patch<T>(path: string, body?: unknown, options?: TasksHttpOptions): Promise<T> {
      const legacy = toLegacyOptions(options);
      return legacy !== undefined ? http.patch<T>(path, body, legacy) : http.patch<T>(path, body);
    },
    delete<T>(path: string, options?: TasksHttpOptions): Promise<T> {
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

/** Extracts a machine-readable error code (`body.code`) from a structured HTTP error (such as `ApiError`). */
export function errorCodeOf(error: unknown): string | undefined {
  if (!isHttpStatusError(error)) return undefined;
  const body = error.body;
  if (typeof body !== "object" || body === null || !("code" in body)) return undefined;
  const code = body.code;
  return typeof code === "string" && code.length > 0 ? code : undefined;
}

/** Returns `true` when an error indicates an older server lacking canonical `/api/threads/*` routes. */
export function isUnsupportedThreadRoute(error: unknown): boolean {
  return isHttpStatusError(error) && (error.status === 404 || error.status === 405 || error.status === 501);
}

/** Convenience helper asserting a [`HostHttpClient`] is directly usable as a [`TasksHttpClient`]. */
export type TasksHostHttpClient = HostHttpClient;
