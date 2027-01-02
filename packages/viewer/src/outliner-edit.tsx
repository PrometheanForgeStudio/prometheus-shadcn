"use client"

import * as React from "react"
import { useTranslation } from "react-i18next"
import {
  Move3dIcon,
  Rotate3dIcon,
  Scale3dIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import type { OutlineNode } from "@workspace/viewer/outline"

export type Gizmo = "translate" | "rotate" | "scale"

export const GIZMOS = [
  ["translate", "m", Move3dIcon],
  ["rotate", "r", Rotate3dIcon],
  ["scale", "e", Scale3dIcon],
] as const

/** Blender, which saves the edits, cuts names off past this. */
const LONGEST = 63

function Rename({
  name,
  taken,
  onRename,
}: {
  name: string
  taken: (name: string) => boolean
  onRename: (to: string) => void
}) {
  const { t } = useTranslation("viewer")
  const [words, setWords] = React.useState(name)
  const to = words.trim()
  const clash = to !== name && taken(to)
  const done = () => {
    if (to && to !== name && !clash) onRename(to)
    else setWords(name)
  }
  return (
    <div className="grid gap-1">
      <Input
        value={words}
        maxLength={LONGEST}
        aria-label={t("edit.name")}
        aria-invalid={clash}
        onChange={(e) => setWords(e.target.value)}
        onBlur={done}
        onKeyDown={(e) => {
          if (e.key === "Enter") done()
        }}
        className="h-7 text-xs md:text-xs"
      />
      {clash ? <p className="text-destructive">{t("edit.taken")}</p> : null}
    </div>
  )
}

/** The tools under the object list: change the selected one, and keep or drop the changes. */
export function EditTools({
  node,
  animated,
  gizmo,
  changes,
  saving,
  failed,
  taken,
  onGizmo,
  onRename,
  onDelete,
  onUndo,
  onDiscard,
  onSave,
}: {
  node?: OutlineNode
  animated: boolean
  gizmo?: Gizmo
  changes: number
  saving: boolean
  failed?: string
  taken: (name: string) => boolean
  onGizmo: (gizmo: Gizmo | undefined) => void
  onRename: (to: string) => void
  onDelete: () => void
  onUndo: () => void
  onDiscard: () => void
  onSave: () => void
}) {
  const { t } = useTranslation("viewer")
  if (animated)
    return <p className="text-muted-foreground">{t("edit.animated")}</p>
  const editable = !!node?.editable && !saving
  return (
    <div className="grid gap-2 border-t pt-2">
      {node && !node.editable ? (
        <p className="text-muted-foreground">{t("edit.fixed")}</p>
      ) : null}
      {node?.editable ? (
        <Rename
          key={`${node.id} ${node.name}`}
          name={node.name}
          taken={taken}
          onRename={onRename}
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-1">
        {GIZMOS.map(([mode, key, Icon]) => (
          <Button
            key={mode}
            size="icon-xs"
            variant={gizmo === mode ? "secondary" : "ghost"}
            aria-pressed={gizmo === mode}
            aria-label={t(`edit.${mode}`)}
            title={`${t(`edit.${mode}`)} (${key})`}
            disabled={!editable}
            onClick={() => onGizmo(gizmo === mode ? undefined : mode)}
          >
            <Icon />
          </Button>
        ))}
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={t("edit.delete")}
          title={t("edit.delete")}
          disabled={!editable}
          onClick={onDelete}
        >
          <Trash2Icon />
        </Button>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={t("edit.undo")}
          title={t("edit.undo")}
          disabled={!changes || saving}
          onClick={onUndo}
        >
          <Undo2Icon />
        </Button>
      </div>
      {changes ? (
        <div className="flex flex-wrap items-center gap-1">
          <Button size="xs" disabled={saving} onClick={onSave}>
            {saving ? t("edit.saving") : t("edit.save")}
          </Button>
          <Button
            size="xs"
            variant="ghost"
            disabled={saving}
            onClick={onDiscard}
          >
            {t("edit.discard")}
          </Button>
          <span className="text-muted-foreground">
            {t("edit.changes", { count: changes })}
          </span>
        </div>
      ) : null}
      {failed ? (
        <p role="alert" className="text-destructive">
          {t("edit.failed", { error: failed })}
        </p>
      ) : null}
    </div>
  )
}
