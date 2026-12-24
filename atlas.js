/* Zachariah Ngan, research portfolio. Everything here is an enhancement:
   without it the pages still read in full and the film has native controls. */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const stillness = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

  /* Masthead: menu on small screens, research panel, name once the top tier has scrolled away */
  const header = $('.site-header'), menu = $('.menu-button'), fields = $('.fields');
  const setMenu = open => {
    header.classList.toggle('menu-open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.textContent = open ? 'Close' : 'Menu';
  };
  menu.addEventListener('click', () => setMenu(!header.classList.contains('menu-open')));
  $$('.site-nav a').forEach(a => a.addEventListener('click', () => { setMenu(false); fields.open = false; }));
  document.addEventListener('click', e => { if (fields.open && !fields.contains(e.target)) fields.open = false; });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (fields.open) { fields.open = false; $('summary', fields).focus(); }
    else if (header.classList.contains('menu-open')) { setMenu(false); menu.focus(); }
  });
  fields.addEventListener('focusout', e => { if (e.relatedTarget && !fields.contains(e.relatedTarget)) fields.open = false; });
  const markStuck = () => header.classList.toggle('is-stuck', scrollY > 60);
  addEventListener('scroll', markStuck, { passive: true });
  markStuck();

  /* Story pages: mark the section being read */
  const sectionLinks = $$('.story-nav a');
  if (sectionLinks.length) {
    const targets = sectionLinks.map(a => $(a.getAttribute('href')));
    const mark = () => {
      const line = innerHeight * .34;
      let now = 0;
      targets.forEach((t, i) => { if (t.getBoundingClientRect().top <= line) now = i; });
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) now = targets.length - 1;
      sectionLinks.forEach((a, i) => i === now ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
    };
    addEventListener('scroll', mark, { passive: true });
    mark();
  }

  /* Reactor film: play from a chapter */
  const reactorFilm = $('#reactor-film');
  $$('.film-chapters button').forEach(b => b.addEventListener('click', () => {
    const go = () => { reactorFilm.currentTime = +b.dataset.t; };
    if (reactorFilm.readyState) go(); else reactorFilm.addEventListener('loadedmetadata', go, { once: true });
    reactorFilm.play().catch(() => {});
    reactorFilm.scrollIntoView({ block: 'nearest', behavior: stillness.matches ? 'auto' : 'smooth' });
  }));

  const opening = $('.opening');
  if (opening) film(opening);
  const canvas = $('canvas#plasma');
  if (canvas) reactor(canvas);

  /* Opening film ---------------------------------------------------------- */
  function film(section) {
    const box = $('.film'), bar = $('.film-bar'), copy = $('.opening-copy');
    const start = $('#film-start'), toggle = $('#film-toggle'), seek = $('#film-seek'), time = $('#film-time');
    const captions = $('#film-captions'), step = $('#film-step'), full = $('#film-full'), about = step.textContent;
    const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

    /* Two reels side by side; the box scrolls sideways and snaps to one. The reactor film
       opens as a short silent preview, and loads in full only when someone asks for it. */
    const reels = $$('.reel video', box).map((video, i) => ({
      video, i, source: $('source', video).src, preview: !!video.dataset.preview, begun: false,
      length: () => +video.dataset.length,
      steps: $$(`.film-notes [data-reel="${i}"] li`).map(li => ({ t: +$('button', li).dataset.t, text: $('span', li).textContent, button: $('button', li) }))
    }));
    let now = reels[0];
    reels.forEach(r => r.video.removeAttribute('controls'));
    bar.hidden = false;

    const sync = () => {
      const { video, preview, steps, length } = now, t = video.currentTime, what = preview ? ' the preview' : ' the animation';
      toggle.textContent = video.paused ? 'Play' : 'Pause';
      if (preview) toggle.textContent += ' preview';
      toggle.setAttribute('aria-label', (video.paused ? 'Play' : 'Pause') + what);
      start.hidden = !preview;
      seek.hidden = time.hidden = full.hidden = preview;
      captions.hidden = preview || !video.textTracks.length;
      bar.classList.toggle('is-preview', preview);
      if (preview) { if (step.textContent !== about) step.textContent = about; return; }
      seek.max = length(); seek.value = t; seek.style.setProperty('--fill', (t / length() * 100) + '%');
      seek.setAttribute('aria-valuetext', clock(t) + ' of ' + clock(length()));
      time.textContent = clock(t) + ' / ' + clock(length());
      const at = steps.filter(s => s.t <= t + .05).pop() || steps[0];
      if (step.textContent !== at.text) step.textContent = at.text;
    };
    const play = () => now.video.play().catch(sync);
    const jump = (video, t) => {
      const go = () => { video.currentTime = t; };
      if (video.readyState) go(); else { video.addEventListener('loadedmetadata', go, { once: true }); video.load(); }
    };
    const whole = t => {                                    // from the preview to the film itself, with sound
      const { video } = now;
      if (now.preview) { now.preview = false; video.loop = false; video.muted = false; video.src = now.source; }
      jump(video, t); play(); sync();
    };
    /* On arrival a reel moves by itself, silently, unless the visitor prefers stillness.
       The spinning gas opens on the rotating plasma, close to its poster frame. */
    const arrive = () => {
      const { video } = now;
      if (!now.begun) {
        now.begun = true;
        if (now.preview) { video.muted = video.loop = true; video.src = video.dataset.preview; }
        else if (!stillness.matches) { video.muted = true; jump(video, 162); }
        if (!stillness.matches) play();
      } else if (video.muted && !stillness.matches) play();
      sync();
    };
    const pick = i => {
      if (i === now.i) return;
      now.video.pause(); now = reels[i];
      $$('.film-pick [data-reel]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.reel === i)));
      ends(); arrive(); queue();
    };
    const ends = () => { $('#film-prev').disabled = now.i === 0; $('#film-next').disabled = now.i === reels.length - 1; };
    const slide = i => {
      if (i < 0 || i >= reels.length) return;
      box.scrollTo({ left: i * box.clientWidth, behavior: stillness.matches ? 'auto' : 'smooth' });
      pick(i);
    };
    let settle = 0;                                         // a swipe counts once it has come to rest
    box.addEventListener('scroll', () => { clearTimeout(settle); settle = setTimeout(() => pick(Math.round(box.scrollLeft / box.clientWidth)), 140); }, { passive: true });
    $('#film-prev').addEventListener('click', () => slide(now.i - 1));
    $('#film-next').addEventListener('click', () => slide(now.i + 1));
    $$('.film-pick [data-reel]').forEach(b => b.addEventListener('click', () => slide(+b.dataset.reel)));

    start.addEventListener('click', () => { whole(0); showWhole(); });
    toggle.addEventListener('click', () => now.video.paused ? play() : now.video.pause());
    captions.addEventListener('click', () => {
      const track = now.video.textTracks[0], on = track.mode !== 'showing';
      track.mode = on ? 'showing' : 'hidden';
      captions.setAttribute('aria-pressed', String(on));
    });
    reels.forEach(r => ['play', 'pause', 'timeupdate', 'seeked', 'loadedmetadata'].forEach(e => r.video.addEventListener(e, () => { if (r === now) sync(); })));
    seek.addEventListener('input', () => { now.video.currentTime = +seek.value; sync(); });
    full.addEventListener('click', () => (now.video.requestFullscreen || now.video.webkitEnterFullscreen).call(now.video));
    document.addEventListener('fullscreenchange', () => reels.forEach(r => { r.video.controls = document.fullscreenElement === r.video; }));
    reels.forEach(r => r.steps.forEach(s => s.button.addEventListener('click', () => { slide(r.i); whole(s.t); showWhole(); })));

    /* Pinned reveal. The film starts whole but smaller, beside the title, its left edge
       feathered. Scrolling lifts the title away, clears the feather and brings the film
       to the full stage, where it holds before the page moves on. */
    const roomy = matchMedia('(min-width: 1000px) and (min-height: 600px)');
    let pinned = false, g = null, queued = false;
    const ease = t => t * t * (3 - 2 * t);

    const measure = () => {
      const css = getComputedStyle(document.documentElement);
      const nav = parseFloat(css.getPropertyValue('--nav')), tier = parseFloat(css.getPropertyValue('--tier'));
      const W = section.clientWidth, H = innerHeight - nav, barH = 132;
      const endW = Math.min(W - 48, (H - barH - 20) * 16 / 9), endH = endW * 9 / 16;
      const seen = H - tier;                                  // height visible before the page has moved
      const startW = Math.min(W * .61, (seen - barH - 40) * 16 / 9), startH = startW * 9 / 16;
      g = { run: innerHeight * .62,
        end: { x: (W - endW) / 2, y: Math.max(10, (H - barH - endH) / 2), w: endW },
        start: { x: W - startW - Math.max(16, W * .012), y: Math.max(16, (seen - barH - startH) / 2 + 8), w: startW } };
      box.style.width = endW + 'px';
    };
    const paint = () => {
      queued = false;
      if (!pinned) return;
      const p = clamp(scrollY / g.run), e = ease(p), mix = (a, b) => a + (b - a) * e;
      const x = mix(g.start.x, g.end.x), y = mix(g.start.y, g.end.y), w = mix(g.start.w, g.end.w);
      box.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${w / g.end.w})`;
      const veil = clamp(1 - p / .55);
      box.style.maskImage = box.style.webkitMaskImage = veil > 0
        ? `linear-gradient(90deg, rgb(0 0 0 / ${1 - (now.i ? .7 : 1) * veil}) 0%, #000 ${(now.i ? 13 : 24) * veil}%)` : 'none';
      bar.style.width = w + 'px';
      bar.style.transform = `translate3d(${x}px, ${y + w * 9 / 16 + 4}px, 0)`;
      const gone = clamp(p / .36);
      copy.style.opacity = 1 - gone;
      copy.style.transform = `translate3d(${-60 * ease(gone)}px, ${-90 * ease(gone)}px, 0)`;
      copy.style.pointerEvents = gone > .6 ? 'none' : '';
    };
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
    const arrange = () => {
      const want = roomy.matches && !stillness.matches;
      if (want !== pinned) {
        pinned = want;
        section.classList.toggle('is-pinned', pinned);
        if (!pinned) [box, bar, copy].forEach(el => el.removeAttribute('style'));
      }
      if (pinned) { measure(); paint(); }
      box.scrollLeft = now.i * box.clientWidth;
    };
    function showWhole() {
      const top = pinned ? g.run + 4 : box.getBoundingClientRect().top + scrollY - 70;
      scrollTo({ top, behavior: stillness.matches ? 'auto' : 'smooth' });
    }
    $('#film-whole').addEventListener('click', e => { e.preventDefault(); slide(0); if (now.preview) whole(0); else play(); showWhole(); });
    copy.addEventListener('focusin', () => { if (pinned && scrollY > g.run * .3 && copy.matches(':has(:focus-visible)')) scrollTo({ top: 0 }); });
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', arrange);
    roomy.addEventListener('change', arrange);
    stillness.addEventListener('change', () => { if (stillness.matches) now.video.pause(); arrange(); });
    arrange(); ends(); arrive();
  }

  /* Illustrative reactor ----------------------------------------------------
     Outline follows Fig. 1 of the 2026 paper, in millimetres. The field is
     synthetic: a smooth shape that vanishes at the walls, not a solution.  */
  function reactor(canvas) {
    const ctx = canvas.getContext('2d'), drive = $('#power'), spread = $('#spread'), motion = $('#motion');
    const TUBE = 38, HALF = 157, FLOOR = 0, SHOULDER = 50, TOP = 200;
    const ramp = [[14, 23, 40], [49, 43, 70], [112, 48, 54], [186, 82, 49], [239, 159, 69], [255, 234, 174]];
    const shade = v => { const t = clamp(v, 0, .999) * (ramp.length - 1), i = Math.floor(t), f = t - i; return ramp[i].map((a, k) => a + (ramp[i + 1][k] - a) * f); };
    const GW = 158, GH = 101, grid = document.createElement('canvas');
    grid.width = GW; grid.height = GH;
    const gctx = grid.getContext('2d'), pixels = gctx.createImageData(GW, GH);
    let mode = 'density', paused = stillness.matches, phase = 0, visible = false, running = false;

    const wall = (r, z) => { // distance to the nearest wall inside the outline
      const a = Math.abs(r);
      if (z > SHOULDER) return a < TUBE ? Math.min(TUBE - a, TOP - z) : -1;
      const roof = a < TUBE ? Math.hypot(TUBE - a, SHOULDER - z) : SHOULDER - z;
      return Math.min(HALF - a, z - FLOOR, roof);
    };
    const field = (r, z, power, wide) => {
      const d = wall(r, z); if (d < 0) return 0;
      const a = Math.abs(r), edge = 1 - Math.exp(-d / (mode === 'density' ? 9 : 2.4));
      let v;
      if (mode === 'density') {
        const core = Math.exp(-(((z - 158) / (34 + 46 * wide)) ** 2));
        const plume = .62 * Math.exp(-((a / (34 + 88 * wide)) ** 2) - (((z - 46) / (34 + 40 * wide)) ** 2));
        v = Math.max(core, plume) * .5 + (core + plume) * .42;
      } else {
        const skin = Math.exp(-(((a - 31) / (9 + 16 * wide)) ** 2) - (((z - 170) / (30 + 24 * wide)) ** 2));
        v = .34 + .62 * skin - .14 * (1 - z / TOP);
      }
      return edge * v * (.35 + .65 * power) * (1 + .028 * Math.sin(phase + z * .045) );
    };
    const draw = () => {
      const cssW = canvas.clientWidth || 640, small = cssW < 520, ratio = Math.min(devicePixelRatio || 1, 2);
      const cssH = Math.round(cssW * (small ? .84 : .66));
      if (canvas.width !== Math.round(cssW * ratio)) { canvas.width = Math.round(cssW * ratio); canvas.height = Math.round(cssH * ratio); }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      const padX = small ? 18 : 70, s = Math.min((cssW - 2 * padX) / (2 * HALF), (cssH - 84) / TOP);
      const cx = cssW / 2, base = (cssH + TOP * s) / 2 + 4, X = r => cx + r * s, Y = z => base - z * s;
      const power = drive.value / 100, wide = spread.value / 100;
      for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
        const c = shade(field((i / (GW - 1) * 2 - 1) * HALF, TOP * (1 - j / (GH - 1)), power, wide)), k = (j * GW + i) * 4;
        pixels.data[k] = c[0]; pixels.data[k + 1] = c[1]; pixels.data[k + 2] = c[2]; pixels.data[k + 3] = 255;
      }
      gctx.putImageData(pixels, 0, 0);
      const outline = () => { ctx.beginPath(); [[-TUBE, TOP], [TUBE, TOP], [TUBE, SHOULDER], [HALF, SHOULDER], [HALF, 0], [-HALF, 0], [-HALF, SHOULDER], [-TUBE, SHOULDER]].forEach(([r, z], i) => i ? ctx.lineTo(X(r), Y(z)) : ctx.moveTo(X(r), Y(z))); ctx.closePath(); };
      ctx.save(); outline(); ctx.clip(); ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(grid, X(-HALF), Y(TOP), 2 * HALF * s, TOP * s); ctx.restore();
      ctx.strokeStyle = '#c9ced4'; ctx.lineWidth = 1.5; outline(); ctx.stroke();
      ctx.fillStyle = '#e07a3e';
      for (let k = 0; k < 6; k++) [-1, 1].forEach(side => { ctx.beginPath(); ctx.arc(X(side * 45), Y(195 - k * 10), Math.max(2, 2.7 * s), 0, 7); ctx.fill(); });
      ctx.fillStyle = '#e8eaed'; ctx.fillRect(X(-75), Y(25), 150 * s, Math.max(2.5, 2.2 * s));
      ctx.setLineDash([3, 5]); ctx.strokeStyle = 'rgb(255 255 255 / .35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx, Y(TOP) - 12); ctx.lineTo(cx, base + 12); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = `${small ? 13 : 15}px "Hanken Grotesk", sans-serif`; ctx.fillStyle = '#cfd5db';
      ctx.textAlign = 'left'; ctx.fillText('RF coils', X(45) + 16, Y(168)); ctx.fillText('Quartz tube', X(TUBE) + 12, Y(100));
      ctx.textAlign = 'right'; ctx.fillText('Chamber', X(-TUBE) - 14, Y(SHOULDER) - 12);
      ctx.fillStyle = '#e8eaed'; ctx.textAlign = 'center'; ctx.fillText('Wafer', X(0), Y(25) + (small ? 17 : 24));
    };
    const refresh = () => {
      [[drive, '#powerVal'], [spread, '#spreadVal']].forEach(([i, o]) => { $(o).value = i.value + '%'; i.style.setProperty('--fill', (i.value - i.min) / (i.max - i.min) * 100 + '%'); });
      draw();
    };
    const tick = () => { if (paused || !visible) { running = false; return; } phase += .035; draw(); requestAnimationFrame(tick); };
    const run = () => { if (!running && !paused && visible) { running = true; requestAnimationFrame(tick); } };
    const syncMotion = () => { motion.textContent = paused ? 'Animate' : 'Pause'; };
    drive.addEventListener('input', refresh); spread.addEventListener('input', refresh);
    $$('[data-mode]').forEach(b => b.addEventListener('click', () => { mode = b.dataset.mode; $$('[data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw(); }));
    motion.addEventListener('click', () => { paused = !paused; syncMotion(); run(); });
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }).observe(canvas);
    addEventListener('resize', draw);
    if (document.fonts) document.fonts.ready.then(draw);
    syncMotion(); refresh();
  }
})();
