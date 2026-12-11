import * as THREE from 'three';
import { DEG, heightFromSD, toWorld } from './layout';

/** Length of the reference footage in seconds – scroll maps onto it 1:1. */
export const DURATION = 11;

interface Key {
  t: number;
  s: number;
  yaw: number;
  pitch: number;
}

/**
 * Camera keys recovered from the footage: `s` is metres walked along the path,
 * `yaw` degrees clockwise from the sun azimuth, `pitch` degrees.
 */
const KEYS: Key[] = [
  { t: 0.0, s: 0.0, yaw: 7.6, pitch: -2.4 },
  { t: 1.0, s: 2.4, yaw: 6.9, pitch: -2.4 },
  { t: 2.0, s: 5.4, yaw: 6.3, pitch: -2.5 },
  { t: 3.5, s: 10.5, yaw: 7.0, pitch: -2.6 },
  { t: 5.0, s: 17.0, yaw: 16.0, pitch: -2.8 },
  { t: 6.5, s: 24.0, yaw: 24.5, pitch: -2.8 },
  { t: 8.0, s: 29.5, yaw: 26.0, pitch: -2.9 },
  { t: 9.5, s: 32.4, yaw: 26.3, pitch: -3.0 },
  { t: 11.0, s: 34.0, yaw: 26.0, pitch: -3.0 },
];

const CAM_D = -0.55;
const CAM_H = 1.65;

function catmull(p0: number, p1: number, p2: number, p3: number, f: number) {
  const f2 = f * f;
  const f3 = f2 * f;
  return 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (-p0 + 3 * p1 - 3 * p2 + p3) * f3);
}

export interface Pose {
  pos: THREE.Vector3;
  yaw: number;
  pitch: number;
  s: number;
}

const _w = new THREE.Vector3();

export function cameraAt(time: number, out: Pose) {
  const t = Math.min(Math.max(time, 0), DURATION);
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
  const k0 = KEYS[Math.max(0, i - 1)];
  const k1 = KEYS[i];
  const k2 = KEYS[i + 1];
  const k3 = KEYS[Math.min(KEYS.length - 1, i + 2)];
  const f = (t - k1.t) / (k2.t - k1.t);
  const s = catmull(k0.s, k1.s, k2.s, k3.s, f);
  const yaw = catmull(k0.yaw, k1.yaw, k2.yaw, k3.yaw, f);
  const pitch = catmull(k0.pitch, k1.pitch, k2.pitch, k3.pitch, f);
  toWorld(s, CAM_D, 0, _w);
  const ground = heightFromSD(s, CAM_D, _w.x, _w.z).h;
  out.pos.set(_w.x, Math.max(ground, 0.3) + CAM_H, _w.z);
  out.yaw = yaw * DEG;
  out.pitch = pitch * DEG;
  out.s = s;
  return out;
}

