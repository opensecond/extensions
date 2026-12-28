/** Fixed digest schema version used when computing Ops report payload digests. */
export const OPS_REPORT_DIGEST_VERSION = 1;
/** Maximum Unicode scalar length allowed for the optional Ops report owner note. */
export const OPS_REPORT_NOTE_MAX_CHARS = 280;
/** Formats an Ops report status into a short human-readable label. */
export function formatOpsReportStatusLabel(status) {
    if (status === "investigating")
        return "Investigating";
    if (status === "resolved")
        return "Resolved";
    if (status === "open")
        return "Open";
    const trimmed = status.trim();
    return trimmed.length > 0 ? trimmed : "Open";
}
/** Returns the display label used in Ops preview/status badges (`Open`, `Investigating`, or `Resolved`). */
export function opsStatusLabel(status) {
    if (status === "investigating")
        return "Investigating";
    if (status === "resolved")
        return "Resolved";
    return "Open";
}
/** Maps an Ops report status to a platform-neutral badge tone. */
export function opsReportStatusTone(status) {
    if (status === "resolved")
        return "done";
    if (status === "investigating")
        return "warning";
    if (status === "open")
        return "info";
    return "muted";
}
/** Returns `true` when the incident report has not yet been resolved. */
export function isActiveOpsReportStatus(status) {
    return status !== "resolved";
}
/** Formats the resolved destination channel label with a single leading `#`. */
export function formatOpsTargetLabel(config, fallback = "ops") {
    const raw = config?.targetRoomName?.trim().replace(/^#+/, "") ?? "";
    const safeFallback = fallback.trim().replace(/^#+/, "") || "ops";
    return `#${raw.length > 0 ? raw : safeFallback}`;
}
/** Returns `true` when the Ops config resolves to a concrete destination room id. */
export function hasOpsTargetRoom(config) {
    return config?.targetRoomId !== null && config?.targetRoomId !== undefined;
}
/** Returns the title and explanation shown when a report submission hits a 409 preview mismatch. */
export function describeOpsMismatchReason(reason) {
    switch (reason) {
        case "message_changed":
            return { title: "The message changed.", body: "Not sent yet. Check it, then send." };
        case "note_redacted":
            return { title: "A key was hidden in your note.", body: "Not sent yet. Check the note, then send." };
        case "message_redacted":
            return { title: "A key was hidden in the message.", body: "Not sent yet. Check it, then send." };
        case "details_changed":
        case "version_mismatch":
            return { title: "The details changed.", body: "Not sent yet. Check them, then send." };
    }
}
/** Returns the title and explanation for any Ops review reason, including deleted messages. */
export function opsMismatchParts(reason) {
    if (reason === "message_deleted") {
        return { title: "The message was deleted.", body: "" };
    }
    switch (reason) {
        case "message_changed":
        case "note_redacted":
        case "message_redacted":
        case "details_changed":
        case "version_mismatch": {
            const parts = describeOpsMismatchReason(reason);
            return { title: parts.title, body: parts.body };
        }
        default:
            return { title: "The details changed.", body: "Not sent yet. Check them, then send." };
    }
}
/** Joins an Ops review reason's title and optional body into a single banner string. */
export function opsMismatchBanner(reason) {
    const parts = opsMismatchParts(reason);
    return parts.body ? `${parts.title} ${parts.body}` : parts.title;
}
/** Formats a compact one-line summary for an incident report receipt pill. */
export function summarizeOpsReportReceipt(receipt) {
    const status = formatOpsReportStatusLabel(receipt.status);
    const target = formatOpsTargetLabel({ targetRoomName: receipt.targetRoomName });
    const resolution = receipt.resolution?.trim() ?? "";
    return resolution.length > 0 ? `${status} · ${target} — ${resolution}` : `${status} · ${target}`;
}
/** Counts Ops reports by lifecycle status. */
export function countOpsReportsByStatus(reports) {
    let open = 0;
    let investigating = 0;
    let resolved = 0;
    for (const report of reports) {
        if (report.status === "open") {
            open += 1;
        }
        else if (report.status === "investigating") {
            investigating += 1;
        }
        else if (report.status === "resolved") {
            resolved += 1;
        }
    }
    return { total: reports.length, open, investigating, resolved };
}
/** Returns the first `incident_report` block attached to a message, if present. */
export function getIncidentReportBlock(blocks) {
    const hit = blocks?.find((b) => b.kind === "incident_report");
    return hit ? hit.payload : null;
}
/** Returns the first `ops_report_receipt` block attached to a message, if present. */
export function getOpsReportReceiptBlock(blocks) {
    const hit = blocks?.find((b) => b.kind === "ops_report_receipt");
    return hit ? hit.payload : null;
}
/** Returns `true` when a message carries an `incident_report` card (standalone and non-reportable). */
export function hasIncidentReportBlock(blocks) {
    return getIncidentReportBlock(blocks) !== null;
}
/** Generates a client idempotency key for safe offline Ops report retries. */
export function createClientReportId() {
    const cryptoApi = globalThis.crypto;
    if (typeof cryptoApi?.randomUUID === "function") {
        return cryptoApi.randomUUID();
    }
    return `ops-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
/** Formats an ISO timestamp using the device locale and clock style. */
export function formatOpsTime(iso) {
    if (!iso)
        return "";
    const ms = Date.parse(iso);
    if (Number.isNaN(ms))
        return "";
    return new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
/** Truncates a target channel name by Unicode scalar values with an ellipsis. */
export function truncateOpsTarget(name, max = 26) {
    const scalars = Array.from(name);
    if (scalars.length <= max)
        return name;
    return `${scalars
        .slice(0, max - 1)
        .join("")
        .trimEnd()}…`;
}
/** Formats a telemetry network state code into plain human-readable copy. */
export function formatOpsNetworkState(state) {
    if (state === "no_internet")
        return "Offline";
    if (state === "offline")
        return "Server unreachable";
    if (state === "degraded")
        return "Reconnecting";
    if (state === "online")
        return "Online";
    return state ? state : "";
}
/** Formats a telemetry transport code into plain human-readable copy. */
export function formatOpsTransport(transport) {
    if (transport === "direct")
        return "Direct";
    if (transport === "fallback")
        return "Fallback";
    if (transport === "preview")
        return "Preview";
    return transport ? transport : "";
}
/** Formats a platform identifier into plain human-readable copy. */
export function formatOpsPlatform(platform) {
    if (platform === "ios")
        return "iOS";
    if (platform === "android")
        return "Android";
    if (platform === "darwin")
        return "macOS";
    if (platform === "win32")
        return "Windows";
    if (platform === "linux")
        return "Linux";
    return platform ? platform : "";
}
/** Formats app version and platform into a compact label such as `0.1.0 on iOS`. */
export function formatOpsAppLabel(appVersion, platform) {
    const version = appVersion?.trim() ?? "";
    const platformLabel = formatOpsPlatform(platform);
    if (version && platformLabel)
        return `${version} on ${platformLabel}`;
    return version || platformLabel;
}
/** Builds expandable metadata chips summarizing what accompanies an Ops report. */
export function buildOpsDetailChips(input) {
    const chips = [];
    const srcRoom = input.source?.roomName ?? input.roomName ?? "";
    const srcSpace = input.source?.spaceName ?? input.spaceName ?? "";
    const srcMsgId = input.source?.messageId ?? input.messageId ?? null;
    const srcMsgAt = input.source?.messageAt ?? input.messageAt ?? null;
    const roomKind = input.source?.roomKind;
    const roomLabel = srcRoom ? (roomKind === "direct" ? srcRoom : `#${srcRoom}`) : roomKind === "bounded" ? "Thread" : "Chat";
    const roomRows = [];
    if (srcSpace)
        roomRows.push({ label: "Space", value: srcSpace });
    if (srcRoom)
        roomRows.push({ label: roomKind === "bounded" ? "Thread" : "Room", value: roomKind === "direct" ? srcRoom : `#${srcRoom}` });
    if (srcMsgId != null)
        roomRows.push({ label: "Message", value: `#${srcMsgId}` });
    const msgTime = formatOpsTime(srcMsgAt);
    if (msgTime)
        roomRows.push({ label: "Time", value: msgTime });
    chips.push({ id: "room", label: roomLabel, rows: roomRows.length > 0 ? roomRows : [{ label: "Room", value: roomLabel }] });
    if (input.linked && (input.linked.taskKey || input.linked.taskTitle || input.linked.parentRoomName)) {
        const taskLabel = input.linked.taskKey || input.linked.taskTitle || "Task";
        const taskRows = [];
        if (input.linked.taskKey || input.linked.taskTitle) {
            taskRows.push({
                label: "Task",
                value: [input.linked.taskKey, input.linked.taskTitle].filter(Boolean).join(" · "),
            });
        }
        if (input.linked.taskStatus)
            taskRows.push({ label: "Status", value: input.linked.taskStatus });
        if (input.linked.parentRoomName)
            taskRows.push({ label: "Parent room", value: `#${input.linked.parentRoomName}` });
        chips.push({ id: "task", label: taskLabel, rows: taskRows });
    }
    if (input.runtime) {
        const modelRows = [];
        if (input.runtime.model)
            modelRows.push({ label: "Model", value: input.runtime.model });
        if (input.runtime.driver)
            modelRows.push({ label: "Runs on", value: input.runtime.driver });
        if (modelRows.length > 0) {
            chips.push({
                id: "model",
                label: input.runtime.model ?? input.runtime.driver ?? "Model",
                rows: modelRows,
            });
        }
        const runRows = [];
        if (input.runtime.runId != null)
            runRows.push({ label: "Run", value: String(input.runtime.runId) });
        if (input.runtime.sessionId)
            runRows.push({ label: "Session", value: input.runtime.sessionId });
        if (input.runtime.machine)
            runRows.push({ label: "Computer", value: input.runtime.machine });
        if (input.runtime.traceSteps != null)
            runRows.push({ label: "Steps", value: `${input.runtime.traceSteps} (only the number)` });
        if (runRows.length > 0) {
            chips.push({
                id: "run",
                label: input.runtime.runId != null ? `Run ${input.runtime.runId}` : (input.runtime.machine ?? "Run"),
                rows: runRows,
            });
        }
    }
    if (input.telemetry) {
        const platform = formatOpsPlatform(input.telemetry.platform);
        const version = input.telemetry.appVersion ?? "";
        const appRows = [];
        if (version)
            appRows.push({ label: "Version", value: version });
        if (platform)
            appRows.push({ label: "System", value: platform });
        if (appRows.length > 0) {
            chips.push({
                id: "app",
                label: formatOpsAppLabel(version, input.telemetry.platform) || "App",
                rows: appRows,
            });
        }
        const net = formatOpsNetworkState(input.telemetry.networkState);
        const conn = formatOpsTransport(input.telemetry.transport);
        const netRows = [];
        if (net)
            netRows.push({ label: "Network", value: net });
        if (conn)
            netRows.push({ label: "Connection", value: conn });
        if (netRows.length > 0) {
            chips.push({
                id: "network",
                label: net || conn || "Network",
                rows: netRows,
            });
        }
    }
    return chips;
}
/** Builds the message-menu action descriptor reflecting local outbox state or an existing receipt. */
export function buildOpsMenuDescriptor(receipt, localEntry) {
    const icon = "bug";
    if (localEntry) {
        const status = localEntry.status;
        if (status === "review") {
            return { kind: status, label: "Review before sending", subtitle: localEntry.payload.reviewMessage ?? "Check before sending", icon };
        }
        return {
            kind: status,
            label: "Report to Ops",
            subtitle: status === "sending" ? "Sending now" : status === "pending" ? "Waiting to send. Open or discard" : "Didn't send. Your note is kept",
            icon,
            ...(status === "sending" ? { disabled: true } : {}),
        };
    }
    if (receipt) {
        const time = formatOpsTime(receipt.status === "resolved" ? (receipt.resolvedAt ?? receipt.reportedAt) : receipt.reportedAt);
        if (receipt.status === "resolved") {
            return { kind: "report_again", label: "Report again", subtitle: time ? `Resolved ${time}` : "Resolved", icon };
        }
        const investigating = receipt.status === "investigating";
        return {
            kind: investigating ? "investigating" : "open",
            label: "Open the report",
            subtitle: investigating ? (time ? `Investigating · Reported ${time}` : "Investigating") : time ? `Reported ${time}` : "Reported",
            icon,
        };
    }
    return { kind: "new", label: "Report to Ops", subtitle: "Something in OpenSecond broke", icon };
}
/** Extracts structural HTTP status, error code, and mismatch payload from any host API error shape. */
export function extractOpsErrorInfo(err) {
    if (typeof err === "object" && err !== null) {
        const rec = err;
        const status = typeof rec.status === "number" ? rec.status : null;
        const bodyObj = typeof rec.body === "object" && rec.body !== null ? rec.body : null;
        const code = typeof rec.code === "string" ? rec.code : typeof bodyObj?.code === "string" ? bodyObj.code : null;
        const mismatch = bodyObj?.mismatch && typeof bodyObj.mismatch === "object" ? bodyObj.mismatch : null;
        const message = typeof rec.message === "string" && rec.message.length > 0 ? rec.message : "Could not send report to Ops.";
        return { status, code, mismatch, message };
    }
    return {
        status: null,
        code: null,
        mismatch: null,
        message: typeof err === "string" && err.length > 0 ? err : "Could not send report to Ops.",
    };
}
