# OpenSecond Extensions

Official optional extensions for [OpenSecond](https://github.com/opensecond/opensecond), organized in a VS Code-style vertical layout:

```text
extensions/<name>/
  client/    # Framework-neutral @opensecond/ext-<name> package (manifest, API, model, store, plugin, optional declarative ./view, colocated ./desktop & ./mobile UI)
  server/    # Optional Rust microkernel plugin crate (opensecond-plugin-*) implementing opensecond-plugin-sdk
```

Currently houses:
- **19 client extensions:** `briefings`, `browser`, `calendar`, `cloud-vm`, `compact`, `connectors`, `dark`, `diary`, `focus`, `health`, `memory`, `onboarding`, `ops`, `perceive`, `routines`, `screen`, `tasks`, `theme`, `wake`.
- **26 Rust server plugins:** `beliefs`, `briefings`, `browser` (`opensecond-plugin-hands`), `calendar`, `calls`, `cloud-vm` (`opensecond-plugin-provisioning`), `compact`, `connections`, `connectors` (`opensecond-plugin-connectors`), `dark`, `diary` (`opensecond-plugin-notes`), `family`, `focus`, `health`, `lab`, `memory`, `messaging`, `onboarding`, `ops`, `perceive`, `routines`, `screen`, `tasks`, `theme`, `voice`, `wake`.

Each `client/` package commits prebuilt ESM (`dist/*.js`) and TypeScript declarations (`dist/*.d.ts`) so host apps consume extensions with zero install scripts. Each `server/` crate compiles against `opensecond-api`, `opensecond-core`, and `opensecond-plugin-sdk` pinned in `Cargo.toml`.

## Development

```bash
# Client extensions
pnpm install --frozen-lockfile
pnpm run check

# Server plugins
cargo fmt --all --check
cargo clippy --workspace --all-targets --all-features --locked
cargo test --workspace --all-features --locked
```

- Rust SDK crates (`opensecond-api`, `opensecond-core`, `opensecond-plugin-sdk`) are pinned to `opensecond/opensecond@0fef6f48`.
- `pnpm run check:dist` fails if rebuilt `dist/` files differ from git.
