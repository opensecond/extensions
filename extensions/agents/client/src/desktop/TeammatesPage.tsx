import { useState } from "react";
import { TeammateWorkspace, type TeammateWorkspaceProps } from "./TeammateWorkspace.js";
import { useAgentsDesktopHost, useAgentsDesktopUiKit, type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";

export interface TeammatesPageProps {
  host?: AgentsDesktopHost;
  ui?: Partial<AgentsDesktopUiKit>;
  workspaceProps?: Omit<TeammateWorkspaceProps, "layout" | "adding" | "onAddingChange" | "onSummaryChange" | "host" | "ui">;
}

/** W11.4 Space-native Teammates warm atmospheric 2-pane split view. */
export function TeammatesPage({ host: hostOverride, ui: uiOverride, workspaceProps }: TeammatesPageProps) {
  const host = useAgentsDesktopHost(hostOverride);
  const { Icon, WarmButton, WarmPage, WarmPageHeader } = useAgentsDesktopUiKit(uiOverride);
  const [adding, setAdding] = useState(false);
  const [summary, setSummary] = useState("");

  return (
    <WarmPage testId="teammates-page" look="w11.4">
      <WarmPageHeader
        icon="users"
        title="Teammates"
        subtitle={summary ? `· ${summary}` : undefined}
        actions={
          <>
            <WarmButton tone="quiet" size="sm" data-testid="teammates-import" onClick={() => host.openTeammateImport?.()}>
              Import
            </WarmButton>
            <WarmButton
              tone="ink"
              size="sm"
              data-testid="space-teammates-new"
              style={{ color: "var(--eh-cta-fg)" }}
              icon={<Icon name="plus" className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setAdding(true)}
            >
              New teammate
            </WarmButton>
          </>
        }
      />
      <TeammateWorkspace
        {...workspaceProps}
        host={hostOverride}
        ui={uiOverride}
        layout="split"
        adding={adding}
        onAddingChange={setAdding}
        onSummaryChange={setSummary}
      />
    </WarmPage>
  );
}
