import { CHAPTERS } from '../data/content.js';

const pad2 = (n) => String(n).padStart(2, '0');

export class WorkLabels {
  constructor(projects, onOpen) {
    this.root = document.getElementById('work-labels');
    this.active = -1;
    this.seen = false;
    this.items = projects.map((project, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wl';
      btn.style.setProperty('--pc', project.color);
      btn.setAttribute('aria-label', `${project.name}, ${project.tag}. View work`);
      btn.innerHTML = `
        <span class="wl-row mono">
          <span class="wl-num">${pad2(idx + 1)}</span>
          <span class="wl-rule" aria-hidden="true"></span>
          <span class="wl-tag">${project.tag}</span>
        </span>
        <span class="wl-name">${project.name}</span>
        <span class="wl-cta mono">View work <i aria-hidden="true">↗</i></span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onOpen(idx);
      });
      this.root.appendChild(btn);
      return { el: btn };
    });
  }

  show(idx, hot = false) {
    if (idx !== this.active) {
      if (this.active >= 0) this.items[this.active].el.classList.remove('on', 'hot');
      this.active = idx;
      if (idx >= 0) {
        this.items[idx].el.classList.add('on');
        this.seen = true;
        window.dispatchEvent(new CustomEvent('sfx', { detail: 'card' }));
      }
      document.body.classList.toggle('work-card', idx >= 0 || this.seen);
    }
    if (idx >= 0) {
      this.items[idx].el.classList.toggle('hot', hot);
    }
  }

  reset() {
    this.show(-1);
    this.seen = false;
    document.body.classList.remove('work-card');
  }
}

export class FrameTags {
  constructor(defs) {
    this.root = document.getElementById('frame-tags');
    this.items = defs.map(({ label, at, side }, idx) => {
      const el = document.createElement('div');
      el.className = `ft-tag ${side < 0 ? 'l' : 'r'}`;
      el.style.setProperty('--i', idx);
      el.innerHTML = `<i class="ft-dot"></i><i class="ft-lead"></i><span class="mono">${label}</span>`;
      this.root.appendChild(el);
      return {
        el,
        at,
        on: false,
        side: side < 0 ? 'l' : 'r',
        cur: side < 0 ? 'l' : 'r',
        span: el.querySelector('span'),
        width: 0,
        nudge: 0
      };
    });
  }

  update(projectFn, amount, scratchVec2) {
    const count = this.items.length;
    document.body.classList.toggle('frame-tags-on', amount > 0.5 / (count + 0.5));
    this.items.forEach((item, idx) => {
      const visible = projectFn(item.at, scratchVec2) && amount > (idx + 0.5) / (count + 0.5);
      if (visible) {
        item.el.style.transform = `translate3d(${scratchVec2.x.toFixed(1)}px, ${scratchVec2.y.toFixed(1)}px, 0)`;
        this.fit(item, scratchVec2.x, scratchVec2.y);
      }
      if (visible !== item.on) {
        item.on = visible;
        item.el.classList.toggle('on', visible);
        if (visible) {
          window.dispatchEvent(new CustomEvent('sfx', { detail: { name: 'tag', arg: idx } }));
        }
      }
    });
  }

  fit(item, x, y) {
    const w = window.innerWidth;
    let side = item.side;
    let nudge = 0;

    if (w <= 720) {
      item.width ||= item.span.offsetWidth;
      const needed = 24 + item.width + 8;
      const avail = {
        r: w - x - (Math.abs(y - window.innerHeight / 2) < 96 ? 48 : 0),
        l: x
      };
      if (avail[side] < needed) {
        const flipped = side === 'r' ? 'l' : 'r';
        if (avail[flipped] >= needed) side = flipped;
        else nudge = Math.ceil(needed - avail[side]);
      }
    }

    if (side !== item.cur) {
      item.cur = side;
      item.el.classList.toggle('l', side === 'l');
      item.el.classList.toggle('r', side === 'r');
    }
    if (nudge !== item.nudge) {
      item.nudge = nudge;
      item.span.style[side === 'r' ? 'marginLeft' : 'marginRight'] = nudge ? `${-nudge}px` : '';
      item.span.style[side === 'r' ? 'marginRight' : 'marginLeft'] = '';
    }
  }

  hide() {
    document.body.classList.remove('frame-tags-on');
    this.items.forEach((item) => {
      item.on = false;
      item.el.classList.remove('on');
    });
  }
}

export class HudController {
  constructor({ onJump }) {
    this.onJump = onJump;
    this.chapterEl = document.getElementById('chapter');
    this.titleEl = document.getElementById('ch-title');
    this.lineEl = document.getElementById('ch-line');
    this.statsEl = document.getElementById('ch-stats');
    this.numEl = document.getElementById('ch-num');
    this.countEl = document.getElementById('count-now');
    this.introEl = document.getElementById('intro');
    this.finaleEl = document.getElementById('finale');
    this.cueEl = document.getElementById('cue');
    this.railEl = document.getElementById('rail');
    this.cursorEl = document.getElementById('cursor');
    this.dotEl = this.cursorEl.querySelector('.c-dot');
    this.ringEl = this.cursorEl.querySelector('.c-ring');

    this.current = -2;
    this.countCurrent = -1;
    this.footerOn = false;
    this.swapTimer = null;

    // Build rail fill & ticks
    this.railFill = document.createElement('i');
    this.railFill.className = 'rail-fill';
    this.railEl.appendChild(this.railFill);

    this.railLinks = CHAPTERS.map((ch, i) => {
      const a = document.createElement('a');
      a.href = '#';
      a.dataset.jump = String(i + 1);
      a.innerHTML = `<span>${pad2(i + 1)} ${ch.title}</span>`;
      a.setAttribute('aria-label', `Chapter ${i + 1}: ${ch.title}`);
      this.railEl.appendChild(a);
      return a;
    });

    // Build top-right index list
    const listEl = document.getElementById('index-list');
    this.indexLinks = CHAPTERS.map((ch, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<a href="#" data-jump="${i + 1}"><small>${pad2(i + 1)}</small>${ch.title}</a>`;
      listEl.appendChild(li);
      return li.firstElementChild;
    });

    document.addEventListener('click', (e) => {
      const target = e.target.closest('[data-jump]');
      if (!target) return;
      e.preventDefault();
      this.onJump(Number(target.dataset.jump));
    });

    document.addEventListener('pointerover', (e) => {
      document.body.classList.toggle('hovering', Boolean(e.target.closest('a, button, .wm-thumb')));
    });

    this.cx = window.innerWidth / 2;
    this.cy = window.innerHeight / 2;
    this.tx = this.cx;
    this.ty = this.cy;

    document.addEventListener('pointerleave', () => this.cursorEl.classList.add('away'));
    document.addEventListener('pointerenter', () => this.cursorEl.classList.remove('away'));
    window.addEventListener(
      'pointermove',
      (e) => {
        this.tx = e.clientX;
        this.ty = e.clientY;
        this.cursorEl.classList.remove('away');
      },
      { passive: true }
    );
  }

  layoutRail(fractions) {
    fractions.forEach((f, i) => {
      if (this.railLinks[i]) {
        this.railLinks[i].style.top = `${f * 100}%`;
      }
    });
  }

  setChapter(idx) {
    if (idx === this.current) return;
    this.current = idx;
    clearTimeout(this.swapTimer);
    this.chapterEl.classList.remove('on');

    if (idx >= 0 && idx < CHAPTERS.length) {
      const ch = CHAPTERS[idx];
      this.swapTimer = setTimeout(() => {
        let charIdx = 0;
        this.titleEl.innerHTML = ch.title
          .split(' ')
          .map(
            (word) =>
              `<span class="ch-word">${[...word]
                .map((c) => `<span class="ch-char" style="--i:${charIdx++}">${c}</span>`)
                .join('')}</span>`
          )
          .join(' ');
        this.titleEl.setAttribute('aria-label', ch.title);

        this.lineEl.textContent = ch.line || '';
        this.lineEl.hidden = !ch.line;

        const stats = (ch.stats || []).filter(([v]) => v);
        this.statsEl.innerHTML = stats
          .map(([v, d], i) => `<div style="--j:${i}"><dt>${v}</dt><dd class="mono">${d}</dd></div>`)
          .join('');
        this.statsEl.hidden = !stats.length;
        this.numEl.textContent = pad2(idx + 1);

        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (this.current === idx) {
              this.chapterEl.classList.add('on');
              window.dispatchEvent(new CustomEvent('sfx', { detail: 'title' }));
            }
          })
        );
      }, 360);
    }

    this.railLinks.forEach((a, i) => a.classList.toggle('on', i === idx));
    this.indexLinks.forEach((a, i) => a.classList.toggle('on', i === idx));
  }

  update({ sceneF, progress, chapterLocal, introAmt, finaleAmt, footerAmt, dt }) {
    const nearest = Math.round(sceneF);
    const countVal = introAmt > 0.5 ? 0 : Math.min(CHAPTERS.length, Math.max(1, nearest + 1));
    if (countVal !== this.countCurrent) {
      this.countCurrent = countVal;
      this.countEl.textContent = pad2(countVal);
    }

    const showChapter = Math.abs(sceneF - nearest) < 0.36 && nearest < CHAPTERS.length && introAmt < 0.5 && finaleAmt < 0.3;
    this.setChapter(showChapter ? nearest : -1);
    this.chapterEl.style.setProperty('--p', chapterLocal.toFixed(3));

    this.introEl.style.opacity = String(introAmt);
    this.introEl.style.filter = `blur(${((1 - introAmt) * 10).toFixed(1)}px)`;
    this.cueEl.style.opacity = String(Math.max(0, introAmt * 1.4 - 0.4));
    this.finaleEl.classList.toggle('on', finaleAmt > 0.5);

    const footerActive = footerAmt > 0.12;
    if (footerActive !== this.footerOn) {
      this.footerOn = footerActive;
      document.body.classList.toggle('footer-on', footerActive);
    }

    this.railFill.style.transform = `scaleY(${progress.toFixed(4)})`;

    // Lagging cursor ring
    const k = Math.min(1, dt * 16);
    this.cx += (this.tx - this.cx) * k;
    this.cy += (this.ty - this.cy) * k;
    this.dotEl.style.transform = `translate3d(${this.tx}px, ${this.ty}px, 0)`;
    this.ringEl.style.transform = `translate3d(${this.cx}px, ${this.cy}px, 0)`;
  }
}
