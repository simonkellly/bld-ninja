import { Color, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2 } from 'three';
import type { Sky } from './palette';

/**
 * The world behind the tower, drawn in one full-screen pass: a graded sky, a
 * sun (or moon) with soft light shafts, three drifting layers of painted
 * clouds that sink past at different speeds as the tower climbs, a sea of
 * cloud the tower rises out of, and stars and nebula once it reaches space.
 */
export class SkyLayer {
  readonly scene = new Scene();
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: ShaderMaterial;

  constructor() {
    this.material = new ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uTop: { value: new Color() },
        uMid: { value: new Color() },
        uBottom: { value: new Color() },
        uSun: { value: new Color() },
        uCloud: { value: new Color() },
        uShade: { value: new Color() },
        uHaze: { value: new Color() },
        uNight: { value: 0 },
        uSpace: { value: 0 },
        uTime: { value: 0 },
        uClimb: { value: 0 },
        uAspect: { value: 1 },
        uAlert: { value: 0 },
        uDesat: { value: 0 },
        uSunPos: { value: new Vector2(0.72, 0.78) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uTop, uMid, uBottom, uSun, uCloud, uShade, uHaze;
        uniform float uNight, uSpace, uTime, uClimb, uAspect, uAlert, uDesat;
        uniform vec2 uSunPos;
        varying vec2 vUv;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
          return v;
        }

        // One layer of painted cloud: soft billows, lit from above, shaded beneath.
        vec4 clouds(vec2 p, float cover, float soft) {
          float n = fbm(p);
          float d = smoothstep(cover, cover + soft, n);
          float above = fbm(p + vec2(0.0, 0.08));
          float lit = clamp((n - above) * 7.0 + 0.55, 0.0, 1.0);
          // Brighter towards the billow tops, shaded beneath.
          vec3 col = mix(uShade, uCloud, lit * lit * (3.0 - 2.0 * lit));
          return vec4(col, d);
        }

        void main() {
          vec2 uv = vUv;
          vec2 p = vec2((uv.x - 0.5) * uAspect, uv.y);
          float y = uv.y;

          // Sky gradient.
          vec3 col = y > 0.45 ? mix(uMid, uTop, smoothstep(0.45, 1.0, y)) : mix(uBottom, uMid, smoothstep(0.0, 0.45, y));

          // Nebula and stars as the tower reaches the dark.
          if (uSpace > 0.0) {
            vec2 q = p * 2.2 + vec2(uTime * 0.004, uClimb * 0.02);
            float neb = fbm(q + fbm(q * 1.7 + 3.0));
            vec3 nebula = mix(vec3(0.35, 0.12, 0.55), vec3(0.1, 0.45, 0.7), fbm(q * 0.7 + 9.0));
            col += nebula * smoothstep(0.45, 0.85, neb) * 0.55 * uSpace;
          }
          if (uNight > 0.0) {
            for (int l = 0; l < 2; l++) {
              float scale = l == 0 ? 70.0 : 130.0;
              vec2 g = (p + vec2(0.0, uClimb * (l == 0 ? 0.01 : 0.004))) * scale;
              vec2 cell = floor(g);
              float h = hash(cell + float(l) * 31.0);
              if (h > (l == 0 ? 0.975 : 0.985)) {
                vec2 c = fract(g) - 0.5 - (vec2(hash(cell + 1.3), hash(cell + 7.1)) - 0.5) * 0.6;
                float tw = 0.55 + 0.45 * sin(uTime * (1.0 + h * 3.0) + h * 60.0);
                float star = smoothstep(l == 0 ? 0.09 : 0.06, 0.0, length(c)) * tw;
                col += vec3(0.9, 0.95, 1.0) * star * uNight * smoothstep(0.15, 0.6, y);
              }
            }
          }

          // The sun, low and warm, sinking as the tower climbs; a cool moon at night.
          vec2 sp = vec2((uSunPos.x - 0.5) * uAspect, uSunPos.y);
          vec2 d = p - sp;
          float r = length(d);
          float disc = smoothstep(0.052, 0.046, r);
          float glow = exp(-r * 7.0) * 0.32 + exp(-r * 28.0) * 0.38;
          float ang = atan(d.y, d.x);
          float rays = pow(noise(vec2(ang * 9.0, uTime * 0.05)) * noise(vec2(ang * 23.0, uTime * 0.03 + 4.0)), 1.6);
          float shafts = rays * exp(-r * 2.8) * (1.0 - uNight * 0.8) * 0.22;
          col += uSun * (glow + shafts);
          col = mix(col, uSun * 1.25, disc);

          // Three cloud layers drifting sideways and sinking past at different rates as the tower climbs.
          for (int i = 0; i < 3; i++) {
            float fi = float(i);
            float nearness = fi / 2.0;
            float shift = uClimb * (0.012 + fi * 0.012);
            vec2 cp = vec2(p.x * (1.4 + fi * 0.6) + uTime * (0.006 + fi * 0.005) + fi * 7.3, (y - shift) * (2.4 + fi * 1.2));
            // Large-scale patchiness so each layer has open sky between its banks.
            float holes = smoothstep(0.35, 0.7, noise(vec2(fi * 13.1 + p.x * 0.6, (y - shift) * 1.4 + fi * 5.0)));
            vec4 c = clouds(cp, 0.5, 0.18);
            vec3 tint = mix(mix(uHaze, uMid, 0.3), c.rgb, 0.55 + nearness * 0.45);
            col = mix(col, tint, c.a * holes * (0.6 + nearness * 0.35) * (1.0 - uSpace * 0.85));
          }

          // A sea of cloud at the foot of the tower that falls away below as it rises.
          float sea = uClimb * 0.035;
          float seaLine = 0.32 - sea;
          if (seaLine > -0.4) {
            vec2 sp2 = vec2(p.x * 2.2 + uTime * 0.01, (y - seaLine) * 3.0);
            float n = fbm(sp2 * vec2(1.0, 1.6));
            float top = seaLine + (n - 0.5) * 0.18;
            float body = smoothstep(top + 0.02, top - 0.06, y);
            float lit = smoothstep(top - 0.2, top, y);
            vec3 seaCol = mix(uShade, uCloud, 0.35 + lit * 0.65);
            col = mix(col, seaCol, body * (1.0 - uSpace));
          }

          // Haze near the horizon and a soft vignette.
          col = mix(col, uHaze, smoothstep(0.55, 0.0, y) * 0.18 * (1.0 - uNight));
          vec2 e = uv - 0.5;
          float edge = smoothstep(0.2, 0.8, length(e * vec2(1.0, 1.25)));
          col *= 1.0 - edge * 0.22;
          col = mix(col, vec3(1.0, 0.22, 0.3), edge * uAlert * 0.6);
          float grey = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(col, vec3(grey) * 0.75, uDesat);
          col += (hash(uv * 1200.0 + fract(uTime)) - 0.5) * 0.015;
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    this.scene.add(new Mesh(new PlaneGeometry(2, 2), this.material));
  }

  update(sky: Sky, opts: { time: number; climb: number; aspect: number; alert: number; desat: number }) {
    const u = this.material.uniforms;
    u.uTop.value.copy(sky.top);
    u.uMid.value.copy(sky.mid);
    u.uBottom.value.copy(sky.bottom);
    u.uSun.value.copy(sky.sun);
    u.uCloud.value.copy(sky.cloud);
    u.uShade.value.copy(sky.shade);
    u.uHaze.value.copy(sky.haze);
    u.uNight.value = sky.night;
    u.uSpace.value = sky.space;
    u.uTime.value = opts.time;
    u.uClimb.value = opts.climb;
    u.uAspect.value = opts.aspect;
    u.uAlert.value = opts.alert;
    u.uDesat.value = opts.desat;
    // The sun sets as the tower climbs, then the moon rises in its place.
    const set = Math.min(1, opts.climb / 30);
    u.uSunPos.value.set(0.74 - set * 0.1, sky.night > 0.5 ? 0.82 : 0.8 - set * 0.42);
  }

  dispose() {
    this.material.dispose();
  }
}
