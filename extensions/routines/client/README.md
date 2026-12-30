# `@opensecond/ext-routines`

Self-contained, framework-neutral Routines & Quiet Hours extension: manifest, API client, pure schedule/quiet-hours helpers, reactive store, declarative view, and client-kernel plugin.

The server `routines` plugin currently exposes schedule mutations via the `set_routines` MCP tool (with no `/api/plugins/routines/*` HTTP route prefix yet). The API client reads live scheduled routines, watches, check-ins, and timers from `GET /api/scheduled`, and stops watches or cancels check-ins via `POST /api/settings`. Host shells can inject `onToggleRoutine` / `onRunRoutine` callbacks into `createRoutinesDeclarativeViewProvider` for interactive controls.
