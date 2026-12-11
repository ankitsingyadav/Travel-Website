import * as THREE from 'three';
import { GLSL_COMMON, uniforms } from './shared';
import { heightFromSD, pathAt } from './layout';

export interface ShadowBlob {
  x: number;
  z: number;
  r: number;
  k: number;
}

/** Shared procedural Voronoi flagstone GLSL (no cartoon outlines). */
const FLAGSTONE_GLSL = /* glsl */ `
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

vec3 flagstonePattern(vec2 p) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  vec2 mg, mr;
  float md = 8.0;
  float id = 0.0;

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g) * 0.78 + 0.11;
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md) {
        md = d;
        mr = r;
        mg = g;
        id = hash12(n + g);
      }
    }
  }

  md = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = mg + vec2(float(i), float(j));
      vec2 o = hash22(n + g) * 0.78 + 0.11;
      vec2 r = g + o - f;
      if (dot(mr - r, mr - r) > 0.0001) {
        md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
      }
    }
  }

  float grain = vnoise(p * 6.5) * 0.6 + vnoise(p * 18.0) * 0.4;
  return vec3(md, id, grain);
}

vec3 sampleFlagstone(vec2 worldXZ) {
  vec2 warp = vec2(vnoise(worldXZ * 0.9), vnoise(worldXZ * 0.9 + 19.3)) - 0.5;
  vec2 p = (worldXZ + warp * 0.22) * 2.2;
  vec3 fs = flagstonePattern(p);
  float border = fs.x;
  float id = fs.y;
  float grain = fs.z;

  vec3 stoneA = vec3(0.62, 0.54, 0.43);
  vec3 stoneB = vec3(0.54, 0.48, 0.39);
  vec3 stoneC = vec3(0.68, 0.59, 0.47);
  vec3 stone = mix(stoneA, stoneB, smoothstep(0.0, 0.6, id));
  stone = mix(stone, stoneC, smoothstep(0.55, 1.0, id));
  stone *= 0.88 + 0.22 * grain;

  vec3 grout = mix(vec3(0.48, 0.41, 0.30), vec3(0.38, 0.40, 0.26), smoothstep(0.35, 0.8, vnoise(worldXZ * 2.4)));
  float mask = smoothstep(0.025, 0.085, border);
  return mix(grout, stone, mask);
}
`;

/** Ground mesh authored in path coordinates, plus the flagstone path. */
export function buildTerrain(shadows: ShadowBlob[]) {
  const sVals: number[] = [];
  for (let s = -14; s <= 72; s += 0.5) sVals.push(s);
  for (let s = -18; s >= -62; s -= 4) sVals.unshift(s);
  for (let s = 76; s <= 140; s += 4) sVals.push(s);

  const dVals: number[] = [];
  for (let d = -7; d <= 8; d += 0.4) dVals.push(d);
  {
    let d = 8;
    let step = 0.5;
    while (d < 37) {
      d += step;
      dVals.push(d);
      step *= 1.13;
    }
  }

  const ns = sVals.length;
  const nd = dVals.length;
  const pos = new Float32Array(ns * nd * 3);
  const aShore = new Float32Array(ns * nd);
  const aPath = new Float32Array(ns * nd);
  const aShade = new Float32Array(ns * nd);
  const p = { x: 0, z: 0, hx: 0, hz: -1, nx: 1, nz: 0 };

  for (let i = 0; i < ns; i++) {
    for (let j = 0; j < nd; j++) {
      const s = sVals[i];
      const d = dVals[j];
      // extend straight past both ends of the path
      const sc = Math.min(Math.max(s, 0), 65.99);
      pathAt(sc, p);
      const extra = s - sc;
      const x = p.x + p.hx * extra + p.nx * d;
      const z = p.z + p.hz * extra + p.nz * d;
      const { h, shore } = heightFromSD(s, d, x, z);
      const k = (i * nd + j) * 3;
      pos[k] = x;
      pos[k + 1] = h;
      pos[k + 2] = z;
      aShore[i * nd + j] = shore;
      aPath[i * nd + j] = Math.abs(d);
      let sh = 1;
      for (const b of shadows) {
        const dx = x - b.x;
        const dz = z - b.z;
        const q = (dx * dx + dz * dz) / (b.r * b.r);
        if (q < 1) sh = Math.min(sh, 1 - b.k * (1 - q) * (1 - q));
      }
      aShade[i * nd + j] = sh;
    }
  }

  const idx: number[] = [];
  for (let i = 0; i < ns - 1; i++) {
    for (let j = 0; j < nd - 1; j++) {
      const a = i * nd + j;
      const b = a + 1;
      const c = a + nd;
      const e = c + 1;
      idx.push(a, b, c, b, e, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aShore', new THREE.BufferAttribute(aShore, 1));
  geo.setAttribute('aPath', new THREE.BufferAttribute(aPath, 1));
  geo.setAttribute('aShade', new THREE.BufferAttribute(aShade, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms(),
    vertexShader: /* glsl */ `
      attribute float aShore;
      attribute float aPath;
      attribute float aShade;
      varying vec3 vWorld;
      varying vec3 vN;
      varying float vShore;
      varying float vPath;
      varying float vShade;
      void main(){
        vWorld = position;
        vN = normal;
        vShore = aShore;
        vPath = aPath;
        vShade = aShade;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      varying vec3 vWorld;
      varying vec3 vN;
      varying float vShore;
      varying float vPath;
      varying float vShade;
      void main(){
        vec3 N = normalize(vN);
        vec2 p = vWorld.xz;
        float n1 = vnoise(p*0.21);
        float n2 = vnoise(p*1.35 + 7.0);
        vec3 grass = mix(vec3(0.27,0.42,0.12), vec3(0.44,0.58,0.19), n1*0.65 + n2*0.35);
        vec3 sand = vec3(0.66,0.55,0.40);
        vec3 col = mix(sand, grass, smoothstep(0.04, 0.8, vShore));
        col = mix(col, vec3(0.28,0.25,0.23), (1.0 - smoothstep(-0.06, 0.20, vShore))*0.8);
        col = mix(col, vec3(0.43,0.34,0.23), (1.0 - smoothstep(1.0, 2.1, vPath))*0.5);
        col *= mix(0.55, 1.0, vShade);
        vec3 c = lit(col, N, normalize(cameraPosition - vWorld), mix(0.72, 1.0, vShade));
        gl_FragColor = vec4(applyFog(c, vWorld - cameraPosition), 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  // far park ground: a wide strip that keeps the horizon closed behind the trees
  const farGeo = new THREE.BufferGeometry();
  {
    const hx = Math.sin(16 * (Math.PI / 180));
    const hz = -Math.cos(16 * (Math.PI / 180));
    const nx = -hz;
    const nz = hx;
    const verts: number[] = [];
    const s0 = -320;
    const s1 = 460;
    const d0 = 30;
    const d1 = 620;
    const ox = 1.0;
    const oz = 0.0;
    const P = (s: number, d: number) => [ox + hx * s + nx * d, 1.35, oz + hz * s + nz * d];
    verts.push(...P(s0, d0), ...P(s0, d1), ...P(s1, d0), ...P(s1, d1));
    farGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    farGeo.setIndex([0, 2, 1, 1, 2, 3]);
    farGeo.computeVertexNormals();
  }
  const farMat = new THREE.ShaderMaterial({
    uniforms: uniforms(),
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main(){ vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position,1.0); }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      varying vec3 vWorld;
      void main(){
        vec3 col = mix(vec3(0.27,0.42,0.12), vec3(0.40,0.54,0.18), vnoise(vWorld.xz*0.05));
        vec3 c = lit(col, vec3(0.0,1.0,0.0), normalize(cameraPosition - vWorld), 1.0);
        gl_FragColor = vec4(applyFog(c, vWorld - cameraPosition), 1.0);
      }
    `,
  });
  const far = new THREE.Mesh(farGeo, farMat);
  far.frustumCulled = false;

  return { mesh, far };
}

/** Organic flagstone path following the spline, with soft feathered grassy edges. */
export function buildPath() {
  const cols = 9;
  const half = 0.92;
  const sVals: number[] = [];
  for (let s = -13; s <= 71; s += 0.25) sVals.push(s);
  const ns = sVals.length;
  const pos = new Float32Array(ns * cols * 3);
  const uv = new Float32Array(ns * cols * 2);
  const p = { x: 0, z: 0, hx: 0, hz: -1, nx: 1, nz: 0 };
  for (let i = 0; i < ns; i++) {
    const s = sVals[i];
    const sc = Math.min(Math.max(s, 0), 65.99);
    pathAt(sc, p);
    const extra = s - sc;
    for (let j = 0; j < cols; j++) {
      const d = -half + (2 * half * j) / (cols - 1);
      const k = (i * cols + j) * 3;
      pos[k] = p.x + p.hx * extra + p.nx * d;
      pos[k + 1] = 0.475;
      pos[k + 2] = p.z + p.hz * extra + p.nz * d;
      uv[(i * cols + j) * 2] = j / (cols - 1);
      uv[(i * cols + j) * 2 + 1] = s / 2.56;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < ns - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const e = c + 1;
      idx.push(a, b, c, b, e, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);

  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms(),
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main(){
        vUv = uv;
        vWorld = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      ${FLAGSTONE_GLSL}
      varying vec2 vUv;
      varying vec3 vWorld;
      void main(){
        float edge = abs(vUv.x - 0.5) * 2.0;
        float n = vnoise(vWorld.xz * 1.8) * 0.24 + vnoise(vWorld.xz * 5.2) * 0.11;
        float a = 1.0 - smoothstep(0.68, 1.02, edge + n - 0.10);
        if (a < 0.015) discard;
        vec3 tex = sampleFlagstone(vWorld.xz);
        vec3 c = lit(tex, vec3(0.0, 1.0, 0.0), normalize(cameraPosition - vWorld), 1.0);
        gl_FragColor = vec4(applyFog(c, vWorld - cameraPosition), a);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

/** Small paved pad (under the bench) reusing the organic flagstone shader. */
export function buildPad(s: number, d: number, rx: number, rz: number, yaw: number) {
  const geo = new THREE.CircleGeometry(1, 28);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const wob = 1 + 0.12 * Math.sin(ang * 3 + 1.3) + 0.07 * Math.sin(ang * 7);
    pos.setXYZ(i, x * rx * wob, 0, z * rz * wob);
    uv.setXY(i, x, z);
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms(),
    vertexShader: /* glsl */ `
      varying vec2 vLocal;
      varying vec3 vWorld;
      void main(){
        vLocal = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      ${FLAGSTONE_GLSL}
      varying vec2 vLocal;
      varying vec3 vWorld;
      void main(){
        float r = length(vLocal);
        float a = 1.0 - smoothstep(0.76, 1.0, r + (vnoise(vWorld.xz * 2.5) - 0.5) * 0.18);
        if (a < 0.015) discard;
        vec3 tex = sampleFlagstone(vWorld.xz);
        vec3 c = lit(tex, vec3(0.0, 1.0, 0.0), normalize(cameraPosition - vWorld), 1.0);
        gl_FragColor = vec4(applyFog(c, vWorld - cameraPosition), a);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  const p = pathAt(s);
  mesh.position.set(p.x + p.nx * d, 0.48, p.z + p.nz * d);
  mesh.rotation.y = yaw;
  return mesh;
}


