/** Show effects: LED strips, video walls, sky beams, floor gobos and stage pyrotechnics. All animated on the GPU. */
import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { type LightRig, NOISE, patch } from './lit';

/** Runtime level of the light show, shared by every effect of one landmark. */
export interface ShowUniforms {
  uBeam: { value: number };
}

/** LED tubes: vertex colour = hue, uv.y = metres along the strip, aFx.x = how strongly the chase shows. */
export function stripMaterial(rig: LightRig): THREE.Material {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  patch(m, 'strip|', (s) => {
    Object.assign(s.uniforms, { uBeat: rig.u.uBeat, uShow: rig.u.uShow, uNight: rig.u.uNight });
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'attribute vec4 aFx;\nvarying vec2 vSUv;\nvarying float vCh;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSUv = uv; vCh = aFx.x;');
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'varying vec2 vSUv;\nvarying float vCh;\nuniform float uBeat;\nuniform float uShow;\nuniform float uNight;\nvoid main() {')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float w = pow(.5 + .5 * sin(vSUv.y * .42 - uBeat * 5.), 5.);
        float d = vSUv.y * 2.2;
        float bulbs = mix(1., .55 + .9 * smoothstep(.5, .1, abs(fract(d) - .5)), 1. - smoothstep(.2, .6, fwidth(d)));
        float lum = mix(.42, 1.15, uNight) + vCh * w * uShow * 1.9;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .96, .88), .1 + .45 * w * uShow * vCh) * lum * bulbs;`);
  });
  return m;
}

/**
 * Video wall. uv spans the panel; aFx = (channel, aspect, -, -) with channel 0 Garantido, 1 Caprichoso, 2 neutral.
 * Art is sampled from the sign atlas: `rects` holds text strip and mascot face per channel.
 */
export function screenMaterial(rig: LightRig, atlas: THREE.Texture, rects: { text: THREE.Vector4[]; face: THREE.Vector4[] }): THREE.Material {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  patch(m, 'screen|', (s) => {
    Object.assign(s.uniforms, {
      uAtlas: { value: atlas }, uText: { value: rects.text }, uFace: { value: rects.face },
      uTime: rig.u.uTime, uBeat: rig.u.uBeat, uShow: rig.u.uShow, uNight: rig.u.uNight,
    });
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'attribute vec4 aFx;\nvarying vec2 vSUv;\nvarying vec2 vCh;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSUv = uv; vCh = aFx.xy;');
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', /* glsl */ `
        varying vec2 vSUv; varying vec2 vCh;
        uniform sampler2D uAtlas; uniform vec4 uText[3]; uniform vec4 uFace[3];
        uniform float uTime, uBeat, uShow, uNight;
        float hs(float n) { return fract(sin(n * 91.7) * 4375.5); }
        float heart(vec2 p) { p.x = abs(p.x); p.y += .1; p.y -= sqrt(p.x) * .42; return length(p * vec2(.92, 1.)) - .36; }
        float star(vec2 p) {
          float a = atan(p.x, p.y); a = mod(a + .6283, 1.2566) - .6283; p = length(p) * vec2(cos(a), abs(sin(a)));
          vec2 q = vec2(.46, 0.), r = vec2(.17, .124), e = r - q, w = p - q;
          return length(w - e * clamp(dot(w, e) / dot(e, e), 0., 1.)) * -sign(e.x * w.y - e.y * w.x);
        }
        vec3 content(vec2 p, float asp, int ch, float mode, float t) {
          vec3 A = ch == 0 ? vec3(.75, .015, .02) : ch == 1 ? vec3(.01, .09, .72) : vec3(.85, .3, .02);
          vec3 Bc = ch == 0 ? vec3(1., .85, .75) : ch == 1 ? vec3(.75, .92, 1.) : vec3(1., .85, .3);
          float r = length(p), an = atan(p.y, p.x);
          vec3 c = A * (.18 + .25 * step(.5, fract(an * 2.5465 + t * .18)));
          float shape = ch == 0 ? heart(p) : ch == 1 ? star(p) : min(heart(p + vec2(asp * .24, 0.)), star(p - vec2(asp * .24, 0.)));
          if (mode < .5) {
            float beat = 1. + .16 * pow(.5 + .5 * sin(t * 5.), 3.);
            float d = ch == 2 ? min(heart((p + vec2(asp * .24, 0.)) / beat), star((p - vec2(asp * .24, 0.)) / beat)) : (ch == 0 ? heart(p / beat) : star(p / beat));
            c += A * .8 * smoothstep(.06, 0., abs(fract(d * 3. - t * .7) - .5)) * step(0., d);
            c = mix(c, Bc, smoothstep(.02, -.01, d));
            c = mix(c, A * 1.3, smoothstep(.02, -.01, d + .07));
          } else if (mode < 1.5) {
            vec4 R = uText[ch];
            float tw = (R.z - R.x) / (R.w - R.y) * .62;
            float u = fract((p.x + t * .55) / tw);
            float v = p.y / .62 + .5;
            float k = v > 0. && v < 1. ? texture2D(uAtlas, vec2(mix(R.x, R.z, u), mix(R.y, R.w, v))).r : 0.;
            c = mix(A * (.22 + .2 * step(.42, abs(p.y))), Bc * 1.1, smoothstep(.45, .75, k));
          } else if (mode < 2.5) {
            float n = floor(asp * 9.), b = floor((p.x / asp + .5) * n);
            float h = (.18 + .8 * pow(abs(sin(t * (2.1 + hs(b) * 3.7) + hs(b + 9.) * 6.3)), 1.6)) * (.62 + .38 * sin(b / n * 3.14159));
            float y = p.y + .5;
            float on = step(y, h) * step(.16, fract((p.x / asp + .5) * n)) * step(.22, fract(y * 13.));
            c = mix(c * .4, mix(A * 1.4, mix(vec3(1., .75, .1), Bc, step(.75, y)), smoothstep(.3, .75, y)), on);
          } else {
            vec4 R = uFace[ch];
            vec2 q = p / (.94 + .04 * sin(t * 4.)) + .5;
            vec4 f = q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1. ? texture2D(uAtlas, vec2(mix(R.x, R.z, q.x), mix(R.y, R.w, q.y))) : vec4(0.);
            c = mix(c * 1.5, pow(f.rgb, vec3(1.)), step(.02, dot(f.rgb, vec3(1.))));
          }
          return c;
        }
        void main() {`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float asp = vCh.y;
        int ch = int(vCh.x + .5);
        vec2 px = vSUv * vec2(asp, 1.) * 54.;
        vec2 cell = (floor(px) + .5) / 54.;
        float fine = 1. - smoothstep(.25, .75, max(fwidth(px.x), fwidth(px.y)));
        vec2 p = mix(vSUv * vec2(asp, 1.), cell, fine) - .5 * vec2(asp, 1.);
        float T = uTime * .17 + vCh.x * 1.37;
        float wipe = smoothstep(.0, .12, fract(T) - .1 * hs(floor(cell.y * 18.)));
        float m0 = mod(floor(T), 4.), m1 = mod(m0 + 3., 4.);
        vec3 col = content(p, asp, ch, wipe > .5 ? m0 : m1, uTime);
        float dot_ = smoothstep(.72, .3, length(fract(px) - .5) * 1.25);
        col *= mix(1., .35 + 1.15 * dot_, fine);
        diffuseColor.rgb = col * mix(.85, 1.5 + uShow * .8, uNight) + .012;`);
  });
  return m;
}

export interface BeamSpec {
  p: [number, number, number];
  yaw: number;
  pitch: number;
  sweep: number;
  color: number;
  len?: number;
  spread?: number;
  speed?: number;
}

/** Volumetric light cones that sweep on their own. One draw call for all of them. */
export function beams(list: BeamSpec[], rig: LightRig, show: ShowUniforms): THREE.Mesh {
  const cone = new THREE.CylinderGeometry(1, 0, 1, 16, 3, true).translate(0, 0.5, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(cone.getIndex());
  g.setAttribute('position', cone.getAttribute('position'));
  g.instanceCount = list.length;
  const rng = new Rng(77);
  const base = new Float32Array(list.length * 4), dir = new Float32Array(list.length * 4), col = new Float32Array(list.length * 4);
  const c = new THREE.Color();
  list.forEach((b, i) => {
    base.set([...b.p, b.len ?? 60], i * 4);
    dir.set([b.yaw, b.pitch, b.sweep, rng.range(0, 6.28)], i * 4);
    c.set(b.color);
    col.set([c.r, c.g, c.b, b.speed ?? 1], i * 4);
  });
  g.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 4));
  g.setAttribute('aDir', new THREE.InstancedBufferAttribute(dir, 4));
  g.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 4));
  const spread = (list[0]?.spread ?? 0.055).toFixed(4);
  const m = new THREE.ShaderMaterial({
    uniforms: { uBeat: rig.u.uBeat, uBeam: show.uBeam },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aBase, aDir, aCol;
      uniform float uBeat;
      varying vec3 vCol; varying float vY; varying vec3 vN; varying vec3 vP; varying vec3 vAx;
      void main() {
        float t = uBeat * .55 * aCol.w;
        float yaw = aDir.x + aDir.z * sin(t + aDir.w), pit = aDir.y + aDir.z * .55 * cos(t * .83 + aDir.w * 1.7);
        vec3 d = vec3(cos(pit) * sin(yaw), sin(pit), cos(pit) * cos(yaw));
        vec3 r = normalize(cross(d, abs(d.y) > .95 ? vec3(1,0,0) : vec3(0,1,0)));
        vec3 u = cross(r, d);
        float rad = .32 + position.y * aBase.w * ${spread};
        vec3 n = r * position.x / max(position.y, .001) + u * position.z / max(position.y, .001);
        if (position.y < .001) n = r;
        vec3 wp = aBase.xyz + d * position.y * aBase.w + n * rad;
        // A camera standing inside the cone would see the whole screen tinted: fade that beam out.
        vec3 c = cameraPosition - aBase.xyz;
        float along = clamp(dot(c, d), 0., aBase.w), rc = .32 + along * ${spread};
        float inside = 1. - smoothstep(rc, rc * 2. + 3., length(c - d * along));
        vN = n; vP = wp; vAx = d; vY = position.y; vCol = aCol.rgb * (1. - .9 * inside);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uBeat, uBeam;
      varying vec3 vCol; varying float vY; varying vec3 vN; varying vec3 vP; varying vec3 vAx;
      ${NOISE}
      void main() {
        vec3 V = normalize(cameraPosition - vP);
        vec3 W = normalize(V - vAx * dot(V, vAx));
        float edge = pow(abs(dot(normalize(vN), W)), 3.2);
        float fall = pow(1. - vY, 1.6) * .9 + .9 * exp(-vY * 34.);
        float haze = .55 + .75 * n3(vP * .16 + vec3(uBeat * .4, -uBeat * .2, 0.));
        gl_FragColor = vec4(vCol * edge * fall * haze * uBeam * .38 * smoothstep(1., 12., distance(cameraPosition, vP)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return mesh;
}

/** Moving pools of light with heart and star gobos, projected on a flat floor. */
export function floorGobos(ring: [number, number][], rig: LightRig, show: ShowUniforms): THREE.Mesh {
  const g = new THREE.ShapeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, z))));
  const m = new THREE.ShaderMaterial({
    uniforms: { uBeat: rig.u.uBeat, uBeam: show.uBeam, uShow: rig.u.uShow },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, 0., position.y, 1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 vP; uniform float uBeat, uBeam, uShow;
      float heart(vec2 p) { p.x = abs(p.x); p.y += .1; p.y -= sqrt(p.x) * .42; return length(p * vec2(.92, 1.)) - .36; }
      float star(vec2 p) {
        float a = atan(p.x, p.y); a = mod(a + .6283, 1.2566) - .6283; p = length(p) * vec2(cos(a), abs(sin(a)));
        vec2 q = vec2(.46, 0.), r = vec2(.17, .124), e = r - q, w = p - q;
        return length(w - e * clamp(dot(w, e) / dot(e, e), 0., 1.)) * -sign(e.x * w.y - e.y * w.x);
      }
      void main() {
        vec3 c = vec3(0.);
        for (int i = 0; i < 6; i++) {
          float f = float(i), s = mod(f, 2.) < .5 ? -1. : 1.;
          float t = uBeat * (.3 + f * .05) + f * 2.1;
          vec2 o = vec2(s * (11. + 9. * sin(t)), 24. * cos(t * .8 + f));
          vec2 q = (vP - o) / (6.5 + 1.5 * sin(f * 3.));
          float a = .35 * sin(t * .7); q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
          float d = f < 4. ? (s < 0. ? heart(vec2(-q.x, q.y)) : star(q)) : length(q) - .55;
          vec3 k = f < 4. ? (s < 0. ? vec3(1., .07, .05) : vec3(.05, .28, 1.)) : vec3(1., .72, .25);
          c += k * smoothstep(.022, -.022, d) * .5 + k * .1 * exp(-4.5 * max(d, 0.));
        }
        float r = length(vP - vec2(0., 0.));
        c += vec3(1., .78, .4) * .3 * exp(-r * r / 60.);
        gl_FragColor = vec4(c * uBeam, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 2;
  return mesh;
}

/** Cold-spark fountains and smoke jets around the stage. */
export function pyro(jets: { p: [number, number, number]; color: number; smoke?: boolean; scale?: number }[], rig: LightRig): THREE.Mesh {
  const per = 46;
  const n = jets.length * per;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = n;
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4), size = new Float32Array(n);
  const rng = new Rng(5);
  const c = new THREE.Color();
  jets.forEach((j, k) => {
    c.set(j.color);
    for (let i = 0; i < per; i++) {
      const smoke = j.smoke || i % 9 === 0;
      size[k * per + i] = j.scale ?? 1;
      a.set([...j.p, rng.next()], (k * per + i) * 4);
      b.set([c.r, c.g, c.b, (smoke ? 1 : 0) + rng.range(0, 0.98)], (k * per + i) * 4);
    }
  });
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4));
  g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4));
  g.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: rig.u.uTime, uShow: rig.u.uShow },
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute vec4 aA, aB; attribute float aSize; uniform float uTime, uShow;
      varying vec4 vC; varying vec2 vQ; varying float vS;
      float h(float n) { return fract(sin(n * 78.233) * 43758.5453); }
      void main() {
        float smoke = floor(aB.w), r = fract(aB.w);
        float life = smoke > .5 ? 2.6 : .95;
        float k = uTime / life + aA.w, t = fract(k), n = floor(k) + aA.w * 17.;
        float pulse = smoothstep(.35, .6, uShow) * smoothstep(-.2, .5, sin(uTime * 1.1 + aA.x * .35));
        float ang = h(n) * 6.283, sp = h(n + 3.);
        vec3 vel = vec3(cos(ang) * sp * (smoke > .5 ? 1.6 : 3.2), smoke > .5 ? 7. + 4. * r : 12. + 8. * r, sin(ang) * sp * (smoke > .5 ? 1.6 : 3.2));
        float s = t * life;
        vec3 p = aA.xyz + (vel * s * (smoke > .5 ? (1. - .3 * t) : 1.) + vec3(0., smoke > .5 ? 0. : -7.5 * s * s, 0.)) * aSize;
        vec4 mv = viewMatrix * vec4(p, 1.);
        if (smoke > .5) {
          float z = (.8 + 4.2 * t) * aSize;
          mv.xy += vec2(position.x, position.y - .5) * z * 2.;
          vC = vec4(aB.rgb * .55 + .08, .15 * (1. - t) * smoothstep(0., .2, t) * pulse);
        } else {
          vec3 vv = mat3(viewMatrix) * (vel + vec3(0., -15. * s, 0.));
          vec2 d = normalize(vv.xy + 1e-4), o = vec2(-d.y, d.x);
          mv.xy += (o * position.x * .085 + d * (position.y - .5)) * mix(.45, 1., aSize);
          vC = vec4(mix(vec3(1., .82, .45), aB.rgb, t) * 1.25, (1. - t) * smoothstep(0., .16, t) * pulse);
        }
        vQ = position.xy + vec2(0., -.5); vS = smoke;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vC; varying vec2 vQ; varying float vS;
      void main() {
        float d = vS > .5 ? smoothstep(.5, .05, length(vQ)) : smoothstep(.5, .1, abs(vQ.x)) * smoothstep(.5, .2, abs(vQ.y));
        float a = vC.a * d;
        gl_FragColor = vec4(vC.rgb * a, vS > .5 ? a : 0.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return mesh;
}
