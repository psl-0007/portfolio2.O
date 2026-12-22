import * as THREE from 'three';
import { clamp, damp } from './math.js';

export class InputController {
  constructor(storyMax) {
    this.storyMax = storyMax || (() => document.documentElement.scrollHeight - window.innerHeight);
    this.footerEl = document.getElementById('footer');

    this.scrollTarget = 0;
    this.scroll = 0;
    this.scrollVel = 0;
    this.footer = 0;
    this.footerS = 0;

    this.target = new THREE.Vector2(0, 0);
    this.ndc = new THREE.Vector2(0, 0);
    this.fast = new THREE.Vector2(0, 0);
    this.px = new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2);

    this.energy = 0;
    this.energyS = 0;
    this.moved = false;
    this.lastMove = 0;
    this.coarse = window.matchMedia('(pointer: coarse)').matches;

    const onPointer = (x, y) => {
      const nx = (x / window.innerWidth) * 2 - 1;
      const ny = -((y / window.innerHeight) * 2 - 1);
      const dist = Math.hypot(nx - this.target.x, ny - this.target.y);
      this.energy = Math.min(1, this.energy + dist * 2.2);
      this.target.set(nx, ny);
      this.px.set(x, y);
      this.lastMove = performance.now();
      this.moved = true;
    };

    window.addEventListener('pointermove', (e) => onPointer(e.clientX, e.clientY), { passive: true });
    window.addEventListener('pointerdown', (e) => onPointer(e.clientX, e.clientY), { passive: true });
    window.addEventListener(
      'touchmove',
      (e) => {
        const touch = e.touches[0];
        if (touch) onPointer(touch.clientX, touch.clientY);
      },
      { passive: true }
    );
    window.addEventListener('scroll', () => this.readScroll(), { passive: true });
    window.addEventListener('resize', () => this.readScroll());

    this.readScroll();
    this.scroll = this.scrollTarget;
  }

  readScroll() {
    const max = Math.max(1, this.storyMax());
    this.scrollTarget = clamp(window.scrollY / max, 0, 1);
    const footerH = this.footerEl?.offsetHeight || window.innerHeight;
    this.footer = clamp((window.scrollY - max) / Math.max(1, footerH), 0, 1);
  }

  update(dt) {
    if (this.coarse && (performance.now() - this.lastMove) / 1000 > 2.5) {
      this.target.multiplyScalar(Math.max(0, 1 - dt * 1.5));
    }
    this.ndc.x = damp(this.ndc.x, this.target.x, 3.2, dt);
    this.ndc.y = damp(this.ndc.y, this.target.y, 3.2, dt);
    this.fast.x = damp(this.fast.x, this.target.x, 14, dt);
    this.fast.y = damp(this.fast.y, this.target.y, 14, dt);
    this.energy = damp(this.energy, 0, 1.6, dt);
    this.energyS = damp(this.energyS, this.energy, 5, dt);

    const prevScroll = this.scroll;
    this.scroll = damp(this.scroll, this.scrollTarget, 2.6, dt);
    if (Math.abs(this.scroll - this.scrollTarget) < 1e-6) {
      this.scroll = this.scrollTarget;
    }
    this.scrollVel = (this.scroll - prevScroll) / Math.max(dt, 1e-4);
    this.footerS = damp(this.footerS, this.footer, 2.6, dt);
  }
}
