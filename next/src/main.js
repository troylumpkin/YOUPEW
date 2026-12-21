// YOUPEW Next: an engine prototype. The Container Clash yard rebuilt on three.js (WebGL2) with
// physically based materials, image-based light from a real sky, soft sun shadows, bloom and filmic tone mapping.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const $ = id => document.getElementById(id);
const touch = matchMedia('(pointer:coarse)').matches;
const Q = { hi: !touch }; const RAW = location.search.includes('raw');   // quality: phones get smaller shadow maps and fewer pixels

/* ---------- renderer ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.hi ? 2 : 1.6));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.62;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 900);
scene.add(camera);

/* ---------- sky, sun and the light it gives everything ---------- */
const sky = new Sky(); sky.scale.setScalar(4500); scene.add(sky);
const SU = sky.material.uniforms;
// cap the sky's brightness just under the bloom threshold, so only lamps and the sun disc rim glow, not half the sky
sky.material.fragmentShader = sky.material.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( min( texColor, vec3( 5.0 ) ), 1.0 );');
SU.rayleigh.value = 3.2; SU.mieCoefficient.value = 0.012; SU.mieDirectionalG.value = 0.86;
const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 8), THREE.MathUtils.degToRad(215));
SU.sunPosition.value.copy(sunDir);
const pmrem = new THREE.PMREMGenerator(renderer);
{ const s2 = new THREE.Scene(); const sk2 = new Sky(); sk2.scale.setScalar(4500); for (const k in SU) if (k !== 'turbidity' && k !== 'noiseMap') sk2.material.uniforms[k].value = SU[k].value; sk2.material.uniforms.showSunDisc.value = 0; s2.add(sk2);   // no sun disc: its HDR peak overflows the light probe
  scene.environment = pmrem.fromScene(s2, 0.02).texture; }
scene.environmentIntensity = 0.6;
scene.fog = new THREE.FogExp2(0x9c7a72, 0.0058);

const sun = new THREE.DirectionalLight(0xff9f62, 6.5);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(Q.hi ? 4096 : 2048);
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 400 });
sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.035; sun.shadow.radius = 3;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0x9fb4d6, 0x4a3a30, 0.35));

/* ---------- materials ---------- */
const tl = new THREE.TextureLoader();
const aniso = renderer.capabilities.getMaxAnisotropy();
function tex(name, rep, srgb = true) {
  const t = tl.load('tex/' + name + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function pbr(name, rep, o = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({ map: tex(name, rep), normalMap: tex(name + '_norm', rep, false), normalScale: new THREE.Vector2(1, 1), roughness: 0.85, metalness: 0 }, o));
}
function paintTex() {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'), R = mulberry(3);
  x.fillStyle = '#d9d9d9'; x.fillRect(0, 0, S, S);
  const id = x.getImageData(0, 0, S, S), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (R() - 0.5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(id, 0, 0);
  for (let i = 0; i < 70; i++) { const px = R() * S, py = R() * S, h = 20 + R() * 160, w = 1 + R() * 4; const g = x.createLinearGradient(0, py, 0, py + h);
    g.addColorStop(0, `rgba(${110 + R() * 40 | 0},${55 + R() * 20 | 0},25,${0.35 + R() * 0.4})`); g.addColorStop(1, 'rgba(110,60,25,0)'); x.fillStyle = g; x.fillRect(px, py, w, h); }
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(${90 + R() * 50 | 0},${50 + R() * 20 | 0},20,${0.3 + R() * 0.5})`; x.beginPath(); x.ellipse(R() * S, R() * S, 2 + R() * 10, 1 + R() * 6, R() * 3, 0, 7); x.fill(); }
  for (let i = 0; i < 120; i++) { x.strokeStyle = `rgba(255,255,255,${0.1 + R() * 0.25})`; x.lineWidth = 0.6; x.beginPath(); const a = R() * S, b = R() * S; x.moveTo(a, b); x.lineTo(a + (R() - 0.5) * 40, b + (R() - 0.5) * 8); x.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t;
}
const M = {
  asphalt: pbr('concrete', 1, { roughness: 0.8, color: 0xa8a29a, normalScale: new THREE.Vector2(0.7, 0.7) }),
  concrete: pbr('concrete', 1, { roughness: 0.9, color: 0xd8d2c8 }),
  grime: pbr('grime', 1, { roughness: 0.55, metalness: 0.45 }),
  paint: new THREE.MeshStandardMaterial({ map: paintTex(), normalMap: tex('grime_norm', 1, false), normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.62, metalness: 0.25 }),
  rust: pbr('rust', 1, { roughness: 0.75, metalness: 0.3 }),
  wood: pbr('wood', 1, { roughness: 0.8, color: 0xc9a27a }),
  plate: pbr('plate', 1, { roughness: 0.45, metalness: 0.8, color: 0x9a9a9a }),
  steel: new THREE.MeshStandardMaterial({ color: 0x6e6a66, roughness: 0.45, metalness: 0.85 }),
  yellow: null,
  dark: new THREE.MeshStandardMaterial({ color: 0x1d1d20, roughness: 0.7 }),
};
M.yellow = M.paint.clone(); M.yellow.color.set(0xe8a010);
// world-scale UVs: every surface gets the same texel density, one texture repeat per 2 m
function worldUV(g, s = 0.5) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i) } else if (ax >= az) { u = p.getZ(i); v = p.getY(i) } else { u = p.getX(i); v = p.getY(i) }
    uv[i * 2] = u * s; uv[i * 2 + 1] = v * s; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
const aoTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
  const g = x.createRadialGradient(64, 64, 10, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(0.55, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(cv); })();
const aoMat = new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, fog: false });
const aoGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function contact(x, z, w, d, yaw = 0, k = 1) { const m = new THREE.Mesh(aoGeo, aoMat); m.position.set(x, 0.012, z); m.scale.set(w, 1, d); m.rotation.y = yaw; m.material = k === 1 ? aoMat : aoMat.clone(); if (k !== 1) m.material.opacity = k; m.renderOrder = -1; scene.add(m); }
const colliders = [];   // [minx, minz, maxx, maxz, top]
function addBox(mesh, solid = true) { mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
  if (solid) { mesh.updateMatrixWorld(); const b = new THREE.Box3().setFromObject(mesh); colliders.push([b.min.x, b.min.z, b.max.x, b.max.z, b.max.y]); } return mesh; }

/* ---------- ground: asphalt apron, painted lanes, concrete perimeter wall ---------- */
const HALF = 70;
{ const g = worldUV(new THREE.BoxGeometry(HALF * 2 + 40, 0.2, HALF * 2 + 40), 0.16); g.translate(0, -0.1, 0);
  const gr = new THREE.Mesh(g, M.asphalt); gr.receiveShadow = true; scene.add(gr);
  const paint = new THREE.MeshStandardMaterial({ color: 0xe8b020, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
  const white = new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
  for (let z = -60; z <= 60; z += 24) { const l = new THREE.Mesh(new THREE.PlaneGeometry(130, 0.18), paint); l.rotation.x = -Math.PI / 2; l.position.set(0, 0.005, z + 10); l.receiveShadow = true; scene.add(l); }
  for (let x = -60; x <= 60; x += 4) { const l = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.14), white); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.005, -2); l.receiveShadow = true; scene.add(l); }
  const H = 4.2;
  for (const [x, z, w, d] of [[0, -HALF, HALF * 2, 0.5], [0, HALF, HALF * 2, 0.5], [-HALF, 0, 0.5, HALF * 2], [HALF, 0, 0.5, HALF * 2]]) {
    const m = new THREE.Mesh(worldUV(new RoundedBoxGeometry(w, H, d, 2, 0.06), 0.4), M.concrete); m.position.set(x, H / 2, z); addBox(m);
    // a rusty capping rail
    const r = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.12, d + 0.1), M.rust); r.position.set(x, H + 0.06, z); addBox(r, false);
  }
}

/* ---------- shipping containers: real corrugated walls, corner posts and castings, door bars ---------- */
function containerGeo(L) {
  const W = 2.44, H = 2.59, parts = [], P = 0.28, D = 0.04;   // corrugation period and depth
  const corr = (len, ht) => {   // a trapezoid-profile panel in the XY plane, facing +Z
    const sh = new THREE.Shape(); const n = Math.floor(len / P); sh.moveTo(-len / 2, 0);
    for (let i = 0; i < n; i++) { const x = -len / 2 + i * P; sh.lineTo(x + P * 0.18, D); sh.lineTo(x + P * 0.5, D); sh.lineTo(x + P * 0.68, 0); sh.lineTo(x + P, 0); }
    sh.lineTo(len / 2, 0); sh.lineTo(len / 2, -0.01); sh.lineTo(-len / 2, -0.01);
    const g = new THREE.ExtrudeGeometry(sh, { depth: ht, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, ht, 0); return g; };   // x along, y up, ribs bulge to +z
  // long sides
  for (const s of [-1, 1]) { const g = corr(L - 0.3, H - 0.3); if (s < 0) g.rotateY(Math.PI); g.translate(0, 0.15, s * (W / 2 - 0.05)); parts.push(g); }
  // closed end, corrugated
  { const g = corr(W - 0.3, H - 0.3); g.rotateY(-Math.PI / 2); g.translate(-L / 2 + 0.05, 0.15, 0); parts.push(g); }
  // door end: two flat leaves with vertical locking bars and handles
  { const leaf = new THREE.BoxGeometry(0.04, H - 0.3, W / 2 - 0.2); for (const s of [-1, 1]) { const g = leaf.clone(); g.translate(L / 2 - 0.05, H / 2, s * (W / 4 - 0.05)); parts.push(g);
      for (const o of [-0.35, 0.3]) { const bar = new THREE.CylinderGeometry(0.022, 0.022, H - 0.35, 8); bar.translate(L / 2 + 0.01, H / 2, s * (W / 4) + o * 0.9); parts.push(bar);
        const h = new THREE.BoxGeometry(0.05, 0.04, 0.16); h.translate(L / 2 + 0.04, 1.15, s * (W / 4) + o * 0.9 + 0.07); parts.push(h); } } }
  // roof and floor
  { const g = new THREE.BoxGeometry(L - 0.2, 0.06, W - 0.2); g.translate(0, H - 0.08, 0); parts.push(g); const f = new THREE.BoxGeometry(L - 0.2, 0.12, W - 0.2); f.translate(0, 0.1, 0); parts.push(f); }
  // frame: corner posts, top and bottom rails, corner castings
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const p = new THREE.BoxGeometry(0.16, H, 0.16); p.translate(x * (L / 2 - 0.08), H / 2, z * (W / 2 - 0.08)); parts.push(p);
    for (const y of [0.09, H - 0.09]) { const c = new THREE.BoxGeometry(0.18, 0.12, 0.18); c.translate(x * (L / 2 - 0.08), y, z * (W / 2 - 0.08)); parts.push(c); } }
  for (const y of [0.08, H - 0.08]) for (const z of [-1, 1]) { const r = new THREE.BoxGeometry(L, 0.16, 0.12); r.translate(0, y, z * (W / 2 - 0.06)); parts.push(r); }
  for (const y of [0.08, H - 0.08]) for (const x of [-1, 1]) { const r = new THREE.BoxGeometry(0.12, 0.16, W); r.translate(x * (L / 2 - 0.06), y, 0); parts.push(r); }
  const g = mergeGeometries(parts.map(p => { p = p.index ? p.toNonIndexed() : p; for (const k of Object.keys(p.attributes)) if (k !== 'position' && k !== 'normal') p.deleteAttribute(k); return p; }));
  g.computeVertexNormals(); return worldUV(g, 0.45);
}
const CONT = [[6.06, containerGeo(6.06)], [12.19, containerGeo(12.19)]];
const PAL = [0x8e2b1e, 0x1f4f8a, 0x2f6b3c, 0xc8641e, 0x6d6e70, 0x1b6f84, 0x7a1f2a, 0xa88b2c, 0x3a3f5a];
const placed = [];
{ const R = mulberry(7);
  const rows = [[-52, -40], [-52, -22], [-52, 18], [-52, 36], [14, -40], [14, -22], [14, 18], [14, 36]];
  const inst = [[], []];
  for (const [x0, z] of rows) { let x = x0; while (x < x0 + 40) { const big = R() < 0.6, L = big ? 12.19 : 6.06; const st = 1 + (R() * 3 | 0);
      if (R() < 0.18) { x += L + 1.5; continue; }
      for (let s = 0; s < st; s++) inst[big ? 1 : 0].push({ x: x + L / 2, y: s * 2.6, z: z + (R() - 0.5) * 0.3 + (s ? (R() - 0.5) * 0.2 : 0), r: (R() - 0.5) * (s ? 0.06 : 0.02), c: PAL[R() * PAL.length | 0] });
      colliders.push([x, z - 1.3, x + L, z + 1.3, st * 2.6]); contact(x + L / 2, z, L + 1.6, 4.2); x += L + 0.4 + R() * 1.2; } }
  for (const [x, z, a, big, st] of [[-8, -12, 0.35, 0, 1], [6, 14, -0.2, 1, 1], [-24, 8, 1.3, 0, 2], [30, -6, 0.1, 1, 1], [-40, -8, -0.5, 0, 1], [44, 10, 1.6, 0, 2], [-12, 26, 0.05, 1, 1], [24, -28, 0.4, 0, 1]]) {
    const L = big ? 12.19 : 6.06; for (let s = 0; s < st; s++) inst[big].push({ x, y: s * 2.6, z, r: a + s * 0.12, c: PAL[R() * PAL.length | 0] });
    const ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a)), hx = (L * ca + 2.44 * sa) / 2, hz = (L * sa + 2.44 * ca) / 2; colliders.push([x - hx, z - hz, x + hx, z + hz, st * 2.6]); contact(x, z, L + 1.6, 4.2, a); }
  inst.forEach((list, k) => { const [, g] = CONT[k]; const im = new THREE.InstancedMesh(g, M.paint, list.length); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
    list.forEach((o, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.r); m.compose(new THREE.Vector3(o.x, o.y, o.z), q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, m); im.setColorAt(i, col.setHex(o.c)); });
    im.castShadow = im.receiveShadow = true; scene.add(im); }); }

/* ---------- gantry cranes over the lanes ---------- */
function crane(x, z) {
  const g = new THREE.Group(), legH = 22, span = 26;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(1, legH, 1), M.yellow); l.position.set(sx * span / 2, legH / 2, sz * 6); g.add(l);
    for (let y = 3; y < legH; y += 4) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 12), M.yellow); b.position.set(sx * span / 2, y, 0); g.add(b); } }
  for (const sz of [-1, 1]) { const t = new THREE.Mesh(new THREE.BoxGeometry(span + 12, 1.6, 1.2), M.yellow); t.position.set(4, legH + 0.8, sz * 6); g.add(t); }
  const cab = new THREE.Mesh(new RoundedBoxGeometry(3, 2.4, 3.2, 2, 0.12), M.plate); cab.position.set(-4, legH - 1.5, 0); g.add(cab);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(3.05, 1, 3.25), new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.05, metalness: 0.9 })); glass.position.set(-4, legH - 1.2, 0); g.add(glass);
  for (let i = -3; i <= 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 12.4), M.steel); b.position.set(i * 4.5, legH + 1.7, 0); g.add(b); }
  const sp = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.5, 2.6), M.yellow); sp.position.set(-4, legH - 7, 0); g.add(sp);
  for (const sz of [-0.8, 0.8]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 6.5, 6), M.dark); c.position.set(-4, legH - 3.6, sz); g.add(c); }
  g.position.set(x, 0, z); g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.material === M.yellow) o.geometry = worldUV(o.geometry, 0.6); } }); scene.add(g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) colliders.push([x + sx * span / 2 - 0.5, z + sz * 6 - 0.5, x + sx * span / 2 + 0.5, z + sz * 6 + 0.5, legH]);
}
crane(-26, -31); crane(32, 27);

/* ---------- floodlight towers: the only lights after sunset, and what the bloom catches ---------- */
const lampMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffe2b0, emissiveIntensity: 9 });
for (const [x, z] of [[-60, -60], [60, -60], [-60, 60], [60, 60], [0, -50], [0, 50]]) {
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 16, 10), M.steel); p.position.set(x, 8, z); addBox(p);
  const head = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 0.8), M.dark); head.position.set(x, 16.1, z); head.lookAt(0, 0, 0); addBox(head, false);
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.35), lampMat); lens.position.copy(head.position).add(new THREE.Vector3(-x, 0, -z).normalize().multiplyScalar(0.42)); lens.lookAt(0, 4, 0); scene.add(lens);
  const L = new THREE.SpotLight(0xffd8a8, 420, 70, 0.8, 0.6, 2); L.position.copy(head.position); L.target.position.set(x * 0.35, 0, z * 0.35); scene.add(L, L.target);
}

/* ---------- loose props: rounded crates, pallets, rusty drums ---------- */
{ const R = mulberry(31);
  const crate = new RoundedBoxGeometry(1.2, 1.2, 1.2, 3, 0.05); worldUV(crate, 0.8);
  for (let i = 0; i < 26; i++) { const x = (R() - 0.5) * 120, z = (R() - 0.5) * 120; if (Math.abs(z + 2) < 6 || hits(x, z, 1.2)) continue;
    const n = 1 + (R() * 3 | 0); for (let k = 0; k < n; k++) { const c = new THREE.Mesh(worldUV(new RoundedBoxGeometry(1.2, 1.2, 1.2, 3, 0.05), 0.8), M.wood); c.position.set(x + (k % 2) * 1.25, 0.6 + (k > 1 ? 1.2 : 0), z + (R() - 0.5) * 0.2); c.rotation.y = (R() - 0.5) * 0.3; addBox(c); } contact(x + (n > 1 ? 0.6 : 0), z, n > 1 ? 3.4 : 2.2, 2.2); }
}

/* ---------- distant city: lit windows over the wall ---------- */
{ const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'); x.fillStyle = '#0c0d12'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16; i++) for (let j = 0; j < 32; j++) if (Math.random() < 0.35) { x.fillStyle = `hsl(${30 + Math.random() * 20},80%,${45 + Math.random() * 30}%)`; x.fillRect(i * 16 + 4, j * 8 + 2, 8, 4); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const R = mulberry(99);
  for (let i = 0; i < 60; i++) { const a = R() * Math.PI * 2, r = 170 + R() * 120, w = 12 + R() * 20, h = 20 + R() * 70;
    const tt = t.clone(); tt.repeat.set(w / 16, h / 16); tt.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshStandardMaterial({ color: 0x2a2c33, roughness: 0.6, metalness: 0.4, emissive: 0xffffff, emissiveMap: tt, emissiveIntensity: 1.4 }));
    m.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); scene.add(m); }
}

/* ---------- PS2 mesh library models: soldiers, cars, barriers, drums ---------- */
const mtex = tl.load('../models.png'); mtex.colorSpace = THREE.SRGBColorSpace; mtex.flipY = false; mtex.anisotropy = aniso;
const libMat = new THREE.MeshStandardMaterial({ map: mtex, roughness: 0.72, metalness: 0.08, vertexColors: true });
let LIB = null;
function libGeo(name, pose) {   // decode one model into a BufferGeometry; pose(partIndex) gives each part's matrix (rest = its bind offset)
  const q = LIB.m[name], b = LIB.buf, nv = q.nv, nc = q.nc;
  const P = new Int16Array(b, q.p, nv * 3), N = new Int8Array(b, q.n, nv * 3), B = new Uint8Array(b, q.b, nv), I = new Uint16Array(b, q.i, nc), U = new Uint16Array(b, q.u, nc * 2);
  const pos = new Float32Array(nc * 3), nor = new Float32Array(nc * 3), uv = new Float32Array(nc * 2), col = new Float32Array(nc * 3), v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  const mats = q.parts.map((pt, k) => pose ? pose(k, pt) : { m: new THREE.Matrix4().makeTranslation(...(pt.bind || [0, 0, 0])), c: [1, 1, 1] });
  for (let c = 0; c < nc; c++) { const i = I[c], pt = mats[B[i]];
    v.set(P[i * 3] * q.s, P[i * 3 + 1] * q.s, P[i * 3 + 2] * q.s).applyMatrix4(pt.m); n.set(N[i * 3] / 127, N[i * 3 + 1] / 127, N[i * 3 + 2] / 127).applyMatrix3(nm.getNormalMatrix(pt.m)).normalize();
    pos.set([v.x, v.y, v.z], c * 3); nor.set([n.x, n.y, n.z], c * 3); uv.set([U[c * 2] / 65535, U[c * 2 + 1] / 65535], c * 2); col.set(pt.c, c * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeBoundingSphere(); return g;
}
function libPut(name, x, z, yaw = 0, solid = true) { const m = new THREE.Mesh(libGeo(name), libMat); m.position.set(x, 0, z); m.rotation.y = yaw; m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox;
  contact(x, z, (b.max.x - b.min.x) * 1.5 + 0.5, (b.max.z - b.min.z) * 1.5 + 0.5, yaw); return addBox(m, solid); }
const bots = [];
fetch('models.json').then(r => r.json()).then(j => { const s = atob(j.d), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); LIB = { m: j.m, buf: u.buffer };
  const R = mulberry(5);
  libPut('car3', -6, 8, 0.4); libPut('car0', 9, -10, 2.1); libPut('car4', -38, 4, 1.4); libPut('dumpster', 40, 4, -1.57);
  for (let i = 0; i < 8; i++) libPut(i % 2 ? 'jersey' : 'jersey2', -14 + i * 4.2, 5.5, 0);
  for (let i = 0; i < 34; i++) { const x = (R() - 0.5) * 110, z = (R() - 0.5) * 110; if (hits(x, z, 1)) continue; libPut(['barrel', 'barrel', 'cone', 'trashcan', 'bollard', 'barrier'][R() * 6 | 0], x, z, R() * 6); }
  for (let i = 0; i < 6; i++) { let x, z; do { x = (R() - 0.5) * 100; z = (R() - 0.5) * 100 } while (hits(x, z, 1.5));
    const m = new THREE.Mesh(libGeo('sol' + i), libMat); m.position.set(x, 0, z); m.rotation.y = R() * 6.28; m.castShadow = m.receiveShadow = true; scene.add(m); contact(x, z, 1.4, 1.4); bots.push({ m, x, z, a: m.rotation.y, t: R() * 10 }); }
  buildGun();
});

/* ---------- first-person rifle and arms, in their own scene so they never clip into walls ---------- */
const gunScene = new THREE.Scene(), gunCam = new THREE.PerspectiveCamera(55, 1, 0.01, 5);
gunScene.add(new THREE.HemisphereLight(0x9fb4d6, 0x3a2e28, 0.6)); const gsun = new THREE.DirectionalLight(0xffc69a, 2.2); gsun.position.set(-1, 1.2, 0.6); gunScene.add(gsun);
const gun = new THREE.Group(); gunScene.add(gun);
function buildGun() {
  gunScene.environment = scene.environment; gunScene.environmentIntensity = 0.5;
  const rifle = new THREE.Mesh(libGeo('rifle', (k) => ({ m: new THREE.Matrix4(), c: [1.25, 1.25, 1.3] })), libMat); gun.add(rifle);
  // arms: the hands grip the rifle, each forearm points back toward its elbow (the game's own rig maths)
  const rX = a => new THREE.Matrix4().makeRotationX(a), rY = a => new THREE.Matrix4().makeRotationY(a), rZ = a => new THREE.Matrix4().makeRotationZ(a);
  const m3 = a => new THREE.Matrix4().set(a[0], a[1], a[2], 0, a[3], a[4], a[5], 0, a[6], a[7], a[8], 0, 0, 0, 0, 1);
  const H = { rg: [0, -.088, .022], ra: -.38, rl: [.2, -.3, .36], lg: [0, .022, -.3], le: [0, 0, -.5], ll: [-.23, -.3, -.04] }, HBR = [0, 0, -1, 1, 0, 0, 0, -1, 0], HBL = [0, 1, 0, 0, 0, 1, 1, 0, 0], HGC = [[0, .085, .03], [0, .08, .052]];
  const Rr = rX(H.ra).multiply(m3(HBR)), Rl = rY(H.le[0]).multiply(rX(H.le[1])).multiply(rZ(H.le[2])).multiply(m3(HBL));
  const at = (g, Rh, c) => new THREE.Vector3(...g).sub(new THREE.Vector3(...c).applyMatrix4(Rh));
  const fl = LIB.m.arms.parts[0].fl, T = [[1.45, 1.4, 1.4], [.2, .27, .46], [1.45, 1.4, 1.4], [.2, .27, .46]].map(c => c.map(x => x * 0.75));
  const pose = (Rh, wp, el) => { const y = wp.clone().sub(new THREE.Vector3(...el)).normalize(); let x = new THREE.Vector3().setFromMatrixColumn(Rh, 0); x.sub(y.clone().multiplyScalar(x.dot(y))).normalize(); const z = x.clone().cross(y);
    return [new THREE.Matrix4().copy(Rh).setPosition(wp), new THREE.Matrix4().makeBasis(x, y, z).setPosition(wp.clone().sub(y.clone().multiplyScalar(fl)))]; };
  const [h0, f0] = pose(Rr, at(H.rg, Rr, HGC[0]), H.rl), [h1, f1] = pose(Rl, at(H.lg, Rl, HGC[1]), H.ll), PM = [h0, f0, h1, f1];
  gun.add(new THREE.Mesh(libGeo('arms', k => ({ m: PM[k], c: T[k] })), libMat));
}

/* ---------- player: walk, look, collide ---------- */
const P = { p: new THREE.Vector3(-4, 1.65, 0), yaw: -2.2, pitch: 0, vy: 0, bob: 0, mv: 0 };
const K = {}, I = { mx: 0, my: 0, lx: 0, ly: 0 };
addEventListener('keydown', e => { K[e.code] = 1; if (e.code === 'Space' && P.p.y <= 1.651) P.vy = 4.6; });
addEventListener('keyup', e => { K[e.code] = 0; });
$('c').addEventListener('click', () => { if (!touch) $('c').requestPointerLock?.(); });
addEventListener('mousemove', e => { if (document.pointerLockElement) { P.yaw -= e.movementX * 0.0023; P.pitch = Math.max(-1.45, Math.min(1.45, P.pitch - e.movementY * 0.0023)); } });
// touch: left half is a floating stick, right half drags the view one-to-one
{ const pts = {}; const z = $('c');
  z.addEventListener('pointerdown', e => { pts[e.pointerId] = { x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY, left: e.clientX < innerWidth / 2 }; });
  z.addEventListener('pointermove', e => { const q = pts[e.pointerId]; if (!q) return;
    if (q.left) { const r = Math.min(innerHeight * 0.12, 70), dx = e.clientX - q.ox, dy = e.clientY - q.oy, d = Math.hypot(dx, dy), k = d > r ? r / d : 1; I.mx = dx * k / r; I.my = dy * k / r; $('knob').style.cssText = `display:block;left:${q.ox}px;top:${q.oy}px`; }
    else { P.yaw -= (e.clientX - q.x) * 0.0042; P.pitch = Math.max(-1.45, Math.min(1.45, P.pitch - (e.clientY - q.y) * 0.0042)); }
    q.x = e.clientX; q.y = e.clientY; });
  const up = e => { const q = pts[e.pointerId]; if (q && q.left) { I.mx = I.my = 0; $('knob').style.display = 'none'; } delete pts[e.pointerId]; };
  z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up); }
function hits(x, z, r) { for (const c of colliders) if (x > c[0] - r && x < c[2] + r && z > c[1] - r && z < c[3] + r && c[4] > 0.4) return true; return false; }
function move(dt) {
  let mx = I.mx + (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0), mz = -I.my + (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0); const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
  const sp = K.ShiftLeft ? 7 : 4.6, s = Math.sin(P.yaw), c = Math.cos(P.yaw), vx = (mx * c - mz * s) * sp, vz = (-mx * s - mz * c) * sp;
  const nx = P.p.x + vx * dt, nz = P.p.z + vz * dt; if (!hits(nx, P.p.z, 0.35)) P.p.x = nx; if (!hits(P.p.x, nz, 0.35)) P.p.z = nz;
  P.vy -= 13 * dt; P.p.y = Math.max(1.65, P.p.y + P.vy * dt); if (P.p.y <= 1.65) P.vy = 0;
  P.mv = THREE.MathUtils.lerp(P.mv, Math.min(1, Math.hypot(vx, vz) / 4.6), 1 - Math.exp(-10 * dt)); P.bob += dt * 9 * P.mv;
}

/* ---------- post: bloom on lamps and the sun's glare, then tone mapping ---------- */
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
// a stray specular spike can overflow half floats; clamp it here or the bloom smears it across the screen
composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);c.rgb=(c.r==c.r&&c.g==c.g&&c.b==c.b)?min(c.rgb,vec3(7.)):vec3(0.);gl_FragColor=c;}' }));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.45, 5.5); composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;varying vec2 vUv;
  void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;float l=dot(c,vec3(.299,.587,.114));
  c=mix(vec3(l),c,1.08);c=c*c*(3.-2.*c)*.35+c*.65;
  c+=mix(vec3(-.012,.0,.018),vec3(.03,.012,-.02),smoothstep(.2,.8,l));
  vec2 q=vUv-.5;c*=1.-dot(q,q)*.55;gl_FragColor=vec4(clamp(c,0.,1.),1.);}` });
composer.addPass(grade);

function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = gunCam.aspect = w / h;
  camera.fov = w < h ? 85 : 72; gunCam.fov = w < h ? 82 : 55; camera.updateProjectionMatrix(); gunCam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

let last = performance.now(), fps = 60, fT = 0;
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (t - last) / 1000); last = t; fps = fps * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05;
  move(dt);
  camera.position.copy(P.p); camera.position.y += Math.sin(P.bob) * 0.03 * P.mv; camera.rotation.set(P.pitch, P.yaw, 0, 'YXZ');
  // the sun's shadow box follows the player in whole texels, so edges don't crawl
  const ts = 110 / sun.shadow.mapSize.x, cx = Math.round(P.p.x / ts) * ts, cz = Math.round(P.p.z / ts) * ts;
  sun.target.position.set(cx, 0, cz); sun.position.set(cx + sunDir.x * 150, sunDir.y * 150, cz + sunDir.z * 150);
  for (const b of bots) { b.t += dt; b.m.rotation.y = b.a + Math.sin(b.t * 0.4) * 0.6; }
  gun.position.set(0.062 + Math.cos(P.bob * 0.5) * 0.008 * P.mv, -0.14 - Math.abs(Math.sin(P.bob * 0.5)) * 0.012 * P.mv, -0.44); gun.rotation.set(0.03, 0.035, 0);
  if (RAW) renderer.render(scene, camera); else composer.render();
  renderer.autoClear = false; renderer.clearDepth(); renderer.render(gunScene, gunCam); renderer.autoClear = true;
  if ((fT += dt) > 0.5) { fT = 0; $('fps').textContent = Math.round(fps) + ' fps · ' + renderer.info.render.triangles.toLocaleString() + ' tris'; }
}
requestAnimationFrame(frame);
window.NEXT = { P, renderer, scene, camera, THREE, M, sun, composer, bloom };

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
