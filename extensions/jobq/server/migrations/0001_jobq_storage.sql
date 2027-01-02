CREATE TABLE IF NOT EXISTS plugin_jobq_jobs (
    id TEXT PRIMARY KEY NOT NULL,
    space_id INTEGER NOT NULL DEFAULT 0,
    lane TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'normal',
    kind TEXT NOT NULL DEFAULT 'unit',
    source_mode TEXT NOT NULL DEFAULT 'workspace_snapshot',
    repo TEXT,
    commit_sha TEXT,
    ref_hint TEXT,
    workspace_path TEXT,
    patch_base64 TEXT,
    command TEXT NOT NULL,
    steps_json TEXT NOT NULL DEFAULT '[]',
    needs_json TEXT NOT NULL DEFAULT '[]',
    prefers_json TEXT NOT NULL DEFAULT '[]',
    env_json TEXT NOT NULL DEFAULT '{}',
    secret_refs_json TEXT NOT NULL DEFAULT '[]',
    cores_ask INTEGER NOT NULL DEFAULT 1,
    minutes_ask INTEGER NOT NULL DEFAULT 5,
    max_minutes INTEGER,
    gpu_pages INTEGER,
    exclusive INTEGER NOT NULL DEFAULT 0,
    pin_machine TEXT,
    after_job_id TEXT,
    after_end_job_id TEXT,
    same_machine_as TEXT,
    replace_key TEXT,
    keep_globs_json TEXT NOT NULL DEFAULT '[]',
    state TEXT NOT NULL DEFAULT 'queued',
    drain_bound_ms INTEGER,
    outcome_reason TEXT,
    exit_code INTEGER,
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL,
    created_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE INDEX IF NOT EXISTS plugin_jobq_jobs_state_created_idx
    ON plugin_jobq_jobs (state, created_at_ms);

CREATE INDEX IF NOT EXISTS plugin_jobq_jobs_replace_key_idx
    ON plugin_jobq_jobs (replace_key, state);

CREATE TABLE IF NOT EXISTS plugin_jobq_attempts (
    id TEXT PRIMARY KEY NOT NULL,
    job_id TEXT NOT NULL,
    attempt_no INTEGER NOT NULL DEFAULT 1,
    machine TEXT NOT NULL,
    runner_run_id TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'running',
    exit_code INTEGER,
    outcome_reason TEXT,
    reserved_cores INTEGER NOT NULL DEFAULT 1,
    cores_source TEXT NOT NULL DEFAULT 'estimate',
    est_ms INTEGER NOT NULL DEFAULT 60000,
    est_p90_ms INTEGER NOT NULL DEFAULT 60000,
    time_source TEXT NOT NULL DEFAULT 'estimate',
    gpu_granted INTEGER NOT NULL DEFAULT 0,
    gpu_pages_held INTEGER NOT NULL DEFAULT 0,
    overbooked INTEGER NOT NULL DEFAULT 0,
    peak_cores REAL NOT NULL DEFAULT 0.0,
    cpu_cores REAL NOT NULL DEFAULT 0.0,
    idle_since_ms INTEGER,
    max_idle_ms INTEGER NOT NULL DEFAULT 0,
    started_at_ms INTEGER NOT NULL,
    ended_at_ms INTEGER,
    log_offset INTEGER NOT NULL DEFAULT 0,
    log_text TEXT NOT NULL DEFAULT '',
    artifact_ready INTEGER NOT NULL DEFAULT 0,
    artifact_base64 TEXT,
    exact_family TEXT NOT NULL DEFAULT '',
    fallback_family TEXT NOT NULL DEFAULT '',
    tool_name TEXT NOT NULL DEFAULT 'shell',
    startup_ms INTEGER
);

CREATE INDEX IF NOT EXISTS plugin_jobq_attempts_job_idx
    ON plugin_jobq_attempts (job_id, attempt_no);

CREATE INDEX IF NOT EXISTS plugin_jobq_attempts_family_idx
    ON plugin_jobq_attempts (exact_family, machine, state, ended_at_ms);

CREATE TABLE IF NOT EXISTS plugin_jobq_steps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    attempt_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    step_key TEXT NOT NULL,
    start_ms INTEGER NOT NULL,
    duration_ms INTEGER NOT NULL,
    exit_code INTEGER NOT NULL DEFAULT 0,
    repeat_count INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS plugin_jobq_steps_key_idx
    ON plugin_jobq_steps (step_key, attempt_id);

CREATE TABLE IF NOT EXISTS plugin_jobq_machine_config (
    machine TEXT PRIMARY KEY NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 0,
    core_budget INTEGER NOT NULL DEFAULT 4,
    load_max REAL,
    browser_max INTEGER NOT NULL DEFAULT 2,
    gpu_pages INTEGER NOT NULL DEFAULT 0,
    overbook_after_secs INTEGER,
    overbook_extra_cores INTEGER NOT NULL DEFAULT 0,
    never_caps_json TEXT NOT NULL DEFAULT '[]',
    speed_seed REAL NOT NULL DEFAULT 1.0,
    updated_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS plugin_jobq_lanes (
    lane TEXT PRIMARY KEY NOT NULL,
    paused INTEGER NOT NULL DEFAULT 0,
    updated_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS plugin_jobq_meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
);
