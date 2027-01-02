/** Whether the side panel with the assistant is open, remembered in this browser. */
const KEY = "assistant-panel"
const listeners = new Set<() => void>()
let open: boolean | null = null

export function isAssistantOpen() {
  return (open ??= localStorage.getItem(KEY) === "open")
}

export function setAssistantOpen(next: boolean) {
  open = next
  localStorage.setItem(KEY, next ? "open" : "closed")
  listeners.forEach((listener) => listener())
}

/** Opens the side panel, for a page that has something to ask there. */
export const openAssistant = () => setAssistantOpen(true)

export function subscribeAssistant(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
