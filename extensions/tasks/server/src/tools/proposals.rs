//! Task and thread proposal `MCP` tools (`propose_task`, `thread_propose`).
//!
//! Proposals are persisted into `plugin_tasks_message_proposals` so they appear in open proposal
//! counts and can be accepted or dismissed from the room UI.

use futures_util::future::BoxFuture;
use opensecond_plugin_sdk::{
    PluginError, PluginTool, PluginToolContext, PluginToolOutput, PluginToolRegistrar, ToolScope,
};
use serde::Deserialize;
use serde_json::json;

use super::TasksToolsContext;

/// Arguments for `propose_task`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct ProposeTaskArgs {
    /// A few words: the card's title.
    #[garde(length(chars, min = 1, max = 120))]
    title: String,
    /// What it would do, a sentence or two.
    #[garde(length(chars, min = 1, max = 600))]
    summary: String,
    /// What it covers, on one short line.
    #[garde(length(chars, max = 160))]
    scope: Option<String>,
    /// About how long it would take (for example `"about an hour"`).
    #[garde(length(chars, max = 60))]
    eta: Option<String>,
    /// `"task"` (default) or `"routine"`.
    #[garde(length(max = 16))]
    kind: Option<String>,
    /// Detailed brief passed to the thread if started.
    #[garde(length(chars, max = 20_000))]
    brief: Option<String>,
}

/// Arguments for `thread_propose`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
pub(super) struct ThreadProposeArgs {
    /// Short card title.
    #[garde(length(chars, min = 1, max = 120))]
    title: String,
    /// One or two sentences describing what the Thread would do.
    #[garde(length(chars, min = 1, max = 600))]
    summary: String,
    /// One short line describing scope.
    #[garde(length(chars, max = 160))]
    scope: Option<String>,
    /// Rough time estimate (for example `"about an hour"`).
    #[garde(length(chars, max = 60))]
    eta: Option<String>,
    /// `"thread"` (default), `"task"`, or `"routine"`.
    #[garde(length(max = 16))]
    kind: Option<String>,
    /// Full brief passed when the owner taps Start.
    #[garde(length(chars, max = 20_000))]
    brief: Option<String>,
}

fn trimmed(text: Option<String>) -> Option<String> {
    text.map(|t| t.trim().to_owned()).filter(|t| !t.is_empty())
}

async fn persist_proposal(
    tools_ctx: &TasksToolsContext,
    ctx: &PluginToolContext,
    args: ProposeTaskArgs,
    as_thread: bool,
) -> Result<PluginToolOutput, PluginError> {
    let kind = match args.kind.as_deref().map(str::trim) {
        None | Some("" | "task" | "thread") => "task",
        Some("routine") => "routine",
        Some(other) => {
            return Err(PluginError::ToolRefused(format!(
                "kind is \"task\" or \"routine\", not \"{other}\""
            )));
        }
    };
    let title = args.title.trim().to_owned();
    let summary = args.summary.trim().to_owned();
    if title.is_empty() || summary.is_empty() {
        return Err(PluginError::ToolRefused(
            "a proposal needs a title and a summary".to_owned(),
        ));
    }

    let store = tools_ctx.require_store()?;
    let now_ms = tools_ctx.now_ms();
    let payload = json!({
        "state": "proposed",
        "kind": kind,
        "title": title,
        "summary": summary,
        "scope": trimmed(args.scope),
        "eta": trimmed(args.eta),
        "brief": trimmed(args.brief),
        "roomId": ctx.room.get(),
        "asThread": as_thread,
        "createdAtMs": now_ms,
    });
    let body = serde_json::to_string(&payload)
        .map_err(|err| PluginError::ToolFailed(format!("serialize proposal: {err}")))?;
    let row = store.create_proposal(ctx.room.get(), &body).await?;
    tools_ctx.emit(
        "tasks.proposal_created",
        json!({
            "proposalId": row.id,
            "roomId": ctx.room.get(),
            "kind": kind,
            "title": title,
        }),
    );

    if as_thread {
        Ok(PluginToolOutput::text(format!(
            "Proposed thread \"{title}\": it shows under your reply with Start and Not now. \
             Nothing is opened until the user taps Start."
        )))
    } else {
        Ok(PluginToolOutput::text(format!(
            "Proposed \"{title}\": it shows under your reply with Start and Not now. Nothing \
             is made until the user taps Start."
        )))
    }
}

/// Offers a task proposal card under the assistant's reply.
#[derive(Clone, Debug)]
struct ProposeTask {
    ctx: TasksToolsContext,
}

impl PluginTool for ProposeTask {
    type Args = ProposeTaskArgs;

    fn name(&self) -> &'static str {
        "propose_task"
    }

    fn description(&self) -> &'static str {
        "Offer the user a piece of work as a card under your reply, with Start and Not now. Use \
         it when you suggest doing something that deserves its own thread (a fix, a draft, a \
         research pass, a recurring check) instead of asking \"should I?\" in prose. Nothing is \
         made until they tap Start: then it runs as your own task in a thread of its own. Not \
         now just sets it aside. Don't also create the task or ask under Needs you. title: a \
         few words; summary: what it would do; scope: one short line; eta: rough time; kind: \
         \"task\" or \"routine\"; brief: more for the thread that works it."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move { persist_proposal(&self.ctx, ctx, args, false).await })
    }
}

/// Offers a proposed thread card under the assistant's reply.
#[derive(Clone, Debug)]
struct ThreadPropose {
    ctx: TasksToolsContext,
}

impl PluginTool for ThreadPropose {
    type Args = ThreadProposeArgs;

    fn name(&self) -> &'static str {
        "thread_propose"
    }

    fn description(&self) -> &'static str {
        "Offer a proposed Thread as a card under your reply with Start and Not now. Tapping Start \
         opens the Thread directly. Use instead of asking \"should I?\" in prose."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let mapped = ProposeTaskArgs {
                title: args.title,
                summary: args.summary,
                scope: args.scope,
                eta: args.eta,
                kind: args.kind,
                brief: args.brief,
            };
            persist_proposal(&self.ctx, ctx, mapped, true).await
        })
    }
}

/// Registers `propose_task` and `thread_propose` on [`ToolScope::Room`].
pub(super) fn register(
    registry: &mut PluginToolRegistrar<'_>,
    ctx: &TasksToolsContext,
) -> Result<(), PluginError> {
    registry.register(&[ToolScope::Room], ProposeTask { ctx: ctx.clone() })?;
    registry.register(&[ToolScope::Room], ThreadPropose { ctx: ctx.clone() })?;
    Ok(())
}
