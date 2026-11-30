// WebGL gallery: every <img data-gl> is mirrored by a textured 3D plane on one fixed canvas.
// Planes track their DOM boxes each frame and add motion the DOM can't: they tilt toward the
// cursor in true perspective, bulge and ripple under it, bend with scroll speed, wipe in on
// entry, and run through a filmic colour grade (warm ink shadows, cream highlights, brass mids).
import * as THREE from 'three';

const vertexShader = /* glsl */`
uniform float uVel, uHover;
uniform vec2 uMouse;
varying vec2 vUv;
void main(){
  vUv = uv;
  vec3 p = position;
  p.y += sin(uv.x * 3.14159) * uVel * 0.06;                        // bend with scroll speed
  float d = distance(uv, uMouse);
  p.z += exp(-d * d * 14.0) * uHover * 38.0;                        // bulge toward the viewer under the cursor
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const fragmentShader = /* glsl */`
uniform sampler2D uTex;
uniform vec2 uCover, uMouse;
uniform float uHover, uReveal, uTime, uVel, uShade, uClip, uDpr, uResY, uPar;
uniform vec4 uFade;          // left, right, top, bottom fade widths (0..1)
uniform vec3 uFadeColor;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 grade(vec3 c, float amt){
  vec3 o = c;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 0.58);                                        // restrained saturation
  c = clamp((c - 0.5) * 1.12 + 0.5, 0.0, 1.0);                      // gentle contrast
  c = mix(vec3(0.02, 0.075, 0.09), vec3(1.0, 0.955, 0.9), c);       // teal shadows → warm ivory highlights
  c += vec3(0.05, 0.018, -0.02) * smoothstep(0.25, 0.55, l) * (1.0 - smoothstep(0.62, 0.92, l)); // warm skin mid-tones
  return mix(o, c, amt);
}
void main(){
  float sy = (uResY - gl_FragCoord.y) / uDpr;
  if (sy > uClip) discard;                                          // hidden under a card stacked on top
  if (1.0 - vUv.y > uReveal) discard;                               // wipe in from the top edge downwards
  float edge = smoothstep(uReveal - 0.06, uReveal, 1.0 - vUv.y);    // thin band right at the wipe front
  vec2 uv = (vUv - 0.5) * uCover * (1.0 - 0.07 * uHover) + 0.5;
  uv.y += uPar;                                                     // parallax drift inside the frame
  vec2 d = vUv - uMouse;
  float dist = length(d);
  uv += normalize(d + 1e-4) * sin(dist * 30.0 - uTime * 5.0) * exp(-dist * 7.0) * 0.006 * uHover;
  float split = 0.0035 * abs(uVel) + 0.0025 * uHover * exp(-dist * 4.0);
  vec3 col = vec3(texture2D(uTex, uv + vec2(split, 0.0)).r, texture2D(uTex, uv).g, texture2D(uTex, uv - vec2(split, 0.0)).b);
  col = grade(col, 1.0 - 0.42 * uHover);
  col *= mix(0.74, 1.0, smoothstep(0.95, 0.32, length((vUv - 0.5) * vec2(1.0, 0.9))));   // lens vignette
  float f = smoothstep(0.0, uFade.x + 1e-4, vUv.x) * smoothstep(0.0, uFade.y + 1e-4, 1.0 - vUv.x)
          * smoothstep(0.0, uFade.z + 1e-4, 1.0 - vUv.y) * smoothstep(0.0, uFade.w + 1e-4, vUv.y);
  col = mix(uFadeColor, col, f);
  col = mix(col, vec3(0.0), uShade);
  col += (hash(vUv * 900.0 + fract(uTime * 7.0) * 80.0) - 0.5) * 0.045;   // film grain
  col = mix(col, col * 1.2 + vec3(0.1, 0.3, 0.27), edge * 0.8);           // soft aqua glint on the wipe front
  gl_FragColor = vec4(col, 1.0);
}`;

const hexToVec3 = hex => { const c = parseInt(hex.slice(1), 16); return new THREE.Vector3(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255); };

export function initGallery(canvas) {
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const DIST = 800;
  const camera = new THREE.PerspectiveCamera(50, 1, 10, 4000);
  camera.position.z = DIST;
  let W = 0, H = 0;
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = 2 * Math.atan(H / 2 / DIST) * 180 / Math.PI;      // 1 world unit = 1 CSS pixel at z = 0
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  const geo = new THREE.PlaneGeometry(1, 1, 40, 40);
  const items = [...document.querySelectorAll('img[data-gl]')].map(img => {
    const box = img.closest('[data-gl-box]') || img.parentElement;
    const uniforms = {
      uTex: { value: null }, uCover: { value: new THREE.Vector2(1, 1) }, uMouse: { value: new THREE.Vector2(-1, -1) },
      uHover: { value: 0 }, uReveal: { value: reduced ? 1.2 : 0 }, uTime: { value: 0 }, uVel: { value: 0 }, uShade: { value: 0 },
      uClip: { value: 1e6 }, uDpr: { value: DPR }, uResY: { value: 0 }, uPar: { value: 0 },
      uFade: { value: new THREE.Vector4(0, 0, 0, 0) }, uFadeColor: { value: hexToVec3(img.dataset.glColor || '#061218') },
    };
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true }));
    mesh.visible = false;
    scene.add(mesh);
    const it = { img, box, mesh, u: uniforms, card: img.closest('.card'), hover: 0, revealed: reduced, ready: false, tilt: { x: 0, y: 0 } };
    loader.load(img.currentSrc || img.src, tex => {
      tex.minFilter = THREE.LinearFilter;
      uniforms.uTex.value = tex;
      it.aspect = tex.image.width / tex.image.height;
      it.ready = true;
      img.style.opacity = '0';                                     // the plane takes over; the <img> keeps layout + a11y
      box.classList.add('gl-on');
    });
    new IntersectionObserver(([en], obs) => {
      if (!en.isIntersecting || it.revealed) return;
      it.revealed = true; obs.disconnect();
      const o = { v: 0 };
      const step = () => { o.v = Math.min(1.12, o.v + 0.018); uniforms.uReveal.value = 1 - Math.pow(1 - Math.min(1, o.v), 3) + (o.v > 1 ? 0.12 : 0); if (o.v < 1.12) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }, { threshold: 0.15 }).observe(box);
    return it;
  });
  if (!items.length) return null;

  const mouse = { x: -9999, y: -9999 };
  window.addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  let vel = 0, time = 0;
  const clock = new THREE.Clock();
  const cards = [...document.querySelectorAll('.card')];
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (document.hidden) return;
    time += dt;
    vel *= 0.9;
    const mobileCards = W <= 900;
    let any = false;
    for (const it of items) {
      const r = it.box.getBoundingClientRect();
      const on = it.ready && r.bottom > -50 && r.top < H + 50 && r.width > 0;
      it.mesh.visible = on;
      if (!on) continue;
      any = true;
      const u = it.u;
      it.mesh.scale.set(r.width, r.height, 1);
      it.mesh.position.set(r.left + r.width / 2 - W / 2, -(r.top + r.height / 2) + H / 2, 0);
      const planeAspect = r.width / r.height;
      u.uCover.value.set(Math.min(1, planeAspect / it.aspect), Math.min(1, it.aspect / planeAspect));
      u.uTime.value = time; u.uVel.value = vel; u.uResY.value = H * DPR;
      u.uPar.value = ((r.top + r.height / 2) / H - 0.5) * -0.06;
      // cursor: hover, ripple position and a perspective tilt toward the pointer
      const inside = fine && mouse.x >= r.left && mouse.x <= r.right && mouse.y >= r.top && mouse.y <= r.bottom;
      it.hover += ((inside ? 1 : 0) - it.hover) * Math.min(1, dt * 5);
      u.uHover.value = it.hover;
      if (inside) u.uMouse.value.set((mouse.x - r.left) / r.width, 1 - (mouse.y - r.top) / r.height);
      const nx = fine ? Math.max(-1, Math.min(1, (mouse.x - (r.left + r.width / 2)) / (W / 2))) : 0;
      const ny = fine ? Math.max(-1, Math.min(1, (mouse.y - (r.top + r.height / 2)) / (H / 2))) : 0;
      it.tilt.y += (nx * (0.06 + it.hover * 0.12) - it.tilt.y) * Math.min(1, dt * 4);
      it.tilt.x += (ny * (0.05 + it.hover * 0.1) - it.tilt.x) * Math.min(1, dt * 4);
      it.mesh.rotation.set(it.tilt.x, it.tilt.y, 0);
      // stacked cards: hide the part covered by the next card and follow its dimming
      if (it.card) {
        const i = cards.indexOf(it.card), next = cards[i + 1];
        u.uClip.value = next ? next.getBoundingClientRect().top : 1e6;
        u.uShade.value = parseFloat(it.card.style.getPropertyValue('--shade')) || 0;
        u.uFade.value.set(mobileCards ? 0 : 0.32, 0, 0, mobileCards ? 0.45 : 0.18);
      } else if (it.img.dataset.glFade) {
        const [l, rr, t, b] = it.img.dataset.glFade.split(',').map(Number);
        u.uFade.value.set(l, rr, t, b);
      }
    }
    if (any) renderer.render(scene, camera); else renderer.clear();
  });

  return { setVelocity(v) { vel = Math.max(-1.5, Math.min(1.5, v / 30)); } };
}
