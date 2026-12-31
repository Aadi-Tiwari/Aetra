/* Every building, with its real footprint, height and roof. After dark some windows light up. */

import * as THREE from "three";
import type { CityData } from "../shared/load.ts";
import { DETAIL, fence, patch, PHOTO, squares, tone } from "./shared.ts";

interface Shape { p: number[]; n: number[]; roof: number[] }

function boxShape(): Shape {
  const p: number[] = [], n: number[] = [], roof: number[] = [], h = 0.5;
  const face = (a: number[], b: number[], c: number[], d: number[], normal: number[], top: number) => {
    p.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) { n.push(...normal); roof.push(top); }
  };
  face([-h, 0, h], [h, 0, h], [h, 1, h], [-h, 1, h], [0, 0, 1], 0);
  face([h, 0, -h], [-h, 0, -h], [-h, 1, -h], [h, 1, -h], [0, 0, -1], 0);
  face([h, 0, h], [h, 0, -h], [h, 1, -h], [h, 1, h], [1, 0, 0], 0);
  face([-h, 0, -h], [-h, 0, h], [-h, 1, h], [-h, 1, -h], [-1, 0, 0], 0);
  face([-h, 1, h], [h, 1, h], [h, 1, -h], [-h, 1, -h], [0, 1, 0], 1);
  return { p, n, roof };
}

/* A house: walls to two thirds of the height, then a pitched roof with small eaves. */
function houseShape(): Shape {
  const { p, n, roof } = boxShape(), e = 0.66, h = 0.5, o = 0.55, s = 1 - e;
  p.length = n.length = 24 * 3;
  roof.length = 24;
  for (let i = 1; i < p.length; i += 3) p[i] *= e;
  const tri = (points: number[][], normal: number[], top: number) => {
    for (const q of points) { p.push(...q); n.push(...normal); roof.push(top); }
  };
  tri([[-o, e, o], [o, e, o], [o, 1, 0], [-o, e, o], [o, 1, 0], [-o, 1, 0]], [0, o, s], 1);
  tri([[o, e, -o], [-o, e, -o], [-o, 1, 0], [o, e, -o], [-o, 1, 0], [o, 1, 0]], [0, o, -s], 1);
  tri([[h, e, h], [h, e, -h], [h, 1, 0]], [1, 0, 0], 0);
  tri([[-h, e, -h], [-h, e, h], [-h, 1, 0]], [-1, 0, 0], 0);
  return { p, n, roof };
}

const VARYINGS = /* glsl */ `
varying vec4 vFace, vTop; flat varying vec4 vLook; varying vec2 vMap; varying float vHospital, vSurge;
`;
const HEAD = /* glsl */ `
attribute vec2 aPos; attribute vec3 aSize; attribute float aAngle, aFlag, roof; uniform float uHouse;
${VARYINGS}
mat3 turn() { float a = aAngle / 255.0 * 3.14159265, c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
`;
const NORMAL = "vec3 objectNormal = turn() * normalize(normal / (aSize * 0.1));";
const POSITION = /* glsl */ `
vec3 size = aSize * 0.1;
vec2 at = aPos * uUnit;
vSurge = surge(at);
float up = size.y * grown(at) * (1.0 + 0.9 * touched(at)) + vSurge * (9.0 + uWave.z * 0.012);
vec3 local = vec3(position.x * size.x, position.y < 0.01 ? -5.0 : position.y * up, position.z * size.z);
vec3 transformed = turn() * local + vec3(at.x, land(vec2(at.x, -at.y)), -at.y);
bool end = abs(normal.x) > 0.5;
float side = end ? (normal.x > 0.0 ? 2.0 : 3.0) : (normal.z > 0.0 ? 0.0 : 1.0);
/* On a wall: metres from its middle, metres up, building height, wall width. On a roof: metres along and across. */
vFace = vec4(end ? local.z : local.x, local.y, size.y, roof > 0.5 ? local.z : end ? size.z : size.x);
vTop = vec4(local.xz, size.xz * 0.5);
vLook = vec4(roof, uHouse, hash(aPos * 1.37), side);
vMap = vec2(transformed.x, -transformed.z); vHospital = step(1.5, aFlag);
`;

const four = (a: string, b: string, c: string, d: string, k: string) => `oneOf(${[a, b, c, d].map(tone).join(", ")}, ${k})`;
export const WALLS = /* glsl */ `
${VARYINGS}${PHOTO}${DETAIL}
uniform float uHospitals; uniform vec2 uStyle;
float glass, lit, cluster, relief, indoors;
float pick(float n) { return fract(sin(n * 91.345 + vLook.z * 437.58) * 43758.5453); }
vec3 oneOf(vec3 a, vec3 b, vec3 c, vec3 d, float k) { return k < 0.25 ? a : k < 0.5 ? b : k < 0.75 ? c : d; }
`;
/* Real roofs from the air. Walls are drawn in, because no open data shows them: brick, boards or stone, with framed windows.
   Before windows get too small to draw, they hand over to a plain wall by day and to patches of light after dark. */
export const COLOUR = /* glsl */ `
{
  bool roof = vLook.x > 0.5, house = vLook.y > 0.5;
  float along = vFace.x, high = vFace.y, tall = vFace.z, wide = max(vFace.w, 1.0), px = max(fwidth(along) + fwidth(high), 1e-4);
  float eave = house ? tall * 0.66 : tall, soft = px * 0.6, near = 1.0 - smoothstep(0.25, 0.8, px);

  /* Walls */
  float kind = pick(1.0), layer = kind < uStyle.x ? BRICK : kind < uStyle.x + uStyle.y && tall < 13.0 ? BOARDS : CONCRETE;
  vec3 brick = ${four("#8d4a36", "#a5674a", "#b98d63", "#70443a", "pick(2.0)")};
  vec3 boards = ${four("#ece8dc", "#c4ccc9", "#d9c9a2", "#8fa3ad", "pick(2.0)")};
  vec3 stone = ${four("#d8cdb8", "#c3b49d", "#e4dfd2", "#a9a49b", "pick(2.0)")};
  vec3 wall = (layer == BRICK ? brick : layer == BOARDS ? boards : stone) * (0.86 + 0.26 * pick(3.0));
  vec3 g = grain(layer, vec2(along + pick(4.0) * 9.0, high) / (layer == BRICK ? 2.5 : layer == BOARDS ? 2.2 : 5.0));
  wall *= g;
  relief = bright(g) * (layer == BOARDS ? 0.02 : 0.008);
  wall *= 0.86 + 0.14 * bright(grain(CONCRETE, vec2(along + kind * 40.0, high) / 13.0));

  float base = house ? 0.75 : 0.5, floors = max(1.0, floor((eave - base + 0.5) / (house ? 2.9 : 3.5))), storey = (eave - base) / floors;
  float bays = max(1.0, floor(wide / (house ? 3.0 : 3.5))), bay = wide / bays;
  float u = (along / wide + 0.5) * bays, v = (high - base) / storey, row = floor(v);
  vec2 q = vec2((fract(u) - 0.5) * bay, fract(v) * storey);
  float seed = pick(floor(u) * 7.0 + row * 31.0 + vLook.w * 113.0), seed2 = fract(seed * 57.31);
  bool shop = !house && row < 0.5 && tall < 15.0 && wide > 7.0 && pick(5.0) < 0.6, tower = tall > 34.0 && pick(5.0) < 0.55;
  vec2 open = shop ? vec2(bay * 0.43, storey * 0.36) : tower ? vec2(bay * 0.46, storey * 0.36) : house ? vec2(0.5, min(0.72, storey * 0.27)) : vec2(min(0.7 + 0.6 * pick(6.0), bay * 0.36), min(0.9, storey * 0.29));
  float mid = shop ? storey * 0.42 : storey * 0.56, real = step(0.0, v) * step(v, floors) * step(1.6, storey);
  bool door = house && row < 0.5 && vLook.w == (pick(7.0) < 0.5 ? 2.0 : 3.0) && floor(u) == floor(pick(8.0) * bays);
  if (door) { open = vec2(0.48, min(1.05, storey * 0.42)); mid = open.y; }
  else if (!shop && !tower) real *= step(house ? 0.24 : 0.06, seed);
  vec2 out2 = abs(vec2(q.x, q.y - mid)) - open;
  float edge = max(out2.x, out2.y);
  float hole = real * (1.0 - smoothstep(-soft, soft, edge)) * near, trim = real * (1.0 - smoothstep(-soft, soft, edge - 0.12)) * near;
  float bar = min(open.x > 0.68 ? abs(shop || tower ? abs(q.x) - open.x * 0.34 : q.x) : 9.0, shop ? 9.0 : abs(q.y - mid)) - 0.03;
  float pane = hole * (door ? 0.0 : smoothstep(-soft, soft, bar));
  float up = clamp((q.y - mid) / open.y * 0.5 + 0.5, 0.0, 1.0), blind = shop || tower ? 0.0 : step(0.4, seed2) * step(1.0 - seed2 * 0.62, up);

  float footing = bright(grain(CONCRETE, vec2(along, high) / 3.0));
  if (house) wall = mix(wall, ${tone("#8f8b82")} * footing, 1.0 - smoothstep(-soft, soft, high - 0.62));
  else if (!tower) {
    float cap = smoothstep(-soft, soft, high - (eave - 0.5)), line = smoothstep(0.0, 0.05 + px, abs(high - (eave - 0.56)));
    wall = mix(wall, ${tone("#cfc6b4")} * (0.9 + 0.2 * pick(9.0)), cap * 0.8) * mix(1.0, line, 0.4 * near);
  }
  wall *= mix(0.7, 1.0, smoothstep(0.0, 1.5, high)) * (house ? 1.0 - 0.32 * smoothstep(eave - 0.7, eave, high) * step(high, eave) : 1.0);
  relief *= 1.0 - smoothstep(0.02, 0.07, px);
  /* From far away the windows only make a wall a little darker. */
  wall *= mix(tower ? 0.55 : 0.84, 1.0, near);
  float sill = real * near * (1.0 - smoothstep(-soft, soft, max(abs(q.x) - open.x - 0.18, abs(q.y - (mid - open.y - 0.13)) - 0.07))) * (door || shop ? 0.0 : 1.0);
  vec3 frame = layer == BRICK ? ${tone("#d9d3c6")} : boards == wall ? ${tone("#f1eee6")} : ${tone("#e9e5da")};
  if (tower || shop) frame = ${tone("#3d444b")};
  wall = mix(wall, frame, max(trim, sill) * 0.92);
  wall *= 1.0 - 0.4 * real * near * step(edge, 0.3) * step(q.y, mid - open.y - 0.2) * step(mid - open.y - 0.42, q.y) * (door || shop ? 0.0 : 1.0);
  if (shop) wall = mix(wall, ${four("#7a2f2a", "#2d4a40", "#30405c", "#b99a5b", "pick(10.0)")}, near * step(storey * 0.80, q.y) * step(q.y, storey * 0.98));
  if (door) wall = mix(wall, ${four("#5b2c22", "#2f4a55", "#e6e2d8", "#3c4a35", "pick(11.0)")} * (0.8 + 0.2 * step(0.06, abs(abs(q.x) - 0.24))), hole);
  vec3 dark = mix(${tone("#141b21")}, ${tone("#46586a")}, up * up * (0.4 + 0.6 * seed2)) * smoothstep(1.0, 0.86, up);
  dark = mix(dark, ${tone("#cdc6b5")} * (0.7 + 0.12 * step(0.5, fract(up * 22.0))), blind * 0.85);
  wall = mix(wall, dark, pane);
  glass = pane * (1.0 - blind * 0.8);
  relief -= hole * 0.03 * (1.0 - smoothstep(0.05, 0.15, px));
  lit = pane * step(shop ? 0.45 : 0.64, seed); indoors = 0.55 + 0.45 * up;
  cluster = smoothstep(0.35, 1.0, px / 2.6) * (1.0 - smoothstep(4.0, 11.0, px / 2.6 * 2.0)) * step(1.2, high);

  /* Roofs */
  vec3 s = grain(house ? SHINGLE : GRAVEL, house ? vec2(along, vFace.w * 1.25) / 3.2 : vMap / 3.4);
  /* Close up, a roof takes only its general colour from the air. The gravel or shingles do the rest. */
  vec3 air = photo(vMap, 5.0 * (1.0 - smoothstep(0.12, 0.7, px)));
  if (roof) {
    vec3 shingles = ${four("#6d625a", "#4c4a4a", "#7d6552", "#5a6166", "pick(12.0)")};
    /* A tree over the house hides its roof from the air. Those get plain shingles. */
    if (house) air = mix(air, shingles, smoothstep(0.0, 0.03, air.g - max(air.r, air.b)));
    air *= mix(vec3(1.0), s, 0.75);
    relief = bright(s) * 0.012 * (1.0 - smoothstep(0.02, 0.07, px));
    if (!house) {
      float rim = min(vTop.z - abs(vTop.x), vTop.w - abs(vTop.y)), blur = fwidth(vTop.x) + fwidth(vTop.y);
      air *= mix(0.72, 1.0, smoothstep(0.35, 1.3 + blur, rim));
      air = mix(${tone("#cbc5b8")}, air, smoothstep(0.3 - blur * 0.5, 0.36 + blur * 0.5, rim));
    }
    glass = lit = cluster = 0.0;
  }
  diffuseColor.rgb = mix(roof ? air : wall, ${tone("#2350ff")}, vHospital * uHospitals * 0.8);
}
`;
export const ROUGH = "roughnessFactor = mix(roughnessFactor, 0.08, glass);";
export const GLOW = /* glsl */ `
totalEmissiveRadiance += mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.78, 0.5), pick(13.0)) * lit * indoors * uNight * 1.35;
float patchOn = step(0.8, fract(sin(floor(vFace.x / 8.7) * 41.3 + floor(vFace.y / 6.2) * 17.7 + vLook.z * 173.0) * 24634.6345));
totalEmissiveRadiance += vec3(1.0, 0.62, 0.27) * cluster * patchOn * uNight * 0.55;
totalEmissiveRadiance += vec3(1.0, 0.16, 0.08) * vSurge * vSurge * (0.10 + 0.5 * uNight);
`;
/** How many homes have brick walls, then boards. The rest are stucco or stone. */
const STYLE: Record<string, [number, number]> = { chicago: [0.64, 0.26], nyc: [0.74, 0.08], houston: [0.42, 0.32], sf: [0.05, 0.4], fresno: [0.06, 0.14] };
export const styleOf = (key: string) => ({ uStyle: { value: new THREE.Vector2(...(STYLE[key] ?? [0.4, 0.3])) } });

export function makeBuildings({ meta, boxes }: CityData, quality: number, uniforms: Record<string, THREE.IUniform>, skip: (x: number, y: number, flag: number) => boolean) {
  const step = 16, view = new DataView(boxes), total = boxes.byteLength / step;
  const rows: Record<"house" | "block", number[]> = { house: [], block: [] };
  for (let i = 0; i < total; i++) {
    if (skip(view.getInt16(i * step, true) * meta.unit, view.getInt16(i * step + 2, true) * meta.unit, view.getUint8(i * step + 15))) continue;
    rows[view.getUint8(i * step + 11) ? "house" : "block"].push(i);
  }
  const out: THREE.Mesh[] = [];
  for (const [kind, shape] of [["house", houseShape()], ["block", boxShape()]] as const) {
    const base = [["position", shape.p, 3], ["normal", shape.n, 3], ["roof", shape.roof, 1]] as const, list = rows[kind], own = { ...uniforms, ...styleOf(meta.key), uHouse: { value: kind === "house" ? 1 : 0 } };
    const material = patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), { vertexHead: HEAD, normal: NORMAL, position: POSITION, fragmentHead: WALLS, colour: COLOUR, rough: ROUGH, glow: GLOW, bumpy: true, uniforms: own });
    const shade = patch(new THREE.MeshDepthMaterial(), { vertexHead: HEAD, position: POSITION, uniforms: own });
    const attributes = base.map(([name, values, size]) => [name, new THREE.Float32BufferAttribute(values, size)] as const);
    squares(list.length, meta.half, (n) => [view.getInt16(list[n] * step, true) * meta.unit, view.getInt16(list[n] * step + 2, true) * meta.unit]).forEach((ids, cell) => {
      if (!ids.length) return;
      const g = new THREE.InstancedBufferGeometry(), n = ids.length;
      for (const [name, a] of attributes) g.setAttribute(name, a);
      const p = new Int16Array(n * 2), s = new Uint16Array(n * 3), a = new Uint8Array(n), f = new Uint8Array(n);
      ids.forEach((id, k) => {
        const at = list[id] * step;
        p[k * 2] = view.getInt16(at, true); p[k * 2 + 1] = view.getInt16(at + 2, true);
        /* The file has width, depth, height; the shader wants width, height, depth. */
        s[k * 3] = view.getUint16(at + 4, true); s[k * 3 + 1] = view.getUint16(at + 8, true); s[k * 3 + 2] = view.getUint16(at + 6, true);
        a[k] = view.getUint8(at + 10);
        f[k] = view.getUint8(at + 15);
      });
      for (const [name, values, size] of [["aPos", p, 2], ["aSize", s, 3], ["aAngle", a, 1], ["aFlag", f, 1]] as const) g.setAttribute(name, new THREE.InstancedBufferAttribute(values, size));
      g.instanceCount = Math.ceil(n * Math.min(1, quality));
      const mesh = new THREE.Mesh(g, material);
      mesh.customDepthMaterial = shade;
      mesh.castShadow = mesh.receiveShadow = true;
      fence(mesh, cell, meta.half);
      out.push(mesh);
    });
  }
  return out;
}

/** The larger buildings, which keep their exact outlines. */
export function makeOutlines({ meta, outlines }: CityData, heightAt: (x: number, y: number) => number, uniforms: Record<string, THREE.IUniform>, skip: (x: number, y: number, flag: number) => boolean) {
  const q = new Int16Array(outlines);
  const p: number[] = [], f: number[] = [], s: number[] = [], w: number[] = [], r: number[] = [], normals: number[] = [], mid: number[] = [];
  let at = 0;
  while (at < q.length) {
    const loops = q[at], h = q[at + 1] / 10, flag = q[at + 5];
    const sizes = Array.from(q.subarray(at + 6, at + 6 + loops));
    at += 6 + loops;
    const rings = sizes.map((n) => {
      const ring = Array.from({ length: n }, (_, i) => new THREE.Vector2(q[at + i * 2] * meta.unit, q[at + i * 2 + 1] * meta.unit));
      at += n * 2;
      return ring;
    });
    const middle = rings[0].reduce((m, v) => m.add(v), new THREE.Vector2()).divideScalar(rings[0].length);
    if (skip(middle.x, middle.y, flag)) continue;
    if (THREE.ShapeUtils.isClockWise(rings[0])) rings[0].reverse();
    rings.slice(1).forEach((ring) => { if (!THREE.ShapeUtils.isClockWise(ring)) ring.reverse(); });
    const ground = heightAt(middle.x, middle.y), seed = Math.abs(Math.sin(middle.x * 12.9 + middle.y * 78.2) * 43758.5) % 1;
    const push = (x: number, y: number, north: number, roof: number, normal: number[], along: number, wide: number) => {
      p.push(x, y, -north); normals.push(...normal); r.push(roof); f.push(flag * 2); s.push(seed); w.push(along, y - ground, h, wide); mid.push(middle.x, middle.y, ground);
    };
    const flat = rings.flat();
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))) for (const v of [i, j, k]) push(flat[v].x, ground + h, flat[v].y, 1, [0, 1, 0], 0, 0);
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], d = a.distanceTo(b);
        if (d < 0.01) continue;
        const n = [(b.y - a.y) / d, 0, (b.x - a.x) / d], low = ground - 5, high = ground + h;
        for (const [v, y] of [[a, low], [b, low], [b, high], [a, low], [b, high], [a, high]] as const) push(v.x, y, v.y, 0, n, v === a ? -d / 2 : d / 2, d);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [["position", p, 3], ["normal", normals, 3], ["roof", r, 1], ["aFlag", f, 1], ["aSeed", s, 1], ["aWall", w, 4], ["aMid", mid, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  const vertexHead = `attribute float roof, aFlag, aSeed; attribute vec4 aWall; attribute vec3 aMid; ${VARYINGS}`;
  const position = /* glsl */ `
    vSurge = surge(aMid.xy);
    vec3 transformed = position;
    float above = position.y - aMid.z;
    if (above > 0.0) transformed.y = aMid.z + above * grown(aMid.xy) * (1.0 + 0.5 * touched(aMid.xy)) + vSurge * (9.0 + uWave.z * 0.012);
    vFace = aWall; vTop = vec4(0.0, 0.0, 99.0, 99.0); vLook = vec4(roof, 0.0, aSeed, 0.0); vMap = vec2(position.x, -position.z); vHospital = step(1.5, aFlag);`;
  const mesh = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), { vertexHead, position, fragmentHead: WALLS, colour: COLOUR, rough: ROUGH, glow: GLOW, bumpy: true, uniforms: { ...uniforms, ...styleOf(meta.key) } }));
  mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial(), { vertexHead, position });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
