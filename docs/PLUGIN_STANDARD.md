# Plugin standard

How a plugin repository is laid out and named. [`PLUGINS.md`](PLUGINS.md) says what the app reads
and does; this says how every plugin is written, so that one looks like the next.

`prometheus check-plugin <folder> --with <a plugin it needs>` checks the layout and loads the
plugin into an app of its own. The app still loads packages at a plugin's root, as plugins made
before this standard have them.

## One plugin or several in a repository

A repository is one plugin, with `plugin.json` at its root, or holds several, each in a folder of
`plugins/` named after it:

```
<repository>/
  README.md
  LICENSE
  plugins/
    <name>/          one plugin, laid out as below
    <other-name>/
```

Each is installed on its own, by the address `<repository address>#plugins/<name>`, and only its
folder is downloaded. So each has all of the layout below, its own `LICENSE` included, and uses no
file outside its folder. Below, a plugin's root is that folder.

Share a repository when the plugins belong to one project; a separate project gets its own.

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

- The plugin's `name` and its folder are the same: lower-case letters, digits and dashes. A
  repository with one plugin has that name too.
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
- A `.gitignore` that leaves out `dist/` lets `web/dist/` back in with `!web/dist/`.

## Manifest and releases

- `plugin.json` has `name`, `title`, `version`, `description` and `licence`; `requires` names each
  needed plugin with its `address`.
- A release is the tag `v<version>`, or `<name>-v<version>` where the repository holds several
  plugins, so that each is released by itself. The same version is in `plugin.json` and
  `CHANGELOG.md`.
- Dependencies between plugins point one way. Each plugin's `AGENTS.md` says what belongs in it and
  what it depends on.

## Checks

- The tests run from the plugin's root.
- `check-plugin` passes before a release.
