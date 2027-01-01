//! Pure natural-language task query parser and quick-capture directive parser.
//!
//! - [`parse_query_text`] (and [`by_keywords`]): turns plain search phrases (`"website blocked
//!   this week"`, `"garden tasks waiting on me"`) into structured [`ParsedFilter`] chips and
//!   leftover text search terms, leaving ambiguous names as text rather than guessing.
//! - [`model_rules`] / [`from_model`]: prompt specification and strict validation for model-based
//!   filter parsing.
//! - [`parse_capture`]: extracts structured fields (due date, priority, owner, project, goal,
//!   area, size, hard deadline, and `today` flag) from quick-capture input while cleaning the
//!   remaining title text.

use std::collections::BTreeMap;

use jiff::ToSpan as _;
use jiff::civil::{Date, Weekday};
use opensecond_api::task_filter::{
    Facet, FacetPick, ParseSource, ParsedChip, ParsedFilter, TaskFilter, TaskState,
};
use opensecond_core::task::{Owner, Size};
use serde::Deserialize;

use super::filter::Facts;

/// One phrase the keyword query parser knows, and the chip it produces.
#[derive(Debug, Clone)]
struct Entry {
    words: Vec<String>,
    facet: Facet,
    values: Vec<String>,
    label: String,
}

fn words_of(text: &str) -> Vec<String> {
    text.split(|c: char| c.is_whitespace() || matches!(c, ',' | ';' | '.' | '?' | '!'))
        .filter(|w| !w.is_empty())
        .map(|w| {
            w.trim_matches(|c: char| c == '"' || c == '\'')
                .to_lowercase()
        })
        .filter(|w| !w.is_empty())
        .collect()
}

/// Filler words dropped from leftover search text.
const FILLER: &[&str] = &[
    "tasks", "task", "the", "a", "an", "in", "on", "for", "that", "are", "is", "with", "and", "of",
    "show", "me", "my", "all", "which", "what", "to", "due", "by", "from", "things",
];

/// Every phrase the keyword parser recognizes: fixed vocabulary plus names in `facts`.
#[expect(clippy::too_many_lines, reason = "one line per known phrase")]
fn lexicon(facts: &Facts) -> Vec<Entry> {
    let fixed: &[(&str, Facet, &[&str], &str)] = &[
        ("needs me", Facet::State, &["needs_you"], "Needs you"),
        ("needs you", Facet::State, &["needs_you"], "Needs you"),
        ("waiting on me", Facet::State, &["needs_you"], "Needs you"),
        ("waiting for me", Facet::State, &["needs_you"], "Needs you"),
        (
            "waiting on others",
            Facet::State,
            &["waiting_others"],
            "Waiting on others",
        ),
        (
            "waiting on someone",
            Facet::State,
            &["waiting_others"],
            "Waiting on others",
        ),
        (
            "waiting on someone else",
            Facet::State,
            &["waiting_others"],
            "Waiting on others",
        ),
        ("blocked", Facet::State, &["blocked"], "Blocked"),
        ("running", Facet::State, &["running"], "Running"),
        ("not started", Facet::State, &["not_started"], "Not started"),
        ("idle", Facet::State, &["idle"], "Idle"),
        ("done", Facet::State, &["done"], "Done"),
        ("finished", Facet::State, &["done"], "Done"),
        ("archived", Facet::State, &["archived"], "Archived"),
        ("stuck", Facet::Fresh, &["stuck"], "Stuck"),
        ("stale", Facet::Fresh, &["stale"], "No live run"),
        ("quiet", Facet::Fresh, &["quiet:6"], "Quiet 6h+"),
        ("updated today", Facet::Fresh, &["today"], "Moved today"),
        ("mine", Facet::Owner, &["mine"], "Mine"),
        ("my own", Facet::Owner, &["mine"], "Mine"),
        ("ember's", Facet::Owner, &["ember"], "Ember's"),
        ("embers", Facet::Owner, &["ember"], "Ember's"),
        ("overdue", Facet::Deadline, &["overdue"], "Overdue"),
        ("late", Facet::Deadline, &["overdue"], "Overdue"),
        ("today", Facet::Deadline, &["overdue", "today"], "Due today"),
        (
            "this week",
            Facet::Deadline,
            &["overdue", "today", "week"],
            "Due this week",
        ),
        (
            "this month",
            Facet::Deadline,
            &["overdue", "today", "week", "month"],
            "Due this month",
        ),
        ("no deadline", Facet::Deadline, &["none"], "No deadline"),
        ("hard deadline", Facet::Hard, &["hard"], "Hard deadline"),
        ("soft deadline", Facet::Hard, &["soft"], "Soft deadline"),
        ("no plan", Facet::Plan, &["none"], "No plan"),
        ("with a plan", Facet::Plan, &["has"], "Has a plan"),
        ("planned", Facet::Plan, &["has"], "Has a plan"),
        ("urgent", Facet::Priority, &["1"], "Urgent"),
        (
            "high priority",
            Facet::Priority,
            &["1", "2"],
            "High priority",
        ),
        ("low priority", Facet::Priority, &["4"], "Low priority"),
        ("small", Facet::Size, &["S"], "Size S"),
        ("big", Facet::Size, &["L", "XL"], "Size L, XL"),
        ("pr", Facet::Link, &["pr"], "Pull request"),
        ("prs", Facet::Link, &["pr"], "Pull request"),
        ("pull request", Facet::Link, &["pr"], "Pull request"),
        ("ticket", Facet::Link, &["ticket"], "Ticket"),
        ("tickets", Facet::Link, &["ticket"], "Ticket"),
        ("chat", Facet::Link, &["chat"], "Chat"),
    ];
    let mut entries: Vec<Entry> = fixed
        .iter()
        .map(|(words, facet, values, label)| Entry {
            words: words_of(words),
            facet: facet.clone(),
            values: values.iter().map(|v| (*v).to_owned()).collect(),
            label: (*label).to_owned(),
        })
        .collect();
    let mut named = |name: &str, facet: Facet, value: String| {
        let words = words_of(name);
        if !words.is_empty() {
            entries.push(Entry {
                words,
                facet,
                values: vec![value],
                label: name.to_owned(),
            });
        }
    };
    for p in &facts.projects {
        named(&p.name, Facet::Project, p.id.to_string());
    }
    for (id, name) in &facts.areas {
        named(name, Facet::Area, id.to_string());
    }
    for (id, name) in &facts.goals {
        named(name, Facet::Goal, id.to_string());
    }
    for (id, name) in &facts.huts {
        named(name, Facet::Hut, id.clone());
    }
    entries
}

fn filter_of(chips: &[ParsedChip], rest: &str) -> TaskFilter {
    let mut filter = TaskFilter {
        text: rest.to_owned(),
        facets: Vec::new(),
    };
    for chip in chips {
        match filter.facets.iter_mut().find(|p| p.facet == chip.facet) {
            Some(pick) => {
                for v in &chip.values {
                    if !pick.values.contains(v) {
                        pick.values.push(v.clone());
                    }
                }
            }
            None => filter.facets.push(FacetPick {
                facet: chip.facet.clone(),
                values: chip.values.clone(),
            }),
        }
    }
    filter
}

/// Parses plain search query text into structured filter chips and leftover text terms.
///
/// Matches the longest known phrase at each position; an ambiguous phrase naming more than one
/// facet/value is left in `rest` and recorded in `unsure`.
#[must_use]
pub fn parse_query_text(text: &str, facts: &Facts) -> ParsedFilter {
    let entries = lexicon(facts);
    let words = words_of(text);
    let mut chips: Vec<ParsedChip> = Vec::new();
    let mut rest: Vec<String> = Vec::new();
    let mut unsure: Vec<String> = Vec::new();
    let mut at = 0;
    while at < words.len() {
        let longest = entries
            .iter()
            .filter(|e| words[at..].starts_with(&e.words))
            .map(|e| e.words.len())
            .max();
        let Some(len) = longest else {
            if !FILLER.contains(&words[at].as_str()) {
                rest.push(words[at].clone());
            }
            at += 1;
            continue;
        };
        let phrase = words[at..at + len].join(" ");
        let mut hits: Vec<&Entry> = entries
            .iter()
            .filter(|e| e.words.len() == len && words[at..].starts_with(&e.words))
            .collect();
        hits.dedup_by(|a, b| a.facet == b.facet && a.values == b.values);
        if hits.len() > 1 {
            let what: Vec<String> = hits
                .iter()
                .map(|e| e.facet.label().to_lowercase())
                .collect();
            unsure.push(format!("{phrase} ({})", what.join(" or ")));
            rest.push(phrase);
        } else if let Some(hit) = hits.first() {
            chips.push(ParsedChip {
                facet: hit.facet.clone(),
                values: hit.values.clone(),
                label: hit.label.clone(),
                from: phrase,
            });
        }
        at += len;
    }
    let rest = rest.join(" ");
    ParsedFilter {
        filter: filter_of(&chips, &rest),
        chips,
        rest,
        source: ParseSource::Keywords,
        unsure,
    }
}

/// Alias for [`parse_query_text`].
#[must_use]
pub fn by_keywords(text: &str, facts: &Facts) -> ParsedFilter {
    parse_query_text(text, facts)
}

/// Builds the system prompt instructions for model-assisted query parsing.
#[must_use]
pub fn model_rules(facts: &Facts) -> String {
    let names = |list: Vec<(String, String)>| {
        list.into_iter()
            .map(|(id, name)| format!("{id}={name}"))
            .collect::<Vec<_>>()
            .join("; ")
    };
    format!(
        "You turn a person's words into a filter for their task list. Answer with JSON only, no \
         prose: {{\"chips\":[{{\"facet\":F,\"values\":[V...],\"label\":L,\"from\":W}}],\"rest\":R,\
         \"unsure\":[U...]}}. F and V must come from this list; W is the exact words the chip \
         came from; R is the words no chip took (searched in titles), filler words dropped; U \
         lists words that could mean two things, which you leave in R instead of guessing. Never \
         invent a value.\n\
         state: needs_you (waits on the person, \"waiting on me\"), blocked, running, \
         waiting_others, not_started, idle, done, archived.\n\
         owner: mine, ember (the assistant's).\n\
         deadline: overdue, today, week, month, later, none (\"this week\" = overdue,today,week).\n\
         hard: hard, soft. decide: today, week, month, later (when an ask must be decided).\n\
         fresh: today, week, quiet:N (no movement for N hours), stale (no live run), stuck.\n\
         plan: has, none. size: S, M, L, XL, none. priority: 1 urgent, 2 high, 3 medium, 4 low, \
         0 none. link: pr, ticket, chat, thread, none.\n\
         project: {}.\narea: {}.\ngoal: {}.\nhut: {}.",
        names(
            facts
                .projects
                .iter()
                .map(|p| (p.id.to_string(), p.name.clone()))
                .collect()
        ),
        names(
            facts
                .areas
                .iter()
                .map(|(i, n)| (i.to_string(), n.clone()))
                .collect()
        ),
        names(
            facts
                .goals
                .iter()
                .map(|(i, n)| (i.to_string(), n.clone()))
                .collect()
        ),
        names(
            facts
                .huts
                .iter()
                .map(|(i, n)| (i.clone(), n.clone()))
                .collect()
        ),
    )
}

#[derive(Deserialize)]
struct ModelAnswer {
    #[serde(default)]
    chips: Vec<ModelChip>,
    #[serde(default)]
    rest: String,
    #[serde(default)]
    unsure: Vec<String>,
}

#[derive(Deserialize)]
struct ModelChip {
    facet: String,
    #[serde(default)]
    values: Vec<String>,
    #[serde(default)]
    label: String,
    #[serde(default)]
    from: String,
}

fn known(facet: &Facet, value: &str, facts: &Facts) -> bool {
    let one_of = |list: &[&str]| list.contains(&value);
    match facet {
        Facet::State => TaskState::from(value).is_known(),
        Facet::Owner => one_of(&["mine", "ember"]),
        Facet::Deadline => one_of(&["overdue", "today", "week", "month", "later", "none"]),
        Facet::Hard => one_of(&["hard", "soft"]),
        Facet::Decide => one_of(&["today", "week", "month", "later"]),
        Facet::Fresh => {
            one_of(&["today", "week", "stale", "stuck"])
                || value
                    .strip_prefix("quiet:")
                    .is_some_and(|h| h.parse::<u32>().is_ok_and(|h| h > 0))
        }
        Facet::Plan => one_of(&["has", "none"]),
        Facet::Size => one_of(&["S", "M", "L", "XL", "none"]),
        Facet::Priority => one_of(&["0", "1", "2", "3", "4"]),
        Facet::Link => one_of(&["pr", "ticket", "chat", "thread", "none"]),
        Facet::Project => {
            value == "none"
                || value
                    .parse::<i64>()
                    .is_ok_and(|id| facts.projects.iter().any(|p| p.id == id))
        }
        Facet::Area => {
            value == "none"
                || value
                    .parse::<i64>()
                    .is_ok_and(|id| facts.areas.contains_key(&id))
        }
        Facet::Goal => {
            value == "none"
                || value
                    .parse::<i64>()
                    .is_ok_and(|id| facts.goals.contains_key(&id))
        }
        Facet::Hut => value == "none" || facts.huts.contains_key(value),
        _ => false,
    }
}

/// Validates and decodes a model JSON answer into a [`ParsedFilter`].
///
/// Any chip with an unknown facet or value is dropped and its source words are moved into `rest`.
#[must_use]
pub fn from_model(answer: &str, facts: &Facts) -> Option<ParsedFilter> {
    let start = answer.find('{')?;
    let end = answer.rfind('}')?;
    let parsed: ModelAnswer = serde_json::from_str(answer.get(start..=end)?).ok()?;
    let mut rest: Vec<String> = words_of(&parsed.rest);
    let mut chips = Vec::new();
    for chip in parsed.chips {
        let facet = Facet::from(chip.facet.as_str());
        let ok = facet.is_known()
            && !chip.values.is_empty()
            && chip.values.iter().all(|v| known(&facet, v, facts));
        if ok {
            let label = if chip.label.trim().is_empty() {
                facet.label().to_owned()
            } else {
                chip.label.trim().to_owned()
            };
            chips.push(ParsedChip {
                facet,
                values: chip.values,
                label,
                from: chip.from,
            });
        } else {
            rest.extend(words_of(&chip.from));
        }
    }
    let rest = rest.join(" ");
    Some(ParsedFilter {
        filter: filter_of(&chips, &rest),
        chips,
        rest,
        source: ParseSource::Model,
        unsure: parsed.unsure,
    })
}

/// Structured fields extracted from a quick-capture task line by [`parse_capture`].
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct ParsedCapture {
    /// Cleaned task title with recognized inline directives stripped.
    pub title: String,
    /// Extracted owner (`owner` / `assistant`), when specified.
    pub owner: Option<String>,
    /// Extracted priority (`1` urgent .. `4` low), when specified.
    pub priority: Option<i32>,
    /// Extracted rough size (`S`, `M`, `L`, `XL`), when specified.
    pub size: Option<String>,
    /// Extracted due date (`YYYY-MM-DD`), when specified.
    pub due: Option<Date>,
    /// Whether the extracted deadline is marked hard.
    pub hard: bool,
    /// Whether the task is pinned to Today.
    pub today: bool,
    /// Matched project id from `facts.projects`, when found.
    pub project_id: Option<i64>,
    /// Matched project display name, when found.
    pub project_name: Option<String>,
    /// Matched goal id from `facts.goals`, when found.
    pub goal_id: Option<i64>,
    /// Matched area id from `facts.areas`, when found.
    pub area_id: Option<i64>,
    /// Unmatched `#tag` labels preserved in order of appearance.
    pub tags: Vec<String>,
}

impl ParsedCapture {
    /// Returns [`Self::owner`] parsed into a core [`Owner`].
    #[must_use]
    pub fn parsed_owner(&self) -> Option<Owner> {
        self.owner.as_deref().and_then(Owner::parse)
    }

    /// Returns [`Self::size`] parsed into a core [`Size`].
    #[must_use]
    pub fn parsed_size(&self) -> Option<Size> {
        self.size.as_deref().and_then(Size::parse)
    }
}

fn normalize_slug(raw: &str) -> String {
    raw.trim()
        .to_ascii_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .split('-')
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join("-")
}

fn parse_weekday(word: &str) -> Option<Weekday> {
    match word {
        "mon" | "monday" => Some(Weekday::Monday),
        "tue" | "tues" | "tuesday" => Some(Weekday::Tuesday),
        "wed" | "wednesday" => Some(Weekday::Wednesday),
        "thu" | "thur" | "thurs" | "thursday" => Some(Weekday::Thursday),
        "fri" | "friday" => Some(Weekday::Friday),
        "sat" | "saturday" => Some(Weekday::Saturday),
        "sun" | "sunday" => Some(Weekday::Sunday),
        _ => None,
    }
}

fn next_weekday(today: Date, target: Weekday) -> Option<Date> {
    let current = today.weekday().to_monday_zero_offset();
    let want = target.to_monday_zero_offset();
    let mut delta = i32::from(want) - i32::from(current);
    if delta <= 0 {
        delta += 7;
    }
    today.checked_add(i64::from(delta).days()).ok()
}

fn parse_date_expr(raw: &str, today: Date) -> Option<Date> {
    let lower = raw.trim().to_ascii_lowercase();
    if let Ok(date) = lower.parse::<Date>() {
        return Some(date);
    }
    match lower.as_str() {
        "today" => Some(today),
        "tomorrow" | "tmrw" => today.checked_add(1.days()).ok(),
        "week" | "next-week" | "nextweek" => today.checked_add(7.days()).ok(),
        other => {
            if let Some(days) = other
                .strip_prefix('+')
                .and_then(|s| s.strip_suffix('d').unwrap_or(s).parse::<i64>().ok())
                .filter(|d| (0..=3_650).contains(d))
            {
                return today.checked_add(days.days()).ok();
            }
            parse_weekday(other).and_then(|wd| next_weekday(today, wd))
        }
    }
}

fn parse_priority_word(raw: &str) -> Option<i32> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "1" | "p1" | "!1" | "!urgent" | "urgent" => Some(1),
        "2" | "p2" | "!2" | "!high" | "high" => Some(2),
        "3" | "p3" | "!3" | "!medium" | "medium" | "med" => Some(3),
        "4" | "p4" | "!4" | "!low" | "low" => Some(4),
        _ => None,
    }
}

fn parse_size_word(raw: &str) -> Option<Size> {
    match raw.trim().to_ascii_uppercase().as_str() {
        "S" | "SMALL" => Some(Size::S),
        "M" | "MEDIUM" | "MED" => Some(Size::M),
        "L" | "LARGE" => Some(Size::L),
        "XL" | "XLARGE" => Some(Size::Xl),
        _ => None,
    }
}

fn parse_owner_word(raw: &str) -> Option<Owner> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "me" | "mine" | "owner" | "human" => Some(Owner::Person),
        "assistant" | "ember" | "agent" => Some(Owner::Assistant),
        _ => None,
    }
}

fn match_project(value: &str, facts: &Facts) -> Option<(i64, String)> {
    if let Ok(id) = value.parse::<i64>() {
        return facts.project(id).map(|p| (p.id, p.name.clone()));
    }
    let needle = normalize_slug(value);
    if needle.is_empty() {
        return None;
    }
    facts
        .projects
        .iter()
        .find(|p| normalize_slug(&p.name) == needle)
        .map(|p| (p.id, p.name.clone()))
}

fn match_named_id(value: &str, map: &BTreeMap<i64, String>) -> Option<i64> {
    if let Ok(id) = value.parse::<i64>() {
        return map.contains_key(&id).then_some(id);
    }
    let needle = normalize_slug(value);
    if needle.is_empty() {
        return None;
    }
    map.iter()
        .find(|(_, name)| normalize_slug(name) == needle)
        .map(|(&id, _)| id)
}

/// Parses quick-capture task text into a cleaned title plus structured attributes.
///
/// Recognized inline directives (case-insensitive):
/// - Priority: `p1`..`p4`, `!1`..`!4`, `!urgent`/`!high`/`!medium`/`!low`, `priority:<level>`
/// - Owner: `@me`, `@owner`, `@assistant`, `@ember`, `owner:<who>`
/// - Size: `size:S|M|L|XL`
/// - Today: `#today`, `@today`, `!today`
/// - Due date: `due:<date>`, `by:<date>`, `hard-due:<date>`, `@YYYY-MM-DD` (supports ISO dates,
///   `today`, `tomorrow`, `next-week`, `+Nd`, and weekday names)
/// - Hard deadline flag: `!hard`, `hard:true`
/// - Project: `project:<id-or-slug>`, `#<project-slug>`
/// - Goal: `goal:<id-or-slug>`
/// - Area: `area:<id-or-slug>`
/// - Unmatched `#<tag>` tokens are recorded in [`ParsedCapture::tags`].
#[must_use]
pub fn parse_capture(text: &str, facts: &Facts) -> ParsedCapture {
    let today = facts.today();
    let mut out = ParsedCapture::default();
    let mut title_parts: Vec<&str> = Vec::new();

    for token in text.split_whitespace() {
        let lower = token.to_ascii_lowercase();
        if apply_capture_directive(token, &lower, today, facts, &mut out) {
            continue;
        }
        title_parts.push(token);
    }

    out.title = title_parts.join(" ");
    out
}

fn apply_capture_directive(
    token: &str,
    lower: &str,
    today: Date,
    facts: &Facts,
    out: &mut ParsedCapture,
) -> bool {
    if matches!(lower, "#today" | "@today" | "!today") {
        out.today = true;
        return true;
    }
    if matches!(lower, "!hard" | "hard:true") {
        out.hard = true;
        return true;
    }
    if let Some(priority) = parse_priority_directive(lower) {
        out.priority = Some(priority);
        return true;
    }
    if let Some(val) = lower.strip_prefix("size:")
        && let Some(size) = parse_size_word(val)
    {
        out.size = Some(size.as_str().to_owned());
        return true;
    }
    if let Some(val) = lower
        .strip_prefix("owner:")
        .or_else(|| lower.strip_prefix('@'))
        && let Some(owner) = parse_owner_word(val)
    {
        out.owner = Some(owner.as_str().to_owned());
        return true;
    }
    if apply_due_directive(lower, today, out) {
        return true;
    }
    apply_scope_or_tag_directive(token, lower, facts, out)
}

fn parse_priority_directive(lower: &str) -> Option<i32> {
    if let Some(val) = lower.strip_prefix("priority:") {
        return parse_priority_word(val);
    }
    if matches!(
        lower,
        "p1" | "p2"
            | "p3"
            | "p4"
            | "!1"
            | "!2"
            | "!3"
            | "!4"
            | "!urgent"
            | "!high"
            | "!medium"
            | "!low"
    ) {
        return parse_priority_word(lower);
    }
    None
}

fn apply_due_directive(lower: &str, today: Date, out: &mut ParsedCapture) -> bool {
    if let Some(val) = lower.strip_prefix("hard-due:")
        && let Some(date) = parse_date_expr(val, today)
    {
        out.due = Some(date);
        out.hard = true;
        return true;
    }
    if let Some(val) = lower
        .strip_prefix("due:")
        .or_else(|| lower.strip_prefix("by:"))
        && let Some(date) = parse_date_expr(val, today)
    {
        out.due = Some(date);
        return true;
    }
    if let Some(val) = lower.strip_prefix('@')
        && let Ok(date) = val.parse::<Date>()
    {
        out.due = Some(date);
        return true;
    }
    false
}

fn apply_scope_or_tag_directive(
    token: &str,
    lower: &str,
    facts: &Facts,
    out: &mut ParsedCapture,
) -> bool {
    if let Some(val) = lower.strip_prefix("project:")
        && let Some((id, name)) = match_project(val, facts)
    {
        out.project_id = Some(id);
        out.project_name = Some(name);
        return true;
    }
    if let Some(val) = lower.strip_prefix("goal:")
        && let Some(id) = match_named_id(val, &facts.goals)
    {
        out.goal_id = Some(id);
        return true;
    }
    if let Some(val) = lower.strip_prefix("area:")
        && let Some(id) = match_named_id(val, &facts.areas)
    {
        out.area_id = Some(id);
        return true;
    }
    if let Some(raw_tag) = token.strip_prefix('#').filter(|s| !s.is_empty()) {
        if out.project_id.is_none()
            && let Some((id, name)) = match_project(raw_tag, facts)
        {
            out.project_id = Some(id);
            out.project_name = Some(name);
            return true;
        }
        let norm_tag = normalize_slug(raw_tag);
        if !norm_tag.is_empty() && !out.tags.contains(&norm_tag) {
            out.tags.push(norm_tag);
        }
        return true;
    }
    false
}

#[cfg(test)]
mod tests {
    use jiff::civil::date;

    use super::*;
    use crate::domain::filter::ProjectFact;

    fn facts() -> Facts {
        Facts {
            now: "2026-11-28T12:00:00Z".parse().unwrap(),
            zone: jiff::tz::TimeZone::UTC,
            projects: vec![
                ProjectFact {
                    id: 1,
                    name: "Garden".to_owned(),
                    resting: false,
                    goal: None,
                },
                ProjectFact {
                    id: 2,
                    name: "Big Website".to_owned(),
                    resting: false,
                    goal: None,
                },
            ],
            areas: BTreeMap::from([(9, "Checkout".to_owned())]),
            goals: BTreeMap::from([(5, "Garden".to_owned()), (8, "Ship Launch".to_owned())]),
            huts: BTreeMap::from([("pc".to_owned(), "Pc".to_owned())]),
        }
    }

    fn chips(parsed: &ParsedFilter) -> Vec<(String, Vec<String>)> {
        parsed
            .chips
            .iter()
            .map(|c| (c.facet.as_str().to_owned(), c.values.clone()))
            .collect()
    }

    #[test]
    fn known_words_become_chips_and_leftovers_stay_text() {
        let parsed = parse_query_text("big website blocked this week sign-in", &facts());
        assert_eq!(
            chips(&parsed),
            [
                ("project".to_owned(), vec!["2".to_owned()]),
                ("state".to_owned(), vec!["blocked".to_owned()]),
                (
                    "deadline".to_owned(),
                    vec!["overdue".to_owned(), "today".to_owned(), "week".to_owned()]
                ),
            ]
        );
        assert_eq!(parsed.rest, "sign-in");
        assert_eq!(parsed.filter.text, "sign-in");
        assert_eq!(parsed.source, ParseSource::Keywords);

        let me = parse_query_text("tasks waiting on me", &facts());
        assert_eq!(
            chips(&me),
            [("state".to_owned(), vec!["needs_you".to_owned()])]
        );
        assert_eq!(me.rest, "");
    }

    #[test]
    fn ambiguous_name_is_left_as_word_and_reported_unsure() {
        let parsed = parse_query_text("garden blocked", &facts());
        assert_eq!(
            chips(&parsed),
            [("state".to_owned(), vec!["blocked".to_owned()])]
        );
        assert_eq!(parsed.rest, "garden");
        assert_eq!(parsed.unsure, ["garden (project or goal)"]);
    }

    #[test]
    fn model_answer_keeps_only_known_chips() {
        let answer = r#"Here: ```json
            {"chips":[{"facet":"project","values":["2"],"label":"Big Website","from":"website"},
                      {"facet":"state","values":["sleepy"],"from":"sleepy"},
                      {"facet":"hut","values":["pc"],"from":"on the pc"}],
             "rest":"login","unsure":[]}```"#;
        let parsed = from_model(answer, &facts()).unwrap();
        assert_eq!(
            chips(&parsed),
            [
                ("project".to_owned(), vec!["2".to_owned()]),
                ("hut".to_owned(), vec!["pc".to_owned()]),
            ]
        );
        assert_eq!(parsed.rest, "login sleepy");
        assert_eq!(parsed.source, ParseSource::Model);
        assert!(from_model("I can't help with that", &facts()).is_none());
    }

    #[test]
    fn parse_capture_extracts_directives_and_cleans_title() {
        let captured = parse_capture(
            "Fix checkout latency p1 @me size:L due:tomorrow !hard #today #big-website goal:ship-launch area:checkout #perf",
            &facts(),
        );
        assert_eq!(captured.title, "Fix checkout latency");
        assert_eq!(captured.priority, Some(1));
        assert_eq!(captured.parsed_owner(), Some(Owner::Person));
        assert_eq!(captured.parsed_size(), Some(Size::L));
        assert_eq!(captured.due, Some(date(2026, 11, 29)));
        assert!(captured.hard);
        assert!(captured.today);
        assert_eq!(captured.project_id, Some(2));
        assert_eq!(captured.project_name.as_deref(), Some("Big Website"));
        assert_eq!(captured.goal_id, Some(8));
        assert_eq!(captured.area_id, Some(9));
        assert_eq!(captured.tags, vec!["perf"]);
    }

    #[test]
    fn parse_capture_handles_relative_dates_weekdays_and_assistant_owner() {
        // 2026-11-28 is a Saturday; next Monday is 2026-11-30.
        let monday = parse_capture("Draft release notes @assistant due:mon size:s", &facts());
        assert_eq!(monday.title, "Draft release notes");
        assert_eq!(monday.parsed_owner(), Some(Owner::Assistant));
        assert_eq!(monday.parsed_size(), Some(Size::S));
        assert_eq!(monday.due, Some(date(2026, 11, 30)));

        let plus = parse_capture("Renew cert hard-due:+3d !high", &facts());
        assert_eq!(plus.title, "Renew cert");
        assert_eq!(plus.priority, Some(2));
        assert_eq!(plus.due, Some(date(2026, 12, 1)));
        assert!(plus.hard);
    }
}
