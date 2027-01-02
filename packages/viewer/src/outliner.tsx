"use client"

import * as React from "react"
import { useTranslation } from "react-i18next"
import {
  BoneIcon,
  BoxIcon,
  CameraIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  EyeIcon,
  EyeOffIcon,
  FocusIcon,
  FolderIcon,
  LightbulbIcon,
} from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { cn } from "@workspace/ui/lib/utils"
import {
  pathTo,
  shown,
  type NodeType,
  type OutlineNode,
} from "@workspace/viewer/outline"

const ICONS: Record<NodeType, typeof BoxIcon> = {
  group: FolderIcon,
  mesh: BoxIcon,
  bone: BoneIcon,
  light: LightbulbIcon,
  camera: CameraIcon,
}

type Row = { node: OutlineNode; depth: number; open: boolean; parent?: string }

/** The rows on screen. A filter shows what matches, with the way down to it, all open. */
function rowsOf(nodes: OutlineNode[], closed: Set<string>, words: string) {
  const wanted = words.trim().toLowerCase()
  const matches = (n: OutlineNode): boolean =>
    n.name.toLowerCase().includes(wanted) || n.children.some(matches)
  const rows: Row[] = []
  const walk = (list: OutlineNode[], depth: number, parent?: string) => {
    for (const node of list) {
      if (wanted && !matches(node)) continue
      const open = !!wanted || !closed.has(node.id)
      rows.push({ node, depth, open, parent })
      if (open) walk(node.children, depth + 1, node.id)
    }
  }
  walk(nodes, 0)
  return rows
}

const figures = (v: number[], digits: number) =>
  v.map((n) => (Math.abs(n) < 10 ** -digits ? 0 : n).toFixed(digits)).join(", ")

/** A model's objects as a tree, to select, hide and look at alone, with the selected one's
 * figures under it. It changes nothing in the model. */
export function Outliner({
  nodes,
  selected,
  hidden,
  isolated,
  onSelect,
  onHide,
  onIsolate,
  onShowAll,
  tools,
}: {
  nodes: OutlineNode[]
  selected?: string
  hidden: ReadonlySet<string>
  isolated?: string
  onSelect: (id: string) => void
  onHide: (id: string) => void
  onIsolate: (id: string) => void
  onShowAll: () => void
  /** Shown at the foot, such as the editing tools. */
  tools?: React.ReactNode
}) {
  const { t } = useTranslation("viewer")
  const [words, setWords] = React.useState("")
  const [closed, setClosed] = React.useState(new Set<string>())
  const list = React.useRef<HTMLDivElement>(null)

  const path = selected ? pathTo(nodes, selected) : []
  const node = path.at(-1)
  // Picked in the picture: open the way down to it.
  const [was, setWas] = React.useState(selected)
  if (was !== selected) {
    setWas(selected)
    if (path.some((n) => n !== node && closed.has(n.id))) {
      const next = new Set(closed)
      for (const n of path) next.delete(n.id)
      setClosed(next)
    }
  }
  React.useEffect(() => {
    list.current
      ?.querySelector("[aria-selected=true]")
      ?.scrollIntoView({ block: "nearest" })
  }, [selected])

  const rows = rowsOf(nodes, closed, words)
  const drawn = shown(nodes, hidden, isolated)
  const at = rows.findIndex((r) => r.node.id === selected)

  const fold = (id: string, shut: boolean) => {
    const next = new Set(closed)
    if (shut) next.add(id)
    else next.delete(id)
    setClosed(next)
  }
  const go = (row: Row | undefined) => {
    if (!row) return
    onSelect(row.node.id)
    list.current
      ?.querySelector<HTMLElement>(`[data-node="${row.node.id}"]`)
      ?.focus()
  }
  const onKeyDown = (e: React.KeyboardEvent, row: Row) => {
    const has = row.node.children.length > 0
    const moves: Record<string, () => void> = {
      ArrowDown: () => go(rows[rows.indexOf(row) + 1]),
      ArrowUp: () => go(rows[rows.indexOf(row) - 1]),
      ArrowRight: () =>
        has && !row.open ? fold(row.node.id, false) : go(rows[at + 1]),
      ArrowLeft: () =>
        has && row.open
          ? fold(row.node.id, true)
          : go(rows.find((r) => r.node.id === row.parent)),
    }
    const move = moves[e.key]
    if (!move) return
    // The viewer's own arrow keys leave what is handled here alone.
    e.preventDefault()
    move()
  }

  const facts: [string, string][] = node
    ? [
        [t("outliner.type"), t(`outliner.types.${node.type}`)],
        [t("outliner.position"), figures(node.position, 3)],
        [t("outliner.rotation"), figures(node.rotation, 1)],
        [t("outliner.scale"), figures(node.scale, 3)],
        [t("outliner.size"), figures(node.size, 3)],
        [t("outliner.triangles"), node.triangles.toLocaleString()],
        [t("details.vertices"), node.vertices.toLocaleString()],
        [
          t("details.materials"),
          node.materials
            .map((name) => name || t("details.unnamed"))
            .join(", ") || t("details.none"),
        ],
      ]
    : []

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 rounded-lg border p-2 text-xs">
      <div className="flex items-center gap-1">
        <Input
          value={words}
          onChange={(e) => setWords(e.target.value)}
          placeholder={t("outliner.filter")}
          aria-label={t("outliner.filter")}
          className="h-7 text-xs md:text-xs"
        />
        <Button
          size="xs"
          variant="ghost"
          disabled={!hidden.size && !isolated}
          onClick={onShowAll}
        >
          {t("outliner.showAll")}
        </Button>
      </div>
      <div
        ref={list}
        role="tree"
        aria-label={t("outliner.title")}
        className="min-h-24 flex-1 overflow-auto"
      >
        {rows.map((row, i) => {
          const { id, type, children } = row.node
          const Icon = ICONS[type]
          const name = row.node.name || t("details.unnamed")
          return (
            <div
              key={id}
              className={cn(
                "flex items-center gap-1 rounded-sm pr-1",
                id === selected && "bg-secondary",
                !drawn.has(id) && "text-muted-foreground"
              )}
              style={{ paddingLeft: `${row.depth * 0.75}rem` }}
            >
              {children.length ? (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={
                    row.open
                      ? t("outliner.collapse", { name })
                      : t("outliner.expand", { name })
                  }
                  onClick={() => fold(id, row.open)}
                >
                  {row.open ? (
                    <ChevronDownIcon className="size-3.5" />
                  ) : (
                    <ChevronRightIcon className="size-3.5" />
                  )}
                </button>
              ) : (
                <span className="size-3.5 shrink-0" />
              )}
              <div
                role="treeitem"
                data-node={id}
                aria-level={row.depth + 1}
                aria-selected={id === selected}
                aria-expanded={children.length ? row.open : undefined}
                tabIndex={id === selected || (at < 0 && i === 0) ? 0 : -1}
                onClick={() => onSelect(id)}
                onKeyDown={(e) => onKeyDown(e, row)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-1 py-1"
              >
                <Icon className="size-3.5 shrink-0" />
                <span className="truncate">{name}</span>
              </div>
              <button
                type="button"
                aria-label={t("outliner.isolate", { name })}
                aria-pressed={isolated === id}
                title={t("outliner.isolate", { name })}
                onClick={() => onIsolate(id)}
                className={cn(isolated !== id && "opacity-40")}
              >
                <FocusIcon className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label={t("outliner.hide", { name })}
                aria-pressed={hidden.has(id)}
                title={t("outliner.hide", { name })}
                onClick={() => onHide(id)}
              >
                {hidden.has(id) ? (
                  <EyeOffIcon className="size-3.5" />
                ) : (
                  <EyeIcon className="size-3.5" />
                )}
              </button>
            </div>
          )
        })}
        {!rows.length && (
          <p className="p-2 text-muted-foreground">{t("palette.empty")}</p>
        )}
      </div>
      {node && (
        <dl className="grid max-h-[45%] grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 overflow-auto border-t pt-2">
          {facts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="break-words tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {tools}
    </div>
  )
}
