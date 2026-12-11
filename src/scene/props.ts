import * as THREE from 'three';
import { MeshBuilder, propMaterial, frameMatrix, T, Rx, Ry, Rz, Sc } from './geo';
import { BRIDGE_S, heightFromSD, shoreD, toWorld } from './layout';
import { rng, uniforms } from './shared';
import { makeGlowTexture } from './textures';
import { buildPad } from './terrain';
import { tubeGeometry } from './trees';

export interface Swayer {
  obj: THREE.Object3D;
  amp: number;
  speed: number;
  phase: number;
  axis: 'x' | 'z';
}
export interface Floater {
  obj: THREE.Object3D;
  y: number;
  amp: number;
  phase: number;
  roll: number;
}

const METAL = '#2a2421';

function rockGeometry(seed: number) {
  const g = new THREE.SphereGeometry(1, 18, 12);
  const p = g.attributes.position;
  const r = rng(seed);
  for (let i = 0; i < p.count; i++) {
    const k = 0.94 + r() * 0.12;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.54, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const emi = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    col[i * 3] = 0.29;
    col[i * 3 + 1] = 0.31;
    col[i * 3 + 2] = 0.33;
  }
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aEmissive', new THREE.BufferAttribute(emi, 1));
  return g;
}

function arrowGeometry(len: number, h: number, depth: number) {
  const s = new THREE.Shape();
  s.moveTo(0, -h / 2);
  s.lineTo(len * 0.72, -h / 2);
  s.lineTo(len, 0);
  s.lineTo(len * 0.72, h / 2);
  s.lineTo(0, h / 2);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}


/** A delicate hexagonal lantern with warm paper-like glow and thin iron frame. */
function buildLantern(b: MeshBuilder, m: THREE.Matrix4, w: number, h: number) {
  const seg = 6;
  const rBot = w * 0.52;
  const rTop = w * 0.44;
  const bands: [number, number, string][] = [
    [0.0, 0.28, '#f5b67a'],
    [0.28, 0.74, '#ffefd0'],
    [0.74, 1.0, '#f8c68e'],
  ];
  for (const [f0, f1, col] of bands) {
    const r0 = rBot + (rTop - rBot) * f0;
    const r1 = rBot + (rTop - rBot) * f1;
    const g = new THREE.CylinderGeometry(r1, r0, h * (f1 - f0), seg, 1, true);
    b.add(g, m.clone().multiply(T(0, -h / 2 + (h * (f0 + f1)) / 2, 0)), col, 1);
  }
  // slim iron frame
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const rb = rBot * 1.01;
    const rt = rTop * 1.01;
    const bar = new THREE.CylinderGeometry(0.006, 0.007, h, 5);
    const mm = m
      .clone()
      .multiply(T(Math.sin(a) * (rb + rt) * 0.5, 0, Math.cos(a) * (rb + rt) * 0.5))
      .multiply(Rz(-Math.atan2((rb - rt) * Math.cos(a), h)))
      .multiply(Rx(Math.atan2((rb - rt) * Math.sin(a), h)));
    b.add(bar, mm, METAL);
  }
  b.cyl(rTop * 1.1, rTop * 1.1, 0.016, m.clone().multiply(T(0, h / 2 + 0.008, 0)), METAL, seg);
  b.cyl(rBot * 1.08, rBot * 1.0, 0.02, m.clone().multiply(T(0, -h / 2 - 0.01, 0)), METAL, seg);
  // minimal cap
  const roof = new THREE.ConeGeometry(rTop * 1.38, h * 0.28, seg);
  b.add(roof, m.clone().multiply(T(0, h / 2 + 0.016 + h * 0.14, 0)), METAL);
  b.cyl(0.008, 0.008, h * 0.12, m.clone().multiply(T(0, h / 2 + 0.016 + h * 0.28 + h * 0.04, 0)), METAL, 6);
}

/** A slender, realistically proportioned lakeside lamp post. */
function buildPost(b: MeshBuilder, m: THREE.Matrix4, height: number) {
  b.cyl(0.052, 0.068, 0.12, m.clone().multiply(T(0, 0.06, 0)), METAL, 10);
  b.cyl(0.038, 0.052, 0.04, m.clone().multiply(T(0, 0.14, 0)), METAL, 10);
  b.cyl(0.022, 0.032, height - 0.16, m.clone().multiply(T(0, 0.16 + (height - 0.16) / 2, 0)), METAL, 10);
  b.cyl(0.034, 0.034, 0.022, m.clone().multiply(T(0, height - 0.015, 0)), METAL, 10);
  b.add(new THREE.SphereGeometry(0.026, 10, 8), m.clone().multiply(T(0, height + 0.02, 0)), METAL);
}

export function buildProps() {
  const group = new THREE.Group();
  const b = new MeshBuilder();
  const billboards: THREE.Mesh[] = [];
  const swayers: Swayer[] = [];
  const floaters: Floater[] = [];
  const r = rng(99);

  const glowTex = makeGlowTexture();
  const glowMat = new THREE.ShaderMaterial({
    uniforms: uniforms({ uMap: { value: glowTex }, uColor: { value: new THREE.Color(1.0, 0.76, 0.48) }, uOpacity: { value: 0.48 } }),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
      void main(){ float a = texture2D(uMap, vUv).a; gl_FragColor = vec4(uColor * a * uOpacity, 1.0); }
    `,
  });
  const glowGeo = new THREE.PlaneGeometry(1, 1);
  const poolGeo = new THREE.PlaneGeometry(1, 1);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.ShaderMaterial({
    uniforms: uniforms({ uMap: { value: glowTex }, uColor: { value: new THREE.Color(1.0, 0.72, 0.42) }, uOpacity: { value: 0.28 } }),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
      void main(){ float a = texture2D(uMap, vUv).a; gl_FragColor = vec4(uColor * a * a * uOpacity, 1.0); }
    `,
  });
  /** Warm light spilling on the ground under a lamp. */
  const addPool = (pos: THREE.Vector3, size: number) => {
    const p = new THREE.Mesh(poolGeo, poolMat);
    p.position.copy(pos);
    p.scale.set(size, 1, size);
    p.renderOrder = 15;
    group.add(p);
  };
  const addGlow = (pos: THREE.Vector3, size: number) => {
    const g = new THREE.Mesh(glowGeo, glowMat);
    g.position.copy(pos);
    g.scale.set(size, size, 1);
    g.renderOrder = 20;
    billboards.push(g);
    return g;
  };

  // ---------------------------------------------------------------- dock
  {
    const m = frameMatrix(11.6, -1.9, 0, (-20 * Math.PI) / 180);
    const L = 6.6;
    const W = 2.0;
    const y = 0.44;
    for (const z of [-0.8, 0.8]) b.box(L, 0.12, 0.14, m.clone().multiply(T(-L / 2, y - 0.09, z)), '#4a382e');
    const n = 30;
    for (let i = 0; i < n; i++) {
      const x = -0.11 - i * (L / n);
      const tone = 0.82 + r() * 0.34;
      const col = new THREE.Color('#8c6e56').multiplyScalar(tone);
      const mm = m.clone().multiply(T(x, y, (r() - 0.5) * 0.05)).multiply(Ry((r() - 0.5) * 0.03));
      b.box(L / n - 0.02, 0.05, W, mm, col);
    }
    for (let i = 0; i <= 4; i++) {
      const x = -0.3 - i * ((L - 0.6) / 4);
      for (const z of [-0.92, 0.92]) {
        const hh = 0.86 + (i === 4 ? 0.28 : 0.1) + r() * 0.12;
        b.cyl(0.08, 0.09, hh + 0.9, m.clone().multiply(T(x, (hh - 0.9) / 2, z)), '#3b2f29', 7);
      }
    }
    // mooring rope from the last post down to the boat
    const boatM = m.clone().multiply(T(-4.4, 0.02, 1.5)).multiply(Ry(0.14));
    const hull = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    hull.scale(0.66, 0.52, 1.62);
    b.add(hull, boatM, '#4a4340');
    const rim = new THREE.TorusGeometry(1, 0.05, 5, 22);
    rim.rotateX(Math.PI / 2);
    rim.scale(0.66, 1, 1.62);
    b.add(rim, boatM, '#2a2523');
    b.box(1.16, 0.04, 0.24, boatM.clone().multiply(T(0, -0.14, 0.42)), '#8c6e56');
    b.box(1.06, 0.04, 0.24, boatM.clone().multiply(T(0, -0.14, -0.5)), '#8c6e56');
    for (const z of [-0.26, 0.26]) {
      b.cyl(0.025, 0.025, 2.1, boatM.clone().multiply(T(0.15, -0.06, z)).multiply(Ry(0.22)).multiply(Rz(0.08)), '#7d6550', 5);
    }
    const ropeA = new THREE.Vector3(-5.4, 0.8, -0.92).applyMatrix4(m);
    const ropeB = new THREE.Vector3(0, 0.02, -1.55).applyMatrix4(boatM);
    const mid = ropeA.clone().lerp(ropeB, 0.5);
    mid.y -= 0.22;
    b.add(tubeGeometry([ropeA, mid, ropeB], [0.018, 0.018, 0.018], 4), new THREE.Matrix4(), '#cdbfa6');
  }

  // ---------------------------------------------------------------- bench
  {
    const m = frameMatrix(7.7, 3.15, 0.47, (-70 * Math.PI) / 180);
    const wood = '#4d3b31';
    for (let i = 0; i < 4; i++) b.box(1.72, 0.035, 0.115, m.clone().multiply(T(0, 0.46, -0.17 + i * 0.128)), wood);
    for (let i = 0; i < 3; i++) {
      const mm = m.clone().multiply(T(0, 0.63 + i * 0.145, -0.29 - i * 0.036)).multiply(Rx(-0.2));
      b.box(1.72, 0.115, 0.03, mm, wood);
    }
    for (const x of [-0.8, 0.8]) {
      b.box(0.05, 0.46, 0.05, m.clone().multiply(T(x, 0.23, 0.23)), '#1c1a1a');
      b.box(0.05, 0.98, 0.05, m.clone().multiply(T(x, 0.49, -0.27)).multiply(Rx(-0.12)), '#1c1a1a');
      b.box(0.05, 0.04, 0.56, m.clone().multiply(T(x, 0.67, -0.02)), '#1c1a1a');
      b.box(0.05, 0.04, 0.5, m.clone().multiply(T(x, 0.43, -0.02)), '#1c1a1a');
    }
    group.add(buildPad(7.9, 3.2, 1.75, 1.25, 0.35));
  }

  // ---------------------------------------------------------------- slender lantern post on the shore
  {
    const m = frameMatrix(14.3, -1.32, 0.3, (190 * Math.PI) / 180);
    buildPost(b, m, 2.05);
    const arm: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const f = i / 10;
      const a = (f * Math.PI) / 2;
      arm.push(new THREE.Vector3(0.02 + Math.sin(a) * 0.48, 1.88 + Math.cos(a) * 0.14, 0));
    }
    arm[arm.length - 1].y -= 0.06;
    b.add(tubeGeometry(arm, arm.map((_, i) => 0.013 - i * 0.0003), 7), m, METAL);
    b.cyl(0.005, 0.005, 0.08, m.clone().multiply(T(0.5, 1.76, 0)), METAL, 5);
    buildLantern(b, m.clone().multiply(T(0.5, 1.54, 0)), 0.16, 0.24);
    addGlow(new THREE.Vector3(0.5, 1.54, 0).applyMatrix4(m), 1.85);
    addPool(new THREE.Vector3(0.5, 0.12, 0).applyMatrix4(m), 3.6);
  }

  // ---------------------------------------------------------------- slender path lamps (spaced back from foreground)
  const lamps: [number, number][] = [
    [16.2, 1.95],
    [22.0, 2.05],
    [27.4, 2.5],
    [33.5, 2.15],
    [39.4, 2.0],
    [47.6, 2.0],
  ];
  for (const [s, d] of lamps) {
    const m = frameMatrix(s, d, 0.45);
    buildPost(b, m, 1.9);
    const arm = [new THREE.Vector3(0, 1.78, 0), new THREE.Vector3(0.15, 1.78, 0), new THREE.Vector3(0.26, 1.86, 0)];
    b.add(tubeGeometry(arm, [0.012, 0.011, 0.009], 6), m, METAL);
    buildLantern(b, m.clone().multiply(T(0.26, 1.66, 0)), 0.15, 0.23);
    addGlow(new THREE.Vector3(0.26, 1.66, 0).applyMatrix4(m), 1.65);
    addPool(new THREE.Vector3(0, 0.3, 0).applyMatrix4(m), 3.8);
  }

  // ---------------------------------------------------------------- signpost
  {
    const m = frameMatrix(20.2, 1.62, 0.45, 0.5);
    b.box(0.11, 1.85, 0.11, m.clone().multiply(T(0, 0.925, 0)), '#5b4131');
    b.add(arrowGeometry(0.82, 0.22, 0.04), m.clone().multiply(T(-0.1, 1.55, 0.08)).multiply(Ry(0.1)), '#7a573b');
    b.add(arrowGeometry(0.74, 0.2, 0.04), m.clone().multiply(T(0.1, 1.24, -0.08)).multiply(Ry(Math.PI + 0.15)), '#6d4d36');
  }

  // ---------------------------------------------------------------- logs + campfire
  const logs: [number, number, number, number][] = [
    [21.0, 4.75, 3.2, 0.3],
    [25.4, 4.5, 2.6, -0.4],
    [16.0, 5.3, 2.8, 0.8],
    [30.5, 4.9, 3.0, 0.2],
    [36.5, 5.6, 2.6, -0.2],
    [43.8, 4.3, 3.0, 0.5],
    [8.2, 4.7, 2.6, 1.2],
  ];
  for (const [s, d, len, yaw] of logs) {
    const w = toWorld(s, d);
    const { h } = heightFromSD(s, d, w.x, w.z);
    const m = frameMatrix(s, d, h, yaw);
    b.cyl(0.28, 0.32, len, m.clone().multiply(T(0, 0.25, 0)).multiply(Rz(Math.PI / 2)), '#372820', 9);
    b.cyl(0.25, 0.25, 0.03, m.clone().multiply(T(len / 2 + 0.01, 0.25, 0)).multiply(Rz(Math.PI / 2)), '#8a6a48', 9);
    b.cyl(0.29, 0.29, 0.03, m.clone().multiply(T(-len / 2 - 0.01, 0.25, 0)).multiply(Rz(Math.PI / 2)), '#7c5e40', 9);
    for (const x of [-len * 0.28, len * 0.2]) {
      b.add(
        new THREE.SphereGeometry(1, 8, 6),
        m.clone().multiply(T(x, 0.48, 0.04)).multiply(Sc(len * 0.12, 0.07, 0.14)),
        '#536343',
      );
    }
  }
  {
    const s = 22.6;
    const d = 5.5;
    const w = toWorld(s, d);
    const { h } = heightFromSD(s, d, w.x, w.z);
    const m = frameMatrix(s, d, h, 0);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      b.add(rockGeometry(40 + i), m.clone().multiply(T(Math.cos(a) * 0.55, 0.06, Math.sin(a) * 0.55)).multiply(Sc(0.16, 0.13, 0.16)), '#4a4f52');
    }
    b.cyl(0.07, 0.08, 1.1, m.clone().multiply(T(0, 0.3, 0)).multiply(Rz(0.9)), '#241c18', 6);
    b.cyl(0.07, 0.08, 1.1, m.clone().multiply(T(0, 0.3, 0)).multiply(Rz(-0.9)), '#241c18', 6);
  }

  // ---------------------------------------------------------------- birdhouse post after the signpost
  {
    const s = 29.2;
    const d = 4.2;
    const w = toWorld(s, d);
    const { h } = heightFromSD(s, d, w.x, w.z);
    const m = frameMatrix(s, d, h, 0);
    b.cyl(0.065, 0.085, 2.4, m.clone().multiply(T(0, 1.2, 0)), '#594333', 8);
    b.box(0.68, 0.68, 0.58, m.clone().multiply(T(0, 2.58, 0)), '#8b6343');
    b.box(0.5, 0.11, 0.74, m.clone().multiply(T(-0.16, 2.98, 0)).multiply(Rz(-0.55)), '#49372b');
    b.box(0.5, 0.11, 0.74, m.clone().multiply(T(0.16, 2.98, 0)).multiply(Rz(0.55)), '#49372b');
    b.cyl(0.095, 0.095, 0.035, m.clone().multiply(T(0, 2.63, 0.3)).multiply(Rx(Math.PI / 2)), '#241d19', 12);
    b.cyl(0.022, 0.022, 0.18, m.clone().multiply(T(0, 2.34, 0.37)).multiply(Rx(Math.PI / 2)), '#6e5038', 6);
  }

  // ---------------------------------------------------------------- bridge
  {
    const m = frameMatrix(BRIDGE_S, 0, 0);
    const L = 3.7;
    const W = 2.35;
    const deckY = (z: number) => 0.5 + 0.17 * (1 - (z / (L / 2)) ** 2);
    const n = 18;
    for (let i = 0; i < n; i++) {
      const z = -L / 2 + (i + 0.5) * (L / n);
      const slope = Math.atan2(deckY(z + 0.1) - deckY(z - 0.1), 0.2);
      const tone = 0.85 + r() * 0.3;
      b.box(W, 0.05, L / n - 0.015, m.clone().multiply(T(0, deckY(z), z)).multiply(Rx(-slope)), new THREE.Color('#6b4a3b').multiplyScalar(tone));
    }
    for (const x of [-W / 2 + 0.07, W / 2 - 0.07]) {
      b.box(0.1, 0.15, L, m.clone().multiply(T(x, 0.42, 0)), '#2e2420');
      for (let i = 0; i <= 4; i++) {
        const z = -L / 2 + (i * L) / 4;
        b.box(0.085, 0.98, 0.085, m.clone().multiply(T(x, deckY(z) + 0.49, z)), '#281f1c');
      }
      b.box(0.085, 0.065, L + 0.1, m.clone().multiply(T(x, 1.42, 0)), '#281f1c');
      b.box(0.055, 0.045, L, m.clone().multiply(T(x, 1.0, 0)), '#281f1c');
    }
  }

  // ---------------------------------------------------------------- rocks
  {
    const rocks: [number, number, number][] = [
      [4.2, -2.7, 0.55],
      [5.3, -3.7, 0.72],
      [5.7, -2.5, 0.5],
      [3.5, -4.0, 0.45],
      [4.4, -4.7, 0.62],
      [3.0, -3.0, 0.5],
      [7.6, -2.6, 0.5],
      [9.2, -3.3, 0.78],
      [13.6, -2.9, 0.6],
      [15.2, -3.5, 0.82],
      [16.8, -2.5, 0.5],
      [18.6, -3.1, 0.7],
      [20.4, -2.7, 0.55],
      [22.3, -3.4, 0.9],
      [24.0, -2.6, 0.6],
      [25.6, -3.2, 0.75],
      [27.4, -2.8, 0.6],
      [29.2, -3.5, 0.85],
      [31.0, -2.7, 0.6],
      [33.0, -3.3, 0.8],
      [34.8, -2.6, 0.55],
      [36.6, -3.1, 0.7],
      [38.3, -2.6, 0.6],
      [9.0, 2.9, 0.6],
      [14.2, 4.4, 0.85],
      [19.0, 3.9, 0.7],
      [25.2, 3.4, 0.9],
      [30.4, 3.2, 0.75],
      [34.0, 2.9, 0.65],
      [38.6, 3.6, 0.95],
      [42.6, 3.9, 0.8],
      [46.8, 3.4, 0.7],
      [38.9, -1.9, 0.7],
      [39.2, 1.6, 0.6],
      [42.9, -1.8, 0.8],
      [43.0, 1.7, 0.65],
      [44.6, -2.2, 0.6],
      [46.2, -2.6, 0.75],
      [48.5, -2.8, 0.7],
      [50.5, -2.5, 0.6],
      [52.6, -2.9, 0.8],
      [55.0, -2.6, 0.65],
      [57.5, -2.8, 0.7],
      [60.0, -2.6, 0.75],
    ];
    const geo = rockGeometry(7);
    const inst = new THREE.InstancedMesh(geo, propMaterial(), rocks.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const c = new THREE.Color();
    const w = new THREE.Vector3();
    rocks.forEach(([s, d, size], i) => {
      const dS = shoreD(s);
      toWorld(s, d, 0, w);
      let y: number;
      if (d < dS) y = -0.1 - Math.min(0.22, (dS - d) * 0.22);
      else y = heightFromSD(s, d, w.x, w.z).h - 0.08;
      e.set(r() * 0.35, r() * Math.PI * 2, r() * 0.35);
      q.setFromEuler(e);
      m.compose(
        new THREE.Vector3(w.x, y, w.z),
        q,
        new THREE.Vector3(size * (0.9 + r() * 0.45), size * (0.62 + r() * 0.35), size * (0.9 + r() * 0.45)),
      );
      inst.setMatrixAt(i, m);
      const t = 0.8 + r() * 0.38;
      c.setRGB(t, t * (0.98 + r() * 0.06), t * (1.0 + r() * 0.08));
      inst.setColorAt(i, c);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.frustumCulled = false;
    group.add(inst);
  }

  // ---------------------------------------------------------------- cabin
  {
    const m = frameMatrix(43.0, 18.5, 1.2, 0.2);
    b.box(7, 3.4, 5.5, m.clone().multiply(T(0, 1.7, 0)), '#b39376');
    b.box(7.6, 0.22, 6.1, m.clone().multiply(T(0, 3.5, 0)), '#3b2f2b');
    const roof = new THREE.ConeGeometry(5.2, 2.2, 4);
    roof.rotateY(Math.PI / 4);
    roof.scale(1.15, 1, 0.92);
    b.add(roof, m.clone().multiply(T(0, 4.7, 0)), '#40332e');
    b.box(1.0, 1.1, 0.06, m.clone().multiply(T(-1.6, 2.0, 2.76)), '#f3b08a', 1);
    b.box(0.06, 1.1, 1.0, m.clone().multiply(T(-3.52, 2.0, 0.4)), '#f3b08a', 1);
  }

  // ---------------------------------------------------------------- island
  {
    const ix = 13;
    const iz = -78;
    const mound = new THREE.SphereGeometry(1, 22, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    mound.scale(7.6, 1.5, 6.2);
    b.add(mound, T(ix, -0.3, iz), '#3d5a25');
  }

  // ---------------------------------------------------------------- lantern tree dressing
  {
    const s = 44.2;
    const d = 5.3;
    const w = toWorld(s, d);
    const gy = heightFromSD(s, d, w.x, w.z).h;
    const anchor = (ds: number, dd: number, h: number) => {
      const p = toWorld(s + ds, d + dd);
      return new THREE.Vector3(p.x, gy + h, p.z);
    };
    const trunkTop = new THREE.Vector3(w.x, gy + 6.4, w.z);
    const a1 = anchor(-1.5, -1.7, 5.1);
    const a2 = anchor(-2.7, -0.7, 6.3);
    const a3 = anchor(-0.9, 1.9, 6.0);
    b.add(tubeGeometry([trunkTop.clone(), trunkTop.clone().lerp(a1, 0.5).add(new THREE.Vector3(0, 0.5, 0)), a1], [0.26, 0.16, 0.07], 6), new THREE.Matrix4(), '#2c2422');
    b.add(tubeGeometry([trunkTop.clone(), trunkTop.clone().lerp(a2, 0.5).add(new THREE.Vector3(0, 0.7, 0)), a2], [0.24, 0.15, 0.06], 6), new THREE.Matrix4(), '#2c2422');
    b.add(tubeGeometry([trunkTop.clone(), trunkTop.clone().lerp(a3, 0.5).add(new THREE.Vector3(0, 0.5, 0)), a3], [0.26, 0.16, 0.08], 6), new THREE.Matrix4(), '#2c2422');

    const lantern = (anchorPt: THREE.Vector3, rope: number, phase: number, size: number) => {
      const g = new THREE.Group();
      const bb = new MeshBuilder();
      bb.cyl(0.01, 0.01, rope, T(0, -rope / 2, 0), '#2a2422', 5);
      buildLantern(bb, T(0, -rope - 0.24, 0), 0.22, 0.34);
      const mesh = new THREE.Mesh(bb.build(), propMaterial());
      g.add(mesh);
      g.add(addGlow(new THREE.Vector3(0, -rope - 0.24, 0), size));
      g.position.copy(anchorPt);
      group.add(g);
      swayers.push({ obj: g, amp: 0.07, speed: 1.3, phase, axis: 'z' });
    };
    lantern(a1, 0.9, 0.3, 2.2);
    lantern(a2, 1.5, 1.9, 2.0);

    // swing
    {
      const g = new THREE.Group();
      const bb = new MeshBuilder();
      const rope = 5.0;
      for (const x of [-0.55, 0.55]) bb.cyl(0.017, 0.017, rope, T(x, -rope / 2, 0), '#3b3633', 5);
      bb.box(1.36, 0.05, 0.34, T(0, -rope, 0), '#7c5c3e');
      const mesh = new THREE.Mesh(bb.build(), propMaterial());
      g.add(mesh);
      g.position.copy(a3);
      g.rotation.y = 0.4;
      group.add(g);
      swayers.push({ obj: g, amp: 0.045, speed: 0.9, phase: 0.8, axis: 'x' });
    }

    // bunting
    {
      const p0 = anchor(-0.4, -0.5, 6.9);
      const p1 = anchor(-3.4, 2.6, 5.6);
      const n = 12;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const p = p0.clone().lerp(p1, t);
        p.y -= Math.sin(t * Math.PI) * 0.45;
        pts.push(p);
      }
      for (let i = 0; i < n; i++) {
        b.add(tubeGeometry([pts[i], pts[i + 1]], [0.008, 0.008], 3), new THREE.Matrix4(), '#2b2523');
      }
      const cols = ['#c9372f', '#efe5da', '#e88aa0', '#efe5da'];
      for (let i = 1; i < n; i++) {
        const p = pts[i];
        const dir = pts[i + 1].clone().sub(pts[i - 1]).normalize();
        const g = new THREE.BufferGeometry();
        const a = p.clone().addScaledVector(dir, -0.11);
        const c = p.clone().addScaledVector(dir, 0.11);
        const e = p.clone().add(new THREE.Vector3(0, -0.26, 0));
        g.setAttribute('position', new THREE.Float32BufferAttribute([a.x, a.y, a.z, c.x, c.y, c.z, e.x, e.y, e.z], 3));
        g.computeVertexNormals();
        b.add(g, new THREE.Matrix4(), cols[i % cols.length]);
      }
    }
  }

  const staticMesh = new THREE.Mesh(b.build(), propMaterial());
  staticMesh.frustumCulled = false;
  group.add(staticMesh);

  return { group, billboards, swayers, floaters };
}
