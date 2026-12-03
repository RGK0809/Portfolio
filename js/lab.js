// Motion lab — three physically lit 3D studies tied to my research, switched by a scroll-scrubbed scanner:
//   a) an anatomical brain (tissue-coloured cortex, sulci, Sylvian fissure, cerebellum) carrying the
//      Muse S sensor layout: dry EEG at TP9 / AF7 / AF8 / TP10 and prefrontal fNIRS optodes whose
//      near-infrared light arcs through the cortex
//   b) a runner on real motion-capture clips with an OptiTrack marker set on anatomical landmarks,
//      the Motive skeleton and Delsys EMG sensors on the leg muscles
//   c) an ESP8266 on a dark board, with current gliding along copper traces as glowing comets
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
const clamp01 = x => Math.min(1, Math.max(0, x));
const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

const ACCENT = 0xd7372a;   // red: body, muscle, oxygenated blood
const BLUE = 0x2f4bff;     // blue: neural signal
const YELLOW = 0xffd21f;   // yellow: current in copper
const AMBER = 0xf0a000;
// chapter switches happen inside these scroll windows (fractions of the pinned section)
export const SCAN_A = [0.25, 0.42], SCAN_B = [0.58, 0.75];

// ---------------------------------------------------------------- anatomical brain (built once, vertex-coloured)
const GYRUS = new THREE.Color(0xe7b9ad), SULCUS = new THREE.Color(0x8a4744), DEEP = new THREE.Color(0x5c2a29);
const GEO_CACHE = {};   // the hero and the lab share the same brain geometry
export function cortexGeometry(detail) {
  if (GEO_CACHE['c' + detail]) return GEO_CACHE['c' + detail];
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position, n = p.count, col = new Float32Array(n * 3), v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const ax = Math.abs(v.x), side = v.x >= 0 ? 1 : -1;
    // overall form: long front-to-back, flat base, narrower occipital pole, temporal lobes low at the sides
    let qx = v.x * 0.78, qy = v.y * 0.7, qz = v.z * 1.0;
    qx *= 1 - 0.13 * smooth(0.1, -0.95, v.z);
    qy *= 1 - 0.08 * smooth(0.2, 0.95, v.z);
    if (qy < -0.2) qy = -0.2 + (qy + 0.2) * 0.42;
    const temporal = smooth(0.4, 0.85, ax) * smooth(0.22, -0.3, v.y) * smooth(-0.6, 0.1, v.z) * smooth(0.75, 0.35, v.z);
    qx += side * 0.07 * temporal; qy -= 0.08 * temporal;
    qx += side * 0.03;                                                       // the two hemispheres
    const fiss = Math.exp(-Math.pow(v.x / 0.055, 2)) * smooth(-0.3, 0.2, v.y);  // longitudinal fissure
    const sylLine = (v.y + 0.04) - (0.32 - v.z) * 0.3;                       // Sylvian fissure: oblique groove above the temporal lobe
    const syl = Math.exp(-Math.pow(sylLine / 0.045, 2)) * smooth(0.5, 0.8, ax) * smooth(-0.45, 0.2, v.z);
    // gyri: contour stripes of a domain-warped field -> meandering folds of fairly even width
    const wx = v.x + 0.22 * snoise(v.x * 1.4 + 7, v.y * 1.4, v.z * 1.4);
    const wy = v.y + 0.22 * snoise(v.x * 1.4, v.y * 1.4 + 11, v.z * 1.4);
    const wz = v.z + 0.22 * snoise(v.x * 1.4, v.y * 1.4, v.z * 1.4 + 3);
    const field = snoise(wx * 1.2 + side * 5.3, wy * 1.2, wz * 1.2) + 0.42 * snoise(wx * 2.5 + side * 2.1, wy * 2.5 + 3, wz * 2.5);
    const h = 0.5 + 0.5 * Math.cos(Math.PI * 2 * 2.35 * field);             // 1 = gyrus crown, 0 = bottom of a sulcus
    const crown = Math.pow(h, 0.38);                                         // rounded crowns, narrow sulci
    const flat = Math.max(fiss, syl * 0.9);
    const r = 1 + 0.052 * crown * (1 - flat) - 0.03 - 0.15 * fiss - 0.085 * syl;
    p.setXYZ(i, qx * r, qy * r, qz * r);
    // tissue colour: pale crowns, darker sulci and fissures, faint mottling
    const shade = Math.min(1, (1 - smooth(0.0, 0.4, h)) * 0.9 + fiss * 0.9 + syl * 0.7);
    c.copy(GYRUS).lerp(SULCUS, shade);
    if (fiss > 0.6 || syl > 0.6) c.lerp(DEEP, Math.max(fiss, syl) - 0.6);
    c.offsetHSL(0.005 * snoise(v.x * 3, v.y * 3, v.z * 3), 0, 0.035 * snoise(v.x * 7 + 2, v.y * 7, v.z * 7));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  GEO_CACHE['c' + detail] = g;
  return g;
}
export function cerebellumGeometry(detail) {
  if (GEO_CACHE['b' + detail]) return GEO_CACHE['b' + detail];
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position, n = p.count, col = new Float32Array(n * 3), v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const folia = 0.5 + 0.5 * Math.cos(Math.PI * 2 * 9 * (v.y + 0.06 * snoise(v.x * 2.5, v.y * 2.5, v.z * 2.5)));
    const vermis = Math.exp(-Math.pow(v.x / 0.12, 2)) * 0.06;
    const r = 1 + 0.035 * Math.pow(folia, 0.5) - vermis;
    p.setXYZ(i, v.x * 0.48 * r, v.y * 0.26 * r, v.z * 0.33 * r);
    c.copy(GYRUS).lerp(SULCUS, (1 - smooth(0, 0.45, folia)) * 0.85);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  GEO_CACHE['b' + detail] = g;
  return g;
}
// point on a surface nearest to each direction, with a smoothed outward normal
function surfaceSites(geo, dirs) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, v = new THREE.Vector3(), d = new THREE.Vector3();
  return dirs.map(dir => {
    d.set(dir[0], dir[1], dir[2]).normalize();
    let best = -2, bi = 0;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const dot = (v.x * d.x + v.y * d.y + v.z * d.z) / (v.length() || 1);
      if (dot > best) { best = dot; bi = i; }
    }
    const p = new THREE.Vector3().fromBufferAttribute(pos, bi);
    const n = new THREE.Vector3().fromBufferAttribute(nor, bi).multiplyScalar(0.4).add(d.clone().multiplyScalar(0.6)).normalize();
    return { p, n };
  });
}
// Muse S: dry EEG at TP9, AF7, AF8, TP10 (Fpz reference) and prefrontal fNIRS source/detector pairs
const MUSE_EEG = [[-.93, -.08, -.34], [-.52, .34, .78], [.52, .34, .78], [.93, -.08, -.34]];   // TP9, AF7, AF8, TP10
const MUSE_REF = [0, .25, .97];                                                                   // Fpz
const OPTODES = [[[-.4, .47, .79], [-.15, .54, .83]], [[.4, .47, .79], [.15, .54, .83]]];      // [source, detector]

// OptiTrack marker set on anatomical landmarks (bone or [boneA, boneB] midpoint, offset in metres, +x = subject's left)
const MOCAP = [
  ['Head', [0.07, 0.1, 0.1]], ['Head', [-0.07, 0.1, 0.1]], ['Head', [0, 0.13, -0.09]],
  ['Neck', [0, 0.02, -0.075]], ['Spine2', [0, 0.06, 0.11]],
  ['LeftArm', [0.02, 0.07, 0]], ['RightArm', [-0.02, 0.07, 0]],
  ['LeftForeArm', [0.045, 0, -0.025]], ['RightForeArm', [-0.045, 0, -0.025]],
  ['LeftHand', [0.03, 0, 0]], ['RightHand', [-0.03, 0, 0]],
  ['Hips', [0.12, 0.06, 0.1]], ['Hips', [-0.12, 0.06, 0.1]], ['Hips', [0.06, 0.08, -0.11]], ['Hips', [-0.06, 0.08, -0.11]],
  [['LeftUpLeg', 'LeftLeg'], [0.095, 0, 0.02]], [['RightUpLeg', 'RightLeg'], [-0.095, 0, 0.02]],
  ['LeftLeg', [0.07, 0, 0]], ['RightLeg', [-0.07, 0, 0]],
  [['LeftLeg', 'LeftFoot'], [0.06, 0, 0.02]], [['RightLeg', 'RightFoot'], [-0.06, 0, 0.02]],
  ['LeftFoot', [0.055, 0, 0]], ['RightFoot', [-0.055, 0, 0]],
  ['LeftFoot', [0, -0.04, -0.07]], ['RightFoot', [0, -0.04, -0.07]],
  ['LeftToeBase', [0, 0, 0.04]], ['RightToeBase', [0, 0, 0.04]],
];
const SKELETON = [['Hips', 'Spine'], ['Spine', 'Spine1'], ['Spine1', 'Spine2'], ['Spine2', 'Neck'], ['Neck', 'Head'],
  ['Spine2', 'LeftShoulder'], ['LeftShoulder', 'LeftArm'], ['LeftArm', 'LeftForeArm'], ['LeftForeArm', 'LeftHand'],
  ['Spine2', 'RightShoulder'], ['RightShoulder', 'RightArm'], ['RightArm', 'RightForeArm'], ['RightForeArm', 'RightHand'],
  ['Hips', 'LeftUpLeg'], ['LeftUpLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot'], ['LeftFoot', 'LeftToeBase'],
  ['Hips', 'RightUpLeg'], ['RightUpLeg', 'RightLeg'], ['RightLeg', 'RightFoot'], ['RightFoot', 'RightToeBase']];
// Delsys EMG sensors on the muscle bellies: vastus lateralis, tibialis anterior, gastrocnemius
const EMG = [['RightUpLeg', 'RightLeg', 0.45, [-0.07, 0, 0.055]], ['RightLeg', 'RightFoot', 0.32, [-0.015, 0, 0.055]], ['LeftLeg', 'LeftFoot', 0.3, [0.015, 0, -0.06]]];
const M = 1.55;    // model scale: metres -> scene units

// ---------------------------------------------------------------- textures
function shadowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function glowTexture(r, g, b) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',0.9)'); gr.addColorStop(0.25, 'rgba(' + r + ',' + g + ',' + b + ',0.35)'); gr.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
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

// ---------------------------------------------------------------- the circuit study (lives on a dark board)
function buildChip(capMat) {
  const group = new THREE.Group(), mats = [];
  const track = m => { mats.push(m); return m; };
  const S = 1.5, H = 0.2, Y0 = 0.07;

  const pkgGeo = new RoundedBoxGeometry(S, H, S, 4, 0.05);
  const pkg = new THREE.Mesh(pkgGeo, track(new THREE.MeshPhysicalMaterial({ color: 0x242424, roughness: 0.42, metalness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.35 })));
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
  const pins = new THREE.InstancedMesh(leg, track(new THREE.MeshStandardMaterial({ color: 0xd8d8d2, metalness: 1, roughness: 0.28 })), N_SIDE * 4);
  const m4 = new THREE.Matrix4(), rot = new THREE.Matrix4(), tr = new THREE.Matrix4();
  const traces = [], vias = [];
  let idx = 0;
  for (let side = 0; side < 4; side++) {
    const ang = side * Math.PI / 2, ca = Math.cos(ang), sa = Math.sin(ang);
    rot.makeRotationY(ang);
    for (let k = 0; k < N_SIDE; k++) {
      const off = (k - (N_SIDE - 1) / 2) * PITCH;
      tr.makeTranslation(S / 2, 0, off); m4.multiplyMatrices(rot, tr); pins.setMatrixAt(idx++, m4);
      const sg = Math.sign(off) || 1, u0 = S / 2 + 0.245;
      const run = 0.1 + Math.abs(off) * 0.22 + (k % 3) * 0.05, fan = Math.abs(off) * 1.1 + 0.04;
      const short = (k + side) % 3 === 0;
      const tail = short ? 0.22 + (k % 2) * 0.12 : 2.3 + ((k * 7 + side * 3) % 5) * 0.4;
      const local = [[u0, off], [u0 + run, off], [u0 + run + fan, off + sg * fan], [u0 + run + fan + tail, off + sg * fan]];
      traces.push(local.map(([u, w]) => new THREE.Vector2(u * ca + w * sa, -u * sa + w * ca)));
      if (short) vias.push(traces[traces.length - 1][3]);
    }
  }
  pins.instanceMatrix.needsUpdate = true; group.add(pins);

  // copper traces on the dark board, fading out with distance
  const fadeAt = (x, z) => 1 - smooth(2.2, 3.9, Math.hypot(x, z));
  const P = [], C = [], I = [], HW = 0.015;
  const seg = (a, b) => {
    const dx = b.x - a.x, dz = b.y - a.y, L = Math.hypot(dx, dz) || 1;
    const nx = -dz / L * HW, nz = dx / L * HW, ex = dx / L * HW, ez = dz / L * HW, base = P.length / 3;
    [[a.x - ex + nx, a.y - ez + nz], [a.x - ex - nx, a.y - ez - nz], [b.x + ex + nx, b.y + ez + nz], [b.x + ex - nx, b.y + ez - nz]]
      .forEach(([x, z]) => { P.push(x, 0.003, z); C.push(0.62, 0.4, 0.18, fadeAt(x, z) * 0.75); });
    I.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  };
  traces.forEach(pts => { for (let i = 0; i < pts.length - 1; i++) seg(pts[i], pts[i + 1]); });
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  tg.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  tg.setIndex(I);
  group.add(new THREE.Mesh(tg, track(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }))));
  const viaMesh = new THREE.InstancedMesh(new THREE.RingGeometry(0.026, 0.05, 24).rotateX(-Math.PI / 2),
    track(new THREE.MeshBasicMaterial({ color: 0xb07a3a, transparent: true, depthWrite: false, toneMapped: false })), vias.length);
  vias.forEach((v, i) => { m4.makeTranslation(v.x, 0.004, v.y); viaMesh.setMatrixAt(i, m4); });
  group.add(viaMesh);

  // current: smooth comets that follow each trace exactly (bright core + wide aura, additive light)
  const paths = traces.map(pts => { const sl = []; let L = 0; for (let i = 0; i < pts.length - 1; i++) { const l = pts[i].distanceTo(pts[i + 1]); sl.push(l); L += l; } return { pts, sl, L }; });
  const pulses = [];
  paths.forEach((p, i) => {
    const n = p.L > 2.5 ? 2 : 1;
    for (let j = 0; j < n; j++) pulses.push({ p, speed: 0.8 + ((i * 13 + j * 7) % 10) * 0.05, phase: ((i * 0.37) + j / n) % 1, inbound: (i + j) % 4 !== 0 });
  });
  const NC = 18, CLEN = 0.7;
  const strip = (width, alphaK) => {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(pulses.length * NC * 6), col = new Float32Array(pulses.length * NC * 8), id = [];
    for (let b = 0; b < pulses.length; b++) for (let i = 0; i < NC - 1; i++) { const o = (b * NC + i) * 2; id.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(id);
    const m = new THREE.Mesh(g, track(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
    m.frustumCulled = false;
    return { g, pos, col, m, width, alphaK };
  };
  const aura = strip(0.09, 0.22), core = strip(0.022, 1);
  aura.m.renderOrder = 6; core.m.renderOrder = 7;
  const glowMat = track(new THREE.MeshBasicMaterial({ map: glowTexture(255, 190, 40), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  const glows = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.55, 0.55).rotateX(-Math.PI / 2), glowMat, pulses.length);
  glows.frustumCulled = false; glows.renderOrder = 8;
  const coreGlowMat = track(new THREE.MeshBasicMaterial({ map: glowTexture(255, 190, 40), transparent: true, opacity: 0.15, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  const coreGlow = new THREE.Mesh(new THREE.PlaneGeometry(S * 1.1, S * 1.1), coreGlowMat);
  coreGlow.rotation.x = -Math.PI / 2; coreGlow.position.y = Y0 + H + 0.002;
  group.add(aura.m, core.m, glows, coreGlow);

  const v2 = new THREE.Vector2(), mm = new THREE.Matrix4(), sc = new THREE.Vector3(), q = new THREE.Quaternion(), p3 = new THREE.Vector3();
  const at = (p, s) => {
    s = Math.max(0, Math.min(p.L, s));
    for (let i = 0; i < p.sl.length; i++) {
      if (s <= p.sl[i] || i === p.sl.length - 1) { const a = p.pts[i], b = p.pts[i + 1], t = Math.min(1, s / (p.sl[i] || 1)); return v2.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); }
      s -= p.sl[i];
    }
    return v2;
  };
  const px = new Float32Array(NC), pz = new Float32Array(NC);
  const cHot = [1, 0.98, 0.82], cMid = [1, 0.8, 0.2], cTail = [1, 0.45, 0.02];
  let ledLevel = 0;
  function update(time, dt) {
    let arrivals = 0;
    const seed = Math.floor(time * 30);
    pulses.forEach((u, b) => {
      const cyc = u.p.L + 1.6, prog = (time * u.speed * 0.75 + u.phase * cyc) % cyc, live = prog <= u.p.L + CLEN;
      const head = u.inbound ? u.p.L - prog : prog, dir = u.inbound ? 1 : -1;    // s runs from the pin outwards
      const flick = 0.82 + 0.18 * hash(b * 13 + seed);                          // electric shimmer, no jagged geometry
      for (let i = 0; i < NC; i++) { at(u.p, head + dir * CLEN * (i / (NC - 1))); px[i] = v2.x; pz[i] = v2.y; }
      [aura, core].forEach(L => {
        for (let i = 0; i < NC; i++) {
          const t = i / (NC - 1), a = Math.max(0, i - 1), c2 = Math.min(NC - 1, i + 1);
          let tx = px[c2] - px[a], tz = pz[c2] - pz[a]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
          const s = head + dir * CLEN * t, inside = live && s >= 0 && s <= u.p.L;
          const fade = fadeAt(px[i], pz[i]), w = L.width * Math.pow(1 - t, 0.7) * fade;
          const o = (b * NC + i) * 6, oc = (b * NC + i) * 8;
          L.pos[o] = px[i] - tz * w; L.pos[o + 1] = 0.008; L.pos[o + 2] = pz[i] + tx * w;
          L.pos[o + 3] = px[i] + tz * w; L.pos[o + 4] = 0.008; L.pos[o + 5] = pz[i] - tx * w;
          const k = t < 0.25 ? t / 0.25 : (t - 0.25) / 0.75, A = t < 0.25 ? cHot : cMid, B = t < 0.25 ? cMid : cTail;
          const al = inside ? Math.pow(1 - t, 1.5) * fade * flick * L.alphaK : 0;
          for (let e = 0; e < 2; e++) {
            const ce = oc + e * 4;
            L.col[ce] = A[0] + (B[0] - A[0]) * k; L.col[ce + 1] = A[1] + (B[1] - A[1]) * k; L.col[ce + 2] = A[2] + (B[2] - A[2]) * k; L.col[ce + 3] = al;
          }
        }
        L.g.attributes.position.needsUpdate = true; L.g.attributes.color.needsUpdate = true;
      });
      const headIn = live && head >= 0 && head <= u.p.L;
      const arriving = u.inbound && headIn && head < 0.12;
      if (arriving) arrivals++;
      p3.set(px[0], 0.009, pz[0]);
      sc.setScalar(headIn ? fadeAt(px[0], pz[0]) * flick * (arriving ? 1.8 : 1) : 0.0001);
      mm.compose(p3, q, sc); glows.setMatrixAt(b, mm);
    });
    glows.instanceMatrix.needsUpdate = true;
    ledLevel = arrivals ? 1 : Math.max(0.25, ledLevel - dt * 3);
    ledMat.opacity = ledLevel;
    coreGlowMat.opacity = 0.1 + 0.4 * (ledLevel - 0.25);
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
  const key = new THREE.DirectionalLight(0xfff6ee, 2.4); key.position.set(3, 4, 5); scene.add(key);
  const rimL = new THREE.DirectionalLight(0xffffff, 1.4); rimL.position.set(-5, 2, -4); scene.add(rimL);
  const fill = new THREE.DirectionalLight(0xffe9e2, 0.6); fill.position.set(-4, -1, 3); scene.add(fill);
  const stage = new THREE.Group(); scene.add(stage);

  // scan planes (world space). Outgoing study keeps what is below the sheet, incoming keeps what is above.
  const pA_out = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), pA_in = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pB_out = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), pB_in = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const brainPlanes = [pA_out], bodyPlanes = [pA_in, pB_out], chipPlanes = [pB_in];
  const clip = (m, planes) => { m.clippingPlanes = planes; return m; };
  const capMat = (color, planes) => clip(new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, toneMapped: false }), planes);
  const shadowTex = shadowTexture();
  const mkShadow = (w, d = 0.45) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * d), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = -1; return m; };
  const up = new THREE.Vector3(0, 1, 0);
  const orient = (obj, n) => obj.quaternion.setFromUnitVectors(up, n);

  // ---- a) brain: tissue-coloured cortex with the Muse S sensor layout (cut face shows white matter)
  const brain = new THREE.Group();
  const tissue = clip(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.58, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.42,
    sheen: 0.6, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xffd5ca), envMapIntensity: 0.8 }), brainPlanes);
  const whiteMatter = capMat(0xf2e5da, brainPlanes);
  const cortex = new THREE.Mesh(cortexGeometry(isMobile ? 64 : 96), tissue);
  const cb = new THREE.Mesh(cerebellumGeometry(isMobile ? 36 : 52), tissue);
  cb.position.set(0, -0.3, -0.6); cb.rotation.x = 0.28;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.42, 32), clip(new THREE.MeshPhysicalMaterial({ color: 0xdcb0a4, roughness: 0.6, sheen: 0.4, sheenColor: new THREE.Color(0xffd5ca) }), brainPlanes));
  stem.position.set(0, -0.42, -0.3); stem.rotation.x = 0.42;
  const caps = [cortex, cb, stem].map(m => { const c = new THREE.Mesh(m.geometry, whiteMatter); c.position.copy(m.position); c.rotation.copy(m.rotation); c.visible = false; return c; });
  const brainModel = new THREE.Group(); brainModel.add(cortex, cb, stem, ...caps); brainModel.scale.setScalar(1.36);
  const brainShadow = mkShadow(3.2); brainShadow.position.y = -1.2;
  brain.add(brainModel, brainShadow);
  stage.add(brain);

  const silver = clip(new THREE.MeshStandardMaterial({ color: 0xdedede, metalness: 0.9, roughness: 0.25 }), brainPlanes);
  const blueRing = clip(new THREE.MeshBasicMaterial({ color: BLUE, toneMapped: false }), brainPlanes);
  const darkPad = clip(new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5 }), brainPlanes);
  const redDot = clip(new THREE.MeshBasicMaterial({ color: 0xff3b2b, toneMapped: false }), brainPlanes);
  const greyDot = clip(new THREE.MeshBasicMaterial({ color: 0x6f6f6f, toneMapped: false }), brainPlanes);
  const discGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.016, 32), ringGeo = new THREE.TorusGeometry(0.056, 0.006, 8, 48).rotateX(Math.PI / 2);
  const optGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.018, 28), dotGeo = new THREE.CircleGeometry(0.014, 20).rotateX(-Math.PI / 2);
  const rippleGeo = new THREE.RingGeometry(0.84, 1, 48).rotateX(-Math.PI / 2);
  const geoC = cortex.geometry;
  const eeg = surfaceSites(geoC, MUSE_EEG).map((s, i) => {
    const disc = new THREE.Mesh(discGeo, silver); disc.position.copy(s.p).addScaledVector(s.n, 0.008); orient(disc, s.n);
    const ring = new THREE.Mesh(ringGeo, blueRing); ring.position.copy(disc.position); orient(ring, s.n);
    const ripple = new THREE.Mesh(rippleGeo, clip(new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false }), brainPlanes));
    ripple.position.copy(s.p).addScaledVector(s.n, 0.03); orient(ripple, s.n); ripple.renderOrder = 8;
    brainModel.add(disc, ring, ripple);
    return { s, ripple, phase: i * 0.27, facing: 0 };
  });
  const [ref] = surfaceSites(geoC, [MUSE_REF]);
  const refDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 28), silver); refDisc.position.copy(ref.p).addScaledVector(ref.n, 0.008); orient(refDisc, ref.n);
  brainModel.add(refDisc);
  // fNIRS: source (red light) and detector, with the banana-shaped photon path through the cortex
  const fnirs = OPTODES.map(([sd, dd]) => {
    const [S1, D1] = surfaceSites(geoC, [sd, dd]);
    [[S1, redDot], [D1, greyDot]].forEach(([s, dotMat]) => {
      const pad = new THREE.Mesh(optGeo, darkPad); pad.position.copy(s.p).addScaledVector(s.n, 0.009); orient(pad, s.n);
      const dot = new THREE.Mesh(dotGeo, dotMat); dot.position.copy(s.p).addScaledVector(s.n, 0.019); orient(dot, s.n);
      brainModel.add(pad, dot);
    });
    const nMid = S1.n.clone().add(D1.n).normalize(), pts = [];
    for (let k = 0; k <= 24; k++) { const t = k / 24; pts.push(S1.p.clone().lerp(D1.p, t).addScaledVector(nMid, 0.012 - 0.11 * Math.sin(Math.PI * t))); }
    const curve = new THREE.CatmullRomCurve3(pts);
    const pathMat = clip(new THREE.MeshBasicMaterial({ color: 0xff3b2b, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, toneMapped: false }), brainPlanes);
    const hazeMat = clip(new THREE.MeshBasicMaterial({ color: 0xff6a4a, transparent: true, opacity: 0.18, depthTest: false, depthWrite: false, toneMapped: false }), brainPlanes);
    const path = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.007, 8), pathMat), haze = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.032, 10), hazeMat);
    path.renderOrder = haze.renderOrder = 8;
    const photonMat = clip(new THREE.MeshBasicMaterial({ color: 0xffd0c4, transparent: true, depthTest: false, toneMapped: false }), brainPlanes);
    const photons = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), photonMat); m.renderOrder = 9; brainModel.add(m); return m; });
    brainModel.add(haze, path);
    return { curve, pathMat, hazeMat, photonMat, photons, S1, D1, nMid, facing: 0 };
  });

  // ---- b) runner: OptiTrack marker set, Motive skeleton, Delsys EMG sensors (cut face shows red)
  const body = new THREE.Group(); body.visible = false; stage.add(body);
  const bodyShadow = mkShadow(2.1); bodyShadow.position.y = -1.5; body.add(bodyShadow);
  const fMat = clip(new THREE.MeshPhysicalMaterial({ color: 0x1d1d1d, roughness: 0.5, metalness: 0.05, clearcoat: 0.5, clearcoatRoughness: 0.38, envMapIntensity: 1.0 }), bodyPlanes);
  const fCap = capMat(ACCENT, bodyPlanes);
  let mixer = null, model = null, B = {}, markers = null, markerDefs = [], skel = null, skelPairs = [], trails = [], sensors = [];
  const bodyCaps = [];
  new GLTFLoader().load('https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/models/gltf/Xbot.glb', gltf => {
    model = gltf.scene;
    const skinned = [];
    model.traverse(n => { if (n.isMesh) { n.material = fMat; n.frustumCulled = false; if (n.isSkinnedMesh) skinned.push(n); } });
    skinned.forEach(n => { const c = n.clone(); c.material = fCap; c.visible = false; n.parent.add(c); bodyCaps.push(c); });
    model.scale.setScalar(M); model.position.y = -1.5;
    body.add(model);
    mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(gltf.animations.find(c => c.name === 'run') || gltf.animations[0]).play();
    const find = n => model.getObjectByName('mixamorig' + n) || model.getObjectByName('mixamorig:' + n);
    ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand',
      'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].forEach(n => { const b = find(n); if (b) B[n] = b; });
    markerDefs = MOCAP.filter(([b]) => (Array.isArray(b) ? b.every(x => B[x]) : B[b]));
    markers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 18, 18), clip(new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.3, metalness: 0, emissive: 0x2a2a2a }), bodyPlanes), markerDefs.length);
    markers.frustumCulled = false; body.add(markers);
    skelPairs = SKELETON.filter(([a, b]) => B[a] && B[b]);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(skelPairs.length * 6), 3));
    skel = new THREE.LineSegments(sg, clip(new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.85, depthTest: false, toneMapped: false }), bodyPlanes));
    skel.renderOrder = 9; skel.frustumCulled = false; body.add(skel);
    trails = ['LeftToeBase', 'RightToeBase'].filter(n => B[n]).map(n => {
      const N = 50, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3);
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const line = new THREE.Line(g, clip(new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.4, depthTest: false, toneMapped: false }), bodyPlanes));
      line.renderOrder = 9; line.frustumCulled = false; body.add(line);
      return { b: B[n], N, pos, g, hist: [] };
    });
    const shell = clip(new THREE.MeshStandardMaterial({ color: 0xdcdcd6, roughness: 0.45 }), bodyPlanes), stripe = clip(new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false }), bodyPlanes);
    const shellGeo = new RoundedBoxGeometry(0.052, 0.078, 0.022, 3, 0.008), stripeGeo = new THREE.BoxGeometry(0.052, 0.012, 0.024).translate(0, 0.028, 0.001);
    sensors = EMG.filter(([a, b]) => B[a] && B[b]).map(([a, b, t, off]) => {
      const g = new THREE.Group(); g.add(new THREE.Mesh(shellGeo, shell), new THREE.Mesh(stripeGeo, stripe)); body.add(g);
      return { a: B[a], b: B[b], t, off: new THREE.Vector3(off[0], off[1], off[2]).multiplyScalar(M), g };
    });
  });

  // ---- c) circuit study (cut face shows yellow)
  const chip = new THREE.Group(); chip.visible = false; stage.add(chip);
  const chipModel = new THREE.Group(); chip.add(chipModel);
  const circuit = buildChip(capMat(YELLOW, chipPlanes));
  circuit.mats.forEach(m => clip(m, chipPlanes));
  chipModel.add(circuit.group);
  chip.position.y = 0.05;
  const CHIP_PTS = [new THREE.Vector3(0, 0.27, 0), new THREE.Vector3(0.51, 0.274, -0.51), new THREE.Vector3(0.98, 0.02, 0.3)];

  // ---- scanner sheet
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
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), basis = new THREE.Matrix4();
  const m4 = new THREE.Matrix4(), inv = new THREE.Matrix4(), IDENT = new THREE.Matrix4(), clock = new THREE.Clock();
  const facingOf = (p, n, mw) => { tmp.copy(p).applyMatrix4(mw); wn.copy(n).transformDirection(mw); return smooth(0.05, 0.4, wn.dot(tc.copy(camera.position).sub(tmp).normalize())); };
  const toLocal = (bone, out) => bone.getWorldPosition(out).applyMatrix4(inv);

  renderer.setAnimationLoop(() => {
    const raw = Math.min(clock.getDelta(), 0.5), dt = Math.min(raw, 0.05);
    if (!visible || document.hidden) return;
    if (time === 0) sp = progress;          // first frame starts at the current scroll, no fast-forward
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
    caps.forEach(c => { c.visible = inA; });
    bodyCaps.forEach(c => { c.visible = inA || inB; });
    circuit.cap.visible = inB;

    // a) brain
    brain.visible = tA < 1;
    if (brain.visible) {
      brainShadow.material.opacity = 1 - smooth(0.4, 0.9, tA);
      brain.scale.setScalar(1 - 0.06 * tA);
      brainModel.rotation.set(0.16 - mouse.y * 0.16, -0.5 + lp0 * 1.0 + tA * 0.25 + 0.05 * Math.sin(time * 0.3) + mouse.x * 0.35, 0);   // front / three-quarter views only
      brain.updateMatrixWorld(true);
      const mw = brainModel.matrixWorld;
      eeg.forEach(el => {
        el.facing = facingOf(el.s.p, el.s.n, mw);
        const ph = (time * 0.55 + el.phase) % 1;
        el.ripple.scale.setScalar(0.03 + ph * 0.2);
        el.ripple.material.opacity = Math.pow(1 - ph, 1.6) * 0.7 * el.facing;
      });
      fnirs.forEach((f, k) => {
        f.facing = facingOf(f.S1.p, f.nMid, mw);
        f.pathMat.opacity = 0.85 * f.facing; f.hazeMat.opacity = 0.2 * f.facing; f.photonMat.opacity = f.facing;
        f.photons.forEach((ph, j) => { ph.position.copy(f.curve.getPointAt((time * 0.45 + j / 3 + k * 0.17) % 1)); });
      });
      const hw = 1 - smooth(0, 0.35, tA);
      place(0, eeg[1].s.p, mw, hw * smooth(0.3, 0.7, eeg[1].facing));
      place(1, fnirs[1].curve.getPointAt(0.5), mw, hw * smooth(0.3, 0.7, fnirs[1].facing));
      place(2, eeg[3].s.p, mw, hw * smooth(0.3, 0.7, eeg[3].facing));
    } else { hud[0].o = hud[1].o = hud[2].o = 0; }

    // b) runner
    body.visible = tA > 0 && tB < 1 && !!model;
    bodyShadow.material.opacity = smooth(0.4, 0.9, tA) * (1 - smooth(0.4, 0.9, tB));
    if (body.visible) {
      body.scale.setScalar((1 + 0.06 * (1 - tA)) * (1 - 0.06 * tB));
      body.rotation.set(0, -0.55 + lp1 * 1.1 + tB * 0.25 + mouse.x * 0.3, 0);   // runs toward the viewer, turning gently
      mixer.update(dt * (reduced ? 0.4 : 0.95));
      body.updateMatrixWorld(true);
      inv.copy(body.matrixWorld).invert();
      markerDefs.forEach(([bn, off], i) => {
        if (Array.isArray(bn)) { toLocal(B[bn[0]], tmp); toLocal(B[bn[1]], tmp2); tmp.lerp(tmp2, 0.5); } else toLocal(B[bn], tmp);
        tmp.x += off[0] * M; tmp.y += off[1] * M; tmp.z += off[2] * M;
        m4.makeTranslation(tmp.x, tmp.y, tmp.z); markers.setMatrixAt(i, m4);
      });
      markers.instanceMatrix.needsUpdate = true;
      const sp3 = skel.geometry.attributes.position;
      skelPairs.forEach(([a, b], i) => { toLocal(B[a], tmp); toLocal(B[b], tmp2); sp3.setXYZ(i * 2, tmp.x, tmp.y, tmp.z); sp3.setXYZ(i * 2 + 1, tmp2.x, tmp2.y, tmp2.z); });
      sp3.needsUpdate = true;
      trails.forEach(t => {
        toLocal(t.b, tmp); t.hist.unshift(tmp.clone()); if (t.hist.length > t.N) t.hist.pop();
        for (let i = 0; i < t.N; i++) { const v = t.hist[Math.min(i, t.hist.length - 1)]; t.pos[i * 3] = v.x; t.pos[i * 3 + 1] = v.y; t.pos[i * 3 + 2] = v.z; }
        t.g.attributes.position.needsUpdate = true;
      });
      sensors.forEach(s => {
        toLocal(s.a, tmp); toLocal(s.b, tmp2);
        Y.copy(tmp2).sub(tmp).normalize();
        Z.copy(s.off).addScaledVector(Y, -s.off.dot(Y)).normalize();
        X.crossVectors(Y, Z).normalize();
        basis.makeBasis(X, Y, Z);
        s.g.position.copy(tmp).lerp(tmp2, s.t).add(s.off);
        s.g.quaternion.setFromRotationMatrix(basis);
      });
      B.RightUpLeg.getWorldPosition(tmp); B.RightLeg.getWorldPosition(tmp2); B.RightFoot.getWorldPosition(tmp3);
      tmp.sub(tmp2).normalize(); tmp3.sub(tmp2).normalize();
      hud.knee = Math.round(180 - THREE.MathUtils.radToDeg(Math.acos(Math.min(1, Math.max(-1, tmp.dot(tmp3))))));
      const hw = smooth(0.65, 1, tA) * (1 - smooth(0, 0.35, tB));
      markers.getMatrixAt(0, m4); tmp.setFromMatrixPosition(m4); place(3, tmp, body.matrixWorld, hw);
      B.RightLeg.getWorldPosition(tmp); place(4, tmp, IDENT, hw);
      if (sensors[0]) { sensors[0].g.getWorldPosition(tmp); place(5, tmp, IDENT, hw); } else hud[5].o = 0;
    } else { hud[3].o = hud[4].o = hud[5].o = 0; }

    // c) circuit
    chip.visible = tB > 0;
    if (chip.visible) {
      circuit.update(time, dt);
      chip.scale.setScalar(0.95 * (1 + 0.06 * (1 - tB)));
      chipModel.rotation.set(1.15 - lp2 * 0.4 - mouse.y * 0.1, -0.22 + lp2 * 0.44 + 0.03 * Math.sin(time * 0.4) + mouse.x * 0.2, 0);   // marking stays readable
      chip.updateMatrixWorld(true);
      const hw = smooth(0.65, 1, tB);
      CHIP_PTS.forEach((v, i) => place(6 + i, v, circuit.group.matrixWorld, hw));
    } else { hud[6].o = hud[7].o = hud[8].o = 0; }

    renderer.render(scene, camera);
    opts.onHud?.(hud);
  });

  return { setProgress(p) { progress = p; } };
}
