# Plugins

A plugin is a Git repository with a `plugin.json` at its root. An admin installs it in
Settings → Plugins from its address and a **tag or commit** (a branch moves, so it is refused).
A local repository's folder works as an address, for development.

So far a plugin can bring web code: pages, menu entries, slots and replaced pages. Server code,
tools, events, nodes and models are not loaded yet.

## `plugin.json`

```json
{
  "name": "hello",
  "title": "Hello",
  "version": "1.0.0",
  "description": "Says hello.",
  "sdk": 1,
  "requires": [
    { "name": "muse", "version": "1.2.0", "address": "https://github.com/owner/muse" }
  ],
  "web": { "script": "web/index.js", "replaces": ["/settings/users/"] }
}
```

- `name`: lower-case letters, digits and dashes; the plugin's folder.
- `version`: `major.minor.patch`.
- `sdk`: the plugin SDK it is written against. The app has 1.
- `requires`: each must already be installed, approved, of the same major version and at least
  this one.
- `web.script`: a file of the plugin that the app runs in the browser.
- `web.replaces`: the built-in pages it takes the place of, each ending in `/`. The plugins page
  and the plugin page route cannot be taken.
- Other keys are allowed: each reader takes its own sections.

## Approval

The app shows what it fetched and installs it only when a signed-in admin approves those exact
files, by their hash. An access token is not enough. Changed files turn the plugin off until they
are approved again. A plugin may hold 5,000 files and 200 MB; links are kept as plain files.
Removing one is refused while another needs it, and keeps what it saved.

Files are in `<data>/plugins/<name>/`, and `<data>/plugins/<name>.json` records where they came
from and what was approved.

## Web code

The script is one plain JavaScript file, built in advance. It runs in the app and builds with
`window.PluginSDK`: the app's own `React`, `ReactDOM` and `jsxRuntime`, `components` (badge,
button, card, dialog, input, label, spinner, switch, table, tabs, textarea), `toast`,
`useLanguage()`, `fetch` (the app's API, as the signed-in person) and `register`. A plugin
ships no React of its own. [`sdk.ts`](../packages/plugin-sdk/src/sdk.ts) is the list.

```js
const { React, components: ui, register } = window.PluginSDK
const h = React.createElement
const Hello = () => h(ui.Card, null, h(ui.CardContent, null, "Hello"))

register("hello", (plugin) => {
  plugin.page("main", { title: "Hello", component: Hello }) // /p/?plugin=hello&page=main
  plugin.menu({ page: "main", title: "Hello" }) // `icon` and `adminOnly` are optional
  plugin.slot("dashboard", Hello) // also "header", "page.top", "page.bottom"
  plugin.replace("/settings/users/", Hello) // only if listed in `web.replaces`
})
```

- `register` takes the manifest's `name`. If the function given to it throws, nothing of the
  plugin is registered.
- A component that throws takes only itself down.
- The server serves a file only while it is the one that was approved. A plugin loads after those
  it needs, and not at all without them.
- Installing and removing take effect at once in that tab; other tabs on their next reload.
- An approved plugin's code can do whatever the signed-in person can.

Not yet: a plugin's own CSS (only classes the app already has work), its own translations, and a
build kit for JSX.
