import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { TeammateWorkspace } from "./TeammateWorkspace.js";
import { useAgentsDesktopHost, useAgentsDesktopUiKit } from "./types.js";
/** W11.4 Space-native Teammates warm atmospheric 2-pane split view. */
export function TeammatesPage({ host: hostOverride, ui: uiOverride, workspaceProps }) {
    const host = useAgentsDesktopHost(hostOverride);
    const { Icon, WarmButton, WarmPage, WarmPageHeader } = useAgentsDesktopUiKit(uiOverride);
    const [adding, setAdding] = useState(false);
    const [summary, setSummary] = useState("");
    return (_jsxs(WarmPage, { testId: "teammates-page", look: "w11.4", children: [_jsx(WarmPageHeader, { icon: "users", title: "Teammates", subtitle: summary ? `· ${summary}` : undefined, actions: _jsxs(_Fragment, { children: [_jsx(WarmButton, { tone: "quiet", size: "sm", "data-testid": "teammates-import", onClick: () => host.openTeammateImport?.(), children: "Import" }), _jsx(WarmButton, { tone: "ink", size: "sm", "data-testid": "space-teammates-new", style: { color: "var(--eh-cta-fg)" }, icon: _jsx(Icon, { name: "plus", className: "h-3.5 w-3.5", "aria-hidden": "true" }), onClick: () => setAdding(true), children: "New teammate" })] }) }), _jsx(TeammateWorkspace, { ...workspaceProps, host: hostOverride, ui: uiOverride, layout: "split", adding: adding, onAddingChange: setAdding, onSummaryChange: setSummary })] }));
}
