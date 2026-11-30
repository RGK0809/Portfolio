import { initStage } from './stage.js?v=24';
import { initGallery } from './gallery.js?v=24';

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
$$('.mq, .cta-mq').forEach(m => { m.innerHTML += m.innerHTML; });     // seamless marquee loops

// ------------------------------------------------------------ smooth scroll
let lenis = null;
if (hasGsap && window.Lenis && !reduced) {
  lenis = new Lenis({ duration: 1.2, smoothWheel: true, wheelMultiplier: 0.95 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop();
}
let vel = 0;
lenis?.on('scroll', e => { vel = e.velocity; });
const scrollTo = target => {
  if (lenis) lenis.scrollTo(target, { duration: 1.8, easing: t => 1 - Math.pow(1 - t, 4) });
  else (typeof target === 'string' ? $(target) : target)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
};
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href'); if (id.length < 2 || !$(id)) return;
  e.preventDefault(); closeMenu(); scrollTo(id === '#top' ? 0 : id);
}));

// ------------------------------------------------------------ menu overlay
const menu = $('#menu'), menuBtn = $('#menuBtn');
function closeMenu() { document.body.classList.remove('menu-open'); menuBtn.setAttribute('aria-expanded', 'false'); menu.setAttribute('aria-hidden', 'true'); lenis?.start(); }
menuBtn.addEventListener('click', () => {
  if (document.body.classList.contains('menu-open')) return closeMenu();
  document.body.classList.add('menu-open'); menuBtn.setAttribute('aria-expanded', 'true'); menu.setAttribute('aria-hidden', 'false'); lenis?.stop();
  if (hasGsap && !reduced) gsap.fromTo('.menu-links a span', { yPercent: 110 }, { yPercent: 0, duration: 1.1, stagger: 0.06, ease: 'expo.out', delay: 0.25 });
});
window.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('menu-open')) closeMenu(); });

// ------------------------------------------------------------ clock
const clockFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const tickClock = () => $$('.clock').forEach(c => { c.textContent = clockFmt.format(new Date()); });
tickClock(); setInterval(tickClock, 20000);
$('#year').textContent = new Date().getFullYear();

// ------------------------------------------------------------ WebGL: stage + portrait layer
let stage = null, gallery = null;
try { stage = initStage($('#stage')); } catch (e) { console.warn('stage unavailable', e); }
try { gallery = initGallery($('#gl')); } catch (e) { console.warn('gallery unavailable', e); }
lenis?.on('scroll', e => { stage?.setVelocity(e.velocity); gallery?.setVelocity(e.velocity); });

// where the form sits for each section (x/y in world units on desktop; mobile centres it)
const LAYOUT = {
  hero:    { x: 2.5,  y: 0.25, s: 1.05, dim: 1 },
  about:   { x: 2.9,  y: 0.4,  s: 0.8,  dim: 0.35 },
  brain:   { x: 2.3,  y: 0.0,  s: 1.1,  dim: 1 },
  body:    { x: 2.4,  y: 0.0,  s: 1.0,  dim: 1 },
  chip:    { x: 2.2,  y: 0.0,  s: 1.05, dim: 1 },
  none:    { x: 2.5,  y: 0.0,  s: 0.9,  dim: 0 },
  contact: { x: 3.7,  y: 0.9,  s: 0.62, dim: 0.32 },
};

// ------------------------------------------------------------ loader → intro
function intro() {
  lenis?.start();
  document.body.classList.add('ready');
  if (!hasGsap || reduced) return;
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.fromTo('.display .ri', { yPercent: 115, fontVariationSettings: "'wdth' 62" }, { yPercent: 0, fontVariationSettings: "'wdth' 125", duration: 1.8, stagger: 0.12 }, 0.1)
    .from('.reveal', { y: 24, opacity: 0, duration: 1.4, stagger: 0.07 }, 0.6)
    .from('.header > *', { y: -24, opacity: 0, duration: 1.2, stagger: 0.08 }, 0.5);
}
(function loader() {
  const el = $('#loader'), bar = $('#loaderBar'), num = $('#loaderCount');
  if (!hasGsap || reduced) { el.remove(); intro(); return; }
  const o = { v: 0 };
  gsap.timeline()
    .to(o, { v: 100, duration: 1.9, ease: 'power3.inOut', onUpdate: () => { num.textContent = Math.round(o.v); bar.style.transform = `scaleX(${o.v / 100})`; } })
    .to('.loader-count, .loader-row, .loader-bar', { yPercent: -40, opacity: 0, duration: 0.7, ease: 'power3.in' }, '+=0.1')
    .to(el, { clipPath: 'inset(0 0 100% 0)', duration: 1.1, ease: 'expo.inOut', onStart: intro, onComplete: () => el.remove() }, '-=0.2');
})();

// ------------------------------------------------------------ scroll choreography
if (hasGsap) {
  // work: pinned horizontal track on desktop — created first so every trigger below it
  // is measured after the pin has added its scroll distance
  gsap.matchMedia().add('(min-width: 901px)', () => {
    const track = $('#track'), bar = $('#trackBar');
    const dist = () => Math.max(0, track.scrollWidth - window.innerWidth + 60);
    const tw = gsap.to(track, { x: () => -dist(), ease: 'none',
      scrollTrigger: { trigger: '.work', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 1, invalidateOnRefresh: true, refreshPriority: 1,
        onUpdate: s => { bar.style.transform = `scaleX(${s.progress})`; } } });
    return () => { tw.scrollTrigger?.kill(); tw.kill(); gsap.set(track, { x: 0 }); };
  });

  // stage form + header chapter follow whichever section is active
  const chN = $('.chapter-n'), chT = $('.chapter-t');
  let current = '';
  const secs = $$('[data-stage]');
  const triggers = secs.map(sec => ScrollTrigger.create({ trigger: sec, start: 'top 55%', end: 'bottom 45%', onToggle: sync }));
  function sync() {
    const act = triggers.filter(t => t.isActive).pop();
    const sec = act ? act.trigger : secs[0];
    const key = sec.id === 'top' ? 'hero' : sec.id === 'about' ? 'about' : sec.id === 'contact' ? 'contact' : sec.dataset.stage;
    if (key === current) return;
    current = key;
    stage?.show(sec.dataset.stage, LAYOUT[key] || LAYOUT.none);
    const [n, t] = (sec.dataset.chapter || '00|Intro').split('|');
    if (chT.textContent !== t) {
      if (!reduced) gsap.fromTo([chN, chT], { yPercent: 100, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.7, ease: 'expo.out' });
      chN.textContent = n; chT.textContent = t;
    }
  }
  ScrollTrigger.addEventListener('refresh', sync);
  sync();

  if (!reduced) {
    // hero: the two name rows slide apart and the block lifts away
    gsap.to('.display .row:first-child .ri', { xPercent: -12, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.display .row-2 .ri', { xPercent: 10, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.hero-grid, .hero-kicker', { y: -60, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: '20% top', end: '70% top', scrub: true } });

    // section titles: words rise with a slight rotation
    $$('[data-split]').forEach(el => gsap.from(el.querySelectorAll('.wi'), {
      yPercent: 120, rotate: 6, duration: 1.4, stagger: 0.06, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 85%' } }));
    // manifesto lights up word by word as you read
    $$('[data-fill]').forEach(el => gsap.fromTo(el.querySelectorAll('.fi'), { opacity: 0.12 }, {
      opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 45%', scrub: true } }));

    // chapters: content enters as its form takes the stage
    $$('.chapter-sec').forEach(sec => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: sec, start: 'top 70%' }, defaults: { ease: 'expo.out' } });
      tl.from(sec.querySelector('.eyebrow'), { x: -30, opacity: 0, duration: 1 })
        .from(sec.querySelectorAll('.ch-text, .ch-tools'), { y: 30, opacity: 0, duration: 1.2, stagger: 0.1 }, 0.25)
        .from(sec.querySelectorAll('.ch-facts li'), { y: 40, opacity: 0, duration: 1.2, stagger: 0.09 }, 0.35);
    });

    gsap.utils.toArray('.about-copy, .stats li, .xp-row, .pub, .tile, .edu li, .certs li, .contact-sub, .mail, .contact-row').forEach(el =>
      gsap.from(el, { y: 50, opacity: 0, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 90%' } }));

    gsap.from('.cta-mq', { yPercent: 40, opacity: 0, duration: 1.6, ease: 'expo.out', scrollTrigger: { trigger: '.contact', start: 'top 80%' } });
  }


  // counters
  $$('[data-count]').forEach(el => {
    const end = parseFloat(el.dataset.count), dec = +(el.dataset.decimals || 0), suf = el.dataset.suffix || '';
    const fmt = v => (dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-IN')) + suf;
    if (reduced) { el.textContent = fmt(end); return; }
    const o = { v: 0 };
    ScrollTrigger.create({ trigger: el, start: 'top 90%', once: true, onEnter: () => gsap.to(o, { v: end, duration: 2.4, ease: 'expo.out', onUpdate: () => { el.textContent = fmt(o.v); } }) });
  });
}

// ------------------------------------------------------------ velocity-driven type + marquees
if (!reduced) {
  const vwEls = $$('[data-vw]');
  const mqs = $$('.mq, .cta-mq').map(m => ({ m, x: 0, dir: m.classList.contains('cta-mq') ? -1 : 1 }));
  let wd = 125, last = performance.now();
  const loop = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    // letters condense as you scroll fast and spring back when you stop
    const target = 125 - Math.min(48, Math.abs(vel) * 2.4);
    wd += (target - wd) * 0.12;
    if (document.body.classList.contains('ready')) vwEls.forEach(el => { el.style.fontVariationSettings = `'wdth' ${wd.toFixed(1)}`; });
    mqs.forEach(o => {
      const half = o.m.scrollWidth / 2;
      o.x -= o.dir * (55 + Math.abs(vel) * 14) * dt * (vel < 0 ? -1 : 1);
      if (o.x <= -half) o.x += half; if (o.x > 0) o.x -= half;
      o.m.style.transform = `translate3d(${o.x}px,0,0) skewX(${Math.max(-8, Math.min(8, -vel * 0.35))}deg)`;
    });
    vel *= 0.92;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// ------------------------------------------------------------ cursor, aura, magnetic, tilt
if (fine && !reduced && hasGsap) {
  document.body.classList.add('has-cursor');
  const cur = $('.cursor'), label = $('.cursor-label'), ring = $('.cursor-ring'), dot = $('.cursor-dot'), aura = $('.aura');
  const dx = gsap.quickTo(dot, 'x', { duration: 0.08 }), dy = gsap.quickTo(dot, 'y', { duration: 0.08 });
  const rx = gsap.quickTo(ring, 'x', { duration: 0.5, ease: 'power3' }), ry = gsap.quickTo(ring, 'y', { duration: 0.5, ease: 'power3' });
  const lx = gsap.quickTo(label, 'x', { duration: 0.5, ease: 'power3' }), ly = gsap.quickTo(label, 'y', { duration: 0.5, ease: 'power3' });
  window.addEventListener('pointermove', e => {
    dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY); lx(e.clientX); ly(e.clientY);
    aura.style.setProperty('--ax', (e.clientX / window.innerWidth * 100).toFixed(1) + '%');
    aura.style.setProperty('--ay', (e.clientY / window.innerHeight * 100).toFixed(1) + '%');
  }, { passive: true });
  $$('[data-hover-label]').forEach(el => {
    el.addEventListener('pointerenter', () => { label.textContent = el.dataset.hoverLabel; cur.classList.add('labelled'); });
    el.addEventListener('pointerleave', () => cur.classList.remove('labelled'));
  });
  $$('a, button, [data-hover]').forEach(el => {
    el.addEventListener('pointerenter', () => cur.classList.add('grow'));
    el.addEventListener('pointerleave', () => cur.classList.remove('grow'));
  });
  $$('.magnetic').forEach(el => {
    const mx = gsap.quickTo(el, 'x', { duration: 0.7, ease: 'elastic.out(1,0.35)' }), my = gsap.quickTo(el, 'y', { duration: 0.7, ease: 'elastic.out(1,0.35)' });
    el.addEventListener('pointermove', e => { const b = el.getBoundingClientRect(); mx((e.clientX - b.left - b.width / 2) * 0.3); my((e.clientY - b.top - b.height / 2) * 0.4); });
    el.addEventListener('pointerleave', () => { mx(0); my(0); });
  });
  // project cards tilt in 3D toward the cursor with a moving highlight
  $$('.proj, .pub, .tile').forEach(card => {
    const tX = gsap.quickTo(card, 'rotationX', { duration: 0.8, ease: 'power3' }), tY = gsap.quickTo(card, 'rotationY', { duration: 0.8, ease: 'power3' });
    gsap.set(card, { transformPerspective: 900 });
    card.addEventListener('pointermove', e => {
      const b = card.getBoundingClientRect(), px = (e.clientX - b.left) / b.width, py = (e.clientY - b.top) / b.height;
      tY((px - 0.5) * 12); tX((0.5 - py) * 10);
      card.style.setProperty('--mx', `${px * 100}%`); card.style.setProperty('--my', `${py * 100}%`);
    });
    card.addEventListener('pointerleave', () => { tX(0); tY(0); });
  });
  // big type layers drift against the cursor
  const layers = [['.display', 14], ['.manifesto', 6], ['.sec-title', 8], ['.ch-title', 10], ['.cta-marquee', 18]].flatMap(([s, d]) =>
    $$(s).map(el => ({ d, x: gsap.quickTo(el, 'x', { duration: 1.3, ease: 'power3' }), y: gsap.quickTo(el, 'y', { duration: 1.3, ease: 'power3' }) })));
  window.addEventListener('pointermove', e => {
    const nx = e.clientX / window.innerWidth - 0.5, ny = e.clientY / window.innerHeight - 0.5;
    layers.forEach(l => { l.x(-nx * l.d); l.y(-ny * l.d * 0.6); });
  }, { passive: true });
}

// ------------------------------------------------------------ copy e-mail
$('#copyBtn').addEventListener('click', async e => {
  const span = e.currentTarget.querySelector('span');
  try { await navigator.clipboard.writeText('ramesettikarthikeya@gmail.com'); span.textContent = 'Copied ✓'; }
  catch { span.textContent = 'Select & copy'; }
  setTimeout(() => { span.textContent = 'Copy e-mail'; }, 1800);
});

document.fonts?.ready.then(() => hasGsap && ScrollTrigger.refresh());
