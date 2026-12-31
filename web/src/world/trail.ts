/* One drive drawn along its real roads. `drawn` runs from 0 to 1. */

import * as THREE from "three";

export class Trail {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  drawn = { value: 0 };
  fade = { value: 1 };

  constructor(line: [number, number][], heightAt: (x: number, y: number) => number, tone: string, pixel: THREE.IUniform, wide = 3) {
    const p: number[] = [], s: number[] = [], index: number[] = [];
    let total = 0;
    const run = line.map((q, i) => (total += i ? Math.hypot(q[0] - line[i - 1][0], q[1] - line[i - 1][1]) : 0));
    line.forEach(([x, y], i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      for (const side of [-1, 1]) { p.push(x, heightAt(x, y) + 4, -y); s.push((-(b[1] - a[1]) / d) * side, (-(b[0] - a[0]) / d) * side, run[i] / total); }
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("aSide", new THREE.Float32BufferAttribute(s, 3));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uPixel: pixel, uDrawn: this.drawn, uFade: this.fade, uTone: { value: new THREE.Color(tone) }, uWide: { value: wide } },
      vertexShader: `attribute vec3 aSide; uniform float uPixel, uWide; varying float vRun;
        void main() { vRun = aSide.z; vec4 v = modelViewMatrix * vec4(position, 1.0); float w = max(7.0, -v.z * uPixel * uWide * 0.5);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(aSide.x, 0.0, aSide.y) * w, 1.0); }`,
      fragmentShader: `uniform float uDrawn, uFade; uniform vec3 uTone; varying float vRun;
        void main() { if (vRun > uDrawn) discard; float head = exp(-(uDrawn - vRun) * 22.0) * step(uDrawn, 0.999); gl_FragColor = vec4(mix(uTone, vec3(1.6), head), uFade); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
