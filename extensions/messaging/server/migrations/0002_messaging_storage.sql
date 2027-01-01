CREATE TABLE IF NOT EXISTS plugin_messaging_slack (
    id TEXT PRIMARY KEY NOT NULL,
    workspace TEXT NOT NULL,
    who TEXT NOT NULL,
    body TEXT NOT NULL,
    at INTEGER NOT NULL,
    from_me INTEGER NOT NULL DEFAULT 0,
    sender TEXT,
    channel TEXT
);

CREATE INDEX IF NOT EXISTS plugin_messaging_slack_at_idx
    ON plugin_messaging_slack (at);

CREATE INDEX IF NOT EXISTS plugin_messaging_slack_conversation_idx
    ON plugin_messaging_slack (workspace, who, at);

CREATE TABLE IF NOT EXISTS plugin_messaging_mail (
    id TEXT PRIMARY KEY NOT NULL,
    account TEXT NOT NULL,
    chat TEXT NOT NULL,
    who TEXT NOT NULL,
    sender TEXT NOT NULL,
    from_me INTEGER NOT NULL DEFAULT 0,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    at INTEGER NOT NULL,
    got INTEGER NOT NULL,
    loud INTEGER NOT NULL DEFAULT 1,
    thread TEXT
);

CREATE INDEX IF NOT EXISTS plugin_messaging_mail_got_idx
    ON plugin_messaging_mail (got);

CREATE INDEX IF NOT EXISTS plugin_messaging_mail_chat_idx
    ON plugin_messaging_mail (chat, at);

CREATE TABLE IF NOT EXISTS plugin_messaging_voice_notes (
    id TEXT PRIMARY KEY NOT NULL,
    source TEXT NOT NULL,
    ref TEXT NOT NULL,
    name TEXT,
    seconds REAL,
    status TEXT NOT NULL DEFAULT 'new',
    text TEXT,
    error TEXT,
    tries INTEGER NOT NULL DEFAULT 0,
    next_at INTEGER,
    chat TEXT,
    chat_name TEXT,
    sender TEXT,
    msg_at INTEGER,
    msg TEXT,
    shown TEXT,
    at INTEGER NOT NULL,
    done_at INTEGER
);

CREATE INDEX IF NOT EXISTS plugin_messaging_voice_notes_status_idx
    ON plugin_messaging_voice_notes (status, next_at);

CREATE TABLE IF NOT EXISTS plugin_messaging_wa_chats (
    jid TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    name TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    via TEXT,
    task INTEGER,
    room INTEGER,
    topics TEXT,
    "by" TEXT,
    added INTEGER NOT NULL,
    updated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS plugin_messaging_wa_msgs (
    chat TEXT NOT NULL,
    id TEXT NOT NULL,
    sender TEXT,
    who TEXT,
    text TEXT,
    at INTEGER NOT NULL,
    from_me INTEGER NOT NULL DEFAULT 0,
    asked INTEGER NOT NULL DEFAULT 0,
    answered INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (chat, id)
);

CREATE INDEX IF NOT EXISTS plugin_messaging_wa_msgs_at_idx
    ON plugin_messaging_wa_msgs (chat, at);

CREATE TABLE IF NOT EXISTS plugin_messaging_wa_sent (
    id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
    chat TEXT NOT NULL,
    name TEXT,
    at INTEGER NOT NULL,
    text TEXT NOT NULL,
    msg TEXT,
    reply_to TEXT,
    room INTEGER
);

CREATE INDEX IF NOT EXISTS plugin_messaging_wa_sent_at_idx
    ON plugin_messaging_wa_sent (at);
