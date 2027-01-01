/** Asks the server which plugins have web code, and runs their scripts. */
import { list, settle, type PluginWeb } from "@workspace/plugin-sdk/registry"
import { SDK } from "@workspace/plugin-sdk/sdk"

/** How long a page that a plugin replaces waits for it. */
const PATIENCE_MS = 10_000

function load(plugin: PluginWeb) {
  const script = document.createElement("script")
  script.src = `/api/plugins/${plugin.name}/files/${plugin.script}?v=${plugin.hash}`
  // In the order listed, so a plugin runs after those it needs.
  script.async = false
  script.dataset.plugin = plugin.name
  script.onload = () => settle(plugin.name)
  script.onerror = () => settle(plugin.name)
  setTimeout(() => settle(plugin.name), PATIENCE_MS)
  document
    .querySelector(`script[data-plugin="${plugin.name}"]`)
    ?.remove()
  document.head.append(script)
}

/** Call once signed in, and again after plugins were installed, approved or removed. */
export async function refreshPlugins(): Promise<void> {
  window.PluginSDK = SDK
  let found: PluginWeb[] = []
  try {
    const response = await fetch("/api/plugins/web")
    if (response.ok) found = await response.json()
  } catch {
    // The app starts without plugins rather than not at all.
  }
  list(found).forEach(load)
}
