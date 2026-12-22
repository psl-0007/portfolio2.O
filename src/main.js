import './styles/main.css';
import { AudioEngine } from './engine/audio.js';
import { InputController } from './engine/input.js';
import { createExperience } from './engine/scene.js';
import { HudController } from './ui/hud.js';

function boot() {
  const canvas = document.getElementById('gl');
  const scrollEl = document.getElementById('scroll');
  const loaderEl = document.getElementById('loader');
  const loaderFill = document.getElementById('loader-fill');
  const loaderPct = document.getElementById('loader-p');

  const setProgress = (val) => {
    loaderFill.style.transform = `scaleX(${val})`;
    loaderPct.textContent = String(Math.round(val * 100)).padStart(3, '0');
  };

  setProgress(0.15);

  const audio = new AudioEngine(document.getElementById('sound-btn'));
  const exp = createExperience(canvas);
  const storyMax = () => Math.max(1, scrollEl.offsetHeight - window.innerHeight);
  const input = new InputController(storyMax);

  const chapterStarts = exp.stages.slice(0, 6).map((_, i) => (exp.story.ranges[i] ? exp.story.ranges[i][0] : 0));
  const hud = new HudController({
    onJump: (chapterNum) => {
      const targetKey = chapterNum === 0 ? 0 : chapterStarts[chapterNum - 1] + 0.35;
      window.scrollTo({
        top: (targetKey / (exp.story.count - 1)) * storyMax(),
        behavior: 'smooth'
      });
    }
  });
  hud.layoutRail(chapterStarts.map((k) => k / (exp.story.count - 1)));

  setProgress(0.65);
  exp.prewarm();
  setProgress(1);

  setTimeout(() => {
    loaderEl.classList.add('ready');
    const kicker = loaderEl.querySelector('.loader-k');
    if (kicker) kicker.textContent = 'Best with headphones';
  }, 280);

  loaderEl.querySelectorAll('[data-enter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.enter(btn.dataset.enter === 'sound');
      loaderEl.classList.add('done');
      document.documentElement.classList.remove('gate');
    });
  });

  let prev = performance.now();
  let elapsed = 0;

  const loop = (now) => {
    const dt = Math.min((now - prev) / 1000, 1 / 20);
    prev = now;
    elapsed += dt;
    input.update(dt);
    exp.renderFrame({ dt, time: elapsed, input, hud, audio });
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot();
