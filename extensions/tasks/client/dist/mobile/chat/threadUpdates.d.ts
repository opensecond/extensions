import type { AgentRow, ChatFile, ChatMsg, Issue, MessageRef, RoomRow } from "@opensecond/api-types";
/** Visual kind for a parent-chat thread update row or card. */
export type ThreadUpdateKind = "done" | "ask" | "answered" | "stuck" | "stopped" | "resolved_ask" | "update";
/** Option button rendered on an inline thread-update ask card. */
export interface ThreadUpdateOption {
    readonly label: string;
    readonly choiceValue: string;
    readonly detail: string | null;
    readonly recommended: boolean;
}
/** File or link attachment surfaced on a thread update row. */
export interface ThreadUpdateAttachment {
    readonly kind: "file" | "link";
    readonly name: string;
    readonly url: string;
    readonly file?: ChatFile;
    readonly ref?: MessageRef;
    readonly fileKind?: ChatFile["kind"];
    readonly isHtmlReport?: boolean;
}
/** Parsed legacy rollup wrapper components. */
export interface ParsedLegacyRollup {
    readonly parsedTitle: string | null;
    readonly parsedVerb: string | null;
    readonly rawBody: string;
    readonly realWords: string | null;
}
/** Resolved view model for a single parent-chat thread update message. */
export interface ThreadUpdateModel {
    readonly kind: ThreadUpdateKind;
    readonly title: string;
    readonly taskId: number | null;
    readonly taskKey: string | null;
    readonly threadRoomId: number | null;
    readonly agentId: string | null;
    readonly agentName: string | null;
    readonly agentRole: string | null;
    readonly hideAgent: boolean;
    readonly lead: string;
    /** Real result text written by the agent (never empty, "Done", or the title repeated). */
    readonly realWords: string | null;
    /** One-line reason shown under a stuck row. */
    readonly reason: string | null;
    /** Question text for an `ask` card. */
    readonly question: string | null;
    /** One-line explanation for why the question is asked. */
    readonly why: string | null;
    /** Decision options (recommended filled; none filled when `recommend` is unset). */
    readonly options: readonly ThreadUpdateOption[];
    /** Chosen answer once answered. */
    readonly chosenAnswer: string | null;
    /** Files or links produced by the thread (excludes `kind === "thread"` chips). */
    readonly attachments: readonly ThreadUpdateAttachment[];
}
/** Input passed to [`resolveThreadUpdate`]. */
export interface ResolveThreadUpdateInput {
    readonly message: ChatMsg;
    readonly issues?: readonly Issue[];
    readonly agents?: readonly AgentRow[] | null;
    readonly rooms?: readonly RoomRow[] | null;
    readonly isDirectDm?: boolean;
    readonly dmAgentId?: string | null;
    readonly isLatestAskForThread?: boolean;
}
/** Index tracking the latest ask message id per task and per thread room. */
export interface LatestAskMap {
    readonly byTask: ReadonlyMap<number, number>;
    readonly byRoom: ReadonlyMap<number, number>;
}
/** Returns `true` when a chat message represents a parent-chat thread update (roll-up). */
export declare function isThreadUpdate(message: ChatMsg): boolean;
/** Strips legacy `Thread "<title>" <verb>:` and `<key> <verb>:` wrappers and drops empty/"Done"/title-only bodies. */
export declare function parseLegacyRollupText(text: string, fallbackTitle?: string | null, key?: string | null): ParsedLegacyRollup;
/** Resolves the normalized trigger name (`done`, `ask`, `blocked`, `stopped`, `plan_step`) for a thread update. */
export declare function threadUpdateTrigger(message: ChatMsg, matchedIssue?: Issue): string;
/** Returns `true` when a thread update carries any files, non-thread refs, or task artifacts. */
export declare function hasUpdateAttachments(message: ChatMsg, matchedIssue: Issue | undefined): boolean;
/** Builds a lookup map of the most recent `ask` thread-update message id per task and per thread room. */
export declare function latestAskIdByThread(chat: readonly ChatMsg[]): LatestAskMap;
/** Returns `true` when `message` is the latest ask for its thread (or is not an ask update). */
export declare function isLatestAskInTimeline(message: ChatMsg, latest: LatestAskMap): boolean;
/** Resolves a thread update message into a single-row or single-card view model. */
export declare function resolveThreadUpdate(input: ResolveThreadUpdateInput): ThreadUpdateModel;
/** Returns `true` when a thread update is a bare finished row eligible for folding when 3+ appear in a row. */
export declare function isFoldableFinishedUpdate(message: ChatMsg, issues?: readonly Issue[]): boolean;
