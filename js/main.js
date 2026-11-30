import { createScene } from './scene.js';

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const hasGsap = typeof window.gsap !== 'undefined';
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (!location.hash) window.scrollTo(0, 0);

// ---------------------------------------------------------------- 3D scene
let scene = null;
try { scene = createScene($('#webgl')); } catch (e) { console.warn('WebGL unavailable', e); }
if (!scene) document.documentElement.classList.add('no-webgl');

// Formation per section: f = 0 brain, 1 signals, 2 mocap skeleton, 3 circuit, 4 galaxy
const LAYOUT = {
  hero:       { f: 0, x: 2.7,  y: 0.15, s: 1.0,  dim: 1.0 },
  about:      { f: 1, x: 1.2,  y: -0.4, s: 0.95, dim: 0.55 },
  expertise:  { f: 1, x: 0,    y: 0.4,  s: 1.05, dim: 0.5 },
  experience: { f: 2, x: 3.6,  y: -0.1, s: 1.0,  dim: 1.0 },
  projects:   { f: 3, x: 0,    y: 0,    s: 1.25, dim: 0.75 },
  research:   { f: 0, x: -3.2, y: 0,    s: 0.9,  dim: 0.6 },
  skills:     { f: 4, x: 3.1,  y: 0,    s: 0.8,  dim: 0.85 },
  education:  { f: 3, x: 3.0,  y: 0,    s: 0.9,  dim: 0.45 },
  contact:    { f: 4, x: 0,    y: 0,    s: 1.2,  dim: 0.75 },
};

// ---------------------------------------------------------------- text splitting (keeps nested spans)
function splitWords(el) {
  const walk = node => {
    [...node.childNodes].forEach(child => {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
          const w = document.createElement('span'); w.className = 'w';
          const i = document.createElement('span'); i.className = 'wi'; i.textContent = part;
          w.appendChild(i); frag.appendChild(w);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === 1 && child.tagName !== 'BR') walk(child);
    });
  };
  walk(el);
}
$$('[data-split]').forEach(splitWords);

// ---------------------------------------------------------------- smooth scroll
let lenis = null;
if (hasGsap) gsap.registerPlugin(ScrollTrigger);
if (!reduced && window.Lenis && hasGsap) {
  lenis = new Lenis({ duration: 1.15, smoothWheel: true });
  lenis.on('scroll', e => { ScrollTrigger.update(); if (scene) { scene.setVelocity(e.velocity); scene.setScroll(e.scroll); } });
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
} else if (scene) {
  window.addEventListener('scroll', () => scene.setScroll(window.scrollY), { passive: true });
}

$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href');
  const el = id.length > 1 ? $(id) : null;
  if (!el) return;
  e.preventDefault();
  closeMenu();
  if (lenis) lenis.scrollTo(el, { offset: id === '#hero' ? 0 : -60, duration: 1.4 });
  else el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
}));

// ---------------------------------------------------------------- nav
const nav = $('#nav'), toggle = $('#navToggle'), links = $('#navLinks');
function closeMenu() { nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }
toggle.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  toggle.setAttribute('aria-expanded', String(open));
});
let lastY = 0;
const onScrollNav = y => {
  nav.classList.toggle('scrolled', y > 40);
  nav.classList.toggle('hidden', y > lastY && y > 400 && !nav.classList.contains('open'));
  lastY = y;
};
if (lenis) lenis.on('scroll', e => onScrollNav(e.scroll)); else window.addEventListener('scroll', () => onScrollNav(window.scrollY), { passive: true });

// ---------------------------------------------------------------- loader + intro
function intro() {
  document.body.classList.add('ready');
  if (!hasGsap || reduced) return;
  const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
  tl.from('.hero-title .wi', { yPercent: 120, rotate: 6, duration: 1.3, stagger: 0.08 })
    .from('.hero-anim', { y: 30, opacity: 0, duration: 1, stagger: 0.09 }, '-=0.9')
    .from('.nav', { y: -40, opacity: 0, duration: 0.8 }, '-=1');
}
(function loader() {
  const el = $('#loader'), bar = $('#loaderBar'), num = $('#loaderCount');
  const finish = () => {
    if (hasGsap) gsap.to(el, { clipPath: 'inset(0 0 100% 0)', duration: 0.9, ease: 'power4.inOut', onComplete: () => el.remove() });
    else el.remove();
    intro();
  };
  if (!hasGsap || reduced) { finish(); return; }
  const o = { v: 0 };
  gsap.to(o, { v: 100, duration: 1.6, ease: 'power2.inOut', onUpdate: () => { num.textContent = Math.round(o.v); bar.style.transform = `scaleX(${o.v / 100})`; }, onComplete: finish });
})();

// ---------------------------------------------------------------- scroll animations
if (hasGsap) {
  // section → 3D formation
  // Always derive the formation from whichever section is active right now (not from enter events),
  // so a layout shift while fonts/images load can't leave the scene stuck on the wrong shape.
  if (scene) {
    let current = null;
    const syncScene = () => {
      const active = sceneTriggers.filter(t => t.isActive);
      const key = active.length ? active[active.length - 1].trigger.dataset.scene : 'hero';
      if (key !== current && LAYOUT[key]) { current = key; scene.setLayout(LAYOUT[key]); }
    };
    const sceneTriggers = $$('[data-scene]').map(sec =>
      ScrollTrigger.create({ trigger: sec, start: 'top 55%', end: 'bottom 45%', onToggle: syncScene }));
    ScrollTrigger.addEventListener('refresh', syncScene);
    syncScene();
  }

  // active nav link
  $$('.nav-links a').forEach(a => {
    const sec = $(a.getAttribute('href'));
    if (sec) ScrollTrigger.create({ trigger: sec, start: 'top 50%', end: 'bottom 50%', onToggle: s => a.classList.toggle('active', s.isActive) });
  });

  gsap.to('.progress span', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });

  if (!reduced) {
    $$('[data-split]:not(.hero-title)').forEach(el => gsap.from(el.querySelectorAll('.wi'), {
      yPercent: 115, rotate: 4, duration: 1.1, stagger: 0.05, ease: 'power4.out',
      scrollTrigger: { trigger: el, start: 'top 86%' } }));
    $$('[data-reveal]').forEach(el => gsap.from(el, {
      y: 50, opacity: 0, duration: 1.1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } }));
    $$('[data-stagger]').forEach(el => gsap.from(el.children, {
      y: 60, opacity: 0, scale: 0.96, duration: 1, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 85%' } }));
    gsap.fromTo('.tl-progress', { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '.timeline', start: 'top 65%', end: 'bottom 65%', scrub: true } });
    $$('.tl-item').forEach(item => ScrollTrigger.create({ trigger: item, start: 'top 65%', onEnter: () => item.classList.add('lit'), onLeaveBack: () => item.classList.remove('lit') }));
    // hero parallax out
    gsap.to('.hero-copy', { yPercent: -25, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    // marquee skew with scroll velocity
    if (lenis) {
      const skew = gsap.quickTo('.marquee-track', 'skewX', { duration: 0.4, ease: 'power3' });
      lenis.on('scroll', e => skew(Math.max(-12, Math.min(12, e.velocity * 0.6))));
    }
  } else {
    $$('.tl-item').forEach(i => i.classList.add('lit'));
  }
}

// ---------------------------------------------------------------- counters
const counterIO = new IntersectionObserver(entries => entries.forEach(en => {
  if (!en.isIntersecting) return;
  const el = en.target, end = parseFloat(el.dataset.count), dec = +(el.dataset.decimals || 0), suf = el.dataset.suffix || '';
  counterIO.unobserve(el);
  const fmt = v => (dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-IN')) + suf;
  if (!hasGsap || reduced) { el.textContent = fmt(end); return; }
  const o = { v: 0 };
  gsap.to(o, { v: end, duration: 2, delay: 0.4, ease: 'power3.out', onUpdate: () => { el.textContent = fmt(o.v); } });
}), { threshold: 0.6 });
$$('[data-count]').forEach(el => counterIO.observe(el));

// ---------------------------------------------------------------- typed roles
(function typed() {
  const el = $('#typed');
  const words = ['EMG & biosignal analysis', 'motion capture & biomechanics', 'EEG / fNIRS neuroengineering', 'AI & computer vision', 'embedded systems & IoT'];
  if (reduced) { el.textContent = words[0]; return; }
  let w = 0, c = 0, del = false;
  const tick = () => {
    const word = words[w];
    el.textContent = word.slice(0, c);
    if (!del && c < word.length) c++;
    else if (!del) { del = true; return setTimeout(tick, 1600); }
    else if (c > 0) c--;
    else { del = false; w = (w + 1) % words.length; }
    setTimeout(tick, del ? 32 : 62);
  };
  setTimeout(tick, 1800);
})();

// ---------------------------------------------------------------- pointer effects (desktop)
if (finePointer && !reduced && hasGsap) {
  document.body.classList.add('has-cursor');
  const dot = $('.cursor-dot'), ring = $('.cursor-ring');
  const dx = gsap.quickTo(dot, 'x', { duration: 0.08 }), dy = gsap.quickTo(dot, 'y', { duration: 0.08 });
  const rx = gsap.quickTo(ring, 'x', { duration: 0.45, ease: 'power3' }), ry = gsap.quickTo(ring, 'y', { duration: 0.45, ease: 'power3' });
  window.addEventListener('pointermove', e => { dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY); }, { passive: true });
  $$('a, button, .tilt, input, textarea').forEach(el => {
    el.addEventListener('pointerenter', () => ring.classList.add('hover'));
    el.addEventListener('pointerleave', () => ring.classList.remove('hover'));
  });

  $$('.tilt').forEach(card => {
    const rX = gsap.quickTo(card, 'rotateX', { duration: 0.6, ease: 'power3' }), rY = gsap.quickTo(card, 'rotateY', { duration: 0.6, ease: 'power3' });
    card.addEventListener('pointermove', e => {
      const b = card.getBoundingClientRect(), px = (e.clientX - b.left) / b.width, py = (e.clientY - b.top) / b.height;
      rY((px - 0.5) * 14); rX((0.5 - py) * 12);
      card.style.setProperty('--mx', `${px * 100}%`); card.style.setProperty('--my', `${py * 100}%`);
    });
    card.addEventListener('pointerleave', () => { rX(0); rY(0); });
  });

  $$('.magnetic').forEach(btn => {
    const mx = gsap.quickTo(btn, 'x', { duration: 0.5, ease: 'elastic.out(1, 0.4)' }), my = gsap.quickTo(btn, 'y', { duration: 0.5, ease: 'elastic.out(1, 0.4)' });
    btn.addEventListener('pointermove', e => { const b = btn.getBoundingClientRect(); mx((e.clientX - b.left - b.width / 2) * 0.3); my((e.clientY - b.top - b.height / 2) * 0.4); });
    btn.addEventListener('pointerleave', () => { mx(0); my(0); });
  });
}

// ---------------------------------------------------------------- 3D skill sphere
(function sphere() {
  const el = $('#sphere');
  if (!el) return;
  const words = ['Python', 'MATLAB', 'EMG', 'EEG', 'fNIRS', 'Delsys', 'OptiTrack', 'Motive', 'Mokka', 'C3D', 'Gait', 'Kinematics',
    'MNE-Python', 'NumPy', 'SciPy', 'Pandas', 'OpenCV', 'ICA', 'Wavelets', 'ML', 'Computer Vision', 'ESP32', 'Arduino',
    'Raspberry Pi', 'MQTT', 'C/C++', 'Siemens PLC', 'SCADA', 'TIA Portal', 'PCB Design', 'IoT', 'Signal Processing'];
  const n = words.length;
  const items = words.map((w, i) => {
    const s = document.createElement('span'); s.className = 'tag'; s.textContent = w; el.appendChild(s);
    const phi = Math.acos(1 - 2 * (i + 0.5) / n), th = Math.PI * (1 + Math.sqrt(5)) * i;
    return { s, x: Math.sin(phi) * Math.cos(th), y: Math.cos(phi), z: Math.sin(phi) * Math.sin(th) };
  });
  let ax = 0.0025, ay = 0.004, tax = ax, tay = ay, visible = false;
  el.addEventListener('pointermove', e => {
    const b = el.getBoundingClientRect();
    tay = ((e.clientX - b.left) / b.width - 0.5) * 0.03; tax = -((e.clientY - b.top) / b.height - 0.5) * 0.03;
  });
  el.addEventListener('pointerleave', () => { tax = 0.0025; tay = 0.004; });
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(el);
  const frame = () => {
    requestAnimationFrame(frame);
    if (!visible) return;
    ax += (tax - ax) * 0.05; ay += (tay - ay) * 0.05;
    const sx = Math.sin(ax), cx = Math.cos(ax), sy = Math.sin(ay), cy = Math.cos(ay);
    const R = el.clientWidth * 0.4;
    for (const it of items) {
      let { x, y, z } = it;
      const y1 = y * cx - z * sx, z1 = y * sx + z * cx;  // rotate X
      const x2 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy; // rotate Y
      it.x = x2; it.y = y1; it.z = z2;
      const scale = (z2 + 2.2) / 3.2;
      it.s.style.transform = `translate(-50%, -50%) translate3d(${x2 * R}px, ${y1 * R}px, 0) scale(${scale})`;
      it.s.style.opacity = (0.2 + 0.8 * (z2 + 1) / 2).toFixed(2);
      it.s.style.zIndex = String(Math.round(z2 * 100) + 100);
    }
  };
  frame();
})();

// ---------------------------------------------------------------- contact form → email app
$('#contactForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('#cfName').value.trim(), email = $('#cfEmail').value.trim(), msg = $('#cfMsg').value.trim();
  const subject = encodeURIComponent(`Portfolio enquiry from ${name}`);
  const body = encodeURIComponent(`${msg}\n\n— ${name} (${email})`);
  window.location.href = `mailto:ramesettikarthikeya@gmail.com?subject=${subject}&body=${body}`;
});

$('#year').textContent = new Date().getFullYear();
