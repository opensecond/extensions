import type { ChatMsg, Issue, MessageRef } from "@opensecond/api-types";
export interface ParsedLegacyRollup {
    readonly parsedTitle: string | null;
    readonly parsedVerb: string | null;
    readonly rawBody: string;
    readonly realWords: string | null;
}
export declare function threadRefOf(msg: ChatMsg): MessageRef | undefined;
/** Whether a chat message represents a parent-chat thread update (roll-up) rendered as one row or card. */
export declare function isThreadUpdate(m: ChatMsg): boolean;
/** Strips legacy `Thread "<title>" <verb>:` and `<key> <verb>:` wrappers and drops empty/"Done"/title-only bodies. */
export declare function parseLegacyRollupText(text: string, fallbackTitle?: string | null, key?: string | null): ParsedLegacyRollup;
export declare function inferTriggerFromVerb(verb: string | null): string | null;
export declare function findMatchedIssue(issues: readonly Issue[] | undefined, taskId: number | null, threadRoomId: number | null): Issue | undefined;
export declare function threadUpdateTrigger(m: ChatMsg, matchedIssue?: Issue): string;
export declare function hasUpdateAttachments(m: ChatMsg, matchedIssue: Issue | undefined): boolean;
export interface LatestAskMap {
    readonly byTask: Map<number, number>;
    readonly byRoom: Map<number, number>;
}
export declare function latestAskIdByThread(chat: readonly ChatMsg[]): LatestAskMap;
export declare function isLatestAskInTimeline(m: ChatMsg, latest: LatestAskMap): boolean;
/** Whether a thread update is a bare finished row eligible for folding when 3+ appear in a row. */
export declare function isFoldableFinishedUpdate(m: ChatMsg, issues?: readonly Issue[]): boolean;
