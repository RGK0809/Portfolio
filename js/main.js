import { initLab, SCAN_A, SCAN_B } from './lab.js?v=34';
import { initScope } from './scope.js?v=34';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (!location.hash) window.scrollTo(0, 0);
if (hasGsap) gsap.registerPlugin(ScrollTrigger);

// ------------------------------------------------------------ DOM prep (before any animation captures nodes)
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

const rows = $$('.mq-row').map(row => {
  const inner = row.querySelector('.mq-inner');
  inner.innerHTML += inner.innerHTML;                 // duplicate once for a seamless loop
  return { inner, dir: +row.dataset.dir || 1, x: 0, half: 0 };
});

// ------------------------------------------------------------ smooth scroll
let lenis = null;
if (hasGsap && window.Lenis && !reduced) {
  lenis = new Lenis({ duration: 1.15, smoothWheel: true, wheelMultiplier: 0.95 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop();
}
const scrollTo = target => {
  if (lenis) lenis.scrollTo(target, { duration: 1.5, easing: t => 1 - Math.pow(1 - t, 4) });
  else if (target === 0) window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  else $(target)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
};
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href'); if (id.length < 2 || !$(id)) return;
  e.preventDefault(); closeMenu(); scrollTo(id === '#top' ? 0 : id);
}));

// ------------------------------------------------------------ menu (mobile)
const menu = $('#menu'), menuBtn = $('#menuBtn');
function closeMenu() {
  if (!document.body.classList.contains('menu-open')) return;
  document.body.classList.remove('menu-open'); menuBtn.setAttribute('aria-expanded', 'false'); menu.setAttribute('aria-hidden', 'true'); lenis?.start();
}
menuBtn.addEventListener('click', () => {
  if (document.body.classList.contains('menu-open')) return closeMenu();
  document.body.classList.add('menu-open'); menuBtn.setAttribute('aria-expanded', 'true'); menu.setAttribute('aria-hidden', 'false'); lenis?.stop();
  if (hasGsap && !reduced) gsap.fromTo('.menu-links a', { yPercent: 100, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.9, stagger: 0.06, ease: 'expo.out', delay: 0.2 });
});
window.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

// ------------------------------------------------------------ clock, year, copy
const clockFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const tickClock = () => $$('.clock').forEach(c => { c.textContent = clockFmt.format(new Date()); });
tickClock(); setInterval(tickClock, 20000);
$('#year').textContent = new Date().getFullYear();
$('#copyBtn').addEventListener('click', async e => {
  const btn = e.currentTarget;
  try { await navigator.clipboard.writeText('ramesettikarthikeya@gmail.com'); btn.textContent = 'Copied ✓'; }
  catch { btn.textContent = 'Select & copy'; }
  setTimeout(() => { btn.textContent = 'Copy'; }, 1800);
});

// ------------------------------------------------------------ motion lab state
// Every overlay below is a pure function of scroll progress, using the same scan windows as the 3D,
// so chapter changes are scrubbed by the scroll instead of firing timed animations.
let lab = null, scope = null, labProgress = 0, curStep = 0, isDesk = false, labDark = 0;
const labSec = $('.lab');
// header goes light-on-dark over the contact sheet and over the lab once its stage has turned dark
const zones = { contact: false, lab: false };
const applyZone = () => document.body.classList.toggle('dark-zone', zones.contact || (zones.lab && labDark > 0.5));
const steps = $$('.lab-step'), words = $$('.lw'), segs = $$('.lab-segs span'), roll = $('#labRoll');
const hudEls = $$('.hud'), kneeEl = $('[data-live="knee"]');
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const MID_A = (SCAN_A[0] + SCAN_A[1]) / 2, MID_B = (SCAN_B[0] + SCAN_B[1]) / 2;
if (hasGsap) words.forEach(w => gsap.set(w, { y: 0 }));
const wordSet = hasGsap ? words.map(w => gsap.quickSetter(w, 'yPercent')) : [];
const wordX = hasGsap ? gsap.quickSetter('.lab-word', 'xPercent') : () => {};
const rollSet = hasGsap && roll ? gsap.quickSetter(roll, 'yPercent') : () => {};
const setLab = p => {
  labProgress = p; lab?.setProgress(p);
  const tA = sstep(SCAN_A[0], SCAN_A[1], p), tB = sstep(SCAN_B[0], SCAN_B[1], p);
  labDark = tB;
  if (labSec) { labSec.style.setProperty('--dark', tB.toFixed(3)); labSec.classList.toggle('is-dark', tB > 0.5); }
  applyZone();
  // giant words travel down with the scan sheet: the old one leaves below, the new one drops in from above
  if (wordSet.length) { wordSet[0](110 * tA); wordSet[1](-110 * (1 - tA) + 110 * tB); wordSet[2](-110 * (1 - tB)); }
  wordX((0.5 - p) * 10);
  rollSet(-(tA + tB) * 100 / 3);
  const f = [clamp(p / MID_A, 0, 1), clamp((p - MID_A) / (MID_B - MID_A), 0, 1), clamp((p - MID_B) / (1 - MID_B), 0, 1)];
  segs.forEach((el, k) => el.style.setProperty('--f', f[k].toFixed(3)));
  if (isDesk) {
    const o = [1 - sstep(0.1, 0.5, tA), sstep(0.5, 0.9, tA) * (1 - sstep(0.1, 0.5, tB)), sstep(0.5, 0.9, tB)];
    const dir = [1, tB > 0 ? 1 : -1, -1];
    steps.forEach((el, k) => { el.style.opacity = o[k].toFixed(3); el.style.transform = 'translate3d(0,' + (dir[k] * 16 * (1 - o[k])).toFixed(1) + 'px,0)'; });
  }
};
const showStep = i => {
  if (i === curStep) return;
  curStep = i;
  scope?.setMode(i);
  steps.forEach(s => s.classList.toggle('is-on', +s.dataset.step === i));
  segs.forEach((el, k) => el.classList.toggle('on', k === i));
};
const stepAt = p => (p < MID_A ? 0 : p < MID_B ? 1 : 2);
segs[0]?.classList.add('on');
setLab(0);
// HUD callouts follow the projected 3D anchor points
let kneeT = 0;
const onHud = h => {
  for (let i = 0; i < hudEls.length; i++) {
    const el = hudEls[i], d = h[i];
    el.style.opacity = d.o.toFixed(3);
    if (d.o > 0.005) el.style.transform = 'translate3d(' + d.x.toFixed(1) + 'px,' + d.y.toFixed(1) + 'px,0)';
  }
  const now = performance.now();
  if (kneeEl && h.knee != null && now - kneeT > 120) { kneeEl.textContent = h.knee; kneeT = now; }
};

// ------------------------------------------------------------ pins FIRST (later triggers measure after the spacers)
if (hasGsap) {
  const mm = gsap.matchMedia();
  mm.add('(min-width: 901px)', () => {
    // lab: pinned; three chapters — cortex, gait, circuit
    isDesk = true;
    const labST = ScrollTrigger.create({
      trigger: '.lab', start: 'top top', end: '+=300%', pin: true, refreshPriority: 2,
      onUpdate: s => { setLab(s.progress); showStep(stepAt(s.progress)); },
    });
    setLab(labST.progress);
    const zoneST = ScrollTrigger.create({ trigger: labSec.parentElement, start: 'top 44px', end: 'bottom 44px', onToggle: st => { zones.lab = st.isActive; applyZone(); } });
    // appointments: horizontal track
    const track = $('#expTrack'), bar = $('#expProgress');
    const dist = () => Math.max(0, track.scrollWidth - window.innerWidth);
    const tween = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: { trigger: '.experience', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 0.8, invalidateOnRefresh: true, refreshPriority: 1,
        onUpdate: s => { bar.style.transform = `scaleX(${s.progress.toFixed(4)})`; } },
    });
    ScrollTrigger.sort();
    return () => { isDesk = false; zones.lab = false; zoneST.kill(); labST.kill(); tween.scrollTrigger?.kill(); tween.kill(); gsap.set(track, { clearProps: 'transform' }); };
  });
  mm.add('(max-width: 900px)', () => {
    // phones: the sticky 3D panel follows the chapters as their text scrolls underneath it
    steps.forEach(el => { el.style.opacity = ''; el.style.transform = ''; });
    const st = ScrollTrigger.create({
      trigger: '.lab-steps', start: 'top 62%', end: 'bottom 62%',
      onUpdate: s => { setLab(s.progress); showStep(stepAt(s.progress)); } });
    return () => st.kill();
  });
}

// ------------------------------------------------------------ loader → intro
function intro() {
  lenis?.start();
  document.body.classList.add('ready');
  if (!hasGsap || reduced) return;
  const img = $('.photo-frame img');
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(img, { clipPath: 'inset(100% 0% 0% 0%)', scale: 1.28 }, { clipPath: 'inset(0% 0% 0% 0%)', scale: 1, duration: 1.7, ease: 'expo.inOut', onComplete: () => gsap.set(img, { clearProps: 'clipPath,transform' }) }, 0)
    .from('.hero-title .li', { yPercent: 112, duration: 1.5, stagger: 0.1 }, 0.1)
    .from('.reveal-up', { y: 26, opacity: 0, duration: 1.2, stagger: 0.08 }, 0.5)
    .from('.tick', { opacity: 0, scale: 0.3, duration: 0.9, stagger: 0.05 }, 1.0)
    .from('.hero-photo figcaption > *', { yPercent: 100, opacity: 0, duration: 1, stagger: 0.08 }, 1.05)
    .from('.header > *', { y: -16, opacity: 0, duration: 1, stagger: 0.06 }, 0.45);
}
(function loader() {
  const el = $('#loader'), num = $('#loaderCount'), line = $('#loaderLine');
  if (!hasGsap || reduced) { el?.remove(); intro(); return; }
  const o = { v: 0 };
  gsap.timeline()
    .from('.loader-name .ln', { yPercent: 115, duration: 1.2, stagger: 0.12, ease: 'expo.out' }, 0)
    .to(o, { v: 100, duration: 1.7, ease: 'power2.inOut', onUpdate: () => { num.textContent = String(Math.round(o.v)).padStart(3, '0'); line.style.transform = `scaleX(${o.v / 100})`; } }, 0)
    .to('.loader-name .ln', { yPercent: -115, duration: 0.7, stagger: 0.06, ease: 'power3.in' }, '+=0.15')
    .to('.loader-top, .loader-bottom', { opacity: 0, duration: 0.4 }, '<')
    .to(el, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.0, ease: 'expo.inOut', onStart: intro, onComplete: () => el.remove() }, '-=0.25');
})();

// ------------------------------------------------------------ scroll-driven motion
if (hasGsap) {
  if (!reduced) {
    // hero drifts apart as you leave it
    gsap.to('.hero-photo', { yPercent: -9, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.hero-copy', { yPercent: 8, opacity: 0.25, ease: 'none', scrollTrigger: { trigger: '.hero', start: '25% top', end: 'bottom top', scrub: true } });

    // section labels and headings
    $$('.label').forEach(el => gsap.from(el, { x: -24, opacity: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 90%' } }));
    $$('[data-split]').forEach(el => gsap.from(el.querySelectorAll('.wi'), {
      yPercent: 112, duration: 1.3, stagger: 0.06, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 86%' } }));

    // abstract: words ink in as you read
    $$('[data-fill]').forEach(el => gsap.fromTo(el.querySelectorAll('.fi'), { opacity: 0.14 }, {
      opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 55%', scrub: true } }));

    // research areas: each card recedes as the next one slides over it
    const cards = $$('.card');
    cards.forEach((card, i) => {
      const next = cards[i + 1];
      gsap.from(card.querySelectorAll('.card-num, .card-text > *'), { y: 40, opacity: 0, duration: 1.2, stagger: 0.07, ease: 'expo.out', scrollTrigger: { trigger: card, start: 'top 78%' } });
      if (!next) return;
      gsap.fromTo(card, { scale: 1, '--shade': 0 }, {
        scale: 0.93 - (cards.length - i) * 0.008, '--shade': 0.12, ease: 'none',
        scrollTrigger: { trigger: next, start: 'top bottom', end: () => 'top ' + (parseFloat(getComputedStyle(next).top) || 100) + 'px', scrub: true, invalidateOnRefresh: true } });
    });

    // project rows: children rise (the row itself keeps its CSS hover transitions)
    $$('.work-row').forEach(row => gsap.from(row.children, { y: 34, opacity: 0, duration: 1.2, stagger: 0.06, ease: 'expo.out', scrollTrigger: { trigger: row, start: 'top 92%' } }));
    // hairlines draw across
    $$('.work-list, .pub-list, .edu-list, .stats').forEach(el => gsap.fromTo(el, { '--rule': 0 }, { '--rule': 1, duration: 1.4, ease: 'expo.inOut', scrollTrigger: { trigger: el, start: 'top 90%' } }));

    // generic reveals
    gsap.utils.toArray('.about-copy p, .keywords > div, .stat, .pub, .skill-cols > div, .edu-list li, .cert-list li, .contact-sub, .contact-mail, .contact-links > *').forEach(el =>
      gsap.from(el, { y: 40, opacity: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 92%' } }));

    // lab copy enters once
    gsap.from('.lab-count, .lab-card, .lab-readout, .lab-hint', { y: 30, opacity: 0, duration: 1.2, stagger: 0.08, ease: 'expo.out', scrollTrigger: { trigger: '.lab', start: 'top 65%' } });
  }

  // counters
  $$('[data-count]').forEach(el => {
    const end = parseFloat(el.dataset.count), dec = +(el.dataset.decimals || 0), suf = el.dataset.suffix || '';
    const fmt = v => (dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-IN')) + suf;
    if (reduced) { el.textContent = fmt(end); return; }
    const o = { v: 0 };
    ScrollTrigger.create({ trigger: el, start: 'top 92%', once: true, onEnter: () => gsap.to(o, { v: end, duration: 2.2, ease: 'expo.out', onUpdate: () => { el.textContent = fmt(o.v); } }) });
  });

  // header + cursor switch to paper colours over the black contact sheet
  $$('[data-theme="dark"]').forEach(sec => ScrollTrigger.create({
    trigger: sec, start: 'top 44px', end: 'bottom 44px', onToggle: st => { zones.contact = st.isActive; applyZone(); } }));

  // active nav item
  $$('.nav a').forEach(a => {
    let sec = $(a.getAttribute('href')); if (!sec) return;
    if (sec.parentElement.classList.contains('pin-spacer')) sec = sec.parentElement;   // include the pinned distance
    ScrollTrigger.create({ trigger: sec, start: 'top 50%', end: 'bottom 50%', onToggle: s => a.classList.toggle('active', s.isActive) });
  });
}

// ------------------------------------------------------------ motion lab (lazy WebGL)
const labEl = $('#labCanvas');
if (labEl) new IntersectionObserver(([en], obs) => {
  if (!en.isIntersecting) return;
  obs.disconnect();
  try { lab = initLab(labEl, { onHud }); } catch (e) { console.warn('lab unavailable', e); }
  if (lab) lab.setProgress(labProgress); else $('.lab').classList.add('no-webgl');
  try { scope = initScope($('#labScope'), $('#scopeName'), $('#scopeUnit')); scope.setMode(curStep); } catch (e) { console.warn('readout unavailable', e); }
}, { rootMargin: '600px' }).observe(labEl);

// ------------------------------------------------------------ marquee: constant drift, gently faster while scrolling
if (!reduced && rows.length) {
  const measure = () => rows.forEach(r => { r.half = r.inner.scrollWidth / 2; if (r.dir < 0 && r.x === 0) r.x = -r.half; });
  measure(); window.addEventListener('resize', measure);
  document.fonts?.ready.then(measure);
  let vel = 0, boost = 0, on = false, last = performance.now();
  lenis?.on('scroll', e => { vel = e.velocity; });
  new IntersectionObserver(([en]) => { on = en.isIntersecting; }).observe($('.marquee'));
  const loop = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    boost += (Math.min(Math.abs(vel), 30) - boost) * 0.06; vel *= 0.9;
    if (on) rows.forEach(r => {
      if (!r.half) return;
      r.x -= r.dir * (42 + boost * 5) * dt;
      if (r.x <= -r.half) r.x += r.half;
      if (r.x > 0) r.x -= r.half;
      r.inner.style.transform = `translate3d(${r.x.toFixed(2)}px,0,0)`;
    });
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// ------------------------------------------------------------ cursor, magnetic buttons, portrait tilt
if (fine && !reduced && hasGsap) {
  document.body.classList.add('has-cursor');
  const cur = $('.cursor'), label = $('.cursor-label');
  const cx = gsap.quickTo(cur, 'x', { duration: 0.3, ease: 'power3' }), cy = gsap.quickTo(cur, 'y', { duration: 0.3, ease: 'power3' });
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
    const mx = gsap.quickTo(el, 'x', { duration: 0.7, ease: 'elastic.out(1,0.4)' }), my = gsap.quickTo(el, 'y', { duration: 0.7, ease: 'elastic.out(1,0.4)' });
    el.addEventListener('pointermove', e => { const b = el.getBoundingClientRect(); mx((e.clientX - b.left - b.width / 2) * 0.22); my((e.clientY - b.top - b.height / 2) * 0.3); });
    el.addEventListener('pointerleave', () => { mx(0); my(0); });
  });

  // portrait turns slightly toward the cursor (smoothed by hand: no per-frame tween objects)
  const frame = $('.photo-frame');
  const t = { x: 0, y: 0, cx: 0, cy: 0 };
  let heroOn = true;
  window.addEventListener('pointermove', e => {
    const r = frame.getBoundingClientRect();
    t.x = clamp((e.clientX - (r.left + r.width / 2)) / (window.innerWidth * 0.5), -1, 1);
    t.y = clamp((e.clientY - (r.top + r.height / 2)) / (window.innerHeight * 0.5), -1, 1);
  }, { passive: true });
  ScrollTrigger.create({ trigger: '.hero', start: 'top bottom', end: 'bottom top', onToggle: s => { heroOn = s.isActive; } });
  gsap.ticker.add(() => {
    if (!heroOn) return;
    t.cx += (t.x - t.cx) * 0.07; t.cy += (t.y - t.cy) * 0.07;
    gsap.set(frame, { rotationY: t.cx * 7, rotationX: -t.cy * 5, transformPerspective: 1100 });
  });
}

// refresh trigger positions once fonts and images have settled
if (hasGsap) {
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => ScrollTrigger.refresh());
}
