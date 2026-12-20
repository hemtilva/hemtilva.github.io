// Joins still parts that share a material, so they are drawn in one go.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

/** Replaces all the meshes inside `root` with one for each material. They must never move against each other. */
export function fuse(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const home = root.matrixWorld.clone().invert();
  const sets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mat = o.material as THREE.MeshStandardMaterial;
    const from = o.geometry as THREE.BufferGeometry;
    const g = new THREE.BufferGeometry();
    for (const name of mat.map || mat.normalMap ? ['position', 'normal', 'uv'] : ['position', 'normal']) g.setAttribute(name, from.getAttribute(name).clone());
    g.setIndex(from.index ?? Array.from({length: g.attributes.position.count}, (_, i) => i));
    g.applyMatrix4(home.clone().multiply(o.matrixWorld));
    sets.set(mat, [...(sets.get(mat) ?? []), g]);
  });
  root.clear();
  for (const [mat, parts] of sets) {
    const m = new THREE.Mesh(mergeGeometries(parts), mat);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
  }
}
