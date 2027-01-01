CREATE TABLE IF NOT EXISTS plugin_family_rooms (
    room_id INTEGER PRIMARY KEY NOT NULL,
    person TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_family_rooms_person_idx
    ON plugin_family_rooms (person, room_id ASC);

CREATE TABLE IF NOT EXISTS plugin_family_devices (
    token TEXT PRIMARY KEY NOT NULL,
    env TEXT NOT NULL,
    person TEXT NOT NULL,
    registered_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_family_devices_person_idx
    ON plugin_family_devices (person, registered_at ASC);
