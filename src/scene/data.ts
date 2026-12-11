import * as THREE from 'three';
import { smooth } from './shared';
import type { BushSpec, TreeSpec } from './trees';

/** Lateral position of the tree line beside the path. */
export const treeLine = (s: number) => 14.5 - 9 * smooth(13, 26, s);

function pseudo(i: number, k: number) {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export const TREES: TreeSpec[] = [];

{
  let i = 0;
  for (let s = -8; s <= 64; s += 4.4) {
    i++;
    if (s > 40.5 && s < 47.5) continue; // reserved for the lantern tree
    const d = treeLine(s) + (pseudo(i, 1) - 0.5) * 2.2;
    TREES.push({
      s: s + (pseudo(i, 2) - 0.5) * 1.6,
      d,
      h: 10.5 + pseudo(i, 3) * 4.5,
      r: 4.2 + pseudo(i, 4) * 1.6,
      trunk: 0.2 + pseudo(i, 5) * 0.08,
      seed: 100 + i,
      lobes: 6,
      cards: 150,
    });
  }
  // second row, further into the park
  for (let s = -10; s <= 68; s += 5.5) {
    i++;
    TREES.push({
      s: s + (pseudo(i, 2) - 0.5) * 2,
      d: treeLine(s) + 7 + pseudo(i, 1) * 5,
      h: 12 + pseudo(i, 3) * 5,
      r: 4.8 + pseudo(i, 4) * 1.8,
      trunk: 0.22 + pseudo(i, 5) * 0.08,
      seed: 300 + i,
      lobes: 5,
      cards: 110,
    });
  }
  // third row – cheap silhouettes closing the horizon
  for (let s = -14; s <= 74; s += 7) {
    i++;
    TREES.push({
      s: s + (pseudo(i, 2) - 0.5) * 3,
      d: treeLine(s) + 17 + pseudo(i, 1) * 9,
      h: 13 + pseudo(i, 3) * 6,
      r: 5.4 + pseudo(i, 4) * 2,
      trunk: 0.26,
      seed: 500 + i,
      lobes: 4,
      cards: 70,
    });
  }
  // hand placed heroes
  TREES.push({ s: 44.2, d: 5.3, h: 15, r: 6.4, trunk: 0.46, seed: 777, lobes: 7, cards: 190 });
  TREES.push({ s: 37.6, d: 3.6, h: 12.5, r: 5.0, trunk: 0.3, seed: 778, lobes: 6, cards: 160 });
  TREES.push({ s: 51.5, d: 3.4, h: 11.5, r: 4.4, trunk: 0.26, seed: 779, lobes: 5, cards: 140 });
  TREES.push({ s: 56.5, d: 1.2, h: 10.5, r: 4.0, trunk: 0.24, seed: 780, lobes: 5, cards: 130 });
  TREES.push({ s: 60.5, d: 4.4, h: 12, r: 4.6, trunk: 0.26, seed: 781, lobes: 5, cards: 120 });
}

export const ISLAND_TREES: TreeSpec[] = [
  { s: 0, d: 0, world: new THREE.Vector3(9.8, 1.05, -78.5), h: 8.3, r: 2.5, trunk: 0.17, seed: 1201, lobes: 12, cards: 55, kind: 'pine' },
  { s: 0, d: 0, world: new THREE.Vector3(14.5, 1.0, -79.3), h: 7.2, r: 2.25, trunk: 0.15, seed: 1202, lobes: 12, cards: 50, kind: 'pine' },
  { s: 0, d: 0, world: new THREE.Vector3(12.1, 1.0, -82.0), h: 6.7, r: 2.0, trunk: 0.16, seed: 1203, lobes: 6, cards: 58 },
];

export const BUSHES: BushSpec[] = [];
{
  const spots: [number, number, number][] = [
    [16.5, 3.4, 1.2],
    [19.5, 4.6, 1.5],
    [22.4, 3.6, 1.1],
    [26.2, 3.1, 1.4],
    [28.8, 2.6, 1.5],
    [31.4, 3.9, 1.2],
    [33.6, 2.4, 1.0],
    [35.8, 3.3, 1.4],
    [38.4, 2.7, 1.2],
    [43.0, 3.2, 1.3],
    [46.5, 2.6, 1.1],
    [49.5, 3.6, 1.4],
    [53.5, 2.8, 1.2],
    [9.5, 4.4, 1.2],
    [13.5, 5.6, 1.6],
    [5.5, 5.8, 1.4],
    [1.2, 4.9, 1.1],
    [24.6, -1.35, 0.75],
    [30.2, -1.5, 0.7],
    [34.8, -1.4, 0.8],
  ];
  spots.forEach(([s, d, r], i) => BUSHES.push({ s, d, r, seed: 900 + i }));
}

/** Blob shadows (tree canopies, props) used to darken ground and grass. */
