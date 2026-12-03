import { initLab, SCAN_A, SCAN_B } from './lab.js?v=40';
import { initScope } from './scope.js?v=40';
import { initFx } from './fx.js?v=40';
import { initFace } from './face.js?v=40';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
// Motion stays on even when the OS asks to reduce it (Windows 'Animation effects' off): the owner wants a fully animated site.
const reduced = false;
const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (!location.hash) window.scrollTo(0, 0);
if (hasGsap) gsap.registerPlugin(ScrollTrigger);

// ------------------------------------------------------------ DOM prep (before any animation captures nodes)
const charsInto = (parent, text) => [...text].forEach(c => { const s = document.createElement('span'); s.className = 'ch'; s.textContent = c; parent.appendChild(s); });
function splitWords(el, cls = 'w', chars = false) {
  const walk = node => [...node.childNodes].forEach(ch => {
    if (ch.nodeType === 3) {
      const frag = document.createDocumentFragment();
      ch.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
        const o = document.createElement('span'); o.className = cls;
        const i = document.createElement('span'); i.className = cls + 'i';
        if (chars) charsInto(i, part); else i.textContent = part;
        o.appendChild(i); frag.appendChild(o);
      });
      ch.replaceWith(frag);
    } else if (ch.nodeType === 1) { if (chars && ch.classList.contains('accent')) { const t = ch.textContent; ch.textContent = ''; charsInto(ch, t); } else walk(ch); }
  });
  walk(el);
}
$$('[data-split]').forEach(el => splitWords(el, 'w', true));
$$('[data-fill]').forEach(el => splitWords(el, 'f'));
// hero name: one span per letter so it can build up letter by letter
$$('.hero-title .li').forEach(li => [...li.childNodes].forEach(n => {
  if (n.nodeType === 3) { const f = document.createDocumentFragment(); charsInto(f, n.textContent); n.replaceWith(f); }
  else if (n.nodeType === 1) { const t = n.textContent; n.textContent = ''; charsInto(n, t); }
}));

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
// section changes: a black curtain carries the section name across, like a page transition
const curtain = $('.curtain'), curtainLabel = $('.curtain-label');
const NAMES = { '#top': 'Home', '#about': 'About', '#work': 'Projects', '#lab': 'The lab', '#experience': 'Experience', '#contact': 'Contact' };
const goTo = id => {
  const target = id === '#top' ? 0 : id;
  if (!curtain || !hasGsap || reduced || !lenis) return scrollTo(target);
  curtainLabel.textContent = NAMES[id] || '';
  gsap.timeline()
    .set(curtain, { display: 'flex', clipPath: 'inset(100% 0% 0% 0%)' })
    .to(curtain, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.55, ease: 'expo.inOut' })
    .fromTo(curtainLabel, { yPercent: 110 }, { yPercent: 0, duration: 0.55, ease: 'expo.out' }, '-=0.2')
    .add(() => { lenis.scrollTo(target, { immediate: true, force: true }); ScrollTrigger.update(); })
    .to(curtain, { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.7, ease: 'expo.inOut' }, '+=0.15')
    .set(curtain, { display: 'none' });
};
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href'); if (id.length < 2 || !$(id)) return;
  e.preventDefault(); closeMenu(); goTo(id);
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
  // kinetic type: pinned at every width; three giant lines cross the screen in opposite directions
  const kin = $('.kinetic');
  if (kin) {
    const lines = $$('.kin-line');
    const ktl = gsap.timeline({ scrollTrigger: { trigger: kin, start: 'top top', end: '+=170%', pin: true, scrub: 0.6, refreshPriority: 4 } });
    lines.forEach(l => { const d = +l.dataset.dir || 1; ktl.fromTo(l, { xPercent: d * 38 }, { xPercent: -d * 38, ease: 'none', duration: 1 }, 0); });
    lines.forEach((l, i) => ktl.fromTo(l.querySelector('em'), { opacity: 0.12 }, { opacity: 1, ease: 'none', duration: 0.25 }, 0.15 + i * 0.22));
  }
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
    // projects: pinned horizontal gallery (earlier in the page than the lab, so it refreshes first)
    const track = $('#workTrack'), bar = $('#workBar'), idx = $('#workIdx'), nProj = $$('.proj').length;
    const dist = () => Math.max(0, track.scrollWidth - window.innerWidth);
    const tween = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: { trigger: '.work', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 0.8, invalidateOnRefresh: true, refreshPriority: 3,
        onUpdate: s => { bar.style.transform = 'scaleX(' + s.progress.toFixed(4) + ')'; if (idx) idx.textContent = '0' + Math.min(nProj, 1 + Math.floor(s.progress * nProj * 0.999)); } },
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
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo('.hero-face-in', { opacity: 0, scale: 0.86, y: 40 }, { opacity: 1, scale: 1, y: 0, duration: 2, ease: 'expo.out' }, 0)
    .from('.hero-title .ch', { yPercent: 118, rotate: 12, opacity: 0, duration: 1.25, stagger: 0.035 }, 0.15)
    .from('.reveal-up', { y: 26, opacity: 0, duration: 1.2, stagger: 0.08 }, 0.5)
    .from('.header > *', { y: -16, opacity: 0, duration: 1, stagger: 0.06 }, 0.3);
}
// ------------------------------------------------------------ preloader: name + bar while the 3D brain is built, then a wipe into the hero
let heroFace = null;
function boot() {
  const pre = $('#preload');
  const startHero = () => { try { heroFace = initFace($('#heroFace'), { reduced, fine }); } catch (e) { console.warn('hero portrait unavailable', e); } };
  if (!pre || !hasGsap || reduced) { startHero(); pre?.remove(); intro(); return; }
  const bar = $('#plBar');
  gsap.from('.pl-l', { yPercent: 110, duration: 1, stagger: 0.1, ease: 'expo.out' });
  gsap.from('.pl-note span', { opacity: 0, y: 10, duration: 0.8, stagger: 0.08, delay: 0.3 });
  gsap.to(bar, { scaleX: 0.55, duration: 0.8, ease: 'power2.out' });
  setTimeout(() => {
    startHero();
    gsap.timeline()
      .to(bar, { scaleX: 1, duration: 0.6, ease: 'power2.inOut' })
      .to('.pl-l', { yPercent: -110, duration: 0.6, stagger: 0.06, ease: 'power3.in' }, '+=0.1')
      .to('.pl-note, .pl-bar', { opacity: 0, duration: 0.3 }, '<')
      .to(pre, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1, ease: 'expo.inOut', onStart: intro, onComplete: () => pre.remove() }, '-=0.15');
  }, 900);
}
boot();

// ------------------------------------------------------------ scroll-driven motion
if (hasGsap) {
  if (!reduced) {
    // hero drifts apart as you leave it
    gsap.to('.hero-face', { yPercent: -14, scale: 0.88, opacity: 0.35, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.hero-title .line:first-child', { xPercent: -18, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.hero-title .line:last-child', { xPercent: 18, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.hero-ui', { y: -60, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: '10% top', end: '60% top', scrub: true } });
    // about: the photo opens from a small frame to full width as you scroll
    gsap.from('.facts > div', { y: 40, opacity: 0, duration: 1.1, stagger: 0.08, ease: 'expo.out', scrollTrigger: { trigger: '.facts', start: 'top 88%' } });

    // section labels and headings
    $$('.label').forEach(el => gsap.from(el, { x: -24, opacity: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 90%' } }));
    $$('[data-split]').forEach(el => gsap.from(el.querySelectorAll('.ch'), {
      yPercent: 115, rotate: 10, opacity: 0, duration: 1.1, stagger: 0.018, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 86%' } }));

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
  const darkOn = [];
  $$('[data-theme="dark"]').forEach((sec, i) => {
    const el = sec.parentElement.classList.contains('pin-spacer') ? sec.parentElement : sec;   // include pinned distance
    ScrollTrigger.create({ trigger: el, start: 'top 44px', end: 'bottom 44px', onToggle: st => { darkOn[i] = st.isActive; zones.contact = darkOn.some(Boolean); applyZone(); } });
  });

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
  rows.forEach(r => { r.on = false; new IntersectionObserver(([en]) => { r.on = en.isIntersecting; }).observe(r.inner.parentElement); });
  const loop = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    boost += (Math.min(Math.abs(vel), 30) - boost) * 0.06; vel *= 0.9;
    rows.forEach(r => {
      if (!r.on || !r.half) return;
      r.x -= r.dir * (42 + boost * 5) * dt;
      if (r.x <= -r.half) r.x += r.half;
      if (r.x > 0) r.x -= r.half;
      r.inner.style.transform = `translate3d(${r.x.toFixed(2)}px,0,0)`;
    });
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// ------------------------------------------------------------ page-wide motion layer
try { initFx({ $, $$, lenis, reduced, fine, hasGsap }); } catch (e) { console.warn('fx unavailable', e); }

// refresh trigger positions once fonts and images have settled
if (hasGsap) {
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => ScrollTrigger.refresh());
}
