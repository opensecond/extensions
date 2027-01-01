//! Built-in Notes & Diary microkernel plugin (`opensecond-plugin-notes`).
//!
//! Owns the owner's quick notes and daily diary (`GET`/`POST /api/notes`), the `notes`,
//! `note_search`, and `diary_write` MCP tools, and bounded activity telemetry in
//! `plugin_notes_activity`.

pub mod service;
pub mod storage;

mod routes;
mod tools;

use std::any::Any;
use std::borrow::Cow;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};

use futures_util::future::BoxFuture;
use opensecond_api::paths;
use opensecond_plugin_sdk::{
    Capability, HookKind, KernelEventPublisher, MigrationMeta, OpenSecondPlugin, PluginContext,
    PluginError, PluginHealth, PluginManifest, PluginMigration, PluginRouter, PluginSlotKind,
    PluginToolRegistrar, UiSlotDecl,
};

use crate::storage::NotesTelemetryStore;

pub use crate::service::{NOTES_SEEN_KEY, NoteError, NoteService, note_to_api};
pub use crate::storage::{
    MemoryNoteStorage, NoNoteRecall, NoteRecallBridge, NoteStorage, NoteStorageError,
    OwnerNoteSave, PluginNoteStorage,
};

/// Canonical plugin identifier for Notes & Diary.
pub const NOTES_PLUGIN_ID: &str = "notes";

const NOTES_CAPABILITIES: &[Capability] = &[
    Capability::RegisterTools,
    Capability::RegisterRoutes,
    Capability::EmitEvents,
    Capability::PluginStorage,
];

const NOTES_HOOKS: &[HookKind] = &[];

const NOTES_MIGRATIONS: &[MigrationMeta] = &[
    MigrationMeta {
        version: 1,
        name: Cow::Borrowed("notes_tables"),
    },
    MigrationMeta {
        version: 2,
        name: Cow::Borrowed("notes_storage"),
    },
];

const NOTES_UI_SLOTS: &[UiSlotDecl] = &[UiSlotDecl {
    slot: PluginSlotKind::SidebarSection,
    slot_id: Cow::Borrowed("notes-diary"),
    title: Cow::Borrowed("Notes & Diary"),
    description: Some(Cow::Borrowed(
        "Owner quick notes, daily diary entries, and note search.",
    )),
    route: Some(Cow::Borrowed(paths::NOTES)),
    priority: 30,
}];

/// Static microkernel manifest declared by [`NotesPlugin`].
pub const NOTES_MANIFEST: PluginManifest = PluginManifest {
    id: Cow::Borrowed(NOTES_PLUGIN_ID),
    name: Cow::Borrowed("Notes & Diary"),
    version: Cow::Borrowed(env!("CARGO_PKG_VERSION")),
    description: Cow::Borrowed(
        "Owner quick notes, daily diary entries, diary search bridge, and bounded activity \
         telemetry.",
    ),
    capabilities: Cow::Borrowed(NOTES_CAPABILITIES),
    hooks: Cow::Borrowed(NOTES_HOOKS),
    migrations: Cow::Borrowed(NOTES_MIGRATIONS),
    ui_slots: Cow::Borrowed(NOTES_UI_SLOTS),
    settings_schema: None,
    default_enabled: true,
};

const MIGRATION_0001: &str = include_str!("../migrations/0001_notes_tables.sql");
const MIGRATION_0002: &str = include_str!("../migrations/0002_notes_storage.sql");

#[derive(Debug, Default)]
struct NotesPluginInner {
    initialized: AtomicBool,
    service: OnceLock<NoteService>,
    recall: OnceLock<Arc<dyn NoteRecallBridge>>,
    telemetry: OnceLock<(NotesTelemetryStore, Option<KernelEventPublisher>)>,
}

/// Shared handle passed into routes and MCP tools; supports binding before or after `init`.
#[derive(Clone, Debug, Default)]
pub(crate) struct NotesPluginState {
    inner: Arc<NotesPluginInner>,
}

impl NotesPluginState {
    pub(crate) fn service(&self) -> Option<NoteService> {
        self.inner.service.get().cloned()
    }

    pub(crate) fn service_ref(&self) -> Option<&NoteService> {
        self.inner.service.get()
    }

    pub(crate) fn recall(&self) -> Option<Arc<dyn NoteRecallBridge>> {
        self.inner.recall.get().cloned()
    }

    pub(crate) fn bind_service(&self, service: NoteService) {
        if let Some((store, events)) = self.inner.telemetry.get() {
            service.attach_telemetry(store.clone(), events.clone());
        }
        drop(self.inner.service.set(service));
    }

    pub(crate) fn bind_recall(&self, recall: Arc<dyn NoteRecallBridge>) {
        drop(self.inner.recall.set(recall));
    }

    fn init(&self, ctx: &PluginContext) {
        if let Ok(store) = ctx.plugin_store() {
            let telemetry_store = NotesTelemetryStore::new(store.clone());
            let events = ctx.event_publisher().ok().cloned();
            if self.inner.service.get().is_none() {
                let storage = Arc::new(PluginNoteStorage::new(store.clone()));
                let service = NoteService::new(storage, ctx.clock_arc(), ctx.time_zone().clone());
                drop(self.inner.service.set(service));
            }
            if let Some(service) = self.inner.service.get() {
                service.attach_telemetry(telemetry_store.clone(), events.clone());
            }
            drop(self.inner.telemetry.set((telemetry_store, events)));
        }
        self.inner.initialized.store(true, Ordering::Release);
    }

    fn health(&self) -> PluginHealth {
        if self.inner.initialized.load(Ordering::Acquire) {
            PluginHealth::healthy()
        } else {
            PluginHealth::degraded("notes plugin not initialized")
        }
    }
}

/// Built-in Notes & Diary microkernel plugin.
#[derive(Clone, Debug, Default)]
pub struct NotesPlugin {
    state: NotesPluginState,
}

impl NotesPlugin {
    /// Creates an uninitialized notes plugin instance.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Binds the host-adapted [`NoteService`] used by `/api/notes` and the notes tools.
    pub fn bind_service(&self, service: NoteService) {
        self.state.bind_service(service);
    }

    /// Binds the recall bridge used by the `note_search` tool.
    pub fn bind_recall(&self, recall: Arc<dyn NoteRecallBridge>) {
        self.state.bind_recall(recall);
    }

    /// Returns the bound [`NoteService`], if available.
    #[must_use]
    pub fn service(&self) -> Option<&NoteService> {
        self.state.service_ref()
    }
}

impl OpenSecondPlugin for NotesPlugin {
    fn manifest(&self) -> &PluginManifest {
        &NOTES_MANIFEST
    }

    fn migrations(&self) -> Vec<PluginMigration> {
        vec![
            PluginMigration::named(1, "notes_tables", MIGRATION_0001),
            PluginMigration::named(2, "notes_storage", MIGRATION_0002),
        ]
    }

    fn init<'a>(&'a self, ctx: &'a PluginContext) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move {
            self.state.init(ctx);
            Ok(())
        })
    }

    fn register_tools(&self, registry: &mut PluginToolRegistrar<'_>) -> Result<(), PluginError> {
        tools::register(registry, &self.state)
    }

    fn register_routes(&self, router: PluginRouter) -> PluginRouter {
        router.merge(routes::router(self.state.clone()))
    }

    fn route_prefix(&self) -> Option<&'static str> {
        Some(paths::NOTES)
    }

    fn health(&self) -> BoxFuture<'_, PluginHealth> {
        Box::pin(async move { self.state.health() })
    }

    fn as_any(&self) -> Option<&dyn Any> {
        Some(self)
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;
    use std::sync::Mutex;

    use jiff::{SignedDuration, Timestamp, tz::TimeZone};
    use opensecond_core::ManualClock;
    use opensecond_core::memory::notes::{NoteAuthor, assistant_uid};
    use opensecond_plugin_sdk::{
        PluginHealthStatus, PluginStorageBackend, PluginStoreHandle, SqlParam, SqlRow,
        is_valid_plugin_id,
    };
    use serde_json::Value;

    use super::*;

    #[derive(Clone, Debug)]
    struct EntryRow {
        id: i64,
        uid: String,
        who: String,
        day: String,
        at: i64,
        text: String,
        created: i64,
        updated: i64,
    }

    impl EntryRow {
        fn to_sql_row(&self) -> SqlRow {
            [
                ("uid".to_owned(), Value::String(self.uid.clone())),
                ("who".to_owned(), Value::String(self.who.clone())),
                ("day".to_owned(), Value::String(self.day.clone())),
                ("at".to_owned(), Value::from(self.at)),
                ("text".to_owned(), Value::String(self.text.clone())),
                ("created".to_owned(), Value::from(self.created)),
                ("updated".to_owned(), Value::from(self.updated)),
            ]
            .into_iter()
            .collect()
        }
    }

    #[derive(Debug, Default)]
    struct MockState {
        activity: Vec<SqlRow>,
        entries: Vec<EntryRow>,
        next_id: i64,
        kv: BTreeMap<String, String>,
    }

    #[derive(Debug, Default)]
    struct MockStore {
        state: Mutex<MockState>,
    }

    fn text_param(params: &[SqlParam], idx: usize) -> String {
        match params.get(idx) {
            Some(SqlParam::Text(s)) => s.clone(),
            other => panic!("expected Text param at {idx}, got {other:?}"),
        }
    }

    fn int_param(params: &[SqlParam], idx: usize) -> i64 {
        match params.get(idx) {
            Some(SqlParam::Integer(v)) => *v,
            other => panic!("expected Integer param at {idx}, got {other:?}"),
        }
    }

    fn assert_notes_sql(sql: &str) {
        let upper = sql.to_ascii_uppercase();
        assert!(
            !upper.contains("ON CONFLICT"),
            "forbidden ON CONFLICT in notes SQL: {sql}"
        );
        assert!(
            sql.contains("plugin_notes_"),
            "notes SQL missing plugin_notes_ prefix: {sql}"
        );
    }

    impl PluginStorageBackend for MockStore {
        fn plugin_id(&self) -> &str {
            NOTES_PLUGIN_ID
        }

        #[expect(
            clippy::unnecessary_literal_bound,
            reason = "PluginStorageBackend::table_prefix returns &str"
        )]
        fn table_prefix(&self) -> &str {
            "plugin_notes_"
        }

        fn execute<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<u64, PluginError>> {
            Box::pin(async move {
                assert_notes_sql(sql);
                let mut state = self.state.lock().unwrap();
                if sql.contains("plugin_notes_activity") {
                    if sql.starts_with("INSERT") {
                        let id = text_param(&params, 0);
                        state.activity.push(
                            [("entry_id".to_owned(), Value::String(id))]
                                .into_iter()
                                .collect(),
                        );
                    }
                    return Ok(1);
                }
                if sql.contains("plugin_notes_kv") && sql.starts_with("INSERT") {
                    let key = text_param(&params, 0);
                    let value = text_param(&params, 1);
                    state.kv.insert(key, value);
                    return Ok(1);
                }
                if sql.contains("plugin_notes_entries") {
                    if sql.starts_with("INSERT") {
                        state.next_id += 1;
                        let id = state.next_id;
                        state.entries.push(EntryRow {
                            id,
                            uid: text_param(&params, 0),
                            who: text_param(&params, 1),
                            day: text_param(&params, 2),
                            at: int_param(&params, 3),
                            text: text_param(&params, 4),
                            created: int_param(&params, 5),
                            updated: int_param(&params, 6),
                        });
                        return Ok(1);
                    }
                    if sql.starts_with("UPDATE") {
                        let text = text_param(&params, 0);
                        let updated = int_param(&params, 1);
                        let uid = text_param(&params, 2);
                        let who = params.get(3).and_then(|p| match p {
                            SqlParam::Text(s) => Some(s.as_str()),
                            _ => None,
                        });
                        let mut changed = 0;
                        for row in &mut state.entries {
                            if row.uid == uid && who.is_none_or(|w| row.who == w) {
                                row.text.clone_from(&text);
                                row.updated = updated;
                                changed += 1;
                            }
                        }
                        return Ok(changed);
                    }
                    if sql.starts_with("DELETE") {
                        let uid = text_param(&params, 0);
                        let who = text_param(&params, 1);
                        let before = state.entries.len();
                        state
                            .entries
                            .retain(|row| !(row.uid == uid && row.who == who));
                        return Ok(u64::try_from(before - state.entries.len()).unwrap_or(0));
                    }
                }
                Ok(0)
            })
        }

        fn query<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<Vec<SqlRow>, PluginError>> {
            Box::pin(async move {
                assert_notes_sql(sql);
                let state = self.state.lock().unwrap();
                if sql.contains("plugin_notes_activity") {
                    if sql.contains("COUNT(*)") {
                        return Ok(vec![
                            [(
                                "cnt".to_owned(),
                                Value::from(i64::try_from(state.activity.len()).unwrap_or(0)),
                            )]
                            .into_iter()
                            .collect(),
                        ]);
                    }
                    return Ok(Vec::new());
                }
                if sql.contains("plugin_notes_kv") {
                    let key = text_param(&params, 0);
                    return Ok(state.kv.get(&key).map_or_default(|val| {
                        vec![
                            [("value".to_owned(), Value::String(val.clone()))]
                                .into_iter()
                                .collect(),
                        ]
                    }));
                }
                if sql.contains("plugin_notes_entries") {
                    if sql.contains("COUNT(*)") {
                        let cnt = i64::try_from(state.entries.len()).unwrap_or(0);
                        let last = state
                            .entries
                            .iter()
                            .map(|row| row.updated)
                            .max()
                            .unwrap_or(0);
                        return Ok(vec![
                            [
                                ("cnt".to_owned(), Value::from(cnt)),
                                ("last_updated".to_owned(), Value::from(last)),
                            ]
                            .into_iter()
                            .collect(),
                        ]);
                    }
                    if sql.contains("WHERE uid = ?") {
                        let uid = text_param(&params, 0);
                        return Ok(state
                            .entries
                            .iter()
                            .find(|row| row.uid == uid)
                            .map_or_default(|row| vec![row.to_sql_row()]));
                    }
                    if sql.contains("WHERE who = ?") {
                        let who = text_param(&params, 0);
                        let after = params.get(1).and_then(|p| match p {
                            SqlParam::Integer(v) => Some(*v),
                            _ => None,
                        });
                        let mut matched: Vec<&EntryRow> = state
                            .entries
                            .iter()
                            .filter(|row| row.who == who && after.is_none_or(|ts| row.updated > ts))
                            .collect();
                        matched.sort_by(|a, b| a.at.cmp(&b.at).then_with(|| a.id.cmp(&b.id)));
                        return Ok(matched.into_iter().map(EntryRow::to_sql_row).collect());
                    }
                    let mut p_idx = 0;
                    let from = if sql.contains("day >= ?") {
                        let v = text_param(&params, p_idx);
                        p_idx += 1;
                        Some(v)
                    } else {
                        None
                    };
                    let to = if sql.contains("day <= ?") {
                        Some(text_param(&params, p_idx))
                    } else {
                        None
                    };
                    let mut matched: Vec<&EntryRow> = state
                        .entries
                        .iter()
                        .filter(|row| {
                            from.as_deref().is_none_or(|f| row.day.as_str() >= f)
                                && to.as_deref().is_none_or(|t| row.day.as_str() <= t)
                        })
                        .collect();
                    matched.sort_by(|a, b| b.at.cmp(&a.at).then_with(|| b.id.cmp(&a.id)));
                    return Ok(matched.into_iter().map(EntryRow::to_sql_row).collect());
                }
                Ok(Vec::new())
            })
        }

        fn get_setting<'a>(
            &'a self,
            _key: &'a str,
        ) -> BoxFuture<'a, Result<Option<Value>, PluginError>> {
            Box::pin(async { Ok(None) })
        }

        fn set_setting<'a>(
            &'a self,
            _key: &'a str,
            _value: Value,
        ) -> BoxFuture<'a, Result<(), PluginError>> {
            Box::pin(async { Ok(()) })
        }

        fn delete_setting<'a>(&'a self, _key: &'a str) -> BoxFuture<'a, Result<(), PluginError>> {
            Box::pin(async { Ok(()) })
        }
    }

    #[test]
    fn manifest_and_migrations_follow_microkernel_rules() {
        let plugin = NotesPlugin::new();
        let manifest = plugin.manifest();
        assert!(is_valid_plugin_id(&manifest.id));
        assert_eq!(manifest.id, NOTES_PLUGIN_ID);
        assert_eq!(plugin.route_prefix(), Some(paths::NOTES));
        assert!(manifest.default_enabled);
        assert_eq!(plugin.migrations().len(), 2);
        assert!(MIGRATION_0001.contains("plugin_notes_activity"));
        assert!(!MIGRATION_0001.contains("ON CONFLICT"));
        assert!(MIGRATION_0002.contains("plugin_notes_entries"));
        assert!(MIGRATION_0002.contains("plugin_notes_kv"));
        assert!(!MIGRATION_0002.contains("ON CONFLICT"));
        assert!(!plugin.register_routes(PluginRouter::new()).is_empty());

        let mut registrar = PluginToolRegistrar::new(manifest);
        plugin.register_tools(&mut registrar).unwrap();
        assert_eq!(registrar.into_tools().len(), 3);
    }

    #[tokio::test]
    async fn init_and_note_save_record_telemetry_and_transition_health() {
        let plugin = NotesPlugin::new();
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Degraded);

        let store = Arc::new(MockStore::default());
        let ctx = PluginContext::builder(NOTES_MANIFEST.clone())
            .with_clock(Arc::new(ManualClock::new(
                "2026-10-21T10:00:00Z".parse().unwrap(),
            )))
            .with_time_zone(TimeZone::UTC)
            .with_plugin_store(PluginStoreHandle::new(store))
            .build();
        plugin.init(&ctx).await.unwrap();
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Healthy);

        let mem = Arc::new(MemoryNoteStorage::new());
        let svc = NoteService::new(
            mem,
            Arc::new(ManualClock::new("2026-10-21T10:00:00Z".parse().unwrap())),
            TimeZone::UTC,
        );
        plugin.bind_service(svc.clone());
        svc.save("note-0001", "Quick note", None).await.unwrap();
        let telemetry = NotesTelemetryStore::new(ctx.plugin_store().unwrap().clone());
        assert_eq!(telemetry.count().await.unwrap(), 1);
    }

    #[tokio::test]
    async fn plugin_note_storage_owner_crud_and_stamp() {
        let storage =
            PluginNoteStorage::new(PluginStoreHandle::new(Arc::new(MockStore::default())));
        assert_eq!(storage.stamp().await.unwrap(), "0 @ 0");

        let t1: Timestamp = "2026-10-20T09:00:00Z".parse().unwrap();
        let t2: Timestamp = "2026-10-21T10:00:00Z".parse().unwrap();

        let saved = storage
            .save_owners(
                OwnerNoteSave {
                    uid: "note-a".to_owned(),
                    text: "First thought".to_owned(),
                    at: t1,
                    day: "2026-10-20".to_owned(),
                },
                t1,
            )
            .await
            .unwrap();
        assert_eq!(saved.who, NoteAuthor::Owner);
        assert_eq!(saved.created, t1);
        assert_eq!(
            storage.stamp().await.unwrap(),
            format!("1 @ {}", t1.as_millisecond())
        );

        // Resending identical text changes nothing (preserves updated).
        let resent = storage
            .save_owners(
                OwnerNoteSave {
                    uid: "note-a".to_owned(),
                    text: "First thought".to_owned(),
                    at: t2,
                    day: "2026-10-21".to_owned(),
                },
                t2,
            )
            .await
            .unwrap();
        assert_eq!(resent.updated, t1);

        // Editing updates text & updated while preserving original at, day, created.
        let edited = storage
            .save_owners(
                OwnerNoteSave {
                    uid: "note-a".to_owned(),
                    text: "Edited thought".to_owned(),
                    at: t2,
                    day: "2026-10-21".to_owned(),
                },
                t2,
            )
            .await
            .unwrap();
        assert_eq!(edited.text, "Edited thought");
        assert_eq!(edited.at, t1);
        assert_eq!(edited.day, "2026-10-20");
        assert_eq!(edited.created, t1);
        assert_eq!(edited.updated, t2);
        assert_eq!(storage.get("note-a").await.unwrap(), Some(edited));

        storage.delete_owners("note-a").await.unwrap();
        assert_eq!(storage.get("note-a").await.unwrap(), None);
        assert_eq!(storage.stamp().await.unwrap(), "0 @ 0");
    }

    #[tokio::test]
    async fn plugin_note_storage_assistant_diary_bounds_and_seen_round_trip() {
        let storage =
            PluginNoteStorage::new(PluginStoreHandle::new(Arc::new(MockStore::default())));
        assert_eq!(storage.get_notes_seen().await.unwrap(), None);

        let t1: Timestamp = "2026-10-20T09:00:00Z".parse().unwrap();
        let t2: Timestamp = "2026-10-21T10:00:00Z".parse().unwrap();
        let t3: Timestamp = "2026-10-21T11:30:00Z".parse().unwrap();

        storage
            .save_owners(
                OwnerNoteSave {
                    uid: "note-a".to_owned(),
                    text: "Owner note".to_owned(),
                    at: t1,
                    day: "2026-10-20".to_owned(),
                },
                t2,
            )
            .await
            .unwrap();

        // Assistant diary entry insert & replace, protected from owner delete/save.
        let diary1 = storage
            .write_assistants("2026-10-21".to_owned(), "Calm morning.".to_owned(), t2)
            .await
            .unwrap();
        assert_eq!(diary1.who, NoteAuthor::Assistant);
        assert_eq!(diary1.uid, assistant_uid("2026-10-21"));

        let diary2 = storage
            .write_assistants("2026-10-21".to_owned(), "Full day wrap.".to_owned(), t3)
            .await
            .unwrap();
        assert_eq!(diary2.text, "Full day wrap.");
        assert_eq!(diary2.created, t2);
        assert_eq!(diary2.at, t2);
        assert_eq!(diary2.updated, t3);

        let guarded = storage
            .save_owners(
                OwnerNoteSave {
                    uid: diary2.uid.clone(),
                    text: "Attempted hijack".to_owned(),
                    at: t3,
                    day: "2026-10-21".to_owned(),
                },
                t3,
            )
            .await
            .unwrap();
        assert_eq!(guarded.who, NoteAuthor::Assistant);
        assert_eq!(guarded.text, "Full day wrap.");
        storage.delete_owners(&diary2.uid).await.unwrap();
        assert!(storage.get(&diary2.uid).await.unwrap().is_some());

        // List with day bounds, newest first.
        let all = storage.list(None, None).await.unwrap();
        assert_eq!(all.len(), 2);
        assert_eq!(all[0].uid, diary2.uid);
        assert_eq!(all[1].uid, "note-a");
        let oct20 = storage
            .list(Some("2026-10-20"), Some("2026-10-20"))
            .await
            .unwrap();
        assert_eq!(oct20.len(), 1);
        assert_eq!(oct20[0].uid, "note-a");

        // owners_changed_after + seen KV round-trip + stamp reflects max updated.
        let changed = storage.owners_changed_after(Some(t1)).await.unwrap();
        assert_eq!(changed.len(), 1);
        assert_eq!(changed[0].uid, "note-a");
        assert_eq!(
            storage.owners_changed_after(Some(t2)).await.unwrap(),
            Vec::new()
        );

        let seen_iso = "2026-10-21T10:00:00.000Z".to_owned();
        storage.set_notes_seen(seen_iso.clone()).await.unwrap();
        assert_eq!(storage.get_notes_seen().await.unwrap(), Some(seen_iso));
        assert_eq!(
            storage.stamp().await.unwrap(),
            format!("2 @ {}", t3.as_millisecond())
        );
    }

    #[tokio::test]
    async fn init_auto_binds_plugin_note_storage_when_no_external_service_bound() {
        let plugin = NotesPlugin::new();
        let clock = Arc::new(ManualClock::new("2026-10-21T10:00:00Z".parse().unwrap()));
        let store = Arc::new(MockStore::default());
        let ctx = PluginContext::builder(NOTES_MANIFEST.clone())
            .with_clock(clock.clone())
            .with_time_zone(TimeZone::UTC)
            .with_plugin_store(PluginStoreHandle::new(store))
            .build();

        plugin.init(&ctx).await.unwrap();
        let svc = plugin
            .service()
            .expect("init must auto-bind NoteService over PluginNoteStorage");

        svc.save("note-auto-1", "Self-contained note", None)
            .await
            .unwrap();
        assert_eq!(svc.list(None, None).await.unwrap().len(), 1);
        assert!(svc.stamp().await.unwrap().starts_with("1 @ "));

        let fresh = svc.take_new().await.unwrap();
        assert!(fresh.contains("Self-contained note"));
        assert_eq!(svc.take_new().await.unwrap(), "");

        clock.advance(SignedDuration::from_mins(5));
        let diary = svc.write("Auto-wired diary entry.", None).await.unwrap();
        assert_eq!(diary.day, "2026-10-21");
        assert_eq!(svc.list(None, None).await.unwrap().len(), 2);
    }
}
