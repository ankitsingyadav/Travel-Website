import * as THREE from 'three';
import { GLSL_COMMON, uniforms } from './shared';
import { makeForestStripTexture } from './textures';
import { vnoise } from './layout';

const DEG = Math.PI / 180;

function arcStrip(
  R: number,
  y0: number,
  y1: number,
  az0: number,
  az1: number,
  tileW: number,
  topFn?: (a: number) => number,
) {
  const segs = 180;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const a = az0 + ((az1 - az0) * i) / segs;
    const x = Math.sin(a * DEG) * R;
    const z = -Math.cos(a * DEG) * R;
    const top = topFn ? topFn(a) : y1;
    pos.push(x, y0, z, x, top, z);
    const u = ((a - az0) * DEG * R) / tileW;
    uv.push(u, 0, u, 1);
    if (i < segs) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Smooth valley dip around azimuth 0° so the setting sun shines through the gap. */
function valleyMask(a: number, widthDeg: number, minScale: number) {
  const t = Math.min(1, Math.abs(a) / widthDeg);
  const s = t * t * (3 - 2 * t);
  return minScale + (1 - minScale) * s;
}

/** Layered misty forest silhouettes on the far shore + atmospheric mountain ridges. */
export function buildBackdrop() {
  const group = new THREE.Group();

  // Far-shore forested hills (dipping gently near the central sun gap)
  const layers = [
    { R: 195, H: 28, az0: -128, az1: 78, kind: 2, seed: 21, mul: 1.05, tint: 0.82, dipW: 16, dipMin: 0.42 },
    { R: 255, H: 38, az0: -132, az1: 82, kind: 1, seed: 22, mul: 1.02, tint: 0.88, dipW: 20, dipMin: 0.36 },
    { R: 335, H: 50, az0: -138, az1: 88, kind: 0, seed: 23, mul: 0.98, tint: 0.94, dipW: 24, dipMin: 0.32 },
    { R: 440, H: 64, az0: -142, az1: 92, kind: 1, seed: 24, mul: 0.94, tint: 1.0, dipW: 28, dipMin: 0.30 },
  ];

  for (const L of layers) {
    const top = (a: number) => L.H * valleyMask(a, L.dipW, L.dipMin);
    const geo = arcStrip(L.R, -3, L.H, L.az0, L.az1, L.H * 8, top);
    const mat = new THREE.ShaderMaterial({
      uniforms: uniforms({ uMap: { value: makeForestStripTexture(L.seed, L.kind) }, uTint: { value: L.tint }, uFogMul: { value: L.mul } }),
      side: THREE.DoubleSide,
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
        uniform sampler2D uMap;
        uniform float uTint;
        varying vec2 vUv;
        varying vec3 vWorld;
        void main(){
          vec4 t = texture2D(uMap, vUv);
          if (t.a < 0.46) discard;
          vec3 toP = vWorld - cameraPosition;
          vec3 dir = normalize(toP);
          // subtle vertical shading + warm sunset scatter near the sun direction
          float sd = max(dot(dir, uSunDir), 0.0);
          vec3 col = t.rgb * uTint * mix(0.76, 1.12, vUv.y);
          col = mix(col, vec3(0.95, 0.66, 0.50), pow(sd, 5.0) * 0.32);
          // soft lake-level mist rising from the base of the far treeline
          float baseMist = (1.0 - smoothstep(0.0, 0.38, vUv.y)) * 0.28;
          vec3 fogged = applyFog(col, toP);
          fogged = mix(fogged, fogColorFor(dir), baseMist);
          gl_FragColor = vec4(fogged, 1.0);
        }
      `,
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.renderOrder = -40;
    group.add(m);
  }

  // Soft, atmospheric distant mountain ridges framing the sunset valley
  const ridges = [
    { R: 560, H: 118, az0: -150, az1: 95, seed: 1.6, haze: 0.60, dipW: 26, dipMin: 0.22, base: new THREE.Color(0.54, 0.35, 0.39) },
    { R: 720, H: 172, az0: -150, az1: 95, seed: 3.1, haze: 0.72, dipW: 22, dipMin: 0.28, base: new THREE.Color(0.56, 0.36, 0.42) },
    { R: 920, H: 220, az0: -150, az1: 95, seed: 9.7, haze: 0.82, dipW: 18, dipMin: 0.34, base: new THREE.Color(0.52, 0.35, 0.45) },
    { R: 1180, H: 270, az0: -150, az1: 95, seed: 14.2, haze: 0.90, dipW: 15, dipMin: 0.40, base: new THREE.Color(0.49, 0.34, 0.47) },
  ];

  for (const M of ridges) {
    const top = (a: number) => {
      const n =
        vnoise(a * 0.065 + M.seed, 0.5) * 0.55 +
        vnoise(a * 0.16 + M.seed * 2, 1.5) * 0.30 +
        vnoise(a * 0.38 + M.seed * 3, 2.5) * 0.15;
      const peak = Math.pow(Math.max(0, n), 1.15);
      return M.H * (0.16 + 0.88 * peak) * valleyMask(a, M.dipW, M.dipMin);
    };
    const geo = arcStrip(M.R, -5, M.H, M.az0, M.az1, 1, top);
    const mat = new THREE.ShaderMaterial({
      uniforms: uniforms({ uBase: { value: M.base }, uHaze: { value: M.haze } }),
      side: THREE.DoubleSide,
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
        uniform vec3 uBase;
        uniform float uHaze;
        varying vec2 vUv;
        varying vec3 vWorld;
        void main(){
          vec3 dir = normalize(vWorld - cameraPosition);
          vec3 sky = fogColorFor(dir);
          float sd = max(dot(dir, uSunDir), 0.0);
          vec3 baseCol = uBase * mix(1.0, 0.45, uFlashDark);
          // warm golden bloom washing over ridges near the setting sun
          float hz = clamp(uHaze + (1.0 - vUv.y) * 0.24 + pow(sd, 4.0) * 0.26, 0.0, 1.0);
          gl_FragColor = vec4(mix(baseCol, sky, hz), 1.0);
        }
      `,
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.renderOrder = -60;
    group.add(m);
  }

  return group;
}
