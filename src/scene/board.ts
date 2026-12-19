import * as THREE from 'three';
import type {PartId} from '../content';
import {C, FONT, box, cyl, label, mat, metal} from './kit';

export const W = 32;
export const D = 22;

/** Centre of every part on the board, as [x, z]. */
export const PLACE: Record<PartId | 'cpu' | 'usb', [number, number]> = {
  bloom: [-10.3, 5.2],
  ksm: [9.9, -5.6],
  kube: [-9.9, -5.4],
  market: [10.2, 5.4],
  portal: [0, -7.6],
  cpu: [0, -0.4],
  usb: [0, 9.8],
};

type P = [number, number];

/** Straight, 45°, straight: how board traces turn. */
function route(a: P, b: P, horizontalFirst: boolean): P[] {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const diag = Math.min(Math.abs(dx), Math.abs(dz), 2.2);
  const sx = Math.sign(dx) * diag;
  const sz = Math.sign(dz) * diag;
  return horizontalFirst
    ? [a, [b[0] - sx, a[1]], [b[0], a[1] + sz], b]
    : [a, [a[0], b[1] - sz], [a[0] + sx, b[1]], b];
}

const BUSES: {a: P; b: P; h: boolean; n: number; gap: number}[] = [
  {a: [-2.4, 1], b: [-6.6, 3], h: true, n: 7, gap: 0.24},
  {a: [2.4, -1.6], b: [4.9, -3.6], h: true, n: 7, gap: 0.24},
  {a: [-2.4, -1.6], b: [-4.9, -3.4], h: true, n: 7, gap: 0.24},
  {a: [2.4, 1], b: [5.8, 3.2], h: true, n: 7, gap: 0.24},
  {a: [0, -2.6], b: [0, -5.7], h: false, n: 6, gap: 0.3},
  {a: [0, 2], b: [0, 9.6], h: false, n: 4, gap: 0.3},
];

function shift(path: P[], o: number, h: boolean): P[] {
  // Offsetting both axes keeps parallel lanes evenly spaced round the corner
  const s = Math.sign(path[3][0] - path[0][0]) * Math.sign(path[3][1] - path[0][1]) || 1;
  return path.map(([x, z]) => (h ? [x - o * s, z + o] : [x + o, z]) as P);
}

function texture() {
  const S = 4096 / W;
  const c = document.createElement('canvas');
  c.width = 4096;
  c.height = Math.round(D * S);
  const g = c.getContext('2d')!;
  g.fillStyle = C.board;
  g.fillRect(0, 0, c.width, c.height);
  g.setTransform(S, 0, 0, S, c.width / 2, c.height / 2);
  g.lineJoin = g.lineCap = 'round';

  const dot = (x: number, z: number, r: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, z, r, 0, Math.PI * 2);
    g.fill();
  };
  const via = (x: number, z: number) => {
    dot(x, z, 0.11, C.gold);
    dot(x, z, 0.05, '#08382b');
  };
  const line = (pts: P[], w: number) => {
    g.strokeStyle = C.trace;
    g.lineWidth = w;
    g.beginPath();
    pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
    g.stroke();
  };

  // Quieter routing that fills the edges (fixed seed, so it never changes)
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const x = (i % 2 ? 1 : -1) * (3.6 + rnd() * 11);
    const z = (rnd() - 0.5) * 19;
    const ex = x + (rnd() - 0.5) * 5;
    const ez = Math.max(-9.8, Math.min(9.8, z + (rnd() - 0.5) * 6));
    const horizontal = rnd() > 0.5;
    if (Math.abs(ex) > 15 || Math.abs(ex) < 3.2) continue;
    line(route([x, z], [ex, ez], horizontal), 0.07);
    via(x, z);
    via(ex, ez);
  }
  for (const b of BUSES)
    for (let i = 0; i < b.n; i++) line(shift(route(b.a, b.b, b.h), (i - (b.n - 1) / 2) * b.gap, b.h), 0.09);

  const frame = (k: keyof typeof PLACE, w: number, d: number) => {
    const [x, z] = PLACE[k];
    g.fillStyle = C.board;
    g.strokeStyle = C.silk;
    g.lineWidth = 0.07;
    g.beginPath();
    g.roundRect(x - w / 2, z - d / 2, w, d, 0.3);
    g.fill();
    g.stroke();
  };
  frame('bloom', 7.4, 7.4);
  frame('ksm', 10, 6.4);
  frame('kube', 10, 6.8);
  frame('market', 8.8, 5.4);
  frame('portal', 8.4, 3.8);
  frame('cpu', 6.6, 6.6);

  // The name, with the traces kept clear of it
  g.fillStyle = C.board;
  g.fillRect(-5.2, 4.5, 10.4, 2.5);
  g.fillStyle = C.silk;
  g.textAlign = 'center';
  g.translate(0, 6.35);
  g.scale(0.021, 0.021); // canvas fonts misbehave below 1px, so scale down instead
  g.font = `800 100px ${FONT}`;
  g.fillText('Hem Tilva', 0, 0);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

function slab(w: number, d: number, r: number) {
  const s = new THREE.Shape();
  const x = w / 2;
  const y = d / 2;
  s.moveTo(-x + r, -y);
  s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const hole = new THREE.Path();
      hole.absarc(a * (x - 1), b * (y - 1), 0.36, 0, Math.PI * 2, true);
      s.holes.push(hole);
    }
  return s;
}

export interface Board {
  group: THREE.Group;
  /** Small parts that hop when poked. */
  toys: THREE.Object3D[];
  setPlug(amount: number): void;
  update(dt: number, t: number): void;
}

export function makeBoard(): Board {
  const group = new THREE.Group();
  const shape = slab(W, D, 1.1);
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, {depth: 0.5, bevelEnabled: false, curveSegments: 20}),
    mat('#0a4636'),
  );
  body.rotation.x = -Math.PI / 2;
  body.position.y = -0.51;
  body.castShadow = true;
  const faceGeo = new THREE.ShapeGeometry(shape, 20);
  const uv = faceGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / W + 0.5, uv.getY(i) / D + 0.5);
  const face = new THREE.Mesh(faceGeo, new THREE.MeshStandardMaterial({map: texture(), roughness: 0.5}));
  face.rotation.x = -Math.PI / 2;
  face.receiveShadow = true;
  group.add(body, face);
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.62, 32), metal(C.gold));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(a * (W / 2 - 1), 0.012, b * (D / 2 - 1));
      group.add(ring);
    }

  // Processor
  const cpu = new THREE.Group();
  const sub = box(5.4, 0.3, 5.4, mat('#17785a'), 0.06);
  sub.position.y = 0.16;
  const lid = box(4.2, 0.55, 4.2, metal('#d4dad8'), 0.22);
  lid.position.y = 0.55;
  const mark = label('HT', 2.5, '#27312e', 800);
  mark.position.set(0, 0.84, 0.05);
  cpu.add(sub, lid, mark);
  for (let i = 0; i < 16; i++) {
    const r = box(0.16, 0.12, 0.3, mat(C.cream), 0.02);
    r.position.set(((i % 8) - 3.5) * 0.6, 0.36, (i < 8 ? -1 : 1) * 2.4);
    cpu.add(r);
  }
  cpu.position.set(PLACE.cpu[0], 0, PLACE.cpu[1]);
  group.add(cpu);

  // Capacitors and coils: the pokeable bits
  const toys: THREE.Object3D[] = [];
  const toy = (o: THREE.Object3D, x: number, z: number) => {
    o.position.set(x, 0, z);
    o.userData = {toy: true, v: 0, spin: 0};
    toys.push(o);
    group.add(o);
  };
  const capColors = [C.coral, C.gold, C.sky, C.pink];
  const caps: P[] = [
    [-4.3, -3], [-4.3, -4.2], [4.3, 3.4], [4.3, 2.2], [-5.4, 8.8], [-4.2, 8.8],
    [4.2, 9], [5.4, 9], [-14.9, 0.3], [14.9, 0.9], [13.7, 0.9], [-13.7, 0.3],
  ];
  caps.forEach(([x, z], i) => {
    const r = 0.42 + (i % 3) * 0.05;
    const h = 0.9 + (i % 3) * 0.35;
    const g = new THREE.Group();
    const can = cyl(r, h, mat(capColors[i % 4], {roughness: 0.35}));
    can.position.y = h / 2 + 0.06;
    const top = cyl(r * 0.86, 0.05, metal(C.steel));
    top.position.y = h + 0.07;
    const foot = cyl(r * 1.12, 0.12, mat(C.chip));
    foot.position.y = 0.07;
    g.add(can, top, foot);
    toy(g, x, z);
  });
  for (const [x, z] of [[-11.8, 0.2], [11.8, 1]]) {
    const g = new THREE.Group();
    const b = box(1.5, 0.75, 1.5, mat('#3a4441'), 0.16);
    b.position.y = 0.4;
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.13, 12, 28), metal('#d98a4b'));
    coil.rotation.x = Math.PI / 2;
    coil.position.y = 0.78;
    g.add(b, coil);
    toy(g, x, z);
  }

  // USB port and the cable that plugs into it
  const port = new THREE.Group();
  const shell = box(2.1, 0.95, 2, metal(C.steel), 0.3);
  shell.position.y = 0.5;
  const hole = box(1.6, 0.5, 0.2, mat('#0c100f'), 0.1);
  hole.position.set(0, 0.5, 0.95);
  port.add(shell, hole);
  port.position.set(PLACE.usb[0], 0, PLACE.usb[1]);
  group.add(port);
  const cable = new THREE.Group();
  const tip = box(1.4, 0.36, 1.1, metal(C.steel), 0.14);
  tip.position.set(0, 0.5, -0.5);
  const grip = box(2, 0.85, 1.9, mat(C.coral), 0.3);
  grip.position.set(0, 0.5, 0.95);
  const bends = [[0, 0.5, 1.8], [0, 0.4, 3.4], [1.2, -0.2, 5.5], [4.5, -0.3, 7], [10, -0.3, 7.6], [40, -0.3, 8]];
  const cord = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(bends.map(([x, y, z]) => new THREE.Vector3(x, y, z))), 240, 0.24, 16,
    ),
    mat(C.coral),
  );
  cord.castShadow = true;
  cable.add(tip, grip, cord);
  group.add(cable);
  let plug = 0;
  let plugGoal = 0;

  // Signals running along the buses
  const N = 18;
  const signals = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.1, 10, 8),
    new THREE.MeshBasicMaterial({color: '#ffe08a', toneMapped: false}),
    N,
  );
  signals.frustumCulled = false;
  const paths = Array.from({length: N}, (_, i) => {
    const b = BUSES[i % (BUSES.length - 1)]; // the last one runs under the name
    const lane = ((i * 3) % b.n) - (b.n - 1) / 2;
    const pts = shift(route(b.a, b.b, b.h), lane * b.gap, b.h);
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let k = 0; k < 3; k++) {
      const [p, q] = [pts[k], pts[k + 1]];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01) continue;
      path.add(new THREE.LineCurve3(new THREE.Vector3(p[0], 0.06, p[1]), new THREE.Vector3(q[0], 0.06, q[1])));
    }
    return {path, offset: (i * 0.618) % 1, forward: i % 3 !== 0};
  });
  group.add(signals);
  const m4 = new THREE.Matrix4();

  return {
    group,
    toys,
    setPlug: (a) => (plugGoal = a),
    update(dt, t) {
      plug += (plugGoal - plug) * (1 - Math.exp(-5 * dt));
      cable.position.z = PLACE.usb[1] + 1.15 + (1 - plug) * 5;
      paths.forEach((p, i) => {
        const u = (t * 0.22 + p.offset) % 1;
        const v = p.path.getPoint(p.forward ? u : 1 - u);
        if (v) signals.setMatrixAt(i, m4.makeTranslation(v.x, v.y, v.z));
      });
      signals.instanceMatrix.needsUpdate = true;
      for (const o of toys) {
        const d = o.userData;
        if (!d.v && o.position.y <= 0) continue;
        d.v -= 30 * dt;
        o.position.y += d.v * dt;
        o.rotation.y += d.spin * dt;
        if (o.position.y <= 0) {
          o.position.y = 0;
          d.v = d.v < -3 ? -d.v * 0.35 : 0;
        }
      }
    },
  };
}
