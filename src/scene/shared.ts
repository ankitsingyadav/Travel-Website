import * as THREE from 'three';

/**
 * Shared uniforms + GLSL library.
 * Every material in the scene spreads `U` into its uniforms so a single
 * update per frame drives sky, fog, light and wind everywhere.
 */

export const SUN_DIR = new THREE.Vector3(0.0, 0.068, -1).normalize();
// wind blows from the lake (west) towards the park (east), slightly forward
export const WIND_DIR = new THREE.Vector2(0.93, -0.36).normalize();

export const U = {
  uTime: { value: 0 },
  uSunDir: { value: SUN_DIR.clone() },
  uWindDir: { value: WIND_DIR.clone() },
  uWindStrength: { value: 1 },
  uFogDensity: { value: 0.0062 },
  uGust: { value: 0.5 },
  // lightning: white key light from the bolt, and the darkening of the sky
  uFlash: { value: 0 },
  uFlashDark: { value: 0 },
  uFlashDir: { value: new THREE.Vector3(0, 0.35, -1).normalize() },
};

export function uniforms(extra: Record<string, THREE.IUniform> = {}) {
  return { ...U, uFogMul: { value: 1 }, ...extra };
}

export const GLSL_COMMON = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec2 uWindDir;
uniform float uWindStrength;
uniform float uFogDensity;
uniform float uFogMul;
uniform float uFlash;
uniform float uFlashDark;
uniform vec3 uFlashDir;

float hash12(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  float a = hash12(i), b = hash12(i+vec2(1.0,0.0)), c = hash12(i+vec2(0.0,1.0)), d = hash12(i+vec2(1.0,1.0));
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for(int i=0;i<4;i++){ v += a*vnoise(p); p = p*2.03 + vec2(17.3, 9.1); a *= 0.5; }
  return v;
}

// travelling gust front in the wind direction, 0..1
float windGust(vec2 p){
  vec2 d = uWindDir;
  float along = dot(p, d);
  float across = dot(p, vec2(-d.y, d.x));
  float t = uTime;
  float w1 = sin(along*0.30 - t*1.85 + sin(across*0.26 + t*0.31)*1.3);
  float w2 = sin(along*0.82 - t*3.05 + across*0.52);
  float w3 = sin(along*0.10 - t*0.65);
  return clamp(0.5 + 0.27*w1 + 0.14*w2 + 0.13*w3, 0.0, 1.0);
}

// sunset sky: orange horizon -> pink -> mauve -> purple
vec3 skyGradient(vec3 d){
  float h = clamp(d.y, 0.0, 1.0);
  vec3 c0 = vec3(1.000, 0.710, 0.475);
  vec3 c1 = vec3(0.985, 0.510, 0.480);
  vec3 c2 = vec3(0.790, 0.440, 0.585);
  vec3 c3 = vec3(0.520, 0.345, 0.620);
  vec3 c4 = vec3(0.365, 0.285, 0.555);
  vec3 c = mix(c0, c1, smoothstep(0.0, 0.16, h));
  c = mix(c, c2, smoothstep(0.15, 0.28, h));
  c = mix(c, c3, smoothstep(0.25, 0.37, h));
  c = mix(c, c4, smoothstep(0.40, 0.92, h));
  float sd = max(dot(normalize(d), uSunDir), 0.0);
  float glow = pow(sd, 6.0) * 0.26 + pow(sd, 48.0) * 0.52;
  c = mix(c, vec3(1.0, 0.90, 0.80), clamp(glow, 0.0, 0.92));
  return c;
}

vec3 fogColorFor(vec3 dir){
  vec3 d = normalize(vec3(dir.x, max(dir.y, 0.012), dir.z));
  vec3 c = skyGradient(d) * mix(1.0, 0.45, uFlashDark);
  float fd = max(dot(d, uFlashDir), 0.0);
  float lightning = 0.025 + pow(fd, 3.0) * 0.2 + pow(fd, 10.0) * 0.46;
  return c + vec3(0.68, 0.79, 1.0) * uFlash * lightning;
}

vec3 applyFog(vec3 col, vec3 toP){
  float dist = length(toP);
  vec3 dir = toP / max(dist, 0.0001);
  float f = 1.0 - exp(-pow(dist * uFogDensity, 1.32));
  f = clamp(f * uFogMul, 0.0, 1.0);
  return mix(col, fogColorFor(dir), f);
}

vec3 lit(vec3 albedo, vec3 N, vec3 V, float ao){
  vec3 sunCol = vec3(1.00, 0.72, 0.50);
  vec3 skyAmb = vec3(0.78, 0.70, 0.76);
  vec3 gndAmb = vec3(0.40, 0.38, 0.34);
  float ndl = dot(N, uSunDir);
  float wrap = clamp(ndl*0.62 + 0.38, 0.0, 1.0);
  float dim = mix(1.0, 0.34, uFlashDark);
  vec3 amb = mix(gndAmb, skyAmb, N.y*0.5 + 0.5) * ao * dim;
  vec3 col = albedo * (amb + sunCol * wrap*wrap * 0.80 * mix(1.0, 0.45, uFlashDark));
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float back = clamp(dot(-V, uSunDir)*0.5 + 0.5, 0.0, 1.0);
  col += albedo * sunCol * rim * 0.38 * back * dim;
  // Let the bolt light only surfaces facing it, with a restrained cool spill.
  float facingBolt = max(dot(N, uFlashDir), 0.0);
  float fl = pow(facingBolt, 1.25);
  col += albedo * vec3(0.72, 0.84, 1.0) * uFlash * (0.025 + fl * 0.78);
  return col;
}
`;

/** Deterministic RNG so the world is identical on every load. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
