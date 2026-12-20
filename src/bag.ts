// The backpack itself: everything that is not cloth lying under the embroidery.
import * as THREE from 'three';
import {BODY, LID, POCKET, fold, girth, weaveMap, type Box} from './fabric';
import {fuse} from './fuse';
import type {Pt} from './stitch';

/** The rounded corners of a box, clockwise from the top left, `inset` in from its edge. */
function corners(b: Box, inset = 0, per = 14): Pt[] {
  const w = b.w - inset;
  const h = b.h - inset;
  const out: Pt[] = [];
  const corner = (sx: number, sy: number, r: number, from: number) => {
    for (let i = 0; i <= per; i++) {
      const a = from - (i / per) * (Math.PI / 2);
      out.push([b.x + sx * (w - r) + Math.cos(a) * r, b.y + sy * (h - r) + Math.sin(a) * r]);
    }
  };
  const top = Math.max(0.5, b.top - inset);
  const low = Math.max(0.5, b.low - inset);
  corner(-1, 1, top, Math.PI);
  corner(1, 1, top, Math.PI / 2);
  corner(1, -1, low, 0);
  corner(-1, -1, low, -Math.PI / 2);
  return out;
}

/** Breaks long edges up, then draws them in to the bag's figure. */
const figure = (line: Pt[]): Pt[] =>
  line
    .flatMap((p, i): Pt[] => {
      const q = line[i + 1];
      if (!q) return [p];
      const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])));
      return Array.from({length: n}, (_, k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
    })
    .map(([x, y]) => [x * girth(y), y]);

/** The outline of a box as it lies on the bag. */
export function rim(b: Box, inset = 0, per = 14): Pt[] {
  const c = corners(b, inset, per);
  return figure([...c, c[0]]).slice(0, -1);
}

/** Up one side of a box, over its top and down the other, ending at height `low`. */
export function arch(b: Box, inset: number, low: number): Pt[] {
  const top = corners(b, inset).slice(0, 30);
  return figure([[top[0][0], low], ...top, [top[29][0], low]]);
}

/** The site's own wine red and gold */
export const ACCENT = '#8e1735';
const GOLD = '#f2b338';
/** Both zips run over the top of what they open. */
export const ZIPS: Record<'lid' | 'pocket', Pt[]> = {lid: arch(LID, -0.6, -4.6), pocket: arch(POCKET, -0.65, -46)};

/** How far back the bag goes, and the floor it stands on. */
const BACK = -23;
/** The sides belly out between front and back. */
const BELLY = 2.6;
export const FLOOR = -56.8;
/** It leans back this far, on the front of its foot: the desk then falls away towards us. */
export const LEAN = 0.15;
export const FOOT = -9;
const deskAt = (z: number) => FLOOR - (z - FOOT) * Math.tan(LEAN);
/** The soft foot gives way to the desk the further back it goes. */
const squash = (y: number, z: number) => y + Math.max(0, FOOT - z) * Math.tan(LEAN) * THREE.MathUtils.smoothstep(-y, 34, 56);

type V = [number, number, number];

/** A flat band with soft edges, swept along a line. `lie` is the way its width runs, at the start and at the end. */
function strap(line: V[], width: number, thick: number, mat: THREE.Material, lie: [V, V], tile = 4): THREE.Mesh {
  const path = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p)));
  const len = path.getLength();
  const n = Math.max(12, Math.round(len * 2));
  const round = 16;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const [from, to] = lie.map((l) => new THREE.Vector3(...l));
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const p = path.getPointAt(i / n);
    const t = path.getTangentAt(i / n);
    side.lerpVectors(from, to, i / n).addScaledVector(t, -side.dot(t)).normalize();
    up.crossVectors(side, t).normalize();
    for (let j = 0; j <= round; j++) {
      const a = (j / round) * Math.PI * 2;
      // Between a box and an ellipse
      const u = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.45;
      const v = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.6;
      const q = p.clone().addScaledVector(side, (u * width) / 2).addScaledVector(up, (v * thick) / 2);
      pos.push(q.x, q.y, q.z);
      uv.push(u / 2 + 0.5, (i / n) * (len / tile));
      if (i < n && j < round) {
        const k = i * (round + 1) + j;
        idx.push(k, k + round + 1, k + 1, k + 1, k + round + 1, k + round + 2);
      }
    }
  }
  // Close both ends
  for (const i of [0, n]) {
    const ring = i * (round + 1);
    for (let j = 1; j < round - 1; j++) idx.push(ring, ring + (i ? j : j + 1), ring + (i ? j + 1 : j));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

/** Black webbing: fine ribs, and a tonal line of stitching down each side. */
function webbing(): THREE.CanvasTexture {
  const el = document.createElement('canvas');
  el.width = el.height = 256;
  const c = el.getContext('2d')!;
  c.fillStyle = '#1c1d21';
  c.fillRect(0, 0, 256, 256);
  c.fillStyle = '#26282d';
  for (let y = 0; y < 256; y += 8) c.fillRect(0, y, 256, 4);
  c.fillStyle = '#131417';
  for (const x of [0, 236]) c.fillRect(x, 0, 20, 256);
  c.fillStyle = '#5a5e67';
  for (const x of [32, 220]) for (let y = 6; y < 256; y += 32) c.fillRect(x, y, 4, 20);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export function makeBag(scene: THREE.Scene) {
  const rubber = new THREE.MeshStandardMaterial({color: '#191a1d', roughness: 0.5});
  const steel = new THREE.MeshStandardMaterial({color: '#6d727b', roughness: 0.3, metalness: 0.9});
  const accent = new THREE.MeshStandardMaterial({color: ACCENT, roughness: 0.6});
  const gold = new THREE.MeshStandardMaterial({color: '#e0a02c', roughness: 0.45});
  const weaveN = weaveMap().clone();
  weaveN.needsUpdate = true;
  const canvas = new THREE.MeshStandardMaterial({color: '#222428', roughness: 0.8, normalMap: weaveN, side: THREE.DoubleSide});
  const band = new THREE.MeshStandardMaterial({map: webbing(), roughness: 0.75});
  const all: THREE.Object3D[] = [];
  const add = <T extends THREE.Object3D>(o: T) => {
    all.push(o);
    return o;
  };

  // Sides: they start where the front ends and swell a little on the way back
  const edge = rim(BODY, 0, 20);
  const around = [...edge, edge[0]];
  const levels = 14;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let run = 0;
  around.forEach(([x, y], i) => {
    const [px, py] = around[Math.max(0, i - 1)];
    run += Math.hypot(x - px, y - py);
    const [ax, ay] = edge[(i + edge.length - 1) % edge.length];
    const [bx, by] = edge[(i + 1) % edge.length];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const z0 = fold(x, y);
    for (let k = 0; k <= levels; k++) {
      const t = k / levels;
      const out = BELLY * Math.sin(t * Math.PI) + 0.12 * Math.sin(run * 0.7 + t * 4) * Math.sin(t * Math.PI);
      const z = z0 + (BACK - z0) * t;
      pos.push(x - ((by - ay) / l) * out, squash(y + ((bx - ax) / l) * out, z), z);
      uv.push(run / 1.2, (z - z0) / 1.2);
      if (i && k < levels) {
        const q = i * (levels + 1) + k;
        idx.push(q, q + 1, q - levels - 1, q + 1, q - levels, q - levels - 1);
      }
    }
  });
  const wall = new THREE.BufferGeometry();
  wall.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wall.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  wall.setIndex(idx);
  wall.computeVertexNormals();
  add(new THREE.Mesh(wall, canvas));

  const back = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(edge.map(([x, y]) => new THREE.Vector2(x, squash(y, BACK))))), canvas);
  back.position.z = BACK;
  add(back);

  // Rubber piping closes both edges
  const ring = (z: (x: number, y: number) => number, r: number) => {
    const c = new THREE.CatmullRomCurve3(edge.map(([x, y]) => new THREE.Vector3(x, squash(y, z(x, y)), z(x, y))), true, 'centripetal');
    add(new THREE.Mesh(new THREE.TubeGeometry(c, 600, r, 10, true), rubber));
  };
  ring((x, y) => fold(x, y) - 0.05, 0.42);
  ring(() => BACK, 0.42);

  // A second seam runs round the sides, where the bag grows
  const seam = edge.map(([x, y], i) => {
    const [ax, ay] = edge[(i + edge.length - 1) % edge.length];
    const [bx, by] = edge[(i + 1) % edge.length];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const out = BELLY * Math.sin(0.68 * Math.PI) - 0.1;
    const z0 = fold(x, y);
    const z = z0 + (BACK - z0) * 0.68;
    return new THREE.Vector3(x - ((by - ay) / l) * out, squash(y + ((bx - ax) / l) * out, z), z);
  });
  add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seam, true, 'centripetal'), 600, 0.4, 8, true), rubber));

  const X: V = [1, 0, 0];
  const Z: V = [0, 0, 1];
  // Carrying handle
  add(strap([[-5, 15.6, -18], [-4.6, 18.6, -18], [-2.6, 20, -18], [2.6, 20, -18], [4.6, 18.6, -18], [5, 15.6, -18]], 2.8, 0.8, rubber, [Z, Z]));

  for (const s of [-1, 1]) {
    // Padded straps rise over the top and go down the back
    add(strap([[s * 9.6, 8, -22.6], [s * 9.6, 16, -23], [s * 9.8, 22, -24.4], [s * 10, 24, -27.4], [s * 10.6, 20, -30.6], [s * 12.6, 6, -32.4], [s * 17, -10, -31]], 7, 1.5, band, [X, X], 4.6));
    // A bright zip let into each side
    const wall = (y: number, t: number, off: number): V => {
      const x = BODY.w * girth(y);
      const z0 = fold(x, y);
      return [s * (x + BELLY * Math.sin(t * Math.PI) + off), y, z0 + (BACK - z0) * t];
    };
    const down = (from: number, to: number, t: number, off: number) => Array.from({length: 9}, (_, i) => wall(from + ((to - from) * i) / 8, t, off));
    add(strap(down(-3, -42, 0.36, 0), 2.6, 0.7, accent, [Z, Z]));
    add(strap(down(-4, -41, 0.4, 0.3), 0.45, 0.5, rubber, [Z, Z]));
    const slider = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 0.8, 4, 12), steel));
    slider.position.set(...wall(-7, 0.4, 0.65));
    const tab = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 3, 4, 10), gold));
    tab.position.set(...wall(-9.4, 0.4, 0.9));
  }

  // One loose end hangs to the desk and lies there
  add(
    strap(
      [[19, -11, -29], [25, -16, -28], [29, -26, -26], [31, -38, -23.5], [31.4, -49, -20], [31.6, -54, -15], [34.4, deskAt(-10.5) + 0.4, -10.5], [38, deskAt(-6) + 0.3, -6]],
      3, 0.8, band, [[0.9, 0.2, 0.4], [0.8, 0, -0.7]], 3.4,
    ),
  );
  const buckle = add(new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.42, 10, 4, Math.PI * 2), rubber));
  buckle.geometry.rotateZ(Math.PI / 4);
  buckle.geometry.scale(1.2, 0.8, 1);
  buckle.position.set(27.9, -22.4, -26.4);
  buckle.rotation.set(0, -0.35, 0.3);

  // Zip pulls: slider, ring and a tongue hanging off it
  const pull = (x: number, y: number, hang: number, mat: THREE.Material = gold) => {
    const g = new THREE.Group();
    const slider = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.5, 4, 12), steel);
    slider.scale.z = 0.6;
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.09, 8, 20), steel);
    loop.position.set(0, -0.75, 0.16);
    const shape = new THREE.Shape();
    shape.absellipse(0, -3, 0.42, 0.45, 0, -Math.PI, false);
    shape.lineTo(-0.26, -1);
    shape.lineTo(0.26, -1);
    const tongue = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {depth: 0.16, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2}), mat);
    tongue.position.z = 0.08;
    g.add(slider, loop, tongue);
    g.rotation.z = hang;
    g.position.set(x, y, fold(x, y) + 0.34);
    add(g);
  };
  const lidEnd = ZIPS.lid[ZIPS.lid.length - 1];
  pull(-lidEnd[0], lidEnd[1] + 1.4, 0.06, rubber);
  pull(-lidEnd[0] - 0.1, lidEnd[1] + 0.1, -0.12, rubber);
  pull(ZIPS.pocket[0][0], ZIPS.pocket[0][1] + 1, -0.05);
  pull(ZIPS.pocket[0][0], ZIPS.pocket[0][1] + 2.6, 0.08);

  const charm = keychain(steel);
  charm.position.set(lidEnd[0], lidEnd[1] + 0.6, fold(lidEnd[0], lidEnd[1] + 0.6) + 0.5);
  charm.scale.setScalar(0.86);
  fuse(charm);
  scene.add(charm);

  // The maker's label
  const label = add(new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.2, 12, 4), new THREE.MeshStandardMaterial({map: labelPrint(), roughness: 0.55})));
  const at = label.geometry.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i) + 7.4;
    const y = at.getY(i) - 21.6;
    at.setXYZ(i, x, y, fold(x, y) + 0.13);
  }
  label.geometry.computeVertexNormals();

  const still = new THREE.Group().add(...all);
  fuse(still);
  scene.add(still);
  return {
    /** The keychain never hangs quite still */
    swing(t: number) {
      charm.rotation.z = 0.07 * Math.sin(t * 1.7) + 0.025 * Math.sin(t * 2.9);
      charm.updateMatrixWorld();
    },
  };
}

function print(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d')!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A rubber label, marked with one cross stitch. */
const labelPrint = () =>
  print(540, 220, (c) => {
    c.fillStyle = '#0e0f11';
    c.fillRect(0, 0, 540, 220);
    c.strokeStyle = '#34373d';
    c.lineWidth = 8;
    c.strokeRect(10, 10, 520, 200);
    c.strokeStyle = c.fillStyle = GOLD;
    c.lineWidth = 22;
    c.lineCap = 'round';
    c.beginPath();
    for (const s of [-1, 1]) {
      c.moveTo(110 - 38, 110 - 38 * s);
      c.lineTo(110 + 38, 110 + 38 * s);
    }
    c.stroke();
    c.font = '600 84px "Segoe UI", "Helvetica Neue", Arial, sans-serif';
    c.fillText('hem', 200, 98);
    c.fillText('tilva', 200, 180);
  });

/** A smooth body through oval sections, each [y, x, z, half width, half height]. */
function hull(sections: [number, number, number, number, number][]): THREE.BufferGeometry {
  const round = 20;
  const steps = 48;
  // Each measure follows its own smooth curve from section to section
  const track = (k: number) => new THREE.SplineCurve(sections.map((q, i) => new THREE.Vector2(i, q[k])));
  const [y, x, z, w, h] = [0, 1, 2, 3, 4].map(track);
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const at = (c: THREE.SplineCurve) => c.getPoint(i / steps).y;
    for (let j = 0; j <= round; j++) {
      const a = (j / round) * Math.PI * 2;
      pos.push(at(x) + Math.cos(a) * at(w), at(y), at(z) + Math.sin(a) * at(h));
      if (i < steps && j < round) {
        const k = i * (round + 1) + j;
        idx.push(k, k + round + 1, k + 1, k + 1, k + round + 1, k + round + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A Formula 1 car seen from above: nose at the origin, pointing up, its roof towards us. */
function racer(steel: THREE.Material): THREE.Group {
  const car = new THREE.Group();
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    car.add(m);
    return m;
  };
  const paint = new THREE.MeshStandardMaterial({color: '#b3173c', roughness: 0.24, metalness: 0.15, side: THREE.DoubleSide});
  const gold = new THREE.MeshStandardMaterial({color: '#f2b338', roughness: 0.3, metalness: 0.3});
  const cream = new THREE.MeshStandardMaterial({color: '#f6e6c6', roughness: 0.4});
  const carbon = new THREE.MeshStandardMaterial({color: '#33363c', roughness: 0.45});
  const tyre = new THREE.MeshStandardMaterial({color: '#202125', roughness: 0.7});
  const box = (w: number, l: number, h: number) => new THREE.BoxGeometry(w, l, h);

  // Floor
  const plan = new THREE.Shape();
  for (const [x, y] of [[-0.45, -2.5], [0.45, -2.5], [1.25, -3.3], [1.25, -5.4], [0.8, -6], [0.75, -7], [-0.75, -7], [-0.8, -6], [-1.25, -5.4], [-1.25, -3.3]]) plan.lineTo(x, y);
  put(new THREE.ExtrudeGeometry(plan, {depth: 0.08, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1}), carbon, 0, 0, -0.32);

  // Nose to tail, the sidepods, and the cover over the engine
  put(hull([[0.05, 0, -0.1, 0.05, 0.04], [-0.1, 0, -0.1, 0.17, 0.1], [-1.2, 0, 0, 0.25, 0.18], [-2.4, 0, 0.08, 0.4, 0.3], [-3.6, 0, 0.1, 0.52, 0.36], [-5, 0, 0.1, 0.46, 0.36], [-6.4, 0, 0.05, 0.24, 0.26], [-7.1, 0, 0.05, 0.1, 0.12]]), paint);
  for (const s of [-1, 1]) {
    put(hull([[-3.15, s * 0.8, -0.02, 0.1, 0.12], [-3.25, s * 0.8, -0.02, 0.36, 0.26], [-4.2, s * 0.78, 0, 0.4, 0.28], [-5.4, s * 0.55, -0.06, 0.28, 0.2], [-6.4, s * 0.28, -0.1, 0.06, 0.08]]), paint);
    put(box(0.5, 0.06, 0.3), tyre, s * 0.8, -3.2, 0);
    put(box(0.1, 1.5, 0.05), gold, s * 0.82, -4.1, 0.27).rotation.z = s * -0.05;
  }
  put(hull([[-4.12, 0, 0.55, 0.1, 0.1], [-4.2, 0, 0.55, 0.22, 0.24], [-5, 0, 0.45, 0.2, 0.24], [-6.2, 0, 0.3, 0.08, 0.14], [-6.8, 0, 0.22, 0.03, 0.06]]), paint);
  put(new THREE.SphereGeometry(0.11, 12, 8), tyre, 0, -4.1, 0.6);
  // A stripe down the nose
  put(hull([[-0.3, 0, -0.02, 0.05, 0.05], [-1.2, 0, 0.16, 0.07, 0.05], [-2.6, 0, 0.36, 0.1, 0.05]]), gold);

  // Cockpit, driver and halo
  put(new THREE.SphereGeometry(1, 24, 14).scale(0.34, 0.62, 0.12), tyre, 0, -3.5, 0.42);
  put(new THREE.SphereGeometry(0.25, 20, 16), gold, 0, -3.68, 0.58);
  put(box(0.3, 0.1, 0.12), tyre, 0, -3.48, 0.68);
  const halo = new THREE.CatmullRomCurve3(
    ([[-0.36, -4.05, 0.55], [-0.38, -3.5, 0.78], [-0.22, -3.1, 0.82], [0, -2.98, 0.82], [0.22, -3.1, 0.82], [0.38, -3.5, 0.78], [0.36, -4.05, 0.55]] as V[]).map((v) => new THREE.Vector3(...v)),
  );
  put(new THREE.TubeGeometry(halo, 36, 0.055, 8), carbon);
  put(new THREE.CapsuleGeometry(0.045, 0.45, 4, 8), carbon, 0, -2.86, 0.6).rotation.x = -0.65;

  // Wings
  put(box(3.1, 0.34, 0.07), cream, 0, -0.28, -0.26);
  put(box(3.1, 0.2, 0.06), paint, 0, -0.6, -0.17);
  put(box(2.1, 0.34, 0.07), cream, 0, -7.28, 0.72);
  put(box(2.1, 0.2, 0.07), paint, 0, -7.6, 0.8);
  put(box(0.1, 0.5, 0.8), carbon, 0, -7.1, 0.35);
  for (const s of [-1, 1]) {
    put(box(0.07, 0.72, 0.34), gold, s * 1.55, -0.42, -0.16);
    put(box(0.07, 0.75, 0.75), gold, s * 1.06, -7.4, 0.5);
  }

  // Wheels, each with a gold band on its shoulder, and the arms that hold them
  for (const [y, r, wide, out] of [[-1.75, 0.56, 0.5, 1.36], [-6.1, 0.6, 0.66, 1.34]])
    for (const s of [-1, 1]) {
      const w = new THREE.Group();
      const b = 0.1;
      const half = wide / 2;
      const profile = [[0.3, -half], [r - b, -half], [r - 0.02, -half + 0.05], [r, -half + b], [r, half - b], [r - 0.02, half - 0.05], [r - b, half], [0.3, half]];
      const add = (geo: THREE.BufferGeometry, mat: THREE.Material, h = 0) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.y = h;
        w.add(m);
        return m;
      };
      add(new THREE.LatheGeometry(profile.map(([a, h]) => new THREE.Vector2(a, h)), 32), tyre);
      for (const e of [-1, 1]) {
        add(new THREE.TorusGeometry(r - 0.07, 0.035, 8, 32).rotateX(Math.PI / 2), gold, e * half);
        add(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 20), steel, e * (half - 0.04));
      }
      w.rotation.z = Math.PI / 2;
      w.position.set(s * out, y, 0.02);
      car.add(w);
      for (const lean of [-0.35, 0.35]) {
        const a = new THREE.Vector3(s * 0.2, y + lean, 0.05);
        const c = new THREE.Vector3(s * (out - half), y, 0.05);
        put(new THREE.TubeGeometry(new THREE.LineCurve3(a, c), 1, 0.045, 6), carbon);
      }
    }
  return car;
}

/** On the lid's zip. Hangs from its own origin. */
function keychain(steel: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const brass = new THREE.MeshStandardMaterial({color: '#d9a441', roughness: 0.28, metalness: 0.95});
  put(new THREE.CapsuleGeometry(0.36, 0.5, 4, 12), steel).scale.z = 0.6;
  put(new THREE.TorusGeometry(0.95, 0.13, 10, 32), brass, 0, -1.2, 0.35);
  const link = new THREE.TorusGeometry(0.34, 0.1, 8, 18);
  link.scale(0.75, 1.15, 1);
  for (let i = 0; i < 4; i++) put(link, brass, 0, -2.35 - i * 0.58, 0.6 + i * 0.12).rotation.y = i % 2 ? Math.PI / 2 - 0.35 : 0.35;
  put(new THREE.TorusGeometry(0.2, 0.07, 8, 18), brass, 0, -4.6, 1.1);
  const car = racer(steel);
  car.position.set(0, -4.75, 1.2);
  car.rotation.set(0, 0.22, 0.05);
  g.add(car);
  return g;
}
