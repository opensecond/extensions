# OpenSecond Extensions

Official optional extensions for [OpenSecond](https://github.com/opensecond/opensecond), organized in a VS Code-style vertical layout:

```text
extensions/<name>/
  client/    # Framework-neutral @opensecond/ext-<name> package (manifest, API, model, store, plugin, optional declarative ./view)
  server/    # Reserved for optional server-side extension logic
```

Each `client/` package commits prebuilt ESM (`dist/*.js`) and TypeScript declarations (`dist/*.d.ts`) so host apps consume extensions with zero install scripts.

## Development

```bash
pnpm install --frozen-lockfile
pnpm run check
```

- `@opensecond/api-types` and `@opensecond/client-kernel` are pinned to `opensecond/opensecond@1ecd417a`.
- `pnpm run check:dist` fails if rebuilt `dist/` files differ from git.
