# One Thread — Scroll-Choreographed 3D Design Engineer Portfolio

A faithful front-end recreation of [ysuriadesign.co](https://ysuriadesign.co/) built from REA reverse-engineering analysis using **Vite**, **Three.js**, **GLSL Shaders**, and the **Web Audio API**.

## Features

- **Audio-Gated Preloader**: Real shader/scene warm-up progress bar with `Enter with sound` / `Enter muted` choice.
- **6-Chapter 3D Narrative Journey**: Scroll-driven (`2530vh`) Catmull-Rom & PCHIP camera choreography across **Origin**, **Memory**, **Refraction**, **Work**, **Threshold**, and **Network**.
- **Interactive "One Thread" Spline**: Custom GLSL tube shader with cursor repulsion, velocity-reactive string vibration, and travelling pulse trains.
- **Post-Processing Pipeline**: Half-float HDR rendering with Unreal Bloom, chromatic aberration, velocity blur, film grain, vignette, and per-chapter atmospheric color grading.
- **Interactive 3D Work Cards & Glassmorphic Modal**: Raycast-tilted 3D panels in Chapter 04 (`P2P.org`, `Kelp DAO`, `RedStone`, `LI.FI · Jumper`) that open a full keyboard-navigable showcase modal.
- **Procedural Web Audio Synthesizer**: Real-time chapter-reactive ambient noise/sub-bass beds, algorithmic reverb, and synthesized UI sound effects (zero external audio files required).
- **Editorial HUD**: Geist typography, split-character staggered reveals, vertical chapter rail with live progress fill, custom spring-damped reticle cursor, and responsive mobile layout.

## Quick Start

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm run preview
```

## Documentation

- [Reverse-Engineering Analysis (`docs/ANALYSIS.md`)](docs/ANALYSIS.md)
- [Implementation Guide (`docs/IMPLEMENTATION_GUIDE.md`)](docs/IMPLEMENTATION_GUIDE.md)
