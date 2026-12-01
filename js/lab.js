// Motion lab — three clean, physically lit 3D studies that follow the cursor:
//   a) a satin-black brain (cortex folds generated once on the CPU) with 10–20 EEG electrodes
//      that send out activity ripples
//   b) a rigged human figure running on real motion-capture clips, with red markers and trails
//   c) a microcontroller on copper traces, with current pulses running into and out of its pins
// The pinned section's scroll progress crossfades between them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------- 3D simplex noise (Gustavson)
const G3 = [[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]];
const perm = new Uint8Array(512);
(() => { const p = new Uint8Array(256); for (let i = 0; i < 256; i++) p[i] = i;
  let s = 1337; for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; })();
function snoise(x, y, z) {
  const F3 = 1 / 3, G = 1 / 6;
  const s = (x + y + z) * F3, i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s);
  const t = (i + j + k) * G, x0 = x - (i - t), y0 = y - (j - t), z0 = z - (k - t);
  let i1, j1, k1, i2, j2, k2;
  if (x0 >= y0) { if (y0 >= z0) { i1=1;j1=0;k1=0;i2=1;j2=1;k2=0; } else if (x0 >= z0) { i1=1;j1=0;k1=0;i2=1;j2=0;k2=1; } else { i1=0;j1=0;k1=1;i2=1;j2=0;k2=1; } }
  else { if (y0 < z0) { i1=0;j1=0;k1=1;i2=0;j2=1;k2=1; } else if (x0 < z0) { i1=0;j1=1;k1=0;i2=0;j2=1;k2=1; } else { i1=0;j1=1;k1=0;i2=1;j2=1;k2=0; } }
  const x1 = x0 - i1 + G, y1 = y0 - j1 + G, z1 = z0 - k1 + G, x2 = x0 - i2 + 2 * G, y2 = y0 - j2 + 2 * G, z2 = z0 - k2 + 2 * G;
  const x3 = x0 - 1 + 3 * G, y3 = y0 - 1 + 3 * G, z3 = z0 - 1 + 3 * G;
  const ii = i & 255, jj = j & 255, kk = k & 255;
  const c = (gx, gy, gz, X, Y, Z) => { let tt = 0.6 - X * X - Y * Y - Z * Z; if (tt < 0) return 0; tt *= tt; return tt * tt * (gx * X + gy * Y + gz * Z); };
  const g0 = G3[perm[ii + perm[jj + perm[kk]]] % 12], g1 = G3[perm[ii + i1 + perm[jj + j1 + perm[kk + k1]]] % 12];
  const g2 = G3[perm[ii + i2 + perm[jj + j2 + perm[kk + k2]]] % 12], g3 = G3[perm[ii + 1 + perm[jj + 1 + perm[kk + 1]]] % 12];
  return 32 * (c(g0[0], g0[1], g0[2], x0, y0, z0) + c(g1[0], g1[1], g1[2], x1, y1, z1) + c(g2[0], g2[1], g2[2], x2, y2, z2) + c(g3[0], g3[1], g3[2], x3, y3, z3));
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- brain geometry (built once)
function cortexGeometry(detail) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const side = v.x >= 0 ? 1 : -1;
    let qx = v.x * 0.8, qy = v.y * 0.74, qz = v.z * 1.05;
    if (qy < -0.22) qy = -0.22 + (qy + 0.22) * 0.5;
    const fiss = Math.exp(-Math.pow(v.x * 7, 2)) * smooth(-0.4, 0.45, v.y);
    qx += side * 0.045;
    const k = 1 - fiss * 0.17;
    const wx = v.x + 0.3 * snoise(v.x * 1.5 + 4, v.y * 1.5, v.z * 1.5), wy = v.y + 0.3 * snoise(v.x * 1.5, v.y * 1.5 + 9, v.z * 1.5), wz = v.z + 0.3 * snoise(v.x * 1.5, v.y * 1.5, v.z * 1.5 + 13);
    let folds = 0, a = 0.66, f = 2.6;
    for (let o = 0; o < 2; o++) { folds += a * smooth(0, 0.4, Math.abs(snoise(wx * f + side * 3.1, wy * f, wz * f))); f *= 2.1; a *= 0.26; }
    const lateral = Math.exp(-Math.pow((v.y + 0.05) * 7, 2)) * smooth(0.2, 0.7, Math.abs(v.x)) * smooth(-0.3, 0.4, v.z);
    const r = k * (1 + folds * 0.085 * (1 - Math.min(1, fiss * 1.4)) - lateral * 0.05);
    p.setXYZ(i, qx * r, qy * r, qz * r);
  }
  g.computeVertexNormals();
  return g;
}
function cerebellumGeometry(detail) {
  let g = new THREE.IcosahedronGeometry(0.44, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const folia = smooth(0, 0.5, Math.abs(Math.sin(v.y * 26 + snoise(v.x * 3, v.y * 3, v.z * 3) * 1.6)));
    const r = 0.44 * (1 + folia * 0.035);
    p.setXYZ(i, v.x * r, v.y * r * 0.62, v.z * r * 0.78);
  }
  g.computeVertexNormals();
  return g;
}
function shadowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const ACCENT = 0xd7372a;   // biosignal red: body, blood, muscle
const BLUE = 0x2f4bff;     // electric blue: neural signal
const YELLOW = 0xffd21f;   // lightning yellow: current in copper
const AMBER = 0xf0a000;
const MARK = ['Head', 'Neck', 'Spine2', 'Hips', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand',
  'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'LeftShoulder', 'RightShoulder'];
const TRAIL = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'];
// approximate 10–20 EEG sites (x lateral, y up, z front)
const SITES = [[0, .75, .66], [0, 1, 0], [0, .75, -.66], [-.45, .7, .55], [.45, .7, .55], [-.62, .78, 0], [.62, .78, 0], [-.45, .7, -.55], [.45, .7, -.55],
  [-.72, .25, .64], [.72, .25, .64], [-.97, .2, 0], [.97, .2, 0], [-.72, .25, -.64], [.72, .25, -.64], [-.26, .32, .92], [.26, .32, .92], [-.26, .32, -.92], [.26, .32, -.92]];
const clamp01 = x => Math.min(1, Math.max(0, x));
// chapter switches happen inside these scroll windows (fractions of the pinned section)
export const SCAN_A = [0.25, 0.42], SCAN_B = [0.58, 0.75];

function electrodeSites(geo) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, v = new THREE.Vector3(), d = new THREE.Vector3();
  return SITES.map(site => {
    d.set(site[0], site[1], site[2]).normalize();
    let best = -2, bi = 0;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const dot = (v.x * d.x + v.y * d.y + v.z * d.z) / (v.length() || 1);
      if (dot > best) { best = dot; bi = i; }
    }
    const p = new THREE.Vector3().fromBufferAttribute(pos, bi);
    const n = new THREE.Vector3().fromBufferAttribute(nor, bi).add(p.clone().normalize()).normalize();
    return { p, n };
  });
}

function glowTexture(r, g, b) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',0.6)'); gr.addColorStop(0.35, 'rgba(' + r + ',' + g + ',' + b + ',0.2)'); gr.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function sheetTexture() {               // scanner sheet: clear centre, bright rim
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0.05)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.12)'); gr.addColorStop(0.97, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function markingTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(236,235,230,0.45)'; g.lineWidth = 3; g.beginPath(); g.arc(66, 66, 20, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(236,235,230,0.82)'; g.font = '800 96px Archivo, "Arial Narrow", sans-serif'; g.fillText('ESP8266', 58, 296);
  g.fillStyle = 'rgba(236,235,230,0.5)'; g.font = '500 27px "IBM Plex Mono", monospace';
  g.fillText('SIGNAL · MOTION · MCU', 62, 350); g.fillText('IIT BBSR', 62, 392);
  g.fillStyle = '#ffd21f'; g.fillRect(62, 422, 64, 6); g.fillStyle = '#d7372a'; g.fillRect(132, 422, 24, 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// ---------------------------------------------------------------- the circuit study
function buildChip(capMat) {
  const group = new THREE.Group(), mats = [];
  const track = m => { mats.push(m); return m; };
  const S = 1.5, H = 0.2, Y0 = 0.07;

  const pkgGeo = new RoundedBoxGeometry(S, H, S, 4, 0.05);
  const pkg = new THREE.Mesh(pkgGeo, track(new THREE.MeshPhysicalMaterial({ color: 0x161616, roughness: 0.55, metalness: 0.05, clearcoat: 0.35, clearcoatRoughness: 0.5 })));
  pkg.position.y = Y0 + H / 2; group.add(pkg);
  const cap = new THREE.Mesh(pkgGeo, capMat); cap.position.copy(pkg.position); cap.visible = false; group.add(cap);
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(S * 0.9, S * 0.9), track(new THREE.MeshBasicMaterial({ map: markingTexture(), transparent: true, depthWrite: false, toneMapped: false })));
  mark.rotation.x = -Math.PI / 2; mark.position.y = Y0 + H + 0.003; group.add(mark);
  const ledMat = track(new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, toneMapped: false }));
  const led = new THREE.Mesh(new THREE.CircleGeometry(0.04, 24), ledMat);
  led.rotation.x = -Math.PI / 2; led.position.set(S * 0.34, Y0 + H + 0.004, -S * 0.34); group.add(led);

  // gull-wing pins (instanced), 10 per side
  const leg = mergeGeometries([
    new THREE.BoxGeometry(0.13, 0.03, 0.055).translate(0.065, 0.14, 0),
    new THREE.BoxGeometry(0.03, 0.12, 0.055).translate(0.13, 0.08, 0),
    new THREE.BoxGeometry(0.12, 0.025, 0.055).translate(0.185, 0.0125, 0),
  ]);
  const N_SIDE = 10, PITCH = 0.12;
  const pins = new THREE.InstancedMesh(leg, track(new THREE.MeshStandardMaterial({ color: 0xd2d2ce, metalness: 1, roughness: 0.3 })), N_SIDE * 4);
  const m4 = new THREE.Matrix4(), rot = new THREE.Matrix4(), tr = new THREE.Matrix4();
  const traces = [], vias = [];
  let idx = 0;
  for (let side = 0; side < 4; side++) {
    const ang = side * Math.PI / 2, ca = Math.cos(ang), sa = Math.sin(ang);
    rot.makeRotationY(ang);
    for (let k = 0; k < N_SIDE; k++) {
      const off = (k - (N_SIDE - 1) / 2) * PITCH;
      tr.makeTranslation(S / 2, 0, off); m4.multiplyMatrices(rot, tr); pins.setMatrixAt(idx++, m4);
      // copper trace in the side's frame (u outward, w lateral): out, 45° fan, then out again
      const sg = Math.sign(off) || 1, u0 = S / 2 + 0.245;
      const run = 0.1 + Math.abs(off) * 0.22 + (k % 3) * 0.05, fan = Math.abs(off) * 1.1 + 0.04;
      const short = (k + side) % 3 === 0;
      const tail = short ? 0.22 + (k % 2) * 0.12 : 2.3 + ((k * 7 + side * 3) % 5) * 0.4;
      const local = [[u0, off], [u0 + run, off], [u0 + run + fan, off + sg * fan], [u0 + run + fan + tail, off + sg * fan]];
      const pts = local.map(([u, w]) => new THREE.Vector2(u * ca + w * sa, -u * sa + w * ca));
      traces.push(pts);
      if (short) vias.push(pts[pts.length - 1]);
    }
  }
  pins.instanceMatrix.needsUpdate = true; group.add(pins);

  // trace ribbons, fading out with distance (vertex alpha)
  const fadeAt = (x, z) => 1 - smooth(2.2, 3.9, Math.hypot(x, z));
  const P = [], C = [], I = [], HW = 0.014;
  const seg = (a, b) => {
    const dx = b.x - a.x, dz = b.y - a.y, L = Math.hypot(dx, dz) || 1;
    const nx = -dz / L * HW, nz = dx / L * HW, ex = dx / L * HW, ez = dz / L * HW, base = P.length / 3;
    [[a.x - ex + nx, a.y - ez + nz], [a.x - ex - nx, a.y - ez - nz], [b.x + ex + nx, b.y + ez + nz], [b.x + ex - nx, b.y + ez - nz]]
      .forEach(([x, z]) => { P.push(x, 0.003, z); C.push(0.08, 0.08, 0.08, fadeAt(x, z) * 0.85); });
    I.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  };
  traces.forEach(pts => { for (let i = 0; i < pts.length - 1; i++) seg(pts[i], pts[i + 1]); });
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  tg.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  tg.setIndex(I);
  group.add(new THREE.Mesh(tg, track(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }))));
  const viaMesh = new THREE.InstancedMesh(new THREE.RingGeometry(0.026, 0.05, 24).rotateX(-Math.PI / 2),
    track(new THREE.MeshBasicMaterial({ color: 0x141414, transparent: true, depthWrite: false, toneMapped: false })), vias.length);
  vias.forEach((v, i) => { m4.makeTranslation(v.x, 0.004, v.y); viaMesh.setMatrixAt(i, m4); });
  group.add(viaMesh);

  // current pulses: yellow lightning heads with tapering amber trails and a soft glow
  const paths = traces.map(pts => { const sl = []; let L = 0; for (let i = 0; i < pts.length - 1; i++) { const l = pts[i].distanceTo(pts[i + 1]); sl.push(l); L += l; } return { pts, sl, L }; });
  const pulses = [];
  paths.forEach((p, i) => {
    const n = p.L > 2.5 ? 3 : p.L > 1.5 ? 2 : 1;
    for (let j = 0; j < n; j++) pulses.push({ p, speed: 0.75 + ((i * 13 + j * 7) % 10) * 0.06, phase: ((i * 0.37) + j / n) % 1, inbound: (i + j) % 4 !== 0 });
  });
  const TR = 10;
  // hot head fading into an amber trail (per-instance colour)
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.024, 14).rotateX(-Math.PI / 2),
    track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, toneMapped: false })), pulses.length * TR);
  const cHead = new THREE.Color(0xfff6b8), cTail = new THREE.Color(AMBER), cTmp = new THREE.Color();
  for (let i = 0; i < pulses.length * TR; i++) { cTmp.copy(cHead).lerp(cTail, (i % TR) / (TR - 1)); dots.setColorAt(i, cTmp); }
  dots.instanceColor.needsUpdate = true;
  const glows = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2),
    track(new THREE.MeshBasicMaterial({ map: glowTexture(255, 196, 0), transparent: true, depthWrite: false, toneMapped: false })), pulses.length);
  dots.frustumCulled = glows.frustumCulled = false; dots.renderOrder = 6; glows.renderOrder = 5;
  // lightning: crackling bolts rebuilt every frame as two ribbon layers (amber halo + bright yellow core)
  const SEG = 7, QB = SEG + 1, MAXQ = pulses.length * QB;
  const mkBolt = (color, opacity) => {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(MAXQ * 12), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    for (let q = 0; q < MAXQ; q++) { const b = q * 4; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    g.setIndex(idx); g.setDrawRange(0, 0);
    const m = new THREE.Mesh(g, track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false })));
    m.frustumCulled = false;
    return { g, pos, m };
  };
  const halo = mkBolt(AMBER, 0.6), core = mkBolt(YELLOW, 1);
  halo.m.renderOrder = 7; core.m.renderOrder = 8;
  const quad = (L, q, ax, az, bx, bz, w) => {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len * w, nz = dx / len * w, ex = dx / len * w * 0.5, ez = dz / len * w * 0.5, P = L.pos, o = q * 12;
    P[o] = ax - ex + nx; P[o + 1] = 0.009; P[o + 2] = az - ez + nz;
    P[o + 3] = ax - ex - nx; P[o + 4] = 0.009; P[o + 5] = az - ez - nz;
    P[o + 6] = bx + ex + nx; P[o + 7] = 0.009; P[o + 8] = bz + ez + nz;
    P[o + 9] = bx + ex - nx; P[o + 10] = 0.009; P[o + 11] = bz + ez - nz;
  };
  const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  // energised core under the marking: brightens whenever current arrives at the pins
  const coreGlowMat = track(new THREE.MeshBasicMaterial({ map: glowTexture(255, 196, 0), transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false }));
  const coreGlow = new THREE.Mesh(new THREE.PlaneGeometry(S * 0.95, S * 0.95), coreGlowMat);
  coreGlow.rotation.x = -Math.PI / 2; coreGlow.position.y = Y0 + H + 0.002;
  group.add(glows, dots, halo.m, core.m, coreGlow);

  const v2 = new THREE.Vector2(), mm = new THREE.Matrix4(), sc = new THREE.Vector3(), q = new THREE.Quaternion(), p3 = new THREE.Vector3();
  const at = (p, s) => {
    for (let i = 0; i < p.sl.length; i++) {
      if (s <= p.sl[i] || i === p.sl.length - 1) { const a = p.pts[i], b = p.pts[i + 1], t = Math.min(1, s / (p.sl[i] || 1)); return v2.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); }
      s -= p.sl[i];
    }
    return v2;
  };
  let ledLevel = 0;
  function update(time, dt) {
    let di = 0, arrivals = 0, nq = 0;
    const seed = Math.floor(time * 20);                    // bolts re-crackle 20 times a second
    pulses.forEach((u, pi) => {
      const cyc = u.p.L + 1.4, prog = (time * u.speed * 0.8 + u.phase * cyc) % cyc, live = prog <= u.p.L;
      const head = u.inbound ? u.p.L - prog : prog, dir = u.inbound ? 1 : -1;   // s runs from the pin outwards
      for (let k = 0; k < TR; k++) {
        const s = head + dir * k * 0.045;
        let scale = 0.0001;
        if (live && s >= 0 && s <= u.p.L) { at(u.p, s); scale = Math.max(0.0001, (1 - k / TR) * fadeAt(v2.x, v2.y)); p3.set(v2.x, 0.007, v2.y); }
        else p3.set(0, -40, 0);
        sc.setScalar(scale); mm.compose(p3, q, sc); dots.setMatrixAt(di++, mm);
        if (k === 0) { mm.compose(p3, q, sc); glows.setMatrixAt(pi, mm); }
      }
      if (u.inbound && live && head < 0.1) arrivals++;
      // lightning bolt from the head back along the trace, jittered sideways, with an occasional fork
      if (!live || head < 0 || head > u.p.L) return;
      at(u.p, head); const hx = v2.x, hz = v2.y, fade = fadeAt(hx, hz);
      if (fade < 0.05) return;
      at(u.p, Math.max(0, Math.min(u.p.L, head + dir * 0.4))); const dx = v2.x - hx, dz = v2.y - hz, len = Math.hypot(dx, dz);
      if (len < 0.05) return;
      const nx = -dz / len, nz = dx / len;
      let px = hx, pz = hz;
      for (let k = 1; k <= SEG; k++) {
        const f = k / SEG, j = k === SEG ? 0 : (hash(pi * 97 + seed * 13 + k) * 2 - 1) * 0.05 * Math.sin(f * Math.PI);
        const x = hx + dx * f + nx * j, z = hz + dz * f + nz * j;
        quad(halo, nq, px, pz, x, z, 0.017 * fade); quad(core, nq, px, pz, x, z, 0.006 * fade); nq++;
        if (k === 3 && hash(pi * 7 + seed) > 0.55) {
          const side = hash(pi * 3 + seed) > 0.5 ? 1 : -1, fx = x + nx * side * 0.07 + dx * 0.12, fz = z + nz * side * 0.07 + dz * 0.12;
          quad(halo, nq, x, z, fx, fz, 0.012 * fade); quad(core, nq, x, z, fx, fz, 0.004 * fade); nq++;
        }
        px = x; pz = z;
      }
    });
    dots.instanceMatrix.needsUpdate = true; glows.instanceMatrix.needsUpdate = true;
    halo.g.setDrawRange(0, nq * 6); core.g.setDrawRange(0, nq * 6);
    halo.g.attributes.position.needsUpdate = true; core.g.attributes.position.needsUpdate = true;
    ledLevel = arrivals ? 1 : Math.max(0.25, ledLevel - dt * 3);
    ledMat.opacity = ledLevel;
    coreGlowMat.opacity = 0.12 + 0.45 * (ledLevel - 0.25);
  }
  return { group, mats, cap, update };
}

export function initLab(container, opts = {}) {
  const isMobile = window.matchMedia('(max-width: 820px)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  camera.position.set(0, 0.1, 7.5);
  const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(3, 4, 5); scene.add(key);
  const rimL = new THREE.DirectionalLight(0xffffff, 1.4); rimL.position.set(-5, 2, -4); scene.add(rimL);
  const stage = new THREE.Group(); scene.add(stage);

  // scan planes (world space). Outgoing study keeps what is below the sheet, incoming keeps what is above.
  const pA_out = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), pA_in = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pB_out = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), pB_in = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const brainPlanes = [pA_out], bodyPlanes = [pA_in, pB_out], chipPlanes = [pB_in];
  const clip = (m, planes) => { m.clippingPlanes = planes; return m; };
  const capMat = (color, planes) => clip(new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, toneMapped: false }), planes);

  const satin = planes => clip(new THREE.MeshPhysicalMaterial({ color: 0x1d1d1d, roughness: 0.5, metalness: 0.05, clearcoat: 0.5, clearcoatRoughness: 0.38, envMapIntensity: 1.0 }), planes);
  const shadowTex = shadowTexture();
  const mkShadow = (w, d = 0.45) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * d), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = -1; return m; };

  // ---- a) brain + EEG electrodes (cross-section shows electric blue)
  const brain = new THREE.Group();
  const bMat = satin(brainPlanes), bCap = capMat(BLUE, brainPlanes);
  const cortex = new THREE.Mesh(cortexGeometry(isMobile ? 48 : 72), bMat);
  const cb = new THREE.Mesh(cerebellumGeometry(isMobile ? 30 : 44), bMat);
  cb.position.set(0, -0.42, -0.66); cb.rotation.x = 0.35;
  const cortexCap = new THREE.Mesh(cortex.geometry, bCap), cbCap = new THREE.Mesh(cb.geometry, bCap);
  cbCap.position.copy(cb.position); cbCap.rotation.copy(cb.rotation);
  const brainCaps = [cortexCap, cbCap];
  const brainModel = new THREE.Group(); brainModel.add(cortex, cb, cortexCap, cbCap); brainModel.scale.setScalar(1.34);
  const brainShadow = mkShadow(3.2); brainShadow.position.y = -1.22;
  brain.add(brainModel, brainShadow);
  stage.add(brain);
  const eMat = clip(new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false }), brainPlanes);
  const eGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.018, 20), ringGeo = new THREE.RingGeometry(0.84, 1, 48).rotateX(-Math.PI / 2);
  const up = new THREE.Vector3(0, 1, 0);
  const electrodes = electrodeSites(cortex.geometry).map((s, i) => {
    const q = new THREE.Quaternion().setFromUnitVectors(up, s.n);
    const disc = new THREE.Mesh(eGeo, eMat); disc.position.copy(s.p).addScaledVector(s.n, 0.014); disc.quaternion.copy(q);
    const ring = new THREE.Mesh(ringGeo, clip(new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false }), brainPlanes));
    ring.position.copy(s.p).addScaledVector(s.n, 0.03); ring.quaternion.copy(q); ring.renderOrder = 8;
    brainModel.add(disc, ring);
    return { s, ring, phase: (i * 0.618) % 1, rate: 0.45 + (i % 4) * 0.08, facing: 0 };
  });

  // ---- b) motion study (cross-section shows red)
  const body = new THREE.Group(); body.visible = false; stage.add(body);
  const bodyShadow = mkShadow(2.1); bodyShadow.position.y = -1.5; body.add(bodyShadow);
  const fMat = satin(bodyPlanes), fCap = capMat(ACCENT, bodyPlanes);
  let mixer = null, bones = [], markers = null, trails = [], model = null, knee = null;
  const bodyCaps = [];
  new GLTFLoader().load('https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/models/gltf/Xbot.glb', gltf => {
    model = gltf.scene;
    const skinned = [];
    model.traverse(n => { if (n.isMesh) { n.material = fMat; n.frustumCulled = false; if (n.isSkinnedMesh) skinned.push(n); } });
    skinned.forEach(n => { const c = n.clone(); c.material = fCap; c.visible = false; n.parent.add(c); bodyCaps.push(c); });
    model.scale.setScalar(1.55); model.position.y = -1.5;
    body.add(model);
    mixer = new THREE.AnimationMixer(model);
    const clip0 = gltf.animations.find(c => c.name === 'run') || gltf.animations[0];
    mixer.clipAction(clip0).play();
    const find = n => model.getObjectByName('mixamorig' + n) || model.getObjectByName('mixamorig:' + n);
    bones = MARK.map(find).filter(Boolean);
    knee = { hip: find('RightUpLeg'), knee: find('RightLeg'), foot: find('RightFoot'), head: find('Head'), ankle: find('LeftFoot') };
    markers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 14, 14), clip(new THREE.MeshBasicMaterial({ color: ACCENT, depthTest: false, toneMapped: false }), bodyPlanes), bones.length);
    markers.renderOrder = 10; markers.frustumCulled = false; body.add(markers);
    trails = TRAIL.map(find).filter(Boolean).map(b => {
      const N = 46, pos = new Float32Array(N * 3), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const line = new THREE.Line(g, clip(new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.5, depthTest: false, toneMapped: false }), bodyPlanes));
      line.renderOrder = 9; line.frustumCulled = false; body.add(line);
      return { b, N, pos, g, line, hist: [] };
    });
  });

  // ---- c) circuit study (cross-section shows lightning yellow)
  const chip = new THREE.Group(); chip.visible = false; stage.add(chip);
  const chipModel = new THREE.Group(); chip.add(chipModel);
  const circuit = buildChip(capMat(YELLOW, chipPlanes));
  circuit.mats.forEach(m => clip(m, chipPlanes));
  const chipShadow = mkShadow(2.4, 1); chipShadow.position.y = 0.001;
  chipModel.add(chipShadow, circuit.group);
  chip.position.y = 0.05;
  const CHIP_PTS = [new THREE.Vector3(0, 0.27, 0), new THREE.Vector3(0.51, 0.274, -0.51), new THREE.Vector3(0.98, 0.02, 0.3)];

  // ---- scanner: a translucent sheet with a bright rim that sweeps down through the studies
  const scan = new THREE.Group(); scan.visible = false; scene.add(scan);
  const sheetMat = new THREE.MeshBasicMaterial({ map: sheetTexture(), color: ACCENT, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const rimMat = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, toneMapped: false });
  scan.add(new THREE.Mesh(new THREE.CircleGeometry(1, 128).rotateX(-Math.PI / 2), sheetMat),
    new THREE.Mesh(new THREE.TorusGeometry(1, 0.006, 8, 220).rotateX(Math.PI / 2), rimMat));
  const SCAN_RANGE_A = [1.75, -1.5], SCAN_RANGE_B = [2.4, -2.3];

  // ---- cursor, progress, HUD
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener('pointermove', e => { mouse.tx = e.clientX / window.innerWidth * 2 - 1; mouse.ty = -(e.clientY / window.innerHeight * 2 - 1); }, { passive: true });
  let progress = 0, sp = 0, visible = false, time = 0, baseZ = 7.5, W = 1, H = 1;
  const hud = Array.from({ length: 9 }, () => ({ x: 0, y: 0, o: 0 }));
  const proj = new THREE.Vector3();
  const place = (i, v, mw, o) => {
    proj.copy(v).applyMatrix4(mw).project(camera);
    hud[i].x = (proj.x * 0.5 + 0.5) * W; hud[i].y = (-proj.y * 0.5 + 0.5) * H; hud[i].o = proj.z < 1 ? o : 0;
  };

  function resize() {
    W = container.clientWidth; H = container.clientHeight;
    renderer.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix();
    const wide = W >= 900;
    baseZ = wide ? 7.5 : 9.6;
    stage.position.set(0, wide ? 0.2 : 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, { rootMargin: '150px' }).observe(container);

  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tmp3 = new THREE.Vector3(), wn = new THREE.Vector3(), tc = new THREE.Vector3();
  const m4 = new THREE.Matrix4(), inv = new THREE.Matrix4(), IDENT = new THREE.Matrix4(), clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const raw = Math.min(clock.getDelta(), 0.5), dt = Math.min(raw, 0.05);
    if (!visible || document.hidden) return;
    time += dt * (reduced ? 0.3 : 1);
    mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 3); mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 3);
    key.position.set(3 + mouse.x * 4, 4 + mouse.y * 3, 5);

    // everything below is a pure function of the (smoothed) scroll position: no timed jumps
    sp += (progress - sp) * Math.min(1, raw * 7);
    const tA = smooth(SCAN_A[0], SCAN_A[1], sp), tB = smooth(SCAN_B[0], SCAN_B[1], sp);
    const lp0 = clamp01(sp / 0.335), lp1 = clamp01((sp - 0.335) / 0.33), lp2 = clamp01((sp - 0.665) / 0.335);
    const pres0 = 1 - tA, pres1 = tA * (1 - tB), pres2 = tB;
    const zf = pres0 * Math.sin(Math.PI * lp0) + pres1 * Math.sin(Math.PI * lp1) + pres2 * Math.sin(Math.PI * lp2);
    camera.position.z = baseZ * (1 - 0.06 * zf + 0.07 * Math.sin(Math.PI * tA) + 0.07 * Math.sin(Math.PI * tB));

    // scan planes + sheet
    const yA = SCAN_RANGE_A[0] + (SCAN_RANGE_A[1] - SCAN_RANGE_A[0]) * tA;
    const yB = SCAN_RANGE_B[0] + (SCAN_RANGE_B[1] - SCAN_RANGE_B[0]) * tB;
    pA_out.constant = yA; pA_in.constant = -yA; pB_out.constant = yB; pB_in.constant = -yB;
    const sA = Math.sin(Math.PI * tA), sB = Math.sin(Math.PI * tB), inA = tA > 0 && tA < 1, inB = tB > 0 && tB < 1;
    scan.visible = inA || inB;
    if (scan.visible) {
      const useA = sA >= sB, s = useA ? sA : sB;
      scan.position.set(0, useA ? yA : yB, 0);
      scan.scale.setScalar(useA ? 1.9 : 2.6);
      const col = useA ? ACCENT : AMBER;
      sheetMat.color.setHex(col); rimMat.color.setHex(col);
      sheetMat.opacity = Math.min(1, s * 1.4); rimMat.opacity = Math.min(1, s * 1.6);
    }
    brainCaps.forEach(c => { c.visible = inA; });
    bodyCaps.forEach(c => { c.visible = inA || inB; });
    circuit.cap.visible = inB;

    // a) brain: turns across its chapter, keeps turning as the scan takes it away
    brain.visible = tA < 1;
    if (brain.visible) {
      brainShadow.material.opacity = 1 - smooth(0.4, 0.9, tA);
      brain.scale.setScalar(1 - 0.06 * tA);
      brainModel.rotation.set(0.18 - mouse.y * 0.2, -1.1 + lp0 * 2.6 + tA * 0.6 + time * 0.04 + mouse.x * 0.45, 0);
      brain.updateMatrixWorld(true);
      const mw = brainModel.matrixWorld;
      electrodes.forEach(el => {
        tmp.copy(el.s.p).applyMatrix4(mw); wn.copy(el.s.n).transformDirection(mw);
        el.facing = smooth(0.05, 0.4, wn.dot(tc.copy(camera.position).sub(tmp).normalize()));
        const ph = (time * el.rate + el.phase) % 1;
        el.ring.scale.setScalar(0.02 + ph * 0.2);
        el.ring.material.opacity = Math.pow(1 - ph, 1.6) * 0.75 * el.facing;
      });
      const hw = 1 - smooth(0, 0.35, tA);
      [15, 5, 17].forEach((ei, i) => place(i, electrodes[ei].s.p, mw, hw * smooth(0.3, 0.7, electrodes[ei].facing)));
    } else { hud[0].o = hud[1].o = hud[2].o = 0; }

    // b) runner: revealed top-down by the first scan, removed by the second; the view orbits with scroll
    body.visible = tA > 0 && tB < 1 && !!model;
    bodyShadow.material.opacity = smooth(0.4, 0.9, tA) * (1 - smooth(0.4, 0.9, tB));
    if (body.visible) {
      body.scale.setScalar((1 + 0.06 * (1 - tA)) * (1 - 0.06 * tB));
      body.rotation.set(0, -1.35 + lp1 * 2.3 + tB * 0.5 + mouse.x * 0.4, 0);
      mixer.update(dt * (reduced ? 0.4 : 0.95));
      body.updateMatrixWorld(true);
      inv.copy(body.matrixWorld).invert();
      bones.forEach((b, i) => { b.getWorldPosition(tmp); tmp.applyMatrix4(inv); m4.makeTranslation(tmp.x, tmp.y, tmp.z); markers.setMatrixAt(i, m4); });
      markers.instanceMatrix.needsUpdate = true;
      trails.forEach(t => {
        t.b.getWorldPosition(tmp); tmp.applyMatrix4(inv); t.hist.unshift(tmp.clone()); if (t.hist.length > t.N) t.hist.pop();
        for (let i = 0; i < t.N; i++) { const v = t.hist[Math.min(i, t.hist.length - 1)]; t.pos.set([v.x, v.y, v.z], i * 3); }
        t.g.attributes.position.needsUpdate = true;
      });
      knee.hip.getWorldPosition(tmp); knee.knee.getWorldPosition(tmp2); knee.foot.getWorldPosition(tmp3);
      tmp.sub(tmp2).normalize(); tmp3.sub(tmp2).normalize();
      hud.knee = Math.round(180 - THREE.MathUtils.radToDeg(Math.acos(Math.min(1, Math.max(-1, tmp.dot(tmp3))))));
      const hw = smooth(0.65, 1, tA) * (1 - smooth(0, 0.35, tB));
      [knee.head, knee.knee, knee.ankle].forEach((b, i) => { b.getWorldPosition(tmp); place(3 + i, tmp, IDENT, hw); });
    } else { hud[3].o = hud[4].o = hud[5].o = 0; }

    // c) circuit: revealed by the second scan, tilts from plan view into perspective
    chip.visible = tB > 0;
    chipShadow.material.opacity = smooth(0.4, 0.9, tB);
    if (chip.visible) {
      circuit.update(time, dt);
      chip.scale.setScalar(0.95 * (1 + 0.06 * (1 - tB)));
      chipModel.rotation.set(1.22 - lp2 * 0.5 - mouse.y * 0.12, -0.9 + lp2 * 1.2 + time * 0.03 + mouse.x * 0.35, 0);
      chip.updateMatrixWorld(true);
      const hw = smooth(0.65, 1, tB);
      CHIP_PTS.forEach((v, i) => place(6 + i, v, circuit.group.matrixWorld, hw));
    } else { hud[6].o = hud[7].o = hud[8].o = 0; }

    renderer.render(scene, camera);
    opts.onHud?.(hud);
  });

  return { setProgress(p) { progress = p; } };
}
