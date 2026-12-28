// The mirror at the top of the view: looks back up the hill at whatever is chasing you.
import * as THREE from 'three';
import { baseY, centerX } from './course.js';

const ASPECT = 2.75;
// where it sits in a view w by h, in CSS pixels from the view's top left
export function mirrorRect(w, h, split) {
  const mw = Math.round(Math.min(split ? Math.max(100, Math.min(w * 0.46, w - 216)) : w * 0.36, h * 0.235 * ASPECT, 380)), mh = Math.round(mw / ASPECT);
  return { x: Math.round((w - mw) / 2), y: 8, w: mw, h: mh };
}

export function createMirror(renderer) {
  const cam = new THREE.PerspectiveCamera(30, ASPECT, 0.3, 420), mid = new THREE.Vector3();
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { map: { value: null }, danger: { value: 0 }, px: { value: 1 } },
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D map; uniform float danger, px; varying vec2 v;
      const float A = ${ASPECT.toFixed(2)};
      // a wing mirror's outline: rounded, fuller at the outer end
      float shape(vec2 p, float grow){ p.y *= 1. + p.x * .055; vec2 b = vec2(A * .5 - .035, .465) + grow; float r = (p.x > 0. ? .30 : .20) + grow; vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
      void main(){
        vec2 p = (v - .5) * vec2(A, 1.); float out_ = shape(p, 0.), in_ = shape(p, -.062);
        float cover = 1. - smoothstep(-px, px, out_); if (cover <= 0.) discard;
        float bevel = clamp(-out_ / .062, 0., 1.), up = clamp(p.y * 1.1 + .5, 0., 1.);
        vec3 c = mix(vec3(.012, .014, .018), vec3(.10, .115, .14), up * sin(bevel * 3.14159)) + vec3(.35) * smoothstep(.75, 1., up) * exp(-pow((bevel - .45) * 6., 2.));
        c += vec3(2.2, .06, .10) * danger * exp(-pow((bevel - .82) * 9., 2.));
        float glass = 1. - smoothstep(-px, px, in_);
        if (glass > 0.) {
          vec2 q = (v - .5) * 1.10; q *= .93 + dot(q, q) * .22; // slightly convex
          vec3 m = texture2D(map, vec2(.5 - q.x, .5 + q.y)).rgb; // mirrored
          m = m * vec3(.95, .99, 1.0) + vec3(.030, .034, .040) * smoothstep(.25, .0, abs(p.x * .55 + p.y - .30)) ; m *= mix(.45, 1., smoothstep(0., -.10, in_));
          m += vec3(.9, .02, .05) * danger * smoothstep(-.16, 0., in_) * .8;
          c = mix(c, m, glass);
        }
        gl_FragColor = vec4(c, cover);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const flat = new THREE.Scene(), ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); flat.add(quad);
  const glasses = [];
  return {
    camera: cam,
    // look back over this rider's shoulder; closer in when the danger is far, so it can always be read
    aim(view, gap) {
      const s = view.s + 0.4, back = Math.max(14, Math.min(46, gap * 0.8)), k = Math.max(0, Math.min(1, (gap - 14) / 60));
      cam.position.set(centerX(s) + view.d * 0.8, Math.max(view.y, baseY(s)) + 2.75, -s);
      mid.set(centerX(s - back) * 0.9 + centerX(s) * 0.1 + view.d * 0.25, baseY(s - back) + 3.4 + (1 - k) * 0.6, -(s - back)); cam.lookAt(mid);
      cam.fov = 30 - k * 9; cam.updateProjectionMatrix();
      return cam;
    },
    // render the scene into pane i's glass
    draw(i, w, h, scene) {
      const g = glasses[i] ||= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 });
      if (g.width !== w || g.height !== h) g.setSize(w, h);
      const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(g); renderer.render(scene, cam); renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = auto; g.drawn = true;
    },
    // lay it over the finished picture. x and y are from the bottom left, as WebGL counts
    show(i, x, y, w, h, danger) {
      if (!glasses[i]?.drawn) return;
      mat.uniforms.map.value = glasses[i].texture; mat.uniforms.danger.value = danger; mat.uniforms.px.value = 0.9 / (h * renderer.getPixelRatio());
      const clear = renderer.autoClear; renderer.autoClear = false;
      renderer.setRenderTarget(null); renderer.setViewport(x, y, w, h); renderer.render(flat, ortho); renderer.autoClear = clear;
    },
    forget() { for (const g of glasses) if (g) g.drawn = false; },
  };
}
