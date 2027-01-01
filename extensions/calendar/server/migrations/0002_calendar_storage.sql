CREATE TABLE IF NOT EXISTS plugin_calendar_days (
    day TEXT NOT NULL,
    id TEXT NOT NULL,
    event TEXT NOT NULL,
    seen INTEGER,
    PRIMARY KEY (day, id)
);

CREATE INDEX IF NOT EXISTS plugin_calendar_days_day_idx
    ON plugin_calendar_days (day);
