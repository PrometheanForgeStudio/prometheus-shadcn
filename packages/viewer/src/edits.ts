/** A person's changes to a model's objects, as an ordered list that can be replayed. */

import * as THREE from "three"

export type ModelEdit =
  /** `matrix` is the change in the model's own space, 16 numbers row by row. */
  | { op: "transform"; object: string; matrix: number[] }
  | { op: "rename"; object: string; to: string }
  | { op: "delete"; object: string }

/** What an object is called in the file. three.js rewrites its own copy. */
export const fileName = (o: THREE.Object3D) =>
  (o.userData.name as string | undefined) ?? ""

export type Rest = Map<
  THREE.Object3D,
  [THREE.Vector3, THREE.Quaternion, THREE.Vector3]
>

export function restOf(root: THREE.Object3D): Rest {
  const rest: Rest = new Map()
  root.traverse((o) => {
    rest.set(o, [o.position.clone(), o.quaternion.clone(), o.scale.clone()])
  })
  return rest
}

/** The change that took an object from `before` to where it is now. */
export function moved(
  object: THREE.Object3D,
  before: THREE.Matrix4
): number[] | undefined {
  object.updateWorldMatrix(true, false)
  const change = object.matrixWorld.clone().multiply(before.clone().invert())
  const same = change.elements.every(
    (v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-6
  )
  return same ? undefined : change.transpose().toArray()
}

/** Puts the model back as it was, then makes the edits in order. Says what each object is now
 * called (by uuid) and which are gone. */
export function replay(
  root: THREE.Object3D,
  rest: Rest,
  edits: readonly ModelEdit[]
) {
  for (const [o, [position, quaternion, scale]] of rest) {
    o.position.copy(position)
    o.quaternion.copy(quaternion)
    o.scale.copy(scale)
  }
  root.updateMatrixWorld(true)
  const named = new Map<string, THREE.Object3D>()
  for (const o of rest.keys()) if (fileName(o)) named.set(fileName(o), o)
  const names = new Map<string, string>()
  const deleted = new Set<string>()
  for (const edit of edits) {
    const object = named.get(edit.object)
    if (!object) continue
    if (edit.op === "rename") {
      named.delete(edit.object)
      named.set(edit.to, object)
      names.set(object.uuid, edit.to)
    } else if (edit.op === "delete") {
      object.traverse((o) => deleted.add(o.uuid))
    } else {
      const world = new THREE.Matrix4()
        .fromArray(edit.matrix)
        .transpose()
        .multiply(object.matrixWorld)
      if (object.parent)
        world.premultiply(object.parent.matrixWorld.clone().invert())
      world.decompose(object.position, object.quaternion, object.scale)
      object.updateMatrixWorld(true)
    }
  }
  return { names, deleted }
}
