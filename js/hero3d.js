// Opening scene: the anatomical brain on near-black, lit like a studio object, with neurons that
// fire in cascades across the cortex and a slow field of particles around it. Turns with the mouse;
// scrolling away lifts it toward the camera and fades it out.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { cortexGeometry, cerebellumGeometry } from './lab.js?v=38';

const POINT_VS = `
  attribute float aGlow; attribute float aSize;
  uniform float uPR; uniform float uScale;
  varying float vGlow;
  void main() {
    vGlow = aGlow;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPR * uScale * (0.45 + aGlow * 1.9) / -mv.z;
  }`;
const POINT_FS = `
  uniform vec3 uColor; uniform vec3 uHot; uniform float uBase;
  varying float vGlow;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d); a *= a;
    vec3 c = mix(uColor, uHot, clamp(vGlow, 0.0, 1.0));
    gl_FragColor = vec4(c, a * (uBase + vGlow * 1.2));
  }`;

export function initHero3D(container, { reduced = false } = {}) {
  const isMobile = window.matchMedia('(max-width: 820px)').matches;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  const PR = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(PR);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, 6.4);
  const key = new THREE.DirectionalLight(0xffe4d6, 2.3); key.position.set(3, 3, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x6f86ff, 3.4); rim.position.set(-4, 1.5, -3); scene.add(rim);
  const warm = new THREE.DirectionalLight(0xff6a5a, 0.9); warm.position.set(4, -2, -2); scene.add(warm);

  // ---- brain
  const tissue = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.52, metalness: 0, clearcoat: 0.45, clearcoatRoughness: 0.38,
    sheen: 0.7, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffd0c4), envMapIntensity: 0.55 });
  const cortexGeo = cortexGeometry(isMobile ? 64 : 96);
  const cortex = new THREE.Mesh(cortexGeo, tissue);
  const cb = new THREE.Mesh(cerebellumGeometry(isMobile ? 36 : 52), tissue); cb.position.set(0, -0.3, -0.6); cb.rotation.x = 0.28;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.42, 32), new THREE.MeshPhysicalMaterial({ color: 0xd9ab9f, roughness: 0.6, sheen: 0.5, sheenColor: new THREE.Color(0xffd0c4) }));
  stem.position.set(0, -0.42, -0.3); stem.rotation.x = 0.42;
  const brain = new THREE.Group(); brain.add(cortex, cb, stem);
  const rig = new THREE.Group(); rig.add(brain); scene.add(rig);
  brain.scale.setScalar(isMobile ? 0.95 : 1.02);

  // ---- neurons: points on the cortical surface that flash when a spike reaches them
  const N = isMobile ? 380 : 620, pos = cortexGeo.attributes.position, nor = cortexGeo.attributes.normal;
  const nPos = new Float32Array(N * 3), nGlow = new Float32Array(N), nSize = new Float32Array(N);
  const v = new THREE.Vector3(), nv = new THREE.Vector3();
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) {
    const k = Math.floor(rnd() * pos.count);
    v.fromBufferAttribute(pos, k); nv.fromBufferAttribute(nor, k);
    v.addScaledVector(nv, 0.012);
    nPos.set([v.x, v.y, v.z], i * 3); nSize[i] = 34 + rnd() * 30;
  }
  const neighbours = [];
  for (let i = 0; i < N; i++) {
    const d = [];
    for (let j = 0; j < N; j++) if (j !== i) { const dx = nPos[i * 3] - nPos[j * 3], dy = nPos[i * 3 + 1] - nPos[j * 3 + 1], dz = nPos[i * 3 + 2] - nPos[j * 3 + 2]; d.push([dx * dx + dy * dy + dz * dz, j]); }
    d.sort((a, b) => a[0] - b[0]); neighbours.push(d.slice(0, 5).map(x => x[1]));
  }
  const ptMat = (color, hot, base, blending = THREE.AdditiveBlending) => new THREE.ShaderMaterial({ vertexShader: POINT_VS, fragmentShader: POINT_FS, transparent: true, depthWrite: false, blending,
    uniforms: { uPR: { value: PR }, uScale: { value: 1 }, uColor: { value: new THREE.Color(color) }, uHot: { value: new THREE.Color(hot) }, uBase: { value: base } } });
  const nGeo = new THREE.BufferGeometry();
  nGeo.setAttribute('position', new THREE.BufferAttribute(nPos, 3));
  nGeo.setAttribute('aGlow', new THREE.BufferAttribute(nGlow, 1));
  nGeo.setAttribute('aSize', new THREE.BufferAttribute(nSize, 1));
  const neurons = new THREE.Points(nGeo, ptMat(0x6a82ff, 0x1f3dff, 0.3, THREE.NormalBlending));
  brain.add(neurons);

  // spikes travel neuron -> neighbour and can trigger the next one (cascades)
  const MAXS = 90;
  const sPos = new Float32Array(MAXS * 3), sGlow = new Float32Array(MAXS), sSize = new Float32Array(MAXS).fill(46);
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('aGlow', new THREE.BufferAttribute(sGlow, 1));
  sGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  const spikePts = new THREE.Points(sGeo, ptMat(0x3d59ff, 0x2440ff, 0.55, THREE.NormalBlending)); brain.add(spikePts);
  const lPos = new Float32Array(MAXS * 6), lCol = new Float32Array(MAXS * 6);
  const lGeo = new THREE.BufferGeometry();
  lGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
  lGeo.setAttribute('color', new THREE.BufferAttribute(lCol, 3));
  const axons = new THREE.LineSegments(lGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
  brain.add(axons);
  const spikes = [];
  const fire = (a, gen) => { if (spikes.length >= MAXS) return; const nb = neighbours[a]; spikes.push({ a, b: nb[Math.floor(Math.random() * nb.length)], t: 0, gen }); };

  // ---- particle field around the brain
  const D = isMobile ? 900 : 1800, dPos = new Float32Array(D * 3), dGlow = new Float32Array(D), dSize = new Float32Array(D);
  for (let i = 0; i < D; i++) {
    const r = 2.2 + Math.pow(rnd(), 0.7) * 3.6, th = rnd() * Math.PI * 2, ph = Math.acos(2 * rnd() - 1);
    dPos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.7, r * Math.sin(ph) * Math.sin(th)], i * 3);
    dGlow[i] = rnd() * 0.35; dSize[i] = 10 + rnd() * 18;
  }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dGeo.setAttribute('aGlow', new THREE.BufferAttribute(dGlow, 1));
  dGeo.setAttribute('aSize', new THREE.BufferAttribute(dSize, 1));
  const dust = new THREE.Points(dGeo, ptMat(0x9aa8ff, 0xffffff, 0.34)); scene.add(dust);

  // ---- interaction, sizing, loop
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', e => { mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = -(e.clientY / innerHeight * 2 - 1); }, { passive: true });
  let progress = 0, sp = 0, visible = true, time = 0, spawn = 0, baseZ = 6.4;
  const resize = () => {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    baseZ = Math.max(6.4, 1.4 / (Math.tan(THREE.MathUtils.degToRad(16)) * camera.aspect));   // keep the brain inside narrow screens
    const s = h / 900; neurons.material.uniforms.uScale.value = spikePts.material.uniforms.uScale.value = dust.material.uniforms.uScale.value = Math.max(0.6, s);
  };
  resize(); addEventListener('resize', resize);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(container);

  const clock = new THREE.Clock(), A = new THREE.Vector3(), Bv = new THREE.Vector3();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!visible || document.hidden) return;
    time += reduced ? dt * 0.2 : dt;
    mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 2.5); mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 2.5);
    sp += (progress - sp) * Math.min(1, dt * 6);

    rig.rotation.y = time * 0.12 + mouse.x * 0.6 - 0.5;
    rig.rotation.x = 0.12 - mouse.y * 0.28 + sp * 0.35;
    rig.position.y = sp * 0.9;
    camera.position.z = baseZ - sp * 2.2;
    dust.rotation.y = time * 0.025 + mouse.x * 0.18; dust.rotation.x = mouse.y * 0.08;
    key.position.set(3 + mouse.x * 3, 3 + mouse.y * 2, 4);

    // firing: steady trickle of new spikes, cascades continue from where a spike lands
    if (!reduced) { spawn += dt * 22; while (spawn > 1) { spawn -= 1; fire(Math.floor(Math.random() * N), 0); } }
    for (let i = 0; i < N; i++) nGlow[i] *= Math.exp(-dt * 2.6);
    let k = 0;
    for (let i = spikes.length - 1; i >= 0; i--) {
      const s = spikes[i]; s.t += dt / 0.32;
      if (s.t >= 1) { nGlow[s.b] = 1; spikes.splice(i, 1); if (s.gen < 7 && Math.random() < 0.8) fire(s.b, s.gen + 1); if (s.gen < 3 && Math.random() < 0.25) fire(s.b, s.gen + 1); }
    }
    for (const s of spikes) {
      A.fromArray(nPos, s.a * 3); Bv.fromArray(nPos, s.b * 3);
      const x = A.x + (Bv.x - A.x) * s.t, y = A.y + (Bv.y - A.y) * s.t, z = A.z + (Bv.z - A.z) * s.t;
      sPos[k * 3] = x; sPos[k * 3 + 1] = y; sPos[k * 3 + 2] = z; sGlow[k] = 1;
      lPos.set([A.x, A.y, A.z, x, y, z], k * 6);
      lCol.set([0.42, 0.5, 1, 0.12, 0.24, 1], k * 6);
      k++;
    }
    for (let i = k; i < MAXS; i++) { sGlow[i] = 0; sPos[i * 3 + 1] = 999; lPos.fill(0, i * 6, i * 6 + 6); }
    nGeo.attributes.aGlow.needsUpdate = true;
    sGeo.attributes.position.needsUpdate = true; sGeo.attributes.aGlow.needsUpdate = true;
    lGeo.attributes.position.needsUpdate = true; lGeo.attributes.color.needsUpdate = true;
    lGeo.setDrawRange(0, k * 2);

    renderer.render(scene, camera);
  });

  return { setProgress(p) { progress = p; } };
}
