# Reverse-Engineering Analysis: `https://ysuriadesign.co/` ("One Thread")

> **Analysis Provenance**: Findings below were derived using **REA (Reverse Engineer Anything)** v7.0.0 via controlled Chromium (`158.0.8127.108`) browser scenario captures (`capture_browser_scenario`), retained network/DOM/accessibility/screenshot views (`inspect_analysis_view`), script export (`export_web_scripts`), and static JavaScript analysis (`analyze_javascript_application`).
> **Scope & Limitations**: Captures reflect one controlled replay on desktop viewport `1440×900` (with audio gated via `Enter muted` and chapter navigation). External media files not requested during the replay (such as full-length modal film MP4s or secondary audio tracks) were observed from static bundle declarations rather than fetched directly.

---

## 1. Executive Summary

`https://ysuriadesign.co/` (**"Yogi Suria — Design Engineer"** / **"One Thread"**) is a scroll-choreographed, single-page WebGL narrative portfolio built with **Vite** and **Three.js r186**. Instead of traditional vertical DOM sections, the entire experience uses a virtual `2530vh` (`count × 46vh`) scroll track driving a **Catmull-Rom 3D camera spline** and **PCHIP-interpolated thread-flight curve** across **6 themed 3D chapters**, unified by a continuous glowing crimson-orange spline (**the "One Thread"**) and a fixed glass/editorial HUD overlay (`#ui`).

---

## 2. Visible Content Inventory

### 2.1 Preloader & Audio Gate (`#loader`)
- **Initial Kicker**: `"Tying the thread"` → transitions after 300ms (`#loader.ready`) to `"Best with headphones"`
- **Progress Indicator**: Horizontal `180px × 1px` progress bar (`#loader-fill`) + zero-padded 3-digit counter (`000` → `100`)
- **Gate Actions**:
  - Primary pill (`data-enter="sound"`): `"Enter with sound"`
  - Secondary pill (`data-enter="mute"`): `"Enter muted"`

### 2.2 Persistent Top Header (`header.top`)
- **Brand Mark (Left)**: `30×30px` circular avatar (`/media/profile.jpg` with `YS` fallback) + `"Yogi Suria"` (`aria-label="One Thread — back to start"`, jumps to `0`)
- **Chapter Counter (Center)**: `00 / 06` (`#count-now` updates dynamically `00` during intro → `01`..`06` across chapters)
- **Controls (Right)**:
  - **Sound Toggle (`#sound-btn`)**: 4-bar equalizer icon + `"Sound off"` / `"Sound on"`
  - **Index Toggle (`#index-btn`)**: Hidden by default on desktop (`#index-btn { display: none }`), with `.index.open` permanently visible top-right list

### 2.3 Intro Hero (`section#intro`)
- **Headline (`h1.intro-title`)**: `"Yogi Suria — design, motion and code, by one person."`
- **Status Line (`p.intro-now`)**: Pulsing green live dot (`#3ddc84`) + `"Currently designing at Jumper"` (links to `https://jumper.exchange`)
- **Scroll Cue (`#cue`)**: `"Scroll"` + animated `38px` vertical accent line

### 2.4 Narrative Chapters (`section#chapter` + `.rail` + `#index`)

| # | Scene ID | Chapter Title | Subtitle (`ch-line`) | Key Metrics (`ch-stats`) |
|---|---|---|---|---|
| **01** | `origin` | `One person` | `"Design engineer and marketing motion designer. Brand, product, motion and code — I do all of it."` | — |
| **02** | `memory` | `Design as we know it is dead` | *(none)* | — |
| **03** | `refraction` | `A new frame of mind` | `"Every discipline, one frame."` | *(5 3D-projected discipline tags)* |
| **04** | `work` | `The work` | `"Staking, restaking, oracles, cross-chain. P2P.org, Kelp DAO, RedStone, LI.FI."` | *(4 interactive 3D work cards + labels)* |
| **05** | `threshold` | `Shipped` | `"Products, campaigns and launch films that grew the numbers. And sites like this one."` | `$6B → $10B` (*TVL at P2P.org while I ran brand and product*) · `$990M → $2B` (*TVL at Kelp DAO*) |
| **06** | `network` | `What’s next` | `"Bring the idea. I’ll take it all the way to launch."` | `130+` (*institutional clients designed for*) · `40+` (*networks shipped across*) |

### 2.5 Chapter 03 Discipline Tags (`#frame-tags`)
Five 3D-anchored glass pills projected onto screen space around the refractive glass portal:
- `Branding` (left) · `3D` (right) · `Motion` (right) · `Design engineering` (left) · `Product design` (right)

### 2.6 Chapter 04 Work Showcase & Modal (`#work-labels` + `#work-modal`)

| # | Project | Role Tag | Accent (`--pc`) | Summary Description | Media Items |
|---|---|---|---|---|---|
| `01` | **P2P.org** | `Brand · Product · Marketing` | `#3b7bff` | *"Brand, product and marketing for the world’s largest non-custodial staking provider. Joined at $6B TVL, left at $10B — decks, one-pagers and campaigns across 40+ networks and 130+ institutional clients."* | 1 cover `.webp`, 1 `.webm` video, 2 `.webp` images |
| `02` | **Kelp DAO** | `Brand · Product · Restaking` | `#3fe0c0` | *"Brand and product design for liquid restaking. Joined at $990M TVL, grew to $2B — product UX, landing page, KUSD stablecoin, Gain Vaults and the BD collateral that took rsETH onto Aave, Morpho, Pendle and SparkLend."* | 1 cover `.webp`, 1 `.webm` video, 2 `.webp` images |
| `03` | **RedStone** | `Brand · Social · Motion` | `#ff2a48` | *"End-to-end brand, social and motion design for a modular oracle network — campaign visuals, a tight social system and launch videos across the funnel."* | 3 `.webm` videos, 1 `.webp` image |
| `04` | **LI.FI · Jumper** | `Launch films · Motion` | `#b35cff` | *"Launch films for Jumper, the cross-chain exchange by LI.FI — Jumper Advanced v2 and Base Season."* | 2 `.mp4` films with sound (`Jumper Advanced v2`, `Base Season`) + `.mp4` loop thumbnails |

### 2.7 Finale & Footer (`section#finale`, `footer#footer`)
- **Finale**: Kicker `"Design engineer · Motion designer · Marketer"` + Headline `"One person. One thread."` (`One thread.` muted in `em`)
- **Footer (`footer.footer`)**:
  - Availability badge: Pulsing red dot + `"Open for new work · 2026"`
  - Headline: `"Let’s build what’s next."`
  - Email CTA: `reachout@yogindersuria.live →` (`mailto:reachout@yogindersuria.live?subject=Project%20enquiry`)
  - Elsewhere Nav: `Portfolio ↗` (`ysuriadesign.com`), `X ↗` (`x.com/suriadesign`), `LinkedIn ↗`
  - Base bar: `© 2026 Yogi Suria` + `"Begin again ↑"` (`data-jump="0"`)
- **Floating Bottom-Right CTA (`a.basic`)**: Dual frosted pills `"Visit basic portfolio"` + `↗` icon (`https://ysuriadesign.com/`)
- **Awwwards Badge (`#awwwards`)**: Fixed right-edge vertical ribbon (`53.08 × 171.358` SVG, `"Site of the Day"` / Nominee badge)

---

## 3. Page Structure & Architecture

### 3.1 Layered Viewport Architecture
```text
z-index: -1   #scroll          1px-wide spacer (height: count * 46vh ≈ 2530vh) driving native scrollY
z-index:  0   canvas#gl        Fixed 100vw × 100vh WebGL canvas (Three.js r186)
z-index:  1   footer#footer    Relative 40svh footer revealed below #scroll with gradient scrim
z-index:  2   main#ui          Fixed 100vw × 100vh pointer-events:none HUD overlay (children pointer-events:auto)
z-index: 60   #work-modal      Fixed full-screen backdrop-blurred project carousel dialog
z-index: 10   #loader          Fixed full-screen black preloader & audio gate (fades on enter)
z-index: 999  #awwwards        Fixed right-edge vertical badge
z-index: 1000 #cursor          Fixed custom 2-part dot + lagging ring reticle (desktop fine pointer only)
```

### 3.2 JavaScript Architecture (`main-CDKUw_fy.js`, 1,033,934 bytes)
Static inspection shows a Vite ES module bundle combining Three.js r186 (`GLTFLoader`, `DRACOLoader`, `MeshoptDecoder`, `RoomEnvironment`) with custom engine modules:
1. **Quality Tiering (`lb()`)**: Auto-detects `low` (coarse pointer + small screen or `?q=low`), `med` (default: `maxDpr: 1.5`, `msaa: 4`, `dust: 9000`, `debris: 12000`, `shadow: 2048`), and `high` (`?q=high`: `maxDpr: 2`, `dust: 12000`, `debris: 18000`). Adaptive DPR scaler monitors frame average every 1s and steps DPR down/up dynamically between `1.0` and `maxDpr`.
2. **World Layout (`gv()`)**: Arranges the 6 chapter environments along a sweeping spiral/arc around `(0, 0, -160)` with radius `160` and descending elevations (`y = 0, -65, -130, -195, -260`), then continues into Chapter 06 (`network`) and `finale`.
3. **Continuous Thread Spline (`d_`)**: A closed centripetal `CatmullRomCurve3` threaded through all 6 chapters' anchor points. Custom vertex shader displaces the tube away from the cursor ray with spring-like oscillation (`sin(uTime * 34.0 - L * 1.7) * uCursorVel`) and fragment shader animates travelling light trains + a glowing pulse head (`uHead`) tracking camera/rider progress.
4. **Scroll Choreography (`xv` / `wv`)**:
   - `56` camera/story keyframes interpolated with `CatmullRomCurve3` (`pos`, `look`, `focus`, `up`), Catmull-Rom scalars (`fov`, `roll`, chase offsets), and **PCHIP** (`pchipL`) monotonic interpolation for thread distance `L`.
   - `Vg` input controller smooths `scroll` (`damp = 2.6`), `ndc` (`3.2`), `fast` (`14`), `energy` (`1.6`), and `footerS` (`2.6`).
5. **Custom Multi-Pass WebGL Post-Processing (`Fg`)**:
   - **SSAO** (`aoMat` + separable bilateral `aoBlurMat`)
   - **Circle of Confusion + Bokeh Depth-of-Field** (`cocMat` → `bokehMat`)
   - **6-Level Mip Bloom Pyramid** (`downMat` prefilter + threshold/knee → `upMat`)
   - **Anamorphic Horizontal Streak** (`streakMat` 4-pass stepped blur `1, 4, 14, 40`)
   - **Volumetric Vapour + Interactive Liquid Simulation (`liqA`/`liqB`)** driven by pointer velocity
   - **Final Composite (`compMat`)**: ACES/exposure tone mapping, lens distortion, chromatic aberration (`uCA`), velocity speed lines, film grain, vignette, flash/letterbox, lift/gain/tint grading, and cursor proximity glow.
6. **Procedural 3D Worlds & Shaders**:
   - **Ch 01 (`origin`)**: 8 sculpted basalt monoliths + 14 shards (`S_` procedural rock geometry) reacting to cursor ray, glowing crosshair laser reticle, 4 live Canvas2D HUD telemetry tags (`SYSTEM_TARGET: ORIGIN`, `LOCK ▲`).
   - **Ch 02 (`memory`)**: Procedural monument/stele (`P_` carved bust + curls), ground rubble, 9,000 instanced wind/cursor-parted grass blades (`B_`), volumetric clouds (`V_`), plus a `1024×660` Canvas2D green thermal/glitch scan monitor (`ARTEFACT_SCAN // LMS-01`, `ORIGIN NIMRUD · 865 BCE`) and holographic wireframe overlay (`H_`/`U_`).
   - **Ch 03 (`refraction`)**: Extruded rounded-rectangle `MeshPhysicalMaterial` glass portal (`transmission: 1`, `ior: 1.5`, `dispersion: 6`, `thickness: 0.5`) with subtle pointer tilt and 5 screen-projected `G_` discipline tags.
   - **Ch 04 (`work`)**: 4 rounded-box work panels (`X_` custom UV-mapped `RoundedBoxGeometry`) orbiting at radius `5.7`, with iridescent clearcoat frames and custom rounded-clip media shaders (`image` / `video` textures), raycast hover tilt, glowing central core/egg + heartbeat shockwaves (`waveR`/`waveA`) that shatter and release the flying GLB character (`figure.v2.glb`) with `AnimationMixer`.
   - **Ch 05 (`threshold`)**: `460×460` procedural desert dune terrain (`sv`) with wind-rippled normal perturbation, cursor-warmed sand, twinkling sand glints, and an emissive ember seam leading to the threshold door.
   - **Ch 06 (`network`)**: 300 hanging + 70 catenary swaying cables (`dv`) with cursor wake displacement and pulsing red signals, 12 vertical `7×N` dot-matrix LED ticker banners (`uv` array cycling `"ONE THREAD"`, `"EVERYTHING IS CONNECTED"`, etc.), and a concentric radial platform.
7. **Dynamic Web Audio Engine (`Yy`)**:
   - Streams `/media/audio/disrespectful.mp3` & `/media/audio/come-n-go.mp3` through a dynamic `BiquadFilter` (cutoff sweeps `[480, 850, 1700, 520, 1300, 2400, 15000]` Hz per chapter, dips on scroll velocity & modal open) + `ConvolverNode` impulse reverb + `DynamicsCompressor`.
   - Synthesizes procedural Brownian/pink noise layers (air rush, seam whoosh, crack rumble, flutter, 41.2 Hz sub bass) and 13 event-driven SFX (`tag`, `card`, `open`, `close`, `seam`, `eyes`, `release`, `hover`, `click`, `title`, `door`, `aura`, `lift`).

---

## 4. Navigation & Interactive Features

- **Custom Dual-Layer Cursor (`#cursor`)**: `6px` crisp white dot tracking pointer directly (`fast`) + `30px` white ring (`48px` when `body.hovering`) lagging via exponential smoothing (`dt * 16`). Disabled on `(pointer: coarse)`.
- **Right Chapter Rail (`#rail`)**: Vertical `1px` track (`height: min(46vh, 380px)`) positioned `calc(var(--gutter) * 0.55 + 53px)` from right (clearing the 53px Awwwards badge), with glowing `--accent` fill (`scaleY`) and tick links positioned proportionally to chapter keyframes (`0%`, `12.96%`, `24.07%`, `38.89%`, `74.07%`, `87.04%`).
- **Top-Right Chapter Index (`#index`)**: Numbered list (`01`–`06`) with smooth scroll-to-chapter (`data-jump`).
- **Keyboard & Modal Controls**: `Escape` closes `#work-modal`; `ArrowLeft` / `ArrowRight` step through project media; clicking backdrop or `.wm-close` dismisses modal; `body.footer-on` fades out the HUD rails/cues cleanly when footer enters.
- **URL Debug/Quality Params**: `?q=low|high`, `?clean` (hides HUD), `?perf`, `?s=<keyframe>`, `?slots`.

---

## 5. Color Palette & Design Tokens

### 5.1 CSS UI Tokens (`main-DzXp2zh8.css`)
| Token | Dark Mode (Default) | Light Mode (`body.light`) | Usage |
|---|---|---|---|
| `--bg` | `#000000` | `#000000` | Canvas & loader background |
| `--ink` | `#f2eee7` | `#141312` | Primary warm off-white editorial text |
| `--ink-2` | `#f2eee79e` (62% alpha) | `#14131299` | Secondary labels, captions, italicized emphasis |
| `--ink-3` | `#f2eee747` (28% alpha) | `#1413124d` | Tertiary hints, counters, separator marks |
| `--line` | `#f2eee72e` (18% alpha) | `#14131233` | Hairline rules, borders, rail track |
| `--accent` | `#ff3a26` | `#ff3a26` | Signature thread crimson-orange (rail fill, numbers, dots, loader bar) |
| Live Status | `#3ddc84` | `#3ddc84` | `"Currently designing at Jumper"` status dot |
| Modal Glass | `#0b0b0df7` + `1px solid #ffffff1a` | — | Work detail modal surface & border |

### 5.2 Per-Chapter 3D Atmosphere Palettes (`Wg` Look Table)
| Stage | Sky Top → Horizon | Fog Color (Density) | Hemi Sky | Streak Tint | Dust Color |
|---|---|---|---|---|---|
| **01 Origin** | `#010204` → `#081116` | `#05080a` (`0.0012`) | `#5f7f8e` | `#ff4a38` | `#a9bec8` |
| **02 Memory (Dead)** | `#010302` → `#07170c` | `#081a0e` (`0.028`) | `#4d8a5c` | `#66ff99` | `#9fe0ab` |
| **03 Refraction** | `#070102` → `#d23a18` | `#3a0904` (`0.016`) | `#ff8a55` | `#ffb080` | `#ffb070` |
| **04 Work** | `#020101` → `#140504` | `#0b0302` (`0.010`) | `#7e5a52` | `#ff4a38` | `#e0a090` |
| **05 Threshold (Shipped)** | `#353b41` → `#7d858b` | `#596168` (`0.006`) | `#8a939c` | `#ff3020` | `#c8ccd0` |
| **06 Network** | `#050000` → `#2c0301` | `#3c0502` (`0.040`) | `#ff2a18` | `#ff4030` | `#ff6a55` |
| **Finale** | `#010204` → `#0a0d12` | `#0a0e12` (`0.0011`) | `#6a7f8a` | `#ff4a38` | `#a9bec8` |

---

## 6. Typography

- **Primary Family**: `"Geist"` variable font (`/fonts/geist-latin-var.woff`, `font-weight: 200 500`), fallback `"Helvetica Neue", sans-serif` (note: `--f-serif` and `--f-mono` are both aliased to `--f-display` for unified grotesque consistency, with `.mono` styled via `12px`, `font-weight: 400`, `letter-spacing: .01em`).
- **Type Scale**:
  - **Finale Title**: `clamp(38px, 6vw, 96px)`, weight `400`, line-height `1.0`, tracking `-0.01em`
  - **Chapter Title**: `clamp(34px, 5vw, 80px)`, weight `300`, line-height `0.96`, tracking `-0.04em`, `max-width: 11.5ch`, `text-wrap: balance` (per-character `translateY(0.35em)` + `blur(10px)` stagger at `28ms × --i`)
  - **Intro Title**: `clamp(26px, 3.3vw, 52px)`, weight `300`, line-height `1.08`, tracking `-0.03em`, `max-width: 19ch`
  - **Work Label Name**: `clamp(30px, 3.2vw, 52px)`, weight `300`, line-height `1.0`, tracking `-0.015em`
  - **Stat Value (`dt`)**: `clamp(28px, 3vw, 46px)`, weight `300`, line-height `1.0`, tracking `-0.03em`
  - **Footer Title**: `clamp(26px, 2.9vw, 44px)`, weight `400`, line-height `1.05`
  - **Chapter Body (`ch-line`)**: `clamp(18px, 1.55vw, 23px)`, line-height `1.3`, `max-width: 34ch`
  - **HUD Micro/Mono**: `12px` (`9.5px` on rail labels, index numbers, telemetry)

---

## 7. Observed Media, 3D & Font Assets

| Asset Path | Type | Observed Size / Usage |
|---|---|---|
| `/fonts/geist-latin-var.woff` | WOFF Variable Font | 40,624 bytes · Preloaded UI/display font (`200–500`) |
| `/models/figure.v2.glb` | GLTF Binary | 1,964,140 bytes · Animated character emerging in Ch 04 → Ch 06 |
| `/media/profile.jpg` | JPEG | 16,778 bytes · Top-left `30×30px` circular avatar |
| `/media/work/1-p2p/cover.webp` + `2.webp`, `4.webp`, `3.webm` | WebP / WebM | P2P.org 3D card & modal gallery |
| `/media/work/3-kelp/cover.webp` + `2.webp`, `3.webp`, `4.webm` | WebP / WebM | Kelp DAO 3D card & modal gallery |
| `/media/work/2-redstone/cover.webm` + `3.webm`, `4.webm`, `2.webp` | WebM / WebP | RedStone 3D card & modal gallery |
| `/media/jumper/advanced-v2-loop.mp4`, `advanced-v2.mp4`, `base-loop.mp4`, `base.mp4` | MP4 | LI.FI · Jumper 3D card & sound-enabled launch films |
| `/media/audio/disrespectful.mp3`, `/media/audio/come-n-go.mp3` | MP3 | Ambient soundtrack routed through dynamic chapter low-pass & reverb |
