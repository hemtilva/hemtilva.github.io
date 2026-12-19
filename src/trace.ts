// Finds the path a pen took through handwriting, so a needle can follow it.
// Thins the ink to a one pixel line, then joins the pieces that carry straight on.
import type {Mask, Pt} from './stitch';

const RING = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

/** Zhang-Suen thinning. */
function thin(m: Mask): Uint8Array {
  const {w, h} = m;
  const b = new Uint8Array(w * h);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) b[j * w + i] = m.a[j * w + i] > 0.5 ? 1 : 0;
  const off = RING.map(([x, y]) => y * w + x);
  let live: number[] = [];
  b.forEach((v, k) => v && live.push(k));
  for (let changed = true; changed; ) {
    changed = false;
    for (const pass of [0, 1]) {
      const gone: number[] = [];
      for (const k of live) {
        let n = 0;
        let t = 0;
        for (let q = 0; q < 8; q++) {
          const v = b[k + off[q]];
          n += v;
          if (!v && b[k + off[(q + 1) & 7]]) t++;
        }
        if (n < 2 || n > 6 || t !== 1) continue;
        const N = b[k + off[0]];
        const E = b[k + off[2]];
        const S = b[k + off[4]];
        const W = b[k + off[6]];
        if (pass ? N * E * W || N * S * W : N * E * S || E * S * W) continue;
        gone.push(k);
      }
      for (const k of gone) b[k] = 0;
      if (gone.length) {
        changed = true;
        live = live.filter((k) => b[k]);
      }
    }
  }
  // Diagonals can be left two pixels thick: drop any pixel its neighbours do not need
  for (const k of live) {
    const p = off.map((o) => b[k + o]);
    let links = 0;
    for (const q of [0, 2, 4, 6]) if (!p[q] && (p[q + 1] || p[(q + 2) & 7])) links++;
    if (links === 1 && p.reduce((x, v) => x + v, 0) > 1) b[k] = 0;
  }
  return b;
}

/** Middles of blobs too small to leave a line, such as full stops. Clears what is left of them. */
function dots(m: Mask, b: Uint8Array): number[] {
  const seen = new Uint8Array(m.w * m.h);
  const out: number[] = [];
  for (let s = 0; s < seen.length; s++) {
    if (seen[s] || m.a[s] <= 0.5) continue;
    const blob = [s];
    seen[s] = 1;
    let kept = 0;
    let x = 0;
    let y = 0;
    for (const k of blob) {
      kept += b[k];
      x += k % m.w;
      y += Math.floor(k / m.w);
      for (const q of [k - 1, k + 1, k - m.w, k + m.w]) if (!seen[q] && m.a[q] > 0.5) (seen[q] = 1), blob.push(q);
    }
    if (kept > 4 || blob.length < 4) continue;
    for (const k of blob) b[k] = 0;
    out.push(Math.round(y / blob.length) * m.w + Math.round(x / blob.length));
  }
  return out;
}

interface Edge {
  px: number[];
  a: number;
  b: number;
}

/** Pen strokes through a drawn word, left to right, in world coordinates. */
export function trace(m: Mask, pen: number): Pt[][] {
  const b = thin(m);
  const stops = dots(m, b);
  const {w} = m;
  const off = RING.map(([x, y]) => y * w + x);
  const near = (k: number) => off.map((o) => k + o).filter((q) => b[q]);
  const ink: number[] = [];
  b.forEach((v, k) => v && ink.push(k));

  // Nodes are ends and crossings; touching crossing pixels count as one
  const node = new Map<number, number>();
  const hubs: number[][] = [];
  for (const k of ink) {
    if (near(k).length === 2 || node.has(k)) continue;
    const id = hubs.length;
    const group = [k];
    node.set(k, id);
    for (const g of group) for (const q of near(g)) if (!node.has(q) && near(q).length > 2 && near(g).length > 2) (node.set(q, id), group.push(q));
    hubs.push(group);
  }
  let edges: Edge[] = [];
  const used = new Set<number>();
  const follow = (start: number, from: number) => {
    const px = [from, start];
    used.add(start);
    for (let k = start; ; ) {
      const end = near(k).find((q) => node.has(q) && q !== px[px.length - 2]);
      if (end !== undefined && (px.length > 2 || node.get(end) !== node.get(from))) return [...px, end];
      const q = near(k).find((v) => !used.has(v) && !node.has(v));
      if (q === undefined) return px;
      used.add(q);
      px.push((k = q));
    }
  };
  for (const [id, g] of hubs.entries())
    for (const k of g)
      for (const q of near(k)) {
        if (node.has(q) || used.has(q)) continue;
        const px = follow(q, k);
        edges.push({px, a: id, b: node.get(px[px.length - 1]) ?? id});
      }
  // Loops with no crossing, like a lone o
  for (const k of ink)
    if (!node.has(k) && !used.has(k)) {
      const px = follow(k, k);
      hubs.push([k]);
      edges.push({px: [...px, k], a: hubs.length - 1, b: hubs.length - 1});
    }

  // A crossing of two wide strokes thins to two forks joined by a stub: merge them
  const root = hubs.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  const px = pen * m.ppu;
  const degree = (id: number) => edges.reduce((s, e) => s + +(find(e.a) === id) + +(find(e.b) === id), 0);
  edges = edges.filter((e) => {
    if (e.px.length > px * 1.05 || e.a === e.b) return true;
    const da = degree(find(e.a));
    const db = degree(find(e.b));
    if (da > 2 && db > 2) return (root[find(e.a)] = find(e.b)), false;
    return !(Math.max(da, db) > 2 && e.px.length < px * 0.7);
  });
  const P = (k: number): Pt => [m.x0 + ((k % w) + 0.5) / m.ppu, m.y0 - (Math.floor(k / w) + 0.5) / m.ppu];

  // Strokes that meet at a merged crossing must all reach its middle
  const middle = new Map<number, Pt>();
  const members = new Map<number, Pt[]>();
  hubs.forEach((g, i) => members.set(find(i), [...(members.get(find(i)) ?? []), ...g.map(P)]));
  hubs.forEach((_, i) => {
    if (find(i) === i) return;
    const all = members.get(find(i))!;
    middle.set(find(i), [all.reduce((s, p) => s + p[0], 0) / all.length, all.reduce((s, p) => s + p[1], 0) / all.length]);
  });

  // At each crossing, pair up the arms that continue each other best
  type End = {e: number; end: 0 | 1};
  const arms = new Map<number, End[]>();
  edges.forEach((e, i) => {
    for (const end of [0, 1] as const) {
      const h = find(end ? e.b : e.a);
      arms.set(h, [...(arms.get(h) ?? []), {e: i, end}]);
    }
  });
  const dir = ({e, end}: End): Pt => {
    const q = edges[e].px;
    const n = Math.min(q.length - 1, Math.round(px * 1.6));
    const a = P(end ? q[q.length - 1] : q[0]);
    const c = P(end ? q[q.length - 1 - n] : q[n]);
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    return [(c[0] - a[0]) / l, (c[1] - a[1]) / l];
  };
  const mate = new Map<string, End>();
  for (const list of arms.values()) {
    const pairs: [number, End, End][] = [];
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const [p, q] = [dir(list[i]), dir(list[j])];
        pairs.push([p[0] * q[0] + p[1] * q[1], list[i], list[j]]);
      }
    pairs.sort((x, y) => x[0] - y[0]);
    for (const [dot, p, q] of pairs) {
      if (dot > -0.45 && list.length > 2) break;
      if (mate.has(`${p.e}.${p.end}`) || mate.has(`${q.e}.${q.end}`)) continue;
      mate.set(`${p.e}.${p.end}`, q);
      mate.set(`${q.e}.${q.end}`, p);
    }
  }

  /** Points between two places, as close together as pixels are. */
  const join = (a?: Pt, b?: Pt): Pt[] => {
    if (!a || !b) return [];
    const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * m.ppu);
    return Array.from({length: n}, (_, i) => [a[0] + ((b[0] - a[0]) * (i + 0.5)) / n, a[1] + ((b[1] - a[1]) * (i + 0.5)) / n]);
  };
  const done = new Set<number>();
  const strokes: Pt[][] = [];
  const run = (s: End) => {
    const line: Pt[] = [];
    for (let c: End | undefined = s; c && !done.has(c.e); ) {
      done.add(c.e);
      const q = edges[c.e].px;
      const e = edges[c.e];
      const ends = [middle.get(find(e.a)), middle.get(find(e.b))];
      if (c.end) ends.reverse();
      const pts = (c.end ? [...q].reverse() : q).map(P);
      line.push(...join(ends[0], pts[0]), ...pts, ...join(pts[pts.length - 1], ends[1]));
      c = mate.get(`${c.e}.${1 - c.end}`);
    }
    strokes.push(line);
  };
  const free: End[] = [];
  edges.forEach((_, e) => ([0, 1] as const).forEach((end) => mate.has(`${e}.${end}`) || free.push({e, end})));
  const x = (s: End) => P(s.end ? edges[s.e].px.at(-1)! : edges[s.e].px[0])[0];
  free.sort((p, q) => x(p) - x(q));
  for (const s of free) if (!done.has(s.e)) run(s);
  edges.forEach((_, e) => done.has(e) || run({e, end: 0}));
  // Dots have no line to follow, so give the needle a tiny one
  for (const k of stops) {
    const [x0, y0] = P(k);
    strokes.push([-2, -1, 0, 1, 2].map((t) => [x0 + t * pen * 0.12, y0 + t * pen * 0.12]));
  }
  return strokes
    .filter((l) => l.length > 2)
    .map((l) => soften(l, Math.max(2, Math.round(px * 0.8))))
    .sort((p, q) => Math.min(...p.map((v) => v[0])) - Math.min(...q.map((v) => v[0])));
}

/** Rounds off pixel steps, keeping the ends where they are. */
function soften(l: Pt[], r: number): Pt[] {
  for (let pass = 0; pass < 2; pass++)
    l = l.map((_, i) => {
      const k = Math.min(r, i, l.length - 1 - i);
      let sx = 0;
      let sy = 0;
      for (let j = i - k; j <= i + k; j++) (sx += l[j][0]), (sy += l[j][1]);
      return [sx / (2 * k + 1), sy / (2 * k + 1)] as Pt;
    });
  return l;
}
