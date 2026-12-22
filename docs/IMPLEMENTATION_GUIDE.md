# Implementation Guide: Recreating "One Thread" (`ysuriadesign.co`)

This guide explains how the recreated front-end in this repository is structured, how each architectural layer works, and how to customize or extend it with your own 3D models, project media, and audio tracks.

---

## 1. Project Architecture

```text
├── index.html                  # Semantic HTML shell (#gl, #scroll, #ui, #footer, #work-modal, #loader, #cursor)
├── package.json                # Vite + Three.js dependencies
├── vite.config.js              # Vite build config
├── docs/
│   ├── ANALYSIS.md             # Full REA reverse-engineering specification
│   └── IMPLEMENTATION_GUIDE.md # This implementation guide
└── src/
    ├── main.js                 # Boot sequence, shader pre-warm, render loop, adaptive DPR
    ├── data/
    │   └── content.js          # Chapters, stats, work portfolio items, frame tags, look palettes
    ├── styles/
    │   ├── tokens.css          # Design tokens (palette, typography, gutter, easing)
    │   └── main.css            # Complete HUD, modal, preloader, cursor, rail & responsive CSS
    ├── engine/
    │   ├── math.js             # Seeded PRNG, damp/smoothstep, Catmull-Rom + PCHIP timeline
    │   ├── input.js            # Virtual scroll tracker, footer progress, pointer energy & NDC
    │   ├── audio.js            # Web Audio API dynamic filter/reverb + synthesized SFX
    │   └── scene.js            # Three.js WebGL scene, 6 chapter worlds, thread spline, post-FX
    └── ui/
        ├── hud.js              # Top bar, split-char chapter reveal, rail, index, work labels, tags
        └── modal.js            # Glassmorphic work showcase carousel modal with keyboard nav
```

---

## 2. Step-by-Step Recreation Details

### Step 1: Virtual Scroll + Fixed Canvas Shell (`index.html`, `src/styles/main.css`)
1. Lock `#gl` (`<canvas>`) at `position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 0`.
2. Use a `1px`-wide `#scroll` element (`height: <keyframes * 46>vh`) to generate native browser scrollbar physics (`window.scrollY`) while keeping all UI overlays fixed inside `main#ui` (`pointer-events: none`, interactive children `pointer-events: auto`).
3. Place `footer#footer` (`min-height: 40svh`) below `#scroll` in normal document flow so scrolling past `100%` of the story naturally reveals the footer from below while fading out the HUD (`body.footer-on`).
4. Gate scrolling on initial load with `html.gate { overflow: hidden }` until the user clicks **Enter with sound** or **Enter muted**.

### Step 2: Design Tokens & Editorial Typography (`src/styles/tokens.css`, `src/styles/main.css`)
1. Load `Geist` variable font (`200–500` weights) via `@import` / Google Fonts with `"Helvetica Neue", sans-serif` fallback.
2. Apply `--ink: #f2eee7`, `--ink-2: #f2eee79e`, `--ink-3: #f2eee747`, `--line: #f2eee72e`, `--accent: #ff3a26`, `--bg: #000000`, `--gutter: clamp(16px, 3.2vw, 48px)`, and `--ease: cubic-bezier(.2, .7, .1, 1)`.
3. Implement the per-character staggered chapter title reveal by splitting words into `.ch-word` spans and characters into `.ch-char` spans with `--i` index delays (`28ms × --i`), transitioning `opacity`, `filter: blur(10px) -> 0`, and `transform: translateY(0.35em) -> 0`.

### Step 3: Smooth Input, Cursor Reticle & Camera Spline (`src/engine/math.js`, `src/engine/input.js`)
1. Track normalized scroll `[0, 1]` and smooth it exponentially (`damp(scroll, scrollTarget, 2.6, dt)`).
2. Track pointer NDC `[-1, 1]` at two speeds (`ndc` at `3.2` for camera parallax and `fast` at `14` for raycasting/shader displacement) plus pointer `energy` decay.
3. Build a `StoryTimeline` with `CatmullRomCurve3` (`centripetal`, `0.5`) for camera `pos`, `look`, `focus`, and `up`, plus Catmull-Rom interpolation for `fov`/`roll` and monotonic **PCHIP** (`pchipL`) for thread distance `L`.

### Step 4: Three.js World, One Thread & Post-Processing (`src/engine/scene.js`)
1. **Continuous Thread**: Construct a closed centripetal `CatmullRomCurve3` passing through all 6 chapter anchor points. Render it with a custom `ShaderMaterial` that displaces vertices away from the cursor ray (with velocity-driven string vibration) and renders travelling energy pulses + a bright head beacon along arc length `L`.
2. **6 Chapter Environments** arranged in a descending spatial arc around `(0, 0, -160)`:
   - **01 Origin**: Ring of 8 faceted basalt boulders + 14 shards reactive to cursor ray, glowing red crosshair laser beams, and floating telemetry labels.
   - **02 Memory**: Procedural weathered monolith/stele + rubble + instanced wind/cursor-parted grass + glowing green `ARTEFACT_SCAN` holographic HUD canvas texture.
   - **03 Refraction**: Extruded rounded-frame `MeshPhysicalMaterial` (`transmission`, `ior: 1.5`, `clearcoat`) tilted subtly by pointer NDC, with 5 3D-to-2D projected discipline tags (`Branding`, `3D`, `Motion`, `Design engineering`, `Product design`).
   - **04 Work**: 4 orbiting rounded-bezel 3D project cards with Canvas2D/media textures, iridescent clearcoat backing, raycast hover tilt, click-to-open modal, and a central glowing energy core/egg.
   - **05 Threshold**: Procedural wind-rippled desert dune mesh with emissive ember path shader and sparkling glints.
   - **06 Network**: Hanging & catenary swaying cables with cursor wake displacement, vertical scrolling dot-matrix LED ticker strips, and radial concentric platform.
3. **Post-Processing Pipeline**: Render scene into an HDR half-float target and run `EffectComposer` + `UnrealBloomPass` + a custom `ShaderPass` implementing chromatic aberration, subtle barrel lens distortion, velocity radial speed streaks, film grain, vignette, and per-chapter `lift/tint` color grading.

### Step 5: Dynamic Web Audio Synthesizer & Sound Effects (`src/engine/audio.js`)
1. Create a Web Audio graph (`masterGain -> lowpass -> compressor -> destination`) with an algorithmic convolution reverb send (`4.2s` stereo impulse decay).
2. Generate continuous ambient layers using filtered looping pink-noise buffers + a 41.2 Hz sub-bass oscillator whose cutoffs and gains modulate dynamically with chapter index, scroll velocity, and modal state (plus optional external MP3 backing track support).
3. Trigger synthesized procedural SFX (`hover`, `click`, `title`, `tag`, `card`, `open`, `close`, `seam`, `release`) via `window` `sfx` custom events.

### Step 6: HUD, Rail & Work Modal (`src/ui/hud.js`, `src/ui/modal.js`)
1. Build the vertical `.rail` ticks positioned directly from each chapter's normalized keyframe offset (`rangeStart / (keyCount - 1)`).
2. Synchronize `.wl` project labels either with raycasted card hover or active camera shot proximity during Chapter 04.
3. Implement `#work-modal` with dynamic `--pc` project accent CSS variable, thumbnail strip, `←`/`→` stepping, `Escape`/backdrop close, and `html.modal-open` scroll locking.

---

## 3. Running & Building

```bash
# Install dependencies
npm install

# Start Vite development server
npm run dev

# Build production bundle
npm run build

# Preview production build
npm run preview
```

---

## 4. Customizing with Your Own Assets

- **Work Media**: Replace the procedural Canvas2D/SVG artwork generators in `src/data/content.js` with your `.webp`, `.webm`, or `.mp4` paths under `public/media/`.
- **3D Character (`figure.v2.glb`)**: Load a custom rigged GLTF/GLB via `GLTFLoader` inside `src/engine/scene.js` to attach an animated character to the Chapter 04–06 flight spline.
- **Soundtrack**: Drop `.mp3` files into `public/media/audio/` and pass their URLs to `AudioEngine` in `src/engine/audio.js`; the engine automatically mixes them with the reactive low-pass filter and convolution reverb.
