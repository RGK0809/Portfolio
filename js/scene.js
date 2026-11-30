// Three.js "neural field": one particle system that morphs between five formations
//   0 brain · 1 EEG/EMG signal traces · 2 motion-capture skeleton · 3 circuit board · 4 galaxy
import * as THREE from 'three';

const rand = Math.random;
const gauss = () => { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const unit = () => { const x = gauss(), y = gauss(), z = gauss(); const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

// ---------------------------------------------------------------- formations
function brainPoint() {
  const r = rand();
  let x, y, z;
  if (r < 0.86) {                                   // cerebrum: two folded hemispheres
    const side = rand() < 0.5 ? -1 : 1;
    let [dx, dy, dz] = unit();
    dx = Math.abs(dx) * side;
    const fold = 0.06 * Math.sin(dx * 9 + dy * 7) * Math.sin(dz * 10 - dy * 6)
               + 0.04 * Math.sin(dx * 17 + dz * 13 + dy * 11);
    const shell = rand() < 0.84 ? 1 : 0.5 + rand() * 0.45;
    const rad = (1 + fold) * shell;
    x = dx * rad * 0.8 + side * 0.07; y = dy * rad * 0.82; z = dz * rad * 1.12;
    if (y < -0.32) y = -0.32 + (y + 0.32) * 0.45;
  } else if (r < 0.95) {                            // cerebellum
    const [dx, dy, dz] = unit();
    const ridge = 0.03 * Math.sin(dy * 40);
    x = dx * (0.5 + ridge); y = -0.5 + dy * 0.24; z = -0.74 + dz * 0.32;
  } else {                                          // brainstem
    const t = rand();
    x = gauss() * 0.07; z = -0.32 + gauss() * 0.07 - t * 0.12; y = -0.42 - t * 0.7;
  }
  return [x * 1.6, y * 1.6 + 0.15, z * 1.6];
}

function galaxyPoint(i) {
  const arms = 3, rad = Math.pow(rand(), 1.6) * 4.6;
  const ang = rad * 1.25 + (i % arms) * (Math.PI * 2 / arms) + gauss() * 0.28;
  return [Math.cos(ang) * rad + gauss() * 0.12, gauss() * 0.16 * (1 - rad / 5.2), Math.sin(ang) * rad + gauss() * 0.12];
}

// Circuit board: chip body + pins + routed traces with vias. w = traceSeed + t (t along trace), or -1 for body
function buildChip() {
  const segs = [];                                  // polylines
  const S = 0.8, pins = 9;
  for (let side = 0; side < 4; side++) {
    for (let k = 0; k < pins; k++) {
      const o = -S + (k + 0.5) * (2 * S / pins);
      const out = 0.25 + rand() * 0.9, bend = (rand() - 0.5) * 1.2, tail = 0.4 + rand() * 1.1;
      let pts = [[S, o], [S + 0.15, o], [S + 0.15 + out, o], [S + 0.15 + out + Math.abs(bend), o + bend], [S + 0.15 + out + Math.abs(bend) + tail, o + bend]];
      const rot = side * Math.PI / 2, c = Math.cos(rot), s = Math.sin(rot);
      pts = pts.map(([x, y]) => [x * c - y * s, x * s + y * c]);
      segs.push(pts);
    }
  }
  const lens = segs.map(p => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; });
  const total = lens.reduce((a, b) => a + b, 0);
  return () => {
    const r = rand();
    if (r < 0.26) {                                 // chip body (filled + outline)
      const edge = rand() < 0.35;
      let x = (rand() * 2 - 1) * S, y = (rand() * 2 - 1) * S;
      if (edge) { if (rand() < 0.5) x = Math.sign(x) * S; else y = Math.sign(y) * S; }
      const inner = Math.abs(x) < 0.42 && Math.abs(y) < 0.42 && !edge;
      return [x, y, inner ? 0.06 : 0.0, -1];
    }
    if (r < 0.36) {                                 // board dust grid
      const g = 0.25;
      return [Math.round((rand() * 2 - 1) * 3.4 / g) * g, Math.round((rand() * 2 - 1) * 3.4 / g) * g, -0.02, -1];
    }
    let pick = rand() * total, si = 0;              // along a trace (length-weighted)
    while (pick > lens[si] && si < segs.length - 1) { pick -= lens[si]; si++; }
    const p = segs[si];
    if (rand() < 0.12) {                            // via ring at trace end
      const e = p[p.length - 1], a = rand() * Math.PI * 2;
      return [e[0] + Math.cos(a) * 0.07, e[1] + Math.sin(a) * 0.07, 0, si + 0.999];
    }
    let acc = 0;
    for (let i = 1; i < p.length; i++) {
      const L = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      if (acc + L >= pick) {
        const t = (pick - acc) / L;
        return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t, 0, si + Math.min((acc + L * t) / lens[si], 0.999)];
      }
      acc += L;
    }
    return [p[0][0], p[0][1], 0, si];
  };
}

// Skeleton: 18 joints, bones between them; joints animated on the CPU with a procedural gait cycle
const BONES = [[0, 1], [1, 2], [2, 3], [1, 4], [4, 5], [5, 6], [1, 7], [7, 8], [8, 9], [0, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [12, 16], [15, 17], [4, 7], [10, 13]];
const REST = [[0, 0, 0], [0, .52, .03], [0, .68, .05], [0, .85, .07], [-.21, .54, .03], [-.23, .25, .03], [-.24, -.02, .05],
  [.21, .54, .03], [.23, .25, .03], [.24, -.02, .05], [-.17, 0, 0], [-.17, -.48, .02], [-.17, -.94, 0],
  [.17, 0, 0], [.17, -.48, .02], [.17, -.94, 0], [-.17, -.97, .17], [.17, -.97, .17]];

function skeletonAssign(i) {
  const r = rand();
  if (r < 0.2) { const j = Math.floor(rand() * 18); return [j, j, 0, -(0.018 + rand() * 0.03)]; } // marker clusters (w<0)
  if (r < 0.32) return [3, 3, 0, 0.13 + rand() * 0.03];                                            // head shell
  // bones weighted by rest length
  const lens = BONES.map(([a, b]) => Math.hypot(REST[a][0] - REST[b][0], REST[a][1] - REST[b][1], REST[a][2] - REST[b][2]));
  let pick = rand() * lens.reduce((x, y) => x + y, 0), k = 0;
  while (pick > lens[k]) { pick -= lens[k]; k++; }
  return [BONES[k][0], BONES[k][1], rand(), 0.015 + rand() * 0.045];
}

function updateJoints(J, t) {
  const ph = t * 2.3, S = 2.15;
  const set = (i, x, y, z) => J[i].set(x, y, z);
  const bob = 0.03 * Math.cos(2 * ph);
  set(0, 0, bob, 0);
  set(1, 0, .52 + bob, .03); set(2, 0, .68 + bob, .05); set(3, 0, .85 + bob, .07);
  const leg = (hipI, kneeI, ankI, toeI, x, phase) => {
    const s = Math.sin(phase), th = 0.45 * s;
    const kf = 0.12 + 0.7 * Math.pow(Math.max(0, Math.cos(phase + 0.5)), 1.5);
    const hip = [x, bob, 0];
    const knee = [x, hip[1] - .48 * Math.cos(th), .48 * Math.sin(th)];
    const a2 = th - kf;
    const ank = [x, knee[1] - .46 * Math.cos(a2), knee[2] + .46 * Math.sin(a2)];
    set(hipI, ...hip); set(kneeI, ...knee); set(ankI, ...ank); set(toeI, x, ank[1] - .03, ank[2] + .17);
  };
  leg(10, 11, 12, 16, -.17, ph); leg(13, 14, 15, 17, .17, ph + Math.PI);
  const arm = (shI, elI, wrI, x, phase) => {
    const a = -0.38 * Math.sin(phase), e = 0.25 + 0.2 * Math.max(0, -Math.sin(phase));
    const sh = [x, .54 + bob, .03];
    const el = [x * 1.08, sh[1] - .29 * Math.cos(a), sh[2] + .29 * Math.sin(a)];
    set(shI, ...sh); set(elI, ...el); set(wrI, x * 1.12, el[1] - .27 * Math.cos(a + e), el[2] + .27 * Math.sin(a + e));
  };
  arm(4, 5, 6, -.21, ph); arm(7, 8, 9, .21, ph + Math.PI);
  const yaw = -0.75 + 0.35 * Math.sin(t * 0.25), c = Math.cos(yaw), s = Math.sin(yaw);
  for (const v of J) { const x = v.x, z = v.z; v.set((x * c + z * s) * S, (v.y + 0.05) * S, (-x * s + z * c) * S); }
}

// ---------------------------------------------------------------- shaders
const vertexShader = /* glsl */`
uniform float uTime; uniform float uW[5]; uniform vec3 uJoints[18]; uniform vec3 uC[10];
uniform float uSize; uniform float uPR; uniform float uVel; uniform float uDim;
attribute vec3 aBrain; attribute vec4 aChip; attribute vec3 aGalaxy; attribute vec3 aWave; attribute vec4 aBone; attribute vec4 aRand;
varying vec3 vColor; varying float vAlpha;
vec3 rotY(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
vec3 rotX(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(p.x, c*p.y - s*p.z, s*p.y + c*p.z); }
void main(){
  float t = uTime;
  vec3 pB = aBrain * (1.0 + 0.025*sin(t*1.3 + aRand.y*6.2831));
  pB = rotX(rotY(pB, t*0.2), -0.15);

  float x = (aWave.x - 0.5) * 10.0, ch = aWave.y, sp = t*1.4;
  float sig = 0.20*sin(x*2.3 + sp*2.0 + ch*1.9) + 0.11*sin(x*5.7 - sp*2.6 + ch*0.7) + 0.05*sin(x*12.0 + sp*4.0 + ch*3.1);
  float burst = pow(0.5 + 0.5*sin(x*0.7 - sp*0.8 + ch*2.3), 6.0);
  float emg = step(0.5, fract(ch*0.5)) * burst * 0.38 * sin(x*46.0 + sp*18.0 + aRand.z*6.2831);
  vec3 pW = vec3(x, (ch - 3.5)*0.48 + sig + emg, (aWave.z - 0.5)*0.12 + sin(x*0.45 + ch*0.8)*0.6);
  pW = rotX(rotY(pW, -0.3), 0.12);

  vec3 ja = uJoints[int(aBone.x + 0.5)], jb = uJoints[int(aBone.y + 0.5)];
  vec3 pS = mix(ja, jb, aBone.z) + normalize(aRand.xyz - 0.5 + 0.0001) * abs(aBone.w);

  vec3 pC = aChip.xyz + vec3(0.0, 0.0, 0.05*sin(t*1.5 + aChip.x*1.3));
  pC = rotY(rotX(pC, -0.95 + 0.06*sin(t*0.4)), 0.35*sin(t*0.22));

  vec3 pG = rotX(rotY(aGalaxy, t*0.12/(0.35 + length(aGalaxy.xz)*0.3)), 0.5);

  vec3 p = pB*uW[0] + pW*uW[1] + pS*uW[2] + pC*uW[3] + pG*uW[4];
  float pure = max(max(max(uW[0], uW[1]), max(uW[2], uW[3])), uW[4]);
  float chaos = (1.0 - pure)*2.8 + min(abs(uVel), 3.0)*0.08;
  p += (aRand.xyz - 0.5) * chaos * vec3(1.7, 1.1, 1.7);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float marker = step(aBone.w, 0.0) * uW[2];
  float trace = step(0.0, aChip.w);
  float seed = floor(aChip.w), along = fract(aChip.w);
  float pulse = trace * smoothstep(0.09, 0.0, abs(along - fract(t*0.45 + seed*0.173))) * uW[3];
  float tw = pow(0.5 + 0.5*sin(t*2.2 + aRand.w*91.0), 24.0);

  gl_PointSize = 1.55 * uSize * (0.45 + aRand.x*0.9) * (1.0 + marker*1.8 + pulse*1.2) * uPR / -mv.z;

  float m = aRand.z;
  vec3 col = mix(uC[0], uC[1], m)*uW[0]
           + mix(uC[2], uC[3], fract(ch*0.37 + m*0.2))*uW[1]
           + mix(uC[4], uC[5], step(aBone.w, 0.0))*uW[2]
           + mix(uC[6], uC[7], trace)*uW[3]
           + mix(uC[8], uC[9], m)*uW[4];
  vColor = col * (0.75 + tw*1.6 + marker*1.0 + pulse*2.4);
  vAlpha = (0.28 + aRand.y*0.45) * uDim;
}`;

const fragmentShader = /* glsl */`
varying vec3 vColor; varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float core = smoothstep(0.42, 0.0, d);
  float halo = pow(1.0 - d, 2.6) * 0.42;
  gl_FragColor = vec4(vColor, (core + halo) * vAlpha);
}`;

// ---------------------------------------------------------------- scene
export function createScene(canvas) {
  const isMobile = window.matchMedia('(max-width: 820px)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  } catch (e) { return null; }
  const DPR = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 1.75);
  renderer.setPixelRatio(DPR);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x05060f, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0, 9);

  const COUNT = isMobile ? 6500 : 14000;
  const pos = new Float32Array(COUNT * 3);
  const aBrain = new Float32Array(COUNT * 3), aChip = new Float32Array(COUNT * 4), aGalaxy = new Float32Array(COUNT * 3);
  const aWave = new Float32Array(COUNT * 3), aBone = new Float32Array(COUNT * 4), aRand = new Float32Array(COUNT * 4);
  const chipPoint = buildChip();
  for (let i = 0; i < COUNT; i++) {
    aBrain.set(brainPoint(), i * 3);
    const c = chipPoint(); aChip.set([c[0] * 1.35, c[1] * 1.35, c[2], c[3]], i * 4);
    aGalaxy.set(galaxyPoint(i), i * 3);
    aWave.set([rand(), Math.floor(rand() * 8), rand()], i * 3);
    aBone.set(skeletonAssign(i), i * 4);
    aRand.set([rand(), rand(), rand(), rand()], i * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aBrain', new THREE.BufferAttribute(aBrain, 3));
  geo.setAttribute('aChip', new THREE.BufferAttribute(aChip, 4));
  geo.setAttribute('aGalaxy', new THREE.BufferAttribute(aGalaxy, 3));
  geo.setAttribute('aWave', new THREE.BufferAttribute(aWave, 3));
  geo.setAttribute('aBone', new THREE.BufferAttribute(aBone, 4));
  geo.setAttribute('aRand', new THREE.BufferAttribute(aRand, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);

  const joints = Array.from({ length: 18 }, () => new THREE.Vector3());
  const hex = h => new THREE.Color(h);
  const uniforms = {
    uTime: { value: 0 }, uW: { value: [1, 0, 0, 0, 0] }, uJoints: { value: joints },
    uC: { value: [hex('#8b5cf6'), hex('#22d3ee'), hex('#2dd4bf'), hex('#38bdf8'), hex('#60a5fa'), hex('#f8fafc'),
                  hex('#7c3aed'), hex('#fbbf24'), hex('#a78bfa'), hex('#f472b6')] },
    uSize: { value: isMobile ? 34 : 30 }, uPR: { value: DPR }, uVel: { value: 0 }, uDim: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(geo, mat);
  scene.add(points);

  // background dust
  const DUST = isMobile ? 500 : 1400;
  const dpos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) dpos.set([(rand() - .5) * 40, (rand() - .5) * 24, -rand() * 20 - 2], i * 3);
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  const g = dot.getContext('2d'), grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ size: 0.09, map: new THREE.CanvasTexture(dot), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x7dd3fc }));
  scene.add(dust);


  // state
  const weights = [1, 0, 0, 0, 0];
  let target = 0;
  const layout = { x: 0, y: 0, s: 1, dim: 1 }, goal = { x: 0, y: 0, s: 1, dim: 1 };
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  let vel = 0, scrollY = 0;
  window.addEventListener('pointermove', e => { mouse.tx = e.clientX / window.innerWidth - 0.5; mouse.ty = e.clientY / window.innerHeight - 0.5; }, { passive: true });

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  const clock = new THREE.Clock();
  let time = 0;
  renderer.setAnimationLoop(() => {
    if (document.hidden) return;
    const raw = Math.min(clock.getDelta(), 0.25), dt = Math.min(raw, 0.05);
    time += dt * (reduced ? 0.35 : 1);
    uniforms.uTime.value = time;
    // morph weights toward the target formation
    const k = 1 - Math.exp(-raw * 2.4);
    let sum = 0;
    for (let i = 0; i < 5; i++) { weights[i] += ((i === target ? 1 : 0) - weights[i]) * k; sum += weights[i]; }
    for (let i = 0; i < 5; i++) uniforms.uW.value[i] = weights[i] / sum;
    if (weights[2] > 0.001) updateJoints(joints, time);
    // layout + camera
    const kl = 1 - Math.exp(-raw * 2.0);
    for (const key of ['x', 'y', 's', 'dim']) layout[key] += (goal[key] - layout[key]) * kl;
    points.position.set(layout.x, layout.y, 0);
    points.scale.setScalar(layout.s);
    uniforms.uDim.value = layout.dim;
    vel += (0 - vel) * 0.08;
    uniforms.uVel.value = vel;
    mouse.x += (mouse.tx - mouse.x) * 0.05; mouse.y += (mouse.ty - mouse.y) * 0.05;
    camera.position.x = mouse.x * 1.4; camera.position.y = -mouse.y * 0.9;
    camera.lookAt(0, 0, 0);
    dust.position.y = scrollY * 0.0015; dust.rotation.z = time * 0.01;
    renderer.render(scene, camera);
  });

  return {
    setLayout(l) {
      target = l.f;
      goal.x = isMobile ? 0 : l.x; goal.y = isMobile ? (l.my ?? 0) : l.y;
      goal.s = isMobile ? l.s * 0.72 : l.s; goal.dim = isMobile ? Math.min(1, l.dim * 1.3) * 0.85 : l.dim;
    },
    setVelocity(v) { vel = Math.max(-40, Math.min(40, v)); },
    setScroll(y) { scrollY = y; },
  };
}
