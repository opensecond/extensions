import type { ChatFile } from "@opensecond/api-types";
import type { HostHttpClient, HostHttpOptions, HostQueryValue } from "@opensecond/client-kernel";
/** How the server names the person OpenSecond works for in task ownership and message delivery. */
export declare const OWNER = "owner";
/** How the server names the assistant in task ownership and message delivery. */
export declare const ASSISTANT = "assistant";
/** Who a task, line, or step is from. */
export type Author = typeof OWNER | typeof ASSISTANT;
/** Request header carrying the caller's Space/room scope for canonical thread and work-item routes. */
export declare const CALLER_SCOPE_HEADER = "x-opensecond-scope";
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
export declare function fileForSend(file: ChatFile): SendChatFile;
/** Strips `undefined` keys from a query dictionary, returning `undefined` when empty. */
export declare function cleanQueryParams(query: Readonly<Record<string, HostQueryValue>> | undefined): Record<string, HostQueryValue> | undefined;
/** Builds a clean [`TasksHttpOptions`] object, returning `undefined` when no option is set. */
export declare function buildTasksHttpOptions(input?: {
    readonly query?: Readonly<Record<string, HostQueryValue>>;
    readonly signal?: AbortSignal;
    readonly timeoutMs?: number;
    readonly headers?: Readonly<Record<string, string>>;
}): TasksHttpOptions | undefined;
/** Adapts a legacy `(path, query, options)` HTTP client onto the framework-neutral [`TasksHttpClient`] port. */
export declare function adaptClientHttpToTasksHttp(http: LegacyClientHttp): TasksHttpClient;
/** Structural check matching HTTP error objects carrying a numeric `status` (including `ApiError`). */
export declare function isHttpStatusError(error: unknown): error is {
    readonly status: number;
    readonly message?: string;
    readonly body?: unknown;
    readonly unreachable?: boolean;
};
/** Extracts a machine-readable error code (`body.code`) from a structured HTTP error (such as `ApiError`). */
export declare function errorCodeOf(error: unknown): string | undefined;
/** Returns `true` when an error indicates an older server lacking canonical `/api/threads/*` routes. */
export declare function isUnsupportedThreadRoute(error: unknown): boolean;
/** Convenience helper asserting a [`HostHttpClient`] is directly usable as a [`TasksHttpClient`]. */
export type TasksHostHttpClient = HostHttpClient;
