import * as THREE from 'three';
import { GLSL_COMMON, rng, uniforms, WIND_DIR } from './shared';
import { toWorld } from './layout';
import { makeLeafParticleTexture } from './textures';

/** Wind-borne leaves that wrap around the camera so the air is never empty. */
export function buildLeaves(count: number) {
  const r = rng(555);
  const seed = new Float32Array(count * 4);
  const par = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    seed[i * 4] = r();
    seed[i * 4 + 1] = r();
    seed[i * 4 + 2] = r();
    seed[i * 4 + 3] = r();
    par[i * 4] = 0.055 + r() * 0.075;
    par[i * 4 + 1] = r();
    par[i * 4 + 2] = r();
    par[i * 4 + 3] = r();
  }
  const quad = new THREE.BufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3));
  quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  quad.setIndex([0, 1, 2, 1, 3, 2]);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.setAttribute('uv', quad.attributes.uv);
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.setAttribute('aParams', new THREE.InstancedBufferAttribute(par, 4));
  geo.instanceCount = count;

  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms({
      uMap: { value: makeLeafParticleTexture() },
      uBox: { value: new THREE.Vector3(34, 8, 34) },
      uCam: { value: new THREE.Vector3() },
    }),
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform vec3 uBox;
      uniform vec3 uCam;
      attribute vec4 aSeed;
      attribute vec4 aParams;
      varying vec2 vUv;
      varying vec3 vTint;
      varying vec3 vToP;
      void main(){
        vec3 p = aSeed.xyz * uBox;
        float sp = 2.4 + aSeed.w*3.4;
        p.xz += uWindDir * uTime * sp * (0.7 + 0.6*uWindStrength);
        p.y += sin(uTime*(0.7 + aParams.z) + aParams.y*6.283)*0.55 - uTime*0.16*(0.4 + aSeed.w);
        p.xz += vec2(sin(uTime*0.9 + aParams.y*12.0), cos(uTime*0.7 + aParams.y*7.0)) * 0.9;
        p = mod(p - uCam + uBox*0.5, uBox) - uBox*0.5 + uCam;
        p.y = max(p.y, 0.12);
        float a = uTime*(2.2 + aParams.z*4.5) + aParams.y*20.0;
        vec3 q = position * aParams.x * vec3(1.7, 1.0, 1.0);
        float ca = cos(a), sa = sin(a);
        q.xy = mat2(ca, -sa, sa, ca) * q.xy;
        float cb = cos(a*0.7), sb = sin(a*0.7);
        q.yz = mat2(cb, -sb, sb, cb) * q.yz;
        vec3 pos = p + q;
        vUv = uv;
        vec3 g1 = vec3(0.36, 0.55, 0.20);
        vec3 g2 = vec3(0.62, 0.74, 0.26);
        vec3 g3 = vec3(0.80, 0.52, 0.30);
        vTint = aParams.w < 0.12 ? g3 : mix(g1, g2, aParams.w);
        vToP = pos - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform sampler2D uMap;
      varying vec2 vUv;
      varying vec3 vTint;
      varying vec3 vToP;
      void main(){
        vec4 t = texture2D(uMap, vUv);
        if (t.a < 0.5) discard;
        vec3 c = vTint * mix(0.75, 1.15, vUv.x);
        gl_FragColor = vec4(applyFog(c, vToP), 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.layers.set(1);
  return mesh;
}

interface RibbonSpec {
  s: number;
  d: number;
  h: number;
  len: number;
  curl: number;
  period: number;
  phase: number;
  width: number;
  /** 0 = travel along the wind, 1 = travel against it */
  flip?: number;
}

/** Thin white wind lines with a loop-the-loop, drawn on as they travel. */
export function buildWindRibbons() {
  const specs: RibbonSpec[] = [
    { s: 5.2, d: -5.4, h: 1.05, len: 9.5, curl: 0.2, period: 3.4, phase: 0.0, width: 0.015 },
    { s: 6.6, d: -2.6, h: 0.85, len: 7.0, curl: 0.0, period: 4.3, phase: 0.45, width: 0.013 },
    { s: 13.5, d: -2.2, h: 1.25, len: 8.0, curl: 0.2, period: 4.0, phase: 0.2, width: 0.014 },
    { s: 19.5, d: 0.4, h: 1.0, len: 8.5, curl: 0.0, period: 3.7, phase: 0.62, width: 0.013 },
    { s: 26.0, d: -2.4, h: 1.45, len: 7.5, curl: 0.2, period: 4.6, phase: 0.1, width: 0.014 },
    { s: 32.5, d: 0.8, h: 1.15, len: 8.5, curl: 0.18, period: 3.9, phase: 0.5, width: 0.013 },
    { s: 38.5, d: -1.4, h: 1.6, len: 7.5, curl: 0.0, period: 4.4, phase: 0.3, width: 0.013 },
    { s: 44.5, d: 1.6, h: 1.3, len: 8.5, curl: 0.2, period: 3.6, phase: 0.75, width: 0.014 },
  ];

  const pos: number[] = [];
  const tan: number[] = [];
  const info: number[] = [];
  const width: number[] = [];
  const idx: number[] = [];
  const dir = new THREE.Vector3(WIND_DIR.x, 0, WIND_DIR.y).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const origin = new THREE.Vector3();
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();

  for (const sp of specs) {
    toWorld(sp.s, sp.d, sp.h, origin);
    // centre the ribbon on its anchor so it sweeps through the frame
    origin.addScaledVector(dir, -sp.len * 0.5);
    const pts: THREE.Vector3[] = [];
    const N1 = 16;
    const loopAt = 0.52;
    for (let i = 0; i <= N1; i++) {
      const u = (i / N1) * loopAt;
      pts.push(origin.clone().addScaledVector(dir, u * sp.len));
    }
    if (sp.curl > 0) {
      const c0 = pts[pts.length - 1];
      const NL = 40;
      for (let i = 1; i <= NL; i++) {
        const th = (i / NL) * Math.PI * 2;
        pts.push(c0.clone().addScaledVector(dir, sp.curl * Math.sin(th)).addScaledVector(up, sp.curl * (1 - Math.cos(th))));
      }
    }
    const N2 = 16;
    for (let i = 1; i <= N2; i++) {
      const u = loopAt + (i / N2) * (1 - loopAt);
      pts.push(origin.clone().addScaledVector(dir, u * sp.len));
    }
    // resample by arc length so u is uniform
    const cum: number[] = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const total = cum[cum.length - 1];
    const M = 170;
    const sampled: THREE.Vector3[] = [];
    for (let i = 0; i <= M; i++) {
      const target = (i / M) * total;
      let k = 1;
      while (k < cum.length - 1 && cum[k] < target) k++;
      const f = (target - cum[k - 1]) / Math.max(1e-5, cum[k] - cum[k - 1]);
      sampled.push(pts[k - 1].clone().lerp(pts[k], f));
    }
    const base = pos.length / 3;
    for (let i = 0; i <= M; i++) {
      const a = sampled[Math.max(0, i - 1)];
      const c = sampled[Math.min(M, i + 1)];
      t.subVectors(c, a).normalize();
      for (const side of [-1, 1]) {
        p.copy(sampled[i]);
        pos.push(p.x, p.y, p.z);
        tan.push(t.x, t.y, t.z);
        info.push(side, i / M, sp.phase, sp.period);
        width.push(sp.width);
      }
      if (i < M) {
        const k = base + i * 2;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aTangent', new THREE.Float32BufferAttribute(tan, 3));
  geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  geo.setAttribute('aWidth', new THREE.Float32BufferAttribute(width, 1));
  geo.setIndex(idx);

  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms({ uCam: { value: new THREE.Vector3() } }),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform vec3 uCam;
      attribute vec3 aTangent;
      attribute vec4 aInfo;
      attribute float aWidth;
      varying float vAlpha;
      varying float vSide;
      void main(){
        float prog = fract(uTime / aInfo.w + aInfo.z);
        float head = prog * 1.5;
        float u = aInfo.y;
        float reveal = smoothstep(head - 0.58, head - 0.44, u) * (1.0 - smoothstep(head - 0.035, head, u));
        float life = smoothstep(0.0, 0.06, prog) * (1.0 - smoothstep(0.88, 1.0, prog));
        vec3 toCam = normalize(uCam - position);
        vec3 side = normalize(cross(aTangent, toCam));
        vec3 pos = position + side * aInfo.x * aWidth * (0.4 + 0.6*reveal);
        float dist = distance(uCam, position);
        vAlpha = reveal * life * (1.0 - smoothstep(20.0, 32.0, dist));
        vSide = aInfo.x;
        gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vSide;
      void main(){
        float edge = 1.0 - abs(vSide);
        float a = vAlpha * smoothstep(0.0, 0.75, edge);
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(1.0, 0.97, 0.93), a * 0.72);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.layers.set(1);
  mesh.renderOrder = 30;
  return mesh;
}

/** A few birds gliding over the lake. */
export function buildBirds() {
  const r = rng(808);
  const count = 7;
  const seed = new Float32Array(count * 4);
  const par = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    seed[i * 4] = r();
    seed[i * 4 + 1] = r();
    seed[i * 4 + 2] = r();
    seed[i * 4 + 3] = r();
    par[i * 4] = r();
    par[i * 4 + 1] = r();
    par[i * 4 + 2] = r();
    par[i * 4 + 3] = r();
  }
  // wing: two triangles meeting at the body
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0.2, 0, 0, -0.25, 0, 0, 0.3, 1, 0, 0.2, 0, 0, 0.3, 0, 0, -0.25], 3));
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.setAttribute('aParams', new THREE.InstancedBufferAttribute(par, 4));
  geo.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms({ uBox: { value: new THREE.Vector3(260, 30, 260) }, uCam: { value: new THREE.Vector3() } }),
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform vec3 uBox;
      uniform vec3 uCam;
      attribute vec4 aSeed;
      attribute vec4 aParams;
      varying vec3 vToP;
      void main(){
        vec3 p = aSeed.xyz * uBox;
        p.xz += uWindDir * uTime * (2.0 + aSeed.w*2.5);
        p.y = 16.0 + aSeed.y * 34.0 + sin(uTime*0.4 + aParams.x*6.28)*2.0;
        p.xz += vec2(sin(uTime*0.25 + aParams.y*9.0), cos(uTime*0.21 + aParams.y*5.0)) * 6.0;
        p = mod(p - uCam + uBox*0.5, uBox) - uBox*0.5 + uCam;
        float flap = sin(uTime*(6.0 + aParams.z*3.0) + aParams.x*6.28);
        vec3 q = position * (0.55 + aParams.w*0.3);
        q.y += abs(q.x) * flap * 0.55;
        q.x *= 1.0 - 0.25*abs(flap);
        vec3 fwd = normalize(vec3(uWindDir.x, 0.0, uWindDir.y));
        vec3 right = vec3(-fwd.z, 0.0, fwd.x);
        vec3 pos = p + right*q.x + vec3(0.0, q.y, 0.0) + fwd*q.z;
        vToP = pos - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      varying vec3 vToP;
      void main(){
        gl_FragColor = vec4(applyFog(vec3(0.20, 0.16, 0.20), vToP), 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.layers.set(1);
  return mesh;
}
