// Hero: the real portrait rendered on a WebGL plane — a soft liquid push and a hint of
// chromatic split follow the cursor, live film grain, a noise-wipe reveal with a brass edge,
// and floating brass bokeh for depth. On scroll the photo bends away and fades.
import * as THREE from 'three';

const vertexShader = /* glsl */`
uniform float uTime, uScroll;
varying vec2 vUv;
void main(){
  vUv = uv;
  vec3 p = position;
  p.z -= sin(uv.y * 3.14159) * uScroll * 0.9;
  p.y += sin(uv.x * 3.14159 + uTime * 0.6) * 0.02 * uScroll;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const fragmentShader = /* glsl */`
uniform sampler2D uTex;
uniform float uTime, uReveal, uHover, uScroll, uVel;
uniform vec2 uMouse;
uniform vec3 uBrass;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a*noise(p); p *= 2.0; a *= 0.5; } return v; }
void main(){
  vec2 uv = (vUv - 0.5) * (1.0 - 0.02 * sin(uTime * 0.35)) + 0.5;      // slow breathing zoom
  vec2 d = uv - uMouse;
  float infl = smoothstep(0.3, 0.0, length(d)) * uHover;
  vec2 off = normalize(d + 1e-4) * infl * (0.012 + uVel * 0.04);
  off += (vec2(fbm(uv * 5.0 + uTime * 0.25), fbm(uv * 5.0 - uTime * 0.25)) - 0.5) * infl * 0.02;
  vec3 col = vec3(texture2D(uTex, uv - off * 1.7).r, texture2D(uTex, uv - off).g, texture2D(uTex, uv - off * 0.5).b);

  // reveal: an organic wipe rising from the bottom, edged in brass
  float n = fbm(uv * 3.2 + vec2(0.0, uTime * 0.04));
  float v = (1.0 - vUv.y) * 0.7 + n * 0.3;
  float th = uReveal * 1.15;
  float vis = smoothstep(th, th - 0.06, v);
  float rim = smoothstep(0.03, 0.0, abs(v - th + 0.03)) * (1.0 - step(0.999, uReveal));
  col = mix(col, uBrass * 1.2, rim);

  // feather the frame into the page; film grain
  vec2 q = abs(vUv - 0.5);
  float feather = smoothstep(0.5, 0.33, q.x) * smoothstep(0.5, 0.36, q.y) * smoothstep(0.0, 0.22, vUv.y);
  col += (hash(vUv * 1600.0 + fract(uTime * 7.0) * 91.0) - 0.5) * 0.06;
  gl_FragColor = vec4(col, vis * feather * (1.0 - uScroll));
}`;

export async function initPortrait(canvas, src) {
  const isMobile = window.matchMedia('(max-width: 820px)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  const tex = await new THREE.TextureLoader().loadAsync(src);
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 8;
  const uniforms = {
    uTex: { value: tex }, uTime: { value: 0 }, uReveal: { value: 0 }, uHover: { value: 0 }, uScroll: { value: 0 },
    uVel: { value: 0 }, uMouse: { value: new THREE.Vector2(-1, -1) }, uBrass: { value: new THREE.Vector3(0.84, 0.69, 0.4) },
  };
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 48, 48),
    new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false }));
  scene.add(photo);

  // brass bokeh drifting in front of and behind the photo
  const BOK = isMobile ? 70 : 160;
  const bpos = new Float32Array(BOK * 3), bseed = new Float32Array(BOK);
  for (let i = 0; i < BOK; i++) { bpos.set([(Math.random() - 0.5) * 14, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 6], i * 3); bseed[i] = Math.random(); }
  const bgeo = new THREE.BufferGeometry();
  bgeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
  bgeo.setAttribute('aSeed', new THREE.BufferAttribute(bseed, 1));
  const bokeh = new THREE.Points(bgeo, new THREE.ShaderMaterial({
    uniforms: { uTime: uniforms.uTime, uPR: { value: DPR }, uFade: { value: 0 } },
    vertexShader: `uniform float uTime, uPR; attribute float aSeed; varying float vA;
      void main(){ vec3 p = position; p.y += mod(uTime * (0.06 + aSeed * 0.1) + aSeed * 9.0, 9.0) - 4.5; p.x += sin(uTime * 0.3 + aSeed * 20.0) * 0.2;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = (6.0 + aSeed * 22.0) * uPR * (6.0 / -mv.z); vA = 0.12 + 0.35 * fract(aSeed * 7.3); }`,
    fragmentShader: `uniform float uFade; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d);
      gl_FragColor = vec4(vec3(0.86, 0.71, 0.42), a * a * vA * uFade); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  scene.add(bokeh);

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const visH = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const visW = visH * camera.aspect;
    let size, x, y;
    if (w <= 820) { size = Math.min(visW * 1.05, visH * 0.62); x = 0; y = visH / 2 - size / 2 - visH * 0.04; }
    else { size = Math.min(visH * 1.0, visW * 0.56); x = visW / 2 - size / 2 + visW * 0.01; y = -visH * 0.02; }
    photo.scale.set(size, size, 1);
    photo.position.set(x, y, 0);
    photo.userData.base = { x, y };
  }
  resize();
  window.addEventListener('resize', resize);

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(9, 9);
  let hoverTarget = 0, vel = 0, lx = 0, ly = 0;
  const par = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener('pointermove', e => {
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    par.tx = ndc.x; par.ty = ndc.y;
    vel = Math.min(1, vel + Math.hypot(e.clientX - lx, e.clientY - ly) * 0.004); lx = e.clientX; ly = e.clientY;
  }, { passive: true });

  let visible = true, started = false, reveal = 0, scrollP = 0, time = 0;
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (!visible || document.hidden) return;
    time += dt * (reduced ? 0.3 : 1);
    if (started) reveal = Math.min(1, reveal + dt / (reduced ? 0.01 : 2.4));
    uniforms.uTime.value = time;
    uniforms.uReveal.value = 1 - Math.pow(1 - reveal, 3);
    uniforms.uScroll.value += (scrollP - uniforms.uScroll.value) * Math.min(1, dt * 8);
    bokeh.material.uniforms.uFade.value = Math.min(1, reveal * 1.5) * (1 - uniforms.uScroll.value);
    vel *= 0.92; uniforms.uVel.value = vel;
    par.x += (par.tx - par.x) * Math.min(1, dt * 2.5); par.y += (par.ty - par.y) * Math.min(1, dt * 2.5);
    photo.rotation.y = par.x * 0.16; photo.rotation.x = -par.y * 0.1;
    photo.position.set(photo.userData.base.x + par.x * 0.14, photo.userData.base.y + par.y * 0.08, 0);
    bokeh.position.set(par.x * 0.6, par.y * 0.4, 0);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(photo)[0];
    hoverTarget = hit ? 1 : 0;
    if (hit && hit.uv) uniforms.uMouse.value.copy(hit.uv);
    uniforms.uHover.value += (hoverTarget - uniforms.uHover.value) * Math.min(1, dt * 4);
    renderer.render(scene, camera);
  });

  return {
    start() { started = true; },
    setScroll(v) { scrollP = v; },
    setVisible(v) { visible = v; },
  };
}
