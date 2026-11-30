// Interlude: a slowly morphing brushed-brass sculpture with physically based lighting
// (studio environment reflections, ACES tone mapping). Drag to rotate; scroll reshapes it.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// 3D simplex noise (Ashima Arts / Stefan Gustavson, MIT)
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
}
uniform float uTime, uAmp, uFreq;
vec3 displace(vec3 p){
  float n = snoise(p * uFreq + vec3(uTime * 0.22));
  float n2 = snoise(p * uFreq * 2.2 - vec3(uTime * 0.16)) * 0.3;
  return p + normalize(p) * (n + n2) * uAmp;
}`;

export function initSculpture(container) {
  const isMobile = window.matchMedia('(max-width: 820px)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0, 7);

  const key = new THREE.DirectionalLight(0xffe2b0, 2.2); key.position.set(3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fb6ff, 1.2); rim.position.set(-5, -2, -3); scene.add(rim);

  const uniforms = { uTime: { value: 0 }, uAmp: { value: 0.32 }, uFreq: { value: 0.9 } };
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xc9a35a, metalness: 1, roughness: 0.24, clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 1.25 });
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + NOISE + '\n')
      .replace('#include <beginnormal_vertex>', `
        vec3 p0 = position;
        vec3 t0 = normalize(cross(normal, abs(normal.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
        vec3 b0 = normalize(cross(normal, t0));
        vec3 d0 = displace(p0);
        vec3 d1 = displace(p0 + t0 * 0.01);
        vec3 d2 = displace(p0 + b0 * 0.01);
        vec3 objectNormal = normalize(cross(d1 - d0, d2 - d0));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = d0;');
  };
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, isMobile ? 28 : 56), mat);
  scene.add(mesh);

  // follow the cursor anywhere on the page: the form leans toward it and the key light tracks it,
  // so the highlights slide across the brass as you move
  const follow = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener('pointermove', e => {
    const r = container.getBoundingClientRect();
    follow.tx = Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width - 0.5));
    follow.ty = Math.max(-1, Math.min(1, (e.clientY - r.top) / r.height - 0.5));
  }, { passive: true });

  // drag to rotate, with inertia
  let rotY = 0, rotX = 0.2, vy = 0.0025, dragging = false, lx = 0, ly = 0, hover = 0, scrollP = 0;
  container.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; container.setPointerCapture(e.pointerId); });
  container.addEventListener('pointermove', e => {
    hover = 1;
    if (!dragging) return;
    vy = (e.clientX - lx) * 0.004; rotX += (e.clientY - ly) * 0.003; rotX = Math.max(-0.8, Math.min(0.8, rotX)); lx = e.clientX; ly = e.clientY;
  });
  const end = () => { dragging = false; };
  container.addEventListener('pointerup', end); container.addEventListener('pointercancel', end);
  container.addEventListener('pointerleave', () => { hover = 0; });

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    camera.position.z = w < 820 ? 9.5 : 7.8;
  }
  resize();
  window.addEventListener('resize', resize);

  let visible = false, time = 0;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, { rootMargin: '100px' }).observe(container);
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (!visible || document.hidden) return;
    time += dt * (reduced ? 0.25 : 1);
    uniforms.uTime.value = time;
    uniforms.uAmp.value += ((0.19 + hover * 0.06 + scrollP * 0.08) - uniforms.uAmp.value) * Math.min(1, dt * 2);
    uniforms.uFreq.value = 0.7 + scrollP * 0.35;
    if (!dragging) vy += (0.0025 - vy) * 0.03;
    rotY += vy;
    follow.x += (follow.tx - follow.x) * Math.min(1, dt * 2.5);
    follow.y += (follow.ty - follow.y) * Math.min(1, dt * 2.5);
    mesh.rotation.set(rotX + follow.y * 0.5, rotY + follow.x * 0.8, 0);
    mesh.position.set(follow.x * 0.45, -follow.y * 0.3, 0);
    key.position.set(3 + follow.x * 7, 4 - follow.y * 7, 5);
    renderer.render(scene, camera);
  });
  return { setScroll(p) { scrollP = p; } };
}
