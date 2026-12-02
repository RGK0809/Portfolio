// Lab readout: a sweep-style instrument display (like a clinical EEG / bench oscilloscope).
// The write head moves left to right and overwrites the previous trace, so switching the
// signal type (EEG → EMG + kinematics → digital bus) visibly rewrites the strip.
const MODES = [
  { name: 'Muse S · EEG + fNIRS', unit: 'µV · µM', ch: ['AF7', 'AF8', 'HbO', 'HbR'] },
  { name: 'EMG + kinematics · 2 kHz', unit: '1 mV · 20° / div', ch: ['EMG VL', 'EMG TA', 'Knee θ', 'Hip θ'] },
  { name: 'I²C + UART · 400 kHz', unit: '3.3 V logic', ch: ['SCL', 'SDA', 'UART TX', '3V3'] },
];
const COLORS = ['#2f4bff', '#d7372a', '#e09a00'];   // EEG = neural blue, EMG = muscle red, bus = lightning amber
// per-mode channel colours: EEG blue, HbO red / HbR blue; EMG red; bus amber
const CH_COL = [['#2f4bff', '#2f4bff', '#d7372a', '#2f4bff'], ['#d7372a', '#d7372a', '#111111', '#111111'], ['#e09a00', '#e09a00', '#111111', '#111111']];
const TAU = Math.PI * 2;
const bump = (x, c, w) => { let d = Math.abs(x - c); d = Math.min(d, 1 - d); return Math.exp(-(d * d) / (2 * w * w)); };

export function initScope(canvas, nameEl, unitEl) {
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PX_PER_S = 120, LABEL_W = 62, GAP = 22;
  let cols = new Uint8Array(0);
  let W = 0, H = 0, dpr = 1, plotW = 0, bufs = [], head = 0, simT = 0, mode = 0, visible = false, last = performance.now();
  const noise = [0, 0, 0, 0];
  const rnd = () => Math.random();
  const hash = k => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  let acc = 0;

  function sample(m, ch, t) {
    if (m === 0 && ch >= 2) {                        // fNIRS haemodynamics: slow Mayer wave + cardiac pulse; HbR mirrors HbO
      noise[ch] = noise[ch] * 0.97 + (rnd() - 0.5) * 0.04;
      const card = Math.pow(0.5 + 0.5 * Math.sin(TAU * 1.15 * t), 3);
      return ch === 2
        ? 0.55 * Math.sin(TAU * 0.1 * t) + 0.25 * card - 0.1 + noise[ch]
        : -0.32 * Math.sin(TAU * 0.1 * t - 0.5) + 0.06 * card - 0.05 + noise[ch];
    }
    if (m === 0) {                                   // Muse S frontal EEG: alpha + beta + theta + pink noise, eye blinks
      noise[ch] = noise[ch] * 0.93 + (rnd() - 0.5) * 0.32;
      const env = 0.55 + 0.45 * Math.sin(t * 0.8 + ch * 1.7);
      const alphaGain = ch === 2 ? 1.35 : ch === 0 ? 0.45 : 0.85;
      let v = alphaGain * env * 0.42 * Math.sin(TAU * 10.2 * t + ch * 1.1)
        + 0.14 * Math.sin(TAU * 21.5 * t + ch * 2.3) * (0.5 + 0.5 * Math.sin(t * 2.1 + ch))
        + 0.2 * Math.sin(TAU * 5.6 * t + ch * 0.6)
        + noise[ch];
      { const b = (t % 4.6) - 0.4; v -= (ch === 0 ? 1.5 : 1.2) * Math.exp(-(b * b) / 0.012); }   // blinks show on both forehead sensors
      return v * 0.8;
    }
    if (m === 1) {                                   // gait cycle: EMG bursts + joint angles
      const ph = (t % 1.05) / 1.05;
      if (ch === 0) return (rnd() * 2 - 1) * (0.06 + 0.95 * (bump(ph, 0.04, 0.07) + 0.5 * bump(ph, 0.9, 0.04)));
      if (ch === 1) return (rnd() * 2 - 1) * (0.06 + 0.85 * (bump(ph, 0.66, 0.07) + 0.6 * bump(ph, 0.0, 0.035)));
      if (ch === 2) return -0.75 + 0.42 * bump(ph, 0.15, 0.07) + 1.45 * bump(ph, 0.72, 0.1);
      return 0.78 * Math.cos(TAU * (ph - 0.03));
    }
    // digital bus: I²C bursts (clock + data), UART bytes, a clean 3V3 rail
    const frame = t % 1.4, inTx = frame < 0.9, hi = 0.62, lo = -0.62;
    if (ch === 0) return inTx ? (Math.floor(frame * 26) % 2 ? hi : lo) : hi;
    if (ch === 1) return inTx ? (hash(Math.floor(t * 13)) > 0.5 ? hi : lo) : hi;
    if (ch === 2) {
      const f2 = (t + 0.5) % 1.4;
      if (f2 > 0.62) return hi;
      const k = Math.floor(f2 / 0.031) % 10;
      if (k === 0) return lo;                      // start bit
      if (k === 9) return hi;                      // stop bit
      return hash(Math.floor((t + 0.5) / 0.031) + 7) > 0.5 ? hi : lo;
    }
    return 0.7 + 0.02 * Math.sin(TAU * 50 * t) + (rnd() - 0.5) * 0.015;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    canvas.width = W * dpr; canvas.height = H * dpr;
    plotW = Math.max(10, W - LABEL_W);
    bufs = [0, 1, 2, 3].map(() => new Float32Array(plotW).fill(NaN));
    cols = new Uint8Array(plotW).fill(mode);
    head = 0;
    if (reduced) prefill();
    draw();
  }
  function prefill() {
    for (let x = 0; x < plotW; x++) { simT += 1 / PX_PER_S; cols[x] = mode; for (let c = 0; c < 4; c++) bufs[c][x] = sample(mode, c, simT); }
  }

  function advance(dt) {
    acc += dt * PX_PER_S;
    let n = Math.floor(acc); acc -= n;
    n = Math.min(n, plotW);
    for (let i = 0; i < n; i++) {
      simT += 1 / PX_PER_S;
      cols[head] = mode;
      for (let c = 0; c < 4; c++) {
        bufs[c][head] = sample(mode, c, simT);
        for (let g = 1; g <= GAP; g++) bufs[c][(head + g) % plotW] = NaN;
      }
      head = (head + 1) % plotW;
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const rowH = H / 4, amp = rowH * 0.42;
    ctx.font = '500 10.5px "IBM Plex Mono", monospace';
    ctx.textBaseline = 'middle';
    for (let c = 0; c < 4; c++) {
      const y0 = rowH * (c + 0.5);
      // baseline + label
      ctx.strokeStyle = 'rgba(17,17,17,0.08)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(LABEL_W, Math.round(y0) + 0.5); ctx.lineTo(W, Math.round(y0) + 0.5); ctx.stroke();
      ctx.fillStyle = c === 0 ? COLORS[mode] : '#6b6b67';
      ctx.fillText(MODES[mode].ch[c].toUpperCase(), 0, y0);
      // trace, coloured by the mode each column was recorded in (old samples keep their colour)
      const b = bufs[c];
      ctx.lineWidth = c < 2 ? 1.3 : 1.1; ctx.lineJoin = 'round';
      let pen = false, cur = -1, px = 0, py = 0;
      for (let x = 0; x < plotW; x++) {
        const v = b[x];
        if (Number.isNaN(v)) { if (pen) ctx.stroke(); pen = false; continue; }
        const y = y0 - Math.max(-1.2, Math.min(1.2, v)) * amp;
        if (pen && cols[x] !== cur) { ctx.stroke(); pen = false; ctx.beginPath(); ctx.moveTo(LABEL_W + px, py); cur = cols[x]; ctx.strokeStyle = CH_COL[cur][c]; ctx.lineTo(LABEL_W + x, y); pen = true; }
        else if (pen) ctx.lineTo(LABEL_W + x, y);
        else { cur = cols[x]; ctx.strokeStyle = CH_COL[cur][c]; ctx.beginPath(); ctx.moveTo(LABEL_W + x, y); pen = true; }
        px = x; py = y;
      }
      if (pen) ctx.stroke();
      // write head
      if (!reduced) {
        const hx = (head - 1 + plotW) % plotW, hv = b[hx];
        if (!Number.isNaN(hv)) {
          const y = y0 - Math.max(-1.2, Math.min(1.2, hv)) * amp;
          ctx.fillStyle = COLORS[mode]; ctx.beginPath(); ctx.arc(LABEL_W + hx, y, 2.6, 0, TAU); ctx.fill();
        }
      }
    }
    if (!reduced) {
      const hx = LABEL_W + (head - 1 + plotW) % plotW;
      ctx.globalAlpha = 0.35; ctx.fillStyle = COLORS[mode]; ctx.fillRect(Math.round(hx) + 0.5, 0, 1, H); ctx.globalAlpha = 1;
    }
  }

  resize();
  window.addEventListener('resize', resize);
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, { rootMargin: '100px' }).observe(canvas);
  if (!reduced) {
    const loop = now => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (visible && !document.hidden) { advance(dt); draw(); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  return {
    setMode(m) {
      if (m === mode) return;
      mode = m;
      if (nameEl) nameEl.textContent = MODES[m].name;
      if (unitEl) unitEl.textContent = MODES[m].unit;
      if (reduced) { prefill(); draw(); }
    },
  };
}
