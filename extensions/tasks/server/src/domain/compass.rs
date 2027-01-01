//! Pure Goal Compass projection: progress, weekly momentum, pace summary, and drift nudges
//! computed strictly from tasks, projects, areas, and goal links with zero I/O.

use std::collections::{BTreeMap, BTreeSet};

use jiff::civil::Date;
use jiff::tz::TimeZone;
use jiff::{SignedDuration, Timestamp};
use opensecond_api::goals::{
    CompassGoal, DriftNudge, GoalCompass, GoalHealth, GoalLinkKind, GoalLinkRef, GoalMomentum,
};
use opensecond_api::ids::GoalId as ApiGoalId;
use opensecond_api::plan::Concern;
use opensecond_api::tasks::Goal;
use opensecond_core::task::area::Area;
use opensecond_core::task::board::{Project, week_start};
use opensecond_core::task::compass::{self, GoalIndex, GoalLink, Health, LinkKind, Watched};
use opensecond_core::task::rollup::Family;
use opensecond_core::task::{AreaId, GoalId, ProjectId, Status, Task, TaskId};
use serde::{Deserialize, Serialize};

use super::{day_to_api, timestamp_to_api};

/// Default snooze duration when a caller omits an explicit target date/instant: 7 days.
pub const SNOOZE_DEFAULT_DAYS: i64 = 7;

/// Parses a wire [`GoalLinkKind`] into a core [`LinkKind`].
#[must_use]
pub fn parse_link_kind(kind: &GoalLinkKind) -> Option<LinkKind> {
    LinkKind::parse(kind.as_str())
}

/// Converts a core compass [`Health`] into its wire [`GoalHealth`].
#[must_use]
pub fn health_to_api(health: Health) -> GoalHealth {
    GoalHealth::from(health.as_str())
}

/// Computes the default snooze target timestamp string (`now + 7 days`).
#[must_use]
pub fn default_snooze_until(now: Timestamp) -> String {
    (now + SignedDuration::from_hours(24 * SNOOZE_DEFAULT_DAYS)).to_string()
}

/// Validates a snooze target (`YYYY-MM-DD` date or RFC 3339 instant).
///
/// # Errors
///
/// Returns an explanatory error message when `raw` is neither a valid date nor an instant.
pub fn parse_snooze_until(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.parse::<Date>().is_ok() || trimmed.parse::<Timestamp>().is_ok() {
        Ok(trimmed.to_owned())
    } else {
        Err(format!(
            "a snooze is a day like 2027-01-31 or an instant like 2027-01-31T09:00:00Z, not \"{trimmed}\""
        ))
    }
}

/// One goal and the optional timestamp when it was first created.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CompassGoalInput {
    /// Wire goal metadata.
    pub goal: Goal,
    /// When the goal was created (a brand-new goal is `quiet`, not `drifting`).
    pub since: Option<Timestamp>,
}

/// Pure name lookup tables used to hydrate [`GoalLinkRef`]s without database access.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct CompassTargetNames {
    /// Space names keyed by Space id.
    pub spaces: BTreeMap<i64, String>,
    /// Channel `(name, space_id)` pairs keyed by room id.
    pub channels: BTreeMap<i64, (String, Option<i64>)>,
    /// Task `(title, key, space_id)` triples keyed by task id.
    pub tasks: BTreeMap<i64, (String, String, Option<i64>)>,
}

/// All pure inputs required to project a [`GoalCompass`].
#[derive(Clone, Debug)]
pub struct CompassInput<'a> {
    /// Reference timestamp ("now").
    pub now: Timestamp,
    /// Time zone used to determine the start of the current week and today's date.
    pub zone: &'a TimeZone,
    /// Optional owner ultimate concern.
    pub ultimate_concern: Option<Concern>,
    /// Ranked goals to evaluate.
    pub goals: &'a [CompassGoalInput],
    /// Goal links targeting Spaces, Channels, and task subtrees.
    pub links: &'a [GoalLink],
    /// Tasks (both open and completed over the 8-week trend window).
    pub tasks: &'a [Task],
    /// Projects, used to credit tasks via project->goal inheritance when present.
    pub projects: &'a [Project],
    /// Areas, used to resolve area->project->goal inheritance when a task specifies only `area`.
    pub areas: &'a [Area],
    /// Task parent-child hierarchy for ancestor subtree attribution.
    pub family: &'a Family,
    /// Lookup tables for hydrating [`GoalLinkRef`] display names.
    pub names: &'a CompassTargetNames,
}

/// Resolves which goals each task in `tasks` serves through `index` and ancestor links in
/// `family`.
#[must_use]
pub fn served(
    index: &GoalIndex,
    family: &Family,
    tasks: &[Task],
) -> BTreeMap<TaskId, BTreeSet<GoalId>> {
    tasks
        .iter()
        .map(|t| (t.id, index.goals_of(t, &family.ancestors(t.id))))
        .collect()
}

/// Resolves which goals each task serves via `index`, ancestor subtrees, project goals, and
/// area->project goals.
#[must_use]
pub fn served_with_projects(
    index: &GoalIndex,
    family: &Family,
    tasks: &[Task],
    projects: &[Project],
    areas: &[Area],
) -> BTreeMap<TaskId, BTreeSet<GoalId>> {
    let project_goals: BTreeMap<ProjectId, GoalId> = projects
        .iter()
        .filter_map(|p| p.goal.map(|g| (p.id, g)))
        .collect();
    let area_projects: BTreeMap<AreaId, ProjectId> = areas.iter().map(|a| (a.id, a.pid)).collect();

    tasks
        .iter()
        .map(|t| {
            let mut goals = index.goals_of(t, &family.ancestors(t.id));
            let pid = t
                .pid
                .or_else(|| t.area.and_then(|aid| area_projects.get(&aid).copied()));
            if let Some(goal) = pid.and_then(|p| project_goals.get(&p).copied()) {
                goals.insert(goal);
            }
            (t.id, goals)
        })
        .collect()
}

/// Hydrates raw [`GoalLink`] rows into [`GoalLinkRef`]s using `names` (omitting dangling targets).
#[must_use]
pub fn resolve_link_refs(links: &[GoalLink], names: &CompassTargetNames) -> Vec<GoalLinkRef> {
    let mut refs = Vec::with_capacity(links.len());
    for link in links {
        let found = match link.kind {
            LinkKind::Space => names
                .spaces
                .get(&link.target)
                .map(|name| (name.clone(), None, Some(link.target))),
            LinkKind::Channel => names
                .channels
                .get(&link.target)
                .map(|(name, space_id)| (name.clone(), None, *space_id)),
            LinkKind::Task => names
                .tasks
                .get(&link.target)
                .map(|(title, key, space_id)| (title.clone(), Some(key.clone()), *space_id)),
        };
        if let Some((name, key, space_id)) = found {
            refs.push(GoalLinkRef {
                target_kind: GoalLinkKind::from(link.kind.as_str()),
                target_id: link.target.to_string(),
                name,
                key,
                space_id,
            });
        }
    }
    refs
}

/// Projects the full [`GoalCompass`] (ranked goals, 8-week momentum, open counts, nearest
/// deadlines, and drift nudges) purely from [`CompassInput`].
#[must_use]
pub fn project_compass(input: &CompassInput<'_>) -> GoalCompass {
    let this_week = week_start(input.now, input.zone);
    let starts = compass::week_starts(this_week);
    let first = starts.first().copied().unwrap_or(this_week);
    let index = GoalIndex::new(input.links);

    let done: Vec<&Task> = input
        .tasks
        .iter()
        .filter(|t| {
            t.status == Status::Done && t.done_at.is_some_and(|at| at >= first && at <= input.now)
        })
        .collect();
    let open: Vec<&Task> = input.tasks.iter().filter(|t| t.status.is_open()).collect();

    let all_served = served_with_projects(
        &index,
        input.family,
        input.tasks,
        input.projects,
        input.areas,
    );

    let mut steps: BTreeMap<GoalId, Vec<Timestamp>> = BTreeMap::new();
    for t in &done {
        if let Some(at) = t.done_at {
            for goal in all_served.get(&t.id).into_iter().flatten() {
                steps.entry(*goal).or_default().push(at);
            }
        }
    }

    let elsewhere = u32::try_from(
        done.iter()
            .filter(|t| t.done_at.is_some_and(|at| at >= this_week))
            .count(),
    )
    .unwrap_or(u32::MAX);
    let today = input.now.to_zoned_datetime(input.zone.clone()).date();

    let mut goals = Vec::with_capacity(input.goals.len());
    let mut watched = Vec::with_capacity(input.goals.len());
    let api_week_starts: Vec<_> = starts.iter().copied().map(timestamp_to_api).collect();

    for record in input.goals {
        let g = &record.goal;
        let id = GoalId::new(g.id.get());
        let momentum = compass::momentum(
            steps.get(&id).map_or(&[][..], Vec::as_slice),
            this_week,
            record.since,
        );
        let serving: Vec<&Task> = open
            .iter()
            .copied()
            .filter(|t| all_served.get(&t.id).is_some_and(|gs| gs.contains(&id)))
            .collect();
        let mine: Vec<GoalLink> = input
            .links
            .iter()
            .filter(|l| l.goal == id)
            .copied()
            .collect();
        watched.push(Watched {
            goal: id,
            title: g.title.clone(),
            rank: g.rank,
            deadline: g.deadline.as_ref().and_then(|d| d.as_str().parse().ok()),
            snoozed_until: g.nudge_snoozed_until.clone(),
            this_week: momentum.this_week,
        });
        goals.push(CompassGoal {
            id: g.id,
            rank: g.rank,
            title: g.title.clone(),
            short: g.short.clone(),
            why: g.why.clone(),
            status: g.status.clone(),
            deadline: g.deadline.clone(),
            nudge_snoozed_until: g.nudge_snoozed_until.clone(),
            links: resolve_link_refs(&mine, input.names),
            open_tasks_count: u32::try_from(serving.len()).unwrap_or(u32::MAX),
            next_deadline: serving.iter().filter_map(|t| t.due).min().map(day_to_api),
            momentum: GoalMomentum {
                done_this_week: momentum.this_week,
                done_last_week: momentum.last_week,
                weekly_trend: momentum.weekly,
                week_starts: api_week_starts.clone(),
                health: health_to_api(momentum.health),
            },
        });
    }

    let nudges = compass::nudges(&watched, elsewhere, today, &input.now.to_string())
        .into_iter()
        .map(|n| DriftNudge {
            goal_id: ApiGoalId::new(n.goal.get()),
            reason: n.reason,
            suggested_action: n.suggested_action,
            can_snooze: true,
        })
        .collect();

    GoalCompass {
        ultimate_concern: input.ultimate_concern.clone(),
        goals,
        nudges,
        week_start: timestamp_to_api(this_week),
    }
}

/// Concise pace metrics derived from a [`GoalMomentum`].
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoalPaceSummary {
    /// Steps completed this week.
    pub done_this_week: u32,
    /// Steps completed last week.
    pub done_last_week: u32,
    /// Total steps completed across the trend window.
    pub window_total: u32,
    /// Average steps per week across the trend window.
    pub weekly_average: f64,
    /// Signed week-over-week change (`done_this_week - done_last_week`).
    pub delta_vs_last_week: i64,
    /// Goal health word (`moving`, `quiet`, `drifting`).
    pub health: GoalHealth,
}

/// Summarizes a goal's pace from its [`GoalMomentum`].
#[must_use]
pub fn summarize_pace(momentum: &GoalMomentum) -> GoalPaceSummary {
    let window_total: u32 = momentum
        .weekly_trend
        .iter()
        .copied()
        .fold(0u32, u32::saturating_add);
    let weeks = u32::try_from(momentum.weekly_trend.len().max(1)).unwrap_or(1);
    let weekly_average = f64::from(window_total) / f64::from(weeks);
    let delta_vs_last_week =
        i64::from(momentum.done_this_week) - i64::from(momentum.done_last_week);
    GoalPaceSummary {
        done_this_week: momentum.done_this_week,
        done_last_week: momentum.done_last_week,
        window_total,
        weekly_average,
        delta_vs_last_week,
        health: momentum.health.clone(),
    }
}

#[cfg(test)]
mod tests {
    use jiff::civil::date;
    use opensecond_api::plan::GoalWeek;
    use opensecond_core::task::area::AreaStatus;
    use opensecond_core::task::board::{ProjectKind, ProjectStatus};
    use opensecond_core::task::rollup::Light;
    use opensecond_core::task::{Owner, Task};
    use opensecond_core::{RoomId, SpaceId};

    use super::*;

    fn make_task(id: i64, status: Status, now: Timestamp) -> Task {
        Task {
            id: TaskId::new(id),
            title: format!("Task {id}"),
            body: None,
            owner: Owner::Assistant,
            status,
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
            created: now,
            updated: now,
            done_at: (status == Status::Done).then_some(now),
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

    fn make_goal(id: i64, rank: i32, title: &str) -> CompassGoalInput {
        CompassGoalInput {
            goal: Goal {
                id: ApiGoalId::new(id),
                title: title.to_owned(),
                why: "Matters".to_owned(),
                rank,
                status: None,
                short: None,
                at: None,
                week: GoalWeek::default(),
                deadline: None,
                nudge_snoozed_until: None,
            },
            since: None,
        }
    }

    #[test]
    fn projects_goal_compass_with_links_projects_areas_and_drift_nudges() {
        let now: Timestamp = "2026-12-16T12:00:00Z".parse().unwrap();
        let zone = TimeZone::UTC;

        let mut done_space = make_task(1, Status::Done, now);
        done_space.space = Some(SpaceId::new(10));
        let mut done_project = make_task(2, Status::Done, now);
        done_project.pid = Some(ProjectId::new(20));
        let mut done_elsewhere = make_task(3, Status::Done, now);
        done_elsewhere.room = Some(RoomId::new(99));
        let mut open_area = make_task(4, Status::Todo, now);
        open_area.area = Some(AreaId::new(30));
        open_area.due = Some(date(2026, 12, 22));

        let tasks = vec![done_space, done_project, done_elsewhere, open_area];
        let projects = vec![Project {
            id: ProjectId::new(20),
            name: "Launch".to_owned(),
            goal: Some(GoalId::new(1)),
            priority: 1,
            kind: ProjectKind::Deliverable,
            deadline: None,
            hard: false,
            status: ProjectStatus::Active,
            paused_until: None,
            created: now,
            updated: now,
        }];
        let areas = vec![Area {
            id: AreaId::new(30),
            pid: ProjectId::new(20),
            name: "Docs".to_owned(),
            status: AreaStatus::Active,
            goal: None,
            about: None,
            created: now,
            updated: now,
        }];
        let family = Family::new(tasks.iter().map(|t| Light {
            id: t.id,
            parent: t.parent,
            status: t.status,
            progress: t.progress,
            total: t.total,
            unit: t.unit.clone(),
            finding: t.finding,
        }));
        let links = vec![GoalLink {
            goal: GoalId::new(1),
            kind: LinkKind::Space,
            target: 10,
        }];
        let mut names = CompassTargetNames::default();
        names.spaces.insert(10, "Product".to_owned());

        let goals = vec![
            make_goal(1, 1, "Ship v1"),
            make_goal(2, 2, "Write handbook"),
        ];
        let compass = project_compass(&CompassInput {
            now,
            zone: &zone,
            ultimate_concern: Some(Concern {
                title: "Build durable tools".to_owned(),
                why: "Calm leverage".to_owned(),
            }),
            goals: &goals,
            links: &links,
            tasks: &tasks,
            projects: &projects,
            areas: &areas,
            family: &family,
            names: &names,
        });

        assert_eq!(compass.goals.len(), 2);
        let g1 = &compass.goals[0];
        assert_eq!(g1.momentum.done_this_week, 2);
        assert_eq!(g1.momentum.health, GoalHealth::Moving);
        assert_eq!(g1.open_tasks_count, 1);
        assert_eq!(
            g1.next_deadline
                .as_ref()
                .map(opensecond_api::time::Day::as_str),
            Some("2026-12-22")
        );
        assert_eq!(g1.links.len(), 1);
        assert_eq!(g1.links[0].name, "Product");

        // Goal 2 is rank 2 with 0 steps this week while 3 tasks completed elsewhere -> drift nudge.
        assert_eq!(compass.nudges.len(), 1);
        assert_eq!(compass.nudges[0].goal_id.get(), 2);

        let pace = summarize_pace(&g1.momentum);
        assert_eq!(pace.done_this_week, 2);
        assert_eq!(pace.window_total, 2);
        assert_eq!(pace.delta_vs_last_week, 2);
        assert!(parse_snooze_until("2027-01-31").is_ok());
        assert!(parse_snooze_until("not-a-date").is_err());
    }
}
