import * as THREE from 'three';
import { GLSL_COMMON, rng, uniforms } from './shared';
import { heightFromSD, toWorld } from './layout';
import { makeLeafCardTexture } from './textures';

export interface TreeSpec {
  s: number;
  d: number;
  h: number;
  r: number;
  trunk: number;
  seed: number;
  lobes: number;
  cards: number;
  kind?: 'deciduous' | 'pine';
  /** optional extra offset in world units (island trees etc.) */
  world?: THREE.Vector3;
}

export interface BushSpec {
  s: number;
  d: number;
  r: number;
  seed: number;
  world?: THREE.Vector3;
}

/** Low-poly tube along a polyline with per-point radius. */
export function tubeGeometry(points: THREE.Vector3[], radii: number[], radial = 7) {
  const pos: number[] = [];
  const nor: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const t = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const rings: { c: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; r: number }[] = [];
  for (let i = 0; i < points.length; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[Math.min(points.length - 1, i + 1)];
    t.subVectors(p1, p0).normalize();
    a.crossVectors(Math.abs(t.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : up, t).normalize();
    b.crossVectors(t, a).normalize();
    rings.push({ c: points[i], u: a.clone(), v: b.clone(), r: radii[i] });
  }
  const P = (i: number, j: number) => {
    const rg = rings[i];
    const ang = (j / radial) * Math.PI * 2;
    nrm.copy(rg.u).multiplyScalar(Math.cos(ang)).addScaledVector(rg.v, Math.sin(ang));
    return { p: rg.c.clone().addScaledVector(nrm, rg.r), n: nrm.clone() };
  };
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const q0 = P(i, j);
      const q1 = P(i, j + 1);
      const q2 = P(i + 1, j);
      const q3 = P(i + 1, j + 1);
      pos.push(q0.p.x, q0.p.y, q0.p.z, q2.p.x, q2.p.y, q2.p.z, q1.p.x, q1.p.y, q1.p.z);
      nor.push(q0.n.x, q0.n.y, q0.n.z, q2.n.x, q2.n.y, q2.n.z, q1.n.x, q1.n.y, q1.n.z);
      pos.push(q1.p.x, q1.p.y, q1.p.z, q2.p.x, q2.p.y, q2.p.z, q3.p.x, q3.p.y, q3.p.z);
      nor.push(q1.n.x, q1.n.y, q1.n.z, q2.n.x, q2.n.y, q2.n.z, q3.n.x, q3.n.y, q3.n.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

const FOLIAGE_VERT = /* glsl */ `
  ${GLSL_COMMON}
  attribute vec4 aPos;
  attribute vec3 aCenter;
  attribute vec4 aQuat;
  attribute vec4 aTint;
  attribute vec3 aBase;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vToP;
  varying vec3 vTint;
  varying float vAo;
  void main(){
    vec3 p = position * aPos.w;
    vec3 q = aQuat.xyz;
    float qw = aQuat.w;
    p += 2.0 * cross(q, cross(q, p) + qw * p);
    vec3 base = aPos.xyz;
    vec3 rel = base - aBase;
    float g = windGust(aBase.xz + rel.xz*0.45);
    vec3 wd = vec3(uWindDir.x, 0.0, uWindDir.y);
    vec3 off = wd * (0.014 + 0.030*g) * max(rel.y, 0.0) * (0.8 + 0.2*sin(uTime*1.25 + aBase.x*0.7 + aBase.z*0.4)) * uWindStrength;
    off += wd * sin(uTime*2.2 + rel.x*0.8 + rel.z*0.6 + rel.y*0.5) * 0.048 * uWindStrength * (0.4 + g);
    off += vec3(sin(uTime*6.1 + base.y*3.1 + base.x*2.3), cos(uTime*5.3 + base.z*2.9)*0.7, sin(uTime*7.0 + base.x*1.9))
           * 0.024 * uWindStrength * (0.3 + g);
    vec3 pos = base + p + off;
    vN = normalize(base - aCenter + vec3(0.0, 0.28, 0.0));
    vUv = uv;
    vTint = aTint.rgb;
    vAo = aTint.a;
    vToP = pos - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
  }
`;

const FOLIAGE_FRAG = /* glsl */ `
  ${GLSL_COMMON}
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vToP;
  varying vec3 vTint;
  varying float vAo;
  void main(){
    vec4 t = texture2D(uMap, vUv);
    if (t.a < 0.48) discard;
    vec3 N = normalize(vN);
    vec3 V = normalize(-vToP);
    vec3 alb = t.rgb * vTint * vec3(0.84, 0.94, 0.78);
    vec3 c = lit(alb, N, V, vAo);
    float sunView = pow(max(dot(-V, uSunDir), 0.0), 3.0);
    float edgeGlow = smoothstep(0.45, 1.0, vAo);
    float backlight = pow(max(dot(-uSunDir, N), 0.0), 1.8);
    c += alb * vec3(0.42, 0.20, 0.06) * (backlight * 0.35 + sunView * 0.45) * edgeGlow;
    gl_FragColor = vec4(applyFog(c, vToP), 1.0);
  }
`;

export function buildFoliage(trees: TreeSpec[], bushes: BushSpec[], detail: number) {
  const r = rng(4242);
  const aPos: number[] = [];
  const aCenter: number[] = [];
  const aQuat: number[] = [];
  const aTint: number[] = [];
  const aBase: number[] = [];
  const w = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);

  const pushCard = (pos: THREE.Vector3, center: THREE.Vector3, size: number, normal: THREE.Vector3, base: THREE.Vector3, ao: number, tintK: number) => {
    aPos.push(pos.x, pos.y, pos.z, size);
    aCenter.push(center.x, center.y, center.z);
    q.setFromUnitVectors(zAxis, normal);
    e.set((r() - 0.5) * 1.5, (r() - 0.5) * 1.5, r() * Math.PI * 2);
    q2.setFromEuler(e);
    q.multiply(q2);
    aQuat.push(q.x, q.y, q.z, q.w);
    aTint.push(tintK * (0.8 + r() * 0.4), tintK * (0.86 + r() * 0.3), tintK * (0.8 + r() * 0.35), ao);
    aBase.push(base.x, base.y, base.z);
  };

  const lobesOut: { c: THREE.Vector3; r: number; base: THREE.Vector3 }[] = [];

  for (const t of trees) {
    if (t.world) w.copy(t.world);
    else toWorld(t.s, t.d, 0, w);
    const { h: ground } = heightFromSD(t.s, t.d, w.x, w.z);
    const base = new THREE.Vector3(w.x, t.world ? w.y : ground - 0.15, w.z);
    const top = base.y + t.h;
    const cy = top - t.r * 0.66;
    const tr = rng(t.seed);
    const pineLobesPerTier = Math.ceil(t.lobes / 4);
    for (let l = 0; l < t.lobes; l++) {
      const pine = t.kind === 'pine';
      const tier = Math.floor(l / pineLobesPerTier);
      const tierProgress = (tier + 0.5) / 4;
      const ang = pine
        ? ((l % pineLobesPerTier) / pineLobesPerTier) * Math.PI * 2 + tr() * 0.22
        : tr() * Math.PI * 2;
      const rad = pine
        ? t.r * (0.18 + tr() * 0.12) * (1 - tierProgress * 0.48)
        : l === 0 ? 0 : t.r * (0.28 + tr() * 0.42);
      const ly = pine
        ? base.y + t.h * (0.46 + tierProgress * 0.48)
        : cy + (tr() - 0.4) * t.r * 0.42 - (l === 0 ? 0 : t.r * 0.08);
      const c = new THREE.Vector3(base.x + Math.cos(ang) * rad, ly, base.z + Math.sin(ang) * rad);
      const lr = pine
        ? t.r * (0.42 - tierProgress * 0.12) * (0.88 + tr() * 0.22)
        : t.r * (l === 0 ? 0.72 : 0.42 + tr() * 0.26);
      lobesOut.push({ c, r: lr, base });
      const cards = Math.round(t.cards * detail * 1.2 * (l === 0 ? 1.25 : 1));
      for (let i = 0; i < cards; i++) {
        const u = tr() * 2 - 1;
        const th = tr() * Math.PI * 2;
        const sq = Math.sqrt(1 - u * u);
        v.set(sq * Math.cos(th), u, sq * Math.sin(th));
        const shell = 0.56 + 0.46 * Math.pow(tr(), 0.48);
        const pos = c.clone().addScaledVector(v, lr * shell);
        const nrm = v
          .clone()
          .add(new THREE.Vector3((tr() - 0.5) * 0.55, (tr() - 0.5) * 0.55 + 0.15, (tr() - 0.5) * 0.55))
          .normalize();
        const ao = 0.34 + 0.66 * smoothstep01((shell - 0.54) / 0.46);
        pushCard(pos, c, lr * (0.44 + tr() * 0.34), nrm, base, ao, 0.68 + tr() * 0.22);
      }
    }
  }

  for (const b of bushes) {
    if (b.world) w.copy(b.world);
    else toWorld(b.s, b.d, 0, w);
    const { h: ground } = heightFromSD(b.s, b.d, w.x, w.z);
    const base = new THREE.Vector3(w.x, b.world ? w.y : ground - 0.1, w.z);
    const c = new THREE.Vector3(base.x, base.y + b.r * 0.62, base.z);
    lobesOut.push({ c, r: b.r, base });
    const tr = rng(b.seed);
    const cards = Math.round(80 * detail * (0.7 + b.r * 0.5));
    for (let i = 0; i < cards; i++) {
      const u = tr() * 1.35 - 0.35;
      const th = tr() * Math.PI * 2;
      const sq = Math.sqrt(Math.max(0, 1 - Math.min(1, u * u)));
      v.set(sq * Math.cos(th), Math.max(-0.25, u), sq * Math.sin(th));
      const shell = 0.58 + 0.42 * Math.pow(tr(), 0.5);
      const pos = c.clone().addScaledVector(v, b.r * shell);
      pos.y = Math.max(pos.y, base.y + 0.08);
      const nrm = v.clone().add(new THREE.Vector3((tr() - 0.5) * 0.6, 0.25, (tr() - 0.5) * 0.6)).normalize();
      pushCard(pos, c, b.r * (0.42 + tr() * 0.30), nrm, base, 0.42 + 0.58 * shell, 0.62 + tr() * 0.22);
    }
  }

  const count = aPos.length / 4;
  const quad = new THREE.BufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3));
  quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  quad.setIndex([0, 1, 2, 1, 3, 2]);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.setAttribute('uv', quad.attributes.uv);
  geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(aPos), 4));
  geo.setAttribute('aCenter', new THREE.InstancedBufferAttribute(new Float32Array(aCenter), 3));
  geo.setAttribute('aQuat', new THREE.InstancedBufferAttribute(new Float32Array(aQuat), 4));
  geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(aTint), 4));
  geo.setAttribute('aBase', new THREE.InstancedBufferAttribute(new Float32Array(aBase), 3));
  geo.instanceCount = count;

  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms({ uMap: { value: makeLeafCardTexture() } }),
    side: THREE.DoubleSide,
    vertexShader: FOLIAGE_VERT,
    fragmentShader: FOLIAGE_FRAG,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, lobes: lobesOut, count };
}

function smoothstep01(x: number) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

/** Trunks + main branches for every tree, merged into one geometry. */
export function buildTrunks(trees: TreeSpec[], lobes: { c: THREE.Vector3; r: number; base: THREE.Vector3 }[]) {
  const pos: number[] = [];
  const nor: number[] = [];
  const w = new THREE.Vector3();
  for (const t of trees) {
    const tr = rng(t.seed + 5);
    if (t.world) w.copy(t.world);
    else toWorld(t.s, t.d, 0, w);
    const { h: ground } = heightFromSD(t.s, t.d, w.x, w.z);
    const base = new THREE.Vector3(w.x, t.world ? w.y : ground - 0.2, w.z);
    const top = base.y + t.h * 0.72;
    const lean = new THREE.Vector3((tr() - 0.5) * 0.9, 0, (tr() - 0.5) * 0.9);
    const pts: THREE.Vector3[] = [];
    const rad: number[] = [];
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      pts.push(new THREE.Vector3(base.x + lean.x * f * f, base.y + (top - base.y) * f, base.z + lean.z * f * f));
      rad.push(t.trunk * (1.2 - 0.75 * f) * (i === 0 ? 1.3 : 1));
    }
    const g = tubeGeometry(pts, rad, 8);
    pos.push(...(g.attributes.position.array as Float32Array));
    nor.push(...(g.attributes.normal.array as Float32Array));

    // branches reaching into each lobe
    const mine = lobes.filter((l) => l.base === base || (l.base.x === base.x && l.base.z === base.z));
    for (const l of mine) {
      const start = new THREE.Vector3(base.x + lean.x * 0.5, base.y + (top - base.y) * (0.55 + tr() * 0.3), base.z + lean.z * 0.5);
      const end = l.c.clone();
      const mid = start.clone().lerp(end, 0.5);
      mid.y += 0.4 + tr() * 0.6;
      const bg = tubeGeometry([start, mid, end], [t.trunk * 0.42, t.trunk * 0.26, t.trunk * 0.08], 5);
      pos.push(...(bg.attributes.position.array as Float32Array));
      nor.push(...(bg.attributes.normal.array as Float32Array));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const n = pos.length / 3;
  const col = new Float32Array(n * 3);
  const emi = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = 0.85 + 0.3 * ((i * 7919) % 97) / 97;
    col[i * 3] = 0.14 * k;
    col[i * 3 + 1] = 0.115 * k;
    col[i * 3 + 2] = 0.105 * k;
  }
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aEmissive', new THREE.BufferAttribute(emi, 1));
  return geo;
}
