# Progress

Last updated: 2026-12-23

## Where it stands

The front page and chapters 01–03 have been compared against the reference, [ysuriadesign.co](https://ysuriadesign.co/), and reworked to match it. Chapters 04–06 have not been compared yet.

## Run it

```bash
npm install
npm run dev
```

Use the URL Vite prints. Port 5173 was taken by another project on this machine, so it may not be 5173.

## Compare with the reference

```bash
node scripts/compare.mjs k6.3,k7.8,k9.7 http://localhost:5173/
```

Saves matching screenshots of both sites. `k7.8` is a camera keyframe; use keyframes rather than scroll fractions, because the two scroll lengths differ. Options are listed at the top of the script. It needs a Chrome or Playwright Chromium on this Mac.

## Done: front page

| What | Where |
|---|---|
| Jagged, pitted slate rocks with red rim light, plus 14 pebbles | `src/engine/hero.js`, `src/engine/scene.js` |
| Thin glowing cross beams, red haze, embers and dust | `src/engine/hero.js`, `src/engine/scene.js` |
| Liquid smear that follows the cursor, with colour fringes | `src/engine/flow.js`, `src/engine/scene.js` |
| Light thread bends further away from the cursor | `src/engine/scene.js` |
| Softer bloom, vignette and colour fringing on the front page | `src/data/content.js` |
| Headline fits on two lines | `src/styles/main.css` |
| "Currently designing at Jumper" line removed | `index.html` |
| Portfolio button is a single pill linking to https://panshul.vercel.app/ | `index.html` |
| Larger flat-faced grey rocks, placed to match the reference | `src/engine/scene.js`, `src/engine/hero.js` |
| Softer grey and orange dust, out-of-focus blur, no square stars | `src/engine/hero.js`, `src/engine/dof.js` |
| Maroon haze with a blue tint behind the ring | `src/engine/scene.js`, `src/data/content.js` |

The rocks and background also show in chapter 01, which uses the same scene. The smear and the thread bend apply to every chapter. The smear is off for visitors who prefer reduced motion.

The new code was written for this project, after reading the reference's published script for behaviour and values.

Checked on desktop: about 60 fps on this Mac, the production build succeeds, and screenshots were compared side by side with the reference.

## Done: chapter 02, "Design as we know it is dead"

| What | Where |
|---|---|
| Carved head with curls and ribbed headdress, broken fragments, rubble | `src/engine/memory.js` |
| Grass that moves in the wind and parts around the cursor | `src/engine/memory.js` |
| Scan monitor with rotating hologram; it glitches under the cursor | `src/engine/memory.js` |
| Green backlight, drifting particles, moonlight with shadows | `src/engine/memory.js` |
| Depth of field | `src/engine/dof.js` |
| Light streaks and a filmic tone curve, switched on per chapter | `src/engine/scene.js`, `src/data/content.js` |
| Two missing camera keyframes, so chapters 01–02 frame like the reference | `src/engine/scene.js` |
| Shaders for each mix of chapters are built during loading | `src/engine/scene.js` |

Chapter 01 also gained a red haze and more embers as you scroll into it. The front page looks as it did.

Checked on desktop: 60 fps at 1x and 2x pixel scale (headless Chromium on this Mac), ready in 1.1–1.9 s, build succeeds, all six chapters render without console errors.

Differences left on chapter 02: the head is a little darker and the thread has a few small breaks where grass crosses it; the reference's hologram is more solid and its particles brighter.

The ground is a square plane that `featherIntoIsland` (`src/engine/memory.js`) dissolves into a ragged island, so no straight edge shows. Chapter 03's floor is still a plain circle (`buildRefractionStage` in `src/engine/scene.js`) and shows as a hard-edged disc while leaving chapter 02 (keyframe 11.6); fix it when chapter 03 is reworked.

## Done: chapter 03, "A new frame of mind"

| What | Where |
|---|---|
| Rolling dunes in place of the flat round disc | `src/engine/refraction.js` |
| Rock mound under 11,000 grass blades that sway and part around the cursor | `src/engine/refraction.js` |
| Clear glass frame with colour fringes at its edges | `src/engine/refraction.js` |
| Low sun, mist, rising embers and soft motes | `src/engine/refraction.js` |
| Filmic tone curve, tighter horizon glow, warm lens streak | `src/data/content.js`, `src/engine/scene.js` |
| Thread is thinner, dimmer near the camera, and no longer swells under the cursor | `src/engine/scene.js` |
| Three camera keyframes for the flight through the frame, in place of one | `src/engine/scene.js` |
| Frame tag dots are white again (the footer's `.ft-dot` style was overriding them) | `src/styles/main.css` |

The thread changes also apply to chapter 04. The front page and chapter 02 were compared before and after and look the same.

Checked on desktop: 60 fps at 1x and 2x pixel scale (headless Chromium on this Mac), after halving the resolution of the pass that draws what shows through the glass. The production build succeeds.

Differences left on chapter 03: the grass is a little brighter and denser, its outline is blockier from far away, and the dune ridges on the horizon are flatter than the reference's.

## Decisions

- Desktop only. Do not optimise or test for mobile. Mobile code that was already in the project has been left in place.

## Still open

1. **Fix before publishing: the site still has the reference owner's details.**
   - Contact email, portfolio, X and LinkedIn links in the footer (`index.html`). Enquiries would go to them.
   - Projects, job history and TVL figures (`src/data/content.js`), shown under the name Panshul Sharma.
2. Chapter 04, "The work": an earlier check found no project cards when scrolling to it. On 2026-12-23 the P2P.org card did appear; it is now at keyframe 23. The other cards have not been checked. A faint box shows behind the centre orb in that view.
3. Differences left on the front page, kept on purpose: the red cross and thread (white centre flare, purer red, small labels), the headline size, the progress line position and no "X" or "Book a call" buttons. The smear is also lighter than the reference.

## Backup

The project is not a git repository. Copies of `src` are in temporary folders that a reboot or cleanup can delete:

- before the front page changes: `/private/tmp/claude-501/s/678404239322/scratchpad/src-backup`
- before the chapter 02 changes: `/private/tmp/claude-501/s/599780824801/scratchpad/src-before-ch2`
- before the chapter 03 changes: `/private/tmp/claude-501/s/640155871407/scratchpad/src-before-ch3`

## Browser tools tried (none kept)

- `browser-use` skill: did not work with the current library; removed.
- Obscura: installed, then removed.
- `agent-browser`: read only, not installed.
