import { initPortrait } from './portrait.js?v=12';
import { initSculpture } from './sculpture.js?v=12';
import { initGallery } from './gallery.js?v=12';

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
// duplicate marquee content up front (before any animation grabs the elements) for a seamless loop
$$('.mq-inner').forEach(inner => { inner.innerHTML += inner.innerHTML; });

// ------------------------------------------------------------ smooth scroll
let lenis = null;
if (hasGsap && window.Lenis && !reduced) {
  lenis = new Lenis({ duration: 1.25, smoothWheel: true, wheelMultiplier: 0.9 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop();
}
const scrollTo = target => {
  if (lenis) lenis.scrollTo(target, { duration: 1.8, easing: t => 1 - Math.pow(1 - t, 4) });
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
  if (document.body.classList.contains('menu-open')) return closeMenu();
  document.body.classList.add('menu-open'); menuBtn.setAttribute('aria-expanded', 'true'); menu.setAttribute('aria-hidden', 'false'); lenis?.stop();
  if (hasGsap && !reduced) gsap.fromTo('.menu-links a', { yPercent: 110 }, { yPercent: 0, duration: 1, stagger: 0.06, ease: 'expo.out', delay: 0.15 });
});

// ------------------------------------------------------------ clock (IST)
const clockFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const tickClock = () => $$('.clock').forEach(c => { c.textContent = clockFmt.format(new Date()); });
tickClock(); setInterval(tickClock, 20000);
$('#year').textContent = new Date().getFullYear();

// ------------------------------------------------------------ hero portrait (WebGL, real photo)
let portrait = null;
const portraitReady = initPortrait($('#portrait'), 'assets/portrait.jpg').then(p => {
  portrait = p;
  if (!p) document.documentElement.classList.add('no-webgl');
}).catch(() => document.documentElement.classList.add('no-webgl'));

// ------------------------------------------------------------ WebGL gallery (topic photos as live 3D planes)
let gallery = null;
try { gallery = initGallery($('#gl')); } catch (e) { console.warn('gallery unavailable', e); }
if (gallery) document.documentElement.classList.add('gl-gallery');
lenis?.on('scroll', e => gallery?.setVelocity(e.velocity));

// ------------------------------------------------------------ loader → intro
function intro() {
  lenis?.start();
  document.body.classList.add('ready');
  portraitReady.then(() => portrait?.start());
  if (!hasGsap || reduced) return;
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.from('.hero-title .li', { yPercent: 120, duration: 1.6, stagger: 0.12 }, 0.2)
    .from('.reveal-up', { y: 26, opacity: 0, duration: 1.4, stagger: 0.08 }, 0.6)
    .from('.header > *', { y: -24, opacity: 0, duration: 1.2, stagger: 0.07 }, 0.5);
}
(function loader() {
  const el = $('#loader'), line = $('#loaderLine'), num = $('#loaderCount');
  if (!hasGsap || reduced) { el.remove(); intro(); return; }
  const o = { v: 0 };
  gsap.timeline()
    .from('.loader-name span, .loader-name em', { yPercent: 110, opacity: 0, duration: 1.2, stagger: 0.12, ease: 'expo.out' }, 0)
    .to(o, { v: 100, duration: 2.0, ease: 'power2.inOut', onUpdate: () => { num.textContent = String(Math.round(o.v)).padStart(3, '0'); line.style.transform = `scaleX(${o.v / 100})`; } }, 0)
    .to('.loader-top, .loader-bottom, .loader-mid', { opacity: 0, y: -16, duration: 0.6, ease: 'power3.in' }, '+=0.15')
    .to(el, { clipPath: 'inset(0 0 100% 0)', duration: 1.1, ease: 'expo.inOut', onStart: intro, onComplete: () => el.remove() }, '-=0.15');
})();

// ------------------------------------------------------------ scroll-driven motion
if (hasGsap) {
  ScrollTrigger.create({
    trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true,
    onUpdate: s => {
      const p = s.progress, cv = $('#portrait');
      portrait?.setScroll(p);
      portrait?.setVisible(p < 0.999);
      cv.style.opacity = String(1 - Math.min(1, Math.max(0, (p - 0.55) / 0.4)));
      cv.style.visibility = p >= 0.999 ? 'hidden' : 'visible';
    },
  });

  if (!reduced) {
    gsap.to('.hero-bottom', { yPercent: -25, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: '25% top', end: 'bottom top', scrub: true } });

    // headings: words rise out of a mask and come into focus
    $$('[data-split]').forEach(el => gsap.from(el.querySelectorAll('.wi'), {
      yPercent: 110, opacity: 0, filter: 'blur(8px)', duration: 1.4, stagger: 0.07, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 85%' } }));

    // about statement: words brighten as you read
    $$('[data-fill]').forEach(el => gsap.fromTo(el.querySelectorAll('.fi'), { opacity: 0.14 }, {
      opacity: 1, stagger: 0.12, ease: 'none', scrollTrigger: { trigger: el, start: 'top 78%', end: 'bottom 50%', scrub: true } }));

    // generic reveals
    gsap.utils.toArray('.stat, .work-row, .pub, .skill-cols > div, .edu-list li, .cert-list li, .contact-sub, .contact-mail, .contact-links, .about-copy').forEach(el =>
      gsap.from(el, { y: 50, opacity: 0, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 90%' } }));

    // about photo: curtain reveal, then a slow parallax drift inside the frame
    gsap.fromTo('.about-photo-inner', { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.8, ease: 'expo.inOut', scrollTrigger: { trigger: '.about-photo', start: 'top 80%' } });
    gsap.fromTo('.about-photo img', { scale: 1.35 }, { scale: 1.08, duration: 2.4, ease: 'expo.out', scrollTrigger: { trigger: '.about-photo', start: 'top 80%' } });
    gsap.to('.about-photo img', { yPercent: -6, ease: 'none', scrollTrigger: { trigger: '.about-photo', start: 'top bottom', end: 'bottom top', scrub: true } });

    // focus: stacked cards — each recedes as the next slides over it
    const cards = $$('.card');
    cards.forEach((card, i) => {
      const next = cards[i + 1];
      if (next) gsap.fromTo(card, { scale: 1, '--shade': 0 }, { scale: 0.9 + i * 0.012, '--shade': 0.35, ease: 'none',
        scrollTrigger: { trigger: next, start: 'top bottom', end: () => 'top ' + (96 + (i + 1) * 22) + 'px', scrub: true } });
      gsap.from(card.querySelector('.card-num'), { yPercent: 40, opacity: 0, duration: 1.6, ease: 'expo.out', scrollTrigger: { trigger: card, start: 'top 80%' } });
    });

    // photography: slow parallax drift inside every frame
    $$('.card-media img, .research-media img').forEach(img => gsap.fromTo(img, { yPercent: -8 }, { yPercent: 4, ease: 'none',
      scrollTrigger: { trigger: img.closest('figure'), start: 'top bottom', end: 'bottom top', scrub: true } }));
    gsap.fromTo('.band-media img', { yPercent: -6, scale: 1.12 }, { yPercent: 6, scale: 1, ease: 'none', scrollTrigger: { trigger: '.research-band', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.fromTo('.contact-media img', { scale: 1.25 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '.contact', start: 'top bottom', end: 'bottom bottom', scrub: true } });
    gsap.fromTo('.research-media', { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.8, ease: 'expo.inOut', scrollTrigger: { trigger: '.research-media', start: 'top 85%' } });
    // the research quote slides in from both sides as you pass
    gsap.fromTo('.bq-line:first-child', { xPercent: -18 }, { xPercent: 6, ease: 'none', scrollTrigger: { trigger: '.research-band', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.fromTo('.bq-line:last-child', { xPercent: 22 }, { xPercent: -4, ease: 'none', scrollTrigger: { trigger: '.research-band', start: 'top bottom', end: 'bottom top', scrub: true } });
    // experience images settle in as the track arrives
    gsap.from('.exp-media img', { scale: 1.3, duration: 2, stagger: 0.12, ease: 'expo.out', scrollTrigger: { trigger: '.experience', start: 'top 70%' } });
    gsap.from('.mq-pill', { scale: 0.4, opacity: 0, duration: 1.4, stagger: 0.08, ease: 'expo.out', scrollTrigger: { trigger: '.skills', start: 'top 80%' } });

    gsap.from('.interlude-copy .h2', { scale: 0.92, ease: 'none', scrollTrigger: { trigger: '.interlude', start: 'top bottom', end: 'center center', scrub: true } });
    gsap.from('.contact-title', { scale: 0.9, transformOrigin: '50% 100%', ease: 'none', scrollTrigger: { trigger: '.contact', start: 'top bottom', end: 'top 30%', scrub: true } });
  }

  // the page tone warms and cools as sections pass (each section declares its own background)
  $$('[data-bg]').forEach(sec => ScrollTrigger.create({
    trigger: sec, start: 'top 55%', end: 'bottom 55%',
    onToggle: st => { if (st.isActive) document.body.style.backgroundColor = sec.dataset.bg; } }));

  // experience: pinned horizontal track on desktop, with a brass progress line
  gsap.matchMedia().add('(min-width: 901px)', () => {
    const track = $('#expTrack'), bar = $('#expProgress');
    const dist = () => Math.max(0, track.scrollWidth - window.innerWidth + 80);
    const tween = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: { trigger: '.experience', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 1, invalidateOnRefresh: true,
        onUpdate: s => { bar.style.transform = `scaleX(${s.progress})`; } },
    });
    return () => { tween.scrollTrigger?.kill(); tween.kill(); gsap.set(track, { x: 0 }); };
  });

  // counters
  $$('[data-count]').forEach(el => {
    const end = parseFloat(el.dataset.count), dec = +(el.dataset.decimals || 0), suf = el.dataset.suffix || '';
    const fmt = v => (dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-IN')) + suf;
    if (reduced) { el.textContent = fmt(end); return; }
    const o = { v: 0 };
    ScrollTrigger.create({ trigger: el, start: 'top 90%', once: true, onEnter: () => gsap.to(o, { v: end, duration: 2.4, ease: 'expo.out', onUpdate: () => { el.textContent = fmt(o.v); } }) });
  });
}

// ------------------------------------------------------------ 3D sculpture (lazy)
const sculptEl = $('#sculpture');
new IntersectionObserver(([en], obs) => {
  if (!en.isIntersecting) return;
  obs.disconnect();
  let s = null;
  try { s = initSculpture(sculptEl); } catch (e) { console.warn('sculpture unavailable', e); }
  if (!s) { document.documentElement.classList.add('no-sculpture'); return; }
  if (hasGsap) ScrollTrigger.create({ trigger: '.interlude', start: 'top bottom', end: 'bottom top', scrub: true, onUpdate: st => s.setScroll(st.progress) });
}, { rootMargin: '500px' }).observe(sculptEl);

// ------------------------------------------------------------ marquee (speed follows scroll velocity)
const rows = $$('.mq-row').map(row => ({ inner: row.querySelector('.mq-inner'), dir: +row.dataset.dir, x: 0 }));
let vel = 0;
lenis?.on('scroll', e => { vel = e.velocity; });
if (!reduced) {
  let last = performance.now();
  const loop = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    rows.forEach(r => {
      const half = r.inner.scrollWidth / 2;
      r.x -= r.dir * (50 + Math.abs(vel) * 16) * dt * (vel < 0 ? -1 : 1);
      if (r.x <= -half) r.x += half; if (r.x > 0) r.x -= half;
      r.inner.style.transform = `translate3d(${r.x}px,0,0)`;
    });
    vel *= 0.92;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// ------------------------------------------------------------ cursor, spotlight, magnetic, facts panel
if (fine && !reduced && hasGsap) {
  document.body.classList.add('has-cursor');
  const cur = $('.cursor'), label = $('.cursor-label'), spot = $('.spotlight');
  const cx = gsap.quickTo(cur, 'x', { duration: 0.4, ease: 'power3' }), cy = gsap.quickTo(cur, 'y', { duration: 0.4, ease: 'power3' });
  const sx = gsap.quickTo(spot, 'x', { duration: 1.2, ease: 'power3' }), sy = gsap.quickTo(spot, 'y', { duration: 1.2, ease: 'power3' });
  window.addEventListener('pointermove', e => { cx(e.clientX); cy(e.clientY); sx(e.clientX); sy(e.clientY); }, { passive: true });
  $$('[data-hover-label]').forEach(el => {
    el.addEventListener('pointerenter', () => { label.textContent = el.dataset.hoverLabel; cur.classList.add('labelled'); });
    el.addEventListener('pointerleave', () => cur.classList.remove('labelled'));
  });
  $$('a, button, [data-hover]').forEach(el => {
    el.addEventListener('pointerenter', () => cur.classList.add('grow'));
    el.addEventListener('pointerleave', () => cur.classList.remove('grow'));
  });
  // depth layers: headings, numerals and quotes drift against the cursor at different depths
  const layers = $$('[data-depth]').map(el => ({ d: +el.dataset.depth,
    x: gsap.quickTo(el, 'x', { duration: 1.2, ease: 'power3' }), y: gsap.quickTo(el, 'y', { duration: 1.2, ease: 'power3' }) }));
  window.addEventListener('pointermove', e => {
    const nx = e.clientX / window.innerWidth - 0.5, ny = e.clientY / window.innerHeight - 0.5;
    layers.forEach(l => { l.x(-nx * l.d); l.y(-ny * l.d * 0.7); });
  }, { passive: true });

  $$('.magnetic').forEach(el => {
    const mx = gsap.quickTo(el, 'x', { duration: 0.7, ease: 'elastic.out(1,0.35)' }), my = gsap.quickTo(el, 'y', { duration: 0.7, ease: 'elastic.out(1,0.35)' });
    el.addEventListener('pointermove', e => { const b = el.getBoundingClientRect(); mx((e.clientX - b.left - b.width / 2) * 0.25); my((e.clientY - b.top - b.height / 2) * 0.35); });
    el.addEventListener('pointerleave', () => { mx(0); my(0); });
  });

  // floating card: the project's photo plus its real figures, tilting with cursor speed
  const card = $('.hover-card'), cimg = card.querySelector('img');
  const px = gsap.quickTo(card, 'x', { duration: 0.8, ease: 'power3' }), py = gsap.quickTo(card, 'y', { duration: 0.8, ease: 'power3' });
  // tilt follows cursor speed (smoothed on the ticker — quickTo can't drive rotation)
  let lastX = 0, rot = 0, rotT = 0;
  gsap.ticker.add(() => { rotT *= 0.9; rot += (rotT - rot) * 0.12; gsap.set(card, { rotation: rot }); });
  window.addEventListener('pointermove', e => { px(e.clientX + 30); py(e.clientY - 150); rotT = Math.max(-7, Math.min(7, (e.clientX - lastX) * 0.35)); lastX = e.clientX; }, { passive: true });
  $$('.work-row').forEach(row => { const pre = new Image(); pre.src = row.dataset.img; });   // warm the cache
  $$('.work-row').forEach(row => {
    row.addEventListener('pointerenter', () => {
      cimg.src = row.dataset.img;
      card.querySelector('.hc-v1').textContent = row.dataset.v1; card.querySelector('.hc-k1').textContent = row.dataset.k1;
      card.querySelector('.hc-v2').textContent = row.dataset.v2; card.querySelector('.hc-k2').textContent = row.dataset.k2;
      card.classList.add('on');
      gsap.fromTo(card.querySelectorAll('.hc-facts div'), { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.06, ease: 'expo.out' });
    });
    row.addEventListener('pointerleave', () => card.classList.remove('on'));
  });
} else {
  // touch screens: show each project's photo and figures inline
  $$('.work-row').forEach(row => {
    const th = document.createElement('figure'); th.className = 'wr-thumb';
    const im = document.createElement('img'); im.src = row.dataset.img; im.alt = ''; im.loading = 'lazy'; th.appendChild(im);
    const f = document.createElement('div'); f.className = 'wr-facts';
    f.innerHTML = '<span><b class="serif"></b> <i class="mono"></i></span><span><b class="serif"></b> <i class="mono"></i></span>';
    const [a, b] = f.querySelectorAll('span');
    a.querySelector('b').textContent = row.dataset.v1; a.querySelector('i').textContent = row.dataset.k1;
    b.querySelector('b').textContent = row.dataset.v2; b.querySelector('i').textContent = row.dataset.k2;
    row.querySelector('.wr-main').appendChild(f);
    row.appendChild(th);
  });
}

// ------------------------------------------------------------ copy e-mail
$('#copyBtn').addEventListener('click', async e => {
  const btn = e.currentTarget;
  try { await navigator.clipboard.writeText('ramesettikarthikeya@gmail.com'); btn.textContent = 'Copied'; }
  catch { btn.textContent = 'Select & copy'; }
  setTimeout(() => { btn.textContent = 'Copy'; }, 1800);
});

document.fonts?.ready.then(() => hasGsap && ScrollTrigger.refresh());
