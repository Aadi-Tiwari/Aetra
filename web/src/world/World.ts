/* One 3D model of a real city behind the whole site. The page changes plain numbers; this draws them. */

import * as THREE from "three";
import { N8AOPostPass } from "n8ao";
import { BloomEffect, EffectComposer, EffectPass, NoiseEffect, BlendFunction, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import type { CityData, Photo, Surfaces } from "../shared/load.ts";
import type { Meta } from "../shared/model.ts";
import { makeBuildings, makeOutlines } from "./buildings.ts";
import { makeGround, makeTrees, readLand } from "./nature.ts";
import { type Uniforms, shared } from "./shared.ts";
import { Streets, streetUniforms } from "./streets.ts";
import { cityPhotos, photograph, reflection, setPhotos, setSurfaces } from "./surfaces.ts";

/** Where the camera looks: a point on the map, then how far away, from which side and how steeply. */
export interface Eye { x: number; y: number; distance: number; turn: number; tilt: number; shift: number; lift: number }

/* Noon, evening and night. The sun or the moon always gives far more light than the sky does, or buildings would cast no shadow you can see.
   In the evening the sun is warm and the shade is blue. The haze where the land ends has the colour the sky photo has at its horizon. */
const colours = (sun: string, top: string, under: string, haze: string) => [sun, top, under, haze].map((c) => new THREE.Color(c));
const TIMES = [
  { at: 0, sun: 3.6, sky: 0.75, mirror: 0.6, bloom: 0.12, tones: colours("#fff1dc", "#c9dcff", "#b9ad98", "#b9c3d2") },
  { at: 0.62, sun: 3.4, sky: 0.7, mirror: 0.35, bloom: 0.45, tones: colours("#ffe2c6", "#a9bdea", "#878280", "#7e8ca0") },
  { at: 1, sun: 2.7, sky: 0.58, mirror: 0.15, bloom: 0.8, tones: colours("#b9c9f2", "#8ea9e0", "#5d5a62", "#5a6a7e") },
];
/** Half the width, in metres, of the photo that lies around one hospital. */
const SPOT = 350;
/* What is drawn at each step down: most pixels, samples per edge, and how much of the trees. A 4K screen has 8 million pixels, more than the eye needs from a moving map. */
const STEPS = [{ pixels: 5e6, edges: 2, trees: 1 }, { pixels: 3.7e6, edges: 2, trees: 1 }, { pixels: 2.1e6, edges: 0, trees: 0.5 }];
/** Milliseconds. Slower than this and movement looks rough. */
const SLOW = 20;
const SUN = new THREE.Vector3(-0.52, 0.42, 0.7).normalize();
const { degToRad, lerp, smoothstep } = THREE.MathUtils;

export class World {
  canvas: HTMLCanvasElement;
  quality: number;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1, 10, 60000);
  eye: Eye = { x: 0, y: 0, distance: 4200, turn: -28, tilt: 34, shift: 0, lift: 0 };
  /** Small turns that follow the pointer, in degrees. */
  sway = { turn: 0, tilt: 0 };
  streets!: Streets;
  street = streetUniforms();
  meta!: Meta;
  heightAt: (x: number, y: number) => number = () => 0;
  /** Set when anything changed, so a still picture is not drawn again and again. */
  dirty = true;
  /** Set while buildings are moving, so their shadows move too. */
  moving = false;
  private size = "";
  width = 1;
  height = 1;
  private level = 0;
  private gaps: number[] = [];
  private composer: EffectComposer;
  #warm = false;
  /** True while the programs are being built. Drawing then would freeze the page. */
  preparing = false;
  private ao: N8AOPostPass | null = null;
  private bloom = new BloomEffect({ intensity: 0, luminanceThreshold: 0.85, luminanceSmoothing: 0.25, radius: 0.72, mipmapBlur: true });
  private sun = new THREE.DirectionalLight("#ffffff", 3);
  private sky = new THREE.HemisphereLight("#ffffff", "#ffffff", 2);
  private fog = new THREE.Fog("#ffffff", 4000, 16000);
  private back: Uniforms = { uHaze: { value: new THREE.Color() }, uDay: { value: null }, uDusk: { value: null }, uLens: { value: new THREE.Matrix4() }, uNight: shared.uNight };
  private group: THREE.Group | null = null;
  private trees: THREE.Mesh[] = [];
  private textures: THREE.Texture[] = [];
  private spot: THREE.Texture | null = null;
  private marks: Uniforms = { uHospitals: { value: 1 } };
  private lastShadow = "";
  private ray = new THREE.Raycaster();

  constructor(canvas: HTMLCanvasElement, quality = 1) {
    this.canvas = canvas;
    this.quality = quality;
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: false, powerPreference: "high-performance" });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.NoToneMapping;
    this.scene.fog = this.fog;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(quality > 0.6 ? 4096 : 2048);
    this.sun.shadow.bias = -0.0001;
    this.sun.shadow.radius = 3;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, fog: false, uniforms: this.back,
      vertexShader: "uniform mat4 uLens; varying vec3 vWay; void main() { vec4 far = uLens * vec4(position.xy, 1.0, 1.0); vWay = far.xyz / far.w; gl_Position = vec4(position.xy, 1.0, 1.0); }",
      fragmentShader: /* glsl */ `
        uniform sampler2D uDay, uDusk; uniform vec3 uHaze; uniform float uNight; varying vec3 vWay;
        void main() {
          vec3 way = normalize(vWay);
          vec2 at = vec2(atan(way.x, -way.z) / 6.2831853 + 0.5, asin(max(way.y, 0.0)) / 1.5707963);
          vec3 day = texture2D(uDay, at + vec2(0.08, 0.004)).rgb * vec3(1.18, 1.28, 1.42), dusk = texture2D(uDusk, at + vec2(0.35, 0.004)).rgb * 0.42;
          gl_FragColor = vec4(mix(uHaze, mix(day, dusk, uNight), smoothstep(-0.005, 0.085, way.y)), 1.0);
        }`,
    }));
    back.frustumCulled = false;
    back.renderOrder = -10;
    this.scene.add(back, this.sun, this.sun.target, this.sky);
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: quality > 0.5 ? STEPS[0].edges : 0 });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (quality > 0.5) {
      this.ao = new N8AOPostPass(this.scene, this.camera, 1, 1);
      Object.assign(this.ao.configuration, { halfRes: true, intensity: 2.6, denoiseSamples: 8, denoiseRadius: 10, distanceFalloff: 1, color: new THREE.Color("#0b0d14") });
      this.composer.addPass(this.ao);
    }
    const grain = new NoiseEffect({ premultiply: true, blendFunction: BlendFunction.SOFT_LIGHT });
    grain.blendMode.opacity.value = 0.07;
    this.composer.addPass(new EffectPass(this.camera, this.bloom, new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }), new VignetteEffect({ offset: 0.3, darkness: 0.28 }), grain));
    this.composer.addPass(new EffectPass(this.camera, new SMAAEffect()));
    this.resize();
  }

  /** Counts the time between two frames of a movement, and draws less when most of them are late. One long wait doesn't count. */
  watch(ms: number) {
    if (ms > 400 || this.gaps.push(ms) < 40) return;
    const usual = this.gaps.sort((a, b) => a - b)[20];
    this.gaps = [];
    if (usual > SLOW && this.level < STEPS.length - 1) this.simplify();
  }
  /* The soft shading goes first, then sharpness and half the trees. */
  simplify() {
    const { trees, edges } = STEPS[Math.min(++this.level, STEPS.length - 1)];
    if (this.ao) this.ao.enabled = false;
    this.composer.multisampling = Math.min(this.composer.multisampling, edges);
    if (trees < 1 && this.level < STEPS.length) for (const { geometry } of this.trees) (geometry as THREE.InstancedBufferGeometry).instanceCount = Math.ceil((geometry as THREE.InstancedBufferGeometry).instanceCount * trees);
    this.resize();
  }

  /** Returns whether anything changed. */
  resize(w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, sharp = 0) {
    const { pixels } = STEPS[Math.min(this.level, STEPS.length - 1)], most = Math.min(this.quality > 0.6 ? 1.75 : 1.25, Math.sqrt(pixels / (w * h))), ratio = sharp || Math.min(devicePixelRatio || 1, most), size = `${w}:${h}:${ratio}`;
    if (size === this.size) return false;
    this.size = size;
    this.renderer.setPixelRatio(ratio);
    this.composer.setSize(w, h, false);
    this.width = w;
    this.height = h;
    this.dirty = true;
    return true;
  }

  /** Skies and close-up surfaces, the same for every city. */
  dress(from: Surfaces) {
    const sky = setSurfaces(from, this.renderer.capabilities.getMaxAnisotropy());
    this.back.uDay.value = sky.day;
    this.back.uDusk.value = sky.dusk;
    this.scene.environment = reflection(from.day);
  }

  /** Builds a city. `own` hides the packed shape of a building that has its own model. */
  async show(data: CityData, own: (x: number, y: number, flag: number) => boolean = () => false) {
    const smooth = this.renderer.capabilities.getMaxAnisotropy(), photos = cityPhotos(data, smooth);
    /* One photo at a time goes to the graphics card, with a frame in between, so nothing freezes. */
    for (const photo of photos) { this.renderer.initTexture(photo); await new Promise((next) => setTimeout(next)); }
    this.drop();
    const { meta } = data, group = this.group = new THREE.Group();
    this.meta = meta;
    const land = readLand(data.terrain, meta.half);
    this.heightAt = land.heightAt;
    shared.uLand.value = land.texture;
    shared.uHalf.value = this.street.uEdge.value = meta.half;
    shared.uUnit.value = meta.unit;
    const ground = makeGround(data, smooth);
    this.textures = [land.texture, ground.map, ...photos];
    setPhotos(data, photos);
    this.trees = makeTrees(data, this.quality);
    this.streets = new Streets(data, this.street);
    group.add(ground.mesh, ...makeBuildings(data, this.quality, this.marks, own), makeOutlines(data, this.heightAt, this.marks, own), ...this.trees, ...this.streets.meshes);
    this.scene.add(group);
    this.lastShadow = "";
    this.dirty = true;
  }

  /** Lays the sharpest photo over the blocks around a place. */
  lay(image: Photo, x: number, y: number, shown = 1) {
    this.lift();
    this.spot = photograph(image, this.renderer.capabilities.getMaxAnisotropy());
    /* Sent to the graphics card now, so the first frame that shows it is not late. */
    this.renderer.initTexture(this.spot);
    shared.uSpot.value = this.spot;
    shared.uSpotAt.value.set(x, y, SPOT, shown);
    this.dirty = true;
  }
  lift() {
    this.spot?.dispose();
    shared.uSpot.value = this.spot = null;
    shared.uSpotAt.value.w = 0;
  }

  drop() {
    this.lift();
    if (!this.group) return;
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
    this.textures.forEach((t) => t.dispose());
    this.group = null;
  }

  /** Marks the city's hospitals in blue, for the tool. */
  set hospitals(on: number) { this.marks.uHospitals.value = on; }

  #light() {
    const n = shared.uNight.value, late = n > TIMES[1].at ? 1 : 0, a = TIMES[late], b = TIMES[late + 1], t = (n - a.at) / (b.at - a.at);
    [this.sun.color, this.sky.color, this.sky.groundColor, this.back.uHaze.value as THREE.Color].forEach((c, i) => c.lerpColors(a.tones[i], b.tones[i], t));
    this.fog.color.copy(this.back.uHaze.value as THREE.Color);
    this.sun.intensity = lerp(a.sun, b.sun, t);
    this.sky.intensity = lerp(a.sky, b.sky, t);
    this.scene.environmentIntensity = lerp(a.mirror, b.mirror, t);
    this.bloom.intensity = lerp(a.bloom, b.bloom, t);
  }

  #aim() {
    const { x, y, distance, shift, lift } = this.eye, c = this.camera, ground = this.heightAt(x, y);
    const a = degToRad(this.eye.turn + this.sway.turn), e = degToRad(Math.min(89, this.eye.tilt + this.sway.tilt));
    c.position.set(x + Math.sin(a) * Math.cos(e) * distance, ground + Math.sin(e) * distance, -y + Math.cos(a) * Math.cos(e) * distance);
    c.lookAt(x, ground, -y);
    c.near = Math.max(3, distance * 0.06);
    c.far = distance * 4 + 5000;
    c.aspect = this.width / this.height;
    if (shift || lift) c.setViewOffset(this.width, this.height, -shift * this.width, lift * this.height, this.width, this.height);
    else c.clearViewOffset();
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    /* From far away the edge has to be hidden. Close up, the hospitals next to it have to be seen, and on paper every red street. */
    shared.uBrink.value = shared.uPaper.value ? 0.965 : lerp(0.965, 0.8, smoothstep(distance, 8000, 16000));
    this.fog.near = distance * 1.1;
    this.fog.far = distance * 2.6 + 2000;
    this.street.uFar.value = this.fog.far;
    this.street.uPixel.value = (2 * Math.tan(degToRad(c.fov / 2))) / this.height;
    (this.back.uLens.value as THREE.Matrix4).copy(c.matrixWorld).setPosition(0, 0, 0).multiply(c.projectionMatrixInverse);
    const grow = 1 - smoothstep(distance, 5200, 8200);
    shared.uTrees.value = grow;
    for (const mesh of this.trees) mesh.visible = grow > 0;
    if (this.ao) this.ao.configuration.aoRadius = Math.max(10, distance * 0.014);
    /* Fit the shadow to what is in view, and only redraw it when that changes or something moves. */
    const reach = Math.min(9000, Math.max(420, distance * 1.15)), size = 420 * 1.18 ** Math.ceil(Math.log(reach / 420) / Math.log(1.18)), texel = (size * 2) / this.sun.shadow.mapSize.x, grid = texel * 64;
    const sx = Math.round(x / grid) * grid, sy = Math.round(y / grid) * grid;
    const key = `${sx | 0}:${sy | 0}:${size | 0}:${Math.round(grow * 20)}`;
    if (key === this.lastShadow && !this.moving) return;
    this.lastShadow = key;
    this.sun.target.position.set(sx, ground, -sy);
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 9000);
    const s = this.sun.shadow.camera;
    s.left = s.bottom = -size; s.right = s.top = size; s.near = 200; s.far = 18000;
    s.updateProjectionMatrix();
    this.sun.shadow.normalBias = texel * 0.6;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Where a place on the map is on the screen. */
  project(x: number, north: number, up = 0) {
    const v = new THREE.Vector3(x, this.heightAt(x, north) + up, -north).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height, seen: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 };
  }

  /** The place on the map under a point of the screen. */
  under(px: number, py: number) {
    this.ray.setFromCamera(new THREE.Vector2((px / this.width) * 2 - 1, 1 - (py / this.height) * 2), this.camera);
    const { origin, direction } = this.ray.ray;
    if (direction.y > -0.02) return null;
    let level = this.heightAt(this.eye.x, this.eye.y), x = 0, y = 0;
    for (let i = 0; i < 3; i++) {
      const t = (level - origin.y) / direction.y;
      x = origin.x + direction.x * t; y = -(origin.z + direction.z * t);
      level = this.heightAt(x, y);
    }
    return { x, y };
  }

  /**
   * The graphics card builds its drawing programs in the background. Drawing right away would freeze the page for
   * about two seconds on a first visit. They are built for the buffer the scene is really drawn into.
   */
  async prepare() {
    const { renderer } = this, before = renderer.getRenderTarget();
    this.preparing = true;
    this.#light();
    this.#aim();
    renderer.setRenderTarget(this.composer.inputBuffer);
    const built = renderer.compileAsync(this.scene, this.camera);
    renderer.setRenderTarget(before);
    await built;
    if (!this.#warm) await this.#warmPasses();
    this.preparing = false;
  }

  /** The effects after the scene are built one at a time, with a frame in between. Nothing reaches the screen yet. */
  async #warmPasses() {
    this.#warm = true;
    const passes = this.composer.passes.filter((pass) => pass.enabled);
    for (const pass of passes) pass.enabled = false;
    for (const pass of passes) { pass.enabled = true; this.composer.render(); await new Promise((next) => setTimeout(next)); }
  }

  draw() {
    this.#light();
    this.#aim();
    this.composer.render();
    this.dirty = false;
  }
}
