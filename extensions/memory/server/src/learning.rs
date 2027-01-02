//! Learning domain orchestration: corrections log mapping, standing rules, trial selection,
//! and chat log pagination.

use jiff::Timestamp;
use opensecond_core::memory::iso;
use opensecond_core::memory::learning::{
    ChatLine, ChatPage, Correction, CorrectionSource, Lesson, NewCorrection, Trial, chat_page,
    next_lesson_id, noticed, rules_text, sounds_like_correction, trial_of,
};
use opensecond_memory::procedural::{
    match_playbooks as match_canonical_playbooks, normalize_env_tags,
    render_playbooks_for_hook as render_canonical_playbooks,
};
use opensecond_memory::types::{LessonRecord, LessonStatus, PlaybookMatch, PlaybookOutcome};
use serde::{Deserialize, Serialize};

use crate::dto::MemoryLearningStatsView;

/// A standing rule or structured procedural playbook as stored in core settings (`lessons`).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct StoredLesson {
    /// Numeric lesson identifier.
    pub id: i64,
    /// Standing rule text or playbook title.
    pub text: String,
    /// ISO 8601 timestamp when saved or reworded.
    pub at: String,
    /// Optional trigger pattern (error signature, command, or task intent).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub trigger_signature: Option<String>,
    /// Optional environment tags (`macos`, `linux`, `rust`, repo name, etc.).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub environment_tags: Vec<String>,
    /// Ordered verified procedural steps.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub verified_steps: Vec<String>,
    /// Explicit anti-patterns ("do not do X").
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub anti_patterns: Vec<String>,
    /// Verified successful application count.
    #[serde(default)]
    pub success_count: u64,
    /// Observed failure count.
    #[serde(default)]
    pub failure_count: u64,
    /// Unix timestamp when this playbook was last verified working.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_verified_at: Option<i64>,
    /// Monotonic playbook version incremented when steps or rule text are revised.
    #[serde(default = "default_playbook_version")]
    pub version: u32,
}

const fn default_playbook_version() -> u32 {
    1
}

/// A correction to log, as supplied by the assistant or MCP tool.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct LogCorrection {
    /// What the owner said.
    pub said: String,
    /// What went wrong.
    pub wrong: String,
    /// The rule that would have avoided it.
    pub lesson: Option<String>,
    /// The same lesson as one short line to the owner, in the second person, for the app.
    pub lesson_to_owner: Option<String>,
    /// When it happened (an ISO instant); none or unreadable: now.
    pub at: Option<String>,
}

/// Converts a [`LogCorrection`] request into a normalized [`NewCorrection`].
#[must_use]
pub fn build_new_correction(correction: LogCorrection, now: Timestamp) -> NewCorrection {
    let at = correction
        .at
        .as_deref()
        .and_then(|at| at.trim().parse::<Timestamp>().ok())
        .unwrap_or(now);
    NewCorrection {
        said: correction.said,
        wrong: correction.wrong,
        lesson: correction.lesson,
        lesson_to_owner: correction.lesson_to_owner,
        source: CorrectionSource::Assistant,
        at,
    }
}

/// Returns a candidate [`NewCorrection`] when `said` sounds like a user correction.
#[must_use]
pub fn detect_correction_candidate(
    said: &str,
    last_answer: Option<&str>,
    now: Timestamp,
) -> Option<NewCorrection> {
    if !sounds_like_correction(said) {
        return None;
    }
    Some(noticed(said, last_answer, now))
}

/// Decodes serialized standing rule rows into domain [`Lesson`] items.
#[must_use]
pub fn decode_lessons(stored: Vec<StoredLesson>) -> Vec<Lesson> {
    stored
        .into_iter()
        .map(|lesson| Lesson {
            id: lesson.id,
            at: lesson.at.parse().unwrap_or(Timestamp::UNIX_EPOCH),
            text: lesson.text,
        })
        .collect()
}

/// Inserts or rewords a standing rule inside `stored`, returning the assigned lesson id.
pub fn apply_lesson_upsert(
    stored: &mut Vec<StoredLesson>,
    id: Option<i64>,
    text: &str,
    now: Timestamp,
) -> i64 {
    let id = id.unwrap_or_else(|| next_lesson_id(stored.iter().map(|lesson| lesson.id)));
    let prev = stored.iter().find(|lesson| lesson.id == id).cloned();
    stored.retain(|lesson| lesson.id != id);
    let mut next = prev.unwrap_or(StoredLesson {
        id,
        text: String::new(),
        at: iso(now),
        trigger_signature: None,
        environment_tags: Vec::new(),
        verified_steps: Vec::new(),
        anti_patterns: Vec::new(),
        success_count: 0,
        failure_count: 0,
        last_verified_at: None,
        version: 0,
    });
    text.trim().clone_into(&mut next.text);
    next.at = iso(now);
    next.version = next.version.saturating_add(1).max(1);
    stored.push(next);
    stored.sort_by_key(|lesson| lesson.id);
    id
}

/// Optional structured procedural playbook fields applied on upsert.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct PlaybookMetadata {
    /// Trigger pattern (error message, command, or task signature).
    pub trigger_signature: Option<String>,
    /// Environment tags (`macos`, `linux`, `rust`, etc.).
    pub environment_tags: Vec<String>,
    /// Ordered verified steps.
    pub verified_steps: Vec<String>,
    /// Explicit anti-patterns to avoid.
    pub anti_patterns: Vec<String>,
}

/// Upserts a structured procedural playbook into `stored`, returning its assigned id.
pub fn apply_playbook_upsert(
    stored: &mut Vec<StoredLesson>,
    id: Option<i64>,
    text: &str,
    meta: PlaybookMetadata,
    now: Timestamp,
) -> i64 {
    let assigned = apply_lesson_upsert(stored, id, text, now);
    if let Some(entry) = stored.iter_mut().find(|l| l.id == assigned) {
        entry.trigger_signature = meta
            .trigger_signature
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned);
        entry.environment_tags = normalize_env_tags(&meta.environment_tags);
        entry.verified_steps = meta
            .verified_steps
            .into_iter()
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())
            .collect();
        entry.anti_patterns = meta
            .anti_patterns
            .into_iter()
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())
            .collect();
        entry.last_verified_at = Some(now.as_second());
    }
    assigned
}

/// Applies an execution outcome (`success` / `failure`) to a stored playbook, returning `true`
/// when found and updated.
pub fn apply_playbook_feedback(
    stored: &mut [StoredLesson],
    id: i64,
    outcome: PlaybookOutcome,
    now: Timestamp,
) -> bool {
    let Some(entry) = stored.iter_mut().find(|l| l.id == id) else {
        return false;
    };
    match outcome {
        PlaybookOutcome::Success => {
            entry.success_count = entry.success_count.saturating_add(1);
            entry.last_verified_at = Some(now.as_second());
        }
        PlaybookOutcome::Failure => {
            entry.failure_count = entry.failure_count.saturating_add(1);
        }
    }
    entry.at = iso(now);
    true
}

/// Converts a [`StoredLesson`] into the canonical [`opensecond_memory::types::LessonRecord`]
/// shared with standalone `opensecond-memory`.
#[must_use]
pub fn to_canonical_playbook(lesson: &StoredLesson, space: &str) -> LessonRecord {
    let ts = lesson
        .at
        .parse::<Timestamp>()
        .map_or(0, Timestamp::as_second);
    LessonRecord {
        lesson_id: lesson.id,
        space: space.to_owned(),
        rule: lesson.text.clone(),
        said: None,
        wrong: None,
        status: LessonStatus::Standing,
        source: "plugin:memory".to_owned(),
        created_at: ts,
        updated_at: ts,
        promoted_at: Some(ts),
        dropped_at: None,
        trigger_signature: lesson.trigger_signature.clone(),
        environment_tags: lesson.environment_tags.clone(),
        verified_steps: lesson.verified_steps.clone(),
        anti_patterns: lesson.anti_patterns.clone(),
        success_count: lesson.success_count,
        failure_count: lesson.failure_count,
        last_verified_at: lesson.last_verified_at,
        version: lesson.version.max(1),
        source_fact_id: None,
    }
}

/// Matches and ranks stored playbooks using the canonical `opensecond-memory` procedural engine.
#[must_use]
pub fn match_stored_playbooks(
    space: &str,
    query: &str,
    env_tags: &[String],
    stored: &[StoredLesson],
    limit: usize,
) -> Vec<PlaybookMatch> {
    let canonical: Vec<LessonRecord> = stored
        .iter()
        .map(|l| to_canonical_playbook(l, space))
        .collect();
    match_canonical_playbooks(query, env_tags, &canonical, limit)
}

/// Renders matched procedural playbooks into a token-capped prompt block via `opensecond-memory`.
#[must_use]
pub fn render_matched_playbooks(matches: &[PlaybookMatch], max_chars: usize) -> String {
    render_canonical_playbooks(matches, max_chars)
}

/// Removes standing rule `id` from `stored`, returning `true` when one was removed.
pub fn apply_lesson_drop(stored: &mut Vec<StoredLesson>, id: i64) -> bool {
    let before = stored.len();
    stored.retain(|lesson| lesson.id != id);
    stored.len() != before
}

/// Converts active correction rows within the trial window into [`Trial`] rules.
#[must_use]
pub fn select_open_trials(rows: &[Correction]) -> Vec<Trial> {
    rows.iter().filter_map(trial_of).collect()
}

/// Formats standing and trial rules for system-prompt injection.
#[must_use]
pub fn format_rules_text(lessons: &[Lesson], trials: &[Trial]) -> String {
    rules_text(lessons, trials)
}

/// Paginates chat lines for the weekly learning review tool.
#[must_use]
pub fn format_chat_log_page(lines: &[ChatLine], after: Option<&str>) -> ChatPage {
    chat_page(lines, after)
}

/// Summarizes learning counts into [`MemoryLearningStatsView`].
#[must_use]
pub fn summarize_learning(
    lessons_count: usize,
    trials_count: usize,
    recent_corrections_count: usize,
    untriaged_candidates_count: usize,
) -> MemoryLearningStatsView {
    MemoryLearningStatsView {
        lessons: lessons_count,
        active_trials: trials_count,
        recent_corrections: recent_corrections_count,
        untriaged_candidates: untriaged_candidates_count,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lesson_upsert_and_drop_preserve_order() {
        let now = Timestamp::from_second(1_700_000_000).unwrap();
        let mut stored = Vec::new();
        assert_eq!(
            apply_lesson_upsert(&mut stored, None, " First rule ", now),
            1
        );
        assert_eq!(
            apply_lesson_upsert(&mut stored, None, "Second rule", now),
            2
        );
        assert_eq!(
            apply_lesson_upsert(&mut stored, Some(1), "Updated first", now),
            1
        );
        assert_eq!(stored.len(), 2);
        assert_eq!(stored[0].text, "Updated first");
        assert!(apply_lesson_drop(&mut stored, 1));
        assert!(!apply_lesson_drop(&mut stored, 99));
        assert_eq!(stored.len(), 1);
        assert_eq!(stored[0].id, 2);
    }

    #[test]
    fn canonical_procedural_playbook_matching_and_feedback_work() {
        let now = Timestamp::from_second(1_765_000_000).unwrap();
        let mut stored = Vec::new();
        let id = apply_playbook_upsert(
            &mut stored,
            None,
            "Use ld64 strip flags on macOS releases",
            PlaybookMetadata {
                trigger_signature: Some("rust-objcopy SIGABRT libLLVM.dylib".to_owned()),
                environment_tags: vec!["macOS".to_owned(), "rust".to_owned()],
                verified_steps: vec!["Set -C link-arg=-Wl,-S -C link-arg=-Wl,-x".to_owned()],
                anti_patterns: vec!["Do not rely on rust-objcopy on Rust 1.100".to_owned()],
            },
            now,
        );
        assert!(apply_playbook_feedback(
            &mut stored,
            id,
            PlaybookOutcome::Success,
            now
        ));
        let hits = match_stored_playbooks(
            "engineering",
            "macOS build hit rust-objcopy SIGABRT missing libLLVM.dylib",
            &["macos".to_owned(), "rust".to_owned()],
            &stored,
            3,
        );
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].lesson.lesson_id, id);
        assert_eq!(hits[0].lesson.success_count, 1);
        let rendered = render_matched_playbooks(&hits, 600);
        assert!(rendered.contains("<opensecond-playbooks>"));
        assert!(rendered.contains("DO NOT:"));
    }
}
