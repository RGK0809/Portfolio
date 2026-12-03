// Page-wide motion layer: progress bar, cursor, magnetic buttons, rolling links, hero life,
// live canvases (hero + contact traces, research-card visuals), experience focus, tool chips,
// education timeline and the contact headline that lifts under the mouse.
// Every effect is either tied to scroll / pointer or runs only while it is on screen.
const TAU = Math.PI * 2;
const dprOf = () => Math.min(window.devicePixelRatio || 1, 2);
const watch = (el, cb, margin = '120px') => new IntersectionObserver(([e]) => cb(e.isIntersecting), { rootMargin: margin }).observe(el);
const bump = (x, c, w) => { let d = Math.abs(x - c); d = Math.min(d, 1 - d); return Math.exp(-(d * d) / (2 * w * w)); };

// a canvas that redraws every frame while visible
function liveCanvas(cv, draw, reduced) {
  const g = cv.getContext('2d');
  const st = { W: 0, H: 0, dpr: 1, t: 0, on: false };
  const size = () => {
    const r = cv.getBoundingClientRect(); st.dpr = dprOf();
    st.W = Math.max(1, Math.round(r.width)); st.H = Math.max(1, Math.round(r.height));
    cv.width = st.W * st.dpr; cv.height = st.H * st.dpr;
    st.resized = true;
  };
  size(); addEventListener('resize', size);
  watch(cv, v => { st.on = v; });
  let last = performance.now();
  const frame = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (st.on && !document.hidden) { st.t += reduced ? 0 : dt; g.setTransform(st.dpr, 0, 0, st.dpr, 0, 0); g.clearRect(0, 0, st.W, st.H); draw(g, st, dt); st.resized = false; }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// scrolling physiological traces (EEG rhythm + EMG bursts)
function traceWave(cv, traces, reduced, px = 70) {
  let buf = [], t = 0, acc = 0, nz = 0;
  const sample = (kind, tt) => {
    if (kind === 'emg') { const ph = (tt % 2.6) / 2.6; const env = Math.exp(-Math.pow((ph - 0.35) / 0.06, 2)) + 0.55 * Math.exp(-Math.pow((ph - 0.78) / 0.045, 2)); return (Math.random() * 2 - 1) * (0.035 + env * 0.9); }
    nz = nz * 0.95 + (Math.random() - 0.5) * 0.1;
    return 0.34 * Math.sin(TAU * 1.5 * tt) * (0.6 + 0.4 * Math.sin(tt * 0.45)) + 0.1 * Math.sin(TAU * 3.9 * tt + 1) + nz;
  };
  liveCanvas(cv, (g, s, dt) => {
    if (s.resized || buf.length !== traces.length || buf[0].length !== s.W) {
      buf = traces.map(() => new Float32Array(s.W));
      for (let x = 0; x < s.W; x++) { t += 1 / px; traces.forEach((tr, k) => { buf[k][x] = sample(tr.kind, t); }); }
    }
    acc += dt * px; let n = Math.min(Math.floor(acc), s.W); acc -= n;
    if (n > 0) { buf.forEach(b => b.copyWithin(0, n)); for (let x = s.W - n; x < s.W; x++) { t += 1 / px; traces.forEach((tr, k) => { buf[k][x] = sample(tr.kind, t); }); } }
    traces.forEach((tr, k) => {
      const gr = g.createLinearGradient(0, 0, s.W, 0);
      gr.addColorStop(0, 'rgba(' + tr.rgb + ',0)'); gr.addColorStop(0.3, 'rgba(' + tr.rgb + ',' + 0.45 * tr.a + ')'); gr.addColorStop(1, 'rgba(' + tr.rgb + ',' + tr.a + ')');
      g.strokeStyle = gr; g.lineWidth = tr.lw; g.lineJoin = 'round'; g.beginPath();
      const b = buf[k];
      for (let x = 0; x < s.W; x++) { const y = s.H * tr.y - b[x] * s.H * tr.amp; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
      if (tr.head) { g.fillStyle = 'rgba(' + tr.rgb + ',1)'; g.beginPath(); g.arc(s.W - 3, s.H * tr.y - b[s.W - 1] * s.H * tr.amp, 2.6, 0, TAU); g.fill(); }
    });
  }, reduced);
}

// ---------------------------------------------------------------- research-card visuals
const VIZ = {
  // fNIRS block design: HbO rises during task blocks, HbR dips slightly; cardiac ripple on top
  fnirs(g, s) {
    const W = s.W, H = s.H, padL = 46, padR = 18, padT = 30, padB = 30, pw = W - padL - padR, ph = H - padT - padB, span = 40, t0 = s.t * 2.4;
    const m = tt => ((tt % 25) + 25) % 25;
    const hrf = tt => { const k = m(tt); return (1 - Math.exp(-Math.min(k, 10) / 2.6)) * (k > 10 ? Math.exp(-(k - 10) / 3.8) : 1); };
    for (let x = 0; x < pw; x += 2) { const tt = t0 - span + span * x / pw; if (m(tt) < 10) { g.fillStyle = 'rgba(17,17,17,0.055)'; g.fillRect(padL + x, padT, 2, ph); } }
    g.strokeStyle = 'rgba(17,17,17,0.12)'; g.lineWidth = 1; g.beginPath(); g.moveTo(padL, padT + ph * 0.55); g.lineTo(W - padR, padT + ph * 0.55); g.stroke();
    g.font = '500 10px "IBM Plex Mono", monospace'; g.fillStyle = '#6b6b67';
    g.fillText('ΔHb (µM)', 8, padT + 4); g.fillText('TIME', padL + pw / 2 - 12, H - 10); g.fillText('▮ TASK', W - padR - 60, H - 10);
    const line = (f, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for (let x = 0; x <= pw; x += 2) { const tt = t0 - span + span * x / pw, y = padT + ph * 0.55 - f(tt) * ph * 0.42; x ? g.lineTo(padL + x, y) : g.moveTo(padL + x, y); } g.stroke(); };
    line(tt => 0.85 * hrf(tt) + 0.07 * Math.sin(Math.PI * 2 * 1.1 * tt) + 0.05 * Math.sin(Math.PI * 2 * 0.1 * tt), '#d7372a', 2);
    line(tt => -0.32 * hrf(tt) + 0.025 * Math.sin(Math.PI * 2 * 1.1 * tt + 1), '#2f4bff', 2);
    g.fillStyle = '#d7372a'; g.fillText('HbO', W - padR - 34, padT + 12); g.fillStyle = '#2f4bff'; g.fillText('HbR', W - padR - 34, padT + 26);
  },
  // four Delsys channels with bursts at different phases of a movement cycle
  emg(g, s) {
    const W = s.W, H = s.H, padL = 54, names = ['VL', 'RF', 'TA', 'GM'], ph = [0.05, 0.85, 0.62, 0.42], rowH = (H - 36) / 4;
    g.font = '500 10px "IBM Plex Mono", monospace';
    names.forEach((nm, c) => {
      const y0 = 22 + rowH * (c + 0.5);
      g.strokeStyle = 'rgba(17,17,17,0.08)'; g.lineWidth = 1; g.beginPath(); g.moveTo(padL, y0); g.lineTo(W - 12, y0); g.stroke();
      g.fillStyle = c < 2 ? '#d7372a' : '#6b6b67'; g.fillText('EMG ' + nm, 8, y0 + 3);
      g.strokeStyle = c < 2 ? '#d7372a' : '#111111'; g.lineWidth = 1; g.beginPath();
      for (let x = padL; x <= W - 12; x += 2) {
        const q = ((x - padL) / 260 - s.t * 0.8 + 100) % 1, env = bump(q, ph[c], 0.07);
        const n = Math.sin(x * 1.7 + s.t * 53 + c * 3) * Math.sin(x * 0.61 - s.t * 31 + c) * (0.08 + env);
        const y = y0 - n * rowH * 0.9; x === padL ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke();
    });
  },
  // a Siemens-style ladder: rungs energise in sequence, current flows rail to coil
  plc(g, s) {
    const W = s.W, H = s.H, l = 36, r = W - 36, n = 5, top = 34, gap = (H - 64) / (n - 1), act = Math.floor(s.t * 1.1) % (n + 1);
    g.strokeStyle = '#111'; g.lineWidth = 2; g.beginPath(); g.moveTo(l, 18); g.lineTo(l, H - 18); g.moveTo(r, 18); g.lineTo(r, H - 18); g.stroke();
    g.font = '500 10px "IBM Plex Mono", monospace';
    for (let i = 0; i < n; i++) {
      const y = top + gap * i, on = i < act, col = on ? '#d7372a' : 'rgba(17,17,17,0.35)';
      g.strokeStyle = col; g.lineWidth = on ? 2.4 : 1.4; g.beginPath(); g.moveTo(l, y); g.lineTo(r, y); g.stroke();
      [0.22, 0.42].forEach((f, k) => { const x = l + (r - l) * f; g.fillStyle = '#f6f5f1'; g.fillRect(x - 10, y - 12, 20, 24); g.strokeStyle = col; g.beginPath(); g.moveTo(x - 7, y - 11); g.lineTo(x - 7, y + 11); g.moveTo(x + 7, y - 11); g.lineTo(x + 7, y + 11); g.stroke(); g.fillStyle = '#6b6b67'; g.fillText('I0.' + (i * 2 + k), x - 14, y - 16); });
      const cx = l + (r - l) * 0.82; g.fillStyle = '#f6f5f1'; g.beginPath(); g.arc(cx, y, 12, 0, TAU); g.fill(); g.strokeStyle = col; g.beginPath(); g.arc(cx, y, 11, 0, TAU); g.stroke();
      if (on) { g.fillStyle = '#d7372a'; g.beginPath(); g.arc(cx, y, 5, 0, TAU); g.fill(); }
      g.fillStyle = '#6b6b67'; g.fillText('Q0.' + i, cx - 12, y - 16);
      if (i === act - 1) for (let k = 0; k < 4; k++) { const x = l + ((s.t * 220 + k * 60) % (r - l)); g.fillStyle = 'rgba(215,55,42,0.9)'; g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill(); }
    }
  },
  // raw EMG -> rectified, filtered envelope; EEG alpha underneath
  signal(g, s) {
    const W = s.W, H = s.H, t = s.t, rows = [0.22, 0.52, 0.8];
    g.strokeStyle = 'rgba(17,17,17,0.07)'; g.lineWidth = 1;
    for (let x = 0; x <= W; x += W / 10) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); g.stroke(); }
    g.font = '500 10px "IBM Plex Mono", monospace'; g.fillStyle = '#6b6b67';
    ['RAW EMG', 'RECTIFIED + LOW-PASS', 'EEG · ALPHA'].forEach((l, i) => g.fillText(l, 8, H * rows[i] - H * 0.12));
    const env = u => Math.pow(0.5 + 0.5 * Math.sin(u * 5.2 - t * 1.4), 6);
    g.beginPath(); g.strokeStyle = 'rgba(17,17,17,0.55)'; g.lineWidth = 1;
    for (let x = 0; x <= W; x += 2) { const u = x / W, e = env(u), n = Math.sin(x * 1.31 + t * 37) * Math.sin(x * 0.53 - t * 21) * (0.12 + e); const y = H * rows[0] - n * H * 0.12; x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    g.beginPath(); g.moveTo(0, H * rows[1]);
    for (let x = 0; x <= W; x += 3) { const u = x / W; g.lineTo(x, H * rows[1] - (0.08 + env(u)) * H * 0.15); }
    g.lineTo(W, H * rows[1]); g.closePath(); g.fillStyle = 'rgba(215,55,42,0.14)'; g.fill();
    g.beginPath(); g.strokeStyle = '#d7372a'; g.lineWidth = 1.8;
    for (let x = 0; x <= W; x += 3) { const u = x / W, y = H * rows[1] - (0.08 + env(u)) * H * 0.15; x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    g.beginPath(); g.strokeStyle = '#2f4bff'; g.lineWidth = 1.5;
    for (let x = 0; x <= W; x += 2) { const u = x / W; const y = H * rows[2] - (Math.sin(u * 46 - t * 6) * (0.55 + 0.45 * Math.sin(u * 4 - t * 0.7)) * 0.08 + Math.sin(u * 13 + t) * 0.02) * H; x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  },
  // sagittal joint angles over one gait cycle, with a cursor sweeping the stride
  gait(g, s) {
    const W = s.W, H = s.H, padL = 40, padR = 14, padT = 26, padB = 30, pw = W - padL - padR, ph = H - padT - padB;
    const p = (s.t * 0.32) % 1;
    const hip = q => 12 + 22 * Math.cos(TAU * (q - 0.02));
    const knee = q => 5 + 14 * bump(q, 0.14, 0.06) + 56 * bump(q, 0.72, 0.09);
    const ank = q => 2 - 6 * bump(q, 0.06, 0.03) + 10 * bump(q, 0.44, 0.1) - 18 * bump(q, 0.63, 0.05);
    const Y = v => padT + ph * (1 - (v + 25) / 95);
    g.fillStyle = 'rgba(246,245,241,0.05)'; g.fillRect(padL, padT, pw * 0.6, ph);
    g.font = '500 10px "IBM Plex Mono", monospace'; g.fillStyle = 'rgba(246,245,241,0.45)';
    g.fillText('STANCE', padL + 6, padT + 14); g.fillText('SWING', padL + pw * 0.6 + 6, padT + 14);
    g.fillText('0%', padL, H - 10); g.fillText('GAIT CYCLE', padL + pw / 2 - 30, H - 10); g.fillText('100%', W - padR - 30, H - 10);
    g.strokeStyle = 'rgba(246,245,241,0.12)'; g.lineWidth = 1; g.beginPath(); g.moveTo(padL, Y(0)); g.lineTo(W - padR, Y(0)); g.stroke();
    [[hip, '#8e9bff', 'HIP'], [knee, '#ff6a5a', 'KNEE'], [ank, '#ffc531', 'ANKLE']].forEach(([f, c, name], k) => {
      g.strokeStyle = c; g.globalAlpha = 0.25; g.lineWidth = 1.5; g.beginPath();
      for (let i = 0; i <= 120; i++) { const q = i / 120, x = padL + pw * q, y = Y(f(q)); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
      g.globalAlpha = 1; g.lineWidth = 2.2; g.beginPath();
      for (let i = 0; i <= Math.floor(120 * p); i++) { const q = i / 120, x = padL + pw * q, y = Y(f(q)); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
      const cx = padL + pw * p, cy = Y(f(p));
      g.fillStyle = c; g.beginPath(); g.arc(cx, cy, 4, 0, TAU); g.fill();
      g.fillStyle = c; g.fillText(name + ' ' + Math.round(f(p)) + '°', W - padR - 84, padT + 34 + 16 * k);
    });
    const cx = padL + pw * p;
    g.strokeStyle = 'rgba(246,245,241,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(cx + 0.5, padT); g.lineTo(cx + 0.5, padT + ph); g.stroke();
  },
  // a small network; activity pulses travel layer to layer and light the nodes they reach
  net(g, s) {
    const W = s.W, H = s.H, L = [4, 6, 6, 3], nodes = [];
    L.forEach((n, li) => { for (let i = 0; i < n; i++) nodes.push({ li, x: W * (0.12 + li * 0.25), y: H * ((i + 1) / (n + 1)) }); });
    const layer = li => nodes.filter(n => n.li === li);
    g.strokeStyle = 'rgba(17,17,17,0.1)'; g.lineWidth = 1;
    for (let li = 0; li < L.length - 1; li++) layer(li).forEach(a => layer(li + 1).forEach(b => { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }));
    const glow = new Map();
    for (let k = 0; k < 14; k++) {
      const seed = Math.floor(s.t * 0.9 + k * 0.37), f = (s.t * 0.9 + k * 0.37) % 1;
      const li = Math.floor((seed * 7 + k) % (L.length - 1));
      const A = layer(li), B = layer(li + 1), a = A[(seed * 13 + k) % A.length], b = B[(seed * 5 + k * 3) % B.length];
      const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
      g.strokeStyle = 'rgba(47,75,255,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(x, y); g.stroke();
      g.fillStyle = '#2f4bff'; g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill();
      if (f > 0.85) glow.set(b, Math.max(glow.get(b) || 0, (f - 0.85) / 0.15));
    }
    nodes.forEach(n => { const e = glow.get(n) || 0;
      g.fillStyle = '#ffffff'; g.strokeStyle = '#111'; g.lineWidth = 1.5; g.beginPath(); g.arc(n.x, n.y, 7, 0, TAU); g.fill(); g.stroke();
      if (e) { g.fillStyle = 'rgba(47,75,255,' + e + ')'; g.beginPath(); g.arc(n.x, n.y, 4.5, 0, TAU); g.fill(); } });
    g.font = '500 10px "IBM Plex Mono", monospace'; g.fillStyle = '#6b6b67';
    ['INPUT', 'HIDDEN', 'HIDDEN', 'OUTPUT'].forEach((t, li) => g.fillText(t, W * (0.12 + li * 0.25) - 18, H - 8));
  },
  // a chip on a dark board with current running in along the traces
  pcb(g, s) {
    const W = s.W, H = s.H, cx = W / 2, cy = H / 2, S = Math.min(W, H) * 0.26;
    if (!s.paths || s.resized) {
      s.paths = [];
      for (let side = 0; side < 4; side++) for (let k = 0; k < 5; k++) {
        const off = (k - 2) * S * 0.36, o = S / 2 + 8, far = Math.max(W, H);
        const P = side === 0 ? [[cx + o, cy + off], [cx + o + 20 + k * 6, cy + off], [cx + o + 40 + k * 6, cy + off * 1.8], [far, cy + off * 1.8]]
          : side === 1 ? [[cx - o, cy + off], [cx - o - 20 - k * 6, cy + off], [cx - o - 40 - k * 6, cy + off * 1.8], [-far, cy + off * 1.8]]
          : side === 2 ? [[cx + off, cy + o], [cx + off, cy + o + 16 + k * 5], [cx + off * 1.8, cy + o + 34 + k * 5], [cx + off * 1.8, far]]
          : [[cx + off, cy - o], [cx + off, cy - o - 16 - k * 5], [cx + off * 1.8, cy - o - 34 - k * 5], [cx + off * 1.8, -far]];
        let L = 0; const sl = []; for (let i = 0; i < 3; i++) { const d = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); sl.push(d); L += d; }
        s.paths.push({ P, sl, L: Math.min(L, far * 0.9), ph: (side * 5 + k) * 0.137 });
      }
    }
    const at = (p, d) => { for (let i = 0; i < 3; i++) { if (d <= p.sl[i] || i === 2) { const a = p.P[i], b = p.P[i + 1], u = Math.min(1, d / p.sl[i]); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; } d -= p.sl[i]; } return p.P[3]; };
    g.strokeStyle = 'rgba(176,122,58,0.55)'; g.lineWidth = 2;
    s.paths.forEach(p => { g.beginPath(); g.moveTo(p.P[0][0], p.P[0][1]); for (let i = 1; i < 4; i++) g.lineTo(p.P[i][0], p.P[i][1]); g.stroke(); });
    g.globalCompositeOperation = 'lighter';
    s.paths.forEach(p => {
      const head = p.L - ((s.t * 120 + p.ph * 900) % (p.L + 200));
      if (head < 0) return;
      for (let i = 0; i < 14; i++) {
        const d = head + i * 5; if (d > p.L) break;
        const [x, y] = at(p, d), a = (1 - i / 14);
        g.fillStyle = 'rgba(255,' + (200 - i * 6) + ',40,' + a * 0.9 + ')'; g.beginPath(); g.arc(x, y, 3.2 * a + 0.6, 0, TAU); g.fill();
      }
      const [hx, hy] = at(p, head), gr = g.createRadialGradient(hx, hy, 0, hx, hy, 16);
      gr.addColorStop(0, 'rgba(255,210,60,0.6)'); gr.addColorStop(1, 'rgba(255,190,40,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(hx, hy, 16, 0, TAU); g.fill();
    });
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#d8d8d2';
    for (let k = 0; k < 5; k++) { const off = (k - 2) * S * 0.36; g.fillRect(cx + S / 2, cy + off - 3, 9, 6); g.fillRect(cx - S / 2 - 9, cy + off - 3, 9, 6); g.fillRect(cx + off - 3, cy + S / 2, 6, 9); g.fillRect(cx + off - 3, cy - S / 2 - 9, 6, 9); }
    g.fillStyle = '#232323'; g.strokeStyle = 'rgba(255,255,255,0.15)'; g.lineWidth = 1;
    g.beginPath(); g.roundRect ? g.roundRect(cx - S / 2, cy - S / 2, S, S, 6) : g.rect(cx - S / 2, cy - S / 2, S, S); g.fill(); g.stroke();
    g.fillStyle = 'rgba(236,235,230,0.85)'; g.font = '700 ' + Math.round(S * 0.13) + 'px "Schibsted Grotesk", sans-serif'; g.textAlign = 'center';
    g.fillText('ESP8266', cx, cy + S * 0.06); g.textAlign = 'left';
    g.fillStyle = (Math.sin(s.t * 9) > 0.2) ? '#d7372a' : 'rgba(215,55,42,0.35)'; g.beginPath(); g.arc(cx + S * 0.33, cy - S * 0.33, 3.5, 0, TAU); g.fill();
  },
};

export function initFx({ $, $$, lenis, reduced, fine, hasGsap }) {
  const G = hasGsap ? window.gsap : null;

  // ---- scroll progress
  const bar = $('.progress i');
  if (bar) {
    const upd = () => { const h = document.documentElement.scrollHeight - innerHeight; bar.style.transform = 'scaleX(' + (h > 0 ? Math.min(1, scrollY / h) : 0).toFixed(4) + ')'; };
    if (lenis) lenis.on('scroll', upd); else addEventListener('scroll', upd, { passive: true });
    upd();
  }

  // ---- cursor: dot + ring that grows on links and shows a word on project rows
  if (fine && !reduced && G && $('.cursor')) {
    document.body.classList.add('has-cursor');
    const cur = $('.cursor'), label = $('.cursor-label');
    const cx = G.quickTo(cur, 'x', { duration: 0.35, ease: 'power3' }), cy = G.quickTo(cur, 'y', { duration: 0.35, ease: 'power3' });
    addEventListener('pointermove', e => { cx(e.clientX); cy(e.clientY); }, { passive: true });
    $$('a, button').forEach(el => { el.addEventListener('pointerenter', () => cur.classList.add('grow')); el.addEventListener('pointerleave', () => cur.classList.remove('grow')); });
    $$('[data-cursor]').forEach(el => {
      el.addEventListener('pointerenter', () => { label.textContent = el.dataset.cursor; cur.classList.add('labelled'); });
      el.addEventListener('pointerleave', () => cur.classList.remove('labelled'));
    });
    document.documentElement.addEventListener('pointerleave', () => cur.classList.add('gone'));
    document.documentElement.addEventListener('pointerenter', () => cur.classList.remove('gone'));
  }

  // ---- magnetic buttons
  if (fine && !reduced && G) $$('.btn, .header-cv, .mail-link, .copy-btn').forEach(el => {
    const mx = G.quickTo(el, 'x', { duration: 0.8, ease: 'elastic.out(1,0.45)' }), my = G.quickTo(el, 'y', { duration: 0.8, ease: 'elastic.out(1,0.45)' });
    el.addEventListener('pointermove', e => { const b = el.getBoundingClientRect(); mx((e.clientX - b.left - b.width / 2) * 0.25); my((e.clientY - b.top - b.height / 2) * 0.35); });
    el.addEventListener('pointerleave', () => { mx(0); my(0); });
  });

  // ---- rolling text on plain links
  $$('.nav a, .contact-links a, .footer a, .menu-foot a').forEach(a => {
    const t = a.textContent.trim(); if (!t) return;
    a.textContent = '';
    const mask = document.createElement('span'); mask.className = 'roll';
    const inner = document.createElement('span'); inner.className = 'roll-in'; inner.dataset.t = t; inner.textContent = t;
    mask.appendChild(inner); a.appendChild(mask);
  });

  // ---- hero: rotating focus word, mouse parallax
  const rot = $('.rot');
  if (rot && G && !reduced) {
    const items = [...rot.children]; let k = 0;
    G.set(items, { yPercent: 110, opacity: 0 }); G.set(items[0], { yPercent: 0, opacity: 1 });
    setInterval(() => {
      if (document.hidden) return;
      const a = items[k]; k = (k + 1) % items.length; const b = items[k];
      G.to(a, { yPercent: -110, opacity: 0, duration: 0.7, ease: 'power3.inOut' });
      G.fromTo(b, { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.7, ease: 'power3.inOut' });
    }, 2400);
  }
  const heroLines = $$('.hero-title .line');
  if (fine && !reduced && G && heroLines.length === 2) {
    const a = G.quickTo(heroLines[0], 'x', { duration: 1.4, ease: 'power3' }), b = G.quickTo(heroLines[1], 'x', { duration: 1.4, ease: 'power3' });
    addEventListener('pointermove', e => { if (scrollY > innerHeight) return; const nx = e.clientX / innerWidth - 0.5; a(nx * -34); b(nx * 34); }, { passive: true });
  }

  // ---- live traces in the hero and behind the contact headline
  const hw = $('#heroWave');
  if (hw) traceWave(hw, [{ kind: 'eeg', y: 0.4, amp: 0.2, rgb: '126,146,255', lw: 1.1, a: 0.9 }, { kind: 'emg', y: 0.64, amp: 0.3, rgb: '232,74,60', lw: 1.25, a: 1, head: true }], reduced);
  const cw = $('#contactWave');
  if (cw) traceWave(cw, [{ kind: 'eeg', y: 0.35, amp: 0.18, rgb: '126,146,255', lw: 1, a: 0.5 }, { kind: 'emg', y: 0.62, amp: 0.26, rgb: '232,74,60', lw: 1.1, a: 0.6, head: true }], reduced, 55);

  // ---- research-card visuals
  $$('.card-viz').forEach(cv => { const f = VIZ[cv.dataset.viz]; if (f) liveCanvas(cv, f, reduced); });

  // ---- focus: the project panel / experience card nearest the centre comes forward
  const focus = (els, box, axis, amt) => {
    if (!els.length || !G || reduced || !box) return;
    let on = false; watch(box, v => { on = v; }, '0px');
    G.ticker.add(() => {
      if (!on || (axis === 'x' && innerWidth < 901)) return;
      const c = axis === 'x' ? innerWidth / 2 : innerHeight / 2, span = axis === 'x' ? innerWidth * 0.62 : innerHeight * 0.75;
      els.forEach(el => {
        const r = el.getBoundingClientRect(), mid = axis === 'x' ? r.left + r.width / 2 : r.top + r.height / 2, off = (mid - c) / span, d = Math.min(1, Math.abs(off));
        G.set(el, { scale: 1 - d * amt.s, opacity: 1 - d * amt.o });
        if (amt.inner) { const m = el.querySelector(amt.inner); if (m) G.set(m, { x: -off * 60 }); }
      });
    });
  };
  focus($$('.proj'), $('.work'), 'x', { s: 0.08, o: 0.45, inner: '.proj-media canvas' });
  focus($$('.exp-card'), $('.experience'), 'y', { s: 0.05, o: 0.5 });

  // ---- tools: chips fly in from scattered positions and snap into place with the scroll
  if (G && !reduced) $$('.chips').forEach(group => {
    const chips = group.querySelectorAll('li');
    G.fromTo(chips,
      { x: () => G.utils.random(-240, 240), y: () => G.utils.random(-140, 160), rotation: () => G.utils.random(-35, 35), opacity: 0 },
      { x: 0, y: 0, rotation: 0, opacity: 1, ease: 'power2.out', stagger: 0.02, scrollTrigger: { trigger: group, start: 'top 98%', end: 'top 58%', scrub: 1 } });
  });

  // ---- education: the timeline draws with the scroll, points pop as it reaches them
  const edu = $('.edu-list');
  if (edu && G && !reduced) {
    G.fromTo(edu, { '--tl': 0 }, { '--tl': 1, ease: 'none', scrollTrigger: { trigger: edu, start: 'top 80%', end: 'bottom 55%', scrub: true } });
    $$('.edu-list li').forEach(li => window.ScrollTrigger.create({ trigger: li, start: 'top 72%', toggleClass: 'on' }));
  } else if (edu) edu.style.setProperty('--tl', 1);

  // ---- contact headline: letters lift as the mouse passes over them
  const ct = $('.contact-title');
  if (ct && fine && !reduced && G) {
    const chs = [...ct.querySelectorAll('.ch')], set = chs.map(c => G.quickTo(c, 'y', { duration: 0.5, ease: 'power3' }));
    ct.addEventListener('pointermove', e => chs.forEach((c, i) => { const r = c.getBoundingClientRect(); const d = Math.abs(e.clientX - (r.left + r.width / 2)); set[i](-Math.max(0, 1 - d / 170) * 28); }));
    ct.addEventListener('pointerleave', () => set.forEach(s => s(0)));
  }
}
