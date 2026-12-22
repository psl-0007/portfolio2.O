/* Depth of field: half-resolution bokeh gather, mixed back over the sharp frame. */
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Signed blur radius in full-res pixels: negative in front of the focus plane. */
const COC = /* glsl */ `
  uniform sampler2D tDepth;
  uniform float uNear, uFar, uFocus, uRadius, uCutoff;
  float cocAt(vec2 uv) {
    float d = texture2D(tDepth, uv).x;
    float dist = (uNear * uFar) / (uFar - d * (uFar - uNear));
    if (dist > uCutoff) return 0.0;
    return clamp(uRadius * (1.0 - uFocus / max(dist, 0.1)), -uRadius * 1.3, uRadius);
  }
`;

const material = (uniforms, fragmentShader) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false });

export class DofPass extends Pass {
  constructor(camera) {
    super();
    this.camera = camera;
    this.focus = 10;
    this.amount = 0;
    this.cutoff = 1e5;
    this.height = 900;

    const opts = { type: THREE.HalfFloatType, depthBuffer: false };
    this.half = new THREE.WebGLRenderTarget(4, 4, opts);
    this.blurred = new THREE.WebGLRenderTarget(4, 4, opts);

    const shared = {
      tDepth: { value: null },
      uNear: { value: camera.near },
      uFar: { value: camera.far },
      uFocus: { value: 10 },
      uRadius: { value: 0 },
      uCutoff: { value: 1e5 }
    };
    this.shared = shared;

    this.prefilter = material(
      { ...shared, tColor: { value: null }, uTexel: { value: new THREE.Vector2() } },
      /* glsl */ `
        uniform sampler2D tColor;
        uniform vec2 uTexel;
        varying vec2 vUv;
        ${COC}
        void main() {
          vec3 c = vec3(0.0);
          for (int i = 0; i < 4; i++) {
            vec2 o = vec2(i == 0 || i == 2 ? -0.5 : 0.5, i < 2 ? -0.5 : 0.5);
            c += texture2D(tColor, vUv + o * uTexel).rgb;
          }
          gl_FragColor = vec4(c * 0.25, cocAt(vUv));
        }
      `
    );

    this.gather = material(
      { tHalf: { value: null }, uTexel: { value: new THREE.Vector2() }, uRadius: shared.uRadius },
      /* glsl */ `
        uniform sampler2D tHalf;
        uniform vec2 uTexel;
        uniform float uRadius;
        varying vec2 vUv;
        void main() {
          vec4 center = texture2D(tHalf, vUv);
          vec3 sum = center.rgb;
          float total = 1.0;
          float near = max(-center.a, 0.0);
          for (int i = 0; i < 48; i++) {
            float r = sqrt((float(i) + 0.5) / 48.0) * uRadius * 0.66; // half-res texels: the widest blur is uRadius * 1.3 on screen
            float a = float(i) * 2.39996323;
            vec4 s = texture2D(tHalf, vUv + vec2(cos(a), sin(a)) * r * uTexel);
            float size = abs(s.a);
            // what lies behind the pixel must not smear over it
            if (s.a > center.a) size = min(size, abs(center.a) * 2.0);
            float w = smoothstep(r - 1.0, r + 1.0, size * 0.5);
            sum += mix(sum / total, s.rgb, w);
            total += 1.0;
            if (s.a < 0.0) near = max(near, -s.a * w);
          }
          gl_FragColor = vec4(sum / total, near);
        }
      `
    );

    this.mixer = material(
      { ...shared, tColor: { value: null }, tBlur: { value: null }, uTexel: { value: new THREE.Vector2() } },
      /* glsl */ `
        uniform sampler2D tColor, tBlur;
        uniform vec2 uTexel;
        varying vec2 vUv;
        ${COC}
        void main() {
          vec3 sharp = texture2D(tColor, vUv).rgb;
          // a small tent over the bokeh hides the spacing of its samples
          vec4 blur = 0.25 * (texture2D(tBlur, vUv + uTexel) + texture2D(tBlur, vUv - uTexel) +
            texture2D(tBlur, vUv + vec2(uTexel.x, -uTexel.y)) + texture2D(tBlur, vUv - vec2(uTexel.x, -uTexel.y)));
          float amt = smoothstep(0.75, 3.0, max(abs(cocAt(vUv)), blur.a));
          gl_FragColor = vec4(mix(sharp, blur.rgb, amt), 1.0);
        }
      `
    );

    this.quad = new FullScreenQuad(this.prefilter);
  }

  setSize(width, height) {
    const w = Math.max(2, Math.floor(width / 2));
    const h = Math.max(2, Math.floor(height / 2));
    this.half.setSize(w, h);
    this.blurred.setSize(w, h);
    this.height = height;
    this.prefilter.uniforms.uTexel.value.set(1 / width, 1 / height);
    this.gather.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.mixer.uniforms.uTexel.value.set(1.5 / width, 1.5 / height);
  }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.shared;
    u.tDepth.value = readBuffer.depthTexture;
    u.uFocus.value = this.focus;
    u.uRadius.value = this.amount * this.height * 0.016;
    u.uCutoff.value = this.cutoff;

    this.prefilter.uniforms.tColor.value = readBuffer.texture;
    this.quad.material = this.prefilter;
    renderer.setRenderTarget(this.half);
    this.quad.render(renderer);

    this.gather.uniforms.tHalf.value = this.half.texture;
    this.quad.material = this.gather;
    renderer.setRenderTarget(this.blurred);
    this.quad.render(renderer);

    this.mixer.uniforms.tColor.value = readBuffer.texture;
    this.mixer.uniforms.tBlur.value = this.blurred.texture;
    this.quad.material = this.mixer;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}
