// Particles, ambient snow, speed lines and the glow post-process.
import * as THREE from 'three';

export function createParticles(scene, max, additive) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max);
  const vel = new Float32Array(max * 3), life = new Float32Array(max), ttl = new Float32Array(max), grav = new Float32Array(max), base = new Float32Array(max);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('tint', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { scale: { value: 500 } },
    vertexShader: `attribute float size; attribute vec4 tint; varying vec4 c; uniform float scale;
      void main(){ c = tint; vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix*mv;
        gl_PointSize = min(size * scale / max(1.0,-mv.z), 90.0); c.a *= smoothstep(0.8, 4.5, -mv.z); }`,
    fragmentShader: `varying vec4 c; void main(){ float d = length(gl_PointCoord-0.5)*2.0; if(d>1.0) discard;
      gl_FragColor = vec4(c.rgb, c.a*(1.0-d*d));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  let next = 0;
  return {
    mat,
    emit(x, y, z, vx, vy, vz, s, seconds, color, alpha, gravity = 9) {
      const i = next; next = (next + 1) % max;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
      col[i * 4] = color.r; col[i * 4 + 1] = color.g; col[i * 4 + 2] = color.b;
      base[i] = alpha; size[i] = s; life[i] = ttl[i] = seconds; grav[i] = gravity;
    },
    update(dt) {
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) { col[i * 4 + 3] = 0; size[i] = 0; continue; }
        life[i] -= dt;
        vel[i * 3 + 1] -= grav[i] * dt;
        for (let k = 0; k < 3; k++) { pos[i * 3 + k] += vel[i * 3 + k] * dt; vel[i * 3 + k] *= 1 - 1.4 * dt; }
        col[i * 4 + 3] = base[i] * Math.max(0, life[i] / ttl[i]);
      }
      geo.attributes.position.needsUpdate = geo.attributes.tint.needsUpdate = geo.attributes.size.needsUpdate = true;
    },
    clear() { life.fill(0); this.update(0); },
  };
}

// Snowfall that wraps around whichever camera is drawing it.
export function createSnow(scene, count) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) pos[i] = Math.random() * 40;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, cam: { value: new THREE.Vector3() }, scale: { value: 500 }, tint: { value: new THREE.Color(0xc0d8ff) }, fall: { value: 2 }, wind: { value: 0 }, sizeMul: { value: 1 } },
    vertexShader: `uniform float time; uniform vec3 cam; uniform float scale, fall, wind, sizeMul;
      void main(){ vec3 p = position;
        p.y -= time*fall*(1.0 + fract(position.x*7.3)); p.x += sin(time*0.7 + position.y)*1.2 + time*wind*(0.7 + fract(position.z*5.7)*0.6);
        p = mod(p - cam + 20.0, 40.0) - 20.0 + cam;
        vec4 mv = viewMatrix * vec4(p,1.); gl_Position = projectionMatrix*mv;
        gl_PointSize = clamp((0.05 + fract(position.z*3.1)*0.07) * sizeMul * scale / -mv.z, 0.0, 11.0); }`,
    fragmentShader: 'uniform vec3 tint; void main(){ float d=length(gl_PointCoord-0.5)*2.0; if(d>1.0) discard; gl_FragColor=vec4(tint,0.8*(1.0-d));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  });
  const p = new THREE.Points(geo, mat);
  p.frustumCulled = false;
  scene.add(p);
  mat.setWeather = w => {
    const u = mat.uniforms;
    u.tint.value.setHex(w.color); u.fall.value = w.fall; u.wind.value = w.wind; u.sizeMul.value = w.size;
    geo.setDrawRange(0, Math.round(count * w.amount));
    mat.blending = w.glow ? THREE.AdditiveBlending : THREE.NormalBlending; mat.needsUpdate = true;
  };
  return mat;
}

export function createSpeedLines(scene) {
  const N = 70;
  const pos = new Float32Array(N * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  scene.add(lines);
  const seeds = Array.from({ length: N }, () => [Math.random() * Math.PI * 2, 0.55 + Math.random() * 0.8, Math.random()]);
  return {
    update(camera, amount, time) {
      lines.visible = amount > 0.02;
      if (!lines.visible) return;
      mat.opacity = Math.min(0.3, amount * 0.36);
      lines.position.copy(camera.position);
      lines.quaternion.copy(camera.quaternion);
      const h = Math.tan(camera.fov * Math.PI / 360);
      seeds.forEach(([a, rad, off], i) => {
        const u = (time * 1.8 + off) % 1;
        const z = -(14 - u * 11);
        const rx = Math.cos(a) * rad * h * camera.aspect * 9, ry = Math.sin(a) * rad * h * 9;
        pos.set([rx, ry, z, rx, ry, z - 0.6 - amount * 2.2], i * 6);
      });
      geo.attributes.position.needsUpdate = true;
    },
    hide() { lines.visible = false; },
  };
}

// Small bloom: bright pass, two blurs, composite with a vignette.
export function createGlow(renderer) {
  const quadScene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  quadScene.add(quad);
  const vs = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy,0.,1.); }';
  const make = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
  const bright = make(`uniform sampler2D map; varying vec2 v;
    void main(){ vec3 c = texture2D(map,v).rgb; float l = max(c.r,max(c.g,c.b)); gl_FragColor = vec4(c * smoothstep(1.05,2.1,l),1.); }`, { map: { value: null } });
  const blur = make(`uniform sampler2D map; uniform vec2 dir; varying vec2 v;
    void main(){ vec3 c = texture2D(map,v).rgb*0.227;
      c += (texture2D(map,v+dir*1.385).rgb + texture2D(map,v-dir*1.385).rgb)*0.316;
      c += (texture2D(map,v+dir*3.231).rgb + texture2D(map,v-dir*3.231).rgb)*0.070;
      gl_FragColor = vec4(c,1.); }`, { map: { value: null }, dir: { value: new THREE.Vector2() } });
  const comp = make(`uniform sampler2D map; uniform sampler2D b1; uniform sampler2D b2; uniform float strength; uniform float mblur; uniform int split; varying vec2 v;
    void main(){ vec3 base = texture2D(map,v).rgb;
      if (mblur > 0.001) { // streak outwards from the middle of each view, leaving it sharp
        vec2 mid = split == 1 ? vec2(v.x < 0.5 ? 0.25 : 0.75, 0.55) : split == 2 ? vec2(0.5, v.y < 0.5 ? 0.27 : 0.77) : vec2(0.5, 0.55);
        vec2 ray = (v - mid) * (split > 0 ? 2.0 : 1.0);
        vec2 st = ray * mblur * smoothstep(0.12, 0.6, length(ray)) * (split > 0 ? 0.5 : 1.0) * 0.012;
        for (int i = 1; i <= 4; i++) base += texture2D(map, v - st * float(i)).rgb;
        base /= 5.0;
      }
      vec3 c = base + (texture2D(b1,v).rgb*0.65 + texture2D(b2,v).rgb*0.85)*strength;
      vec2 q = v - 0.5; c *= 1.0 - dot(q,q)*0.45;
      gl_FragColor = vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, { map: { value: null }, b1: { value: null }, b2: { value: null }, strength: { value: 1 }, mblur: { value: 0 }, split: { value: 0 } });

  const opt = { type: THREE.HalfFloatType, depthBuffer: false };
  const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: matchMedia('(pointer: coarse)').matches ? 2 : 4 });
  const half = new THREE.WebGLRenderTarget(2, 2, opt), halfB = new THREE.WebGLRenderTarget(2, 2, opt);
  const qA = new THREE.WebGLRenderTarget(1, 1, opt), qB = new THREE.WebGLRenderTarget(1, 1, opt);
  let w = 0, h = 0;

  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(quadScene, cam); };
  const blurInto = (src, tmp, dst, tw, th) => {
    blur.uniforms.map.value = src.texture; blur.uniforms.dir.value.set(1 / tw, 0); pass(blur, tmp);
    blur.uniforms.map.value = tmp.texture; blur.uniforms.dir.value.set(0, 1 / th); pass(blur, dst);
  };
  return {
    target: main,
    resize(width, height) {
      w = width; h = height;
      main.setSize(w, h);
      const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1), qw = Math.max(1, w >> 3), qh = Math.max(1, h >> 3);
      half.setSize(hw, hh); halfB.setSize(hw, hh); qA.setSize(qw, qh); qB.setSize(qw, qh);
    },
    composite(mblur = 0, split = 0) {
      comp.uniforms.mblur.value = mblur; comp.uniforms.split.value = split;
      bright.uniforms.map.value = main.texture; pass(bright, halfB);
      blurInto(halfB, half, halfB, w >> 1, h >> 1);
      blur.uniforms.map.value = halfB.texture; blur.uniforms.dir.value.set(0, 0); pass(blur, qA);
      blurInto(qA, qB, qA, w >> 3, h >> 3);
      comp.uniforms.map.value = main.texture; comp.uniforms.b1.value = halfB.texture; comp.uniforms.b2.value = qA.texture;
      pass(comp, null);
    },
  };
}
