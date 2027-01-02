//! Recall: hybrid FTS5 + embedding search over everything the assistant has seen, owned by
//! `opensecond-plugin-memory`.

use std::collections::{HashMap, HashSet};
use std::fmt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock, PoisonError, RwLock};
use std::time::Duration;

use futures_util::future::BoxFuture;
use jiff::tz::TimeZone;
use opensecond_core::memory::facts::Fact;
use opensecond_core::memory::forget::Tombstone;
use opensecond_core::memory::recall::{
    Doc, EACH, Filter, Found, NewDoc, ReadableScope, VectorScope, Vectors, embed_query, embed_text,
    match_query, normalised, query_words, source,
};
use opensecond_core::task::TaskId;
use opensecond_core::transcripts::{Role, may_say, place, said};
use opensecond_core::{Clock, MessageId, RoomId, SpaceId};
pub use opensecond_memory::pipeline::RerankedText;
use opensecond_memory::pipeline::{
    HttpReranker, RerankConfig, classify_query_intent, decompose_query,
    extract_bridge_entities_from_passage, extract_focused_passage,
};
use opensecond_plugin_sdk::{EpisodeHit, EpisodeQuery, EpisodeSearch, RecallIndexStats};
use serde_json::{Value, json};
use tokio::io::{AsyncReadExt as _, AsyncSeekExt as _};
use tokio_util::sync::CancellationToken;

use crate::fact_service::{FactError, FactService};
use crate::host::{MemoryStorageError, RecallIndexBatch, RecallStorage, RecallTranscriptOffset};
use crate::profile::chat_message_id;
use crate::recall::{
    admit_docs, build_chat_doc, build_fact_doc, build_note_doc, build_task_doc,
    build_task_line_doc, build_voice_doc, classify_forget_words, filter_saying_docs,
    rank_and_dedup,
};
use crate::service::MemoryService;

/// How often the index is brought up to date.
pub const RECALL_EVERY: Duration = Duration::from_secs(60);

const CHAT_MARK: &str = "chat";
const TASKS_MARK: &str = "issues";
const LINES_MARK: &str = "events";
const VOICE_MARK: &str = "voice";
/// Which model made the vectors, and their length (`<model> <dimension>`).
pub const EMBED_MARK: &str = "embed_model";

const SUBAGENTS: &str = "subagents";
const NEAR_CANDIDATES: usize = 200;
const SNAPSHOT_EVERY: usize = 64;
const CHAT_BATCH: u64 = 500;
/// A transcript is read in slices this big.
pub const SLICE_BYTES: usize = 8 << 20;
/// At most this much of one transcript is read per pass.
pub const MAX_PER_PASS: u64 = 64 << 20;
const EMBED_BATCH: u64 = 32;
const ANSWER_LIMIT: usize = 64 << 20;
const WORD_CANDIDATES: u64 = 200;
const RERANK_SEARCH_TIMEOUT: Duration = Duration::from_secs(5);
const MAX_BRIDGE_ENTITIES: usize = 2;
const BRIDGE_WINDOW_CHARS: usize = 320;
const FOCUSED_SEARCH_THRESHOLD: usize = 2_400;
const FOCUSED_EPISODE_THRESHOLD: usize = 1_600;

/// Optional Stage-2 neural cross-encoder reranker (backed by `opensecond-memory`'s
/// [`HttpReranker`]) applied after Stage-1 hybrid FTS5 + embedding retrieval.
pub trait RecallReranker: fmt::Debug + Send + Sync {
    /// Reranks `(title, body, stage1_score)` candidates for `query`, returning
    /// `(ranked_candidates, abstained_by_cross_encoder)`.
    fn rerank<'a>(
        &'a self,
        query: &'a str,
        candidates: &'a [(String, String, f64)],
    ) -> BoxFuture<'a, Result<(Vec<RerankedText>, bool), String>>;

    /// Human-readable reranker identifier for diagnostics.
    fn name(&self) -> String {
        "none".to_owned()
    }
}

/// Disabled reranker: recall uses Stage-1 FTS5 + embeddings only.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoReranker;

impl RecallReranker for NoReranker {
    fn rerank<'a>(
        &'a self,
        _query: &'a str,
        _candidates: &'a [(String, String, f64)],
    ) -> BoxFuture<'a, Result<(Vec<RerankedText>, bool), String>> {
        Box::pin(async { Err("no reranker configured".to_owned()) })
    }
}

/// OpenAI/Jina-compatible HTTP `/v1/rerank` cross-encoder reranker powered directly by
/// [`opensecond_memory::pipeline::HttpReranker`] (512-token long-query budgeting, focused passage
/// extraction, calibrated logit sigmoid, and confidence-adaptive Stage-1/Stage-2 fusion).
#[derive(Clone, Debug)]
pub struct HttpRecallReranker {
    inner: HttpReranker,
    label: String,
}

impl HttpRecallReranker {
    /// Constructs a new [`HttpRecallReranker`] targeting `url` (`POST <url>/v1/rerank`).
    ///
    /// # Errors
    ///
    /// Returns an error string if the underlying HTTP client fails to initialize.
    pub fn new(url: &str, model: Option<String>) -> Result<Self, String> {
        let label = model.clone().unwrap_or_else(|| url.to_owned());
        let mut cfg = RerankConfig::new(url, model);
        cfg.max_candidates = 64;
        let inner = HttpReranker::new(cfg).map_err(|err| err.to_string())?;
        Ok(Self { inner, label })
    }
}

impl RecallReranker for HttpRecallReranker {
    fn name(&self) -> String {
        self.label.clone()
    }

    fn rerank<'a>(
        &'a self,
        query: &'a str,
        candidates: &'a [(String, String, f64)],
    ) -> BoxFuture<'a, Result<(Vec<RerankedText>, bool), String>> {
        Box::pin(async move {
            self.inner
                .rerank_scored_texts(query, candidates)
                .await
                .map_err(|err| err.to_string())
        })
    }
}

/// An outside embedding model: a vector for each text, in order.
pub trait Embedder: fmt::Debug + Send + Sync {
    /// The texts' vectors, in order (not yet normalised).
    fn embed<'a>(&'a self, texts: &'a [String])
    -> BoxFuture<'a, Result<Vec<Vec<f32>>, EmbedError>>;

    /// Which model it is, as kept with the vectors it made ([`EMBED_MARK`]).
    fn name(&self) -> String {
        "unnamed".to_owned()
    }
}

/// Why the model gave no vectors.
#[derive(Debug, thiserror::Error)]
#[non_exhaustive]
pub enum EmbedError {
    /// No model is configured.
    #[error("no embedding model is configured")]
    NotConfigured,
    /// The model could not be reached.
    #[error("the embedding model could not be reached")]
    Unreachable(#[source] Box<dyn std::error::Error + Send + Sync>),
    /// The model's answer was not vectors for the texts.
    #[error("the embedding model answered something else: {0}")]
    Answer(String),
}

/// No model: recall searches by words alone.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoEmbedder;

impl Embedder for NoEmbedder {
    fn embed<'a>(
        &'a self,
        _texts: &'a [String],
    ) -> BoxFuture<'a, Result<Vec<Vec<f32>>, EmbedError>> {
        Box::pin(async { Err(EmbedError::NotConfigured) })
    }
}

/// A model behind an OpenAI-style embeddings endpoint (`POST <url>/v1/embeddings`).
pub struct HttpEmbedder {
    client: reqwest::Client,
    url: String,
    model: Option<String>,
}

impl fmt::Debug for HttpEmbedder {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("HttpEmbedder")
            .field("url", &self.url)
            .field("model", &self.model)
            .finish_non_exhaustive()
    }
}

impl HttpEmbedder {
    /// Creates an embedder calling `url` for optional `model`.
    #[must_use]
    pub fn new(client: reqwest::Client, url: &str, model: Option<String>) -> Self {
        Self {
            client,
            url: url.trim_end_matches('/').to_owned(),
            model,
        }
    }
}

async fn read_bounded(
    mut response: reqwest::Response,
    limit: usize,
) -> Result<(Vec<u8>, bool), reqwest::Error> {
    let mut bytes = Vec::new();
    let mut cut = false;
    while let Some(chunk) = response.chunk().await? {
        let room = limit - bytes.len();
        if chunk.len() > room {
            bytes.extend_from_slice(&chunk[..room]);
            cut = true;
            break;
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok((bytes, cut))
}

impl Embedder for HttpEmbedder {
    fn name(&self) -> String {
        self.model.clone().unwrap_or_else(|| self.url.clone())
    }

    fn embed<'a>(
        &'a self,
        texts: &'a [String],
    ) -> BoxFuture<'a, Result<Vec<Vec<f32>>, EmbedError>> {
        Box::pin(async move {
            let mut body = json!({ "input": texts });
            if let Some(model) = &self.model {
                body["model"] = Value::from(model.as_str());
            }
            let response = self
                .client
                .post(format!("{}/v1/embeddings", self.url))
                .header(reqwest::header::CONTENT_TYPE, "application/json")
                .body(body.to_string())
                .timeout(Duration::from_secs(120))
                .send()
                .await
                .map_err(|error| EmbedError::Unreachable(Box::new(error)))?;
            let status = response.status();
            let (bytes, cut) = read_bounded(response, ANSWER_LIMIT)
                .await
                .map_err(|error| EmbedError::Unreachable(Box::new(error)))?;
            if !status.is_success() {
                return Err(EmbedError::Answer(status.to_string()));
            }
            if cut {
                return Err(EmbedError::Answer("an answer over 64 MiB".to_owned()));
            }
            let answer: Value = serde_json::from_slice(&bytes)
                .map_err(|error| EmbedError::Answer(error.to_string()))?;
            vectors_of(&answer, texts.len())
        })
    }
}

fn vectors_of(answer: &Value, count: usize) -> Result<Vec<Vec<f32>>, EmbedError> {
    let data = answer
        .get("data")
        .and_then(Value::as_array)
        .ok_or_else(|| EmbedError::Answer("no data".to_owned()))?;
    let vectors: Vec<Vec<f32>> = data
        .iter()
        .map(|item| {
            item.get("embedding")
                .and_then(Value::as_array)
                .map_or_default(|parts| {
                    parts
                        .iter()
                        .map(|part| {
                            #[expect(
                                clippy::cast_possible_truncation,
                                reason = "embeddings are f32s sent as JSON numbers"
                            )]
                            let part = part.as_f64().unwrap_or(0.0) as f32;
                            part
                        })
                        .collect()
                })
        })
        .collect();
    if vectors.len() == count {
        Ok(vectors)
    } else {
        Err(EmbedError::Answer(format!(
            "{} vectors for {count} texts",
            vectors.len()
        )))
    }
}

/// Why recall could not index or search.
#[derive(Debug, thiserror::Error)]
#[non_exhaustive]
pub enum RecallError {
    /// Storage failed.
    #[error(transparent)]
    Storage(#[from] MemoryStorageError),
    /// The facts could not be read.
    #[error(transparent)]
    Facts(#[from] FactError),
    /// A transcript could not be read.
    #[error("a transcript could not be read")]
    Transcript(#[source] std::io::Error),
}

/// Dependencies required to construct [`RecallService`].
#[derive(Clone, Debug)]
pub struct RecallParts {
    /// Recall persistence backend.
    pub storage: Arc<dyn RecallStorage>,
    /// The facts service.
    pub facts: FactService,
    /// The embedding model.
    pub embedder: Arc<dyn Embedder>,
    /// Optional folder of agent `.jsonl` transcripts.
    pub transcripts: Option<PathBuf>,
    /// Time zone used when formatting note times.
    pub zone: TimeZone,
}

/// Indexes and searches everything said.
#[derive(Clone, Debug)]
pub struct RecallService {
    inner: Arc<Inner>,
}

#[derive(Debug)]
struct Inner {
    parts: RecallParts,
    syncing: tokio::sync::Mutex<()>,
    vectors: RwLock<Option<Arc<Vectors>>>,
    changed: AtomicBool,
    tombstones: Mutex<Arc<Vec<Tombstone>>>,
    model_checked: AtomicBool,
    indexed_stamp: Mutex<Option<String>>,
    memory: OnceLock<MemoryService>,
    clock: OnceLock<Arc<dyn Clock>>,
    reranker: OnceLock<Arc<dyn RecallReranker>>,
}

impl RecallService {
    /// Creates a [`RecallService`] over `parts`.
    #[must_use]
    pub fn new(parts: RecallParts) -> Self {
        Self {
            inner: Arc::new(Inner {
                parts,
                syncing: tokio::sync::Mutex::new(()),
                vectors: RwLock::new(None),
                changed: AtomicBool::new(true),
                tombstones: Mutex::new(Arc::new(Vec::new())),
                model_checked: AtomicBool::new(false),
                indexed_stamp: Mutex::new(None),
                memory: OnceLock::new(),
                clock: OnceLock::new(),
                reranker: OnceLock::new(),
            }),
        }
    }

    /// Sees how recent a piece is from `clock`.
    #[must_use]
    pub fn with_clock(self, clock: Arc<dyn Clock>) -> Self {
        drop(self.inner.clock.set(clock));
        self
    }

    /// Attaches an optional Stage-2 neural cross-encoder [`RecallReranker`] (powered by
    /// `opensecond-memory`) to boost semantic ranking, 2-hop recall, and calibrated abstention.
    #[must_use]
    pub fn with_reranker(self, reranker: Arc<dyn RecallReranker>) -> Self {
        drop(self.inner.reranker.set(reranker));
        self
    }

    /// Returns the active reranker name, if a Stage-2 cross-encoder reranker is configured.
    #[must_use]
    pub fn reranker_name(&self) -> Option<String> {
        self.inner.reranker.get().map(|r| r.name())
    }

    /// Attaches [`MemoryService`] so searches update plugin telemetry.
    pub(crate) fn with_memory_service(self, memory: MemoryService) -> Self {
        drop(self.inner.memory.set(memory));
        self
    }

    fn now(&self) -> jiff::Timestamp {
        self.inner
            .clock
            .get()
            .map_or_else(jiff::Timestamp::now, |clock| clock.now())
    }

    fn store(&self) -> &dyn RecallStorage {
        self.inner.parts.storage.as_ref()
    }

    async fn rooms_of<'a>(
        &self,
        docs: impl IntoIterator<Item = &'a Doc>,
    ) -> Result<HashMap<i64, (RoomId, String)>, RecallError> {
        let chat: Vec<(i64, MessageId)> = docs
            .into_iter()
            .filter(|doc| doc.source == source::CHAT)
            .filter_map(|doc| {
                chat_message_id(&doc.reference).map(|id| (doc.id, MessageId::new(id)))
            })
            .collect();
        if chat.is_empty() {
            return Ok(HashMap::new());
        }
        let messages: Vec<MessageId> = chat.iter().map(|(_, message)| *message).collect();
        let rooms = self.store().rooms_of(&messages).await?;
        Ok(chat
            .into_iter()
            .filter_map(|(doc, message)| rooms.get(&message).cloned().map(|room| (doc, room)))
            .collect())
    }

    #[expect(
        clippy::too_many_lines,
        reason = "filters room, Space partition, and sensitive facts in one pass"
    )]
    async fn in_room(&self, docs: Vec<Doc>, filter: &Filter) -> Result<Vec<Doc>, RecallError> {
        if filter.room.is_none()
            && filter.space.is_none()
            && !filter.exclude_sensitive_facts
            && filter.after_chat_message_id.is_none()
            && filter.allowed_fact_category.is_none()
        {
            return Ok(docs);
        }
        let needs_rooms = filter.room.is_some()
            || (filter.space.is_some() && docs.iter().any(|doc| doc.source == source::CHAT));
        let rooms = if needs_rooms {
            self.rooms_of(&docs).await?
        } else {
            HashMap::new()
        };

        let Some(target_space) = filter.space else {
            let safe_facts: Option<HashSet<String>> = if filter.exclude_sensitive_facts
                && docs.iter().any(|d| d.source == source::FACT)
            {
                Some(
                    self.inner
                        .parts
                        .facts
                        .facts(None)
                        .await?
                        .into_iter()
                        .filter(opensecond_core::memory::external::is_external_readable_fact)
                        .map(|f| f.id)
                        .collect(),
                )
            } else {
                None
            };
            return Ok(docs
                .into_iter()
                .filter(|doc| {
                    filter.keeps_in(doc, rooms.get(&doc.id).map(|(room, _)| *room))
                        && (doc.source != source::FACT
                            || safe_facts.as_ref().is_none_or(|set| {
                                set.contains(opensecond_core::memory::recall::base_reference(
                                    &doc.reference,
                                ))
                            }))
                })
                .collect());
        };

        let room_spaces = if docs.iter().any(|d| d.source == source::CHAT) {
            self.store().room_spaces().await.unwrap_or_default()
        } else {
            HashMap::new()
        };

        let visible_facts: Option<HashSet<String>> =
            if docs.iter().any(|d| d.source == source::FACT) {
                Some(
                    self.inner
                        .parts
                        .facts
                        .facts_in_space(None, Some(target_space))
                        .await?
                        .into_iter()
                        .filter(|f| {
                            !filter.exclude_sensitive_facts
                                || opensecond_core::memory::external::is_external_readable_fact(f)
                        })
                        .map(|f| f.id)
                        .collect(),
                )
            } else {
                None
            };

        let mut out = Vec::with_capacity(docs.len());
        for doc in docs {
            if !filter.keeps_in(&doc, rooms.get(&doc.id).map(|(room, _)| *room)) {
                continue;
            }
            let space_ok = match doc.source.as_str() {
                source::FACT => visible_facts.as_ref().is_some_and(|set| {
                    set.contains(opensecond_core::memory::recall::base_reference(
                        &doc.reference,
                    ))
                }),
                source::CHAT => {
                    let hit_space = rooms.get(&doc.id).map_or(SpaceId::PERSONAL, |(r, _)| {
                        room_spaces.get(r).copied().unwrap_or(SpaceId::PERSONAL)
                    });
                    hit_space == target_space
                }
                source::TASK => {
                    let task_id = doc
                        .reference
                        .split('@')
                        .next()
                        .and_then(|k| k.split_once('-'))
                        .and_then(|(_, n)| n.parse::<i64>().ok())
                        .filter(|&id| id > 0)
                        .map(TaskId::new);
                    let hit_space = match task_id {
                        Some(id) => self
                            .store()
                            .task_space(id)
                            .await
                            .ok()
                            .flatten()
                            .unwrap_or(SpaceId::PERSONAL),
                        None => SpaceId::PERSONAL,
                    };
                    hit_space == target_space
                }
                _ => target_space == SpaceId::PERSONAL,
            };
            if space_ok {
                out.push(doc);
            }
        }
        Ok(out)
    }

    /// Captures live recall index statistics for `MemoryPlugin::summary`.
    ///
    /// # Errors
    ///
    /// [`RecallError::Storage`].
    pub async fn stats(&self) -> Result<RecallIndexStats, RecallError> {
        let indexed_docs = self.store().count().await?;
        let embedded_docs = match self.snapshot() {
            Some(vectors) => vectors.len(),
            None => self.store().vector_ids().await?.len(),
        };
        let embed_model = self.store().mark(EMBED_MARK).await?;
        let has_embedder = self.inner.parts.embedder.name() != "unnamed";
        Ok(RecallIndexStats {
            indexed_docs,
            embedded_docs,
            has_embedder,
            embed_model,
        })
    }

    /// Indexes the chat, tasks, voice notes, quick notes, and facts up to now.
    ///
    /// # Errors
    ///
    /// [`RecallError`].
    pub async fn sync(&self) -> Result<(), RecallError> {
        let _one = self.inner.syncing.lock().await;
        self.read_tombstones().await?;
        self.sync_chat().await?;
        self.sync_tasks().await?;
        self.sync_task_lines().await?;
        self.sync_voice().await?;
        let parts = &self.inner.parts;
        let stamp = format!(
            "{} | {}",
            parts.facts.stamp().await?,
            self.store().notes_stamp().await?
        );
        if self
            .inner
            .indexed_stamp
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .as_deref()
            == Some(stamp.as_str())
        {
            return Ok(());
        }
        let notes = self.store().list_notes().await?;
        let mut docs = Vec::with_capacity(notes.len());
        let mut kept = HashSet::new();
        for note in notes {
            let reference = format!("note:{}", note.uid);
            kept.insert(reference);
            docs.push(build_note_doc(
                &note.uid,
                note.who,
                &note.day,
                note.at,
                note.text,
                &parts.zone,
            ));
        }
        let mut docs = self.admit(docs);
        let facts = parts.facts.facts(None).await?;
        let mut fact_ids = HashSet::new();
        for fact in facts {
            fact_ids.insert(fact.id.clone());
            docs.push(build_fact_doc(fact));
        }
        let batch = RecallIndexBatch {
            docs,
            only: vec![
                (source::NOTE.to_owned(), kept),
                (source::FACT.to_owned(), fact_ids),
            ],
            marks: Vec::new(),
        };
        if self.store().index(&batch).await? {
            self.inner.changed.store(true, Ordering::Release);
        }
        *self
            .inner
            .indexed_stamp
            .lock()
            .unwrap_or_else(PoisonError::into_inner) = Some(stamp);
        Ok(())
    }

    async fn instant_mark(&self, key: &str) -> Result<Option<jiff::Timestamp>, RecallError> {
        Ok(self
            .store()
            .mark(key)
            .await?
            .and_then(|mark| mark.parse::<jiff::Timestamp>().ok()))
    }

    async fn read_tombstones(&self) -> Result<(), RecallError> {
        let read = self.inner.parts.facts.tombstones().await?;
        *self
            .inner
            .tombstones
            .lock()
            .unwrap_or_else(PoisonError::into_inner) = Arc::new(read);
        Ok(())
    }

    fn admit(&self, docs: Vec<NewDoc>) -> Vec<NewDoc> {
        let tombstones = Arc::clone(
            &self
                .inner
                .tombstones
                .lock()
                .unwrap_or_else(PoisonError::into_inner),
        );
        admit_docs(docs, &tombstones)
    }

    async fn put(&self, docs: Vec<NewDoc>, key: &str, mark: String) -> Result<(), RecallError> {
        let batch = RecallIndexBatch {
            docs: self.admit(docs),
            only: Vec::new(),
            marks: vec![(key.to_owned(), mark)],
        };
        if self.store().index(&batch).await? {
            self.inner.changed.store(true, Ordering::Release);
        }
        Ok(())
    }

    async fn sync_tasks(&self) -> Result<(), RecallError> {
        loop {
            let after = self.instant_mark(TASKS_MARK).await?;
            let tasks = self.store().tasks_changed_after(after, CHAT_BATCH).await?;
            let Some(last) = tasks.last().map(|task| task.updated) else {
                return Ok(());
            };
            let docs = tasks
                .into_iter()
                .map(|task| {
                    build_task_doc(
                        &task.key,
                        &task.title,
                        &task.status,
                        task.body,
                        task.updated,
                    )
                })
                .collect();
            self.put(docs, TASKS_MARK, opensecond_core::memory::iso(last))
                .await?;
        }
    }

    async fn sync_task_lines(&self) -> Result<(), RecallError> {
        loop {
            let after = self
                .store()
                .mark(LINES_MARK)
                .await?
                .and_then(|mark| mark.parse::<i64>().ok())
                .unwrap_or(0);
            let lines = self.store().task_lines_after(after, CHAT_BATCH).await?;
            let Some(last) = lines.last().map(|line| line.id) else {
                return Ok(());
            };
            let docs = lines
                .into_iter()
                .filter(|line| {
                    let trimmed = line.text.trim();
                    !trimmed.is_empty() && !opensecond_core::task::session::is_bookkeeping(trimmed)
                })
                .map(|line| {
                    build_task_line_doc(
                        &line.task_key,
                        &line.title,
                        line.id,
                        &line.who,
                        line.at,
                        line.text,
                    )
                })
                .collect();
            self.put(docs, LINES_MARK, last.to_string()).await?;
        }
    }

    async fn sync_voice(&self) -> Result<(), RecallError> {
        loop {
            let after = self.instant_mark(VOICE_MARK).await?;
            let notes = self.store().voice_done_after(after, CHAT_BATCH).await?;
            let Some(last) = notes.last().and_then(|note| note.done_at) else {
                return Ok(());
            };
            let docs = notes.into_iter().map(build_voice_doc).collect();
            self.put(docs, VOICE_MARK, opensecond_core::memory::iso(last))
                .await?;
        }
    }

    async fn sync_chat(&self) -> Result<(), RecallError> {
        loop {
            let after = self
                .store()
                .mark(CHAT_MARK)
                .await?
                .and_then(|mark| mark.parse::<i64>().ok())
                .map(MessageId::new);
            let said = self.store().said_after(after, CHAT_BATCH).await?;
            let Some(last) = said.last().map(|message| message.id) else {
                return Ok(());
            };
            let docs = said
                .into_iter()
                .map(|message| {
                    build_chat_doc(
                        message.id.get(),
                        message.mine,
                        message.is_guest,
                        message.room,
                        &message.room_name,
                        message.at,
                        message.text,
                    )
                })
                .collect();
            let batch = RecallIndexBatch {
                docs: self.admit(docs),
                only: Vec::new(),
                marks: vec![(CHAT_MARK.to_owned(), last.get().to_string())],
            };
            if self.store().index(&batch).await? {
                self.inner.changed.store(true, Ordering::Release);
            }
        }
    }

    /// Reads every transcript that grew since it was last read.
    ///
    /// # Errors
    ///
    /// [`RecallError::Storage`].
    pub async fn read_transcripts(&self) -> Result<(), RecallError> {
        let Some(root) = self.inner.parts.transcripts.clone() else {
            return Ok(());
        };
        let files = tokio::task::spawn_blocking(move || {
            let mut files = Vec::new();
            walk(&root, &root, &mut files);
            files
        })
        .await
        .unwrap_or_default();
        let read = self.store().transcript_offsets().await?;
        self.read_tombstones().await?;
        for (path, folder, size) in files {
            let key = path.to_string_lossy().into_owned();
            // Never index cross-Space Guest sandbox transcripts into host/home-Space recall.
            if path
                .components()
                .any(|c| c.as_os_str() == "guest_sandboxes")
                || key.contains("guest_sandboxes")
            {
                continue;
            }
            if read.get(&key).is_some_and(|known| known.offset == size) {
                continue;
            }
            let _one = self.inner.syncing.lock().await;
            if let Err(error) = self.read_transcript(&path, &key, &folder, size).await {
                self.inner.changed.store(true, Ordering::Release);
                tracing::warn!(path = %key, error = %error, "recall: a transcript was not read");
            }
        }
        Ok(())
    }

    async fn read_transcript(
        &self,
        path: &Path,
        key: &str,
        folder: &str,
        size: u64,
    ) -> Result<(), RecallError> {
        let store = self.store();
        let mut at = store.transcript_offset(key).await?.unwrap_or_default();
        if size < at.offset {
            store.forget_transcript(key).await?;
            at = RecallTranscriptOffset::default();
        }
        if size == at.offset {
            return Ok(());
        }
        let mut file = tokio::fs::File::open(path)
            .await
            .map_err(RecallError::Transcript)?;
        let mut slice = vec![0_u8; SLICE_BYTES];
        let mut budget = MAX_PER_PASS;
        let place_name = place(folder);
        while at.offset < size && budget > 0 {
            let n = read_at(&mut file, &mut slice, at.offset, size).await?;
            if n == 0 {
                break;
            }
            budget = budget.saturating_sub(n as u64);
            let Some(end) = slice[..n].iter().rposition(|byte| *byte == b'\n') else {
                if n < slice.len() {
                    break;
                }
                let Some(after) =
                    line_end(&mut file, &mut slice, at.offset + n as u64, size).await?
                else {
                    break;
                };
                budget = budget.saturating_sub(after - at.offset - n as u64);
                at = RecallTranscriptOffset {
                    offset: after,
                    line: at.line + 1,
                };
                store.read_transcript(key, at, &[]).await?;
                continue;
            };
            let mut docs = Vec::new();
            let mut line = at.line;
            for raw in slice[..end].split(|byte| *byte == b'\n') {
                line += 1;
                if !may_say(raw) {
                    continue;
                }
                let Ok(value) = serde_json::from_slice::<Value>(raw) else {
                    continue;
                };
                let Some((role, text)) = said(&value) else {
                    continue;
                };
                let reference = format!("{key}:{line}");
                docs.push(NewDoc {
                    source: if role == Role::Summary {
                        source::SUMMARY
                    } else {
                        source::SESSION
                    }
                    .to_owned(),
                    at: value
                        .get("timestamp")
                        .and_then(Value::as_str)
                        .and_then(|at| at.parse().ok()),
                    title: format!("{} · {place_name}", role.as_str()),
                    place: reference.clone(),
                    reference,
                    text,
                });
            }
            at = RecallTranscriptOffset {
                offset: at.offset + end as u64 + 1,
                line,
            };
            let docs = self.admit(docs);
            if store.read_transcript(key, at, &docs).await? {
                self.inner.changed.store(true, Ordering::Release);
            }
        }
        Ok(())
    }

    /// Embeds the pieces with no vector yet.
    ///
    /// # Errors
    ///
    /// [`RecallError::Storage`].
    pub async fn embed_new(&self) -> Result<bool, RecallError> {
        self.load_vectors().await?;
        if !self.inner.model_checked.load(Ordering::Acquire) {
            let probe = vec![embed_query("recall")];
            let Ok(vectors) = self.inner.parts.embedder.embed(&probe).await else {
                return Ok(false);
            };
            if let Some(vector) = vectors.first().filter(|vector| !vector.is_empty()) {
                self.model_changed(vector.len()).await?;
                self.inner.model_checked.store(true, Ordering::Release);
            }
        }
        let mut fresh: Vec<(i64, VectorScope, Vec<f32>)> = Vec::new();
        let mut batches = 0;
        let done = loop {
            let batch = self.store().unembedded(EMBED_BATCH).await?;
            if batch.is_empty() {
                break true;
            }
            let scopes = self.resolve_vector_scopes(&batch).await;
            let texts: Vec<String> = batch
                .iter()
                .map(|doc| embed_text(&doc.title, &doc.text))
                .collect();
            let Ok(vectors) = self.inner.parts.embedder.embed(&texts).await else {
                break false;
            };
            let vectors: Vec<(i64, VectorScope, Vec<f32>)> = batch
                .iter()
                .zip(scopes)
                .zip(vectors)
                .map(|((doc, scope), vector)| (doc.id, scope, normalised(vector)))
                .filter(|(_, _, vector)| !vector.is_empty())
                .collect();
            self.store().store_vectors(&vectors).await?;
            fresh.extend(vectors);
            batches += 1;
            if batches % SNAPSHOT_EVERY == 0 {
                self.add_vectors(&std::mem::take(&mut fresh));
            }
        };
        self.add_vectors(&fresh);
        Ok(done)
    }

    async fn resolve_vector_scopes(&self, docs: &[Doc]) -> Vec<VectorScope> {
        let rooms = self.rooms_of(docs).await.unwrap_or_default();
        let room_spaces = if docs.iter().any(|d| d.source == source::CHAT) {
            self.store().room_spaces().await.unwrap_or_default()
        } else {
            HashMap::new()
        };
        let fact_spaces: HashMap<String, Option<SpaceId>> =
            if docs.iter().any(|d| d.source == source::FACT) {
                self.inner
                    .parts
                    .facts
                    .facts(None)
                    .await
                    .unwrap_or_default()
                    .into_iter()
                    .map(|f| {
                        let space = if f.shared {
                            None
                        } else {
                            Some(f.space_id.map_or(SpaceId::PERSONAL, SpaceId::new))
                        };
                        (f.id, space)
                    })
                    .collect()
            } else {
                HashMap::new()
            };
        let mut out = Vec::with_capacity(docs.len());
        for doc in docs {
            let scope = match doc.source.as_str() {
                source::CHAT => {
                    let room = rooms.get(&doc.id).map(|(r, _)| *r);
                    let space = room
                        .and_then(|r| room_spaces.get(&r).copied())
                        .unwrap_or(SpaceId::PERSONAL);
                    VectorScope {
                        space: Some(space),
                        room,
                    }
                }
                source::TASK => {
                    let task_id = doc
                        .reference
                        .split('@')
                        .next()
                        .and_then(|k| k.split_once('-'))
                        .and_then(|(_, n)| n.parse::<i64>().ok())
                        .filter(|&id| id > 0)
                        .map(TaskId::new);
                    let space = match task_id {
                        Some(id) => self
                            .store()
                            .task_space(id)
                            .await
                            .ok()
                            .flatten()
                            .unwrap_or(SpaceId::PERSONAL),
                        None => SpaceId::PERSONAL,
                    };
                    VectorScope {
                        space: Some(space),
                        room: None,
                    }
                }
                source::FACT => {
                    let base = opensecond_core::memory::recall::base_reference(&doc.reference);
                    VectorScope {
                        space: fact_spaces
                            .get(base)
                            .copied()
                            .unwrap_or(Some(SpaceId::PERSONAL)),
                        room: None,
                    }
                }
                _ => VectorScope {
                    space: Some(SpaceId::PERSONAL),
                    room: None,
                },
            };
            out.push(scope);
        }
        out
    }

    async fn model_changed(&self, dimension: usize) -> Result<bool, RecallError> {
        let now = format!("{} {dimension}", self.inner.parts.embedder.name());
        let kept = self.store().mark(EMBED_MARK).await?;
        if kept.as_deref() == Some(now.as_str()) {
            return Ok(false);
        }
        let held = self.snapshot().map_or(0, |vectors| vectors.dimension());
        let changed = kept.is_some() || (held != 0 && held != dimension);
        if changed {
            tracing::info!(was = ?kept, now = %now, "recall: the embedding model changed; every piece is embedded again");
            self.store().drop_vectors().await?;
            *self
                .inner
                .vectors
                .write()
                .unwrap_or_else(PoisonError::into_inner) = Some(Arc::new(Vectors::default()));
        }
        self.store().set_mark(EMBED_MARK, &now).await?;
        Ok(changed)
    }

    fn snapshot(&self) -> Option<Arc<Vectors>> {
        self.inner
            .vectors
            .read()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }

    fn add_vectors(&self, added: &[(i64, VectorScope, Vec<f32>)]) {
        if added.is_empty() {
            return;
        }
        let mut held = self
            .inner
            .vectors
            .write()
            .unwrap_or_else(PoisonError::into_inner);
        if let Some(vectors) = held.as_ref() {
            *held = Some(Arc::new(vectors.with_scoped(added)));
        }
    }

    async fn load_vectors(&self) -> Result<(), RecallError> {
        if self.snapshot().is_none() {
            let vectors = self.store().load_vectors_block().await?;
            *self
                .inner
                .vectors
                .write()
                .unwrap_or_else(PoisonError::into_inner) = Some(Arc::new(vectors));
        }
        Ok(())
    }

    async fn prune_vectors(&self) -> Result<(), RecallError> {
        let Some(vectors) = self.snapshot() else {
            return Ok(());
        };
        let live = self.store().vector_ids().await?;
        let pruned =
            tokio::task::spawn_blocking(move || vectors.retaining(|id| live.contains(&id)))
                .await
                .unwrap_or_default();
        *self
            .inner
            .vectors
            .write()
            .unwrap_or_else(PoisonError::into_inner) = Some(Arc::new(pruned));
        Ok(())
    }

    /// One indexing pass.
    ///
    /// # Errors
    ///
    /// [`RecallError`].
    pub async fn index(&self) -> Result<(), RecallError> {
        let done = async {
            self.sync().await?;
            self.read_transcripts().await?;
            if self.inner.changed.swap(false, Ordering::AcqRel) {
                self.prune_vectors().await?;
                if !self.embed_new().await? {
                    self.inner.changed.store(true, Ordering::Release);
                }
            }
            Ok(())
        }
        .await;
        if done.is_err() {
            self.inner.changed.store(true, Ordering::Release);
        }
        done
    }

    /// Indexes every `every` until `stop`.
    pub async fn keep_indexing(self, every: Duration, stop: CancellationToken) {
        let mut ticks =
            tokio::time::interval_at(tokio::time::Instant::now() + Duration::from_secs(5), every);
        ticks.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            tokio::select! {
                () = stop.cancelled() => return,
                _ = ticks.tick() => {
                    if let Err(error) = self.index().await {
                        tracing::warn!(error = %error, "recall: the index was not brought up to date");
                    }
                }
            }
        }
    }

    /// Hybrid search for `query`, strictly enforcing the mandatory non-optional `scope`
    /// BEFORE FTS5 `LIMIT` and BEFORE vector top-k scoring/ranking.
    ///
    /// Powered by `opensecond-memory` pipeline stages: bilingual intent classification,
    /// aggregation multi-query fan-out, Space-isolated 2-hop bridge-entity expansion,
    /// optional Stage-2 cross-encoder reranking (`HttpRecallReranker`), and focused passage
    /// centering for long documents.
    ///
    /// # Errors
    ///
    /// [`RecallError::Storage`].
    #[expect(
        clippy::too_many_lines,
        reason = "orchestrates scoped Stage-1 FTS/vector/fan-out/2-hop expansion and optional Stage-2 cross-encoder reranking"
    )]
    pub async fn search(
        &self,
        query: &str,
        limit: usize,
        filter: &Filter,
        scope: &ReadableScope,
    ) -> Result<Found, RecallError> {
        let Some(effective) = scope.apply_to_filter(filter) else {
            return Ok(Found::default());
        };
        if let Err(error) = self.sync().await {
            tracing::warn!(error = %error, "recall: searching the index as it is");
        }
        let intent = classify_query_intent(query);
        let reranker = self.inner.reranker.get();
        let rerank_cap = if intent.preference_or_persona { 64 } else { 36 };
        let list_cap = if reranker.is_some() {
            EACH.max(rerank_cap)
        } else {
            EACH
        };
        let stage1_limit = if reranker.is_some() {
            limit.max(rerank_cap)
        } else {
            limit
        };

        let mut lists = Vec::new();
        let mut fts_ids: HashSet<i64> = HashSet::new();
        let words = query_words(query);
        if !words.is_empty() {
            let found = self
                .store()
                .search_words(&match_query(&words), WORD_CANDIDATES, scope)
                .await?;
            let kept = found
                .into_iter()
                .filter(|doc| effective.keeps(doc))
                .collect();
            let word_ids: Vec<i64> = self
                .in_room(kept, &effective)
                .await?
                .iter()
                .take(list_cap)
                .map(|doc| doc.id)
                .collect();
            fts_ids.extend(word_ids.iter().copied());
            lists.push(word_ids);
        }

        let asked = vec![embed_query(query)];
        let query_vector = self
            .inner
            .parts
            .embedder
            .embed(&asked)
            .await
            .ok()
            .and_then(|vectors| vectors.into_iter().next())
            .map(normalised);
        if query_vector.is_some() {
            self.load_vectors().await?;
        }
        let vectors = self.snapshot().unwrap_or_default();
        let meaning = query_vector
            .as_ref()
            .is_some_and(|query| vectors.is_empty() || query.len() == vectors.dimension());
        let mut top_semantic: Vec<Doc> = Vec::new();
        if let Some(query_vector) = query_vector.filter(|_| meaning) {
            let scored = Arc::clone(&vectors);
            let scope_clone = scope.clone();
            let near = tokio::task::spawn_blocking(move || {
                scored.nearest(&query_vector, NEAR_CANDIDATES, &scope_clone)
            })
            .await
            .unwrap_or_default();
            let near_cos: HashMap<i64, f32> = near.iter().copied().collect();
            let mut top_semantic_refs: HashSet<String> = HashSet::new();
            let mut ids = Vec::new();
            for chunk in near.chunks(NEAR_CANDIDATES) {
                if ids.len() >= list_cap {
                    break;
                }
                let chunk: Vec<i64> = chunk.iter().map(|(id, _)| *id).collect();
                let mut docs = self.store().docs(&chunk).await?;
                let kept: Vec<Doc> = chunk
                    .iter()
                    .filter_map(|id| docs.remove(id))
                    .filter(|doc| effective.keeps(doc))
                    .collect();
                for doc in self.in_room(kept, &effective).await? {
                    if ids.len() >= list_cap {
                        break;
                    }
                    let vec_rank = ids.len();
                    let cos = near_cos.get(&doc.id).copied().unwrap_or_default();
                    // Preserve top-3 pure-semantic vector hits (high embedding cosine >= 0.44
                    // with zero FTS5 keyword overlap) against cross-encoder OOV / dialect blind
                    // spots, without scanning deeper ranks or re-inserting same-language lexical
                    // distractors already rejected by the cross-encoder.
                    if vec_rank < 3
                        && top_semantic.len() < 2
                        && !fts_ids.contains(&doc.id)
                        && cos >= 0.44
                    {
                        let base_ref =
                            opensecond_core::memory::recall::base_reference(&doc.reference)
                                .to_owned();
                        if top_semantic_refs.insert(base_ref) {
                            top_semantic.push(doc.clone());
                        }
                    }
                    ids.push(doc.id);
                }
            }
            lists.push(ids);
        }

        let ranked_ids = opensecond_core::memory::recall::fuse(&lists);
        let docs = self.store().docs(&ranked_ids).await?;
        let mut stage1 = rank_and_dedup(&lists, &docs, stage1_limit, self.now());

        // Optional Stage-2 Neural Cross-Encoder Reranking (`opensecond-memory::pipeline::HttpReranker`).
        // Aggregation fan-out and Space-isolated 2-hop bridge expansion are appended as low-prior
        // tail candidates ONLY when a Stage-2 cross-encoder is active to judge them, keeping
        // Stage-1 primary RRF completely un-diluted (both without a reranker and on timeout fallback).
        let mut hits: Vec<Doc> = if let Some(rr) = reranker {
            let mut seen_ids: HashSet<i64> = stage1.iter().map(|(d, _)| d.id).collect();
            let tail_prior = stage1.last().map_or(0.005, |(_, s)| *s * 0.5);
            if intent.is_aggregation {
                let agg_docs = self
                    .expand_aggregation_candidates(query, &effective, scope, &seen_ids)
                    .await?;
                for doc in agg_docs {
                    if seen_ids.insert(doc.id) {
                        stage1.push((doc, tail_prior));
                    }
                }
            }
            let bridge_docs = self
                .expand_bridge_candidates(query, &stage1, &effective, scope, &seen_ids)
                .await?;
            for doc in bridge_docs {
                if seen_ids.insert(doc.id) {
                    stage1.push((doc, tail_prior));
                }
            }
            stage1.truncate(64);
            if stage1.len() > 1 {
                let (rescored, abstained) = self
                    .apply_reranker(rr.as_ref(), query, stage1, RERANK_SEARCH_TIMEOUT)
                    .await;
                select_reranked_hits(rescored, top_semantic, abstained, limit)
            } else {
                stage1.into_iter().take(limit).map(|(doc, _)| doc).collect()
            }
        } else {
            stage1.into_iter().take(limit).map(|(doc, _)| doc).collect()
        };

        // Center oversized hit bodies around the matching needle so long transcripts never hide
        // the answer past display truncation.
        for doc in &mut hits {
            if doc.text.chars().count() > FOCUSED_SEARCH_THRESHOLD {
                doc.text = extract_focused_passage(query, &doc.text, FOCUSED_SEARCH_THRESHOLD);
            }
        }

        if let Some(memory) = self.inner.memory.get() {
            memory.record_search_observed();
        }
        Ok(Found {
            hits,
            meaning,
            indexed: self.store().count().await?,
            embedded: vectors.len(),
        })
    }

    async fn expand_aggregation_candidates(
        &self,
        query: &str,
        effective: &Filter,
        scope: &ReadableScope,
        existing_ids: &HashSet<i64>,
    ) -> Result<Vec<Doc>, RecallError> {
        let sub_queries = decompose_query(query);
        if sub_queries.len() < 2 {
            return Ok(Vec::new());
        }
        let mut seen = existing_ids.clone();
        let mut added = Vec::new();
        for sub_q in sub_queries.iter().take(3) {
            let sq_words = query_words(sub_q);
            if sq_words.is_empty() {
                continue;
            }
            let found = self
                .store()
                .search_words(&match_query(&sq_words), WORD_CANDIDATES / 2, scope)
                .await?;
            let kept: Vec<Doc> = found
                .into_iter()
                .filter(|doc| !seen.contains(&doc.id) && effective.keeps(doc))
                .collect();
            for doc in self.in_room(kept, effective).await? {
                if seen.insert(doc.id) {
                    added.push(doc);
                }
                if added.len() >= 12 {
                    return Ok(added);
                }
            }
        }
        Ok(added)
    }

    async fn expand_bridge_candidates(
        &self,
        query: &str,
        seeds: &[(Doc, f64)],
        effective: &Filter,
        scope: &ReadableScope,
        existing_ids: &HashSet<i64>,
    ) -> Result<Vec<Doc>, RecallError> {
        if seeds.is_empty() {
            return Ok(Vec::new());
        }
        let mut seen_entities = HashSet::new();
        let mut entities = Vec::new();
        for (doc, _) in seeds.iter().take(3) {
            for entity in
                extract_bridge_entities_from_passage(query, &doc.text, BRIDGE_WINDOW_CHARS)
            {
                if seen_entities.insert(entity.to_lowercase()) {
                    entities.push(entity);
                    if entities.len() >= MAX_BRIDGE_ENTITIES {
                        break;
                    }
                }
            }
            if entities.len() >= MAX_BRIDGE_ENTITIES {
                break;
            }
        }
        if entities.is_empty() {
            return Ok(Vec::new());
        }
        let mut seen = existing_ids.clone();
        let mut added = Vec::new();
        for entity in entities {
            let e_words = query_words(&entity);
            if e_words.is_empty() {
                continue;
            }
            let found = self
                .store()
                .search_words(&match_query(&e_words), 24, scope)
                .await?;
            let kept: Vec<Doc> = found
                .into_iter()
                .filter(|doc| !seen.contains(&doc.id) && effective.keeps(doc))
                .collect();
            for doc in self.in_room(kept, effective).await? {
                if seen.insert(doc.id) {
                    added.push(doc);
                }
                if added.len() >= 12 {
                    return Ok(added);
                }
            }
        }
        Ok(added)
    }

    async fn apply_reranker(
        &self,
        reranker: &dyn RecallReranker,
        query: &str,
        stage1: Vec<(Doc, f64)>,
        timeout: Duration,
    ) -> (Vec<(Doc, f64)>, bool) {
        let inputs: Vec<(String, String, f64)> = stage1
            .iter()
            .map(|(doc, score)| (doc.title.clone(), doc.text.clone(), *score))
            .collect();
        let Ok(Ok((ranked, abstained))) =
            tokio::time::timeout(timeout, reranker.rerank(query, &inputs)).await
        else {
            tracing::debug!(
                reranker = %reranker.name(),
                "recall: cross-encoder reranker timed out or failed; falling back to Stage-1"
            );
            return (stage1, false);
        };
        let mut slots: Vec<Option<Doc>> = stage1.into_iter().map(|(doc, _)| Some(doc)).collect();
        let mut out = Vec::with_capacity(ranked.len());
        for item in ranked {
            if let Some(slot) = slots.get_mut(item.index)
                && let Some(doc) = slot.take()
            {
                out.push((doc, item.score));
            }
        }
        (out, abstained)
    }

    /// Searches past episodes for a turn being prepared, enforcing `query.scope` BEFORE FTS5
    /// `LIMIT` and BEFORE vector top-k scoring/ranking.
    ///
    /// When a Stage-2 [`RecallReranker`] is configured, reranks Stage-1 candidates through
    /// `opensecond-memory`'s calibrated cross-encoder with automatic post-rerank abstention on
    /// unanswerable/off-topic turns and focused passage centering.
    ///
    /// # Errors
    ///
    /// [`RecallError::Storage`].
    #[expect(
        clippy::too_many_lines,
        reason = "orchestrates scoped FTS5 search, pre-filtered vector ranking, RRF fusion, optional Stage-2 reranking, and room enrichment"
    )]
    pub async fn search_episodes(
        &self,
        query: &EpisodeQuery,
    ) -> Result<EpisodeSearch, RecallError> {
        let started = std::time::Instant::now();
        let Some(effective) = query.scope.apply_to_filter(&Filter::default()) else {
            return Ok(EpisodeSearch::default());
        };
        let wanted = |doc: &Doc| {
            (query.sources.is_empty() || query.sources.contains(&doc.source))
                && effective.keeps(doc)
        };
        let intent = classify_query_intent(&query.query);
        let reranker = self.inner.reranker.get();
        let tight_turn_budget =
            !query.budget.is_zero() && query.budget <= Duration::from_millis(250);
        let rerank_cap = match (intent.preference_or_persona, tight_turn_budget) {
            (false, true) => 16,
            (true, false) => 48,
            (true, true) | (false, false) => 24,
        };
        let stage1_limit = if reranker.is_some() {
            query.limit.max(rerank_cap)
        } else {
            query.limit
        };
        let words = query_words(&query.query);
        let vectors = self.snapshot().filter(|vectors| !vectors.is_empty());
        let has_vectors = vectors.is_some();
        let has_model = self.inner.parts.embedder.name() != "unnamed";
        let word_limit = ((stage1_limit.max(EACH) * 3) as u64).min(WORD_CANDIDATES);
        let word_search = async {
            if words.is_empty() {
                return Ok(Vec::new());
            }
            self.store()
                .search_words(&match_query(&words), word_limit, &query.scope)
                .await
        };
        let meaning_search = async {
            let vectors = vectors.clone()?;
            let asked = vec![embed_query(&query.query)];
            let asked_vec =
                tokio::time::timeout(query.embed_budget, self.inner.parts.embedder.embed(&asked))
                    .await
                    .ok()?
                    .ok()?
                    .into_iter()
                    .next()
                    .map(normalised)?;
            if asked_vec.len() != vectors.dimension() {
                return None;
            }
            let scope_clone = query.scope.clone();
            let near = tokio::task::spawn_blocking(move || {
                vectors.nearest(&asked_vec, NEAR_CANDIDATES, &scope_clone)
            })
            .await
            .ok()?;
            let ids: Vec<i64> = near.iter().map(|(id, _)| *id).collect();
            let near_docs = self.store().docs(&ids).await.ok()?;
            Some((near, near_docs))
        };
        let (found_words, meaning_result) = tokio::join!(word_search, meaning_search);

        let mut docs: HashMap<i64, Doc> = HashMap::new();
        let mut word_list = Vec::new();
        let candidate_word_docs: Vec<Doc> = found_words?.into_iter().filter(wanted).collect();
        let list_cap = EACH.max(rerank_cap);
        for doc in self.in_room(candidate_word_docs, &effective).await? {
            if word_list.len() >= list_cap {
                break;
            }
            word_list.push(doc.id);
            docs.insert(doc.id, doc);
        }
        let found_by_words: HashSet<i64> = word_list.iter().copied().collect();
        let mut lists = vec![word_list];
        let mut closeness: HashMap<i64, f32> = HashMap::new();
        let meaning = if let Some((near, mut near_docs)) = meaning_result {
            let mut near_list = Vec::new();
            let ordered_docs: Vec<(i64, f32, Doc)> = near
                .into_iter()
                .filter_map(|(id, close)| {
                    let doc = near_docs.remove(&id)?;
                    wanted(&doc).then_some((id, close, doc))
                })
                .collect();
            let close_map: HashMap<i64, f32> =
                ordered_docs.iter().map(|(id, c, _)| (*id, *c)).collect();
            let filtered = self
                .in_room(
                    ordered_docs.into_iter().map(|(_, _, d)| d).collect(),
                    &effective,
                )
                .await?;
            for doc in filtered {
                if near_list.len() >= list_cap {
                    break;
                }
                let id = doc.id;
                near_list.push(id);
                if let Some(&close) = close_map.get(&id) {
                    closeness.insert(id, close);
                }
                docs.insert(id, doc);
            }
            lists.push(near_list);
            true
        } else {
            false
        };

        let mut ranked = rank_and_dedup(&lists, &docs, stage1_limit, self.now());

        // Optional Stage-2 Neural Cross-Encoder Reranking + Calibrated Post-Rerank Abstention.
        // Always stay strictly inside `query.budget` (leaving 12 ms for post-processing) so a
        // slow rerank falls back cleanly to Stage-1 instead of triggering the caller's outer
        // turn-context timeout and dropping all recalled episodes.
        if let Some(rr) = reranker
            && !ranked.is_empty()
        {
            let rerank_budget = if query.budget.is_zero() {
                query.embed_budget.max(Duration::from_millis(250))
            } else {
                query
                    .budget
                    .saturating_sub(started.elapsed())
                    .saturating_sub(Duration::from_millis(12))
            };
            if rerank_budget >= Duration::from_millis(15) {
                let (rescored, abstained) = self
                    .apply_reranker(rr.as_ref(), &query.query, ranked, rerank_budget)
                    .await;
                if abstained {
                    return Ok(EpisodeSearch {
                        hits: Vec::new(),
                        meaning,
                        degraded: !meaning && (has_vectors || has_model),
                    });
                }
                ranked = rescored.into_iter().take(query.limit).collect();
            } else {
                ranked.truncate(query.limit);
            }
        } else {
            ranked.truncate(query.limit);
        }

        let mut rooms = self.rooms_of(ranked.iter().map(|(doc, _)| doc)).await?;
        let hits = ranked
            .into_iter()
            .map(|(mut doc, score)| {
                if doc.text.chars().count() > FOCUSED_EPISODE_THRESHOLD {
                    doc.text =
                        extract_focused_passage(&query.query, &doc.text, FOCUSED_EPISODE_THRESHOLD);
                }
                let room = rooms.remove(&doc.id);
                EpisodeHit {
                    word_hit: found_by_words.contains(&doc.id),
                    closeness: closeness.get(&doc.id).copied(),
                    room: room.as_ref().map(|(room, _)| *room),
                    room_name: room.map(|(_, name)| name),
                    score,
                    doc,
                }
            })
            .collect();
        Ok(EpisodeSearch {
            hits,
            meaning,
            degraded: !meaning && (has_vectors || has_model),
        })
    }

    async fn words_of(&self, fact: &Fact) -> Result<(Vec<String>, Vec<String>), RecallError> {
        let said = [
            Some(fact.title.as_str()),
            Some(fact.text.as_str()),
            fact.now.as_deref(),
        ]
        .into_iter()
        .flatten()
        .collect::<Vec<_>>()
        .join("\n");
        let pieces = self.store().count().await?;
        let mut counts = HashMap::new();
        for word in opensecond_core::memory::forget::words(&said) {
            let count = self.store().word_count(&word).await?;
            counts.insert(word, count);
        }
        Ok(classify_forget_words(fact, pieces, &counts))
    }

    /// Pieces of the record (no fact) that say what fact `id` says.
    ///
    /// # Errors
    ///
    /// [`RecallError::Facts`] or [`RecallError::Storage`].
    pub async fn saying(&self, id: &str) -> Result<Vec<Doc>, RecallError> {
        let fact = self.fact(id).await?;
        let (words, keys) = self.words_of(&fact).await?;
        let space = SpaceId::new(fact.effective_space_id().unwrap_or(SpaceId::PERSONAL.get()));
        self.pieces_saying(&words, &keys, space).await
    }

    async fn fact(&self, id: &str) -> Result<Fact, RecallError> {
        self.inner
            .parts
            .facts
            .facts(None)
            .await?
            .into_iter()
            .find(|fact| fact.id == id)
            .ok_or_else(|| RecallError::Facts(FactError::Refused(format!("no fact {id}"))))
    }

    async fn pieces_saying(
        &self,
        words: &[String],
        keys: &[String],
        space: SpaceId,
    ) -> Result<Vec<Doc>, RecallError> {
        if words.is_empty() {
            return Ok(Vec::new());
        }
        let scope = ReadableScope::Space {
            space,
            room_cutoff: None,
        };
        let candidates = self
            .store()
            .search_words(&match_query(words), WORD_CANDIDATES, &scope)
            .await?;
        Ok(filter_saying_docs(candidates, words, keys))
    }

    /// Forgets fact `id` everywhere (file, indexed chunks, vectors, tombstone).
    ///
    /// # Errors
    ///
    /// [`RecallError::Facts`] or [`RecallError::Storage`].
    pub async fn forget_everywhere(
        &self,
        id: &str,
        pieces: Option<Vec<i64>>,
    ) -> Result<Forgotten, RecallError> {
        let fact = self.fact(id).await?;
        let (words, keys) = self.words_of(&fact).await?;
        let space = SpaceId::new(fact.effective_space_id().unwrap_or(SpaceId::PERSONAL.get()));
        let pieces = match pieces {
            Some(pieces) => pieces,
            None => self
                .pieces_saying(&words, &keys, space)
                .await?
                .into_iter()
                .map(|doc| doc.id)
                .collect(),
        };
        let fact = self.inner.parts.facts.forget(id, &words, &keys).await?;
        let gone = self.store().delete_pieces(&pieces).await?;
        self.sync().await?;
        self.prune_vectors().await?;
        Ok(Forgotten { fact, pieces: gone })
    }
}

/// A fact the owner forgot, and how many pieces of the record went with it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Forgotten {
    /// The fact, as it was.
    pub fact: Fact,
    /// The pieces of the record taken out of recall with it.
    pub pieces: u64,
}

fn walk(root: &Path, dir: &Path, found: &mut Vec<(PathBuf, String, u64)>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    let mut entries: Vec<_> = entries.filter_map(Result::ok).collect();
    entries.sort_by_key(std::fs::DirEntry::file_name);
    let mut folders = Vec::new();
    for entry in entries {
        let path = entry.path();
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if kind.is_dir() {
            if entry.file_name() != SUBAGENTS {
                folders.push(path);
            }
        } else if kind.is_file() && path.extension().is_some_and(|ext| ext == "jsonl") {
            let folder = path
                .strip_prefix(root)
                .ok()
                .and_then(|relative| relative.components().next())
                .map_or_default(|first| first.as_os_str().to_string_lossy().into_owned());
            let size = std::fs::symlink_metadata(&path).map_or(0, |meta| meta.len());
            found.push((path, folder, size));
        }
    }
    for folder in folders {
        walk(root, &folder, found);
    }
}

async fn read_at(
    file: &mut tokio::fs::File,
    slice: &mut [u8],
    offset: u64,
    size: u64,
) -> Result<usize, RecallError> {
    let want = usize::try_from(size - offset).map_or(slice.len(), |left| left.min(slice.len()));
    file.seek(std::io::SeekFrom::Start(offset))
        .await
        .map_err(RecallError::Transcript)?;
    let mut read = 0;
    while read < want {
        let n = file
            .read(&mut slice[read..want])
            .await
            .map_err(RecallError::Transcript)?;
        if n == 0 {
            break;
        }
        read += n;
    }
    Ok(read)
}

async fn line_end(
    file: &mut tokio::fs::File,
    slice: &mut [u8],
    mut from: u64,
    size: u64,
) -> Result<Option<u64>, RecallError> {
    while from < size {
        let n = read_at(file, slice, from, size).await?;
        if n == 0 {
            break;
        }
        if let Some(newline) = slice[..n].iter().position(|byte| *byte == b'\n') {
            return Ok(Some(from + newline as u64 + 1));
        }
        from += n as u64;
    }
    Ok(None)
}

/// Deduplicates Stage-2 reranked documents by [`opensecond_core::memory::recall::base_reference`]
/// so chunked long messages cannot occupy multiple top-`limit` slots, and preserves high-confidence
/// pure-semantic hits in the tail slots when the cross-encoder did not abstain.
fn select_reranked_hits(
    rescored: Vec<(Doc, f64)>,
    top_semantic: Vec<Doc>,
    abstained: bool,
    limit: usize,
) -> Vec<Doc> {
    let mut distinct_reranked: Vec<Doc> = Vec::with_capacity(rescored.len());
    let mut seen_refs: HashSet<String> = HashSet::new();
    for (doc, _) in rescored {
        let base_ref = opensecond_core::memory::recall::base_reference(&doc.reference).to_owned();
        if seen_refs.insert(base_ref) {
            distinct_reranked.push(doc);
        }
    }
    if !abstained && limit >= 6 && !top_semantic.is_empty() {
        let primary_cap = limit.saturating_sub(top_semantic.len());
        let mut selected: Vec<Doc> = Vec::with_capacity(limit);
        let mut selected_refs: HashSet<String> = HashSet::new();
        let mut overflow: Vec<Doc> = Vec::new();
        for doc in distinct_reranked {
            let base_ref =
                opensecond_core::memory::recall::base_reference(&doc.reference).to_owned();
            if selected.len() < primary_cap {
                selected_refs.insert(base_ref);
                selected.push(doc);
            } else {
                overflow.push(doc);
            }
        }
        for sem_doc in top_semantic {
            if selected.len() >= limit {
                break;
            }
            let base_ref =
                opensecond_core::memory::recall::base_reference(&sem_doc.reference).to_owned();
            if selected_refs.insert(base_ref) {
                selected.push(sem_doc);
            }
        }
        for doc in overflow {
            if selected.len() >= limit {
                break;
            }
            let base_ref =
                opensecond_core::memory::recall::base_reference(&doc.reference).to_owned();
            if selected_refs.insert(base_ref) {
                selected.push(doc);
            }
        }
        selected
    } else {
        distinct_reranked.into_iter().take(limit).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_embeddings_answer_has_a_vector_per_text() {
        let answer = json!({ "data": [ { "embedding": [1.0, 2.0] }, { "embedding": [0.5] } ] });
        assert_eq!(
            vectors_of(&answer, 2).unwrap(),
            vec![vec![1.0, 2.0], vec![0.5]]
        );
        assert!(vectors_of(&answer, 3).is_err());
        assert!(vectors_of(&json!({ "error": "x" }), 1).is_err());
    }

    #[tokio::test]
    #[expect(
        clippy::disallowed_methods,
        reason = "local mock reranker server for unit test"
    )]
    async fn http_recall_reranker_reorders_and_abstains_via_v1_rerank() {
        use axum::{Json, Router, routing::post};

        let app = Router::new().route(
            "/v1/rerank",
            post(|Json(body): Json<Value>| async move {
                let q = body
                    .get("query")
                    .and_then(Value::as_str)
                    .unwrap_or_default();
                let results = if q.contains("unanswerable") {
                    json!([
                        {"index": 0, "relevance_score": -11.0},
                        {"index": 1, "relevance_score": -10.5}
                    ])
                } else {
                    json!([
                        {"index": 0, "relevance_score": -6.0},
                        {"index": 1, "relevance_score": 4.2}
                    ])
                };
                Json(json!({ "results": results }))
            }),
        );
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let srv = tokio::spawn(async move {
            drop(axum::serve(listener, app).await);
        });

        let reranker = HttpRecallReranker::new(
            &format!("http://{addr}"),
            Some("bge-reranker-v2-m3".to_owned()),
        )
        .unwrap();
        assert_eq!(reranker.name(), "bge-reranker-v2-m3");

        let cands = vec![
            (
                "Note 1".to_owned(),
                "Unrelated shopping list".to_owned(),
                0.9,
            ),
            (
                "Note 2".to_owned(),
                "Peanut allergy warning in Arabic and English".to_owned(),
                0.4,
            ),
        ];
        let (ranked, abstained) = reranker.rerank("peanut allergy", &cands).await.unwrap();
        assert!(!abstained);
        assert_eq!(ranked[0].index, 1);
        assert!(ranked[0].score > ranked[1].score);

        let (_ranked2, abstained2) = reranker
            .rerank("unanswerable random question", &cands)
            .await
            .unwrap();
        assert!(abstained2);

        srv.abort();
    }

    fn test_doc(id: i64, reference: &str) -> Doc {
        Doc {
            id,
            source: source::CHAT.to_owned(),
            reference: reference.to_owned(),
            at: None,
            title: format!("Doc {id}"),
            place: format!("place {id}"),
            text: format!("body {id}"),
        }
    }

    #[test]
    fn select_reranked_hits_dedupes_chunks_and_preserves_semantic_tail() {
        let rescored = vec![
            (test_doc(1, "chat:10#0"), 0.9),
            (test_doc(2, "chat:10#1"), 0.85),
            (test_doc(3, "chat:20"), 0.8),
            (test_doc(4, "chat:30"), 0.75),
            (test_doc(5, "chat:40"), 0.7),
            (test_doc(6, "chat:50"), 0.65),
            (test_doc(7, "chat:60"), 0.6),
            (test_doc(8, "chat:70"), 0.55),
        ];
        let semantic = vec![test_doc(99, "voice:v-36")];
        let selected = select_reranked_hits(rescored.clone(), semantic.clone(), false, 6);
        let refs: Vec<&str> = selected.iter().map(|d| d.reference.as_str()).collect();
        assert_eq!(refs.len(), 6);
        assert!(
            !refs.contains(&"chat:10#1"),
            "duplicate chunk must be collapsed"
        );
        assert_eq!(refs[5], "voice:v-36");

        // When abstained, pure-semantic reserve is skipped.
        let abstained_sel = select_reranked_hits(rescored, semantic, true, 6);
        assert!(
            abstained_sel
                .iter()
                .all(|d| d.reference.as_str() != "voice:v-36")
        );
    }
}
