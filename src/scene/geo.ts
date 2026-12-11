import * as THREE from 'three';
import { GLSL_COMMON, uniforms } from './shared';
import { pathAt } from './layout';

/** Accumulates simple primitives into one vertex-coloured geometry. */
export class MeshBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private emi: number[] = [];

  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.ColorRepresentation, emissive = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const c = new THREE.Color(color);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.nor.push(v.x, v.y, v.z);
      this.col.push(c.r, c.g, c.b);
      this.emi.push(emissive);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
    return this;
  }

  box(w: number, h: number, d: number, m: THREE.Matrix4, color: THREE.ColorRepresentation, emissive = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), m, color, emissive);
  }

  cyl(rTop: number, rBot: number, h: number, m: THREE.Matrix4, color: THREE.ColorRepresentation, seg = 8, emissive = 0) {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg), m, color, emissive);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aEmissive', new THREE.Float32BufferAttribute(this.emi, 1));
    return g;
  }
}

export const PROP_VERT = /* glsl */ `
  ${GLSL_COMMON}
  attribute vec3 aColor;
  attribute float aEmissive;
  varying vec3 vColor;
  varying float vEmi;
  varying vec3 vN;
  varying vec3 vToP;
  void main(){
    #ifdef USE_INSTANCING
      mat4 m = modelMatrix * instanceMatrix;
    #else
      mat4 m = modelMatrix;
    #endif
    vec4 wp = m * vec4(position, 1.0);
    vec3 sc = vec3(dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, m[2].xyz));
    vN = normalize(mat3(m) * (normal / sc));
    vColor = aColor;
    #ifdef USE_INSTANCING_COLOR
      vColor *= instanceColor;
    #endif
    vEmi = aEmissive;
    vToP = wp.xyz - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PROP_FRAG = /* glsl */ `
  ${GLSL_COMMON}
  varying vec3 vColor;
  varying float vEmi;
  varying vec3 vN;
  varying vec3 vToP;
  void main(){
    vec3 N = normalize(vN);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(-vToP);
    vec3 c = lit(vColor, N, V, 1.0);
    c = mix(c, vColor * 1.12, vEmi);
    gl_FragColor = vec4(applyFog(c, vToP), 1.0);
  }
`;

export function propMaterial(extra: Record<string, THREE.IUniform> = {}, opts: THREE.ShaderMaterialParameters = {}) {
  return new THREE.ShaderMaterial({
    uniforms: uniforms(extra),
    vertexShader: PROP_VERT,
    fragmentShader: PROP_FRAG,
    side: THREE.DoubleSide,
    ...opts,
  });
}

export const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
export const Rx = (a: number) => new THREE.Matrix4().makeRotationX(a);
export const Ry = (a: number) => new THREE.Matrix4().makeRotationY(a);
export const Rz = (a: number) => new THREE.Matrix4().makeRotationZ(a);
export const Sc = (x: number, y: number, z: number) => new THREE.Matrix4().makeScale(x, y, z);

/**
 * Matrix whose +X is the path's right normal (towards the park), +Y is up and
 * +Z points back along the path (towards the camera at the start).
 */
export function frameMatrix(s: number, d: number, y: number, yaw = 0) {
  const p = pathAt(s);
  const m = new THREE.Matrix4();
  m.makeBasis(new THREE.Vector3(p.nx, 0, p.nz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-p.hx, 0, -p.hz));
  if (yaw) m.multiply(new THREE.Matrix4().makeRotationY(yaw));
  m.setPosition(p.x + p.nx * d, y, p.z + p.nz * d);
  return m;
}
