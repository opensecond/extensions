import { useState } from "react";
import type { LivePlanItem } from "@opensecond/api-types";
import { RADII, TYPOGRAPHY } from "@opensecond/design-tokens";
import { TasksDesktopIcon } from "../icons.js";
import { DesktopBadge, DesktopProgressBar } from "../primitives.js";
import { TASKS_TOKENS } from "../theme.js";

export interface LivePlanDockProps {
  readonly items: readonly LivePlanItem[];
}

function StepIcon({ status }: { readonly status: LivePlanItem["status"] }) {
  switch (status) {
    case "done":
      return <TasksDesktopIcon name="check" size={14} color={TASKS_TOKENS.success} />;
    case "in_progress":
      return (
        <span
          aria-hidden="true"
          style={{
            display: "inline-block",
            width: 9,
            height: 9,
            borderRadius: RADII.full,
            backgroundColor: TASKS_TOKENS.text,
          }}
        />
      );
    case "failed":
      return <TasksDesktopIcon name="x" size={14} color={TASKS_TOKENS.danger} />;
    case "skipped":
      return <TasksDesktopIcon name="minus" size={14} color={TASKS_TOKENS.textFaint} />;
    default:
      return <TasksDesktopIcon name="circle" size={12} color={TASKS_TOKENS.textFaint} />;
  }
}

/** Collapsible bottom-docked live checklist rendered above the chat composer while a turn reports plan steps. */
export function LivePlanDock({ items }: LivePlanDockProps) {
  const [open, setOpen] = useState(false);

  if (items.length === 0) return null;

  const doneCount = items.filter((item) => item.status === "done").length;
  const totalCount = items.length;
  const activeItem = items.find((item) => item.status === "in_progress") ?? items.find((item) => item.status === "pending");
  const headline = open ? "Plan" : (activeItem?.activeLabel ?? activeItem?.title ?? "Plan");
  const ratio = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  return (
    <div style={{ flexShrink: 0, padding: "4px 20px" }}>
      <div
        data-testid="live-plan-dock"
        style={{
          margin: "0 auto",
          width: "100%",
          maxWidth: 740,
          borderRadius: RADII.lg,
          border: `1px solid ${TASKS_TOKENS.borderLight}`,
          backgroundColor: TASKS_TOKENS.surfaceRaised,
          padding: "8px 14px",
        }}
      >
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={`Turn plan: ${doneCount} of ${totalCount} done, ${open ? "collapse" : "expand"}`}
          style={{
            display: "flex",
            width: "100%",
            alignItems: "center",
            gap: 8,
            border: "none",
            background: "transparent",
            padding: 0,
            textAlign: "left",
            cursor: "pointer",
          }}
        >
          <TasksDesktopIcon name="list-checks" size={14} color={TASKS_TOKENS.textMuted} />
          <span
            style={{
              minWidth: 0,
              flex: 1,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              fontSize: TYPOGRAPHY.caption.fontSize,
              fontWeight: 600,
              color: TASKS_TOKENS.text,
            }}
          >
            {headline}
          </span>
          <div style={{ width: 76, flexShrink: 0 }}>
            <DesktopProgressBar value={ratio} tone={doneCount === totalCount ? "success" : "accent"} height={5} />
          </div>
          <DesktopBadge tone={doneCount === totalCount ? "success" : "neutral"}>
            {doneCount}/{totalCount}
          </DesktopBadge>
          <TasksDesktopIcon name={open ? "chevron-down" : "chevron-right"} size={14} color={TASKS_TOKENS.textFaint} />
        </button>

        {open ? (
          <ul
            style={{
              listStyle: "none",
              margin: "8px 0 0",
              padding: "8px 0 0",
              borderTop: `1px solid ${TASKS_TOKENS.borderLight}`,
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            {items.map((item) => {
              const doneOrSkipped = item.status === "done" || item.status === "skipped";
              return (
                <li
                  key={item.id}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 8,
                    borderRadius: RADII.sm,
                    padding: "4px 8px",
                    fontSize: TYPOGRAPHY.caption.fontSize,
                    backgroundColor: item.status === "in_progress" ? TASKS_TOKENS.selected : "transparent",
                  }}
                >
                  <span style={{ display: "inline-flex", width: 16, height: 18, alignItems: "center", justifyContent: "center" }}>
                    <StepIcon status={item.status} />
                  </span>
                  <span
                    style={{
                      flex: 1,
                      color: doneOrSkipped ? TASKS_TOKENS.textFaint : TASKS_TOKENS.text,
                      textDecoration: doneOrSkipped ? "line-through" : "none",
                    }}
                  >
                    {item.title}
                    {item.status === "in_progress" && item.activeLabel && item.activeLabel !== item.title ? (
                      <span style={{ marginLeft: 6, fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }}>
                        — {item.activeLabel}
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
