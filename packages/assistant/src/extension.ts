import * as React from "react"

import type { ChatPart } from "@workspace/assistant/use-chat"

/** Text sent with a message, shown with it under its name, which starts with "@". */
export type ContextFile = { name: string; text: string }

/** Something a message can name as `@name`, which sends its text along. */
export type Reference = ContextFile & { label: string }

export type ChatContext = {
  /** What the person has on screen, sent from the side panel unless they take it off.
   * `attach` may first save what they see. */
  current?: { label: string; attach: () => Promise<ContextFile> }
  references: Reference[]
}

/** What an app adds to the assistant. Every part of it is optional. */
export type AssistantExtension = {
  /** Shown under a finished reply, such as buttons for what its calls made. */
  ReplyExtras?: React.ComponentType<{ parts: ChatPart[] }>
  /** The file or files of a `model`, `image`, `audio`, `video` or `gallery` block of
   * agent-drawn UI. */
  renderFile?: (block: Record<string, unknown>) => React.ReactNode
  /** Messages offered in an empty chat. A hook, so they can be translated. */
  useSuggestions?: () => string[]
  /** A hook. */
  useChatContext?: () => ChatContext
}

/**
 * Several extensions as one, such as the app's and its plugins'. Its hooks call each of
 * theirs, so a component that uses it must be remounted when the list changes.
 */
export function mergeExtensions(
  extensions: AssistantExtension[]
): AssistantExtension {
  const with_ = <K extends keyof AssistantExtension>(key: K) =>
    extensions.flatMap((e) => (e[key] ? [e[key]!] : []))
  const extras = with_("ReplyExtras")
  const renderers = with_("renderFile")
  const suggestions = with_("useSuggestions")
  const contexts = with_("useChatContext")
  return {
    ReplyExtras: extras.length
      ? ({ parts }) =>
          React.createElement(
            React.Fragment,
            null,
            ...extras.map((Extra) => React.createElement(Extra, { parts }))
          )
      : undefined,
    renderFile: renderers.length
      ? (block) => {
          for (const render of renderers) {
            const drawn = render(block)
            if (drawn) return drawn
          }
          return null
        }
      : undefined,
    useSuggestions: suggestions.length
      ? function useSuggestions() {
          return suggestions.flatMap((use) => use())
        }
      : undefined,
    useChatContext: contexts.length
      ? function useChatContext() {
          const all = contexts.map((use) => use())
          return {
            current: all.find((c) => c.current)?.current,
            references: all.flatMap((c) => c.references),
          }
        }
      : undefined,
  }
}
