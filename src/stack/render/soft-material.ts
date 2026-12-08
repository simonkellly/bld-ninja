import { type Camera, Color, MeshPhysicalMaterial, MeshStandardMaterial, Vector3, type MeshPhysicalMaterialParameters } from 'three';

/**
 * Materials with the soft, toy-like shading of a show arena: a bright fresnel
 * rim around every silhouette, a gentle top-to-bottom gradient, and painted
 * patterns (hill bands, zigzags, stripes) drawn in the shader with
 * anti-aliased edges instead of baked into vertex colours.
 *
 * With a SoftLight, sides turned from the sun take a sky-coloured bounce
 * instead of going grey, and colour deepens where light turns to shade, the
 * way light scatters a little way into soft plastic.
 */

/** The key light's direction and the sky's bounce colour, shared by every soft material in a scene. */
export class SoftLight {
  readonly uniforms = {
    uSunView: { value: new Vector3(0, 1, 0) },
    uFill: { value: new Color() },
    uFillStrength: { value: 0 },
    uBleed: { value: 0 },
  };
  private readonly direction = new Vector3();

  constructor(direction: Vector3, fillStrength = 0.4, bleed = 0.35) {
    this.direction.copy(direction).normalize();
    this.uniforms.uFillStrength.value = fillStrength;
    this.uniforms.uBleed.value = bleed;
  }

  setDirection(direction: Vector3) {
    this.direction.copy(direction).normalize();
  }

  /** Call once per frame after the camera has moved. */
  update(camera: Camera, fill: Color) {
    camera.updateMatrixWorld();
    this.uniforms.uSunView.value.copy(this.direction).transformDirection(camera.matrixWorldInverse);
    this.uniforms.uFill.value.copy(fill);
  }
}

const NO_LIGHT = new SoftLight(new Vector3(0, 1, 0), 0, 0);

export type Pattern =
  | { kind: 'none' }
  /** Pastel bands climbing a hill of height `height`, under a drippy cap of icing starting at `cap` (0–1). */
  | { kind: 'bands'; colors: [string, string, string, string]; height: number; cap: number; drips: number; phase: number; snow?: string }
  /** A zigzag band around the object between heights y0 and y1: `top` above the line, `bottom` below. */
  | { kind: 'zigzag'; top: string; bottom: string; y0: number; y1: number; teeth: number }
  /** Vertical stripes around the object, alternating through `colors`. */
  | { kind: 'stripes'; colors: [string, string, string]; count: number };

export type SoftOptions = MeshPhysicalMaterialParameters & {
  rim?: string;
  rimStrength?: number;
  rimPower?: number;
  /** How much darker the bottom of the object is than its top, over `gradientHeight`. */
  gradient?: number;
  gradientHeight?: number;
  pattern?: Pattern;
  /** Ambient occlusion darkening the bottom of the object (over `gradientHeight`), where it meets what it stands on. */
  contact?: number;
  light?: SoftLight;
};

const PATTERN_IDS = { none: 0, bands: 1, zigzag: 2, stripes: 3 } as const;

export function softMaterial(options: SoftOptions = {}, physical = false) {
  const { rim = '#ffffff', rimStrength = 0.35, rimPower = 3, gradient = 0.12, gradientHeight = 1, pattern = { kind: 'none' }, contact = 0, light = NO_LIGHT, ...params } = options;
  const material = physical ? new MeshPhysicalMaterial(params) : new MeshStandardMaterial(params);
  const p = pattern;
  const colors = p.kind === 'bands' ? [...p.colors, p.snow ?? '#fdfbff'] : p.kind === 'zigzag' ? [p.top, p.bottom, p.top, p.bottom, p.top] : p.kind === 'stripes' ? [...p.colors, p.colors[0], p.colors[0]] : ['#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffffff'];
  const uniforms = {
    uRim: { value: new Color(rim) },
    uRimStrength: { value: rimStrength },
    uRimPower: { value: rimPower },
    uGradient: { value: gradient },
    uGradientHeight: { value: gradientHeight },
    uContact: { value: contact },
    uPattern: { value: PATTERN_IDS[p.kind] },
    uColors: { value: colors.map(c => new Color(c)) },
    // bands: height, cap, drips, phase · zigzag: y0, y1, teeth · stripes: count
    uParams: { value: p.kind === 'bands' ? [p.height, p.cap, p.drips, p.phase] : p.kind === 'zigzag' ? [p.y0, p.y1, p.teeth, 0] : p.kind === 'stripes' ? [p.count, 0, 0, 0] : [0, 0, 0, 0] },
  };
  material.userData.soft = uniforms;

  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, light.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = transformed;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vObjPos;
        uniform vec3 uRim;
        uniform float uRimStrength, uRimPower, uGradient, uGradientHeight, uContact;
        uniform vec3 uSunView, uFill;
        uniform float uFillStrength, uBleed;
        uniform int uPattern;
        uniform vec3 uColors[5];
        uniform float uParams[4];

        // Mixes a to b across an edge at 0, with a one-pixel soft transition.
        float aaStep(float d) {
          float w = fwidth(d) * 0.9 + 1e-5;
          return smoothstep(-w, w, d);
        }

        vec3 patternColor(vec3 base) {
          vec3 p = vObjPos;
          float angle = atan(p.z, p.x);
          if (uPattern == 1) {
            float t = p.y / uParams[0];
            float edge = uParams[1] + sin(angle * uParams[2] + uParams[3]) * 0.035 + sin(angle * uParams[2] * 2.3 + 1.7) * 0.012;
            float f = clamp(t / edge, 0.0, 0.999) * 4.0;
            vec3 c = uColors[0];
            c = mix(c, uColors[1], aaStep(f - 1.0));
            c = mix(c, uColors[2], aaStep(f - 2.0));
            c = mix(c, uColors[3], aaStep(f - 3.0));
            // A soft shadow just under the icing gives it thickness.
            c *= 1.0 - 0.18 * smoothstep(0.06, 0.0, edge - t) * (1.0 - aaStep(t - edge));
            return mix(c, uColors[4], aaStep(t - edge));
          }
          if (uPattern == 2) {
            float mid = (uParams[0] + uParams[1]) * 0.5;
            float amp = (uParams[1] - uParams[0]) * 0.5;
            float saw = abs(fract(angle / 6.2831853 * uParams[2]) * 2.0 - 1.0);
            float line = mid + (saw - 0.5) * 2.0 * amp;
            return mix(uColors[1], uColors[0], aaStep(p.y - line));
          }
          if (uPattern == 3) {
            float s = (angle / 6.2831853 + 0.5) * uParams[0];
            float k = fract(s / 3.0) * 3.0;
            vec3 c = uColors[0];
            c = mix(c, uColors[1], aaStep(k - 1.0));
            c = mix(c, uColors[2], aaStep(k - 2.0));
            return c;
          }
          return base;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        diffuseColor.rgb = patternColor(diffuseColor.rgb);
        float rise = clamp(vObjPos.y / uGradientHeight + 0.5, 0.0, 1.0);
        diffuseColor.rgb *= (1.0 - uGradient * (1.0 - rise)) * (1.0 - uContact * (1.0 - smoothstep(0.0, 0.4, rise)));`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `vec3 softN = normalize(normal);
        float ndl = dot(softN, uSunView);
        outgoingLight += diffuseColor.rgb * uFill * (1.0 - smoothstep(-0.25, 0.45, ndl)) * uFillStrength;
        outgoingLight += diffuseColor.rgb * diffuseColor.rgb * exp(-ndl * ndl * 16.0) * uBleed;
        float fres = 1.0 - clamp(dot(softN, normalize(vViewPosition)), 0.0, 1.0);
        outgoingLight += uRim * pow(fres, uRimPower) * uRimStrength;
        #include <opaque_fragment>`,
      );
  };
  // One program per pattern kind; colours and parameters are uniforms.
  material.customProgramCacheKey = () => `soft-${physical ? 'p' : 's'}-${params.vertexColors ? 'vc' : ''}`;
  return material;
}

/** Updates a soft material's rim colour, e.g. to follow the sky. */
export function setRim(material: MeshStandardMaterial, color: Color, strength?: number) {
  const u = material.userData.soft as { uRim: { value: Color }; uRimStrength: { value: number } } | undefined;
  if (!u) return;
  u.uRim.value.copy(color);
  if (strength !== undefined) u.uRimStrength.value = strength;
}
