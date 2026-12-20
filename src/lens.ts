// Renders the scene through a lens: shallow focus, a little vignette and grain.
import * as THREE from 'three';
import {shared} from './fabric';

export function makeLens(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
  const target = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    samples: 4,
    depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType),
  });
  const uniforms = {
    tC: {value: target.texture},
    tD: {value: target.depthTexture},
    uPx: {value: new THREE.Vector2()},
    uFocus: {value: 10},
    uNF: {value: new THREE.Vector2(camera.near, camera.far)},
    uMax: {value: 10},
    uOpen: {value: 1},
    uT: shared.uTime,
    uFade: {value: 1},
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tC, tD; uniform vec2 uPx, uNF; uniform float uFocus, uMax, uOpen, uT, uFade;
      float dist(vec2 u){
        float z = textureLod(tD, u, 0.).x*2. - 1.;
        return 2.*uNF.x*uNF.y/(uNF.y + uNF.x - z*(uNF.y - uNF.x));
      }
      float coc(float d){ return clamp(max(abs(d - uFocus)/d - .045, 0.)*3.4*uOpen, 0., 1.)*uMax; }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.98,78.23)))*43758.5); }
      void main(){
        vec3 sum = textureLod(tC, vUv, 0.).rgb; float n = 1.;
        float a = hash(gl_FragCoord.xy)*6.283;
        // Seen square on, everything is in focus and there is nothing to gather
        if (uOpen > .2501) {
          float d0 = dist(vUv), c0 = coc(d0);
          // Golden spiral: each sample counts only if its own blur reaches this pixel
          for (int i = 1; i < 25; i++) {
            float r = sqrt(float(i)/24.)*uMax; a += 2.39996;
            vec2 u = vUv + vec2(cos(a), sin(a))*r*uPx;
            float d = dist(u), c = coc(d);
            if (d > d0) c = min(c, c0*1.5);
            float w = smoothstep(r - 1., r + 1., c);
            sum += mix(sum/n, min(textureLod(tC, u, 0.).rgb, vec3(6.)), w); n += 1.;
          }
        }
        vec3 col = sum/n;
        vec2 q = vUv - .5;
        col *= 1. - dot(q,q)*.62;
        col += (hash(gl_FragCoord.xy + fract(uT)*61.) - .5)*.012;
        gl_FragColor = vec4(mix(vec3(.008,.0085,.01), col, uFade), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const flat = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  flat.add(quad);
  return {
    uniforms,
    drawn: {calls: 0, triangles: 0},
    size(w: number, h: number) {
      target.setSize(Math.round(w), Math.round(h));
      uniforms.uPx.value.set(1 / w, 1 / h);
      uniforms.uMax.value = Math.min(22, h * 0.013);
    },
    /** Builds every shader without blocking. They differ by where they draw, so the target must be set. */
    compile(scene: THREE.Scene) {
      renderer.setRenderTarget(target);
      const drawn = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      return Promise.all([drawn, renderer.compileAsync(flat, camera)]);
    },
    render(scene: THREE.Scene) {
      // Depth is only read to blur
      target.resolveDepthBuffer = uniforms.uOpen.value > 0.2501;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      this.drawn = {calls: renderer.info.render.calls, triangles: renderer.info.render.triangles};
      renderer.setRenderTarget(null);
      renderer.render(flat, camera);
    },
  };
}
