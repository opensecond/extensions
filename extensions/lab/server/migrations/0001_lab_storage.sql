CREATE TABLE IF NOT EXISTS plugin_lab_labels (
    receipt_id TEXT PRIMARY KEY NOT NULL,
    verdict TEXT NOT NULL,
    note TEXT,
    labeled_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_lab_labels_at_idx
    ON plugin_lab_labels (labeled_at DESC, receipt_id ASC);
