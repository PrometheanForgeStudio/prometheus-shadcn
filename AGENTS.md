# Agent instructions

## Branching rules

- NEVER commit directly on the `main` branch.
- Always create a feature branch (`git checkout -b <branch>`) before making changes.
- All work must be done on feature branches; only PRs/MRs merge into `main`.

## Repository

This is a Prometheus-shadcn Next.js app (apps/web) with a Python server (apps/server) and shared packages (packages/).

- `apps/web`: Next.js 16 app, `pnpm`/`npm` scripts: `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`).
- `apps/server`: FastAPI/Python backend.
- `packages/api-client`: shared TypeScript API client types.

## Plugins

- Before writing or changing a plugin, or the plugin loader, read `docs/PLUGINS.md` and
  `docs/PLUGIN_STANDARD.md`.
- The standard's layout is not loadable yet. Do not move a plugin's folders to it until the loader
  and `build-plugin` support it.
- A change to what the loader accepts updates both documents in the same pull request.
