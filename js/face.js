// Hero portrait that watches the cursor (in the spirit of Spline's "Nexbot"): the photo is drawn through a
// shader that uses a depth map of the face, so near parts (nose, face) shift more than hair and background
// and the head appears to turn toward the cursor; the irises shift too, so the eyes follow it.
// When the mouse rests, the gaze drifts slowly on its own.
import * as THREE from 'three';

const EYES = [[0.4, 0.6571], [0.5657, 0.6686]];      // iris centres in texture space (measured on the photo)
const VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FS = `
  precision highp float;
  uniform sampler2D uImg; uniform sampler2D uDepth;
  uniform vec2 uLook; uniform vec2 uEye0; uniform vec2 uEye1; uniform vec2 uR; uniform float uZoom;
  varying vec2 vUv;
  void main() {
    vec2 uv = (vUv - 0.5) / uZoom + 0.5;
    float d = texture2D(uDepth, uv).r;
    uv -= uLook * (d - 0.3) * vec2(0.07, 0.05);                    // the head turns toward the cursor
    float w = 1.0 - smoothstep(uR.x, uR.y, distance(uv, uEye0));
    w += 1.0 - smoothstep(uR.x, uR.y, distance(uv, uEye1));
    uv -= uLook * w * vec2(0.0135, 0.009);                         // and the eyes follow it
    vec3 c = texture2D(uImg, uv).rgb;
    float l = 1.0 - smoothstep(0.0, 0.9, distance(vUv, vec2(0.5) + uLook * vec2(0.32, 0.24)));
    c *= 0.88 + 0.24 * l;                                           // soft key light on the side of the cursor
    gl_FragColor = vec4(c, 1.0);
  }`;

export function initFace(box, { reduced = false, fine = true } = {}) {
  if (!box) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const tl = new THREE.TextureLoader();
  const prep = t => { t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };
  let loaded = 0;
  const done = () => { if (++loaded === 2) { box.classList.add('is-live'); box.querySelector('img')?.remove(); } };
  const uniforms = {
    uImg: { value: prep(tl.load('assets/portrait.jpg', done)) },
    uDepth: { value: prep(tl.load('assets/portrait-depth.png', done)) },
    uLook: { value: new THREE.Vector2() },
    uEye0: { value: new THREE.Vector2(...EYES[0]) }, uEye1: { value: new THREE.Vector2(...EYES[1]) },
    uR: { value: new THREE.Vector2(0.014, 0.027) }, uZoom: { value: 1.09 },
  };
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms })));
  box.appendChild(renderer.domElement);

  const size = () => { const r = box.getBoundingClientRect(); renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false); };
  size(); new ResizeObserver(size).observe(box);

  // gaze target: the cursor relative to the face; idle drift when the mouse rests
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  let lastMove = -10, visible = true, t = 0;
  const onMove = (x, y) => {
    const r = box.getBoundingClientRect(), cx = r.left + r.width * 0.48, cy = r.top + r.height * 0.36;
    look.tx = Math.max(-1, Math.min(1, (x - cx) / (innerWidth * 0.45)));
    look.ty = Math.max(-1, Math.min(1, -(y - cy) / (innerHeight * 0.45)));
    lastMove = t;
  };
  addEventListener('pointermove', e => onMove(e.clientX, e.clientY), { passive: true });
  addEventListener('touchmove', e => { const p = e.touches[0]; if (p) onMove(p.clientX, p.clientY); }, { passive: true });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(box);

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!visible || document.hidden) return;
    t += dt;
    if (!reduced && t - lastMove > 2.5) { look.tx = 0.45 * Math.sin(t * 0.45); look.ty = 0.2 * Math.sin(t * 0.31 + 1); }
    const k = Math.min(1, dt * (reduced ? 2 : 5));
    look.x += (look.tx - look.x) * k; look.y += (look.ty - look.y) * k;
    uniforms.uLook.value.set(look.x, look.y);
    if (!reduced) box.style.transform = `perspective(1200px) rotateY(${(look.x * 13).toFixed(2)}deg) rotateX(${(look.y * 9).toFixed(2)}deg)`;
    renderer.render(scene, cam);
  });
  return { look };
}
