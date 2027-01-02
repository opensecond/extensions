CREATE TABLE IF NOT EXISTS plugin_agents_configured (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    role TEXT,
    avatar TEXT,
    accent TEXT,
    persona TEXT,
    principal TEXT NOT NULL,
    dm_room_id INTEGER,
    project_id INTEGER,
    spend_cap_cents INTEGER CHECK (spend_cap_cents IS NULL OR spend_cap_cents >= 0),
    spend_currency TEXT,
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
    worker_shell INTEGER NOT NULL DEFAULT 0 CHECK (worker_shell IN (0, 1)),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    session_scope TEXT NOT NULL DEFAULT 'per_channel' CHECK (session_scope IN ('per_channel', 'per_agent')),
    home_space INTEGER NOT NULL DEFAULT 1,
    principal_kind TEXT NOT NULL DEFAULT 'internal_specialist' CHECK (principal_kind IN ('internal_specialist', 'external_principal')),
    reports_to TEXT,
    budget_limit_cents INTEGER CHECK (budget_limit_cents IS NULL OR budget_limit_cents >= 0),
    budget_spent_cents INTEGER NOT NULL DEFAULT 0 CHECK (budget_spent_cents >= 0),
    visibility_mode TEXT NOT NULL DEFAULT 'auto' CHECK (visibility_mode IN ('auto', 'home_direct', 'team_drawer')),
    escalation_policy TEXT NOT NULL DEFAULT 'one_hop' CHECK (escalation_policy IN ('one_hop', 'direct_owner', 'manager_only')),
    escalation_note TEXT,
    max_concurrent_threads INTEGER NOT NULL DEFAULT 4 CHECK (max_concurrent_threads BETWEEN 1 AND 32),
    notification_mode TEXT NOT NULL DEFAULT 'all',
    CHECK (reports_to IS NULL OR reports_to <> id)
);

CREATE UNIQUE INDEX IF NOT EXISTS plugin_agents_configured_dm_room_idx
    ON plugin_agents_configured (dm_room_id)
    WHERE dm_room_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS plugin_agents_configured_reports_to_idx
    ON plugin_agents_configured (reports_to);

CREATE INDEX IF NOT EXISTS plugin_agents_configured_home_space_idx
    ON plugin_agents_configured (home_space);

CREATE TABLE IF NOT EXISTS plugin_agents_channels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    kind TEXT NOT NULL,
    workspace TEXT,
    address TEXT NOT NULL,
    token_secret TEXT
);

CREATE INDEX IF NOT EXISTS plugin_agents_channels_agent_idx
    ON plugin_agents_channels (agent_id, position);

CREATE INDEX IF NOT EXISTS plugin_agents_channels_address_idx
    ON plugin_agents_channels (kind, address);

CREATE TABLE IF NOT EXISTS plugin_agents_tools (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    config TEXT
);

CREATE INDEX IF NOT EXISTS plugin_agents_tools_agent_idx
    ON plugin_agents_tools (agent_id, position);

CREATE TABLE IF NOT EXISTS plugin_agents_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    label TEXT NOT NULL,
    secret TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS plugin_agents_accounts_agent_label_idx
    ON plugin_agents_accounts (agent_id, label);

CREATE INDEX IF NOT EXISTS plugin_agents_accounts_agent_pos_idx
    ON plugin_agents_accounts (agent_id, position);

CREATE TABLE IF NOT EXISTS plugin_agents_threads (
    agent_id TEXT NOT NULL,
    channel TEXT NOT NULL,
    thread TEXT NOT NULL,
    last_seen INTEGER NOT NULL,
    last_speaker TEXT,
    workspace TEXT,
    PRIMARY KEY (agent_id, channel, thread)
);

CREATE INDEX IF NOT EXISTS plugin_agents_threads_agent_seen_idx
    ON plugin_agents_threads (agent_id, last_seen DESC);

CREATE TABLE IF NOT EXISTS plugin_agents_cursors (
    scope_id INTEGER NOT NULL,
    agent TEXT NOT NULL,
    last_seen_msg_id INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (scope_id, agent)
);

CREATE INDEX IF NOT EXISTS plugin_agents_cursors_agent_idx
    ON plugin_agents_cursors (agent);

CREATE TABLE IF NOT EXISTS plugin_agents_spend (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_id TEXT NOT NULL,
    request_id INTEGER NOT NULL UNIQUE,
    amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
    month TEXT NOT NULL,
    at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_agents_spend_agent_month_idx
    ON plugin_agents_spend (agent_id, month);

CREATE TABLE IF NOT EXISTS plugin_agents_scope_roster (
    scope_id INTEGER NOT NULL,
    agent TEXT NOT NULL,
    mode TEXT NOT NULL,
    lane_policy TEXT NOT NULL DEFAULT 'per_channel',
    role TEXT NOT NULL DEFAULT 'member',
    added_by TEXT,
    added_at INTEGER NOT NULL,
    share_past_messages INTEGER NOT NULL DEFAULT 1 CHECK (share_past_messages IN (0, 1)),
    history_cutoff_message_id INTEGER,
    PRIMARY KEY (scope_id, agent)
);

CREATE INDEX IF NOT EXISTS plugin_agents_scope_roster_agent_idx
    ON plugin_agents_scope_roster (agent);

CREATE TABLE IF NOT EXISTS plugin_agents_delegation_groups (
    id TEXT PRIMARY KEY NOT NULL,
    parent_thread_id INTEGER NOT NULL,
    delegated_by_agent_id TEXT NOT NULL,
    rollup_policy TEXT NOT NULL DEFAULT 'on_all_siblings_terminal'
        CHECK (rollup_policy IN ('on_all_siblings_terminal', 'on_each_terminal', 'manual')),
    dependency_failure_policy TEXT NOT NULL DEFAULT 'cancel_dependents'
        CHECK (dependency_failure_policy IN ('cancel_dependents', 'block_dependents')),
    fail_fast INTEGER NOT NULL DEFAULT 0 CHECK (fail_fast IN (0, 1)),
    expected_count INTEGER NOT NULL CHECK (expected_count BETWEEN 1 AND 12),
    summary_title TEXT,
    total_reserved_cents INTEGER NOT NULL DEFAULT 0 CHECK (total_reserved_cents >= 0),
    rollup_claimed_at INTEGER,
    rollup_message_id INTEGER,
    rollup_wake_acked_at INTEGER,
    created_at INTEGER NOT NULL,
    closed_at INTEGER
);

CREATE INDEX IF NOT EXISTS plugin_agents_delegation_groups_parent_idx
    ON plugin_agents_delegation_groups (parent_thread_id);

CREATE INDEX IF NOT EXISTS plugin_agents_delegation_groups_closed_idx
    ON plugin_agents_delegation_groups (closed_at);

CREATE INDEX IF NOT EXISTS plugin_agents_delegation_groups_unclaimed_idx
    ON plugin_agents_delegation_groups (parent_thread_id)
    WHERE rollup_claimed_at IS NULL;

CREATE INDEX IF NOT EXISTS plugin_agents_delegation_groups_unacked_idx
    ON plugin_agents_delegation_groups (id)
    WHERE rollup_message_id IS NOT NULL AND rollup_wake_acked_at IS NULL;
