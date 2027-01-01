/* The ground, the water and the trees. */

import * as THREE from "three";
import type { CityData } from "../shared/load.ts";
import { DETAIL, fence, patch, PHOTO, shared, squares, tone } from "./shared.ts";

/** Ground heights, for the shaders and for placing things. */
export function readLand(terrain: ArrayBuffer, reach: number) {
  const raw = new Int16Array(terrain), n = Math.sqrt(raw.length), half = new Uint16Array(raw.length);
  /* Textures start at the south edge, the file starts at the north edge. */
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) half[(n - 1 - j) * n + i] = THREE.DataUtils.toHalfFloat(raw[j * n + i] / 10);
  const texture = new THREE.DataTexture(half, n, n, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const heightAt = (x: number, north: number) => {
    const u = ((x + reach) / (2 * reach)) * n - 0.5, v = ((reach - north) / (2 * reach)) * n - 0.5;
    const i = Math.min(n - 2, Math.max(0, Math.floor(u))), j = Math.min(n - 2, Math.max(0, Math.floor(v)));
    const a = Math.min(1, Math.max(0, u - i)), b = Math.min(1, Math.max(0, v - j)), at = (p: number, q: number) => raw[q * n + p] / 10;
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  return { texture, heightAt };
}

export function makeGround({ meta, water }: CityData, anisotropy: number) {
  const g = new THREE.PlaneGeometry(meta.half * 2, meta.half * 2, 320, 320);
  g.rotateX(-Math.PI / 2);
  const map = new THREE.Texture(water);
  map.colorSpace = THREE.NoColorSpace;
  map.anisotropy = anisotropy;
  map.needsUpdate = true;
  const material = patch(new THREE.MeshStandardMaterial({ roughness: 0.95 }), {
    vertexHead: "varying vec2 vMap; varying float vSurge;",
    position: "vec3 transformed = position; transformed.y = land(position.xz); vMap = vec2(position.x, -position.z); vSurge = surge(vMap);",
    fragmentHead: `uniform sampler2D uWater; uniform float uHalf; varying vec2 vMap; varying float vSurge; float wet, relief; ${DETAIL}${PHOTO}`,
    /* The aerial photo, with grass and asphalt added where the camera is closer than the photo is sharp. */
    colour: /* glsl */ `
      wet = smoothstep(0.35, 0.65, texture2D(uWater, vMap / (2.0 * uHalf) + 0.5).r);
      float px = length(fwidth(vMap));
      vec3 air = calm(vMap, px);
      float green = smoothstep(0.0, 0.035, air.g - max(air.r, air.b));
      vec3 lawn = grain(GRASS, vMap / 2.6) * mix(vec3(1.0), grain(GRASS, vMap.yx / 9.7), 0.5), road = grain(ASPHALT, vMap / 3.7) * mix(vec3(1.0), grain(GRAVEL, vMap / 7.9), 0.35);
      vec3 close = mix(road, lawn, green);
      relief = bright(close) * 0.02 * (1.0 - wet) * (1.0 - smoothstep(0.03, 0.12, px));
      air *= mix(close, vec3(1.0), wet);
      air = mix(air, ${tone("#2f5566")}, wet * 0.55);
      relief += wet * (sin(vMap.x * 0.31 + uTime * 0.9) + sin(vMap.y * 0.27 - uTime * 0.8) + sin((vMap.x + vMap.y) * 0.53 + uTime * 1.3)) * 0.05 * (1.0 - smoothstep(1.0, 5.0, px));
      diffuseColor.rgb = air;`,
    rough: "roughnessFactor = mix(0.95, 0.12, wet);",
    glow: "totalEmissiveRadiance += vec3(1.0, 0.16, 0.08) * vSurge * vSurge * (0.12 + 0.55 * uNight);",
    bumpy: true,
    uniforms: { uWater: { value: map } },
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return { mesh, map };
}

/* One tree: a trunk with two forks, and branches of leaves facing every way around the crown. */
function treeShape(branches: number) {
  const p: number[] = [], n: number[] = [], t: number[] = [], leaf: number[] = [];
  const put = (v: THREE.Vector3, normal: THREE.Vector3, u: number, w: number, is: number) => { p.push(v.x, v.y, v.z); n.push(normal.x, normal.y, normal.z); t.push(u, w); leaf.push(is); };
  const limb = (from: THREE.Vector3, to: THREE.Vector3, thick: number, thin: number) => {
    const at = (end: THREE.Vector3, size: number, k: number) => { const a = (k / 5) * Math.PI * 2; return new THREE.Vector3(end.x + Math.cos(a) * size, end.y, end.z + Math.sin(a) * size); };
    for (let k = 0; k < 5; k++) {
      const a = at(from, thick, k), b = at(from, thick, k + 1), c = at(to, thin, k + 1), d = at(to, thin, k), out = a.clone().sub(from).normalize();
      for (const v of [a, d, c, a, c, b]) put(v, out, 0, 0, 0);
    }
  };
  limb(new THREE.Vector3(0, -1.7, 0), new THREE.Vector3(0.02, -0.5, 0), 0.085, 0.06);
  limb(new THREE.Vector3(0.02, -0.55, 0), new THREE.Vector3(0.34, 0.25, 0.12), 0.05, 0.02);
  limb(new THREE.Vector3(0.02, -0.55, 0), new THREE.Vector3(-0.28, 0.3, -0.16), 0.05, 0.02);
  let state = 11;
  const chance = () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < branches; i++) {
    const y = 1 - ((i + 0.5) / branches) * 1.72, ring = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, out = new THREE.Vector3(Math.cos(a) * ring, y, Math.sin(a) * ring);
    const middle = out.clone().multiplyScalar(0.36 + 0.3 * chance()), face = out.clone().add(new THREE.Vector3(chance() - 0.5, chance() - 0.2, chance() - 0.5).multiplyScalar(1.3)).normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(face).normalize(), up = face.clone().cross(side), size = 0.5 + 0.16 * chance(), tile = i % 4;
    side.applyAxisAngle(face, chance() * 6.28); up.crossVectors(face, side);
    for (const [u, w] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const v = middle.clone().addScaledVector(side, (u * 2 - 1) * size).addScaledVector(up, (w * 2 - 1) * size);
      /* Lit as one round crown. Each branch's own direction would only sparkle. */
      put(v, v.clone().multiplyScalar(0.8).add(out).add(new THREE.Vector3(0, 0.35, 0)).normalize(), ((tile % 2) + 0.01 + u * 0.98) / 2, (Math.floor(tile / 2) + 0.01 + w * 0.98) / 2, 1);
    }
  }
  return { position: new THREE.Float32BufferAttribute(p, 3), normal: new THREE.Float32BufferAttribute(n, 3), uv: new THREE.Float32BufferAttribute(t, 2), aLeaf: new THREE.Float32BufferAttribute(leaf, 1) };
}

const HEAD = "attribute vec2 aPos; attribute float aScale, aLeaf; attribute vec3 aTint; uniform float uTrees; varying float vUp, vAge, vLeaf; varying vec2 vCard; varying vec3 vTint;";
const NORMAL = "float q0 = hash(aPos) * 6.2831; vec3 objectNormal = vec3(normal.x * cos(q0) - normal.z * sin(q0), normal.y, normal.x * sin(q0) + normal.z * cos(q0));";
const POSITION = /* glsl */ `
vec2 at = aPos * uUnit;
float s = aScale * 0.05 * uTrees * grown(at) * (1.0 + 0.35 * touched(at)), q = hash(aPos) * 6.2831;
vec3 bent = vec3(position.x * cos(q) - position.z * sin(q), position.y, position.x * sin(q) + position.z * cos(q));
vec3 transformed = bent * vec3(s, s * (0.9 + 0.55 * hash(aPos * 2.1)), s) + vec3(at.x, land(vec2(at.x, -at.y)) + s * 1.35 + surge(at) * 12.0, -at.y);
float wind = max(position.y + 1.2, 0.0) * s * 0.02;
transformed.x += sin(uTime * 1.3 + at.x * 0.05 + position.z * 2.0) * wind; transformed.z += sin(uTime * 1.7 + at.y * 0.05 + position.x * 3.0) * wind * 0.7;
vUp = position.y; vAge = hash(aPos * 3.3); vLeaf = aLeaf; vCard = uv; vTint = aTint;
`;
const CUT = "if (vLeaf > 0.5 && texture2D(uLeaf, vCard).a < 0.42) discard;";
const SEEN = "uniform sampler2D uLeaf; varying float vUp, vAge, vLeaf; varying vec2 vCard; varying vec3 vTint;";

export function makeTrees({ meta, trees }: CityData, quality: number) {
  const step = 8, view = new DataView(trees), count = Math.floor(trees.byteLength / step), shape = treeShape(quality > 0.6 ? 30 : 16);
  const material = patch(new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }), {
    vertexHead: HEAD, normal: NORMAL, position: POSITION, uniforms: { uTrees: shared.uTrees }, fragmentHead: SEEN, cut: CUT, round: true,
    /* Each tree keeps the green it has in the aerial photo, a little lighter, because the photo looks into its shade. */
    colour: /* glsl */ `
      vec3 own = pow(max(vTint, vec3(0.0)), vec3(2.2)) * 2.3 + vec3(0.012, 0.018, 0.0);
      own = mix(own, ${tone("#6f8a3c")}, 0.35) * (0.8 + 0.4 * vAge);
      vec3 blade = texture2D(uLeaf, vCard).rgb / 0.30;
      diffuseColor.rgb = vLeaf > 0.5 ? own * mix(vec3(1.0), blade, 0.8) * mix(0.42, 1.12, smoothstep(-0.8, 0.75, vUp)) : ${tone("#5a4a3d")};`,
  });
  const shade = patch(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), { vertexHead: HEAD, position: POSITION, uniforms: { uTrees: shared.uTrees }, fragmentHead: SEEN, cut: CUT });
  return squares(count, meta.half, (i) => [view.getInt16(i * step, true) * meta.unit, view.getInt16(i * step + 2, true) * meta.unit]).flatMap((ids, cell) => {
    if (!ids.length) return [];
    const g = new THREE.InstancedBufferGeometry(), at = new Int16Array(ids.length * 2), s = new Uint8Array(ids.length), c = new Uint8Array(ids.length * 3);
    ids.forEach((i, k) => {
      at[k * 2] = view.getInt16(i * step, true); at[k * 2 + 1] = view.getInt16(i * step + 2, true);
      s[k] = view.getUint8(i * step + 4);
      for (let q = 0; q < 3; q++) c[k * 3 + q] = view.getUint8(i * step + 5 + q);
    });
    for (const [name, values] of Object.entries(shape)) g.setAttribute(name, values);
    g.setAttribute("aPos", new THREE.InstancedBufferAttribute(at, 2));
    g.setAttribute("aScale", new THREE.InstancedBufferAttribute(s, 1));
    g.setAttribute("aTint", new THREE.InstancedBufferAttribute(c, 3, true));
    g.instanceCount = Math.ceil(ids.length * Math.min(1, quality));
    const mesh = new THREE.Mesh(g, material);
    mesh.customDepthMaterial = shade;
    mesh.castShadow = mesh.receiveShadow = true;
    fence(mesh, cell, meta.half);
    return [mesh];
  });
}
