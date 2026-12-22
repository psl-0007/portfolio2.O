/* Chapter 02 (Memory): a fallen carved head in a grass field, watched by a scan monitor. */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createMotes, createRockGeometry, createRockMaterial } from './hero.js';
import { clamp, damp, seededRng } from './math.js';

const HEAD_AT = new THREE.Vector2(1.2, 0.4);
const SCREEN_AT = new THREE.Vector3(-4.4, 2.5, 1.2);

const groundHeight = (x, z) =>
  1.3 * Math.exp(-(x * x + z * z) / 38) +
  Math.sin(x * 0.27 + 1.3) * Math.cos(z * 0.31) * 0.24 +
  Math.sin(x * 0.9 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4) * 0.07 -
  0.2;

/* ---------------- carved head ---------------- */

const spot = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);

/** Non-indexed position + normal only, so differently built parts can be merged. */
function asPart(geo, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const out = geo.index ? geo.toNonIndexed() : geo;
  out.deleteAttribute('uv');
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
  out.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), q, new THREE.Vector3(...scale)));
  return out;
}

function deform(geo, fn) {
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  const merged = mergeVertices(geo);
  const pos = merged.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    fn(v.fromBufferAttribute(pos, i));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  merged.computeVertexNormals();
  return merged;
}

const chip = (v) => Math.sin(v.x * 17 + v.y * 5) * Math.sin(v.y * 19 - v.z * 7) * Math.sin(v.z * 15 + v.x * 3);

function faceGeometry() {
  return deform(new THREE.IcosahedronGeometry(1, 40), (v) => {
    v.normalize();
    const front = clamp(v.z * 2.2, 0, 1);
    v.set(v.x * 0.64, v.y * 0.82, v.z * 0.66);
    const { x, y } = v;
    const ax = Math.abs(x);
    const relief =
      0.2 * spot(x, y, 0, 0.0, 0.085, 0.2) + // nose bridge
      0.09 * spot(ax, y, 0.08, -0.13, 0.07, 0.06) + // nostrils
      0.1 * spot(ax, y, 0.22, 0.25, 0.22, 0.055) - // brow
      0.11 * spot(ax, y, 0.25, 0.13, 0.13, 0.085) + // sockets
      0.075 * spot(ax, y, 0.25, 0.12, 0.085, 0.038) + // eyes
      0.08 * spot(x, y, 0, -0.27, 0.17, 0.032) - // upper lip
      0.07 * spot(x, y, 0, -0.325, 0.2, 0.018) + // mouth
      0.065 * spot(x, y, 0, -0.38, 0.13, 0.034) + // lower lip
      0.04 * spot(ax, y, 0.36, -0.08, 0.15, 0.13); // cheeks
    v.z += relief * front;
    v.multiplyScalar(1 + chip(v) * 0.012);
  });
}

function beardGeometry() {
  return deform(new THREE.BoxGeometry(1.16, 1.36, 0.5, 40, 44, 14), (v) => {
    const t = clamp(0.5 - v.y / 1.36, 0, 1); // 0 at the chin, 1 at the broken end
    v.x *= 1.04 - t * 0.2;
    const side = clamp(Math.abs(v.x) / 0.6, 0, 1);
    v.z *= 1 - side * side * 0.45;
    v.z += Math.sin(t * Math.PI * 6.5) * 0.022;
    if (t > 0.97) v.y += chip(v) * 0.14;
    v.multiplyScalar(1 + chip(v) * 0.014);
  });
}

/** The head as one stone geometry, plus the placements of its carved curls. */
function buildHead() {
  const parts = [
    asPart(faceGeometry()),
    asPart(beardGeometry(), { at: [0, -1.02, 0.28] }),
    asPart(new THREE.SphereGeometry(1, 48, 32), { at: [0, -0.16, -0.26], scale: [0.72, 0.8, 0.52] }),
    asPart(new THREE.CylinderGeometry(0.7, 0.66, 1.1, 64, 1), { at: [0, 0.98, -0.02] }),
    asPart(new THREE.SphereGeometry(0.7, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), {
      at: [0, 1.52, -0.02],
      scale: [1, 0.42, 1]
    }),
    asPart(new THREE.SphereGeometry(0.11, 20, 14), { at: [0, 1.86, -0.02] }),
    asPart(new THREE.CylinderGeometry(0.46, 0.56, 0.7, 40, 1), { at: [0, -1.55, -0.14] })
  ];

  // ribbed bands of the tall headdress
  [0.5, 0.69, 0.88, 1.07, 1.26, 1.45].forEach((y, i) => {
    parts.push(
      asPart(new THREE.TorusGeometry(0.71 + i * 0.006, i === 0 ? 0.085 : 0.056, 12, 72), {
        at: [0, y, -0.02],
        rot: [Math.PI / 2, 0, 0]
      })
    );
  });
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2;
    parts.push(
      asPart(new THREE.BoxGeometry(0.085, 0.24, 0.06), {
        at: [Math.sin(a) * 0.71, 1.6, Math.cos(a) * 0.71 - 0.02],
        rot: [0, a, 0]
      })
    );
  }
  for (const s of [-1, 1]) {
    parts.push(
      asPart(new THREE.SphereGeometry(1, 32, 24), { at: [s * 0.66, -0.34, -0.08], scale: [0.25, 0.64, 0.4] }),
      asPart(new THREE.TorusGeometry(0.11, 0.038, 10, 24), { at: [s * 0.66, 0.04, 0.1], rot: [0, Math.PI / 2, 0] }),
      asPart(new THREE.CylinderGeometry(0.03, 0.055, 0.3, 12), { at: [s * 0.72, -0.2, 0.14] }),
      asPart(new THREE.TorusGeometry(0.13, 0.034, 8, 20, Math.PI * 0.8), {
        at: [s * 0.13, -0.33, 0.65],
        rot: [0, 0, s > 0 ? 0.25 : Math.PI - 0.25 - Math.PI * 0.8]
      })
    );
  }

  const curls = [];
  const addCurl = (p, n, s, spin) => curls.push({ p: new THREE.Vector3(...p), n: new THREE.Vector3(...n).normalize(), s, spin });
  [-0.57, -0.81, -1.05, -1.29, -1.53].forEach((y, row) => {
    const t = clamp(0.5 - (y + 1.02) / 1.36, 0, 1);
    const width = 1.16 * (1.04 - t * 0.2);
    const n = Math.round(width / 0.19);
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * width * 0.96;
      const side = Math.abs(x) / 0.6;
      const z = 0.28 + 0.25 * (1 - side * side * 0.45) + Math.sin(t * Math.PI * 6.5) * 0.022;
      addCurl([x, y, z + 0.012], [x * 0.7, 0, 1], 1.1, i * 1.7 + row);
    }
  });
  for (const s of [-1, 1]) {
    for (let row = 0; row < 6; row++) {
      const y = 0.08 - row * 0.19;
      for (const z of [-0.24, -0.04, 0.16]) addCurl([s * (0.9 - Math.abs(y + 0.34) * 0.16), y, z], [s, 0, z], 0.92, row + z * 9);
    }
  }
  for (let i = 0; i < 11; i++) addCurl([(i - 5) * 0.115, 0.4 - Math.abs(i - 5) * 0.012, 0.64 - Math.abs(i - 5) * 0.045], [(i - 5) * 0.16, 0, 1], 0.62, i);

  // flat spiral, the way carved hair curls are cut
  const spiral = Array.from({ length: 48 }, (_, i) => {
    const t = i / 47;
    const a = t * Math.PI * 4.6;
    const r = 0.08 * (1 - t * 0.82);
    return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, t * 0.045);
  });
  const curlGeometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiral), 56, 0.026, 6, false);

  return { geometry: mergeGeometries(parts), curls, curlGeometry };
}

function curlMesh(head, material) {
  const mesh = new THREE.InstancedMesh(head.curlGeometry, material, head.curls.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const z = new THREE.Vector3(0, 0, 1);
  head.curls.forEach((c, i) => {
    q.setFromUnitVectors(z, c.n).multiply(spin.setFromAxisAngle(z, c.spin));
    mesh.setMatrixAt(i, m.compose(c.p, q, s.setScalar(c.s)));
  });
  return mesh;
}

/* ---------------- broken fragments ---------------- */

function columnDrum(radius, length) {
  return deform(new THREE.CylinderGeometry(radius, radius, length, 96, 20), (v) => {
    const r = Math.hypot(v.x, v.z);
    if (r > radius * 0.5) {
      const groove = Math.max(0, Math.cos(Math.atan2(v.z, v.x) * 18)) ** 0.6;
      const k = (r - groove * 0.03) / r;
      v.x *= k;
      v.z *= k;
    }
    if (Math.abs(v.y) > length / 2 - 0.02) v.y += chip(v) * 0.13;
  });
}

function reliefSlab() {
  return deform(new THREE.BoxGeometry(1.9, 1.0, 0.22, 96, 56, 2), (v) => {
    if (v.z > 0.05) {
      const row = Math.floor((v.y + 0.5) / 0.25);
      const t = (v.y + 0.5) / 0.25 - row;
      v.z += Math.abs(Math.sin((v.x * 7 + row * 0.5) * Math.PI)) ** 0.35 * clamp(t / 0.6, 0, 1) * 0.055 - 0.02;
    }
    if (v.x > 0.6) v.x -= Math.max(0, chip(v)) * 0.34;
    v.x += chip(v) * 0.03;
  });
}

/* ---------------- grass ---------------- */

function createGrass(shared, { tufts = 2100, perTuft = 12, seed = 202 }) {
  const rng = seededRng(seed);
  const rows = 6;
  const positions = [];
  const index = [];
  for (let i = 0; i < rows; i++) {
    const y = i / (rows - 1);
    const w = (1 - y * y) * 0.9 + 0.1;
    positions.push(-w, y, 0, w, y, 0);
    if (i < rows - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(index);

  const roots = new Float32Array(tufts * perTuft * 4);
  const data = new Float32Array(tufts * perTuft * 3);
  let n = 0;
  for (let t = 0; t < tufts; t++) {
    let cx = 0;
    let cz = 0;
    for (let tries = 0; tries < 20; tries++) {
      const a = rng() * Math.PI * 2;
      const r = 0.8 + rng() ** 0.8 * 19;
      cx = Math.cos(a) * r;
      cz = Math.sin(a) * r;
      if (Math.hypot(cx - HEAD_AT.x, cz - HEAD_AT.y) > 2.2) break;
    }
    const size = 0.75 + rng() * 0.5;
    for (let b = 0; b < perTuft; b++) {
      const a = rng() * Math.PI * 2;
      const spread = Math.sqrt(rng()) * 0.3 * size;
      const x = cx + Math.cos(a) * spread;
      const z = cz + Math.sin(a) * spread;
      roots.set([x, groundHeight(x, z) - 0.04, z, (0.36 + rng() * 0.8) * size], n * 4);
      data.set([a + (rng() - 0.5) * 0.8, 0.15 + (spread / 0.3) * 0.5 + rng() * 0.15, rng()], n * 3);
      n++;
    }
  }
  geo.setAttribute('aRoot', new THREE.InstancedBufferAttribute(roots, 4));
  geo.setAttribute('aData', new THREE.InstancedBufferAttribute(data, 3));
  geo.instanceCount = n;

  const mat = new THREE.ShaderMaterial({
    fog: true,
    side: THREE.DoubleSide,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      ...shared,
      uGlowPos: { value: new THREE.Vector3() }
    },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec4 aRoot;
      attribute vec3 aData;
      uniform vec3 uRayO, uRayD;
      uniform float uTime, uCursorVel;
      varying float vY, vSeed, vSide;
      varying vec3 vWorld;
      void main() {
        float h = aRoot.w, y = position.y;
        vec2 dir = vec2(sin(aData.x), cos(aData.x));
        vec3 p = vec3(cos(aData.x), 0.0, -sin(aData.x)) * position.x * 0.026;
        p.y += y * h * (1.0 - aData.y * aData.y * y * 0.35);
        p.xz += dir * y * y * h * aData.y;
        vec3 base = (modelMatrix * vec4(aRoot.xyz, 1.0)).xyz;
        float ph = dot(base.xz, vec2(0.62, 0.39));
        float wind = sin(uTime * 1.3 + ph) * 0.09 + sin(uTime * 2.7 + ph * 1.7 + aData.z * 6.0) * 0.04;
        p.x += wind * y * y * h;
        vec3 w = (modelMatrix * vec4(p + aRoot.xyz, 1.0)).xyz;
        // the cursor parts the blades
        vec3 rel = base + vec3(0.0, h * 0.6, 0.0) - uRayO;
        vec3 perp = rel - uRayD * max(dot(rel, uRayD), 0.0);
        float d = length(perp);
        w += perp * exp(-d * d / 2.6) * 1.1 * (0.45 + uCursorVel * 1.3) * y * y;
        vY = y; vSeed = aData.z; vSide = position.x; vWorld = w;
        vec4 mvPosition = viewMatrix * vec4(w, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform vec3 uGlowPos;
      varying float vY, vSeed, vSide;
      varying vec3 vWorld;
      void main() {
        vec3 tip = mix(vec3(0.045, 0.075, 0.03), vec3(0.022, 0.055, 0.038), vSeed);
        vec3 col = mix(vec3(0.002, 0.004, 0.002), tip, vY) * (0.45 + fract(vSeed * 7.31));
        col *= 0.75 + 0.25 * abs(vSide);
        vec3 g = vWorld - uGlowPos;
        col += vec3(0.02, 0.16, 0.06) * exp(-dot(g, g) / 7.0) * vY;
        col += vec3(0.1, 0.34, 0.16) * pow(vY, 4.0) * step(0.82, vSeed) * 0.3;
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }
    `
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

/* ---------------- haze, monitor, hologram ---------------- */

/** Camera-facing soft glow that fades out before it reaches the ground. */
export function createGlow(shared, { at, width, height, color, floor }) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(...color) }, uFloor: { value: floor }, uTime: shared.uTime },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vH;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mv.xy += position.xy;
        vH = (inverse(viewMatrix) * mv).y;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uFloor, uTime;
      varying vec2 vUv;
      varying float vH;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float n = sin(p.x * 6.0 + uTime * 0.11) * sin(p.y * 9.0 - uTime * 0.07) + sin(p.x * 13.0 - p.y * 7.0 + uTime * 0.09) * 0.5;
        float a = exp(-dot(p, p) * 3.2) * (0.82 + 0.18 * n) * smoothstep(1.0, 0.55, length(p));
        a *= smoothstep(uFloor - 1.0, uFloor + 3.0, vH);
        gl_FragColor = vec4(uColor * a, 1.0);
      }
    `
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.position.set(...at);
  mesh.frustumCulled = false;
  return mesh;
}

function drawScan(ctx, t, glitch) {
  ctx.clearRect(0, 0, 1024, 660);
  ctx.strokeStyle = 'rgba(80,255,140,0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= 1024; x += 32) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 660);
  }
  for (let y = 0; y <= 660; y += 32) {
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(120,255,170,0.9)';
  ctx.fillStyle = 'rgba(140,255,180,0.95)';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 996, 632);
  ctx.font = '500 26px "Geist", sans-serif';
  ctx.fillText('ARTEFACT_SCAN // LMS-01', 34, 54);
  ctx.fillText('SIGNAL ▲ THREAD LINKED', 34, 470);
  ctx.font = '400 18px "Geist", sans-serif';
  [
    'ORIGIN   NIMRUD · 865 BCE',
    'MATERIAL GYPSUM ALABASTER',
    `DENSITY  ${(2.31 + Math.sin(t) * 0.02).toFixed(3)} g/cm³`,
    `MESH     ${(918204 + (Math.floor(t * 71) % 999)).toLocaleString('en-US')} pts`,
    `MATCH    ${(96.4 + Math.sin(t * 0.7) * 1.2).toFixed(1)}%`
  ].forEach((line, i) => ctx.fillText(line, 34, 96 + i * 28));
  for (let i = 0; i < 48; i++) {
    const h = 10 + Math.abs(Math.sin(i * 0.7 + t * 2.1) * 60 + Math.sin(i * 1.9 - t) * 30) * (1 + glitch);
    ctx.fillRect(34 + i * 9, 620 - h, 5, h);
  }
  const done = (t * 0.4) % 1;
  ctx.beginPath();
  ctx.arc(880, 150, 70, -Math.PI / 2, -Math.PI / 2 + done * Math.PI * 2);
  ctx.stroke();
  ctx.font = '500 30px "Geist", sans-serif';
  ctx.fillText(`${Math.floor(done * 100)}%`, 852, 162);
}

const UV_WORLD_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

function createMonitor(shared, head) {
  const group = new THREE.Group();
  group.position.copy(SCREEN_AT);
  group.rotation.y = 0.75;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.86, 1.86, 0.07),
    new THREE.MeshStandardMaterial({ color: '#0b0f0c', roughness: 0.35, metalness: 0.6 })
  );
  body.position.z = -0.05;
  body.castShadow = true;
  group.add(body);

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 660;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  drawScan(ctx, 0, 0);

  const glitch = { value: 0 };
  group.add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 1.74),
      new THREE.ShaderMaterial({
        uniforms: { map: { value: texture }, uGlitch: glitch, uTime: shared.uTime },
        vertexShader: UV_WORLD_VERT,
        fragmentShader: /* glsl */ `
          uniform sampler2D map;
          uniform float uGlitch, uTime;
          varying vec2 vUv;
          void main() {
            vec2 uv = vUv;
            float row = floor(uv.y * 60.0);
            uv.x += (fract(sin(row * 91.7 + floor(uTime * 15.0) * 7.3) * 43758.5) - 0.5) * 0.09 * uGlitch * step(0.7, fract(row * 0.37));
            vec4 t = texture2D(map, uv);
            float scan = 0.8 + 0.2 * sin(vUv.y * 500.0 + uTime * 4.0);
            vec3 base = vec3(0.006, 0.035, 0.015) * (0.6 + 0.8 * smoothstep(0.9, 0.2, length(vUv - 0.5)));
            gl_FragColor = vec4((base + vec3(0.35, 1.0, 0.55) * t.rgb * t.a * 0.9) * scan, 1.0);
          }
        `
      })
    )
  );

  // hologram of the head, floating in front of the screen
  const holoMat = new THREE.ShaderMaterial({
    uniforms: { uGlitch: glitch, uTime: shared.uTime },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uGlitch, uTime;
      varying vec3 vN, vWorld, vObj;
      void main() {
        vec3 p = position;
        vec3 n = normal;
        #ifdef USE_INSTANCING
          p = (instanceMatrix * vec4(p, 1.0)).xyz;
          n = mat3(instanceMatrix) * n;
        #endif
        float band = floor(p.y * 9.0 + uTime * 11.0);
        p.x += uGlitch * (fract(sin(band * 12.9898) * 43758.5) - 0.5) * 0.35;
        vObj = p;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vWorld = w.xyz;
        vN = normalize(mat3(modelMatrix) * n);
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vN, vWorld, vObj;
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vWorld))), 1.6);
        float scan = 0.55 + 0.45 * sin(vObj.y * 90.0 - uTime * 5.0);
        float sweep = smoothstep(0.08, 0.0, abs(fract(vObj.y * 0.3 - uTime * 0.18) - 0.5) - 0.42);
        vec3 col = mix(vec3(0.05, 0.55, 0.22), vec3(0.75, 1.0, 0.8), fres) * (0.22 + fres * 1.7) * scan;
        gl_FragColor = vec4(col + vec3(0.3, 0.75, 0.45) * sweep * 0.22, 1.0);
      }
    `
  });
  const holo = new THREE.Group();
  holo.add(new THREE.Mesh(head.geometry, holoMat), curlMesh(head, holoMat));
  holo.scale.setScalar(0.34);
  holo.position.set(0.55, -0.03, 0.34);
  group.add(holo);

  const cone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.05, 0.9, 40, 1, true),
    new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: UV_WORLD_VERT,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float a = pow(1.0 - vUv.y, 1.4) * (0.55 + 0.45 * sin(vUv.x * 60.0 + uTime * 3.0));
          gl_FragColor = vec4(vec3(0.2, 1.0, 0.45) * a * 0.16, 1.0);
        }
      `
    })
  );
  cone.position.set(0.55, -0.95, 0.34);
  group.add(cone);

  const flare = createGlow(shared, { at: [0.55, 0.05, 0.5], width: 2.4, height: 2.0, color: [0.05, 0.3, 0.11], floor: -1e4 });
  group.add(flare);

  return { group, holo, glitch, ctx, texture };
}

/* ---------------- ground edge ---------------- */

/**
 * The ground is a square plane. This dissolves it into a ragged island so its straight
 * edges never show. The fade is dithered, which keeps the plane opaque (depth, shadows and
 * depth of field still work) while the glow behind comes through gradually.
 */
export function featherIntoIsland(material, radius) {
  const build = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    build.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPlot;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvPlot = position.xz / ${radius.toFixed(1)};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPlot;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        {
          float rim = 0.66 + hNoise(vec3(vPlot * 3.5, 4.0)) * 0.3 + hNoise(vec3(vPlot * 13.0, 9.0)) * 0.07;
          float keep = 1.0 - smoothstep(rim - 0.22, rim, length(vPlot));
          if (keep <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
        }`
      );
  };
  material.customProgramCacheKey = () => `island-${radius}`;
  return material;
}

/* ---------------- assembly ---------------- */

export function populateMemory(stage, { shared, basaltMat }) {
  const rng = seededRng(202);
  const add = (...objects) => stage.group.add(...objects);
  const solid = (mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const stone = createRockMaterial({ color: '#636456', roughness: 0.93, metalness: 0.02, tone: [0.45, 1.0], bump: 0.8 });
  const rubbleMat = createRockMaterial({ color: '#2f322b', roughness: 0.94, metalness: 0.02, tone: [0.5, 0.95] });
  const soil = createRockMaterial({ color: '#10130e', roughness: 0.98, metalness: 0, tone: [0.3, 1.4], bump: 0.6 });

  const groundGeo = new THREE.PlaneGeometry(70, 70, 180, 180);
  groundGeo.rotateX(-Math.PI / 2);
  const gp = groundGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) gp.setY(i, groundHeight(gp.getX(i), gp.getZ(i)));
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, featherIntoIsland(soil, 35));
  ground.receiveShadow = true;
  add(ground);

  // rubble, instanced in a handful of shapes
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (let v = 0; v < 6; v++) {
    const mesh = solid(new THREE.InstancedMesh(createRockGeometry(600 + v * 13, { detail: 4, cuts: 11, scale: [1, 0.78, 1] }), rubbleMat, 75));
    for (let i = 0; i < mesh.count; i++) {
      const a = rng() * Math.PI * 2;
      const r = rng() ** 0.7 * 9;
      p.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      p.y = groundHeight(p.x, p.z) + 0.02;
      q.setFromEuler(e.set(rng() * 0.7, rng() * 6.28, rng() * 0.7));
      mesh.setMatrixAt(i, m.compose(p, q, s.setScalar(0.05 + rng() ** 3 * 0.45)));
    }
    add(mesh);
  }

  const place = (geo, x, z, lift, rot, scale = 1) => {
    const mesh = solid(new THREE.Mesh(geo, stone));
    mesh.position.set(x, groundHeight(x, z) + lift, z);
    mesh.rotation.set(...rot);
    mesh.scale.setScalar(scale);
    add(mesh);
  };
  place(columnDrum(0.34, 1.3), -2.6, 3.4, 0.3, [0.1, 0.7, Math.PI / 2 - 0.15]);
  place(columnDrum(0.3, 0.9), 3.8, -2.4, 0.4, [0.05, 0.2, 0.08]);
  place(reliefSlab(), 3.4, 2.6, 0.35, [-1.15, 0.5, 0.25]);
  place(reliefSlab(), -3.9, -1.2, 0.3, [-1.3, -0.4, -0.12], 0.7);

  const head = buildHead();
  const statue = new THREE.Group();
  statue.add(solid(new THREE.Mesh(head.geometry, stone)), solid(curlMesh(head, stone)));
  statue.scale.setScalar(1.4);
  statue.position.set(HEAD_AT.x, groundHeight(HEAD_AT.x, HEAD_AT.y) + 1.05, HEAD_AT.y);
  statue.rotation.set(-0.95, 0.42, -0.48, 'YXZ');
  add(statue);

  const grass = createGrass(shared, {});
  add(grass);

  // dark boulders hanging in the air
  const floaters = [
    [-5.4, 8.8, -4.6, 1.3, 61],
    [3.8, 8.8, -1.2, 1.6, 62],
    [0.4, 11, -4.5, 1.05, 63],
    [-6.5, 9.5, 2.5, 0.7, 64]
  ].map(([x, y, z, size, seed]) => {
    const mesh = new THREE.Mesh(createRockGeometry(seed, { detail: 14, cuts: 10, scale: [1.2, 0.85, 1] }), basaltMat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(size);
    mesh.rotation.set(rng() * 6, rng() * 6, rng() * 6);
    add(mesh);
    return { mesh, base: mesh.position.clone(), rot: mesh.rotation.clone(), phase: rng() * 10, push: 0 };
  });

  const monitor = createMonitor(shared, head);
  add(monitor.group);

  const floor = stage.origin.y;
  add(
    createGlow(shared, { at: [0.8, 3.0, -9], width: 46, height: 26, color: [0.001, 0.05, 0.012], floor }),
    createGlow(shared, { at: [0.6, 2.6, -4.5], width: 15, height: 10, color: [0.003, 0.085, 0.022], floor }),
    createGlow(shared, { at: [-5.2, 2.7, 0.2], width: 7, height: 5.5, color: [0.004, 0.06, 0.02], floor })
  );

  const spores = createMotes(shared, { count: 1500, seed: 51, spread: [12, 5.5, 10], size: 0.038, color: '#45b56c', alpha: 0.9, soft: 0.4 });
  spores.position.y = 4.5;
  const bokeh = createMotes(shared, { count: 260, seed: 53, spread: [13, 5, 11], size: 0.2, color: '#4cc474', alpha: 0.34, soft: 0.7 });
  bokeh.position.y = 4.5;
  const rising = createMotes(shared, { count: 380, seed: 52, spread: [1.1, 2, 1.1], size: 0.026, color: '#6dff9a', alpha: 0.9, soft: 0.3, rise: 0.55 });
  rising.position.set(SCREEN_AT.x, 2.4, SCREEN_AT.z);
  add(spores, bokeh, rising);

  // moonlight from above right, with real shadows
  const key = new THREE.DirectionalLight('#dcffe4', 1.8);
  key.position.set(16, 20, 5);
  key.target.position.set(0, 1, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = key.shadow.camera.bottom = -11;
  key.shadow.camera.right = key.shadow.camera.top = 11;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 60;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  add(key, key.target);
  for (const [color, intensity, distance, at] of [
    ['#c8ffd4', 110, 36, [2.5, 11, 3]],
    ['#35ff74', 320, 30, [-1.5, 8, -10]],
    ['#4dff88', 45, 14, [-3.6, 2.6, 2.4]]
  ]) {
    const light = new THREE.PointLight(color, intensity, distance);
    light.position.set(...at);
    add(light);
  }

  stage.thread.push(
    stage.w(-9, 26, 12),
    stage.w(-5.2, 7, 2.2),
    stage.w(-4.4, 3.5, 1.2),
    stage.w(-4.3, 1.4, 1.25),
    stage.w(-2.8, 1.25, 3.2),
    stage.w(1.8, 1.2, 4.6),
    stage.w(6.5, 1.5, 2.2),
    stage.w(12, 3.5, -8)
  );

  const world = new THREE.Vector3();
  const away = new THREE.Vector3();
  const rayDistance = (object, ray) => {
    object.getWorldPosition(world);
    away.copy(world).sub(ray.origin);
    const along = Math.max(away.dot(ray.direction), 0);
    return away.addScaledVector(ray.direction, -along).length();
  };
  monitor.group.getWorldPosition(grass.material.uniforms.uGlowPos.value);

  let scanTick = 0;
  let glitch = 0;
  stage.onUpdate(({ t, dt, raycaster, input }) => {
    for (const f of floaters) {
      const d = rayDistance(f.mesh, raycaster.ray);
      f.push = damp(f.push, Math.exp(-(d * d) / 8) * (0.7 + input.energy * 1.5), 3, dt);
      f.mesh.position.y = f.base.y + Math.sin(t * 0.35 + f.phase) * 0.35 + f.push * 0.8;
      f.mesh.rotation.set(f.rot.x + t * 0.03 + f.push * 0.3, f.rot.y + t * 0.05, f.rot.z);
    }
    const d = rayDistance(monitor.group, raycaster.ray);
    glitch = damp(glitch, clamp(Math.exp(-(d * d) / 3) * (0.3 + input.energy * 2), 0, 1), 6, dt);
    monitor.glitch.value = glitch;
    monitor.holo.rotation.y = t * 0.35 + input.ndc.x * 0.6;
    monitor.holo.rotation.x = -input.ndc.y * 0.2;
    scanTick -= dt;
    if (scanTick <= 0) {
      scanTick = 0.1;
      drawScan(monitor.ctx, t, glitch);
      monitor.texture.needsUpdate = true;
    }
  });
}
