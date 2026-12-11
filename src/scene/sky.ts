import * as THREE from 'three';
import { GLSL_COMMON, uniforms } from './shared';
import { makeGlowTexture } from './textures';

/** Sky dome with painted sunset gradient + drifting wispy clouds. */
export function buildSky() {
  const geo = new THREE.SphereGeometry(900, 48, 32);
  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms(),
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        vec3 col = skyGradient(d) * mix(1.0, 0.40, uFlashDark);
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.24);
          uv += vec2(uTime*0.0075, uTime*0.0025);
          vec2 q = vec2(uv.x*0.82 + uv.y*0.57, uv.y*0.82 - uv.x*0.57);
          float n  = fbm(q*vec2(0.9, 2.3) + 3.0);
          float n2 = fbm(q*vec2(2.1, 4.6) + 11.0);
          float cl = smoothstep(0.46, 0.78, n*0.78 + n2*0.34);
          cl *= smoothstep(0.02, 0.20, d.y);
          vec3 cc = mix(vec3(0.92,0.60,0.58), vec3(0.99,0.76,0.64), smoothstep(0.25,0.75,n2));
          float sd = max(dot(d, uSunDir), 0.0);
          cc += vec3(0.22,0.13,0.07) * pow(sd, 3.0);
          col = mix(col, cc * mix(1.0, 0.40, uFlashDark), cl*0.72);
        }
        // A brief, cool bloom stays around the bolt instead of washing the whole sky out.
        float fd = max(dot(d, uFlashDir), 0.0);
        float lightning = pow(fd, 3.0) * 0.22 + pow(fd, 14.0) * 0.82;
        col += vec3(0.72, 0.83, 1.0) * uFlash * lightning;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;
  return mesh;
}

/** Big soft bloom sitting in front of the far forest where the sun sets. */
export function buildSunGlow() {
  const tex = makeGlowTexture();
  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms({ uMap: { value: tex }, uOpacity: { value: 0.24 } }),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec2 vUv;
      void main(){
        float a = texture2D(uMap, vUv).a;
        gl_FragColor = vec4(vec3(1.0, 0.80, 0.62) * a * uOpacity, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.scale.set(160, 115, 1);
  mesh.renderOrder = -50;
  return mesh;
}
