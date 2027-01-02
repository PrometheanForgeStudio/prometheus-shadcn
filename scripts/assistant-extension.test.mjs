import assert from "node:assert/strict"
import { test } from "node:test"

import { mergeExtensions } from "../packages/assistant/src/extension.ts"

test("extensions add up: suggestions and references in order, the first file drawn", () => {
  const merged = mergeExtensions([
    { useSuggestions: () => ["a"], renderFile: () => null },
    {
      useSuggestions: () => ["b"],
      renderFile: () => "drawn",
      useChatContext: () => ({ references: [{ name: "x", text: "", label: "X" }] }),
    },
    {},
  ])
  assert.deepEqual(merged.useSuggestions(), ["a", "b"])
  assert.equal(merged.renderFile({}), "drawn")
  assert.equal(merged.useChatContext().references.length, 1)
  assert.equal(merged.ReplyExtras, undefined)
  assert.equal(mergeExtensions([]).useSuggestions, undefined)
})
