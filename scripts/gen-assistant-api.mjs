// The assistant package's own API types, cut from the template's schema to the routes it calls, so
// it does not depend on the types each app generates for itself. Run after `pnpm gen:api`.
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const source = path.join(root, "packages/api-client/openapi.json")
const target = path.join(root, "packages/assistant/src/schema.d.ts")
const ROUTES = ["/api/ai", "/api/settings/ai"]

// The package's own `./api` is the only file that may reach for the app's client and its types.
const sources = path.dirname(target)
const borrowed = fs.readdirSync(sources, { recursive: true }).filter((name) => {
  if (!/\.tsx?$/.test(name) || name === "api.ts") return false
  const text = fs.readFileSync(path.join(sources, name), "utf8")
  return /import[^;'"]*\b(api|Schemas|paths|components)\b[^;'"]*from "@workspace\/api-client"/.test(text)
})
if (borrowed.length) {
  throw new Error(`Import these from "@workspace/assistant/api": ${borrowed.join(", ")}`)
}

const api = JSON.parse(fs.readFileSync(source, "utf8"))
const paths = Object.fromEntries(
  Object.entries(api.paths).filter(([route]) =>
    ROUTES.some((start) => route === start || route.startsWith(`${start}/`))
  )
)
if (!Object.keys(paths).length) throw new Error(`No assistant routes in ${source}`)

// Only the schemas those routes reach.
const schemas = {}
const visit = (node) => {
  if (!node || typeof node !== "object") return
  const name = node.$ref?.replace("#/components/schemas/", "")
  if (name && !(name in schemas)) {
    schemas[name] = api.components.schemas[name]
    visit(schemas[name])
  }
  Object.values(node).forEach(visit)
}
visit(paths)
const sorted = Object.fromEntries(Object.entries(schemas).sort(([a], [b]) => (a < b ? -1 : 1)))

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "assistant-api-"))
const cut = path.join(folder, "openapi.json")
fs.writeFileSync(cut, JSON.stringify({ ...api, paths, components: { schemas: sorted } }))
execFileSync(
  "pnpm",
  ["--filter", "@workspace/api-client", "exec", "openapi-typescript", cut, "-o", target],
  { cwd: root, stdio: "inherit", shell: process.platform === "win32" }
)
fs.rmSync(folder, { recursive: true })
