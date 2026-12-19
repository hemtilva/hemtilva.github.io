// The needle, and the loose thread hanging from its eye.
import * as THREE from 'three';
import {fold} from './fabric';

export const UP = new THREE.Vector3(0, 0, 1);
/** Distance from the tip to the eye */
export const EYE = 2.5;

/** The tip is at the origin and the eye is up the z axis. */
export function makeNeedle(): THREE.Group {
  const steel = new THREE.MeshStandardMaterial({color: '#e8e6e1', metalness: 1, roughness: 0.16, envMapIntensity: 2.4});
  const profile = [[0, 0], [0.018, 0.1], [0.045, 0.45], [0.062, 1], [0.066, 1.9], [0.072, 2.2]].map(([r, z]) => new THREE.Vector2(r, z));
  const shaft = new THREE.Mesh(new THREE.LatheGeometry(profile, 18), steel);
  shaft.rotation.x = Math.PI / 2;
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.038, 10, 32), steel);
  eye.scale.set(0.42, 1.5, 1);
  eye.rotation.x = Math.PI / 2;
  eye.position.z = EYE - 0.02;
  const g = new THREE.Group();
  g.add(shaft, eye);
  g.traverse((o) => (o.castShadow = true));
  return g;
}

/** Reshaped every frame, so it swings as the needle moves. */
export function makeTail() {
  const N = 40;
  const R = 7;
  const g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array((N + 1) * (R + 1) * 3), 3);
  const nor = new THREE.BufferAttribute(new Float32Array((N + 1) * (R + 1) * 3), 3);
  const idx: number[] = [];
  for (let i = 0; i < N; i++)
    for (let j = 0; j < R; j++) {
      const k = i * (R + 1) + j;
      idx.push(k, k + 1, k + R + 1, k + 1, k + R + 2, k + R + 1);
    }
  g.setIndex(idx);
  g.setAttribute('position', pos);
  g.setAttribute('normal', nor);
  const mat = new THREE.MeshStandardMaterial({roughness: 0.42, metalness: 0.3, side: THREE.DoubleSide});
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  const [p, q, s, u, b1, b2] = Array.from({length: 6}, () => new THREE.Vector3());
  const curve = new THREE.CubicBezierCurve3();
  return {
    mesh,
    update(eye: THREE.Vector3, end: THREE.Vector3, dir: THREE.Vector3, color: THREE.Color) {
      mat.color.copy(color);
      b1.copy(eye).addScaledVector(dir, -1.5).add(p.set(0.5, -0.5, 0.1));
      b2.copy(end).addScaledVector(dir, -1.5).add(p.set(0.2, -0.9, 0.5));
      curve.v0.copy(eye);
      curve.v1.copy(b1);
      curve.v2.copy(b2);
      curve.v3.copy(end);
      for (let i = 0; i <= N; i++) {
        curve.getPoint(i / N, p);
        curve.getTangent(i / N, q);
        // Rests on the cloth where it would otherwise sink through
        if (i < N) p.z = Math.max(p.z, fold(p.x, p.y) + 0.08);
        s.crossVectors(UP, q).normalize();
        u.crossVectors(q, s);
        for (let j = 0; j <= R; j++) {
          const a = (j / R) * Math.PI * 2;
          const k = i * (R + 1) + j;
          const c = Math.cos(a);
          const d = Math.sin(a);
          const x = s.x * c + u.x * d;
          const y = s.y * c + u.y * d;
          const z = s.z * c + u.z * d;
          nor.setXYZ(k, x, y, z);
          pos.setXYZ(k, p.x + x * 0.055, p.y + y * 0.055, p.z + z * 0.055);
        }
      }
      pos.needsUpdate = nor.needsUpdate = true;
    },
  };
}
