import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

import { CHAPTER_LOOKS, FRAME_TAGS, TICKER_MESSAGES, buildProjects } from '../data/content.js';
import { DofPass } from './dof.js';
import { CursorFlow } from './flow.js';
import { createBeam, createHaze, createMotes, createRockGeometry, createRockMaterial } from './hero.js';
import { populateMemory } from './memory.js';
import { populateRefraction } from './refraction.js';
import { FrameTags, WorkLabels } from '../ui/hud.js';
import { WorkModal } from '../ui/modal.js';
import { StoryTimeline, clamp, damp, lerp, seededRng, smoothstep } from './math.js';

const SHARED_UNIFORMS = {
  uTime: { value: 0 },
  uRayO: { value: new THREE.Vector3() },
  uRayD: { value: new THREE.Vector3(0, 0, -1) },
  uCursorVel: { value: 0 },
  uViewH: { value: 900 },
  uFocus: { value: 38 }
};

const CURSOR_AWAY_GLSL = /* glsl */ `
  uniform vec3 uRayO, uRayD;
  uniform float uTime, uCursorVel;
  vec3 cursorAway(vec3 p, out float dist, out float along) {
    vec3 v = p - uRayO;
    along = max(dot(v, uRayD), 0.0);
    vec3 perp = v - uRayD * along;
    dist = length(perp);
    return dist > 1e-4 ? perp / dist : vec3(0.0, 1.0, 0.0);
  }
`;

const CompositeShader = {
  uniforms: {
    tDiffuse: { value: null },
    tFlow: { value: null },
    uTime: { value: 0 },
    uCA: { value: 0.0036 },
    uGrain: { value: 0.075 },
    uVignette: { value: 0.62 },
    uSpeed: { value: 0 },
    uStreak: { value: 0 },
    uFilmic: { value: 0 },
    uStreakTint: { value: new THREE.Vector3(0.4, 1.0, 0.6) },
    uLift: { value: new THREE.Vector3() }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, tFlow;
    uniform float uTime, uCA, uGrain, uVignette, uSpeed, uStreak, uFilmic;
    uniform vec3 uLift, uStreakTint;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);
      vec2 dir = centered * (uCA * (0.6 + r2 * 2.4) + uSpeed * 0.006);

      vec3 flow = texture2D(tFlow, vUv).xyz;
      float ink = clamp(flow.z, 0.0, 1.0);
      vec2 warp = flow.xy * 0.095;
      vec2 uv = vUv - warp;

      float r = texture2D(tDiffuse, uv + dir - warp * 0.22).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, uv - dir + warp * 0.22).b;
      vec3 col = vec3(r, g, b);

      // horizontal lens streak off the brightest spots
      if (uStreak > 0.001) {
        vec3 streak = vec3(0.0);
        // jitter each pixel's taps so a thin bright line does not repeat as ghost copies
        float jitter = hash12(gl_FragCoord.xy) - 0.5;
        for (int i = 1; i <= 16; i++) {
          float k = float(i) * 0.75 + jitter * 0.75;
          vec2 o = vec2(k * k * 0.0019, 0.0);
          vec3 s = texture2D(tDiffuse, uv + o).rgb + texture2D(tDiffuse, uv - o).rgb;
          streak += max(s - 1.1, 0.0) * exp(-k * 0.3) * 0.75;
        }
        col += dot(streak, vec3(0.3, 0.6, 0.1)) * uStreakTint * uStreak * 0.12;
      }

      // filmic curve + gamma, blended in per chapter
      if (uFilmic > 0.001) {
        vec3 x = max(col, 0.0);
        vec3 film = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
        col = mix(col, pow(film, vec3(1.0 / 2.2)), uFilmic);
      }

      // liquid body: darker, faintly red, with an oil-film edge
      col *= 1.0 - ink * 0.5;
      col += vec3(0.055, 0.008, 0.014) * ink;
      col += (0.5 + 0.5 * cos(6.2831 * (ink * 1.6 + vec3(0.0, 0.33, 0.66)))) * ink * (1.0 - ink) * 0.11;

      col += uLift;
      // Film grain
      float n = (hash12(vUv * 1200.0 + fract(uTime) * 37.0) - 0.5) * uGrain;
      col += n;

      // Vignette
      float vig = 1.0 - smoothstep(0.28, 0.98, length(centered) * (1.1 + uVignette * 0.45));
      col *= mix(1.0, vig, uVignette);

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `
};

function createFacetedRockGeometry(seed, { detail = 3, amp = 0.18, scale = [1, 1, 1] } = {}) {
  const rng = seededRng(seed);
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  // Random plane cuts for sharp basalt facets
  const cuts = Array.from({ length: 8 }, () => ({
    n: new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(),
    d: 0.58 + rng() * 0.35
  }));

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = Math.sin(v.x * 3.7 + seed) * Math.cos(v.y * 4.1 - seed) * Math.sin(v.z * 3.3);
    v.multiplyScalar(1 + n * amp);
    for (const c of cuts) {
      const proj = v.dot(c.n);
      if (proj > c.d) v.addScaledVector(c.n, -(proj - c.d) * 0.72);
    }
    v.x *= scale[0];
    v.y *= scale[1];
    v.z *= scale[2];
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createHudTagMesh(lines, { w = 3.2, h = 0.52, width = 640, height = 104 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const draw = (nextLines) => {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(255, 62, 34, 0.08)';
    ctx.strokeStyle = 'rgba(255, 86, 52, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, width - 4, height - 4);
    ctx.fillStyle = 'rgba(255, 195, 175, 0.92)';
    ctx.font = '500 22px "Geist", monospace';
    nextLines.forEach((line, idx) => ctx.fillText(line, 18, 38 + idx * 34));
    tex.needsUpdate = true;
  };
  draw(lines);

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.userData.draw = draw;
  return mesh;
}

function createParticleField({ count = 1200, seed = 10, center = [0, 0, 0], spread = [20, 12, 20], size = 0.03, color = '#ffffff', speed = 0.35 }) {
  const rng = seededRng(seed);
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = center[0] + (rng() - 0.5) * 2 * spread[0];
    positions[i * 3 + 1] = center[1] + (rng() - 0.5) * 2 * spread[1];
    positions[i * 3 + 2] = center[2] + (rng() - 0.5) * 2 * spread[2];
    phases[i] = rng() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const uniforms = {
    uColor: { value: new THREE.Color(color) },
    uSize: { value: size * 650 },
    uSpeed: { value: speed },
    uAmt: { value: 1 },
    ...SHARED_UNIFORMS
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime, uSize, uSpeed;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * uSpeed + aPhase) * 0.45;
        p.x += cos(uTime * uSpeed * 0.7 + aPhase) * 0.25;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(uSize / max(-mv.z, 1.0), 1.0, 14.0);
        vAlpha = 0.45 + 0.55 * sin(uTime * 1.4 + aPhase * 3.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uAmt;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float soft = pow(1.0 - d * 2.0, 2.0);
        gl_FragColor = vec4(uColor * soft * vAlpha * uAmt, soft * vAlpha * uAmt);
      }
    `
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, uniforms };
}

class ChapterStage {
  constructor({ id, index, origin = [0, 0, 0], yaw = 0 }) {
    this.id = id;
    this.index = index;
    this.group = new THREE.Group();
    this.group.name = id;
    this.group.position.set(...origin);
    this.group.rotation.y = yaw;
    this.group.updateMatrixWorld(true);
    this.origin = this.group.position.clone();
    this.thread = [];
    this.updaters = [];
    this.hideCallbacks = [];
  }

  w(x, y, z) {
    if (Array.isArray(x)) [x, y, z] = x;
    return new THREE.Vector3(x, y, z).applyMatrix4(this.group.matrixWorld);
  }

  dir(x, y, z) {
    return new THREE.Vector3(x, y, z).transformDirection(this.group.matrixWorld);
  }

  onUpdate(fn) {
    this.updaters.push(fn);
  }

  onHide(fn) {
    this.hideCallbacks.push(fn);
  }

  update(ctx) {
    for (const fn of this.updaters) fn(ctx);
  }

  hide() {
    for (const fn of this.hideCallbacks) fn();
  }
}

function buildWorldLayout() {
  const center = new THREE.Vector3(0, 0, -160);
  const radius = 160;
  const arc = (deg, y) => {
    const rad = (deg * Math.PI) / 180;
    return [center.x + radius * Math.cos(rad), y, center.z + radius * Math.sin(rad)];
  };
  const yawTo = (a, b) => Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));

  const origin = arc(90, 0);
  const memory = arc(142, -65);
  const refraction = arc(194, -130);
  const work = arc(246, -195);
  const threshold = arc(304, -260);
  const network = arc(352, -315);

  return {
    origin,
    memory,
    refraction,
    work,
    threshold,
    network,
    originYaw: yawTo(origin, memory),
    memoryYaw: yawTo(origin, memory),
    refractionYaw: yawTo(memory, refraction),
    workYaw: yawTo(refraction, work),
    thresholdYaw: yawTo(work, threshold),
    networkYaw: yawTo(threshold, network)
  };
}

function buildOriginStage(layout, basaltMat) {
  const stage = new ChapterStage({
    id: 'origin',
    index: 0,
    origin: layout.origin,
    yaw: layout.originYaw
  });

  const rng = seededRng(100);
  const ringGroup = new THREE.Group();
  stage.group.add(ringGroup);

  const rockMat = createRockMaterial({
    color: '#6c6c71',
    roughness: 0.8,
    metalness: 0.06,
    tone: [0.62, 0.76],
    bump: 1.25,
    grainFreq: [3, 18, 44],
    grainDepth: [0.03, 0.02, 0.011],
    pitting: 0
  });
  const facets = { lumpiness: 0.45, chipping: 0.7, cutDepth: 0.5, cutJitter: 0.34, flat: 1 };
  const rocks = [];
  const addRock = (mesh, ang, spinRate, shard) => {
    ringGroup.add(mesh);
    rocks.push({
      mesh,
      base: mesh.position.clone(),
      rot: mesh.rotation.clone(),
      ang,
      spin: new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(spinRate),
      phase: rng() * 10,
      push: 0,
      shard
    });
  };

  const ringRadius = 6.3;
  // per-rock size and distance trim, anticlockwise from the right, so each silhouette matches the layout on screen
  const fit = [0.85, 1, 0.96, 0.88, 0.8, 0.82, 0.96, 1.1];
  const nudge = [-0.3, 0, 0, 0, 0.8, 0, -0.45, 0];
  for (let i = 0; i < 8; i++) {
    const ang = Math.PI / 8 + (Math.PI / 4) * i + (rng() - 0.5) * 0.16;
    const size = 1.75 + rng() * 0.85;
    const mesh = new THREE.Mesh(
      createRockGeometry(100 + i * 3, { ...facets, detail: 20, cuts: 11 + (i % 3), scale: [1.22, 0.8 + rng() * 0.22, 1] }),
      rockMat
    );
    const r = ringRadius + (rng() - 0.5) * 0.9 + nudge[i];
    mesh.position.set(Math.cos(ang) * r, Math.sin(ang) * r, 4.4 + (rng() - 0.5) * 0.8);
    mesh.rotation.set(rng() * 6.28, rng() * 6.28, rng() * 6.28);
    mesh.scale.setScalar(size * fit[i]);
    addRock(mesh, ang, 0.12, false);
  }

  // Loose pebbles drifting between and around the big rocks
  for (let i = 0; i < 14; i++) {
    const mesh = new THREE.Mesh(createRockGeometry(300 + i, { ...facets, detail: 6, cuts: 5 }), rockMat);
    mesh.scale.setScalar(0.08 + rng() * 0.22);
    const ang = rng() * Math.PI * 2;
    const r = ringRadius * (0.75 + rng() * 0.55);
    mesh.position.set(Math.cos(ang) * r, Math.sin(ang) * r, 2.2 + rng() * 2.4);
    mesh.rotation.set(rng() * 6, rng() * 6, 0);
    addRock(mesh, ang, 0.8, true);
  }

  // Crosshair beams with travelling sparks
  const reticle = new THREE.Group();
  stage.group.add(reticle);
  reticle.add(
    createBeam([0, -8.6, 0], [0, 8.6, 0], SHARED_UNIFORMS, { centerGap: 0.12, gaps: [2.2, 4.9] }),
    createBeam([-9.2, 0, 0], [9.2, 0, 0], SHARED_UNIFORMS, { centerGap: 0.12, gaps: [1.2, 3.6, 5.6] }),
    createBeam([-48, 0, -0.1], [48, 0, -0.1], SHARED_UNIFORMS, { width: 0.6, intensity: 0.55, spark: 0, opacity: 0.45 })
  );
  for (const [x, y, len] of [[0, 1.6, 0.34], [0, -1.6, 0.34], [1.6, 0, 0.34], [-1.6, 0, 0.34], [0, 3.1, 0.2], [0, -3.1, 0.2], [3.1, 0, 0.2], [-3.1, 0, 0.2]]) {
    const [dx, dy] = x === 0 ? [len, 0] : [0, len];
    reticle.add(createBeam([x - dx, y - dy, 0], [x + dx, y + dy, 0], SHARED_UNIFORMS, { width: 0.12, intensity: 2.6, spark: 0 }));
  }

  const hudTags = [
    createHudTagMesh(['SYSTEM_TARGET: ORIGIN', 'SECTOR 00 · 0x3F9A']),
    createHudTagMesh(['RANGE 14.20'], { w: 1.6, h: 0.3, width: 320, height: 60 }),
    createHudTagMesh(['THREAD_PROTOCOL: ACTIVE', 'LOCK ▲ 00.0%']),
    createHudTagMesh(['◢ ACQUIRING'], { w: 1.6, h: 0.3, width: 320, height: 60 })
  ];
  hudTags[0].position.set(-4.3, 0.55, 0.05);
  hudTags[1].position.set(3.3, 0.36, 0.05);
  hudTags[2].position.set(4.5, -0.55, 0.05);
  hudTags[3].position.set(-3.3, -0.36, 0.05);
  hudTags.forEach((h) => reticle.add(h));

  const haze = createHaze(SHARED_UNIFORMS);
  // extra embers that only come in once the story moves off the front page
  const chapterEmbers = createMotes(SHARED_UNIFORMS, { count: 2600, seed: 27, spread: [14, 10, 9], size: 0.085, color: '#ff5a3a', alpha: 0, swirl: 0.04, soft: 0.45 });
  stage.group.add(
    haze,
    chapterEmbers,
    createMotes(SHARED_UNIFORMS, { count: 1600, seed: 21, spread: [15, 11, 9], size: 0.068, color: '#ff6a44', color2: '#ffc4a8', alpha: 0.6, swirl: 0.03, soft: 0.35, bokeh: 5 }),
    createMotes(SHARED_UNIFORMS, { count: 800, seed: 24, spread: [12, 9, 8], size: 0.048, color: '#ffc2a0', color2: '#e4e0dc', alpha: 0.9, swirl: 0.05, bokeh: 5 }),
    createMotes(SHARED_UNIFORMS, { count: 1600, seed: 22, spread: [22, 14, 12], size: 0.062, color: '#c4d4dc', color2: '#a29a96', alpha: 0.55, bokeh: 5 }),
    createMotes(SHARED_UNIFORMS, { count: 60, seed: 23, spread: [16, 10, 16], size: 0.38, color: '#8fa6b4', color2: '#b0786c', alpha: 0.2, soft: 0.8, bokeh: 4 })
  );

  const addLight = (pos, color, intensity, distance) => {
    const light = new THREE.PointLight(color, intensity, distance);
    light.position.set(...pos);
    stage.group.add(light);
  };
  addLight([0, 0, 0.6], '#ff2410', 300, 24); // red core: rim-lights the inner faces
  addLight([4, 16, 10], '#b4ccd8', 1100, 80); // cool grey top key
  addLight([0, -16, -2], '#3d6b7b', 260, 48); // dim teal bounce from below

  stage.thread.push(
    stage.w(0, 140, 0),
    stage.w(0, 40, 0),
    stage.w(0, 9, 0),
    stage.w(0, 0, 0),
    stage.w(0, -9, 0),
    stage.w(0.5, -24, -3)
  );

  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  let hudTimer = 0;

  stage.onUpdate(({ t, dt, local, raycaster, input }) => {
    ringGroup.rotation.z = -0.5 + local * 0.9 + t * 0.012;
    ringGroup.rotation.y = Math.sin(t * 0.1) * 0.04;
    ringGroup.updateMatrixWorld();

    const ro = raycaster.ray.origin;
    const rd = raycaster.ray.direction;
    for (const r of rocks) {
      tmpA.copy(r.base).applyMatrix4(ringGroup.matrixWorld);
      tmpB.copy(tmpA).sub(ro);
      const along = Math.max(tmpB.dot(rd), 0);
      const dist = tmpB.addScaledVector(rd, -along).length();
      const pushTarget = Math.exp(-(dist * dist) / 6) * (0.6 + input.energy * 1.5);
      r.push = damp(r.push, pushTarget, 4, dt);
      const s = r.push * (r.shard ? 2.2 : 1.2);
      const bob = Math.sin(t * 0.4 + r.phase) * 0.12;
      r.mesh.position.set(
        r.base.x + Math.cos(r.ang) * s,
        r.base.y + Math.sin(r.ang) * s + bob,
        r.base.z + s * 0.6
      );
      r.mesh.rotation.set(r.rot.x + t * r.spin.x + r.push * 0.4, r.rot.y + t * r.spin.y, r.rot.z + t * r.spin.z);
    }

    const deeper = smoothstep(0.05, 0.45, local) * (1 - smoothstep(0.85, 1, local));
    haze.material.uniforms.uAmt.value = 1 - smoothstep(0.55, 0.95, local) + deeper * 2.6;
    chapterEmbers.material.uniforms.uAlpha.value = deeper * 0.75;

    reticle.position.x = damp(reticle.position.x, input.ndc.x * 0.45, 2.5, dt);
    reticle.position.y = damp(reticle.position.y, input.ndc.y * 0.35, 2.5, dt);

    hudTimer -= dt;
    if (hudTimer <= 0) {
      hudTimer = 0.12;
      const lock = clamp(local * 1.25, 0, 1);
      const rangeVal = (14.2 - lock * 14.2 + Math.abs(input.ndc.x) * 0.9).toFixed(2).padStart(5, '0');
      hudTags[1].userData.draw([`RANGE ${rangeVal}`]);
      hudTags[2].userData.draw([
        'THREAD_PROTOCOL: ACTIVE',
        `LOCK ▲ ${(lock * 100).toFixed(1).padStart(4, '0')}%`
      ]);
      hudTags[3].userData.draw([lock > 0.98 ? '◢ LOCKED' : '◢ ACQUIRING']);
    }
  });

  return stage;
}

function buildMemoryStage(layout, basaltMat) {
  const stage = new ChapterStage({ id: 'memory', index: 1, origin: layout.memory, yaw: layout.memoryYaw });
  populateMemory(stage, { shared: SHARED_UNIFORMS, basaltMat });
  return stage;
}

function buildRefractionStage(layout, envMap) {
  const stage = new ChapterStage({
    id: 'refraction',
    index: 2,
    origin: layout.refraction,
    yaw: layout.refractionYaw
  });
  const { frame: frameGroup } = populateRefraction(stage, { shared: SHARED_UNIFORMS, envMap });

  const frameTags = new FrameTags(FRAME_TAGS);
  const projVec = new THREE.Vector3();
  const screenVec = new THREE.Vector2();
  let yawLerp = 0;

  stage.onHide(() => frameTags.hide());
  stage.onUpdate(({ t, dt, input, camera, local }) => {
    yawLerp = damp(yawLerp, input.ndc.x * 0.05, 2, dt);
    frameGroup.rotation.z = -0.2 + yawLerp + Math.sin(t * 0.5) * 0.005;
    frameGroup.rotation.y = 0.18 + input.ndc.x * 0.04;
    frameGroup.updateMatrixWorld();

    const amt = smoothstep(0.2, 0.65, local) * (1 - smoothstep(0.88, 0.97, local));
    frameTags.update(
      (localAt, out2d) => {
        projVec.copy(localAt).applyMatrix4(frameGroup.matrixWorld).project(camera);
        if (projVec.z > 1 || Math.abs(projVec.x) > 0.92 || Math.abs(projVec.y) > 0.9) return false;
        out2d.set((projVec.x * 0.5 + 0.5) * window.innerWidth, (-projVec.y * 0.5 + 0.5) * window.innerHeight);
        return true;
      },
      amt,
      screenVec
    );
  });

  return stage;
}

function buildWorkStage(layout, basaltMat, projects, modal) {
  const stage = new ChapterStage({
    id: 'work',
    index: 3,
    origin: layout.work,
    yaw: layout.workYaw
  });

  const center = new THREE.Vector3(0, 3.4, 0);
  stage.center = center;

  const rng = seededRng(330);
  const orbitRocks = [];
  for (let i = 0; i < 42; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 7.5 + rng() * 18;
    const mesh = new THREE.Mesh(createFacetedRockGeometry(900 + i, { detail: 2, amp: 0.22 }), basaltMat);
    mesh.position.set(Math.cos(ang) * rad, -2 + rng() * 11, Math.sin(ang) * rad);
    mesh.scale.setScalar(0.2 + rng() * 0.85);
    mesh.rotation.set(rng() * 6, rng() * 6, rng() * 6);
    stage.group.add(mesh);
    orbitRocks.push({ mesh, ang, rad, y: mesh.position.y, speed: 0.025 + rng() * 0.03 });
  }

  // Central iridescent glowing core/egg
  const eggGroup = new THREE.Group();
  eggGroup.position.copy(center);
  const eggMat = new THREE.MeshPhysicalMaterial({
    color: '#1b1126',
    emissive: '#ff2b1a',
    emissiveIntensity: 0.38,
    roughness: 0.14,
    metalness: 0.1,
    clearcoat: 1,
    iridescence: 0.8,
    iridescenceIOR: 1.3
  });
  const eggMesh = new THREE.Mesh(new THREE.SphereGeometry(1.18, 48, 36), eggMat);
  eggMesh.scale.set(0.88, 1.15, 0.88);
  eggGroup.add(eggMesh);
  stage.group.add(eggGroup);

  // Orbiting 3D Work Cards
  const orbitRadius = 5.7;
  const yOffsets = [0.35, -0.3, 0.5, -0.15];
  const panels = [];
  const hitMeshes = [];
  const texLoader = new THREE.TextureLoader();

  projects.forEach((proj, idx) => {
    const ang = 0.6 + (idx / projects.length) * Math.PI * 2;
    const group = new THREE.Group();
    const basePos = new THREE.Vector3(
      Math.sin(ang) * orbitRadius,
      center.y + yOffsets[idx % yOffsets.length],
      Math.cos(ang) * orbitRadius
    );
    group.position.copy(basePos);
    group.lookAt(basePos.clone().multiplyScalar(2).setY(basePos.y));
    group.rotateY((idx % 2 ? -1 : 1) * 0.22);

    const frameMat = new THREE.MeshPhysicalMaterial({
      color: '#0b0a10',
      roughness: 0.18,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      iridescence: 0.35,
      emissive: new THREE.Color(proj.color),
      emissiveIntensity: 0.08
    });
    const frameMesh = new THREE.Mesh(new THREE.BoxGeometry(3.56, 2.04, 0.14), frameMat);
    frameMesh.userData.panel = idx;
    group.add(frameMesh);
    hitMeshes.push(frameMesh);

    const tex = texLoader.load(proj.media[0].src);
    tex.colorSpace = THREE.SRGBColorSpace;
    const faceMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.91),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    faceMesh.position.z = 0.075;
    faceMesh.userData.panel = idx;
    group.add(faceMesh);
    hitMeshes.push(faceMesh);

    stage.group.add(group);
    panels.push({
      proj,
      idx,
      group,
      base: basePos,
      baseRot: group.rotation.clone(),
      frameMat,
      ang,
      hover: 0,
      tiltX: 0,
      tiltY: 0,
      phase: rng() * 10
    });
  });

  stage.panels = panels;
  stage.shotS = [];
  stage.panelShot = (idx, { dist = 12.6, lead = 0.34, lift = 0.6, mix = 0.28 } = {}) => {
    const p = panels[idx];
    const a = p.ang + lead;
    return {
      pos: [Math.sin(a) * dist, p.base.y + lift, Math.cos(a) * dist],
      look: p.base.clone().lerp(center, mix).toArray(),
      focus: p.base.toArray(),
      k: idx
    };
  };
  stage.orbitShot = (a, dist, lift = 0.4) => ({
    pos: [Math.sin(a) * dist, center.y + lift, Math.cos(a) * dist],
    look: center.toArray()
  });

  const workLight = new THREE.PointLight('#ff2410', 300, 26);
  workLight.position.set(0.5, 2.6, -4.2);
  stage.group.add(workLight);

  const swirl = createParticleField({
    count: 750,
    seed: 337,
    center: [0, center.y, 0],
    spread: [9, 3.2, 9],
    size: 0.028,
    color: '#ff3a22',
    speed: 0.45
  });
  stage.group.add(swirl.points);

  stage.thread.push(
    stage.w(12, 11, 24),
    stage.w(5.5, 8.6, 7.5),
    stage.w(2.6, 6.2, 2.4),
    stage.w(2.9, 4.6, -1.6),
    stage.w(0.4, 4.3, -3.4),
    stage.w(-2.9, 3.9, -1.9),
    stage.w(-3, 3.5, 1.5),
    stage.w(-1.2, 3.3, 2.6),
    stage.w(-0.4, 3.25, 1.35),
    stage.w(0.05, 3.1, 0.62),
    stage.w(0.35, 2.8, -1.3),
    stage.w(0.7, 1.3, -3.5),
    stage.w(2.6, -1.4, -9.5)
  );

  const labels = new WorkLabels(projects, (idx) => modal.open(idx));
  let hoveredIdx = -1;
  const clickRay = new THREE.Raycaster();
  const clickNdc = new THREE.Vector2();
  const localPt = new THREE.Vector3();

  window.addEventListener('click', (e) => {
    if (!stage.group.visible || modal.isOpen) return;
    if (e.target.closest?.('#ui a, #ui button, .work-modal, footer')) return;
    clickNdc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    clickRay.setFromCamera(clickNdc, stage.cameraRef);
    const hit = clickRay.intersectObjects(hitMeshes, false)[0];
    if (hit) modal.open(hit.object.userData.panel);
  });

  stage.onHide(() => {
    labels.reset();
    if (hoveredIdx >= 0) {
      hoveredIdx = -1;
      document.body.classList.remove('hovering');
    }
  });

  stage.onUpdate(({ t, dt, raycaster, st }) => {
    // Heartbeat pulse on central core
    const beat = Math.max(0, Math.sin(t * 2.3)) ** 8;
    eggMat.emissiveIntensity = 0.28 + beat * 0.55;
    eggGroup.rotation.y = t * 0.15;

    for (const r of orbitRocks) {
      const a = r.ang + t * r.speed;
      r.mesh.position.x = Math.cos(a) * r.rad;
      r.mesh.position.z = Math.sin(a) * r.rad;
      r.mesh.rotation.y += dt * 0.12;
    }

    const hit = modal.isOpen ? null : raycaster.intersectObjects(hitMeshes, false)[0];
    const nextHover = hit ? hit.object.userData.panel : -1;
    if (nextHover !== hoveredIdx) {
      hoveredIdx = nextHover;
      document.body.classList.toggle('hovering', hoveredIdx >= 0);
    }

    let activeCard = hoveredIdx;
    if (activeCard < 0 && !modal.isOpen) {
      for (let i = 0; i < stage.shotS.length; i++) {
        if (Math.abs(st.s - stage.shotS[i]) < 0.55) {
          activeCard = i;
          break;
        }
      }
    }

    for (const p of panels) {
      const isHov = p.idx === hoveredIdx ? 1 : 0;
      p.hover = damp(p.hover, isHov, 6, dt);
      let tx = 0;
      let ty = 0;
      if (isHov && hit) {
        localPt.copy(hit.point);
        p.group.worldToLocal(localPt);
        tx = clamp(localPt.x / 1.75, -1, 1);
        ty = clamp(localPt.y / 1.0, -1, 1);
      }
      p.tiltX = damp(p.tiltX, -ty * 0.14 * isHov, 5, dt);
      p.tiltY = damp(p.tiltY, tx * 0.18 * isHov, 5, dt);

      const bob = Math.sin(t * 0.6 + p.phase) * 0.12;
      p.group.position.set(p.base.x, p.base.y + bob + p.hover * 0.08, p.base.z);
      p.group.rotation.set(
        p.baseRot.x + p.tiltX + Math.sin(t * 0.4 + p.phase) * 0.02,
        p.baseRot.y + p.tiltY,
        p.baseRot.z + Math.sin(t * 0.33 + p.phase) * 0.015
      );
      p.group.scale.setScalar(1 + p.hover * 0.04);
      p.frameMat.emissiveIntensity = 0.08 + p.hover * 0.35;
    }

    labels.show(activeCard >= 0 ? activeCard : -1, hoveredIdx === activeCard && hoveredIdx >= 0);
  });

  return stage;
}

function buildThresholdStage(layout) {
  const stage = new ChapterStage({
    id: 'threshold',
    index: 4,
    origin: layout.threshold,
    yaw: layout.thresholdYaw
  });

  const duneGeo = new THREE.PlaneGeometry(180, 180, 120, 120);
  duneGeo.rotateX(-Math.PI / 2);
  duneGeo.translate(0, 0, -40);
  const dp = duneGeo.attributes.position;
  for (let i = 0; i < dp.count; i++) {
    const x = dp.getX(i);
    const z = dp.getZ(i);
    const ridge = Math.exp(-((z + 55) ** 2) / 1200) * Math.exp(-(x * x) / 3600) * 14;
    const ripple = Math.sin(x * 0.15 + z * 0.08) * 1.2 + Math.cos(z * 0.35) * 0.35;
    dp.setY(i, ridge + ripple - 2);
  }
  duneGeo.computeVertexNormals();

  const duneMat = new THREE.ShaderMaterial({
    uniforms: {
      uPathCol: { value: new THREE.Color('#ff2414').multiplyScalar(2.8) },
      ...SHARED_UNIFORMS
    },
    vertexShader: /* glsl */ `
      varying vec3 vL, vW, vN;
      void main() {
        vL = position;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uPathCol;
      varying vec3 vL, vW, vN;
      ${CURSOR_AWAY_GLSL}
      void main() {
        vec3 lightDir = normalize(vec3(0.4, 0.7, 0.5));
        float ndl = max(dot(normalize(vN), lightDir), 0.0);
        float rip = pow(0.5 + 0.5 * sin(vL.z * 3.8 + vL.x * 1.4), 2.0);
        vec3 sand = vec3(0.08, 0.075, 0.07) * (0.4 + 0.9 * ndl + rip * 0.15);

        // Glowing ember seam along pathX(z)
        float px = 2.2 * sin(vL.z * 0.045) + 0.8 * sin(vL.z * 0.11 + 1.3);
        float dx = abs(vL.x - px);
        float seam = exp(-dx * dx / 0.02) * 1.8 + exp(-dx * dx / 1.4) * 0.18;
        sand += uPathCol * seam;

        // Cursor warms the sand
        float cd, ca;
        cursorAway(vW, cd, ca);
        sand += vec3(1.0, 0.25, 0.12) * exp(-cd * cd / 1.4) * (0.2 + uCursorVel * 1.2);

        gl_FragColor = vec4(sand, 1.0);
      }
    `
  });
  stage.group.add(new THREE.Mesh(duneGeo, duneMat));

  // Threshold glowing gate
  const gateFrame = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 6.2, 0.35),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff341c').multiplyScalar(2.4) })
  );
  gateFrame.position.set(0, 12.5, -55);
  stage.group.add(gateFrame);

  for (let z = 30; z >= -55; z -= 12) {
    const x = 2.2 * Math.sin(z * 0.045) + 0.8 * Math.sin(z * 0.11 + 1.3);
    const y = Math.exp(-((z + 55) ** 2) / 1200) * 14 + 0.6;
    stage.thread.push(stage.w(x, y, z));
  }

  return stage;
}

function buildNetworkStage(layout) {
  const stage = new ChapterStage({
    id: 'network',
    index: 5,
    origin: layout.network,
    yaw: layout.networkYaw
  });

  const hub = new THREE.Vector3(0, 0, -8);

  // Radial concentric platform
  const platMat = new THREE.ShaderMaterial({
    uniforms: { ...SHARED_UNIFORMS },
    vertexShader: /* glsl */ `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vPos;
      void main() {
        vec2 q = vPos.xz;
        float r = length(q);
        float rings = smoothstep(0.03, 0.0, abs(fract(r * 0.8 - uTime * 0.12) - 0.5) - 0.46);
        float spokes = smoothstep(0.02, 0.0, abs(fract(atan(q.y, q.x) / 6.2831853 * 24.0) - 0.5) - 0.47) * step(1.2, r);
        vec3 col = vec3(0.05, 0.04, 0.04) + vec3(1.0, 0.14, 0.08) * (rings * 0.9 + spokes * 0.35) * smoothstep(6.2, 1.0, r);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(6, 6.2, 0.4, 64), platMat);
  plat.position.set(hub.x, -0.2, hub.z);
  stage.group.add(plat);

  // Hanging cables with pulse trains
  const rng = seededRng(700);
  const cableMat = new THREE.MeshStandardMaterial({
    color: '#0d0808',
    emissive: '#ff2814',
    emissiveIntensity: 0.35,
    roughness: 0.4,
    metalness: 0.5
  });
  const cables = [];
  for (let i = 0; i < 48; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 2.5 + rng() * 24;
    const h = 14 + rng() * 24;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, h, 5), cableMat);
    cable.position.set(hub.x + Math.cos(ang) * rad, 34 - h / 2, hub.z + Math.sin(ang) * rad);
    stage.group.add(cable);
    cables.push({ mesh: cable, baseX: cable.position.x, phase: rng() * 10 });
  }

  // Vertical LED Ticker Banners
  const tickerPositions = [
    [-3.4, 9, -14, 0.4],
    [4.2, 11, -18, -0.3],
    [-8.5, 12, -4, 0.8],
    [9.5, 8, -6, -0.9],
    [-2, 13, -28, 0.1],
    [6.5, 7, 6, -0.2]
  ];
  const tickers = tickerPositions.map(([x, y, z, ry], idx) => {
    const msg = TICKER_MESSAGES[idx % TICKER_MESSAGES.length];
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapT = THREE.RepeatWrapping;

    ctx.fillStyle = '#080101';
    ctx.fillRect(0, 0, 64, 512);
    ctx.fillStyle = '#ff361c';
    ctx.font = 'bold 26px monospace';
    ctx.save();
    ctx.translate(42, 490);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(msg.repeat(2), 0, 0);
    ctx.restore();
    tex.needsUpdate = true;

    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 9.5),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      })
    );
    banner.position.set(x, y, z);
    banner.rotation.y = ry;
    stage.group.add(banner);
    return { tex, speed: 0.14 + (idx % 3) * 0.05 };
  });

  const netLight = new THREE.PointLight('#ff2410', 480, 55);
  netLight.position.set(hub.x, 16, hub.z - 12);
  stage.group.add(netLight);

  const embers = createParticleField({
    count: 900,
    seed: 71,
    center: [hub.x, 12, hub.z],
    spread: [24, 14, 24],
    size: 0.032,
    color: '#ff4a30',
    speed: 0.4
  });
  stage.group.add(embers.points);

  stage.thread.push(
    stage.w(2.5, 20, 30),
    stage.w(1.2, 8, 18),
    stage.w(-1.6, 3.5, 6),
    stage.w(0.8, 1.4, -2),
    stage.w(hub.x, 0.5, hub.z + 0.3),
    stage.w(hub.x, 3, hub.z),
    stage.w(hub.x, 20, hub.z),
    stage.w(hub.x, 60, hub.z - 2),
    stage.w(hub.x, 150, hub.z - 20)
  );

  stage.onUpdate(({ t, dt }) => {
    for (const tk of tickers) {
      tk.tex.offset.y = (tk.tex.offset.y + dt * tk.speed) % 1;
    }
    for (const c of cables) {
      c.mesh.position.x = c.baseX + Math.sin(t * 0.7 + c.phase) * 0.18;
    }
  });

  return stage;
}

function buildThreadSpline(stages) {
  const pts = [];
  for (const st of stages) {
    if (st.thread.length) pts.push(...st.thread);
  }
  const last = pts[pts.length - 1];
  const first = pts[0];
  pts.push(
    new THREE.Vector3(last.x, last.y + 160, last.z),
    new THREE.Vector3(last.x * 0.6 + first.x * 0.4, 260, last.z * 0.6 + first.z * 0.4),
    new THREE.Vector3(first.x * 0.8 + last.x * 0.2, first.y + 220, first.z * 0.8 + last.z * 0.2)
  );

  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
  const length = curve.getLength();
  const geo = new THREE.TubeGeometry(curve, Math.min(4800, Math.floor(length * 2)), 0.04, 6, true);

  const uniforms = {
    uColor: { value: new THREE.Color('#ff2a1a').multiplyScalar(2.8) },
    uLength: { value: length },
    uHead: { value: 0 },
    uGain: { value: 1 },
    uNearDim: { value: 0 },
    ...SHARED_UNIFORMS
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uLength, uNearDim;
      varying vec2 vUv;
      varying vec3 vWorld, vN;
      ${CURSOR_AWAY_GLSL}
      void main() {
        vec3 centre = position - normal * 0.04;
        float dist, along;
        vec3 away = cursorAway(mix(position, centre, uNearDim), dist, along);
        away *= mix(1.0, min(dist * 1e4, 1.0), uNearDim); // nothing to push away from when dead on the line
        float infl = exp(-dist * dist / (1.3 + along * 0.02)) * smoothstep(140.0, 0.0, along);
        float L = uv.x * uLength;
        float wob = sin(uTime * 34.0 - L * 1.7) * uCursorVel;
        float radius = mix(0.04, max(0.022, distance(centre, cameraPosition) * 0.0009), uNearDim);
        float shove = mix(0.45 + 0.9 * uCursorVel + wob * 0.3, 0.12 + 0.5 * uCursorVel + wob * 0.25, uNearDim);
        vec3 wp = centre + normal * radius + away * infl * shove;
        vUv = uv;
        vWorld = wp;
        vN = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uLength, uHead, uGain, uTime, uNearDim;
      varying vec2 vUv;
      varying vec3 vWorld, vN;
      void main() {
        vec3 V = normalize(cameraPosition - vWorld);
        float facing = abs(dot(normalize(vN), V));
        float L = vUv.x * uLength;
        float train = pow(0.5 + 0.5 * sin(L * 0.21 - uTime * 4.2), 36.0);
        float fine = pow(0.5 + 0.5 * sin(L * 1.9 - uTime * 11.0), 12.0) * 0.35;
        float hd = (L - uHead) / 7.0;
        float head = exp(-hd * hd);
        float core = pow(facing, 1.4);
        vec3 col = uColor * uGain * (0.55 + 1.3 * core) * (1.0 + train * 2.2 + fine + head * 4.5);
        col += vec3(1.0, 0.82, 0.76) * (train * 0.9 + head * 2.2) * core * uGain;
        col *= mix(1.0, mix(0.35, 1.0, smoothstep(0.6, 5.0, distance(cameraPosition, vWorld))), uNearDim);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const spaced = curve.getSpacedPoints(1600);
  let lastIdx = 0;

  return {
    mesh,
    curve,
    length,
    uniforms,
    nearestL(pos) {
      let bestSq = Infinity;
      let best = lastIdx;
      for (let off = -180; off <= 180; off++) {
        const i = (lastIdx + off + spaced.length) % spaced.length;
        const dSq = spaced[i].distanceToSquared(pos);
        if (dSq < bestSq) {
          bestSq = dSq;
          best = i;
        }
      }
      if (bestSq > 900) {
        for (let i = 0; i < spaced.length; i += 4) {
          const dSq = spaced[i].distanceToSquared(pos);
          if (dSq < bestSq) {
            bestSq = dSq;
            best = i;
          }
        }
      }
      lastIdx = best;
      return (best / spaced.length) * length;
    }
  };
}

function buildSkyDome() {
  const uniforms = {
    uTop: { value: new THREE.Color('#010204') },
    uHorizon: { value: new THREE.Color('#081116') },
    uBottom: { value: new THREE.Color('#04080a') },
    uNebulaA: { value: new THREE.Color('#10323d') },
    uNebulaB: { value: new THREE.Color('#3c0b0e') },
    uNebula: { value: 0 },
    uStars: { value: 1 },
    uExp: { value: 0 },
    uTime: SHARED_UNIFORMS.uTime
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir, vView;
      void main() {
        vDir = normalize(position);
        vView = normalize((modelViewMatrix * vec4(position, 1.0)).xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uHorizon, uBottom, uNebulaA, uNebulaB;
      uniform float uTime, uNebula, uStars, uExp;
      varying vec3 vDir, vView;

      float hash13(vec3 p3) {
        p3 = fract(p3 * 0.1031);
        p3 += dot(p3, p3.zyx + 31.32);
        return fract((p3.x + p3.y) * p3.z);
      }

      float noise3(vec3 x) {
        vec3 i = floor(x), f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
      }

      void main() {
        float y = vDir.y;
        vec3 col = y >= 0.0
          ? mix(uHorizon, uTop, pow(clamp(y, 0.0, 1.0), 0.55))
          : mix(uHorizon, uBottom, pow(clamp(-y, 0.0, 1.0), 0.7));
        if (uExp > 0.0) {
          float h = y + 0.01;
          vec3 tight = h > 0.0 ? mix(uHorizon, uTop, 1.0 - exp(-h * 7.0)) : mix(uHorizon, uBottom, 1.0 - exp(h * 11.2));
          col = mix(col, tight, uExp);
        }

        vec3 cell = floor(vDir * 280.0);
        float star = step(0.9965, hash13(cell)) * smoothstep(-0.1, 0.3, y);
        float tw = 0.65 + 0.35 * sin(uTime * 2.0 + hash13(cell + 7.0) * 6.28);
        col += vec3(0.95, 0.92, 0.9) * star * tw * 0.85 * uStars;

        if (uNebula > 0.001) {
          vec3 q = vDir * 5.0 + vec3(0.0, uTime * 0.012, 0.0);
          float n = noise3(q) * 0.6 + noise3(q * 2.3 + 7.0) * 0.28 + noise3(q * 5.1 + 3.0) * 0.12;
          // crimson across the middle, turning blue towards the right-hand side of the screen
          float side = smoothstep(0.04, 0.4, vView.x - vView.y * 0.35);
          float body = 1.0 - smoothstep(0.08, 0.6, length(vView.xy * vec2(0.8, 1.05) + vec2(0.0, 0.05)));
          vec3 cloud = mix(uNebulaB * (0.45 + body * 1.45), uNebulaA * 1.25 + uNebulaB * 0.3, side);
          col += cloud * smoothstep(0.2, 0.85, n) * uNebula;
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(2800, 32, 20), mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

function buildStory(stages) {
  const keys = [];
  const ranges = [];
  const addKey = (stage, pos, look, opts = {}) => {
    const idx = keys.length;
    if (typeof stage.index === 'number' && opts.dwell !== false) {
      const prev = ranges[stage.index] || [idx, idx];
      prev[0] = Math.min(prev[0], idx);
      prev[1] = Math.max(prev[1], idx);
      ranges[stage.index] = prev;
    }
    keys.push({
      pos: stage.w(pos),
      look: stage.w(look),
      focus: opts.focus ? stage.w(opts.focus) : null,
      up: opts.up ? stage.dir(...opts.up).normalize() : new THREE.Vector3(0, 1, 0),
      fov: opts.fov ?? 35,
      roll: ((opts.roll ?? 0) * Math.PI) / 180,
      f: opts.f ?? stage.index,
      par: opts.par ?? 0.5,
      L: opts.L ?? 0
    });
    return idx;
  };

  const [origin, memory, refraction, work, threshold, network] = stages;
  const worldWrap = {
    w: (x, y, z) => (Array.isArray(x) ? new THREE.Vector3(...x) : new THREE.Vector3(x, y, z)),
    dir: (x, y, z) => new THREE.Vector3(x, y, z)
  };
  const midPoint = (a, b, t, lift = 0) =>
    a.origin.clone().lerp(b.origin, t).add(new THREE.Vector3(0, lift, 0)).toArray();

  // 01 Origin
  addKey(origin, [0, 0.4, 38], [0, 0, 0], { fov: 28, par: 0.9, L: 110 });
  addKey(origin, [5, 1.2, 26], [0, 0.2, 0], { fov: 32, par: 0.8, L: 130 });
  addKey(origin, [-5.5, 2.4, 18], [0, 0, 0], { fov: 36, roll: -2, L: 150 });
  addKey(origin, [-2, 7.5, 11], [0, -1.5, 0], { fov: 40, roll: 1, L: 165 });
  addKey(origin, [1.5, 2, 5.5], [0, -9, -2], { fov: 46, roll: 4, dwell: false, f: 0.2, L: 180 });
  addKey(origin, [1.2, -16, -1], [0, -40, -18], { fov: 54, roll: -3, dwell: false, f: 0.4, L: 200 });
  addKey(worldWrap, midPoint(origin, memory, 0.62, 18), memory.w(0, 2, 0).toArray(), {
    fov: 50,
    dwell: false,
    f: 0.7,
    roll: 2,
    L: 240
  });

  // 02 Memory
  addKey(memory, [9, 7, 17], [0, 1.4, 0], { fov: 38, f: 0.95, L: 310 });
  addKey(memory, [4.5, 2.4, 10], [-0.6, 1.7, -0.4], { fov: 34, L: 330 });
  addKey(memory, [-1.2, 1.7, 7.8], [-1.6, 1.9, -1.2], { fov: 32, roll: -1, L: 345 });
  addKey(memory, [-6.8, 2.5, 6.4], [-4.2, 2.4, 0.9], { fov: 34, roll: 1, L: 360 });
  addKey(memory, [-4, 6, -2], [8, 4, -24], { fov: 42, dwell: false, f: 1.25, L: 390 });
  addKey(worldWrap, midPoint(memory, refraction, 0.55, 14), refraction.w(0, 3, 0).toArray(), {
    fov: 46,
    dwell: false,
    f: 1.55,
    roll: -3,
    L: 430
  });

  // 03 Refraction
  addKey(refraction, [15, 4.5, 30], [0, 3.5, 0], { fov: 34, f: 1.85, L: 510 });
  addKey(refraction, [7, 2.1, 15], [0, 3.4, 0], { fov: 34, L: 530 });
  addKey(refraction, [2.2, 1.4, 10], [0, 3.3, 0], { fov: 32, roll: -1, L: 545 });
  addKey(refraction, [-4.8, 2.5, 8.8], [0, 3.9, 0], { fov: 34, roll: 1, L: 560 });
  addKey(refraction, refraction.throughPoint(6).toArray(), refraction.throughPoint(-4).toArray(), {
    fov: 38,
    L: 580
  });
  // fly through the frame and out the far side
  for (const [from, to, fov, f, par, L] of [
    [1.4, -6, 44, 2.2, 0.25, 595],
    [-2.5, -12, 52, 2.55, 0.25, 610],
    [-14, -30, 46, 2.8, 0.5, 640]
  ]) {
    addKey(refraction, refraction.throughPoint(from).toArray(), refraction.throughPoint(to).toArray(), {
      fov,
      f,
      par,
      L,
      dwell: false
    });
  }

  // 04 Work
  addKey(work, [15, 10, 27], [0, 3.6, 0], { fov: 40, f: 3, L: 720 });
  addKey(work, [7.8, 5.4, 12.6], [0, 3.5, 0], { fov: 34, par: 0.8, L: 740 });
  const shots = [
    work.panelShot(0),
    work.orbitShot(1.73, 7.6, 0.25),
    work.panelShot(1),
    work.orbitShot(3.3, 4.7, 0.5),
    work.panelShot(2),
    work.orbitShot(4.87, 7.8, 0.1),
    work.panelShot(3)
  ];
  shots.forEach((shot, i) => {
    const k = addKey(work, shot.pos, shot.look, {
      focus: shot.focus,
      fov: i % 2 ? 32 : 33,
      par: i % 2 ? 0.55 : 0.7,
      roll: i % 2 ? 0 : i % 4 ? 1 : -1,
      L: 755 + i * 16
    });
    if (shot.k !== undefined) work.shotS[shot.k] = k;
  });

  // 05 Threshold
  addKey(threshold, [12, 10, 36], [0, 2, -10], { fov: 46, f: 4, L: 920 });
  addKey(threshold, [3, 5.5, 18], [0, 5, -35], { fov: 48, f: 4.15, L: 960 });
  addKey(threshold, [-2.5, 9, -8], [0, 12, -55], { fov: 50, f: 4.35, L: 1010 });
  addKey(threshold, [0, 13, -38], [0, 12.5, -58], { fov: 54, dwell: false, f: 4.65, L: 1060 });

  // 06 Network
  addKey(network, [4, 7, 16], [0, 4, -8], { fov: 48, f: 5, L: 1140 });
  addKey(network, [-6, 5, 4], [0, 6, -10], { fov: 48, f: 5.15, L: 1170 });
  addKey(network, [5, 8, -2], [0, 9, -12], { fov: 50, f: 5.35, L: 1200 });
  addKey(network, [0, 14, 10], [0, 26, -8], { fov: 54, dwell: false, f: 5.7, L: 1240 });

  // Finale
  addKey(network, [12, 18, 22], [0, 6, -8], { fov: 44, dwell: false, f: 6, L: 1280 });
  addKey(network, [18, 26, 28], [0, 4, -8], { fov: 40, dwell: false, f: 6, L: 1320 });

  return new StoryTimeline(keys, ranges);
}

export function createExperience(canvas) {
  const params = new URLSearchParams(window.location.search);
  if (params.has('clean')) document.documentElement.classList.add('clean');

  const isCoarse = window.matchMedia('(pointer: coarse)').matches;
  const isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;
  const qParam = params.get('q');
  const quality =
    qParam === 'low' || (isCoarse && isSmall)
      ? { maxDpr: 1, dust: 1200, bloomScale: 0.7 }
      : qParam === 'high'
        ? { maxDpr: 2, dust: 4200, bloomScale: 1 }
        : { maxDpr: 1.5, dust: 2800, bloomScale: 0.9 };

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    stencil: false,
    alpha: false
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  // the glass frame redraws the scene behind it; half size is plenty for what shows through
  renderer.transmissionResolutionScale = 0.5;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#05080a', 0.008);

  const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 6000);
  scene.add(camera);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

  const hemiLight = new THREE.HemisphereLight('#5f7f8e', '#050505', 0.45);
  const dirLight = new THREE.DirectionalLight('#ffd2c4', 1.4);
  dirLight.position.set(20, 40, 25);
  scene.add(hemiLight, dirLight);

  const sky = buildSkyDome();
  scene.add(sky.mesh);

  const dust = createParticleField({
    count: quality.dust,
    seed: 99,
    center: [0, 0, -160],
    spread: [240, 180, 240],
    size: 0.024,
    color: '#b8cbd4',
    speed: 0.3
  });
  scene.add(dust.points);

  const basaltMat = new THREE.MeshStandardMaterial({
    color: '#3b3b40',
    roughness: 0.82,
    metalness: 0.08
  });

  const projects = buildProjects();
  const modal = new WorkModal(projects);
  const layout = buildWorldLayout();

  const stages = [
    buildOriginStage(layout, basaltMat),
    buildMemoryStage(layout, basaltMat),
    buildRefractionStage(layout, scene.environment),
    buildWorkStage(layout, basaltMat, projects, modal),
    buildThresholdStage(layout),
    buildNetworkStage(layout)
  ];
  stages.forEach((st) => {
    st.cameraRef = camera;
    scene.add(st.group);
  });

  const thread = buildThreadSpline(stages);
  scene.add(thread.mesh);

  const story = buildStory(stages);
  const state = story.createState();

  // Post-processing pipeline
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // the depth of field pass reads the scene depth from whichever buffer was rendered into
  composer.renderTarget1.depthTexture = new THREE.DepthTexture();
  composer.renderTarget2.depthTexture = new THREE.DepthTexture();
  const dofPass = new DofPass(camera);
  composer.addPass(dofPass);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.85 * quality.bloomScale,
    0.65,
    0.58
  );
  composer.addPass(bloomPass);
  const compPass = new ShaderPass(CompositeShader);
  composer.addPass(compPass);
  const flow = new CursorFlow();

  let dpr = Math.min(window.devicePixelRatio || 1, quality.maxDpr);
  const scrollEl = document.getElementById('scroll');
  const resize = () => {
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    composer.setPixelRatio(dpr);
    composer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    flow.setSize(window.innerWidth, window.innerHeight);
    SHARED_UNIFORMS.uViewH.value = window.innerHeight * dpr;
    scrollEl.style.height = `${story.count * 46}vh`;
  };
  window.addEventListener('resize', resize);
  resize();

  const raycaster = new THREE.Raycaster();
  const cTop = new THREE.Color();
  const cHorizon = new THREE.Color();
  const cBottom = new THREE.Color();
  const cFog = new THREE.Color();
  const cHemi = new THREE.Color();
  const cDust = new THREE.Color();
  const lookUp = new THREE.Vector3();
  const lookRight = new THREE.Vector3();
  const lookFwd = new THREE.Vector3();
  const prevCamPos = new THREE.Vector3();
  let camSpeed = 0;

  return {
    story,
    stages,
    modal,
    prewarm: () => {
      // compile each mix of visible chapters now, so no shader builds mid-scroll
      renderer.setRenderTarget(composer.readBuffer);
      for (let i = 0; i < stages.length; i++) {
        for (const span of [1, 2]) {
          stages.forEach((s, j) => (s.group.visible = j >= i && j < i + span));
          renderer.compile(scene, camera);
        }
      }
      renderer.setRenderTarget(null);
      stages.forEach((s) => (s.group.visible = true));
      story.sample(0, state);
      camera.position.copy(state.pos);
      camera.lookAt(state.look);
      compPass.uniforms.tFlow.value = flow.texture;
      composer.render();
    },
    renderFrame: ({ dt, time, input, hud, audio }) => {
      SHARED_UNIFORMS.uTime.value = time;
      const s = input.scroll * (story.count - 1);
      story.sample(s, state);

      // Camera parallax + roll
      lookFwd.copy(state.look).sub(state.pos).normalize();
      lookRight.crossVectors(lookFwd, state.up).normalize();
      lookUp.crossVectors(lookRight, lookFwd).normalize();

      const px = input.ndc.x;
      const py = input.ndc.y;
      camera.position
        .copy(state.pos)
        .addScaledVector(lookRight, px * state.par)
        .addScaledVector(lookUp, py * state.par * 0.55);
      camera.up.copy(state.up);
      camera.lookAt(state.look);
      camera.rotateY(-px * 0.04);
      camera.rotateX(py * 0.024);
      camera.rotateZ(state.roll);
      camera.rotateX(-smoothstep(0, 1, input.footerS) * 0.05);

      const aspectComp = Math.sqrt(Math.max(1, 1.5 / camera.aspect));
      camera.fov = THREE.MathUtils.radToDeg(
        2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(state.fov) / 2) * aspectComp)
      );
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      const distMoved = camera.position.distanceTo(prevCamPos) / Math.max(dt, 1e-4);
      prevCamPos.copy(camera.position);
      camSpeed = damp(camSpeed, Math.min(distMoved, 180), 4, dt);

      // Interpolate Look Palette
      const d = clamp(state.sceneF, 0, CHAPTER_LOOKS.length - 1);
      const f0 = Math.floor(d);
      const f1 = Math.min(f0 + 1, CHAPTER_LOOKS.length - 1);
      const tLook = smoothstep(0, 1, d - f0);
      const l0 = CHAPTER_LOOKS[f0];
      const l1 = CHAPTER_LOOKS[f1];

      sky.uniforms.uTop.value.copy(cTop.set(l0.skyTop)).lerp(cHorizon.set(l1.skyTop), tLook);
      sky.uniforms.uHorizon.value.copy(cTop.set(l0.skyHorizon)).lerp(cHorizon.set(l1.skyHorizon), tLook);
      sky.uniforms.uBottom.value.copy(cTop.set(l0.skyBottom)).lerp(cBottom.set(l1.skyBottom), tLook);
      sky.mesh.position.copy(camera.position);
      sky.uniforms.uNebula.value = lerp(l0.nebula ?? 0, l1.nebula ?? 0, tLook);
      sky.uniforms.uStars.value = lerp(l0.stars ?? 1, l1.stars ?? 1, tLook);

      sky.uniforms.uHorizon.value.multiplyScalar(lerp(l0.skyMul ?? 1, l1.skyMul ?? 1, tLook));
      sky.uniforms.uExp.value = lerp(l0.skyExp ?? 0, l1.skyExp ?? 0, tLook);

      scene.fog.color.copy(cFog.set(l0.fogColor)).lerp(cTop.set(l1.fogColor), tLook);
      scene.fog.density = lerp(l0.fogDensity, l1.fogDensity, tLook);
      hemiLight.color.copy(cHemi.set(l0.hemiSky)).lerp(cTop.set(l1.hemiSky), tLook);
      dust.uniforms.uColor.value.copy(cDust.set(l0.dust)).lerp(cTop.set(l1.dust), tLook);

      bloomPass.strength = lerp(l0.bloomStrength, l1.bloomStrength, tLook) * quality.bloomScale;
      bloomPass.threshold = lerp(l0.bloomThreshold, l1.bloomThreshold, tLook);
      compPass.uniforms.uTime.value = time;
      compPass.uniforms.uCA.value = lerp(l0.ca, l1.ca, tLook);
      compPass.uniforms.uGrain.value = lerp(l0.grain, l1.grain, tLook);
      compPass.uniforms.uVignette.value = lerp(l0.vignette, l1.vignette, tLook);
      compPass.uniforms.uSpeed.value = smoothstep(8, 70, camSpeed);
      const mixLook = (key, fallback) => lerp(l0[key] ?? fallback, l1[key] ?? fallback, tLook);
      compPass.uniforms.uStreak.value = mixLook('streak', 0);
      compPass.uniforms.uFilmic.value = mixLook('filmic', 0);
      const t0 = l0.streakTint ?? [0.4, 1.0, 0.6];
      const t1 = l1.streakTint ?? [0.4, 1.0, 0.6];
      compPass.uniforms.uStreakTint.value.set(lerp(t0[0], t1[0], tLook), lerp(t0[1], t1[1], tLook), lerp(t0[2], t1[2], tLook));
      thread.uniforms.uNearDim.value = mixLook('threadNear', 0);
      hemiLight.intensity = mixLook('hemi', 0.45);
      scene.environmentIntensity = mixLook('env', 1);
      dirLight.intensity = mixLook('sun', 1.4);
      dirLight.color.copy(cHemi.set(l0.sunColor ?? '#ffd2c4')).lerp(cTop.set(l1.sunColor ?? '#ffd2c4'), tLook);
      dofPass.amount = mixLook('aperture', 0);
      dofPass.focus = camera.position.distanceTo(state.focus);
      dofPass.cutoff = mixLook('blurLimit', 1e5);
      SHARED_UNIFORMS.uFocus.value = dofPass.focus;
      dofPass.enabled = dofPass.amount > 0.02;
      compPass.uniforms.uLift.value.set(
        lerp(l0.lift[0], l1.lift[0], tLook),
        lerp(l0.lift[1], l1.lift[1], tLook),
        lerp(l0.lift[2], l1.lift[2], tLook)
      );

      // Raycaster + cursor shader uniforms
      raycaster.setFromCamera(input.fast, camera);
      SHARED_UNIFORMS.uRayO.value.copy(raycaster.ray.origin);
      SHARED_UNIFORMS.uRayD.value.copy(raycaster.ray.direction);
      SHARED_UNIFORMS.uCursorVel.value = input.energyS;

      // Update visible stages
      const inFinale = d > 5.35;
      for (const st of stages) {
        const vis = Math.abs(d - st.index) < 0.85 || (inFinale && st.index === 5);
        if (st.group.visible && !vis) st.hide();
        st.group.visible = vis;
        if (vis) {
          st.update({
            t: time,
            dt,
            local: story.local(st.index, s),
            raycaster,
            input,
            camera,
            st: state
          });
        }
      }

      thread.uniforms.uHead.value = thread.nearestL(camera.position) + 10;
      // the filmic chapters already lift the thread, so it runs cooler there
      thread.uniforms.uGain.value = 1 + smoothstep(5.6, 6, d) * 0.9 - compPass.uniforms.uFilmic.value * 0.25;

      flow.update(renderer, input.fast, dt, time);
      compPass.uniforms.tFlow.value = flow.texture;

      composer.render();

      const introAmt = 1 - smoothstep(0.05, 0.7, s);
      const finaleAmt = smoothstep(story.count - 3.1, story.count - 2.3, s) * (1 - smoothstep(story.count - 1.5, story.count - 1.0, s));
      hud.update({
        sceneF: d,
        progress: input.scroll,
        chapterLocal: story.local(Math.round(d), s),
        introAmt,
        finaleAmt,
        footerAmt: input.footer,
        dt
      });

      audio.update({
        scrollV: Math.abs(input.scrollTarget - input.scroll) * story.count,
        sceneF: d,
        speed: camSpeed,
        footer: input.footerS,
        modal: modal.isOpen
      });
    }
  };
}
