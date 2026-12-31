/* The 686 real drives as lights that run along their streets. One ribbon mesh per plan, moved entirely by the graphics card. */

import * as THREE from "three";
import { type DrivesFile, lineFor, type Plan, usualMinutes } from "../shared/drives.ts";
import { shared } from "./shared.ts";

const VERTEX = /* glsl */ `
attribute vec2 aSide; attribute vec4 aRun; /* minute here, minutes in all, which drive, which edge of the ribbon */
uniform float uPixel, uTime, uPick, uWide;
varying float vMinute, vHead, vMine, vDepth, vEdge;
void main() {
  vMinute = aRun.x; vEdge = aRun.w;
  vMine = 1.0 - step(0.5, abs(aRun.z - uPick));
  float seed = fract(sin(aRun.z * 91.7) * 4371.3);
  /* When nobody is watching the clock, each car leaves home again after it arrives. */
  vHead = mod(uTime * (0.55 + 0.3 * seed) + seed * 60.0, aRun.y + 2.0);
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  float wide = max(3.4, -view.z * uPixel * (2.4 + 0.7 * vMine)) * uWide;
  vDepth = -view.z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(aSide.x, 0.0, aSide.y) * wide, 1.0);
}`;
const FRAGMENT = /* glsl */ `
uniform float uFlow, uAll, uPicked, uPickMinute, uTail, uFar, uGlow; uniform vec3 uTone, uHot;
varying float vMinute, vHead, vMine, vDepth, vEdge;
void main() {
  float behind = vHead - vMinute, comet = step(0.0, behind) * exp(-behind / uTail);
  float mineBehind = uPickMinute - vMinute, drawn = step(0.0, mineBehind), lead = drawn * exp(-mineBehind / 0.7);
  float a = max(comet * uFlow * (1.0 - vMine * uPicked), uAll * 0.4);
  a = max(a, vMine * uPicked * mix(0.16, 0.95, drawn));
  a *= 1.0 - smoothstep(uFar * 0.5, uFar * 0.95, vDepth);
  /* A bright thread with a soft edge, like car lights in a long photo. */
  float edge = abs(vEdge), soft = exp(-edge * edge * 5.0), thread = exp(-edge * edge * 60.0);
  a *= mix(soft, 1.0 - smoothstep(0.7, 1.0, edge), vMine * uPicked);
  if (a < 0.01) discard;
  float hot = thread * comet * 0.85 * uFlow * (1.0 - vMine) + lead * vMine;
  gl_FragColor = vec4(mix(uTone, uHot, hot) * uGlow, a);
}`;

export class Routes {
  mesh: THREE.Mesh;
  uniforms;

  constructor(file: DrivesFile, plan: Plan, heightAt: (x: number, y: number) => number, tone: string, pixel: THREE.IUniform, far: THREE.IUniform) {
    const p: number[] = [], side: number[] = [], run: number[] = [], index: number[] = [];
    file.cars.forEach((car, id) => {
      const line = lineFor(car, plan), all = usualMinutes(file, line), last = line[line.length - 1] || 1, n = line.length / 3;
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3, x = line[i * 3], y = line[i * 3 + 1];
        const d = Math.hypot(line[b] - line[a], line[b + 1] - line[a + 1]) || 1, sx = -(line[b + 1] - line[a + 1]) / d, sy = -(line[b] - line[a]) / d, at = p.length / 3;
        for (const s of [-1, 1]) { p.push(x, heightAt(x, y) + 3, -y); side.push(sx * s, sy * s); run.push((line[i * 3 + 2] / last) * all, all, id, s); }
        if (i) index.push(at - 2, at - 1, at, at, at - 1, at + 1);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 2));
    g.setAttribute("aRun", new THREE.Float32BufferAttribute(run, 4));
    g.setIndex(index);
    this.uniforms = {
      uTime: shared.uTime, uPixel: pixel, uFar: far, uWide: { value: 1 },
      uFlow: { value: 0 }, uAll: { value: 0 }, uTail: { value: 0.55 }, uGlow: { value: 1 },
      uPick: { value: -1 }, uPicked: { value: 0 }, uPickMinute: { value: 0 },
      uTone: { value: new THREE.Color(tone) }, uHot: { value: new THREE.Color("#ffffff") },
    };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.uniforms }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
  }
}
