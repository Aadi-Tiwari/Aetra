/* 686 cars, one for every 100 people. They drive their real routes, then pile up over the hospital they reach. */

import * as THREE from "three";
import { type DrivesFile, lineFor, placeAt, type Plan, usualMinutes } from "../shared/drives.ts";
import { night, patch } from "./shared.ts";

const ALONG = 4, BESIDE = 5, PER = ALONG * BESIDE, LANDING = 0.7;

export interface Tower { hospital: number; x: number; y: number; cars: number }

export class Fleet {
  mesh: THREE.InstancedMesh;
  private file: DrivesFile;
  private slots: Record<"open" | "closed", { hospital: number; slot: number; at: number }[]>;
  private heightAt: (x: number, y: number) => number;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private size = new THREE.Vector3();

  constructor(file: DrivesFile, body: THREE.BufferGeometry, heightAt: (x: number, y: number) => number) {
    this.file = file;
    this.heightAt = heightAt;
    const order = (plan: "open" | "closed") => {
      const list = file.cars.map((car, id) => ({ id, hospital: plan === "open" ? 0 : car[0], at: usualMinutes(file, lineFor(car, plan)), slot: 0 })), used = new Map<number, number>();
      for (const c of [...list].sort((a, b) => a.at - b.at)) { c.slot = used.get(c.hospital) ?? 0; used.set(c.hospital, c.slot + 1); }
      return list;
    };
    this.slots = { open: order("open"), closed: order("closed") };
    const material = patch(new THREE.MeshStandardMaterial({ roughness: 0.4, vertexColors: true }), {
      colour: `#include <color_fragment>\n diffuseColor.rgb *= ${night("#ffffff", "#c8d2ff")};`,
      glow: "totalEmissiveRadiance += diffuseColor.rgb * uNight * 2.2;",
    });
    this.mesh = new THREE.InstancedMesh(body, material, file.cars.length);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(file.cars.length * 3).fill(1), 3);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** `scale` makes one car big enough to see from this high up. */
  place(plan: "open" | "closed", minute: number, scale: number, colour: THREE.Color, only: number | null = null, rest = colour) {
    const { file, m, q, up, from, to, size, mesh } = this, gap = scale * 4.3, layer = scale * 2;
    mesh.visible = scale > 0.01;
    if (!mesh.visible) return;
    file.cars.forEach((car, id) => {
      const line = lineFor(car, plan as Plan), { hospital, slot, at } = this.slots[plan][id], s = placeAt(file, line, minute);
      const k = Math.min(1, Math.max(0, (minute - at) / LANDING)), t = k * k * (3 - 2 * k), h = file.hospitals[hospital];
      from.set(s.x, this.heightAt(s.x, s.y) + 1, -s.y);
      const cx = (slot % ALONG) - (ALONG - 1) / 2, cy = (Math.floor(slot / ALONG) % BESIDE) - (BESIDE - 1) / 2, z = Math.floor(slot / PER);
      to.set(h.x + cx * gap, this.heightAt(h.x, h.y) + 8 + z * layer, -h.y + cy * gap * 0.56);
      from.lerp(to, t);
      from.y += Math.sin(t * Math.PI) * gap * 2.2;
      q.setFromAxisAngle(up, s.angle * (1 - t));
      m.compose(from, q, size.setScalar(scale));
      mesh.setMatrixAt(id, m);
      mesh.setColorAt(id, only === null || only === hospital ? colour : rest);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /** How tall each pile is right now, for its label. */
  towers(plan: "open" | "closed", minute: number): Tower[] {
    const count = new Map<number, number>();
    for (const { hospital, at } of this.slots[plan]) if (at + LANDING * 0.5 <= minute) count.set(hospital, (count.get(hospital) ?? 0) + 1);
    return [...count].map(([hospital, cars]) => ({ hospital, cars, x: this.file.hospitals[hospital].x, y: this.file.hospitals[hospital].y }));
  }
  static height(cars: number, scale: number) { return 8 + Math.ceil(cars / PER) * scale * 2; }

  arrived(plan: "open" | "closed", minute: number) { return this.slots[plan].reduce((n, c) => n + (c.at <= minute ? 1 : 0), 0); }
}
