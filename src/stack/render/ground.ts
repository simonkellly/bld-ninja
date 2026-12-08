import { Color, Mesh, MeshStandardMaterial, PlaneGeometry, type IUniform } from 'three';

/**
 * The meadow under the tower: patchwork fields of mown grass, a winding sandy
 * path and a few ponds, all
 * painted in one shader so it stays crisp at any distance with no textures.
 * The same path and pond shapes are exported so props can be placed around them.
 */

/** The direction the backdrop camera faces at rest; the path winds away along it. */
const FORWARD = [-Math.SQRT1_2, -Math.SQRT1_2] as const;
const SIDE = [Math.SQRT1_2, -Math.SQRT1_2] as const;

const PATH_HALF_WIDTH = 2.6;

/** Ponds as [forward, side, radius], in the path's frame. */
const PONDS: [number, number, number][] = [
  [58, -15, 9],
  [122, 19, 14],
  [215, -32, 20],
];

const pondCentres = PONDS.map(([t, s, r]) => [FORWARD[0] * t + SIDE[0] * s, FORWARD[1] * t + SIDE[1] * s, r] as const);

function pathCentre(t: number) {
  return Math.sin(t * 0.035 + 0.6) * 14 + Math.sin(t * 0.09) * 4;
}

/** Distance from (x, z) to the edge of the path; negative on it. */
export function pathDistance(x: number, z: number) {
  const t = x * FORWARD[0] + z * FORWARD[1];
  const s = x * SIDE[0] + z * SIDE[1];
  if (t < -30) return Infinity;
  return Math.abs(s - pathCentre(t)) - PATH_HALF_WIDTH;
}

/** Distance from (x, z) to the nearest pond's shore; negative in the water. */
export function pondDistance(x: number, z: number) {
  let d = Infinity;
  for (const [px, pz, r] of pondCentres) d = Math.min(d, Math.hypot(x - px, z - pz) - r);
  return d;
}

/** Whether a prop of the given radius can stand at (x, z) without touching the path or a pond. */
export function isClear(x: number, z: number, radius: number) {
  return pathDistance(x, z) > radius + 1.5 && pondDistance(x, z) > radius + 3;
}

/** The meadow's gentle roll, flattened around the ponds so the water lies level. */
export function groundHeight(x: number, z: number) {
  const roll = Math.sin(x * 0.05) * Math.cos(z * 0.04) + Math.sin((x + z) * 0.021) * 0.6;
  const level = Math.min(1, Math.max(0, pondDistance(x, z) / 30));
  return roll * 1.6 * level * level * (3 - 2 * level);
}

const glslFloat = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

const GROUND_COLORS = {
  uGrass: ['#6cd46a', '#8ede6c', '#a8e882', '#76d88c'],
  uPath: '#ffe1ad',
  uPathEdge: '#fff6e2',
  uShallow: '#6ee6ff',
  uDeep: '#2a9df0',
};

export function createGround() {
  const geometry = new PlaneGeometry(1400, 1400, 96, 96);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, groundHeight(pos.getX(i), pos.getZ(i)));
  geometry.computeVertexNormals();

  const material = new MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  const uniforms: Record<string, IUniform> = { uTime: { value: 0 } };
  for (const [key, value] of Object.entries(GROUND_COLORS)) {
    uniforms[key] = { value: Array.isArray(value) ? value.map(c => new Color(c)) : new Color(value) };
  }

  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = transformed;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GROUND_GLSL}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float gWater = 0.0;
        diffuseColor.rgb = meadow(gWater);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.12, gWater);`,
      );
  };

  const mesh = new Mesh(geometry, material);
  return {
    mesh,
    update(time: number) {
      uniforms.uTime.value = time;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

const GROUND_GLSL = /* glsl */ `
varying vec3 vGround;
uniform float uTime;
uniform vec3 uGrass[4];
uniform vec3 uPath, uPathEdge, uShallow, uDeep;

float gHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 gHash2(vec2 p) { return vec2(gHash(p), gHash(p + 17.31)); }
float gNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1, 0)), u.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), u.x), u.y);
}
// A one-pixel anti-aliased step across an edge at 0.
float gStep(float d) { float w = fwidth(d) * 0.8 + 1e-5; return smoothstep(-w, w, d); }

// Patchwork fields: the id of the field at p and the distance to its hedge line.
vec3 fields(vec2 p) {
  vec2 n = floor(p), f = fract(p);
  vec2 mg, mr;
  float md = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 r = g + 0.15 + gHash2(n + g) * 0.7 - f;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  float edge = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(float(i), float(j));
    vec2 r = g + 0.15 + gHash2(n + g) * 0.7 - f;
    if (dot(mr - r, mr - r) > 1e-5) edge = min(edge, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return vec3(n + mg, edge);
}

float pathCentre(float t) { return sin(t * 0.035 + 0.6) * 14.0 + sin(t * 0.09) * 4.0; }

vec3 meadow(out float water) {
  vec2 p = vGround.xz;

  // Fields, each with its own shade of grass and mowing direction.
  vec3 fld = fields(p / 64.0);
  float id = gHash(fld.xy);
  float id2 = gHash(fld.xy + 3.7);
  vec3 grass = uGrass[int(id * 3.99)];
  grass *= 0.94 + gNoise(p * 0.05) * 0.12;
  float ang = id2 * 3.14159;
  float along = dot(p, vec2(cos(ang), sin(ang))) / 5.5;
  float stripe = gStep(abs(fract(along) - 0.5) - 0.25);
  float stripeFade = 1.0 - smoothstep(0.1, 0.4, fwidth(along));
  grass *= 1.0 + (stripe - 0.5) * 0.11 * stripeFade;

  // A soft seam where one field meets the next.
  float seam = 0.7 / 64.0;
  grass *= 1.0 - 0.07 * (1.0 - smoothstep(seam, seam * 4.0, fld.z));

  // The sandy path, with a pale kerb and a soft shadow on the grass beside it.
  float t = dot(p, vec2(${glslFloat(FORWARD[0])}, ${glslFloat(FORWARD[1])}));
  float s = dot(p, vec2(${glslFloat(SIDE[0])}, ${glslFloat(SIDE[1])}));
  float pd = t < -30.0 ? 99.0 : abs(s - pathCentre(t)) - ${glslFloat(PATH_HALF_WIDTH)};
  vec3 col = grass * (1.0 - 0.12 * (1.0 - smoothstep(0.0, 1.6, pd)));
  vec3 sand = uPath * (0.96 + gNoise(p * 0.7) * 0.06);
  sand = mix(sand, uPathEdge, gStep(pd + 0.45));
  col = mix(col, sand, 1.0 - gStep(pd));

  // Ponds: a sandy shore, foam at the waterline, and water deepening to the middle.
  water = 0.0;
  ${PONDS.map((_, i) => {
    const [x, z, rad] = pondCentres[i];
    return /* glsl */ `{
    vec2 d = p - vec2(${glslFloat(x)}, ${glslFloat(z)});
    float a = atan(d.y, d.x);
    float shore = length(d) - ${glslFloat(rad)} * (1.0 + 0.05 * sin(a * 5.0 + ${i}.0) + 0.03 * sin(a * 9.0));
    col = mix(col, uPath, 1.0 - gStep(shore - 1.6));
    float depth = clamp(-shore / ${glslFloat(rad * 0.7)}, 0.0, 1.0);
    vec3 w = mix(uShallow, uDeep, smoothstep(0.0, 1.0, depth));
    float foam = gStep(shore + 0.6 + 0.15 * sin(a * 14.0 + uTime * 1.5));
    w = mix(w, vec3(1.0), foam);
    float inside = 1.0 - gStep(shore);
    col = mix(col, w, inside);
    water = max(water, inside * (1.0 - foam));
  }`;
  }).join('\n  ')}

  // Shadows of high clouds drifting across the fields.
  float cloud = smoothstep(0.58, 0.72, gNoise(p * 0.009 + vec2(uTime * 0.012, uTime * 0.007)));
  col *= 1.0 - 0.12 * cloud;
  return col;
}
`;
