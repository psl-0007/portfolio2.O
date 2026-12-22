/* Front-page (Origin) props: gritty basalt rocks, light beams, embers and red haze. */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seededRng } from './math.js';

const NOISE_GLSL = /* glsl */ `
  float hHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float hNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hHash(i), hHash(i + vec3(1,0,0)), f.x), mix(hHash(i + vec3(0,1,0)), hHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hHash(i + vec3(0,0,1)), hHash(i + vec3(1,0,1)), f.x), mix(hHash(i + vec3(0,1,1)), hHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
`;

/* ---------------- rocks ---------------- */

export function valueNoise3(seed) {
  const rng = seededRng(seed);
  const perm = Array.from({ length: 256 }, () => rng());
  const at = (x, y, z) => perm[(((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0) % 256];
  const mix = (a, b, t) => a + (b - a) * t;
  return (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const fade = (t) => t * t * (3 - 2 * t);
    const u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
    return mix(
      mix(mix(at(xi, yi, zi), at(xi + 1, yi, zi), u), mix(at(xi, yi + 1, zi), at(xi + 1, yi + 1, zi), u), v),
      mix(mix(at(xi, yi, zi + 1), at(xi + 1, yi, zi + 1), u), mix(at(xi, yi + 1, zi + 1), at(xi + 1, yi + 1, zi + 1), u), v),
      w
    ) * 2 - 1;
  };
}

/** A lumpy sphere sheared by random planes, which leaves broad flat fracture faces. */
export function createRockGeometry(
  seed,
  { detail = 28, cuts = 12, scale = [1, 1, 1], lumpiness = 1, chipping = 1, cutDepth = 0.66, cutJitter = 0.3, flat = 0.96 } = {}
) {
  const rng = seededRng(seed * 7 + 3);
  const noise = valueNoise3(seed + 11);
  let geo = new THREE.IcosahedronGeometry(1, detail);
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  geo = mergeVertices(geo);

  const planes = Array.from({ length: cuts }, () => ({
    n: new THREE.Vector3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).normalize(),
    d: cutDepth + rng() * cutJitter
  }));

  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const lump = noise(v.x * 1.4, v.y * 1.4, v.z * 1.4) * 0.3 + noise(v.x * 3.1, v.y * 3.1, v.z * 3.1) * 0.1;
    v.multiplyScalar(1.05 + lump * lumpiness);
    for (const p of planes) {
      const over = v.dot(p.n) - p.d;
      if (over > 0) v.addScaledVector(p.n, -over * flat);
    }
    const chip = noise(v.x * 6, v.y * 6, v.z * 6) * 0.028 + noise(v.x * 13, v.y * 13, v.z * 13) * 0.012;
    v.multiplyScalar(1 + chip * chipping);
    pos.setXYZ(i, v.x * scale[0], v.y * scale[1], v.z * scale[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Slate basalt with a per-pixel grain so the surface reads as stone up close. */
export function createRockMaterial({
  color = '#4b4e5a',
  roughness = 0.74,
  metalness = 0.12,
  tone = [0.45, 1.15],
  bump = 0.95,
  grainFreq = [4, 14, 34],
  grainDepth = [0.045, 0.022, 0.009],
  pitting = 0.03
} = {}) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.12 });
  const uniforms = {
    uTone: { value: new THREE.Vector2(...tone) },
    uBump: { value: bump },
    uGrainFreq: { value: new THREE.Vector3(...grainFreq) },
    uGrainDepth: { value: new THREE.Vector3(...grainDepth) },
    uPitting: { value: pitting }
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform mat3 normalMatrix;
        uniform vec2 uTone;
        uniform float uBump, uPitting;
        uniform vec3 uGrainFreq, uGrainDepth;
        varying vec3 vObj;
        ${NOISE_GLSL}
        float rockHeight(vec3 p) {
          float pits = smoothstep(0.55, 0.95, hNoise(p * 9.0 + 4.0));
          return hNoise(p * uGrainFreq.x) * uGrainDepth.x + hNoise(p * uGrainFreq.y) * uGrainDepth.y
            + hNoise(p * uGrainFreq.z) * uGrainDepth.z - pits * uPitting;
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float tone = hNoise(vObj * 2.2) * 0.65 + hNoise(vObj * 11.0) * 0.35;
        diffuseColor.rgb *= uTone.x + tone * uTone.y;`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          float e = 0.006;
          float h0 = rockHeight(vObj);
          vec3 g = vec3(rockHeight(vObj + vec3(e, 0, 0)), rockHeight(vObj + vec3(0, e, 0)), rockHeight(vObj + vec3(0, 0, e))) - h0;
          vec3 gv = normalMatrix * (g / e);
          // normalMatrix carries 1/scale, so normalise it out before bending the normal
          gv /= max(length(normalMatrix[0]), 1e-4);
          normal = normalize(normal - (gv - dot(gv, normal) * normal) * uBump);
        }`
      );
  };
  return mat;
}

/* ---------------- light beams ---------------- */

/** Camera-facing strip with a white-hot core, soft glow and gaps along its length. */
export function createBeam(a, b, shared, { width = 0.34, intensity = 4.5, gaps = [], centerGap = 0, spark = 1, opacity = 1 } = {}) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0]), 3));
  geo.setIndex([0, 2, 1, 2, 3, 1]);
  const g = [-9, -9, -9].map((d, i) => gaps[i] ?? d);
  const uniforms = {
    uA: { value: new THREE.Vector3(...a) },
    uB: { value: new THREE.Vector3(...b) },
    uWidth: { value: width },
    uColor: { value: new THREE.Color('#ff2a18').multiplyScalar(intensity) },
    uGaps: { value: new THREE.Vector3(...g) },
    uCenterGap: { value: centerGap },
    uSpark: { value: spark },
    uOpacity: { value: opacity },
    uTime: shared.uTime
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform vec3 uA, uB;
      uniform float uWidth;
      varying float vX, vT, vLen;
      void main() {
        vec3 A = (modelMatrix * vec4(uA, 1.0)).xyz;
        vec3 B = (modelMatrix * vec4(uB, 1.0)).xyz;
        vec3 P = mix(A, B, position.x);
        vec3 side = normalize(cross(normalize(B - A), normalize(cameraPosition - P)));
        P += side * position.y * uWidth;
        vX = position.y; vT = position.x; vLen = length(B - A);
        gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor, uGaps;
      uniform float uCenterGap, uSpark, uOpacity, uTime;
      varying float vX, vT, vLen;
      void main() {
        float core = exp(-vX * vX * 380.0);
        float glow = exp(-vX * vX * 44.0) * 0.2 + exp(-vX * vX * 6.0) * 0.035;
        float s = abs((vT - 0.5) * vLen);
        float mask = smoothstep(uCenterGap, uCenterGap + 0.05, s);
        mask *= smoothstep(0.05, 0.1, abs(s - uGaps.x)) * smoothstep(0.05, 0.1, abs(s - uGaps.y)) * smoothstep(0.05, 0.1, abs(s - uGaps.z));
        mask = max(mask, step(s, uCenterGap) * 0.25);
        float ends = smoothstep(0.0, 0.07, vT) * smoothstep(1.0, 0.93, vT);
        float flicker = 0.9 + 0.1 * sin(uTime * 41.0 + vT * 9.0);
        float run = (fract(vT - uTime * 0.23) - 0.5) * vLen;
        vec3 col = uColor * (core * 1.5 + glow) + vec3(1.0, 0.8, 0.7) * core * (1.2 + exp(-run * run) * 2.5 * uSpark);
        gl_FragColor = vec4(col * mask * ends * flicker * uOpacity, 1.0);
      }
    `
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

/* ---------------- embers, dust, bokeh ---------------- */

export function createMotes(shared, { count, seed, spread, size, color, color2 = color, alpha = 1, swirl = 0, soft = 0, rise = 0, bokeh = 0 }) {
  const rng = seededRng(seed);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) {
      positions[i * 3 + k] = (rng() * 2 - 1) * spread[k];
      seeds[i * 3 + k] = rng();
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uColor: { value: new THREE.Color(color) },
      uColor2: { value: new THREE.Color(color2) },
      uBokeh: { value: bokeh },
      uSize: { value: size },
      uAlpha: { value: alpha },
      uSwirl: { value: swirl },
      uSoft: { value: soft },
      uRise: { value: rise },
      uHalf: { value: spread[1] }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform vec3 uRayO, uRayD;
      uniform float uTime, uSize, uSwirl, uViewH, uCursorVel, uRise, uHalf, uBokeh, uFocus;
      varying float vA, vBlur, vMix;
      void main() {
        vec3 p = position;
        float a = uTime * uSwirl * (0.3 + aSeed.x);
        p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy;
        if (uRise > 0.0) p.y = mod(p.y + uHalf + uTime * uRise * (0.4 + aSeed.z), 2.0 * uHalf) - uHalf;
        p += 0.35 * vec3(sin(uTime * 0.4 + aSeed.x * 30.0), sin(uTime * 0.33 + aSeed.y * 30.0), sin(uTime * 0.27 + aSeed.z * 30.0));
        vec3 w = (modelMatrix * vec4(p, 1.0)).xyz;
        vec3 rel = w - uRayO;
        vec3 perp = rel - uRayD * max(dot(rel, uRayD), 0.0);
        float d = length(perp);
        w += perp / max(d, 1e-4) * exp(-d * d / 2.5) * (0.8 + uCursorVel * 2.0);
        vec4 mv = viewMatrix * vec4(w, 1.0);
        gl_Position = projectionMatrix * mv;
        float px = uSize * (0.35 + aSeed.y * aSeed.y * 1.6) * uViewH * projectionMatrix[1][1] * 0.5 / max(-mv.z, 0.1);
        float blur = 1.0 + min(abs(1.0 - uFocus / max(-mv.z, 0.1)) * uBokeh, 9.0);
        gl_PointSize = clamp(px * blur, 1.0, 90.0);
        // a blurred mote spreads the same light over more pixels
        vA = (0.45 + 0.55 * sin(uTime * (0.8 + aSeed.z * 2.0) + aSeed.x * 40.0)) * smoothstep(0.5, 4.0, -mv.z) / (0.7 + 0.3 * blur * blur);
        vBlur = clamp((blur - 1.0) / 2.0, 0.0, 1.0);
        vMix = fract(aSeed.x * 7.31 + aSeed.z * 3.17);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor, uColor2;
      uniform float uAlpha, uSoft;
      varying float vA, vBlur, vMix;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float disc = mix(1.0 - smoothstep(0.35, 1.0, d), pow(max(1.0 - d * d, 0.0), 1.4), uSoft);
        // out of focus, a mote becomes a flat lens disc with a slightly brighter rim
        float lens = (1.0 - smoothstep(0.72, 1.0, d)) * (0.75 + 0.45 * smoothstep(0.55, 0.95, d));
        gl_FragColor = vec4(mix(uColor, uColor2, vMix) * mix(disc, lens, vBlur) * vA * uAlpha, 1.0);
      }
    `
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

/* ---------------- red haze behind the ring ---------------- */

export function createHaze(shared) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uAmt: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uAmt;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * vec2(2.0, 2.0);
        float r = length(p);
        float n = hNoise(vec3(p * 3.0, uTime * 0.05)) * 0.65 + hNoise(vec3(p * 8.0, uTime * 0.08)) * 0.35;
        float cloud = exp(-r * r * 3.0) * (0.3 + n * n * 2.0);
        float heart = exp(-r * r * 70.0);
        vec3 col = vec3(0.1, 0.014, 0.022) * cloud + vec3(0.1, 0.008, 0.005) * heart;
        gl_FragColor = vec4(col * uAmt * smoothstep(1.0, 0.6, r), 1.0);
      }
    `
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(76, 56), mat);
  mesh.position.z = -6;
  mesh.renderOrder = -1;
  return mesh;
}
