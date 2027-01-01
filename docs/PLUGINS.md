# Plugins

A plugin is a Git repository with a `plugin.json` at its root. An admin installs it in
Settings → Plugins from its address and a **tag or commit** (a branch moves, so it is refused).
A local repository's folder works as an address, for development.

So far a plugin is only installed, approved and removed. Nothing of it is loaded yet.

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
  ]
}
```

- `name`: lower-case letters, digits and dashes; the plugin's folder.
- `version`: `major.minor.patch`.
- `sdk`: the plugin SDK it is written against. The app has 1.
- `requires`: each must already be installed, approved, of the same major version and at least
  this one.
- Other keys are allowed: each reader takes its own sections.

## Approval

The app shows what it fetched and installs it only when a signed-in admin approves those exact
files, by their hash. An access token is not enough. Changed files turn the plugin off until they
are approved again. A plugin may hold 5,000 files and 200 MB; links are kept as plain files.
Removing one is refused while another needs it, and keeps what it saved.

Files are in `<data>/plugins/<name>/`, and `<data>/plugins/<name>.json` records where they came
from and what was approved.
