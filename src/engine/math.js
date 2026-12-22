import * as THREE from 'three';

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export const lerp = (a, b, t) => a + (b - a) * t;

export const damp = (cur, target, lambda, dt) =>
  lerp(cur, target, 1 - Math.exp(-lambda * Math.max(dt, 0)));

export const smoothstep = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / Math.max(edge1 - edge0, 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Deterministic mulberry32 PRNG */
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Scroll-driven story timeline using Catmull-Rom splines for camera vectors
 * and monotonic PCHIP interpolation for thread progress L.
 */
export class StoryTimeline {
  constructor(keys, ranges) {
    this.keys = keys;
    this.count = keys.length;
    this.ranges = ranges;
    this.posCurve = new THREE.CatmullRomCurve3(keys.map((k) => k.pos), false, 'centripetal', 0.5);
    this.lookCurve = new THREE.CatmullRomCurve3(keys.map((k) => k.look), false, 'centripetal', 0.5);
    this.focusCurve = new THREE.CatmullRomCurve3(
      keys.map((k) => k.focus || k.look),
      false,
      'centripetal',
      0.5
    );
    this.upCurve = new THREE.CatmullRomCurve3(keys.map((k) => k.up), false, 'catmullrom', 0.5);

    const ls = keys.map((k) => k.L);
    const diffs = ls.slice(1).map((v, i) => v - ls[i]);
    this.mL = ls.map((_, i) => {
      if (i === 0) return diffs[0] ?? 0;
      if (i === ls.length - 1) return diffs[i - 1] ?? 0;
      const d0 = diffs[i - 1];
      const d1 = diffs[i];
      return d0 * d1 <= 0 ? 0 : 2 / (1 / d0 + 1 / d1);
    });
  }

  pchipL(i, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * this.keys[i].L +
      (t3 - 2 * t2 + t) * this.mL[i] +
      (-2 * t3 + 3 * t2) * this.keys[i + 1].L +
      (t3 - t2) * this.mL[i + 1]
    );
  }

  catmullScalar(prop, i, t) {
    const k = this.keys;
    const p0 = k[Math.max(0, i - 1)][prop];
    const p1 = k[i][prop];
    const p2 = k[Math.min(k.length - 1, i + 1)][prop];
    const p3 = k[Math.min(k.length - 1, i + 2)][prop];
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      0.5 *
      (2 * p1 +
        (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
    );
  }

  createState() {
    return {
      pos: new THREE.Vector3(),
      look: new THREE.Vector3(),
      focus: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      fov: 35,
      roll: 0,
      sceneF: 0,
      par: 0.5,
      s: 0,
      L: 0
    };
  }

  sample(s, out) {
    const n = this.count;
    const clamped = clamp(s, 0, n - 1);
    const u = clamped / (n - 1);

    this.posCurve.getPoint(u, out.pos);
    this.lookCurve.getPoint(u, out.look);
    this.focusCurve.getPoint(u, out.focus);
    this.upCurve.getPoint(u, out.up).normalize();

    const i = Math.min(Math.floor(clamped), n - 2);
    const a = clamped - i;
    const k0 = this.keys[i];
    const k1 = this.keys[i + 1];

    out.fov = this.catmullScalar('fov', i, a);
    out.roll = this.catmullScalar('roll', i, a);
    out.par = lerp(k0.par, k1.par, a);
    out.sceneF = lerp(k0.f, k1.f, a);
    out.L = this.pchipL(i, a);
    out.s = clamped;
    return out;
  }

  local(index, s) {
    const r = this.ranges[index];
    if (!r) return 0;
    return clamp((s - r[0]) / Math.max(0.001, r[1] - r[0]), 0, 1);
  }
}
