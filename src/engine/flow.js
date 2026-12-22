/* Cursor "liquid" trail: a low-res velocity field that the composite pass uses to smear the frame. */
import * as THREE from 'three';

export class CursorFlow {
  constructor() {
    const opts = { type: THREE.HalfFloatType, depthBuffer: false };
    this.read = new THREE.WebGLRenderTarget(4, 4, opts);
    this.write = new THREE.WebGLRenderTarget(4, 4, opts);
    this.prev = new THREE.Vector2(0.5, 0.5);
    this.enabled = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tPrev: { value: null },
        uFrom: { value: new THREE.Vector2() },
        uTo: { value: new THREE.Vector2() },
        uVel: { value: new THREE.Vector2() },
        uAspect: { value: 1 },
        uDt: { value: 0.016 },
        uTime: { value: 0 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tPrev;
        uniform vec2 uFrom, uTo, uVel;
        uniform float uAspect, uDt, uTime;
        varying vec2 vUv;
        void main() {
          vec3 last = texture2D(tPrev, vUv).xyz;
          // carry the field along itself, with a little swirl so edges curl
          vec2 curl = vec2(sin(vUv.y * 23.0 + uTime * 1.7), cos(vUv.x * 19.0 - uTime * 1.3));
          vec2 from = vUv - (last.xy * 0.22 + curl * 0.06 * last.z) * uDt;
          vec3 f = texture2D(tPrev, from).xyz * exp(-uDt * 2.1);

          vec2 k = vec2(uAspect, 1.0);
          vec2 pa = (vUv - uFrom) * k;
          vec2 ba = (uTo - uFrom) * k;
          float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
          float d = length(pa - ba * h);
          float speed = length(uVel);
          float w = exp(-d * d / 0.0075) * smoothstep(0.02, 0.4, speed);
          f.xy = mix(f.xy, uVel, w);
          f.z = max(f.z, w * min(speed * 0.9, 1.0));
          gl_FragColor = vec4(f, 1.0);
        }
      `
    });
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  get texture() {
    return this.read.texture;
  }

  setSize(width, height) {
    const w = 320;
    const h = Math.max(2, Math.round((w * height) / Math.max(width, 1)));
    this.read.setSize(w, h);
    this.write.setSize(w, h);
    this.material.uniforms.uAspect.value = width / Math.max(height, 1);
  }

  /** `pointer` is in NDC (-1..1). */
  update(renderer, pointer, dt, time) {
    const u = this.material.uniforms;
    const x = this.enabled ? pointer.x * 0.5 + 0.5 : 0.5;
    const y = this.enabled ? pointer.y * 0.5 + 0.5 : 0.5;
    const step = Math.max(dt, 1 / 120);
    u.uFrom.value.copy(this.prev);
    u.uTo.value.set(x, y);
    u.uVel.value.set((x - this.prev.x) / step, (y - this.prev.y) / step).clampLength(0, 2.0);
    u.uDt.value = Math.min(dt, 0.05);
    u.uTime.value = time;
    u.tPrev.value = this.read.texture;
    this.prev.set(x, y);
    renderer.setRenderTarget(this.write);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null);
    [this.read, this.write] = [this.write, this.read];
  }
}
