/** What a proposal's card says under its title: its scope, else its summary. */
export function proposalLine(proposal) {
    return proposal.scope?.trim() || proposal.summary;
}
/** Uppercase category label indicating whether starting a proposal creates a routine or thread. */
export function proposalLabel(proposal) {
    return proposal.kind === "routine" ? "PROPOSED ROUTINE" : "PROPOSED THREAD";
}
/** Sentence-case subtitle under a proposal's title, with optional ETA. */
export function proposalSubtitle(proposal) {
    const kind = proposal.kind === "routine" ? "Proposed routine" : "Proposed thread";
    const eta = proposal.eta?.trim();
    return eta ? `${kind} · ${eta}` : kind;
}
