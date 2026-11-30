import { initPortrait } from './portrait.js?v=5';
import { initLab } from './lab.js?v=5';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const hasGsap = typeof window.gsap !== 'undefined';
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (!location.hash) window.scrollTo(0, 0);
if (hasGsap) gsap.registerPlugin(ScrollTrigger);

// ------------------------------------------------------------ text splitting (keeps <em>)
function splitWords(el, cls = 'w') {
  const walk = node => [...node.childNodes].forEach(ch => {
    if (ch.nodeType === 3) {
      const frag = document.createDocumentFragment();
      ch.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
        const o = document.createElement('span'); o.className = cls;
        const i = document.createElement('span'); i.className = cls + 'i'; i.textContent = part;
        o.appendChild(i); frag.appendChild(o);
      });
      ch.replaceWith(frag);
    } else if (ch.nodeType === 1) walk(ch);
  });
  walk(el);
}
$$('[data-split]').forEach(el => splitWords(el));
$$('[data-fill]').forEach(el => splitWords(el, 'f'));

// ------------------------------------------------------------ smooth scroll
let lenis = null;
if (hasGsap && window.Lenis && !reduced) {
  lenis = new Lenis({ duration: 1.2, smoothWheel: true, wheelMultiplier: 0.9 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop();
}
const scrollTo = target => {
  if (lenis) lenis.scrollTo(target, { duration: 1.6, easing: t => 1 - Math.pow(1 - t, 4) });
  else (typeof target === 'string' ? $(target) : target)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
};
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href'); if (id.length < 2 || !$(id)) return;
  e.preventDefault(); closeMenu(); scrollTo(id === '#top' ? 0 : id);
}));

// ------------------------------------------------------------ menu (mobile)
const menu = $('#menu'), menuBtn = $('#menuBtn');
function closeMenu() { document.body.classList.remove('menu-open'); menuBtn.setAttribute('aria-expanded', 'false'); menu.setAttribute('aria-hidden', 'true'); lenis?.start(); }
menuBtn.addEventListener('click', () => {
  const open = !document.body.classList.contains('menu-open');
  if (!open) return closeMenu();
  document.body.classList.add('menu-open'); menuBtn.setAttribute('aria-expanded', 'true'); menu.setAttribute('aria-hidden', 'false'); lenis?.stop();
  if (hasGsap && !reduced) gsap.fromTo('.menu-links a', { yPercent: 110 }, { yPercent: 0, duration: 0.9, stagger: 0.06, ease: 'expo.out', delay: 0.15 });
});

// ------------------------------------------------------------ clock (IST)
const clockFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const tickClock = () => $$('.clock').forEach(c => { c.textContent = clockFmt.format(new Date()); });
tickClock(); setInterval(tickClock, 20000);
$('#year').textContent = new Date().getFullYear();

// ------------------------------------------------------------ hero portrait (Three.js)
let portrait = null;
const portraitReady = initPortrait($('#portrait'), 'assets/portrait.jpg').then(p => {
  portrait = p;
  if (!p) { document.documentElement.classList.add('no-webgl'); return; }
  const pc = $('#particleCount'); if (pc) pc.textContent = p.count.toLocaleString('en-IN');
}).catch(() => document.documentElement.classList.add('no-webgl'));

// ------------------------------------------------------------ loader → intro
function intro() {
  lenis?.start();
  document.body.classList.add('ready');
  portraitReady.then(() => portrait?.start());
  if (!hasGsap || reduced) return;
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.from('.hero-title .li', { yPercent: 115, duration: 1.5, stagger: 0.11 }, 0.1)
    .from('.reveal-up', { y: 24, opacity: 0, duration: 1.2, stagger: 0.08 }, 0.5)
    .from('.header > *', { y: -20, opacity: 0, duration: 1, stagger: 0.06 }, 0.4);
}
(function loader() {
  const el = $('#loader'), path = $('#loaderPath'), num = $('#loaderCount');
  if (!hasGsap || reduced) { el.remove(); intro(); return; }
  const len = path.getTotalLength();
  path.style.strokeDasharray = len; path.style.strokeDashoffset = len;
  const o = { v: 0 };
  gsap.timeline()
    .to(o, { v: 100, duration: 2.0, ease: 'power2.inOut', onUpdate: () => { num.textContent = String(Math.round(o.v)).padStart(3, '0'); path.style.strokeDashoffset = len * (1 - o.v / 100); } })
    .to('.loader-top, .loader-bottom', { opacity: 0, y: -10, duration: 0.4 }, '+=0.1')
    .to('.loader-trace', { scaleY: 0, duration: 0.5, ease: 'power3.in' }, '<')
    .to(el, { clipPath: 'inset(0 0 100% 0)', duration: 1.0, ease: 'expo.inOut', onStart: intro, onComplete: () => el.remove() }, '-=0.1');
})();

// ------------------------------------------------------------ scroll-driven motion
if (hasGsap) {
  // hero: dissolve the portrait into signal traces, then fade it out
  ScrollTrigger.create({
    trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true,
    onUpdate: s => {
      const p = s.progress;
      portrait?.setMorph(Math.min(1, p * 1.25));
      const fade = Math.min(1, Math.max(0, (p - 0.72) / 0.28));
      $('#portrait').style.opacity = String(1 - fade);
      portrait?.setVisible(p < 0.999);
    },
  });

  if (!reduced) {
    gsap.to('.hero-bottom', { yPercent: -30, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: '30% top', end: 'bottom top', scrub: true } });

    // headings: word slide-up
    $$('[data-split]').forEach(el => gsap.from(el.querySelectorAll('.wi'), {
      yPercent: 110, duration: 1.2, stagger: 0.06, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 85%' } }));

    // about statement: words light up as you read
    $$('[data-fill]').forEach(el => {
      gsap.fromTo(el.querySelectorAll('.fi'), { opacity: 0.16 }, {
        opacity: 1, stagger: 0.12, ease: 'none', scrollTrigger: { trigger: el, start: 'top 78%', end: 'bottom 50%', scrub: true } });
    });

    // generic reveals
    gsap.utils.toArray('.about-grid, .stat, .work-row, .pub, .skill-cols > div, .edu-list li, .cert-list li, .contact-sub, .contact-mail, .contact-links').forEach(el =>
      gsap.from(el, { y: 50, opacity: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 90%' } }));

    // about photo: printed in, dot by dot (halftone mask grows until the image is solid)
    const photo = $('.about-photo img');
    gsap.fromTo(photo, { '--dot': '0px' }, { '--dot': '8px', duration: 2.2, ease: 'power2.inOut',
      scrollTrigger: { trigger: '.about-photo', start: 'top 80%' }, onComplete: () => photo.classList.add('unmasked') });

    // focus: stacked print cards — each one recedes as the next slides over it
    const cards = $$('.card');
    cards.forEach((card, i) => {
      const next = cards[i + 1];
      if (next) gsap.fromTo(card, { scale: 1, y: 0, '--shade': 0 }, { scale: 0.92 - (cards.length - i) * 0.008, y: -18, '--shade': 0.14, ease: 'none',
        scrollTrigger: { trigger: next, start: 'top bottom', end: () => 'top ' + (92 + (i + 1) * 22) + 'px', scrub: true } });
      // line art draws itself when the card arrives
      const lines = card.querySelectorAll('.draw');
      lines.forEach(l => { const len = l.getTotalLength(); l.style.strokeDasharray = len; l.style.strokeDashoffset = len; });
      gsap.to(lines, { strokeDashoffset: 0, duration: 2, stagger: 0.15, ease: 'power2.inOut', scrollTrigger: { trigger: card, start: 'top 75%' } });
      gsap.from(card.querySelectorAll('.dots circle'), { scale: 0, transformOrigin: '50% 50%', duration: 0.6, stagger: 0.05, ease: 'back.out(3)', delay: 0.9, scrollTrigger: { trigger: card, start: 'top 75%' } });
    });

    // contact title scales up from the floor
    gsap.from('.contact-title', { scale: 0.9, transformOrigin: '50% 100%', ease: 'none', scrollTrigger: { trigger: '.contact', start: 'top bottom', end: 'top 30%', scrub: true } });
  }

  // header + cursor switch to paper colours while a cobalt sheet sits under the header
  $$('[data-theme="dark"]').forEach(sec => ScrollTrigger.create({
    trigger: sec, start: 'top 40px', end: 'bottom 40px',
    onToggle: st => document.body.classList.toggle('dark-zone', st.isActive) }));

  // experience: pinned horizontal track on desktop, with an oscilloscope trace that draws along
  const mm = gsap.matchMedia();
  mm.add('(min-width: 901px)', () => {
    const track = $('#expTrack'), path = $('#expPath');
    const len = path.getTotalLength();
    path.style.strokeDasharray = len;
    const dist = () => Math.max(0, track.scrollWidth - window.innerWidth + 80);
    const tween = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: { trigger: '.experience', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 1, invalidateOnRefresh: true,
        onUpdate: s => { path.style.strokeDashoffset = len * (1 - s.progress); } },
    });
    return () => { tween.scrollTrigger?.kill(); tween.kill(); gsap.set(track, { x: 0 }); };
  });

  // counters
  $$('[data-count]').forEach(el => {
    const end = parseFloat(el.dataset.count), dec = +(el.dataset.decimals || 0), suf = el.dataset.suffix || '';
    const fmt = v => (dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-IN')) + suf;
    if (reduced) { el.textContent = fmt(end); return; }
    const o = { v: 0 };
    ScrollTrigger.create({ trigger: el, start: 'top 90%', once: true, onEnter: () => gsap.to(o, { v: end, duration: 2.2, ease: 'expo.out', onUpdate: () => { el.textContent = fmt(o.v); } }) });
  });
}

// ------------------------------------------------------------ motion lab (lazy)
const labEl = $('#labCanvas');
let lab = null;
new IntersectionObserver(([en], obs) => {
  if (!en.isIntersecting) return;
  obs.disconnect();
  try { lab = initLab(labEl, $('#labFrame')); } catch (e) { console.warn('lab unavailable', e); }
  if (lab && hasGsap) ScrollTrigger.create({ trigger: '.lab', start: 'top bottom', end: 'bottom top', scrub: true, onUpdate: s => lab.setScroll(s.progress) });
}, { rootMargin: '400px' }).observe(labEl);

// ------------------------------------------------------------ marquee (speed follows scroll velocity)
const rows = $$('.mq-row').map(row => {
  const inner = row.querySelector('.mq-inner');
  inner.innerHTML += inner.innerHTML;                    // duplicate for seamless loop
  return { inner, dir: +row.dataset.dir, x: 0 };
});
let vel = 0;
lenis?.on('scroll', e => { vel = e.velocity; });
if (!reduced) {
  let last = performance.now();
  const loop = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    rows.forEach(r => {
      const half = r.inner.scrollWidth / 2;
      r.x -= r.dir * (60 + Math.abs(vel) * 18) * dt * (vel < 0 ? -1 : 1);
      if (r.x <= -half) r.x += half; if (r.x > 0) r.x -= half;
      r.inner.style.transform = `translate3d(${r.x}px,0,0) skewX(${Math.max(-10, Math.min(10, -vel * 0.4))}deg)`;
    });
    vel *= 0.92;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// ------------------------------------------------------------ cursor, magnetic, hover labels
if (fine && !reduced && hasGsap) {
  document.body.classList.add('has-cursor');
  const cur = $('.cursor'), label = $('.cursor-label');
  const cx = gsap.quickTo(cur, 'x', { duration: 0.35, ease: 'power3' }), cy = gsap.quickTo(cur, 'y', { duration: 0.35, ease: 'power3' });
  window.addEventListener('pointermove', e => { cx(e.clientX); cy(e.clientY); }, { passive: true });
  $$('[data-hover-label]').forEach(el => {
    el.addEventListener('pointerenter', () => { label.textContent = el.dataset.hoverLabel; cur.classList.add('labelled'); });
    el.addEventListener('pointerleave', () => cur.classList.remove('labelled'));
  });
  $$('a, button, [data-hover]').forEach(el => {
    el.addEventListener('pointerenter', () => cur.classList.add('grow'));
    el.addEventListener('pointerleave', () => cur.classList.remove('grow'));
  });
  $$('.magnetic').forEach(el => {
    const mx = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'elastic.out(1,0.35)' }), my = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'elastic.out(1,0.35)' });
    el.addEventListener('pointermove', e => { const b = el.getBoundingClientRect(); mx((e.clientX - b.left - b.width / 2) * 0.25); my((e.clientY - b.top - b.height / 2) * 0.35); });
    el.addEventListener('pointerleave', () => { mx(0); my(0); });
  });
}

// ------------------------------------------------------------ generative project previews (2D canvas)
const TAU = Math.PI * 2;
const C = { bone: '#161514', ash: 'rgba(22,21,20,0.32)', faint: 'rgba(22,21,20,0.08)', sig: '#2340ff', bg: '#e5e0d4' };
const iotNodes = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * TAU + 0.3, r: 0.28 + (i % 3) * 0.1 }));
function gridBg(g, w, h) {
  g.fillStyle = C.bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = C.faint; g.lineWidth = 1;
  for (let x = 0; x <= w; x += w / 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let y = 0; y <= h; y += h / 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
}
const DRAW = {
  emg(g, w, h, t) {
    gridBg(g, w, h);
    for (let ch = 0; ch < 4; ch++) {
      const y0 = h * (0.2 + ch * 0.2);
      g.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const u = x / w, env = Math.pow(0.5 + 0.5 * Math.sin(u * 7 - t * 1.6 + ch * 1.9), 10);
        const noise = Math.sin(x * 0.9 + t * 40 + ch) * Math.sin(x * 0.37 - t * 23) * (3 + env * 34);
        x ? g.lineTo(x, y0 + noise) : g.moveTo(x, y0 + noise);
      }
      g.strokeStyle = ch % 2 ? C.sig : C.bone; g.lineWidth = 1.4; g.stroke();
      g.fillStyle = C.ash; g.font = '500 15px IBM Plex Mono'; g.fillText('CH' + (ch + 1), 12, y0 - 18);
    }
  },
  fnirs(g, w, h, t) {
    gridBg(g, w, h);
    const curve = (k, amp, col) => {
      g.beginPath();
      for (let x = 0; x <= w; x += 3) {
        const u = x / w + t * 0.05, v = Math.sin(u * TAU * 1.6) * 0.6 + Math.sin(u * TAU * 4.1 + k) * 0.15 + Math.sin(u * 60 + k) * 0.03;
        const y = h * 0.5 - v * amp;
        x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.strokeStyle = col; g.lineWidth = 2.2; g.stroke();
    };
    curve(0, h * 0.28, C.sig); curve(2.4, -h * 0.14, C.bone);
    g.font = '500 15px IBM Plex Mono'; g.fillStyle = C.sig; g.fillText('HbO', 14, 26); g.fillStyle = C.bone; g.fillText('HbR', 66, 26);
  },
  mocap(g, w, h, t) {
    gridBg(g, w, h);
    const ph = t * 3, s = h * 0.36, cx = w * 0.5, base = h * 0.86;
    const P = (x, y) => [cx + x * s, base - y * s];
    const leg = (side, phase) => { const th = 0.45 * Math.sin(phase), kf = 0.15 + 0.7 * Math.max(0, Math.cos(phase + 0.5)) ** 1.5;
      const hip = [0, 1], knee = [hip[0] + 0.47 * Math.sin(th), hip[1] - 0.47 * Math.cos(th)]; const a = th - kf;
      return [hip, knee, [knee[0] + 0.45 * Math.sin(a), knee[1] - 0.45 * Math.cos(a)]]; };
    const arm = phase => { const a = -0.4 * Math.sin(phase), sh = [0, 1.52], el = [sh[0] + 0.29 * Math.sin(a), sh[1] - 0.29 * Math.cos(a)];
      return [sh, el, [el[0] + 0.27 * Math.sin(a + 0.3), el[1] - 0.27 * Math.cos(a + 0.3)]]; };
    const chains = [[[0, 1], [0, 1.52], [0, 1.68], [0, 1.85]], leg(-1, ph), leg(1, ph + Math.PI), arm(ph), arm(ph + Math.PI)];
    g.strokeStyle = C.faint; g.beginPath(); g.moveTo(0, base + 2); g.lineTo(w, base + 2); g.stroke();
    chains.forEach((ch, ci) => {
      g.beginPath(); ch.forEach((p, i) => { const [x, y] = P(...p); i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.strokeStyle = ci > 2 ? C.ash : C.bone; g.lineWidth = 2; g.stroke();
      ch.forEach(p => { const [x, y] = P(...p); g.beginPath(); g.arc(x, y, 4.5, 0, TAU); g.fillStyle = C.sig; g.fill(); });
    });
  },
  iot(g, w, h, t) {
    gridBg(g, w, h);
    const cx = w / 2, cy = h / 2, R = Math.min(w, h);
    const pts = iotNodes.map(n => [cx + Math.cos(n.a + t * 0.1) * n.r * R, cy + Math.sin(n.a + t * 0.1) * n.r * R * 0.8]);
    pts.forEach((p, i) => {
      g.strokeStyle = C.ash; g.lineWidth = 1; g.beginPath(); g.moveTo(cx, cy); g.lineTo(p[0], p[1]); g.stroke();
      const k = (t * 0.6 + i * 0.37) % 1, x = cx + (p[0] - cx) * k, y = cy + (p[1] - cy) * k;
      g.beginPath(); g.arc(x, y, 3.5, 0, TAU); g.fillStyle = C.sig; g.fill();
      g.beginPath(); g.arc(p[0], p[1], 7, 0, TAU); g.fillStyle = C.bg; g.fill(); g.strokeStyle = C.bone; g.lineWidth = 1.5; g.stroke();
    });
    g.beginPath(); g.arc(cx, cy, 20, 0, TAU); g.fillStyle = C.sig; g.fill();
    g.fillStyle = '#eeeae1'; g.font = '600 12px IBM Plex Mono'; g.textAlign = 'center'; g.fillText('MQTT', cx, cy + 4); g.textAlign = 'left';
  },
  plc(g, w, h, t) {
    gridBg(g, w, h);
    const l = w * 0.1, r = w * 0.9, rungs = 5, active = Math.floor(t * 1.2) % rungs;
    g.lineWidth = 2; g.strokeStyle = C.bone;
    g.beginPath(); g.moveTo(l, h * 0.1); g.lineTo(l, h * 0.9); g.moveTo(r, h * 0.1); g.lineTo(r, h * 0.9); g.stroke();
    for (let i = 0; i < rungs; i++) {
      const y = h * (0.18 + i * 0.16), on = i <= active, col = on ? C.sig : C.ash;
      g.strokeStyle = col; g.lineWidth = on ? 2.4 : 1.4;
      g.beginPath(); g.moveTo(l, y); g.lineTo(r, y); g.stroke();
      [0.28, 0.46].forEach(f => { const x = l + (r - l) * f; g.clearRect(x - 9, y - 12, 18, 24); g.fillStyle = C.bg; g.fillRect(x - 9, y - 12, 18, 24);
        g.beginPath(); g.moveTo(x - 7, y - 11); g.lineTo(x - 7, y + 11); g.moveTo(x + 7, y - 11); g.lineTo(x + 7, y + 11); g.stroke(); });
      const cxx = l + (r - l) * 0.82; g.fillStyle = C.bg; g.fillRect(cxx - 14, y - 13, 28, 26);
      g.beginPath(); g.arc(cxx, y, 11, 0, TAU); g.stroke();
      if (on) { g.beginPath(); g.arc(cxx, y, 5, 0, TAU); g.fillStyle = C.sig; g.fill(); }
    }
  },
};

const preview = $('.preview'), pc = $('#previewCanvas'), pg = pc.getContext('2d'), cap = $('.preview-cap');
let previewType = null, previewOn = false;
if (fine && hasGsap) {
  const px = gsap.quickTo(preview, 'x', { duration: 0.6, ease: 'power3' }), py = gsap.quickTo(preview, 'y', { duration: 0.6, ease: 'power3' });
  const pr = gsap.quickTo(preview, 'rotate', { duration: 0.8, ease: 'power3' });
  let lastX = 0;
  window.addEventListener('pointermove', e => { px(e.clientX + 30); py(e.clientY - 120); pr(Math.max(-8, Math.min(8, (e.clientX - lastX) * 0.4))); lastX = e.clientX; }, { passive: true });
  $$('.work-row').forEach(row => {
    row.addEventListener('pointerenter', () => { previewType = row.dataset.preview; cap.textContent = row.dataset.cap; previewOn = true; preview.classList.add('on'); });
    row.addEventListener('pointerleave', () => { previewOn = false; preview.classList.remove('on'); });
  });
}
// inline canvases on touch screens
const inline = $$('.wr-canvas').map(cv => ({ cv, g: cv.getContext('2d'), type: cv.closest('.work-row').dataset.preview, vis: false }));
if (!fine) inline.forEach(o => new IntersectionObserver(([en]) => { o.vis = en.isIntersecting; }).observe(o.cv));
(function drawLoop(now) {
  const t = now / 1000;
  if (previewOn && previewType) DRAW[previewType](pg, pc.width, pc.height, t);
  if (!fine) inline.forEach(o => { if (o.vis) DRAW[o.type](o.g, o.cv.width, o.cv.height, t); });
  requestAnimationFrame(drawLoop);
})(0);

// ------------------------------------------------------------ copy e-mail
$('#copyBtn').addEventListener('click', async e => {
  try { await navigator.clipboard.writeText('ramesettikarthikeya@gmail.com'); e.currentTarget.textContent = 'Copied'; }
  catch { e.currentTarget.textContent = 'Select & copy'; }
  setTimeout(() => { $('#copyBtn').textContent = 'Copy'; }, 1800);
});

// refresh triggers once fonts have settled (layout shifts change trigger positions)
document.fonts?.ready.then(() => hasGsap && ScrollTrigger.refresh());
