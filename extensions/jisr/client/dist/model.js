/** Formats the active/disabled mode KPI label for Jisr. */
export function formatJisrModeLabel(config) {
    return config.enabled ? "Active" : "Disabled";
}
/** Formats enabled versus configured connector counts. */
export function formatJisrConnectorsRatioLabel(connectors) {
    return `${connectors.enabledCount} / ${connectors.configuredCount}`;
}
/** Formats received versus rejected webhook counts. */
export function formatJisrWebhooksRatioLabel(telemetry) {
    return `${telemetry.webhooksReceived} / ${telemetry.webhooksRejected}`;
}
/** Formats the active Jisr storage backend badge label. */
export function formatJisrStorageModeLabel(storageMode) {
    return storageMode === "file" ? "SQLite file" : "In-memory";
}
/** Formats a connector identifier into its human-readable display name. */
export function formatJisrConnectorName(connectorId) {
    const trimmed = connectorId.trim();
    if (trimmed.length === 0)
        return "";
    if (trimmed.toLowerCase() === "github")
        return "GitHub";
    const first = trimmed[0];
    return first ? `${first.toUpperCase()}${trimmed.slice(1)}` : "";
}
/** Derives the ordered status badges shown on Desktop's Jisr settings card. */
export function getJisrStatusBadges(status) {
    const badges = [];
    if (status.inboundOnly) {
        badges.push({ key: "dir", label: "Inbound-only", tone: "success" });
    }
    badges.push({
        key: "db",
        label: formatJisrStorageModeLabel(status.storageMode),
        tone: status.storageMode === "file" ? "accent" : "neutral",
    });
    for (const connector of status.availableConnectors) {
        const trimmed = connector.trim();
        if (trimmed.length === 0)
            continue;
        const normalized = trimmed.toLowerCase();
        badges.push({
            key: normalized === "github" ? "gh" : normalized,
            label: formatJisrConnectorName(trimmed),
            tone: "neutral",
        });
    }
    return badges;
}
/** Returns `true` when any configured connector reports warning or down health. */
export function hasDegradedJisrConnectors(connectors) {
    return connectors.warnCount > 0 || connectors.downCount > 0;
}
