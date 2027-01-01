const LEGACY_THREAD_RE = /^Thread\s+"([^"]+)"\s+(finished|is blocked|needs your decision|was stopped|stopped|failed|is stuck|updated)(?::\s*([\s\S]*)|\.?\s*)$/i;
const BARE_DONE_RE = /^(?:done|finished)\.?$/i;
function hasIncidentReportBlock(blocks) {
    return Boolean(blocks?.some((b) => b.kind === "incident_report"));
}
function stripTrailingPeriod(value) {
    return value.trim().replace(/\.+$/, "").trim().toLowerCase();
}
function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function threadRefOf(msg) {
    return msg.refs?.find((r) => r.kind === "thread" && (r.room != null || r.task != null));
}
function decisionBlockOf(msg) {
    const block = msg.blocks?.find((b) => b.kind === "decision");
    return block ? block.payload : undefined;
}
function inferAgentRole(agentId, name) {
    if (agentId === "main")
        return "lead";
    const seed = `${agentId}:${name}`.toLowerCase();
    if (seed.includes("design") || seed.includes("ui"))
        return "designer";
    if (seed.includes("ops") || seed.includes("infra") || seed.includes("sec"))
        return "ops";
    if (seed.includes("research") || seed.includes("analyst"))
        return "researcher";
    return "builder";
}
/** Returns `true` when a chat message represents a parent-chat thread update (roll-up). */
export function isThreadUpdate(message) {
    if (message.mine || hasIncidentReportBlock(message.blocks))
        return false;
    return message.rollup != null || (Boolean(message.event) && Boolean(threadRefOf(message)));
}
/** Strips legacy `Thread "<title>" <verb>:` and `<key> <verb>:` wrappers and drops empty/"Done"/title-only bodies. */
export function parseLegacyRollupText(text, fallbackTitle, key) {
    const trimmed = text.trim();
    let parsedTitle = null;
    let parsedVerb = null;
    let rawBody = trimmed;
    const legacyMatch = LEGACY_THREAD_RE.exec(trimmed);
    if (legacyMatch) {
        parsedTitle = legacyMatch[1]?.trim() || null;
        parsedVerb = legacyMatch[2]?.toLowerCase() ?? null;
        rawBody = (legacyMatch[3] ?? "").trim();
    }
    else if (key?.trim()) {
        const keyRe = new RegExp(`^${escapeRegExp(key.trim())}\\s+(done|finished|blocked|ask|needs your decision|stopped|failed|stuck|updated)(?::\\s*([\\s\\S]*)|\\.?\\s*)$`, "i");
        const keyMatch = keyRe.exec(trimmed);
        if (keyMatch) {
            parsedVerb = keyMatch[1]?.toLowerCase() ?? null;
            rawBody = (keyMatch[2] ?? "").trim();
        }
    }
    const normalizedBody = stripTrailingPeriod(rawBody);
    const matchesFallbackTitle = Boolean(fallbackTitle && normalizedBody && normalizedBody === stripTrailingPeriod(fallbackTitle));
    const matchesParsedTitle = Boolean(parsedTitle && normalizedBody && normalizedBody === stripTrailingPeriod(parsedTitle));
    const realWords = !rawBody || BARE_DONE_RE.test(rawBody) || matchesFallbackTitle || matchesParsedTitle ? null : rawBody;
    return { parsedTitle, parsedVerb, rawBody, realWords };
}
function inferTriggerFromVerb(verb) {
    if (!verb)
        return null;
    if (verb === "finished" || verb === "done")
        return "done";
    if (verb === "needs your decision" || verb === "ask")
        return "ask";
    if (verb === "is blocked" || verb === "blocked" || verb === "is stuck" || verb === "stuck" || verb === "failed")
        return "blocked";
    if (verb === "was stopped" || verb === "stopped")
        return "stopped";
    if (verb === "updated")
        return "plan_step";
    return null;
}
function splitQuestionAndWhy(rawBody, fallbackTitle) {
    const clean = rawBody.trim();
    if (!clean)
        return { question: fallbackTitle, why: null };
    const qIndex = clean.indexOf("?");
    if (qIndex >= 0) {
        const question = clean.slice(0, qIndex + 1).trim();
        const rest = clean.slice(qIndex + 1).trim();
        return { question: question || fallbackTitle, why: rest || null };
    }
    return { question: clean, why: null };
}
function normalizeOptions(source) {
    if (!source)
        return [];
    const choices = source.choices ?? [];
    const options = source.options ?? [];
    const notes = source.notes ?? [];
    const out = [];
    if (choices.length > 0) {
        for (let idx = 0; idx < choices.length; idx += 1) {
            const c = choices[idx];
            if (!c)
                continue;
            const choiceValue = c.label.trim();
            if (!choiceValue)
                continue;
            const fields = c.fields
                ?.map((f) => f.v.trim())
                .filter(Boolean)
                .join(" · ");
            out.push({
                label: c.title?.trim() || choiceValue,
                choiceValue,
                detail: c.summary?.trim() || fields || notes[idx]?.trim() || null,
                recommended: source.recommend != null && source.recommend === idx,
            });
        }
        return out;
    }
    for (let idx = 0; idx < options.length; idx += 1) {
        const raw = (options[idx] ?? "").trim();
        if (!raw)
            continue;
        out.push({
            label: raw,
            choiceValue: raw,
            detail: notes[idx]?.trim() || null,
            recommended: source.recommend != null && source.recommend === idx,
        });
    }
    return out;
}
function hasKey(a, b, c, d) {
    return Boolean((a || b || c || d)?.trim());
}
/** Resolves the normalized trigger name (`done`, `ask`, `blocked`, `stopped`, `plan_step`) for a thread update. */
export function threadUpdateTrigger(message, matchedIssue) {
    const ref = threadRefOf(message);
    const rawTitle = message.rollup?.title ?? ref?.title ?? matchedIssue?.title ?? null;
    return (message.rollup?.trigger ??
        ref?.trigger ??
        inferTriggerFromVerb(parseLegacyRollupText(message.text, rawTitle, message.rollup?.key ?? null).parsedVerb) ??
        "done").toLowerCase();
}
/** Returns `true` when a thread update carries any files, non-thread refs, or task artifacts. */
export function hasUpdateAttachments(message, matchedIssue) {
    if (message.files?.some((f) => hasKey(f.url, f.name)))
        return true;
    if (message.refs?.some((r) => r.kind !== "thread" && hasKey(r.url, r.name, r.title, r.label)))
        return true;
    if (matchedIssue?.artifacts?.some((a) => hasKey(a.url, a.name)))
        return true;
    return false;
}
/** Builds a lookup map of the most recent `ask` thread-update message id per task and per thread room. */
export function latestAskIdByThread(chat) {
    const byTask = new Map();
    const byRoom = new Map();
    for (const m of chat) {
        if (!isThreadUpdate(m) || threadUpdateTrigger(m) !== "ask")
            continue;
        const ref = threadRefOf(m);
        const taskId = m.rollup?.task ?? ref?.task ?? null;
        const roomId = m.rollup?.room ?? ref?.room ?? null;
        if (taskId != null)
            byTask.set(taskId, m.id);
        if (roomId != null)
            byRoom.set(roomId, m.id);
    }
    return { byTask, byRoom };
}
/** Returns `true` when `message` is the latest ask for its thread (or is not an ask update). */
export function isLatestAskInTimeline(message, latest) {
    if (!isThreadUpdate(message) || threadUpdateTrigger(message) !== "ask")
        return true;
    const ref = threadRefOf(message);
    const taskId = message.rollup?.task ?? ref?.task ?? null;
    const roomId = message.rollup?.room ?? ref?.room ?? null;
    if (taskId != null && latest.byTask.get(taskId) !== message.id)
        return false;
    if (roomId != null && latest.byRoom.get(roomId) !== message.id)
        return false;
    return true;
}
function collectAttachments(msg, matchedIssue) {
    const out = [];
    const seen = new Set();
    const push = (item) => {
        const dedupeKey = (item.url || item.name).trim().toLowerCase();
        if (!dedupeKey || seen.has(dedupeKey))
            return;
        seen.add(dedupeKey);
        out.push(item);
    };
    for (const file of msg.files ?? []) {
        push({ kind: "file", name: file.name, url: file.url, file, fileKind: file.kind });
    }
    for (const ref of msg.refs ?? []) {
        if (ref.kind === "thread")
            continue;
        const url = ref.url ?? "";
        const isFile = ref.kind === "file" || ref.kind === "report" || url.startsWith("/");
        push({
            kind: isFile ? "file" : "link",
            name: ref.name || ref.title || ref.label,
            url,
            ref,
            fileKind: isFile ? "file" : undefined,
            isHtmlReport: ref.kind === "report",
        });
    }
    for (const artifact of matchedIssue?.artifacts ?? []) {
        const isLink = artifact.kind === "link" || /^(?:https?|opensecond):\/\//i.test(artifact.url);
        const fileKind = artifact.kind === "video" ? "video" : artifact.kind === "image" || artifact.thumb ? "image" : "file";
        push({
            kind: isLink ? "link" : "file",
            name: artifact.name,
            url: artifact.url,
            fileKind: isLink ? undefined : fileKind,
            isHtmlReport: !isLink && artifact.kind === "html",
        });
    }
    return out;
}
function findMatchedIssue(issues, taskId, threadRoomId) {
    if (!issues || issues.length === 0)
        return undefined;
    if (taskId != null) {
        const byTask = issues.find((i) => i.id === taskId);
        if (byTask)
            return byTask;
    }
    if (threadRoomId != null) {
        return issues.find((i) => i.threadRoom === threadRoomId);
    }
    return undefined;
}
function findMatchedRoom(rooms, threadRoomId) {
    if (!rooms || threadRoomId == null)
        return undefined;
    return rooms.find((r) => r.id === threadRoomId);
}
function resolveAgent(input) {
    const { msg, matchedIssue, matchedRoom, agents } = input;
    const list = agents ?? [];
    const candidates = [];
    if (msg.authorAgentId?.trim())
        candidates.push(msg.authorAgentId.trim());
    if (matchedIssue?.assigneeAgentId?.trim())
        candidates.push(matchedIssue.assigneeAgentId.trim());
    if (matchedIssue?.agent?.trim())
        candidates.push(matchedIssue.agent.trim());
    if (matchedRoom?.leadAgentId?.trim())
        candidates.push(matchedRoom.leadAgentId.trim());
    if (matchedRoom?.agents && matchedRoom.agents.length === 1) {
        const solo = matchedRoom.agents[0]?.agent?.trim();
        if (solo)
            candidates.push(solo);
    }
    for (const candidate of candidates) {
        const lowered = candidate.toLowerCase();
        const byIdOrName = list.find((a) => a.id === candidate || a.name.trim().toLowerCase() === lowered);
        if (byIdOrName) {
            const name = byIdOrName.name.trim() || byIdOrName.id;
            return { agentId: byIdOrName.id, agentName: name, agentRole: inferAgentRole(byIdOrName.id, name) };
        }
        const rosterMatch = matchedRoom?.agents?.find((r) => r.agent === candidate || (r.name?.trim().toLowerCase() ?? "") === lowered);
        if (rosterMatch) {
            const name = rosterMatch.name?.trim() || rosterMatch.agent;
            return { agentId: rosterMatch.agent, agentName: name, agentRole: inferAgentRole(rosterMatch.agent, name) };
        }
        if (matchedIssue?.agent?.trim() === candidate) {
            return { agentId: candidate, agentName: candidate, agentRole: inferAgentRole(candidate, candidate) };
        }
    }
    return { agentId: null, agentName: null, agentRole: null };
}
function leadFor(kind, agentName, hideAgent) {
    const showName = !hideAgent && agentName !== null;
    switch (kind) {
        case "done":
            return showName ? `${agentName} finished` : "Finished";
        case "stuck":
            return showName ? `${agentName} is stuck` : "Stuck";
        case "stopped":
            return showName ? `${agentName} was stopped` : "Stopped";
        case "resolved_ask":
            return showName ? `${agentName} asked` : "Answered";
        case "update":
            return showName ? `${agentName} updated` : "Updated";
        case "ask":
            return showName ? `${agentName} asks` : "";
        case "answered":
            return "";
    }
}
/** Resolves a thread update message into a single-row or single-card view model. */
export function resolveThreadUpdate(input) {
    const { message, issues, agents, rooms, isDirectDm = false, dmAgentId = null, isLatestAskForThread = true } = input;
    const threadRef = threadRefOf(message);
    const taskId = message.rollup?.task ?? threadRef?.task ?? null;
    const threadRoomId = message.rollup?.room ?? threadRef?.room ?? null;
    const taskKey = message.rollup?.key ?? null;
    const matchedIssue = findMatchedIssue(issues, taskId, threadRoomId);
    const matchedRoom = findMatchedRoom(rooms, threadRoomId);
    const rawTitle = message.rollup?.title ?? threadRef?.title ?? matchedIssue?.title ?? null;
    const parsed = parseLegacyRollupText(message.text, rawTitle, taskKey);
    const title = (rawTitle || parsed.parsedTitle || taskKey || threadRef?.label || "Thread").trim();
    const { agentId, agentName, agentRole } = resolveAgent({ msg: message, matchedIssue, matchedRoom, agents });
    const hideAgent = agentName === null || (Boolean(isDirectDm) && dmAgentId != null && agentId === dmAgentId);
    const decisionBlock = decisionBlockOf(message);
    const trigger = threadUpdateTrigger(message, matchedIssue);
    const attachments = collectAttachments(message, matchedIssue);
    let kind;
    let reason = null;
    let question = null;
    let why = null;
    let options = [];
    let chosenAnswer = null;
    let realWords = parsed.realWords;
    if (decisionBlock?.state === "answered" || decisionBlock?.state === "resolved") {
        const choice = decisionBlock.answeredChoice?.trim();
        if (choice) {
            kind = "answered";
            chosenAnswer = choice;
        }
        else {
            kind = "resolved_ask";
        }
        realWords = null;
    }
    else if (trigger === "ask") {
        const parsedSplit = splitQuestionAndWhy(parsed.rawBody, title);
        if (!isLatestAskForThread) {
            kind = "resolved_ask";
            realWords = null;
        }
        else if (decisionBlock) {
            kind = "ask";
            question = decisionBlock.question?.trim() || parsedSplit.question;
            why = decisionBlock.context?.trim() || decisionBlock.brief?.[0]?.trim() || parsedSplit.why;
            options = normalizeOptions(decisionBlock);
            realWords = null;
        }
        else if (matchedIssue) {
            if (matchedIssue.status === "waiting") {
                kind = "ask";
                const issueDecision = matchedIssue.decision;
                question = issueDecision?.question?.trim() || matchedIssue.action?.trim() || parsedSplit.question;
                why = issueDecision?.context?.trim() || issueDecision?.brief?.[0]?.trim() || parsedSplit.why;
                options = normalizeOptions(issueDecision);
            }
            else {
                kind = "resolved_ask";
            }
            realWords = null;
        }
        else if (issues !== undefined) {
            kind = "resolved_ask";
            realWords = null;
        }
        else {
            kind = "ask";
            question = parsedSplit.question;
            why = parsedSplit.why;
            options = [];
            realWords = null;
        }
    }
    else if (trigger === "blocked" || trigger === "stuck" || trigger === "failed") {
        kind = "stuck";
        reason = parsed.realWords || matchedIssue?.action?.trim() || null;
        realWords = null;
    }
    else if (trigger === "stopped" || trigger === "canceled" || trigger === "cancelled") {
        kind = "stopped";
        realWords = null;
    }
    else if (trigger === "plan_step") {
        kind = "update";
    }
    else {
        kind = "done";
    }
    return {
        kind,
        title,
        taskId,
        taskKey,
        threadRoomId,
        agentId,
        agentName,
        agentRole,
        hideAgent,
        lead: leadFor(kind, agentName, hideAgent),
        realWords,
        reason,
        question,
        why,
        options,
        chosenAnswer,
        attachments,
    };
}
/** Returns `true` when a thread update is a bare finished row eligible for folding when 3+ appear in a row. */
export function isFoldableFinishedUpdate(message, issues) {
    if (!isThreadUpdate(message))
        return false;
    if (message.blocks?.some((b) => b.kind === "decision"))
        return false;
    const threadRef = threadRefOf(message);
    const taskId = message.rollup?.task ?? threadRef?.task ?? null;
    const roomId = message.rollup?.room ?? threadRef?.room ?? null;
    const matchedIssue = findMatchedIssue(issues, taskId, roomId);
    const rawTitle = message.rollup?.title ?? threadRef?.title ?? matchedIssue?.title ?? null;
    const parsed = parseLegacyRollupText(message.text, rawTitle, message.rollup?.key ?? null);
    const trigger = (message.rollup?.trigger ?? threadRef?.trigger ?? inferTriggerFromVerb(parsed.parsedVerb) ?? "done").toLowerCase();
    if (trigger !== "done")
        return false;
    if (parsed.realWords !== null)
        return false;
    return !hasUpdateAttachments(message, matchedIssue);
}
