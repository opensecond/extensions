# OpenSecond Extensions

Official optional extensions for [OpenSecond](https://github.com/opensecond/opensecond), organized in a VS Code-style vertical layout:

```text
extensions/<name>/
  client/    # Framework-neutral @opensecond/ext-<name> package (manifest, API, model, store, plugin, optional declarative ./view, colocated ./desktop & ./mobile UI)
  server/    # Optional Rust microkernel plugin crate (opensecond-plugin-*) implementing opensecond-plugin-sdk
```

Currently houses:
- **12 client extensions:** `briefings`, `browser`, `cloud-vm`, `dark`, `diary`, `focus`, `health`, `jisr`, `memory`, `ops`, `perceive`, `wake`.
- **7 Rust server plugins:** `dark`, `focus`, `health`, `jisr` (`opensecond-plugin-connectors`), `ops`, `perceive`, `wake`.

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

- Rust SDK crates (`opensecond-api`, `opensecond-core`, `opensecond-plugin-sdk`) are pinned to `opensecond/opensecond@9f9af08b`.
- `pnpm run check:dist` fails if rebuilt `dist/` files differ from git.
