import type { TaskProposal } from "@opensecond/api-types";

/** What a proposal's card says under its title: its scope, else its summary. */
export function proposalLine(proposal: TaskProposal): string {
  return proposal.scope?.trim() || proposal.summary;
}

/** Uppercase category label indicating whether starting a proposal creates a routine or thread. */
export function proposalLabel(proposal: TaskProposal): string {
  return proposal.kind === "routine" ? "PROPOSED ROUTINE" : "PROPOSED THREAD";
}

/** Sentence-case subtitle under a proposal's title, with optional ETA. */
export function proposalSubtitle(proposal: TaskProposal): string {
  const kind = proposal.kind === "routine" ? "Proposed routine" : "Proposed thread";
  const eta = proposal.eta?.trim();
  return eta ? `${kind} · ${eta}` : kind;
}
