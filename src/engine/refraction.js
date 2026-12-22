/* Chapter 03 (Refraction): a glass frame standing in tall grass on a rock mound, out on open dunes. */
import * as THREE from 'three';
import { createMotes, createRockGeometry, createRockMaterial, valueNoise3 } from './hero.js';
import { createGlow, featherIntoIsland } from './memory.js';
import { seededRng } from './math.js';

const noise = valueNoise3(33);
const fbm = (x, y, z, octaves) => {
  let sum = 0;
  for (let i = 0, amp = 0.5, f = 1; i < octaves; i++, amp *= 0.5, f *= 2) sum += noise(x * f, y * f, z * f) * amp;
  return sum;
};

/** Rolling dunes with a low mound in the middle for the frame to stand on. */
const groundHeight = (x, z) =>
  fbm(x * 0.045, 0.3, z * 0.045, 4) * 2.2 +
  fbm(x * 0.22, 1.7, z * 0.22, 3) * 0.35 +
  0.9 * Math.exp(-(x * x + z * z) / 26) -
  0.4;

/* The rock mound: x, lift above the ground, z, scale. */
const MOUND = [
  [0, 0.9, 0, 1.9],
  [-1.9, 0.6, 0.6, 1.3],
  [1.8, 0.55, 0.4, 1.35],
  [0.6, 0.5, 1.9, 1.1],
  [-0.9, 0.45, -1.7, 1.2],
  [1.4, 0.4, -1.5, 1],
  [-2.9, 0.3, -0.6, 0.9],
  [2.9, 0.25, 1.4, 0.8],
  [-0.4, 1.8, 0.1, 1.1],
  [0.9, 1.6, -0.4, 0.9],
  [-2.4, 0.2, 2.1, 0.7],
  [3.4, 0.2, -0.8, 0.75],
  [-1.3, 1.3, -0.3, 0.85],
  [0.2, 0.3, -3.1, 0.9]
];

/* ---------------- grass ---------------- */

/** One blade, one unit tall and wide: it narrows to a point and bows forward. */
function bladeGeometry(segments = 7) {
  const positions = [];
  const index = [];
  for (let i = 0; i <= segments; i++) {
    const y = i / segments;
    const half = 0.5 * (1 - y ** 1.5);
    const z = y * y * 0.24;
    if (i < segments) positions.push(-half, y, z, half, y, z);
    else positions.push(0, y, z);
  }
  for (let i = 0; i < segments - 1; i++) {
    const e = i * 2;
    index.push(e, e + 1, e + 2, e + 1, e + 3, e + 2);
  }
  const e = (segments - 1) * 2;
  index.push(e, e + 1, e + 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(index);
  return geo;
}

function createGrass(stage, shared, rocks, { count = 11000, seed = 91 }) {
  const rng = seededRng(seed);

  // the same lights as the stage, worked out per vertex in the grass shader
  const lights = [
    { at: stage.w(1.5, 7, -9), color: new THREE.Color('#ff4a16').multiplyScalar(700), range: 34 },
    { at: stage.w(-5, 3.5, 6), color: new THREE.Color('#ff9a60').multiplyScalar(170), range: 22 },
    { at: stage.w(0.2, 3.2, 1.2), color: new THREE.Color('#ffb080').multiplyScalar(60), range: 8 }
  ];

  const material = new THREE.ShaderMaterial({
    fog: true,
    side: THREE.DoubleSide,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uRayO: shared.uRayO,
      uRayD: shared.uRayD,
      uTime: shared.uTime,
      uCursorVel: shared.uCursorVel,
      uLightPos: { value: lights.map((l) => l.at) },
      uLightCol: { value: lights.map((l) => l.color) },
      uLightRange: { value: lights.map((l) => l.range) },
      uBase: { value: new THREE.Color('#080504') },
      uTipA: { value: new THREE.Color('#5c2414') },
      uTipB: { value: new THREE.Color('#6e4a26') },
      uGlow: { value: new THREE.Color('#ff6a2a') }
    },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec4 aRoot;
      attribute float aVar;
      uniform vec3 uRayO, uRayD;
      uniform float uTime, uCursorVel;
      uniform vec3 uLightPos[3], uLightCol[3];
      uniform float uLightRange[3];
      varying float vY, vVar, vSide;
      varying vec3 vLight;
      void main() {
        vec3 base = (modelMatrix * vec4(aRoot.xyz, 1.0)).xyz;
        float hgt = aRoot.w;
        float kk = position.y * position.y;

        // the cursor parts the blades: nothing right on the ray, most a little way out
        vec3 rel = base + vec3(0.0, hgt * 0.6, 0.0) - uRayO;
        vec3 perp = rel - uRayD * max(dot(rel, uRayD), 0.0);
        float cd = length(perp);
        float push = cd * exp(-cd * cd / 2.6) * 1.6 * (0.45 + uCursorVel * 1.3);
        vec3 away = perp / max(cd, 1e-3);
        away.y = 0.0;

        // wind: two slow swells across the field and a flutter of each blade's own
        float ph = dot(base.xz, vec2(0.62, 0.39));
        vec3 wind = vec3(sin(uTime * 0.9 + ph) + 0.45 * sin(uTime * 1.9 + base.z * 0.7 + aVar * 6.28), 0.0,
                         cos(uTime * 0.7 + ph * 0.8) + 0.45 * sin(uTime * 2.3 + base.x * 0.6 + aVar * 3.1)) * 0.075;
        vec3 disp = (wind + away * push) * hgt * kk * 1.4;

        // when the camera is down among the blades, the ones around it lean out of the way
        vec3 toC = base - cameraPosition;
        float dC = length(toC.xz);
        float low = smoothstep(hgt * 1.3, hgt * 0.5, cameraPosition.y - base.y);
        float near = (1.0 - smoothstep(0.5, 0.6 + hgt * 1.4, dC)) * low;
        disp.xz += toC.xz / max(dC, 1e-3) * near * hgt * kk * 0.9;
        disp.y -= length(disp) * 0.45 * kk;

        vec3 w = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
        w = mix(w, base, near * 0.65) + disp;

        vLight = vec3(0.1, 0.035, 0.02);
        for (int i = 0; i < 3; i++) {
          float d = length(uLightPos[i] - w);
          float fade = clamp(1.0 - pow(d / uLightRange[i], 4.0), 0.0, 1.0);
          vLight += uLightCol[i] * fade * fade / max(d * d, 1.0) * 0.3183;
        }

        vY = position.y; vVar = aVar; vSide = position.x;
        vec4 mvPosition = viewMatrix * vec4(w, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform vec3 uBase, uTipA, uTipB, uGlow;
      varying float vY, vVar, vSide;
      varying vec3 vLight;
      void main() {
        vec3 tip = mix(uTipA, uTipB, vVar);
        vec3 albedo = mix(uBase, tip, smoothstep(0.0, 1.0, vY)) * (0.4 + fract(vVar * 7.31));
        albedo *= mix(0.15, 1.0, smoothstep(0.0, 0.55, vY));
        vec3 col = albedo * vLight;
        col += uGlow * 0.07 * pow(vY, 3.0) * (0.35 + 0.65 * vVar);
        col *= 0.8 + 0.4 * abs(vSide);
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }
    `
  });

  const geo = bladeGeometry();
  const mesh = new THREE.InstancedMesh(geo, material, count);
  const roots = new Float32Array(count * 4);
  const vary = new Float32Array(count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    // nearly half grow out of the rocks, the rest ring the mound, in uneven clumps
    for (let tries = 0; tries < 12; tries++) {
      if (rng() < 0.45) {
        const rock = rocks[Math.floor(rng() * rocks.length)];
        const a = rng() * Math.PI * 2;
        const r = Math.sqrt(rng()) * rock.size * 0.55;
        p.set(rock.x + Math.cos(a) * r, rock.top - 0.12 - (r / rock.size) * 0.35, rock.z + Math.sin(a) * r);
      } else {
        const a = rng() * Math.PI * 2;
        const r = 1.5 + rng() ** 0.6 * 5.5;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        p.set(x, groundHeight(x, z) - 0.03, z);
      }
      if (noise(p.x * 0.45, 5.5, p.z * 0.45) > -0.05) break;
    }
    const edge = Math.min(Math.max((Math.hypot(p.x, p.z) - 3) / 4, 0), 1);
    const height = (0.9 + rng() * 2.25) * (1 - rng() * edge * 0.6);
    const width = 0.052 * (0.7 + rng() * 0.6);
    e.set((rng() - 0.3) * 0.32, rng() * Math.PI * 2, (rng() - 0.5) * 0.19);
    mesh.setMatrixAt(i, m.compose(p, q.setFromEuler(e), s.set(width, height, height)));
    roots.set([p.x, p.y, p.z, height], i * 4);
    vary[i] = rng();
  }
  geo.setAttribute('aRoot', new THREE.InstancedBufferAttribute(roots, 4));
  geo.setAttribute('aVar', new THREE.InstancedBufferAttribute(vary, 1));
  mesh.frustumCulled = false;
  return mesh;
}

/* ---------------- glass frame ---------------- */

function roundedRect(path, x, y, w, h, r) {
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r);
  path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h);
  path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r);
  path.quadraticCurveTo(x, y, x + r, y);
  return path;
}

function createFrame(envMap) {
  const w = 2.7;
  const h = 4.5;
  const thick = 0.36;
  const shape = roundedRect(new THREE.Shape(), -w / 2, -h / 2, w, h, 0.06);
  shape.holes.push(roundedRect(new THREE.Path(), -w / 2 + thick, -h / 2 + thick, w - 2 * thick, h - 2 * thick, 0.03));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 4
  });
  geo.translate(0, 0, -0.16);
  geo.computeVertexNormals();

  const glass = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.03,
    metalness: 0,
    transmission: 1,
    thickness: 0.5,
    ior: 1.5,
    dispersion: 6, // splits the edges into colour fringes
    attenuationColor: new THREE.Color('#ffe7dc'),
    attenuationDistance: 3,
    envMap,
    envMapIntensity: 1.1
  });

  const group = new THREE.Group();
  group.position.set(0.05, 4, 0.1);
  group.rotation.set(0, 0.18, -0.2);
  group.add(new THREE.Mesh(geo, glass));
  return group;
}

/* ---------------- assembly ---------------- */

export function populateRefraction(stage, { shared, envMap }) {
  const rng = seededRng(300);
  const add = (...objects) => stage.group.add(...objects);
  const solid = (mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const soil = createRockMaterial({
    color: '#241d1b',
    roughness: 0.95,
    metalness: 0,
    tone: [0.55, 0.85],
    bump: 1,
    grainFreq: [1.6, 9, 26],
    grainDepth: [0.06, 0.02, 0.006],
    pitting: 0
  });
  const stone = createRockMaterial({ color: '#4c4749', roughness: 0.82, metalness: 0.06, tone: [0.6, 0.8], bump: 1.1 });

  const groundGeo = new THREE.PlaneGeometry(150, 150, 220, 220);
  groundGeo.rotateX(-Math.PI / 2);
  const gp = groundGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) gp.setY(i, groundHeight(gp.getX(i), gp.getZ(i)));
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, featherIntoIsland(soil, 75));
  ground.receiveShadow = true;
  add(ground);

  const rocks = MOUND.map(([x, lift, z, size], i) => {
    const geo = createRockGeometry(700 + i, {
      detail: 14,
      cuts: 10,
      cutDepth: 0.5,
      cutJitter: 0.3,
      flat: 1,
      lumpiness: 0.6,
      scale: [1.15, 0.78, 1]
    });
    const mesh = solid(new THREE.Mesh(geo, stone));
    mesh.position.set(x, groundHeight(x, z) + lift * 0.6, z);
    mesh.scale.setScalar(size);
    mesh.rotation.set(rng() * 0.8, rng() * 6.28, rng() * 0.8);
    add(mesh);
    return { x, z, size, top: mesh.position.y + size * 0.62 };
  });

  // loose stones out on the dunes
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (let v = 0; v < 5; v++) {
    const geo = createRockGeometry(800 + v * 7, { detail: 6, cuts: 9, scale: [1.1, 0.75, 1] });
    const mesh = new THREE.InstancedMesh(geo, stone, 36);
    mesh.receiveShadow = true;
    for (let i = 0; i < mesh.count; i++) {
      const a = rng() * Math.PI * 2;
      const r = 6 + rng() ** 0.8 * 50;
      p.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      p.y = groundHeight(p.x, p.z) + 0.05;
      q.setFromEuler(e.set(rng() * 0.7, rng() * 6.28, rng() * 0.7));
      mesh.setMatrixAt(i, m.compose(p, q, s.setScalar(0.1 + rng() ** 3 * 0.85)));
    }
    add(mesh);
  }

  add(createGrass(stage, shared, rocks, {}));

  const frame = createFrame(envMap);
  add(frame);

  // low sun behind the frame, and mist lying along the horizon
  const open = -1e4;
  add(
    createGlow(shared, { at: [0, 2.5, -40], width: 34, height: 22, color: [0.42, 0.045, 0.005], floor: open }),
    createGlow(shared, { at: [0, 2.5, -40], width: 3, height: 3, color: [2.8, 0.95, 0.2], floor: open }),
    createGlow(shared, { at: [-19, 0.8, -24], width: 26, height: 7, color: [0.09, 0.012, 0.003], floor: open }),
    createGlow(shared, { at: [15, 0.6, -20], width: 24, height: 6, color: [0.08, 0.01, 0.003], floor: open }),
    createGlow(shared, { at: [-2, 0.4, -28], width: 34, height: 6, color: [0.07, 0.01, 0.002], floor: open })
  );

  const rising = createMotes(shared, { count: 900, seed: 61, spread: [9, 6, 9], size: 0.03, color: '#ff7a2a', color2: '#ffd08a', alpha: 2.2, soft: 0.35, rise: 0.55, bokeh: 4 });
  rising.position.y = 5.7;
  const drifting = createMotes(shared, { count: 900, seed: 62, spread: [11, 4.5, 11], size: 0.028, color: '#ffc49a', alpha: 0.9, soft: 0.35, bokeh: 5 });
  drifting.position.y = 3.5;
  const bokeh = createMotes(shared, { count: 60, seed: 63, spread: [13, 6, 13], size: 0.17, color: '#ff9a60', color2: '#ffd2b0', alpha: 0.36, soft: 0.7, bokeh: 3 });
  bokeh.position.y = 4.5;
  add(rising, drifting, bokeh);

  // warm key from the front left, with real shadows
  const key = new THREE.DirectionalLight('#ffb48a', 2.6);
  key.position.set(-36, 41, 56);
  key.target.position.set(0, 2, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = key.shadow.camera.bottom = -10;
  key.shadow.camera.right = key.shadow.camera.top = 10;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 160;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  add(key, key.target);
  for (const [color, intensity, distance, at] of [
    ['#ff4a16', 1100, 34, [1.5, 7, -9]],
    ['#ff9a60', 240, 22, [-5, 3.5, 6]],
    ['#ffb080', 60, 8, [0.2, 3.2, 1.2]]
  ]) {
    const light = new THREE.PointLight(color, intensity, distance);
    light.position.set(...at);
    add(light);
  }

  const throughPoint = (z) => new THREE.Vector3(0, 0, z).applyEuler(frame.rotation).add(frame.position);
  stage.throughPoint = throughPoint;
  const through = (z) => stage.w(throughPoint(z).toArray());
  stage.thread.push(
    stage.w(14, 3.5, 34),
    stage.w(6, 3.2, 18),
    through(9),
    through(4),
    through(0),
    through(-12),
    stage.w(-3, 8, -40)
  );

  return { frame };
}
