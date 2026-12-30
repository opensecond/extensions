CREATE TABLE IF NOT EXISTS plugin_tasks_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    space_id INTEGER,
    goal_id INTEGER,
    room_id INTEGER,
    parent_task_id INTEGER,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL,
    priority INTEGER NOT NULL DEFAULT 0,
    due_at_ms INTEGER,
    assignee_agent_id TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL,
    completed_at_ms INTEGER
);

CREATE INDEX IF NOT EXISTS plugin_tasks_items_state_idx
    ON plugin_tasks_items (state, updated_at_ms DESC);

CREATE INDEX IF NOT EXISTS plugin_tasks_items_space_state_idx
    ON plugin_tasks_items (space_id, state);

CREATE INDEX IF NOT EXISTS plugin_tasks_items_room_idx
    ON plugin_tasks_items (room_id)
    WHERE room_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS plugin_tasks_items_goal_idx
    ON plugin_tasks_items (goal_id)
    WHERE goal_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS plugin_tasks_work_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    space_id INTEGER,
    goal_id INTEGER,
    room_id INTEGER,
    key TEXT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'issue',
    status TEXT NOT NULL,
    priority INTEGER NOT NULL DEFAULT 0,
    source TEXT,
    source_ref TEXT,
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL,
    closed_at_ms INTEGER
);

CREATE UNIQUE INDEX IF NOT EXISTS plugin_tasks_work_items_key_idx
    ON plugin_tasks_work_items (key)
    WHERE key IS NOT NULL;

CREATE INDEX IF NOT EXISTS plugin_tasks_work_items_status_idx
    ON plugin_tasks_work_items (status, updated_at_ms DESC);

CREATE INDEX IF NOT EXISTS plugin_tasks_work_items_space_status_idx
    ON plugin_tasks_work_items (space_id, status);

CREATE INDEX IF NOT EXISTS plugin_tasks_work_items_goal_idx
    ON plugin_tasks_work_items (goal_id)
    WHERE goal_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS plugin_tasks_goals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    space_id INTEGER,
    room_id INTEGER,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    target_at_ms INTEGER,
    progress REAL NOT NULL DEFAULT 0.0,
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL,
    achieved_at_ms INTEGER
);

CREATE INDEX IF NOT EXISTS plugin_tasks_goals_status_idx
    ON plugin_tasks_goals (status, updated_at_ms DESC);

CREATE INDEX IF NOT EXISTS plugin_tasks_goals_space_status_idx
    ON plugin_tasks_goals (space_id, status);

CREATE TABLE IF NOT EXISTS plugin_tasks_views (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    space_id INTEGER,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    filter_json TEXT NOT NULL DEFAULT '{}',
    sort_json TEXT NOT NULL DEFAULT '{}',
    is_default INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL DEFAULT 0,
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_tasks_views_space_pos_idx
    ON plugin_tasks_views (space_id, position);

CREATE TABLE IF NOT EXISTS plugin_tasks_proposals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER,
    work_item_id INTEGER,
    goal_id INTEGER,
    room_id INTEGER,
    run_id TEXT,
    kind TEXT NOT NULL,
    status TEXT NOT NULL,
    summary TEXT NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    created_at_ms INTEGER NOT NULL,
    resolved_at_ms INTEGER
);

CREATE INDEX IF NOT EXISTS plugin_tasks_proposals_status_idx
    ON plugin_tasks_proposals (status, created_at_ms DESC);

CREATE INDEX IF NOT EXISTS plugin_tasks_proposals_room_status_idx
    ON plugin_tasks_proposals (room_id, status)
    WHERE room_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS plugin_tasks_proposals_run_idx
    ON plugin_tasks_proposals (run_id)
    WHERE run_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS plugin_tasks_room_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id INTEGER NOT NULL,
    space_id INTEGER,
    task_id INTEGER,
    work_item_id INTEGER,
    goal_id INTEGER,
    run_id TEXT,
    relation TEXT NOT NULL DEFAULT 'thread',
    last_state TEXT,
    last_summary TEXT,
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_tasks_room_links_room_idx
    ON plugin_tasks_room_links (room_id);

CREATE INDEX IF NOT EXISTS plugin_tasks_room_links_space_idx
    ON plugin_tasks_room_links (space_id)
    WHERE space_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS plugin_tasks_room_links_task_idx
    ON plugin_tasks_room_links (task_id)
    WHERE task_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS plugin_tasks_room_links_run_idx
    ON plugin_tasks_room_links (run_id)
    WHERE run_id IS NOT NULL;
