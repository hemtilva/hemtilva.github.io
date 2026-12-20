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
    0.05 * sin(x * 0.35 + t * 0.6) * sin(y * 0.3 + t * 0.45) -
    p.z * exp(-((x - p.x) ** 2 + (y - p.y) ** 2) / 2.6)
  );
}

const FOLD = /* glsl */ `
uniform float uTime; uniform vec3 uPoke;
float fold(vec2 p){
  float g = sin(p.x*.16 + p.y*.23 + .9*sin(p.y*.19 + 1.)), c = 1. - sqrt(g*g + .012);
  vec2 q = p - uPoke.xy;
  return .3*sin(p.x*.21 + 1.3*sin(p.y*.17) + .5) + .22*sin(p.y*.33 - p.x*.12 + 2.)
    + .06*sin(p.x*.9 + p.y*.55 + sin(p.y*.7)) + .035*sin(p.y*1.3 - p.x*.6 + 1.1*sin(p.x*.5))
    + .26*c*c*c + .05*sin(p.x*.35 + uTime*.6)*sin(p.y*.3 + uTime*.45)
    - uPoke.z*exp(-dot(q,q)/2.6);
}`;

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
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = Math.floor(x / cell);
      const j = Math.floor(y / cell);
      const warp = (i + j) % 2 === 0;
      const fx = (x / cell - i) * 2 - 1;
      const fy = (y / cell - j) * 2 - 1;
      const [a, l, n] = warp ? [fx, fy, i] : [fy, fx, j + 99];
      const fat = 0.9 + rnd(n, 3) * 0.16;
      const round = Math.sqrt(Math.max(0, 1 - (a / fat) ** 2));
      const arch = Math.cos(l * 1.25);
      // Twisted fibres running along each yarn
      const along = (warp ? y : x) / cell;
      const fibre = Math.sin((along * 3 + a * 1.1) * Math.PI * 2 + n) * 0.06 + (rnd(x, y) - 0.5) * 0.09;
      H[y * N + x] = Math.max(0, round * (0.35 + 0.65 * arch) + fibre * round);
    }
  const data = new Uint8Array(N * N * 4);
  const at = (x: number, y: number) => H[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * 3.2;
      const ny = (at(x, y - 1) - at(x, y + 1)) * 3.2;
      const l = Math.hypot(nx, ny, 1);
      const k = (y * N + x) * 4;
      data[k] = ((nx / l) * 0.5 + 0.5) * 255;
      data[k + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      data[k + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      data[k + 3] = Math.min(1, at(x, y)) * 255;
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
}): THREE.Mesh {
  const g = new THREE.PlaneGeometry(o.w, o.h, Math.ceil(o.w * (o.grid ?? 5)), Math.ceil(o.h * (o.grid ?? 5)));
  g.rotateZ(o.rot ?? 0);
  g.translate(o.cx, o.cy, 0);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(o.cx, o.cy, 0), Math.hypot(o.w, o.h) / 2 + 3);
  const map = new THREE.CanvasTexture(o.print);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const cut = !!o.lift;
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
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  if (cut) mesh.renderOrder = -1;
  return mesh;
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
      transparent: true,
      opacity: o.alpha,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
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
  mesh: THREE.Mesh;
  prog: THREE.IUniform<number>;
  count: number;
}

export function threads(list: Stitch[], o: {metal?: number; soft?: number; detail?: [number, number]} = {}): Threads {
  const g = new THREE.InstancedBufferGeometry();
  // Two strands in one buffer: the full one, and a simple one for far away
  const {pos, idx} = strand(...(o.detail ?? [7, 5]));
  const full = idx.length;
  strand(3, 4, pos, idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const n = list.length;
  const seg = new Float32Array(n * 4);
  const par = new Float32Array(n * 4);
  const col = new Float32Array(n * 3);
  const box = new THREE.Box2();
  const v = new THREE.Vector2();
  list.forEach((t, i) => {
    seg.set(t.seg, i * 4);
    // Hand tension: no two stitches sit quite the same
    const j = Math.sin(i * 78.233) * 0.5;
    par.set([t.r * (1 + j * 0.16), i / n, t.high * (1 + j * 0.3), t.lift], i * 4);
    const c = 1 + j * 0.12;
    col.set([t.color.r * c, t.color.g * c, t.color.b * c], i * 3);
    box.expandByPoint(v.set(t.seg[0], t.seg[1]));
  });
  g.setAttribute('iSeg', new THREE.InstancedBufferAttribute(seg, 4));
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(par, 4));
  g.setAttribute('iCol', new THREE.InstancedBufferAttribute(col, 3));
  g.instanceCount = n;
  const c = box.getCenter(new THREE.Vector2());
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.x, c.y, 0), box.getSize(v).length() / 2 + 3);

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
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  // What is on top is drawn first, so nothing hidden is shaded
  mesh.renderOrder = -2;
  const thick = list.reduce((m, t) => Math.max(m, t.r), 0);
  const pick = (px: number) => (thick * px < 1 ? g.setDrawRange(full, idx.length - full) : g.setDrawRange(0, full));
  mesh.onBeforeRender = () => pick(scale.screen);
  mesh.onBeforeShadow = () => pick(scale.shadow);
  mesh.customDepthMaterial = splice(
    new THREE.MeshDepthMaterial({side: THREE.DoubleSide}),
    'threadDepth',
    uniforms,
    [
      ['#include <common>', `#include <common>\n${FOLD}\n${THREAD_VERT}`],
      ['#include <begin_vertex>', `${THREAD_BODY}\nvec3 transformed = tc + tN*tr;`],
    ],
    [],
  );
  return {mesh, prog, count: n};
}
