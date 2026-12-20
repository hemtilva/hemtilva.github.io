// What is sewn on the bag, and where. World units: the bag is 48 wide and 73.5 tall.
import * as THREE from 'three';
import {breathe} from './breathe';
import {ACCENT, ZIPS, arch, makeBag, rim} from './bag';
import {BODY, LID, POCKET, cloth, fold, shade, threads, type Box, type Stitch, type Threads} from './fabric';
import {
  GRAVITON, IICPC_DOTS, IICPC_LINES, PETAL, PETAL_DOT, POLES, RINGS, SEAL, SHAW, SHAW_BOX, SHAW_RULES, STARS,
} from './logos';
import {ENDS, sewHello, sewName} from './lettering';
import {across, curve, fill, outline, running, walk, type Mask, type Pt, type Seg} from './stitch';
import {trace} from './trace';

export const HAND = 'Sacramento';

const C = {
  gold: '#f2b338',
  cream: '#f6e6c6',
  maroon: '#7c1230',
  marigold: '#dd9a22',
  rose: '#e0567a',
  leaf: '#4f8a4a',
  night: '#251019',
};

/** Something sewn. `at(p)` is where the newest stitch is when it is p done. */
export interface Work {
  group: THREE.Group;
  stitches: Threads;
  /** Patches drop in from above before they are sewn */
  patch?: {pivot: THREE.Vector3; shadow: THREE.Mesh; tilt: number; w: number; h: number; round?: boolean; rim: THREE.Vector3[]};
  at(p: number): {x: number; y: number};
  first: Pt;
  last: Pt;
}

type Draw = (c: CanvasRenderingContext2D) => void;

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const el = document.createElement('canvas');
  el.width = Math.ceil(w);
  el.height = Math.ceil(h);
  return [el, el.getContext('2d', {willReadFrequently: true})!];
}

/** Draws in world units, centred, y pointing down, and reads back the coverage. */
function mask(draw: Draw, cx: number, cy: number, w: number, h: number, ppu: number): Mask {
  const [el, c] = canvas(w * ppu, h * ppu);
  c.scale(ppu, ppu);
  c.translate(w / 2, h / 2);
  draw(c);
  const d = c.getImageData(0, 0, el.width, el.height).data;
  const a = new Float32Array(el.width * el.height);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
  return {a, w: el.width, h: el.height, ppu, x0: cx - w / 2, y0: cy + h / 2};
}

/** A slow drift, the way a hand wanders off the line. */
const drift = (x: number, y: number, k: number): Pt => [
  k * (Math.sin(x * 1.7 + y * 0.9) + 0.6 * Math.sin(x * 4.1 - y * 2.3)),
  k * (Math.sin(y * 1.9 + x * 1.3 + 2) + 0.6 * Math.sin(x * 3.3 + y * 2.9 + 1)),
];

/**
 * Cursive, sewn in satin stitch along the line a pen would take.
 * The handwriting is only a guide: width, wander and tension come from the sewing.
 */
function cursive(text: string, o: {x: number; y: number; width?: number; size?: number; bold?: number; rise?: number}): Seg[] {
  const [, probe] = canvas(4, 4);
  probe.font = `100px ${HAND}`;
  const size = o.size ?? (o.width! / probe.measureText(text).width) * 100;
  const total = (probe.measureText(text).width * size) / 100;
  const pen = size * (o.bold ?? 0.05);
  // Enough pixels for the thinnest pen line to survive thinning
  const ppu = Math.min(150, 260 / size);
  const out: Seg[] = [];
  let x = o.x - total / 2;
  text.split(/(?<= )/).forEach((word, n) => {
    const w = (probe.measureText(word).width * size) / 100;
    const pad = size * 0.45;
    const base = o.y + (o.rise ?? 0) * (x + w / 2 - o.x) + (n % 2 ? 0.02 : -0.015) * size;
    const m = mask(
      (c) => {
        c.font = `${size}px ${HAND}`;
        c.fillText(word.trimEnd(), -w / 2, 0);
      },
      x + w / 2,
      base,
      w + pad * 2,
      size * 1.9,
      ppu,
    );
    for (const raw of trace(m, size * 0.035)) {
      const line = raw.map(([px, py]): Pt => {
        const d = drift((px / size) * 5, (py / size) * 5, size * 0.005);
        return [px + d[0], py + d[1]];
      });
      // Heavier where the pen comes down, finer where it turns
      out.push(
        ...across(
          line,
          Math.max(0.034, pen * 0.14),
          (d, i, all) => pen * (0.66 + 0.6 * Math.abs(d[1]) ** 1.6) * Math.min(1, 0.72 + Math.min(i, all - 1 - i) * 0.06),
          false,
          0.5,
        ),
      );
    }
    x += w;
  });
  return out;
}

/* --------------------------------- layers --------------------------------- */

interface Layer {
  segs: Seg[];
  color: string | ((s: Seg) => string);
  r: number;
  high?: number;
  /** Extra height, to clear thick work underneath */
  up?: number;
  /** Sewn straight onto the cloth, whatever came before it */
  flat?: boolean;
}
interface Spin {
  lift?: number;
  metal?: number;
  soft?: number;
  stack?: boolean;
  /** Sewn at the pace of a pen: evenly along the line, with a short glide between strokes */
  pen?: boolean;
  detail?: [number, number];
}

function work(layers: Layer[], o: Spin = {}): Work {
  const lift = o.lift ?? 0;
  const list: Stitch[] = layers.flatMap((l, i) => {
    // Later layers sit on top of earlier ones
    const on = lift + (o.stack && !l.flat ? Math.min(0.2, i * 0.016) : 0) + (l.up ?? 0);
    const pick = l.color;
    const one = typeof pick === 'string' ? new THREE.Color(pick) : null;
    return l.segs.map((seg) => ({seg, r: l.r, high: l.high ?? l.r * 1.6, color: one ?? new THREE.Color((pick as (s: Seg) => string)(seg)), lift: on}));
  });
  const n = list.length;
  const mids = list.map(({seg: s}): Pt => [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2]);
  if (o.pen) {
    let t = 0;
    list.forEach((s, i) => {
      const step = i ? Math.hypot(mids[i][0] - mids[i - 1][0], mids[i][1] - mids[i - 1][1]) : 0;
      s.when = t += step > 0.3 ? 0.3 + (step - 0.3) * 0.35 : step;
    });
    for (const s of list) s.when! /= t;
  }
  const stitches = threads(list, o);
  const group = new THREE.Group();
  group.add(stitches.mesh);
  return {
    group,
    stitches,
    first: [list[0].seg[0], list[0].seg[1]],
    last: [list[n - 1].seg[2], list[n - 1].seg[3]],
    at(p) {
      if (o.pen) {
        // Down the middle of the line, not from side to side with the thread
        let [a, b] = [0, n - 1];
        while (b - a > 1) {
          const m = (a + b) >> 1;
          if (list[m].when! <= p) a = m;
          else b = m;
        }
        const t = Math.min(1, Math.max(0, (p - list[a].when!) / (list[b].when! - list[a].when! || 1)));
        return {x: mids[a][0] + (mids[b][0] - mids[a][0]) * t, y: mids[a][1] + (mids[b][1] - mids[a][1]) * t};
      }
      const f = Math.min(n - 1e-3, Math.max(0, p * n));
      const s = list[Math.floor(f)].seg;
      const t = f % 1;
      return {x: s[0] + (s[2] - s[0]) * t, y: s[1] + (s[3] - s[1]) * t};
    },
  };
}

const turn = (segs: Seg[], [x, y]: Pt, a: number): Seg[] => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const f = (px: number, py: number): Pt => [x + (px - x) * c - (py - y) * s, y + (px - x) * s + (py - y) * c];
  return segs.map((g) => [...f(g[0], g[1]), ...f(g[2], g[3])]);
};

/** A piece of other cloth with a bound edge, dropped on and sewn down. */
function patch(o: {
  at: Pt;
  w: number;
  h: number;
  rot: number;
  shape: Draw;
  color: string;
  edge: string;
  layers: (x: number, y: number) => Layer[];
  fine?: number;
  round?: boolean;
  /** Leave out the running stitch inside the edge */
  bare?: boolean;
}): Work {
  const [x, y] = o.at;
  const LIFT = 0.13;
  const W = o.w + 1;
  const H = o.h + 1;
  const ppu = 72;
  const [print, c] = canvas(W * ppu, H * ppu);
  c.scale(ppu, ppu);
  c.translate(W / 2, H / 2);
  c.fillStyle = o.color;
  o.shape(c);
  const edge = outline(mask(o.shape, x, y, W, H, 40));
  const inner = edge.map((l) =>
    l.map(([px, py]): Pt => [x + (px - x) * (1 - 0.95 / o.w), y + (py - y) * (1 - 0.95 / o.h)]),
  );
  const spin = (l: Layer): Layer => ({...l, segs: turn(l.segs, o.at, o.rot)});
  const tacks = inner.map((l) => ({segs: running(l, 0.3, 0.17, true), color: o.edge, r: 0.036, high: 0.07, flat: true}));
  const w = work([...o.layers(x, y), ...(o.bare ? [] : tacks)].map(spin), {lift: LIFT, stack: true, detail: [5, 4]});

  // The bound edge comes already made
  const edgeColor = new THREE.Color(o.edge);
  const bound = threads(
    edge.flatMap((l) =>
      turn(across(l, 0.062, 0.34, true, 0.2), o.at, o.rot).map((seg) => ({seg, r: 0.046, high: 0.13, color: edgeColor, lift: 0.06})),
    ),
    {detail: [5, 4]},
  );
  const base = cloth({cx: x, cy: y, w: W, h: H, rot: o.rot, print, lift: LIFT, scale: o.fine ?? 0.7, grid: 6});

  const [blur, b] = canvas((W + 2) * 16, (H + 2) * 16);
  b.filter = 'blur(6px)';
  b.drawImage(print, 16, 16, W * 16, H * 16);
  const shadow = shade({cx: x + 0.1, cy: y - 0.14, w: W + 2, h: H + 2, rot: o.rot, img: blur, lift: 0.02, alpha: 0.75});

  // Turn about the middle of the patch, not the middle of the world
  const pivot = new THREE.Vector3(x, y, 0);
  const held = new THREE.Group();
  held.position.set(-x, -y, 0);
  held.add(base, bound.mesh, w.stitches.mesh);
  w.group.clear();
  w.group.position.copy(pivot);
  w.group.add(held);
  // A line just outside the edge, for pointing at the patch: an ellipse, or squared off towards the corners
  const power = o.round ? 1 : 0.28;
  const bow = (v: number) => Math.sign(v) * Math.abs(v) ** power;
  const rim = Array.from({length: 48}, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    const rx = bow(Math.cos(a)) * (o.w / 2 + 0.4);
    const ry = bow(Math.sin(a)) * (o.h / 2 + 0.4);
    const px = x + rx * Math.cos(o.rot) - ry * Math.sin(o.rot);
    const py = y + rx * Math.sin(o.rot) + ry * Math.cos(o.rot);
    return new THREE.Vector3(px, py, fold(px, py) + LIFT);
  });
  w.patch = {pivot, shadow, tilt: o.rot < 0 ? -1 : 1, w: o.w, h: o.h, round: o.round, rim};
  return w;
}

const satin = (draw: Draw, x: number, y: number, color: string, angle: number, pitch = 0.05): Layer => ({
  // Rows tuck under each other a little, so no cloth shows through
  segs: fill(mask(draw, x, y, 8, 8, 48), {angle, pitch, max: 0.75}).map(([a, b, c, d]): Seg => {
    const k = 0.05 / Math.hypot(c - a, d - b);
    return [a - (c - a) * k, b - (d - b) * k, c + (c - a) * k, d + (d - b) * k];
  }),
  color,
  r: pitch * 0.74,
  high: 0.08,
});
const edged = (draw: Draw, x: number, y: number, color: string, width = 0.12): Layer => ({
  segs: outline(mask(draw, x, y, 8, 8, 48)).flatMap((l) => across(l, 0.05, width)),
  color,
  r: 0.032,
  high: 0.1,
});
const line = (pts: Pt[], x: number, y: number, color: string, width: number): Layer => ({
  segs: across(pts.map(([a, b]): Pt => [x + a, y + b]), 0.052, width, false),
  color,
  r: 0.034,
  high: 0.1,
});

const ellipse = (x: number, y: number, rx: number, ry: number, rot = 0): Draw => (c) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, 7);
  c.fill();
};
const both = (...d: Draw[]): Draw => (c) => d.forEach((f) => f(c));
const poly = (...p: number[]): Draw => (c) => {
  c.beginPath();
  for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath();
  c.lineJoin = 'round';
  c.lineWidth = 0.25;
  c.strokeStyle = c.fillStyle;
  c.stroke();
  c.fill();
};
const square = (w: number, h: number, r: number): Draw => (c) => {
  c.beginPath();
  c.roundRect(-w / 2, -h / 2, w, h, r);
  c.fill();
};
/** A rectangle with bites out of its corners, like a ticket. */
const ticket = (w: number, h: number): Draw => (c) => {
  const k = 0.75;
  c.beginPath();
  c.moveTo(-w / 2 + k, -h / 2);
  c.lineTo(w / 2 - k, -h / 2);
  c.arc(w / 2, -h / 2, k, Math.PI, Math.PI / 2, true);
  c.arc(w / 2, h / 2, k, -Math.PI / 2, Math.PI, true);
  c.arc(-w / 2, h / 2, k, 0, -Math.PI / 2, true);
  c.arc(-w / 2, -h / 2, k, Math.PI / 2, 0, true);
  c.fill();
};
const star = (x: number, y: number, r: number): Draw => (c) => {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    c.lineTo(x + Math.cos(a) * r * (i % 2 ? 0.45 : 1), y + Math.sin(a) * r * (i % 2 ? 0.45 : 1));
  }
  c.closePath();
  c.fill();
};
const spiral = (x: number, y: number, r: number): Pt[] =>
  Array.from({length: 60}, (_, i) => [x + Math.cos(i * 0.3) * r * (1 - i / 70), y + Math.sin(i * 0.3) * r * (1 - i / 70)]);

/* ---------------------------------- motifs --------------------------------- */

/** A flower, for the Bloom filter. One petal is only a maybe. */
function flower(x: number, y: number): Layer[] {
  const out: Layer[] = [
    line(curve([[0, -0.6], [0.25, -1.9], [-0.15, -3.3]]), x, y, C.leaf, 0.24),
    satin(ellipse(1.05, 2.15, 1.0, 0.4, -0.55), x, y, C.leaf, 0.9),
    satin(ellipse(-0.85, 2.6, 0.85, 0.34, 0.6), x, y, '#6ba35a', -0.9),
  ];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
    const p = ellipse(Math.cos(a) * 1.62, Math.sin(a) * 1.62 - 0.65, 1.08, 0.62, a);
    if (i === 1) {
      const dashes = outline(mask(p, x, y, 8, 8, 48)).flatMap((l) => running(l, 0.2, 0.12, true));
      out.push({segs: dashes, color: C.rose, r: 0.038, high: 0.07});
    } else out.push(satin(p, x, y, i % 2 ? C.rose : '#ee7d93', -a + 1.15), edged(p, x, y, '#b8365c', 0.09));
  }
  const eye = ellipse(0, -0.65, 0.72, 0.72);
  out.push(satin(eye, x, y, C.gold, 0.4), edged(eye, x, y, '#a9681a', 0.14));
  return out;
}

/** The watchdog, with a price tag on its collar. */
function dog(x: number, y: number): Layer[] {
  const S = (d: Draw, c: string, a: number) => satin(d, x, y, c, a);
  const earL = poly(-1.35, -1.8, -2.5, -2.5, -2.75, -0.2, -2.0, 0.35);
  const earR = poly(1.35, -1.8, 2.5, -2.5, 2.75, -0.2, 2.0, 0.35);
  const tag = poly(-0.42, 2.5, 0.42, 2.5, 0.42, 3.3, -0.42, 3.3);
  return [
    S(both(ellipse(0, -0.4, 1.95, 1.85), ellipse(0, 0.55, 1.35, 1.15)), '#a85f2a', 0.35),
    S(both(ellipse(0, -1.5, 0.3, 0.85), ellipse(0, -0.5, 0.2, 0.7)), C.cream, 0),
    S(earL, '#5f3018', 1.0),
    edged(earL, x, y, '#3f1d0e', 0.1),
    S(earR, '#5f3018', -1.0),
    edged(earR, x, y, '#3f1d0e', 0.1),
    S(ellipse(0, 0.65, 1.02, 0.82), C.cream, -0.3),
    S(both(ellipse(-0.85, -0.6, 0.27, 0.33), ellipse(0.85, -0.6, 0.27, 0.33)), C.night, 0.1),
    S(ellipse(0, 0.22, 0.46, 0.31), C.night, 0),
    line(curve([[-0.6, -0.95], [-0.3, -1.12], [0, -0.85], [0.3, -1.12], [0.6, -0.95]]), x, y, C.night, 0.1),
    line(curve([[-1.45, -1.75], [0, -2.15], [1.45, -1.75]]), x, y, '#c22f3c', 0.46),
    S(tag, C.cream, 0.5),
    edged(tag, x, y, '#7c1230', 0.1),
  ];
}

/** Plain capitals as pen lines, 1 high: [width, strokes]. Only the letters that are needed. */
const CAPS: Record<string, [number, Pt[][]]> = {
  I: [0, [[[0, 0], [0, 1]]]],
  N: [0.62, [[[0, 0], [0, 1], [0.62, 0], [0.62, 1]]]],
  T: [0.6, [[[0, 1], [0.6, 1]], [[0.3, 1], [0.3, 0]]]],
  E: [0.48, [[[0.48, 1], [0, 1], [0, 0], [0.48, 0]], [[0, 0.52], [0.42, 0.52]]]],
  R: [0.55, [[[0, 0], [0, 1], [0.3, 1], [0.48, 0.94], [0.55, 0.75], [0.48, 0.56], [0.3, 0.5], [0, 0.5]], [[0.28, 0.5], [0.56, 0]]]],
  ' ': [0.12, []],
};
/** A line of capitals `size` high, centred on (x, y), in satin stitch `width` wide. */
function capitals(text: string, x: number, y: number, size: number, width: number): Seg[] {
  const gap = 0.36;
  const wide = [...text].reduce((w, l) => w + CAPS[l][0] + gap, -gap);
  let at = x - (wide * size) / 2;
  return [...text].flatMap((l) => {
    const [w, strokes] = CAPS[l];
    const segs = strokes.flatMap((s) => across(s.map(([a, b]): Pt => [at + a * size, y + (b - 0.5) * size]), 0.036, width, false, 0.15));
    at += (w + gap) * size;
    return segs;
  });
}

/** A silver medal. On it, two blocks that only join up from where you stand, as in the game that won it. */
function medal(x: number, y: number): Layer[] {
  const ribbon = (k: number, color: string, half: number, r: number): Layer => ({
    ...line([[k * 1.75, 3.05], [k * 0.3, 0.9]], x, y, color, half),
    r,
  });
  const disc = ellipse(0, 0.55, 1.7, 1.7);
  const [cx, cy, s] = [0, 0.55, 0.92];
  // The three faces of a cube seen corner on
  const face = (n: number) => {
    const p = (a: number) => [cx + Math.cos(a) * s, cy + Math.sin(a) * s];
    const a = -Math.PI / 2 + (n * 2 * Math.PI) / 3;
    return poly(cx, cy, ...p(a - Math.PI / 3), ...p(a), ...p(a + Math.PI / 3));
  };
  return [
    ribbon(-1, C.cream, 1.15, 0.036),
    ribbon(-1, C.gold, 0.4, 0.036),
    ribbon(1, C.cream, 1.15, 0.036),
    ribbon(1, C.gold, 0.4, 0.036),
    {
      ...satin(disc, x, y, '', 0.78, 0.045),
      // Lit from the upper left
      color: ([a, b, c, d]) => ['#f7f6f4', '#dedde0', '#c3c3c9', '#a9a9b2'][
        Math.min(3, Math.max(0, Math.round(1.4 + ((a + c) / 2 - x) * 0.6 - ((b + d) / 2 - y + 0.55) * 0.6 + 0.3 * Math.sin(a * 91 + b * 57))))
      ],
    },
    edged(disc, x, y, '#8b8b95', 0.2),
    satin(face(0), x, y, '#fdfcf8', 0),
    satin(face(1), x, y, '#6d6e7a', 0.9),
    satin(face(2), x, y, '#94959f', -0.9),
  ];
}

/** Printed letters in satin stitch. `mid` is the point of the drawing that lands on (x, y); k is its scale. */
function lettering(paths: string[], mid: Pt, x: number, y: number, k: number, pitch = 0.034): Seg[] {
  return paths.flatMap((d) => {
    const n = d.match(/[\d.]+/g)!.map(Number);
    const xs = n.filter((_, i) => i % 2 === 0);
    const ys = n.filter((_, i) => i % 2);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const m = mask(
      (c) => {
        c.scale(k, k);
        c.translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
        c.fill(new Path2D(d), 'evenodd');
      },
      x + ((x0 + x1) / 2 - mid[0]) * k,
      y - ((y0 + y1) / 2 - mid[1]) * k,
      (x1 - x0) * k + 0.2,
      (y1 - y0) * k + 0.2,
      110,
    );
    return fill(m, {angle: 0.1, pitch, max: 0.6});
  });
}

/** D. E. Shaw's lettering under its broken line, in satin stitch. */
function shawLogo(x: number, y: number, width: number): Layer[] {
  const [left, top, w, h] = SHAW_BOX;
  const k = width / w;
  const ink = '#2b1c22';
  const letters = lettering(SHAW, [left + w / 2, top + h / 2], x, y, k);
  const rules = SHAW_RULES.flatMap((l) => {
    const pts = l.map(([a, b]): Pt => [x + (a - left - w / 2) * k, y - (b - top - h / 2) * k]);
    return across(pts, 0.04, 0.1, false);
  });
  return [
    {segs: rules, color: ink, r: 0.024, high: 0.06},
    {segs: letters, color: ink, r: 0.026, high: 0.07},
  ];
}

/** Graviton's sphere: silver thread, then rings spreading from two poles. */
function gravitonLogo(x: number, y: number, R: number): Layer[] {
  const unit = (s: Seg): Pt => [((s[0] + s[2]) / 2 - x) / R, ((s[1] + s[3]) / 2 - y) / R];
  const far = ([a, b]: Pt, n: number) => Math.hypot(a - POLES[n][0], b - POLES[n][1]);
  const eye = RINGS[0][0] + RINGS[0][1] / 2;
  const silver = ['#fbf8f0', '#dcdad6', '#aeadb0', '#7c7b84'];
  const ball: Layer = {
    ...satin(ellipse(0, 0, R, R), x, y, '', 0.78, 0.045),
    high: 0.03,
    color: (s) => {
      // Lit from the upper right, with a ragged edge between shades
      const [a, b] = unit(s);
      const dark = (-a * 0.75 - b * 0.55) * 3 + Math.hypot(a, b) ** 4 * 0.9 + 0.1 + 0.35 * Math.sin(a * 91 + b * 57);
      return silver[Math.min(3, Math.max(0, Math.round(dark)))];
    },
  };
  const rings = POLES.map(([px, py], n): Layer => ({
    segs: RINGS.flatMap(([r, w]) => {
      const loop = Array.from({length: 120}, (_, i): Pt => [
        x + (px + Math.cos((i / 120) * Math.PI * 2) * r) * R,
        y + (py + Math.sin((i / 120) * Math.PI * 2) * r) * R,
      ]);
      // Rings stop at the rim, and at the eye of the other pole
      return across(loop, 0.046, w * R * 1.12, true, 0.15).filter((s) => {
        const p = unit(s);
        return Math.hypot(...p) < 0.985 && far(p, 1 - n) > eye;
      });
    }),
    // Darker where the two sets cross
    color: (s) => (n && RINGS.some(([r, w]) => Math.abs(far(unit(s), 0) - r) < w / 2) ? '#0b0d0f' : '#3c4348'),
    r: 0.033,
    high: 0.09,
    up: 0.04 + n * 0.03,
  }));
  return [ball, ...rings, {...edged(ellipse(0, 0, R, R), x, y, '#5b6064', 0.12), up: 0.05}];
}

/** IICPC's circuit figure over its letters. */
function iicpcLogo(x: number, y: number, R: number): Layer[] {
  const k = R / 336;
  const ink = '#1b171c';
  return [
    {
      segs: IICPC_LINES.flatMap((l) => across(l.map(([a, b]): Pt => [x + a * k, y - b * k]), 0.042, 14 * k, false, 0.2)),
      color: ink,
      r: 0.029,
      high: 0.07,
    },
    satin(both(...IICPC_DOTS.map(([a, b]) => ellipse(a * k, b * k, 17 * k, 17 * k))), x, y, ink, 0.5, 0.04),
  ];
}

/** The IIT Gandhinagar seal. The outer ring is the patch's own edge. */
function seal(x: number, y: number, R: number): Layer[] {
  const k = R / 766;
  const blue = '#1287c4';
  const red = '#d3202b';
  const ring = Array.from({length: 180}, (_, i): Pt => {
    const a = (i / 180) * Math.PI * 2 + Math.PI / 2;
    return [x + Math.cos(a) * 597 * k, y + Math.sin(a) * 597 * k];
  });
  const petals = Array.from({length: 6}, (_, n) => (n * Math.PI) / 3).flatMap((a) => {
    const put = ([px, py]: readonly number[]): Pt => [x + (px * Math.cos(a) - py * Math.sin(a)) * k, y - (px * Math.sin(a) + py * Math.cos(a)) * k];
    return PETAL.flatMap((arc) =>
      across(
        curve(arc.map(put)),
        0.05,
        (_, i, all) => {
          const f = (i / Math.max(1, all - 1)) * (arc.length - 1);
          const j = Math.min(arc.length - 2, Math.floor(f));
          return (arc[j][2] + (arc[j + 1][2] - arc[j][2]) * (f - j)) * k * 1.12;
        },
        false,
      ),
    );
  });
  const dots = Array.from({length: 6}, (_, n) => {
    const a = (n * Math.PI) / 3;
    const [px, py] = PETAL_DOT;
    return satin(ellipse(0, 0, 28 * k, 28 * k), x + (px * Math.cos(a) - py * Math.sin(a)) * k, y - (px * Math.sin(a) + py * Math.cos(a)) * k, red, a);
  });
  return [
    {segs: across(ring, 0.05, 22 * k, true, 0.2), color: blue, r: 0.034, high: 0.09},
    {segs: petals, color: blue, r: 0.036, high: 0.1},
    {segs: [...satin(ellipse(0, 0, 41 * k, 41 * k), x, y, red, 0.4).segs, ...dots.flatMap((d) => d.segs)], color: red, r: 0.037, high: 0.08, up: 0.03},
    {segs: lettering(SEAL, [201.7, 201.5], x, y, 3.99 * k, 0.024), color: '#1d1a20', r: 0.017, high: 0.04, flat: true},
    ...STARS.map(([a, b]): Layer => ({...satin(star(0, 0, 27 * k), x + a * k, y - b * k, blue, 0.3, 0.036), flat: true})),
  ];
}

/* ---------------------------------- prints --------------------------------- */

type Paint = (c: CanvasRenderingContext2D, w: number, h: number) => void;

/** Cloth cut to one of the bag's shapes. `zips` are where zip tape is let in, `holes` what will cover it. */
function panel(b: Box, base: string, paint: Paint, zips: Pt[][] = [], holes: Box[] = []) {
  const w = b.w * 2;
  const h = b.h * 2;
  const ppu = Math.min(64, 2048 / w);
  const [el, c] = canvas(w * ppu, h * ppu);
  c.scale(ppu, ppu);
  const trail = (line: Pt[], closed: boolean) => {
    c.beginPath();
    for (const [x, y] of line) c.lineTo(x - b.x + b.w, b.y + b.h - y);
    if (closed) c.closePath();
  };
  const tint = (widths: [number, string][]) => {
    for (const [width, style] of widths) {
      c.lineWidth = width;
      c.strokeStyle = style;
      c.stroke();
    }
  };
  c.save();
  trail(rim(b), true);
  c.clip();
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  paint(c, w, h);
  // Seams sit lower than the cloth around them
  c.lineJoin = 'round';
  const sunk: [number, string][] = [0.35, 0.7, 1.1, 1.6].map((k) => [k, 'rgba(4,4,6,.2)']);
  trail(rim(b), true);
  tint(sunk);
  for (const o of holes) {
    trail(rim(o), true);
    tint(sunk);
  }
  for (const z of zips) {
    trail(z, false);
    tint([[1.5, 'rgba(4,4,6,.3)'], [1.1, '#0d0e10']]);
  }
  c.restore();
  c.globalCompositeOperation = 'destination-out';
  for (const o of holes) {
    trail(rim(o, 0.2), true);
    c.fill();
  }
  return cloth({cx: b.x, cy: b.y, w, h, print: el, cut: true});
}

/** Bright panels down both sides of the lid, narrowing to a line over the top. */
const flash: Paint = (c) => {
  const inner = arch(LID, -0.9, -5.2);
  const outer = walk(inner, 0.4).map(({p: [x, y], d}): Pt => {
    const k = 0.35 + 2.9 * Math.min(1, Math.max(0, (13 - y) / 15)) ** 1.3;
    return [x - d[1] * k, y + d[0] * k];
  });
  c.beginPath();
  for (const [x, y] of [...inner, ...outer.reverse()]) c.lineTo(x - BODY.x + BODY.w, BODY.y + BODY.h - y);
  c.closePath();
  c.fillStyle = ACCENT;
  c.fill();
};

/** A band of webbing down the front of the pocket. */
const BAND = [-6, -1.8];
const band: Paint = (c, w, h) => {
  const x = BAND[0] + w / 2;
  const wide = BAND[1] - BAND[0];
  c.fillStyle = 'rgba(0,0,0,.35)';
  c.fillRect(x - 0.15, 0, wide + 0.3, h);
  c.fillStyle = '#17181b';
  c.fillRect(x, 0, wide, h);
  c.fillStyle = '#2d2f35';
  for (let y = 0; y < h; y += 0.3) c.fillRect(x + 0.12, y, wide - 0.24, 0.14);
};

/* ---------------------------------- quilt ---------------------------------- */

export type SpotId = 'shaw' | 'graviton' | 'iicpc' | 'inter' | 'deans' | 'iitgn' | 'bloom' | 'watchdog';
export type WorkId = SpotId | 'name' | 'hello' | 'hem';

export const SPOT: Record<SpotId, Pt> = {
  shaw: [-9.4, -12.4],
  graviton: [9.2, -12.8],
  iicpc: [14.3, -27.9],
  inter: [5.7, -29.1],
  deans: [-2.9, -26.7],
  iitgn: [-12.6, -28.4],
  bloom: [-13.2, -46.4],
  watchdog: [-3.4, -46.4],
};

/** Sews everything, a piece at a time. `begun` is called once there is some of each material in the scene. */
export async function makeQuilt(scene: THREE.Scene, begun: () => void) {
  scene.add(
    panel(BODY, '#25272c', flash, [ZIPS.lid, ZIPS.pocket], [LID, POCKET]),
    panel(LID, '#292b30', () => {}),
    panel(POCKET, '#2b2d33', band),
  );
  await breathe();
  const bag = makeBag(scene);
  await breathe();

  // Bound edges on the raised parts, and tonal stitching inside them
  const tonal = new THREE.Color('#43474f');
  const trim = threads(
    [
      ...[LID, POCKET].flatMap((b) => across(rim(b, 0.1), 0.15, 0.4, true, 0)).map((seg) => ({seg, r: 0.07, high: 0.12})),
      ...[...[LID, POCKET].map((b) => rim(b, 1.5)), ...BAND.map((x, i): Pt[] => [[x + (i ? -0.3 : 0.3), -19], [x + (i ? -0.3 : 0.3), -54]])]
        .flatMap((l) => running(l, 0.42, 0.2))
        // Nothing lumpy under the patches that lie on the webbing
        .filter(([x, y]) => !([[SPOT.deans, 2.8], [SPOT.watchdog, 4]] as const).some(([[a, b], h]) => Math.abs(x - a) < 3.6 && Math.abs(y - b) < h))
        .map((seg) => ({seg, r: 0.045, high: 0.08})),
    ].map((s) => ({...s, color: tonal, lift: 0})),
    {detail: [5, 4]},
  );
  // Zip teeth, reaching across from alternate sides
  const steel = new THREE.Color('#565b64');
  const teeth = threads(
    Object.values(ZIPS).flatMap((z) =>
      walk(z, 0.2).map(({p: [x, y], d}, i) => {
        const a = i % 2 ? -0.3 : -0.08;
        const b = i % 2 ? 0.08 : 0.3;
        return {seg: [x - d[1] * a, y + d[0] * a, x - d[1] * b, y + d[0] * b] as Seg, r: 0.08, high: 0.1, color: steel, lift: 0.02};
      }),
    ),
    {metal: 0.9, detail: [3, 4]},
  );
  scene.add(trim.mesh, teeth.mesh);
  begun();
  await breathe();

  const zari: Spin = {metal: 0.55, detail: [8, 6]};
  const cotton: Spin = {metal: 0.2, soft: 0.03, pen: true, detail: [8, 6]};
  const label = (id: 'shaw' | 'graviton', w: number, h: number, rot: number, color: string, edge: string, layers: (x: number, y: number) => Layer[]) =>
    patch({
      at: SPOT[id], w, h, rot, shape: square(w, h, 0.25), color, edge, fine: 0.55, layers,
    });
  const tile = (id: SpotId, rot: number, color: string, edge: string, layers: (x: number, y: number) => Layer[]) =>
    patch({at: SPOT[id], w: 8.6, h: 8.6, rot, shape: square(8.6, 8.6, 0.7), color, edge, layers});

  const piece = async (sew: () => Work) => {
    const w = sew();
    await breathe();
    return w;
  };
  const works: Record<WorkId, Work> = {
    name: await piece(() => work(sewName(), cotton)),
    shaw: await piece(() => label('shaw', 14, 4.6, 0.045, C.cream, '#7c1230', (x, y) => shawLogo(x, y, 11.8))),
    graviton: await piece(() => label('graviton', 13.4, 5.8, -0.05, C.marigold, '#2b7f93', (x, y) => [
      ...gravitonLogo(x - 4.15, y, 1.75),
      {segs: lettering(GRAVITON, [366, 98], x + 1.85, y, 0.0196, 0.03), color: '#1a1d22', r: 0.023, high: 0.06, flat: true},
    ])),
    iicpc: await piece(() => patch({
      at: SPOT.iicpc, w: 7.8, h: 7.8, rot: 0.06, round: true, shape: ellipse(0, 0, 3.9, 3.9), color: '#f7eedb', edge: '#c22c46',
      layers: (x, y) => [
        ...iicpcLogo(x, y + 0.65, 3.1),
        {segs: cursive('Regionalist', {x: x + 0.05, y: y - 2.45, width: 3.5}), color: '#b3243c', r: 0.024, high: 0.06, flat: true},
      ],
    })),
    inter: await piece(() => patch({
      at: SPOT.inter, w: 7.8, h: 7.8, rot: -0.07, round: true, shape: ellipse(0, 0, 3.9, 3.9), color: C.maroon, edge: '#c9c8cc',
      layers: (x, y) => [
        ...medal(x, y + 0.2),
        {segs: capitals('INTER IIT', x, y - 2.55, 0.52, 0.12), color: C.cream, r: 0.026, high: 0.07, flat: true},
      ],
    })),
    deans: await piece(() => patch({
      at: SPOT.deans, w: 8, h: 6.4, rot: 0.06, shape: ticket(8, 6.4), color: C.cream, edge: '#2f6b46',
      layers: (x, y) => [
        {segs: cursive('Dean’s List', {x, y: y + 0.65, width: 5.6}), color: '#2f6b46', r: 0.028, high: 0.07},
        {segs: cursive('9.34', {x, y: y - 1.75, width: 2.9}), color: '#a3203c', r: 0.03, high: 0.08},
        // A sprig on each side of the number
        ...[-1, 1].flatMap((k): Layer[] => [
          line(curve([[k * 1.95, -2.05], [k * 2.45, -1.4], [k * 2.5, -0.6]]), x, y, '#2f6b46', 0.07),
          ...[0, 1, 2].flatMap((i) => [
            satin(ellipse(k * (2.5 + i * 0.1), 1.75 - i * 0.5, 0.3, 0.12, k * -0.5), x, y, '#5f9a58', k * 0.9),
            satin(ellipse(k * (1.95 + i * 0.12), 1.45 - i * 0.45, 0.26, 0.11, k * 1), x, y, '#5f9a58', k * -0.9),
          ]),
        ].map((l) => ({...l, flat: true}))),
      ],
    })),
    iitgn: await piece(() => patch({
      at: SPOT.iitgn, w: 9.4, h: 9.4, rot: 0.02, round: true, shape: ellipse(0, 0, 4.7, 4.7), color: '#fbf5e6', edge: '#1287c4', bare: true, fine: 0.5,
      layers: (x, y) => seal(x, y, 4.7),
    })),
    bloom: await piece(() => tile('bloom', -0.05, '#1e4a45', C.gold, flower)),
    watchdog: await piece(() => tile('watchdog', 0.05, '#d8a13a', '#7c1230', dog)),
    hello: await piece(() => work(sewHello(), cotton)),
    hem: work(
      [
        {
          segs: [...running([[17, -52.2], [-17, -52.2]], 0.5, 0.26), ...across(spiral(-17, -52.2, 0.42), 0.07, 0.2, false)],
          color: C.gold,
          r: 0.08,
          high: 0.16,
        },
      ],
      zari,
    ),
  };

  /** Where the thread runs between pieces. */
  const via = (a: WorkId, b: WorkId, ...mid: Pt[]) => {
    const end: Pt = b === 'hello' ? ENDS.say : b in SPOT ? SPOT[b as SpotId] : works[b].first;
    const start: Pt = a === 'name' || a === 'hello' ? ENDS[a] : works[a].last;
    // The thread dives under a patch rather than running across it
    const clear = ([x0, y0, x1, y1]: Seg) =>
      [works[a].patch, works[b].patch].every(
        (p) => {
          if (!p) return true;
          const dx = Math.abs((x0 + x1) / 2 - p.pivot.x);
          const dy = Math.abs((y0 + y1) / 2 - p.pivot.y);
          return p.round ? Math.hypot(dx, dy) > p.w / 2 + 0.3 : dx > p.w / 2 + 0.1 || dy > p.h / 2 + 0.1;
        },
      );
    return work([{segs: running(curve([start, ...mid, end]), 0.52, 0.28).filter(clear), color: C.gold, r: 0.075, high: 0.15}], zari);
  };
  const paths = {
    shaw: via('name', 'shaw', [13.7, -3.6], [12.6, -5.9], [9.6, -6.45], [4, -6.4], [-3, -6.4], [-11, -6.8], [-18, -8], [-18.4, -11]),
    graviton: via('shaw', 'graviton', [-1.4, -14.6], [0.4, -15.4], [0.7, -11.6]),
    iicpc: via('graviton', 'iicpc', [16.9, -14.4], [17, -17], [17, -20], [16, -23]),
    inter: via('iicpc', 'inter', [14, -33.6], [11.4, -34.2], [9.4, -32.6]),
    deans: via('inter', 'deans', [4.6, -33.9], [1.8, -33.6], [-0.6, -31]),
    iitgn: via('deans', 'iitgn', [-3.4, -31.4], [-5, -33.2], [-7.8, -32.2]),
    bloom: via('iitgn', 'bloom', [-7.6, -34], [-6, -37.2], [-7.2, -40.4], [-9.6, -41.8]),
    watchdog: via('bloom', 'watchdog', [-10, -51.2], [-8.2, -51], [-8.3, -47.6]),
    hello: via('watchdog', 'hello', [1.6, -43.4], [3, -42.5], [4.7, -42.6]),
    hem: via('hello', 'hem', [17.5, -50], [18, -51.2]),
  };

  for (const w of [...Object.values(works), ...Object.values(paths)]) {
    if (w.patch) scene.add(w.patch.shadow);
    scene.add(w.group);
  }
  return {works, paths, swing: bag.swing};
}
