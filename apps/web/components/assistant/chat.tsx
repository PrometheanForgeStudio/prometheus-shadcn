"use client"

import * as React from "react"
import { useTranslation } from "react-i18next"

import { Assistant, type Panel } from "@workspace/assistant/assistant"
import {
  mergeExtensions,
  type AssistantExtension,
} from "@workspace/assistant/extension"

import { useAuth } from "@workspace/app-shell/auth-provider"
import {
  PluginContained,
  usePluginExtensions,
} from "@workspace/plugin-sdk/host"

/** What the plugins add to the assistant, as one extension. */
function usePluginAssistant() {
  const added = usePluginExtensions<AssistantExtension>("assistant")
  const extension = React.useMemo(
    () =>
      mergeExtensions(
        added.map(({ plugin, item }) => {
          const Extra = item.ReplyExtras
          if (!Extra) return item
          const ReplyExtras: typeof Extra = (props) => (
            <PluginContained plugin={plugin}>
              <Extra {...props} />
            </PluginContained>
          )
          return { ...item, ReplyExtras }
        })
      ),
    [added]
  )
  // The chat is drawn anew when they change: their hooks are called as its own.
  return { extension, key: added.map((a) => a.plugin).join() }
}

export function Chat({ panel }: { panel?: Panel }) {
  const { user } = useAuth()
  const { t } = useTranslation("ai")
  const { extension, key } = usePluginAssistant()
  // The server refuses everyone else; this is only so they see why.
  if (!user.is_admin) return <p>{t("adminOnly")}</p>
  return <Assistant key={key} panel={panel} extension={extension} />
}
