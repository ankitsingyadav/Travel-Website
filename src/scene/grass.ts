import * as THREE from 'three';
import { GLSL_COMMON, rng, uniforms } from './shared';
import { heightFromSD, inlet, shoreD, toWorld } from './layout';
import type { ShadowBlob } from './terrain';
import { makeFlowerTexture } from './textures';

function shadeAt(x: number, z: number, shadows: ShadowBlob[]) {
  let sh = 1;
  for (const b of shadows) {
    const dx = x - b.x;
    const dz = z - b.z;
    const q = (dx * dx + dz * dz) / (b.r * b.r);
    if (q < 1) sh = Math.min(sh, 1 - b.k * (1 - q) * (1 - q));
  }
  return sh;
}

const BLADE_VERT = /* glsl */ `
  ${GLSL_COMMON}
  attribute vec3 aOffset;
  attribute vec4 aParams;
  attribute vec4 aTint;
  attribute vec4 aBlade;
  attribute vec2 aBladeOff;
  varying vec3 vColor;
  varying vec3 vToP;
  void main(){
    float t = position.y;
    float hgt = aParams.x * aBlade.z;
    float wid = aParams.y * aBlade.y;
    float rot = aParams.z + aBlade.x;
    float ph  = fract(aParams.w + aBlade.w * 0.31);
    vec2 dir = vec2(cos(rot), sin(rot));
    vec3 base = aOffset + vec3(aBladeOff.x, 0.0, aBladeOff.y);

    // softer, fuller taper for a plush velvety meadow look
    float taper = 1.0 - pow(t, 1.35) * 0.86;
    vec3 pos = base;
    pos.xz += dir * position.x * wid * taper;
    pos.y += t * hgt;
    pos.xz += vec2(-dir.y, dir.x) * (ph - 0.5) * 0.24 * hgt * t * t;

    float g = windGust(base.xz);
    float flutter = sin(uTime * 3.8 + base.x * 1.9 + base.z * 1.5 + ph * 6.283) * 0.5 + 0.5;
    float amt = (0.14 + 0.52 * g) * uWindStrength;
    float bend = (amt + flutter * 0.14 * amt) * hgt * t * t * 1.1;
    pos.xz += uWindDir * bend;
    pos.y -= bend * bend * 0.42 / max(hgt, 0.05);

    // broad natural meadow patches instead of noisy per-blade contrast
    float patchN = vnoise(base.xz * 0.18);
    vec3 sunRoot = mix(vec3(0.28, 0.46, 0.13), vec3(0.35, 0.52, 0.15), patchN);
    vec3 sunTip  = mix(vec3(0.49, 0.70, 0.18), vec3(0.58, 0.76, 0.22), patchN);
    vec3 sunCol  = mix(sunRoot, sunTip, pow(t, 0.88));

    // cool, deep teal-emerald shadow palette under trees
    vec3 shRoot = vec3(0.08, 0.21, 0.13);
    vec3 shTip  = vec3(0.14, 0.33, 0.18);
    vec3 shCol  = mix(shRoot, shTip, pow(t, 0.88));

    // crisp-yet-smooth transition between sunlit meadow and shaded hillside
    float sunMask = smoothstep(0.48, 0.88, aTint.a);
    vec3 col = mix(shCol, sunCol, sunMask) * aTint.rgb;

    // gentle warm sunlit wind sheen on tips
    col += vec3(0.08, 0.11, 0.02) * g * t * sunMask;

    // unified upward normal keeps the grass soft and velvety
    vec3 N = normalize(vec3(uWindDir.x * 0.18, 1.0, uWindDir.y * 0.18));
    vec3 V = normalize(cameraPosition - pos);
    float ao = mix(0.84, 1.0, t);
    vColor = lit(col, N, V, ao);
    vToP = pos - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
  }
`;

const BLADE_FRAG = /* glsl */ `
  ${GLSL_COMMON}
  varying vec3 vColor;
  varying vec3 vToP;
  void main(){
    gl_FragColor = vec4(applyFog(vColor, vToP), 1.0);
  }
`;

const FLOWER_VERT = /* glsl */ `
  ${GLSL_COMMON}
  attribute vec3 aOffset;
  attribute vec4 aParams;
  varying vec2 vUv;
  varying vec3 vToP;
  varying vec3 vColor;
  void main(){
    float size  = aParams.x;
    float idx   = aParams.y;
    float ph    = aParams.z;
    float shade = aParams.w;
    vec3 base = aOffset;
    float g = windGust(base.xz);
    float flutter = sin(uTime * 3.8 + base.x * 1.9 + base.z * 1.5 + ph * 6.283) * 0.5 + 0.5;
    float amt = (0.14 + 0.52 * g) * uWindStrength;
    float bend = (amt + flutter * 0.14 * amt) * 0.22;
    base.xz += uWindDir * bend;
    vec3 toCam = normalize(vec3(cameraPosition.x - base.x, 0.0, cameraPosition.z - base.z));
    vec3 right = vec3(toCam.z, 0.0, -toCam.x);
    vec3 pos = base + right * position.x * size + vec3(0.0, position.y * size, 0.0);
    vUv = vec2((uv.x + idx) / 3.0, uv.y);
    // keep tiny wildflowers gently visible even in the cool shaded grass
    vColor = vec3(1.0) * mix(0.82, 1.0, g) * mix(0.72, 1.0, shade);
    vToP = pos - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
  }
`;

const FLOWER_FRAG = /* glsl */ `
  ${GLSL_COMMON}
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec3 vToP;
  varying vec3 vColor;
  void main(){
    vec4 t = texture2D(uMap, vUv);
    if (t.a < 0.48) discard;
    vec3 c = t.rgb * vColor;
    gl_FragColor = vec4(applyFog(c, vToP), 1.0);
  }
`;

export function buildGrass(shadows: ShadowBlob[], density: number) {
  const r = rng(2024);
  const tufts = Math.round(38000 * density);
  const maxBlades = tufts * 7;
  const offsets = new Float32Array(maxBlades * 3);
  const params = new Float32Array(maxBlades * 4);
  const tint = new Float32Array(maxBlades * 4);
  const w = new THREE.Vector3();
  let n = 0;

  for (let i = 0; i < tufts; i++) {
    const s = -10 + r() * 78;
    const dS = shoreD(s);
    const u = r();
    const d = dS + 0.2 + Math.pow(u, 1.5) * 27;

    // hug and slightly overlap the outer flagstone border organically
    const edge = 0.78 + 0.16 * (Math.sin(s * 1.9) * 0.5 + 0.5);
    const absD = Math.abs(d);
    if (absD < edge) continue;
    if (inlet(s, d) > 0.04) continue;

    toWorld(s, d, 0, w);
    const { h, shore } = heightFromSD(s, d, w.x, w.z);
    if (shore < 0.11) continue;

    const shade = shadeAt(w.x, w.z, shadows);
    const k = 4 + Math.floor(r() * 4);

    // gently taper grass shorter right beside the sandstone path
    const pathT = Math.min(1, (absD - edge) / 0.55);
    const pathScale = 0.38 + 0.62 * (pathT * pathT * (3 - 2 * pathT));
    const tuftH = (0.17 + r() * 0.16) * (shore < 0.6 ? 0.72 : 1) * pathScale;

    for (let j = 0; j < k && n < maxBlades; j++) {
      const a = r() * Math.PI * 2;
      const rad = r() * 0.19;
      const x = w.x + Math.cos(a) * rad;
      const z = w.z + Math.sin(a) * rad;
      offsets[n * 3] = x;
      offsets[n * 3 + 1] = h - 0.025;
      offsets[n * 3 + 2] = z;
      params[n * 4] = tuftH * (0.8 + r() * 0.4);
      params[n * 4 + 1] = 0.026 + r() * 0.016;
      params[n * 4 + 2] = r() * Math.PI * 2;
      params[n * 4 + 3] = r();

      // very subtle per-blade variation for a smooth, cohesive carpet
      const t = r();
      tint[n * 4] = 0.94 + t * 0.10;
      tint[n * 4 + 1] = 0.95 + t * 0.09;
      tint[n * 4 + 2] = 0.92 + r() * 0.10;
      tint[n * 4 + 3] = shade;
      n++;
    }
  }

  // each instance is a soft clump of three blades
  const base = new THREE.BufferGeometry();
  {
    const bp: number[] = [];
    const bl: number[] = [];
    const bo: number[] = [];
    const bi: number[] = [];
    const BL = 3;
    const vs: [number, number][] = [
      [-0.5, 0],
      [0.5, 0],
      [-0.36, 0.5],
      [0.36, 0.5],
      [0, 1],
    ];
    for (let b = 0; b < BL; b++) {
      const rot = (b / BL) * Math.PI * 2 + 0.7;
      const dx = Math.cos(rot * 1.7) * 0.048;
      const dz = Math.sin(rot * 1.7) * 0.048;
      const wS = 0.88 + (0.35 * ((b * 37) % 10)) / 10;
      const hS = 0.78 + (0.35 * ((b * 53) % 10)) / 10;
      const lean = (b - 1) * 0.22;
      const start = bp.length / 3;
      for (const [x, t] of vs) {
        bp.push(x, t, 0);
        bl.push(rot, wS, hS, lean);
        bo.push(dx, dz);
      }
      bi.push(start, start + 1, start + 2, start + 1, start + 3, start + 2, start + 2, start + 3, start + 4);
    }
    base.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
    base.setAttribute('aBlade', new THREE.Float32BufferAttribute(bl, 4));
    base.setAttribute('aBladeOff', new THREE.Float32BufferAttribute(bo, 2));
    base.setIndex(bi);
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('aBlade', base.attributes.aBlade);
  geo.setAttribute('aBladeOff', base.attributes.aBladeOff);
  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets.subarray(0, n * 3), 3));
  geo.setAttribute('aParams', new THREE.InstancedBufferAttribute(params.subarray(0, n * 4), 4));
  geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint.subarray(0, n * 4), 4));
  geo.instanceCount = n;

  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms(),
    side: THREE.DoubleSide,
    vertexShader: BLADE_VERT,
    fragmentShader: BLADE_FRAG,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.layers.set(1);

  // ---- delicate wildflowers ----
  const r2 = rng(77);
  const fCount = Math.round(5200 * density);
  const fOff = new Float32Array(fCount * 3);
  const fPar = new Float32Array(fCount * 4);
  let fn = 0;
  for (let i = 0; i < fCount * 3 && fn < fCount; i++) {
    const s = -8 + r2() * 74;
    const dS = shoreD(s);
    const d = dS + 0.4 + Math.pow(r2(), 1.28) * 18;
    if (Math.abs(d) < 0.96) continue;
    if (inlet(s, d) > 0.04) continue;
    toWorld(s, d, 0, w);
    const { h, shore } = heightFromSD(s, d, w.x, w.z);
    if (shore < 0.24) continue;
    const shade = shadeAt(w.x, w.z, shadows);
    fOff[fn * 3] = w.x;
    fOff[fn * 3 + 1] = h + 0.12 + r2() * 0.14;
    fOff[fn * 3 + 2] = w.z;
    const kind = r2();
    fPar[fn * 4] = 0.02 + r2() * 0.016;
    fPar[fn * 4 + 1] = kind < 0.25 ? 0 : kind < 0.55 ? 1 : 2;
    fPar[fn * 4 + 2] = r2();
    fPar[fn * 4 + 3] = shade;
    fn++;
  }
  const q = new THREE.BufferGeometry();
  q.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3));
  q.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  q.setIndex([0, 1, 2, 1, 3, 2]);
  const fGeo = new THREE.InstancedBufferGeometry();
  fGeo.index = q.index;
  fGeo.setAttribute('position', q.attributes.position);
  fGeo.setAttribute('uv', q.attributes.uv);
  fGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(fOff.subarray(0, fn * 3), 3));
  fGeo.setAttribute('aParams', new THREE.InstancedBufferAttribute(fPar.subarray(0, fn * 4), 4));
  fGeo.instanceCount = fn;
  const fMat = new THREE.ShaderMaterial({
    uniforms: uniforms({ uMap: { value: makeFlowerTexture() } }),
    side: THREE.DoubleSide,
    vertexShader: FLOWER_VERT,
    fragmentShader: FLOWER_FRAG,
  });
  const flowers = new THREE.Mesh(fGeo, fMat);
  flowers.frustumCulled = false;
  flowers.layers.set(1);

  return { grass: mesh, flowers, bladeCount: n };
}


