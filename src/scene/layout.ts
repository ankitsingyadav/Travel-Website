import * as THREE from 'three';
import { smooth } from './shared';

/**
 * World layout.
 *
 * The scene is authored in "path coordinates": `s` = distance walked along the
 * stone path, `d` = lateral offset (positive = park side, negative = lake).
 * The path itself is a curve obtained by integrating a heading function that
 * reproduces the right-hand bend seen in the reference footage.
 */

export const DEG = Math.PI / 180;
export const PATH_LEN = 66;
const STEP = 0.25;
const N = Math.round(PATH_LEN / STEP) + 1;

export function headingDeg(s: number) {
  return 3 + 22 * smooth(10, 26, s) + 3 * smooth(28, 44, s);
}

const PX = new Float32Array(N);
const PZ = new Float32Array(N);
{
  let x = 0;
  let z = 0;
  for (let i = 0; i < N; i++) {
    PX[i] = x;
    PZ[i] = z;
    const h = headingDeg(i * STEP) * DEG;
    x += Math.sin(h) * STEP;
    z -= Math.cos(h) * STEP;
  }
  const ox = 1.0 - PX[0];
  const oz = 0.0 - PZ[0];
  for (let i = 0; i < N; i++) {
    PX[i] += ox;
    PZ[i] += oz;
  }
}

export interface PathSample {
  x: number;
  z: number;
  hx: number;
  hz: number;
  nx: number;
  nz: number;
}

const _tmp: PathSample = { x: 0, z: 0, hx: 0, hz: -1, nx: 1, nz: 0 };

export function pathAt(s: number, out: PathSample = _tmp): PathSample {
  const sc = Math.min(Math.max(s, 0), PATH_LEN - 0.01);
  const f = sc / STEP;
  const i = Math.floor(f);
  const t = f - i;
  out.x = PX[i] + (PX[i + 1] - PX[i]) * t;
  out.z = PZ[i] + (PZ[i + 1] - PZ[i]) * t;
  const h = headingDeg(sc) * DEG;
  out.hx = Math.sin(h);
  out.hz = -Math.cos(h);
  out.nx = -out.hz;
  out.nz = out.hx;
  return out;
}

export function toWorld(s: number, d: number, y = 0, out = new THREE.Vector3()) {
  const p = pathAt(s);
  out.set(p.x + p.nx * d, y, p.z + p.nz * d);
  return out;
}

export function nearestSD(x: number, z: number): { s: number; d: number } {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < N; i += 4) {
    const dx = x - PX[i];
    const dz = z - PZ[i];
    const dd = dx * dx + dz * dz;
    if (dd < bd) {
      bd = dd;
      best = i;
    }
  }
  const lo = Math.max(0, best - 4);
  const hi = Math.min(N - 1, best + 4);
  for (let i = lo; i <= hi; i++) {
    const dx = x - PX[i];
    const dz = z - PZ[i];
    const dd = dx * dx + dz * dz;
    if (dd < bd) {
      bd = dd;
      best = i;
    }
  }
  const h = headingDeg(best * STEP) * DEG;
  const hx = Math.sin(h);
  const hz = -Math.cos(h);
  const dx = x - PX[best];
  const dz = z - PZ[best];
  return { s: best * STEP + dx * hx + dz * hz, d: dx * -hz + dz * hx };
}

function hash2(ix: number, iz: number) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967295;
}

export function vnoise(x: number, z: number) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

/** Lateral offset of the shoreline (negative = towards the lake). */
export function shoreD(s: number) {
  return -1.85 - 0.32 * Math.sin(s * 0.21 + 1.0) - 0.24 * Math.sin(s * 0.09 + 0.5);
}

export const BRIDGE_S = 40.9;

/** 0..1 – how much a point belongs to the creek that the bridge crosses. */
export function inlet(s: number, d: number) {
  const along = 1 - smooth(1.35, 2.35, Math.abs(s - BRIDGE_S));
  const across = 1 - smooth(3.6, 5.0, d);
  return along * across;
}

export interface TerrainInfo {
  h: number;
  s: number;
  d: number;
  shore: number;
}

export function heightFromSD(s: number, d: number, x: number, z: number) {
  const shore = d - shoreD(s);
  let h: number;
  if (shore > 0) {
    h =
      0.42 * smooth(0, 1.15, shore) +
      0.055 * Math.max(0, shore - 1.5) +
      (0.42 * vnoise(x * 0.07 + 3.1, z * 0.07 - 1.7) + 0.1 * vnoise(x * 0.27, z * 0.27)) * smooth(2.5, 10, shore);
    const pf = 1 - smooth(1.0, 2.3, Math.abs(d));
    h = h * (1 - pf) + 0.45 * pf;
  } else {
    h = -0.1 - 0.95 * smooth(0, 2.6, -shore);
  }
  const inl = inlet(s, d);
  if (inl > 0) h = h * (1 - inl) + -0.75 * inl;
  return { h, shore };
}

export function terrainInfo(x: number, z: number): TerrainInfo {
  const { s, d } = nearestSD(x, z);
  const { h, shore } = heightFromSD(s, d, x, z);
  return { h, s, d, shore };
}

export function groundY(x: number, z: number) {
  return terrainInfo(x, z).h;
}
