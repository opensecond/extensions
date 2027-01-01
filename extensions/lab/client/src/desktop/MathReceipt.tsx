import { useEffect, useState } from "react";
import { promptOf, type LabChatMsgLike, type LabReceipt } from "../model.js";
import { previewTrace } from "../preview.js";
import { LabReceiptCard } from "./LabReceiptCard.js";
import { DEFAULT_LAB_DESKTOP_UI_KIT, type LabDesktopHost, type LabDesktopUiKit } from "./types.js";

export { promptOf };

export interface MathReceiptProps {
  readonly messageId: number;
  readonly chat?: readonly LabChatMsgLike[];
  readonly promptMessageId?: number | null;
  readonly host?: Pick<LabDesktopHost, "api" | "preview">;
  readonly ui?: Pick<LabDesktopUiKit, "Badge" | "Icon">;
}

/** Developer Mode: a quiet disclosure under a message's trace with the gates' math for the turn. */
export function MathReceipt({ messageId, chat, promptMessageId, host, ui = DEFAULT_LAB_DESKTOP_UI_KIT }: MathReceiptProps) {
  const { Icon } = ui;
  const api = host?.api ?? null;
  const preview = host?.preview ?? false;
  const prompt = promptMessageId !== undefined ? promptMessageId : promptOf(chat, messageId);
  const [open, setOpen] = useState(false);
  const [receipts, setReceipts] = useState<LabReceipt[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const target = prompt ?? messageId;

  useEffect(() => {
    if (!open) return undefined;
    const controller = new AbortController();
    Promise.resolve()
      .then(() =>
        preview || !api ? previewTrace({ message: 412 }) : api.getTrace({ message: target, days: 90, limit: 20 }, controller.signal),
      )
      .then((trace) => setReceipts(trace.receipts))
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Not read.");
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [open, api, preview, target]);

  return (
    <section className="lab-math" data-testid="math-receipt">
      <button type="button" className="lab-math-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Icon name="activity" className="lab-math-icon" aria-hidden="true" />
        Math receipt
        <span className="lab-muted">message {target}</span>
        <Icon name={open ? "chevron-up" : "chevron-down"} className="lab-chevron" aria-hidden="true" />
      </button>
      {open && (
        <div className="lab-math-body">
          {error && <p className="lab-error">{error}</p>}
          {!error && receipts === null && <p className="lab-muted">Reading…</p>}
          {receipts?.length === 0 && <p className="lab-muted">No gate kept a receipt for this turn.</p>}
          {receipts?.map((r) => (
            <LabReceiptCard key={r.id} receipt={r} defaultOpen ui={ui} />
          ))}
        </div>
      )}
    </section>
  );
}
