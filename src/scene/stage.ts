import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import type {PartId} from '../content';
import {PLACE, makeBoard} from './board';
import {DEMOS} from './demos';
import {FONT, type Demo} from './kit';

export type StopId = 'top' | PartId | 'about' | 'contact';

const at = (k: keyof typeof PLACE, y = 0.5, dz = 0) => new THREE.Vector3(PLACE[k][0], y, PLACE[k][1] + dz);

/** Where the camera looks in each section: centre, radius to fit, and angle. */
const STOPS: Record<StopId, {at: THREE.Vector3; r: number; yaw: number; pitch: number}> = {
  top: {at: new THREE.Vector3(1, 0, 0.5), r: 17.8, yaw: -0.4, pitch: 0.8},
  bloom: {at: at('bloom'), r: 4.9, yaw: -0.35, pitch: 0.85},
  ksm: {at: at('ksm'), r: 5.6, yaw: 0.28, pitch: 0.8},
  kube: {at: at('kube', 0.6, 0.9), r: 5.5, yaw: -0.3, pitch: 0.62},
  market: {at: at('market', 1.5), r: 5.2, yaw: 0.3, pitch: 0.42},
  portal: {at: at('portal', 0.7, 0.9), r: 4.8, yaw: -0.22, pitch: 0.55},
  about: {at: at('cpu'), r: 4.8, yaw: 0.4, pitch: 0.8},
  contact: {at: at('usb', 0.5, 1.2), r: 5.6, yaw: 0.55, pitch: 0.55},
};

export interface Stage {
  setProgress(p: number): void;
  setActive(on: boolean): void;
  run(id: PartId, action: string, arg: string | undefined, say: (s: string) => void): void;
  dispose(): void;
}

export async function createStage(canvas: HTMLCanvasElement, order: StopId[], calm: boolean): Promise<Stage> {
  // Text drawn into textures needs the font first
  await document.fonts.load(`800 40px ${FONT}`).catch(() => {});

  const renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true, powerPreference: 'high-performance'});
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  const sun = new THREE.DirectionalLight('#fff2d8', 2.6);
  sun.position.set(-14, 24, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {left: -24, right: 24, top: 20, bottom: -20, near: 1, far: 60});
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  scene.add(sun);

  // The page colour is the table; only the shadow is drawn
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 220),
    new THREE.ShadowMaterial({color: '#6b3d00', opacity: 0.34}),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.95;
  floor.receiveShadow = true;
  scene.add(floor);

  const board = makeBoard();
  scene.add(board.group);
  const demos = {} as Record<PartId, Demo>;
  const ids = Object.keys(DEMOS) as PartId[];
  for (const id of ids) {
    demos[id] = DEMOS[id]();
    demos[id].group.position.set(PLACE[id][0], 0, PLACE[id][1]);
    scene.add(demos[id].group);
  }

  const FOV = 30;
  const HALF = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 200);
  const view = {at: new THREE.Vector3(), r: 0, yaw: 0, pitch: 0};
  const aim = new THREE.Vector3();
  let progress = 0;
  let first = true;
  let w = 1;
  let h = 1;

  const resize = () => {
    w = canvas.clientWidth || innerWidth;
    h = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
  };
  resize();
  addEventListener('resize', resize);

  const pointer = new THREE.Vector2();
  const sway = new THREE.Vector2();
  const hit = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  const toyAt = (e: MouseEvent) => {
    ray.setFromCamera(hit.set((e.clientX / w) * 2 - 1, 1 - (e.clientY / h) * 2), camera);
    let o: THREE.Object3D | null = ray.intersectObjects(board.toys, true)[0]?.object ?? null;
    while (o && !o.userData.toy) o = o.parent;
    return o;
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    pointer.set((e.clientX / w) * 2 - 1, 1 - (e.clientY / h) * 2);
    canvas.style.cursor = toyAt(e) ? 'pointer' : '';
  };
  const onClick = (e: MouseEvent) => {
    const o = toyAt(e);
    if (!o) return;
    o.userData.v = 11;
    o.userData.spin = (Math.random() - 0.5) * 16;
  };
  addEventListener('pointermove', onMove);
  canvas.addEventListener('click', onClick);

  const placeCamera = (dt: number) => {
    const last = order.length - 1;
    const i = Math.min(last, Math.floor(progress));
    const a = STOPS[order[i]];
    const b = STOPS[order[Math.min(last, i + 1)]];
    const f = progress - i;
    const k = calm ? Math.round(f) : f * f * (3 - 2 * f);
    const mix = (x: number, y: number) => x + (y - x) * k;
    const s = first || calm ? 1 : 1 - Math.exp(-5.5 * dt);
    first = false;
    view.at.lerp(aim.lerpVectors(a.at, b.at, k), s);
    // Pull back mid-flight so the board reads between stops
    view.r += (mix(a.r, b.r) + (calm ? 0 : Math.sin(k * Math.PI) * 2.4) - view.r) * s;
    view.yaw += (mix(a.yaw, b.yaw) - view.yaw) * s;
    view.pitch += (mix(a.pitch, b.pitch) - view.pitch) * s;
    if (!calm) sway.lerp(pointer, 1 - Math.exp(-3 * dt));

    // Fit the part inside the area the text leaves free
    const narrow = innerWidth < 820;
    const freeW = narrow ? 1 : 0.62;
    const freeH = narrow ? 0.46 : 0.94;
    const dist = (view.r / HALF) * Math.max(1 / (freeW * camera.aspect), (narrow ? 0.62 : 0.8) / freeH);
    const yaw = view.yaw + sway.x * 0.07;
    const pitch = view.pitch + sway.y * 0.04;
    camera.position.set(
      view.at.x + dist * Math.sin(yaw) * Math.cos(pitch),
      view.at.y + dist * Math.sin(pitch),
      view.at.z + dist * Math.cos(yaw) * Math.cos(pitch),
    );
    camera.lookAt(view.at);
    const cx = 1 - freeW / 2;
    const cy = narrow ? 0.07 + freeH / 2 : 0.52;
    camera.setViewOffset(w, h, (0.5 - cx) * w, (0.5 - cy) * h, w, h);
  };

  let last = performance.now();
  let time = 0;
  let active = true;
  let built = calm ? 1 : 0;
  const frame = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!calm) time += dt;
    board.update(dt, time);
    for (const id of ids) demos[id].update(dt, time);
    // Opening: parts drop onto the board one after another
    if (built < 1) {
      built = Math.min(1, built + dt / 1.7);
      ids.forEach((id, i) => {
        const p = Math.min(1, Math.max(0, built * 2 - i * 0.2));
        demos[id].group.position.y = Math.pow(1 - p, 4) * 9;
        demos[id].group.scale.setScalar(Math.max(0.001, Math.min(1, p * 3)));
      });
    }
    placeCamera(dt);
    renderer.render(scene, camera);
  };
  const sync = () => {
    last = performance.now();
    renderer.setAnimationLoop(active && !document.hidden ? frame : null);
  };
  document.addEventListener('visibilitychange', sync);
  sync();

  return {
    setProgress(p) {
      progress = p;
      board.setPlug(p > order.length - 1.35 ? 1 : 0);
    },
    setActive(on) {
      active = on;
      if (on) resize();
      sync();
    },
    run: (id, action, arg, say) => demos[id].run(action, arg, say),
    dispose() {
      renderer.setAnimationLoop(null);
      removeEventListener('resize', resize);
      removeEventListener('pointermove', onMove);
      canvas.removeEventListener('click', onClick);
      document.removeEventListener('visibilitychange', sync);
      renderer.dispose();
    },
  };
}
