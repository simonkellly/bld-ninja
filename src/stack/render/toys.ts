import { BufferGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, MeshPhysicalMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { blockColor } from './palette';

type Toy = { mesh: number; index: number; layer: number; y: number; lat: number; depth: number; scale: number; axis: Vector3; spin: number; phase: number; hue: number };

const PARALLAX = [0.5, 0.7, 0.85];
const RANGE = 16;
const PER_SHAPE = 8;

/**
 * Glossy candy toys floating in the distance (donuts, balls, pills and
 * blocks), slowly spinning and bobbing in three parallax layers.
 */
export class ToyField {
  readonly group = new Group();
  private readonly meshes: InstancedMesh[];
  private readonly toys: Toy[] = [];
  private readonly matrix = new Matrix4();
  private readonly quat = new Quaternion();
  private readonly pos = new Vector3();
  private readonly scl = new Vector3();
  private readonly color = new Color();

  constructor() {
    const shapes: BufferGeometry[] = [
      new TorusGeometry(0.42, 0.2, 20, 40),
      new SphereGeometry(0.42, 32, 20),
      new CylinderGeometry(0.26, 0.26, 0.7, 28, 1),
      new RoundedBoxGeometry(0.7, 0.7, 0.7, 4, 0.14),
    ];
    const material = new MeshPhysicalMaterial({ roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 });
    this.meshes = shapes.map(geometry => {
      const mesh = new InstancedMesh(geometry, material, PER_SHAPE);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    });
    let n = 0;
    for (let m = 0; m < shapes.length; m++) {
      for (let i = 0; i < PER_SHAPE; i++, n++) {
        const layer = n % 3;
        const side = n % 2 === 0 ? -1 : 1;
        this.toys.push({
          mesh: m,
          index: i,
          layer,
          y: (Math.random() - 0.5) * RANGE,
          lat: side * (0.95 + Math.random() * 1.0 + layer * 0.45),
          depth: 6 + layer * 7 + Math.random() * 4,
          scale: (0.3 + Math.random() * 0.35) * (1 + layer * 0.4),
          axis: new Vector3(Math.random() - 0.5, 1, Math.random() - 0.5).normalize(),
          spin: (0.25 + Math.random() * 0.5) * (Math.random() < 0.5 ? -1 : 1),
          phase: Math.random() * 10,
          hue: Math.floor(Math.random() * 72),
        });
      }
    }
  }

  recolor(startHue: number) {
    for (const t of this.toys) this.meshes[t.mesh].setColorAt(t.index, blockColor(startHue, t.hue, this.color));
    for (const m of this.meshes) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }

  update(dt: number, camY: number, lateral: Vector3, back: Vector3) {
    for (const t of this.toys) {
      t.phase += dt;
      const rel = t.y - camY * (1 - PARALLAX[t.layer]);
      const wrapped = ((((rel + RANGE / 2) % RANGE) + RANGE) % RANGE) - RANGE / 2;
      this.pos
        .set(0, camY + wrapped + Math.sin(t.phase * 0.8) * 0.1, 0)
        .addScaledVector(lateral, t.lat)
        .addScaledVector(back, t.depth);
      this.quat.setFromAxisAngle(t.axis, t.phase * t.spin);
      this.scl.setScalar(t.scale);
      this.meshes[t.mesh].setMatrixAt(t.index, this.matrix.compose(this.pos, this.quat, this.scl));
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const m of this.meshes) m.geometry.dispose();
    (this.meshes[0].material as MeshPhysicalMaterial).dispose();
  }
}
