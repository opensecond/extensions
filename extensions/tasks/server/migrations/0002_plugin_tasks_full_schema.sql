CREATE TABLE IF NOT EXISTS plugin_tasks_thread_work (
    room_id INTEGER PRIMARY KEY,
    task_id INTEGER NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    space_id INTEGER NOT NULL DEFAULT 1,
    body TEXT,
    owner TEXT NOT NULL DEFAULT 'assistant',
    status TEXT NOT NULL DEFAULT 'open',
    goal INTEGER,
    project TEXT,
    pid INTEGER,
    hard INTEGER NOT NULL DEFAULT 0,
    size TEXT,
    priority INTEGER NOT NULL DEFAULT 0,
    due TEXT,
    today INTEGER NOT NULL DEFAULT 0,
    parked_until TEXT,
    decide_by TEXT,
    decision TEXT,
    last_ask INTEGER,
    action TEXT,
    created INTEGER NOT NULL DEFAULT 0,
    updated INTEGER NOT NULL DEFAULT 0,
    done_at INTEGER,
    last_note TEXT,
    parent_thread_id INTEGER,
    progress INTEGER,
    total INTEGER,
    count_unit TEXT,
    tracked INTEGER NOT NULL DEFAULT 0,
    eta TEXT,
    ultra INTEGER NOT NULL DEFAULT 0,
    ultra_parallel INTEGER,
    ultra_budget INTEGER,
    model TEXT,
    area INTEGER,
    kind TEXT,
    landed TEXT,
    fixed_by_thread_id INTEGER,
    runner TEXT,
    next TEXT,
    unit TEXT,
    session TEXT,
    requested TEXT,
    origin_room INTEGER,
    ultra_run TEXT,
    turn_file TEXT,
    requested_by TEXT,
    verified_requester TEXT,
    plan_updated INTEGER,
    plan_last_step INTEGER,
    unplanned_turn INTEGER,
    made_for_session TEXT,
    assignee_kind TEXT NOT NULL DEFAULT 'agent',
    assignee_agent_id TEXT,
    delegated_by_agent_id TEXT,
    root_thread_id INTEGER,
    delegation_depth INTEGER NOT NULL DEFAULT 0,
    delegation_state TEXT,
    fanout_group_id TEXT,
    rollup_policy TEXT NOT NULL DEFAULT 'on_all_siblings_terminal',
    child_rollup_notified_at INTEGER,
    budget_allocated_cents INTEGER,
    budget_spent_cents INTEGER NOT NULL DEFAULT 0,
    fence_token INTEGER NOT NULL DEFAULT 1,
    work_status TEXT,
    first_done_at INTEGER,
    child_required INTEGER NOT NULL DEFAULT 1,
    work_kind TEXT NOT NULL DEFAULT 'issue',
    closure_kind TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS plugin_tasks_thread_work_task_id_idx
    ON plugin_tasks_thread_work (task_id);

CREATE INDEX IF NOT EXISTS plugin_tasks_thread_work_status_idx
    ON plugin_tasks_thread_work (status, updated DESC);

CREATE INDEX IF NOT EXISTS plugin_tasks_thread_work_work_status_idx
    ON plugin_tasks_thread_work (work_status, work_kind, updated DESC);

CREATE INDEX IF NOT EXISTS plugin_tasks_thread_work_space_idx
    ON plugin_tasks_thread_work (space_id, status);

CREATE INDEX IF NOT EXISTS plugin_tasks_thread_work_parent_idx
    ON plugin_tasks_thread_work (parent_thread_id)
    WHERE parent_thread_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS plugin_tasks_thread_work_pid_idx
    ON plugin_tasks_thread_work (pid)
    WHERE pid IS NOT NULL;

CREATE INDEX IF NOT EXISTS plugin_tasks_thread_work_goal_idx
    ON plugin_tasks_thread_work (goal)
    WHERE goal IS NOT NULL;

CREATE TABLE IF NOT EXISTS plugin_tasks_seq (
    id INTEGER PRIMARY KEY,
    next_task_id INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS plugin_tasks_plan_steps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    thread_id INTEGER NOT NULL,
    issue INTEGER NOT NULL,
    step INTEGER NOT NULL,
    parent INTEGER,
    position INTEGER NOT NULL DEFAULT 0,
    title TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'todo',
    note TEXT,
    link TEXT,
    started INTEGER,
    finished INTEGER,
    created INTEGER NOT NULL,
    updated INTEGER NOT NULL,
    blocked_reason TEXT,
    pre_block_state TEXT,
    pre_block_note TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS plugin_tasks_plan_steps_issue_step_idx
    ON plugin_tasks_plan_steps (issue, step);

CREATE INDEX IF NOT EXISTS plugin_tasks_plan_steps_thread_idx
    ON plugin_tasks_plan_steps (thread_id, position);

CREATE TABLE IF NOT EXISTS plugin_tasks_artifacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    thread_id INTEGER NOT NULL,
    issue INTEGER NOT NULL,
    ref TEXT NOT NULL,
    kind TEXT NOT NULL,
    caption TEXT,
    at INTEGER NOT NULL,
    data TEXT,
    round INTEGER,
    round_label TEXT,
    position INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS plugin_tasks_artifacts_thread_idx
    ON plugin_tasks_artifacts (thread_id, at DESC);

CREATE INDEX IF NOT EXISTS plugin_tasks_artifacts_issue_idx
    ON plugin_tasks_artifacts (issue, position);

CREATE TABLE IF NOT EXISTS plugin_tasks_links (
    thread_id INTEGER NOT NULL,
    issue INTEGER,
    kind TEXT NOT NULL,
    ref TEXT NOT NULL,
    machine TEXT,
    PRIMARY KEY (thread_id, kind, ref)
);

CREATE INDEX IF NOT EXISTS plugin_tasks_links_issue_idx
    ON plugin_tasks_links (issue)
    WHERE issue IS NOT NULL;

CREATE TABLE IF NOT EXISTS plugin_tasks_saved_views (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    filter TEXT NOT NULL,
    sort TEXT,
    pinned INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL DEFAULT 0,
    created INTEGER NOT NULL,
    updated INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_tasks_saved_views_pinned_idx
    ON plugin_tasks_saved_views (pinned, position);

CREATE TABLE IF NOT EXISTS plugin_tasks_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    goal INTEGER,
    priority INTEGER NOT NULL DEFAULT 0,
    kind TEXT NOT NULL DEFAULT 'deliverable',
    deadline TEXT,
    hard INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    paused_until TEXT,
    created INTEGER NOT NULL,
    updated INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_tasks_projects_status_idx
    ON plugin_tasks_projects (status, updated DESC);

CREATE TABLE IF NOT EXISTS plugin_tasks_areas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pid INTEGER NOT NULL,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    goal TEXT,
    about TEXT,
    created INTEGER NOT NULL,
    updated INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_tasks_areas_pid_idx
    ON plugin_tasks_areas (pid, status);

CREATE TABLE IF NOT EXISTS plugin_tasks_goal_links (
    goal_id INTEGER NOT NULL,
    target_kind TEXT NOT NULL,
    target_id TEXT NOT NULL,
    thread_id INTEGER,
    created_at_ms INTEGER NOT NULL,
    PRIMARY KEY (goal_id, target_kind, target_id)
);

CREATE INDEX IF NOT EXISTS plugin_tasks_goal_links_thread_idx
    ON plugin_tasks_goal_links (thread_id)
    WHERE thread_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS plugin_tasks_message_proposals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id INTEGER NOT NULL,
    body TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_tasks_message_proposals_msg_idx
    ON plugin_tasks_message_proposals (message_id);

CREATE TABLE IF NOT EXISTS plugin_tasks_work_assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    thread_id INTEGER NOT NULL,
    principal_kind TEXT NOT NULL,
    agent_id TEXT,
    role TEXT NOT NULL,
    assigned_by TEXT,
    assigned_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_tasks_work_assignments_thread_idx
    ON plugin_tasks_work_assignments (thread_id, role);

CREATE TABLE IF NOT EXISTS plugin_tasks_work_evidence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    thread_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    external_uri TEXT NOT NULL,
    external_id TEXT,
    commit_sha TEXT,
    state TEXT NOT NULL,
    trust_level TEXT NOT NULL,
    source_plugin TEXT NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    observed_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_tasks_work_evidence_thread_idx
    ON plugin_tasks_work_evidence (thread_id, updated_at_ms DESC);

CREATE INDEX IF NOT EXISTS plugin_tasks_work_evidence_uri_idx
    ON plugin_tasks_work_evidence (thread_id, external_uri);

CREATE TABLE IF NOT EXISTS plugin_tasks_work_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    thread_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    label TEXT NOT NULL,
    target_ref TEXT,
    required INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'pending',
    satisfied_by_evidence_id INTEGER,
    satisfied_by_actor_kind TEXT,
    satisfied_by_actor_id TEXT,
    satisfied_at_ms INTEGER,
    waive_reason TEXT,
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_tasks_work_checks_thread_idx
    ON plugin_tasks_work_checks (thread_id, status);

CREATE TABLE IF NOT EXISTS plugin_tasks_work_relations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_thread_id INTEGER NOT NULL,
    to_thread_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    note TEXT,
    created_by TEXT NOT NULL,
    created_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_tasks_work_relations_from_idx
    ON plugin_tasks_work_relations (from_thread_id, kind);

CREATE INDEX IF NOT EXISTS plugin_tasks_work_relations_to_idx
    ON plugin_tasks_work_relations (to_thread_id, kind);

CREATE TABLE IF NOT EXISTS plugin_tasks_work_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    thread_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    from_status TEXT,
    to_status TEXT,
    actor_kind TEXT NOT NULL,
    actor_id TEXT,
    reason TEXT,
    evidence_id INTEGER,
    payload_json TEXT NOT NULL DEFAULT '{}',
    idempotency_key TEXT,
    at_ms INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS plugin_tasks_work_events_idem_idx
    ON plugin_tasks_work_events (idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS plugin_tasks_work_events_thread_idx
    ON plugin_tasks_work_events (thread_id, at_ms DESC);

CREATE TABLE IF NOT EXISTS plugin_tasks_workers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task INTEGER NOT NULL,
    run TEXT NOT NULL,
    key TEXT NOT NULL,
    tool_use TEXT,
    source TEXT,
    kind TEXT,
    name TEXT,
    part REAL,
    state TEXT NOT NULL,
    last TEXT,
    tokens INTEGER,
    tools INTEGER,
    account TEXT,
    machine TEXT,
    started INTEGER,
    ended INTEGER
);

CREATE INDEX IF NOT EXISTS plugin_tasks_workers_task_idx
    ON plugin_tasks_workers (task, state);

CREATE TABLE IF NOT EXISTS plugin_tasks_streams (
    file TEXT PRIMARY KEY,
    offset INTEGER NOT NULL DEFAULT 0,
    task INTEGER,
    doing TEXT,
    tokens REAL
);

CREATE TABLE IF NOT EXISTS plugin_tasks_chrome_tasks (
    task INTEGER PRIMARY KEY,
    device INTEGER NOT NULL,
    at INTEGER NOT NULL,
    thread_id INTEGER
);

CREATE TABLE IF NOT EXISTS plugin_tasks_dependencies (
    subject_kind TEXT NOT NULL,
    subject_id TEXT NOT NULL,
    connection_id TEXT NOT NULL,
    capability TEXT NOT NULL,
    origin TEXT NOT NULL,
    thread_id INTEGER,
    created_at_ms INTEGER NOT NULL,
    last_used_at_ms INTEGER,
    PRIMARY KEY (subject_kind, subject_id, connection_id, capability)
);

CREATE INDEX IF NOT EXISTS plugin_tasks_dependencies_conn_idx
    ON plugin_tasks_dependencies (connection_id);
