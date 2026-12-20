// The timeline: what is being sewn, and where the camera stands.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {breathe} from './breathe';
import type {StopId} from './content';
import {fold, initFabric, scale, shared, weaveMap} from './fabric';
import {makeLens, ready} from './lens';
import {HAND, SPOT, makeQuilt, type SpotId, type Work} from './quilt';
import {makeRoom} from './room';
import {pchip} from './stitch';

const {lerp, clamp, smoothstep, smootherstep, degToRad} = THREE.MathUtils;

/** A camera setup: what to fit in view, and the angle to see it from. */
interface Shot {
  x: number;
  y: number;
  w: number;
  h: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** Which side the words are on: -1 left, 1 right, 0 none */
  side: number;
}
const shot = (x: number, y: number, w: number, h: number, yaw = 0, pitch = 0, roll = 0, side = 0): Shot => ({x, y, w, h, yaw, pitch, roll, side});
const spot = (id: SpotId, w: number, h: number, yaw: number, pitch: number, roll: number, side: number) =>
  shot(SPOT[id][0], SPOT[id][1], w, h, yaw, pitch, roll, side);

type Place = Exclude<StopId, 'hem'>;
const ORDER: Place[] = ['shaw', 'graviton', 'iicpc', 'inter', 'deans', 'iitgn', 'bloom', 'watchdog', 'hello'];

const OPENING = shot(-0.2, 3, 26.4, 14.6, 0, -0.2);
const VIEWS: Record<Place, Shot> = {
  shaw: spot('shaw', 15, 6, -0.22, 0.3, 0.03, 1),
  graviton: shot(SPOT.graviton[0] + 0.65, SPOT.graviton[1], 15.4, 7, 0.14, 0.28, -0.03, 1),
  iicpc: spot('iicpc', 8.4, 8.6, 0.28, 0.26, 0.04, -1),
  inter: spot('inter', 8.4, 8.6, -0.2, 0.3, -0.04, -1),
  deans: spot('deans', 9, 8, 0.24, 0.26, 0.05, -1),
  iitgn: spot('iitgn', 12.2, 11.4, -0.12, 0.22, 0.02, -1),
  bloom: spot('bloom', 9.8, 9.8, -0.24, 0.26, 0.03, 1),
  watchdog: spot('watchdog', 9.8, 9.8, 0.2, 0.28, -0.04, 1),
  hello: shot(2, -22, 80, 96, 0.3, -0.1, 0, 1),
};

/** The sewing's own length in screens, and the moment in it (0 to 1) where each stop rests. */
const STORY = 12.4;
const REST = {hem: 0} as Record<StopId, number>;
{
  // Each stop: travel there, sew it, rest a while
  let t = 0.25;
  const raw = ORDER.map((id): [Place, number] => {
    t += 1.65 + (id === 'hello' ? 1.1 : 0);
    const rest = t + 0.27;
    t += 0.55;
    return [id, rest];
  });
  for (const [id, v] of raw) REST[id] = id === 'hello' ? 1 : v / t;
}

/** The stretch of the story where a stop's label lies still to be read. */
const reading = (id: Place, n: number): [number, number] => {
  const span = REST[id] - REST[n ? ORDER[n - 1] : 'hem'];
  return [REST[id] - span * 0.06, REST[id] + span * 0.07];
};

// Scrolling slows down over each label: these are the extra screens it takes to pass one
const LINGER = 1.1;
const LINGER_FIRST = 0.6;
const scrolled = [0, 0.008 * STORY + LINGER_FIRST];
const told = [0, 0.008];
{
  let extra = LINGER_FIRST;
  ORDER.forEach((id, n) => {
    if (id === 'hello') return;
    const [a, b] = reading(id, n);
    scrolled.push(a * STORY + extra, b * STORY + (extra += LINGER));
    told.push(a, b);
  });
  scrolled.push(STORY + extra);
  told.push(1);
}

/** Scroll length in screens, and the scroll position (0 to 1) that brings each stop up. */
export const LENGTH = scrolled[scrolled.length - 1];
const story = pchip(scrolled.map((s) => s / LENGTH), told);
export const SEAT = {hem: 0, hello: 1} as Record<StopId, number>;
ORDER.forEach((id, n) => {
  // A third of the way into the reading
  if (id !== 'hello') SEAT[id] = lerp(scrolled[2 + n * 2], scrolled[3 + n * 2], 0.33) / LENGTH;
});

interface Act {
  from: number;
  to: number;
  work: Work;
  /** How far its patch had landed when it was last moved */
  land?: number;
}

export interface Stage {
  /** Scroll position, 0 to 1. Snap to start there rather than travel. */
  to(p: number, snap?: boolean): void;
  /** Go straight to a scroll position, without following the thread there */
  fly(p: number): void;
  /** Called with the stop in view, or null while travelling */
  onStop(fn: (id: StopId | null) => void): void;
  /** Called as a label is scrolled past, with how far through it we are: about -1 to 1 */
  onRead(fn: (id: StopId, u: number) => void): void;
  /** Called in the closing view with the outline of each patch, whenever they move, in a picture w by h */
  onPatches(fn: (outlines: Map<StopId, string>, w: number, h: number) => void): void;
}

/**
 * three.js builds the shaders that soften the studio light only as it draws with them, which holds the page up.
 * This asks for them ahead. It leans on private parts of PMREMGenerator: if those change, the light only comes slower.
 */
function softeners(pmrem: THREE.PMREMGenerator, like: THREE.WebGLRenderTarget): Promise<unknown> {
  const own = pmrem as unknown as Record<string, unknown>;
  const {_renderer: renderer, _boxMesh: box, _cubeCamera: cube} = own as {_renderer?: THREE.WebGLRenderer; _boxMesh?: THREE.Mesh; _cubeCamera?: THREE.CubeCamera};
  if (!renderer || !box || !cube || typeof own._blur !== 'function' || typeof own._applyPMREM !== 'function' || typeof own._renderCube !== 'function') return Promise.resolve();
  const found = new Set<THREE.Material>();
  const target = {texture: {mipmaps: Array.from({length: 9})}, width: 256};
  try {
    // Go through the motions without drawing, to see what it would draw with
    own._sourceTarget = target;
    own._cubeSize = 256;
    own._renderCube = (_to: unknown, _lod: number, m: THREE.Material) => found.add(m);
    (own._blur as (t: unknown, s: number) => void).call(pmrem, target, 0.03);
    (own._applyPMREM as (t: unknown) => void).call(pmrem, target);
  } catch {
    // Then it is built as it is needed
  }
  delete own._renderCube;
  own._sourceTarget = null;
  const all = new THREE.Group();
  for (const m of found) all.add(new THREE.Mesh(box.geometry, m));
  return ready(renderer, like, all, cube.children[0] as THREE.Camera);
}

export async function createStage(canvas: HTMLCanvasElement, calm: boolean): Promise<Stage> {
  const font = document.fonts.load(`60px ${HAND}`, 'Hem');

  const renderer = new THREE.WebGLRenderer({canvas, powerPreference: 'high-performance'});
  // Asking the driver for shader errors makes it stop and wait
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#8d8c89');
  scene.environmentIntensity = 0.42;

  // Low light from the side picks out every thread
  const sun = new THREE.DirectionalLight('#ffe9c8', 3.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 2.5;
  const rim = new THREE.DirectionalLight('#9fc4ff', 0.55);
  rim.position.set(30, -20, 14);
  scene.add(sun, sun.target, rim);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 700);
  const lens = makeLens(renderer, camera);

  // The graphics card builds its shaders while the sewing goes on here
  const t0 = performance.now();
  const furnished = makeRoom(scene, renderer);
  const lit = (async () => {
    const studio = new RoomEnvironment();
    const like = new THREE.WebGLRenderTarget(1, 1, {type: THREE.HalfFloatType});
    const pmrem = new THREE.PMREMGenerator(renderer);
    await Promise.all([ready(renderer, like, studio, camera), softeners(pmrem, like)]);
    scene.environment = pmrem.fromScene(studio, 0.03).texture;
    pmrem.dispose();
    like.dispose();
  })();
  await breathe();
  initFabric(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  await breathe();
  await font;
  let early: Promise<unknown> = lit;
  const {works, paths, swing} = await makeQuilt(scene, () => (early = lit.then(() => lens.compile(scene))));
  const sewn = performance.now() - t0;
  const room = await furnished;
  await early;

  /* ---------------------------- timeline ---------------------------- */
  const acts: Act[] = [];
  const spans: {id: StopId; from: number; to: number; read: [number, number]}[] = [];
  const keys: {t: number; s: Shot}[] = [{t: 0, s: OPENING}, {t: 0.008, s: OPENING}];
  ORDER.forEach((id, n) => {
    const before = REST[n ? ORDER[n - 1] : 'hem'];
    const span = REST[id] - before;
    const last = id === 'hello';
    const a = before + (n ? span * 0.12 : 0.01);
    const b = before + span * (last ? 0.36 : 0.5);
    const c = last ? before + span * 0.66 : REST[id] - span * 0.1;
    acts.push({from: a, to: b, work: paths[id]}, {from: b, to: c, work: works[id]});
    spans.push(last ? {id, from: 0.98, to: 2, read: [0.98, 1]} : {id, from: REST[id] - span * 0.24, to: REST[id] + span * 0.14, read: reading(id, n)});
    // Chase the thread, close and low
    const lean = n % 2 ? -1 : 1;
    for (const [u, w] of [[0.28, 7.5], [0.62, 6.5]]) {
      const p = paths[id].at(u);
      keys.push({t: lerp(a, b, u), s: shot(p.x, p.y, w, w * 0.62, 0.42 * lean, 0.82, 0.16 * lean)});
    }
    if (last) {
      // Sew the last words, close the hem, then step back and see all of it
      const d = lerp(c, 1, 0.25);
      acts.push({from: c, to: d, work: paths.hem}, {from: d, to: 0.992, work: works.hem});
      keys.push(
        {t: b, s: shot(6, -46, 14, 7, -0.3, 0.6, 0.06)},
        {t: c, s: shot(11.2, -46.4, 23, 11, 0.16, 0.38, -0.02)},
        {t: lerp(c, 1, 0.28), s: shot(12, -51, 12, 6, 0.4, 0.72, 0.1)},
        {t: 0.985, s: VIEWS.hello},
        {t: 1.001, s: VIEWS.hello},
      );
    } else {
      // Close on the stitches, then back off to read them
      const v = VIEWS[id];
      const [r0, r1] = reading(id, n);
      keys.push(
        {
          t: lerp(b, c, 0.22),
          s: {...v, w: v.w * 0.62, h: v.h * 0.62, yaw: v.yaw - 0.2 * lean, pitch: 0.62, roll: v.roll + 0.1 * lean, side: v.side * 0.55},
        },
        // A slow drift while the label is read, so scrolling always moves something
        {t: r0, s: {...v, w: v.w * 1.14, h: v.h * 1.14, yaw: v.yaw - 0.1 * lean, roll: v.roll - 0.015 * lean}},
        {t: r1, s: {...v, w: v.w * 1.02, h: v.h * 1.02, yaw: v.yaw + 0.1 * lean, roll: v.roll + 0.015 * lean}},
      );
    }
  });

  const CH = ['x', 'y', 'd', 'yaw', 'pitch', 'roll', 'ox', 'oy'] as const;
  let sample: (t: number) => Record<(typeof CH)[number], number>;

  // Pixels drawn per screen pixel: moving may ease down on slow machines, still stays sharp
  const ratios = {moving: Math.min(devicePixelRatio, 1.75), still: Math.min(devicePixelRatio, 2)};
  let pace: keyof typeof ratios = 'moving';
  // Asking the window its size can make the page work out its layout, so it is asked once
  let W = innerWidth;
  let H = innerHeight;
  // Left alone for a while, everything sways to a stop and drawing stops with it, so machines can cool down
  const PATIENCE = calm ? 0.5 : 2;
  let quiet = 0;
  let pulse = 1;
  let resting = false;
  // How long frames take, over how many, when the last was and when the next may be
  let ms = 0;
  let count = 0;
  let last = 0;
  let due = 0;
  function wake() {
    quiet = 0;
    if (!resting) return;
    resting = false;
    count = ms = 0;
    last = performance.now();
    renderer.setAnimationLoop(tick);
  }
  // Changing size wipes the picture, so it waits for the next frame, which draws at once. Otherwise the screen blinks black
  let stale = true;
  function sharpen() {
    stale = false;
    const ratio = ratios[pace];
    renderer.setPixelRatio(ratio);
    renderer.setSize(W, H, false);
    // Moving, a fifth less each way is enough, but never coarser than the screen's own plain pixels
    lens.size(W * ratio, H * ratio, Math.min(1, Math.max(1 / ratio, 0.8)));
  }
  function resize() {
    W = innerWidth;
    H = innerHeight;
    stale = true;
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    const narrow = W < 800;
    const half = Math.tan(degToRad(camera.fov / 2));
    // On squarer screens the name moves up, clear of the label beneath it
    const lift = clamp((1.75 - camera.aspect) * 0.29, 0, 0.12);
    const solved = keys.map(({s}) => {
      // Leave room for the words: beside the work, or under it on a phone
      const k = Math.abs(s.side);
      const useW = narrow ? 0.94 : 1 - 0.4 * k;
      const useH = narrow ? 0.88 - 0.42 * k : 0.94;
      const d = Math.max(s.h / useH, s.w / (useW * camera.aspect)) / 2 / half;
      return {...s, d: Math.log(d), ox: narrow ? 0 : s.side * 0.2, oy: narrow ? k * 0.2 : s === OPENING ? lift : 0};
    });
    const ts = keys.map((k) => k.t);
    const f = CH.map((c) => pchip(ts, solved.map((s) => s[c])));
    sample = (t) => {
      const o = Object.fromEntries(CH.map((c, i) => [c, f[i](t)])) as ReturnType<typeof sample>;
      o.d = Math.exp(o.d);
      return o;
    };
    wake();
  }
  resize();
  addEventListener('resize', resize);
  // A picture lost while the page was away has to be drawn again
  document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextrestored', wake);

  /* ------------------------------ moving parts ------------------------------ */
  // While the name is written the camera drifts along with it. Every letter goes up, down and back again, so it follows
  // the pen's path averaged over a second or so: one slow sweep
  const written = (u: number) => smoothstep(u, 0.03, 0.97);
  const pen = Array.from({length: 97}, (_, i) => works.name.at(written(i / 96)));
  const sweep = (['x', 'y'] as const).map((c) =>
    pchip(
      Array.from({length: 13}, (_, i) => i / 12),
      Array.from({length: 13}, (_, i) => {
        let sum = 0;
        let all = 0;
        pen.forEach((p, j) => {
          const w = Math.exp(-(((j / 96 - i / 12) / 0.16) ** 2) / 2);
          sum += p[c] * w;
          all += w;
        });
        return sum / all;
      }),
    ),
  );
  const look = new THREE.Vector3();
  let beat = 0;
  let shadowsEvery = 2;

  // The view leans a little after the pointer while things move. The pointer alone never sets off drawing: that costs
  // as much as scrolling does
  const mouse = new THREE.Vector2(0, 0);
  const lean = new THREE.Vector2(0, 0);
  if (!calm && matchMedia('(hover: hover)').matches)
    addEventListener('pointermove', (e) => {
      mouse.set((e.clientX / W) * 2 - 1, 1 - (e.clientY / H) * 2);
    });

  let goal = 0;
  let now = -1;
  // A straight flight from the menu: where it left from, how far along it is (0 to 1), and for how long
  let flight: {view: ReturnType<typeof sample>; from: number; end: number; u: number; secs: number} | null = null;
  let view = sample!(0);
  let intro = calm ? 1 : 0;
  let haste = 0;
  let stopFn: (id: StopId | null) => void = () => {};
  let stop: StopId | null | undefined;
  let readFn: (id: StopId, u: number) => void = () => {};
  let readTo = 9;
  let patchesFn: (outlines: Map<StopId, string>, w: number, h: number) => void = () => {};
  let traced = '';
  const dot = new THREE.Vector3();
  function trace() {
    const outlines = new Map<StopId, string>();
    for (const id of ORDER) {
      const rim = works[id].patch?.rim;
      if (!rim) continue;
      const points = rim.map((p) => {
        dot.copy(p).project(camera);
        return `${(((dot.x + 1) / 2) * W).toFixed(1)},${(((1 - dot.y) / 2) * H).toFixed(1)}`;
      });
      outlines.set(id, points.join(' '));
    }
    const all = [...outlines.values()].join();
    if (all !== traced) patchesFn(outlines, W, H);
    traced = all;
  }

  const spanAt = (t: number) => spans.find((s) => t > s.from && t < s.to);
  const stopAt = (t: number) => (t < 0.012 ? 'hem' : (spanAt(t)?.id ?? null));

  function frame(dt: number) {
    const fresh = now < 0;
    const follow = 1 - Math.exp(-dt * 5.2);
    let eased = 1;
    if (flight) {
      const f = flight;
      f.u = Math.min(1, f.u + dt / f.secs);
      eased = f.u * f.u * f.u * (f.u * (f.u * 6 - 15) + 10);
      // Scrolling on the way moves where it lands
      f.end = lerp(f.end, goal, follow);
      now = lerp(f.from, f.end, eased);
    } else now = fresh || calm ? goal : lerp(now, goal, follow);
    if (Math.abs(now - goal) < 1e-5) now = goal;
    const settled = intro === 1 && !flight && now === goal;
    quiet = settled ? quiet + dt : 0;
    pulse = clamp(pulse + (quiet > PATIENCE ? -dt / 1.8 : dt / 0.8), 0, 1);
    if (!calm) swing((shared.uTime.value += dt * smoothstep(pulse, 0, 1)));
    // Scrolling on early hurries the writing along rather than cutting it off
    if (fresh && now > 0.012) intro = 1;
    haste = lerp(haste, now > 0.012 ? 1 : 0, 1 - Math.exp(-dt * 5));
    intro = Math.min(1, intro + dt * lerp(1 / 4.8, 1, haste));
    // Small steps, as when reading, do not count as moving
    const gap = Math.abs(now - goal);
    const want = intro === 1 && !flight && gap < (pace === 'still' ? 6e-3 : 3e-4) ? 'still' : 'moving';
    if (want !== pace) {
      const same = ratios[want] === ratios[pace];
      pace = want;
      count = ms = 0;
      if (!same) stale = true;
    }
    if (stale) sharpen();
    // The name is sewn in full detail; after that, anything on the move is drawn lighter
    lens.light = !calm && intro === 1 && (!!flight || pace === 'moving');
    lens.uniforms.uFade.value = calm ? 1 : smoothstep(intro, 0, 0.12);

    /* stitches */
    works.name.stitches.prog.value = calm ? 1 : written(intro);
    for (const a of acts) {
      const len = a.to - a.from;
      const p = clamp((now - a.from) / len, 0, 1);
      a.work.stitches.prog.value = p;
      // The patch lands while the thread is still on its way
      const land = a.work.patch ? clamp((now - a.from + len * 0.55) / (len * 0.6), 0, 1) : 0;
      if (a.work.patch && land !== a.land) {
        a.land = land;
        const e = 1 - (1 - land) ** 3;
        const {pivot, shadow, tilt} = a.work.patch;
        a.work.group.visible = shadow.visible = land > 0;
        a.work.group.position.set(pivot.x + (1 - e) * 2 * tilt, pivot.y + (1 - e) * 3, (1 - e) * 13);
        a.work.group.rotation.set((1 - e) * 0.9, (1 - e) * 0.7 * tilt, (1 - e) * 0.5 * tilt);
        a.work.group.updateMatrixWorld();
        (shadow.material as THREE.MeshBasicMaterial).opacity = 0.75 * e ** 4;
      } else if (!a.work.patch) a.work.group.visible = p > 0;
    }

    /* camera: near the cloth while the name is written, then on the rails */
    let c = sample(flight?.end ?? now);
    if (flight) {
      const {view: a} = flight;
      const b = c;
      c = Object.fromEntries(CH.map((k) => [k, lerp(a[k], b[k], eased)])) as typeof c;
    }
    view = c;
    const near = calm ? 0 : 1 - smootherstep(intro, 0.2, 1);
    const sway = Math.min(1, c.d / 30);
    lean.lerp(mouse, (1 - Math.exp(-dt * 6)) * smoothstep(pulse, 0, 1));
    const yaw = c.yaw + lean.x * 0.05 * sway;
    const pitch = c.pitch - lean.y * 0.04 * sway + near * 0.5;
    const d = c.d * (1 - near * 0.42);
    look.set(lerp(c.x, sweep[0](intro), near * 0.7), lerp(c.y, sweep[1](intro), near * 0.55), 0);
    look.z = fold(look.x, look.y);
    camera.position
      .set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(d)
      .add(look);
    // Never down through the desk
    const low = 3 - room.height(camera.position);
    if (low > -3) camera.position.addScaledVector(room.up, low > 3 ? low : (low + 3) ** 2 / 12);
    camera.up.set(Math.sin(c.roll), Math.cos(c.roll), 0);
    camera.lookAt(look);
    camera.setViewOffset(W, H, c.ox * W, c.oy * H, W, H);
    camera.updateMatrixWorld();
    lens.uniforms.uFocus.value = d;
    // Stepping back at the end, the whole bag is sharp
    const open = smoothstep(Math.abs(pitch) + Math.abs(yaw) * 0.4, 0.16, 0.7) * (1 - smoothstep(now, 0.94, 0.985));
    lens.uniforms.uOpen.value = open + 0.25;

    const reach = clamp(d * 0.62, 5, 62);
    sun.target.position.copy(look);
    // The light climbs as the bag comes into view, so its shadow falls short
    const up = smoothstep(now, 0.93, 0.985);
    sun.position.set(look.x - lerp(26, 22, up), look.y + lerp(24, 44, up), lerp(21, 32, up));
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
    if (Math.abs(sun.shadow.camera.top - reach) > reach * 0.04) {
      Object.assign(sun.shadow.camera, {left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 150});
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias = reach * 0.0016;
      sun.shadow.bias = -0.0004;
    }

    scale.screen = (H * ratios[pace]) / (2 * d * Math.tan(degToRad(camera.fov / 2)));
    scale.shadow = 1024 / reach;
    // Shadows keep up at half rate, at half the price, or less on the move and where even that is too much
    renderer.shadowMap.needsUpdate = beat++ % (lens.light ? 4 : shadowsEvery) === 0;
    lens.render(scene);
    if (import.meta.env.DEV) drawn = lens.drawn;

    // Labels passed on a flight stay put away; the one it is heading for comes up as it arrives
    const seen = flight ? flight.end : now;
    const span = spanAt(seen);
    const here = flight && flight.u < 0.72 ? null : stopAt(seen);
    if (here !== stop) stopFn((stop = here));
    if (here === 'hello') trace();
    const [r0, r1] = span?.read ?? [0, 0.01];
    if (here && !calm && now !== readTo) readFn(here, clamp((2 * (now - r0)) / (r1 - r0) - 1, -1.5, 1.5));
    readTo = now;
    if (flight?.u === 1) flight = null;
  }

  /* -------------- loop, with the resolution eased down on slow machines -------------- */
  let drawn = {};
  // Nearly everything here stays where it is put. What moves says so itself
  scene.updateMatrixWorld(true);
  scene.matrixWorldAutoUpdate = false;
  await lens.compile(scene);
  // Hand it all over to the graphics card now, not when each piece first comes into view
  const prints = new Set<THREE.Texture>();
  scene.traverse((o) => {
    const map = o instanceof THREE.Mesh && (o.material as THREE.MeshStandardMaterial).map;
    if (map) prints.add(map);
  });
  prints.add(weaveMap());
  for (const map of prints) {
    if (!map.isRenderTargetTexture) renderer.initTexture(map);
    await breathe();
  }
  // The closing view has everything in it. It is drawn once behind the curtain, then all starts over
  goal = now = intro = 1;
  frame(0);
  // And once the lighter way, so that is ready too
  lens.light = true;
  lens.render(scene);
  lens.blank();
  goal = beat = 0;
  now = -1;
  intro = calm ? 1 : 0;
  readTo = 9;
  stop = undefined;
  haste = 0;
  await breathe();
  last = performance.now();
  // Phones can settle on their width late and never say so, which would leave the picture stretched
  setInterval(() => {
    if (innerWidth !== W || innerHeight !== H) dispatchEvent(new Event('resize'));
  }, 500);
  function tick(t: number) {
    // No more than about 60 frames a second, however fast the screen is
    if (t < due - 1) return;
    due = Math.max(due, t - 16) + 16;
    const raw = t - last;
    last = t;
    frame(clamp(raw / 1000, 0, 0.05));
    if (quiet > PATIENCE && (calm || pulse === 0)) {
      resting = true;
      renderer.setAnimationLoop(null);
      return;
    }
    if (raw > 200 || ++count < 30) return;
    ms = lerp(ms || raw, raw, 0.04);
    // At rest a low frame rate hardly shows, but a soft picture does
    const limit = pace === 'still' ? 100 : 26;
    if (ms < limit || count < (pace === 'still' ? 40 : 90)) return;
    // Never drawn coarser than the screen's own plain pixels
    if (ratios[pace] > 1) {
      ratios[pace] = Math.max(1, ratios[pace] * 0.8);
      count = ms = 0;
      stale = true;
    } else shadowsEvery = 4;
  }
  renderer.setAnimationLoop(tick);
  if (import.meta.env.DEV) {
    const born = Math.round(performance.now());
    const gpuName = () => {
      const gl = renderer.getContext();
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
    };
    Object.assign(window, {
      stage: {
        renderer,
        scene,
        camera,
        ratios,
        sharpen,
        lens,
        /** Milliseconds the GPU really needs for one frame */
        cost: (n = 20) => {
          const gl = renderer.getContext();
          const px = new Uint8Array(4);
          const t = performance.now();
          for (let i = 0; i < n; i++) {
            frame(0.001);
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          }
          return +((performance.now() - t) / n).toFixed(1);
        },
        jump: (p: number) => {
          flight = null;
          goal = now = story(p);
          intro = 1;
          wake();
        },
        speed: () => ({gpu: gpuName(), born, sewn, ms, pace, light: lens.light, resting, frames: beat, ...ratios, ...drawn}),
      },
    });
  }

  return {
    to(p, snap) {
      goal = story(p);
      wake();
      if (snap) {
        flight = null;
        now = -1;
      }
    },
    fly(p) {
      const end = story(p);
      const on = flight && Math.abs(goal - end) < 1e-4;
      goal = end;
      wake();
      // Already there, or on the way there
      if (calm || now < 0 || on || (!flight && stop === stopAt(end))) return;
      const b = sample(end);
      const far = Math.hypot(b.x - view.x, b.y - view.y, b.d - view.d);
      flight = {view, from: now, end, u: 0, secs: clamp(1 + far / 90, 1.2, 1.9)};
    },
    onStop: (fn) => void (stopFn = fn),
    onRead: (fn) => void (readFn = fn),
    onPatches: (fn) => void (patchesFn = fn),
  };
}
