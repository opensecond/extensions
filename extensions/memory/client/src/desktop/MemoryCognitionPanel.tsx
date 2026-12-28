import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import type {
  MemoryConceptLinkKind,
  MemoryGraphLinkRequest,
  MemoryGraphResponse,
  MemoryGroundingResponse,
  MemoryRetentionOutcome,
  MemoryRetentionResponse,
  MemoryRevisionsResponse,
  SpaceView,
} from "@opensecond/api-types";
import type { HostUiBridge } from "@opensecond/client-kernel/host";
import { formatMemoryPercent, formatMemoryRetentionReviewSummary, getMemoryStatusTone } from "../model.js";
import {
  MemoryBadge,
  MemoryButton,
  MemoryCheckbox,
  MemoryInput,
  MemorySegmentedControl,
  MemorySelect,
  TOKENS,
  resolveMemoryClient,
  type MemoryClientLike,
} from "./primitives.js";

export type MemoryCognitionTab = "grounding" | "graph" | "retention";

export interface MemoryLinkFormState {
  readonly fromConcept: string;
  readonly fromTitle: string;
  readonly toConcept: string;
  readonly toTitle: string;
  readonly weight: string;
  readonly rationale: string;
}

export const INITIAL_LINK_FORM: MemoryLinkFormState = {
  fromConcept: "",
  fromTitle: "",
  toConcept: "",
  toTitle: "",
  weight: "1.0",
  rationale: "",
};

export const LINK_KINDS: readonly { readonly value: MemoryConceptLinkKind; readonly label: string }[] = [
  { value: "requires", label: "requires" },
  { value: "solves", label: "solves" },
  { value: "contrasts_with", label: "contrasts with" },
  { value: "part_of", label: "part of" },
  { value: "extends", label: "extends" },
];

export const REVIEW_OUTCOMES: readonly { readonly value: MemoryRetentionOutcome; readonly label: string }[] = [
  { value: "boost", label: "Boost" },
  { value: "easy", label: "Easy" },
  { value: "good", label: "Good" },
  { value: "hard", label: "Hard" },
  { value: "again", label: "Again" },
  { value: "ignore", label: "Ignore" },
];

const toFilterOptions = (allLabel: string, values: readonly string[]) => [
  { value: "", label: allLabel },
  ...values.map((value) => ({ value, label: value })),
];

export const GROUNDING_OPTIONS = toFilterOptions("All statuses", [
  "grounded",
  "low_trust",
  "ungrounded",
  "held",
  "superseded",
  "contested",
]);
export const REVISION_OPTIONS = toFilterOptions("All outcomes", [
  "superseded",
  "conflict_resolved",
  "rejected_by_entrenchment",
  "contested",
]);
export const HEALTH_OPTIONS = toFilterOptions("All", ["due", "fading", "solid", "new"]);

const ROW_CARD_STYLE: CSSProperties = {
  borderRadius: TOKENS.radiusMd,
  border: `1px solid ${TOKENS.borderSubtle}`,
  backgroundColor: TOKENS.bg,
};

/** Clamps a user-entered graph link weight string into `[0.1, 2.0]`, defaulting to `1`. */
export function clampMemoryLinkWeight(raw: string): number {
  return Math.min(2, Math.max(0.1, Number(raw) || 1));
}

/** Builds a normalized graph-link upsert payload, or `null` when either endpoint ID is empty. */
export function buildMemoryGraphLinkPayload(options: {
  readonly form: MemoryLinkFormState;
  readonly kind: MemoryConceptLinkKind;
  readonly shared: boolean;
  readonly spaceId?: number;
}): MemoryGraphLinkRequest | null {
  const fromConceptId = options.form.fromConcept.trim();
  const toConceptId = options.form.toConcept.trim();
  if (!fromConceptId || !toConceptId) return null;
  const rationale = options.form.rationale.trim();
  const fromTitle = options.form.fromTitle.trim();
  const toTitle = options.form.toTitle.trim();
  return {
    fromConceptId,
    toConceptId,
    kind: options.kind,
    weight: clampMemoryLinkWeight(options.form.weight),
    ...(rationale ? { rationale } : {}),
    ...(options.shared ? { shared: true } : options.spaceId ? { spaceId: options.spaceId } : {}),
    ...(fromTitle ? { fromTitle } : {}),
    ...(toTitle ? { toTitle } : {}),
  };
}

/** Props for the Desktop 3-tab Memory & Cognition inspector. */
export interface MemoryCognitionPanelProps {
  readonly tab: MemoryCognitionTab;
  readonly client: MemoryClientLike | null;
  readonly spaceId?: number;
  readonly spaces: readonly SpaceView[];
  readonly onMutated: () => void;
  readonly ui?: HostUiBridge;
}

/** Inspector for Grounding & Revisions, Space-partitioned Concept Graph, and FSRS-5 Retention. */
export function MemoryCognitionPanel({ tab, client: clientProp, spaceId, onMutated, ui }: MemoryCognitionPanelProps) {
  const client = useMemo(() => resolveMemoryClient(clientProp), [clientProp]);

  const [groundingFilter, setGroundingFilter] = useState("");
  const [revisionFilter, setRevisionFilter] = useState("");
  const [grounding, setGrounding] = useState<MemoryGroundingResponse | null>(null);
  const [revisions, setRevisions] = useState<MemoryRevisionsResponse | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const [focusConcept, setFocusConcept] = useState("");
  const [maxHops, setMaxHops] = useState("1");
  const [graph, setGraph] = useState<MemoryGraphResponse | null>(null);
  const [linkForm, setLinkForm] = useState<MemoryLinkFormState>(INITIAL_LINK_FORM);
  const [linkKind, setLinkKind] = useState<MemoryConceptLinkKind>("requires");
  const [linkShared, setLinkShared] = useState(false);

  const [healthFilter, setHealthFilter] = useState("");
  const [belowOnly, setBelowOnly] = useState(false);
  const [retention, setRetention] = useState<MemoryRetentionResponse | null>(null);
  const [lastInterval, setLastInterval] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const patchLinkForm = (patch: Partial<MemoryLinkFormState>) => setLinkForm((cur) => ({ ...cur, ...patch }));
  const notifyError = (title: string, err: unknown): void => {
    const description = err instanceof Error ? err.message : "";
    if (ui) {
      ui.notify({ title, body: description, tone: "danger" });
      return;
    }
    setError(description ? `${title}: ${description}` : title);
  };

  const runLoad = useCallback(async (fallback: string, load: () => Promise<void>) => {
    setError(null);
    try {
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : fallback);
    }
  }, []);

  const loadGrounding = useCallback(async () => {
    if (!client) return;
    await runLoad("Could not load grounding and revisions", async () => {
      const [g, r] = await Promise.all([
        client.getGrounding({ ...(groundingFilter ? { status: groundingFilter } : {}), limit: 30 }),
        client.getRevisions({ ...(revisionFilter ? { outcome: revisionFilter } : {}), limit: 30 }),
      ]);
      setGrounding(g);
      setRevisions(r);
    });
  }, [client, groundingFilter, revisionFilter, runLoad]);

  const loadGraph = useCallback(async () => {
    if (!client) return;
    await runLoad("Could not load concept graph", async () => {
      setGraph(
        await client.getGraph({
          ...(spaceId ? { spaceId } : {}),
          ...(focusConcept ? { conceptId: focusConcept, maxHops: Number(maxHops) || 1 } : {}),
        }),
      );
    });
  }, [client, focusConcept, maxHops, runLoad, spaceId]);

  const loadRetention = useCallback(async () => {
    if (!client) return;
    await runLoad("Could not load retention items", async () => {
      setRetention(
        await client.getRetention({
          ...(spaceId ? { spaceId } : {}),
          ...(healthFilter ? { health: healthFilter } : {}),
          ...(belowOnly ? { belowThreshold: true } : {}),
          limit: 50,
        }),
      );
    });
  }, [belowOnly, client, healthFilter, runLoad, spaceId]);

  useEffect(() => {
    if (tab === "grounding") loadGrounding().catch(() => undefined);
    if (tab === "graph") loadGraph().catch(() => undefined);
    if (tab === "retention") loadRetention().catch(() => undefined);
  }, [loadGraph, loadGrounding, loadRetention, tab]);

  const handleResolveConflict = async (conflictId: string, winningClaimId: string): Promise<void> => {
    if (!client) return;
    setResolvingId(`${conflictId}:${winningClaimId}`);
    try {
      await client.resolveConflict({ conflictId, winningClaimId });
      ui?.notify({ title: "Resolved memory conflict", tone: "success" });
      await loadGrounding();
      onMutated();
    } catch (err: unknown) {
      notifyError("Could not resolve conflict", err);
    } finally {
      setResolvingId(null);
    }
  };

  const handleAddLink = async (): Promise<void> => {
    const payload = buildMemoryGraphLinkPayload({ form: linkForm, kind: linkKind, shared: linkShared, spaceId });
    if (!client || !payload) return;
    try {
      await client.upsertGraphLink(payload);
      setLinkForm(INITIAL_LINK_FORM);
      ui?.notify({ title: "Linked concepts", tone: "success" });
      await loadGraph();
      onMutated();
    } catch (err: unknown) {
      notifyError("Could not link concepts", err);
    }
  };

  const handleReview = async (itemId: string, outcome: MemoryRetentionOutcome): Promise<void> => {
    if (!client) return;
    try {
      const res = await client.reviewRetention(itemId, { outcome, ...(spaceId ? { spaceId } : {}) });
      setRetention((cur) => (cur ? { ...cur, items: cur.items.map((it) => (it.itemId === itemId ? res.item : it)) } : cur));
      setLastInterval((cur) => ({ ...cur, [itemId]: `Next ${res.nextIntervalDays.toFixed(1)}d (${res.rating})` }));
      onMutated();
    } catch (err: unknown) {
      notifyError("Review failed", err);
    }
  };

  if (!client) return null;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: TOKENS.spaceMd,
        borderRadius: TOKENS.radiusMd,
        border: `1px solid ${TOKENS.borderSubtle}`,
        backgroundColor: TOKENS.insetBg,
        padding: TOKENS.spaceMd,
      }}
    >
      {error && (
        <p role="alert" style={{ margin: 0, fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.dangerText }}>
          {error}
        </p>
      )}

      {tab === "grounding" && (
        <div data-testid="memory-tab-grounding" style={{ display: "flex", flexDirection: "column", gap: TOKENS.spaceMd }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: TOKENS.spaceSm }}>
            <div style={{ width: 176 }}>
              <MemorySelect label="Grounding status" value={groundingFilter} onChange={setGroundingFilter} options={GROUNDING_OPTIONS} />
            </div>
            <div style={{ width: 208 }}>
              <MemorySelect label="Revision outcome" value={revisionFilter} onChange={setRevisionFilter} options={REVISION_OPTIONS} />
            </div>
          </div>

          {revisions && revisions.openConflicts.length > 0 && (
            <div data-testid="memory-open-conflicts" style={{ display: "flex", flexDirection: "column", gap: TOKENS.spaceSm }}>
              <div style={{ fontSize: TOKENS.captionSize, fontWeight: 600, color: TOKENS.text }}>
                {`Open Conflicts (${revisions.openConflicts.length})`}
              </div>
              {revisions.openConflicts.map((conflict) => (
                <div
                  key={conflict.conflictId}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    borderRadius: TOKENS.radiusMd,
                    border: `1px solid ${TOKENS.border}`,
                    padding: 10,
                  }}
                >
                  <div
                    style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: TOKENS.spaceSm, fontSize: TOKENS.captionSize }}
                  >
                    <span style={{ fontFamily: TOKENS.fontMono, fontWeight: 500, color: TOKENS.text }}>{conflict.slotKey}</span>
                    <MemoryBadge tone="warn">{conflict.conflictId}</MemoryBadge>
                  </div>
                  {conflict.contenders.map((cont) => (
                    <div
                      key={cont.claimId}
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: TOKENS.spaceSm,
                        borderRadius: TOKENS.radiusSm,
                        backgroundColor: TOKENS.bg,
                        padding: "6px 8px",
                        fontSize: TOKENS.captionSize,
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <span style={{ fontWeight: 500, color: TOKENS.text }}>{cont.value}</span>
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                            gap: 6,
                            fontSize: TOKENS.microSize,
                            color: TOKENS.textMuted,
                          }}
                        >
                          <MemoryBadge tone="neutral">{cont.authority}</MemoryBadge>
                          <span>{formatMemoryPercent(cont.confidence)}</span>
                          {cont.sources.length > 0 && <span>{cont.sources.join(", ")}</span>}
                        </div>
                      </div>
                      <MemoryButton
                        size="sm"
                        variant="secondary"
                        data-testid={`resolve-conflict-${conflict.conflictId}-${cont.claimId}`}
                        loading={resolvingId === `${conflict.conflictId}:${cont.claimId}`}
                        onClick={() => {
                          handleResolveConflict(conflict.conflictId, cont.claimId).catch(() => undefined);
                        }}
                      >
                        Accept claim
                      </MemoryButton>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          <div data-testid="memory-grounding-list" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ fontSize: TOKENS.captionSize, fontWeight: 600, color: TOKENS.text }}>
              {`Grounding Provenance (${grounding?.receipts.length ?? 0})`}
            </div>
            {(grounding?.receipts ?? []).length === 0 ? (
              <p style={{ margin: 0, fontSize: TOKENS.captionSize, color: TOKENS.textFaint }}>No grounding receipts match.</p>
            ) : (
              (grounding?.receipts ?? []).map((receipt) => (
                <div
                  key={receipt.receiptId}
                  style={{
                    ...ROW_CARD_STYLE,
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                    padding: "8px 10px",
                    fontSize: TOKENS.captionSize,
                  }}
                >
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                    <span style={{ fontFamily: TOKENS.fontMono, fontWeight: 500, color: TOKENS.text }}>
                      {receipt.factId ?? receipt.claimId}
                    </span>
                    <MemoryBadge tone={getMemoryStatusTone(receipt.groundingStatus)}>{receipt.groundingStatus}</MemoryBadge>
                    <MemoryBadge tone="neutral">{receipt.authority}</MemoryBadge>
                    <span style={{ color: TOKENS.textMuted }}>{receipt.speaker}</span>
                    <span style={{ fontVariantNumeric: "tabular-nums", color: TOKENS.textMuted }}>
                      {formatMemoryPercent(receipt.confidence)}
                    </span>
                  </div>
                  <div style={{ color: TOKENS.text }}>{receipt.value}</div>
                  <div style={{ fontFamily: TOKENS.fontMono, fontSize: TOKENS.microSize, color: TOKENS.textFaint }}>
                    {`${receipt.slotKey} · ${receipt.sourceRef}`}
                  </div>
                </div>
              ))
            )}
          </div>

          <div data-testid="memory-revisions-list" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ fontSize: TOKENS.captionSize, fontWeight: 600, color: TOKENS.text }}>
              {`Revision & Supersession History (${revisions?.receipts.length ?? 0})`}
            </div>
            {(revisions?.receipts ?? []).length === 0 ? (
              <p style={{ margin: 0, fontSize: TOKENS.captionSize, color: TOKENS.textFaint }}>No revision receipts match.</p>
            ) : (
              (revisions?.receipts ?? []).map((rev) => (
                <div
                  key={rev.receiptId}
                  style={{
                    ...ROW_CARD_STYLE,
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                    padding: "8px 10px",
                    fontSize: TOKENS.captionSize,
                  }}
                >
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                    <MemoryBadge tone={getMemoryStatusTone(rev.outcome)}>{rev.outcome}</MemoryBadge>
                    <span style={{ fontFamily: TOKENS.fontMono, fontWeight: 500, color: TOKENS.text }}>{rev.factId ?? rev.claimId}</span>
                    <MemoryBadge tone="neutral">{rev.authority}</MemoryBadge>
                    {rev.supersededBy && (
                      <span style={{ fontSize: TOKENS.microSize, color: TOKENS.textMuted }}>{`superseded by ${rev.supersededBy}`}</span>
                    )}
                    {rev.supersededIds.length > 0 && (
                      <span style={{ fontSize: TOKENS.microSize, color: TOKENS.textMuted }}>
                        {`replaces ${rev.supersededIds.join(", ")}`}
                      </span>
                    )}
                    {rev.incumbentId && (
                      <span style={{ fontSize: TOKENS.microSize, color: TOKENS.textMuted }}>{`kept ${rev.incumbentId}`}</span>
                    )}
                  </div>
                  <div style={{ color: TOKENS.textMuted }}>{rev.reason}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "graph" && (
        <div data-testid="memory-tab-graph" style={{ display: "flex", flexDirection: "column", gap: TOKENS.spaceMd }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: TOKENS.spaceSm }}>
            <MemorySegmentedControl
              aria-label="Neighborhood hops"
              value={maxHops}
              onChange={setMaxHops}
              options={["1", "2", "3", "4"].map((h) => ({ value: h, label: `${h} hop${h === "1" ? "" : "s"}` }))}
            />
            {focusConcept && (
              <MemoryButton size="sm" variant="ghost" onClick={() => setFocusConcept("")}>
                {`Clear focus (${focusConcept})`}
              </MemoryButton>
            )}
          </div>

          {graph?.hasPrerequisiteCycle && (
            <p
              style={{
                margin: 0,
                borderRadius: TOKENS.radiusMd,
                border: `1px solid ${TOKENS.border}`,
                backgroundColor: TOKENS.warnSoft,
                padding: "6px 10px",
                fontSize: TOKENS.captionSize,
                color: TOKENS.warnText,
              }}
            >
              Prerequisite cycle detected in visible concepts.
            </p>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ fontSize: TOKENS.captionSize, fontWeight: 600, color: TOKENS.text }}>
              {`Concepts (${graph?.nodes.length ?? 0})`}
            </div>
            {(graph?.nodes ?? []).map((node) => (
              <button
                key={node.conceptId}
                type="button"
                data-testid={`memory-graph-node-${node.conceptId}`}
                onClick={() => setFocusConcept(node.conceptId)}
                style={{
                  ...ROW_CARD_STYLE,
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  padding: "8px 10px",
                  textAlign: "left",
                  fontSize: TOKENS.captionSize,
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                  <span style={{ fontWeight: 500, color: TOKENS.text }}>{node.title}</span>
                  <span style={{ fontFamily: TOKENS.fontMono, fontSize: TOKENS.microSize, color: TOKENS.textFaint }}>{node.conceptId}</span>
                  <MemoryBadge tone="neutral">{node.shared ? "Shared" : node.scopeId}</MemoryBadge>
                  <MemoryBadge tone={getMemoryStatusTone(node.health)}>{node.health}</MemoryBadge>
                  <span style={{ fontVariantNumeric: "tabular-nums", color: TOKENS.textMuted }}>
                    {formatMemoryPercent(node.retrievability)}
                  </span>
                </div>
                {node.intuition && <div style={{ color: TOKENS.textMuted }}>{node.intuition}</div>}
                {node.formalAnchor && (
                  <div style={{ fontFamily: TOKENS.fontMono, fontSize: TOKENS.microSize, color: TOKENS.textFaint }}>
                    {node.formalAnchor}
                  </div>
                )}
                {node.whereItBreaks && (
                  <div style={{ fontSize: TOKENS.microSize, color: TOKENS.textMuted }}>{`Breaks: ${node.whereItBreaks}`}</div>
                )}
                {!node.prerequisitesReady && node.unreadyPrerequisites.length > 0 && (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: 4,
                      fontSize: TOKENS.microSize,
                      color: TOKENS.warnText,
                    }}
                  >
                    <span>Unready prerequisites:</span>
                    {node.unreadyPrerequisites.map((prereq) => (
                      <MemoryBadge key={prereq} tone="warn">
                        {prereq}
                      </MemoryBadge>
                    ))}
                  </div>
                )}
              </button>
            ))}
          </div>

          <div data-testid="memory-graph-links" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ fontSize: TOKENS.captionSize, fontWeight: 600, color: TOKENS.text }}>{`Links (${graph?.links.length ?? 0})`}</div>
            {(graph?.links ?? []).map((link) => (
              <div
                key={`${link.fromConceptId}-${link.kind}-${link.toConceptId}-${link.scopeId}`}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: 6,
                  borderRadius: TOKENS.radiusSm,
                  border: `1px solid ${TOKENS.borderSubtle}`,
                  backgroundColor: TOKENS.bg,
                  padding: "6px 10px",
                  fontSize: TOKENS.captionSize,
                }}
              >
                <span style={{ fontFamily: TOKENS.fontMono, color: TOKENS.text }}>{link.fromConceptId}</span>
                <MemoryBadge tone="neutral">{link.kind}</MemoryBadge>
                <span style={{ fontFamily: TOKENS.fontMono, color: TOKENS.text }}>{link.toConceptId}</span>
                <span style={{ fontSize: TOKENS.microSize, color: TOKENS.textFaint }}>{`w=${link.weight.toFixed(1)}`}</span>
                {link.rationale && <span style={{ color: TOKENS.textMuted }}>{`· ${link.rationale}`}</span>}
              </div>
            ))}
          </div>

          <div
            data-testid="memory-graph-link-form"
            style={{ ...ROW_CARD_STYLE, display: "flex", flexDirection: "column", gap: TOKENS.spaceSm, padding: 10 }}
          >
            <div style={{ fontSize: TOKENS.captionSize, fontWeight: 600, color: TOKENS.text }}>Link concepts</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: TOKENS.spaceSm }}>
              <MemoryInput
                label="From concept ID"
                monospace
                value={linkForm.fromConcept}
                onChange={(val) => patchLinkForm({ fromConcept: val })}
                placeholder="e.g. systems/raft"
              />
              <MemoryInput label="From title (optional)" value={linkForm.fromTitle} onChange={(val) => patchLinkForm({ fromTitle: val })} />
              <MemoryInput
                label="To concept ID"
                monospace
                value={linkForm.toConcept}
                onChange={(val) => patchLinkForm({ toConcept: val })}
                placeholder="e.g. systems/quorums"
              />
              <MemoryInput label="To title (optional)" value={linkForm.toTitle} onChange={(val) => patchLinkForm({ toTitle: val })} />
              <MemorySelect label="Kind" value={linkKind} onChange={setLinkKind} options={LINK_KINDS} />
              <MemoryInput label="Weight (0.1–2.0)" value={linkForm.weight} onChange={(val) => patchLinkForm({ weight: val })} />
            </div>
            <MemoryInput label="Rationale (optional)" value={linkForm.rationale} onChange={(val) => patchLinkForm({ rationale: val })} />
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: TOKENS.spaceSm }}>
              <MemoryCheckbox label="Shared across Spaces" checked={linkShared} onCheckedChange={setLinkShared} />
              <MemoryButton
                size="sm"
                variant="secondary"
                disabled={!linkForm.fromConcept.trim() || !linkForm.toConcept.trim()}
                onClick={() => {
                  handleAddLink().catch(() => undefined);
                }}
              >
                Add link
              </MemoryButton>
            </div>
          </div>
        </div>
      )}

      {tab === "retention" && (
        <div data-testid="memory-tab-retention" style={{ display: "flex", flexDirection: "column", gap: TOKENS.spaceMd }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: TOKENS.spaceSm }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: TOKENS.spaceMd }}>
              <div style={{ width: 144 }}>
                <MemorySelect label="Health" value={healthFilter} onChange={setHealthFilter} options={HEALTH_OPTIONS} />
              </div>
              <div style={{ paddingBottom: 4 }}>
                <MemoryCheckbox label="Below priority floor only" checked={belowOnly} onCheckedChange={setBelowOnly} />
              </div>
            </div>
            {retention && (
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, fontSize: TOKENS.captionSize }}>
                <MemoryBadge tone="neutral">{`${retention.total} items`}</MemoryBadge>
                <MemoryBadge tone={retention.dueCount > 0 ? "warn" : "neutral"}>{`${retention.dueCount} due`}</MemoryBadge>
                <MemoryBadge tone={retention.belowThresholdCount > 0 ? "warn" : "neutral"}>
                  {`${retention.belowThresholdCount} below floor`}
                </MemoryBadge>
              </div>
            )}
          </div>

          {(retention?.items ?? []).length === 0 ? (
            <p style={{ margin: 0, fontSize: TOKENS.captionSize, color: TOKENS.textFaint }}>No retention items match.</p>
          ) : (
            (retention?.items ?? []).map((item) => (
              <div
                key={item.itemId}
                data-testid={`memory-retention-item-${item.itemId}`}
                style={{
                  ...ROW_CARD_STYLE,
                  display: "flex",
                  flexDirection: "column",
                  gap: TOKENS.spaceSm,
                  padding: 10,
                  fontSize: TOKENS.captionSize,
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                  <span style={{ fontWeight: 500, color: TOKENS.text }}>{item.title}</span>
                  <MemoryBadge tone="neutral">{item.shared ? "Shared" : item.scopeId}</MemoryBadge>
                  <MemoryBadge tone={getMemoryStatusTone(item.health)}>{item.health}</MemoryBadge>
                  {item.belowThreshold && <MemoryBadge tone="warn">Below floor</MemoryBadge>}
                  <span style={{ fontVariantNumeric: "tabular-nums", color: TOKENS.textMuted }}>
                    {`R ${formatMemoryPercent(item.retrievability)} / floor ${formatMemoryPercent(item.priorityFloor)}`}
                  </span>
                  {item.stabilityDays != null && <span style={{ color: TOKENS.textMuted }}>{`S ${item.stabilityDays.toFixed(1)}d`}</span>}
                  {item.difficulty != null && <span style={{ color: TOKENS.textMuted }}>{`D ${item.difficulty.toFixed(1)}`}</span>}
                  <span style={{ fontSize: TOKENS.microSize, color: TOKENS.textFaint }}>{formatMemoryRetentionReviewSummary(item)}</span>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                  {REVIEW_OUTCOMES.map((outcome) => (
                    <MemoryButton
                      key={outcome.value}
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        handleReview(item.itemId, outcome.value).catch(() => undefined);
                      }}
                    >
                      {outcome.label}
                    </MemoryButton>
                  ))}
                  {lastInterval[item.itemId] && (
                    <span style={{ marginLeft: "auto", fontSize: TOKENS.microSize, color: TOKENS.textMuted }}>
                      {lastInterval[item.itemId]}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default MemoryCognitionPanel;
