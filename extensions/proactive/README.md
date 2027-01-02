# OpenSecond Proactive Extension (`proactive`)

Full-stack vertical extension bridging the standalone, local-first, harness-agnostic
[`opensecond/proactive`](https://github.com/opensecond/proactive) engine into OpenSecond:

- `server/` (`opensecond-plugin-proactive`): Embeds `opensecond-proactive` with
  `default-features = false` (zero `rusqlite` / `libsqlite3-sys` conflict), persists state into
  plugin-isolated `plugin_proactive_*` tables via `PluginStoreHandle`, exposes HTTP routes under
  `/api/plugins/proactive/*`, and registers all 7 proactive MCP tools (`proactive_status`,
  `proactive_watch`, `proactive_routine`, `proactive_focus`, `proactive_briefing`,
  `proactive_timeline`, `proactive_feedback`).
- `client/` (`@opensecond/ext-proactive`): Framework-neutral manifest, typed API client,
  ClientKernel plugin, and colocated Desktop & Mobile UI views (`defaultEnabled: false`,
  `serverManaged: true`).
