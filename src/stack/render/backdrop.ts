import {
  BackSide,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  DataTexture,
  MeshBasicMaterial,
  type BufferGeometry,
} from 'three';
import { BLOCK_H } from '../model/geometry';
import type { Sky } from './palette';
import { createGround, groundHeight, isClear, pathDistance, pondDistance } from './ground';
import { balloonBasket, balloonEnvelope, cloudGeometry, hexGeometry, hillGeometry, seeded, treeGeometry } from './props';
import { setRim, SoftLight, softMaterial } from './soft-material';
import { shadowTexture } from './textures';

const HILL_BANDS: [string, string, string, string][] = [
  ['#b99cff', '#86c8ff', '#a5a8ff', '#ffb8dc'],
  ['#8fd2ff', '#c4a2ff', '#88bfff', '#ffc6a8'],
  ['#ffb59c', '#c9a3ff', '#8fc6ff', '#bfa8ff'],
  ['#9fe6c8', '#8cc4ff', '#b7a3ff', '#ffc2e0'],
];
const TREE_COLORS: [string, string][] = [
  ['#ff6fb4', '#ffd2e8'],
  ['#ff8fc6', '#fff0d0'],
  ['#5fd2ff', '#d9f6ff'],
  ['#ffb35c', '#fff1c4'],
];
const BUSH_COLORS = ['#3fb85a', '#5ccd5f', '#44c08a'];
const BALLOON_STRIPES: [string, string, string][] = [
  ['#ff5c8a', '#ffd23f', '#4fc3ff'],
  ['#7ce08a', '#ffffff', '#ff8fc6'],
  ['#ffb35c', '#b48cff', '#ffffff'],
];

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

type Drifter = { object: Mesh; base: Vector3; phase: number; speed: number; bob: number };
type Cloud = { shape: number; index: number; base: Vector3; scale: number; yaw: number; phase: number; speed: number };

const CLOUDS_PER_SHAPE = 5;
const UP = new Vector3(0, 1, 0);

/**
 * The world far behind the tower, seen through its own perspective camera: a
 * sky dome with the faint triangle lattice of a show arena, striped pastel
 * hills with icing caps, a patchwork meadow of candy trees, soft 3D clouds,
 * hot-air balloons and floating hex platforms. The camera rises (more slowly
 * than the tower) and lifts its gaze, so the world sinks away beneath you
 * and the sky opens up as you climb.
 */
export class Backdrop {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(42, 1, 0.5, 900);
  private readonly skyMaterial: ShaderMaterial;
  private readonly dome: Mesh;
  private readonly hemi = new HemisphereLight(0xffffff, 0x99aacc, 2.1);
  private readonly sun = new DirectionalLight(0xffffff, 1.7);
  private readonly fog = new Fog(0xbfe9ff, 160, 900);
  private readonly cloudMaterial: MeshStandardMaterial;
  private readonly propMaterial: MeshStandardMaterial;
  private readonly materials: MeshStandardMaterial[] = [];
  private readonly clouds: Cloud[] = [];
  private cloudMeshes: InstancedMesh[] = [];
  private readonly matrix = new Matrix4();
  private readonly quat = new Quaternion();
  private readonly pos = new Vector3();
  private readonly scl = new Vector3();
  private readonly balloons: Drifter[] = [];
  private readonly hexes: Drifter[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly sunDir = new Vector3(-0.5, 0.6, 0.45).normalize();
  private readonly light = new SoftLight(this.sunDir, 0.45, 0.3);
  private readonly fill = new Color();
  private readonly ground = createGround();
  private readonly blob: DataTexture;
  private readonly shadowMaterial: MeshBasicMaterial;

  constructor() {
    const rand = seeded(7);
    this.scene.fog = this.fog;
    this.scene.add(this.hemi);
    this.sun.position.copy(this.sunDir).multiplyScalar(100);
    this.scene.add(this.sun);

    this.skyMaterial = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new Color() },
        uMid: { value: new Color() },
        uBottom: { value: new Color() },
        uSun: { value: new Color() },
        uSunDir: { value: this.sunDir },
        uNight: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uMid, uBottom, uSun, uSunDir;
        uniform float uNight, uTime;
        varying vec3 vDir;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

        // Distance to the nearest edge of a triangular lattice, plus a per-triangle id.
        vec3 triGrid(vec2 p) {
          vec2 s = vec2(p.x + p.y * 0.57735, p.y * 1.1547);
          vec2 i = floor(s);
          vec2 f = fract(s);
          float upper = step(1.0, f.x + f.y);
          float e = upper > 0.5 ? min(min(1.0 - f.x, 1.0 - f.y), f.x + f.y - 1.0) : min(min(f.x, f.y), 1.0 - f.x - f.y);
          return vec3(e, hash(i + upper * 0.5), upper);
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = h > 0.12 ? mix(uMid, uTop, smoothstep(0.12, 0.75, h)) : mix(uBottom, uMid, smoothstep(-0.05, 0.12, h));

          // The arena's dome: a faint lattice of triangles, a touch lighter in some cells.
          float az = atan(d.z, d.x);
          vec2 g = vec2(az * 16.0, asin(clamp(h, -1.0, 1.0)) * 16.0);
          vec3 tri = triGrid(g);
          float lattice = smoothstep(0.03, 0.0, tri.x) * 0.045 + (tri.y > 0.7 ? 0.022 : 0.0);
          col += vec3(lattice) * smoothstep(0.03, 0.3, h) * (1.0 - uNight * 0.6);

          // Sun (or moon) with a soft halo.
          float s = max(0.0, dot(d, normalize(uSunDir)));
          col += uSun * (pow(s, 600.0) * 1.6 + pow(s, 40.0) * 0.28 + pow(s, 6.0) * 0.12);

          // Stars once night falls.
          if (uNight > 0.0 && h > 0.0) {
            vec2 sg = vec2(az * 60.0, h * 60.0);
            vec2 cell = floor(sg);
            float r = hash(cell);
            if (r > 0.975) {
              vec2 c = fract(sg) - 0.5;
              float tw = 0.6 + 0.4 * sin(uTime * (1.0 + r * 3.0) + r * 50.0);
              col += vec3(smoothstep(0.12, 0.0, length(c)) * tw * uNight);
            }
          }
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.dome = new Mesh(new SphereGeometry(800, 32, 16), this.skyMaterial);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    this.scene.add(this.dome);

    this.propMaterial = this.keep(softMaterial({ light: this.light, vertexColors: true, roughness: 0.55, rimStrength: 0.3, gradient: 0.18 }));
    // Clouds glow softly from within and pick up a bright rim, so they read as fluffy rather than solid.
    this.cloudMaterial = this.keep(softMaterial({ light: this.light, color: 0xffffff, roughness: 1, emissive: new Color('#c8d4ff'), emissiveIntensity: 0.22, rimStrength: 0.5, rimPower: 2.2, gradient: 0.2 }));

    // The meadow: patchwork fields, flower beds, a path and ponds.
    this.scene.add(this.ground.mesh);

    // Hills in a wide arc behind the tower, nearer ones smaller.
    for (let i = 0; i < 16; i++) {
      const angle = -Math.PI * 0.75 + (i / 15 - 0.5) * Math.PI * 1.25 + (rand() - 0.5) * 0.12;
      const far = i % 2 === 0;
      const dist = far ? 420 + rand() * 160 : 260 + rand() * 90;
      const height = (far ? 75 : 48) + rand() * (far ? 40 : 24);
      const geometry = this.track(hillGeometry(height * (0.9 + rand() * 0.4), height));
      const material = this.keep(
        softMaterial({ light: this.light, roughness: 0.75, rimStrength: 0.4, rimPower: 2.6, gradient: 0.25, gradientHeight: height, pattern: { kind: 'bands', colors: HILL_BANDS[i % HILL_BANDS.length], height, cap: 0.7 + rand() * 0.08, drips: 5 + Math.floor(rand() * 4), phase: rand() * 6.28 } }),
      );
      const hill = new Mesh(geometry, material);
      hill.position.set(Math.cos(angle) * dist, -2, Math.sin(angle) * dist);
      hill.rotation.y = rand() * Math.PI;
      this.scene.add(hill);
    }

    // Candy trees and round bushes dotted across the meadow, each grounded by a soft shadow.
    const shadows: { x: number; z: number; r: number }[] = [];
    const spot = (minDist: number, maxDist: number, spread: number, radius: number) => {
      for (let tries = 0; tries < 20; tries++) {
        const angle = -Math.PI * 0.75 + (rand() - 0.5) * spread;
        const dist = minDist + rand() * (maxDist - minDist);
        const x = Math.cos(angle) * dist;
        const z = Math.sin(angle) * dist;
        if (isClear(x, z, radius)) return { x, z };
      }
      return null;
    };
    const matrix = new Matrix4();
    const quat = new Quaternion();
    TREE_COLORS.forEach(([top, bottom]) => {
      const count = 28;
      const trees = new InstancedMesh(this.track(treeGeometry(1, top, bottom)), this.propMaterial, count);
      let placed = 0;
      while (placed < count) {
        const s = 3 + rand() * 4;
        const at = spot(70, 290, Math.PI * 1.4, s * 0.2);
        if (!at) continue;
        trees.setMatrixAt(placed++, matrix.compose(new Vector3(at.x, groundHeight(at.x, at.z) - 0.3, at.z), quat.identity(), new Vector3(s, s * (1 + rand() * 0.5), s)));
        shadows.push({ ...at, r: s * 0.55 });
      }
      this.scene.add(trees);
    });

    const bushShapes = [0, 1].map(() => this.track(cloudGeometry(rand, 1, 1)));
    const bushMaterial = this.keep(softMaterial({ light: this.light, color: 0xffffff, roughness: 0.8, rimStrength: 0.3, rimPower: 2.4, gradient: 0.4, gradientHeight: 1.6 }));
    const bushColors = BUSH_COLORS.map(c => new Color(c));
    bushShapes.forEach(shape => {
      const count = 14;
      const bushes = new InstancedMesh(shape, bushMaterial, count);
      let placed = 0;
      while (placed < count) {
        const s = 1.2 + rand() * 1.8;
        const at = spot(65, 240, Math.PI * 0.9, s * 1.6);
        if (!at) continue;
        // Bushes gather along the path and around the ponds.
        const near = Math.min(pathDistance(at.x, at.z), pondDistance(at.x, at.z));
        if (near > 12 && rand() < 0.75) continue;
        quat.setFromAxisAngle(UP, rand() * Math.PI * 2);
        bushes.setMatrixAt(placed, matrix.compose(new Vector3(at.x, groundHeight(at.x, at.z) - 0.15 * s, at.z), quat, new Vector3(s, s * 0.9, s)));
        bushes.setColorAt(placed++, bushColors[Math.floor(rand() * bushColors.length)]);
        shadows.push({ ...at, r: s * 1.9 });
      }
      this.scene.add(bushes);
    });

    this.blob = shadowTexture();
    const shadowPlane = this.track(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    this.shadowMaterial = new MeshBasicMaterial({ map: this.blob, color: '#1f5b46', transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const shadowMesh = new InstancedMesh(shadowPlane, this.shadowMaterial, shadows.length);
    shadows.forEach(({ x, z, r }, i) => {
      // Cast slightly away from the sun.
      const sx = x - this.sunDir.x * r * 0.35;
      const sz = z - this.sunDir.z * r * 0.35;
      shadowMesh.setMatrixAt(i, matrix.compose(new Vector3(sx, groundHeight(sx, sz) + 0.12, sz), quat.identity(), new Vector3(r * 2, 1, r * 2)));
    });
    shadowMesh.renderOrder = 1;
    this.scene.add(shadowMesh);

    // Clouds at every height, so you climb up through them: a few shapes, instanced.
    const cloudShapes = [0, 1, 2, 3].map(() => this.track(cloudGeometry(rand, 1, 3)));
    this.cloudMeshes = cloudShapes.map(g => {
      const mesh = new InstancedMesh(g, this.cloudMaterial, CLOUDS_PER_SHAPE);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      return mesh;
    });
    for (let i = 0; i < CLOUDS_PER_SHAPE * cloudShapes.length; i++) {
      const angle = -Math.PI * 0.75 + (rand() - 0.5) * Math.PI * 1.5;
      const dist = 50 + rand() * 170;
      this.clouds.push({
        shape: i % cloudShapes.length,
        index: Math.floor(i / cloudShapes.length),
        base: new Vector3(Math.cos(angle) * dist, 20 + rand() * 120, Math.sin(angle) * dist),
        scale: 4 + rand() * 7,
        yaw: rand() * Math.PI,
        phase: rand() * 100,
        speed: 0.6 + rand() * 0.8,
      });
    }

    // Balloons and floating platforms drifting at mid distance.
    const envelope = this.track(balloonEnvelope());
    const basket = this.track(balloonBasket());
    BALLOON_STRIPES.forEach((stripes, i) => {
      const material = this.keep(softMaterial({ light: this.light, roughness: 0.45, rimStrength: 0.4, gradient: 0.2, gradientHeight: 2.4, pattern: { kind: 'stripes', colors: stripes, count: 12 } }));
      for (let k = 0; k < 2; k++) {
        const balloon = new Mesh(envelope, material);
        balloon.add(new Mesh(basket, this.propMaterial));
        const angle = -Math.PI * 0.75 + (rand() - 0.5) * Math.PI * 1.1;
        const dist = 60 + rand() * 90;
        balloon.scale.setScalar(2.4 + rand() * 1.4);
        const base = new Vector3(Math.cos(angle) * dist, 25 + i * 22 + k * 30 + rand() * 10, Math.sin(angle) * dist);
        balloon.position.copy(base);
        this.scene.add(balloon);
        this.balloons.push({ object: balloon, base, phase: rand() * 10, speed: 0.4, bob: 1.2 });
      }
    });
    const hexGeos = ['#ffb35c', '#ff7ab8', '#5fc8ff'].map(rim => this.track(hexGeometry(rim)));
    for (let i = 0; i < 14; i++) {
      const hex = new Mesh(hexGeos[i % hexGeos.length], this.propMaterial);
      const angle = -Math.PI * 0.75 + (rand() - 0.5) * Math.PI * 1.2;
      const dist = 45 + rand() * 80;
      hex.scale.set(3 + rand() * 3, 3, 3 + rand() * 3);
      hex.rotation.y = rand() * Math.PI;
      const base = new Vector3(Math.cos(angle) * dist, 12 + rand() * 90, Math.sin(angle) * dist);
      hex.position.copy(base);
      this.scene.add(hex);
      this.hexes.push({ object: hex, base, phase: rand() * 10, speed: 0, bob: 0.8 });
    }
  }

  private keep<T extends MeshStandardMaterial>(m: T) {
    this.materials.push(m);
    return m;
  }

  private track<T extends BufferGeometry>(g: T) {
    this.geometries.push(g);
    return g;
  }

  setSize(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /**
   * @param climb how high the tower camera is, in world units; the backdrop camera follows at a fraction.
   * @param orbit the tower camera's orbit, so the world turns with it in the overview.
   */
  update(dt: number, time: number, climb: number, orbit: number, sky: Sky) {
    // Near the ground the world is seen from above, close to the tower's own
    // angle, so the platform sits in the meadow; climbing lifts the view to
    // the horizon and the sky you are rising into.
    const lift = smoothstep(4, 40, climb / BLOCK_H);
    const height = 22 + climb * 4;
    const yaw = Math.PI * 0.25 + orbit;
    const look = new Vector3(-Math.cos(yaw), 0, -Math.sin(yaw));
    this.camera.position.set(0, height, 0);
    const pitch = -0.32 + 0.27 * lift;
    this.camera.lookAt(this.camera.position.clone().add(look.multiplyScalar(Math.cos(pitch))).add(new Vector3(0, Math.sin(pitch), 0)));
    this.dome.position.copy(this.camera.position);
    this.light.update(this.camera, this.fill.copy(sky.mid).lerp(sky.shade, 0.35));

    const u = this.skyMaterial.uniforms;
    u.uTop.value.copy(sky.top);
    u.uMid.value.copy(sky.mid);
    u.uBottom.value.copy(sky.bottom);
    u.uSun.value.copy(sky.sun);
    u.uNight.value = sky.night;
    u.uTime.value = time;
    this.ground.update(time);
    this.fog.color.copy(sky.bottom).lerp(sky.haze, 0.5);
    this.hemi.color.copy(sky.light);
    this.hemi.groundColor.copy(sky.shade);
    this.hemi.intensity = 2.1 - sky.night * 0.9;
    this.sun.color.copy(sky.light);
    this.sun.intensity = 1.7 - sky.night * 1.1;
    this.cloudMaterial.color.copy(sky.cloud);
    this.cloudMaterial.emissive.copy(sky.shade).lerp(sky.cloud, 0.4);
    for (const m of this.materials) setRim(m, sky.light);

    for (const cl of this.clouds) {
      cl.phase += dt;
      this.pos.set(cl.base.x + Math.sin(cl.phase * 0.02 * cl.speed) * 12, cl.base.y, cl.base.z + Math.cos(cl.phase * 0.015 * cl.speed) * 8);
      this.quat.setFromAxisAngle(UP, cl.yaw);
      this.scl.set(cl.scale, cl.scale * 0.85, cl.scale);
      this.cloudMeshes[cl.shape].setMatrixAt(cl.index, this.matrix.compose(this.pos, this.quat, this.scl));
    }
    for (const m of this.cloudMeshes) m.instanceMatrix.needsUpdate = true;
    for (const d of [...this.balloons, ...this.hexes]) {
      d.phase += dt;
      d.object.position.set(d.base.x, d.base.y + Math.sin(d.phase * 0.6) * d.bob, d.base.z);
      if (d.speed) d.object.rotation.y = d.phase * 0.08;
    }
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    this.dome.geometry.dispose();
    this.skyMaterial.dispose();
    for (const m of this.materials) m.dispose();
    this.ground.dispose();
    this.blob.dispose();
    this.shadowMaterial.dispose();
  }
}

