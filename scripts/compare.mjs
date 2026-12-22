// Screenshot the reference site and this project at the same scroll positions, for side-by-side comparison.
//
//   node scripts/compare.mjs [positions] [localUrl]
//   node scripts/compare.mjs 0,0.04,0.16 http://localhost:5173/
//
// positions  comma separated. A plain number is a fraction of the story scroll (0 = front page, 1 = end).
//            k<n> is camera keyframe n (k0, k8.5 ...). Use this to compare the two sites: their scroll
//            lengths differ, so the same fraction is not the same shot.
// localUrl   the URL `npm run dev` prints
//
// Env: REF=<url>  ONLY=ref|mine  OUT=<folder>  FPS=1  DPR=2  MX=0.5 MY=0.5 (pointer)  CHROME=<path>
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';

const [positions = '0,0.04,0.09,0.13,0.16,0.19,0.22', localUrl = 'http://localhost:5173/'] = process.argv.slice(2);
const { REF = 'https://ysuriadesign.co/', ONLY, FPS } = process.env;
const OUT = process.env.OUT || path.join(tmpdir(), 'portfolio-compare');
const W = 1440;
const H = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const cache = path.join(homedir(), 'Library/Caches/ms-playwright');
  const builds = existsSync(cache) ? readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse() : [];
  const candidates = [
    ...builds.map((d) => path.join(cache, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ];
  const found = candidates.find(existsSync);
  if (!found) throw new Error('No Chrome found. Set CHROME=<path to the browser binary>.');
  return found;
}

async function capture(name, url) {
  const profile = mkdtempSync(path.join(tmpdir(), 'compare-profile-'));
  const proc = spawn(findChrome(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${W},${H}`, '--use-angle=metal', '--enable-gpu', '--hide-scrollbars', '--mute-audio', 'about:blank']);
  try {
    const port = await new Promise((res, rej) => {
      proc.stderr.on('data', (d) => {
        const m = /ws:\/\/127\.0\.0\.1:(\d+)/.exec(d);
        if (m) res(m[1]);
      });
      proc.on('exit', () => rej(new Error('Chrome exited before it was ready')));
    });
    const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));

    let id = 0;
    const waiting = new Map();
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id) waiting.get(m.id)?.(m);
      if (m.method === 'Runtime.exceptionThrown') console.log('PAGE ERROR', m.params.exceptionDetails.exception?.description?.slice(0, 600));
      if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) {
        console.log('CONSOLE', String(m.params.args[0]?.value ?? m.params.args[0]?.description).slice(0, 900));
      }
    };
    const send = (method, params = {}) =>
      new Promise((r) => {
        waiting.set(++id, r);
        ws.send(JSON.stringify({ id, method, params }));
      });
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
    const move = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });

    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: +(process.env.DPR || 1), mobile: false });
    await send('Page.navigate', { url });

    // wait for the loader's "Enter muted" button, then press it
    const button = `document.querySelector('[data-enter="mute"]')`;
    let ready = false;
    for (let i = 0; i < 90 && !ready; i++) {
      await sleep(1000);
      ready = await run(`(()=>{const b=${button};return !!b && b.offsetParent!==null && +getComputedStyle(b).opacity>0.5 && +getComputedStyle(b.parentElement).opacity>0.5})()`);
    }
    if (!ready) throw new Error(`${url} never offered "Enter muted". Is it running?`);
    await sleep(1200);
    const [bx, by] = await run(`(()=>{const r=${button}.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
    await move(bx, by);
    await sleep(200);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: bx, y: by, button: 'left', clickCount: 1 });
    await sleep(1500);
    // if the click did not take, the loader would cover every screenshot
    await run(`(()=>{const b=${button};if(b&&b.offsetParent!==null&&+getComputedStyle(b.parentElement).opacity>0.5)b.click()})()`);
    await move(W * +(process.env.MX || 0.5), H * +(process.env.MY || 0.5));
    await sleep(2500);

    for (const at of positions.split(',')) {
      // both sites size the scroll track as (keyframes * 46vh), which gives the keyframe count back
      const to = at.startsWith('k')
        ? `${+at.slice(1)} / (Math.round(el.offsetHeight / (0.46 * innerHeight)) - 1)`
        : `${+at}`;
      await run(`(()=>{const el=document.getElementById('scroll');window.scrollTo(0,(el.offsetHeight-innerHeight)*(${to}))})()`);
      await sleep(5000);
      const file = path.join(OUT, `${name}-${at.replace('.', '_')}.jpg`);
      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
      writeFileSync(file, Buffer.from(shot.result.data, 'base64'));
      let note = `chapter ${await run(`document.getElementById('count-now')?.textContent`)}`;
      if (FPS) {
        const fps = await run(`new Promise(r=>{let n=0,t0=performance.now();const f=()=>{n++;performance.now()-t0<3000?requestAnimationFrame(f):r(n/3)};requestAnimationFrame(f)})`);
        note += `, ${fps.toFixed(0)} fps`;
      }
      console.log(file, `(${note})`);
    }
    ws.close();
  } finally {
    proc.kill();
    await sleep(500);
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}

mkdirSync(OUT, { recursive: true });
if (ONLY !== 'mine') await capture('ref', REF);
if (ONLY !== 'ref') await capture('mine', localUrl);
process.exit(0);
