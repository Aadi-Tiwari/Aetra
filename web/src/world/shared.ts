/* What every surface of the 3D model shares: the time of day, the wave that runs out when a hospital closes, and the pointer. */

import * as THREE from "three";

export type Uniforms = Record<string, THREE.IUniform>;

export const shared = {
  uTime: { value: 0 },
  uLand: { value: null as THREE.Texture | null },
  uHalf: { value: 1 },
  uUnit: { value: 0.5 },
  /** Where the model starts to fade into the sky, as a share of the way to its edge. */
  uBrink: { value: 0.8 },
  /** 0 is a clear day, 1 is night. */
  uNight: { value: 0 },
  /** How far from the middle the buildings have come out of the ground, in metres. */
  uRise: { value: 60000 },
  /** A ring that lifts everything it passes: where it started, its radius, its strength. */
  uWave: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** Where the pointer touches the ground, and how strongly the city answers. */
  uPoint: { value: new THREE.Vector4(0, 0, 0, 100) },
  /** Trees shrink away when they would be too small to see. */
  uTrees: { value: 1 },
  /** Aerial photos, from the whole view to the blocks around the hospital, and how far each one reaches. */
  uWide: { value: null as THREE.Texture | null }, uCore: { value: null as THREE.Texture | null }, uNear: { value: null as THREE.Texture | null },
  uReaches: { value: new THREE.Vector3(1, 1, 1) },
  /** The sharpest photo lies around one hospital at a time: its middle, its half-width, and how much of it shows. */
  uSpot: { value: null as THREE.Texture | null },
  uSpotAt: { value: new THREE.Vector4(0, 0, 1, 0) },
  /** Close-up brick, boards, concrete, asphalt, grass, shingles, gravel, mixed brick, sheet metal, stone blocks and old plaster. */
  uDetail: { value: null as THREE.Texture | null },
  uLeaf: { value: null as THREE.Texture | null },
  /** 1 is a pale map for the printed page, where only the streets carry colour. */
  uPaper: { value: 0 },
};

export const LAND = /* glsl */ `
uniform sampler2D uLand; uniform float uHalf, uUnit, uBrink, uTime, uNight, uRise; uniform vec4 uWave, uPoint;
float land(vec2 p) { return texture2D(uLand, vec2(p.x, -p.y) / (2.0 * uHalf) + 0.5).r; }
float hash(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
/* Buildings overshoot a little and settle, closest to the middle first. In the haze past the map's edge they lie flat, or their soft shading would still show. */
float grown(vec2 at) {
  float d = length(at), t = clamp((uRise - d) / (420.0 + d * 0.35), 0.0, 1.0) - 1.0, edge = (max(abs(at.x), abs(at.y)) / uHalf - uBrink) / (1.0 - uBrink);
  return max(0.0, 1.0 + 2.1 * t * t * t + 1.1 * t * t) * (1.0 - smoothstep(0.35, 0.5, edge));
}
float surge(vec2 at) { float x = (length(at - uWave.xy) - uWave.z) / (70.0 + uWave.z * 0.07); return uWave.w * exp(-x * x); }
float touched(vec2 at) { vec2 q = (at - uPoint.xy) / uPoint.w; return uPoint.z * exp(-dot(q, q)); }
`;

/** The real ground seen from the air. `p` is metres east and north of the middle. Goes after DETAIL. */
export const PHOTO = /* glsl */ `
uniform sampler2D uWide, uCore, uNear, uSpot; uniform vec3 uReaches; uniform vec4 uSpotAt;
float inside(vec2 p, float reach, float soft) { vec2 q = reach - abs(p); return smoothstep(0.0, soft, min(q.x, q.y)); }
/* 1 where a photo is sharp enough to show what stands on a roof. */
float sharp(vec2 p) { return max(inside(p, min(uReaches.z, 700.0), 110.0) * step(uReaches.z, 701.0), inside(p - uSpotAt.xy, uSpotAt.z, 80.0) * uSpotAt.w); }
/* Softness above zero gives the general colour of a place without its small spots. */
vec3 photo(vec2 p, float soft) {
  vec3 c = texture2D(uWide, p / (2.0 * uReaches.x) + 0.5).rgb;
  c = mix(c, texture2D(uCore, p / (2.0 * uReaches.y) + 0.5, soft * 0.4).rgb, inside(p, uReaches.y, 600.0));
  c = mix(c, texture2D(uNear, p / (2.0 * uReaches.z) + 0.5, soft).rgb, inside(p, uReaches.z, 110.0));
  vec2 q = p - uSpotAt.xy;
  return mix(c, texture2D(uSpot, q / (2.0 * uSpotAt.z) + 0.5, soft * 1.15).rgb, inside(q, uSpotAt.z, 80.0) * uSpotAt.w);
}
/* How much bigger a pixel of the photo is than a pixel of the screen, which is px metres wide. 0 is sharp, 1 is a blur. */
float blurred(vec2 p, float px) {
  float wide = 2.0 * uReaches.x / float(textureSize(uWide, 0).x), core = 2.0 * uReaches.y / float(textureSize(uCore, 0).x);
  return (1.0 - smoothstep(0.2, 0.75, px / mix(wide, core, inside(p, uReaches.y, 600.0)))) * (1.0 - sharp(p));
}
/* The general colour of the ground around a place, out to reach metres. */
vec3 around(vec2 p, float reach) {
  vec3 wide = textureLod(uWide, p / (2.0 * uReaches.x) + 0.5, log2(reach * float(textureSize(uWide, 0).x) / (2.0 * uReaches.x))).rgb;
  return mix(wide, textureLod(uCore, p / (2.0 * uReaches.y) + 0.5, log2(reach * float(textureSize(uCore, 0).x) / (2.0 * uReaches.y))).rgb, inside(p, uReaches.y, 600.0));
}
/* The photo as it is where it is sharp. Where it is too coarse its light and dark spots would look like snow, so they are evened out, but grass stays green. */
vec3 calm(vec2 p, float px) {
  vec3 own = photo(p, 0.0); float k = blurred(p, px);
  if (k <= 0.0) return own;
  vec3 near = around(p, 50.0);
  own = mix(own, near, 0.45 * k);
  return own * mix(1.0, bright(near) / max(bright(own), 0.01), 0.85 * k);
}
/* Lamps and windows come on after sunset. */
float dark() { return smoothstep(0.45, 1.0, uNight); }`;
/** How much lighter or darker one spot of a surface is than the rest of it. */
export const DETAIL = /* glsl */ `
uniform sampler2DArray uDetail;
const float BRICK = 0.0, BOARDS = 1.0, CONCRETE = 2.0, ASPHALT = 3.0, GRASS = 4.0, SHINGLE = 5.0, GRAVEL = 6.0, MIXED = 7.0, METAL = 8.0, BLOCKS = 9.0, PLASTER = 10.0;
vec3 grain(float layer, vec2 at) { return texture(uDetail, vec3(at, layer)).rgb * 2.0; }
float bright(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }`;
/* Tilts the surface by how fast `relief`, a height in metres, changes across the screen. */
const BUMP = /* glsl */ `
#include <normal_fragment_maps>
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 tilted = abs(det) * normal - sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2);
  if (dot(tilted, tilted) > 1e-20) normal = normalize(tilted);
}`;

/** Adds code to a built-in material, so lights, shadows and fog keep working. Set `bumpy` when `colour` works out a `relief`, and `round` to light both sides alike. */
export interface Patch { vertexHead?: string; normal?: string; position?: string; fragmentHead?: string; cut?: string; colour?: string; rough?: string; glow?: string; bumpy?: boolean; round?: boolean; uniforms?: Uniforms }
export function patch<T extends THREE.Material>(material: T, { vertexHead = "", normal, position, fragmentHead = "", cut = "", colour, rough = "", glow = "", bumpy = false, round = false, uniforms = {} }: Patch): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, uniforms);
    shader.vertexShader = `${LAND}${vertexHead}\n${shader.vertexShader}`
      .replace("#include <beginnormal_vertex>", normal ?? "#include <beginnormal_vertex>")
      .replace("#include <begin_vertex>", position ?? "#include <begin_vertex>")
      /* The model fades into the sky before its square edge can show. */
      .replace("#include <fog_vertex>", "vFogDepth = -mvPosition.z + 60000.0 * pow(smoothstep(uBrink, 1.0, max(abs(transformed.x), abs(transformed.z)) / uHalf), 2.0);");
    shader.fragmentShader = `uniform float uNight, uTime, uPaper;\n${fragmentHead}\n${shader.fragmentShader}`
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${cut}`)
      .replace("#include <color_fragment>", `${colour ?? "#include <color_fragment>"}\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.52 + 0.44 * sqrt(max(0.0, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))))), uPaper * 0.88);`)
      .replace("#include <normal_fragment_begin>", round ? "float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;" : "#include <normal_fragment_begin>")
      .replace("#include <normal_fragment_maps>", bumpy ? BUMP : "#include <normal_fragment_maps>")
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${rough}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${glow}`)
      /* One pixel that isn't a number would spread through the glow into a black square. */
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\nif (!(dot(gl_FragColor.rgb, vec3(1.0)) < 60000.0)) gl_FragColor.rgb = diffuseColor.rgb * 0.1;");
  };
  material.customProgramCacheKey = () => vertexHead + normal + position + fragmentHead + cut + colour + rough + glow + bumpy + round;
  return material;
}

const CELLS = 20;

/** Splits records into map squares, so squares off the screen cost nothing. */
export function squares(count: number, half: number, placeOf: (i: number) => [number, number]) {
  const lists: number[][] = Array.from({ length: CELLS * CELLS }, () => []);
  const cell = (v: number) => Math.min(CELLS - 1, Math.max(0, Math.floor(((v + half) / (2 * half)) * CELLS)));
  for (let i = 0; i < count; i++) {
    const [x, y] = placeOf(i);
    lists[cell(y) * CELLS + cell(x)].push(i);
  }
  return lists;
}

/** Tells the renderer how big a square is, so it can skip it. */
export function fence(mesh: THREE.Mesh, cell: number, half: number) {
  const step = (half * 2) / CELLS;
  const x = -half + ((cell % CELLS) + 0.5) * step, y = -half + (Math.floor(cell / CELLS) + 0.5) * step;
  mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, 60, -y), step * 0.78 + 300);
}

/** A hex colour as shader code. */
export const tone = (hex: string) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
export const night = (day: string, dark: string) => `mix(${tone(day)}, ${tone(dark)}, uNight)`;
