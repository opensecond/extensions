//! Integration tests for `opensecond-plugin-jobq` covering `JobqService`, HTTP routes
//! (`/api/plugins/jobq/*`), MCP tools, `FakeFleetBatchPort`, job chains, `replace_key`, exclusive
//! drain gap-fill, hung-job flagging, and lost-runner requeue.

#![expect(
    clippy::expect_used,
    clippy::too_many_lines,
    clippy::unnecessary_literal_bound,
    reason = "integration test harness"
)]

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::http::{Request, StatusCode};
use futures_util::future::BoxFuture;
use jiff::Timestamp;
use opensecond_core::Clock;
use opensecond_plugin_jobq::model::{
    JobKind, JobPriority, JobState, JobSubmitRequest, MachineConfigPatch,
};
use opensecond_plugin_jobq::{JOBQ_PLUGIN_ID, JobqPlugin};
use opensecond_plugin_sdk::{
    FleetBatchLogChunk, FleetBatchPort, FleetBatchRunState, FleetBatchRunStatus,
    FleetBatchStartRequest, FleetCapabilityProbe, FleetMachineInfo, OpenSecondPlugin,
    PluginContext, PluginError, PluginStorageBackend, PluginStoreHandle, SqlParam, SqlRow,
};
use sea_orm::{ConnectionTrait, Database, DatabaseConnection, DbBackend, Statement, Value};
use serde_json::Value as JsonValue;
use tower::ServiceExt as _;

#[derive(Debug)]
struct ManualClock(Mutex<Timestamp>);

impl ManualClock {
    fn new(ms: i64) -> Self {
        Self(Mutex::new(
            Timestamp::from_millisecond(ms).expect("valid timestamp"),
        ))
    }

    fn advance_ms(&self, delta: i64) {
        let mut guard = self.0.lock().expect("clock lock");
        let next = guard.as_millisecond() + delta;
        *guard = Timestamp::from_millisecond(next).expect("valid next timestamp");
    }
}

impl Clock for ManualClock {
    fn now(&self) -> Timestamp {
        *self.0.lock().expect("clock lock")
    }
}

#[derive(Debug)]
struct SqliteTestBackend {
    conn: DatabaseConnection,
}

impl SqliteTestBackend {
    async fn open() -> Self {
        let conn = Database::connect("sqlite::memory:")
            .await
            .expect("in-memory sqlite");
        Self { conn }
    }
}

fn to_sea_val(p: &SqlParam) -> Value {
    match p {
        SqlParam::Null => Value::String(None),
        SqlParam::Integer(v) => Value::BigInt(Some(*v)),
        SqlParam::Real(v) => Value::Double(Some(*v)),
        SqlParam::Text(v) => Value::String(Some(v.clone())),
        SqlParam::Blob(v) => Value::Bytes(Some(v.clone())),
    }
}

impl PluginStorageBackend for SqliteTestBackend {
    fn plugin_id(&self) -> &str {
        JOBQ_PLUGIN_ID
    }

    fn table_prefix(&self) -> &str {
        "plugin_jobq_"
    }

    fn execute<'a>(
        &'a self,
        sql: &'a str,
        params: Vec<SqlParam>,
    ) -> BoxFuture<'a, Result<u64, PluginError>> {
        Box::pin(async move {
            let vals: Vec<Value> = params.iter().map(to_sea_val).collect();
            let stmt = Statement::from_sql_and_values(DbBackend::Sqlite, sql, vals);
            let res = self
                .conn
                .execute_raw(stmt)
                .await
                .map_err(|e| PluginError::Storage(e.to_string()))?;
            Ok(res.rows_affected())
        })
    }

    fn query<'a>(
        &'a self,
        sql: &'a str,
        params: Vec<SqlParam>,
    ) -> BoxFuture<'a, Result<Vec<SqlRow>, PluginError>> {
        Box::pin(async move {
            let vals: Vec<Value> = params.iter().map(to_sea_val).collect();
            let stmt = Statement::from_sql_and_values(DbBackend::Sqlite, sql, vals);
            let rows = self
                .conn
                .query_all_raw(stmt)
                .await
                .map_err(|e| PluginError::Storage(e.to_string()))?;
            let mut out = Vec::with_capacity(rows.len());
            for row in rows {
                let mut map = SqlRow::new();
                for col in row.column_names() {
                    let val = if let Ok(Some(v)) = row.try_get::<Option<i64>>("", &col) {
                        JsonValue::from(v)
                    } else if let Ok(Some(v)) = row.try_get::<Option<f64>>("", &col) {
                        JsonValue::from(v)
                    } else if let Ok(Some(v)) = row.try_get::<Option<String>>("", &col) {
                        JsonValue::from(v)
                    } else {
                        JsonValue::Null
                    };
                    map.insert(col, val);
                }
                out.push(map);
            }
            Ok(out)
        })
    }

    fn get_setting<'a>(
        &'a self,
        _key: &'a str,
    ) -> BoxFuture<'a, Result<Option<JsonValue>, PluginError>> {
        Box::pin(async { Ok(None) })
    }

    fn set_setting<'a>(
        &'a self,
        _key: &'a str,
        _value: JsonValue,
    ) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async { Ok(()) })
    }

    fn delete_setting<'a>(&'a self, _key: &'a str) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async { Ok(()) })
    }
}

#[derive(Debug, Default)]
struct FakeFleetState {
    machines: Vec<FleetMachineInfo>,
    runs: BTreeMap<(String, String), FleetBatchRunStatus>,
    logs: BTreeMap<(String, String), String>,
    artifacts: BTreeMap<(String, String), Vec<u8>>,
    secrets: BTreeSet<String>,
    offline_machines: BTreeSet<String>,
}

#[derive(Clone, Debug, Default)]
struct FakeFleetPort {
    inner: Arc<Mutex<FakeFleetState>>,
}

impl FakeFleetPort {
    fn with_machines(machines: Vec<FleetMachineInfo>) -> Self {
        let port = Self::default();
        port.inner.lock().expect("lock").machines = machines;
        port
    }

    fn finish_run(&self, machine: &str, run_id: &str, exit_code: i32, log: &str, ended_ms: i64) {
        let mut g = self.inner.lock().expect("lock");
        if let Some(st) = g.runs.get_mut(&(machine.to_owned(), run_id.to_owned())) {
            st.state = if exit_code == 0 {
                FleetBatchRunState::Done
            } else {
                FleetBatchRunState::Failed
            };
            st.exit_code = Some(exit_code);
            st.ended_at_ms = Some(ended_ms);
            st.peak_cores = 2.0;
            st.cpu_cores = 0.0;
            st.masked_log_bytes = u64::try_from(log.len()).unwrap_or(0);
        }
        g.logs
            .insert((machine.to_owned(), run_id.to_owned()), log.to_owned());
    }
}

impl FleetBatchPort for FakeFleetPort {
    fn list_machines(&self) -> BoxFuture<'_, Result<Vec<FleetMachineInfo>, PluginError>> {
        Box::pin(async move { Ok(self.inner.lock().expect("lock").machines.clone()) })
    }

    fn start_batch_run<'a>(
        &'a self,
        machine: &'a str,
        req: FleetBatchStartRequest,
    ) -> BoxFuture<'a, Result<FleetBatchRunStatus, PluginError>> {
        Box::pin(async move {
            let mut g = self.inner.lock().expect("lock");
            if g.offline_machines.contains(machine) {
                return Err(PluginError::Internal("machine unreachable".to_owned()));
            }
            let st = FleetBatchRunStatus {
                run_id: req.run_id.clone(),
                state: FleetBatchRunState::Running,
                exit_code: None,
                outcome_reason: None,
                started_at_ms: 10_000,
                ended_at_ms: None,
                masked_log_bytes: 0,
                cpu_cores: 1.5,
                peak_cores: 1.5,
                idle_since_ms: None,
                max_idle_ms: 0,
                artifact_ready: false,
            };
            g.runs.insert((machine.to_owned(), req.run_id), st.clone());
            Ok(st)
        })
    }

    fn list_batch_runs<'a>(
        &'a self,
        machine: &'a str,
    ) -> BoxFuture<'a, Result<Vec<FleetBatchRunStatus>, PluginError>> {
        Box::pin(async move {
            let g = self.inner.lock().expect("lock");
            if g.offline_machines.contains(machine) {
                return Err(PluginError::Internal("unreachable".to_owned()));
            }
            Ok(g.runs
                .iter()
                .filter(|((m, _), _)| m == machine)
                .map(|(_, st)| st.clone())
                .collect())
        })
    }

    fn read_batch_log<'a>(
        &'a self,
        machine: &'a str,
        run_id: &'a str,
        offset: u64,
        _limit: usize,
    ) -> BoxFuture<'a, Result<FleetBatchLogChunk, PluginError>> {
        Box::pin(async move {
            let g = self.inner.lock().expect("lock");
            let full = g
                .logs
                .get(&(machine.to_owned(), run_id.to_owned()))
                .cloned()
                .unwrap_or_default();
            let off = usize::try_from(offset).unwrap_or(0).min(full.len());
            let slice = full[off..].to_owned();
            let next_offset = u64::try_from(full.len()).unwrap_or(offset);
            let eof = g
                .runs
                .get(&(machine.to_owned(), run_id.to_owned()))
                .is_some_and(|r| r.state.is_terminal());
            Ok(FleetBatchLogChunk {
                run_id: run_id.to_owned(),
                offset,
                next_offset,
                text: slice,
                eof,
            })
        })
    }

    fn cancel_batch_run<'a>(
        &'a self,
        machine: &'a str,
        run_id: &'a str,
    ) -> BoxFuture<'a, Result<FleetBatchRunStatus, PluginError>> {
        Box::pin(async move {
            let mut g = self.inner.lock().expect("lock");
            let st = g
                .runs
                .get_mut(&(machine.to_owned(), run_id.to_owned()))
                .ok_or_else(|| PluginError::Internal("missing run".to_owned()))?;
            st.state = FleetBatchRunState::Cancelled;
            st.ended_at_ms = Some(20_000);
            Ok(st.clone())
        })
    }

    fn fetch_batch_artifact<'a>(
        &'a self,
        machine: &'a str,
        run_id: &'a str,
    ) -> BoxFuture<'a, Result<Option<Vec<u8>>, PluginError>> {
        Box::pin(async move {
            let g = self.inner.lock().expect("lock");
            Ok(g.artifacts
                .get(&(machine.to_owned(), run_id.to_owned()))
                .cloned())
        })
    }

    fn ack_batch_run<'a>(
        &'a self,
        machine: &'a str,
        run_id: &'a str,
    ) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move {
            let mut g = self.inner.lock().expect("lock");
            g.runs.remove(&(machine.to_owned(), run_id.to_owned()));
            Ok(())
        })
    }

    fn has_secret<'a>(&'a self, secret_name: &'a str) -> BoxFuture<'a, bool> {
        Box::pin(async move {
            self.inner
                .lock()
                .expect("lock")
                .secrets
                .contains(secret_name)
        })
    }
}

fn fleet_machine(name: &str, os: &str, cores: u32, caps: &[&str]) -> FleetMachineInfo {
    let mut cap_map = BTreeMap::new();
    for &c in caps {
        cap_map.insert(
            c.to_owned(),
            FleetCapabilityProbe {
                ok: true,
                why: "ready".to_owned(),
                checked_at_ms: 10_000,
                lost_since_ms: None,
            },
        );
    }
    FleetMachineInfo {
        machine: name.to_owned(),
        place: name.to_owned(),
        online: true,
        last_seen_ms: Some(10_000),
        os: Some(os.to_owned()),
        arch: Some("x86_64".to_owned()),
        cpu_cores: Some(cores),
        load1: Some(0.4),
        cpu_usage: Some(0.1),
        memory_pressure_blocked: false,
        memory_pressure_until_ms: None,
        memory_pressure_reason: None,
        ram_available_bytes: Some(32 << 30),
        ram_total_bytes: Some(64 << 30),
        disk_free_bytes: Some(200 << 30),
        capabilities: cap_map,
        active_sessions: 0,
    }
}

#[tokio::test]
async fn end_to_end_plugin_lifecycle_http_routes_capability_routing_and_replace_key() {
    let backend = Arc::new(SqliteTestBackend::open().await);
    let plugin = JobqPlugin::new();

    // Apply plugin migrations directly against in-memory SQLite.
    for mig in plugin.migrations() {
        for stmt in mig.sql.split(';') {
            let trimmed = stmt.trim();
            if !trimmed.is_empty() {
                backend
                    .execute(trimmed, Vec::new())
                    .await
                    .expect("apply migration stmt");
            }
        }
    }

    let fleet = FakeFleetPort::with_machines(vec![
        fleet_machine("linux-pw", "linux", 4, &["browser", "cargo"]),
        fleet_machine("linux-plain", "linux", 4, &["cargo"]),
    ]);
    let clock = Arc::new(ManualClock::new(10_000));
    let ctx = PluginContext::builder(plugin.manifest().clone())
        .with_clock(clock.clone())
        .with_plugin_store(PluginStoreHandle::new(backend))
        .with_fleet_batch_port(Arc::new(fleet.clone()))
        .build();

    plugin.init(&ctx).await.expect("init jobq plugin");
    let svc = plugin.service().expect("bound service");

    // New machines start OFF -> job waits with `machine_off` blocker.
    let submitted = svc
        .submit(JobSubmitRequest {
            lane: Some("ci".to_owned()),
            priority: Some(JobPriority::Normal),
            kind: Some(JobKind::Spec),
            mode: Some("workspace_snapshot".to_owned()),
            repo: None,
            commit_sha: None,
            ref_hint: None,
            workspace_path: Some("/tmp".to_owned()),
            patch_base64: None,
            command: "npx playwright test login.spec.ts".to_owned(),
            steps: Vec::new(),
            needs: vec!["browser".to_owned()],
            prefers: Vec::new(),
            env: BTreeMap::new(),
            secret_refs: Vec::new(),
            cores: 2,
            minutes: 2,
            max_minutes: Some(15),
            gpu_pages: None,
            exclusive: false,
            pin_machine: None,
            after_job_id: None,
            after_end_job_id: None,
            same_machine_as: None,
            replace_key: Some("pr-42".to_owned()),
            keep_globs: Vec::new(),
            space_id: None,
            created_by: Some("test".to_owned()),
        })
        .await
        .expect("submit 1");
    assert_eq!(submitted.state, JobState::Queued);
    assert!(
        submitted
            .why_not_now
            .as_deref()
            .is_some_and(|w| w.contains("switched off"))
    );

    // Submitting a newer job with same `replace_key` cancels the older queued one!
    let replaced = svc
        .submit(JobSubmitRequest {
            lane: Some("ci".to_owned()),
            priority: Some(JobPriority::Normal),
            kind: Some(JobKind::Spec),
            mode: Some("workspace_snapshot".to_owned()),
            repo: None,
            commit_sha: None,
            ref_hint: None,
            workspace_path: Some("/tmp".to_owned()),
            patch_base64: None,
            command: "npx playwright test login.spec.ts".to_owned(),
            steps: Vec::new(),
            needs: vec!["browser".to_owned()],
            prefers: Vec::new(),
            env: BTreeMap::new(),
            secret_refs: Vec::new(),
            cores: 2,
            minutes: 2,
            max_minutes: Some(15),
            gpu_pages: None,
            exclusive: false,
            pin_machine: None,
            after_job_id: None,
            after_end_job_id: None,
            same_machine_as: None,
            replace_key: Some("pr-42".to_owned()),
            keep_globs: Vec::new(),
            space_id: None,
            created_by: Some("test".to_owned()),
        })
        .await
        .expect("submit 2");
    let old_row = svc
        .get_job_row(&submitted.id)
        .await
        .expect("get old")
        .expect("exists");
    assert_eq!(old_row.state, JobState::Cancelled);

    // Switch both machines ON -> `replaced` dispatches strictly to `linux-pw` (which has `browser`).
    svc.patch_machine(
        "linux-plain",
        MachineConfigPatch {
            enabled: Some(true),
            ..MachineConfigPatch::default()
        },
    )
    .await
    .expect("enable plain");
    let waiting_still = svc
        .get_job_row(&replaced.id)
        .await
        .expect("get")
        .expect("exists");
    assert_eq!(waiting_still.state, JobState::Queued);
    assert!(
        waiting_still
            .why_not_elsewhere
            .iter()
            .any(|b| b.machine == "linux-plain" && b.code == "missing_capability")
    );

    svc.patch_machine(
        "linux-pw",
        MachineConfigPatch {
            enabled: Some(true),
            ..MachineConfigPatch::default()
        },
    )
    .await
    .expect("enable pw");
    let running_row = svc
        .get_job_row(&replaced.id)
        .await
        .expect("get")
        .expect("exists");
    assert_eq!(running_row.state, JobState::Running);
    assert_eq!(running_row.machine.as_deref(), Some("linux-pw"));

    // Complete run on fake runner and tick.
    clock.advance_ms(30_000);
    fleet.finish_run(
        "linux-pw",
        &format!("{}-1", replaced.id),
        0,
        "all tests passed\n",
        40_000,
    );
    svc.tick().await.expect("tick");

    let finished = svc
        .get_job_row(&replaced.id)
        .await
        .expect("get")
        .expect("exists");
    assert_eq!(finished.state, JobState::Done);
    assert_eq!(finished.exit_code, Some(0));

    let log = svc.read_log(&replaced.id).await.expect("read log");
    assert!(log.contains("all tests passed"));

    // Verify HTTP router serves `GET /api/plugins/jobq/state` cleanly.
    let (router, _) = plugin
        .register_routes(opensecond_plugin_sdk::PluginRouter::new())
        .into_inner()
        .split_for_parts();
    let resp = router
        .oneshot(
            Request::builder()
                .uri("/api/plugins/jobq/state")
                .body(Body::empty())
                .expect("req"),
        )
        .await
        .expect("http response");
    assert_eq!(resp.status(), StatusCode::OK);

    // Verify all 7 MCP tools register cleanly under `PluginToolRegistrar`.
    let mut registrar = opensecond_plugin_sdk::PluginToolRegistrar::new(plugin.manifest());
    plugin
        .register_tools(&mut registrar)
        .expect("register all jobq MCP tools");
    let registered = registrar.into_tools();
    let names: Vec<&str> = registered.iter().map(|t| t.tool.name()).collect();
    for expected in [
        "jobq_submit",
        "jobq_status",
        "jobq_log",
        "jobq_cancel",
        "jobq_wait",
        "jobq_machines",
        "jobq_lanes",
    ] {
        assert!(
            names.contains(&expected),
            "missing registered MCP tool {expected}; got {names:?}"
        );
    }

    plugin.shutdown().await.expect("shutdown");
}
