// Turns a drawn shape into embroidery stitches. No three.js in here, so it can be tested.

export type Pt = [number, number];
/** One stitch: where the thread leaves the cloth and where it goes back in. */
export type Seg = [number, number, number, number];

/** Coverage of a shape, 0 to 1 per pixel. (x0, y0) is the world position of its top left. */
export interface Mask {
  a: Float32Array;
  w: number;
  h: number;
  ppu: number;
  x0: number;
  y0: number;
}

export function cover(m: Mask, x: number, y: number): number {
  const px = (x - m.x0) * m.ppu - 0.5;
  const py = (m.y0 - y) * m.ppu - 0.5;
  const i = Math.floor(px);
  const j = Math.floor(py);
  if (i < 0 || j < 0 || i >= m.w - 1 || j >= m.h - 1) return 0;
  const fx = px - i;
  const fy = py - j;
  const k = j * m.w + i;
  return (
    (m.a[k] * (1 - fx) + m.a[k + 1] * fx) * (1 - fy) +
    (m.a[k + m.w] * (1 - fx) + m.a[k + m.w + 1] * fx) * fy
  );
}

/** A shape with others cut out of it, for when they are sewn on top. */
export function without(m: Mask, others: Mask[]): Mask {
  const a = m.a.slice();
  for (let j = 0, k = 0; j < m.h; j++)
    for (let i = 0; i < m.w; i++, k++) {
      if (!a[k]) continue;
      for (const o of others) a[k] = Math.min(a[k], 1 - cover(o, m.x0 + (i + 0.5) / m.ppu, m.y0 - (j + 0.5) / m.ppu));
    }
  return {...m, a};
}

/** Small repeatable wobble, so hand-sewn rows are never perfectly even. */
const wob = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s) - 0.5;
};

/** Fills a shape with parallel rows, breaking long rows in a brick pattern. */
export function fill(m: Mask, o: {angle: number; pitch: number; max: number}): Seg[] {
  const {a, w, h} = m;
  const out: Seg[] = [];
  const dx = Math.cos(o.angle);
  const dy = Math.sin(o.angle);
  const cx = m.x0 + m.w / m.ppu / 2;
  const cy = m.y0 - m.h / m.ppu / 2;
  const R = Math.hypot(m.w, m.h) / m.ppu / 2;
  const step = 0.7 / m.ppu;
  let row = 0;
  for (let v = R; v > -R; v -= o.pitch, row++) {
    const at = (u: number): Pt => [cx + dx * u - dy * v, cy + dy * u + dx * v];
    let start: number | null = null;
    for (let u = -R; u <= R; u += step) {
      // cover(m, ...at(u)) > 0.5, written out: this runs millions of times
      const px = (cx + dx * u - dy * v - m.x0) * m.ppu - 0.5;
      const py = (m.y0 - (cy + dy * u + dx * v)) * m.ppu - 0.5;
      let inside = false;
      if (px >= 0 && py >= 0 && px < w - 1 && py < h - 1) {
        const i = px | 0;
        const j = py | 0;
        const fx = px - i;
        const fy = py - j;
        const k = j * w + i;
        inside = (a[k] * (1 - fx) + a[k + 1] * fx) * (1 - fy) + (a[k + w] * (1 - fx) + a[k + w + 1] * fx) * fy > 0.5;
      }
      if (inside && start === null) start = u;
      if (!inside && start !== null) {
        const len = u - start;
        if (len > o.pitch * 0.8) {
          const cuts = [start];
          if (len > o.max * 1.35) {
            const shift = [0.15, 0.55, 0.35, 0.8][row % 4] * o.max;
            for (let c = Math.ceil((start - shift) / o.max) * o.max + shift; c < u; c += o.max) {
              const j = c + wob(row * 7 + c) * o.max * 0.2;
              if (j - cuts[cuts.length - 1] > o.max * 0.3 && u - j > o.max * 0.3) cuts.push(j);
            }
          }
          cuts.push(u);
          for (let i = 1; i < cuts.length; i++) out.push([...at(cuts[i - 1]), ...at(cuts[i])]);
        }
        start = null;
      }
    }
  }
  return out;
}

/** Traces the outline of a shape as closed loops. */
export function outline(m: Mask): Pt[][] {
  const next = new Map<number, {to: number; p: Pt}>();
  const A = (i: number, j: number) => m.a[j * m.w + i];
  const world = (i: number, j: number): Pt => [m.x0 + (i + 0.5) / m.ppu, m.y0 - (j + 0.5) / m.ppu];
  // Edge ids: each cell corner owns the edge to its right (even) and below (odd)
  const id = (i: number, j: number, down: number) => (j * m.w + i) * 2 + down;
  const cut = (i: number, j: number, down: number): Pt => {
    const a = A(i, j);
    const b = down ? A(i, j + 1) : A(i + 1, j);
    const t = (0.5 - a) / (b - a);
    return down ? world(i, j + t) : world(i + t, j);
  };
  for (let j = 0; j < m.h - 1; j++)
    for (let i = 0; i < m.w - 1; i++) {
      const at = j * m.w + i;
      const first = m.a[at] > 0.5;
      // Nearly every cell lies wholly inside or outside
      if (m.a[at + 1] > 0.5 === first && m.a[at + m.w] > 0.5 === first && m.a[at + m.w + 1] > 0.5 === first) continue;
      const c = [first, m.a[at + 1] > 0.5, m.a[at + m.w + 1] > 0.5, m.a[at + m.w] > 0.5];
      const e: [number, number, number][] = [[i, j, 0], [i + 1, j, 1], [i, j + 1, 0], [i, j, 1]];
      // Walk round the cell: enter where we go from outside to inside
      const ins: number[] = [];
      const outs: number[] = [];
      for (let k = 0; k < 4; k++) {
        if (!c[k] && c[(k + 1) % 4]) ins.push(k);
        if (c[k] && !c[(k + 1) % 4]) outs.push(k);
      }
      ins.forEach((k, q) => {
        const f = e[k];
        const t = e[outs[q]];
        next.set(id(...f), {to: id(...t), p: cut(...f)});
      });
    }
  const loops: Pt[][] = [];
  while (next.size) {
    const first = next.keys().next().value as number;
    const loop: Pt[] = [];
    let k = first;
    while (next.has(k)) {
      const n = next.get(k)!;
      next.delete(k);
      loop.push(n.p);
      k = n.to;
    }
    if (loop.length > 8) loops.push(loop);
  }
  return loops;
}

/** Evenly spaced points along a line, with the direction of travel at each. */
export function walk(line: Pt[], gap: number, closed = false): {p: Pt; d: Pt}[] {
  const pts = closed ? [...line, line[0]] : line;
  const acc = [0];
  for (let i = 1; i < pts.length; i++)
    acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = acc[acc.length - 1];
  const n = Math.max(2, Math.round(total / gap));
  let k = 1;
  const at = (s: number): Pt => {
    while (k > 1 && acc[k - 1] > s) k--;
    while (k < acc.length - 1 && acc[k] < s) k++;
    const t = (s - acc[k - 1]) / (acc[k] - acc[k - 1] || 1);
    return [pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t];
  };
  const out: {p: Pt; d: Pt}[] = [];
  for (let i = 0; i < (closed ? n : n + 1); i++) {
    const s = (i / n) * total;
    const e = gap * 1.6;
    const wrap = (v: number) => (closed ? (v + total) % total : Math.min(total, Math.max(0, v)));
    const a = at(wrap(s - e));
    const b = at(wrap(s + e));
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    out.push({p: at(s), d: [(b[0] - a[0]) / l, (b[1] - a[1]) / l]});
  }
  return out;
}

/** Short stitches laid across a line: the raised edge on satin lettering and patches. */
export const across = (
  line: Pt[],
  gap: number,
  width: number | ((d: Pt, i: number, n: number) => number),
  closed = true,
  lean = 0.35,
): Seg[] =>
  walk(line, gap, closed).map(({p, d}, i, all) => {
    const w = ((typeof width === 'number' ? width : width(d, i, all.length)) / 2) * (1 + wob(i) * 0.14);
    const nx = -d[1] * w + d[0] * w * lean;
    const ny = d[0] * w + d[1] * w * lean;
    return [p[0] - nx, p[1] - ny, p[0] + nx, p[1] + ny];
  });

/** A running stitch: over, under, over, under. */
export function running(line: Pt[], len: number, gap: number, closed = false): Seg[] {
  const pts = walk(line, (len + gap) / 8, closed);
  const on = Math.round((8 * len) / (len + gap));
  const out: Seg[] = [];
  for (let i = 0; i + on < pts.length; i += 8) out.push([...pts[i].p, ...pts[i + on].p]);
  return out;
}

/** A soft curve through a few points. */
export function curve(p: Pt[], per = 24): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [p[i - 1] ?? p[i], p[i], p[i + 1], p[i + 2] ?? p[i + 1]];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const f = (n: 0 | 1) =>
        0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3);
      out.push([f(0), f(1)]);
    }
  }
  out.push(p[p.length - 1]);
  return out;
}

/** Smooth interpolation that never overshoots, so a held camera really holds. */
export function pchip(xs: number[], ys: number[]): (x: number) => number {
  const n = xs.length;
  const h = xs.slice(1).map((x, i) => x - xs[i]);
  const s = h.map((v, i) => (ys[i + 1] - ys[i]) / v);
  const m = ys.map((_, i) =>
    i === 0 || i === n - 1 || s[i - 1] * s[i] <= 0
      ? 0
      : (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / s[i - 1] + (h[i] + 2 * h[i - 1]) / s[i]),
  );
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i];
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}
