/* MetroSouth, modelled in Blender and standing on its real outline. Its lights go out one floor at a time. */

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { asset } from "../shared/motion.ts";
import type { CarShape } from "./parked.ts";
import { DETAIL, patch, tone } from "./shared.ts";

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const model = (name: string) => loader.loadAsync(asset(`models/${name}.glb`)).then((f) => { f.scene.updateMatrixWorld(true); return f.scene; });

/** 0 is open with every light on, 1 is dark. */
export const landmark = { uShut: { value: 0 } };

const FLAT = "varying vec2 vAt;", PLACE = "#include <begin_vertex>\n vAt = uv;";

function looks(): Record<string, THREE.Material> {
  /* The model carries its own tints; these add the material. Its flat maps are in metres. */
  const made = (colour: string, layer: string, metres: number, depth: number, options: THREE.MeshStandardMaterialParameters = {}, strength = 1, wear = 0.2) =>
    patch(new THREE.MeshStandardMaterial({ color: colour, vertexColors: true, roughness: 0.88, side: THREE.DoubleSide, ...options }), {
      vertexHead: FLAT, position: PLACE, fragmentHead: `${FLAT} float relief; ${DETAIL}`, bumpy: true,
      colour: `#include <color_fragment>\n vec3 g = mix(vec3(1.0), grain(${layer}, vAt / ${metres.toFixed(2)}), ${strength.toFixed(2)}); diffuseColor.rgb *= g * (1.0 + ${wear.toFixed(2)} * (bright(grain(PLASTER, vAt / 21.0)) + 1.3 * bright(grain(CONCRETE, vec2(vAt.x / 8.0, vAt.y / 47.0))) - 2.3)); relief = bright(g) * ${depth.toFixed(4)};`,
    });
  const plain = (colour: string, options: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: colour, vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, ...options });
  /* The hospital's own lights go out with it. The ambulance keeps its lights. */
  const lit = (colour: string, amount: string, on = "1.0 - smoothstep(0.05, 0.14, uShut)") => patch(new THREE.MeshStandardMaterial({ roughness: 0.4 }), {
    fragmentHead: "uniform float uShut;", uniforms: landmark,
    colour: `float on = ${on}; diffuseColor.rgb = ${tone(colour)} * mix(0.35, 1.0, on);`, glow: `totalEmissiveRadiance += ${tone(colour)} * on * (${amount});`,
  });
  const ward = patch(new THREE.MeshStandardMaterial({ roughness: 0.06, metalness: 0.1, envMapIntensity: 2.2 }), {
    vertexHead: "varying vec2 vRoom;", position: "#include <begin_vertex>\n vRoom = vec2(uv.x, 1.0 - uv.y);",
    fragmentHead: "varying vec2 vRoom; uniform float uShut; float gone, blind, up;", uniforms: landmark,
    /* Blinds hang to a different height in each window. Each floor goes dark from the top down, room by room. */
    colour: `float room = fract(vRoom.x * 7.31); up = clamp(fract(vRoom.y) / 0.98, 0.0, 1.0);
      gone = smoothstep(0.0, 0.05, uShut * 9.4 - (6.0 - floor(vRoom.y)) - vRoom.x * 1.6 - 0.2);
      blind = smoothstep(0.0, 0.012, up - 1.0 + 0.72 * room * step(0.5, fract(vRoom.x * 13.7)));
      diffuseColor.rgb = mix(mix(${tone("#141b20")}, ${tone("#6a8092")}, up * up * (0.2 + 0.8 * fract(vRoom.x * 23.1 + floor(vRoom.y) * 0.37))) * (1.0 - 0.45 * smoothstep(0.86, 0.94, up)), ${tone("#c9c5b8")} * (0.86 + 0.14 * step(0.5, fract(up * 26.0))), blind);`,
    rough: "roughnessFactor = mix(roughnessFactor, 0.7, blind);",
    glow: "totalEmissiveRadiance += mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.88, 0.68), room) * (1.0 - gone) * step(vRoom.x, 0.86) * (0.35 + 0.4 * room + 0.25 * up) * mix(1.0, 0.7, blind) * mix(0.16, 1.1, uNight);",
  });
  return {
    brick: made("#a98f7e", "BRICK", 2.5, 0.01, {}, 1, 0.3), stone: made("#f2ece0", "CONCRETE", 5, 0.004, {}, 0.6), gravel: made("#cfc8bc", "GRAVEL", 3.4, 0.01, { roughness: 1 }), trim: plain("#ffffff"), metal: made("#ffffff", "CONCRETE", 6, 0.001, { roughness: 0.45, metalness: 0.4 }, 0.4),
    dark: plain("#ffffff", { roughness: 0.8 }), ward, tire: plain("#1c1e20", { roughness: 0.95, vertexColors: false }), chrome: plain("#ffffff", { roughness: 0.25, metalness: 0.75 }), car_glass: plain("#ffffff", { roughness: 0.05, metalness: 0.4 }),
    paint: plain("#ffffff", { roughness: 0.3 }), decal: plain("#ffffff", { roughness: 0.4 }), sign_yellow: plain("#f0b72a", { vertexColors: false }),
    name: lit("#ffffff", "mix(0.15, 1.6, uNight)"), er_red: lit("#d8261a", "mix(0.25, 1.6, uNight)"), er_white: lit("#ffffff", "0.6"), canopy_light: lit("#fff1d0", "mix(0.5, 3.0, uNight)"),
    light_white: lit("#fff7e6", "0.8", "1.0"), light_red: lit("#ff3a20", "0.6", "1.0"), beacon: lit("#ff3a20", "1.6 + 1.6 * sin(uTime * 9.0)", "1.0"),
  };
}

export interface Landmark { group: THREE.Group; ambulance: THREE.Group; car: THREE.BufferGeometry; cars: CarShape[] }

export async function loadLandmark(heightAt: (x: number, y: number) => number): Promise<Landmark> {
  const [hospital, vehicles] = await Promise.all(["hospital", "vehicles"].map(model)), look = looks();
  const dress = (root: THREE.Object3D) => root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.material = look[(o.material as THREE.Material).name] ?? look.trim;
    o.castShadow = o.receiveShadow = true;
  });
  dress(hospital);
  const group = new THREE.Group(), ambulance = new THREE.Group(), body = vehicles.getObjectByName("ambulance");
  if (body) { dress(body); ambulance.add(body); }
  group.add(hospital, ambulance);
  /* The model's front wing runs along x. In town it faces west, with the angled end at the north. */
  group.position.set(3, heightAt(40, -60), 65);
  group.rotation.y = -Math.PI / 2;
  const joined = (name: string, colourOf: (material: string) => [number, number, number]) => mergeGeometries(pieces(vehicles.getObjectByName(name), colourOf));
  const made = { paint: [1, 0, 0], light_white: [0, 1, 0], light_red: [0, 0, 1] } as Record<string, [number, number, number]>;
  return {
    group, ambulance, car: joined("map_car", (m) => (m === "map_dark" ? [0.16, 0.16, 0.16] : [1, 1, 1])),
    cars: ["sedan", "suv", "hatch"].map((name) => joined(name, (m) => made[m] ?? [0, 0, 0])),
  };
}

/** The meshes under one named model as plain geometry, each with one colour. */
function pieces(root: THREE.Object3D | undefined, colourOf: (material: string) => [number, number, number]) {
  const parts: THREE.BufferGeometry[] = [];
  root?.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const from = o.geometry as THREE.BufferGeometry, g = new THREE.BufferGeometry(), at = from.getAttribute("position"), n = from.getAttribute("normal");
    const tint = colourOf((o.material as THREE.Material).name);
    /* The packed file stores small whole numbers, which overflow when they are scaled. So they become plain ones first. */
    g.setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getY(i), at.getZ(i)]).flat(), 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: n.count }, (_, i) => [n.getX(i), n.getY(i), n.getZ(i)]).flat(), 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: at.count }, () => tint).flat(), 3));
    g.setIndex(from.getIndex());
    g.applyMatrix4(o.matrixWorld);
    parts.push(g);
  });
  return parts;
}
