/* Every building, with its real footprint, height and roof. `facades.ts` draws the walls. */

import * as THREE from "three";
import type { CityData } from "../shared/load.ts";
import { COLOUR, GLOW, ROUGH, VARYINGS, WALLS } from "./facades.ts";
import { fence, patch, squares } from "./shared.ts";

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

const HEAD = /* glsl */ `
attribute vec2 aPos; attribute vec3 aSize; attribute float aAngle, aFlag, roof; attribute vec3 aKind; uniform float uHouse;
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
vKind = vec4(aKind, size.x * size.z); vMid = at;
vMap = vec2(transformed.x, -transformed.z); vHospital = step(1.5, aFlag);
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
      const p = new Int16Array(n * 2), s = new Uint16Array(n * 3), a = new Uint8Array(n), f = new Uint8Array(n), kinds = new Uint8Array(n * 3);
      ids.forEach((id, k) => {
        const at = list[id] * step;
        p[k * 2] = view.getInt16(at, true); p[k * 2 + 1] = view.getInt16(at + 2, true);
        /* The file has width, depth, height; the shader wants width, height, depth. */
        s[k * 3] = view.getUint16(at + 4, true); s[k * 3 + 1] = view.getUint16(at + 8, true); s[k * 3 + 2] = view.getUint16(at + 6, true);
        a[k] = view.getUint8(at + 10);
        for (let i = 0; i < 3; i++) kinds[k * 3 + i] = view.getUint8(at + 12 + i);
        f[k] = view.getUint8(at + 15);
      });
      for (const [name, values, size] of [["aPos", p, 2], ["aSize", s, 3], ["aAngle", a, 1], ["aFlag", f, 1], ["aKind", kinds, 3]] as const) g.setAttribute(name, new THREE.InstancedBufferAttribute(values, size));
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
  const p: number[] = [], f: number[] = [], s: number[] = [], w: number[] = [], r: number[] = [], normals: number[] = [], mid: number[] = [], kinds: number[] = [];
  let at = 0;
  while (at < q.length) {
    const loops = q[at], h = q[at + 1] / 10, look = [q[at + 2], q[at + 3], q[at + 4]], flag = q[at + 5];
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
    const ground = heightAt(middle.x, middle.y), area = Math.abs(THREE.ShapeUtils.area(rings[0])), seed = Math.abs(Math.sin(middle.x * 12.9 + middle.y * 78.2) * 43758.5) % 1;
    const push = (x: number, y: number, north: number, roof: number, normal: number[], along: number, wide: number) => {
      p.push(x, y, -north); normals.push(...normal); r.push(roof); f.push(flag * 2); s.push(seed); w.push(along, y - ground, h, wide); mid.push(middle.x, middle.y, ground); kinds.push(...look, area);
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
  for (const [name, list, size] of [["position", p, 3], ["normal", normals, 3], ["roof", r, 1], ["aFlag", f, 1], ["aSeed", s, 1], ["aWall", w, 4], ["aMid", mid, 3], ["aKind", kinds, 4]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  const vertexHead = `attribute float roof, aFlag, aSeed; attribute vec4 aWall, aKind; attribute vec3 aMid; ${VARYINGS}`;
  const position = /* glsl */ `
    vSurge = surge(aMid.xy);
    vec3 transformed = position;
    float above = position.y - aMid.z;
    if (above > 0.0) transformed.y = aMid.z + above * grown(aMid.xy) * (1.0 + 0.5 * touched(aMid.xy)) + vSurge * (9.0 + uWave.z * 0.012);
    vFace = aWall; vTop = vec4(0.0, 0.0, 99.0, 99.0); vLook = vec4(roof, 0.0, aSeed, 4.0); vKind = aKind; vMid = aMid.xy; vMap = vec2(position.x, -position.z); vHospital = step(1.5, aFlag);`;
  const mesh = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), { vertexHead, position, fragmentHead: WALLS, colour: COLOUR, rough: ROUGH, glow: GLOW, bumpy: true, uniforms: { ...uniforms, ...styleOf(meta.key) } }));
  mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial(), { vertexHead, position });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
