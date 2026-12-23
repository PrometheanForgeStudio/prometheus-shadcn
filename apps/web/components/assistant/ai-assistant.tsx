"use client"

import * as React from "react"
import { useTranslation } from "react-i18next"
import {
  AlertCircleIcon,
  BotIcon,
  CheckIcon,
  Loader2Icon,
  PlusIcon,
  SendIcon,
  StopCircleIcon,
  Trash2Icon,
} from "lucide-react"

import {
  api,
  errorMessage,
  type AssistantEvent,
  type ChatPart,
  type ChatUsage,
  type Conversation,
  type ConversationDetail,
  type ModelRef,
  type PlanStep,
} from "@workspace/api-client"
import { useModels, type ModelRef as UsedModelRef } from "@/components/assistant/use-models"
import { getCsrfToken } from "@workspace/api-client"
import { ModelPicker } from "@/components/assistant/model-picker"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@workspace/ui/components/empty"
import { Input } from "@workspace/ui/components/input"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Separator } from "@workspace/ui/components/separator"
import { Spinner } from "@workspace/ui/components/spinner"
import { toast } from "@workspace/ui/components/toast"
import { Switch } from "@workspace/ui/components/switch"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
/** Read one SSE stream (`POST` to a StreamingResponse) and hand every event to `onEvent`. */
async function readAssistantStream(
  response: Response,
  onEvent: (e: AssistantEvent) => void,
  onDone: () => void
): Promise<void> {
  if (!response.ok) {
    const text = await response.text().catch(() => "")
    const message = errorMessage(text || response.statusText, "Request failed")
    onEvent({ event: "error", data: { message } })
    onDone()
    return
  }
  const reader = response.body?.getReader()
  if (!reader) {
    onDone()
    return
  }
  const decoder = new TextDecoder()
  let buffer = ""
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      // SSE frames are `data: {...}\n\n`
      const frames = buffer.split("\n\n")
      buffer = frames.pop() ?? ""
      for (const frame of frames) {
        const dataLine = frame
          .split("\n")
          .find((line) => line.startsWith("data: "))
        if (!dataLine) continue
        try {
          const parsed = JSON.parse(dataLine.slice(6)) as AssistantEvent["data"] & { event?: string }
          const event = frame
            .split("\n")
            .find((line) => line.startsWith("event: "))
          const eventName = event ? event.slice(7) : "message"
          onEvent({ event: eventName, data: parsed } as AssistantEvent)
        } catch {
          // Ignore a malformed frame rather than dropping the whole stream.
        }
      }
    }
  } finally {
    reader.releaseLock()
  }
  onDone()
}

/** The conversation list plus its detail for the selected chat. */
function useConversations() {
  const [conversations, setConversations] = React.useState<Conversation[]>([])
  const [loading, setLoading] = React.useState(true)

  async function load() {
    setLoading(true)
    const { data } = await api.GET<Conversation[]>("/api/assistant/conversations")
    if (data) setConversations(data)
    setLoading(false)
  }

  React.useEffect(() => {
    void load()
  }, [])

  async function create(): Promise<Conversation | null> {
    const { data } = await api.POST<Conversation>("/api/assistant/conversations", {
      body: { model: undefined },
    })
    if (data) {
      setConversations((cs) => [data, ...cs])
    }
    return data
  }

  async function remove(id: string) {
    const { error } = await api.DELETE("/api/assistant/conversations/{conversation_id}", {
      params: { path: { conversation_id: id } },
    })
    if (!error) {
      setConversations((cs) => cs.filter((c) => c.id !== id))
    }
    return !error
  }

  return { conversations, loading, create, remove, reload: load }
}

/** A live reply being built up: text, reasoning, tool calls/results, pending actions. */
type Reply = {
  parts: ChatPart[]
  pendingApprovals: Map<string, { id: string; name: string; args: unknown; summary: string; destructive: boolean }>
  pendingQuestionIds: string[]
  plan: PlanStep[]
  usage: ChatUsage | null
  naming: boolean
  started: boolean
}

function emptyReply(): Reply {
  return { parts: [], pendingApprovals: new Map(), pendingQuestionIds: [], plan: [], usage: null, naming: false, started: false }
}

/** The assistant chat page: conversation sidebar + streaming message area. */
export function AiAssistant() {
  const { t } = useTranslation("assistant")
  const { conversations, loading, create, remove, reload } = useConversations()
  const { providers, reload: reloadModels } = useModels()
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [detail, setDetail] = React.useState<ConversationDetail | null>(null)
  const [reply, setReply] = React.useState<Reply>(emptyReply())
  const [input, setInput] = React.useState("")
  const [sending, setSending] = React.useState(false)
  const [stopped, setStopped] = React.useState(false)
  const [noProviders, setNoProviders] = React.useState(false)
  const [pendingAnswer, setPendingAnswer] = React.useState<null | {
    ids: string[]
    decisions: Map<string, boolean>
  }>(null)
  const replyRef = React.useRef<Reply>(emptyReply())
  React.useEffect(() => {
    replyRef.current = reply
  }, [reply])

  React.useEffect(() => {
    if (providers) setNoProviders(providers.length === 0)
  }, [providers])

  async function openConversation(id: string) {
    setSelectedId(id)
    setReply(emptyReply())
    const { data } = await api.GET<ConversationDetail>(
      `/api/assistant/conversations/${id}`
    )
    if (data) {
      setDetail(data)
      setReply({
        parts: data.messages.flatMap((m) => m.parts),
        pendingApprovals: new Map(),
        pendingQuestionIds: [],
        plan: data.plan,
        usage: data.usage,
        naming: data.naming,
        started: true,
      })
    } else {
      toast.add({ title: t("chat.startFailed"), type: "error" })
    }
  }

  React.useEffect(() => {
    if (!loading && !selectedId && conversations.length > 0) {
      if (conversations[0]) void openConversation(conversations[0].id)
    }
  }, [loading, conversations, selectedId, openConversation])

  async function handleNewChat() {
    if (noProviders) return
    const c = await create()
    if (c) {
      await openConversation(c.id)
      reloadModels()
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm(t("chat.deleteChat", { title: conversations.find((c) => c.id === id)?.title ?? id }))) return
    if (!(await remove(id))) {
      toast.add({ title: t("chat.deleteFailed"), type: "error" })
      return
    }
    if (selectedId === id) {
      setSelectedId(null)
      setDetail(null)
      setReply(emptyReply())
      if (conversations.length > 1 && conversations[0]) if (conversations[0]) void openConversation(conversations[0].id)
    }
  }

  async function send(text: string, model: ModelRef | null) {
    if (!selectedId || !text.trim()) return
    setSending(true)
    setStopped(false)
    const r: Reply = emptyReply()
    r.started = true
    setReply(r)
    replyRef.current = r

    const headers: Record<string, string> = { "Content-Type": "application/json" }
    const csrf = getCsrfToken()
    if (csrf) headers["X-CSRF-Token"] = csrf

    let response: Response
    try {
      response = await fetch(`/api/assistant/conversations/${selectedId}/messages`, {
        method: "POST",
        headers,
        body: JSON.stringify({ text, model: model ?? undefined }),
      })
    } catch (err) {
      setReply(emptyReply())
      setSending(false)
      toast.add({ title: t("chat.failed"), description: errorMessage(err), type: "error" })
      return
    }

    await readAssistantStream(response, (ev) => {
      setReply((prev) => {
        const next: Reply = { ...prev, parts: [...prev.parts] }
        // Text deltas append to the last text part.
        if (ev.event === "text") {
          const last = next.parts[next.parts.length - 1]
          if (last && last.type === "text") {
            last.text = (last.text ?? "") + ev.data.delta
          } else {
            next.parts.push({ type: "text", text: ev.data.delta })
          }
        } else if (ev.event === "reasoning") {
          const last = next.parts[next.parts.length - 1]
          if (last && last.type === "reasoning") {
            last.text = (last.text ?? "") + ev.data.delta
          } else {
            next.parts.push({ type: "reasoning", text: ev.data.delta })
          }
        } else if (ev.event === "tool-call") {
          next.parts.push({
            type: "tool",
            tool_call_id: ev.data.id,
            tool_name: ev.data.name,
            args: ev.data.args,
            state: "running",
          })
        } else if (ev.event === "tool-result") {
          const tp = next.parts.find((p) => p.type === "tool" && p.tool_call_id === ev.data.id)
          if (tp) {
            tp.state = ev.data.denied ? "denied" : ev.data.error ? "error" : "done"
            tp.result = ev.data.result ?? undefined
            tp.error = ev.data.error ?? undefined
          }
        } else if (ev.event === "approval") {
          const map = new Map(next.pendingApprovals)
          for (const c of ev.data.calls) {
            map.set(c.id, c)
            const tp = next.parts.find((p) => p.type === "tool" && p.tool_call_id === c.id)
            if (tp) {
              tp.state = "approval"
              tp.summary = c.summary
              tp.destructive = c.destructive
            }
          }
          next.pendingApprovals = map
        } else if (ev.event === "question") {
          next.pendingQuestionIds = ev.data.ids
        } else if (ev.event === "plan") {
          next.plan = ev.data.steps
        } else if (ev.event === "usage") {
          next.usage = ev.data
        } else if (ev.event === "title") {
          // Title model renamed the chat; refresh the list.
          void reload()
        } else if (ev.event === "stopped") {
          setStopped(true)
        } else if (ev.event === "error") {
          toast.add({ title: ev.data.message, type: "error" })
        } else if (ev.event === "done") {
          // done
        }
        replyRef.current = next
        return next
      })
    }, () => {
      setSending(false)
    })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (sending || !selectedId) return
    const text = input.trim()
    if (!text) return
    setInput("")
    setStopped(false)
    await send(text, detail?.model ?? null)
  }

  function stop() {
    setStopped(true)
  }

  function answerApprovals(decisions: Array<{ id: string; approve: boolean; reason?: string }>) {
    void api.POST(
      `/api/assistant/conversations/${selectedId}/approvals`,
      { body: { decisions, answers: [] } }
    ).then(({ error }) => {
      if (error) {
        toast.add({ title: t("chat.failed"), description: errorMessage(error), type: "error" })
      }
    })
  }

  if (loading) {
    return (
      <div className="flex h-svh items-center justify-center">
        <Spinner className="size-6 text-muted-foreground" />
      </div>
    )
  }

  if (noProviders) {
    return (
      <div className="flex h-svh items-center justify-center p-6">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>{t("noProviders.title")}</CardTitle>
            <CardDescription>{t("noProviders.description")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => (window.location.href = "/settings/ai/")}>
              {t("noProviders.openSettings")}
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex h-svh">
      <ConversationList
        conversations={conversations}
        selectedId={selectedId}
        onSelect={openConversation}
        onNewChat={handleNewChat}
        onDelete={handleDelete}
        loading={loading}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <ChatHeader
          detail={detail}
          providers={providers}
          onModelChange={(m) =>
            void api
              .PATCH(`/api/assistant/conversations/${selectedId}`, {
                body: { model: m },
              })
              .then(() => reload())
          }
        />
        <ScrollArea className="flex-1">
          <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
            {!reply.started ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                {t("chat.emptyTitle")}
              </div>
            ) : (
              <>
                {reply.parts.map((part, i) => (
                  <MessagePart key={i} part={part} />
                ))}
                {reply.plan.length > 0 && <PlanView steps={reply.plan} />}
                <UsageLine usage={reply.usage} limit={detail?.spend_limit_usd ?? null} />
                {reply.pendingQuestionIds.length > 0 && (
                  <QuestionsCard ids={reply.pendingQuestionIds} onSkip={() => answerApprovals([])} />
                )}
                {reply.pendingApprovals.size > 0 && (
                  <ApprovalsCard
                    approvals={Array.from(reply.pendingApprovals.values())}
                    onDecide={(id, approve) =>
                      answerApprovals([{ id, approve }])
                    }
                  />
                )}
              </>
            )}
          </div>
        </ScrollArea>
        <Composer
          input={input}
          setInput={setInput}
          sending={sending}
          stopped={stopped}
          onSubmit={handleSubmit}
          onStop={stop}
        />
      </div>
    </div>
  )
}

function ConversationList({
  conversations,
  selectedId,
  onSelect,
  onNewChat,
  onDelete,
  loading,
}: {
  conversations: Conversation[]
  selectedId: string | null
  onSelect: (id: string) => void
  onNewChat: () => void
  onDelete: (id: string) => void
  loading: boolean
}) {
  const { t } = useTranslation("assistant")

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-background">
      <div className="flex h-12 items-center gap-2 border-b border-border px-4">
        <BotIcon className="size-4" />
        <span className="text-sm font-medium">{t("chat.chats")}</span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto"
          onClick={onNewChat}
          aria-label={t("chat.newChat")}
        >
          <PlusIcon className="size-4" />
        </Button>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {loading ? (
          <div className="py-4 text-center text-sm text-muted-foreground">
            <Spinner className="mx-auto size-4" />
          </div>
        ) : conversations.length === 0 ? (
          <div className="py-4 text-center text-sm text-muted-foreground">
            {t("chat.noChats")}
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            {conversations.map((c) => (
              <div key={c.id} className="flex items-center gap-1">
                <button
                  onClick={() => onSelect(c.id)}
                  className={`flex-1 truncate rounded-md px-3 py-2 text-left text-sm transition-colors ${
                    c.id === selectedId
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:bg-muted/50"
                  }`}
                >
                  {c.title}
                </button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onDelete(c.id)}
                  aria-label={t("chat.deleteChat", { title: c.title })}
                >
                  <Trash2Icon className="size-3" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  )
}

function ChatHeader({
  detail,
  providers,
  onModelChange,
}: {
  detail: ConversationDetail | null
  providers: ReturnType<typeof useModels>["providers"]
  onModelChange: (m: ModelRef) => void
}) {
  const { t } = useTranslation("assistant")
  const model = detail?.model ?? null

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-4">
      <span className="text-sm font-medium">{detail?.title ?? t("chat.emptyTitle")}</span>
      <div className="ml-auto flex items-center gap-2">
        {detail && (
          <span className="text-xs text-muted-foreground">
            {detail.model
              ? `${detail.model.provider_id} · ${detail.model.model}`
              : t("model.pick")}
          </span>
        )}
        <ModelPicker
          providers={providers}
          value={model}
          onChange={onModelChange}
          variant="button"
          id="chat-model"
        />
      </div>
    </header>
  )
}

function MessagePart({ part }: { part: ChatPart }) {
  const { t } = useTranslation("assistant")

  if (part.type === "reasoning") {
    if (!part.text) return null
    return (
      <details className="text-sm text-muted-foreground">
        <summary className="cursor-pointer text-xs uppercase">
          {t("steps.thinking")}
        </summary>
        <div className="whitespace-pre-wrap text-sm">{part.text}</div>
      </details>
    )
  }

  if (part.type === "tool") {
    const label = part.tool_name ?? ""
    if (part.state === "running") {
      return (
        <div className="flex items-center gap-2 rounded-md border p-3 text-sm">
          <Loader2Icon className="size-4 animate-spin" />
          {label || part.tool_name}
        </div>
      )
    }
    if (part.state === "approval") {
      return (
        <Alert>
          <AlertTitle>{t("steps.approvalNeeded", { title: part.summary ?? part.tool_name ?? "" })}</AlertTitle>
          <AlertDescription>{t("steps.approvalIntro")}</AlertDescription>
        </Alert>
      )
    }
    if (part.state === "denied") {
      return (
        <Alert variant="destructive">
          <AlertTitle>{t("steps.denied", { title: part.summary ?? part.tool_name ?? "" })}</AlertTitle>
        </Alert>
      )
    }
    if (part.state === "error") {
      return (
        <Alert variant="destructive">
          <AlertTitle>{t("steps.failed", { title: part.tool_name ?? "" })}</AlertTitle>
          {part.error && <AlertDescription>{part.error}</AlertDescription>}
        </Alert>
      )
    }
    return (
      <div className="rounded-md border p-3">
        <div className="flex items-center gap-2 text-sm">
          <CheckIcon className="size-4" />
          {label || part.tool_name}
        </div>
        {part.result && (
          <pre className="mt-2 overflow-x-auto text-xs text-muted-foreground">
            {part.result}
          </pre>
        )}
      </div>
    )
  }

  // text
  if (!part.text) return null
  return (
    <div
      className={
        part.draft
          ? "text-sm text-muted-foreground"
          : "whitespace-pre-wrap text-sm"
      }
    >
      {part.draft && <span className="mb-1 block text-xs uppercase">{t("steps.draft")}</span>}
      {part.text}
    </div>
  )
}

function PlanView({ steps }: { steps: PlanStep[] }) {
  const { t } = useTranslation("assistant")
  const done = steps.filter((s) => s.status === "completed").length
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("plan.title")}</CardTitle>
        <CardDescription>
          {t("plan.progress", { done, total: steps.length })}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {steps.map((s) => (
          <div key={s.id} className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">{s.status}</span>
            <span>{s.content}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function UsageLine({ usage, limit }: { usage: ChatUsage | null; limit: number | null }) {
  const { t } = useTranslation("assistant")
  if (!usage) return null
  const spent = usage.cost != null ? `$${usage.cost.toFixed(4)}` : t("spend.unknown")
  const tokens = t("spend.tokens_other", {
    formatted: `${usage.input_tokens + usage.output_tokens}`,
  })
  return (
    <div className="text-xs text-muted-foreground">
      {t("spend.usage")}: {spent} · {tokens}
      {limit != null && ` · ${t("spend.ofLimit", { spent, limit: `$${limit}` })}`}
    </div>
  )
}

function ApprovalsCard({
  approvals,
  onDecide,
}: {
  approvals: Array<{ id: string; name: string; args: unknown; summary: string; destructive: boolean }>
  onDecide: (id: string, approve: boolean) => void
}) {
  const { t } = useTranslation("assistant")

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("steps.approvalIntro")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {approvals.map((a) => (
          <div key={a.id} className="flex items-start justify-between gap-3 rounded-md border p-3">
            <div className="min-w-0">
              <div className="text-sm font-medium">
                {t("steps.withSubject", { title: a.name, subject: "" })}
              </div>
              <div className="text-xs text-muted-foreground">{a.summary}</div>
              <pre className="mt-2 overflow-x-auto text-xs">{JSON.stringify(a.args)}</pre>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" onClick={() => onDecide(a.id, true)}>
                <CheckIcon className="size-4" />
                {t("steps.approve")}
              </Button>
              <Button size="sm" variant="destructive" onClick={() => onDecide(a.id, false)}>
                {t("steps.deny")}
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function QuestionsCard({ ids, onSkip }: { ids: string[]; onSkip: () => void }) {
  const { t } = useTranslation("assistant")
  const [headers, setHeaders] = React.useState<string[]>(ids)
  const [answers, setAnswers] = React.useState<Record<string, string>>({})

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("question.title")}</CardTitle>
        <CardDescription>{t("question.intro")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {headers.map((id) => (
          <div key={id}>
            <label className="text-sm font-medium">{id}</label>
            <Input
              value={answers[id] ?? ""}
              onChange={(e) => setAnswers((a) => ({ ...a, [id]: e.target.value }))}
              placeholder={t("question.ownAnswerPlaceholder")}
            />
          </div>
        ))}
        <div className="flex gap-2">
          <Button size="sm" onClick={onSkip}>
            {t("question.send")}
          </Button>
          <Button size="sm" variant="outline" onClick={onSkip}>
            {t("question.skip")}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function Composer({
  input,
  setInput,
  sending,
  stopped,
  onSubmit,
  onStop,
}: {
  input: string
  setInput: (v: string) => void
  sending: boolean
  stopped: boolean
  onSubmit: (e: React.FormEvent) => void
  onStop: () => void
}) {
  const { t } = useTranslation("assistant")

  return (
    <form onSubmit={onSubmit} className="shrink-0 border-t border-border p-4">
      <div className="mx-auto flex max-w-3xl items-end gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={sending ? t("chat.placeholderWaiting") : t("chat.placeholder")}
          disabled={sending}
          className="flex-1"
        />
        {sending && !stopped ? (
          <Button type="button" variant="outline" onClick={onStop}>
            <StopCircleIcon className="size-4" />
            {t("chat.stop")}
          </Button>
        ) : (
          <Button type="submit" disabled={sending || !input.trim()}>
            <SendIcon className="size-4" />
            {t("chat.send")}
          </Button>
        )}
      </div>
    </form>
  )
}
