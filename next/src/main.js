// YOUPEW Next v2: the Container Clash yard on three.js (WebGL2).
// Scanned CC0 props (Poly Haven), photo PBR materials, an HDRI dusk sky, sun shadows, ambient occlusion (N8AO),
// bloom and a filmic grade. Props are instanced per mesh so a dense yard stays cheap on phones.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { N8AOPass } from 'n8ao';

const $ = id => document.getElementById(id);
const touch = matchMedia('(pointer:coarse)').matches;
const QS = new URLSearchParams(location.search);
const RAW = QS.has('raw'), NOAO = QS.has('noao');
const HALF = 46;   // the yard is 92 x 92 m inside its walls

/* ---------- renderer ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 700);
scene.add(camera);
const R0 = mulberry(11);

/* ---------- sky: a photographed dusk (Belfast sunset, Poly Haven) lights everything ---------- */
const SUN_U = 0.574, SUN_V = 0.441;   // where the sun sits in the HDRI
const sunEl = (0.5 - SUN_V) * Math.PI, sunAz = (SUN_U - 0.5) * Math.PI * 2;
const sunDir = new THREE.Vector3(Math.cos(sunAz) * Math.cos(sunEl), Math.sin(sunEl), Math.sin(sunAz) * Math.cos(sunEl));
const pmrem = new THREE.PMREMGenerator(renderer);
new HDRLoader().load('sky/env.hdr', t => { t.mapping = THREE.EquirectangularReflectionMapping; scene.environment = pmrem.fromEquirectangular(t).texture; gunScene.environment = scene.environment; t.dispose(); });
new THREE.TextureLoader().load('sky/sky.jpg', t => { t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; scene.background = t; });
scene.backgroundIntensity = 0.85;
scene.environmentIntensity = 0.75;
scene.fog = new THREE.FogExp2(0x857a8c, 0.0095);

const sun = new THREE.DirectionalLight(0xffb47a, 4.2);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(touch ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 320 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

/* ---------- materials ---------- */
const tl = new THREE.TextureLoader(), aniso = renderer.capabilities.getMaxAnisotropy();
function tex(file, srgb, rep = 1) { const t = tl.load(file); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.repeat.set(rep, rep); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
function pbr(name, o = {}) {   // a Poly Haven texture set: colour, normal, and AO/roughness/metal packed in one map
  const a = tex(`pbr/${name}_a.webp`, false);
  return new THREE.MeshStandardMaterial(Object.assign({ map: tex(`pbr/${name}_d.webp`, true), normalMap: tex(`pbr/${name}_n.webp`, false), roughnessMap: a, metalnessMap: a, aoMap: a, roughness: 1, metalness: 1 }, o));
}
const M = {
  asphalt: pbr('worn_asphalt', { metalness: 0, color: 0xb0a8a0 }),
  slab: pbr('dirty_concrete', { metalness: 0, color: 0x8f8a84 }),
  wall: pbr('concrete_wall_008', { metalness: 0 }),
  container: pbr('container_side', { metalness: 0.6, normalScale: new THREE.Vector2(0.6, 0.6) }),
  rustmetal: pbr('rusty_painted_metal', {}),
  plate: pbr('metal_plate_02', {}),
  sleeve: pbr('cotton_jersey', { metalness: 0, color: 0x252a20, normalScale: new THREE.Vector2(2, 2) }),
  glove: pbr('fabric_leather_02', { metalness: 0, color: 0x2a2724 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x5d5a57, roughness: 0.5, metalness: 0.85 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.7 }),
};
M.yellow = new THREE.MeshStandardMaterial({ color: 0xe0a014, roughness: 0.55, metalness: 0.3, normalMap: M.plate.normalMap, roughnessMap: M.plate.roughnessMap });
// world-space UVs give every surface the same texel density (s = repeats per metre)
function worldUV(g, s = 0.5) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i) } else if (ax >= az) { u = p.getZ(i); v = p.getY(i) } else { u = p.getX(i); v = p.getY(i) }
    uv[i * 2] = u * s; uv[i * 2 + 1] = v * s; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
const colliders = [];   // [minx, minz, maxx, maxz, top]
function solid(minx, minz, maxx, maxz, top) { colliders.push([minx, minz, maxx, maxz, top]); }
function hits(x, z, r, minTop = 0.4) { for (const c of colliders) if (x > c[0] - r && x < c[2] + r && z > c[1] - r && z < c[3] + r && c[4] > minTop) return true; return false; }
function add(mesh, col = true) { mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); if (col) { mesh.updateMatrixWorld(); const b = new THREE.Box3().setFromObject(mesh); solid(b.min.x, b.min.z, b.max.x, b.max.z, b.max.y); } return mesh; }

/* ---------- decals: oil, tyre marks, puddles, painted lines, contact shadows ---------- */
function canvasTex(S, draw) { const cv = document.createElement('canvas'); cv.width = cv.height = S; draw(cv.getContext('2d'), S); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; }
const blobTex = canvasTex(128, (x, S) => { const g = x.createRadialGradient(64, 64, 6, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(0.5, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); });
const oilTex = canvasTex(256, (x, S) => { const R = mulberry(4); for (let i = 0; i < 26; i++) { const r = 10 + R() * 50, cx = 128 + (R() - 0.5) * 120, cy = 128 + (R() - 0.5) * 120, g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, `rgba(10,8,6,${0.35 + R() * 0.3})`); g.addColorStop(1, 'rgba(10,8,6,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); } });
const puddleTex = canvasTex(256, (x, S) => { const R = mulberry(9); for (let i = 0; i < 14; i++) { const r = 25 + R() * 55, cx = 128 + (R() - 0.5) * 100, cy = 128 + (R() - 0.5) * 100, g = x.createRadialGradient(cx, cy, r * 0.5, cx, cy, r);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); } });
const decalGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, fog: false });
const oilMat = new THREE.MeshStandardMaterial({ map: oilTex, transparent: true, depthWrite: false, roughness: 0.25, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3 });
const puddleMat = new THREE.MeshStandardMaterial({ color: 0x15171c, alphaMap: puddleTex, transparent: true, depthWrite: false, roughness: 0.04, metalness: 0.0, envMapIntensity: 1.6, polygonOffset: true, polygonOffsetFactor: -3 });
function decal(mat, x, z, w, d, yaw = 0, y = 0.012) { const m = new THREE.Mesh(decalGeo, mat); m.position.set(x, y, z); m.scale.set(w, 1, d); m.rotation.y = yaw; m.renderOrder = -1; m.receiveShadow = mat !== blobMat; scene.add(m); return m; }
const contact = (x, z, w, d, yaw = 0) => decal(blobMat, x, z, w, d, yaw, 0.014);

/* ---------- ground: worn asphalt yard, a concrete apron by the warehouse, painted lanes ---------- */
{ const g = worldUV(new THREE.BoxGeometry(HALF * 2 + 60, 0.2, HALF * 2 + 60), 0.22); g.translate(0, -0.1, 0); g.setAttribute('uv1', g.attributes.uv);
  const gr = new THREE.Mesh(g, M.asphalt); gr.receiveShadow = true; scene.add(gr);
  const ap = worldUV(new THREE.BoxGeometry(HALF * 2, 0.06, 12), 0.25); ap.setAttribute('uv1', ap.attributes.uv); const apron = new THREE.Mesh(ap, M.slab); apron.position.set(0, 0.0, -HALF + 6); apron.receiveShadow = true; scene.add(apron);
  const paint = new THREE.MeshStandardMaterial({ color: 0xd9a21c, roughness: 0.75, transparent: true, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -2 });
  const white = new THREE.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.75, transparent: true, opacity: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const z of [-21, -7, 7, 21]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 - 6, 0.16), paint); l.rotation.x = -Math.PI / 2; l.position.set(0, 0.01, z); l.receiveShadow = true; scene.add(l); }
  for (let x = -HALF + 6; x < HALF - 6; x += 4) for (const z of [0]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.14), white); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.01, z); l.receiveShadow = true; scene.add(l); }
  for (let i = 0; i < 40; i++) decal(oilMat, (R0() - 0.5) * HALF * 1.9, (R0() - 0.5) * HALF * 1.9, 1.5 + R0() * 4, 1.5 + R0() * 4, R0() * 6);
  for (let i = 0; i < 16; i++) decal(puddleMat, (R0() - 0.5) * HALF * 1.8, (R0() - 0.5) * HALF * 1.8, 2 + R0() * 5, 2 + R0() * 5, R0() * 6, 0.016);
}

/* ---------- perimeter: concrete walls east/west, a chain-link fence south, a warehouse north ---------- */
const WALLH = 3.6;
for (const [x, z, w, d] of [[-HALF, 0, 0.5, HALF * 2], [HALF, 0, 0.5, HALF * 2]]) {
  const g = worldUV(new RoundedBoxGeometry(w, WALLH, d, 2, 0.05), 0.33); g.setAttribute('uv1', g.attributes.uv); const m = add(new THREE.Mesh(g, M.wall), false); m.position.set(x, WALLH / 2, z);
  solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, WALLH);
  for (let k = -HALF + 4; k < HALF; k += 8) { const p = add(new THREE.Mesh(worldUV(new THREE.BoxGeometry(0.8, WALLH + 0.25, 0.8), 0.33), M.wall), false); p.position.set(x, (WALLH + 0.25) / 2, k); }   // pilasters
}
solid(-HALF, HALF - 0.3, HALF, HALF + 0.3, 3);   // the fence line (fence meshes come with the props)
// warehouse along the north wall: painted concrete, roller shutters, a steel roof edge
const WH = { z: -HALF - 6, d: 12, h: 8.5 };
{ const body = worldUV(new THREE.BoxGeometry(HALF * 2 + 1, WH.h, WH.d), 0.3); body.setAttribute('uv1', body.attributes.uv);
  const clad = M.container.clone(); clad.color = new THREE.Color(0x5c666e);
  const m = add(new THREE.Mesh(body, clad), false); m.position.set(0, WH.h / 2, WH.z); solid(-HALF, WH.z - WH.d / 2, HALF, WH.z + WH.d / 2, WH.h);
  const plinth = worldUV(new THREE.BoxGeometry(HALF * 2 + 1.1, 2.6, WH.d + 0.1), 0.33); plinth.setAttribute('uv1', plinth.attributes.uv); add(new THREE.Mesh(plinth, M.wall), false).position.set(0, 1.3, WH.z);
  
  const roof = add(new THREE.Mesh(worldUV(new THREE.BoxGeometry(HALF * 2 + 2, 0.5, WH.d + 1.6), 0.4), M.rustmetal), false); roof.position.set(0, WH.h + 0.25, WH.z + 0.3);
  const gutter = add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, HALF * 2 + 2, 10).rotateZ(Math.PI / 2), M.steel), false); gutter.position.set(0, WH.h - 0.05, WH.z + WH.d / 2 + 1);
  for (let x = -HALF + 6; x < HALF; x += 12) { const dp = add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, WH.h, 8), M.steel), false); dp.position.set(x + 5.5, WH.h / 2, WH.z + WH.d / 2 + 0.95); }
}

/* ---------- shipping containers: real corrugated walls, corner castings, door bars ---------- */
function containerGeo(L) {
  const W = 2.44, H = 2.59, parts = [], P = 0.28, D = 0.04;
  const corr = (len, ht) => { const sh = new THREE.Shape(); const n = Math.floor(len / P); sh.moveTo(-len / 2, 0);
    for (let i = 0; i < n; i++) { const x = -len / 2 + i * P; sh.lineTo(x + P * 0.18, D); sh.lineTo(x + P * 0.5, D); sh.lineTo(x + P * 0.68, 0); sh.lineTo(x + P, 0); }
    sh.lineTo(len / 2, 0); sh.lineTo(len / 2, -0.01); sh.lineTo(-len / 2, -0.01);
    const g = new THREE.ExtrudeGeometry(sh, { depth: ht, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, ht, 0); return g; };
  for (const s of [-1, 1]) { const g = corr(L - 0.3, H - 0.3); if (s < 0) g.rotateY(Math.PI); g.translate(0, 0.15, s * (W / 2 - 0.05)); parts.push(g); }
  { const g = corr(W - 0.3, H - 0.3); g.rotateY(-Math.PI / 2); g.translate(-L / 2 + 0.05, 0.15, 0); parts.push(g); }
  { const leaf = new THREE.BoxGeometry(0.04, H - 0.3, W / 2 - 0.2); for (const s of [-1, 1]) { const g = leaf.clone(); g.translate(L / 2 - 0.05, H / 2, s * (W / 4 - 0.05)); parts.push(g);
      for (const o of [-0.35, 0.3]) { const bar = new THREE.CylinderGeometry(0.022, 0.022, H - 0.35, 8); bar.translate(L / 2 + 0.01, H / 2, s * (W / 4) + o * 0.9); parts.push(bar);
        const h = new THREE.BoxGeometry(0.05, 0.04, 0.16); h.translate(L / 2 + 0.04, 1.15, s * (W / 4) + o * 0.9 + 0.07); parts.push(h); } } }
  { const g = new THREE.BoxGeometry(L - 0.2, 0.06, W - 0.2); g.translate(0, H - 0.08, 0); parts.push(g); const f = new THREE.BoxGeometry(L - 0.2, 0.12, W - 0.2); f.translate(0, 0.1, 0); parts.push(f); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const p = new THREE.BoxGeometry(0.16, H, 0.16); p.translate(x * (L / 2 - 0.08), H / 2, z * (W / 2 - 0.08)); parts.push(p);
    for (const y of [0.09, H - 0.09]) { const c = new THREE.BoxGeometry(0.18, 0.12, 0.18); c.translate(x * (L / 2 - 0.08), y, z * (W / 2 - 0.08)); parts.push(c); } }
  for (const y of [0.08, H - 0.08]) for (const z of [-1, 1]) { const r = new THREE.BoxGeometry(L, 0.16, 0.12); r.translate(0, y, z * (W / 2 - 0.06)); parts.push(r); }
  for (const y of [0.08, H - 0.08]) for (const x of [-1, 1]) { const r = new THREE.BoxGeometry(0.12, 0.16, W); r.translate(x * (L / 2 - 0.06), y, 0); parts.push(r); }
  const g = mergeGeometries(parts.map(p => { p = p.index ? p.toNonIndexed() : p; for (const k of Object.keys(p.attributes)) if (k !== 'position' && k !== 'normal') p.deleteAttribute(k); return p; }));
  g.computeVertexNormals(); const u = worldUV(g, 0.3); u.setAttribute('uv1', u.attributes.uv); return u;
}
const CGEO = [containerGeo(6.06), containerGeo(12.19)];
const PAL = [0x9c3324, 0x24548f, 0x2f6e3e, 0xc8671f, 0x75777a, 0x1d7388, 0x7e2430, 0xb38f2a, 0x46496a, 0xd8d4cc, 0x2a4f8a, 0x3d6b4a, 0x8f9396, 0x1f3550, 0xbfbab0, 0x6b3a22, 0x5a2e1c];
const conts = [[], []], rusty = [[], []];
function container(x, z, yaw, big, stack = 1, rustChance = 0) {
  const L = big ? 12.19 : 6.06;
  for (let s = 0; s < stack; s++) { const o = { x: x + (s ? (R0() - 0.5) * 0.25 : 0), y: s * 2.6, z: z + (s ? (R0() - 0.5) * 0.25 : 0), r: yaw + (s ? (R0() - 0.5) * 0.08 : 0), c: PAL[R0() * PAL.length | 0] };
    (R0() < rustChance ? rusty : conts)[big].push(o); }   // rust off by default: the photo rust set reads as wood up close
  const ca = Math.abs(Math.cos(yaw)), sa = Math.abs(Math.sin(yaw)), hx = (L * ca + 2.44 * sa) / 2, hz = (L * sa + 2.44 * ca) / 2;
  solid(x - hx, z - hz, x + hx, z + hz, stack * 2.6); contact(x, z, L + 1.8, 4.4, -yaw);
}
// rows that make lanes, with gaps to cut through
const R = mulberry(7);
for (const z of [-30, -14, 14, 30]) { let x = -HALF + 4; while (x < HALF - 6) { const big = R() < 0.55, L = big ? 12.19 : 6.06; if (x + L > HALF - 3) break;
    if (R() < 0.22) { x += 4 + R() * 3; continue; }
    container(x + L / 2, z + (R() - 0.5) * 0.4, (R() - 0.5) * 0.03, big ? 1 : 0, 1 + (R() * (Math.abs(z) > 20 ? 3 : 2) | 0)); x += L + 0.3 + R() * 0.8; } }
// loose boxes knocked about in the open lanes
for (const [x, z, a, big, st] of [[-20, -3, 0.5, 0, 1], [12, 4, -0.25, 1, 1], [-34, 6, 1.35, 0, 2], [32, -6, 0.15, 0, 1], [2, 23, 1.57, 0, 1], [-6, -22, 0.1, 0, 1], [24, 22, -0.4, 0, 2]]) container(x, z, a, big, st);
function buildContainers() {
  for (const [lists, mat, tint] of [[conts, M.container, true], [rusty, M.container, false]]) lists.forEach((list, k) => { if (!list.length) return;
    const im = new THREE.InstancedMesh(CGEO[k], mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    list.forEach((o, i) => { q.setFromAxisAngle(up, o.r); m.compose(new THREE.Vector3(o.x, o.y, o.z), q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, m); im.setColorAt(i, tint ? col.setHex(o.c) : col.setRGB(1, 1, 1)); });
    im.castShadow = im.receiveShadow = true; scene.add(im); });
}
// the east and west edges are walls of stacked boxes, two and three high
for (const sx of [-1, 1]) for (let z = -HALF + 14; z < HALF - 6; z += 12.6) container(sx * (HALF - 1.6), z + 6.1, Math.PI / 2 + (R() - 0.5) * 0.02, 1, 2 + (R() < 0.4 ? 1 : 0));
buildContainers();

/* ---------- gantry crane over the west lanes ---------- */
function crane(x, z) {
  const g = new THREE.Group(), legH = 19, span = 24, Y = M.yellow;
  const box = (w, h, d, px, py, pz, mat = Y) => { const geo = worldUV(new THREE.BoxGeometry(w, h, d), 0.5); geo.setAttribute('uv1', geo.attributes.uv); const b = new THREE.Mesh(geo, mat); b.position.set(px, py, pz); g.add(b); return b; };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { box(0.9, legH, 0.9, sx * span / 2, legH / 2, sz * 5.5); box(1.4, 0.8, 2.2, sx * span / 2, 0.4, sz * 5.5, M.dark);
    for (let y = 4; y < legH; y += 5) box(0.3, 0.3, 11, sx * span / 2, y, 0); }
  for (const sz of [-1, 1]) box(span + 10, 1.5, 1.1, 3, legH + 0.75, sz * 5.5);
  for (let i = -3; i <= 3; i++) box(0.3, 0.3, 11.4, i * 4.2, legH + 1.6, 0, M.steel);
  box(3, 2.4, 3, -3, legH - 1.6, 0, M.plate); box(3.05, 0.9, 3.05, -3, legH - 1.2, 0, new THREE.MeshStandardMaterial({ color: 0x1c2530, roughness: 0.05, metalness: 0.9 }));
  box(6.2, 0.5, 2.6, -3, legH - 8, 0);
  for (const sz of [-0.8, 0.8]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 7, 6), M.dark); c.position.set(-3, legH - 4.5, sz); g.add(c); }
  g.position.set(x, 0, z); g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); scene.add(g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) solid(x + sx * span / 2 - 0.7, z + sz * 5.5 - 1.1, x + sx * span / 2 + 0.7, z + sz * 5.5 + 1.1, legH);
}
crane(-24, -22);

/* ---------- light towers: emissive lamp heads (bloom) and spotlights for the dusk ---------- */
const lampMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffe0b0, emissiveIntensity: 14 });
for (const [x, z] of [[-HALF + 3, -HALF + 14], [HALF - 3, -HALF + 14], [-HALF + 3, HALF - 4], [HALF - 3, HALF - 4]]) {
  const p = add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 14, 10), M.steel)); p.position.set(x, 7, z); p.updateMatrixWorld();
  const head = new THREE.Group(); head.position.set(x, 14.2, z); head.lookAt(0, 0, 0); scene.add(head);
  for (const dx of [-0.7, 0, 0.7]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.35), M.dark); h.position.set(dx, 0, 0); head.add(h); const l = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), lampMat); l.position.set(dx, 0, 0.18); head.add(l); }
  const L = new THREE.SpotLight(0xffd6a0, 170, 70, 0.75, 0.8, 2); L.position.set(x, 14, z); L.target.position.set(x * 0.4, 0, z * 0.4); scene.add(L, L.target);
}

/* ---------- distant port skyline beyond the fence ---------- */
{ const win = canvasTex(256, (x, S) => { x.fillStyle = '#0b0c10'; x.fillRect(0, 0, S, S); const R = mulberry(2);
    for (let i = 0; i < 16; i++) for (let j = 0; j < 32; j++) if (R() < 0.3) { x.fillStyle = `hsl(${28 + R() * 20},85%,${50 + R() * 25}%)`; x.fillRect(i * 16 + 4, j * 8 + 2, 8, 4); } });
  win.wrapS = win.wrapT = THREE.RepeatWrapping; const R = mulberry(99);
  for (let i = 0; i < 34; i++) { const a = -Math.PI * 0.05 + R() * Math.PI * 1.1, r = 150 + R() * 90, w = 14 + R() * 18, h = 18 + R() * 55;
    const t = win.clone(); t.repeat.set(w / 16, h / 16); t.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshStandardMaterial({ color: 0x1a1b22, roughness: 0.7, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 2.2 }));
    m.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); scene.add(m); }
  for (const [x, z] of [[-60, 170], [-20, 185], [40, 175]]) { const g = new THREE.Group(); for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(1.5, 40, 1.5), M.dark); l.position.set(s * 8, 20, 0); g.add(l); }
    const b = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 60), M.dark); b.position.set(0, 40, -10); g.add(b); g.position.set(x, 0, z); scene.add(g); }
}

/* ---------- scanned props (Poly Haven, CC0), instanced per mesh ---------- */
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const PROP = {   // file, and for multi-variant files which top-level nodes make one variant (base = the node whose spot is the origin)
  barrel_red: { f: 'Barrel_01' }, barrel_blue: { f: 'Barrel_02' }, barrel_steel: { f: 'barrel_03' }, barrel_stove: { f: 'barrel_stove' },
  box: { f: 'cardboard_box_01' }, cement: { f: 'cement_bag' }, jersey: { f: 'concrete_road_barrier' }, jersey2: { f: 'concrete_road_barrier_02' },
  car: { f: 'covered_car' }, generator: { f: 'portable_generator' }, propane: { f: 'propane_tank' }, trolley: { f: 'hand_truck' }, jerry: { f: 'metal_jerrycan_green' },
  tyre: { f: 'old_tyre' }, rim: { f: 'rusted_wheel_rim_01' }, crate_a: { f: 'wooden_crate_01' }, crate_b: { f: 'wooden_crate_02' }, milk: { f: 'plastic_crate_03' },
  bag: { f: 'trashbag' }, ubox: { f: 'utility_box_01' }, ubox2: { f: 'utility_box_02' }, manhole: { f: 'water_manhole_cover' }, lamp: { f: 'street_lamp_01' }, seclight: { f: 'security_light' },
  hydrant: { f: 'fire_hydrant', base: 'fire_hydrant_aged', match: /_aged$/ },
  can: { f: 'metal_trash_can', base: 'metal_trash_can', match: /^metal_trash_can(_handle_left|_handle_right)?$/ },
  can_rust: { f: 'metal_trash_can', base: 'metal_trash_can_rust', match: /^metal_trash_can_rust(_handle_left|_handle_right)?$/ },
  ac: { f: 'exterior_aircon_unit', base: 'exterior_aircon_unit', match: /^exterior_aircon_unit$/ }, ac_rust: { f: 'exterior_aircon_unit', base: 'exterior_aircon_unit_rusted', match: /_rusted$/ },
  ammo: { f: 'old_military_crate', base: 'old_military_crate_b', match: /_b$/ },
  shutter: { f: 'rollershutter_door', base: 'rollershutter_door', match: /^rollershutter_door$/ }, shutter_g: { f: 'rollershutter_door', base: 'rollershutter_door_graffiti', match: /_graffiti$/ },
  fence: { f: 'modular_chainlink_fence', base: 'modular_chainlink_fence', match: /^modular_chainlink_fence$/ }, fpost: { f: 'modular_chainlink_fence', base: 'modular_chainlink_fence_post', match: /^modular_chainlink_fence_post$/ },
  tripod: { f: 'flood_lights', base: 'flood_lights_standing_double_a_stand', match: /standing_double_a_/ },
};
const PL = {};   // name -> placements [{x,y,z,yaw,s}]
function put(name, x, z, yaw = 0, o = {}) { const s = o.s || 1; (PL[name] = PL[name] || []).push({ x, y: o.y || 0, z, yaw, sv: o.sv || [s, s, s] }); }
const SIZE = {   // footprint (x, z, height) for spacing and collision before the models load
  barrel_red: [0.6, 0.6, 0.9], barrel_blue: [0.5, 0.5, 0.9], barrel_steel: [0.65, 0.65, 0.95], barrel_stove: [0.6, 0.6, 0.9], box: [0.4, 0.52, 0.34], cement: [0.46, 0.7, 0.18],
  jersey: [1.54, 0.64, 0.83], jersey2: [1.56, 0.44, 1.11], car: [1.8, 4.4, 1.4], generator: [0.82, 0.56, 0.58], propane: [0.34, 0.34, 0.55], trolley: [0.6, 0.7, 1.4], jerry: [0.17, 0.76, 0.76],
  tyre: [0.6, 0.6, 0.6], rim: [0.44, 0.44, 0.44], crate_a: [0.82, 0.41, 0.35], crate_b: [0.53, 1.17, 0.46], milk: [0.48, 0.26, 0.27], bag: [0.53, 0.46, 0.57], ubox: [0.52, 0.43, 1.12], ubox2: [0.92, 0.43, 1.12],
  hydrant: [0.32, 0.32, 0.8], can: [0.55, 0.55, 0.9], can_rust: [0.55, 0.55, 0.9], ammo: [0.98, 0.6, 0.3], tripod: [1.2, 1.2, 1.8], ac: [0.9, 0.37, 0.93], ac_rust: [0.9, 0.37, 0.93],
};
function putSolid(name, x, z, yaw = 0, o = {}) { put(name, x, z, yaw, o); const s = SIZE[name]; if (!s) return; const sc = o.s || 1, ca = Math.abs(Math.cos(yaw)), sa = Math.abs(Math.sin(yaw));
  const hx = (s[0] * ca + s[1] * sa) / 2 * sc, hz = (s[0] * sa + s[1] * ca) / 2 * sc; if (s[2] * sc > 0.5) solid(x - hx, z - hz, x + hx, z + hz, (o.y || 0) + s[2] * sc);
  if (o.ao !== false) contact(x, z, hx * 2 + 0.7, hz * 2 + 0.7); }

/* ---------- level dressing: cover clusters every few metres, never in a lane centre ---------- */
const CLUSTERS = [
  (x, z, a) => { for (let i = 0; i < 3; i++) putSolid(i % 2 ? 'jersey2' : 'jersey', x + Math.cos(a) * (i - 1) * 1.6, z - Math.sin(a) * (i - 1) * 1.6, a + (R() - 0.5) * 0.15); },   // barrier line
  (x, z) => { const B = ['barrel_red', 'barrel_blue', 'barrel_steel', 'barrel_steel', 'barrel_stove']; for (let i = 0; i < 4 + (R() * 3 | 0); i++) putSolid(B[R() * B.length | 0], x + (i % 3) * 0.62 - 0.6 + (R() - 0.5) * 0.1, z + (i / 3 | 0) * 0.62 + (R() - 0.5) * 0.1, R() * 6, { ao: i === 0 });
    contact(x, z + 0.3, 2.8, 2.4); put('tyre', x + 1.4, z - 0.3, R() * 6, { y: 0.08 }); },   // drum group
  (x, z, a) => { put('crate_b', x, z, a); put('crate_b', x + 0.05, z, a + 0.05, { y: 0.46 }); put('crate_a', x + 0.75, z + 0.2, a + 0.3); put('box', x + 0.7, z - 0.6, R() * 6); put('box', x + 0.72, z - 0.6, R() * 6, { y: 0.34 });
    put('cement', x - 0.8, z + 0.4, R() * 6); put('cement', x - 0.8, z + 0.4, R() * 6, { y: 0.17 }); put('milk', x - 0.7, z - 0.6, R() * 6); solid(x - 1.1, z - 0.9, x + 1.2, z + 0.8, 0.95); contact(x, z, 3.4, 2.6, a); },   // crate pile
  (x, z, a) => { putSolid('generator', x, z, a); putSolid('propane', x + 0.8, z + 0.2, 0); putSolid('propane', x + 1.1, z - 0.2, 0, { ao: false }); put('jerry', x - 0.7, z + 0.3, a + 1.2); putSolid('tripod', x - 0.5, z - 1.3, a + Math.PI); put('trolley', x + 1.6, z - 1, a); },   // work site
  (x, z, a) => { putSolid('can', x, z, a); putSolid('can_rust', x + 0.75, z + 0.1, a + 1); put('bag', x + 0.3, z + 0.75, R() * 6); put('bag', x - 0.45, z + 0.6, R() * 6); put('box', x + 1.3, z + 0.5, R() * 6); put('bag', x + 1.2, z - 0.5, R() * 6); },   // trash corner
  (x, z, a) => { putSolid('car', x, z, a); put('tyre', x + 1.5, z + 1.2, 0.4, { y: 0.08 }); put('rim', x + 1.6, z - 1.5, 1.2, { y: 0.0 }); },   // covered car
  (x, z, a) => { putSolid('ammo', x, z, a); putSolid('ammo', x + 0.05, z, a + 0.04, { y: 0.3, ao: false }); putSolid('ammo', x + 1.1, z + 0.1, a - 0.1); putSolid('jersey', x + 0.4, z - 1.3, a); },   // ammo + barrier
];
{ const STEP = 6.2; for (let gx = -HALF + 6; gx <= HALF - 6; gx += STEP) for (let gz = -HALF + 14; gz <= HALF - 5; gz += STEP) {
    const x = gx + (R() - 0.5) * 3, z = gz + (R() - 0.5) * 3; if (Math.abs(z) < 1.8 || hits(x, z, 2.0, 0.1) || Math.hypot(x, z - 4) < 3.5) continue;   // keep the centre lane and spawn open
    if (R() < 0.06) continue; CLUSTERS[R() * CLUSTERS.length | 0](x, z, (R() - 0.5) * 0.6 + (R() < 0.5 ? 0 : Math.PI / 2)); } }
// against the warehouse: roller doors, AC units, utility boxes, wall lights, bins
for (let i = 0, x = -HALF + 5; x < HALF - 4; x += 7.5, i++) { const fz = WH.z + WH.d / 2;
  put(i % 3 === 1 ? 'shutter_g' : 'shutter', x + 0.2, fz + 0.4, Math.PI, { sv: [3.4, 1.75, 1.3] });
  put('seclight', x, fz + 0.03, 0, { y: 3.4 });
  if (i % 2) putSolid(i % 4 === 1 ? 'ac' : 'ac_rust', x + 3.4, fz + 0.25, 0, { y: 0.32, ao: false }); else { putSolid(i % 4 ? 'ubox' : 'ubox2', x + 3, fz + 0.25, 0); }
  if (i % 3 === 2) { putSolid('can', x + 4.6, fz + 0.5, R()); put('bag', x + 5.2, fz + 0.6, R() * 6); } }
// along the side walls: pallets of drums, junction boxes, bins and bags
for (const sx of [-1, 1]) for (let z = -HALF + 16; z < HALF - 4; z += 5.5 + R() * 3) { const x = sx * (HALF - 0.9), k = R();
  if (hits(x, z, 0.6, 0.1)) continue;
  if (k < 0.3) { for (let i = 0; i < 3; i++) putSolid(['barrel_red', 'barrel_steel', 'barrel_blue'][R() * 3 | 0], x - sx * (i % 2) * 0.6, z + i * 0.62, R() * 6, { ao: i === 0 }); }
  else if (k < 0.5) putSolid(R() < 0.5 ? 'ubox' : 'ubox2', x + sx * 0.4, z, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
  else if (k < 0.7) { putSolid('can_rust', x, z, R() * 6); put('bag', x - sx * 0.5, z + 0.6, R() * 6); put('bag', x, z + 1.1, R() * 6); }
  else if (k < 0.85) { put('tyre', x, z, 0, { y: 0.08 }); put('tyre', x, z, 0.5, { y: 0.25 }); put('tyre', x - sx * 0.7, z + 0.4, 1, { y: 0.08 }); solid(x - 0.6, z - 0.4, x + 0.6, z + 0.9, 0.5); }
  else putSolid('jersey2', x - sx * 0.3, z, Math.PI / 2); }
// chain-link fence along the south edge, street lamps, hydrants and manholes
{ const fw = 2; for (let x = -HALF; x < HALF; x += fw) { put('fence', x + fw / 2, HALF, 0); put('fpost', x, HALF, 0); } }
for (const x of [-30, -10, 10, 30]) for (const z of [-HALF + 13, HALF - 2]) put('lamp', x, z, Math.PI / 2);
for (const [x, z] of [[-HALF + 1.5, -12], [HALF - 1.5, 9], [18, -HALF + 13]]) putSolid('hydrant', x, z, R() * 6);
for (const [x, z] of [[-8, 0.2], [16, -0.6], [-28, 21.5], [6, -21]]) put('manhole', x, z, R() * 6, { y: 0.03 });

Promise.all(Object.keys(PL).map(async name => {
  const spec = PROP[name]; if (!spec) return; const g = await loader.loadAsync(`props/${spec.f}.glb`); const root = g.scene; root.updateMatrixWorld(true);
  let nodes = [root]; const origin = new THREE.Vector3();
  if (spec.match) { nodes = root.children.filter(c => spec.match.test(c.name)); const b = root.getObjectByName(spec.base); if (b) b.getWorldPosition(origin); origin.y = 0; }
  if (name === 'fence') { const bb = new THREE.Box3(); nodes.forEach(n => bb.expandByObject(n)); origin.set((bb.min.x + bb.max.x) / 2, 0, (bb.min.z + bb.max.z) / 2); }
  const shift = new THREE.Matrix4().makeTranslation(-origin.x, 0, -origin.z), list = PL[name];
  for (const n of nodes) n.traverse(o => { if (!o.isMesh) return; const local = shift.clone().multiply(o.matrixWorld);
    if (spec.f === 'street_lamp_01' && o.material.transparent) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0xffd9a8); o.material.emissiveIntensity = 3; }
    if (name.startsWith('shutter')) { o.material = o.material.clone(); o.material.color.setScalar(0.62); }
    const mp = o.geometry.morphAttributes.position;   // instancing can't drive shape keys: bake the first one in (the roller door's closed curtain)
    if (mp && mp.length) { const pos = o.geometry.attributes.position, d = mp[0]; for (let i = 0; i < pos.count; i++) pos.setXYZ(i, ...(o.geometry.morphTargetsRelative ? [pos.getX(i) + d.getX(i), pos.getY(i) + d.getY(i), pos.getZ(i) + d.getZ(i)] : [d.getX(i), d.getY(i), d.getZ(i)])); pos.needsUpdate = true; o.geometry.computeVertexNormals(); }
    o.geometry.morphAttributes = {};
    if (o.geometry.attributes.uv && !o.geometry.attributes.uv1) o.geometry.setAttribute('uv1', o.geometry.attributes.uv);
    const im = new THREE.InstancedMesh(o.geometry, o.material, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    list.forEach((p, i) => { q.setFromAxisAngle(up, p.yaw); m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(...p.sv)).multiply(local); im.setMatrixAt(i, m); });
    im.castShadow = name !== 'manhole'; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); });
})).then(() => { window.PROPS_READY = true; $('load').textContent = 'Ready'; }).catch(e => { console.error(e); window.PROPS_READY = true; });

/* ---------- enemies (PS2 library soldiers for now) and the first-person rifle ---------- */
const mtex = tl.load('../models.png'); mtex.colorSpace = THREE.SRGBColorSpace; mtex.flipY = false; mtex.anisotropy = aniso;
const libMat = new THREE.MeshStandardMaterial({ map: mtex, roughness: 0.62, metalness: 0.15, vertexColors: true });
let LIB = null;
function libGeo(name, pose) {
  const q = LIB.m[name], b = LIB.buf, nv = q.nv, nc = q.nc;
  const P = new Int16Array(b, q.p, nv * 3), N = new Int8Array(b, q.n, nv * 3), B = new Uint8Array(b, q.b, nv), I = new Uint16Array(b, q.i, nc), U = new Uint16Array(b, q.u, nc * 2);
  const pos = new Float32Array(nc * 3), nor = new Float32Array(nc * 3), uv = new Float32Array(nc * 2), col = new Float32Array(nc * 3), v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  const mats = q.parts.map((pt, k) => pose ? pose(k, pt) : { m: new THREE.Matrix4().makeTranslation(...(pt.bind || [0, 0, 0])), c: [1, 1, 1] });
  for (let c = 0; c < nc; c++) { const i = I[c], pt = mats[B[i]];
    v.set(P[i * 3] * q.s, P[i * 3 + 1] * q.s, P[i * 3 + 2] * q.s).applyMatrix4(pt.m); n.set(N[i * 3] / 127, N[i * 3 + 1] / 127, N[i * 3 + 2] / 127).applyMatrix3(nm.getNormalMatrix(pt.m)).normalize();
    pos.set([v.x, v.y, v.z], c * 3); nor.set([n.x, n.y, n.z], c * 3); uv.set([U[c * 2] / 65535, U[c * 2 + 1] / 65535], c * 2); col.set(pt.c, c * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
const bots = [];
fetch('models.json').then(r => r.json()).then(j => { const s = atob(j.d), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); LIB = { m: j.m, buf: u.buffer };
  const RB = mulberry(5);
  for (let i = 0; i < 6; i++) { let x, z, k = 0; do { x = (RB() - 0.5) * 80; z = (RB() - 0.5) * 70; } while ((hits(x, z, 1.2, 0.1) || Math.hypot(x, z) < 12) && ++k < 50);
    const m = new THREE.Mesh(libGeo('sol' + i), libMat); m.position.set(x, 0, z); m.rotation.y = RB() * 6.28; m.castShadow = m.receiveShadow = true; scene.add(m); contact(x, z, 1.2, 1.2); bots.push({ m, a: m.rotation.y, t: RB() * 10, hp: 100, name: ['VIPER', 'KODIAK', 'RAVEN', 'GHOST', 'BISHOP', 'NOMAD'][i], home: [x, z] }); }
  buildGun();
});

/* ---------- first-person view: rifle plus full arms (sleeves up past the elbow, gloved hands, straight wrists) ---------- */
const gunScene = new THREE.Scene(), gunCam = new THREE.PerspectiveCamera(55, 1, 0.01, 10);
const gsun = new THREE.DirectionalLight(0xffc090, 2.2); gsun.position.set(-0.6, 1, 0.4); gunScene.add(gsun); gunScene.environmentIntensity = 0.8;
const gun = new THREE.Group(); gunScene.add(gun);
const GP = { x: 0.12, y: -0.17, z: -0.3, rx: 0.02, ry: 0.06, rz: 0.04 };   // viewmodel placement: low right, angled in toward the crosshair
let arms = new THREE.Group(); gun.add(arms); const armsHip = arms, armsAds = new THREE.Group(); armsAds.visible = false; gun.add(armsAds);
const GRIP = {   // rifle space: pistol grip behind the magazine, left hand under the handguard
  rg: new THREE.Vector3(0, -0.075, 0.066), rAxis: new THREE.Vector3(0, -1, 0.42), rR: 0.02, lg: new THREE.Vector3(0, 0.026, -0.33), lAxis: new THREE.Vector3(0, 0, -1), lR: 0.036,
  rS: new THREE.Vector3(0.1, -0.12, 0.34), rPole: new THREE.Vector3(1, -0.7, 0.1), lS: new THREE.Vector3(-0.3, -0.16, 0.24), lPole: new THREE.Vector3(-0.6, -1, 0), UP: 0.3, FORE: 0.27 };
function seg(a, b, r0, r1, mat, rs = 18) {   // a tapered limb from point a to b
  const d = b.clone().sub(a), L = d.length(), g = new THREE.CylinderGeometry(r1, r0, L, rs, 4, true); g.translate(0, L / 2, 0);
  const m = new THREE.Mesh(g, mat); m.position.copy(a); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); arms.add(m); return m; }
function ball(p, r, mat) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), mat); m.position.copy(p); arms.add(m); return m; }
function ik(S, H, a, b, pole) {   // two-bone IK: elbow position for shoulder S reaching H
  const d = H.clone().sub(S), L = Math.min(d.length(), a + b - 1e-3), dir = d.normalize();
  const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - x * x));
  const p = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize(); return S.clone().add(dir.clone().multiplyScalar(x)).add(p.multiplyScalar(h));
}
function hand(C, axis, R, W, palmDir, fingerDir, thumbDir) {   // a gloved fist around a grip of radius R centred at C along axis; the wrist W feeds straight into the palm
  const g = axis.clone().normalize(), perp = v => v.clone().sub(g.clone().multiplyScalar(v.dot(g))).normalize();
  const p = perp(palmDir), f = perp(fingerDir), t = perp(thumbDir);
  const palm = C.clone().add(p.clone().multiplyScalar(R + 0.018));
  const blk = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.085, 0.075, 3, 0.016), M.glove);   // the palm and back of the hand
  blk.matrix.makeBasis(p, g, p.clone().cross(g)).setPosition(palm); blk.matrixAutoUpdate = false; arms.add(blk);
  const st = f.clone().applyAxisAngle(g, 1.5);   // start on the palm side, sweep towards the fingertips
  for (let k = 0; k < 4; k++) {   // four fingers, three bones each, curling round the far side of the grip
    const r = 0.0098 - k * 0.0007, along = g.clone().multiplyScalar((k - 1.5) * 0.0225 + (k === 3 ? 0.002 : 0)), rad = R + r * 0.95, n = 3, sweep = 1.85 - k * 0.1;
    let prev = C.clone().add(along).add(st.clone().applyAxisAngle(g, 0.35).multiplyScalar(rad + 0.006)); ball(prev, r * 1.08, M.glove);
    for (let j = 1; j <= n; j++) { const ang = -(j / n) * sweep, q = C.clone().add(along).add(st.clone().applyAxisAngle(g, ang).multiplyScalar(rad));
      seg(prev, q, r, r * (j === n ? 0.9 : 0.97), M.glove, 10); ball(q, r * (j === n ? 0.9 : 1.0), M.glove); prev = q; } }
  const t0 = palm.clone().add(t.clone().multiplyScalar(0.02)).add(g.clone().multiplyScalar(-0.03)), t1 = C.clone().add(t.clone().multiplyScalar(R + 0.012)).add(g.clone().multiplyScalar(-0.045));
  seg(t0, t1, 0.014, 0.011, M.glove, 10); ball(t1, 0.011, M.glove);
  seg(W, palm, 0.034, 0.036, M.glove, 14);
}
function arm(S, H, pole, axis, R, palm, fing, thumb) {
  const E = ik(S, H, GRIP.UP, GRIP.FORE + 0.06, pole), f = H.clone().sub(E).normalize(), W = H.clone().sub(f.clone().multiplyScalar(0.075));
  seg(S, E, 0.058, 0.05, M.sleeve); ball(E, 0.05, M.sleeve); seg(E, W, 0.048, 0.038, M.sleeve);
  for (const [t, r] of [[0.25, 0.047], [0.45, 0.045], [0.62, 0.043], [0.84, 0.041]]) {   // fabric folds bunched on the forearm
    const c = E.clone().lerp(W, t), d = W.clone().sub(E).normalize(), fold = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0055, 6, 20), M.sleeve);
    fold.position.copy(c); fold.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d); fold.rotateZ(t * 7); fold.scale.set(1, 0.92, 1); arms.add(fold); } seg(W.clone().sub(f.clone().multiplyScalar(0.03)), W, 0.044, 0.04, M.glove, 14);
  hand(H, axis, R, W, palm, fing, thumb);
}
function buildArms() { arms.clear(); if (arms === armsHip) armsAds.clear();
  arm(GRIP.rS, GRIP.rg, GRIP.rPole, GRIP.rAxis, GRIP.rR, new THREE.Vector3(0.5, 0, 1), new THREE.Vector3(-0.2, 0, -1), new THREE.Vector3(-1, 0, 0));
  arm(GRIP.lS, GRIP.lg, GRIP.lPole, GRIP.lAxis, GRIP.lR, new THREE.Vector3(-0.7, -0.7, 0), new THREE.Vector3(1, 0.1, 0), new THREE.Vector3(-0.9, 0.5, 0));
  arms.traverse(o => { if (o.isMesh && o.geometry.attributes.uv) o.geometry.setAttribute('uv1', o.geometry.attributes.uv); });
  if (arms === armsHip) {   // aiming down sights: the support arm drops low and out of the way instead of crossing the view
    const lS = GRIP.lS.clone(); arms = armsAds; GRIP.lS.set(-0.2, -0.34, 0.16); buildArms(); GRIP.lS.copy(lS); arms = armsHip; }
}
function buildGun() {
  const rifle = new THREE.Mesh(libGeo('rifle', () => ({ m: new THREE.Matrix4(), c: [1.15, 1.15, 1.2] })), libMat); gun.add(rifle);
  const bb = window.RIFLE_BB = rifle.geometry.boundingBox; flash.position.set((bb.min.x + bb.max.x) / 2, bb.min.y + (bb.max.y - bb.min.y) * 0.8, bb.min.z - 0.02); gun.add(flash);
  ADS.y = -(bb.max.y - 0.012); buildArms();
}

/* ---------- player and controls: the same landscape layout and touch scheme as the main YOUPEW game ---------- */
const phone = $('phone'), view = $('view');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let U = 4, ROT = 0, LAND = 1, LOCK = null, isTouch = touch, playing = false, mdx = 0, mdy = 0;
const EYE = 1.65, CEYE = 1.12, MAG = 30;
const P = { p: new THREE.Vector3(0, EYE, 4), yaw: 0, pitch: 0, vy: 0, bob: 0, mv: 0, hp: 100, mag: MAG, res: 150, nades: 3, ads: 0, cr: 0, rl: 0, kick: 0, cd: 0, kills: 0 };
const K = {}, I = { mx: 0, my: 0, lx: 0, ly: 0, fire: false, aimT: false, aimM: false, sprint: false, crouch: false, jump: 0 };
// pointer position and movement in the game's own (landscape) frame, whichever way the phone is held
const pl = e => { const r = phone.getBoundingClientRect(); return ROT === 2 ? [r.width - (e.clientX - r.left), r.height - (e.clientY - r.top)] : ROT > 0 ? [e.clientY - r.top, r.width - (e.clientX - r.left)] : ROT < 0 ? [r.height - (e.clientY - r.top), e.clientX - r.left] : [e.clientX - r.left, e.clientY - r.top]; };
const dl = (dx, dy) => ROT === 2 ? [-dx, -dy] : ROT > 0 ? [dy, -dx] : ROT < 0 ? [-dy, dx] : [dx, dy];
const hap = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (_) {} };
function setTouch(v) { isTouch = v; phone.classList.toggle('touch', v); }
setTouch(touch);
function start() {
  ainit(); if (playing) return; playing = true; phone.classList.add('play'); hud(); radio('start', 0.3);
  if (touch) { LOCK = curAngle(); if (LOCK === 0 || LOCK === 180) LOCK = LAND * 90; resize(); }   // from here on the game stays put however the phone turns
  try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (_) {}
  if (!isTouch) try { view.requestPointerLock?.(); } catch (_) {}
}
$('play').addEventListener('click', e => { e.stopPropagation(); start(); });
addEventListener('pointerdown', () => { try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch (_) {} }, { once: true });
addEventListener('pointerdown', () => { if (AC && AC.state !== 'running') AC.resume(); }, true);
// no pinch or double-tap zoom: iPhone Safari ignores user-scalable=no, so stop its gestures here
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1 || (e.scale && e.scale !== 1)) e.preventDefault(); }, { passive: false });
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
{ let lastT = 0; document.addEventListener('touchend', e => { const n = performance.now(); if (n - lastT < 320 && e.target.closest('#ctl,#view')) e.preventDefault(); lastT = n; }, { passive: false }); }

// keyboard and mouse
const ads = () => I.aimT || I.aimM;
function togAim() { I.aimT = !I.aimT; $('bA').classList.toggle('tg', I.aimT); }
function togCrouch() { SND.cloth(); I.crouch = !I.crouch; $('bS').classList.toggle('tg', I.crouch); }
addEventListener('keydown', e => { K[e.code] = 1; if (!playing) { if (e.code === 'Enter') start(); return; }
  if (e.code === 'Space') I.jump = 1; else if (e.code === 'KeyR') reload(); else if (e.code === 'KeyG') throwNade(); else if (e.code === 'KeyC') togCrouch(); else if (e.code === 'KeyE') togAim(); });
addEventListener('keyup', e => { K[e.code] = 0; });
view.addEventListener('contextmenu', e => e.preventDefault());
let vId = null, vx = 0, vy = 0;
view.addEventListener('pointerdown', e => { if (!playing) return; e.preventDefault();
  if (e.pointerType === 'touch') { setTouch(true); if (vId === null) { vId = e.pointerId; vx = e.clientX; vy = e.clientY; try { view.setPointerCapture(vId); } catch (_) {} } return; }
  setTouch(false); if (!document.pointerLockElement) try { view.requestPointerLock?.(); } catch (_) {}
  I.fire = !!(e.buttons & 1); I.aimM = !!(e.buttons & 2); });
view.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') { if (e.pointerId === vId) { const d = dl(e.clientX - vx, e.clientY - vy); mdx += d[0] * 2.4; mdy += d[1] * 2.4; vx = e.clientX; vy = e.clientY; } return; }
  if (playing && document.pointerLockElement) { mdx += e.movementX || 0; mdy += e.movementY || 0; } });
const vUp = e => { if (e.pointerType === 'touch') { if (e.pointerId === vId) vId = null; return; } I.fire = !!(e.buttons & 1); I.aimM = !!(e.buttons & 2); };
view.addEventListener('pointerup', vUp); view.addEventListener('pointercancel', vUp);
addEventListener('mousemove', e => { if (playing && document.pointerLockElement && e.target !== view) { mdx += e.movementX || 0; mdy += e.movementY || 0; } });
addEventListener('mousedown', e => { if (playing && document.pointerLockElement && e.target !== view) { I.fire = !!(e.buttons & 1); I.aimM = !!(e.buttons & 2); } });
addEventListener('mouseup', e => { if (document.pointerLockElement && e.target !== view) { I.fire = !!(e.buttons & 1); I.aimM = !!(e.buttons & 2); } });

// floating thumb sticks: they appear wherever the thumb lands inside their zone
function stick(zone, base, cb, dbl, tap, far) { let id = null, ox = 0, oy = 0, tD = 0, tU = -1e9, mxd = 0; const knob = base.querySelector('i');
  const mv = e => { if (e.pointerId !== id) return; const q = pl(e); let dx = q[0] - ox, dy = q[1] - oy; const d = Math.hypot(dx, dy), m = U * 11; if (d > mxd) mxd = d; if (far) far(dy < -m * 1.8); if (d > m) { dx *= m / d; dy *= m / d; } knob.style.transform = `translate(${dx}px,${dy}px)`; cb(dx / m, dy / m); };
  zone.addEventListener('pointerdown', e => { setTouch(true); if (id !== null) return; id = e.pointerId; mxd = 0; if (dbl) { const n = performance.now(); dbl(n - tU < 340 && tU - tD < 300); tD = n; } else tD = performance.now();
    try { zone.setPointerCapture(id); } catch (_) {} const q = pl(e); ox = q[0]; oy = q[1]; base.style.cssText = `left:${ox}px;top:${oy}px;right:auto;bottom:auto;margin:calc(var(--u)*-11) 0 0 calc(var(--u)*-11)`; base.classList.add('on'); e.preventDefault(); });
  zone.addEventListener('pointermove', mv);
  const up = e => { if (e.pointerId !== id) return; id = null; if (tap && performance.now() - tD < 240 && mxd < U * 2.2) tap(); if (dbl) { tU = performance.now(); dbl(false); } if (far) far(false); knob.style.transform = ''; base.classList.remove('on'); base.style.cssText = ''; cb(0, 0); };
  zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up); }
const STK = 1.5; let sprD = false, sprF = false;
const sprSet = () => { const v = sprD || sprF; if (v !== I.sprint) { I.sprint = v; $('lb').classList.toggle('spr', v); if (v) hap(12); } };
stick($('lz'), $('lb'), (x, y) => { const d = Math.hypot(x, y) * STK, k = d > 1 ? STK / d : STK; I.mx = x * k; I.my = y * k; }, v => { sprD = v; sprSet(); }, null, v => { sprF = v; sprSet(); });
stick($('rz'), $('rb'), (x, y) => { const k = Math.sqrt(STK); I.lx = x * k; I.ly = y * k; }, null, () => { I.jump = 1; hap(8); });
// buttons: FIRE is held, AIM and CROUCH toggle; dragging a thumb on FIRE or AIM keeps aiming the view
function press(a, d) { switch (a) { case 'fire': I.fire = d; break; case 'aim': if (d) togAim(); break; case 'slide': if (d) togCrouch(); break; case 'reload': if (d) reload(); break; case 'nade': if (d) throwNade(); break; } }
document.querySelectorAll('[data-a]').forEach(b => { const a = b.dataset.a; let id = null, lx = 0, ly = 0;
  b.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setTouch(true); id = e.pointerId; try { b.setPointerCapture(id); } catch (_) {} lx = e.clientX; ly = e.clientY; b.classList.add('on'); press(a, true); e.preventDefault(); e.stopPropagation(); });
  b.addEventListener('pointermove', e => { if (e.pointerId !== id) return; if (a === 'fire' || a === 'aim') { const d = dl(e.clientX - lx, e.clientY - ly); mdx += d[0] * 2.4; mdy += d[1] * 2.4; } lx = e.clientX; ly = e.clientY; });
  const up = e => { if (e.pointerId !== id) return; id = null; b.classList.remove('on'); press(a, false); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); });

// HUD
function hud() { $('ammo').innerHTML = `<b>${P.rl > 0 ? '--' : P.mag}</b><i> / ${P.res}</i><br><u>M4 CARBINE</u> <i>· FRAG ${P.nades}</i>`; $('sK').textContent = P.kills + (P.kills === 1 ? ' kill' : ' kills');
  $('hpb').style.width = P.hp + '%'; $('hpt').textContent = P.hp; }
function feed(html) { const f = $('feed'), d = document.createElement('div'); d.innerHTML = html; f.appendChild(d); while (f.children.length > 4) f.removeChild(f.firstChild); setTimeout(() => d.remove(), 4000); }
let hitT = 0; const hitm = () => { hitT = 0.18; $('hitm').style.opacity = 1; };

/* ---------- sound: the main game's own recordings (gunfire, reloads, hits, death screams, radio callouts, wind) ---------- */
const SFX = {far_ak:[0,28800],far_shot:[29280,28800],far_snipe:[58560,28800],step1:[87840,3231],step2:[91551,3162],step3:[95193,3162],step4:[98835,3162],step5:[102477,3162],step6:[106119,3162],step7:[109761,3162],step8:[113403,3162],hit1:[117045,9600],hit2:[127125,9600],hit3:[137205,9600],hurt1:[147285,9600],hurt2:[157365,9600],yell1:[167445,7428],yell2:[175353,7472],yell3:[183305,8682],yell4:[192467,9471],yell5:[202418,10038],die1:[212936,15617],die2:[229033,16775],die3:[246288,17384],strain1:[264152,12963],strain2:[277595,12019],coin:[290094,5903],cloth1:[296477,12607],cloth2:[309564,8468],cloth3:[318512,11133],cloth4:[330125,9224],belt1:[339829,16287],belt2:[356596,12250],click:[369326,9435],latch:[379241,5073],land1:[384794,9796],land2:[395070,14014],r_out:[409564,6480],r_in:[416524,4080],r_cock:[421084,8160],p_out:[429724,4800],p_in:[435004,6000],p_slide:[441484,9120],bolt:[451084,8615],pump:[460179,10178],shell_in:[470837,5525],clip2:[476842,3996],casing1:[481318,6000],casing2:[487798,5937],casing3:[494215,6000],shell:[500695,7622],thunk:[508797,9688],ric1:[518965,4080],ric2:[523525,7551],ric3:[531556,5504],rung:[537540,6000],imp1:[544020,2203],imp2:[546703,2610],imp3:[549793,5861],woodhit1:[556134,3583],woodhit2:[560197,5461],wood1:[566138,7131],wood2:[573749,5599],glass1:[579828,8649],glass2:[588957,11725],rock:[601162,12299],chest:[613941,45600],fanfare:[660021,36000],burst:[696501,21600],winj:[718581,52002],whiz:[771063,22800],static:[794343,5947],blip:[800770,6000],prop:[807250,37680],heli:[845410,36000],wind:[881890,91200],scream1:[973570,40800],scream2:[1014850,40800],scream3:[1056130,40800],scream4:[1097410,37396],zg1:[1135286,18830],zg2:[1154596,17047],zg3:[1172123,18987],zg4:[1191590,19664],zg5:[1211734,18243],zg6:[1230457,19928],zg7:[1250865,22223],zg8:[1273568,18005],zg9:[1292053,26018],zatk1:[1318551,11118],zatk2:[1330149,11773],zatk3:[1342402,13614],zhit1:[1356496,13439],zhit2:[1370415,11663],zhit3:[1382558,12499],zdie1:[1395537,33463],zdie2:[1429480,36743],zdie3:[1466703,25475],zamb1:[1492658,50805],zamb2:[1543943,46032],zamb3:[1590455,16100],heart:[1607035,26400],pant:[1633915,74400],jackpot:[1708795,32400],riff1:[1741675,32400],riff2:[1774555,32400],riff3:[1807435,32400],sup_rifle:[1840315,9600],sup_pistol:[1850395,9600],sup_snipe:[1860475,9600],eng:[1870555,62640],eng_on:[1933675,44512],eng_off:[1978667,45448],door:[2024595,14115],rpg:[2039190,18238],fwz:[2057908,24491]};
let AC = null, MG = null, HG = null; const RB = {};
const rv = n => 1 + (Math.random() * n | 0);
function ainit() { if (AC) { if (AC.state !== 'running') AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; return; }
  MG = AC.createGain(); MG.gain.value = 0.9; const cp = AC.createDynamicsCompressor(); cp.threshold.value = -5; cp.knee.value = 4; cp.ratio.value = 5; cp.attack.value = 0.002; cp.release.value = 0.09;
  MG.connect(cp); cp.connect(AC.destination); HG = AC.createGain(); HG.connect(cp);
  // iOS starts audio only from inside a touch: play one silent sample now
  try { const b = AC.createBuffer(1, 1, 22050), s = AC.createBufferSource(); s.buffer = b; s.connect(AC.destination); s.start(0); } catch (_) {}
  const dec = b => new Promise((res, rej) => AC.decodeAudioData(b, res, rej)), get = u => fetch('../' + u).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); });
  for (const k of ['g_rifle1', 'g_rifle2', 'g_boom1', 'g_boom2', 'k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'start']) get(k + '.wav').then(dec).then(b => { RB[k] = b; }).catch(() => {});
  get('sfx.wav').then(dec).then(b => { const q = b.sampleRate / 24000, d = b.getChannelData(0);
    for (const k in SFX) { const o = Math.round(SFX[k][0] * q), n = Math.max(1, Math.min(d.length - o, Math.round(SFX[k][1] * q))), c = AC.createBuffer(1, n, b.sampleRate); c.getChannelData(0).set(d.subarray(o, o + n)); RB[k] = c; }
    amb(); }).catch(() => {});
}
function smp(k, v, pan, rate, delay, keep, bus) { const b = RB[k]; if (!AC || !b || v < 0.004) return; try { const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = b; s.playbackRate.value = (rate || 1) * (0.96 + Math.random() * 0.08); g.gain.value = v;
  s.connect(g); if (pan && AC.createStereoPanner) { const p = AC.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); p.connect(bus || MG); } else g.connect(bus || MG); s.start(AC.currentTime + (delay || 0)); if (keep) keep.push(s); } catch (e) {} }
let ambS = null; function amb() { if (ambS || !AC || !RB.wind) return; try { ambS = AC.createBufferSource(); ambS.buffer = RB.wind; ambS.loop = true; const g = AC.createGain(); g.gain.value = 0.16; ambS.connect(g); g.connect(MG); ambS.start(); } catch (e) {} }
let radioT = 0; function radio(k, d) { if (!AC || AC.currentTime < radioT) return; smp('static', 0.4, 0, 1, d); const b = RB[k]; if (!b) return;
  try { const a = AC.createBufferSource(), g = AC.createGain(), f = AC.createBiquadFilter(); a.buffer = b; f.type = 'lowpass'; f.frequency.value = 1700; g.gain.value = 0.9; a.connect(f); f.connect(g); g.connect(MG); a.start(AC.currentTime + d + 0.14); radioT = AC.currentTime + d + 0.14 + b.duration; } catch (e) {} }
// where a sound is in the world: distance and left/right pan from the camera
function where(p) { const dx = p.x - camera.position.x, dz = p.z - camera.position.z, d = Math.hypot(dx, dz) || 1; return [d, clamp((dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw)) / d, -1, 1)]; }
let stepN = 0, thudT = 0; const relSrc = []; function relStop() { for (const q of relSrc) try { q.stop(); } catch (e) {} relSrc.length = 0; }
const SND = {
  rifle: () => { smp('g_rifle' + rv(2), 0.95); for (let i = 0; i < 1; i++) smp('casing' + rv(3), 0.2, 0.3, 1.5 + Math.random() * 0.5, 0.25 + Math.random() * 0.1); },
  dry: () => smp('click', 0.6),
  reload: t => { relStop(); const q = (k, v, f, r) => smp(k, v, 0, r || 1, t * f, relSrc); q('r_out', 0.85, 0); q('r_in', 0.95, 0.4); q('r_cock', 0.95, 0.6); },
  step: v => smp('step' + (1 + stepN++ % 8), (v || 0.5) * 1.15, 0, 0.94 + Math.random() * 0.1),
  jump: () => smp('cloth2', 0.4, 0, 1.15), land: v => { smp('land1', Math.min(1, 0.3 + 0.55 * v)); smp('cloth4', 0.3); },
  cloth: () => smp('cloth' + rv(4), 0.5), ui: () => smp('click', 0.5, 0, 1.2), pin: () => smp('latch', 0.6, 0, 1.3),
  ric: (p, kind) => { const [d, pan] = where(p), v = clamp(1.4 - d / 30, 0.15, 1); smp(kind === 'metal' ? 'ric' + rv(3) : 'imp' + rv(3), 0.6 * v, pan); },
  hitm: head => { const n = performance.now(); if (n - thudT < 60 || !AC) return; thudT = n; const t = AC.currentTime, g = MG.gain;
    try { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0.24, t + 0.03); g.setValueAtTime(0.24, t + 0.16); g.linearRampToValueAtTime(0.9, t + 0.32); } catch (e) {}
    smp('imp2', 2.6, 0, 1.2, 0.035, null, HG); smp('thunk', 2.4, 0, 0.78, 0.035, null, HG); smp('hit' + rv(3), 1.8, 0, 1.05, 0.04, null, HG); if (head) smp('imp2', 2.3, 0, 1.85, 0.085, null, HG); },
  die: p => { const [d, pan] = where(p), v = clamp(1.3 - d / 40, 0.2, 1); smp('scream' + rv(4), 0.85 * v, pan, 0.95 + Math.random() * 0.1); smp('land2', 0.5 * v, pan, 0.8, 0.6); },
  kill: () => { smp('jackpot', 1, 0, 1, 0.08); if (Math.random() < 0.7) radio('k' + rv(6), 0.45); },
  boom: p => { const [d, pan] = where(p), v = clamp(1.5 - d / 60, 0.3, 1.4); smp(Math.random() < 0.5 ? 'g_boom1' : 'g_boom2', v, pan, 0.85); smp('rock', 0.5 * v, pan, 1, 0.18); },
  bounce: p => { const [d, pan] = where(p); smp('thunk', clamp(0.7 - d / 30, 0.1, 0.6), pan, 1.4); },
  start: () => { smp('start', 0.8); },
};

/* ---------- weapon: hitscan rifle with muzzle flash, recoil, impacts, frag grenades ---------- */
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(0.25, '#ffd890'); r.addColorStop(0.6, '#ff7a1a55'); r.addColorStop(1, '#0000'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc070, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
flash.visible = false; flash.scale.setScalar(0.16);
const flashL = new THREE.PointLight(0xffa860, 0, 9, 2); scene.add(flashL);
const sparks = []; for (let i = 0; i < 24; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd8a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.visible = false; scene.add(s); sparks.push({ s, t: 0, v: new THREE.Vector3() }); }
const puffs = []; for (let i = 0; i < 16; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x9a948a, depthWrite: false, transparent: true, opacity: 0 })); s.visible = false; scene.add(s); puffs.push({ s, t: 0 }); }
let spI = 0, pfI = 0;
function impact(p, blood) { for (let k = 0; k < 3; k++) { const q = sparks[spI++ % sparks.length]; q.s.position.copy(p); q.t = 0.18; q.s.visible = true; q.s.scale.setScalar(blood ? 0.22 : 0.12); q.s.material.color.set(blood ? 0x8a1010 : 0xffd8a0); q.s.material.blending = blood ? THREE.NormalBlending : THREE.AdditiveBlending; q.v.set(Math.random() - 0.5, Math.random() * 1.2, Math.random() - 0.5).multiplyScalar(3); }
  const f = puffs[pfI++ % puffs.length]; f.s.position.copy(p); f.t = 0.8; f.s.visible = true; f.s.material.color.set(blood ? 0x6a0e0e : 0x9a948a); }
// ray against the yard: wall and container boxes, then soldiers, then the ground
function rayBox(o, d, c) { let t0 = 0, t1 = 200; const lo = [c[0], 0, c[1]], hi = [c[2], c[4], c[3]], oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
  for (let a = 0; a < 3; a++) { if (Math.abs(dd[a]) < 1e-9) { if (oo[a] < lo[a] || oo[a] > hi[a]) return Infinity; continue; } let ta = (lo[a] - oo[a]) / dd[a], tb = (hi[a] - oo[a]) / dd[a]; if (ta > tb) [ta, tb] = [tb, ta]; t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return Infinity; } return t0; }
function cast(o, d) { let best = d.y < 0 ? -o.y / d.y : 200, bot = null;
  for (const c of colliders) { if (c[4] < 0.3) continue; const t = rayBox(o, d, c); if (t < best) best = t; }
  for (const b of bots) { if (b.dead) continue; const px = o.x - b.m.position.x, pz = o.z - b.m.position.z, A = d.x * d.x + d.z * d.z, B = 2 * (px * d.x + pz * d.z), C = px * px + pz * pz - 0.42 * 0.42, D = B * B - 4 * A * C; if (D < 0) continue;
    const t = (-B - Math.sqrt(D)) / (2 * A), y = o.y + d.y * t; if (t > 0 && t < best && y > 0 && y < 1.85) { best = t; bot = { b, head: y > 1.5 }; } }
  return { t: best, bot }; }
const _o = new THREE.Vector3(), _d = new THREE.Vector3();
function shoot() {
  if (P.rl > 0 || P.cd > 0) return; if (P.mag <= 0) { if (P.res <= 0 && P.cd < -0.3) { SND.dry(); P.cd = 0.3; } reload(); return; }
  P.mag--; P.cd = 0.095; SND.rifle(); P.kick = Math.min(P.kick + 1, 3); hud();
  const spread = (ads() ? 0.003 : 0.016) * (1 + P.mv), cr = P.cr > 0.5 ? 0.7 : 1;
  _o.copy(camera.position); _d.set((Math.random() - 0.5) * spread * cr, (Math.random() - 0.5) * spread * cr, -1).normalize().applyEuler(camera.rotation);
  const r = cast(_o, _d), hp = _o.clone().addScaledVector(_d, Math.min(r.t, 150) - 0.04);
  if (r.t < 150) { impact(hp, !!r.bot); if (!r.bot) SND.ric(hp, hp.y > 0.05 ? 'metal' : 'ground'); }
  if (r.bot) { const b = r.bot.b; b.hp -= r.bot.head ? 100 : 34; hitm(); hap(10); SND.hitm(r.bot.head); if (b.hp <= 0) kill(b, r.bot.head); }
  flash.visible = true; flash.material.rotation = Math.random() * 6.28; flash.scale.setScalar(0.12 + Math.random() * 0.08);
  flashL.position.copy(camera.position).addScaledVector(_d, 1.2); flashL.intensity = 26;
  P.pitch = clamp(P.pitch + (ads() ? 0.0035 : 0.006), -1.45, 1.45); P.yaw += (Math.random() - 0.5) * 0.004;
  if (P.mag === 0) setTimeout(reload, 250);
}
function kill(b, head) { SND.die(b.m.position); SND.kill(); b.dead = 1; b.fall = 0; b.respawn = 7; P.kills++; hud(); feed(`<span style="color:var(--acc)">YOU</span> ✕ ${b.name}${head ? ' · HEADSHOT' : ''}`); }
function reload() { if (P.rl > 0 || P.mag >= MAG || P.res <= 0) return; P.rl = 1.7; SND.reload(1.7); hud(); }
const nades = [], nadeGeo = new THREE.SphereGeometry(0.05, 10, 8), nadeMat = new THREE.MeshStandardMaterial({ color: 0x3c4630, roughness: 0.6, metalness: 0.3 });
function throwNade() { if (!playing || P.nades <= 0) return; P.nades--; hud(); SND.pin();
  const m = new THREE.Mesh(nadeGeo, nadeMat); m.castShadow = true; m.position.copy(camera.position); scene.add(m);
  const d = new THREE.Vector3(0, 0.25, -1).normalize().applyEuler(camera.rotation); nades.push({ m, v: d.multiplyScalar(15), t: 2.2 }); }
const boom = new THREE.PointLight(0xffa040, 0, 26, 1.6); scene.add(boom);
function explode(p) { SND.boom(p); boom.position.copy(p).setY(p.y + 1); boom.intensity = 900; hap(40);
  for (let k = 0; k < 8; k++) { const f = puffs[pfI++ % puffs.length]; f.s.position.copy(p).add(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.8, (Math.random() - 0.5) * 2)); f.t = 1.6; f.s.visible = true; f.s.material.color.set(0x4a4642); }
  for (let k = 0; k < 10; k++) { const q = sparks[spI++ % sparks.length]; q.s.position.copy(p); q.t = 0.5; q.s.visible = true; q.s.scale.setScalar(0.5); q.s.material.color.set(0xffb060); q.s.material.blending = THREE.AdditiveBlending; q.v.set(Math.random() - 0.5, Math.random() * 1.5, Math.random() - 0.5).multiplyScalar(9); }
  for (const b of bots) if (!b.dead && b.m.position.distanceTo(p) < 6) kill(b, false); }
function weapon(dt) {
  P.cd -= dt; if (I.fire && playing) shoot();
  if (P.rl > 0 && (P.rl -= dt) <= 0) { const n = Math.min(MAG - P.mag, P.res); P.mag += n; P.res -= n; P.rl = 0; hud(); }
  P.kick = Math.max(0, P.kick - dt * 9);
  if (flash.visible && P.cd < 0.06) flash.visible = false; flashL.intensity *= Math.exp(-dt * 40); boom.intensity *= Math.exp(-dt * 7);
  for (const q of sparks) if (q.s.visible) { q.t -= dt; q.v.y -= 9 * dt; q.s.position.addScaledVector(q.v, dt); q.s.material.opacity = clamp(q.t * 6, 0, 1); if (q.t <= 0) q.s.visible = false; }
  for (const f of puffs) if (f.s.visible) { f.t -= dt; f.s.position.y += dt * 0.5; f.s.scale.setScalar(0.3 + (1 - f.t) * 0.9); f.s.material.opacity = clamp(f.t, 0, 0.5); if (f.t <= 0) f.s.visible = false; }
  for (let i = nades.length - 1; i >= 0; i--) { const n = nades[i]; n.t -= dt; n.v.y -= 12 * dt; const np = n.m.position.clone().addScaledVector(n.v, dt);
    if (hits(np.x, np.z, 0.06, np.y)) { n.v.x *= -0.4; n.v.z *= -0.4; } else n.m.position.copy(np);
    if (n.m.position.y < 0.05) { if (n.v.y < -2) SND.bounce(n.m.position); n.m.position.y = 0.05; n.v.y *= -0.35; n.v.x *= 0.6; n.v.z *= 0.6; }
    if (n.t <= 0) { explode(n.m.position); scene.remove(n.m); nades.splice(i, 1); } }
  if (hitT > 0 && (hitT -= dt) <= 0) $('hitm').style.opacity = 0;
}

function move(dt) {
  // look: drags (mouse, view, FIRE/AIM) plus the right stick as a rate control, slower while aiming
  const a = ads(), sens = 0.0026 * (a ? 0.62 : 1); P.yaw -= mdx * sens; P.pitch -= mdy * sens; mdx = mdy = 0;
  const ar = a ? 0.55 : 1; P.yaw -= I.lx * Math.abs(I.lx) * 3.41 * ar * dt; P.pitch -= I.ly * Math.abs(I.ly) * 2.2 * ar * dt; P.pitch = clamp(P.pitch, -1.45, 1.45);
  let mx = I.mx + (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0), mz = -I.my + (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0); const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
  const spr = (I.sprint || K.ShiftLeft) && mz > 0.3 && !a && P.cr < 0.5, sp = spr ? 7.2 : P.cr > 0.5 ? 2.4 : a ? 3 : 4.6;
  const s = Math.sin(P.yaw), c = Math.cos(P.yaw), vx = (mx * c - mz * s) * sp, vz = (-mx * s - mz * c) * sp;
  const nx = P.p.x + vx * dt, nz = P.p.z + vz * dt; if (!hits(nx, P.p.z, 0.35)) P.p.x = nx; if (!hits(P.p.x, nz, 0.35)) P.p.z = nz;
  P.cr = THREE.MathUtils.lerp(P.cr, I.crouch || K.ControlLeft ? 1 : 0, 1 - Math.exp(-12 * dt)); const eye = EYE + (CEYE - EYE) * P.cr;
  if (I.jump) { I.jump = 0; if (P.p.y <= eye + 0.01) { P.vy = 4.6; SND.jump(); if (I.crouch) togCrouch(); } }
  P.vy -= 13 * dt; const air = P.p.y > eye + 0.01; P.p.y = Math.max(eye, P.p.y + P.vy * dt); if (P.p.y <= eye) { if (air && P.vy < -3) SND.land(Math.min(1, -P.vy / 9)); P.vy = 0; }
  P.mv = THREE.MathUtils.lerp(P.mv, Math.min(1, Math.hypot(vx, vz) / 4.6), 1 - Math.exp(-10 * dt)); const st0 = Math.floor(P.bob / Math.PI); P.bob += dt * (spr ? 12 : 9) * P.mv; if (Math.floor(P.bob / Math.PI) !== st0 && P.p.y <= eye + 0.01 && P.mv > 0.25) SND.step((spr ? 0.6 : 0.42) * (P.cr > 0.5 ? 0.5 : 1));
  P.ads = THREE.MathUtils.lerp(P.ads, a ? 1 : 0, 1 - Math.exp(-14 * dt)); phone.classList.toggle('ads', P.ads > 0.6);
  const fov = 72 - 22 * P.ads; if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
}

/* ---------- post: AO, bloom, tone mapping, grade ---------- */
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
let ao = null;
if (NOAO) composer.addPass(new RenderPass(scene, camera));
else { ao = new N8AOPass(scene, camera, 1, 1); Object.assign(ao.configuration, { aoRadius: 1.6, distanceFalloff: 0.6, intensity: 2.6, halfRes: touch, gammaCorrection: false, aoSamples: touch ? 8 : 16, denoiseSamples: 4, denoiseRadius: 8 }); composer.addPass(ao); }
const clampPass = new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);c.rgb=(c.r==c.r&&c.g==c.g&&c.b==c.b)?min(c.rgb,vec3(12.)):vec3(0.);gl_FragColor=c;}' });
composer.addPass(clampPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.5, 3.2); composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;varying vec2 vUv;
  void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;float l=dot(c,vec3(.299,.587,.114));
  c=mix(vec3(l),c,1.12);c=c*c*(3.-2.*c)*.3+c*.7;
  c+=mix(vec3(-.01,.0,.025),vec3(.035,.012,-.02),smoothstep(.15,.85,l));
  vec2 q=vUv-.5;c*=1.-dot(q,q)*.6;gl_FragColor=vec4(clamp(c,0.,1.),1.);}` });
composer.addPass(grade);

// landscape only, like the main game: when the phone is held upright the whole game is turned on its side
function curAngle() { const so = screen.orientation; const o = typeof window.orientation === 'number' ? window.orientation : so ? (so.angle === 90 ? 90 : so.angle === 270 ? -90 : so.angle === 180 ? 180 : 0) : 0; return o; }
// Before PLAY an upright phone shows the game on its side, like the main game. After PLAY the game is locked to the landscape
// it started in: when Safari turns the page, the game is turned back so it never moves on the phone.
function resize() { const iw = innerWidth, ih = innerHeight, o = curAngle();
  if (LOCK !== null) { let r = ((LOCK - o) % 360 + 540) % 360 - 180; ROT = r === 90 ? 1 : r === -90 ? -1 : Math.abs(r) === 180 ? 2 : 0; }
  else { const port = touch && ih > iw * 1.05; if (!port) { if (o === 90) LAND = 1; else if (o === -90) LAND = -1; } ROT = port ? LAND : 0; }
  const side = ROT === 1 || ROT === -1, aw = side ? ih : iw, ah = side ? iw : ih;
  let h = ah, w = Math.min(aw, Math.round(ah * 19.5 / 9)); if (w / h < 1.25) { w = aw; h = Math.min(ah, Math.round(aw * 9 / 16)); }
  phone.style.width = w + 'px'; phone.style.height = h + 'px'; phone.style.transform = 'translate(-50%,-50%)' + (ROT ? ' rotate(' + (ROT === 2 ? 180 : ROT * 90) + 'deg)' : ''); U = h / 100; phone.style.setProperty('--u', U + 'px');
  renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = gunCam.aspect = w / h; gunCam.fov = 55; camera.updateProjectionMatrix(); gunCam.updateProjectionMatrix(); }
addEventListener('resize', resize); addEventListener('orientationchange', () => { resize(); setTimeout(resize, 120); setTimeout(resize, 500); }); screen.orientation?.addEventListener?.('change', () => setTimeout(resize, 60)); resize();
let last = performance.now(), fps = 60, fT = 0;
function frame(t) {
  if (!window.NEXT_PAUSE) requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - last) / 1000); last = t; fps = fps * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05;
  move(dt); weapon(dt); bots_(dt); step(dt);
  if ((fT += dt) > 0.5) { fT = 0; $('fps').textContent = Math.round(fps) + ' fps'; }
}
const ADS = { x: 0, y: -0.1, z: -0.36 };
function bots_(dt) { for (const b of bots) { b.t += dt;
  if (b.dead) { b.fall = Math.min(1, b.fall + dt * 2.6); b.m.rotation.x = -b.fall * b.fall * 1.5; b.m.position.y = 0.12 * b.fall;
    if ((b.respawn -= dt) <= 0) { b.dead = 0; b.hp = 100; b.m.rotation.x = 0; b.m.position.y = 0; } continue; }
  b.m.rotation.y = b.a + Math.sin(b.t * 0.4) * 0.6; } }
function step(dt) {
  camera.position.copy(P.p); camera.position.y += Math.sin(P.bob) * 0.03 * P.mv; camera.rotation.set(P.pitch, P.yaw, 0, 'YXZ');
  const ts = 96 / sun.shadow.mapSize.x, cx = Math.round(P.p.x / ts) * ts, cz = Math.round(P.p.z / ts) * ts;   // shadow box follows in whole texels
  sun.target.position.set(cx, 0, cz); sun.position.set(cx + sunDir.x * 120, sunDir.y * 120 + 8, cz + sunDir.z * 120);
  armsAds.visible = P.ads > 0.5; armsHip.visible = !armsAds.visible;
  const k = P.ads, h = 1 - k, bw = h * 0.7 + 0.15, rl = P.rl > 0 ? Math.sin(Math.min(1, (1.7 - P.rl) / 1.7) * Math.PI) : 0;
  gun.position.set(GP.x * h + ADS.x * k + Math.cos(P.bob * 0.5) * 0.008 * P.mv * bw, GP.y * h + ADS.y * k - Math.abs(Math.sin(P.bob * 0.5)) * 0.012 * P.mv * bw - rl * 0.09, GP.z * h + ADS.z * k + P.kick * 0.012);
  gun.rotation.set(GP.rx * h + P.kick * 0.012 - rl * 0.5, GP.ry * h, GP.rz * h + rl * 0.35);
  if (RAW) renderer.render(scene, camera); else composer.render();
  renderer.autoClear = false; renderer.clearDepth(); renderer.render(gunScene, gunCam); renderer.autoClear = true;
}
if (QS.has('play')) start();
requestAnimationFrame(frame);
window.NEXT = { RB, start, press, I, ADS, bots, cast, GP, P, renderer, scene, camera, THREE, M, sun, composer, bloom, ao, gun, arms, step, gunScene, gunCam, GRIP, buildArms };

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
