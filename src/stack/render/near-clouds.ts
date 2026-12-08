import { type BufferGeometry, Color, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { cloudGeometry, seeded } from './props';
import { type SoftLight, softMaterial } from './soft-material';

type Cloud = { shape: number; index: number; layer: number; y: number; lat: number; depth: number; scale: number; yaw: number; drift: number; phase: number };

const PARALLAX = [0.55, 0.75, 0.9];
const RANGE = 18;
const SHAPES = 3;
const PER_SHAPE = 4;
const UP = new Vector3(0, 1, 0);

/**
 * Clouds drifting close behind the tower in the isometric view, in three
 * layers that slide down at different rates as the camera climbs.
 */
export class NearClouds {
  readonly group = new Group();
  private readonly clouds: Cloud[] = [];
  private readonly meshes: InstancedMesh[];
  private readonly geometries: BufferGeometry[];
  private readonly material: ReturnType<typeof softMaterial>;
  private readonly matrix = new Matrix4();
  private readonly quat = new Quaternion();
  private readonly pos = new Vector3();
  private readonly scl = new Vector3();

  constructor(light: SoftLight) {
    this.material = softMaterial({ light, color: 0xffffff, roughness: 1, emissive: new Color('#c8d4ff'), emissiveIntensity: 0.22, rimStrength: 0.5, rimPower: 2.2, gradient: 0.2 });
    const rand = seeded(11);
    this.geometries = Array.from({ length: SHAPES }, () => cloudGeometry(rand, 1, 4));
    this.meshes = this.geometries.map(g => {
      const mesh = new InstancedMesh(g, this.material, PER_SHAPE);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    });
    const total = SHAPES * PER_SHAPE;
    for (let i = 0; i < total; i++) {
      const layer = i % 3;
      this.clouds.push({
        shape: i % SHAPES,
        index: Math.floor(i / SHAPES),
        layer,
        y: (i / total) * RANGE - RANGE / 2 + rand(),
        lat: (i % 2 ? 1 : -1) * (1.2 + rand() * 1.4 + layer * 0.4),
        depth: 4 + layer * 5 + rand() * 2,
        scale: (0.28 + rand() * 0.22) * (1 + layer * 0.35),
        yaw: rand() * Math.PI,
        drift: (rand() - 0.5) * 0.08,
        phase: rand() * 10,
      });
    }
  }

  update(dt: number, camY: number, lateral: Vector3, back: Vector3, light: Color, shade: Color) {
    this.material.color.copy(light);
    this.material.emissive.copy(shade).lerp(light, 0.4);
    for (const c of this.clouds) {
      c.phase += dt;
      const rel = c.y - camY * (1 - PARALLAX[c.layer]);
      const wrapped = ((((rel + RANGE / 2) % RANGE) + RANGE) % RANGE) - RANGE / 2;
      this.pos
        .set(0, camY + wrapped, 0)
        .addScaledVector(lateral, c.lat + Math.sin(c.phase * c.drift) * 0.6)
        .addScaledVector(back, c.depth);
      this.quat.setFromAxisAngle(UP, c.yaw);
      this.scl.set(c.scale, c.scale * 0.85, c.scale);
      this.meshes[c.shape].setMatrixAt(c.index, this.matrix.compose(this.pos, this.quat, this.scl));
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    this.material.dispose();
  }
}
