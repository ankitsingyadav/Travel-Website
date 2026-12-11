import * as THREE from 'three';
import { GLSL_COMMON, SUN_DIR, U, uniforms } from './shared';
import { makeGlowTexture } from './textures';
import { buildSky, buildSunGlow } from './sky';
import { buildPath, buildTerrain, type ShadowBlob } from './terrain';
import { buildGrass } from './grass';
import { buildFoliage, buildTrunks } from './trees';
import { BUSHES, ISLAND_TREES, TREES } from './data';
import { buildBackdrop } from './backdrop';
import { buildProps } from './props';
import { Water } from './water';
import { buildBirds, buildLeaves, buildWindRibbons } from './wind';
import { cameraAt, DURATION, type Pose } from './camera';
import { propMaterial } from './geo';
import { toWorld } from './layout';
import { WIND_DIR } from './shared';

const DEG = Math.PI / 180;
const WIND_AZ = (Math.atan2(WIND_DIR.x, -WIND_DIR.y) * 180) / Math.PI;

export interface EngineCallbacks {
  onTime?: (t: number, progress: number, yaw: number) => void;
  onReady?: () => void;
  onQuality?: (q: number) => void;
  /** flash 0..1, dark 0..1, and the bolt position on screen (0..1). */
  onFlash?: (flash: number, dark: number, x: number, y: number, strike: boolean) => void;
}

export class Engine {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private water: Water;
  private sky: THREE.Mesh;
  private sunGlow: THREE.Mesh;
  private leaves: THREE.Mesh;
  private ribbons: THREE.Mesh;
  private birds: THREE.Mesh;
  private grass: THREE.Mesh;
  private billboards: THREE.Mesh[] = [];
  private swayers: { obj: THREE.Object3D; amp: number; speed: number; phase: number; axis: 'x' | 'z' }[] = [];
  private floaters: { obj: THREE.Object3D; y: number; amp: number; phase: number; roll: number }[] = [];
  private cb: EngineCallbacks;

  private pose: Pose = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, s: 0 };
  private lastS = 0;
  private walkAmp = 0;
  private walkPhase = 0;
  private target = 0;
  private progress = 0;
  private time = 0;
  private last = 0;
  private raf = 0;
  private prScale = 1;
  private frameAvg = 16;
  private frameCount = 0;
  private slowFrames = 0;
  private look = { x: 0, y: 0, tx: 0, ty: 0 };
  private windBoost = 1;
  private windTarget = 1;
  private disposed = false;
  private ready = false;
  private grassCount = 0;
  private fixedQuality = false;
  private active = true;
  private noReflect = false;
  private stormEnabled = true;

  constructor(canvas: HTMLCanvasElement, cb: EngineCallbacks = {}) {
    this.canvas = canvas;
    this.cb = cb;
    const q = new URLSearchParams(window.location.search);
    (window as unknown as { __engine?: Engine }).__engine = this;
    const fixedPr = parseFloat(q.get('pr') || '');
    const grassQ = parseFloat(q.get('grass') || '');
    const detailQ = parseFloat(q.get('detail') || '');
    this.noReflect = q.get('noreflect') === '1';
    THREE.ColorManagement.enabled = false;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setClearColor(0xe9a184, 1);
    this.renderer = renderer;

    this.camera = new THREE.PerspectiveCamera(44, 1.9, 0.12, 3200);
    this.camera.layers.enable(1);

    // ---- shadows (blob) -------------------------------------------------
    const shadows: ShadowBlob[] = [];
    const lobes: { c: THREE.Vector3; r: number }[] = [];
    const allTrees = [...TREES, ...ISLAND_TREES];
    for (const t of allTrees) {
      const w = t.world ?? toWorld(t.s, t.d);
      const top = w.y + t.h;
      for (let l = 0; l < t.lobes; l++) {
        const ang = (l / t.lobes) * Math.PI * 2 + t.seed;
        const rad = l === 0 ? 0 : t.r * 0.45;
        lobes.push({ c: new THREE.Vector3(w.x + Math.cos(ang) * rad, top, w.z + Math.sin(ang) * rad), r: t.r * 0.6 });
      }
    }
    for (const l of lobes) {
      shadows.push({ x: l.c.x + l.r * 0.25, z: l.c.z + l.r * 0.5, r: l.r * 1.75, k: 0.5 });
    }
    const bench = toWorld(7.7, 3.15);
    shadows.push({ x: bench.x + 0.4, z: bench.z + 0.7, r: 1.9, k: 0.42 });
    for (const [s, d] of [
      [21.0, 4.75],
      [25.4, 4.5],
      [16.0, 5.3],
      [30.5, 4.9],
      [36.5, 5.6],
      [43.8, 4.3],
      [8.2, 4.7],
    ]) {
      const w = toWorld(s, d);
      shadows.push({ x: w.x + 0.2, z: w.z + 0.5, r: 1.7, k: 0.4 });
    }

    // ---- world ----------------------------------------------------------
    const terrain = buildTerrain(shadows);
    this.scene.add(terrain.mesh, terrain.far, buildPath());

    const foliage = buildFoliage(allTrees, BUSHES, Number.isNaN(detailQ) ? 1 : detailQ);
    this.scene.add(foliage.mesh);
    const trunks = new THREE.Mesh(buildTrunks(allTrees, foliage.lobes), propMaterial());
    trunks.frustumCulled = false;
    this.scene.add(trunks);

    const g = buildGrass(shadows, Number.isNaN(grassQ) ? 1 : grassQ);
    this.grass = g.grass;
    this.grassCount = g.bladeCount;
    this.scene.add(g.grass, g.flowers);

    this.scene.add(buildBackdrop());
    const props = buildProps();
    this.scene.add(props.group);
    this.billboards = props.billboards;
    this.swayers = props.swayers;
    this.floaters = props.floaters;

    this.sky = buildSky();
    this.scene.add(this.sky);
    this.sunGlow = buildSunGlow();
    this.scene.add(this.sunGlow);

    this.water = new Water(512, 256);
    this.water.setReflection(!this.noReflect);
    this.scene.add(this.water.mesh);

    this.leaves = buildLeaves(260);
    this.ribbons = buildWindRibbons();
    this.birds = buildBirds();
    this.scene.add(this.leaves, this.ribbons, this.birds);

    if (!Number.isNaN(fixedPr) && fixedPr > 0) {
      this.prScale = fixedPr;
      this.fixedQuality = true;
    }
    const boltVert = /* glsl */ `
      void main(){ gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
    `;
    this.boltMat = new THREE.ShaderMaterial({
      uniforms: uniforms(),
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: boltVert,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        void main(){ gl_FragColor = vec4(vec3(0.82, 0.90, 1.0) * (0.42 + uFlash * 2.4), 1.0); }
      `,
    });
    this.glowMat = new THREE.ShaderMaterial({
      uniforms: uniforms({ uMap: { value: makeGlowTexture() } }),
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        uniform sampler2D uMap;
        varying vec2 vUv;
        void main(){ gl_FragColor = vec4(vec3(0.62, 0.76, 1.0) * texture2D(uMap, vUv).a * uFlash * 0.62, 1.0); }
      `,
    });

    this.resize();
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private onVisibility = () => {
    if (!document.hidden) this.last = performance.now();
  };

  private resize = () => {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    const pr = Math.min(window.devicePixelRatio || 1, 2) * this.prScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    const v = (2 * Math.atan(Math.tan(38 * DEG) / aspect)) / DEG;
    this.camera.fov = Math.min(66, Math.max(42, v));
    this.camera.updateProjectionMatrix();
    this.water.setSize(Math.round(w * pr * 0.5), Math.round(h * pr * 0.5));
  };

  /** Pause rendering when the scene is scrolled out of view. */
  setActive(v: boolean) {
    this.active = v;
  }

  setStormEnabled(enabled: boolean) {
    this.stormEnabled = enabled;
  }

  /** Wind strength and its heading relative to the camera (0 = away, 90 = right). */
  windInfo() {
    return { strength: U.uWindStrength.value, rel: WIND_AZ - this.pose.yaw / DEG };
  }

  setProgress(p: number) {
    this.target = Math.min(1, Math.max(0, p));
  }

  /** Scroll velocity in progress units per second – feeds the gusts. */
  setWindBoost(v: number) {
    this.windTarget = Math.min(1.9, Math.max(1, 1 + v * 9));
  }

  setLook(nx: number, ny: number) {
    this.look.tx = nx;
    this.look.ty = ny;
  }

  private prePass = (vc: THREE.PerspectiveCamera) => {
    this.sky.position.copy(vc.position);
    this.sunGlow.position.copy(vc.position).addScaledVector(SUN_DIR, 170);
    this.sunGlow.quaternion.copy(vc.quaternion);
    for (const b of this.billboards) b.quaternion.copy(vc.quaternion);
  };

  private frames = 0;
  private strike: { t0: number; len: number; pulses: { t: number; decay: number }[] } | null = null;
  private nextStrike = 5;
  private flash = 0;
  private dark = 0;
  private stormHold = 0;
  private bolt: THREE.Object3D | null = null;
  private boltMat: THREE.ShaderMaterial;
  private glowMat: THREE.ShaderMaterial;
  private flashScreen = new THREE.Vector2(0.5, 0.3);

  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    if (!this.active) {
      this.last = now;
      return;
    }
    const rawDt = (now - this.last) / 1000;
    this.last = now;
    this.update(Math.min(0.05, Math.max(0, rawDt)));
    this.render();
    if (!this.ready) {
      this.ready = true;
      this.cb.onReady?.();
    }
    this.cb.onTime?.(this.progress * DURATION, this.progress, this.pose.yaw);

    // adaptive quality
    if (!this.fixedQuality && rawDt > 0 && rawDt < 1) {
      this.frameAvg = this.frameAvg * 0.92 + rawDt * 1000 * 0.08;
      this.frameCount++;
      if (this.frameCount > 45) {
        if (this.frameAvg > 30) {
          this.slowFrames++;
          if (this.slowFrames > 20) {
            this.slowFrames = 0;
            this.frameCount = 0;
            if (this.prScale > 0.62) {
              this.prScale = Math.max(0.6, this.prScale - 0.18);
              this.resize();
              this.cb.onQuality?.(this.prScale);
            } else if (this.grassCount > 20000) {
              this.grassCount = Math.round(this.grassCount * 0.6);
              (this.grass.geometry as THREE.InstancedBufferGeometry).instanceCount = this.grassCount;
              this.frameAvg = 20;
            }
          }
        } else {
          this.slowFrames = Math.max(0, this.slowFrames - 1);
        }
      }
    }
  };

  private update(dt: number) {
    this.time += dt;
    this.frames++;
    // smoothed scroll -> camera
    const k = 1 - Math.exp(-dt * 6.5);
    this.progress += (this.target - this.progress) * k;
    if (Math.abs(this.target - this.progress) < 0.00005) this.progress = this.target;

    // wind
    this.windBoost += (this.windTarget - this.windBoost) * (1 - Math.exp(-dt * 3));
    this.windTarget += (1 - this.windTarget) * (1 - Math.exp(-dt * 2.2));
    const gust = 0.88 + 0.22 * Math.sin(this.time * 0.37) + 0.1 * Math.sin(this.time * 1.13 + 1.0);
    U.uWindStrength.value = gust * this.windBoost;
    U.uTime.value = this.time;

    this.updateLightning(dt);

    // camera + realistic human walking cadence
    cameraAt(this.progress * DURATION, this.pose);
    const stepSpeed = Math.abs(this.pose.s - this.lastS) / Math.max(dt, 0.001);
    this.lastS = this.pose.s;
    const targetAmp = Math.min(1, stepSpeed / 1.35);
    const ampRate = targetAmp > this.walkAmp ? 6 : 4;
    this.walkAmp += (targetAmp - this.walkAmp) * (1 - Math.exp(-dt * ampRate));

    this.walkPhase += Math.min(stepSpeed, 2.0) * dt * 2.4;
    const bobY = Math.sin(this.walkPhase * 2) * 0.026 * this.walkAmp;
    const sway = Math.sin(this.walkPhase) * 0.009 * this.walkAmp;
    const roll = Math.sin(this.walkPhase) * 0.0018 * this.walkAmp;

    this.look.x += (this.look.tx - this.look.x) * (1 - Math.exp(-dt * 4));
    this.look.y += (this.look.ty - this.look.y) * (1 - Math.exp(-dt * 4));

    const cam = this.camera;
    const rightX = Math.cos(this.pose.yaw);
    const rightZ = Math.sin(this.pose.yaw);
    cam.position.set(
      this.pose.pos.x + rightX * sway,
      this.pose.pos.y + bobY,
      this.pose.pos.z + rightZ * sway,
    );
    cam.rotation.set(
      this.pose.pitch + this.look.y * 0.022,
      -(this.pose.yaw + this.look.x * 0.03),
      roll,
      'YXZ',
    );
    cam.updateMatrixWorld();

    // animated props
    const ws = U.uWindStrength.value;
    for (const s of this.swayers) {
      const a = Math.sin(this.time * s.speed + s.phase) * s.amp * (0.5 + ws * 0.7) + 0.03 * ws;
      if (s.axis === 'x') s.obj.rotation.x = a;
      else s.obj.rotation.z = a;
    }
    for (const f of this.floaters) {
      f.obj.position.y = f.y + Math.sin(this.time * 1.4 + f.phase) * f.amp;
      f.obj.rotation.z = Math.sin(this.time * 1.1 + f.phase * 1.7) * f.roll;
    }

  }

  /** A jagged ribbon from `top` down to `base`, facing the camera. */
  private boltGeometry(top: THREE.Vector3, base: THREE.Vector3, right: THREE.Vector3, width: number, steps: number, jitter: number) {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const p = top.clone().lerp(base, f);
      const j = jitter * (1 - f * 0.45);
      p.x += (Math.random() - 0.5) * j;
      p.z += (Math.random() - 0.5) * j * 0.6;
      p.y += (Math.random() - 0.5) * j * 0.12;
      const w = width * (1 - f * 0.55);
      pos.push(p.x - right.x * w, p.y, p.z - right.z * w, p.x + right.x * w, p.y, p.z + right.z * w);
      if (i < steps) {
        const k = i * 2;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }

  private startStrike() {
    const cam = this.camera;
    const yaw = this.pose.yaw + (Math.random() - 0.5) * 0.62;
    const dist = 230 + Math.random() * 60;
    const base = new THREE.Vector3(Math.sin(yaw) * dist, 2, -Math.cos(yaw) * dist);
    const top = base.clone();
    top.y = 135 + Math.random() * 35;
    top.x += (Math.random() - 0.5) * 46;
    const right = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));

    const group = new THREE.Group();
    group.add(new THREE.Mesh(this.boltGeometry(top, base, right, 1.5, 24, 15), this.boltMat));
    // a couple of forks
    const forks = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < forks; i++) {
      const f = 0.25 + Math.random() * 0.4;
      const from = top.clone().lerp(base, f);
      const to = from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 70, -(20 + Math.random() * 40), (Math.random() - 0.5) * 30));
      group.add(new THREE.Mesh(this.boltGeometry(from, to, right, 0.7, 10, 9), this.boltMat));
    }
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.glowMat);
    glow.position.copy(top.clone().lerp(base, 0.45));
    glow.scale.set(145, 145, 1);
    glow.quaternion.copy(cam.quaternion);
    group.add(glow);
    group.renderOrder = 40;
    this.scene.add(group);
    if (this.bolt) {
      this.scene.remove(this.bolt);
      this.bolt.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    }
    this.bolt = group;

    // light direction and where the bolt sits on screen
    const mid = top.clone().lerp(base, 0.45);
    U.uFlashDir.value.copy(mid).sub(cam.position).normalize();
    const ndc = mid.clone().project(cam);
    this.flashScreen.set(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);

    const pulses = [
      { t: 0, decay: 0.07 },
      { t: 0.13 + Math.random() * 0.05, decay: 0.1 },
    ];
    if (Math.random() < 0.6) pulses.push({ t: 0.3 + Math.random() * 0.12, decay: 0.16 });
    const len = pulses[pulses.length - 1].t + 0.75;
    this.strike = { t0: this.time, len, pulses };
    this.stormHold = len;
  }

  private updateLightning(dt: number) {
    if (!this.stormEnabled) {
      this.strike = null;
      this.stormHold = 0;
      this.nextStrike = this.time + 5;
      this.flash *= Math.exp(-dt * 12);
      this.dark *= Math.exp(-dt * 5);
      if (this.flash < 0.001) this.flash = 0;
      if (this.dark < 0.001) this.dark = 0;
      U.uFlash.value = this.flash;
      U.uFlashDark.value = this.dark;
      if (this.bolt) this.bolt.visible = this.flash > 0.01;
      this.cb.onFlash?.(this.flash, this.dark, this.flashScreen.x, this.flashScreen.y, false);
      return;
    }

    if (!this.strike && this.time > this.nextStrike) {
      this.startStrike();
    }
    let f = 0;
    if (this.strike) {
      const e = this.time - this.strike.t0;
      for (const p of this.strike.pulses) {
        const x = e - p.t;
        if (x >= 0) f = Math.max(f, Math.exp(-x / p.decay));
      }
      if (e > this.strike.len) {
        this.strike = null;
        this.nextStrike = this.time + 7 + Math.random() * 11;
      }
    }
    this.flash = f;
    this.stormHold = Math.max(0, this.stormHold - dt);
    this.dark = this.stormHold > 0 ? 0.3 : 0;
    U.uFlash.value = f;
    U.uFlashDark.value = this.dark;
    if (this.bolt) this.bolt.visible = f > 0.01;
    this.cb.onFlash?.(f, this.dark, this.flashScreen.x, this.flashScreen.y, !!this.strike);
  }

  private render() {
    const cam = this.camera;
    // uniforms that follow the camera
    (this.leaves.material as THREE.ShaderMaterial).uniforms.uCam.value.copy(cam.position);
    (this.ribbons.material as THREE.ShaderMaterial).uniforms.uCam.value.copy(cam.position);
    (this.birds.material as THREE.ShaderMaterial).uniforms.uCam.value.copy(cam.position);

    // reflection pass
    this.prePass(cam);
    if (!this.noReflect) this.water.render(this.renderer, this.scene, cam, this.prePass);

    // main pass
    this.prePass(cam);
    this.renderer.render(this.scene, cam);
  }

  /** Debug helper: render one frame now and return it as a PNG data URL. */
  snap() {
    this.render();
    return this.canvas.toDataURL('image/png');
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.renderer.dispose();
  }
}
