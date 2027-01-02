# Plugin standard

How a plugin repository is laid out and named. [`PLUGINS.md`](PLUGINS.md) says what the app reads
and does; this says how every plugin is written, so that one looks like the next.

> **Status:** agreed, not yet loadable. The app still finds Python packages only at a plugin's root,
> and `build-plugin` still reads `src/` and writes `web/`. Until both are changed, existing plugins
> keep their layout and new ones follow [`PLUGINS.md`](PLUGINS.md). See [Moving to it](#moving-to-it).

## Layout

The top level mirrors an app's `apps/server` and `apps/web`.

```
<plugin>/
  plugin.json
  server/
    <name>/            core library, if there is one
    <name>_server/     routes, tools and register()
  web/
    src/index.tsx      source
    src/styles.css     optional
    dist/index.js      built, committed
    dist/index.css     built, committed
  tests/
  AGENTS.md
  CLAUDE.md            "See `AGENTS.md`."
  README.md
  CHANGELOG.md
  LICENSE
```

`server/` and `web/` each exist only if the plugin has that side. `NOTICE` and
`THIRD_PARTY_NOTICES.md` are added where a licence asks for them.

## Names

- The plugin's `name`, its repository and its folder are the same: lower-case letters, digits and
  dashes.
- Python packages start with that name, dashes as underscores: `<name>` for the core library,
  `<name>_server` for what the app loads. Packages of a `startup` plugin share one namespace, so a
  generic one (`server`, `engine`, `common`) is not allowed, in any plugin.

## Server

- `server.package` is `<name>_server`. A `startup` plugin lists its other packages in
  `server.imports`.
- The core library imports nothing of the app. Only `<name>_server` does.
- A plugin that is a part of the app takes what is the app's own through one module,
  `<name>_server/host.py`, which the app configures.

## Web

- Source in `web/src/`, built by `pnpm build-plugin <folder>` into `web/dist/`.
- `web/dist/` is committed: the app installs files and builds nothing. Never edit it by hand, and
  rebuild it in the same change as its source.

## Manifest and releases

- `plugin.json` has `name`, `title`, `version`, `description` and `licence`; `requires` names each
  needed plugin with its `address`.
- A release is the tag `v<version>`, with the same version in `plugin.json` and `CHANGELOG.md`.
- Dependencies between plugins point one way. Each plugin's `AGENTS.md` says what belongs in it and
  what it depends on.

## Checks

- The tests run from the repository's root.
- The plugin is loaded into a real app before a release, as the app would load it.

## Moving to it

1. The template: look for packages in `server/`, build `web/src/` into `web/dist/`, move
   [`examples/hello-plugin`](examples/hello-plugin), and add `prometheus check-plugin <folder>`,
   which refuses a wrong layout.
2. Each plugin: move its folders and release a new version.
3. Each app: pin the new versions.

Not decided: whether muse's `muse_studio` is renamed `muse_server`, which changes imports in apps.
