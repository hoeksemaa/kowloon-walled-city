// The circles of a hunt (the ten mysteries, src/life/mysteries.js). Each clue shown draws a
// circle on the City that holds the person of the case, each one smaller than the one before:
// from a part of the City at the first clue to the person at the last (John, 2026-12-03, after
// the rings of the old game "Find them"). A circle is not centred on the person, thus it does
// not give the answer away; it keeps its place while the person stays in it, and moves when
// they walk out of it. The last circle follows the person. The circles draw over the
// buildings, at the height of the person (with the lift of their floor layer).
import * as THREE from 'three';

// The radii of the circles, in metres, for clues 1 to 5. The City is about 210 m by 125 m.
export const RADII = [55, 30, 16, 8, 2.6];
const COLOR = '#ef6f52'; // --tag of style.css
const DARK = '#1c1b19';

const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

export class HuntRings {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.renderOrder = 20;
    this.rings = RADII.map((R) => {
      const w = Math.max(0.35, Math.min(1.4, R * 0.035)); // the line: thicker for a large circle
      const ring = (inner, outer, color, opacity) => {
        const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 128).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false }));
        m.renderOrder = 20;
        return m;
      };
      const g = new THREE.Group();
      const edge = ring(R - w * 1.9, R + w * 0.9, DARK, 0.45); // a dark edge, thus the line shows on light roofs
      const line = ring(R - w, R, COLOR, 1);
      edge.renderOrder = 20; line.renderOrder = 21;
      g.add(edge, line);
      g.visible = false;
      g.userData = { R, line, edge };
      this.group.add(g);
      return g;
    });
    // the centre of each circle [x, y, z], or null
    this.c = RADII.map(() => null);
    this.key = 0; // the case: the seed of the places of the circles
    this.moves = RADII.map(() => 0);
    scene.add(this.group);
  }

  // Show the circles of clues 1 to `level` (0: none) for the case `key`.
  set(key, level) {
    if (key !== this.key) { this.c = RADII.map(() => null); this.moves = RADII.map(() => 0); this.key = key; }
    this.level = level;
    this.rings.forEach((g, q) => {
      g.visible = q < level;
      if (q >= level) this.c[q] = null;
    });
  }

  // p: the place of the person [x, y, z] (y with the lift of the layer), or null (hide).
  // Returns true when a circle moved (the caller can move the camera).
  update(p) {
    const level = this.level || 0;
    if (!level || !p) { this.group.visible = false; return false; }
    this.group.visible = true;
    let moved = false;
    for (let q = 0; q < level; q++) {
      const g = this.rings[q], R = RADII[q], last = q === RADII.length - 1;
      let c = this.c[q];
      if (last) c = [p[0], p[1], p[2]]; // the last circle follows the person
      else if (!c || Math.hypot(p[0] - c[0], p[2] - c[2]) > R * 0.86 || Math.abs(p[1] - c[1]) > 7) {
        c = this.place(q, p);
        moved = moved || q === level - 1;
      }
      this.c[q] = c;
      g.position.set(c[0], c[1] + 0.4, c[2]);
      // the circles of the clues before are faint
      const now = q === level - 1;
      g.userData.line.material.opacity = now ? 1 : 0.4;
      g.userData.edge.material.opacity = now ? 0.45 : 0.15;
    }
    return moved;
  }

  // A new centre for circle q: the person inside it, off its middle, and inside the circle
  // before it where it can be.
  place(q, p) {
    const R = RADII[q], prev = q > 0 ? this.c[q - 1] : null;
    let best = null;
    for (let t = 0; t < 12; t++) {
      const a = hash(this.key * 31 + q * 7 + this.moves[q], t) * Math.PI * 2;
      const d = (0.25 + 0.45 * hash(t, this.key + q + this.moves[q])) * R;
      const c = [p[0] + Math.cos(a) * d, p[1], p[2] + Math.sin(a) * d];
      if (!best) best = c;
      if (!prev || Math.hypot(c[0] - prev[0], c[2] - prev[2]) + R <= RADII[q - 1] * 0.98) { best = c; break; }
    }
    this.moves[q]++;
    return best;
  }

  // The centre and the radius of the newest circle, for the camera.
  focus() {
    const q = (this.level || 0) - 1;
    return q >= 0 && this.c[q] ? { c: this.c[q], r: RADII[q] } : null;
  }
}
