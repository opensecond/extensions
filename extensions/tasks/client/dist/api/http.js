/** How the server names the person OpenSecond works for in task ownership and message delivery. */
export const OWNER = "owner";
/** How the server names the assistant in task ownership and message delivery. */
export const ASSISTANT = "assistant";
/** Request header carrying the caller's Space/room scope for canonical thread and work-item routes. */
export const CALLER_SCOPE_HEADER = "x-opensecond-scope";
/** Normalizes a `ChatFile` for send endpoints, preserving valid image dimensions and ThumbHash metadata. */
export function fileForSend(file) {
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
/** Builds a clean [`TasksHttpOptions`] object, returning `undefined` when no option is set. */
export function buildTasksHttpOptions(input) {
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
/** Adapts a legacy `(path, query, options)` HTTP client onto the framework-neutral [`TasksHttpClient`] port. */
export function adaptClientHttpToTasksHttp(http) {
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
/** Extracts a machine-readable error code (`body.code`) from a structured HTTP error (such as `ApiError`). */
export function errorCodeOf(error) {
    if (!isHttpStatusError(error))
        return undefined;
    const body = error.body;
    if (typeof body !== "object" || body === null || !("code" in body))
        return undefined;
    const code = body.code;
    return typeof code === "string" && code.length > 0 ? code : undefined;
}
/** Returns `true` when an error indicates an older server lacking canonical `/api/threads/*` routes. */
export function isUnsupportedThreadRoute(error) {
    return isHttpStatusError(error) && (error.status === 404 || error.status === 405 || error.status === 501);
}
