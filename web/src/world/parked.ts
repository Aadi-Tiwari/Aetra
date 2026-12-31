/* Cars around the hospital: parked ones where the aerial photo shows them, and a few on the move along the real drives. */

import * as THREE from "three";
import { type DrivesFile, lineFor, placeAt, usualMinutes } from "../shared/drives.ts";
import { patch, shared, tone } from "./shared.ts";

const STEP = 8, MOVING = 150, LANE = 1.9;
/** Beyond this the photo's own cars are enough. */
const FAR = 2600;
/** Seconds of our time for one minute of driving. */
const PACE = 7;

/** One car as a single shape. Its colours only say what each part is made of, as below. */
export type CarShape = THREE.BufferGeometry;

const material = () => patch(new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.15 }), {
  vertexHead: "attribute vec3 aPart; varying vec3 vPart;", position: "#include <begin_vertex>\n vPart = aPart;", fragmentHead: "varying vec3 vPart;",
  /* Red is paint, green is a headlight, blue is a tail light, and nothing is glass or tyre. */
  colour: `diffuseColor.rgb = vPart.g > 0.5 ? vec3(0.85) : vPart.b > 0.5 ? ${tone("#8e1512")} : ${tone("#14181c")};
#ifdef USE_COLOR
  if (vPart.r > 0.5) diffuseColor.rgb = vColor.rgb;
#endif`,
});

export class Cars {
  group = new THREE.Group();
  private moving: THREE.InstancedMesh;
  private trips: { line: number[]; total: number; shift: number }[] = [];
  private file: DrivesFile;
  private heightAt: (x: number, y: number) => number;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private up = new THREE.Vector3(0, 1, 0);

  constructor(parked: ArrayBuffer, shapes: CarShape[], file: DrivesFile, heightAt: (x: number, y: number) => number) {
    this.file = file;
    this.heightAt = heightAt;
    const view = new DataView(parked), count = Math.floor(parked.byteLength / STEP), look = material(), colour = new THREE.Color();
    shapes.forEach((shape, kind) => {
      shape.setAttribute("aPart", shape.getAttribute("color"));
      const ids = Array.from({ length: count }, (_, i) => i).filter((i) => (i * 7 + (i >> 3)) % shapes.length === kind), mesh = new THREE.InstancedMesh(shape, look, ids.length);
      ids.forEach((i, k) => {
        const x = view.getInt16(i * STEP, true) / 40, y = view.getInt16(i * STEP + 2, true) / 40, rgb = [5, 6, 7].map((b) => view.getUint8(i * STEP + b) / 255);
        this.m.compose(this.v.set(x, heightAt(x, y), -y), this.q.setFromAxisAngle(this.up, (view.getUint8(i * STEP + 4) / 255) * Math.PI * 2), this.one);
        mesh.setMatrixAt(k, this.m);
        mesh.setColorAt(k, paintLike(colour, rgb));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    });
    /* The drives that end closest together are the ones people see near the hospital. */
    const step = Math.max(1, Math.floor(file.cars.length / MOVING));
    for (let i = 0; i < file.cars.length && this.trips.length < MOVING; i += step) { const line = lineFor(file.cars[i], "open"); this.trips.push({ line, total: usualMinutes(file, line), shift: (i * 0.618) % 1 }); }
    this.moving = new THREE.InstancedMesh(shapes[0], look, this.trips.length);
    this.trips.forEach((_, i) => this.moving.setColorAt(i, paintLike(colour, [[0.92, 0.92, 0.9], [0.16, 0.17, 0.19], [0.55, 0.57, 0.6], [0.62, 0.12, 0.1], [0.15, 0.25, 0.42]][i % 5])));
    this.moving.frustumCulled = false;
    this.moving.castShadow = true;
    this.group.add(this.moving);
  }

  /** `open` cars drive to the hospital and turn back at its door. */
  move(distance: number, open: boolean, still: boolean) {
    this.group.visible = distance < FAR;
    this.moving.visible = open;
    if (!this.group.visible || !open) return false;
    const now = still ? 0 : shared.uTime.value / PACE;
    this.trips.forEach(({ line, total, shift }, i) => {
      const t = (now + shift * 2 * total) % (2 * total), back = t > total, at = placeAt(this.file, line, back ? 2 * total - t : t), a = at.angle + (back ? Math.PI : 0);
      /* Keep to the right side of the street. */
      const x = at.x + Math.sin(a) * LANE, y = at.y - Math.cos(a) * LANE;
      this.moving.setMatrixAt(i, this.m.compose(this.v.set(x, this.heightAt(x, y) + 0.05, -y), this.q.setFromAxisAngle(this.up, a), this.one));
    });
    this.moving.instanceMatrix.needsUpdate = true;
    return true;
  }
}

/** The photo's colour for a car, with the washed-out middle pushed towards real car paints. */
function paintLike(out: THREE.Color, [r, g, b]: number[]) {
  /* Shade and haze turn grey cars purple from the air. */
  const green = Math.max(g, Math.min(r, b) * 0.97), grey = (r + green + b) / 3, push = (c: number) => Math.min(1, Math.max(0.03, grey + (c - grey) * 1.25 + (grey - 0.5) * 0.45));
  return out.setRGB(push(r), push(green), push(b), THREE.SRGBColorSpace);
}
