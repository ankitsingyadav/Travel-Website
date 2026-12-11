import * as THREE from 'three';
import { GLSL_COMMON, uniforms } from './shared';

/**
 * Lake surface with a real planar reflection (mirrored camera pass), wind
 * driven ripples, fresnel blend to a blue-grey body colour and sun glitter.
 */
export class Water {
  mesh: THREE.Mesh;
  target: THREE.WebGLRenderTarget;
  virtualCamera = new THREE.PerspectiveCamera();
  textureMatrix = new THREE.Matrix4();
  private material: THREE.ShaderMaterial;

  constructor(width: number, height: number) {
    this.target = new THREE.WebGLRenderTarget(Math.max(2, width), Math.max(2, height), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    });
    const geo = new THREE.PlaneGeometry(5000, 5000, 1, 1);
    geo.rotateX(-Math.PI / 2);
    this.material = new THREE.ShaderMaterial({
      uniforms: uniforms({
        uRefl: { value: this.target.texture },
        uTexMatrix: { value: this.textureMatrix },
        uReflOn: { value: 1 },
      }),
      vertexShader: /* glsl */ `
        uniform mat4 uTexMatrix;
        varying vec3 vWorld;
        varying vec4 vRefl;
        void main(){
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vRefl = uTexMatrix * wp;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        uniform sampler2D uRefl;
        uniform float uReflOn;
        varying vec3 vWorld;
        varying vec4 vRefl;

        vec2 waveGrad(vec2 p, float t){
          vec2 g = vec2(0.0);
          vec2 d1 = normalize(uWindDir + vec2(0.18, 0.34));
          vec2 d2 = normalize(uWindDir + vec2(-0.46, -0.21));
          vec2 d3 = normalize(vec2(-uWindDir.y, uWindDir.x) + uWindDir*0.55);
          g += d1 * cos(dot(p,d1)*0.95 - t*1.15) * 0.55;
          g += d2 * cos(dot(p,d2)*2.2 - t*1.85 + 1.7) * 0.42;
          g += d3 * cos(dot(p,d3)*3.9 - t*2.5 + 4.2) * 0.26;
          g += vec2(vnoise(p*1.6 + t*0.32) - 0.5, vnoise(p*1.6 - t*0.26 + 9.0) - 0.5) * 0.95;
          return g;
        }

        void main(){
          vec3 toP = vWorld - cameraPosition;
          float dist = length(toP);
          vec3 V = toP / dist;
          float fade = 1.0 / (1.0 + dist*0.05);
          float gust = windGust(vWorld.xz);
          vec2 g = waveGrad(vWorld.xz, uTime) * (0.025 + 0.045*gust) * uWindStrength;
          vec3 N = normalize(vec3(-g.x*fade*1.8, 1.0, -g.y*fade*1.8));
          vec3 R = reflect(V, N);
          R.y = abs(R.y) + 0.015;
          vec2 uv = vRefl.xy / max(vRefl.w, 0.0001);
          uv += vec2(g.x*0.9, g.y*2.4) * 0.022 * (0.35 + 0.65*fade);
          vec3 refl = mix(skyGradient(normalize(R)), texture2D(uRefl, clamp(uv, 0.002, 0.998)).rgb, uReflOn);
          float fres = pow(1.0 - max(dot(-V, N), 0.0), 3.6);
          float k = mix(0.44, 0.985, fres);
          vec3 deep = vec3(0.43, 0.50, 0.58);
          vec3 col = mix(deep, refl, k);
          float spec = pow(max(dot(normalize(R), uSunDir), 0.0), 240.0);
          col += vec3(1.0, 0.88, 0.74) * spec * 0.85;
          float streak = smoothstep(0.60, 0.92, vnoise(vec2(vWorld.x*0.32 + vWorld.z*0.13 + uTime*0.12, vWorld.z*1.7 - uTime*0.42)));
          col += vec3(0.075,0.065,0.065) * streak * fade;
          gl_FragColor = vec4(applyFog(col, toP), 1.0);
        }
      `,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -5;
  }

  setReflection(on: boolean) {
    this.material.uniforms.uReflOn.value = on ? 1 : 0;
  }

  setSize(w: number, h: number) {
    this.target.setSize(Math.max(2, w), Math.max(2, h));
  }

  private _camPos = new THREE.Vector3();
  private _look = new THREE.Vector3();
  private _plane = new THREE.Plane();
  private _clip = new THREE.Vector4();
  private _q = new THREE.Vector4();
  private _n = new THREE.Vector3(0, 1, 0);
  private _o = new THREE.Vector3(0, 0, 0);

  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    onBefore?: (vc: THREE.PerspectiveCamera) => void,
  ) {
    const vc = this.virtualCamera;
    camera.getWorldPosition(this._camPos);
    if (this._camPos.y < 0.05) return;

    this._look.set(0, 0, -1).applyQuaternion(camera.quaternion).add(this._camPos);

    vc.position.set(this._camPos.x, -this._camPos.y, this._camPos.z);
    vc.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    vc.up.y *= -1;
    vc.lookAt(this._look.x, -this._look.y, this._look.z);
    vc.near = camera.near;
    vc.far = camera.far;
    vc.updateMatrixWorld();
    vc.projectionMatrix.copy(camera.projectionMatrix);
    vc.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    vc.layers.set(0);

    this.textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.textureMatrix.multiply(vc.projectionMatrix);
    this.textureMatrix.multiply(vc.matrixWorldInverse);

    // oblique near plane so nothing below the surface leaks into the mirror
    this._plane.setFromNormalAndCoplanarPoint(this._n, this._o);
    this._plane.applyMatrix4(vc.matrixWorldInverse);
    const clip = this._clip.set(this._plane.normal.x, this._plane.normal.y, this._plane.normal.z, this._plane.constant);
    const pm = vc.projectionMatrix;
    const q = this._q;
    q.x = (Math.sign(clip.x) + pm.elements[8]) / pm.elements[0];
    q.y = (Math.sign(clip.y) + pm.elements[9]) / pm.elements[5];
    q.z = -1.0;
    q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    clip.multiplyScalar(2.0 / clip.dot(q));
    pm.elements[2] = clip.x;
    pm.elements[6] = clip.y;
    pm.elements[10] = clip.z + 1.0 - 0.003;
    pm.elements[14] = clip.w;

    const prev = renderer.getRenderTarget();
    this.mesh.visible = false;
    onBefore?.(vc);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, vc);
    renderer.setRenderTarget(prev);
    this.mesh.visible = true;
  }
}
