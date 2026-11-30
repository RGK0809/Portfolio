// The stage: one persistent WebGL scene behind the page with three realistic forms rendered
// as luminous ink stipple — dot size follows real 3D lighting, so the pattern reshapes as the
// cursor moves the key light. Objects dissolve into one another as the reader scrolls.
//   brain  — procedurally modelled cortex (gyri/sulci from layered noise), cerebellum, stem
//   body   — rigged human figure with real motion-capture clips, glowing joint markers, trails
//   chip   — microcontroller on a circuit board: pins, routed traces, passives, vias
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

// cortex: hemispheres split by the longitudinal fissure, flattened base, folds from layered |noise|
const BRAIN = /* glsl */`
vec3 shape(vec3 p0){
  vec3 d = normalize(p0);
  float side = d.x >= 0.0 ? 1.0 : -1.0;
  vec3 q = d * vec3(0.8, 0.74, 1.05);
  if (q.y < -0.22) q.y = -0.22 + (q.y + 0.22) * 0.5;
  float fiss = exp(-pow(d.x * 10.0, 2.0)) * smoothstep(-0.35, 0.5, d.y);
  q.x += side * 0.045;
  q *= 1.0 - fiss * 0.22;
  vec3 w = d + 0.22 * vec3(snoise(d * 1.7 + 4.0), snoise(d * 1.7 + 9.0), snoise(d * 1.7 + 13.0));   // domain warp → convoluted gyri
  float folds = 0.0, a = 0.55, f = 3.4;
  for (int i = 0; i < 3; i++) { folds += a * smoothstep(0.0, 0.26, abs(snoise(w * f + vec3(side * 3.1, 0.0, 0.0)))); f *= 2.1; a *= 0.46; }
  float lateral = exp(-pow((d.y + 0.05) * 7.0, 2.0)) * smoothstep(0.2, 0.7, abs(d.x)) * smoothstep(-0.3, 0.4, d.z); // Sylvian fissure
  return q * (1.0 + folds * 0.075 * (1.0 - fiss) - lateral * 0.05);
}`;

// cerebellum: fine horizontal folia
const CEREBELLUM = /* glsl */`
vec3 shape(vec3 p0){
  vec3 d = normalize(p0);
  vec3 q = d * vec3(1.0, 0.62, 0.78);
  float folia = smoothstep(0.0, 0.5, abs(sin(d.y * 26.0 + snoise(d * 3.0) * 1.6)));
  return q * (1.0 + folia * 0.035) * length(p0);
}`;

const FRAG_PARS = /* glsl */`
varying vec3 vObj;
uniform float uDot, uReveal, uTime, uFade;
uniform vec3 uDark, uLight, uHot, uRim;
float sh3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(sh3(i), sh3(i+vec3(1,0,0)), f.x), mix(sh3(i+vec3(0,1,0)), sh3(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(sh3(i+vec3(0,0,1)), sh3(i+vec3(1,0,1)), f.x), mix(sh3(i+vec3(0,1,1)), sh3(i+vec3(1,1,1)), f.x), f.y), f.z); }`;

const FRAG_STIPPLE = /* glsl */`
{
  vec3 V = normalize(vViewPosition);
  float fres = pow(1.0 - clamp(abs(dot(normal, V)), 0.0, 1.0), 2.2);
  float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
  float edge = uReveal * 1.2 - vn3(vObj * 2.4 + uTime * 0.12) - 0.05;
  if (edge < 0.0) discard;                                              // dissolve in/out
  vec2 g = fract(gl_FragCoord.xy / uDot) - 0.5;
  float r = clamp(pow(clamp(lum + fres * 0.4, 0.0, 1.0), 0.72) * 0.62, 0.05, 0.64);
  float mask = smoothstep(r, r - 0.16, length(g));
  vec3 ink = mix(uDark, uLight, smoothstep(0.06, 0.78, lum));
  ink = mix(ink, uRim, fres * 0.8);
  ink = mix(ink, uHot, smoothstep(0.93, 1.15, lum) * 0.85);
  ink = mix(uHot * 1.2, ink, smoothstep(0.0, 0.07, edge));              // coral glow on the dissolve front
  float base = 0.06 + lum * 0.1;
  gl_FragColor = vec4(ink, max(mask, base) * uFade);
}`;

const v3 = hex => { const c = parseInt(hex.slice(1), 16); return new THREE.Vector3(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255); };

export function initStage(canvas) {
  const isMobile = window.matchMedia('(max-width: 820px)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, 9);
  const key = new THREE.DirectionalLight(0xffffff, 3.2); key.position.set(3, 3, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 1.6); rim.position.set(-4, 1, -4); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x223333, 0.25));

  const shared = { uTime: { value: 0 } };
  const palette = { uDark: { value: v3('#1d5556') }, uLight: { value: v3('#eef4ef') }, uHot: { value: v3('#ff7a59') }, uRim: { value: v3('#5eead4') } };
  const dot = { value: (isMobile ? 4.6 : 5.6) * DPR };

  function stipple(groupU, displace, opts = {}) {
    const m = new THREE.MeshStandardMaterial({ color: opts.color ?? 0xffffff, roughness: opts.roughness ?? 0.55, metalness: 0, transparent: true });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, palette, shared, { uDot: dot, uReveal: groupU.reveal, uFade: groupU.fade });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;\n' + (displace ? NOISE + displace : ''));
      if (displace) {
        sh.vertexShader = sh.vertexShader
          .replace('#include <beginnormal_vertex>', `
            vec3 p0 = position;
            vec3 t0 = normalize(cross(normal, abs(normal.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
            vec3 b0 = normalize(cross(normal, t0));
            vec3 d0 = shape(p0);
            vec3 objectNormal = normalize(cross(shape(p0 + t0 * 0.006) - d0, shape(p0 + b0 * 0.006) - d0));`)
          .replace('#include <begin_vertex>', 'vec3 transformed = d0; vObj = position;');
      } else {
        sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
      }
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
        .replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\n' + FRAG_STIPPLE);
    };
    return m;
  }

  const objects = {};
  const mkGroup = name => { const g = new THREE.Group(); g.visible = false; scene.add(g);
    const u = { reveal: { value: 0 }, fade: { value: 1 } }; objects[name] = { group: g, u, target: 0, ready: false }; return objects[name]; };

  // ---------------------------------------------------------------- brain
  {
    const o = mkGroup('brain');
    const seg = isMobile ? [180, 130] : [280, 200];
    const cortex = new THREE.Mesh(new THREE.SphereGeometry(1, seg[0], seg[1]), stipple(o.u, BRAIN));
    const cb = new THREE.Mesh(new THREE.SphereGeometry(0.44, isMobile ? 90 : 140, isMobile ? 70 : 100), stipple(o.u, CEREBELLUM));
    cb.position.set(0, -0.42, -0.66); cb.rotation.x = 0.35;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.09, 0.75, 40, 8), stipple(o.u, null));
    stem.position.set(0, -0.72, -0.32); stem.rotation.x = 0.35;
    o.group.add(cortex, cb, stem);
    o.group.scale.setScalar(1.45);
    o.ready = true;
  }

  // ---------------------------------------------------------------- chip
  {
    const o = mkGroup('chip');
    const board = new THREE.Mesh(new RoundedBoxGeometry(4.4, 0.09, 3.3, 4, 0.04), stipple(o.u, null, { roughness: 0.9, color: 0x2c4c4c }));
    const body = new THREE.Mesh(new RoundedBoxGeometry(1.25, 0.2, 1.25, 5, 0.05), stipple(o.u, null, { roughness: 0.35, color: 0x5a7a78 }));
    body.position.y = 0.15;
    const die = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.04, 0.62, 3, 0.015), stipple(o.u, null, { roughness: 0.2 }));
    die.position.y = 0.27;
    o.group.add(board, body, die);
    const pinGeo = new THREE.BoxGeometry(0.05, 0.035, 0.2), pinMat = stipple(o.u, null, { roughness: 0.25 });
    const pins = new THREE.InstancedMesh(pinGeo, pinMat, 48), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1);
    let k = 0;
    for (let side = 0; side < 4; side++) for (let i = 0; i < 12; i++) {
      const t = -0.5 + (i + 0.5) / 12, a = side * Math.PI / 2;
      const off = new THREE.Vector3(t * 1.1, 0.08, 0.72).applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a); m4.compose(off, q, s); pins.setMatrixAt(k++, m4);
    }
    o.group.add(pins);
    // routed traces (Manhattan paths out of each pin row) + vias + passives
    const segs = [], vias = [];
    for (let side = 0; side < 4; side++) for (let i = 0; i < 12; i += 1) {
      if (Math.random() < 0.25) continue;
      const t = -0.5 + (i + 0.5) / 12, a = side * Math.PI / 2, R = new THREE.Vector3(0, 1, 0);
      const pts = [[t * 1.1, 0.84], [t * 1.1, 0.84 + 0.2 + Math.random() * 0.5]];
      const turn = (Math.random() - 0.5) * 0.9; pts.push([pts[1][0] + turn, pts[1][1] + Math.abs(turn)]);
      pts.push([pts[2][0], pts[2][1] + 0.15 + Math.random() * 0.45]);
      const world = pts.map(([x, z]) => new THREE.Vector3(x, 0.055, z).applyAxisAngle(R, a));
      for (let j = 1; j < world.length; j++) segs.push([world[j - 1], world[j]]);
      vias.push(world[world.length - 1]);
    }
    const tr = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.018, 0.032), stipple(o.u, null, { roughness: 0.3 }), segs.length);
    segs.forEach(([a, b], i) => {
      const mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b);
      q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), b.clone().sub(a).normalize());
      m4.compose(mid, q, new THREE.Vector3(len + 0.03, 1, 1)); tr.setMatrixAt(i, m4);
    });
    o.group.add(tr);
    const via = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16), stipple(o.u, null, { roughness: 0.25 }), vias.length);
    vias.forEach((p, i) => { m4.makeTranslation(p.x, 0.06, p.z); via.setMatrixAt(i, m4); });
    o.group.add(via);
    const caps = new THREE.InstancedMesh(new RoundedBoxGeometry(0.22, 0.12, 0.12, 2, 0.02), stipple(o.u, null, { roughness: 0.4 }), 16);
    for (let i = 0; i < 16; i++) {
      const ang = Math.random() * Math.PI * 2, rad = 1.25 + Math.random() * 0.8;
      m4.compose(new THREE.Vector3(Math.cos(ang) * rad * 1.3, 0.1, Math.sin(ang) * rad), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 3), s);
      caps.setMatrixAt(i, m4);
    }
    o.group.add(caps);
    o.group.rotation.x = 0.85;
    o.group.scale.setScalar(1.0);
    o.ready = true;
  }

  // ---------------------------------------------------------------- body (rigged figure, real mocap clips)
  const MARK = ['Head', 'Neck', 'Spine2', 'Hips', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand',
    'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'LeftShoulder', 'RightShoulder'];
  const TRAIL = ['Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'];
  const bodyO = mkGroup('body');
  let mixer = null, actions = {}, bones = [], markerMesh = null, halos = null, trails = [];
  new GLTFLoader().load('https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/models/gltf/Xbot.glb', gltf => {
    const model = gltf.scene;
    model.traverse(n => { if (n.isMesh) { n.material = stipple(bodyO.u, null, { roughness: 0.45 }); n.frustumCulled = false; } });
    model.position.y = -0.95;
    bodyO.group.add(model);
    mixer = new THREE.AnimationMixer(model);
    gltf.animations.forEach(c => { actions[c.name] = mixer.clipAction(c); });
    ['idle', 'walk', 'run'].forEach(n => { if (actions[n]) { actions[n].play(); actions[n].setEffectiveWeight(n === 'run' ? 1 : 0); } });
    const find = n => model.getObjectByName('mixamorig' + n) || model.getObjectByName('mixamorig:' + n);
    bones = MARK.map(find).filter(Boolean);
    markerMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 12, 12), new THREE.MeshBasicMaterial({ color: 0xff7a59, transparent: true, depthTest: false }), bones.length);
    markerMesh.frustumCulled = false; markerMesh.renderOrder = 10;     // markers read through the body, like a mocap viewer
    const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,122,89,0.95)'); gr.addColorStop(0.35, 'rgba(255,122,89,0.25)'); gr.addColorStop(1, 'rgba(255,122,89,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bones.length * 3), 3));
    halos = new THREE.Points(hg, new THREE.PointsMaterial({ size: 0.26, map: dotTex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
    halos.frustumCulled = false; halos.renderOrder = 11;
    bodyO.group.add(markerMesh, halos);
    trails = TRAIL.map(find).filter(Boolean).map(b => {
      const N = 70, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
      line.frustumCulled = false; line.renderOrder = 9; bodyO.group.add(line);   // trails live in body space
      return { b, N, pos, col, g, line, hist: [] };
    });
    bodyO.ready = true;
  });
  bodyO.group.scale.setScalar(1.75);

  // ---------------------------------------------------------------- state, cursor, layout
  const goal = { x: 0, y: 0, s: 1, dim: 1 }, cur = { x: 0, y: 0, s: 1, dim: 1 };
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener('pointermove', e => { mouse.tx = e.clientX / window.innerWidth * 2 - 1; mouse.ty = -(e.clientY / window.innerHeight * 2 - 1); }, { passive: true });
  let vel = 0, time = 0, spin = 0, visible = true;

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  const tmp = new THREE.Vector3(), m4 = new THREE.Matrix4(), inv = new THREE.Matrix4();
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (!visible || document.hidden) return;
    time += dt * (reduced ? 0.3 : 1);
    shared.uTime.value = time;
    vel *= 0.92;
    mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 3); mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 3);
    // the key light follows the cursor → the stipple pattern re-shades live
    key.position.set(mouse.x * 7, mouse.y * 5 + 1.5, 5);
    for (const k of ['x', 'y', 's', 'dim']) cur[k] += (goal[k] - cur[k]) * Math.min(1, dt * 2.4);
    spin += dt * (0.18 + Math.min(2.5, Math.abs(vel)) * 0.9);

    for (const [name, o] of Object.entries(objects)) {
      o.u.reveal.value += ((o.target ? 1 : 0) - o.u.reveal.value) * Math.min(1, dt * 2.2);
      o.u.fade.value = cur.dim;
      o.group.visible = o.ready && o.u.reveal.value > 0.01;
      if (!o.group.visible) continue;
      o.group.position.set(cur.x + mouse.x * 0.25, cur.y + mouse.y * 0.15, 0);
      const s = (name === 'brain' ? 1.45 : name === 'body' ? 1.75 : 0.7) * cur.s;
      o.group.scale.setScalar(s);
      if (name === 'brain') o.group.rotation.set(0.15 - mouse.y * 0.25, spin + mouse.x * 0.6, 0);
      if (name === 'chip') o.group.rotation.set(0.62 - mouse.y * 0.3, spin * 0.5 + mouse.x * 0.5, 0.08);
      if (name === 'body') o.group.rotation.set(-mouse.y * 0.1, -0.6 + Math.sin(time * 0.25) * 0.5 + mouse.x * 0.7, 0);
    }

    if (mixer && objects.body.group.visible) {
      // scroll speed blends idle → walk → run, and speeds the clip up
      const sp = Math.min(1, Math.abs(vel) / 1.2);
      const wIdle = reduced ? 1 : 0, wWalk = reduced ? 0 : 0.2 * (1 - sp), wRun = reduced ? 0 : 1 - wWalk;
      actions.idle?.setEffectiveWeight(wIdle); actions.walk?.setEffectiveWeight(wWalk); actions.run?.setEffectiveWeight(wRun);
      mixer.timeScale = reduced ? 0.4 : 0.85 + sp * 0.8;
      mixer.update(dt);
      objects.body.group.updateMatrixWorld(true);
      inv.copy(objects.body.group.matrixWorld).invert();
      const hp = halos.geometry.attributes.position.array;
      bones.forEach((b, i) => {
        b.getWorldPosition(tmp); tmp.applyMatrix4(inv);
        m4.makeTranslation(tmp.x, tmp.y, tmp.z); markerMesh.setMatrixAt(i, m4); hp.set([tmp.x, tmp.y, tmp.z], i * 3);
      });
      markerMesh.instanceMatrix.needsUpdate = true; halos.geometry.attributes.position.needsUpdate = true;
      const r = objects.body.u.reveal.value * cur.dim;
      markerMesh.material.opacity = r; halos.material.opacity = r;
      trails.forEach(t => {
        t.b.getWorldPosition(tmp); tmp.applyMatrix4(inv); t.hist.unshift(tmp.clone()); if (t.hist.length > t.N) t.hist.pop();
        for (let i = 0; i < t.N; i++) {
          const v = t.hist[Math.min(i, t.hist.length - 1)], f = Math.pow(1 - i / t.N, 1.7) * r;
          t.pos.set([v.x, v.y, v.z], i * 3); t.col.set([1.0 * f, 0.48 * f, 0.35 * f], i * 3);
        }
        t.g.attributes.position.needsUpdate = true; t.g.attributes.color.needsUpdate = true;
        t.line.visible = r > 0.02;
      });
    } else trails.forEach(t => { t.line.visible = false; t.hist.length = 0; });

    renderer.render(scene, camera);
  });

  return {
    show(name, layout) {
      for (const [n, o] of Object.entries(objects)) o.target = n === name ? 1 : 0;
      if (layout) {
        goal.x = isMobile ? 0 : layout.x; goal.y = isMobile ? (layout.my ?? 0.6) : layout.y;
        goal.s = isMobile ? layout.s * 0.72 : layout.s; goal.dim = isMobile ? Math.min(layout.dim, 0.55) : layout.dim;
      }
    },
    setVelocity(v) { vel = Math.max(-3, Math.min(3, v / 12)); },
    setVisible(v) { visible = v; },
  };
}
