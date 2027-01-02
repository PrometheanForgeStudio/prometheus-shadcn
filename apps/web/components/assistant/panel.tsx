"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { useTranslation } from "react-i18next"
import { BotIcon } from "lucide-react"

import {
  isAssistantOpen,
  setAssistantOpen,
  subscribeAssistant,
} from "@workspace/assistant/panel-store"
import { Button } from "@workspace/ui/components/button"

import { Chat } from "@/components/assistant/chat"
import { useAuth } from "@workspace/app-shell/auth-provider"

/** Whether this user and page have the panel, and whether it is open. */
function usePanel() {
  const { user } = useAuth()
  const pathname = usePathname()
  const shown = React.useSyncExternalStore(subscribeAssistant, isAssistantOpen, () => false)
  // The Assistant page is already the chat.
  const available = user.is_admin && !pathname.startsWith("/assistant")
  return { available, open: available && shown }
}

export function AssistantToggle() {
  const { t } = useTranslation("assistant")
  const { available, open } = usePanel()
  if (!available) return null
  const label = t(open ? "closePanel" : "openPanel")
  return (
    <Button
      variant={open ? "secondary" : "ghost"}
      size="icon-sm"
      aria-label={label}
      aria-expanded={open}
      title={label}
      onClick={() => setAssistantOpen(!open)}
    >
      <BotIcon />
    </Button>
  )
}

export function AssistantPanel() {
  const { t } = useTranslation("assistant")
  const { available, open } = usePanel()
  // Kept once opened, so closing it keeps the chat and the text being typed.
  const [opened, setOpened] = React.useState(false)
  if (open && !opened) setOpened(true)
  if (!available || !opened) return null
  return (
    <aside
      aria-label={t("title")}
      hidden={!open}
      className="fixed inset-0 z-40 bg-background p-3 lg:sticky lg:top-2 lg:z-auto lg:my-2 lg:mr-2 lg:h-[calc(100svh-1rem)] lg:w-96 lg:shrink-0 lg:rounded-xl lg:shadow-sm xl:w-[30rem]"
    >
      <Chat panel={{ open, onClose: () => setAssistantOpen(false) }} />
    </aside>
  )
}
