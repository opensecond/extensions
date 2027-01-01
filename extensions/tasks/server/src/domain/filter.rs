//! Pure task filter evaluation, facet counting, and sorting engine.
//!
//! Operates strictly on [`Issue`], [`TaskFilter`], [`TaskSort`], and caller-supplied [`Facts`]
//! with zero database or server dependencies.

use std::cmp::Ordering;
use std::collections::{BTreeMap, BTreeSet};

use jiff::Timestamp;
use jiff::civil::Date;
use jiff::tz::TimeZone;
use opensecond_api::ids::{AreaId, GoalId, ProjectId, RoomId, TaskId};
use opensecond_api::task_filter::{
    Facet, FacetCounts, FacetValue, TaskFilter, TaskSort, TaskState, TaskView,
};
use opensecond_api::task_live::LiveState;
use opensecond_api::task_plan::StepState;
use opensecond_api::tasks::{Decision, Issue, Landed, TaskSize, TaskStatus};
use opensecond_core::SpaceId;
use opensecond_core::task::Task;

use super::working::{is_actionable_failure, is_system_start_failure_issue};
use super::{day_to_api, parse_api_day, parse_api_timestamp, timestamp_to_api};

/// How long a live run may go without moving before it counts as stuck.
pub const STUCK_HOURS: i64 = 6;

/// External context needed by the filter and parser rules besides the tasks themselves.
#[derive(Debug, Clone)]
pub struct Facts {
    /// Reference timestamp ("now").
    pub now: Timestamp,
    /// Time zone used to compute calendar days.
    pub zone: TimeZone,
    /// Projects in display order: id, name, resting (paused/archived), and linked goal.
    pub projects: Vec<ProjectFact>,
    /// Area names keyed by area id.
    pub areas: BTreeMap<i64, String>,
    /// Goal names keyed by goal id.
    pub goals: BTreeMap<i64, String>,
    /// Machine/hut display names keyed by machine id.
    pub huts: BTreeMap<String, String>,
}

/// A project as the filter and query parser rules see it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProjectFact {
    /// Project identifier.
    pub id: i64,
    /// Project display name.
    pub name: String,
    /// Whether the project is paused or archived (its open tasks wait off the default list).
    pub resting: bool,
    /// Optional goal id served by this project.
    pub goal: Option<i64>,
}

impl Facts {
    /// Returns today's calendar date in [`Self::zone`].
    #[must_use]
    pub fn today(&self) -> Date {
        self.now.to_zoned_datetime(self.zone.clone()).date()
    }

    /// Looks up a project fact by id.
    #[must_use]
    pub fn project(&self, id: i64) -> Option<&ProjectFact> {
        self.projects.iter().find(|p| p.id == id)
    }
}

/// A task paired with link-kind and machine metadata not stored directly on [`Issue`].
#[derive(Debug, Clone)]
pub struct Candidate {
    /// Contract-shaped task.
    pub issue: Issue,
    /// Linked item kinds (`thread`, `ticket`, `chat`, `pr`).
    pub links: BTreeSet<String>,
    /// Machines hosting the task's linked threads.
    pub huts: BTreeSet<String>,
}

impl Candidate {
    /// Wraps a core [`Task`] into a [`Candidate`] with empty links and huts.
    #[must_use]
    pub fn from_task(task: &Task, project_name: Option<String>) -> Self {
        Self {
            issue: task_to_issue(task, project_name),
            links: BTreeSet::new(),
            huts: BTreeSet::new(),
        }
    }
}

/// Converts a core [`Task`] into a baseline [`Issue`] suitable for pure filtering and sorting.
#[must_use]
pub fn task_to_issue(t: &Task, project_name: Option<String>) -> Issue {
    let count = |n: Option<i64>| n.and_then(|v| u32::try_from(v).ok());
    let decision = t
        .decision
        .as_deref()
        .and_then(|raw| serde_json::from_str::<Decision>(raw).ok());
    let mut issue = Issue {
        id: TaskId::new(t.id.get()),
        key: t.key(),
        title: t.title.clone(),
        owner: t.owner.as_str().to_owned(),
        status: TaskStatus::from(t.status.as_str()),
        goal: t.goal.map(|g| GoalId::new(g.get())),
        project: project_name.or_else(|| t.project.clone()),
        pid: t.pid.map(|p| ProjectId::new(p.get())),
        priority: t.priority,
        due: t.due.map(day_to_api),
        today: t.today,
        decide_by: t.decide_by.map(day_to_api),
        decision,
        action: t.action.clone(),
        updated: timestamp_to_api(t.updated),
        done_at: t.done_at.map(timestamp_to_api),
        parent: t.parent.map(|p| TaskId::new(p.get())),
        artifacts: Vec::new(),
        deadline: None,
        hard_deadline: false,
        score: 0.0,
        body: t.body.clone(),
        hard: t.hard,
        size: t.size.map(|s| TaskSize::from(s.as_str())),
        parked_until: t.parked_until.clone(),
        created: Some(timestamp_to_api(t.created)),
        last: t.last.clone(),
        progress: count(t.progress),
        total: count(t.total),
        unit: t.unit.clone(),
        sub: None,
        tracked: t.tracked,
        eta: t.eta.clone(),
        ultra: t.ultra,
        model: t.model.clone(),
        agents: None,
        live: None,
        area: t.area.map(|a| AreaId::new(a.get())),
        kind: t.finding.then(|| "finding".to_owned()),
        landed: t.landed.map(|l| Landed::from(l.as_str())),
        fixed_by: t.fixed_by.map(|f| TaskId::new(f.get())),
        requested: None,
        requested_by: None,
        send: None,
        plan: None,
        section: None,
        thread_room: None,
        agent: None,
        assignee_agent_id: t.assignee_agent_id.as_ref().map(|a| a.as_str().to_owned()),
        space_id: t.space.map(SpaceId::get),
        channel_id: t.room.map(|r| RoomId::new(r.get())),
    };
    issue.section = Some(state_of(&issue));
    issue
}

/// A task profiled for filtering: its canonical section, last movement timestamp, and facet values.
#[derive(Debug, Clone)]
pub struct Profiled {
    /// Underlying task DTO.
    pub issue: Issue,
    /// Canonical list section.
    pub state: TaskState,
    /// Latest movement timestamp across task, plan, and live run.
    pub last: Option<Timestamp>,
    /// Whole hours elapsed since `last` (`i64::MAX` when unknown).
    pub quiet_hours: i64,
    values: BTreeMap<&'static str, Vec<String>>,
}

/// Whether its plan is stuck: it names a blocker, or the step it is on is blocked.
fn plan_blocked(task: &Issue) -> bool {
    task.plan.as_ref().is_some_and(|p| {
        p.blocker.is_some()
            || p.current
                .as_ref()
                .is_some_and(|c| c.state == StepState::Blocked)
    })
}

/// Derives the single canonical [`TaskState`] section for `task`.
///
/// Order of precedence: archived, done, needs you (excluding system start failures and
/// agent-owned asks without explicit owner decision cards), running, actionable failure, blocked,
/// waiting on others, idle, not started.
#[must_use]
pub fn state_of(task: &Issue) -> TaskState {
    match task.status {
        TaskStatus::Canceled => return TaskState::Archived,
        TaskStatus::Done => return TaskState::Done,
        TaskStatus::Waiting if is_system_start_failure_issue(task) => {
            return TaskState::WaitingOthers;
        }
        TaskStatus::Waiting if task.agent.is_some() && task.decision.is_none() => {
            return TaskState::WaitingOthers;
        }
        TaskStatus::Waiting => return TaskState::NeedsYou,
        _ => {}
    }
    let live = task.live.as_ref();
    if matches!(
        live.map(|l| &l.state),
        Some(LiveState::Running | LiveState::Queued)
    ) {
        return TaskState::Running;
    }
    if is_actionable_failure(task) {
        return TaskState::NeedsYou;
    }
    let blocked = plan_blocked(task);
    let said_blocked = live
        .is_some_and(|l| l.blocked && matches!(l.state, LiveState::Between | LiveState::Stalled));
    if blocked || said_blocked {
        return TaskState::Blocked;
    }
    match live.map(|l| &l.state) {
        Some(LiveState::Waiting) if is_system_start_failure_issue(task) => TaskState::WaitingOthers,
        Some(LiveState::Waiting) if task.agent.is_some() && task.decision.is_none() => {
            TaskState::WaitingOthers
        }
        Some(LiveState::Waiting) => TaskState::NeedsYou,
        Some(LiveState::Scheduled | LiveState::Held | LiveState::Parked | LiveState::Between) => {
            TaskState::WaitingOthers
        }
        Some(LiveState::Stalled) if live.is_some_and(|l| l.waiting_on.is_some()) => {
            TaskState::WaitingOthers
        }
        _ if task.parked_until.is_some() => TaskState::WaitingOthers,
        _ => {
            let ran = live.is_some_and(|l| l.run.is_some() || l.last.is_some());
            if ran {
                TaskState::Idle
            } else {
                TaskState::NotStarted
            }
        }
    }
}

/// When anything last moved on a task: the task itself, its plan, or its live run.
fn last_moved(task: &Issue) -> Option<Timestamp> {
    let live = task.live.as_ref();
    [
        parse_api_timestamp(&task.updated),
        task.plan
            .as_ref()
            .and_then(|p| p.updated.as_ref())
            .and_then(parse_api_timestamp),
        live.and_then(|l| l.since.as_ref())
            .and_then(parse_api_timestamp),
        live.and_then(|l| l.run.as_ref())
            .and_then(|r| r.started.as_ref())
            .and_then(parse_api_timestamp),
    ]
    .into_iter()
    .flatten()
    .max()
}

fn bucket(days: i64) -> &'static str {
    match days {
        ..0 => "overdue",
        0 => "today",
        1..=6 => "week",
        7..=30 => "month",
        _ => "later",
    }
}

/// Computes every facet value for a task candidate against `facts`.
#[must_use]
#[expect(clippy::too_many_lines, reason = "one block per facet")]
pub fn profile(c: Candidate, facts: &Facts) -> Profiled {
    let task = &c.issue;
    let state = state_of(task);
    let today = facts.today();
    let last = last_moved(task);
    let quiet_hours = last.map_or(i64::MAX, |l| facts.now.duration_since(l).as_hours());
    let mut values: BTreeMap<&'static str, Vec<String>> = BTreeMap::new();
    let mut put = |facet: &'static str, value: String| values.entry(facet).or_default().push(value);
    put("state", state.as_str().to_owned());
    put(
        "project",
        task.pid
            .map_or_else(|| "none".to_owned(), |p| p.get().to_string()),
    );
    put(
        "area",
        task.area
            .map_or_else(|| "none".to_owned(), |a| a.get().to_string()),
    );
    put(
        "owner",
        if task.owner == opensecond_core::task::wire::PERSON {
            "mine"
        } else {
            "ember"
        }
        .to_owned(),
    );
    let own = task.due.as_ref().and_then(parse_api_day);
    let deadline = own.or_else(|| task.deadline.as_ref().and_then(parse_api_day));
    match deadline {
        Some(d) => {
            put("deadline", bucket((d - today).get_days().into()).to_owned());
            let hard = if own.is_some() {
                task.hard
            } else {
                task.hard_deadline
            };
            put("hard", if hard { "hard" } else { "soft" }.to_owned());
        }
        None => put("deadline", "none".to_owned()),
    }
    if state == TaskState::NeedsYou {
        let resting = task
            .pid
            .and_then(|p| facts.project(p.get()))
            .is_some_and(|p| p.resting);
        let when = match task.decide_by.as_ref().and_then(parse_api_day) {
            _ if resting => "later",
            None => "week",
            Some(d) => match bucket((d - today).get_days().into()) {
                "overdue" => "today",
                other => other,
            },
        };
        put("decide", when.to_owned());
    }
    let goal = task.goal.map(GoalId::get).or_else(|| {
        task.pid
            .and_then(|p| facts.project(p.get()))
            .and_then(|p| p.goal)
    });
    put(
        "goal",
        goal.map_or_else(|| "none".to_owned(), |g| g.to_string()),
    );
    let live = task.live.as_ref();
    match live.and_then(|l| l.run.as_ref()) {
        Some(run) => put("hut", run.machine.as_str().to_owned()),
        None if c.huts.is_empty() => put("hut", "none".to_owned()),
        None => {
            for hut in &c.huts {
                put("hut", hut.clone());
            }
        }
    }
    let open = state.is_open();
    if let Some(l) = last {
        let moved = l.to_zoned_datetime(facts.zone.clone()).date();
        if moved == today {
            put("fresh", "today".to_owned());
        }
        if facts.now.duration_since(l).as_hours() < 24 * 7 {
            put("fresh", "week".to_owned());
        }
    }
    let live_run = matches!(
        live.map(|l| &l.state),
        Some(LiveState::Running | LiveState::Queued)
    );
    if open && !live_run {
        put("fresh", "stale".to_owned());
    }
    let alarm = live.is_some_and(|l| l.alarm);
    let blocked = state == TaskState::Blocked || plan_blocked(task);
    if open && (blocked || alarm || (live_run && quiet_hours >= STUCK_HOURS)) {
        put("fresh", "stuck".to_owned());
    }
    let planned = task.plan.as_ref().is_some_and(|p| p.total > 0);
    put("plan", if planned { "has" } else { "none" }.to_owned());
    put(
        "size",
        task.size
            .as_ref()
            .map_or_else(|| "none".to_owned(), |s| s.as_str().to_owned()),
    );
    put("priority", task.priority.clamp(0, 4).to_string());
    if c.links.is_empty() {
        put("link", "none".to_owned());
    } else {
        for kind in &c.links {
            put("link", kind.clone());
        }
    }
    Profiled {
        issue: c.issue,
        state,
        last,
        quiet_hours,
        values,
    }
}

fn quiet_hours(value: &str) -> Option<i64> {
    value
        .strip_prefix("quiet:")
        .and_then(|h| h.trim().parse().ok())
}

impl Profiled {
    /// Returns the huts/machines associated with this task (`["none"]` when none).
    #[must_use]
    pub fn hut_values(&self) -> &[String] {
        self.values(&Facet::Hut)
    }

    /// Returns all computed values for `facet`.
    #[must_use]
    pub fn values(&self, facet: &Facet) -> &[String] {
        self.values.get(facet.as_str()).map_or(&[], Vec::as_slice)
    }

    fn has_any(&self, facet: &Facet, picked: &[String]) -> bool {
        if picked.is_empty() {
            return true;
        }
        let mine = self.values(facet);
        picked.iter().any(|value| {
            if *facet == Facet::Fresh
                && let Some(hours) = quiet_hours(value)
            {
                return self.state.is_open() && self.quiet_hours >= hours;
            }
            mine.contains(value)
        })
    }

    fn matches_text(&self, words: &[String], key: Option<i64>) -> bool {
        if words.is_empty() {
            return true;
        }
        if key == Some(self.issue.id.get()) {
            return true;
        }
        let title = self.issue.title.to_lowercase();
        let body = self
            .issue
            .body
            .as_deref()
            .unwrap_or_default()
            .to_lowercase();
        words.iter().all(|w| title.contains(w) || body.contains(w))
    }
}

fn text_of(filter: &TaskFilter) -> (Vec<String>, Option<i64>) {
    let words: Vec<String> = filter
        .text
        .split_whitespace()
        .map(str::to_lowercase)
        .collect();
    let key = match words.as_slice() {
        [one] => one
            .rsplit('-')
            .next()
            .and_then(|n| n.parse::<i64>().ok())
            .filter(|n| *n > 0),
        _ => None,
    };
    (words, key)
}

fn keeps(task: &Profiled, filter: &TaskFilter, skip: Option<&Facet>, facts: &Facts) -> bool {
    let (words, key) = text_of(filter);
    if !task.matches_text(&words, key) {
        return false;
    }
    let state_picked = !filter.values(&Facet::State).is_empty();
    if skip != Some(&Facet::State) && !state_picked && !task.state.is_open() {
        return false;
    }
    let project_picked = !filter.values(&Facet::Project).is_empty();
    if !project_picked && skip != Some(&Facet::Project) {
        let resting = task
            .issue
            .pid
            .and_then(|p| facts.project(p.get()))
            .is_some_and(|p| p.resting);
        if resting && task.state.is_open() {
            return false;
        }
    }
    filter
        .facets
        .iter()
        .filter(|p| Some(&p.facet) != skip)
        .all(|p| task.has_any(&p.facet, &p.values))
}

/// Filters `tasks` by `filter` and sorts them according to `sort`.
#[must_use]
pub fn apply<'a>(
    tasks: &'a [Profiled],
    filter: &TaskFilter,
    sort: &TaskSort,
    facts: &Facts,
) -> Vec<&'a Profiled> {
    let mut kept: Vec<&Profiled> = tasks
        .iter()
        .filter(|t| keeps(t, filter, None, facts))
        .collect();
    sort_tasks(&mut kept, sort, facts);
    kept
}

/// Counts how many tasks in `tasks` match `filter`.
#[must_use]
pub fn count(tasks: &[Profiled], filter: &TaskFilter, facts: &Facts) -> u32 {
    let n = tasks
        .iter()
        .filter(|t| keeps(t, filter, None, facts))
        .count();
    u32::try_from(n).unwrap_or(u32::MAX)
}

fn priority_rank(p: i32) -> i32 {
    if p <= 0 { 5 } else { p }
}

fn deadline_of(t: &Issue) -> Option<Date> {
    t.due
        .as_ref()
        .and_then(parse_api_day)
        .or_else(|| t.deadline.as_ref().and_then(parse_api_day))
}

fn sort_tasks(tasks: &mut [&Profiled], sort: &TaskSort, facts: &Facts) {
    let section = |t: &Profiled| {
        TaskState::LIST_ORDER
            .iter()
            .position(|s| *s == t.state)
            .unwrap_or(TaskState::LIST_ORDER.len())
    };
    let board = |a: &Profiled, b: &Profiled| {
        section(a)
            .cmp(&section(b))
            .then_with(|| b.issue.today.cmp(&a.issue.today))
            .then_with(|| b.issue.score.total_cmp(&a.issue.score))
            .then_with(|| priority_rank(a.issue.priority).cmp(&priority_rank(b.issue.priority)))
            .then_with(|| a.issue.id.cmp(&b.issue.id))
    };
    let by_deadline =
        |a: &Profiled, b: &Profiled| match (deadline_of(&a.issue), deadline_of(&b.issue)) {
            (Some(x), Some(y)) => x.cmp(&y),
            (Some(_), None) => Ordering::Less,
            (None, Some(_)) => Ordering::Greater,
            (None, None) => Ordering::Equal,
        };
    let project_place = |t: &Profiled| {
        t.issue
            .pid
            .and_then(|p| facts.projects.iter().position(|f| f.id == p.get()))
            .unwrap_or(usize::MAX)
    };
    match sort {
        TaskSort::Deadline => tasks.sort_by(|a, b| {
            by_deadline(a, b)
                .then_with(|| priority_rank(a.issue.priority).cmp(&priority_rank(b.issue.priority)))
                .then_with(|| board(a, b))
        }),
        TaskSort::Updated => tasks.sort_by(|a, b| b.last.cmp(&a.last).then_with(|| board(a, b))),
        TaskSort::Priority => tasks.sort_by(|a, b| {
            priority_rank(a.issue.priority)
                .cmp(&priority_rank(b.issue.priority))
                .then_with(|| by_deadline(a, b))
                .then_with(|| board(a, b))
        }),
        TaskSort::Project => tasks.sort_by(|a, b| {
            project_place(a)
                .cmp(&project_place(b))
                .then_with(|| board(a, b))
        }),
        _ => tasks.sort_by(|a, b| board(a, b)),
    }
}

#[expect(clippy::too_many_lines, reason = "one arm per facet")]
fn label(facet: &Facet, value: &str, facts: &Facts) -> String {
    let none = |what: &str| format!("No {what}");
    let named = |map: &BTreeMap<i64, String>, what: &str| {
        if value == "none" {
            return none(what);
        }
        value
            .parse::<i64>()
            .ok()
            .and_then(|id| map.get(&id).cloned())
            .unwrap_or_else(|| value.to_owned())
    };
    match facet {
        Facet::State => TaskState::from(value).label().to_owned(),
        Facet::Project => {
            if value == "none" {
                return none("project");
            }
            value
                .parse::<i64>()
                .ok()
                .and_then(|id| facts.project(id))
                .map_or_else(|| value.to_owned(), |p| p.name.clone())
        }
        Facet::Area => named(&facts.areas, "area"),
        Facet::Goal => named(&facts.goals, "goal"),
        Facet::Owner => match value {
            "mine" => "Mine".to_owned(),
            "ember" => "Ember's".to_owned(),
            other => other.to_owned(),
        },
        Facet::Deadline => match value {
            "overdue" => "Overdue",
            "today" => "Due today",
            "week" => "Due this week",
            "month" => "Due this month",
            "later" => "Due later",
            "none" => "No deadline",
            other => other,
        }
        .to_owned(),
        Facet::Hard => match value {
            "hard" => "Hard deadline",
            "soft" => "Soft deadline",
            other => other,
        }
        .to_owned(),
        Facet::Decide => match value {
            "today" => "Decide today",
            "week" => "Decide this week",
            "month" => "Decide this month",
            "later" => "Decide later",
            other => other,
        }
        .to_owned(),
        Facet::Hut => {
            if value == "none" {
                return "No hut".to_owned();
            }
            facts
                .huts
                .get(value)
                .cloned()
                .unwrap_or_else(|| value.to_owned())
        }
        Facet::Fresh => match (value, quiet_hours(value)) {
            (_, Some(h)) => format!("Quiet {h}h+"),
            ("today", _) => "Moved today".to_owned(),
            ("week", _) => "Moved this week".to_owned(),
            ("stale", _) => "No live run".to_owned(),
            ("stuck", _) => "Stuck".to_owned(),
            (other, _) => other.to_owned(),
        },
        Facet::Plan => match value {
            "has" => "Has a plan",
            "none" => "No plan",
            other => other,
        }
        .to_owned(),
        Facet::Size => {
            if value == "none" {
                "Not sized".to_owned()
            } else {
                format!("Size {value}")
            }
        }
        Facet::Priority => match value {
            "1" => "Urgent",
            "2" => "High",
            "3" => "Medium",
            "4" => "Low",
            "0" => "No priority",
            other => other,
        }
        .to_owned(),
        Facet::Link => match value {
            "pr" => "Pull request",
            "ticket" => "Ticket",
            "chat" => "Chat",
            "thread" => "Coding thread",
            "none" => "Not linked",
            other => other,
        }
        .to_owned(),
        _ => value.to_owned(),
    }
}

fn menu(facet: &Facet, facts: &Facts) -> Vec<String> {
    let words = |list: &[&str]| list.iter().map(|w| (*w).to_owned()).collect::<Vec<_>>();
    match facet {
        Facet::State => TaskState::LIST_ORDER
            .iter()
            .map(|s| s.as_str().to_owned())
            .collect(),
        Facet::Project => facts
            .projects
            .iter()
            .map(|p| p.id.to_string())
            .chain(["none".to_owned()])
            .collect(),
        Facet::Area => facts
            .areas
            .keys()
            .map(i64::to_string)
            .chain(["none".to_owned()])
            .collect(),
        Facet::Goal => facts
            .goals
            .keys()
            .map(i64::to_string)
            .chain(["none".to_owned()])
            .collect(),
        Facet::Owner => words(&["mine", "ember"]),
        Facet::Deadline => words(&["overdue", "today", "week", "month", "later", "none"]),
        Facet::Hard => words(&["hard", "soft"]),
        Facet::Decide => words(&["today", "week", "month", "later"]),
        Facet::Hut => facts
            .huts
            .keys()
            .cloned()
            .chain(["none".to_owned()])
            .collect(),
        Facet::Fresh => words(&["today", "week", "quiet:6", "stale", "stuck"]),
        Facet::Plan => words(&["has", "none"]),
        Facet::Size => words(&["S", "M", "L", "XL", "none"]),
        Facet::Priority => words(&["1", "2", "3", "4", "0"]),
        Facet::Link => words(&["pr", "ticket", "chat", "thread", "none"]),
        _ => Vec::new(),
    }
}

/// Computes per-facet value counts for `filter` over `tasks`.
#[must_use]
pub fn counts(tasks: &[Profiled], filter: &TaskFilter, facts: &Facts) -> Vec<FacetCounts> {
    Facet::ALL
        .iter()
        .map(|facet| {
            let picked = filter.values(facet);
            let pool: Vec<&Profiled> = tasks
                .iter()
                .filter(|t| keeps(t, filter, Some(facet), facts))
                .collect();
            let mut order = menu(facet, facts);
            if *facet == Facet::Fresh {
                for value in picked {
                    if quiet_hours(value).is_some() && !order.contains(value) {
                        order.retain(|v| quiet_hours(v).is_none());
                        order.insert(2, value.clone());
                    }
                }
            }
            for t in &pool {
                for value in t.values(facet) {
                    if !order.contains(value) {
                        order.push(value.clone());
                    }
                }
            }
            let state_picked = !filter.values(&Facet::State).is_empty();
            let values = order
                .into_iter()
                .filter_map(|value| {
                    let one = std::slice::from_ref(&value);
                    let n = pool
                        .iter()
                        .filter(|t| {
                            (*facet == Facet::State || state_picked || t.state.is_open())
                                && t.has_any(facet, one)
                        })
                        .count();
                    let n = u32::try_from(n).unwrap_or(u32::MAX);
                    (n > 0 || picked.contains(&value)).then(|| FacetValue {
                        label: label(facet, &value, facts),
                        value,
                        count: n,
                    })
                })
                .collect();
            FacetCounts {
                facet: facet.clone(),
                label: facet.label().to_owned(),
                values,
            }
        })
        .collect()
}

/// Returns the built-in smart views in canonical order.
#[must_use]
pub fn builtin_views() -> Vec<TaskView> {
    let view = |id: &str, name: &str, filter: TaskFilter, sort: Option<TaskSort>| TaskView {
        id: id.to_owned(),
        name: name.to_owned(),
        builtin: true,
        pinned: true,
        position: 0,
        filter,
        sort,
        count: 0,
        updated: None,
    };
    let f = TaskFilter::default;
    vec![
        view(
            "needs-today",
            "Needs you today",
            f().with(Facet::State, &["needs_you"])
                .with(Facet::Decide, &["today"]),
            Some(TaskSort::Deadline),
        ),
        view(
            "running",
            "Running now",
            f().with(Facet::State, &["running"]),
            Some(TaskSort::Updated),
        ),
        view(
            "stuck",
            "Stuck",
            f().with(Facet::Fresh, &["stuck"]),
            Some(TaskSort::Updated),
        ),
        view(
            "due-week",
            "Due this week",
            f().with(Facet::Deadline, &["overdue", "today", "week"]),
            Some(TaskSort::Deadline),
        ),
        view("mine", "Mine", f().with(Facet::Owner, &["mine"]), None),
        view(
            "done-recent",
            "Recently done",
            f().with(Facet::State, &["done"])
                .with(Facet::Fresh, &["week"]),
            Some(TaskSort::Updated),
        ),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: &str = "2026-11-28T12:00:00Z";

    fn facts() -> Facts {
        Facts {
            now: NOW.parse().unwrap(),
            zone: TimeZone::UTC,
            projects: vec![
                ProjectFact {
                    id: 1,
                    name: "Garden".to_owned(),
                    resting: false,
                    goal: Some(7),
                },
                ProjectFact {
                    id: 2,
                    name: "Website".to_owned(),
                    resting: false,
                    goal: None,
                },
                ProjectFact {
                    id: 3,
                    name: "Resting".to_owned(),
                    resting: true,
                    goal: None,
                },
            ],
            areas: BTreeMap::from([(4, "Beds".to_owned())]),
            goals: BTreeMap::from([(7, "Grow food".to_owned())]),
            huts: BTreeMap::from([("pc".to_owned(), "PC".to_owned())]),
        }
    }

    fn task(id: i64, extra: &serde_json::Value) -> Issue {
        let mut task = serde_json::json!({
            "id": id, "key": format!("K-{id}"), "title": format!("Task {id}"), "owner": "assistant",
            "status": "working", "goal": null, "project": null, "pid": null, "priority": 0,
            "due": null, "today": false, "decision": null, "action": null,
            "updated": "2026-11-28T11:00:00Z", "doneAt": null
        });
        if let (Some(task), Some(extra)) = (task.as_object_mut(), extra.as_object()) {
            task.extend(extra.clone());
        }
        serde_json::from_value(task).unwrap()
    }

    fn run(machine: &str, since: &str) -> serde_json::Value {
        serde_json::json!({
            "state": "running", "since": since, "alarm": false,
            "run": { "machine": machine, "thread": "t1", "worker": true, "started": since }
        })
    }

    fn profiled(list: Vec<(Issue, &[&str])>) -> Vec<Profiled> {
        let facts = facts();
        list.into_iter()
            .map(|(issue, links)| {
                profile(
                    Candidate {
                        issue,
                        links: links.iter().map(|l| (*l).to_owned()).collect(),
                        huts: BTreeSet::new(),
                    },
                    &facts,
                )
            })
            .collect()
    }

    fn ids(kept: &[&Profiled]) -> Vec<i64> {
        kept.iter().map(|t| t.issue.id.get()).collect()
    }

    fn count_of(counts: &[FacetCounts], facet: &Facet, value: &str) -> Option<u32> {
        counts
            .iter()
            .find(|c| &c.facet == facet)
            .and_then(|c| c.values.iter().find(|v| v.value == value))
            .map(|v| v.count)
    }

    #[test]
    fn each_task_has_exactly_one_state_and_live_run_wins_over_blocked_plan() {
        let blocked_running = task(
            1,
            &serde_json::json!({
                "live": run("pc", "2026-11-28T11:00:00Z"),
                "plan": { "done": 1, "total": 3, "blocker": "waits on review" }
            }),
        );
        assert_eq!(state_of(&blocked_running), TaskState::Running);
        let blocked_idle = task(
            12,
            &serde_json::json!({ "plan": { "done": 1, "total": 3, "blocker": "waits on review" } }),
        );
        assert_eq!(state_of(&blocked_idle), TaskState::Blocked);
        assert_eq!(
            state_of(&task(3, &serde_json::json!({ "status": "waiting" }))),
            TaskState::NeedsYou
        );
        assert_eq!(
            state_of(&task(
                6,
                &serde_json::json!({ "status": "waiting", "agent": "Example helper" })
            )),
            TaskState::WaitingOthers
        );
        assert_eq!(
            state_of(&task(4, &serde_json::json!({ "status": "done" }))),
            TaskState::Done
        );
        assert_eq!(
            state_of(&task(5, &serde_json::json!({ "status": "canceled" }))),
            TaskState::Archived
        );
    }

    #[test]
    fn facets_combine_and_resting_projects_require_explicit_selection() {
        let tasks = profiled(vec![
            (
                task(1, &serde_json::json!({ "pid": 1, "due": "2026-11-27" })),
                &[],
            ),
            (
                task(
                    2,
                    &serde_json::json!({ "pid": 1, "due": "2026-12-01", "hard": true }),
                ),
                &["pr"],
            ),
            (
                task(3, &serde_json::json!({ "pid": 2, "due": "2026-11-28" })),
                &[],
            ),
            (
                task(5, &serde_json::json!({ "pid": 3, "due": "2026-11-28" })),
                &[],
            ),
        ]);
        let facts = facts();
        let filter = TaskFilter::default()
            .with(Facet::Project, &["1"])
            .with(Facet::Deadline, &["overdue", "today", "week"]);
        assert_eq!(
            ids(&apply(&tasks, &filter, &TaskSort::Deadline, &facts)),
            [1, 2]
        );
        let due_today = TaskFilter::default().with(Facet::Deadline, &["today"]);
        assert_eq!(
            ids(&apply(&tasks, &due_today, &TaskSort::Board, &facts)),
            [3]
        );
        let resting = due_today.with(Facet::Project, &["3"]);
        assert_eq!(ids(&apply(&tasks, &resting, &TaskSort::Board, &facts)), [5]);
    }

    #[test]
    fn facet_counts_and_builtin_views_match_filter_rules() {
        let tasks = profiled(vec![
            (
                task(
                    1,
                    &serde_json::json!({ "pid": 1, "status": "waiting", "decideBy": "2026-11-28" }),
                ),
                &[],
            ),
            (
                task(2, &serde_json::json!({ "pid": 1, "live": run("pc", NOW) })),
                &[],
            ),
            (
                task(
                    3,
                    &serde_json::json!({ "pid": 2, "status": "done", "doneAt": "2026-11-27T10:00:00Z", "updated": "2026-11-27T10:00:00Z" }),
                ),
                &[],
            ),
            (
                task(
                    4,
                    &serde_json::json!({ "owner": "owner", "status": "todo" }),
                ),
                &[],
            ),
        ]);
        let facts = facts();
        let all = counts(&tasks, &TaskFilter::default(), &facts);
        assert_eq!(count_of(&all, &Facet::State, "done"), Some(1));
        assert_eq!(count_of(&all, &Facet::State, "running"), Some(1));
        let counted: BTreeMap<String, u32> = builtin_views()
            .into_iter()
            .map(|v| (v.id.clone(), count(&tasks, &v.filter, &facts)))
            .collect();
        assert_eq!(counted["needs-today"], 1);
        assert_eq!(counted["running"], 1);
        assert_eq!(counted["done-recent"], 1);
        assert_eq!(counted["mine"], 1);
    }

    #[test]
    fn sorts_by_deadline_priority_updated_and_project_and_matches_text_key() {
        let tasks = profiled(vec![
            (
                task(
                    1,
                    &serde_json::json!({ "pid": 2, "priority": 4, "due": "2026-12-05", "updated": "2026-11-28T09:00:00Z", "title": "Water tulips" }),
                ),
                &[],
            ),
            (
                task(
                    2,
                    &serde_json::json!({ "pid": 1, "priority": 1, "updated": "2026-11-28T10:00:00Z", "title": "Buy bulbs" }),
                ),
                &[],
            ),
            (
                task(
                    3,
                    &serde_json::json!({ "priority": 0, "due": "2026-11-29", "updated": "2026-11-28T11:00:00Z", "title": "Prune roses" }),
                ),
                &[],
            ),
        ]);
        let facts = facts();
        let all = TaskFilter::default();
        assert_eq!(
            ids(&apply(&tasks, &all, &TaskSort::Deadline, &facts)),
            [3, 1, 2]
        );
        assert_eq!(
            ids(&apply(&tasks, &all, &TaskSort::Priority, &facts)),
            [2, 1, 3]
        );
        assert_eq!(
            ids(&apply(&tasks, &all, &TaskSort::Updated, &facts)),
            [3, 2, 1]
        );
        assert_eq!(
            ids(&apply(&tasks, &all, &TaskSort::Project, &facts)),
            [2, 1, 3]
        );

        let key = TaskFilter {
            text: "K-2".to_owned(),
            ..TaskFilter::default()
        };
        assert_eq!(ids(&apply(&tasks, &key, &TaskSort::Board, &facts)), [2]);
    }
}
