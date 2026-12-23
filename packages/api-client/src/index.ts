/**
 * Lightweight typed fetch client for the Athena backend.
 *
 * Same-origin: in production FastAPI serves the UI, and in development
 * `next dev` proxies /api to the server.
 *
 * Sets `X-CSRF-Token` on every non-safe request after login/setup.
 * Calls `onUnauthorized` handler when a non-auth request returns 401.
 */

export type UserOut = { id: number; username: string; is_admin: boolean }

export type AuthStatus = {
  setup_required: boolean
  user: UserOut | null
  csrf_token: string | null
}

export type Credentials = { username: string; password: string }

export type LoginResponse = { csrf_token: string | null }

export type SetupResponse = LoginResponse

/** Ai settings held on the server and edited on the Settings → AI page. */
export type AiSettings = {
  default_model: { provider_id: string; model: string } | null
  title_model: { provider_id: string; model: string } | null
  advisor_model: { provider_id: string; model: string } | null
  refine_answers: boolean
  memory_enabled: boolean
  web_research_enabled: boolean
  shell_enabled: boolean
  shell_commands?: string[]
  spend_limit_usd?: number | null
  review_model: { provider_id: string; model: string } | null
  review_tool_calls: boolean
  docker_sandbox_enabled: boolean
  durable_execution_enabled: boolean
  coding_stack_enabled: boolean
  browser_use_enabled: boolean
  code_mode_enabled: boolean
  mcp_servers: { id: string; name: string; transport: { type: string; command?: string; args?: string[]; url?: string } }[]
}

/** A provider kind listed by /api/assistant/kinds. */
export type ProviderKind = {
  id: string
  label: string
  group: "cloud" | "local" | "custom"
  fields: ProviderField[]
}

/** A field on a provider kind's add/edit form. */
export type ProviderField = {
  key: string
  label: string
  required: boolean
  secret: boolean
  placeholder?: string
  default?: string
  help?: string
}

/** A saved provider returned by /api/assistant/providers. */
export type ProviderOut = {
  id: string
  kind: string
  name: string
  values: Record<string, string>
  secrets_set: string[]
}

/** ProviderModels entry for /api/assistant/models. */
export type ProviderModels = {
  provider_id: string
  provider_name: string
  models: ProviderModel[]
}

export type ProviderModel = {
  id: string
  name: string | null
  tools: boolean | null
}

/** ModelRef identifies one model on one provider. */
export type ModelRef = {
  provider_id: string
  model: string
}

/** Integration kind listed by /api/assistant/integrations/kinds. */
export type IntegrationKindOut = {
  id: string
  label: string
  description: string
}

/** IntegrationOut returned by /api/assistant/integrations. */
export type IntegrationOut = {
  id: string
  kind: string
  name: string
  transport: IntegrationTransport
  token_env?: string | null
  token_header?: string | null
  secrets_set?: string[]
}

export type IntegrationTransport =
  | { type: "stdio"; command: string; args?: string[] }
  | { type: "http"; url: string }

/** IntegrationIn sent to create/update an integration. */
export type IntegrationIn = {
  id: string
  kind: string
  name: string
  transport: IntegrationTransport
  token_env?: string | null
  token_header?: string | null
  token?: string
}

/**
 * One assistant conversation. `GET /api/assistant/conversations` returns these
 * with `model` (not provider_id/model strings) and no `history`; the full
 * `messages` (and usage/plan) come from `GET /api/assistant/conversations/{id}`.
 */
export type Conversation = {
  id: string
  title: string
  model: ModelRef | null
  created_at: string
  updated_at: string
}

/** One part of a chat message: text, reasoning, or a tool call/result. */
export type ChatPart = {
  type: "text" | "reasoning" | "tool"
  text?: string | null
  tool_call_id?: string | null
  tool_name?: string | null
  args?: unknown
  result?: string | null
  error?: string | null
  state?: "running" | "done" | "error" | "approval" | "question" | "denied" | null
  summary?: string | null
  destructive?: boolean
  job_id?: string | null
  draft?: boolean
}

export type ChatMessage = {
  id: string
  role: "user" | "assistant"
  parts: ChatPart[]
}

export type ChatUsage = {
  input_tokens: number
  output_tokens: number
  cost: number | null
}

export type PlanStep = {
  id: string
  content: string
  status: "pending" | "in_progress" | "completed" | "cancelled" | "blocked"
  active_form: string
}

/** Everything the assistant detail endpoint returns for one conversation. */
export type ConversationDetail = {
  id: string
  title: string
  model: ModelRef | null
  created_at: string
  updated_at: string
  messages: ChatMessage[]
  running: boolean
  naming: boolean
  usage: ChatUsage
  spend_limit_usd: number | null
  plan: PlanStep[]
}

/** A saved conversation plus its detail (the list returns Conversation). */
export type ConversationWithDetail = Conversation & ConversationDetail

/** One tool call waiting on the admin's Approve/Deny (from the `approval` event). */
export type ApprovalCall = {
  id: string
  name: string
  args: unknown
  summary: string
  destructive: boolean
}

/** The SSE stream events a reply (or an approvals answer) emits. */
export type AssistantEvent =
  | { event: "text"; data: { delta: string; new?: boolean } }
  | { event: "reasoning"; data: { delta: string; new?: boolean } }
  | {
      event: "tool-call"
      data: { id: string; name: string; args: unknown }
    }
  | {
      event: "tool-result"
      data: { id: string; result?: string | null; error?: string | null; denied?: boolean }
    }
  | {
      event: "approval"
      data: { calls: ApprovalCall[] }
    }
  | { event: "question"; data: { ids: string[] } }
  | { event: "plan"; data: { steps: PlanStep[] } }
  | { event: "job"; data: { id: string; job_id: string; title: string } }
  | { event: "title"; data: { title: string } }
  | { event: "usage"; data: ChatUsage }
  | { event: "stopped"; data: Record<string, never> }
  | { event: "error"; data: { message: string } }
  | { event: "done"; data: Record<string, never> }

/** A user row returned by /api/users. */
export type UserRow = {
  id: number
  username: string
  is_admin: boolean
  created_at: string
}

/** A host capability reported by /api/system/capabilities. */
export type Capability = {
  id: string
  label: string
  status: "ready" | "stopped" | "missing" | "unsupported" | "needs_privilege"
  endpoint?: string | null
  provider?: string | null
  detail?: string | null
}

export type CapabilityManifest = {
  capabilities: Capability[]
}

/** Server version reported by /api/system/version. */
export type Version = {
  version: string
}

/** Update status returned by /api/settings/update. */
export type UpdateStatus = {
  enabled: boolean
  installed: string
  latest: string | null
  last_checked: string | null
}

/** Update notice toggle sent to /api/settings/update. */
export type UpdateToggle = {
  enabled: boolean
}

/** Result of triggering a self-update via /api/settings/update/self. */
export type SelfUpdateResult = {
  started: boolean
  /** Version being installed (null if it didn't start). */
  version: string | null
  /** Error message if the update couldn't start. */
  error: string | null
}

/** Current status of a self-update, polled from /api/settings/update/self/status. */
export type SelfUpdateStatus = {
  status: "idle" | "preparing" | "downloading" | "installing" | "done" | "failed"
  version: string | null
  error: string | null
  detail: string | null
}

export type Schemas = {
  AiSettings: AiSettings
  ProviderKind: ProviderKind
  ProviderOut: ProviderOut
  ProviderModels: ProviderModels
  ModelRef: ModelRef
  IntegrationKindOut: IntegrationKindOut
  IntegrationOut: IntegrationOut
  IntegrationIn: IntegrationIn
  Conversation: Conversation
  ConversationDetail: ConversationDetail
  ChatMessage: ChatMessage
  ChatPart: ChatPart
  PlanStep: PlanStep
  ChatUsage: ChatUsage
  ApprovalCall: ApprovalCall
  AssistantEvent: AssistantEvent
  UserRow: UserRow
  Capability: Capability
  CapabilityManifest: CapabilityManifest
  Version: Version
  UpdateStatus: UpdateStatus
  UpdateToggle: UpdateToggle
  SelfUpdateResult: SelfUpdateResult
  SelfUpdateStatus: SelfUpdateStatus
}

let csrfToken: string | null = null
let unauthorizedHandler: (() => void) | null = null

/** Set after login/setup/status; sent as X-CSRF-Token on every write. */
export function setCsrfToken(token: string | null): void {
  csrfToken = token
}

/** The session's CSRF token. */
export function getCsrfToken(): string | null {
  return csrfToken
}

/**
 * Called when a non-auth request comes back 401 (session expired or signed out
 * elsewhere).
 */
export function onUnauthorized(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

async function request<T = unknown>(
  path: string,
  { method = "GET", body, params }: {
    method?: string
    body?: unknown
    params?: { path?: Record<string, string | number> }
  } = {}
): Promise<{ data: T | null; error: unknown }> {
  let resolved = path
  if (params?.path) {
    for (const [key, value] of Object.entries(params.path)) {
      resolved = resolved.replace(`{${key}}`, String(value))
    }
  }

  const headers: Record<string, string> = {}
  if (body !== undefined) {
    headers["Content-Type"] = "application/json"
  }
  if (csrfToken && !SAFE_METHODS.has(method)) {
    headers["X-CSRF-Token"] = csrfToken
  }

  let response: Response
  try {
    response = await fetch(resolved, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (error) {
    return { data: null, error }
  }

  if (response.status === 401 && !resolved.startsWith("/api/auth/")) {
    unauthorizedHandler?.()
  }

  let data: T | null = null

  const contentType = response.headers.get("content-type") ?? ""
  if (contentType.includes("application/json")) {
    try {
      data = (await response.json()) as T
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    return { data, error: response.statusText }
  }

  return { data, error: null }
}

export const api = {
  GET: <T = unknown>(path: string) => request<T>(path, { method: "GET" }),
  POST: <T = unknown>(
    path: string,
    opts?: { body?: unknown; params?: { path?: Record<string, string | number> } }
  ) => request<T>(path, { method: "POST", body: opts?.body, params: opts?.params }),
  PUT: <T = unknown>(
    path: string,
    opts?: { body?: unknown; params?: { path?: Record<string, string | number> } }
  ) => request<T>(path, { method: "PUT", body: opts?.body, params: opts?.params }),
  PATCH: <T = unknown>(
    path: string,
    opts?: { body?: unknown; params?: { path?: Record<string, string | number> } }
  ) => request<T>(path, { method: "PATCH", body: opts?.body, params: opts?.params }),
  DELETE: <T = unknown>(
    path: string,
    opts?: { params?: { path?: Record<string, string | number> } }
  ) => request<T>(path, { method: "DELETE", params: opts?.params }),
}

/** A readable message from a FastAPI error body (`detail` string or validation list). */
export function errorMessage(error: unknown, fallback = "Something went wrong"): string {
  if (error && typeof error === "object" && "detail" in error) {
    const detail = (error as { detail: unknown }).detail
    if (typeof detail === "string") return detail
    if (Array.isArray(detail)) {
      return detail
        .map((d) => {
          const item = d as { loc?: unknown[]; msg?: string }
          const field = item.loc?.[item.loc.length - 1]
          const msg = (item.msg ?? "").replace(/^Value error, /, "")
          return field ? `${String(field)}: ${msg}` : msg
        })
        .join(". ")
    }
  }
  if (typeof error === "string") return error
  return fallback
}
