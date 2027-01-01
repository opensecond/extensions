import type { TaskProposal } from "@opensecond/api-types";
/** What a proposal's card says under its title: its scope, else its summary. */
export declare function proposalLine(proposal: TaskProposal): string;
/** Uppercase category label indicating whether starting a proposal creates a routine or thread. */
export declare function proposalLabel(proposal: TaskProposal): string;
/** Sentence-case subtitle under a proposal's title, with optional ETA. */
export declare function proposalSubtitle(proposal: TaskProposal): string;
