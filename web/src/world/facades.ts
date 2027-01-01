/* What a wall and a roof look like. Records give the material, the use and the year where a county publishes them.
   Windows, doors and signs are drawn in, because no open data shows them. Roofs take their colour from the air. */

import { DETAIL, PHOTO, tone } from "./shared.ts";

export const VARYINGS = /* glsl */ `
varying vec4 vFace, vTop; flat varying vec4 vLook, vKind; flat varying vec2 vMid; varying vec2 vMap; varying float vHospital, vSurge;
`;
const list = (name: string, colours: string[]) => `const vec3 ${name}[${colours.length}] = vec3[${colours.length}](${colours.map(tone).join(", ")});\n`;
const from = (name: string, k: string) => `${name}[int(${k} * float(${name}.length()))]`;

const COLOURS = [
  list("BRICKS", ["#85594b", "#6f5148", "#a38c74", "#a98f77", "#5e4c47", "#906d5d", "#b3a184", "#8a6452"]),
  list("PAINTS", ["#e6e3da", "#d3d2cb", "#b4bebf", "#8d9ba0", "#d5ccb0", "#a5ad99", "#c4b49b", "#767f85", "#dfd9c7", "#7f6a59"]),
  list("PLASTERS", ["#dcd3c0", "#cfbfa2", "#e4e0d5", "#c0ab8d", "#c9cac2", "#cdb097", "#b4bab0", "#ded2b2"]),
  list("STONES", ["#c2bcb0", "#aca69b", "#d0cbc0", "#96928a", "#b7ab96", "#a1a3a1"]),
  list("METALS", ["#cdd0ce", "#a7b0b3", "#beb6a2", "#7c8d99", "#85937f", "#aca79e"]),
  list("SHINGLES", ["#655c56", "#494748", "#75624f", "#565c60", "#83796c", "#5c4a42"]),
  list("SIGNS", ["#7a2f2a", "#2d4a40", "#2f3f5a", "#b39552", "#d8d2c4", "#2b2c2e", "#8c4a24", "#3f6672"]),
  list("DOORS", ["#5b2c22", "#2f4a55", "#e0dcd2", "#3c4a35", "#4a3a30"]),
].join("");

export const WALLS = /* glsl */ `
${VARYINGS}${DETAIL}${PHOTO}${COLOURS}
uniform float uHospitals; uniform vec2 uStyle;
const float BOARDED = 1.0, HALF_BRICK = 2.0, BRICKED = 3.0, PLASTERED = 4.0, CAST = 5.0, SHEET = 6.0;
const float HOME = 1.0, FLATS = 2.0, SHOP = 3.0, OFFICE = 4.0, FACTORY = 5.0, PUBLIC = 6.0, GARAGE = 7.0, MIXED_USE = 8.0, BRIDGE = 9.0;
float glass, lit, cluster, relief, indoors, crown; vec3 lamp;
float pick(float n) { return fract(sin(n * 91.345 + vLook.z * 437.58) * 43758.5453); }
/* How much of a pixel a strip covers: the distance from its middle, its half width and the size of the pixel, all in metres.
   This is exact, so windows thinner than a pixel still darken a wall by the right amount from any distance. */
float strip(float x, float h, float px) { return clamp((min(x + 0.5 * px, h) - max(x - 0.5 * px, -h)) / px, 0.0, 1.0); }
/* The same for a strip that comes back every few metres. */
float strips(float x, float h, float gap, float px) { return mix(strip(mod(x + 0.5 * gap, gap) - 0.5 * gap, h, px), 2.0 * h / gap, smoothstep(0.4, 1.0, px / gap)); }
`;

export const COLOUR = /* glsl */ `
{
  bool roof = vLook.x > 0.5, house = vLook.y > 0.5;
  float along = vFace.x, high = vFace.y, tall = vFace.z, wide = max(vFace.w, 1.0), side = vLook.w, area = vKind.w;
  vec2 px = max(vec2(fwidth(along), fwidth(high)), vec2(1e-4));
  float eave = house ? tall * 0.66 : tall, big = max(px.x, px.y), onMap = length(fwidth(vMap));

  /* What the building is. Where no record says, its size decides. */
  float made = vKind.x, use = vKind.y, born = vKind.z > 0.5 ? vKind.z + 1799.0 : mix(1905.0, 1990.0, pick(14.0));
  if (use < 0.5) use = house ? HOME : tall > 38.0 ? (pick(15.0) < 0.5 ? OFFICE : FLATS) : area > 1800.0 && tall < 13.0 ? (pick(15.0) < 0.6 ? FACTORY : PUBLIC)
    : area > 900.0 ? (pick(15.0) < 0.45 ? OFFICE : pick(15.0) < 0.75 ? PUBLIC : FLATS) : pick(15.0) < 0.45 ? FLATS : pick(15.0) < 0.75 ? MIXED_USE : SHOP;
  if (use == HOME && !house && area > 700.0) use = FLATS;
  if (vHospital > 0.5) { use = tall > 30.0 ? OFFICE : PUBLIC; if (made == BOARDED || made == HALF_BRICK) made = BRICKED; }
  if (made < 0.5) made = pick(1.0) < uStyle.x ? BRICKED : pick(1.0) < uStyle.x + uStyle.y && tall < 13.0 ? BOARDED : house || use == HOME ? PLASTERED : CAST;
  if (use == FACTORY && pick(16.0) < 0.4) made = SHEET;
  if (use == BRIDGE) born = 1900.0;
  bool homely = use == HOME || use == FLATS || use == MIXED_USE, old = born < 1946.0, garage = use == GARAGE, tower = tall > 45.0 && use == OFFICE && pick(5.0) < 0.7;

  /* Its windows: how far apart, how large, how high they sit. */
  float base = garage || use == SHOP ? 0.0 : house ? 0.75 : 0.5;
  float lift = homely ? 3.0 : use == PUBLIC ? 3.9 : use == FACTORY ? 5.5 : 3.7, span = tower ? 1.6 : use == OFFICE ? 3.2 : use == PUBLIC ? 4.2 : use == FACTORY ? 6.2 : house ? 3.0 : 3.4;
  float floors = max(1.0, floor((eave - base + 0.5) / lift)), storey = max((eave - base) / floors, 0.5), bays = max(1.0, floor(wide / span)), bay = wide / bays;
  float u = (along / wide + 0.5) * bays, v = (high - base) / storey, col = floor(u), row = floor(v), seed = pick(col * 7.0 + row * 31.0 + side * 113.0), seed2 = fract(seed * 57.31);
  float ribbon = step(0.45, pick(6.0));
  vec2 open = tower ? vec2(bay * 0.5 - 0.05, storey * 0.5 - 0.06) : use == OFFICE ? vec2(mix(bay * 0.33, bay * 0.5 - 0.04, ribbon), storey * 0.24) : use == PUBLIC ? vec2(bay * 0.34, storey * 0.27)
    : use == FACTORY ? vec2(bay * 0.36, 0.55) : house ? vec2(0.48, 0.72) : vec2(mix(0.5, 0.95, pick(6.0)), 0.78);
  float mid = tower ? storey * 0.5 : use == FACTORY ? storey - 1.5 : storey * 0.56, leaves = tower || open.x < 0.6 ? 1.0 : floor(open.x / 0.62 + 0.5), skip = garage || use == BRIDGE ? 1.1 : house ? 0.22 : use == FACTORY ? 0.35 : homely ? 0.05 : -0.1;
  bool front = side > 1.5 || area > 700.0 || (side < 0.5 && pick(37.0) < 0.5), ground = row < 0.5 && v >= 0.0, shop = ground && front && (use == SHOP || use == MIXED_USE) && wide > 4.5;
  bool dock = use == FACTORY && ground && high < 4.4 && pick(col + side * 17.0) < 0.3;
  if (house && ground && !old && side > 1.5 && col == floor(pick(17.0) * bays)) { open.x = min(1.15, bay * 0.42); leaves = 3.0; }
  bool door = house && !garage && ground && side == (pick(7.0) < 0.5 ? 2.0 : 3.0) && col == floor(pick(8.0) * bays);
  if (door) { open = vec2(0.48, min(1.05, storey * 0.42)); mid = open.y; skip = -0.1; }
  vec2 q = vec2((fract(u) - 0.5) * bay, fract(v) * storey - mid);

  /* The wall itself. Close up it is real brick or board, further off large patches and streaks keep it from looking flat. */
  float bricks = made == BRICKED || (made == HALF_BRICK && high < base + storey) ? 1.0 : 0.0, gable = house && high > eave ? 1.0 : 0.0;
  if (gable > 0.5 && made != PLASTERED && pick(18.0) < 0.55) bricks = 0.0;
  bool boards = bricks < 0.5 && (made == BOARDED || made == HALF_BRICK || made == BRICKED), plaster = made == PLASTERED;
  vec3 wall = bricks > 0.5 ? ${from("BRICKS", "pick(2.0)")} : boards ? ${from("PAINTS", "pick(19.0)")} : plaster ? ${from("PLASTERS", "pick(2.0)")} : made == SHEET ? ${from("METALS", "pick(2.0)")} : ${from("STONES", "pick(2.0)")};
  if (bricks > 0.5 && side < 1.5 && old && homely && !house) wall = mix(wall, BRICKS[2], 0.7);
  wall *= 0.88 + 0.24 * pick(3.0);
  float layer = bricks > 0.5 ? (pick(20.0) < 0.35 ? MIXED : BRICK) : boards ? BOARDS : made == SHEET ? METAL : made == CAST && old ? BLOCKS : CONCRETE;
  vec2 at = vec2(along + pick(4.0) * 9.0, high);
  vec3 g = grain(layer, at / (bricks > 0.5 ? 2.6 : boards ? 2.2 : made == SHEET ? 3.0 : 5.0));
  wall *= g;
  relief = bright(g) * (boards || made == SHEET ? 0.02 : 0.008) * (1.0 - smoothstep(0.02, 0.07, big));
  float patches = bright(grain(PLASTER, at / 19.0 + pick(21.0))), streak = bright(grain(CONCRETE, vec2(at.x / 7.0, high / 46.0 + pick(22.0))));
  float wear = (old ? 1.0 : 0.55) * (boards || tower ? 0.5 : 1.0);
  wall *= 1.0 + wear * (0.30 * (patches - 1.0) + 0.42 * (streak - 1.0) * (0.45 + 0.55 * clamp(high / eave, 0.0, 1.0)));
  if (boards) wall *= 1.0 - 0.30 * strips(high, 0.022, 0.2, px.y);
  if (made == SHEET) wall *= 1.0 - 0.22 * strips(along, 0.10, 0.4, px.x);
  if (made == CAST && !old && !tower) wall *= 1.0 - 0.35 * max(strips(along + wide * 0.5, 0.025, bay, px.x), strips(high - base, 0.025, storey, px.y));

  /* From far away single windows blur together, and only their share of the wall is left. */
  float each = 1.0 - smoothstep(0.4, 0.95, max(px.x / bay, px.y / storey)), inWall = step(0.0, v) * step(v, floors) * (1.0 - gable) * step(1.6, storey);
  vec2 blend = smoothstep(vec2(0.5), vec2(1.0), px / vec2(bay, storey));
  float real = inWall * mix(1.0 - clamp(skip, 0.0, 1.0), step(skip, seed), each) * (shop || dock ? 0.0 : 1.0);
  float hole = real * mix(strip(q.x, open.x, px.x), 2.0 * open.x / bay, blend.x) * mix(strip(q.y, open.y, px.y), 2.0 * open.y / storey, blend.y);
  float rim = tower ? 0.0 : 0.09, trim = real * each * strip(q.x, open.x + rim, px.x) * strip(q.y, open.y + rim, px.y);
  float bars = tower ? 0.0 : max(leaves > 1.5 ? strips(q.x + open.x, 0.035, 2.0 * open.x / leaves, px.x) : 0.0, use == OFFICE ? 0.0 : strip(q.y - open.y * (house || old ? 0.0 : 0.35), 0.03, px.y)) * each;
  float up = clamp(q.y / open.y * 0.5 + 0.5, 0.0, 1.0), blind = tower || door ? 0.0 : step(0.42, seed2) * step(1.0 - seed2 * 0.62, up) * each;

  vec3 stone = ${tone("#c9c2b3")} * (0.85 + 0.25 * pick(9.0)), frame = bricks > 0.5 && old ? ${tone("#cfc9bc")} : homely ? ${tone("#e4e0d6")} : ${tone("#4b5157")};
  /* Below the first floor: a stone or concrete base that rain splashes. */
  if (house) wall = mix(wall, ${tone("#8b867d")} * patches, strip(high, 0.62, px.y));
  else if (!tower && made != SHEET && !shop) wall = mix(wall, stone * 0.82 * patches, strip(high, use == PUBLIC ? 1.1 : 0.55, px.y) * 0.85);
  if (house && boards) wall = mix(wall, ${tone("#e6e3da")}, 0.85 * strip(abs(along) - wide * 0.5 + 0.08, 0.09, px.x) * step(0.62, high));
  /* Older brick has a stone line at each floor, and brick piers run up schools and workshops. */
  if (!house && !tower && made != SHEET) {
    float line = old && bricks > 0.5 && !garage ? mix(strip(fract(v) * storey - 0.12, 0.09, px.y), 0.18 / storey, blend.y) * step(0.9, v) * inWall : 0.0;
    wall = mix(wall, stone, line * 0.75);
    float pier = use == PUBLIC || use == FACTORY ? strips(along + wide * 0.5, 0.34, bay, px.x) : 0.0;
    wall *= 1.0 + 0.12 * pier - 0.26 * (use == PUBLIC || use == FACTORY ? strips(along + wide * 0.5 - 0.42, 0.09, bay, px.x) : 0.0);
    float crown = old && homely ? 0.42 : 0.2, top = strip(high - eave + crown, crown, px.y);
    wall = mix(wall, old && homely ? mix(stone, ${from("DOORS", "pick(23.0)")}, step(0.6, pick(24.0)) * 0.7) : stone, top * 0.9);
    wall *= 1.0 - 0.45 * strip(high - eave + 2.0 * crown + 0.16, 0.16, px.y) - (old && homely ? 0.22 * top * strips(along, 0.09, 0.36, px.x) * step(high, eave - crown) : 0.0);
  }
  wall *= mix(0.68, 1.0, smoothstep(0.0, 1.6, high)) * (house ? 1.0 - 0.45 * smoothstep(eave - 0.75, eave - 0.1, high) * (1.0 - gable) : 1.0);

  /* Around each window: a stone sill, a lintel, the shadow under the sill and the marks rain leaves below it. */
  if (!tower && !door) {
    float under = q.y + open.y, across = strip(q.x, open.x + 0.16, px.x) * real * each * (1.0 - blend.y);
    wall *= 1.0 - across * (0.42 * strip(under + 0.27, 0.10, px.y) + 0.16 * wear * smoothstep(-1.1, -0.3, under) * step(under, -0.2) * (0.5 + 0.5 * step(0.5, fract(q.x * 3.1 + seed))));
    float band = across * (strip(under + 0.11, 0.07, px.y) + (bricks > 0.5 ? strip(q.y - open.y - 0.14, 0.12, px.y) : 0.0));
    wall = mix(wall, bricks > 0.5 && pick(25.0) < 0.45 ? wall * 0.72 : stone, clamp(band, 0.0, 1.0) * (homely || use == PUBLIC ? 0.9 : 0.4));
    if (house && boards && pick(26.0) < 0.35) wall = mix(wall, ${from("DOORS", "pick(27.0)")}, real * each * strip(abs(q.x) - open.x - 0.3, 0.17, px.x) * strip(q.y, open.y, px.y) * step(open.x, 0.6));
  }
  wall = mix(wall, frame, max(trim - hole, 0.0) * 0.95);

  /* The glass mirrors the sky near its top. It sits back in the wall, so its upper edge lies in shade. */
  float sky = tower ? 0.35 + 0.65 * fract(seed * 13.7) : 0.25 + 0.75 * seed2;
  vec3 pane = mix(${tone("#12181d")}, tower ? ${tone("#6f8a9c")} : ${tone("#5a6d7d")}, mix(0.42, up * up * sky + (tower ? 0.25 * pick(28.0) : 0.0), each));
  if (tower) pane = mix(pane, mix(${tone("#2c3a44")}, ${tone("#59686f")}, pick(29.0)), 0.75 * mix(strip(q.y + open.y - storey * 0.14, storey * 0.14, px.y), 0.28, blend.y));
  vec3 cloth = mix(${tone("#cbc5b6")}, mix(${tone("#8f8472")}, ${tone("#dcd9d0")}, fract(seed * 91.7)), 0.6) * (0.76 + 0.12 * step(0.5, fract(up * 22.0)));
  pane = mix(pane, cloth, blind * 0.88);
  if (door) pane = ${from("DOORS", "pick(11.0)")} * (0.75 + 0.25 * step(0.06, abs(abs(q.x) - 0.24)));
  pane *= 1.0 - (tower ? 0.0 : 0.55) * each * max(strip(q.y - open.y + 0.10, 0.10, px.y), 0.8 * strip(q.x + open.x - 0.06, 0.06, px.x));
  if (use == FLATS && !old && ground == false && pick(30.0) < 0.5) pane = mix(pane, ${tone("#a9a79f")} * (0.7 + 0.3 * step(0.5, fract(q.y * 14.0))), real * each * strip(q.x, 0.34, px.x) * strip(q.y + open.y - 0.2, 0.2, px.y));
  pane = mix(pane, frame, bars * (door ? 0.0 : 0.9));
  wall = mix(wall, pane, hole);
  glass = door ? 0.0 : hole * (1.0 - bars) * (1.0 - blind * 0.85);
  /* At night offices light whole floors and homes single rooms. A few windows are bright and most are dim. */
  float awake = use == OFFICE ? mix(0.06, 0.62, step(0.66, pick(row * 3.7 + 90.0))) : homely ? 0.3 : 0.22, strong = fract(seed * 57.3);
  lit = glass * step(1.0 - awake, seed) * each * (0.14 + 0.86 * strong * strong); indoors = 0.55 + 0.45 * up;
  lamp = mix(mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.8, 0.54), fract(seed * 31.7)), vec3(0.72, 0.86, 1.0), step(0.93, seed2));
  /* Tall glass has thin fins between its panes. */
  if (tower) wall = mix(wall, ${tone("#8d959a")}, 0.7 * max(strips(along + wide * 0.5, 0.045, bay, px.x), strips(high - base, 0.05, storey, px.y)));

  /* Balconies on every third row of newer flats: a dark opening, a pale slab and a rail. */
  if (use == FLATS && !old && !house && tall > 8.0 && pick(31.0) < 0.55 && mod(col + floor(pick(32.0) * 3.0), 3.0) < 0.5 && bays > 2.5 && row > 0.5) {
    float deep = strip(q.x, bay * 0.44, px.x) * inWall, low = fract(v) * storey;
    wall = mix(wall, ${tone("#2b2d2f")} + 0.25 * wall, deep * strip(low - 1.35, 1.15, px.y) * 0.8);
    wall = mix(wall, ${tone("#bdb9b0")}, strip(q.x, bay * 0.48, px.x) * inWall * strip(low - 0.1, 0.12, px.y));
    wall = mix(wall, ${tone("#5a5d5f")}, deep * strip(low - 0.72, 0.5, px.y) * (0.25 + 0.75 * strips(along, 0.03, 0.16, px.x)));
    glass *= 0.4;
  }

  /* Shop fronts, each with its own sign, awning and door. */
  if (shop) {
    float shops = max(1.0, floor(wide / 6.5)), room = wide / shops, w = (along / wide + 0.5) * shops, k = pick(floor(w) * 17.0 + side * 5.0), x = (fract(w) - 0.5) * room, head = min(storey - 0.35, 3.4);
    vec3 sign = SIGNS[int(k * 8.0)];
    float show = strip(x, room * 0.5 - 0.28, px.x), bright2 = fract(k * 37.7), text = step(0.42, fract(sin(floor(along * 4.5) * 12.9 + k * 91.0) * 437.5));
    float window = show * strip(high - (0.55 + head - 0.85) * 0.5, (head - 0.85 - 0.55) * 0.5, px.y);
    float way = strip(x - room * 0.22, 0.55, px.x) * strip(high - 1.15, 1.15, px.y);
    wall = mix(wall, sign * 0.55, show * strip(high - 0.27, 0.28, px.y));
    vec3 inside = mix(${tone("#1a1f22")}, ${tone("#6a6f6c")}, 0.55 * bright(grain(PLASTER, vec2(along / 3.0 + k, high / 2.4))) * step(0.3, bright2) * smoothstep(0.4, 2.2, high));
    wall = mix(wall, inside, max(window, way));
    wall = mix(wall, ${tone("#6b6f71")}, window * strips(x, 0.04, max(room / 3.0, 1.4), px.x) * 0.8);
    wall = mix(wall, sign, show * strip(high - head + 0.33, 0.34, px.y));
    wall = mix(wall, bright(sign) > 0.25 ? ${tone("#2a2a2a")} : ${tone("#e9e4d6")}, show * strip(high - head + 0.33, 0.16, px.y) * strip(x, room * 0.28, px.x) * mix(0.5, text, 1.0 - smoothstep(0.1, 0.35, px.x)) * 0.85);
    if (bright2 > 0.45) {
      float drop = strip(high - head + 1.0, 0.36, px.y) * show;
      wall = mix(wall, mix(sign, ${tone("#dcd6c8")}, bright2 > 0.7 ? strips(x, 0.16, 0.64, px.x) : 0.0) * (0.75 + 0.5 * smoothstep(head - 1.36, head - 0.64, high)), drop);
      wall *= 1.0 - 0.4 * show * strip(high - head + 1.6, 0.24, px.y);
    }
    glass = window * 0.8; lit = window * step(0.35, bright2) * (0.25 + 5.0 * bright(inside)); indoors = 0.75; lamp = vec3(1.0, 0.76, 0.48);
  }
  /* Loading doors. */
  if (dock) {
    float leaf = strip(q.x, 1.7, px.x) * strip(high - 1.9, 1.9, px.y);
    wall = mix(wall, ${tone("#33373a")}, strip(q.x, 1.95, px.x) * strip(high - 2.05, 2.05, px.y));
    wall = mix(wall, ${tone("#b9bcb9")} * (0.8 + 0.3 * pick(33.0)) * (1.0 - 0.3 * strips(high, 0.03, 0.5, px.y)), leaf);
  }
  if (garage && side == (pick(7.0) < 0.5 ? 2.0 : 3.0)) {
    float half2 = min(wide * 0.5 - 0.45, 2.45), leaf = strip(along, half2, px.x) * strip(high - 1.1, 1.1, px.y);
    wall = mix(wall, ${tone("#dedbd2")}, strip(along, half2 + 0.14, px.x) * strip(high - 1.17, 1.17, px.y));
    wall = mix(wall, mix(${tone("#cfccc3")}, ${from("PAINTS", "pick(34.0)")}, 0.5) * (1.0 - 0.35 * max(strips(high, 0.02, 0.55, px.y), 0.6 * strips(along, 0.02, 0.8, px.x))), leaf);
  }
  if (gable > 0.5 && !garage) wall = mix(wall, ${tone("#3a3f42")}, strip(along, 0.32, px.x) * strip(high - mix(eave, tall, 0.38), 0.36, px.y) * step(0.35, pick(35.0)));
  /* Once windows are too small to draw one by one, a few spots of light stand in for them. */
  cluster = (1.0 - each) * (1.0 - smoothstep(5.0, 14.0, px.x + px.y)) * step(1.2, high) * (use == BRIDGE ? 0.0 : 1.0);

  /* Roofs. A house has one colour, taken from the air above its middle. A flat roof shows the photo itself where that is sharp. */
  float clear = sharp(vMap);
  vec3 air = photo(house ? vMid : vMap, house ? 3.5 : mix(3.5, 1.1, clear) * (1.0 - smoothstep(0.35, 1.2, onMap)));
  if (roof && !house) {
    /* Towers lean in a photo from the air, so a small roof would show the street or a neighbour's shadow. An arena keeps its photo. */
    float k = max(blurred(vMap, onMap), smoothstep(14.0, 32.0, tall) * (1.0 - smoothstep(4000.0, 8000.0, area)) * (1.0 - clear));
    if (k > 0.0) { vec3 own = around(vMid, area > 1800.0 ? sqrt(area) * 0.6 : 14.0); air = mix(air, mix(own, vec3(bright(own)), 0.5), k); }
  }
  vec3 s = grain(house ? SHINGLE : GRAVEL, house ? vec2(along + pick(4.0) * 5.0, vFace.w * 1.25) / 4.2 : vMap / 3.4);
  if (roof) {
    float worn = bright(grain(PLASTER, vMap / 23.0 + pick(36.0)));
    if (house) {
      vec3 own = ${from("SHINGLES", "pick(12.0)")};
      /* A tree over the house hides its roof from the air. Those get plain shingles. */
      air = mix(mix(air, own, 0.35), own, smoothstep(0.0, 0.03, air.g - max(air.r, air.b)));
      float down = abs(vFace.w), run = max(vTop.w * 1.1, 0.5);
      air *= mix(vec3(1.0), s, 0.45) * (0.86 + 0.14 * worn) * (1.0 - 0.16 * strips(down, 0.03, 0.3, px.x + px.y));
      air = mix(air, air * 1.25 + 0.01, strip(down, 0.14, big));
      air = mix(air, ${tone("#dedbd3")}, 0.8 * strip(down - run + 0.06, 0.07, big));
      air *= 1.0 - 0.18 * smoothstep(run * 0.55, run, down);
    } else {
      air *= mix(vec3(1.0), s, 0.55) * (0.8 + 0.2 * worn);
      float edge = min(vTop.z - abs(vTop.x), vTop.w - abs(vTop.y)), blur = fwidth(vTop.x) + fwidth(vTop.y);
      air *= mix(0.66, 1.0, smoothstep(0.35, 1.3 + blur, edge));
      air = mix(${tone("#bdb8ac")}, air, smoothstep(0.3 - blur * 0.5, 0.36 + blur * 0.5, edge));
    }
    relief = bright(s) * 0.012 * (1.0 - smoothstep(0.02, 0.07, big));
    glass = lit = cluster = 0.0;
  }
  vec3 seen = roof ? air : wall;
  /* A hospital is blue, but its roof, walls and windows still show, and a light runs along the top of its walls. */
  float marked = vHospital * uHospitals;
  diffuseColor.rgb = mix(seen, ${tone("#6f97ff")} * (0.16 + 1.5 * bright(seen)), marked * (roof ? 0.82 : 0.72 - 0.5 * glass));
  crown = roof ? 0.0 : marked * strip(high - eave + 0.45, 0.45, px.y);
}
`;
export const ROUGH = "roughnessFactor = mix(roughnessFactor, 0.08, glass);";
export const GLOW = /* glsl */ `
totalEmissiveRadiance += lamp * lit * indoors * dark() * 1.5;
totalEmissiveRadiance += vec3(0.16, 0.34, 1.0) * crown * (0.5 + 1.1 * uNight) * (1.0 - uPaper);
float patchOn = max(0.0, fract(sin(floor(vFace.x / 4.6) * 41.3 + floor(vFace.y / 3.3) * 17.7 + vLook.z * 173.0) * 24634.6345) - 0.8) * 5.0;
totalEmissiveRadiance += vec3(1.0, 0.62, 0.27) * cluster * patchOn * dark() * 0.6;
totalEmissiveRadiance += vec3(1.0, 0.16, 0.08) * vSurge * vSurge * (0.10 + 0.5 * uNight);
`;
