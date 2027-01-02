/**
 * Builds a plugin's web code: `pnpm build-plugin <plugin folder>`.
 *
 *   web/src/index.tsx   (or .ts, .jsx, .js)  ->  web/dist/index.js
 *   web/src/styles.css  (optional) and the classes used in web/src/  ->  web/dist/index.css
 *
 * A plugin imports as the app does (`react`, `@workspace/ui/components/...`), and gets the
 * app's own copies from `window.PluginSDK`, with `register` and the rest from
 * `@workspace/plugin-sdk`. `plugin-sdk/shared.json` lists what else the app shares. Every CSS
 * rule is scoped to the plugin.
 *
 * A plugin shares modules of its own as `@<plugin>/<path in web/src>`: it imports them by that
 * name itself, and a plugin that needs it names them in `web.shared`. Give such a plugin's
 * folder with `--with`, so that the classes its components use are in the stylesheet too.
 *
 * Commit what it writes: the app installs a plugin's files and builds nothing.
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import tailwind from "@tailwindcss/postcss"
import * as esbuild from "esbuild"
import postcss from "postcss"
import selectorParser from "postcss-selector-parser"

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const UI = path.join(ROOT, "packages/ui")

/** The modules the app shares, which a script asks it for by name. */
const SHARED = JSON.parse(
  fs.readFileSync(path.join(ROOT, "packages/plugin-sdk/src/shared.json"), "utf8")
)

const FROM_APP = {
  react: "window.PluginSDK.React",
  "react/jsx-runtime": "window.PluginSDK.jsxRuntime",
  "react-dom": "window.PluginSDK.ReactDOM",
  "@workspace/plugin-sdk": "window.PluginSDK",
  "@workspace/ui/components/toast": "{ toast: window.PluginSDK.toast }",
}

/** `more` is what the manifest's `web.shared` names: what apps and other plugins share. */
function fromApp(more) {
  const shared = new Set([...SHARED, ...more])
  return {
    name: "from-app",
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (args.path in FROM_APP || shared.has(args.path))
          return { path: args.path, namespace: "app" }
        if (/^@workspace\//.test(args.path))
          return { errors: [{ text: `The app does not share ${args.path}` }] }
      })
      build.onLoad({ filter: /.*/, namespace: "app" }, (args) => ({
        contents: `module.exports = ${
          FROM_APP[args.path] ??
          `window.PluginSDK.require(${JSON.stringify(args.path)})`
        }`,
      }))
    },
  }
}

/** `.a::before` -> `.a:where([data-plugin="x"], [data-plugin="x"] *)::before`. */
function scopeSelectors(name) {
  const mine = `[data-plugin="${name}"]`
  const where = `:where(${mine}, ${mine} *)`
  return selectorParser((root) => {
    root.each((selector) => {
      const text = String(selector).trim()
      // Variables for the whole plugin, written as for a whole page.
      if (text === ":root" || text === ":host") {
        selector.replaceWith(selectorParser.string({ value: mine }))
        return
      }
      // On the part the rule styles: after its last space or `>`, before `::before`.
      const parts = selector.nodes
      let start = parts.length
      while (start > 0 && parts[start - 1].type !== "combinator") start--
      const pseudo = parts
        .slice(start)
        .find((part) => part.type === "pseudo" && part.value.startsWith("::"))
      const scope = selectorParser.string({ value: where })
      if (pseudo) {
        // A space here would move the pseudo-element to the descendants.
        if (parts.indexOf(pseudo) === start) {
          scope.spaces.before = pseudo.spaces.before
          pseudo.spaces.before = ""
        }
        selector.insertBefore(pseudo, scope)
      }
      else selector.append(scope)
    })
  })
}

export function scope(name) {
  const selectors = scopeSelectors(name)
  return {
    postcssPlugin: "scope-to-plugin",
    OnceExit(css) {
      css.walkRules((rule) => {
        for (let up = rule.parent; up; up = up.parent) {
          // Nested rules follow their parent; keyframe steps are not selectors.
          if (up.type === "rule") return
          if (up.type === "atrule" && up.name.endsWith("keyframes")) return
        }
        rule.selector = selectors.processSync(rule.selector)
      })
    },
  }
}

/** `@<name>/x`: the plugin's own modules, by the name others import them by. */
function ownModules(folder, name) {
  return {
    name: "own-modules",
    setup(build) {
      build.onResolve({ filter: new RegExp(`^@${name}/`) }, (args) =>
        build.resolve(`./${args.path.slice(name.length + 2)}`, {
          kind: args.kind,
          resolveDir: path.join(folder, "web/src"),
        })
      )
    },
  }
}

async function styles(folder, name, others) {
  const own = path.join(folder, "web/src/styles.css")
  const url = (file) => JSON.stringify(file.split(path.sep).join("/"))
  const input = [
    // The app's tokens to build with, none of its CSS: it is already on the page.
    '@import "tailwindcss/theme.css" theme(reference);',
    '@import "tailwindcss/utilities.css" layer(utilities) source(none);',
    '@reference "tw-animate-css";',
    '@reference "shadcn/tailwind.css";',
    '@reference "./theme.css";',
    ...[folder, ...others].map(
      (one) => `@source ${url(path.join(one, "web/src"))};`
    ),
    fs.existsSync(own) ? `@import ${url(own)};` : "",
  ].join("\n")
  const result = await postcss([
    tailwind({ optimize: false }),
    scope(name),
  ]).process(input, { from: path.join(UI, "src/styles/plugin.css") })
  return result.css
}

export async function buildPlugin(folder, others = []) {
  folder = path.resolve(folder)
  const manifest = path.join(folder, "plugin.json")
  const { name, web, requires = [] } = JSON.parse(fs.readFileSync(manifest, "utf8"))
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(name ?? ""))
    throw new Error(`${manifest} needs a name`)
  const entry = ["tsx", "ts", "jsx", "js"]
    .map((ext) => path.join(folder, `web/src/index.${ext}`))
    .find((file) => fs.existsSync(file))
  if (!entry) throw new Error(`There is no web/src/index.tsx in ${folder}`)
  others = others.map((one) => path.resolve(one))
  const given = new Set(
    others.map(
      (one) => JSON.parse(fs.readFileSync(path.join(one, "plugin.json"), "utf8")).name
    )
  )
  for (const module of web?.shared ?? []) {
    const owner = /^@([^/]+)\//.exec(module)?.[1]
    if (owner && requires.some((need) => need.name === owner) && !given.has(owner))
      throw new Error(`${module} is ${owner}'s: give its folder with --with`)
  }
  await esbuild.build({
    entryPoints: [entry],
    outfile: path.join(folder, "web/dist/index.js"),
    bundle: true,
    format: "iife",
    jsx: "automatic",
    minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
    // For the icons, when the plugin has not installed its own.
    nodePaths: [path.join(UI, "node_modules")],
    plugins: [fromApp(web?.shared ?? []), ownModules(folder, name)],
    logLevel: "silent",
  })
  fs.writeFileSync(path.join(folder, "web/dist/index.css"), await styles(folder, name, others))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // `pnpm build-plugin` runs here: a folder is meant from where it was typed.
  const args = process.argv.slice(2)
  const from = (given) => path.resolve(process.env.INIT_CWD ?? "", given)
  const others = []
  for (let at; (at = args.indexOf("--with")) >= 0; ) others.push(...args.splice(at, 2).slice(1))
  const [folder] = args
  if (!folder) {
    console.error("Usage: pnpm build-plugin <plugin folder> [--with <needed plugin>]...")
    process.exit(1)
  }
  await buildPlugin(from(folder), others.map(from))
  console.log("Built web/dist/index.js and web/dist/index.css")
}
