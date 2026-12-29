# OpenSecond Extensions

Official optional extensions for [OpenSecond](https://github.com/opensecond/opensecond), organized in a VS Code-style vertical layout:

```text
extensions/<name>/
  client/    # Framework-neutral @opensecond/ext-<name> package (manifest, API, model, store, plugin, optional declarative ./view, colocated ./desktop & ./mobile UI)
  server/    # Optional Rust microkernel plugin crate (opensecond-plugin-*) implementing opensecond-plugin-sdk
```

Currently houses:
- **13 client extensions:** `briefings`, `browser`, `calendar`, `cloud-vm`, `dark`, `diary`, `focus`, `health`, `jisr`, `memory`, `ops`, `perceive`, `wake`.
- **17 Rust server plugins:** `beliefs`, `briefings`, `browser` (`opensecond-plugin-hands`), `calendar`, `calls`, `cloud-vm` (`opensecond-plugin-provisioning`), `dark`, `diary` (`opensecond-plugin-notes`), `family`, `focus`, `health`, `jisr` (`opensecond-plugin-connectors`), `ops`, `perceive`, `screen`, `voice`, `wake`.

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

- Rust SDK crates (`opensecond-api`, `opensecond-core`, `opensecond-plugin-sdk`) are pinned to `opensecond/opensecond@5aeb9812`.
- `pnpm run check:dist` fails if rebuilt `dist/` files differ from git.
