export class WorkModal {
  constructor(projects) {
    this.projects = projects;
    this.el = document.getElementById('work-modal');
    this.stage = document.getElementById('wm-stage');
    this.thumbs = document.getElementById('wm-thumbs');
    this.titleEl = document.getElementById('wm-title');
    this.descEl = document.getElementById('wm-desc');
    this.projectIdx = 0;
    this.mediaIdx = 0;
    this.isOpen = false;

    this.el.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) this.close();
    });
    document.getElementById('wm-prev').addEventListener('click', () => this.step(-1));
    document.getElementById('wm-next').addEventListener('click', () => this.step(1));

    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') this.close();
      else if (e.key === 'ArrowRight') this.step(1);
      else if (e.key === 'ArrowLeft') this.step(-1);
    });
  }

  open(index) {
    const project = this.projects[index];
    if (!project) return;

    window.dispatchEvent(new CustomEvent('sfx', { detail: 'open' }));
    this.projectIdx = index;
    this.el.style.setProperty('--pc', project.color);
    this.titleEl.textContent = project.name;
    this.descEl.textContent = project.desc;
    this.thumbs.innerHTML = '';

    project.media.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wm-thumb';
      btn.setAttribute('aria-label', item.label || `${project.name} — ${idx + 1}`);
      if (item.type === 'image') {
        btn.style.backgroundImage = `url("${item.src}")`;
      } else {
        const video = document.createElement('video');
        video.src = item.thumb || item.src;
        video.muted = true;
        video.playsInline = true;
        video.preload = 'metadata';
        btn.appendChild(video);
      }
      btn.addEventListener('click', () => this.show(idx));
      this.thumbs.appendChild(btn);
    });

    this.isOpen = true;
    this.el.classList.add('open');
    this.el.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('modal-open');
    this.show(0);
  }

  show(index) {
    const project = this.projects[this.projectIdx];
    const item = project?.media[index];
    if (!item) return;

    this.mediaIdx = index;
    this.stage.querySelectorAll('video').forEach((v) => v.pause());
    this.stage.innerHTML = '';

    let mediaEl;
    if (item.type === 'video') {
      mediaEl = document.createElement('video');
      mediaEl.src = item.src;
      mediaEl.playsInline = true;
      mediaEl.loop = !item.sound;
      mediaEl.controls = Boolean(item.sound);
      mediaEl.muted = !item.sound;
      mediaEl.autoplay = true;
      mediaEl.play().catch(() => {
        mediaEl.muted = true;
        mediaEl.play().catch(() => {});
      });
    } else {
      mediaEl = document.createElement('img');
      mediaEl.src = item.src;
      mediaEl.alt = `${project.name} — work sample ${index + 1}`;
      mediaEl.decoding = 'async';
    }
    this.stage.appendChild(mediaEl);

    if (item.label) {
      const cap = document.createElement('p');
      cap.className = item.sound ? 'wm-cap wm-cap-hi mono' : 'wm-cap mono';
      cap.textContent = item.label;
      this.stage.appendChild(cap);
    }

    [...this.thumbs.children].forEach((thumb, i) => {
      thumb.classList.toggle('on', i === index);
    });
  }

  step(delta) {
    const total = this.projects[this.projectIdx]?.media.length || 0;
    if (!total) return;
    this.show((this.mediaIdx + delta + total) % total);
  }

  close() {
    if (!this.isOpen) return;
    window.dispatchEvent(new CustomEvent('sfx', { detail: 'close' }));
    this.isOpen = false;
    this.stage.querySelectorAll('video').forEach((v) => v.pause());
    this.el.classList.remove('open');
    this.el.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('modal-open');
    setTimeout(() => {
      if (!this.isOpen) this.stage.innerHTML = '';
    }, 500);
  }
}
