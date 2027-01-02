/** A model's objects as a tree, and which of them show. No React, nothing of the renderer. */

import * as THREE from "three"

import { fileName } from "@workspace/viewer/edits"

export type NodeType = "group" | "mesh" | "bone" | "light" | "camera"
export type Triple = [number, number, number]

export type OutlineNode = {
  /** Good for one load of the model. */
  id: string
  name: string
  type: NodeType
  children: OutlineNode[]
  /** In the model's own space, whatever its parents do; degrees and metres. At rest. */
  position: Triple
  rotation: Triple
  scale: Triple
  /** Width, height and depth with everything under it; zeros when it has no geometry. */
  size: Triple
  triangles: number
  vertices: number
  materials: string[]
  /** Can be moved, renamed and deleted: a named object of the file, with no bones in it. */
  editable: boolean
}

function typeOf(o: THREE.Object3D): NodeType {
  if ((o as THREE.Mesh).isMesh) return "mesh"
  if ((o as THREE.Bone).isBone) return "bone"
  if ((o as THREE.Light).isLight) return "light"
  if ((o as THREE.Camera).isCamera) return "camera"
  return "group"
}

const triple = (v: THREE.Vector3): Triple => [v.x, v.y, v.z]

/** The objects under `root`. Read it before the model's materials are swapped or it is posed. */
export function outline(root: THREE.Object3D): OutlineNode[] {
  root.updateMatrixWorld(true)
  const uses = new Map<string, number>()
  root.traverse((o) => {
    const name = fileName(o)
    if (name) uses.set(name, (uses.get(name) ?? 0) + 1)
  })
  const boned = (o: THREE.Object3D): boolean =>
    !!(o as THREE.Bone).isBone ||
    !!(o as THREE.SkinnedMesh).isSkinnedMesh ||
    o.children.some(boned)
  const read = (o: THREE.Object3D): [OutlineNode, THREE.Box3] => {
    const type = typeOf(o)
    const box = new THREE.Box3()
    let triangles = 0
    let vertices = 0
    let materials: string[] = []
    if (type === "mesh") {
      const mesh = o as THREE.Mesh
      const g = mesh.geometry
      vertices = g.attributes.position?.count ?? 0
      triangles = Math.round((g.index?.count ?? vertices) / 3)
      materials = [mesh.material].flat().map((m) => m.name)
      g.computeBoundingBox()
      if (g.boundingBox) box.copy(g.boundingBox).applyMatrix4(mesh.matrixWorld)
    }
    const children = o.children.map((child) => {
      const [node, under] = read(child)
      box.union(under)
      triangles += node.triangles
      vertices += node.vertices
      materials = materials.concat(node.materials)
      return node
    })
    const position = new THREE.Vector3()
    const turned = new THREE.Quaternion()
    const scale = new THREE.Vector3()
    o.matrixWorld.decompose(position, turned, scale)
    const angles = new THREE.Vector3().setFromEuler(
      new THREE.Euler().setFromQuaternion(turned)
    )
    return [
      {
        id: o.uuid,
        // userData.name is the name in the file; three.js rewrites its own copy.
        name: (o.userData.name as string) || o.name,
        type,
        children,
        position: triple(position),
        rotation: triple(angles.multiplyScalar(THREE.MathUtils.RAD2DEG)),
        scale: triple(scale),
        size: box.isEmpty()
          ? [0, 0, 0]
          : triple(box.getSize(new THREE.Vector3())),
        triangles,
        vertices,
        materials: [...new Set(materials)],
        editable:
          uses.get(fileName(o)) === 1 && fileName(o).length <= 63 && !boned(o),
      },
      box,
    ]
  }
  return root.children.map((child) => read(child)[0])
}

/** The tree after edits: as read again, with new names, without what was deleted. Materials are
 * from the first reading, since a way of shading swaps them. */
export function edited(
  first: OutlineNode[],
  now: OutlineNode[],
  names: ReadonlyMap<string, string>,
  deleted: ReadonlySet<string>
): OutlineNode[] {
  const materials = new Map<string, string[]>()
  const learn = (list: OutlineNode[]) => {
    for (const node of list) {
      materials.set(node.id, node.materials)
      learn(node.children)
    }
  }
  learn(first)
  const walk = (list: OutlineNode[]): OutlineNode[] =>
    list
      .filter((node) => !deleted.has(node.id))
      .map((node) => ({
        ...node,
        name: names.get(node.id) ?? node.name,
        materials: materials.get(node.id) ?? node.materials,
        children: walk(node.children),
      }))
  return walk(now)
}

/** The way down to a node, itself last; empty when there is no such node. */
export function pathTo(nodes: OutlineNode[], id: string): OutlineNode[] {
  for (const node of nodes) {
    if (node.id === id) return [node]
    const below = pathTo(node.children, id)
    if (below.length) return [node, ...below]
  }
  return []
}

/** The ids that are drawn: not hidden, nor under one that is, and, when one is isolated, it or
 * under it. */
export function shown(
  nodes: OutlineNode[],
  hidden: ReadonlySet<string>,
  isolated?: string
) {
  const found = new Set<string>()
  const walk = (list: OutlineNode[], off: boolean, inside: boolean) => {
    for (const node of list) {
      const gone = off || hidden.has(node.id)
      const within = inside || node.id === isolated
      if (!gone && (!isolated || within)) found.add(node.id)
      walk(node.children, gone, within)
    }
  }
  walk(nodes, false, false)
  return found
}
