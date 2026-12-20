// Where the bag stands: a slim cement table against a bare concrete wall, in the light of a window.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {FLOOR, FOOT, LEAN} from './bag';
import {OVERLAY} from './fabric';
import {fuse} from './fuse';
import {ready} from './lens';

/** The wall, behind the bag's foot */
const WALL = -34;
/** The front edge of the desk */
const EDGE = 84;
/** The window's light comes from here */
const LIGHT = new THREE.Vector3(-22, 44, 32);

const NOISE = /* glsl */ `
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
float vn(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(h2(i), h2(i + vec2(1.,0.)), f.x), mix(h2(i + vec2(0.,1.)), h2(i + vec2(1.,1.)), f.x), f.y);
}
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a*vn(p); p = p*2.03 + 17.3; a *= .5; } return s; }`;

/** Draws a texture once, on the graphics card. `body` sets `vec3 col` (linear) from `vec2 p`, in world units. */
async function bake(renderer: THREE.WebGLRenderer, px: [number, number], size: [number, number], body: string): Promise<THREE.Texture> {
  const target = new THREE.WebGLRenderTarget(px[0], px[1], {generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false});
  const t = target.texture;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
  t.anisotropy = 8;
  const mat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 vUv;${NOISE}\nvoid main(){ vec2 p = vUv*vec2(${size[0].toFixed(1)}, ${size[1].toFixed(1)}); vec3 col; ${body} gl_FragColor = vec4(col, 1.); }`,
    depthTest: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const eye = new THREE.Camera();
  await ready(renderer, target, quad, eye);
  renderer.setRenderTarget(target);
  renderer.render(quad, eye);
  renderer.setRenderTarget(null);
  mat.dispose();
  quad.geometry.dispose();
  return t;
}

/** Window light falling across a surface: bright through the panes, dimmer behind the bars. */
function sunlit(mat: THREE.MeshStandardMaterial, key: string, more = '') {
  const l = LIGHT.clone().normalize();
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix*vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vAt;
         float bar(float x, float half_, float soft){ return smoothstep(half_ - soft, half_ + soft, abs(x)); }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         // Follow the light back to the plane of the bag's front
         vec2 w = vAt.xy - vec2(${(l.x / l.z).toFixed(4)}, ${(l.y / l.z).toFixed(4)})*vAt.z;
         w -= vec2(6., 14.);
         w.x += w.y*.1;
         float pane = (1. - bar(w.x, 68., 2.4))*(1. - bar(w.y, 98., 2.4));
         pane *= bar(w.x, 1.9, 1.5)*bar(abs(w.y) - 33., 1.7, 1.5);
         diffuseColor.rgb *= mix(vec3(.56, .58, .63), vec3(1.1, 1.09, 1.06), pane);${more}`,
      );
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** A soft dark patch, for where things touch. */
function smudge(): THREE.CanvasTexture {
  const el = document.createElement('canvas');
  el.width = el.height = 128;
  const c = el.getContext('2d')!;
  c.filter = 'blur(10px)';
  c.fillRect(28, 28, 72, 72);
  return new THREE.CanvasTexture(el);
}

const lathe = (pts: [number, number][], round = 48) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), round);

const std = (color: string, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({color, roughness, metalness});
const put = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
};

/** A puzzle cube, left half solved with its top layer mid turn. Stands on its origin. */
function puzzle(): THREE.Group {
  const g = new THREE.Group();
  const S = 3.7;
  const black = std('#141416', 0.45);
  const [W, Y, R, O, B, G] = ['#f4f1e8', '#f6c915', '#b00d1c', '#ee6a1c', '#1748a8', '#0f8f4a'].map((c) => std(c, 0.55));
  const cubie = new RoundedBoxGeometry(S - 0.06, S - 0.06, S - 0.06, 3, 0.36);
  const tile = new THREE.Shape();
  const [h, r] = [S * 0.41, 0.5];
  for (const [x, y, a] of [[h - r, h - r, 0], [r - h, h - r, 1], [r - h, r - h, 2], [h - r, r - h, 3]]) tile.absarc(x, y, r, (a * Math.PI) / 2, ((a + 1) * Math.PI) / 2, false);
  const sticker = new THREE.ExtrudeGeometry(tile, {depth: 0.03, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 5});
  // Front, right and top, row by row from the top left
  const faces: [THREE.Material[], THREE.Euler, (u: number, v: number) => THREE.Vector3][] = [
    [[G, W, R, R, R, B, R, R, Y], new THREE.Euler(), (u, v) => new THREE.Vector3(u, v, 1)],
    [[O, B, W, G, B, B, W, B, B], new THREE.Euler(0, Math.PI / 2, 0), (u, v) => new THREE.Vector3(1, v, -u)],
    [[Y, W, B, W, W, G, W, O, W], new THREE.Euler(-Math.PI / 2, 0, 0), (u, v) => new THREE.Vector3(u, 1, -v)],
    [[G, Y, O, G, G, R, G, G, W], new THREE.Euler(0, -Math.PI / 2, 0), (u, v) => new THREE.Vector3(-1, v, u)],
  ];
  const layers = [-1, 0, 1].map((y) => {
    const l = new THREE.Group();
    l.position.y = S * (y + 1.5);
    for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) put(l, cubie, black, x * S, 0, z * S);
    g.add(l);
    return l;
  });
  for (const [mats, turn, at] of faces)
    mats.forEach((m, i) => {
      const u = (i % 3) - 1;
      const v = 1 - Math.floor(i / 3);
      const p = at(u, v);
      const out = new THREE.Vector3(0, 0, 1).applyEuler(turn).multiplyScalar(S / 2 - 0.05);
      const t = put(layers[p.y + 1], sticker, m, p.x * S + out.x, out.y, p.z * S + out.z);
      t.rotation.copy(turn);
    });
  layers[2].rotation.y = -0.34;
  return g;
}

/** The face of the handheld: everything that is printed on it, and its screen. */
function handheldPrint(W: number, H: number): THREE.CanvasTexture {
  const k = 48;
  const el = document.createElement('canvas');
  el.width = W * k;
  el.height = H * k;
  const c = el.getContext('2d')!;
  c.scale(k, k);
  c.fillStyle = '#cbc6b8';
  c.fillRect(0, 0, W, H);
  // Grooves along the top
  c.fillStyle = '#a5a092';
  c.fillRect(0, 1.35, W, 0.12);
  for (const x of [1.5, W - 1.62]) c.fillRect(x, 0, 0.12, 1.4);
  // The bezel, with its one big corner
  c.fillStyle = '#5c5d6b';
  c.beginPath();
  c.roundRect(1.2, 2.4, W - 2.4, 9.8, [0.6, 0.6, 2.2, 0.6]);
  c.fill();
  c.fillStyle = '#8e1735';
  c.fillRect(1.7, 3.02, W - 3.4, 0.12);
  c.fillStyle = '#2c3f8f';
  c.fillRect(1.7, 3.34, W - 3.4, 0.12);
  c.fillStyle = '#5c5d6b';
  c.fillRect(4.2, 2.9, 7.6, 0.7);
  c.fillStyle = '#d5d2c8';
  c.font = '600 0.46px Arial, sans-serif';
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.fillText('DOT MATRIX WITH STEREO SOUND', 8, 3.26, 7.2);
  c.font = '600 0.38px Arial, sans-serif';
  c.fillText('BATTERY', 2.35, 7.7, 1.5);
  c.fillStyle = '#ff3b30';
  c.beginPath();
  c.arc(2.35, 6.9, 0.22, 0, 7);
  c.fill();
  // The screen: 40 dots by 36, in four greens
  const [sx, sy, d] = [3.6, 4.1, 0.2];
  const dot = (x: number, y: number, w: number, h: number, shade: string) => {
    c.fillStyle = shade;
    c.fillRect(sx + x * d, sy + y * d, w * d + 0.004, h * d + 0.004);
  };
  const greens = ['#9fb31f', '#86a01c', '#3f6a2c', '#14391a'];
  dot(0, 0, 40, 36, greens[0]);
  const draw = (rows: string[], x: number, y: number, shade: string, size = 1) =>
    rows.forEach((row, j) => [...row].forEach((ch, i) => ch === '#' && dot(x + i * size, y + j * size, size, size, shade)));
  const hem = ['#.#.###.#...#', '#.#.#...##.##', '###.##..#.#.#', '#.#.#...#...#', '#.#.###.#...#'];
  draw(hem, 8, 6, greens[1], 2);
  draw(hem, 7, 5, greens[3], 2);
  // A little car on a road
  draw(['....##......', '...####.....', '.##########.', '############', '.##......##.'], 14, 21, greens[3]);
  dot(0, 27, 40, 1, greens[2]);
  for (let x = 1; x < 40; x += 6) dot(x, 30, 3, 1, greens[2]);
  dot(0, 33, 40, 3, greens[1]);
  c.fillStyle = 'rgba(20, 40, 10, .13)';
  for (let i = 0; i <= 40; i++) c.fillRect(sx + i * d, sy, 0.025, 36 * d);
  for (let i = 0; i <= 36; i++) c.fillRect(sx, sy + i * d, 40 * d, 0.025);
  // Letters by the buttons
  c.fillStyle = '#39407c';
  c.font = '700 0.62px Arial, sans-serif';
  c.fillText('B', 10.3, 18.1);
  c.fillText('A', 13.3, 17);
  c.font = '700 0.44px Arial, sans-serif';
  for (const [t, x] of [['SELECT', 5.35], ['START', 8.15]] as const) {
    c.save();
    c.translate(x + 0.25, 21.75);
    c.rotate(-0.42);
    c.fillText(t, 0, 0);
    c.restore();
  }
  // Speaker slots
  c.lineCap = 'round';
  c.lineWidth = 0.3;
  c.strokeStyle = '#6f6b60';
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.moveTo(9.9 + i * 0.78, 23.5 - i * 0.02);
    c.lineTo(11.1 + i * 0.78, 20.9 - i * 0.02);
    c.stroke();
  }
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A grey handheld from 1989. Stands on its origin, its back at z = 0. */
function gameboy(): THREE.Group {
  const g = new THREE.Group();
  const [W, H, D] = [16, 26, 4.6];
  const outline = new THREE.Shape();
  const b = 0.22;
  const corner = (x: number, y: number, r: number, a: number) => outline.absarc(x, y, r, (a * Math.PI) / 2, ((a + 1) * Math.PI) / 2, false);
  const [w, top, low] = [W / 2 - b, H - b, b];
  corner(w - 0.7, top - 0.7, 0.7, 0);
  corner(0.7 - w, top - 0.7, 0.7, 1);
  corner(0.7 - w, low + 0.7, 0.7, 2);
  corner(w - 3, low + 3, 3, 3);
  const shell = new THREE.ExtrudeGeometry(outline, {depth: D - b * 2, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 14});
  put(g, shell, std('#cbc6b8', 0.5), 0, 0, b);
  const front = new THREE.ShapeGeometry(outline, 14);
  const [p, uv] = [front.attributes.position, front.attributes.uv];
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H);
  put(g, front, new THREE.MeshStandardMaterial({map: handheldPrint(W, H), roughness: 0.42}), 0, 0, D + 0.02);
  // Positions on the face, measured from its top left
  const on = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0) => put(g, geo, mat, x - W / 2, H - y, D + z);
  const black = std('#222327', 0.4);
  on(new RoundedBoxGeometry(4.6, 1.5, 0.9, 3, 0.2), black, 3.7, 16.4, 0.25);
  on(new RoundedBoxGeometry(1.5, 4.6, 0.9, 3, 0.2), black, 3.7, 16.4, 0.25);
  const red = std('#9a1a45', 0.3);
  for (const [x, y] of [[10.3, 16.6], [13.3, 15.5]]) on(lathe([[1.1, 0], [1.05, 0.3], [0.8, 0.46], [0, 0.5]], 32).rotateX(Math.PI / 2), red, x, y);
  const grey = std('#85827a', 0.6);
  for (const x of [5.35, 8.15]) on(new THREE.CapsuleGeometry(0.28, 1.2, 6, 14), grey, x, 21, 0.05).rotation.z = -Math.PI / 2 + 0.42;
  return g;
}

/** Adds the room, and returns how high a point stands above the desk. */
export async function makeRoom(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  // The bag keeps its own upright axes and the room tilts instead: so it leans
  const room = new THREE.Group();
  room.position.set(0, FLOOR, FOOT);
  room.rotation.x = LEAN;
  scene.add(room);

  /* ------------------------------ desk and wall ------------------------------ */
  // Cement, cast in big panels: cloudy, with fine pits where air was caught
  const cement = (light: string, dark: string, seams: string) => `
    float big = fbm(p*.02 + fbm(p*.028)*1.5), mid = fbm(p*.11 + big*2.5);
    col = mix(${dark}, ${light}, smoothstep(.2, .8, big*.75 + mid*.3));
    col *= .95 + .1*fbm(p*.9);
    vec2 cell = floor(p*.55), at = fract(p*.55) - .5 - (vec2(h2(cell), h2(cell + 7.)) - .5)*.7;
    col *= 1. - .4*step(.93, h2(cell + 31.))*(1. - smoothstep(.05, .16, length(at)));
    ${seams}`;
  const [slab, concrete] = await Promise.all([
    bake(renderer, [2048, 1024], [210, 118], cement('vec3(.43, .425, .415)', 'vec3(.30, .297, .29)', '')),
    bake(renderer, [2048, 1024], [240, 120], cement('vec3(.53, .525, .515)', 'vec3(.37, .367, .36)', `
    // A seam between panels, and the holes the moulds were tied through
    vec2 panel = vec2(120., 120.), q = mod(p + vec2(60., 0.), panel);
    float seam = min(min(q.x, panel.x - q.x), min(q.y, panel.y - q.y));
    col *= .5 + .5*smoothstep(.12, .4, seam);
    col *= 1. + .12*(h2(floor((p + vec2(60., 0.))/panel)) - .5);
    vec2 hole = abs(q - panel*.5) - 36.;
    float e = length(hole);
    col *= 1. - .5*(1. - smoothstep(1.45, 1.75, e));
    col *= 1. + .05*smoothstep(1.7, 1.95, e)*(1. - smoothstep(1.95, 2.5, e));`)),
  ]);

  // Desk: the top rolls over its front edge. Seen from below there is nothing
  const R = 0.5;
  const THICK = 4;
  const profile: [number, number][] = [[WALL, 0], [EDGE - R, 0]];
  for (let i = 1; i <= 6; i++) profile.push([EDGE - R + Math.sin((i / 6) * (Math.PI / 2)) * R, Math.cos((i / 6) * (Math.PI / 2)) * R - R]);
  profile.push([EDGE, -THICK]);
  const top = new THREE.PlaneGeometry(1, 1, 1, profile.length - 1);
  let run = 0;
  profile.forEach(([z, y], i) => {
    if (i) run += Math.hypot(z - profile[i - 1][0], y - profile[i - 1][1]);
    for (const k of [0, 1]) {
      const x = k ? 240 : -240;
      top.attributes.position.setXYZ(i * 2 + k, x, y, z);
      top.attributes.uv.setXY(i * 2 + k, x / 210 + 0.37, run / 118);
    }
  });
  top.computeVertexNormals();
  const desk = put(room, top, sunlit(new THREE.MeshStandardMaterial({map: slab, roughness: 0.6}), 'desk'));
  desk.castShadow = false;
  desk.renderOrder = 1;

  const face = new THREE.PlaneGeometry(900, 620);
  const fuv = face.attributes.uv;
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, (fuv.getX(i) * 900) / 240 + 0.26, (fuv.getY(i) * 620) / 120 + 0.22);
  const wall = put(room, face, sunlit(new THREE.MeshStandardMaterial({map: concrete, roughness: 0.85}), 'wall', `
         // Under the desk
         diffuseColor.rgb *= mix(.22, 1., smoothstep(-.5, .5, vAt.y - (${(FLOOR - WALL * -Math.sin(LEAN)).toFixed(2)})));`), 0, 150, WALL);
  wall.castShadow = false;
  wall.renderOrder = 1;
  // The floor, far down past the edge of the desk
  const ground = put(room, new THREE.PlaneGeometry(900, 500).rotateX(-Math.PI / 2), std('#55534f', 0.9), 0, -120, 200);
  ground.castShadow = ground.receiveShadow = false;
  ground.renderOrder = 1;

  /* ------------------- hardly any light gets in where things touch ------------------- */
  const dark = new THREE.MeshBasicMaterial({map: smudge(), color: '#0d0d0f', opacity: 0.8, ...OVERLAY});
  const touch = (x: number, z: number, w: number, d: number, turn = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.5, d * 1.5).rotateX(-Math.PI / 2), dark);
    m.position.set(x, 0.05, z);
    m.rotation.y = turn;
    m.renderOrder = 2;
    room.add(m);
  };
  touch(0, -5, 48, 22);
  touch(0, WALL, 480, 5);
  const behind = new THREE.Mesh(new THREE.PlaneGeometry(74, 100), dark);
  behind.position.set(1, 36, WALL + 0.1);
  behind.renderOrder = 2;
  room.add(behind);

  /* ------------------------------ things on the desk ------------------------------ */
  const handheld = gameboy();
  fuse(handheld);
  // Resting against the wall, like the bag
  handheld.position.set(-50.5, 0, -25.4);
  handheld.rotation.set(-0.2, 0.12, 0, 'YXZ');
  room.add(handheld);
  touch(-50.5, -24, 16, 5, 0.12);

  const cube = puzzle();
  fuse(cube);
  cube.position.set(-37, 0, 25);
  cube.rotation.y = 0.62;
  room.add(cube);
  touch(-37, 25, 11.5, 11.5, 0.62);

  room.updateMatrixWorld(true);
  const up = new THREE.Vector3(0, Math.cos(LEAN), Math.sin(LEAN));
  return {
    up,
    height: (p: THREE.Vector3) => (p.y - FLOOR) * up.y + (p.z - FOOT) * up.z,
  };
}
