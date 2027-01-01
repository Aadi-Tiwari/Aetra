/* Every street, coloured by how long the drive to an open emergency room takes. */

import * as THREE from "three";
import type { CityData } from "../shared/load.ts";
import { fence, LAND, shared, squares } from "./shared.ts";

const VERTEX = /* glsl */ `
${LAND}
attribute vec4 aSpan, aFrom, aTo; attribute vec3 aNearA, aNearB; attribute float aKind; attribute vec2 aClinic;
uniform vec3 uBase, uNow, uHeal; uniform float uFocus, uPixel, uMinPx, uLoss;
varying float vOpen, vAfter, vBack, vOwner, vSide, vDepth, vTouch, vSurge, vBig, vCore; varying vec2 vPlace;
bool shut(float id, vec3 list) { return abs(id - list.x) < 0.5 || abs(id - list.y) < 0.5 || abs(id - list.z) < 0.5; }
float soonest(vec4 t, vec3 id, vec3 list) { return !shut(id.x, list) ? t.x : !shut(id.y, list) ? t.y : !shut(id.z, list) ? t.z : t.w; }
void main() {
  vec2 a = aSpan.xy * uUnit, b = aSpan.zw * uUnit, along = normalize(b - a + 1e-5), side = vec2(-along.y, along.x), p = mix(a, b, position.x);
  vec4 t = (position.x < 0.5 ? aFrom : aTo) * 0.01;
  vec3 id = position.x < 0.5 ? aNearA : aNearB;
  vOpen = soonest(t, id, uBase);
  float later = soonest(t, id, uNow), clinic = (position.x < 0.5 ? aClinic.x : aClinic.y) * 0.01;
  /* A new emergency center gives time back outward from where it opens. */
  float healed = smoothstep(0.0, 500.0, uHeal.z - length(p - uHeal.xy));
  vAfter = mix(later, max(vOpen, min(later, clinic)), healed);
  vBack = later - vAfter;
  float first = !shut(id.x, uBase) ? id.x : !shut(id.y, uBase) ? id.y : id.z;
  vOwner = 1.0 - step(0.5, abs(first - uFocus));
  vPlace = p; vTouch = min(1.0, uPoint.z * exp(-dot(p - uPoint.xy, p - uPoint.xy) / (3.2 * uPoint.w * uPoint.w))); vSurge = surge(p);
  vBig = step(1.5, aKind);
  vec3 world = vec3(p.x, land(vec2(p.x, -p.y)) + 1.4, -p.y);
  float depth = (projectionMatrix * modelViewMatrix * vec4(world, 1.0)).w;
  float real = aKind > 2.5 ? 5.6 : aKind > 1.5 ? 4.0 : 2.8;
  float wide = max(real, uMinPx * (1.0 + 0.5 * vBig + 0.4 * uLoss) * uPixel * depth * 0.5) * (1.0 + vSurge * 1.5);
  /* Room for the dark edge that keeps red streets red on pale concrete. */
  vCore = 1.0 / (1.0 + uLoss); wide /= vCore;
  p += side * position.y * wide + along * (position.x - 0.5) * 2.0 * min(wide, 3.6);
  world.xz = vec2(p.x, -p.y);
  vSide = position.y; vDepth = depth;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 1.0);
}`;
const FRAGMENT = /* glsl */ `
uniform float uNight, uRise, uCare, uLoss, uLossFront, uFocusOnly, uFar, uEdge, uBrink, uReach, uFade; uniform vec3 uLossAt;
uniform vec3 uNear, uAway, uLess, uMore, uGold;
varying float vOpen, vAfter, vBack, vOwner, vSide, vDepth, vTouch, vSurge, vBig, vCore; varying vec2 vPlace;
void main() {
  float d = length(vPlace), shown = smoothstep(0.0, 260.0 + d * 0.12, uRise + 500.0 - d);
  vec3 tone = mix(uNear, uAway, pow(clamp(vOpen / uReach, 0.0, 1.0), 0.75));
  float extra = max(vAfter - vOpen, 0.0);
  float hit = smoothstep(0.15, 0.7, extra) * uLoss * smoothstep(0.0, 400.0, uLossFront - length(vPlace - uLossAt.xy));
  vec3 lost = mix(uLess, uMore, smoothstep(0.0, 9.0, extra));
  /* Faint red is see-through red. Mixed with the blue below it would turn pink. */
  tone = mix(tone, lost * (1.0 + 0.3 * uNight), smoothstep(0.0, 0.12, hit));
  /* Streets that get their time back light up like windows. */
  float gold = smoothstep(0.3, 3.0, vBack);
  tone = mix(tone, uGold, gold);
  tone += vec3(1.0, 0.22, 0.12) * vSurge * vSurge * (0.4 + 1.6 * uNight);
  /* Streets nobody asks about stay as they are in the photo. */
  float quiet = max(max(hit, gold), max(uCare * 0.78, vTouch));
  quiet *= mix(1.0, mix(0.14, 1.0, max(vOwner, hit)), uFocusOnly);
  float haze = (1.0 - smoothstep(uFar * 0.45, uFar * 0.95, vDepth)) * (1.0 - smoothstep(uBrink, uBrink * 0.5 + 0.5, max(abs(vPlace.x), abs(vPlace.y)) / uEdge));
  float side = abs(vSide), soft = 1.2 * fwidth(vSide), core = 1.0 - smoothstep(max(0.0, vCore - soft), vCore, side);
  tone = mix(tone * 0.16, tone, core);
  float alpha = shown * haze * quiet * uFade * max(core, 0.62 * max(hit, gold) * (1.0 - smoothstep(max(vCore, 1.0 - soft), 1.0, side)));
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(tone, alpha);
}`;

/* Street lamps: every 42 metres one of them brightens the ground under it. From far away they join into a faint line. */
const LAMP_VERTEX = /* glsl */ `
${LAND}
attribute vec4 aSpan; attribute float aKind; uniform float uPixel;
varying vec2 vAt; varying float vDepth, vBig, vWide; varying vec2 vPlace;
void main() {
  vec2 a = aSpan.xy * uUnit, b = aSpan.zw * uUnit, along = normalize(b - a + 1e-5), side = vec2(-along.y, along.x), p = mix(a, b, position.x);
  vec3 world = vec3(p.x, land(vec2(p.x, -p.y)) + 1.2, -p.y);
  float depth = (projectionMatrix * modelViewMatrix * vec4(world, 1.0)).w;
  vWide = max(17.0, 1.3 * uPixel * depth);
  p += side * position.y * vWide;
  world.xz = vec2(p.x, -p.y);
  /* Counted across the whole map, so lamps keep their places where one piece of street meets the next. */
  vAt = vec2(dot(p, along), position.y * vWide); vDepth = depth; vBig = step(1.5, aKind); vPlace = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 1.0);
}`;
const LAMP_FRAGMENT = /* glsl */ `
uniform float uNight, uRise, uFar, uLoss, uEdge, uBrink; varying vec2 vAt, vPlace; varying float vDepth, vBig, vWide;
void main() {
  float d = length(vPlace), shown = smoothstep(0.0, 260.0 + d * 0.12, uRise + 500.0 - d);
  float x = (fract(vAt.x / 42.0) - 0.5) * 42.0, fine = fwidth(vAt.x), pool = exp(-(x * x + vAt.y * vAt.y) / 62.0) * 1.0;
  float line = 0.22 * exp(-vAt.y * vAt.y / (vWide * vWide * 0.16));
  float light = mix(pool, line, smoothstep(1.5, 6.0, fine)) * (0.8 + 0.7 * vBig) * (1.0 - 0.8 * uLoss * smoothstep(1.5, 6.0, fine)) * smoothstep(0.5, 1.0, uNight) * shown * (1.0 - smoothstep(uFar * 0.35, uFar * 0.9, vDepth)) * (1.0 - smoothstep(uBrink, uBrink * 0.5 + 0.5, max(abs(vPlace.x), abs(vPlace.y)) / uEdge));
  if (light < 0.004) discard;
  gl_FragColor = vec4(vec3(1.0, 0.68, 0.38) * light * 3.4, 1.0);
}`;

const NONE = new THREE.Vector3(-9, -9, -9);
export const streetUniforms = () => ({
  ...shared,
  uBase: { value: NONE.clone() }, uNow: { value: NONE.clone() },
  uFocus: { value: -1 }, uFocusOnly: { value: 0 },
  /** How strongly streets show their drive time in blue. */
  uCare: { value: 0 },
  uLoss: { value: 0 }, uLossFront: { value: 60000 }, uLossAt: { value: new THREE.Vector3() },
  /** Where a new emergency center opens, and how far its effect has spread. */
  uHeal: { value: new THREE.Vector3(0, 0, -1000) },
  uFade: { value: 1 }, uReach: { value: 20 }, uPixel: { value: 0.001 }, uMinPx: { value: 1.5 }, uFar: { value: 20000 }, uEdge: { value: 13000 }, uBrink: shared.uBrink,
  uNear: { value: new THREE.Color("#0a63d8") }, uAway: { value: new THREE.Color("#a9cbf0") }, uLess: { value: new THREE.Color("#ff5040") }, uMore: { value: new THREE.Color("#f51d12") }, uGold: { value: new THREE.Color("#ffc46b").multiplyScalar(1.25) },
});
export type StreetUniforms = ReturnType<typeof streetUniforms>;

/* Each record is 32 bytes: two points, four times for each end, three hospital numbers for each end, road type. */
const STEP = 32, HALF = STEP / 2;
/** Stands for the minutes where no road leads to a hospital. */
const NEVER = 65535;

export class Streets {
  meshes: THREE.Mesh[];
  private parts: { ids: number[]; clinic: THREE.InstancedBufferAttribute }[] = [];
  private grid = new Map<number, number[]>();
  private shorts: Int16Array;
  private ushorts: Uint16Array;
  private bytes: Uint8Array;
  private unit: number;
  private count: number;

  constructor({ meta, roads }: CityData, uniforms: StreetUniforms) {
    const count = Math.floor(roads.byteLength / STEP), { unit, half } = meta;
    const shorts = this.shorts = new Int16Array(roads), ushorts = this.ushorts = new Uint16Array(roads), bytes = this.bytes = new Uint8Array(roads);
    this.unit = unit;
    this.count = count;
    const quad = new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, -1, 0, 1, 1, 0, 0, 1, 0]), 3);
    const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms });
    /* Lamps multiply what is under them, so grass stays green and asphalt stays grey. */
    const lamps = new THREE.ShaderMaterial({ vertexShader: LAMP_VERTEX, fragmentShader: LAMP_FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor });
    for (let i = 0; i < count; i++) {
      const steps = Math.max(1, Math.ceil(Math.hypot(shorts[i * HALF + 2] - shorts[i * HALF], shorts[i * HALF + 3] - shorts[i * HALF + 1]) * unit / 200));
      let last = NaN;
      for (let k = 0; k <= steps; k++) {
        const key = this.key((shorts[i * HALF] + ((shorts[i * HALF + 2] - shorts[i * HALF]) * k) / steps) * unit, (shorts[i * HALF + 1] + ((shorts[i * HALF + 3] - shorts[i * HALF + 1]) * k) / steps) * unit);
        if (key === last) continue;
        last = key;
        const list = this.grid.get(key);
        if (list) list.push(i); else this.grid.set(key, [i]);
      }
    }
    this.meshes = squares(count, half, (i) => [((shorts[i * HALF] + shorts[i * HALF + 2]) / 2) * unit, ((shorts[i * HALF + 1] + shorts[i * HALF + 3]) / 2) * unit]).flatMap((ids, cell) => {
      if (!ids.length) return [];
      const n = ids.length, g = new THREE.InstancedBufferGeometry();
      const span = new Int16Array(n * 4), from = new Uint16Array(n * 4), to = new Uint16Array(n * 4), a = new Uint8Array(n * 3), b = new Uint8Array(n * 3), kind = new Uint8Array(n);
      ids.forEach((i, k) => {
        for (let q = 0; q < 4; q++) { span[k * 4 + q] = shorts[i * HALF + q]; from[k * 4 + q] = ushorts[i * HALF + 4 + q]; to[k * 4 + q] = ushorts[i * HALF + 8 + q]; }
        for (let q = 0; q < 3; q++) { a[k * 3 + q] = bytes[i * STEP + 24 + q]; b[k * 3 + q] = bytes[i * STEP + 27 + q]; }
        kind[k] = bytes[i * STEP + 30];
      });
      const clinic = new THREE.InstancedBufferAttribute(new Uint16Array(n * 2).fill(65535), 2);
      this.parts.push({ ids, clinic });
      g.setAttribute("position", quad);
      for (const [name, list, size] of [["aSpan", span, 4], ["aFrom", from, 4], ["aTo", to, 4], ["aNearA", a, 3], ["aNearB", b, 3], ["aKind", kind, 1]] as const) g.setAttribute(name, new THREE.InstancedBufferAttribute(list, size));
      g.setAttribute("aClinic", clinic);
      g.instanceCount = n;
      const mesh = new THREE.Mesh(g, material);
      mesh.renderOrder = 5;
      fence(mesh, cell, half);
      const lit = new THREE.Mesh(g, lamps);
      lit.renderOrder = 4;
      return [mesh, lit];
    });
  }

  private key(x: number, y: number) { return Math.floor(x / 200) * 4096 + Math.floor(y / 200); }

  /** Street times if an emergency center opened at clinic number `which`. */
  setClinic(times: ArrayBuffer, which: number) {
    const all = new Uint16Array(times), n = this.count;
    for (const { ids, clinic } of this.parts) {
      ids.forEach((i, k) => { clinic.array[k * 2] = all[(which * n + i) * 2]; clinic.array[k * 2 + 1] = all[(which * n + i) * 2 + 1]; });
      clinic.needsUpdate = true;
    }
  }

  /** The street with a drive time that is closest to a point, with its empty-road minutes to the closest open emergency room, and which hospital that is (-1 when more than two of its closest are shut). */
  nearest(x: number, y: number, closed: number[]): { x: number; y: number; minutes: number; hospital: number } | null {
    const { shorts, ushorts, bytes, unit } = this;
    let best = 160, found: { x: number; y: number; minutes: number; hospital: number } | null = null;
    const soonest = (at: number, ids: number): [minutes: number, hospital: number] => {
      for (let q = 0; q < 3; q++) if (!closed.includes(bytes[ids + q])) return [ushorts[at + q] / 100, bytes[ids + q]];
      return [ushorts[at + 3] / 100, -1];
    };
    for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) {
      for (const i of this.grid.get(this.key(x + gx * 200, y + gy * 200)) ?? []) {
        const ax = shorts[i * HALF] * unit, ay = shorts[i * HALF + 1] * unit, bx = shorts[i * HALF + 2] * unit, by = shorts[i * HALF + 3] * unit;
        const long = (bx - ax) ** 2 + (by - ay) ** 2, k = long ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0;
        const px = ax + (bx - ax) * k, py = ay + (by - ay) * k, d = Math.hypot(px - x, py - y);
        if (d >= best || ushorts[i * HALF + 4] === NEVER) continue;
        best = d;
        const a = soonest(i * HALF + 4, i * STEP + 24), b = soonest(i * HALF + 8, i * STEP + 27);
        found = { x: px, y: py, minutes: a[0] * (1 - k) + b[0] * k, hospital: (k < 0.5 ? a : b)[1] };
      }
    }
    return found;
  }
}
