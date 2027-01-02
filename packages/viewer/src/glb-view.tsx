"use client"

import type * as React from "react"
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react"
import { useTranslation } from "react-i18next"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import {
  CommandIcon,
  ListTreeIcon,
  MaximizeIcon,
  MinimizeIcon,
  PauseIcon,
  PlayIcon,
} from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import { Slider } from "@workspace/ui/components/slider"
import { cn } from "@workspace/ui/lib/utils"

import {
  PLAIN,
  cameraOf,
  frame,
  loadModel,
  orbit,
  type Camera,
  type Details,
  type Loaded,
  type Look,
  type Shading,
  type View,
} from "@workspace/viewer/three-view"
import { CommandPalette, type Action } from "@workspace/viewer/command-palette"
import {
  fileName,
  moved,
  replay,
  restOf,
  type ModelEdit,
  type Rest,
} from "@workspace/viewer/edits"
import {
  edited,
  outline,
  pathTo,
  shown,
  type OutlineNode,
} from "@workspace/viewer/outline"
import { Outliner } from "@workspace/viewer/outliner"
import { EditTools, GIZMOS, type Gizmo } from "@workspace/viewer/outliner-edit"
import "./viewer.css"

const first = (value: number | readonly number[]) =>
  typeof value === "number" ? value : value[0]!

type ScrubberHandle = { show: (seconds: number) => void }

/** The place in the animation. It keeps its own time, so playing redraws only this. */
function Scrubber({
  ref,
  max,
  onSeek,
}: {
  ref: React.Ref<ScrubberHandle>
  max: number
  onSeek: (seconds: number) => void
}) {
  const { t } = useTranslation("viewer")
  const [time, setTime] = useState(0)
  useImperativeHandle(ref, () => ({ show: setTime }), [])
  return (
    <Slider
      min={0}
      max={max}
      step={0.01}
      value={[time]}
      onValueChange={(value) => {
        setTime(first(value))
        onSeek(first(value))
      }}
      aria-label={t("time")}
      className="data-horizontal:w-32"
    />
  )
}

export type Comparison = {
  src: string
  /** What each side is called. */
  labels: [string, string]
  mode: "slider" | "side"
}

export type Point = [number, number, number]

/** What a click on the model hit, and where it was seen from. Axes as in the GLB (y up). */
export type Hit = {
  point: Point
  normal?: Point
  object?: string
  material?: string
  camera: Camera
  /** On a moving part: the bone or mesh the pin stays with, and where on it. */
  node?: string
  local?: Point
}

export type Background = "checker" | "dark" | "mid" | "light"

const BACKGROUNDS: Record<Background, string | undefined> = {
  checker: undefined,
  dark: "#141414",
  mid: "#6b7280",
  light: "#e5e7eb",
}

export type Pin = {
  id: string
  /** What the pin reads, its number. */
  label: string
  point: Point
  /** Where it is on a moving part; `point` when the version has no such node. */
  node?: string
  local?: Point
  tone: "open" | "waiting" | "changed" | "done"
}

const TONES: Record<Pin["tone"], string> = {
  open: "bg-red-500",
  waiting: "bg-amber-500",
  changed: "bg-sky-500",
  done: "bg-emerald-600",
}

/** What the viewer can be asked to do, by the keyboard, the page or an agent. */
export type Controller = {
  camera: (to: Parameters<typeof orbit>[3]) => Camera
  look: (change: Partial<Look> & { background?: Background }) => void
  clip: (to: {
    clip?: string
    playing?: boolean
    time?: number
    speed?: number
  }) => void
  present: (on: boolean) => void
  /** A PNG data URL of the view as it is. */
  shot: () => string
  state: () => Record<string, unknown>
}

const SHADINGS: Shading[] = ["lit", "unlit", "clay", "normals", "uv", "faces"]
const TOGGLES = [
  ["wire", "w"],
  ["grid", "g"],
  ["size", "x"],
  ["bones", "k"],
] as const
const SPEEDS = [0.25, 0.5, 1, 1.5, 2]
const KEY_VIEWS: View[] = [
  "angle",
  "front",
  "back",
  "left",
  "right",
  "top",
  "bottom",
]

/** What a pin stays with as the model moves: on a skinned mesh the bone that moves the hit face
 * most, otherwise the mesh. Only a name that is unique in the model, so it is found again. */
function anchorOf(root: THREE.Object3D, found: THREE.Intersection) {
  let node: THREE.Object3D = found.object
  const skin = node as THREE.SkinnedMesh
  if (skin.isSkinnedMesh && found.face) {
    const joints = skin.geometry.getAttribute("skinIndex")
    const weights = skin.geometry.getAttribute("skinWeight")
    let most = 0
    for (let k = 0; k < 4; k++) {
      const weight = weights.getComponent(found.face.a, k)
      if (weight <= most) continue
      most = weight
      node = skin.skeleton.bones[joints.getComponent(found.face.a, k)] ?? node
    }
  }
  let named = 0
  root.traverse((o) => {
    if (o.name === node.name) named++
  })
  if (!node.name || named !== 1) return {}
  return {
    node: node.name,
    local: node.worldToLocal(found.point.clone()).toArray() as Point,
  }
}

function bonesOf(root: THREE.Object3D) {
  root.updateMatrixWorld(true)
  const bones: { name: string; point: Point }[] = []
  root.traverse((o) => {
    if (!(o as THREE.Bone).isBone) return
    const at = o.getWorldPosition(new THREE.Vector3())
    // userData.name is the name in the file; three.js rewrites its own copy.
    const name = (o.userData.name as string) || o.name
    bones.push({ name, point: [at.x, at.y, at.z] })
  })
  return bones
}

const metres = (v: number) => `${v.toFixed(v < 10 ? 2 : 1)} m`
const signed = (v: number, digits = 0) =>
  `${v > 0 ? "+" : ""}${v.toLocaleString(undefined, { maximumFractionDigits: digits })}`

type State = {
  src: string
  other?: string
  error?: string
  clips: { name: string; seconds: number }[]
  finishes: string[]
  swatches: Record<string, string>
  triangles: number
  size: Point
  skinned: boolean
  details?: Details
  before?: { triangles: number; size: Point }
  nodes: OutlineNode[]
}

/** What the object tree has chosen, for the model at `src`. */
type Choice = {
  src: string
  selected?: string
  hidden: ReadonlySet<string>
  isolated?: string
  edits?: ModelEdit[]
  gizmo?: Gizmo
  saving?: boolean
  failed?: string
}

const UNEDITED: ModelEdit[] = []

const NOTHING: ReadonlySet<string> = new Set()

const EMPTY = {
  clips: [],
  finishes: [],
  swatches: {},
  triangles: 0,
  size: [0, 0, 0] as Point,
  skinned: false,
  nodes: [],
}

/**
 * A GLB you can turn and zoom, on plain three.js (no React renderer). With `tools` it also offers
 * ways of shading, sizes, bones, set views, keys, a command palette, a tree of its objects to
 * select, hide and isolate, and a details panel. With
 * `onEdit` the tree can also move, rotate, scale, rename and delete; saving hands it the changes
 * in order and shows the model as it was again. With `compare` a second model shares the camera. Frees the GPU context on unmount.
 */
export function GlbView({
  src,
  className,
  onPick,
  onSelect,
  marks,
  pins,
  onPin,
  onBones,
  onController,
  actions,
  tools = false,
  compare,
  onEdit,
}: {
  src: string
  className?: string
  /** A click (not a drag) on the model, in the model's own coordinates, with a picture of the view
   * that marks the spot (a PNG data URL), what was hit, and a close-up. */
  onPick?: (point: Point, shot: string, hit: Hit, close: string) => void
  /** The same click, without pictures: what the person is pointing at. */
  onSelect?: (hit: Hit) => void
  /** Spheres to show on the model; `size` is their radius as a share of its height. `through` shows
   * one that sits inside the model, such as a joint. */
  marks?: { point: Point; size: number; through?: boolean }[]
  /** Numbered markers that stay on their spot and can be clicked. */
  pins?: Pin[]
  onPin?: (id: string) => void
  /** The model's joints and where they are at rest, once it has loaded. */
  onBones?: (bones: { name: string; point: Point }[]) => void
  onController?: (controller: Controller | null) => void
  /** More entries for the command palette and the keys, from the page. */
  actions?: Action[]
  tools?: boolean
  compare?: Comparison
  /** Saves a person's changes; rejects with why it could not. Not offered for animated models. */
  onEdit?: (edits: ModelEdit[]) => Promise<void>
}) {
  const { t } = useTranslation("viewer")
  const host = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLDivElement>(null)
  const scrubber = useRef<ScrubberHandle>(null)
  const readout = useRef<HTMLSpanElement>(null)
  // Told apart by address, so a new model reads as loading without an effect resetting it.
  const [loaded, setLoaded] = useState<State>()
  const [look, setLook] = useState<Look>(PLAIN)
  const [clip, setClip] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [split, setSplit] = useState(50)
  const [background, setBackground] = useState<Background>("checker")
  const [presenting, setPresenting] = useState(false)
  const [palette, setPalette] = useState(false)
  const [help, setHelp] = useState(false)
  const [tree, setTree] = useState(false)
  const [chosen, setChosen] = useState<Choice>({ src, hidden: NOTHING })
  const choice: Choice = chosen.src === src ? chosen : { src, hidden: NOTHING }
  const choose = (change: Partial<Choice>) =>
    setChosen({ ...choice, ...change })
  const state = loaded?.src === src ? loaded : undefined
  // Only while the tree is open: closing it puts the whole model back. Not while comparing.
  const outliner = tools && tree && !compare && !presenting
  const nodes = state?.nodes
  const drawn =
    outliner && nodes ? shown(nodes, choice.hidden, choice.isolated) : null
  const selected = outliner ? choice.selected : undefined
  const animated = !!state?.clips.length
  const editing = outliner && !!onEdit && !animated
  const edits = editing ? (choice.edits ?? UNEDITED) : UNEDITED
  const chosenNode =
    selected && nodes ? pathTo(nodes, selected).at(-1) : undefined
  const gizmo = editing && chosenNode?.editable ? choice.gizmo : undefined
  const change = (edit: ModelEdit) =>
    setChosen((was) => {
      const now: Choice = was.src === src ? was : { src, hidden: NOTHING }
      return { ...now, edits: [...(now.edits ?? []), edit], failed: undefined }
    })

  // What the render loop reads: changing any of it never loads the model again.
  const live = useRef({
    look,
    clip,
    playing,
    speed,
    split,
    compare,
    background,
    onPick,
    onSelect,
    marks,
    pins,
    onBones,
    outliner,
    drawn,
    selected,
    edits,
    gizmo,
    change,
  })
  const api = useRef<{
    refresh: () => void
    seek: (seconds: number) => void
    camera: Controller["camera"]
    shot: () => string
    where: () => Camera
  }>(null)
  useEffect(() => {
    live.current = {
      look,
      clip,
      playing,
      speed,
      split,
      compare,
      background,
      onPick,
      onSelect,
      marks,
      pins,
      onBones,
      outliner,
      drawn,
      selected,
      edits,
      gizmo,
      change,
    }
    api.current?.refresh()
  }, [
    look,
    clip,
    playing,
    speed,
    split,
    compare,
    background,
    onPick,
    onSelect,
    marks,
    pins,
    onBones,
    outliner,
    drawn,
    selected,
    edits,
    gizmo,
    change,
  ])

  const other = compare?.src
  useEffect(() => {
    const el = host.current
    if (!el) return
    let disposed = false
    let frameId = 0
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    el.prepend(renderer.domElement)

    const pmrem = new THREE.PMREMGenerator(renderer)
    const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1000)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    const models: Loaded[] = []
    const clock = new THREE.Clock()

    const dots = new THREE.Group()
    const dot = new THREE.SphereGeometry(1, 16, 12)
    const red = new THREE.MeshBasicMaterial({
      color: 0xff3b30,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
    const inside = red.clone()
    inside.depthTest = false
    inside.opacity = 0.8

    // Handles to move, rotate or scale the selected object.
    const handles = new TransformControls(camera, renderer.domElement)
    handles.visible = false
    handles.enabled = false
    let rest: Rest | undefined
    let firstNodes: OutlineNode[] = []
    let replayed: ModelEdit[] = UNEDITED
    let before: THREE.Matrix4 | undefined
    const object = (id: string | undefined) =>
      id ? models[0]?.root.getObjectByProperty("uuid", id) : undefined
    const onHandle = (e: { value: unknown }) => {
      controls.enabled = !e.value
      const held = handles.object
      if (!held) return
      if (e.value) {
        held.updateWorldMatrix(true, false)
        before = held.matrixWorld.clone()
        return
      }
      const matrix = before && moved(held, before)
      // The name it has now, which an earlier rename may have changed.
      const name = calledNow.get(held.uuid) ?? fileName(held)
      if (matrix) live.current.change({ op: "transform", object: name, matrix })
    }
    let calledNow: ReadonlyMap<string, string> = new Map()
    handles.addEventListener("dragging-changed", onHandle)

    // The box round what is selected in the tree.
    const around = new THREE.Box3Helper(new THREE.Box3(), 0x38bdf8)
    const over = around.material as THREE.LineBasicMaterial
    over.depthTest = false
    over.transparent = true // drawn after the model
    around.visible = false
    const outlineSelected = () => {
      const model = models[0]
      const id = live.current.selected
      const object = id
        ? model?.root.getObjectByProperty("uuid", id)
        : undefined
      around.visible = !!object
      if (!model || !object) return
      // A skinned mesh is where it is posed now.
      object.traverse((o) => {
        const skin = o as THREE.SkinnedMesh
        if (skin.isSkinnedMesh) skin.computeBoundingBox()
      })
      around.box.setFromObject(object)
      // A bone or an empty has no geometry: a small box where it is.
      if (around.box.isEmpty())
        around.box.setFromCenterAndSize(
          object.getWorldPosition(new THREE.Vector3()),
          new THREE.Vector3().setScalar((model.size.y || 1) * 0.04)
        )
      // A little off the surface, or a box-shaped object hides its own outline.
      around.box.expandByScalar(model.size.length() * 0.005)
    }

    let width = 1
    let height = 1
    const resize = () => {
      width = el.clientWidth || 1
      height = el.clientHeight || 1
      renderer.setSize(width, height, false)
      renderer.domElement.style.width = "100%"
      renderer.domElement.style.height = "100%"
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    resize()

    const draw = (model: Loaded, x: number, w: number, from = 0, to = w) => {
      camera.aspect = w / height
      // Half the width holds less: draw smaller rather than cut the sides off.
      camera.zoom =
        live.current.compare?.mode === "side" ? Math.min(1, w / height) : 1
      camera.updateProjectionMatrix()
      renderer.setViewport(x, 0, w, height)
      renderer.setScissor(x + from, 0, to - from, height)
      renderer.render(model.scene, camera)
    }
    const paint = () => {
      const [first, second] = models
      if (!first) return
      renderer.setScissorTest(true)
      if (!second) draw(first, 0, width)
      else if (live.current.compare?.mode === "side") {
        draw(second, 0, width / 2)
        draw(first, width / 2, width / 2)
      } else {
        // One picture, the other version left of the divider.
        const at = (width * live.current.split) / 100
        draw(second, 0, width, 0, at)
        draw(first, 0, width, at, width)
      }
    }
    // Pins are buttons over the canvas: move them to where their spot is on screen.
    const place = () => {
      const layer = overlay.current
      if (!layer || !models[0]) return
      const side = live.current.compare?.mode === "side"
      for (const button of layer.children as HTMLCollectionOf<HTMLElement>) {
        const pin = live.current.pins?.find((p) => p.id === button.dataset.pin)
        if (!pin) continue
        const node =
          pin.local && pin.node
            ? models[0].root.getObjectByName(pin.node)
            : undefined
        const at = (
          node
            ? node.localToWorld(new THREE.Vector3(...pin.local!))
            : new THREE.Vector3(...pin.point)
        ).project(camera)
        const half = side ? 0.5 : 1
        button.style.display = at.z > 1 || at.z < -1 ? "none" : ""
        button.style.left = `${(side ? 50 : 0) + ((at.x + 1) / 2) * 100 * half}%`
        button.style.top = `${((1 - at.y) / 2) * 100}%`
      }
    }
    const tick = () => {
      const first = models[0]
      if (!first?.clips.length) return
      const action = first.mixer.existingAction(
        first.clips[live.current.clip] ?? first.clips[0]!
      )
      const at = action?.time ?? 0
      scrubber.current?.show(at)
      if (readout.current) readout.current.textContent = `${at.toFixed(2)} s`
    }
    const loop = () => {
      if (disposed) return
      frameId = requestAnimationFrame(loop)
      const dt = clock.getDelta()
      if (live.current.playing)
        for (const m of models) m.mixer.update(dt * live.current.speed)
      controls.update()
      outlineSelected()
      paint()
      place()
      tick()
    }
    // The canvas is only readable in the same task that drew it, so draw and copy together.
    const copy = () => {
      const boxed = around.visible
      around.visible = false
      const held = handles.visible
      handles.visible = false
      paint()
      const from = renderer.domElement
      const out = document.createElement("canvas")
      out.width = Math.min(from.width, 1024)
      out.height = Math.round((from.height * out.width) / from.width)
      const g = out.getContext("2d")!
      g.fillStyle = BACKGROUNDS[live.current.background] ?? "#2a2a2a"
      g.fillRect(0, 0, out.width, out.height)
      g.drawImage(from, 0, 0, out.width, out.height)
      around.visible = boxed
      handles.visible = held
      return out.toDataURL("image/png")
    }
    const shoot = (at: THREE.Vector3, model: Loaded) => {
      const mark = new THREE.Mesh(dot, inside)
      mark.position.copy(at)
      mark.scale.setScalar(0.02 * (model.size.y || 1))
      model.scene.add(mark)
      const whole = copy()
      // Closer, the way it was looked at, then back.
      const was = camera.position.clone()
      const near = Math.max(model.size.length() * 0.18, 0.005)
      camera.position.sub(at).setLength(near).add(at)
      camera.lookAt(at)
      mark.scale.setScalar(near * 0.02)
      const close = copy()
      camera.position.copy(was)
      camera.lookAt(controls.target)
      model.scene.remove(mark)
      paint()
      return { whole, close }
    }

    let playingClip = -1
    let applied: Look | undefined
    const refresh = () => {
      const now = live.current
      for (const model of models) {
        // Only when it changes: applying makes new materials.
        if (now.look !== applied) model.apply(now.look)
        if (now.clip !== playingClip && model.clips.length) {
          model.mixer.stopAllAction()
          const next = model.clips[now.clip] ?? model.clips[0]!
          model.mixer.clipAction(next).play()
        }
      }
      playingClip = now.clip
      applied = now.look
      // A layer the camera does not see, so that what is under a hidden object still can show,
      // and clicks go through it.
      models[0]?.root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh || (o as THREE.Light).isLight)
          o.layers.set(!now.drawn || now.drawn.has(o.uuid) ? 0 : 1)
      })
      const model = models[0]
      if (model && rest && now.edits !== replayed) {
        replayed = now.edits
        const { names, deleted } = replay(model.root, rest, now.edits)
        calledNow = names
        const nodes = edited(firstNodes, outline(model.root), names, deleted)
        setLoaded((was) => was && { ...was, nodes })
      }
      const held = now.gizmo ? object(now.selected) : undefined
      if (held) {
        if (handles.object !== held) handles.attach(held)
        handles.setMode(now.gizmo!)
      } else if (handles.object) handles.detach()
      handles.visible = handles.enabled = !!held
      outlineSelected()
      dots.clear()
      for (const mark of now.marks ?? []) {
        const sphere = new THREE.Mesh(dot, mark.through ? inside : red)
        sphere.position.set(...mark.point)
        sphere.scale.setScalar(mark.size * (models[0]?.size.y || 1))
        dots.add(sphere)
      }
    }

    let down: [number, number] | null = null
    const onDown = (e: PointerEvent) => {
      // A press on a handle is not a pick.
      down = handles.enabled && handles.axis ? null : [e.clientX, e.clientY]
    }
    const onUp = (e: PointerEvent) => {
      const from = down
      down = null
      const model = models[0]
      const { onPick: pick, onSelect: select, outliner: listed } = live.current
      if ((!pick && !select && !listed) || !model || !from) return
      if (Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 4) return // that was a turn
      const box = renderer.domElement.getBoundingClientRect()
      const ray = new THREE.Raycaster()
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - box.left) / box.width) * 2 - 1,
          -((e.clientY - box.top) / box.height) * 2 + 1
        ),
        camera
      )
      // A skinned mesh is hit where it is posed now, not where its first bounds were.
      model.root.updateMatrixWorld(true)
      model.root.traverse((o) => {
        const skin = o as THREE.SkinnedMesh
        if (!skin.isSkinnedMesh) return
        skin.computeBoundingSphere()
        skin.computeBoundingBox()
      })
      const found = ray.intersectObject(model.root, true)[0]
      if (listed)
        setChosen((was) => ({
          ...(was.src === src ? was : { src, hidden: NOTHING }),
          selected: found?.object.uuid,
        }))
      if (!found) return
      const mesh = found.object as THREE.Mesh
      const materials = [mesh.material].flat()
      const normal = found.face?.normal
        .clone()
        .transformDirection(mesh.matrixWorld)
      const hit: Hit = {
        point: found.point.toArray() as Point,
        normal: normal?.toArray() as Point | undefined,
        object: (mesh.userData.name as string) || mesh.name,
        material: materials[found.face?.materialIndex ?? 0]?.name,
        camera: cameraOf(camera, controls.target),
        ...(model.clips.length ? anchorOf(model.root, found) : {}),
      }
      select?.(hit)
      if (pick) {
        const shots = shoot(found.point, model)
        pick(hit.point, shots.whole, hit, shots.close)
      }
    }
    renderer.domElement.addEventListener("pointerdown", onDown)
    renderer.domElement.addEventListener("pointerup", onUp)

    const urls = other ? [src, other] : [src]
    Promise.all(urls.map((url) => loadModel(url, environment)))
      .then((found) => {
        if (disposed) return found.forEach((m) => m.dispose())
        models.push(...found)
        const first = found[0]!
        const second = found[1]
        first.scene.add(dots, around, handles)
        rest = restOf(first.root)
        // Before any clip plays or shading swaps the materials.
        const nodes = outline(first.root)
        firstNodes = nodes
        // Before any clip plays, so the joints are read at rest.
        live.current.onBones?.(bonesOf(first.root))
        frame(camera, controls.target, first.box, "angle")
        api.current = {
          refresh,
          seek: (seconds) => {
            for (const m of models) m.mixer.setTime(seconds)
            paint()
            tick()
          },
          camera: (to) => {
            orbit(camera, controls.target, first.box, to)
            controls.update()
            paint()
            return cameraOf(camera, controls.target)
          },
          shot: copy,
          where: () => cameraOf(camera, controls.target),
        }
        refresh()
        setLoaded({
          src,
          other,
          clips: first.details.clips,
          triangles: first.triangles,
          size: first.size.toArray() as Point,
          skinned: first.skinned,
          finishes: first.finishes,
          swatches: first.swatches,
          details: first.details,
          nodes,
          before: second && {
            triangles: second.triangles,
            size: second.size.toArray() as Point,
          },
        })
        loop()
      })
      .catch((e: unknown) => {
        if (disposed) return
        const error = e instanceof Error ? e.message : String(e)
        setLoaded({ ...EMPTY, src, other, error })
      })

    return () => {
      disposed = true
      api.current = null
      renderer.domElement.removeEventListener("pointerdown", onDown)
      renderer.domElement.removeEventListener("pointerup", onUp)
      cancelAnimationFrame(frameId)
      observer.disconnect()
      controls.dispose()
      for (const model of models) model.dispose()
      dot.dispose()
      red.dispose()
      inside.dispose()
      around.dispose()
      handles.dispose()
      environment.dispose()
      pmrem.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    }
  }, [src, other])

  const clips = state?.clips ?? []
  const finishes = state?.finishes ?? []
  const before = compare && state?.other === other ? state?.before : undefined

  const controller = useRef<Controller>(null)
  useEffect(() => {
    controller.current = {
      camera: (to) => {
        if (!api.current) throw new Error("The model is still loading")
        return api.current.camera(to)
      },
      look: ({ background: ground, ...change }) => {
        if (change.finish && !finishes.includes(change.finish))
          throw new Error(
            `No finish ${change.finish}. It has: ${finishes.join(", ") || "none"}`
          )
        if (ground) setBackground(ground)
        setLook((was) => ({ ...was, ...change }))
      },
      clip: ({ clip: name, playing: run, time, speed: rate }) => {
        if (!clips.length) throw new Error("This model has no animation")
        if (name !== undefined) {
          const at = clips.findIndex((c) => c.name === name)
          if (at < 0)
            throw new Error(
              `No clip ${name}. It has: ${clips.map((c) => c.name).join(", ")}`
            )
          setClip(at)
        }
        if (rate !== undefined) setSpeed(rate)
        if (run !== undefined) setPlaying(run)
        // After the new clip has been started.
        if (time !== undefined) setTimeout(() => api.current?.seek(time), 50)
      },
      present: setPresenting,
      shot: () => {
        if (!api.current) throw new Error("The model is still loading")
        return api.current.shot()
      },
      state: () => ({
        camera: api.current?.where(),
        shading: look.shading,
        wire: look.wire,
        grid: look.grid,
        size_box: look.size,
        bones: look.bones,
        finish: look.finish,
        finishes,
        background,
        presenting,
        clip: clips[clip]?.name,
        clips: clips.map((c) => c.name),
        playing: clips.length ? playing : undefined,
        speed: clips.length ? speed : undefined,
        model: state && { triangles: state.triangles, size_m: state.size },
        selected:
          selected && state
            ? pathTo(state.nodes, selected).at(-1)?.name
            : undefined,
      }),
    }
  })
  const ready = !!state && !state.error
  useEffect(() => {
    if (!ready || !onController) return
    onController({
      camera: (to) => controller.current!.camera(to),
      look: (c) => controller.current!.look(c),
      clip: (c) => controller.current!.clip(c),
      present: (on) => controller.current!.present(on),
      shot: () => controller.current!.shot(),
      state: () => controller.current!.state(),
    })
    return () => onController(null)
  }, [ready, onController])

  const view = useCallback((v: View) => {
    api.current?.camera({ view: v })
  }, [])
  const stepFinish = (by: number) => {
    const all = ["", ...finishes]
    setLook((was) => ({
      ...was,
      finish: all[(all.indexOf(was.finish) + by + all.length) % all.length]!,
    }))
  }

  const hide = (id: string) => {
    const next = new Set(choice.hidden)
    if (!next.delete(id)) next.add(id)
    choose({ hidden: next })
  }
  const isolate = (id: string) =>
    choose({ isolated: choice.isolated === id ? undefined : id, selected: id })
  const showAll = () => choose({ hidden: NOTHING, isolated: undefined })

  const remove = () => {
    if (!editing || !chosenNode?.editable || choice.saving) return
    choose({
      edits: [...edits, { op: "delete", object: chosenNode.name }],
      selected: undefined,
      failed: undefined,
    })
  }
  const undo = () => choose({ edits: edits.slice(0, -1), failed: undefined })
  const save = async () => {
    if (!onEdit || !edits.length) return
    const saved = { src, hidden: choice.hidden }
    choose({ saving: true, failed: undefined })
    try {
      await onEdit(edits)
      setChosen(saved)
    } catch (e) {
      choose({
        saving: false,
        failed: e instanceof Error ? e.message : String(e),
      })
    }
  }
  const taken = (name: string) => {
    const uses = (list: OutlineNode[]): boolean =>
      list.some((n) => n.name === name || uses(n.children))
    return !!nodes && uses(nodes)
  }

  const commands: Action[] = [
    ...KEY_VIEWS.map((v, i) => ({
      key: String(i + 1),
      label: t("command.view", { view: t(`view.${v}`) }),
      run: () => view(v),
    })),
    { key: "f", label: t("command.frame"), run: () => view("angle") },
    {
      key: "s",
      label: t("command.nextShading"),
      run: () =>
        setLook((was) => ({
          ...was,
          shading:
            SHADINGS[(SHADINGS.indexOf(was.shading) + 1) % SHADINGS.length]!,
        })),
    },
    ...SHADINGS.map((value) => ({
      label: t("command.shading", { shading: t(`shading.${value}`) }),
      run: () => setLook((was) => ({ ...was, shading: value })),
    })),
    ...TOGGLES.map(([key, letter]) => ({
      key: letter,
      label: t("command.toggle", { name: t(`toggle.${key}`) }),
      run: () => setLook((was) => ({ ...was, [key]: !was[key] })),
    })),
    ...(Object.keys(BACKGROUNDS) as Background[]).map((b) => ({
      label: t("command.background", { background: t(`background.${b}`) }),
      run: () => setBackground(b),
    })),
    { key: "p", label: t("present"), run: () => setPresenting((on) => !on) },
    ...(compare
      ? []
      : [
          {
            key: "o",
            label: t("command.objects"),
            run: () => setTree((on) => !on),
          },
        ]),
    ...(outliner
      ? [
          {
            key: "h",
            label: t("command.hideSelected"),
            run: () => {
              if (selected) hide(selected)
            },
          },
          {
            key: "i",
            label: t("command.isolateSelected"),
            run: () => {
              if (selected) isolate(selected)
            },
          },
          { label: t("outliner.showAll"), run: showAll },
        ]
      : []),
    ...(editing
      ? [
          ...GIZMOS.map(([mode, key]) => ({
            key,
            label: t(`edit.${mode}`),
            run: () =>
              choose({ gizmo: choice.gizmo === mode ? undefined : mode }),
          })),
          { key: "Delete", label: t("edit.delete"), run: remove },
          { label: t("edit.undo"), run: undo },
        ]
      : []),
    ...(clips.length
      ? [
          {
            key: " ",
            label: t("command.playPause"),
            run: () => setPlaying((v) => !v),
          },
        ]
      : []),
    ...(finishes.length
      ? [
          {
            key: "ArrowRight",
            label: t("command.nextFinish"),
            run: () => stepFinish(1),
          },
          {
            key: "ArrowLeft",
            label: t("command.previousFinish"),
            run: () => stepFinish(-1),
          },
        ]
      : []),
    { key: "?", label: t("keys"), run: () => setHelp((v) => !v) },
    ...(actions ?? []),
  ]
  const keys = useRef(commands)
  useEffect(() => {
    keys.current = commands
  })
  useEffect(() => {
    if (!tools) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setPalette((open) => !open)
        return
      }
      if (e.key === "Escape") return setPresenting(false)
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      const at = e.target as HTMLElement
      // Typing, and a focused control's own keys, are left alone.
      if (
        at.closest(
          "input, textarea, select, [contenteditable=true], [role=dialog]"
        )
      )
        return
      if (e.key === " " && at.closest("button, a")) return
      const command = keys.current.find(
        (c) => c.key === (e.key.length === 1 ? e.key.toLowerCase() : e.key)
      )
      if (!command) return
      e.preventDefault()
      command.run()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [tools])

  return (
    <div
      className={cn(
        "grid min-w-0 content-start gap-2",
        presenting &&
          "fixed inset-0 z-50 grid-rows-[auto_minmax(0,1fr)] bg-background p-3"
      )}
    >
      {tools && (
        <div className="flex flex-wrap items-center gap-1">
          {SHADINGS.map((value) => (
            <Button
              key={value}
              size="xs"
              variant={look.shading === value ? "secondary" : "ghost"}
              aria-pressed={look.shading === value}
              title={value === "faces" ? t("facesHint") : undefined}
              onClick={() => setLook({ ...look, shading: value })}
            >
              {t(`shading.${value}`)}
            </Button>
          ))}
          <span className="mx-1 h-4 w-px bg-border" />
          {TOGGLES.map(([key, letter]) =>
            key === "bones" && !state?.skinned ? null : (
              <Button
                key={key}
                size="xs"
                variant={look[key] ? "secondary" : "ghost"}
                aria-pressed={look[key]}
                title={t("keyHint", { key: letter })}
                onClick={() => setLook({ ...look, [key]: !look[key] })}
              >
                {t(`toggle.${key}`)}
              </Button>
            )
          )}
          <NativeSelect
            size="sm"
            aria-label={t("backgroundLabel")}
            value={background}
            onChange={(e) => setBackground(e.target.value as Background)}
            className="text-xs capitalize"
          >
            {(Object.keys(BACKGROUNDS) as Background[]).map((name) => (
              <NativeSelectOption key={name} value={name}>
                {t(`background.${name}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <span className="mx-1 h-4 w-px bg-border" />
          {KEY_VIEWS.map((v) => (
            <Button
              key={v}
              size="xs"
              variant="ghost"
              className="capitalize"
              onClick={() => view(v)}
            >
              {v === "angle" ? t("frame") : t(`view.${v}`)}
            </Button>
          ))}
          <span className="mx-1 h-4 w-px bg-border" />
          {compare ? null : (
            <Button
              size="xs"
              variant={tree ? "secondary" : "ghost"}
              aria-pressed={tree}
              title={t("keyHint", { key: "o" })}
              onClick={() => setTree(!tree)}
            >
              <ListTreeIcon />
              {t("outliner.title")}
            </Button>
          )}
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={presenting ? t("stopPresenting") : t("present")}
            title={t("presentHint")}
            onClick={() => setPresenting(!presenting)}
          >
            {presenting ? <MinimizeIcon /> : <MaximizeIcon />}
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={t("commands")}
            title={t("commandsHint")}
            onClick={() => setPalette(true)}
          >
            <CommandIcon />
          </Button>
          {finishes.length ? (
            <div
              role="radiogroup"
              aria-label={t("finish")}
              className="flex w-full flex-wrap items-center gap-1"
            >
              {["", ...finishes].map((name) => (
                <Button
                  key={name}
                  size="xs"
                  role="radio"
                  aria-checked={look.finish === name}
                  variant={look.finish === name ? "secondary" : "ghost"}
                  onClick={() => setLook({ ...look, finish: name })}
                >
                  {name ? (
                    <span
                      className="size-3 rounded-full border"
                      style={{ background: state?.swatches[name] }}
                    />
                  ) : null}
                  {name || t("noFinish")}
                </Button>
              ))}
            </div>
          ) : null}
        </div>
      )}
      <div className={cn("@container min-w-0", presenting && "min-h-0")}>
        <div
          className={cn(
            "grid min-w-0 gap-2",
            outliner && "@2xl:grid-cols-[minmax(0,1fr)_16rem]",
            presenting && "h-full min-h-0"
          )}
        >
          <div
            ref={host}
            className={cn(
              "relative overflow-hidden rounded-lg",
              background === "checker" && "checker",
              className,
              presenting && "aspect-auto h-full min-h-0"
            )}
            style={{ backgroundColor: BACKGROUNDS[background] }}
          >
            {pins?.length ? (
              <div
                ref={overlay}
                className="pointer-events-none absolute inset-0 overflow-hidden"
              >
                {pins.map((pin) => (
                  <button
                    key={pin.id}
                    type="button"
                    data-pin={pin.id}
                    aria-label={t("note", { number: pin.label })}
                    onClick={() => onPin?.(pin.id)}
                    className={cn(
                      "pointer-events-auto absolute flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white text-[10px] font-bold text-white shadow",
                      TONES[pin.tone]
                    )}
                  >
                    {pin.label}
                  </button>
                ))}
              </div>
            ) : null}
            {compare && (
              <>
                <span className="absolute top-2 left-2 rounded-md border bg-background px-2 py-0.5 text-xs">
                  {compare.labels[1]}
                </span>
                <span className="absolute top-2 right-2 rounded-md border bg-background px-2 py-0.5 text-xs">
                  {compare.labels[0]}
                </span>
              </>
            )}
            {compare?.mode === "slider" && (
              <>
                <span
                  className="pointer-events-none absolute inset-y-0 w-px bg-primary"
                  style={{ left: `${split}%` }}
                />
                <Slider
                  min={0}
                  max={100}
                  value={[split]}
                  onValueChange={(value) => setSplit(first(value))}
                  aria-label={t("divider")}
                  className="absolute inset-x-0 bottom-10"
                />
              </>
            )}
            {state && !state.error && tools && (
              <p className="pointer-events-none absolute right-2 bottom-2 rounded-md border bg-background/80 px-2 py-0.5 text-right font-mono text-xs">
                {t("triangles", {
                  count: state.triangles,
                  number: state.triangles.toLocaleString(),
                })}{" "}
                · {state.size.map(metres).join(" × ")}
                {before && compare ? (
                  <span className="block text-muted-foreground">
                    {t("since", {
                      version: compare.labels[1],
                      triangles: signed(state.triangles - before.triangles),
                      height: signed(state.size[1] - before.size[1], 3),
                    })}
                  </span>
                ) : null}
              </p>
            )}
            {help && (
              <div className="absolute top-2 right-2 z-20 max-h-[90%] overflow-auto rounded-md border bg-background/95 p-3 text-xs">
                <p className="mb-1 font-medium">{t("keys")}</p>
                {commands
                  .filter((c) => c.key)
                  .map((c) => (
                    <p key={c.label} className="flex justify-between gap-4">
                      <span>{c.label}</span>
                      <kbd className="font-mono">
                        {c.key === " " ? t("space") : c.key}
                      </kbd>
                    </p>
                  ))}
                <p className="flex justify-between gap-4">
                  <span>{t("commands")}</span>
                  <kbd className="font-mono">Ctrl/⌘ K</kbd>
                </p>
              </div>
            )}
            {clips.length > 0 && (
              <div className="absolute bottom-2 left-2 z-10 flex max-w-[70%] flex-wrap items-center gap-1 rounded-md bg-background/80 p-1">
                <Button
                  size="icon-xs"
                  variant="outline"
                  aria-label={playing ? t("pause") : t("play")}
                  onClick={() => setPlaying(!playing)}
                >
                  {playing ? <PauseIcon /> : <PlayIcon />}
                </Button>
                {clips.length > 1 && (
                  <NativeSelect
                    size="sm"
                    aria-label={t("animation")}
                    value={clip}
                    onChange={(e) => setClip(Number(e.target.value))}
                    className="text-xs"
                  >
                    {clips.map((c, i) => (
                      <NativeSelectOption key={i} value={i}>
                        {c.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                )}
                <Scrubber
                  ref={scrubber}
                  max={clips[clip]?.seconds ?? clips[0]!.seconds}
                  onSeek={(seconds) => {
                    setPlaying(false)
                    api.current?.seek(seconds)
                  }}
                />
                <span ref={readout} className="w-12 font-mono text-xs" />
                <NativeSelect
                  size="sm"
                  aria-label={t("speed")}
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="text-xs"
                >
                  {SPEEDS.map((v) => (
                    <NativeSelectOption key={v} value={v}>
                      {v}×
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            )}
            {!state && (
              <div className="absolute inset-0 animate-pulse bg-muted/40" />
            )}
            {state?.error && (
              <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-muted-foreground">
                {t("loadFailed", { error: state.error })}
              </p>
            )}
          </div>
          {outliner && nodes ? (
            <div className="relative h-[28rem] @2xl:h-auto">
              <div className="absolute inset-0">
                <Outliner
                  key={src}
                  nodes={nodes}
                  selected={selected}
                  hidden={choice.hidden}
                  isolated={choice.isolated}
                  onSelect={(id) => choose({ selected: id })}
                  onHide={hide}
                  onIsolate={isolate}
                  onShowAll={showAll}
                  tools={
                    onEdit ? (
                      <EditTools
                        node={chosenNode}
                        animated={animated}
                        gizmo={choice.gizmo}
                        changes={edits.length}
                        saving={!!choice.saving}
                        failed={choice.failed}
                        taken={taken}
                        onGizmo={(next) => choose({ gizmo: next })}
                        onRename={(to) =>
                          change({ op: "rename", object: chosenNode!.name, to })
                        }
                        onDelete={remove}
                        onUndo={undo}
                        onDiscard={() =>
                          choose({ edits: undefined, failed: undefined })
                        }
                        onSave={() => void save()}
                      />
                    ) : null
                  }
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>
      {tools && !presenting && state?.details ? (
        <ModelDetails details={state.details} />
      ) : null}
      {tools && (
        <CommandPalette
          open={palette}
          onClose={() => setPalette(false)}
          actions={commands}
        />
      )}
    </div>
  )
}

function ModelDetails({ details }: { details: Details }) {
  const { t } = useTranslation("viewer")
  const rows: [string, string][] = [
    [t("details.vertices"), details.vertices.toLocaleString()],
    [t("details.objects"), details.meshes.join(", ")],
    [
      t("details.materials"),
      details.materials
        .map(
          (m) =>
            `${m.name === "(unnamed)" ? t("details.unnamed") : m.name}${m.textures.length ? ` (${m.textures.join(", ")})` : ""}`
        )
        .join("; "),
    ],
    [
      t("details.animations"),
      details.clips
        .map((c) => `${c.name} ${c.seconds.toFixed(2)} s`)
        .join(", "),
    ],
    [t("details.extensions"), details.extensions.join(", ")],
    [t("details.writtenBy"), details.generator],
  ]
  return (
    <details className="rounded-md border px-3 py-1.5 text-xs">
      <summary className="cursor-pointer">{t("details.title")}</summary>
      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
        {rows.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="break-words">{value || t("details.none")}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
