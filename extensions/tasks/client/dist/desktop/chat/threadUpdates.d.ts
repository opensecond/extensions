import type { AgentRow, ChatFile, ChatMsg, Issue, MessageRef, RoomRow } from "@opensecond/api-types";
import { isFoldableFinishedUpdate, isThreadUpdate, parseLegacyRollupText, type ParsedLegacyRollup } from "./threadUpdateDetect.js";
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
/** Resolves a thread update message into a single-row or single-card view model. */
export declare function resolveThreadUpdate(input: ResolveThreadUpdateInput): ThreadUpdateModel;
