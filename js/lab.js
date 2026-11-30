// Motion lab: a procedural walking skeleton tracked by 18 markers inside a capture volume,
// with fading marker trails, a polar floor grid and four "cameras" — drag to orbit.
import * as THREE from 'three';

const BONES = [[0, 1], [1, 2], [2, 3], [1, 4], [4, 5], [5, 6], [1, 7], [7, 8], [8, 9], [0, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [12, 16], [15, 17], [4, 7], [10, 13]];
const TRAILED = [3, 6, 9, 12, 15, 0];            // head, wrists, ankles, pelvis
const TRAIL_LEN = 110;
const SIGNAL = new THREE.Color('#ffffff');      // markers + trails (paper-white on the blueprint)
const BONE = new THREE.Color('#eeeae1');

function pose(J, t) {
  // gait cycle in body space (y up, z forward), then placed on a circular path
  const ph = t * 2.6, bob = 0.03 * Math.cos(2 * ph);
  const P = new Array(18);
  P[0] = [0, 0.95 + bob, 0]; P[1] = [0, 1.47 + bob, 0.03]; P[2] = [0, 1.63 + bob, 0.05]; P[3] = [0, 1.8 + bob, 0.07];
  const leg = (h, k, a, toe, x, phase) => {
    const th = 0.45 * Math.sin(phase), kf = 0.12 + 0.7 * Math.pow(Math.max(0, Math.cos(phase + 0.5)), 1.5);
    const hip = [x, 0.95 + bob, 0], knee = [x, hip[1] - 0.47 * Math.cos(th), 0.47 * Math.sin(th)];
    const a2 = th - kf, ank = [x, knee[1] - 0.45 * Math.cos(a2), knee[2] + 0.45 * Math.sin(a2)];
    P[h] = hip; P[k] = knee; P[a] = ank; P[toe] = [x, Math.max(0.02, ank[1] - 0.04), ank[2] + 0.17];
  };
  leg(10, 11, 12, 16, -0.16, ph); leg(13, 14, 15, 17, 0.16, ph + Math.PI);
  const arm = (s, e, w, x, phase) => {
    const a = -0.4 * Math.sin(phase), f = 0.25 + 0.25 * Math.max(0, -Math.sin(phase));
    const sh = [x, 1.49 + bob, 0.03], el = [x * 1.08, sh[1] - 0.29 * Math.cos(a), sh[2] + 0.29 * Math.sin(a)];
    P[s] = sh; P[e] = el; P[w] = [x * 1.12, el[1] - 0.27 * Math.cos(a + f), el[2] + 0.27 * Math.sin(a + f)];
  };
  arm(4, 5, 6, -0.21, ph); arm(7, 8, 9, 0.21, ph + Math.PI);
  // walk around a circle of radius R
  const R = 1.25, ang = t * 0.42, cx = Math.cos(ang) * R, cz = Math.sin(ang) * R;
  const heading = -ang;                                   // tangent direction
  const c = Math.cos(heading), s = Math.sin(heading);
  for (let i = 0; i < 18; i++) { const [x, y, z] = P[i]; J[i].set(cx + x * c + z * s, y, cz - x * s + z * c); }
}

export function initLab(container, frameEl) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x1b2fd0, 7, 16);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);

  // floor: polar grid + capture-volume outline
  const polar = new THREE.PolarGridHelper(3.2, 16, 8, 64, 0x9aa6f2, 0x5566e4);
  scene.add(polar);
  const vol = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(5, 2.6, 5)), new THREE.LineBasicMaterial({ color: 0x6f7deb }));
  vol.position.y = 1.3; scene.add(vol);
  // four mocap cameras on poles, aimed at the centre
  const camMat = new THREE.MeshBasicMaterial({ color: 0xaab3f5, wireframe: true });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2, x = Math.cos(a) * 3.9, z = Math.sin(a) * 3.9;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.4, 6), camMat); pole.position.set(x, 1.2, z); scene.add(pole);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 4, 1, true), camMat);
    head.position.set(x, 2.45, z); head.lookAt(0, 1, 0); head.rotateX(Math.PI / 2); scene.add(head);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), new THREE.MeshBasicMaterial({ color: SIGNAL }));
    led.position.set(x * 0.96, 2.45, z * 0.96); scene.add(led);
  }

  // skeleton
  const J = Array.from({ length: 18 }, () => new THREE.Vector3());
  const bonePos = new Float32Array(BONES.length * 6);
  const boneGeo = new THREE.BufferGeometry(); boneGeo.setAttribute('position', new THREE.BufferAttribute(bonePos, 3));
  const bones = new THREE.LineSegments(boneGeo, new THREE.LineBasicMaterial({ color: BONE, transparent: true, opacity: 0.85 }));
  scene.add(bones);
  const markers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.034, 12, 12), new THREE.MeshBasicMaterial({ color: SIGNAL }), 18);
  scene.add(markers);
  // soft halo sprites behind markers
  const dot = document.createElement('canvas'); dot.width = dot.height = 64;
  const g = dot.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(0.35, 'rgba(255,255,255,0.22)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const haloGeo = new THREE.BufferGeometry(); haloGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18 * 3), 3));
  const halos = new THREE.Points(haloGeo, new THREE.PointsMaterial({ size: 0.32, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(halos);

  // trails: ring buffers drawn as fading lines
  const trails = TRAILED.map(() => {
    const pos = new Float32Array(TRAIL_LEN * 3), col = new Float32Array(TRAIL_LEN * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(line);
    return { pos, col, geo, hist: [] };
  });

  // camera orbit: scroll + drag
  let orbit = 0.6, dragOffset = 0, dragging = false, lastX = 0, scrollP = 0, inertia = 0;
  container.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; container.setPointerCapture(e.pointerId); });
  container.addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; inertia = dx * 0.006; dragOffset += inertia; });
  const end = () => { dragging = false; };
  container.addEventListener('pointerup', end); container.addEventListener('pointercancel', end);

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  let visible = false, time = 0, frame = 0;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, { rootMargin: '100px' }).observe(container);
  const m4 = new THREE.Matrix4(), clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (!visible || document.hidden) return;
    time += dt * (reduced ? 0.35 : 1);
    frame++;
    pose(J, time);
    BONES.forEach(([a, b], i) => { bonePos.set([J[a].x, J[a].y, J[a].z, J[b].x, J[b].y, J[b].z], i * 6); });
    boneGeo.attributes.position.needsUpdate = true;
    const hp = haloGeo.attributes.position.array;
    J.forEach((v, i) => { m4.makeTranslation(v.x, v.y, v.z); markers.setMatrixAt(i, m4); hp.set([v.x, v.y, v.z], i * 3); });
    markers.instanceMatrix.needsUpdate = true; haloGeo.attributes.position.needsUpdate = true;
    trails.forEach((tr, k) => {
      tr.hist.unshift(J[TRAILED[k]].clone()); if (tr.hist.length > TRAIL_LEN) tr.hist.pop();
      for (let i = 0; i < TRAIL_LEN; i++) {
        const v = tr.hist[Math.min(i, tr.hist.length - 1)], f = Math.pow(1 - i / TRAIL_LEN, 1.6);
        tr.pos.set([v.x, v.y, v.z], i * 3); tr.col.set([SIGNAL.r * f, SIGNAL.g * f, SIGNAL.b * f], i * 3);
      }
      tr.geo.attributes.position.needsUpdate = true; tr.geo.attributes.color.needsUpdate = true;
    });
    if (!dragging) { dragOffset += inertia; inertia *= 0.94; }
    const a = orbit + scrollP * Math.PI * 0.9 + dragOffset + time * 0.04;
    const r = window.innerWidth < 820 ? 7.6 : 6.0;
    camera.position.set(Math.cos(a) * r, 1.7 + scrollP * 0.9, Math.sin(a) * r);
    camera.lookAt(0, 1.0, 0);
    if (frameEl && frame % 3 === 0) frameEl.textContent = String(frame).padStart(6, '0');
    renderer.render(scene, camera);
  });

  return { setScroll(p) { scrollP = p; } };
}
