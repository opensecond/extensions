//! Pure weekly report aggregation: completed tasks, decisions answered, active goals,
//! multi-week trend bucketing, and deterministic highlights.

use std::cmp::Ordering;
use std::collections::BTreeMap;

use jiff::tz::TimeZone;
use jiff::{SignedDuration, Timestamp};
use opensecond_api::ids::{GoalId as ApiGoalId, TaskId as ApiTaskId};
use opensecond_api::plan::{Concern, ReportDone, ReportGoal, ReportProject, WeekReport};
use opensecond_api::tasks::{Goal, Project, ProjectHealth};
use opensecond_core::SpaceId;
use opensecond_core::task::board::week_start;
use opensecond_core::task::compass::GoalIndex;
use opensecond_core::task::rollup::Family;
use opensecond_core::task::{GoalId, Task};
use serde::{Deserialize, Serialize};

use super::compass::served;
use super::timestamp_to_api;

/// Number of trailing weeks included in [`WeekReport::weeks`].
pub const REPORT_WEEKS: usize = 8;

/// Maximum number of completed top-level tasks listed in [`WeekReport::done`].
pub const MAX_REPORT_DONE: usize = 30;

/// Default hourly peer-deduplication window for report-mode sightings.
pub const REPORT_DEDUP_WINDOW: SignedDuration = SignedDuration::from_mins(60);

/// Pure record of a decision answered by the owner during the reporting window.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DecisionAnsweredInput {
    /// Backing task identifier.
    pub task_id: i64,
    /// Task title.
    pub title: String,
    /// Chosen answer or reply summary.
    pub choice: String,
    /// Timestamp when the decision was answered.
    pub answered_at: Timestamp,
    /// Optional goal id served by the task.
    pub goal_id: Option<i64>,
}

/// All pure inputs required to build a [`WeekReport`] and [`WeeklyReportSummary`].
#[derive(Clone, Debug)]
pub struct WeeklyReportInput<'a> {
    /// Reference timestamp ("now").
    pub now: Timestamp,
    /// Time zone used to determine the Sunday week boundary.
    pub zone: &'a TimeZone,
    /// Optional owner ultimate concern.
    pub concern: Option<Concern>,
    /// Earliest task creation timestamp in the workspace, if any.
    pub first_task_created: Option<Timestamp>,
    /// Completion timestamps across the last [`REPORT_WEEKS`] weeks.
    pub done_timestamps: &'a [Timestamp],
    /// Top-level tasks completed since this week's start (newest first).
    pub done_tasks_this_week: &'a [Task],
    /// Board projects with their computed weekly metrics.
    pub projects: &'a [Project],
    /// Ranked goals.
    pub goals: &'a [Goal],
    /// Goal link index for Space/Channel/subtree attribution.
    pub goal_index: &'a GoalIndex,
    /// Task parent-child hierarchy for ancestor subtree attribution.
    pub family: &'a Family,
    /// Space display names keyed by Space id.
    pub space_names: &'a BTreeMap<i64, String>,
    /// Decisions answered (filtered internally to the current week).
    pub decisions_answered: &'a [DecisionAnsweredInput],
}

/// Category of a deterministic weekly highlight line.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HighlightKind {
    /// Completed work volume or week-over-week comparison.
    Completed,
    /// Decisions answered by the owner this week.
    Decision,
    /// Goal momentum moved this week.
    GoalMomentum,
    /// Project health warning (at risk or late).
    ProjectHealth,
}

/// One concise weekly highlight entry.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeeklyHighlight {
    /// Highlight category.
    pub kind: HighlightKind,
    /// Concise human-readable highlight text.
    pub text: String,
}

/// Enriched weekly report combining the wire [`WeekReport`] with aggregate counters and
/// highlights.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeeklyReportSummary {
    /// Wire-compatible weekly report payload.
    pub report: WeekReport,
    /// Count of tasks completed in the current week.
    pub completed_this_week: u32,
    /// Count of tasks completed in the immediately preceding week.
    pub completed_last_week: u32,
    /// Count of decisions answered during the current week.
    pub decisions_answered_count: u32,
    /// Count of goals with at least one completed step this week.
    pub active_goals_count: u32,
    /// Deterministic highlights ordered by importance.
    pub highlights: Vec<WeeklyHighlight>,
}

/// Builds the wire-compatible [`WeekReport`] purely from [`WeeklyReportInput`].
#[must_use]
pub fn build_week_report(input: &WeeklyReportInput<'_>) -> WeekReport {
    let start = week_start(input.now, input.zone);
    let week = SignedDuration::from_hours(24 * 7);
    let mut weeks = vec![0_u32; REPORT_WEEKS];
    let mut starts = Vec::with_capacity(REPORT_WEEKS);
    let mut bounds = Vec::with_capacity(REPORT_WEEKS);
    for back in (0..REPORT_WEEKS).rev() {
        let from = start - week * i32::try_from(back).unwrap_or(0);
        bounds.push((from, from + week));
        starts.push(timestamp_to_api(from));
    }
    for &ts in input.done_timestamps {
        for (idx, (from, to)) in bounds.iter().enumerate() {
            if ts >= *from && ts < *to {
                weeks[idx] = weeks[idx].saturating_add(1);
                break;
            }
        }
    }

    let served_map = served(input.goal_index, input.family, input.done_tasks_this_week);
    let moves_goal = |t: &Task, goal: ApiGoalId| {
        served_map
            .get(&t.id)
            .is_some_and(|goals| goals.contains(&GoalId::new(goal.get())))
    };
    let project_of = |t: &Task| {
        t.pid
            .and_then(|pid| input.projects.iter().find(|p| p.id.get() == pid.get()))
    };

    let goals = input
        .goals
        .iter()
        .map(|g| ReportGoal {
            id: g.id,
            title: g.title.clone(),
            short: g.short.clone(),
            done: u32::try_from(
                input
                    .done_tasks_this_week
                    .iter()
                    .filter(|t| {
                        t.goal.is_some_and(|goal| goal.get() == g.id.get())
                            || project_of(t).is_some_and(|p| p.goal == Some(g.id))
                            || moves_goal(t, g.id)
                    })
                    .count(),
            )
            .unwrap_or(u32::MAX),
            projects: input
                .projects
                .iter()
                .filter(|p| p.goal == Some(g.id))
                .map(|p| ReportProject {
                    id: p.id,
                    name: p.name.clone(),
                    done_week: p.done_week,
                    open: p.open,
                    health: p.health.clone(),
                })
                .collect(),
        })
        .collect();

    let done = input
        .done_tasks_this_week
        .iter()
        .take(MAX_REPORT_DONE)
        .map(|t| ReportDone {
            id: ApiTaskId::new(t.id.get()),
            title: t.title.clone(),
            owner: t.owner.as_str().to_owned(),
            project: project_of(t).map(|p| p.name.clone()),
            space: t
                .space
                .map(SpaceId::get)
                .and_then(|sid| input.space_names.get(&sid).cloned()),
        })
        .collect();

    WeekReport {
        concern: input.concern.clone(),
        weeks,
        week_starts: Some(starts),
        since: input.first_task_created.map(timestamp_to_api),
        goals,
        done,
    }
}

/// Builds a [`WeeklyReportSummary`] including completed counts, decisions answered this week,
/// active goals moving, and concise highlights.
#[must_use]
pub fn build_weekly_summary(input: &WeeklyReportInput<'_>) -> WeeklyReportSummary {
    let report = build_week_report(input);
    let start = week_start(input.now, input.zone);
    let week_end = start + SignedDuration::from_hours(24 * 7);

    let completed_this_week = report.weeks.last().copied().unwrap_or(0);
    let completed_last_week = report
        .weeks
        .len()
        .checked_sub(2)
        .and_then(|idx| report.weeks.get(idx))
        .copied()
        .unwrap_or(0);

    let week_decisions: Vec<&DecisionAnsweredInput> = input
        .decisions_answered
        .iter()
        .filter(|d| d.answered_at >= start && d.answered_at < week_end)
        .collect();
    let decisions_answered_count = u32::try_from(week_decisions.len()).unwrap_or(u32::MAX);
    let active_goals_count =
        u32::try_from(report.goals.iter().filter(|g| g.done > 0).count()).unwrap_or(u32::MAX);

    let mut highlights = Vec::new();
    if completed_this_week > 0 {
        let comparison = match completed_this_week.cmp(&completed_last_week) {
            Ordering::Greater if completed_last_week > 0 => {
                format!(" (up from {completed_last_week} last week)")
            }
            Ordering::Less => format!(" (down from {completed_last_week} last week)"),
            _ => String::new(),
        };
        highlights.push(WeeklyHighlight {
            kind: HighlightKind::Completed,
            text: format!(
                "{completed_this_week} task{} completed this week{comparison}.",
                if completed_this_week == 1 { "" } else { "s" }
            ),
        });
    }
    if decisions_answered_count > 0 {
        highlights.push(WeeklyHighlight {
            kind: HighlightKind::Decision,
            text: format!(
                "{decisions_answered_count} decision{} answered this week.",
                if decisions_answered_count == 1 {
                    ""
                } else {
                    "s"
                }
            ),
        });
    }
    if let Some(top_goal) = report
        .goals
        .iter()
        .filter(|g| g.done > 0)
        .max_by_key(|g| g.done)
    {
        highlights.push(WeeklyHighlight {
            kind: HighlightKind::GoalMomentum,
            text: format!(
                "Goal \"{}\" moved forward with {} completed step{}.",
                top_goal.title,
                top_goal.done,
                if top_goal.done == 1 { "" } else { "s" }
            ),
        });
    }
    for project in input.projects {
        if matches!(
            project.health,
            Some(ProjectHealth::AtRisk | ProjectHealth::Late)
        ) {
            let status_word = if project.health == Some(ProjectHealth::Late) {
                "past deadline"
            } else {
                "at risk"
            };
            highlights.push(WeeklyHighlight {
                kind: HighlightKind::ProjectHealth,
                text: format!(
                    "Project \"{}\" is {status_word} with {} open task{}.",
                    project.name,
                    project.open,
                    if project.open == 1 { "" } else { "s" }
                ),
            });
        }
    }

    WeeklyReportSummary {
        report,
        completed_this_week,
        completed_last_week,
        decisions_answered_count,
        active_goals_count,
        highlights,
    }
}

/// Returns `true` when a report-mode sighting should be logged (never seen before or at least
/// `window` has elapsed since `last_seen`).
#[must_use]
pub fn should_log_report_sighting(
    last_seen: Option<Timestamp>,
    now: Timestamp,
    window: SignedDuration,
) -> bool {
    match last_seen {
        Some(prev) => now.duration_since(prev) >= window,
        None => true,
    }
}

#[cfg(test)]
mod tests {
    use opensecond_api::ids::ProjectId as ApiProjectId;
    use opensecond_api::plan::GoalWeek;
    use opensecond_api::tasks::{ProjectKind, ProjectStatus};
    use opensecond_core::task::compass::{GoalLink, LinkKind};
    use opensecond_core::task::{Owner, ProjectId, Status, TaskId};

    use super::*;

    fn ts(iso: &str) -> Timestamp {
        iso.parse().unwrap()
    }

    fn done_task(id: i64, title: &str, at: Timestamp) -> Task {
        Task {
            id: TaskId::new(id),
            title: title.to_owned(),
            body: None,
            owner: Owner::Assistant,
            status: Status::Done,
            goal: None,
            project: None,
            pid: None,
            hard: false,
            size: None,
            priority: 2,
            due: None,
            today: false,
            parked_until: None,
            decide_by: None,
            decision: None,
            action: None,
            created: at,
            updated: at,
            done_at: Some(at),
            last: None,
            parent: None,
            progress: None,
            total: None,
            unit: None,
            tracked: false,
            eta: None,
            ultra: false,
            model: None,
            area: None,
            finding: false,
            landed: None,
            fixed_by: None,
            runner: None,
            next: None,
            worker: None,
            session: None,
            requested: None,
            requested_by: None,
            verified_requester: None,
            space: None,
            room: None,
            assignee_agent_id: None,
            fence_token: 1,
        }
    }

    #[test]
    fn aggregates_weekly_report_decisions_goals_and_highlights() {
        let now = ts("2026-12-16T12:00:00Z"); // Wednesday of week starting Sun 2026-12-13
        let zone = TimeZone::UTC;

        let mut t1 = done_task(1, "Ship migration", ts("2026-12-15T10:00:00Z"));
        t1.pid = Some(ProjectId::new(10));
        t1.space = Some(SpaceId::new(5));
        let mut t2 = done_task(2, "Audit docs", ts("2026-12-14T10:00:00Z"));
        t2.space = Some(SpaceId::new(5));

        let done_ts = [
            ts("2026-12-15T10:00:00Z"),
            ts("2026-12-14T10:00:00Z"),
            ts("2026-12-08T10:00:00Z"), // last week
        ];
        let goals = [Goal {
            id: ApiGoalId::new(1),
            title: "Ship v1".to_owned(),
            why: "Launch".to_owned(),
            rank: 1,
            status: None,
            short: Some("v1".to_owned()),
            at: None,
            week: GoalWeek::default(),
            deadline: None,
            nudge_snoozed_until: None,
        }];
        let projects = [Project {
            id: ApiProjectId::new(10),
            name: "Core".to_owned(),
            goal: Some(ApiGoalId::new(1)),
            priority: 1,
            kind: ProjectKind::Deliverable,
            deadline: None,
            hard: true,
            status: ProjectStatus::Active,
            paused_until: None,
            open: 3,
            done_week: 1,
            health: Some(ProjectHealth::AtRisk),
            next: None,
            hours_left: 4.0,
        }];
        let index = GoalIndex::new(&[GoalLink {
            goal: GoalId::new(1),
            kind: LinkKind::Space,
            target: 5,
        }]);
        let family = Family::default();
        let spaces = BTreeMap::from([(5, "Product".to_owned())]);
        let decisions = [
            DecisionAnsweredInput {
                task_id: 1,
                title: "Pick DB schema".to_owned(),
                choice: "Option A".to_owned(),
                answered_at: ts("2026-12-15T09:00:00Z"),
                goal_id: Some(1),
            },
            DecisionAnsweredInput {
                task_id: 99,
                title: "Old decision".to_owned(),
                choice: "Skip".to_owned(),
                answered_at: ts("2026-12-01T09:00:00Z"),
                goal_id: None,
            },
        ];

        let summary = build_weekly_summary(&WeeklyReportInput {
            now,
            zone: &zone,
            concern: None,
            first_task_created: Some(ts("2026-10-01T00:00:00Z")),
            done_timestamps: &done_ts,
            done_tasks_this_week: &[t1, t2],
            projects: &projects,
            goals: &goals,
            goal_index: &index,
            family: &family,
            space_names: &spaces,
            decisions_answered: &decisions,
        });

        assert_eq!(summary.completed_this_week, 2);
        assert_eq!(summary.completed_last_week, 1);
        assert_eq!(summary.decisions_answered_count, 1);
        assert_eq!(summary.active_goals_count, 1);
        assert_eq!(summary.report.goals[0].done, 2);
        assert_eq!(summary.report.done[0].space.as_deref(), Some("Product"));
        assert_eq!(summary.highlights.len(), 4);
        assert_eq!(summary.highlights[0].kind, HighlightKind::Completed);
        assert_eq!(summary.highlights[1].kind, HighlightKind::Decision);
        assert_eq!(summary.highlights[2].kind, HighlightKind::GoalMomentum);
        assert_eq!(summary.highlights[3].kind, HighlightKind::ProjectHealth);
    }

    #[test]
    fn report_sighting_dedup_respects_window() {
        let t0 = ts("2026-12-16T12:00:00Z");
        assert!(should_log_report_sighting(None, t0, REPORT_DEDUP_WINDOW));
        assert!(!should_log_report_sighting(
            Some(t0),
            t0 + SignedDuration::from_mins(59),
            REPORT_DEDUP_WINDOW
        ));
        assert!(should_log_report_sighting(
            Some(t0),
            t0 + REPORT_DEDUP_WINDOW,
            REPORT_DEDUP_WINDOW
        ));
    }
}
