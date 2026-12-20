import test from 'node:test';
import assert from 'node:assert/strict';
import {across, cover, fill, outline, pchip, running, without, type Mask} from './stitch.ts';
import {trace} from './trace.ts';
import {STOPS} from './content.ts';

/** A ring, 4 units across with a 2 unit hole. */
const ring = (): Mask => {
  const ppu = 20;
  const w = 100;
  const a = new Float32Array(w * w);
  for (let j = 0; j < w; j++)
    for (let i = 0; i < w; i++) {
      const r = Math.hypot((i + 0.5) / ppu - 2.5, (j + 0.5) / ppu - 2.5);
      a[j * w + i] = Math.min(1, Math.max(0, (Math.min(2 - r, r - 1)) * ppu + 0.5));
    }
  return {a, w, h: w, ppu, x0: -2.5, y0: 2.5};
};

test('fill covers the ring and never crosses the hole', () => {
  const segs = fill(ring(), {angle: 0.4, pitch: 0.1, max: 0.8});
  assert.ok(segs.length > 40);
  for (const [a, b, c, d] of segs) {
    assert.ok(Math.hypot(c - a, d - b) < 0.8 * 1.9);
    for (const t of [0.1, 0.5, 0.9]) assert.ok(cover(ring(), a + (c - a) * t, b + (d - b) * t) > 0.3);
  }
  const area = segs.reduce((s, [a, b, c, d]) => s + Math.hypot(c - a, d - b) * 0.1, 0);
  assert.ok(Math.abs(area - Math.PI * 3) < 0.4, `area ${area}`);
});

test('a shape gives way to whatever is sewn over it', () => {
  const m = ring();
  const top = {...ring(), x0: ring().x0 + 1.5};
  const left = without(m, [top]);
  const rows = fill(left, {angle: 0.4, pitch: 0.06, max: 1});
  assert.ok(rows.length > 50);
  for (const [a, b, c, d] of rows) assert.ok(cover(top, (a + c) / 2, (b + d) / 2) < 0.6 && cover(m, (a + c) / 2, (b + d) / 2) > 0.4);
  assert.deepEqual(without(m, []).a, m.a);
});

test('outline finds both edges of the ring as closed loops', () => {
  const loops = outline(ring());
  assert.equal(loops.length, 2);
  const radii = loops.map((l) => l.reduce((s, p) => s + Math.hypot(...p), 0) / l.length).sort();
  assert.ok(Math.abs(radii[0] - 1) < 0.05 && Math.abs(radii[1] - 2) < 0.05);
  for (const l of loops) assert.ok(Math.hypot(l[0][0] - l.at(-1)![0], l[0][1] - l.at(-1)![1]) < 0.12);
});

test('edge and running stitches have the length asked for', () => {
  for (const [a, b, c, d] of across(outline(ring())[0], 0.1, 0.3, true, 0))
    assert.ok(Math.abs(Math.hypot(c - a, d - b) - 0.3) < 0.04);
  const run = running([[0, 0], [10, 0]], 0.6, 0.4);
  assert.ok(run.length >= 9 && run.length <= 10);
  assert.ok(Math.abs(run[0][2] - run[0][0] - 0.6) < 0.1);
});

test('camera curve passes through its keys and holds still between equal ones', () => {
  const f = pchip([0, 1, 2, 3], [0, 5, 5, 2]);
  assert.deepEqual([f(0), f(1), f(1.5), f(2), f(3), f(9)], [0, 5, 5, 5, 2, 2]);
});

test('every stop has words, and every link is usable', () => {
  assert.equal(new Set(STOPS.map((s) => s.id)).size, STOPS.length);
  for (const s of STOPS) {
    assert.ok(s.title && s.text);
    for (const l of s.links ?? []) assert.match(new URL(l.href).protocol, /^(https|mailto):$/);
  }
});

test('tracing a drawn X gives two straight pen strokes, not four arms', () => {
  const m = ring();
  for (let j = 0; j < m.h; j++)
    for (let i = 0; i < m.w; i++) {
      const x = (i + 0.5) / m.ppu - 2.5;
      const y = 2.5 - (j + 0.5) / m.ppu;
      const d = Math.min(Math.abs(x - y), Math.abs(x + y)) / Math.SQRT2;
      m.a[j * m.w + i] = Math.hypot(x, y) < 2 && d < 0.15 ? 1 : 0;
    }
  const s = trace(m, 0.3);
  assert.equal(s.length, 2);
  for (const l of s) assert.ok(Math.hypot(l[0][0] - l.at(-1)![0], l[0][1] - l.at(-1)![1]) > 3.2);
});

test('a full stop survives tracing', () => {
  for (const side of [2, 3, 4, 5, 6]) {
    const m = ring();
    m.a.fill(0);
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) m.a[(40 + j) * m.w + 40 + i] = 1;
    const s = trace(m, 0.2);
    assert.equal(s.length, 1, `${side} pixels wide`);
    assert.ok(Math.hypot(s[0][2][0] + 0.4, s[0][2][1] - 0.4) < 0.2);
  }
  // Round ones too, at any position against the pixel grid
  for (let t = 0; t < 40; t++) {
    const m = ring();
    const [cx, cy, r] = [50 + (t % 7) / 7, 50 + (t % 5) / 5, 2 + t / 12];
    for (let k = 0; k < m.a.length; k++) m.a[k] = Math.min(1, Math.max(0, r - Math.hypot((k % m.w) + 0.5 - cx, Math.floor(k / m.w) + 0.5 - cy) + 0.5));
    assert.equal(trace(m, 0.3).length, 1, `radius ${r}`);
  }
});

test('strokes that fork still touch after tracing', () => {
  const m = ring();
  for (let j = 0; j < m.h; j++)
    for (let i = 0; i < m.w; i++) {
      const [x, y] = [(i - 50) / m.ppu, (50 - j) / m.ppu];
      // An uneven K: two arms leave the stem close together
      const arm = (k: number, o: number) => x >= 0 && x < 1.8 && Math.abs(y - o - k * x) < 0.2;
      m.a[j * m.w + i] = (Math.abs(x) < 0.15 && Math.abs(y) < 2) || arm(1, 0.15) || arm(-1, -0.15) ? 1 : 0;
    }
  const s = trace(m, 0.3);
  const gap = (p: number[], l: number[][]) => Math.min(...l.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
  for (const l of s) {
    const rest = s.filter((o) => o !== l).flat();
    assert.ok(Math.min(gap(l[0], rest), gap(l.at(-1)!, rest), ...l.map((p) => gap(p, rest))) < 0.12);
  }
});

test('trimming a stray end leaves nothing behind', () => {
  const m = ring();
  for (let j = 0; j < m.h; j++)
    for (let i = 0; i < m.w; i++) m.a[j * m.w + i] = (j >= 48 && j < 54 && i > 10 && i < 90) || (i >= 48 && i < 52 && j >= 44 && j < 50) ? 1 : 0;
  assert.equal(trace(m, 0.35).length, 1);
});

test('tracing a ring gives one closed stroke', () => {
  const s = trace(ring(), 1);
  assert.equal(s.length, 1);
  assert.ok(s[0].length > 60);
});
