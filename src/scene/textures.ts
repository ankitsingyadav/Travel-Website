import * as THREE from 'three';
import { rng } from './shared';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finish(c: HTMLCanvasElement, repeat = false, mip = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.generateMipmaps = mip;
  t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 16;
  t.needsUpdate = true;
  return t;
}

function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, wid: number, ang: number, fill: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.45, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.45, wid, 0, 0);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,30,15,0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(len * 0.08, 0);
  ctx.lineTo(len * 0.9, 0);
  ctx.stroke();
  ctx.restore();
}

/** A clump of leaves used on the foliage cards. */
export function makeLeafCardTexture() {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d')!;
  const r = rng(11);
  const greens = ['#3d6a2c', '#4b7d33', '#2f5a27', '#5d8f3a', '#35602b', '#6ea043', '#44742f'];
  for (let i = 0; i < 17; i++) {
    const a = r() * Math.PI * 2;
    const rad = r() * 44;
    leaf(ctx, S / 2 + Math.cos(a) * rad, S / 2 + Math.sin(a) * rad, 52 + r() * 36, 16 + r() * 10, a + (r() - 0.5) * 1.1, greens[Math.floor(r() * 4)]);
  }
  for (let i = 0; i < 20; i++) {
    const a = r() * Math.PI * 2;
    const rad = r() * 72;
    leaf(ctx, S / 2 + Math.cos(a) * rad, S / 2 + Math.sin(a) * rad, 34 + r() * 30, 11 + r() * 8, a + (r() - 0.5) * 1.4, greens[2 + Math.floor(r() * 5)]);
  }
  return finish(c, false, true);
}

/** Single small leaf for the wind-borne particles. */
export function makeLeafParticleTexture() {
  const S = 64;
  const c = canvas(S, S);
  const ctx = c.getContext('2d')!;
  leaf(ctx, 6, S / 2, S - 12, 15, 0, '#ffffff');
  const t = finish(c, false, true);
  return t;
}

/** Flower atlas: [red, white, yellow] side by side. */
export function makeFlowerTexture() {
  const S = 128;
  const c = canvas(S * 3, S);
  const ctx = c.getContext('2d')!;
  const cols = ['#e8352b', '#fbf6ee', '#f4cf4f'];
  for (let i = 0; i < 3; i++) {
    const cx = S * i + S / 2;
    const cy = S / 2;
    ctx.fillStyle = cols[i];
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26, 25, 19, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = i === 0 ? '#ffb347' : '#f2c14e';
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  return finish(c, false, true);
}

/** Fine, softly joined sandstone setts, tileable. */
export function makeCobbleTexture() {
  const S = 1024;
  const c = canvas(S, S);
  const ctx = c.getContext('2d')!;
  const r = rng(7);
  ctx.fillStyle = '#a5947b';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    const x = r() * S;
    const y = r() * S;
    ctx.fillStyle = r() > 0.5 ? 'rgba(226,211,183,0.20)' : 'rgba(75,70,62,0.12)';
    ctx.fillRect(x, y, 1 + r() * 2, 1 + r() * 2);
  }
  const cells = 22;
  const cell = S / cells;
  // jittered lattice – neighbouring stones share corners so the joints are even
  const P: [number, number][][] = [];
  for (let gy = 0; gy < cells; gy++) {
    P.push([]);
    for (let gx = 0; gx < cells; gx++) {
      P[gy].push([(gx + 0.5 + (r() - 0.5) * 0.52) * cell, (gy + 0.5 + (r() - 0.5) * 0.52) * cell]);
    }
  }
  const at = (gx: number, gy: number) => P[((gy % cells) + cells) % cells][((gx % cells) + cells) % cells];
  const path = (pts: [number, number][], cx: number, cy: number, shrink: number, ox: number, oy: number) => {
    const q = pts.map((p) => [cx + (p[0] - cx) * shrink + ox, cy + (p[1] - cy) * shrink + oy] as [number, number]);
    const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    ctx.beginPath();
    const m0 = mid(q[q.length - 1], q[0]);
    ctx.moveTo(m0[0], m0[1]);
    for (let k = 0; k < q.length; k++) {
      const m = mid(q[k], q[(k + 1) % q.length]);
      ctx.quadraticCurveTo(q[k][0], q[k][1], m[0], m[1]);
    }
    ctx.closePath();
  };
  const stone = (pts: [number, number][], ox: number, oy: number) => {
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
    const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const tone = 151 + r() * 28;
    const warm = r() * 12;
    path(pts, cx, cy, 0.94, ox + 2, oy + 2);
    ctx.fillStyle = 'rgba(58,52,44,0.28)';
    ctx.fill();
    path(pts, cx, cy, 0.93, ox, oy);
    ctx.fillStyle = `rgb(${Math.round(tone + warm)},${Math.round(tone * 0.96)},${Math.round(tone * 0.88)})`;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(67,61,52,0.20)';
    ctx.stroke();
    path(pts, cx, cy, 0.84, ox - 1, oy - 1);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(244,230,202,0.20)';
    ctx.stroke();
    ctx.save();
    path(pts, cx, cy, 0.91, ox, oy);
    ctx.clip();
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(244,232,207,0.12)' : 'rgba(93,87,76,0.10)';
      ctx.beginPath();
      ctx.ellipse(cx + ox + (r() - 0.5) * cell * 0.8, cy + oy + (r() - 0.5) * cell * 0.8, 4 + r() * 14, 3 + r() * 8, r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const a = at(gx, gy);
      const b = at(gx + 1, gy);
      const d = at(gx, gy + 1);
      const e = at(gx + 1, gy + 1);
      const quad: [number, number][] = [a, b, e, d];
      const split = r() < 0.34;
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const w = [ox * S, oy * S] as [number, number];
          if (split) {
            const t = 0.35 + r() * 0.3;
            const m1: [number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
            const m2: [number, number] = [d[0] + (e[0] - d[0]) * t, d[1] + (e[1] - d[1]) * t];
            stone([a, m1, m2, d], w[0], w[1]);
            stone([m1, b, e, m2], w[0], w[1]);
          } else {
            stone(quad, w[0], w[1]);
          }
        }
      }
    }
  }
  return finish(c, true, true);
}

/** Soft radial glow. */
export function makeGlowTexture() {
  const S = 128;
  const c = canvas(S, S);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.14)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return finish(c, false, true);
}

/**
 * A strip of tree silhouettes for the far shore. `kind` picks the mix:
 * 0 = mostly broadleaf, 1 = mixed, 2 = mostly conifer.
 */
export function makeForestStripTexture(seed: number, kind: number) {
  const W = 2048;
  const H = 256;
  const c = canvas(W, H);
  const ctx = c.getContext('2d')!;
  const r = rng(seed);
  const TAU = Math.PI * 2;
  const P = (x: number, f: number, ph: number) => Math.sin((x / W) * TAU * f + ph);
  const line = (x: number) =>
    H *
    (0.47 + 0.12 * P(x, 3, seed) + 0.075 * P(x, 7, seed * 2.1) + 0.05 * P(x, 17, seed * 3.3) + 0.03 * P(x, 41, seed * 1.7));

  // continuous canopy mass
  ctx.fillStyle = '#6a3a3a';
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 4) ctx.lineTo(x, line(x));
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();

  const blob = (x: number, y: number, rx: number, ry: number, shade: number) => {
    ctx.fillStyle = `rgb(${Math.round(112 * shade)},${Math.round(62 * shade)},${Math.round(60 * shade)})`;
    for (const ox of [-W, 0, W]) {
      ctx.beginPath();
      ctx.ellipse(x + ox, y, rx, ry, 0, 0, TAU);
      ctx.fill();
    }
  };
  // crowns along the canopy line
  for (let i = 0; i < 120; i++) {
    const x = r() * W;
    const y = line(x) + (r() - 0.35) * H * 0.07;
    const rad = H * (0.045 + r() * 0.07);
    blob(x, y, rad * (0.9 + r() * 0.5), rad, 0.82 + r() * 0.3);
  }
  // taller individuals rising above the mass
  const tall = 34;
  for (let i = 0; i < tall; i++) {
    const x = ((i + r() * 0.8) / tall) * W;
    const base = line(x) + H * 0.06;
    const conifer = r() < [0.14, 0.36, 0.62][kind];
    const h = H * (conifer ? 0.3 : 0.22) * (0.75 + r() * 0.6);
    const shade = 0.8 + r() * 0.35;
    if (conifer) {
      const tiers = 7;
      for (let k = 0; k < tiers; k++) {
        const f = k / tiers;
        const w = h * (0.24 * (1 - f * 0.8));
        const y0 = base - h * (0.1 + f * 0.78);
        ctx.fillStyle = `rgb(${Math.round(104 * shade)},${Math.round(58 * shade)},${Math.round(58 * shade)})`;
        for (const ox of [-W, 0, W]) {
          ctx.beginPath();
          ctx.moveTo(x + ox - w, y0);
          ctx.lineTo(x + ox, y0 - h * 0.26);
          ctx.lineTo(x + ox + w, y0);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else {
      for (let k = 0; k < 8; k++) {
        const a = r() * TAU;
        const rad = h * (0.18 + r() * 0.16);
        blob(x + Math.cos(a) * h * 0.2, base - h * 0.55 - (k / 8) * h * 0.3 + Math.sin(a) * h * 0.1, rad, rad * 0.88, shade * (0.88 + (k / 8) * 0.25));
      }
    }
  }
  // sun catches the crowns: lighter towards the top of the strip
  ctx.globalCompositeOperation = 'source-atop';
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(255,190,150,0.30)');
  g.addColorStop(0.55, 'rgba(255,170,140,0.10)');
  g.addColorStop(1, 'rgba(40,10,20,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  const t = finish(c, true, true);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
