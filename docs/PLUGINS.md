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

A plugin ships one script and, if it likes, one stylesheet, built in advance. Write them as parts
of the app are written and build them with the template (or an app made from it):

```
my-plugin/
  plugin.json       "web": { "script": "web/index.js", "style": "web/index.css" }
  src/index.tsx
  src/styles.css    optional
```

```bash
pnpm build-plugin ../my-plugin   # writes web/index.js and web/index.css; commit them
```

[`examples/hello-plugin`](examples/hello-plugin) is a whole one.

```tsx
import { register } from "@workspace/plugin-sdk"
import { Card, CardContent } from "@workspace/ui/components/card"

const Hello = () => (
  <Card>
    <CardContent className="p-4">Hello</CardContent>
  </Card>
)

register("hello", (plugin) => {
  plugin.page("main", { title: "Hello", component: Hello }) // /p/?plugin=hello&page=main
  plugin.menu({ page: "main", title: "Hello" }) // `icon` and `adminOnly` are optional
  plugin.slot("dashboard", Hello) // also "header", "page.top", "page.bottom"
  plugin.replace("/settings/users/", Hello) // only if listed in `web.replaces`
})
```

- **Shared with the app**, not bundled: `react`, `react-dom`, `@workspace/plugin-sdk` and the
  `@workspace/ui/components` for badge, button, card, dialog, input, label, spinner, switch,
  table, tabs, textarea and toast. Other `@workspace` imports are refused. `lucide-react` icons
  and your own dependencies are bundled.
- `@workspace/plugin-sdk` also has `fetch` (the app's API, as the signed-in person),
  `useLanguage()` and `usePluginName()`.
- **Styles:** Tailwind classes work, with the app's colours, radius and fonts, in light and dark.
  Every rule is scoped to the plugin, so `.hidden` or `body` in one cannot restyle the app.
  Dialogs keep the plugin's styles; for a portal of your own, put
  `data-plugin={usePluginName()}` on what it draws.
- A class of yours also applies to app components you use, and can win over one of their
  responsive classes (`flex` over `sm:hidden`).
- `register` takes the manifest's `name`. If the function given to it throws, nothing of the
  plugin is registered. A component that throws takes only itself down.
- The server serves a file only while it is the one that was approved. A plugin loads after those
  it needs, and not at all without them.
- Installing and removing take effect at once in that tab; other tabs on their next reload.
- An approved plugin's code can do whatever the signed-in person can.

Without a build, a script can use the same things from `window.PluginSDK`
([`sdk.ts`](../packages/plugin-sdk/src/sdk.ts)).

Not yet: a plugin's own translations, and types for editors outside the template.
