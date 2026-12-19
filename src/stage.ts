// The timeline: where the needle is, what it is sewing, and where the camera stands.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import type {StopId} from './content';
import {fold, initFabric, shared} from './fabric';
import {makeLens} from './lens';
import {EYE, UP, makeNeedle, makeTail} from './needle';
import {HAND, SPOT, makeQuilt, type SpotId, type Work} from './quilt';
import {pchip} from './stitch';

const {lerp, clamp, smoothstep, degToRad} = THREE.MathUtils;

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
const ORDER: Place[] = ['shaw', 'graviton', 'iicpc', 'deans', 'cpi', 'iitgn', 'bloom', 'watchdog', 'portal', 'kube', 'hello'];

const OPENING = shot(0, -0.1, 23, 14.6, 0, 0.12);
const VIEWS: Record<Place, Shot> = {
  shaw: spot('shaw', 15, 6, -0.22, 0.3, 0.03, 1),
  graviton: spot('graviton', 14.5, 7, 0.25, 0.28, -0.03, -1),
  iicpc: spot('iicpc', 8.4, 8.6, 0.28, 0.26, 0.04, -1),
  deans: spot('deans', 8.4, 7.4, -0.2, 0.34, -0.05, -1),
  cpi: spot('cpi', 7.8, 8, 0.24, 0.24, 0.05, -1),
  iitgn: shot(-5.7, -15.9, 13.4, 9.8, -0.16, 0.3, -0.02, 1),
  bloom: spot('bloom', 9.8, 9.8, -0.24, 0.26, 0.03, 1),
  watchdog: spot('watchdog', 9.8, 9.8, 0.2, 0.28, -0.04, 1),
  portal: spot('portal', 9.8, 9.8, -0.22, 0.24, 0.03, 1),
  kube: spot('kube', 9.8, 9.8, 0.22, 0.28, -0.03, 1),
  hello: shot(17.5, -21, 60, 59, 0, 0, 0, 1),
};

/** Scroll length in screens, and the scroll position where each stop rests. */
export const LENGTH = 15;
export const REST = {hem: 0} as Record<StopId, number>;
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

interface Act {
  from: number;
  to: number;
  work: Work;
}

export interface Stage {
  /** Scroll position, 0 to 1. Snap to start there rather than travel. */
  to(p: number, snap?: boolean): void;
  /** Called with the stop in view, or null while travelling */
  onStop(fn: (id: StopId | null) => void): void;
}

export async function createStage(canvas: HTMLCanvasElement, calm: boolean): Promise<Stage> {
  await document.fonts.load(`60px ${HAND}`, 'Hem');

  const renderer = new THREE.WebGLRenderer({canvas, powerPreference: 'high-performance'});
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  initFabric(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d9c6a4');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();

  // Low light from the side picks out every thread
  const sun = new THREE.DirectionalLight('#ffe9c8', 3.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 2.5;
  const rim = new THREE.DirectionalLight('#9fc4ff', 0.55);
  rim.position.set(30, -20, 14);
  scene.add(sun, sun.target, rim);

  const table = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({color: '#d9c6a4', roughness: 1}));
  table.position.z = -1;
  table.receiveShadow = true;
  scene.add(table);

  const t0 = performance.now();
  const {works, paths} = makeQuilt(scene);
  const sewn = performance.now() - t0;

  /* ---------------------------- timeline ---------------------------- */
  const acts: Act[] = [];
  const spans: {id: StopId; from: number; to: number}[] = [];
  const keys: {t: number; s: Shot}[] = [{t: 0, s: OPENING}, {t: 0.008, s: OPENING}];
  ORDER.forEach((id, n) => {
    const before = REST[n ? ORDER[n - 1] : 'hem'];
    const span = REST[id] - before;
    const last = id === 'hello';
    const a = before + (n ? span * 0.12 : 0.01);
    const b = before + span * (last ? 0.36 : 0.5);
    const c = last ? before + span * 0.66 : REST[id] - span * 0.1;
    acts.push({from: a, to: b, work: paths[id]}, {from: b, to: c, work: works[id]});
    spans.push(last ? {id, from: 0.98, to: 2} : {id, from: REST[id] - span * 0.24, to: REST[id] + span * 0.14});
    // Chase the needle, close and low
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
        {t: b, s: shot(17, -44, 15, 7, -0.3, 0.6, 0.06)},
        {t: c, s: shot(22, -44.3, 21, 9, 0.16, 0.38, -0.02)},
        {t: lerp(c, 1, 0.28), s: shot(41, -46, 11, 6, 0.4, 0.72, 0.1)},
        {t: 0.985, s: VIEWS.hello},
        {t: 1.001, s: VIEWS.hello},
      );
    } else {
      // Close on the stitches, then back off to read them
      const v = VIEWS[id];
      keys.push(
        {
          t: lerp(b, c, 0.22),
          s: {...v, w: v.w * 0.62, h: v.h * 0.62, yaw: v.yaw - 0.2 * lean, pitch: 0.62, roll: v.roll + 0.1 * lean, side: v.side * 0.55},
        },
        {t: REST[id] - span * 0.06, s: v},
        {t: REST[id] + span * 0.07, s: v},
      );
    }
  });

  const camera = new THREE.PerspectiveCamera(32, 1, 0.3, 260);
  const lens = makeLens(renderer, camera);
  const CH = ['x', 'y', 'd', 'yaw', 'pitch', 'roll', 'ox', 'oy'] as const;
  let sample: (t: number) => Record<(typeof CH)[number], number>;

  let ratio = Math.min(devicePixelRatio, 1.75);
  function resize() {
    const W = innerWidth;
    const H = innerHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(W, H, false);
    lens.size(W * ratio, H * ratio);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    const narrow = W < 800;
    const half = Math.tan(degToRad(camera.fov / 2));
    const solved = keys.map(({s}) => {
      // Leave room for the words: beside the work, or under it on a phone
      const k = Math.abs(s.side);
      const useW = narrow ? 0.94 : 1 - 0.4 * k;
      const useH = narrow ? 0.88 - 0.42 * k : 0.94;
      const d = Math.max(s.h / useH, s.w / (useW * camera.aspect)) / 2 / half;
      return {...s, d: Math.log(d), ox: narrow ? 0 : s.side * 0.2, oy: narrow ? k * 0.2 : 0};
    });
    const ts = keys.map((k) => k.t);
    const f = CH.map((c) => pchip(ts, solved.map((s) => s[c])));
    sample = (t) => {
      const o = Object.fromEntries(CH.map((c, i) => [c, f[i](t)])) as ReturnType<typeof sample>;
      o.d = Math.exp(o.d);
      return o;
    };
  }
  resize();
  addEventListener('resize', resize);

  /* ------------------------------ moving parts ------------------------------ */
  const needle = makeNeedle();
  const tail = makeTail();
  scene.add(needle, tail.mesh);
  const tip = new THREE.Vector3(...works.name.last, 0);
  const dir = new THREE.Vector3(1, 0, 0);
  const anchor = new THREE.Vector3();
  const look = new THREE.Vector3();
  const v = new THREE.Vector3();
  let gait = 0;
  let beat = 0;

  const mouse = new THREE.Vector2(0, 0);
  let pointed = false;
  let press = 0;
  if (!calm && matchMedia('(hover: hover)').matches)
    addEventListener('pointermove', (e) => {
      mouse.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      pointed = true;
      press = 0.34;
    });
  const ray = new THREE.Raycaster();
  const ground = new THREE.Plane(UP, 0);
  const hit = new THREE.Vector3();

  let goal = 0;
  let now = -1;
  let intro = calm ? 1 : 0;
  let stopFn: (id: StopId | null) => void = () => {};
  let stop: StopId | null | undefined;

  function frame(dt: number) {
    const fresh = now < 0;
    now = fresh || calm ? goal : lerp(now, goal, 1 - Math.exp(-dt * 5.2));
    if (Math.abs(now - goal) < 1e-5) now = goal;
    if (!calm) shared.uTime.value += dt;
    intro = now > 0.012 ? 1 : Math.min(1, intro + dt / 4.2);
    lens.uniforms.uFade.value = calm ? 1 : smoothstep(intro, 0, 0.12);

    /* stitches */
    const written = calm ? 1 : smoothstep(intro, 0.03, 0.97);
    works.name.stitches.prog.value = written;
    let sewing = works.name;
    let done = written;
    for (const a of acts) {
      const len = a.to - a.from;
      const p = clamp((now - a.from) / len, 0, 1);
      a.work.stitches.prog.value = p;
      if (a.work.patch) {
        // The patch lands while the needle is still on its way
        const land = clamp((now - a.from + len * 0.55) / (len * 0.6), 0, 1);
        const e = 1 - (1 - land) ** 3;
        const {pivot, shadow, tilt} = a.work.patch;
        a.work.group.visible = shadow.visible = land > 0;
        a.work.group.position.set(pivot.x + (1 - e) * 2 * tilt, pivot.y + (1 - e) * 3, (1 - e) * 13);
        a.work.group.rotation.set((1 - e) * 0.9, (1 - e) * 0.7 * tilt, (1 - e) * 0.5 * tilt);
        (shadow.material as THREE.MeshBasicMaterial).opacity = 0.75 * e ** 4;
      } else a.work.group.visible = p > 0;
      if (p > 0) {
        sewing = a.work;
        done = p;
      }
    }

    /* needle */
    const n = sewing.at(done);
    v.set(n.x - tip.x, n.y - tip.y, 0);
    const moved = v.length();
    const k = fresh || calm ? 1 : 1 - Math.exp(-dt * 13);
    if (moved > 0.015) dir.lerp(v.normalize(), Math.min(1, dt * 5)).normalize();
    tip.x = lerp(tip.x, n.x, k);
    tip.y = lerp(tip.y, n.y, k);
    gait += Math.min(moved * k, 0.5);
    const up = Math.abs(Math.sin(gait * 2.1));
    tip.z = fold(tip.x, tip.y) + n.lift - 0.06 + up * 0.55;
    needle.position.copy(tip);
    v.set(-dir.x * 0.8 + 0.35, -dir.y * 0.8 + 0.2, 0.62 - up * 0.2).normalize();
    needle.quaternion.setFromUnitVectors(UP, v);
    anchor.set(n.x - dir.x * 0.15, n.y - dir.y * 0.15, fold(n.x, n.y) + n.lift + 0.05);
    tail.update(v.multiplyScalar(EYE).add(tip), anchor, dir, sewing.color);

    /* camera: near the needle while the name is written, then on the rails */
    const c = sample(now);
    const near = calm ? 0 : 1 - smoothstep(intro, 0.45, 1);
    const sway = pointed ? Math.min(1, c.d / 30) : 0;
    const yaw = c.yaw + mouse.x * 0.05 * sway;
    const pitch = c.pitch - mouse.y * 0.04 * sway + near * 0.5;
    const d = c.d * (1 - near * 0.42);
    look.set(lerp(c.x, tip.x, near * 0.7), lerp(c.y, tip.y, near * 0.55), 0);
    look.z = fold(look.x, look.y) * 0.6;
    camera.position
      .set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(d)
      .add(look);
    camera.up.set(Math.sin(c.roll), Math.cos(c.roll), 0);
    camera.lookAt(look);
    camera.setViewOffset(innerWidth, innerHeight, c.ox * innerWidth, c.oy * innerHeight, innerWidth, innerHeight);
    camera.updateMatrixWorld();
    lens.uniforms.uFocus.value = d;
    lens.uniforms.uOpen.value = smoothstep(Math.abs(pitch) + Math.abs(yaw) * 0.4, 0.16, 0.7) + 0.25;

    /* the cloth gives under the pointer */
    ray.setFromCamera(mouse, camera);
    if (pointed && ray.ray.intersectPlane(ground, hit)) {
      const poke = shared.uPoke.value;
      const g = 1 - Math.exp(-dt * 7);
      poke.set(lerp(poke.x, hit.x, g), lerp(poke.y, hit.y, g), lerp(poke.z, press, g));
      press *= Math.exp(-dt * 0.9);
    }

    const reach = clamp(d * 0.62, 5, 46);
    sun.target.position.copy(look);
    sun.position.set(look.x - 26, look.y + 24, 21);
    if (Math.abs(sun.shadow.camera.top - reach) > reach * 0.04) {
      Object.assign(sun.shadow.camera, {left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 100});
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias = reach * 0.0016;
      sun.shadow.bias = -0.0004;
    }

    // Shadows keep up at half rate, at half the price
    renderer.shadowMap.needsUpdate = beat++ % 2 === 0;
    lens.render(scene);
    if (import.meta.env.DEV) drawn = lens.drawn;

    const here = now < 0.012 ? 'hem' : (spans.find((s) => now > s.from && now < s.to)?.id ?? null);
    if (here !== stop) stopFn((stop = here));
  }

  /* -------------- loop, with the resolution eased down on slow machines -------------- */
  // Let the driver build its shaders without freezing the page
  await renderer.compileAsync(scene, camera);
  let last = performance.now();
  let ms = 0;
  let drawn = {};
  let count = 0;
  renderer.setAnimationLoop((t) => {
    const raw = t - last;
    last = t;
    frame(clamp(raw / 1000, 0, 0.05));
    if (raw > 200 || ++count < 30) return;
    ms = lerp(ms || raw, raw, 0.04);
    if (ms > 26 && ratio > 0.8 && count > 90) {
      ratio = Math.max(0.8, ratio * 0.8);
      count = ms = 0;
      resize();
    }
  });
  if (import.meta.env.DEV) {
    const born = Math.round(performance.now());
    const gpuName = () => {
      const gl = renderer.getContext();
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
    };
    Object.assign(window, {
      stage: {
        renderer,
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
          goal = now = p;
          intro = 1;
        },
        speed: () => ({gpu: gpuName(), born, sewn, ms, ratio, ...drawn}),
      },
    });
  }

  return {
    to(p, snap) {
      goal = p;
      if (snap) now = -1;
    },
    onStop: (fn) => void (stopFn = fn),
  };
}
