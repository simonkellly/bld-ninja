import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * The final colour grade: a gentle vignette, a red edge flash for wrong
 * comms and misses, and desaturation while the tower is in danger.
 */
export function createGradePass() {
  return new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uAlert: { value: 0 },
      uDesat: { value: 0 },
      uAspect: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uAlert, uDesat, uAspect;
      varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tDiffuse, vUv);
        vec2 e = (vUv - 0.5) * vec2(1.0, 1.0 / max(uAspect, 0.3)) * vec2(1.0, 0.55);
        float edge = smoothstep(0.3, 0.85, length(e) * 1.6);
        vec3 col = c.rgb * (1.0 - edge * 0.16);
        col = mix(col, vec3(1.0, 0.18, 0.28), edge * uAlert * 0.55);
        float grey = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(col, vec3(grey) * 0.85, uDesat);
        gl_FragColor = vec4(col, c.a);
      }
    `,
  });
}
