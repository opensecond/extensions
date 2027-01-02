CREATE TABLE IF NOT EXISTS plugin_proactive_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS plugin_proactive_kv (
    kind TEXT NOT NULL,
    item_key TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (kind, item_key)
);

CREATE INDEX IF NOT EXISTS idx_plugin_proactive_kv_kind
    ON plugin_proactive_kv(kind, updated_at DESC);

CREATE TABLE IF NOT EXISTS plugin_proactive_legacy_archive (
    source_table TEXT NOT NULL,
    row_key TEXT NOT NULL,
    row_json TEXT NOT NULL,
    migrated_at INTEGER NOT NULL,
    PRIMARY KEY (source_table, row_key)
);

CREATE INDEX IF NOT EXISTS idx_plugin_proactive_legacy_table
    ON plugin_proactive_legacy_archive(source_table);
