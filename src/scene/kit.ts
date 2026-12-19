import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export const C = {
  board: '#0e5c46',
  trace: '#1c7a5e',
  silk: '#f3f7ea',
  gold: '#e9b949',
  chip: '#1d2422',
  coral: '#f2553d',
  sky: '#5fb4e5',
  cream: '#fbf3dc',
  steel: '#c3cbc9',
  pink: '#f39ab5',
  lime: '#b8d94a',
};

export const FONT = '"Bricolage Grotesque Variable", system-ui, sans-serif';

const mats = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string, opts: THREE.MeshStandardMaterialParameters = {}) {
  const key = color + JSON.stringify(opts);
  let m = mats.get(key);
  if (!m) mats.set(key, (m = new THREE.MeshStandardMaterial({color, roughness: 0.55, ...opts})));
  return m;
}
export const metal = (color: string) => mat(color, {metalness: 0.85, roughness: 0.3});

export function box(
  w: number, h: number, d: number, material: THREE.Material, r = 0.06,
): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const radius = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, radius), material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function cyl(r: number, h: number, material: THREE.Material, seg = 28) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Text lying flat, readable from the front. */
export function label(text: string, height: number, color = C.silk, weight = 700) {
  const px = 96;
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = `${weight} ${px}px ${FONT}`;
  g.font = font;
  c.width = Math.ceil(g.measureText(text).width) + 16;
  c.height = Math.ceil(px * 1.3);
  g.font = font;
  g.fillStyle = color;
  g.textBaseline = 'middle';
  g.fillText(text, 8, c.height / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry((height * c.width) / c.height, height),
    new THREE.MeshBasicMaterial({map: t, transparent: true, depthWrite: false, toneMapped: false}),
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}

/** Objects ease towards a target position and scale every frame. */
export class Mover {
  private items = new Map<THREE.Object3D, {p: THREE.Vector3; s: THREE.Vector3; k: number}>();
  to(o: THREE.Object3D, p: {x?: number; y?: number; z?: number}, scale?: number | [number, number, number], k = 7) {
    const it = this.items.get(o) ?? {p: o.position.clone(), s: o.scale.clone(), k};
    it.p.set(p.x ?? it.p.x, p.y ?? it.p.y, p.z ?? it.p.z);
    if (Array.isArray(scale)) it.s.set(...scale);
    else if (scale !== undefined) it.s.setScalar(scale);
    it.k = k;
    this.items.set(o, it);
  }
  update(dt: number) {
    for (const [o, it] of this.items) {
      const a = 1 - Math.exp(-it.k * dt);
      o.position.lerp(it.p, a);
      o.scale.lerp(it.s, a);
    }
  }
}

export interface Demo {
  group: THREE.Group;
  /** Run an action from the page and return a line describing what happened. */
  run(action: string, arg: string | undefined, say: (text: string) => void): void;
  update(dt: number, t: number): void;
}

/** Cancels a previous sequence when a new one starts. */
export class Sequence {
  private ids: ReturnType<typeof setTimeout>[] = [];
  start(...steps: [number, () => void][]) {
    this.stop();
    let at = 0;
    for (const [wait, fn] of steps) this.ids.push(setTimeout(fn, (at += wait)));
  }
  stop() {
    this.ids.forEach(clearTimeout);
    this.ids = [];
  }
}
