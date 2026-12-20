// The two materials everything is made of: woven cloth and spun thread.
// Both ride on the same fold() so stitches always sit on the cloth, however it moves.
import * as THREE from 'three';
import type {Seg} from './stitch';

/** Pixels per world unit, on screen and in the shadow map: thread too thin to show its roundness is drawn simpler */
export const scale = {screen: 1e3, shadow: 1e3};

export const shared = {
  uTime: {value: 0},
  /** Pointer pressing into the cloth: x, y, depth */
  uPoke: {value: new THREE.Vector3(0, 0, 0)},
};

/** A rounded box on the front of the bag: centre, half size, corner radii, how far it stands out and over what width. */
export interface Box {
  x: number; y: number; w: number; h: number; top: number; low: number; up: number; slope: number;
}
export const BODY: Box = {x: 0, y: -19.75, w: 24, h: 36.75, top: 13.5, low: 3.5, up: 7, slope: 7.5};
export const LID: Box = {x: 0, y: 3.2, w: 19.3, h: 11.6, top: 9, low: 9, up: 2, slope: 2.6};
export const POCKET: Box = {x: 0, y: -36.4, w: 21, h: 18.7, top: 7, low: 4, up: 3.6, slope: 3};

/** The bag narrows to its shoulders and a little to its foot: how wide it is at a height, against its widest. */
export function girth(y: number): number {
  const u = (y + 36) / (y > -36 ? 53 : 20.5);
  return 1 - (y > -36 ? 0.17 : 0.05) * u * u;
}

/** Height of one box: nothing outside, full once `slope` in from the edge */
function swell(b: Box, x: number, y: number): number {
  const r = y > b.y ? b.top : b.low;
  const qx = Math.abs(x / girth(y) - b.x) - b.w + r;
  const qy = Math.abs(y - b.y) - b.h + r;
  const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  const t = 1 - Math.min(1, Math.max(0, -d / b.slope));
  return b.up * (1 - t * t);
}

/** Keep in step with FOLD below. */
export function fold(x: number, y: number): number {
  const {sin, exp} = Math;
  const t = shared.uTime.value;
  const p = shared.uPoke.value;
  const ridge = sin(x * 0.16 + y * 0.23 + 0.9 * sin(y * 0.19 + 1));
  const crease = 1 - Math.sqrt(ridge * ridge + 0.012);
  return (
    0.3 * sin(x * 0.21 + 1.3 * sin(y * 0.17) + 0.5) +
    0.22 * sin(y * 0.33 - x * 0.12 + 2) +
    0.06 * sin(x * 0.9 + y * 0.55 + sin(y * 0.7)) +
    0.035 * sin(y * 1.3 - x * 0.6 + 1.1 * sin(x * 0.5)) +
    0.26 * crease * crease * crease +
    0.05 * sin(x * 0.35 + t * 0.6) * sin(y * 0.3 + t * 0.45) +
    swell(BODY, x, y) - BODY.up - 0.0075 * x * x -
    0.009 * Math.max(0, y + 6) ** 2 - 0.007 * Math.max(0, -42 - y) ** 2 +
    swell(LID, x, y) +
    swell(POCKET, x, y) -
    p.z * exp(-((x - p.x) ** 2 + (y - p.y) ** 2) / 2.6)
  );
}

const num = (n: number) => n.toFixed(4);
const SWELL = (b: Box) => `swell(s - vec2(${num(b.x)},${num(b.y)}), vec2(${num(b.w)},${num(b.h)}), ${num(b.top)}, ${num(b.low)}, ${num(b.up)}, ${num(b.slope)})`;
const FOLD = /* glsl */ `
float swell(vec2 p, vec2 b, float top, float low, float up, float slope){
  float r = p.y > 0. ? top : low;
  vec2 q = abs(p) - b + r;
  float t = 1. - clamp((r - length(max(q, 0.)) - min(max(q.x, q.y), 0.))/slope, 0., 1.);
  return up*(1. - t*t);
}
uniform float uTime; uniform vec3 uPoke;
float fold(vec2 p){
  float g = sin(p.x*.16 + p.y*.23 + .9*sin(p.y*.19 + 1.)), c = 1. - sqrt(g*g + .012);
  vec2 q = p - uPoke.xy;
  // The top rolls back, the foot tucks under, and the sides draw in as girth() says
  float lean = max(0., p.y + 6.), tuck = max(0., -42. - p.y);
  vec2 s = vec2(p.x/(p.y > -36. ? 1. - .17*(p.y + 36.)*(p.y + 36.)/2809. : 1. - .05*(p.y + 36.)*(p.y + 36.)/420.25), p.y);
  return .3*sin(p.x*.21 + 1.3*sin(p.y*.17) + .5) + .22*sin(p.y*.33 - p.x*.12 + 2.)
    + .06*sin(p.x*.9 + p.y*.55 + sin(p.y*.7)) + .035*sin(p.y*1.3 - p.x*.6 + 1.1*sin(p.x*.5))
    + .26*c*c*c + .05*sin(p.x*.35 + uTime*.6)*sin(p.y*.3 + uTime*.45)
    + ${SWELL(BODY)} - ${num(BODY.up)} - .0075*p.x*p.x - .009*lean*lean - .007*tuck*tuck + ${SWELL(LID)} + ${SWELL(POCKET)}
    - uPoke.z*exp(-dot(q,q)/2.6);
}`;

/** For see-through darkening: the picture's alpha holds how near each point is (see lens.ts), and is left alone. */
export const OVERLAY = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
} as const;

type Uniforms = Record<string, THREE.IUniform>;

/** Splices our GLSL into a stock three.js material, keeping its lighting. */
function splice<M extends THREE.Material>(
  mat: M,
  key: string,
  uniforms: Uniforms,
  vert: [string, string][],
  frag: [string, string][],
): M {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    for (const [k, v] of vert) s.vertexShader = s.vertexShader.replace(k, v);
    for (const [k, v] of frag) s.fragmentShader = s.fragmentShader.replace(k, v);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Big pieces are cut into tiles this wide, so what is out of view is never worked on. */
const TILE = 12;
/** A ball round everything that rides on the cloth near these points. */
function ball(pts: Iterable<[number, number]>): THREE.Sphere {
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (const [x, y] of pts) box.expandByPoint(v.set(x, y, fold(x, y)));
  const s = box.getBoundingSphere(new THREE.Sphere());
  // Room for raised stitches, and for the cloth giving under the pointer
  s.radius += 1.6;
  return s;
}

/* ---------------------------------- cloth --------------------------------- */

const YARNS = 24;
/** World size of one yarn */
const YARN = 0.05;

/** A plain weave: normals in rgb, height in alpha. */
function weaveTexture(aniso: number): THREE.DataTexture {
  const N = 768;
  const cell = N / YARNS;
  const rnd = (i: number, j: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const H = new Float32Array(N * N);
  // Along one yarn, and across it, everything but the fibres repeats
  const turn = Array.from({length: cell}, (_, k) => (k / cell) * 2 - 1);
  const arch = turn.map((l) => 0.35 + 0.65 * Math.cos(l * 1.25));
  const fat = Array.from({length: 99 + YARNS}, (_, n) => 0.9 + rnd(n, 3) * 0.16);
  for (let y = 0; y < N; y++) {
    const j = Math.floor(y / cell);
    for (let x = 0; x < N; x++) {
      const i = Math.floor(x / cell);
      const warp = (i + j) % 2 === 0;
      const n = warp ? i : j + 99;
      const a = turn[(warp ? x : y) % cell];
      const edge = 1 - (a / fat[n]) ** 2;
      if (edge <= 0) continue;
      const round = Math.sqrt(edge);
      // Twisted fibres running along each yarn
      const along = (warp ? y : x) / cell;
      const fibre = Math.sin((along * 3 + a * 1.1) * Math.PI * 2 + n) * 0.06 + (rnd(x, y) - 0.5) * 0.09;
      H[y * N + x] = Math.max(0, round * arch[(warp ? y : x) % cell] + fibre * round);
    }
  }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0, k = 0; y < N; y++) {
    const here = y * N;
    const up = ((y + N - 1) % N) * N;
    const down = ((y + 1) % N) * N;
    for (let x = 0; x < N; x++, k += 4) {
      const nx = (H[here + ((x + N - 1) % N)] - H[here + ((x + 1) % N)]) * 3.2;
      const ny = (H[up + x] - H[down + x]) * 3.2;
      const l = Math.sqrt(nx * nx + ny * ny + 1);
      data[k] = ((nx / l) * 0.5 + 0.5) * 255;
      data[k + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      data[k + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      data[k + 3] = Math.min(1, H[here + x]) * 255;
    }
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

let weave: THREE.DataTexture;
export const initFabric = (aniso: number) => {
  weave = weaveTexture(aniso);
};
export const weaveMap = () => weave;

/** A rectangle of cloth in world coordinates, coloured by a drawn print. */
export function cloth(o: {
  cx: number;
  cy: number;
  w: number;
  h: number;
  rot?: number;
  print: HTMLCanvasElement;
  lift?: number;
  scale?: number;
  grid?: number;
  /** The print has a shape of its own */
  cut?: boolean;
}): THREE.Object3D {
  const grid = o.grid ?? 5;
  const [nx, ny] = [Math.ceil(o.w * grid), Math.ceil(o.h * grid)];
  const g = new THREE.PlaneGeometry(o.w, o.h, nx, ny);
  g.rotateZ(o.rot ?? 0);
  g.translate(o.cx, o.cy, 0);
  const map = new THREE.CanvasTexture(o.print);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const cut = o.cut ?? !!o.lift;
  const uniforms: Uniforms = {
    ...shared,
    uWeave: {value: weave},
    uLift: {value: o.lift ?? 0},
    uTile: {value: 1 / (YARNS * YARN * (o.scale ?? 1))},
  };
  const mat = splice(
    new THREE.MeshStandardMaterial({
      map,
      roughness: 0.86,
      alphaTest: cut ? 0.5 : 0,
      side: THREE.DoubleSide,
    }),
    `cloth${cut}`,
    uniforms,
    [
      ['#include <common>', `#include <common>\n${FOLD}\nuniform float uLift; varying vec2 vW; varying vec3 vTx, vTy;`],
      [
        '#include <beginnormal_vertex>',
        `float z0 = fold(position.xy);
         float zx = (fold(position.xy + vec2(.06,0.)) - z0)/.06, zy = (fold(position.xy + vec2(0.,.06)) - z0)/.06;
         vec3 objectNormal = normalize(vec3(-zx, -zy, 1.));
         vTx = normalize(normalMatrix*vec3(1.,0.,zx)); vTy = normalize(normalMatrix*vec3(0.,1.,zy)); vW = position.xy;`,
      ],
      ['#include <begin_vertex>', 'vec3 transformed = vec3(position.xy, z0 + uLift);'],
    ],
    [
      [
        '#include <common>',
        `#include <common>
         uniform sampler2D uWeave; uniform float uTile; varying vec2 vW; varying vec3 vTx, vTy;
         float h1(float n){ return fract(sin(n*91.7)*4371.3); }`,
      ],
      [
        '#include <map_fragment>',
        `#include <map_fragment>
         vec2 wuv = vW*uTile;
         vec4 wv = texture2D(uWeave, wuv);
         vec2 yarn = wuv*${YARNS}.;
         // Uneven dye: each yarn took the colour slightly differently
         float slub = (h1(floor(yarn.x)) + h1(floor(yarn.y) + 57.) - 1.) * (1. - smoothstep(.25, .9, fwidth(yarn.x)));
         float cloud = sin(vW.x*.8 + sin(vW.y*1.1))*sin(vW.y*.7 + sin(vW.x*.6));
         diffuseColor.rgb *= mix(.34, 1.16, wv.a) * (1. + slub*.16 + cloud*.045);`,
      ],
      [
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         vec3 wn = wv.xyz*2. - 1.;
         normal = normalize(normal*max(wn.z,.2) + (vTx*wn.x + vTy*wn.y)*faceDirection);`,
      ],
    ],
  );
  // The bag's own cloth throws a shadow; patches have a painted one
  const depth =
    !o.lift &&
    splice(
      new THREE.MeshDepthMaterial({map, alphaTest: cut ? 0.5 : 0, side: THREE.DoubleSide}),
      'clothDepth',
      uniforms,
      [
        ['#include <common>', `#include <common>\n${FOLD}`],
        ['#include <begin_vertex>', 'vec3 transformed = vec3(position.xy, fold(position.xy));'],
      ],
      [],
    );
  const whole = new THREE.Group();
  const p = g.attributes.position;
  const step = Math.round(TILE * grid);
  for (let y0 = 0; y0 < ny; y0 += step)
    for (let x0 = 0; x0 < nx; x0 += step) {
      const [x1, y1] = [Math.min(nx, x0 + step), Math.min(ny, y0 + step)];
      const idx: number[] = [];
      // Squares `k` cells wide: single ones, and double ones for when a cell is hardly a speck
      const weave = (k: number) => {
        for (let y = y0; y < y1; y += k)
          for (let x = x0; x < x1; x += k) {
            const [r, b] = [Math.min(x1, x + k), Math.min(y1, y + k)];
            const at = (i: number, j: number) => j * (nx + 1) + i;
            idx.push(at(x, y), at(x, b), at(r, y), at(x, b), at(r, b), at(r, y));
          }
        return idx.length;
      };
      const full = weave(1);
      const all = weave(2);
      const part = new THREE.BufferGeometry();
      for (const name in g.attributes) part.setAttribute(name, g.attributes[name]);
      part.setIndex(idx);
      part.boundingSphere = ball(
        (function* (): Generator<[number, number]> {
          for (let y = y0; ; y = Math.min(y1, y + 5)) {
            for (let x = x0; ; x = Math.min(x1, x + 5)) {
              const i = y * (nx + 1) + x;
              yield [p.getX(i), p.getY(i)];
              if (x === x1) break;
            }
            if (y === y1) break;
          }
        })(),
      );
      const mesh = new THREE.Mesh(part, mat);
      mesh.receiveShadow = true;
      if (o.lift) mesh.renderOrder = -1;
      if (depth) {
        mesh.castShadow = true;
        mesh.customDepthMaterial = depth;
      }
      const pick = (px: number) => (px / grid < 3.5 ? part.setDrawRange(full, all - full) : part.setDrawRange(0, full));
      mesh.onBeforeRender = () => pick(scale.screen);
      mesh.onBeforeShadow = () => pick(scale.shadow);
      whole.add(mesh);
    }
  return whole;
}

/** Soft contact shadow under raised work, made from a blurred copy of its shape. */
export function shade(o: {cx: number; cy: number; w: number; h: number; rot?: number; img: HTMLCanvasElement; lift: number; alpha: number}) {
  const g = new THREE.PlaneGeometry(o.w, o.h, Math.ceil(o.w * 3), Math.ceil(o.h * 3));
  g.rotateZ(o.rot ?? 0);
  g.translate(o.cx, o.cy, 0);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(o.cx, o.cy, 0), Math.hypot(o.w, o.h) / 2 + 3);
  const mat = splice(
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(o.img),
      color: '#12030a',
      ...OVERLAY,
      opacity: o.alpha,
      polygonOffset: true,
      polygonOffsetFactor: -0.4,
      polygonOffsetUnits: -2,
    }),
    'shade',
    {...shared, uLift: {value: o.lift}},
    [
      ['#include <common>', `#include <common>\n${FOLD}\nuniform float uLift;`],
      ['#include <begin_vertex>', 'vec3 transformed = vec3(position.xy, fold(position.xy) + uLift);'],
    ],
    [],
  );
  return new THREE.Mesh(g, mat);
}

/* --------------------------------- thread --------------------------------- */

export interface Stitch {
  seg: Seg;
  r: number;
  /** How far the middle stands off the cloth */
  high: number;
  color: THREE.Color;
  lift: number;
  /** When it is sewn, 0 to 1. Otherwise they all take equally long */
  when?: number;
}

const THREAD_VERT = /* glsl */ `
attribute vec4 iSeg; attribute vec4 iP; attribute vec3 iCol;
uniform float uProg, uSoft;
varying vec3 vCol, vTan; varying vec2 vTw; varying float vGlow;`;
const THREAD_BODY = /* glsl */ `
// Neighbours set off at slightly different moments
float early = fract(sin(iP.y*9173.)*437.5);
float grow = clamp((uProg*(1. + 1.5*uSoft) - iP.y)/uSoft - .5*early, 0., 1.);
// A new stitch loops up out of the cloth, then is drawn down flat
float s = position.x*smoothstep(0., .4, grow);
float loose = sin(3.14159*sqrt(grow));
float arch = iP.z + loose*loose*(.15 + .8*min(length(iSeg.zw - iSeg.xy), 1.6));
vec2 tp = mix(iSeg.xy, iSeg.zw, s);
float te = 2.*s - 1., ta = abs(te);
vec3 tc = vec3(tp, fold(tp) + iP.w + arch - (arch + iP.x*.6)*ta*ta*ta);
// Slope of the arch; the cloth's own slope is too gentle to matter here
vec3 tT = normalize(vec3(iSeg.zw - iSeg.xy + vec2(1e-6,0.), -6.*(arch + iP.x*.6)*te*ta));
vec3 tS = normalize(cross(vec3(0.,0.,1.), tT)), tU = cross(tT, tS);
vec3 tN = tS*position.y + tU*position.z;
float tr = iP.x*step(1e-4, grow);`;

/** One spun strand: an open tube, wide enough to hide its own underside. */
function strand(long: number, round: number, pos: number[] = [], idx: number[] = []) {
  const base = pos.length / 3;
  for (let i = 0; i <= long; i++)
    for (let j = 0; j <= round; j++) {
      const a = -0.5 + (j / round) * (Math.PI + 1);
      pos.push(i / long, Math.cos(a), Math.sin(a));
      if (i < long && j < round) {
        const k = base + i * (round + 1) + j;
        idx.push(k, k + round + 1, k + 1, k + 1, k + round + 1, k + round + 2);
      }
    }
  return {pos, idx};
}

export interface Threads {
  mesh: THREE.Object3D;
  prog: THREE.IUniform<number>;
  count: number;
}

export function threads(list: Stitch[], o: {metal?: number; soft?: number; detail?: [number, number]} = {}): Threads {
  // Two strands in one buffer: the full one, and a simple one for far away
  const {pos, idx} = strand(...(o.detail ?? [7, 5]));
  const full = idx.length;
  strand(3, 4, pos, idx);
  const shape = new THREE.Float32BufferAttribute(pos, 3);
  const index = new THREE.Uint16BufferAttribute(idx, 1);
  const n = list.length;
  const seg = new Float32Array(n * 4);
  const par = new Float32Array(n * 4);
  const col = new Float32Array(n * 3);
  list.forEach((t, i) => {
    seg.set(t.seg, i * 4);
    // Hand tension: no two stitches sit quite the same
    const j = Math.sin(i * 78.233) * 0.5;
    par.set([t.r * (1 + j * 0.16), t.when ?? i / n, t.high * (1 + j * 0.3), t.lift], i * 4);
    const c = 1 + j * 0.12;
    col.set([t.color.r * c, t.color.g * c, t.color.b * c], i * 3);
  });
  // Stitches that lie near each other go together. Each still knows its place in the sewing
  const tiles = new Map<string, number[]>();
  list.forEach(({seg: s}, i) => {
    const key = n < 400 ? '' : `${Math.round((s[0] + s[2]) / 2 / TILE)},${Math.round((s[1] + s[3]) / 2 / TILE)}`;
    const tile = tiles.get(key);
    if (tile) tile.push(i);
    else tiles.set(key, [i]);
  });

  const prog = {value: 1};
  const uniforms: Uniforms = {...shared, uProg: prog, uSoft: {value: o.soft ?? Math.min(0.5, 70 / n)}};
  const metal = o.metal ?? 0;
  const mat = splice(
    new THREE.MeshStandardMaterial({
      roughness: metal ? 0.36 : 0.46,
      metalness: metal,
      side: THREE.DoubleSide,
    }),
    'thread',
    uniforms,
    [
      ['#include <common>', `#include <common>\n${FOLD}\n${THREAD_VERT}`],
      [
        '#include <beginnormal_vertex>',
        `${THREAD_BODY}
         vec3 objectNormal = tN;
         vCol = iCol; vGlow = step(1e-4, grow)*(1. - grow)*(1. - grow); vTan = normalize(normalMatrix*tT);
         vTw = vec2(s*length(iSeg.zw - iSeg.xy)/iP.x, atan(position.z, position.y));`,
      ],
      ['#include <begin_vertex>', 'vec3 transformed = tc + tN*tr;'],
    ],
    [
      ['#include <common>', '#include <common>\nvarying vec3 vCol, vTan; varying vec2 vTw; varying float vGlow;'],
      [
        '#include <color_fragment>',
        `float ph = vTw.x*1.15 + vTw.y*2.;
         float near = 1. - smoothstep(.5, 2.2, fwidth(ph));
         float groove = .5 + .5*sin(ph);
         float fib = sin(ph*5.3 + vTw.y*9.)*.5 + .5;
         // Light does not reach the gaps between strands
         float occ = mix(.22, 1., smoothstep(-.35, .85, sin(vTw.y)));
         diffuseColor.rgb = vCol*occ*mix(1., mix(.55, 1.12, sqrt(groove))*(.9 + .14*fib), near);`,
      ],
      // Still warm from being made
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += mix(vCol, vec3(1., .3, .03), .7)*(.25 + .75*occ*groove)*vGlow*1.7;'],
      [
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         normal = normalize(normal + vTan*(cos(ph)*.5 + cos(ph*5.3 + vTw.y*9.)*.14)*near);`,
      ],
    ],
  );
  const thick = list.reduce((m, t) => Math.max(m, t.r), 0);
  const depth = splice(
    new THREE.MeshDepthMaterial({side: THREE.DoubleSide}),
    'threadDepth',
    uniforms,
    [
      ['#include <common>', `#include <common>\n${FOLD}\n${THREAD_VERT}`],
      ['#include <begin_vertex>', `${THREAD_BODY}\nvec3 transformed = tc + tN*tr;`],
    ],
    [],
  );
  const whole = new THREE.Group();
  for (const tile of tiles.values()) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', shape);
    g.setIndex(index);
    const share = (from: Float32Array, size: number) => {
      const own = new Float32Array(tile.length * size);
      tile.forEach((i, k) => own.set(from.subarray(i * size, (i + 1) * size), k * size));
      return new THREE.InstancedBufferAttribute(own, size);
    };
    g.setAttribute('iSeg', share(seg, 4));
    g.setAttribute('iP', share(par, 4));
    g.setAttribute('iCol', share(col, 3));
    g.instanceCount = tile.length;
    g.boundingSphere = ball(tile.flatMap((i): [number, number][] => [[list[i].seg[0], list[i].seg[1]], [list[i].seg[2], list[i].seg[3]]]));
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    // What is on top is drawn first, so nothing hidden is shaded
    mesh.renderOrder = -2;
    const pick = (px: number) => (thick * px < 1 ? g.setDrawRange(full, idx.length - full) : g.setDrawRange(0, full));
    mesh.onBeforeRender = () => pick(scale.screen);
    mesh.onBeforeShadow = () => pick(scale.shadow);
    mesh.customDepthMaterial = depth;
    whole.add(mesh);
  }
  return {mesh: whole, prog, count: n};
}
