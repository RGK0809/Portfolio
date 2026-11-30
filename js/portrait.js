// Hero: the portrait printed as a two-colour risograph halftone (ink + cobalt) on paper.
// Each plate is a particle layer blended with multiply. The cursor pushes dots away and
// pulls the cobalt plate out of register; scrolling dissolves the print into signal traces.
import * as THREE from 'three';

const PAPER = '#eeeae1';
const srgb = hex => { const c = parseInt(hex.slice(1), 16); return new THREE.Vector3(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255); };

const vertexShader = /* glsl */`
uniform float uTime, uIntro, uMorph, uSize, uPR, uHover, uS, uLayer;
uniform vec3 uMouse;
uniform vec2 uShift;
attribute vec3 aHome;
attribute float aDark;
attribute vec4 aRand;
attribute vec2 aGrid;
varying float vInk;

void main(){
  float t = uTime;
  // intro: dots settle onto the plate in a top-to-bottom sweep (like paper running through a drum)
  vec3 scatter = vec3((aRand.x - 0.5) * 12.0, (aRand.y - 0.5) * 9.0 + 4.0, (aRand.z - 0.5) * 4.0);
  float delay = aGrid.y * 0.55 + aRand.w * 0.25 + uLayer * 0.12;
  float k = clamp(uIntro * 1.8 - delay, 0.0, 1.0);
  k = 1.0 - pow(1.0 - k, 4.0);
  vec3 p = mix(scatter, aHome, k);

  // scroll: the print dissolves into eight signal channels
  float ch = floor(aGrid.y * 8.0);
  float band = fract(aGrid.y * 8.0) - 0.5;
  float x = (aGrid.x - 0.5) * uS * 1.9;
  float sp = t * 1.5;
  float sig = 0.16*sin(x*2.4 + sp*2.0 + ch*1.7) + 0.08*sin(x*6.1 - sp*2.7 + ch) + 0.04*sin(x*13.0 + sp*4.5 + ch*2.3);
  float burst = pow(0.5 + 0.5*sin(x*0.9 - sp*0.7 + ch*2.1), 8.0);
  float emg = burst * 0.42 * sin(x*48.0 + sp*16.0 + aRand.z*6.2831);
  vec3 wave = vec3(x, (3.5 - ch) * 0.6 + sig + emg + band * 0.04, 0.0);
  float mk = clamp(uMorph * 1.5 - aRand.w * 0.45 - (1.0 - aGrid.x) * 0.2, 0.0, 1.0);
  mk = mk * mk * (3.0 - 2.0 * mk);
  p = mix(p, wave, mk);
  p += (aRand.xyz - 0.5) * sin(mk * 3.14159) * 0.7;

  // registration: the cobalt plate sits slightly off and drifts with the cursor
  p.xy += uShift * uLayer;

  // cursor: push dots away (the cobalt plate reacts more → colour split)
  vec2 d = p.xy - uMouse.xy;
  float f = smoothstep(1.2, 0.0, length(d)) * uHover * (1.0 - mk * 0.6);
  p.xy += normalize(d + 0.0001) * f * (0.42 + uLayer * 0.3);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  // halftone: dot size follows darkness; cobalt plate prints the mid-tones
  float dark = uLayer < 0.5 ? aDark : smoothstep(0.22, 0.95, aDark) * 0.6;
  float tone = mix(dark, 0.35 + burst * (0.55 + uLayer * 0.3), mk);
  float scanY = fract(t / 8.0) * 1.4 - 0.2;
  float scan = smoothstep(0.03, 0.0, abs(aGrid.y - scanY)) * (1.0 - mk) * uLayer;
  gl_PointSize = uSize * (0.08 + tone * 1.12 + scan * 0.7 + f * 0.4 * uLayer) * uPR / -mv.z;
  vInk = k * (uLayer < 0.5 ? 1.0 : 0.78);
}`;

const fragmentShader = /* glsl */`
uniform vec3 uColor;
varying float vInk;
void main(){
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.38, d) * vInk;
  gl_FragColor = vec4(mix(vec3(1.0), uColor, a), 1.0);   // multiplied onto the paper
}`;

function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
}

export async function initPortrait(canvas, src) {
  const isMobile = window.matchMedia('(max-width: 820px)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(new THREE.Color(PAPER), 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  // sample the photo into a halftone grid (crop the light border, fade the plate edges)
  const img = await loadImage(src);
  const N = isMobile ? 112 : 168;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true });
  const m = Math.round(Math.min(img.width, img.height) * 0.03);
  g.drawImage(img, m, m, img.width - 2 * m, img.height - 2 * m, 0, 0, N, N);
  const px = g.getImageData(0, 0, N, N).data;
  const S = 6.4;
  const home = [], dark = [], rnd = [], grid = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = (j * N + i) * 4;
    let L = (0.2126 * px[o] + 0.7152 * px[o + 1] + 0.0722 * px[o + 2]) / 255;
    L = Math.min(1, Math.max(0, (L - 0.06) / 0.84));
    L = L * L * (3 - 2 * L);
    const gx = (i + 0.5) / N, gy = (j + 0.5) / N;
    const r = Math.hypot((gx - 0.5) * 1.0, (gy - 0.5) * 0.92);
    const edge = Math.min(1, Math.max(0, (0.56 - r) / 0.2));          // soft vignette into the paper
    const D = (1 - L) * edge * (0.75 + 0.25 * (1 - gy));               // lighter towards the bottom
    if (D < 0.035) continue;
    home.push((gx - 0.5) * S, -(gy - 0.5) * S, 0);
    dark.push(D);
    rnd.push(Math.random(), Math.random(), Math.random(), Math.random());
    grid.push(gx, gy);
  }
  const count = dark.length;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('aHome', new THREE.BufferAttribute(new Float32Array(home), 3));
  geo.setAttribute('aDark', new THREE.BufferAttribute(new Float32Array(dark), 1));
  geo.setAttribute('aRand', new THREE.BufferAttribute(new Float32Array(rnd), 4));
  geo.setAttribute('aGrid', new THREE.BufferAttribute(new Float32Array(grid), 2));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 30);

  const shared = {
    uTime: { value: 0 }, uIntro: { value: 0 }, uMorph: { value: 0 }, uSize: { value: 30 },
    uPR: { value: DPR }, uHover: { value: 0 }, uS: { value: S }, uMouse: { value: new THREE.Vector3(99, 99, 0) },
    uShift: { value: new THREE.Vector2(0.03, -0.025) },
  };
  const makeLayer = (layer, color) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...shared, uLayer: { value: layer }, uColor: { value: srgb(color) } },
      vertexShader, fragmentShader, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    });
    const pts = new THREE.Points(geo, mat);
    pts.renderOrder = layer;
    return pts;
  };
  const group = new THREE.Group();
  group.add(makeLayer(0, '#1a1918'), makeLayer(1, '#2340ff'));
  scene.add(group);

  // layout: plate on the right on desktop, top-centre on phones
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const visH = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const visW = visH * camera.aspect;
    let s, x, y;
    if (w <= 820) { s = Math.min(1, (visW * 1.0) / S); x = 0; y = visH / 2 - (S * s) / 2 - visH * 0.06; }
    else { s = Math.min(1.05, visH / S, (visW * 0.56) / S); x = visW / 2 - (S * s) / 2 - visW * 0.02; y = -visH * 0.02; }
    group.position.set(x, y, 0);
    group.scale.setScalar(s);
    const spacingPx = (S / N) * s * (h / visH);
    shared.uSize.value = (spacingPx * 1.25 * camera.position.z) / 1.2;
  }
  resize();
  window.addEventListener('resize', resize);

  // pointer: position in plate space + velocity → misregistration
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(9, 9), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();
  let hoverTarget = 0, lastX = 0, lastY = 0, vx = 0, vy = 0;
  window.addEventListener('pointermove', e => {
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    vx += (e.clientX - lastX) * 0.0009; vy -= (e.clientY - lastY) * 0.0009; lastX = e.clientX; lastY = e.clientY;
    hoverTarget = 1;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { hoverTarget = 0; });

  let visible = true, intro = 0, introStarted = false, morph = 0, time = 0;
  const shift = shared.uShift.value, base = new THREE.Vector2(0.03, -0.025);
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (!visible || document.hidden) return;
    time += dt * (reduced ? 0.3 : 1);
    if (introStarted) intro = Math.min(1, intro + dt / (reduced ? 0.01 : 2.8));
    shared.uTime.value = time;
    shared.uIntro.value = intro;
    shared.uMorph.value += (morph - shared.uMorph.value) * Math.min(1, dt * 6);
    shared.uHover.value += (hoverTarget - shared.uHover.value) * Math.min(1, dt * 4);
    // registration drift: spring back towards the base offset
    vx *= 0.9; vy *= 0.9;
    shift.x += (base.x + Math.max(-0.35, Math.min(0.35, vx)) - shift.x) * Math.min(1, dt * 5);
    shift.y += (base.y + Math.max(-0.35, Math.min(0.35, vy)) - shift.y) * Math.min(1, dt * 5);
    group.updateMatrixWorld();
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(plane, hit)) shared.uMouse.value.copy(group.worldToLocal(hit.clone()));
    renderer.render(scene, camera);
  });

  return {
    count: count * 2,
    start() { introStarted = true; },
    setMorph(v) { morph = v; },
    setVisible(v) { visible = v; },
  };
}
