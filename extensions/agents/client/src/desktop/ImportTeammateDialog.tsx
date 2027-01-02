import { useEffect, useRef, useState } from "react";
import type { TeammateImportResult } from "@opensecond/api-types";
import { isHttpStatusError, isMissingAgentRoute } from "../api.js";
import { TEAMMATE_ROLES, type TeammateRole } from "./cast.js";
import { TeammateAvatar } from "./TeammateAvatar.js";
import { apiErrorCode, useAgentsDesktopHost, useAgentsDesktopUiKit, type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";

/** A teammate's name in an import link or code: lowercase words joined by single hyphens. */
export const TEAMMATE_SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const TEAMMATE_SLUG_MAX = 80;

/** The import code someone pastes, as text: `opensecond:teammate/<slug>`. */
export function teammateImportCode(slug: string): string {
  return `opensecond:teammate/${slug}`;
}

/** The link that opens the Import teammate window: `opensecond://import/teammate/<slug>`. */
export function teammateImportLink(slug: string): string {
  return `opensecond://import/teammate/${slug}`;
}

function cleanTeammateSlug(raw: string | undefined): string | null {
  if (!raw) return null;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const slug = decoded.trim().toLowerCase();
  return slug.length <= TEAMMATE_SLUG_MAX && TEAMMATE_SLUG_RE.test(slug) ? slug : null;
}

/**
 * Reads a teammate from what someone pasted or opened: an import code (`opensecond:teammate/<slug>`), an import link
 * (`opensecond://import/teammate/<slug>`), or, when `allowBareSlug` is set, the bare name (`product-friend`).
 */
export function parseTeammateImport(text: string, options?: { allowBareSlug?: boolean }): string | null {
  const trimmed = text.trim().replace(/^["'<]+|[>"']+$/g, "");
  if (!trimmed) return null;
  const withoutTail = (trimmed.split(/[?#]/)[0] ?? "").replace(/\/+$/, "");
  const lower = withoutTail.toLowerCase();
  for (const prefix of ["opensecond://import/teammate/", "opensecond:teammate/", "opensecond:import/teammate/"]) {
    if (lower.startsWith(prefix)) {
      const rest = withoutTail.slice(prefix.length);
      return rest.includes("/") ? null : cleanTeammateSlug(rest);
    }
  }
  return options?.allowBareSlug && !lower.includes(":") && !lower.includes("/") ? cleanTeammateSlug(withoutTail) : null;
}

/** A teammate's name from its slug, until the server says otherwise: `product-friend` -> "Product Friend". */
export function teammateNameFromSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Which of the cast a teammate is drawn as: the same one for the same name, every time. */
export function teammateRoleFor(slug: string): TeammateRole {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TEAMMATE_ROLES[h % TEAMMATE_ROLES.length]!;
}

export type ImportProblem = "offline" | "outdated" | "unknown" | "failed";

/**
 * What went wrong, in words someone can act on. No server (or a dropped one) is "offline"; a server without the
 * teammates route (404/405/501 without an error code) is "outdated"; a 404 with a code means it doesn't know this teammate.
 */
export function describeImportProblem(err: unknown, name: string): { kind: ImportProblem; message: string } {
  if (isHttpStatusError(err)) {
    if (err.status === 404 && apiErrorCode(err)) {
      return { kind: "unknown", message: `Your server doesn't know a teammate called ${name}. Check the code and try again.` };
    }
    if (isMissingAgentRoute(err)) {
      return {
        kind: "outdated",
        message: "Your server can't import teammates yet. Update OpenSecond on your server, then import again; the code will still work.",
      };
    }
    if (err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504) {
      return { kind: "offline", message: `Your server isn't answering. ${name} will be ready to import when it's back.` };
    }
    return { kind: "failed", message: err.message || `${name} couldn't join your team. Try again.` };
  }
  if (err instanceof TypeError || (err instanceof Error && err.name === "AbortError")) {
    return { kind: "offline", message: `Your server isn't answering. ${name} will be ready to import when it's back.` };
  }
  return { kind: "failed", message: `${name} couldn't join your team. Try again.` };
}

export interface ImportTeammateDialogProps {
  open: boolean;
  initialCode?: string;
  reachable?: boolean;
  onClose: () => void;
  host?: AgentsDesktopHost;
  ui?: Partial<AgentsDesktopUiKit>;
}

/**
 * The Import teammate window. Opens from a website Import link (`opensecond://import/teammate/<slug>`) already
 * filled in, or from the workspace menu for someone to paste an import code (`opensecond:teammate/<slug>`).
 */
export function ImportTeammateDialog({
  open,
  initialCode = "",
  reachable,
  onClose,
  host: hostOverride,
  ui: uiOverride,
}: ImportTeammateDialogProps) {
  const host = useAgentsDesktopHost(hostOverride);
  const { Button, Dialog, Icon, Input } = useAgentsDesktopUiKit(uiOverride);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ kind: ImportProblem; message: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setCode(initialCode);
    setProblem(null);
    setBusy(false);
    const t = setTimeout(() => {
      if (!initialCode) inputRef.current?.focus();
    }, 10);
    return () => clearTimeout(t);
  }, [initialCode, open]);

  const slug = parseTeammateImport(code, { allowBareSlug: true });
  const name = slug ? teammateNameFromSlug(slug) : "";
  const isReachable = reachable ?? (!host.preview && Boolean(host.api?.importTeammate));
  const showInvalid = code.trim().length > 0 && !slug;

  const doImport = async () => {
    if (!slug || busy) return;
    if (!host.api?.importTeammate || !isReachable) {
      setProblem({
        kind: "offline",
        message: host.preview
          ? "This is a preview. Connect to your server to import teammates."
          : `You're offline. ${name} will be ready to import when OpenSecond can reach your server.`,
      });
      return;
    }
    setBusy(true);
    setProblem(null);
    let result: TeammateImportResult;
    try {
      result = await host.api.importTeammate(slug);
    } catch (err) {
      setProblem(describeImportProblem(err, name));
      setBusy(false);
      return;
    }
    setBusy(false);
    const joined = result?.teammate?.name?.trim() || name;
    host.toast?.({
      tone: "success",
      title: result?.existing ? `${joined} is already on your team` : `${joined} joined your team`,
    });
    onClose();
    const room = result?.teammate?.room;
    if (typeof room === "number" && room > 0) host.openRoom?.(room);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      size="sm"
      title="Import a teammate"
      description="Paste an import code from a teammate's page, or open its Import link."
      data-testid="import-teammate-dialog"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            data-testid="import-teammate-submit"
            disabled={!slug}
            loading={busy}
            onClick={() => {
              doImport().catch(() => undefined);
            }}
          >
            {problem ? "Try again" : "Import"}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          doImport().catch(() => undefined);
        }}
      >
        <Input
          ref={inputRef}
          data-testid="import-teammate-code"
          aria-label="Import code"
          placeholder={teammateImportCode("product-friend")}
          value={code}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => {
            setCode(e.target.value);
            setProblem(null);
          }}
          error={showInvalid ? "That isn't an import code. It looks like opensecond:teammate/product-friend." : undefined}
        />

        {slug && (
          <div
            data-testid="import-teammate-preview"
            className="flex items-center gap-3 rounded-[var(--eh-radius-card)] border border-[var(--eh-border-subtle)] bg-[var(--eh-sidebar-bg)] px-3 py-2.5"
          >
            <TeammateAvatar role={teammateRoleFor(slug)} state={busy ? "working" : "idle"} size={40} decorative />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-list font-semibold text-[var(--eh-text)]">{name}</span>
              <span className="truncate text-caption text-[var(--eh-text-muted)]">
                Your server looks up its recipe and adds it to your team.
              </span>
            </div>
          </div>
        )}

        {problem && (
          <div
            role="status"
            data-testid="import-teammate-problem"
            data-problem={problem.kind}
            className="flex items-start gap-2 rounded-[var(--eh-radius-md)] bg-[var(--eh-control-fill)] px-3 py-2 text-caption text-[var(--eh-text-muted)]"
          >
            <Icon
              name={problem.kind === "offline" ? "wifi-off" : problem.kind === "outdated" ? "refresh" : "info"}
              aria-hidden="true"
              className="mt-px h-3.5 w-3.5 shrink-0"
            />
            <span>{problem.message}</span>
          </div>
        )}
      </form>
    </Dialog>
  );
}
