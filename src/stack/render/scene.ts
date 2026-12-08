import {
  NeutralToneMapping,
  AdditiveBlending,
  Group,
  type MeshStandardMaterial,
  HalfFloatType,
  WebGLRenderTarget,
  CanvasTexture,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Object3D,
  OrthographicCamera,
  PCFSoftShadowMap,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { BLOCK_H, type Footprint } from '../model/geometry';
import type { StackEvent, StackRun } from '../model/run';
import { Backdrop } from './backdrop';
import { FuseFace } from './fuse-face';
import { createGradePass } from './grade-pass';
import { NearClouds } from './near-clouds';
import { MILESTONE } from '../model/pacing';
import { BlockPalette, newSky, skyAt } from './palette';
import { Particles } from './particles';
import { hexPlatformGeometry } from './props';
import { setRim, SoftLight, softMaterial } from './soft-material';
import { shadowTexture } from './textures';

/** How far above the tower the waiting block floats. */
const HOVER = 0.14;
const DROP_TIME = 0.12;
/** World units visible across the screen while playing; height follows the aspect ratio. */
const VIEW_WIDTH = 3.3;
/** The iso camera looks down at this elevation, so world height shrinks on screen by its cosine. */
const CAMERA_DIR = new Vector3(1, 1.05, 1).normalize();
/** Where the key light sits relative to the top of the tower: high and to the left. */
const KEY_OFFSET = new Vector3(-3.5, 6, 2.2);
const SCREEN_Y_PER_WORLD_Y = Math.cos(Math.asin(CAMERA_DIR.y));
/** The plinth under the first floor, standing on the podium. */
const PEDESTAL_DEPTH = BLOCK_H;

type BlockView = { mesh: Mesh; material: MeshPhysicalMaterial; fp: Footprint; floor: number; from: Footprint; landAt: number; flashAt: number };
type Debris = { mesh: Mesh; material: MeshPhysicalMaterial; v: Vector3; spin: Vector3; born: number };
type Ring = { mesh: Mesh; material: MeshBasicMaterial; born: number; life: number; grow: number };
type ActiveView = { id: number; mesh: Mesh; material: MeshPhysicalMaterial; fuse: FuseFace; face: Mesh; fp: Footprint; wrongAt: number; spawnedAt: number };

export type ViewInsets = { top: number; bottom: number };

/** Where the waiting block's pair tag should sit on screen, in CSS pixels. */
export type TagAnchor = { x: number; y: number; text: string; fuse: number; ghost: boolean; wrongAge: number } | null;

const LATERAL = new Vector3(1, 0, -1).normalize();

/**
 * Renders a StackRun: the tower in a crisp isometric view, standing on a
 * floating island, composited over a perspective world that falls away as
 * it climbs. Soft shadows, multisampled post-processing, a whisper of bloom
 * on light effects, and a colour grade for danger moments.
 */
export class StackScene {
  private readonly renderer: WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  private readonly backdrop = new Backdrop();
  private readonly grade = createGradePass();
  private readonly skyColors = newSky();
  private readonly hemi: HemisphereLight;
  private readonly key: DirectionalLight;
  private readonly keyTarget = new Object3D();
  private readonly light = new SoftLight(KEY_OFFSET, 0.4, 0.32);
  private readonly fill = new Color();
  private readonly particles = new Particles();
  private readonly ringTexture: CanvasTexture;
  private readonly pedestal: Mesh;
  private readonly pedestalMaterial: MeshPhysicalMaterial;
  private readonly podium = new Group();
  private readonly podiumMaterials: MeshStandardMaterial[] = [];
  private readonly geometries = new Map<string, RoundedBoxGeometry>();
  private readonly faceGeometry = new PlaneGeometry(1, 1);
  private readonly contactShadow = new Mesh(
    this.faceGeometry,
    new MeshBasicMaterial({ map: shadowTexture('square', 0.7), color: '#7a4520', transparent: true, opacity: 0.5, depthWrite: false }),
  );
  private readonly nearClouds = new NearClouds(this.light);

  private run: StackRun | null = null;
  private readonly palette = new BlockPalette();
  private blocks = new Map<number, BlockView>();
  private active: ActiveView | null = null;
  private ghost: ActiveView | null = null;
  private debris: Debris[] = [];
  private rings: Ring[] = [];

  private width = 1;
  private height = 1;
  private insets: ViewInsets = { top: 0, bottom: 0 };
  private cam = { y: 0.4, view: 6, vy: 0, vv: 0, orbit: 0 };
  private overview = false;
  private alert = 0;
  private desat = 0;
  private shake = 0;
  private clock = 0;
  private devicePixelRatio = 1;
  private maxPixelRatio = 2;
  private frameTime = 1 / 60;
  private slowFor = 0;
  private readonly tmpColor = new Color();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;

    const pmrem = new PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.4;
    pmrem.dispose();

    this.hemi = new HemisphereLight(0xffffff, 0x444466, 1.1);
    this.scene.add(this.hemi);
    this.key = new DirectionalLight(0xfff3e6, 2.4);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.015;
    this.key.shadow.radius = 4;
    const sc = this.key.shadow.camera;
    sc.left = -2.6;
    sc.right = 2.6;
    sc.top = 2.6;
    sc.bottom = -2.6;
    sc.near = 0.5;
    sc.far = 30;
    this.key.target = this.keyTarget;
    this.scene.add(this.key, this.keyTarget);

    this.pedestalMaterial = softMaterial({ light: this.light, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.25, rimStrength: 0.3, gradient: 0.1, gradientHeight: BLOCK_H * 4 }, true) as MeshPhysicalMaterial;
    this.pedestal = new Mesh(new RoundedBoxGeometry(1, PEDESTAL_DEPTH * 0.97, 1, 3, 0.045), this.pedestalMaterial);
    this.pedestal.position.y = -PEDESTAL_DEPTH / 2;
    this.pedestal.receiveShadow = true;
    this.scene.add(this.pedestal);
    this.buildPodium();

    this.scene.add(this.particles.points);
    this.ringTexture = makeRingTexture();
    this.scene.add(this.nearClouds.group);

    // Multisampled half-float targets: post-processing would otherwise lose the renderer's antialiasing.
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.backdrop.scene, this.backdrop.camera));
    const main = new RenderPass(this.scene, this.camera);
    main.clear = false;
    main.clearDepth = true;
    this.composer.addPass(main);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
  }

  /** The floating hex platform the tower stands on: a cream top over a softly lit rim. */
  private buildPodium() {
    const top = softMaterial({ light: this.light, color: '#f4e3c8', roughness: 0.6, clearcoat: 0.3, clearcoatRoughness: 0.35, rimStrength: 0.3, gradient: 0 }, true);
    const rim = softMaterial({ light: this.light, color: '#ffab4a', roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.3, rimStrength: 0.4, gradient: 0.25, gradientHeight: 0.6 }, true);
    this.podiumMaterials.push(top, rim);
    const height = 0.3;
    const mesh = new Mesh(hexPlatformGeometry(1.05, height), [top, rim]);
    mesh.position.y = -PEDESTAL_DEPTH - height;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.podium.add(mesh);
    // Soft occlusion where the tower meets the platform.
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = -PEDESTAL_DEPTH + 0.002;
    this.contactShadow.scale.setScalar(1.28);
    this.contactShadow.renderOrder = 1;
    this.podium.add(this.contactShadow);
    this.scene.add(this.podium);
  }

  // ---------------------------------------------------------------- wiring

  attach(run: StackRun) {
    this.run = run;
    this.rebuild();
  }

  /** Space taken by overlays at the top and bottom, in CSS pixels, so the tower stays centred in what's left. */
  setInsets(insets: ViewInsets) {
    this.insets = insets;
  }

  setSize(width: number, height: number, pixelRatio: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.devicePixelRatio = pixelRatio;
    this.applyPixelRatio();
  }

  private applyPixelRatio() {
    const ratio = Math.min(this.devicePixelRatio, this.maxPixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(this.width, this.height);
  }

  /**
   * Keeps the frame rate up on slower phones: if frames run long for a couple
   * of seconds the render resolution steps down, to no less than 1.25×.
   */
  private adaptQuality(dt: number) {
    if (dt <= 0) return;
    this.frameTime += (dt - this.frameTime) * 0.05;
    this.slowFor = this.frameTime > 1 / 48 ? this.slowFor + dt : 0;
    if (this.slowFor > 2 && this.maxPixelRatio > 1.25) {
      this.maxPixelRatio = Math.max(1.25, this.maxPixelRatio - 0.25);
      this.slowFor = 0;
      this.applyPixelRatio();
    }
    this.backdrop.setSize(this.width / this.height);
    this.grade.uniforms.uAspect.value = this.width / this.height;
  }

  /** Pulls the camera back to show the whole tower, for the end of a run. */
  setOverview(on: boolean) {
    this.overview = on;
  }

  /** A fresh colour sequence for the next run's tower. */
  shufflePalette() {
    this.palette.reseed();
  }

  private blockColor(floor: number, out = new Color()) {
    return this.palette.color(floor, MILESTONE, out);
  }

  handle(event: StackEvent) {
    const run = this.run;
    if (!run) return;
    switch (event.type) {
      case 'reset':
        this.rebuild();
        break;
      case 'spawn':
        this.spawnActive(event.block.id, event.block.floor);
        break;
      case 'drop': {
        this.removeActive();
        this.addBlock(event.block.id, event.block.fp, event.block.floor, event.block.from, event.block.landAt);
        if (event.cut) {
          // The cut-off part keeps falling from where the block hovered.
          const out = new Vector3(event.axis === 'x' ? event.dir : 0, 0, event.axis === 'z' ? event.dir : 0);
          this.addDebris(event.cut, event.block.floor, out.multiplyScalar(0.7), HOVER);
        }
        break;
      }
      case 'land': {
        const view = this.blocks.get(event.block.id);
        const y = (event.block.floor + 1) * BLOCK_H;
        const fp = event.block.fp;
        const color = this.blockColor(event.block.floor);
        if (event.tier === 'PERFECT') {
          if (view) view.flashAt = this.run!.t;
          const warm = Math.min(1, event.streak / 8);
          const ringColor = new Color().lerpColors(new Color('#ffffff'), new Color('#ffd9a0'), warm);
          this.addRing(fp, y, ringColor, 0.55 + event.streak * 0.03, 1.35 + Math.min(0.6, event.streak * 0.06));
          this.particles.edgeBurst(fp.x, y, fp.z, fp.w, fp.d, ringColor, 26 + Math.min(40, event.streak * 6));
          if (event.streak >= 5) this.particles.burst(fp.x, y + 0.05, fp.z, { count: 30, color: color.clone().offsetHSL(0, 0, 0.2), speed: 1.4, up: 2.2, size: 0.07, life: 1.2, gravity: 2.5 });
          this.shake = Math.max(this.shake, 0.08);
        } else {
          this.particles.edgeBurst(fp.x, y, fp.z, fp.w, fp.d, color.clone().offsetHSL(0, -0.1, 0.25), 10);
          this.shake = Math.max(this.shake, 0.18);
        }
        if (event.grew) this.addRing(fp, y, new Color('#bff6ff'), 0.7, 1.7);
        break;
      }
      case 'wrong':
        if (this.active) this.active.wrongAt = run.t;
        this.alert = 1;
        this.shake = Math.max(this.shake, 0.35);
        break;
      case 'miss': {
        this.removeActive();
        const out = new Vector3(event.axis === 'x' ? event.dir : 0, 0, event.axis === 'z' ? event.dir : 0);
        this.addDebris(event.fp, event.floor, out.multiplyScalar(0.9), HOVER);
        this.shake = 0.6;
        this.alert = 0.8;
        break;
      }
      case 'reviveOffer':
        this.spawnGhost();
        break;
      case 'revived': {
        this.removeGhost();
        this.addBlock(event.block.id, event.block.fp, event.block.floor, event.block.from, event.block.landAt);
        const y = (event.block.floor + 1) * BLOCK_H;
        this.addRing(event.block.fp, y, new Color('#c9ffd8'), 0.8, 1.8);
        this.particles.burst(event.block.fp.x, y, event.block.fp.z, { count: 50, color: '#c9ffd8', speed: 1.8, up: 1.4, size: 0.07, life: 1.1 });
        break;
      }
      case 'milestone': {
        const top = run.top();
        const y = run.topY();
        for (let i = 0; i < 3; i++) this.addRing(top, y - i * BLOCK_H * 2, new Color('#ffffff'), 0.5, 2.2 + i * 0.3);
        this.particles.burst(top.x, y + 0.2, top.z, { count: 80, color: this.blockColor(run.height - 1), speed: 2.4, up: 1.8, size: 0.08, life: 1.6, gravity: 1.2, spread: 0.6 });
        break;
      }
      case 'record': {
        const top = run.top();
        this.particles.burst(top.x, run.topY() + 0.2, top.z, { count: 90, color: '#ffe8a8', speed: 2.6, up: 2.4, size: 0.08, life: 1.8, gravity: 1.6, spread: 0.6 });
        break;
      }
      case 'over':
        this.removeGhost();
        break;
    }
  }

  // ---------------------------------------------------------------- building

  private geometry(w: number, d: number) {
    const key = `${w.toFixed(3)}x${d.toFixed(3)}`;
    let g = this.geometries.get(key);
    if (!g) {
      g = new RoundedBoxGeometry(w, BLOCK_H * 0.97, d, 3, Math.min(0.045, w * 0.18, d * 0.18));
      this.geometries.set(key, g);
    }
    return g;
  }

  private material(floor: number) {
    const material = softMaterial(
      {
        color: this.blockColor(floor),
        roughness: 0.45,
        metalness: 0,
        clearcoat: 0.55,
        clearcoatRoughness: 0.25,
        rim: '#ffffff',
        rimStrength: 0.28,
        rimPower: 2.8,
        gradient: 0.1,
        gradientHeight: BLOCK_H,
        contact: 0.22,
        light: this.light,
      },
      true,
    ) as MeshPhysicalMaterial;
    // Milestone floors are pearl, with a soft sheen of colour across them.
    if (BlockPalette.isMilestone(floor, MILESTONE)) {
      material.iridescence = 1;
      material.iridescenceIOR = 1.35;
      material.iridescenceThicknessRange = [180, 420];
      material.clearcoat = 0.8;
    }
    setRim(material, this.skyColors.light);
    return material;
  }

  private rebuild() {
    for (const b of this.blocks.values()) this.disposeBlock(b);
    this.blocks.clear();
    this.removeActive();
    this.removeGhost();
    for (const d of this.debris) this.disposeDebris(d);
    this.debris = [];
    for (const r of this.rings) this.disposeRing(r);
    this.rings = [];
    this.particles.clear();
    const run = this.run;
    this.pedestalMaterial.color.copy(this.blockColor(-1, this.tmpColor)).multiplyScalar(0.82);
    if (!run) return;
    for (const b of run.tower) this.addBlock(b.id, b.fp, b.floor, b.fp, -1);
    if (run.active) this.spawnActive(run.active.id, run.active.floor);
    this.cam.y = this.targetY();
  }

  private addBlock(id: number, fp: Footprint, floor: number, from: Footprint, landAt: number) {
    const material = this.material(floor);
    const mesh = new Mesh(this.geometry(fp.w, fp.d), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(fp.x, floor * BLOCK_H + BLOCK_H / 2, fp.z);
    this.scene.add(mesh);
    this.blocks.set(id, { mesh, material, fp, floor, from, landAt, flashAt: -9 });
  }

  private spawnActive(id: number, floor: number) {
    this.removeActive();
    this.active = this.makeHovering(id, floor, false);
  }

  private spawnGhost() {
    this.removeGhost();
    const run = this.run!;
    this.ghost = this.makeHovering(-1, run.height, true);
  }

  private makeHovering(id: number, floor: number, ghost: boolean): ActiveView {
    const run = this.run!;
    const fp = run.top();
    const material = this.material(floor);
    if (ghost) {
      material.transparent = true;
      material.opacity = 0.55;
      material.emissive = new Color('#ffffff');
      material.emissiveIntensity = 0.15;
    }
    const mesh = new Mesh(this.geometry(fp.w, fp.d), material);
    mesh.castShadow = !ghost;
    mesh.receiveShadow = true;
    const fuse = new FuseFace();
    fuse.draw(fp.w / fp.d, 1);
    const face = new Mesh(this.faceGeometry, new MeshBasicMaterial({ map: fuse.texture, transparent: true, depthWrite: false, toneMapped: false }));
    face.rotation.x = -Math.PI / 2;
    face.position.y = BLOCK_H / 2 + 0.002;
    face.scale.set(fp.w * 0.96, fp.d * 0.96, 1);
    mesh.add(face);
    this.scene.add(mesh);
    return { id, mesh, material, fuse, face, fp, wrongAt: -9, spawnedAt: run.t };
  }

  private removeActive() {
    if (!this.active) return;
    this.disposeHovering(this.active);
    this.active = null;
  }

  private removeGhost() {
    if (!this.ghost) return;
    this.disposeHovering(this.ghost);
    this.ghost = null;
  }

  private disposeHovering(view: ActiveView) {
    this.scene.remove(view.mesh);
    view.material.dispose();
    (view.face.material as MeshBasicMaterial).dispose();
    view.fuse.dispose();
  }

  private addDebris(fp: Footprint, floor: number, push: Vector3, lift = 0) {
    const material = this.material(floor);
    material.transparent = true;
    const mesh = new Mesh(this.geometry(fp.w, fp.d), material);
    mesh.castShadow = true;
    mesh.position.set(fp.x, floor * BLOCK_H + BLOCK_H / 2 + lift, fp.z);
    this.scene.add(mesh);
    const spin = new Vector3(push.z * 4, 0, -push.x * 4).add(new Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2));
    this.debris.push({ mesh, material, v: push.clone().add(new Vector3(0, 0.5, 0)), spin, born: this.run?.t ?? 0 });
  }

  private addRing(fp: Footprint, y: number, color: Color, life: number, grow: number) {
    const material = new MeshBasicMaterial({ map: this.ringTexture, color, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    const mesh = new Mesh(this.faceGeometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(fp.x, y + 0.004, fp.z);
    mesh.scale.set(fp.w * 1.12, fp.d * 1.12, 1);
    mesh.userData.base = { w: fp.w * 1.12, d: fp.d * 1.12 };
    this.scene.add(mesh);
    this.rings.push({ mesh, material, born: this.run?.t ?? 0, life, grow });
  }

  private disposeBlock(b: BlockView) {
    this.scene.remove(b.mesh);
    b.material.dispose();
  }

  private disposeDebris(d: Debris) {
    this.scene.remove(d.mesh);
    d.material.dispose();
  }

  private disposeRing(r: Ring) {
    this.scene.remove(r.mesh);
    r.material.dispose();
  }

  // ---------------------------------------------------------------- frame

  render(dt: number) {
    const run = this.run;
    this.clock += dt;
    this.adaptQuality(dt);
    if (run) this.updateWorld(run, dt);
    this.updateCamera(dt);
    this.particles.update(dt);

    const climb = Math.max(0, this.cam.y);
    skyAt(climb / BLOCK_H, this.skyColors);
    this.backdrop.update(dt, this.clock, climb, this.cam.orbit, this.skyColors);
    this.light.update(this.camera, this.fill.copy(this.skyColors.mid).lerp(this.skyColors.shade, 0.35));
    this.hemi.color.copy(this.skyColors.light);
    this.hemi.groundColor.copy(this.skyColors.shade).lerp(DARK, 0.25);
    this.hemi.intensity = 1.25 - this.skyColors.night * 0.35;
    this.key.color.copy(this.skyColors.light);
    this.key.intensity = 2.0 - this.skyColors.night * 0.7;
    this.nearClouds.update(dt, this.cam.y, LATERAL, CAMERA_DIR.clone().negate(), this.skyColors.cloud, this.skyColors.shade);
    this.grade.uniforms.uAlert.value = this.alert;
    this.grade.uniforms.uDesat.value = this.desat;

    this.alert = Math.max(0, this.alert - dt * 2.2);
    const wantDesat = run?.phase === 'revive' || run?.phase === 'falling' ? 0.55 : 0;
    this.desat += (wantDesat - this.desat) * (1 - Math.exp(-dt * 4));
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.composer.render(dt);
  }

  private updateWorld(run: StackRun, dt: number) {
    const t = run.t;
    // Placed blocks: drop in, squash on landing, flash on perfect.
    // Blocks well below the bottom of the screen are skipped, unless the camera has pulled back.
    const cullBelow = this.overview ? -Infinity : this.cam.y - this.cam.view * 1.2;
    for (const b of this.blocks.values()) {
      const restY = b.floor * BLOCK_H + BLOCK_H / 2;
      b.mesh.visible = restY > cullBelow;
      if (!b.mesh.visible) continue;
      if (b.landAt > 0 && t < b.landAt) {
        // Dropping from the hover height; a sliced block's kept part falls at its final footprint.
        const k = 1 - Math.max(0, (b.landAt - t) / DROP_TIME);
        b.mesh.position.set(b.fp.x, restY + HOVER * (1 - k * k), b.fp.z);
        b.mesh.scale.set(1, 1, 1);
      } else {
        b.mesh.position.set(b.fp.x, restY, b.fp.z);
        const since = b.landAt > 0 ? t - b.landAt : 9;
        // A jelly wobble: squash on impact, then a couple of damped bounces.
        const squash = since < 0.6 ? Math.sin(since * 26) * Math.exp(-since * 7) * 0.16 : 0;
        b.mesh.scale.set(1 + squash * 0.35, 1 - squash, 1 + squash * 0.35);
      }
      const flash = t - b.flashAt;
      if (flash < 0.5) {
        b.material.emissive.setRGB(1, 1, 1);
        b.material.emissiveIntensity = 0.32 * (1 - flash / 0.5) ** 2;
      } else if (b.material.emissiveIntensity !== 0) b.material.emissiveIntensity = 0;
    }

    // The waiting block: hovering where the model says, its fuse burning on its face.
    const a = this.active;
    const model = run.active;
    if (a && model && model.id === a.id) {
      const fp = run.activeFootprint()!;
      const restY = model.floor * BLOCK_H + BLOCK_H / 2 + HOVER;
      const appear = Math.min(1, (t - a.spawnedAt) / 0.18);
      const bob = Math.sin(t * 3.2) * 0.012;
      const wrong = t - a.wrongAt;
      const jitter = wrong < 0.35 ? Math.sin(wrong * 70) * 0.03 * (1 - wrong / 0.35) : 0;
      a.mesh.position.set(fp.x + (model.axis === 'z' ? jitter : 0), restY + bob + (1 - appear) * 0.5, fp.z + (model.axis === 'x' ? jitter : 0));
      a.mesh.scale.setScalar(0.85 + appear * 0.15);
      const fuse = run.fuseLeft(model);
      const danger = fuse <= 0 ? Math.min(1, run.offset(model) / Math.max(0.01, fp.w)) : 0;
      a.fuse.draw(a.fp.w / a.fp.d, fuse);
      a.material.emissive.setRGB(1, wrong < 0.4 ? 0.2 : 1, wrong < 0.4 ? 0.25 : 1);
      a.material.emissiveIntensity = wrong < 0.4 ? 0.45 * (1 - wrong / 0.4) : 0.03 + danger * 0.06;
    }

    // The second-chance ghost pulses with its timer.
    const g = this.ghost;
    if (g && run.revive) {
      const top = run.top();
      const left = Math.max(0, (run.revive.deadline - t) / run.revive.total);
      g.mesh.position.set(top.x, run.topY() + BLOCK_H / 2 + HOVER + Math.sin(t * 2.6) * 0.02, top.z);
      g.fuse.draw(g.fp.w / g.fp.d, left);
      g.material.opacity = 0.45 + 0.15 * Math.sin(t * 5);
    }

    // Falling pieces tumble away and fade.
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.v.y -= 6.5 * dt;
      d.mesh.position.addScaledVector(d.v, dt);
      d.mesh.rotation.x += d.spin.x * dt;
      d.mesh.rotation.y += d.spin.y * dt;
      d.mesh.rotation.z += d.spin.z * dt;
      const age = t - d.born;
      d.material.opacity = Math.max(0, 1 - Math.max(0, age - 0.6) / 0.6);
      if (age > 1.3) {
        this.disposeDebris(d);
        this.debris.splice(i, 1);
      }
    }

    // Light rings expand and fade.
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      const k = (t - r.born) / r.life;
      if (k >= 1) {
        this.disposeRing(r);
        this.rings.splice(i, 1);
        continue;
      }
      const e = 1 - (1 - k) ** 3;
      const s = 1 + (r.grow - 1) * e;
      const base = r.mesh.userData.base as { w: number; d: number };
      r.mesh.scale.set(base.w * s, base.d * s, 1);
      r.material.opacity = 0.7 * (1 - k) ** 1.5;
    }

  }

  /** Screen position for the pair tag above the waiting block (or the second-chance ghost). */
  tagAnchor(): TagAnchor {
    const run = this.run;
    if (!run) return null;
    const view = run.phase === 'revive' ? this.ghost : run.phase === 'play' ? this.active : null;
    if (!view || (view === this.active && run.active?.id !== view.id)) return null;
    const p = view.mesh.position.clone();
    p.y += BLOCK_H / 2;
    p.project(this.camera);
    const fuse = run.phase === 'revive' && run.revive ? Math.max(0, (run.revive.deadline - run.t) / run.revive.total) : run.active ? run.fuseLeft(run.active) : 0;
    const text = run.phase === 'revive' ? (run.revive?.pair.caseKey ?? '') : (run.active?.pair.caseKey ?? '');
    return { x: (p.x * 0.5 + 0.5) * this.width, y: (-p.y * 0.5 + 0.5) * this.height, text, fuse, ghost: view === this.ghost, wrongAge: run.t - view.wrongAt };
  }

  /** Camera height that puts the tower top in the middle of the space left between overlays. */
  private targetY() {
    const run = this.run;
    const topY = run ? run.topY() : 0;
    const worldPerPx = this.cam.view / this.height;
    const centrePx = this.insets.top + (this.height - this.insets.top - this.insets.bottom) * 0.52;
    return topY + ((centrePx - this.height / 2) * worldPerPx) / SCREEN_Y_PER_WORLD_Y;
  }

  private updateCamera(dt: number) {
    const run = this.run;
    const towerH = run ? run.topY() : 0;
    // The overview fits the whole tower into the space left between overlays.
    const free = Math.max(0.3, (this.height - this.insets.top - this.insets.bottom) / this.height);
    const playView = VIEW_WIDTH / (this.width / this.height);
    const wantView = this.overview ? Math.max(playView, (towerH * SCREEN_Y_PER_WORLD_Y + 1.6) / free) : playView;
    const overviewShift = ((this.insets.top - this.insets.bottom) / 2) * (wantView / this.height);
    const wantY = this.overview ? towerH * 0.5 + overviewShift / SCREEN_Y_PER_WORLD_Y : this.targetY();
    // Critically damped springs: smooth follow without overshoot.
    const spring = (x: number, v: number, to: number, w: number) => {
      const f = 1 + 2 * dt * w;
      const ww = w * w;
      const hoo = dt * ww;
      const hhoo = dt * hoo;
      const det = 1 / (f + hhoo);
      return { x: (f * x + dt * v + hhoo * to) * det, v: (v + hoo * (to - x)) * det };
    };
    const y = spring(this.cam.y, this.cam.vy, wantY, this.overview ? 2.2 : 5.5);
    this.cam.y = y.x;
    this.cam.vy = y.v;
    const v = spring(this.cam.view, this.cam.vv, wantView, 2.4);
    this.cam.view = v.x;
    this.cam.vv = v.v;
    this.cam.orbit += ((this.overview ? 1 : 0) * dt * 0.12) % (Math.PI * 2);
    if (!this.overview) this.cam.orbit *= 1 - Math.min(1, dt * 3);

    const aspect = this.width / this.height;
    const h = this.cam.view / 2;
    this.camera.left = -h * aspect;
    this.camera.right = h * aspect;
    this.camera.top = h;
    this.camera.bottom = -h;
    this.camera.updateProjectionMatrix();
    const dir = CAMERA_DIR.clone().applyAxisAngle(new Vector3(0, 1, 0), this.cam.orbit);
    const sx = (Math.random() - 0.5) * this.shake * 0.05;
    const sy = (Math.random() - 0.5) * this.shake * 0.05;
    const target = new Vector3(sx, this.cam.y + sy, -sx);
    this.camera.position.copy(target).addScaledVector(dir, 30);
    this.camera.lookAt(target);
    this.particles.setScale(this.height / this.cam.view);

    // Keep the key light and its shadow box riding with the tower top.
    this.keyTarget.position.set(0, towerH, 0);
    this.key.position.copy(KEY_OFFSET).setY(towerH + KEY_OFFSET.y);
    const reach = this.overview ? Math.max(2.6, towerH * 0.7 + 1) : 2.6;
    const sc = this.key.shadow.camera;
    if (sc.top !== reach) {
      sc.left = -reach;
      sc.right = reach;
      sc.top = reach;
      sc.bottom = -reach;
      sc.updateProjectionMatrix();
    }
  }

  dispose() {
    this.rebuild();
    for (const g of this.geometries.values()) g.dispose();
    this.faceGeometry.dispose();
    this.pedestal.geometry.dispose();
    this.pedestalMaterial.dispose();
    this.particles.dispose();
    this.nearClouds.dispose();
    this.backdrop.dispose();
    for (const m of this.podium.children) (m as Mesh).geometry.dispose();
    for (const m of this.podiumMaterials) m.dispose();
    this.contactShadow.material.map?.dispose();
    this.contactShadow.material.dispose();
    this.ringTexture.dispose();
    this.scene.environment?.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}

const DARK = new Color('#1a1a2a');

/** A soft glowing rounded-square outline, stretched over a footprint for perfect-drop rings. */
function makeRingTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.strokeStyle = '#ffffff';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 18;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.roundRect(28, 28, size - 56, size - 56, 22);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 3;
  ctx.stroke();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
