CREATE TABLE IF NOT EXISTS plugin_health_days (
    date TEXT PRIMARY KEY NOT NULL,
    data TEXT NOT NULL,
    at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS plugin_health_screentime (
    date TEXT NOT NULL,
    device TEXT NOT NULL,
    data TEXT NOT NULL,
    at INTEGER NOT NULL,
    PRIMARY KEY (date, device)
);

CREATE INDEX IF NOT EXISTS plugin_health_screentime_date_idx
    ON plugin_health_screentime (date DESC, device ASC);
