// Renders the scene through a lens: shallow focus, a little vignette and grain.
import * as THREE from 'three';
import {shared} from './fabric';

// Every solid thing writes how near it is (1/distance) into the picture's unused alpha.
// That is all the blur needs, and far cheaper than handing over the depth buffer.
THREE.ShaderChunk.opaque_fragment += '\n#ifdef OPAQUE\ngl_FragColor.a = gl_FragCoord.w;\n#endif';

/** Builds every shader `scene` needs to be drawn into `target`, without holding the page up. */
export function ready(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null, scene: THREE.Object3D, camera: THREE.Camera, within?: THREE.Scene): Promise<unknown> {
  renderer.setRenderTarget(target);
  const done = renderer.compileAsync(scene, camera, within);
  renderer.setRenderTarget(null);
  return done;
}

/** The blur is measured in squares this many pixels wide. */
const SQUARE = 8;
const BLUR = /* glsl */ `
      uniform float uFocus, uMax, uOpen;
      float coc(float near){ return clamp(max(abs(1. - uFocus*near) - .045, 0.)*3.4*uOpen, 0., 1.)*uMax; }`;

export function makeLens(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
  const film = (samples: number) => new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType, samples, resolveDepthBuffer: false});
  const target = film(4);
  // A lighter one for when everything moves. Both are kept, so changing over costs nothing
  const quick = film(2);
  const uniforms = {
    tC: {value: target.texture},
    uPx: {value: new THREE.Vector2()},
    uFocus: {value: 10},
    uMax: {value: 10},
    uOpen: {value: 1},
    uT: shared.uTime,
    uFade: {value: 1},
    tM: {value: null as THREE.Texture | null},
  };
  const screen = (fragmentShader: string) =>
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    });

  // How blurred anything gets, square by square. Where nothing is, the lens has nothing to gather
  const tile = () => new THREE.WebGLRenderTarget(4, 4, {depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter});
  const [most, spread] = [tile(), tile()];
  const measure = screen(/* glsl */ `
    uniform sampler2D tC;${BLUR}
    void main(){
      ivec2 o = ivec2(gl_FragCoord.xy)*${SQUARE}, end = textureSize(tC, 0) - 1;
      float lo = 1e4, hi = 0.;
      for (int y = 0; y < ${SQUARE}; y++) for (int x = 0; x < ${SQUARE}; x++) {
        float z = texelFetch(tC, min(o + ivec2(x, y), end), 0).a;
        lo = min(lo, z); hi = max(hi, z);
      }
      // The nearest or the farthest point is the most blurred
      gl_FragColor = vec4(max(coc(lo), coc(hi))/uMax + 1./255.);
    }`);
  const widen = screen(/* glsl */ `
    uniform sampler2D tM; uniform float uMax;
    void main(){
      ivec2 o = ivec2(gl_FragCoord.xy), end = textureSize(tM, 0) - 1;
      int k = int(ceil(uMax/${SQUARE}.));
      float m = 0.;
      for (int y = -k; y <= k; y++) for (int x = -k; x <= k; x++) m = max(m, texelFetch(tM, clamp(o + ivec2(x, y), ivec2(0), end), 0).x);
      gl_FragColor = vec4(m);
    }`);
  const mat = screen(/* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tC, tM; uniform vec2 uPx; uniform float uT, uFade;${BLUR}
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.98,78.23)))*43758.5); }
      void main(){
        vec4 here = textureLod(tC, vUv, 0.); vec3 sum = here.rgb; float n = 1.;
        float a = hash(gl_FragCoord.xy)*6.283;
        // Seen square on, everything is in focus and there is nothing to gather
        if (uOpen > .2501) {
          float c0 = coc(here.a);
          float m = texelFetch(tM, ivec2(vUv*vec2(textureSize(tC, 0)))/${SQUARE}, 0).x*uMax + 1.;
          // Golden spiral: each sample counts only if its own blur reaches this pixel
          for (int i = 1; i < 25; i++) {
            float r = sqrt(float(i)/24.)*uMax; a += 2.39996;
            // No blur round here reaches further
            if (r > m) break;
            vec2 u = vUv + vec2(cos(a), sin(a))*r*uPx;
            vec4 there = textureLod(tC, u, 0.);
            float c = coc(there.a);
            if (there.a < here.a) c = min(c, c0*1.5);
            float w = smoothstep(r - 1., r + 1., c);
            sum += mix(sum/n, min(there.rgb, vec3(6.)), w); n += 1.;
          }
        }
        vec3 col = sum/n;
        vec2 q = vUv - .5;
        col *= 1. - dot(q,q)*.62;
        col += (hash(gl_FragCoord.xy + fract(uT)*61.) - .5)*.012;
        gl_FragColor = vec4(mix(vec3(.008,.0085,.01), col, uFade), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`);
  // Stand-ins for the plain shadow materials three.js keeps to itself
  const shadowy = [THREE.BackSide, THREE.DoubleSide].map((side) => new THREE.MeshDepthMaterial({side}));
  const flat = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  flat.add(quad);
  const pass = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
    quad.material = m;
    renderer.setRenderTarget(to);
    renderer.render(flat, camera);
  };
  return {
    uniforms,
    drawn: {calls: 0, triangles: 0},
    /** Draw the lighter way, for now */
    light: false,
    /** `part` is how much of the size is enough while moving */
    size(w: number, h: number, part: number) {
      target.setSize(Math.round(w), Math.round(h));
      quick.setSize(Math.round(w * part), Math.round(h * part));
      for (const t of [most, spread]) t.setSize(Math.ceil(target.width / SQUARE), Math.ceil(target.height / SQUARE));
      uniforms.uPx.value.set(1 / w, 1 / h);
      uniforms.uMax.value = Math.min(22, h * 0.013);
    },
    /** Builds every shader without blocking. They differ by where they draw, so each needs its own target. */
    compile(scene: THREE.Scene) {
      const using = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
        quad.material = m;
        return ready(renderer, to, flat, camera);
      };
      // Those that draw shadows are never found in the scene itself
      const casters = new THREE.Group();
      const seen = new Set<string>();
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || !o.castShadow) return;
        const m = o.customDepthMaterial ?? (o.material.side === THREE.DoubleSide ? shadowy[1] : shadowy[0]);
        const key = `${m.uuid} ${Object.keys(o.geometry.attributes)}`;
        if (seen.has(key)) return;
        seen.add(key);
        const stand = new THREE.Mesh(o.geometry, m);
        stand.receiveShadow = o.receiveShadow;
        casters.add(stand);
      });
      return Promise.all([ready(renderer, target, scene, camera), ready(renderer, most, casters, camera, scene), using(measure, most), using(widen, most), using(mat, null)]);
    },
    /** Covers the screen with the dark that the picture fades in from */
    blank() {
      uniforms.uFade.value = 0;
      pass(mat, null);
    },
    render(scene: THREE.Scene) {
      const blur = uniforms.uOpen.value > 0.2501;
      const to = this.light ? quick : target;
      uniforms.tC.value = to.texture;
      renderer.setRenderTarget(to);
      renderer.render(scene, camera);
      this.drawn = {calls: renderer.info.render.calls, triangles: renderer.info.render.triangles};
      if (blur) {
        pass(measure, most);
        uniforms.tM.value = most.texture;
        pass(widen, spread);
        uniforms.tM.value = spread.texture;
      }
      pass(mat, null);
    },
  };
}
