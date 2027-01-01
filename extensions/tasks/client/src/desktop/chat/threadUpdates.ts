import type { AgentRow, ChatFile, ChatMsg, DecisionCardBlock, Issue, MessageRef, RoomRow } from "@opensecond/api-types";
import {
  findMatchedIssue,
  isFoldableFinishedUpdate,
  isThreadUpdate,
  parseLegacyRollupText,
  threadRefOf,
  threadUpdateTrigger,
  type ParsedLegacyRollup,
} from "./threadUpdateDetect.js";

export { isFoldableFinishedUpdate, isThreadUpdate, parseLegacyRollupText, type ParsedLegacyRollup };

export type ThreadUpdateKind = "done" | "ask" | "answered" | "stuck" | "stopped" | "resolved_ask" | "update";

export interface ThreadUpdateOption {
  readonly label: string;
  readonly choiceValue: string;
  readonly detail: string | null;
  readonly recommended: boolean;
}

export interface ThreadUpdateAttachment {
  readonly kind: "file" | "link";
  readonly name: string;
  readonly url: string;
  readonly file?: ChatFile;
  readonly ref?: MessageRef;
  readonly fileKind?: ChatFile["kind"];
  readonly isHtmlReport?: boolean;
}

export interface ThreadUpdateModel {
  readonly kind: ThreadUpdateKind;
  readonly title: string;
  readonly taskId: number | null;
  readonly taskKey: string | null;
  readonly threadRoomId: number | null;
  readonly agentId: string | null;
  readonly agentName: string | null;
  readonly hideAgent: boolean;
  readonly lead: string;
  readonly realWords: string | null;
  readonly reason: string | null;
  readonly question: string | null;
  readonly why: string | null;
  readonly options: readonly ThreadUpdateOption[];
  readonly chosenAnswer: string | null;
  readonly attachments: readonly ThreadUpdateAttachment[];
}

export interface ResolveThreadUpdateInput {
  readonly message: ChatMsg;
  readonly issues?: readonly Issue[];
  readonly agents?: readonly AgentRow[] | null;
  readonly rooms?: readonly RoomRow[] | null;
  readonly isDirectDm?: boolean;
  readonly dmAgentId?: string | null;
  readonly isLatestAskForThread?: boolean;
}

function decisionBlockOf(msg: ChatMsg): DecisionCardBlock | undefined {
  const block = msg.blocks?.find((b) => b.kind === "decision");
  return block ? (block.payload as DecisionCardBlock) : undefined;
}

function splitQuestionAndWhy(rawBody: string, fallbackTitle: string): { question: string; why: string | null } {
  const clean = rawBody.trim();
  if (!clean) return { question: fallbackTitle, why: null };
  const qIndex = clean.indexOf("?");
  if (qIndex >= 0) {
    const question = clean.slice(0, qIndex + 1).trim();
    const rest = clean.slice(qIndex + 1).trim();
    return { question: question || fallbackTitle, why: rest || null };
  }
  return { question: clean, why: null };
}

function normalizeOptions(
  source: Pick<DecisionCardBlock, "choices" | "options" | "notes" | "recommend"> | null | undefined,
): ThreadUpdateOption[] {
  if (!source) return [];
  const choices = source.choices ?? [];
  const options = source.options ?? [];
  const notes = source.notes ?? [];
  const out: ThreadUpdateOption[] = [];

  if (choices.length > 0) {
    for (let idx = 0; idx < choices.length; idx += 1) {
      const c = choices[idx];
      if (!c) continue;
      const choiceValue = c.label.trim();
      if (!choiceValue) continue;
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
    if (!raw) continue;
    out.push({
      label: raw,
      choiceValue: raw,
      detail: notes[idx]?.trim() || null,
      recommended: source.recommend != null && source.recommend === idx,
    });
  }
  return out;
}

function collectAttachments(msg: ChatMsg, matchedIssue: Issue | undefined): ThreadUpdateAttachment[] {
  const out: ThreadUpdateAttachment[] = [];
  const seen = new Set<string>();
  const push = (item: ThreadUpdateAttachment) => {
    const dedupeKey = (item.url || item.name).trim().toLowerCase();
    if (!dedupeKey || seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    out.push(item);
  };

  for (const file of msg.files ?? []) {
    push({ kind: "file", name: file.name, url: file.url, file, fileKind: file.kind });
  }
  for (const ref of msg.refs ?? []) {
    if (ref.kind === "thread") continue;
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
    const fileKind: ChatFile["kind"] = artifact.kind === "video" ? "video" : artifact.kind === "image" || artifact.thumb ? "image" : "file";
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

function findMatchedRoom(rooms: readonly RoomRow[] | null | undefined, threadRoomId: number | null): RoomRow | undefined {
  if (!rooms || threadRoomId == null) return undefined;
  return rooms.find((r) => r.id === threadRoomId);
}

function resolveAgent(input: {
  msg: ChatMsg;
  matchedIssue: Issue | undefined;
  matchedRoom: RoomRow | undefined;
  agents: readonly AgentRow[] | null | undefined;
}): { agentId: string | null; agentName: string | null } {
  const { msg, matchedIssue, matchedRoom, agents } = input;
  const list = agents ?? [];
  const candidates: string[] = [];

  if (msg.authorAgentId?.trim()) candidates.push(msg.authorAgentId.trim());
  if (matchedIssue?.assigneeAgentId?.trim()) candidates.push(matchedIssue.assigneeAgentId.trim());
  if (matchedIssue?.agent?.trim()) candidates.push(matchedIssue.agent.trim());
  if (matchedRoom?.leadAgentId?.trim()) candidates.push(matchedRoom.leadAgentId.trim());
  if (matchedRoom?.agents && matchedRoom.agents.length === 1) {
    const solo = matchedRoom.agents[0]?.agent?.trim();
    if (solo) candidates.push(solo);
  }

  for (const candidate of candidates) {
    const lowered = candidate.toLowerCase();
    const byIdOrName = list.find((a) => a.id === candidate || a.name.trim().toLowerCase() === lowered);
    if (byIdOrName) {
      return { agentId: byIdOrName.id, agentName: byIdOrName.name.trim() || byIdOrName.id };
    }
    const rosterMatch = matchedRoom?.agents?.find((r) => r.agent === candidate || (r.name?.trim().toLowerCase() ?? "") === lowered);
    if (rosterMatch) {
      return { agentId: rosterMatch.agent, agentName: rosterMatch.name?.trim() || rosterMatch.agent };
    }
    if (matchedIssue?.agent?.trim() === candidate) {
      return { agentId: candidate, agentName: candidate };
    }
  }

  return { agentId: null, agentName: null };
}

function leadFor(kind: ThreadUpdateKind, agentName: string | null, hideAgent: boolean): string {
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
export function resolveThreadUpdate(input: ResolveThreadUpdateInput): ThreadUpdateModel {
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

  const { agentId, agentName } = resolveAgent({ msg: message, matchedIssue, matchedRoom, agents });
  const hideAgent = agentName === null || (Boolean(isDirectDm) && dmAgentId != null && agentId === dmAgentId);

  const decisionBlock = decisionBlockOf(message);
  const trigger = threadUpdateTrigger(message, matchedIssue);
  const attachments = collectAttachments(message, matchedIssue);

  let kind: ThreadUpdateKind;
  let reason: string | null = null;
  let question: string | null = null;
  let why: string | null = null;
  let options: ThreadUpdateOption[] = [];
  let chosenAnswer: string | null = null;
  let realWords: string | null = parsed.realWords;

  if (decisionBlock?.state === "answered" || decisionBlock?.state === "resolved") {
    const choice = decisionBlock.answeredChoice?.trim();
    if (choice) {
      kind = "answered";
      chosenAnswer = choice;
    } else {
      kind = "resolved_ask";
    }
    realWords = null;
  } else if (trigger === "ask") {
    const parsedSplit = splitQuestionAndWhy(parsed.rawBody, title);
    if (!isLatestAskForThread) {
      kind = "resolved_ask";
      realWords = null;
    } else if (decisionBlock) {
      kind = "ask";
      question = decisionBlock.question?.trim() || parsedSplit.question;
      why = decisionBlock.context?.trim() || decisionBlock.brief?.[0]?.trim() || parsedSplit.why;
      options = normalizeOptions(decisionBlock);
      realWords = null;
    } else if (matchedIssue) {
      if (matchedIssue.status === "waiting") {
        kind = "ask";
        const issueDecision = matchedIssue.decision;
        question = issueDecision?.question?.trim() || matchedIssue.action?.trim() || parsedSplit.question;
        why = issueDecision?.context?.trim() || issueDecision?.brief?.[0]?.trim() || parsedSplit.why;
        options = normalizeOptions(issueDecision);
      } else {
        kind = "resolved_ask";
      }
      realWords = null;
    } else if (issues !== undefined) {
      kind = "resolved_ask";
      realWords = null;
    } else {
      kind = "ask";
      question = parsedSplit.question;
      why = parsedSplit.why;
      options = [];
      realWords = null;
    }
  } else if (trigger === "blocked" || trigger === "stuck" || trigger === "failed") {
    kind = "stuck";
    reason = parsed.realWords || matchedIssue?.action?.trim() || null;
    realWords = null;
  } else if (trigger === "stopped" || trigger === "canceled" || trigger === "cancelled") {
    kind = "stopped";
    realWords = null;
  } else if (trigger === "plan_step") {
    kind = "update";
  } else {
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
