import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  EffectComposer, EffectPass, RenderPass, BloomEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { buildGrounds, buildTower, updateCars, updateSiteNight } from './scene-site.js';
import { buildPlate, buildInterior } from './scene-interiors.js';
import './style.css';

const BASE = import.meta.env.BASE_URL;
const PHONE_INTL = '+918557917777';
const PHONE_LOCAL = '85579 17777';

const $ = (sel) => document.querySelector(sel);
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;

// Phones and small/coarse-pointer screens take the lightweight render path:
// cheaper pixel ratio and shadow maps so they stay near 60 FPS.
const LOW_POWER = typeof window !== 'undefined' &&
  (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 720);

// N8AO + bloom are strictly opt-in (?postfx=1). The default path renders the
// scene directly, which keeps laptop integrated GPUs smooth during motion.
const ENABLE_POSTFX = (() => {
  try {
    return new URLSearchParams(window.location.search).get('postfx') === '1';
  } catch (e) {
    return false;
  }
})();

const state = {
  units: [],
  floors: [],
  project: null,
  selectedFloor: 1,
  selectedUnit: null,
  mode: 'tower',
  time: 0.6,
  theme: 'warm',
};

const FH = 3.2;
const FLOOR_COUNT = 12;
const WALL_H = 2.9;

async function init() {
  const data = await fetch(`${BASE}units.json`).then((r) => {
    if (!r.ok) throw new Error(`units.json ${r.status}`);
    return r.json();
  });
  state.units = data.units;
  state.floors = data.floors;
  state.project = data.project;

  // CC0 Poly Haven assets are local files under public/; both loaders fall back
  // cleanly (plain PBR materials / box furniture) if a file is missing.
  await Promise.all([loadPbrAssets(), loadFurnitureModels()]);
  createMaterials();
  const world = createWorld();
  document.documentElement.dataset.renderPath = world.composer ? 'postfx' : (LOW_POWER ? 'fast' : 'direct');
  document.documentElement.dataset.postfx = world.composer ? 'n8ao+bloom+smaa+aces' : 'off';
  window.__world = world;
  buildGrounds(world, mat, { addBox, makeSignTexture, applyPbr });
  buildTower(world, mat, { FH, FLOOR_COUNT, Parts, addBox, applyPbr });
  buildInterior(world, { WALL_H, addBox, openRoomModal, applyPbr, models: FURNITURE });
  setupUI(world);
  applyTimeOfDay(state.time);
  setMode('tower', { immediate: true });
  animate(world);

  window.__PETALS_READY = true;
  requestAnimationFrame(() => $('#loader').classList.add('done'));
}

/* ------------------------------------------------------------------ */
/* World                                                              */
/* ------------------------------------------------------------------ */

function createWorld() {
  const canvas = $('#scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW_POWER, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, LOW_POWER ? 1 : 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // The default fast path keeps three's own ACES tone mapping; the opt-in
  // post-processing chain tone maps inside the composer instead.
  renderer.toneMapping = (!LOW_POWER && ENABLE_POSTFX) ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (LOW_POWER) {
    // Phone GPUs: bake shadows once and only re-render them when the sun or the
    // view changes, instead of every frame.
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd9ecf3);
  scene.fog = new THREE.Fog(0xd9ecf3, 110, 380);

  // HDRI-style image based lighting for glass/metal reflections and soft contact light.
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();
  } catch (e) {
    console.warn('[PETALS] Environment map unavailable:', e);
  }

  const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 900);
  camera.position.set(52, 40, 64);
  camera.rotation.order = 'YXZ';

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.target.set(0, 18, 0);
  controls.minDistance = 14;
  controls.maxDistance = 190;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.minPolarAngle = 0.18;
  controls.enablePan = false;

  const hemi = new THREE.HemisphereLight(0xcfe0ea, 0x6b5a44, 0.6);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(60, 120, 40);
  sun.castShadow = true;
  const shadowSize = window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.camera.left = -70;
  sun.shadow.camera.right = 70;
  sun.shadow.camera.top = 90;
  sun.shadow.camera.bottom = -40;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 420;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  scene.add(sun.target);

  const world = { canvas, renderer, scene, camera, controls, hemi, sun, lowPower: LOW_POWER };
  // Invisible ground plane used to reject floor picks that are really aimed at
  // the ground under the open stilt area.
  const groundProxy = new THREE.Mesh(
    new THREE.PlaneGeometry(600, 600),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  groundProxy.rotation.x = -Math.PI / 2;
  groundProxy.position.y = 0.02;
  groundProxy.updateMatrixWorld();
  world.groundProxy = groundProxy;
  if (ENABLE_POSTFX && !LOW_POWER) createComposer(world);
  return world;
}

// Desktop pipeline: N8AO contact shadows -> bloom -> ACES tone mapping -> SMAA.
// The mobile fast path skips all of this and renders straight to the canvas.
function createComposer(world) {
  const { renderer, scene, camera } = world;
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));

  const n8ao = new N8AOPostPass(scene, camera, renderer.domElement.width, renderer.domElement.height);
  n8ao.configuration.aoRadius = 2.4;
  n8ao.configuration.distanceFalloff = 1.0;
  n8ao.configuration.intensity = 2.0;
  n8ao.configuration.halfRes = true;
  n8ao.setQualityMode('Medium');
  composer.addPass(n8ao);

  const bloom = new BloomEffect({
    intensity: 0.42,
    luminanceThreshold: 0.82,
    luminanceSmoothing: 0.22,
    mipmapBlur: true,
  });
  const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
  const smaa = new SMAAEffect();
  composer.addPass(new EffectPass(camera, bloom, tone, smaa));

  world.composer = composer;
  world.n8ao = n8ao;
  return composer;
}

const mat = {};

/* ------------------------------------------------------------------ */
/* CC0 PBR textures & furniture models (Poly Haven, see scripts/fetch-assets.mjs) */
/* ------------------------------------------------------------------ */

const PBR = {};
const FURNITURE = {};
const PBR_ROLES = ['marble', 'oak', 'fabric', 'concrete', 'asphalt', 'paving', 'grass'];
const MODEL_ROLES = ['sofa', 'bed', 'dining', 'lamp', 'plant'];
const texLoader = new THREE.TextureLoader();

async function loadPbrAssets() {
  const load = (url, srgb) => new Promise((resolve) => {
    texLoader.load(url, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 4;
      resolve(t);
    }, undefined, () => resolve(null));
  });
  await Promise.all(PBR_ROLES.map(async (role) => {
    const base = `${BASE}textures/${role}/`;
    const [map, normalMap, roughnessMap] = await Promise.all([
      load(`${base}color.jpg`, true),
      load(`${base}normal.jpg`, false),
      load(`${base}roughness.jpg`, false),
    ]);
    PBR[role] = { map, normalMap, roughnessMap };
  }));
}

// Clones share the decoded image, so each material can use its own repeat.
function applyPbr(target, role, repeat = 1) {
  const set = PBR[role];
  if (!target || !set || !set.map) return target;
  const take = (tex, srgb) => {
    if (!tex) return null;
    const t = tex.clone();
    t.repeat.set(repeat, repeat);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  target.map = take(set.map, true);
  target.normalMap = take(set.normalMap, false);
  target.roughnessMap = take(set.roughnessMap, false);
  target.needsUpdate = true;
  return target;
}

async function loadFurnitureModels() {
  const loader = new GLTFLoader();
  await Promise.all(MODEL_ROLES.map(async (role) => {
    try {
      const gltf = await loader.loadAsync(`${BASE}models/${role}.glb`);
      const root = gltf.scene;
      root.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      root.position.set(-center.x, -box.min.y, -center.z);
      const wrapper = new THREE.Group();
      wrapper.add(root);
      wrapper.userData.size = size;
      FURNITURE[role] = wrapper;
    } catch (e) {
      console.warn(`[PETALS] Furniture model "${role}" unavailable, using PBR fallback mesh.`);
      FURNITURE[role] = null;
    }
  }));
}

function createMaterials() {
  mat.sand = new THREE.MeshStandardMaterial({ color: 0xd8a06a, roughness: 0.78 });
  mat.sandDark = new THREE.MeshStandardMaterial({ color: 0xb97e4a, roughness: 0.84 });
  mat.char = new THREE.MeshStandardMaterial({ color: 0x3d4148, roughness: 0.65, metalness: 0.08 });
  mat.charLight = new THREE.MeshStandardMaterial({ color: 0x545962, roughness: 0.7 });
  mat.slab = new THREE.MeshStandardMaterial({ color: 0xd8cfc2, roughness: 0.88 });
  mat.glass = new THREE.MeshStandardMaterial({
    color: 0x5b7c8e,
    roughness: 0.12,
    metalness: 0.82,
    emissive: 0xffb366,
    emissiveIntensity: 0,
  });
  mat.rail = new THREE.MeshStandardMaterial({
    color: 0xc8dce2,
    transparent: true,
    opacity: 0.36,
    roughness: 0.1,
    metalness: 0.5,
    depthWrite: false,
  });
  mat.planter = new THREE.MeshStandardMaterial({ color: 0x766c5f, roughness: 0.92 });
  mat.leaf = new THREE.MeshStandardMaterial({ color: 0x587d44, roughness: 0.9 });
  mat.leafDark = new THREE.MeshStandardMaterial({ color: 0x416032, roughness: 0.92 });
  mat.trunk = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 1 });
  mat.ground = new THREE.MeshStandardMaterial({ color: 0x6f8a52, roughness: 0.96 });
  mat.lawn = new THREE.MeshStandardMaterial({ color: 0x7ea05b, roughness: 0.92 });
  mat.paving = new THREE.MeshStandardMaterial({ color: 0x9b968e, roughness: 0.88 });
  mat.curb = new THREE.MeshStandardMaterial({ color: 0xc46b56, roughness: 0.85 });
  mat.wallWhite = new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.88 });
  mat.asphalt = new THREE.MeshStandardMaterial({ color: 0x35373b, roughness: 0.94 });
  mat.gate = new THREE.MeshStandardMaterial({ color: 0x2b2d31, roughness: 0.55, metalness: 0.35 });
  mat.distant = new THREE.MeshStandardMaterial({ color: 0x96958e, roughness: 0.95 });
  mat.hill = new THREE.MeshStandardMaterial({ color: 0x687559, roughness: 1 });

  // Real CC0 PBR surfaces (color + normal + roughness) on the site's key materials.
  applyPbr(mat.ground, 'grass', 46);
  applyPbr(mat.lawn, 'grass', 14);
  applyPbr(mat.asphalt, 'asphalt', 8);
  applyPbr(mat.paving, 'paving', 8);
  applyPbr(mat.sand, 'marble', 2);
  applyPbr(mat.sandDark, 'marble', 2);
  applyPbr(mat.slab, 'concrete', 3);
  applyPbr(mat.wallWhite, 'concrete', 2);
  applyPbr(mat.planter, 'concrete', 2);
  applyPbr(mat.curb, 'concrete', 1);
}

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                   */
/* ------------------------------------------------------------------ */

function addBox(parent, w, h, d, material, x, y, z, ry = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  if (ry) mesh.rotation.y = ry;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

class Parts {
  constructor() {
    this.map = new Map();
  }
  add(material, w, h, d, x, y, z, ry = 0) {
    const geo = new THREE.BoxGeometry(w, h, d);
    if (ry) geo.rotateY(ry);
    geo.translate(x, y, z);
    if (!this.map.has(material)) this.map.set(material, []);
    this.map.get(material).push(geo);
  }
  build(parent) {
    for (const [material, geos] of this.map) {
      const merged = mergeGeometries(geos);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    this.map.clear();
  }
}

function makeLabel(text, opts = {}) {
  const { color = '#f4eee3', bg = 'rgba(20,18,16,0.88)', height = 0.9, font = '600 56px Georgia, serif' } = opts;
  const pad = 30;
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = font;
  const textWidth = Math.ceil(probe.measureText(text).width);
  const c = document.createElement('canvas');
  c.width = textWidth + pad * 2;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.font = font;
  ctx.fillStyle = bg;
  roundRect(ctx, 0, 0, c.width, c.height, 22);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const material = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  const aspect = c.width / c.height;
  sprite.scale.set(height * aspect, height, 1);
  return sprite;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function makeSignTexture(title, sub) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 288;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#161310';
  ctx.fillRect(0, 0, 1024, 288);
  ctx.strokeStyle = '#c9a97a';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, 984, 248);
  ctx.fillStyle = '#ecdfc6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 118px Georgia, serif';
  ctx.fillText(title, 512, 128);
  ctx.font = '26px "Segoe UI", sans-serif';
  ctx.fillStyle = '#b59f7b';
  ctx.fillText(sub.split('').join('\u200a'), 512, 224);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/* ------------------------------------------------------------------ */
/* Scene builders live in ./scene-site.js and ./scene-interiors.js */
/* ------------------------------------------------------------------ */
/* UI                                                                 */
/* ------------------------------------------------------------------ */

function setupUI(world) {
  const floorSelect = $('#floorSelect');
  for (const floor of state.floors) {
    const opt = document.createElement('option');
    const n = state.units.filter((u) => u.floor === floor.floor).length;
    opt.value = String(floor.floor);
    opt.textContent = `Floor ${floor.floor} (${n})`;
    floorSelect.appendChild(opt);
  }
  floorSelect.value = '1';

  const cta = $('#ctaWhatsApp');
  cta.href = waHref('');

  $('#brand').addEventListener('click', () => {
    setNav(world, 'residences');
    setMode('tower');
  });

  $('#mainNav').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-nav]');
    if (btn) setNav(world, btn.dataset.nav);
  });

  floorSelect.addEventListener('change', () => {
    state.selectedFloor = Number(floorSelect.value);
    state.selectedUnit = null;
    floorSelect.blur();
    if (state.mode !== 'cutaway') setMode('cutaway');
    else {
      buildPlate(world, state.selectedFloor, { state, mat, FH, addBox, makeLabel, applyPbr });
      updateFloorPanel(world);
      flyTo(world, cutawayCam(world), cutawayTarget(world));
    }
  });

  const sheetToggle = $('#floorSheetToggle');
  if (sheetToggle) {
    sheetToggle.addEventListener('click', () => {
      const panel = $('#floorPanel');
      const expanded = panel.classList.toggle('expanded');
      sheetToggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      const count = state.units.filter((u) => u.floor === state.selectedFloor).length;
      sheetToggle.textContent = expanded ? 'Minimize ▼' : `Show all ${count} flats ▲`;
      sheetToggle.blur();
    });
  }

  $('#btnTower').addEventListener('click', () => setMode('tower'));
  $('#btnCutaway').addEventListener('click', () => setMode('cutaway'));
  $('#btnWalk').addEventListener('click', () => setMode('walk'));
  $('#btnBackTower').addEventListener('click', () => setMode('tower'));
  $('#btnExitWalk').addEventListener('click', () => setMode('tower'));
  $('#btnTheme').addEventListener('click', () => toggleTheme(world));
  $('#flatWalkBtn').addEventListener('click', () => {
    const unit = state.selectedUnit ? state.units.find((u) => u.id === state.selectedUnit) : null;
    closeModal($('#flatModal'));
    if (unit) selectBhkLayout(world, unit.type);
    setMode('walk');
  });
  for (const btn of document.querySelectorAll('#bhkSwitcher [data-bhk]')) {
    btn.addEventListener('click', () => {
      selectBhkLayout(world, btn.dataset.bhk);
      btn.blur();
    });
  }
  $('#flatModalClose').addEventListener('click', () => closeModal($('#flatModal')));
  $('#roomModalClose').addEventListener('click', () => closeModal($('#roomModal')));
  $('#amenitiesClose').addEventListener('click', () => {
    $('#amenitiesPanel').hidden = true;
    setNavActive('residences');
  });
  $('#flatModal').addEventListener('click', (e) => {
    if (e.target === $('#flatModal')) closeModal($('#flatModal'));
  });
  $('#roomModal').addEventListener('click', (e) => {
    if (e.target === $('#roomModal')) closeModal($('#roomModal'));
  });

  $('#sunSlider').addEventListener('input', (e) => {
    applyTimeOfDay(Number(e.target.value) / 100);
  });

  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    if (state.mode === 'walk') world.walk.keys.add(e.code);
    if (e.code === 'Escape') {
      closeModal($('#flatModal'));
      closeModal($('#roomModal'));
    }
  });
  document.addEventListener('keyup', (e) => world.walk.keys.delete(e.code));

  setupCanvasInputs(world);
  setupJoystick(world);
  renderAmenities(world);

  window.addEventListener('resize', () => {
    world.camera.aspect = window.innerWidth / window.innerHeight;
    world.camera.updateProjectionMatrix();
    world.renderer.setSize(window.innerWidth, window.innerHeight);
    if (world.composer) world.composer.setSize(window.innerWidth, window.innerHeight);
  });
}

function waHref(extra) {
  const msg = `Hi PETALS team, I would like to book a viewing.${extra ? ` ${extra}` : ''}`;
  return `https://wa.me/${PHONE_INTL.replace('+', '')}?text=${encodeURIComponent(msg)}`;
}

function setNavActive(name) {
  for (const b of document.querySelectorAll('#mainNav button')) b.classList.toggle('active', b.dataset.nav === name);
}

function setNav(world, name) {
  setNavActive(name);
  $('#amenitiesPanel').hidden = name !== 'amenities';
  $('#arrivalCard').hidden = name !== 'arrival';
  if (name === 'arrival') {
    if (state.mode === 'walk') setMode('tower');
    world.introProgress = 0;
    world.introTarget = 0;
    world.controls.enabled = false;
    $('#towerHint').textContent = 'Scroll to enter through PETALS Gate → reveal the tower';
    flyTo(world, new THREE.Vector3(-78, 7.5, -23), new THREE.Vector3(-42, 6, -23), 1.0);
  }
  if (name === 'amenities' && state.mode === 'walk') setMode('tower');
}

function closeModal(el) {
  el.hidden = true;
}

function renderAmenities(world) {
  const groups = [
    { title: 'Indoor lifestyle', items: ['Banquet hall', 'Table tennis', 'Reading lounge', 'Library', 'Chess', 'Carrom board'] },
    { title: 'Outdoor lifestyle', items: ['Outdoor gym', 'Amphitheatre', 'Kids play area', 'Gazebo', 'Open sit-outs'] },
    { title: 'Facilities & security', items: ['Fire fighting system', 'Ample parking', 'Entrance gate with security', 'CCTV surveillance', 'Solar PV system', 'OTIS elevators with ARD', 'DG backup'] },
  ];
  const body = $('#amenitiesBody');
  body.innerHTML = '';
  for (const group of groups) {
    const div = document.createElement('div');
    div.className = 'amenity-group';
    div.innerHTML = `<h3>${group.title}</h3><ul>${group.items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
    body.appendChild(div);
  }
  const gallery = document.createElement('div');
  gallery.className = 'gallery';
  const shots = [
    ['page05-entrance-gate.png', 'Entrance gate'],
    ['page06-elevation.png', 'Elevation'],
    ['page07-evening.png', 'Evenings'],
    ['page08-birds-eye.png', "Bird's eye"],
  ];
  for (const [src, caption] of shots) {
    const fig = document.createElement('figure');
    fig.innerHTML = `<img src="${BASE}images/${src}" alt="${caption}" loading="lazy"><figcaption>${caption}</figcaption>`;
    gallery.appendChild(fig);
  }
  body.appendChild(gallery);
}

/* ------------------------------------------------------------------ */
/* Flat details                                                       */
/* ------------------------------------------------------------------ */

function updateFloorPanel(world) {
  const floorNo = state.selectedFloor;
  const floorUnits = state.units.filter((u) => u.floor === floorNo);
  const refuge = state.floors.find((f) => f.floor === floorNo)?.refuge;
  $('#floorTitleNo').textContent = String(floorNo).padStart(2, '0');
  $('#floorTitle').textContent = `Floor ${floorNo}`;
  const counts = {};
  for (const u of floorUnits) counts[u.type] = (counts[u.type] || 0) + 1;
  const meta = Object.entries(counts)
    .map(([t, c]) => `${c} × ${t}`)
    .join(' · ');
  $('#floorMeta').textContent = `${floorUnits.length} residences · ${meta}${refuge ? ` · Refuge area at ${refuge}` : ''}`;

  const grid = $('#flatGrid');
  grid.innerHTML = '';  for (const u of floorUnits) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'flat-card';
    if (u.id === state.selectedUnit) card.classList.add('selected');
    card.innerHTML = `
      <div class="fc-top"><span class="fc-id">${u.id}</span><span class="fc-type">${u.type}</span></div>
      <div class="fc-sub">Wing ${u.wing} · ${u.salableSqft} sq.ft</div>
      <div class="fc-status">${u.status}</div>`;
    card.addEventListener('click', () => selectUnit(world, u.id));
    grid.appendChild(card);
  }
  if (refuge) {
    const card = document.createElement('div');
    card.className = 'flat-card refuge';
    card.innerHTML = `
      <div class="fc-top"><span class="fc-id">${refuge}</span><span class="fc-type">Refuge</span></div>
      <div class="fc-sub">Open refuge area · fire norms</div>
      <div class="fc-status">Not for sale</div>`;
    grid.appendChild(card);
  }

  const sheetToggle = $('#floorSheetToggle');
  if (sheetToggle) {
    const expanded = $('#floorPanel').classList.contains('expanded');
    sheetToggle.textContent = expanded ? 'Minimize ▼' : `Show all ${floorUnits.length} flats ▲`;
  }

  $('#floorWhatsApp').href = waHref(`I am interested in Floor ${floorNo}.`);
  updateCta();
}

function selectUnit(world, id) {
  state.selectedUnit = id;
  const unit = state.units.find((u) => u.id === id);
  if (!unit) return;

  let selectedPad = null;
  for (const pad of world.platePads || []) {
    const active = pad.userData.unitId === id;
    if (active) selectedPad = pad;
    pad.material.emissiveIntensity = active ? 0.55 : 0.08;
    pad.scale.setScalar(active ? 1.04 : 1);
  }
  if (selectedPad && state.mode === 'cutaway') {
    const floorY = (unit.floor - 1) * FH;
    const px = selectedPad.position.x;
    const pz = selectedPad.position.z;
    const sideZ = pz >= 0 ? 1 : -1;
    flyTo(
      world,
      new THREE.Vector3(px * 0.75 + 4.5, floorY + 9.2, 6 + pz + sideZ * 9.5),
      new THREE.Vector3(px, floorY + 0.6, 6 + pz),
      0.85
    );
  }
  for (const card of document.querySelectorAll('.flat-card')) {
    card.classList.toggle('selected', card.querySelector('.fc-id')?.textContent === id);
  }

  $('#flatModalNo').textContent = unit.id;
  $('#flatModalTitle').textContent = `${unit.type} · Wing ${unit.wing}`;
  const carpetSqft = Math.round(unit.carpetSqm * 10.7639);
  const rows = [
    ['Flat', unit.id],
    ['Floor', unit.floor],
    ['Type', unit.type],
    ['Carpet area', `${unit.carpetSqm} sq.m · ${carpetSqft} sq.ft`],
    unit.terraceSqm ? ['Formed terrace', `${unit.terraceSqm} sq.m`] : ['Balcony', `${unit.balconySqm} sq.m`],
    ['Salable area', `${unit.salableSqm} sq.m · ${unit.salableSqft} sq.ft`],
    ['Status', unit.status],
    ['Price', unit.price],
  ];
  $('#flatModalSpecs').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('#flatWhatsApp').href = waHref(`I am interested in Flat ${unit.id} (Floor ${unit.floor}, ${unit.type}).`);
  $('#flatModal').hidden = false;
  updateCta();
}

function updateCta() {
  const unit = state.selectedUnit ? state.units.find((u) => u.id === state.selectedUnit) : null;
  const extra = unit
    ? `I am interested in Flat ${unit.id} (Floor ${unit.floor}, ${unit.type}).`
    : state.mode === 'cutaway'
      ? `I am interested in Floor ${state.selectedFloor}.`
      : '';
  $('#ctaWhatsApp').href = waHref(extra);
}

/* ------------------------------------------------------------------ */
/* Modes                                                              */
/* ------------------------------------------------------------------ */

function setMode(mode, { immediate = false } = {}) {
  state.mode = mode;
  document.body.dataset.mode = mode;
  const world = window.__world;
  if (!world) return;

  world.tower.visible = mode !== 'walk';
  world.grounds.visible = true;
  world.interior.visible = mode === 'walk';
  world.plate.visible = mode === 'cutaway';
  if (world.roof) world.roof.visible = mode !== 'cutaway';
  world.controls.enabled = mode !== 'walk';

  $('#btnTower').classList.toggle('active', mode === 'tower');
  $('#btnCutaway').classList.toggle('active', mode === 'cutaway');
  $('#btnWalk').classList.toggle('active', mode === 'walk');
  $('#towerHint').classList.toggle('hide', mode !== 'tower');
  $('#floorPicker').style.display = mode === 'walk' ? 'none' : '';
  $('#floorPanel').hidden = mode !== 'cutaway';
  $('#walkHud').hidden = mode !== 'walk';
  $('#ctaBar').style.display = mode === 'walk' ? 'none' : '';

  if (mode === 'tower') {
    for (const g of world.floorGroups) {
      g.visible = true;
      g.position.y = g.userData.baseY;
      g.scale.setScalar(1);
    }
    if (world.roof) world.roof.position.y = world.roof.userData.baseY;
    world.plate.visible = false;
    world.liftAnim = null;
    if (immediate) {
      world.introProgress = 0;
      world.introTarget = 0;
      world.controls.enabled = false;
      applyIntroPose(world, 0);
      $('#towerHint').textContent = 'Scroll to enter through PETALS Gate → reveal the tower';
    } else {
      world.introProgress = 1;
      world.introTarget = 1;
      world.controls.enabled = true;
      $('#towerHint').textContent = 'Drag to orbit · scroll to zoom · hover a floor · click to open its plan';
      flyTo(world, new THREE.Vector3(-72, 48, -74), new THREE.Vector3(-14, 10, -10), 1.25);
    }
  } else if (mode === 'cutaway') {
    world.introProgress = 1;
    world.introTarget = 1;
    for (const g of world.floorGroups) {
      g.position.y = g.userData.baseY;
      g.scale.setScalar(1);
      g.visible = immediate ? g.userData.floor < state.selectedFloor : true;
    }
    buildPlate(world, state.selectedFloor, { state, mat, FH, addBox, makeLabel, applyPbr });
    world.plate.position.z = 6;
    updateFloorPanel(world);
    if (immediate) {
      world.camera.position.copy(cutawayCam(world));
      world.controls.target.copy(cutawayTarget(world));
      world.controls.update();
    } else {
      world.liftAnim = { t: 0, dur: 0.65, floor: state.selectedFloor };
      flyTo(world, cutawayCam(world), cutawayTarget(world), 1.15);
    }
  } else if (mode === 'walk') {
    enterWalk(world);
  }
  markShadowsDirty(world);
  updateCta();
}

function cutawayCam(world) {
  const y = (state.selectedFloor - 1) * FH;
  const tgt = cutawayTarget(world);
  // Keep the horizontal viewing angle the user already has: only the height and
  // the framing target move when entering Cutaway or changing floors.
  let dx = world.camera.position.x - world.controls.target.x;
  let dz = world.camera.position.z - world.controls.target.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-3) {
    dx = 18;
    dz = 30;
  } else {
    const dist = clamp(len, 20, 60);
    dx = (dx / len) * dist;
    dz = (dz / len) * dist;
  }
  return new THREE.Vector3(tgt.x + dx, y + 17, tgt.z + dz);
}

function cutawayTarget(world) {
  const y = (state.selectedFloor - 1) * FH;
  const xOff = window.innerWidth > 900 ? 4.5 : 0;
  // On phones/tablets the floor sheet covers the lower third, so aim slightly
  // below the plate to keep it centred in the visible upper area.
  const yOff = window.innerWidth <= 900 ? -3.6 : 0;
  return new THREE.Vector3(xOff, y + 1.0 + yOff, 6);
}

/* ------------------------------------------------------------------ */
/* Camera fly & Smooth Floor Lift                                     */
/* ------------------------------------------------------------------ */

function flyTo(world, pos, target, dur = 1.15) {
  world.tween = {
    from: world.camera.position.clone(),
    to: pos.clone(),
    fromT: world.controls.target.clone(),
    toT: target.clone(),
    t: 0,
    dur,
  };
}

function markShadowsDirty(world) {
  if (world && world.lowPower && world.renderer) world.renderer.shadowMap.needsUpdate = true;
}

function updateTween(world, dt) {
  const tw = world.tween;
  if (!tw) return;
  const step = Math.min(dt, 0.05);
  tw.t += step / tw.dur;
  const p = Math.min(tw.t, 1);
  // Smootherstep: zero velocity and acceleration at both ends, so fly-ins glide.
  const k = p * p * p * (p * (p * 6 - 15) + 10);
  world.camera.position.lerpVectors(tw.from, tw.to, k);
  world.controls.target.lerpVectors(tw.fromT, tw.toT, k);
  world.camera.lookAt(world.controls.target);
  if (tw.t >= 1) world.tween = null;
}

function updateLiftAnim(world, dt) {
  const la = world.liftAnim;
  if (!la) return;
  const step = Math.min(dt, 0.05);
  la.t += step / la.dur;
  const p = Math.min(la.t, 1);
  const ease = 1 - Math.pow(1 - p, 3);
  for (const g of world.floorGroups) {
    if (g.userData.floor >= la.floor) {
      g.position.y = g.userData.baseY + ease * 42;
      g.scale.setScalar(1 - ease * 0.25);
      if (p >= 0.85) g.visible = false;
    } else {
      g.visible = true;
      g.position.y = g.userData.baseY;
      g.scale.setScalar(1);
    }
  }
  if (world.roof) {
    world.roof.position.y = world.roof.userData.baseY + ease * 42;
    if (p >= 0.85) world.roof.visible = false;
  }
  if (p >= 1) world.liftAnim = null;
}

/* ------------------------------------------------------------------ */
/* Canvas input                                                       */
/* ------------------------------------------------------------------ */

// A floor pick is only valid when the visible geometry under the cursor really
// belongs to that floor; ground, podium and stilt hits are rejected.
function pickFloorHit(world, raycaster) {
  const targets = [];
  if (world.floorSolidMeshes) {
    for (const list of Object.values(world.floorSolidMeshes)) targets.push(...list);
  }
  if (world.groundProxy) targets.push(world.groundProxy);
  if (!targets.length) return null;
  const hits = raycaster.intersectObjects(targets, false);
  if (!hits.length) return null;
  const first = hits[0];
  const floor = first.object.userData && first.object.userData.floor;
  if (!floor) return null;
  // Never treat the stilt parking / podium base as the first residential floor.
  if (floor === 1 && first.point.y < FH * 0.6) return null;
  return first;
}

function setupCanvasInputs(world) {
  const canvas = world.canvas;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down = null;
  let lastLook = null;

  const setPointer = (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    down = { x: e.clientX, y: e.clientY };
    lastLook = { x: e.clientX, y: e.clientY };
    if (state.mode === 'walk' && document.pointerLockElement !== canvas) canvas.setPointerCapture(e.pointerId);
  });

  // Floor hover picking is throttled to one raycast per frame so the merged
  // tower geometry never costs more than a few ms during motion.
  let hoverPending = null;
  let hoverRaf = 0;
  const runHoverPick = () => {
    hoverRaf = 0;
    const e = hoverPending;
    hoverPending = null;
    const tooltip = $('#tooltip');
    if (!e || state.mode !== 'tower') {
      if (tooltip) tooltip.hidden = true;
      return;
    }
    setPointer(e);
    raycaster.setFromCamera(pointer, world.camera);
    const hit = pickFloorHit(world, raycaster);
    if (hit) {
      const f = hit.object.userData.floor;
      const n = state.units.filter((u) => u.floor === f).length;
      tooltip.hidden = false;
      tooltip.innerHTML = `Floor <strong>${f}</strong> · ${n} residences available`;
      tooltip.style.left = `${e.clientX}px`;
      tooltip.style.top = `${e.clientY}px`;
      canvas.style.cursor = 'pointer';
    } else {
      tooltip.hidden = true;
      canvas.style.cursor = '';
    }
  };

  canvas.addEventListener('pointermove', (e) => {
    if (state.mode === 'walk') {
      if (document.pointerLockElement === canvas) {
        world.walk.yaw -= e.movementX * 0.0028;
        world.walk.pitch = clamp(world.walk.pitch - e.movementY * 0.0024, -1.15, 1.15);
      } else if (down && lastLook) {
        const dx = e.clientX - lastLook.x;
        const dy = e.clientY - lastLook.y;
        world.walk.yaw -= dx * 0.0045;
        world.walk.pitch = clamp(world.walk.pitch - dy * 0.0035, -1.15, 1.15);
        lastLook = { x: e.clientX, y: e.clientY };
      }
      return;
    }
    if (state.mode !== 'tower') {
      $('#tooltip').hidden = true;
      return;
    }
    // Touch has no hover: skip the raycast entirely while a finger drags.
    if (e.pointerType === 'touch') {
      $('#tooltip').hidden = true;
      return;
    }
    hoverPending = e;
    if (!hoverRaf) hoverRaf = requestAnimationFrame(runHoverPick);
  });

  canvas.addEventListener('pointerup', (e) => {
    const moved = down ? Math.hypot(e.clientX - down.x, e.clientY - down.y) : 999;
    down = null;
    lastLook = null;
    if (moved > 7) return;
    setPointer(e);
    raycaster.setFromCamera(pointer, world.camera);

    if (state.mode === 'tower') {
      const hit = pickFloorHit(world, raycaster);
      if (hit) {
        state.selectedFloor = hit.object.userData.floor;
        state.selectedUnit = null;
        $('#floorSelect').value = String(state.selectedFloor);
        setMode('cutaway');
      }
    } else if (state.mode === 'cutaway') {
      const hit = raycaster.intersectObjects(world.platePads || [], false)[0];
      if (hit?.object.userData.unitId) selectUnit(world, hit.object.userData.unitId);
    } else if (state.mode === 'walk') {
      const hit = raycaster.intersectObjects(world.hotspots, false)[0];
      if (hit) openRoomModal(world, hit.object.userData.room);
    }
  });

  canvas.addEventListener('pointercancel', () => {
    down = null;
    lastLook = null;
  });

  canvas.addEventListener('pointerleave', () => {
    $('#tooltip').hidden = true;
  });

  const lockBtn = $('#btnLockCursor');
  if (lockBtn) {
    lockBtn.addEventListener('click', () => {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      else canvas.requestPointerLock?.();
    });
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      lockBtn.textContent = locked ? 'Esc to Unlock' : 'Cursor Look';
      lockBtn.classList.toggle('active', locked);
    });
  }

  // Smooth scroll-driven Entrance-to-Tower fly-in
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (state.mode === 'tower' && world.introProgress < 0.995) {
        e.preventDefault();
        world.tween = null;
        const step = clamp(e.deltaY * 0.0014, -0.25, 0.25);
        world.introTarget = clamp((world.introTarget ?? 0) + step, 0, 1);
      }
    },
    { passive: false }
  );
  let touchY = null;
  canvas.addEventListener('touchstart', (e) => {
    if (state.mode === 'tower' && world.introProgress < 0.995 && e.touches.length === 1) touchY = e.touches[0].clientY;
  });
  canvas.addEventListener(
    'touchmove',
    (e) => {
      if (state.mode === 'tower' && world.introProgress < 0.995 && touchY != null && e.touches.length === 1) {
        e.preventDefault();
        const dy = touchY - e.touches[0].clientY;
        touchY = e.touches[0].clientY;
        world.introTarget = clamp((world.introTarget ?? 0) + dy * 0.0035, 0, 1);
      }
    },
    { passive: false }
  );

  for (const btn of document.querySelectorAll('#walkRoomsBar [data-jump]')) {
    btn.addEventListener('click', () => {
      const t = world.walkConfig?.jumpTargets?.[btn.dataset.jump];
      if (!t) return;
      world.walk.pos.set(t.x, 0, t.z);
      world.walk.yaw = t.yaw;
      world.walk.pitch = -0.05;
      btn.blur();
    });
  }

  world.controls.addEventListener('start', () => {
    world.tween = null;
  });
}

function setupJoystick(world) {
  const joystick = $('#joystick');
  const knob = joystick.querySelector('.joystick-knob');
  let active = null;

  const update = (e) => {
    const r = joystick.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const max = r.width / 2 - 12;
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    world.walk.joyX = dx / max;
    world.walk.joyY = -dy / max;
  };

  joystick.addEventListener('pointerdown', (e) => {
    active = e.pointerId;
    joystick.setPointerCapture(e.pointerId);
    update(e);
  });
  joystick.addEventListener('pointermove', (e) => {
    if (active === e.pointerId) update(e);
  });
  const end = (e) => {
    if (active !== e.pointerId) return;
    active = null;
    knob.style.transform = '';
    world.walk.joyX = 0;
    world.walk.joyY = 0;
  };
  joystick.addEventListener('pointerup', end);
  joystick.addEventListener('pointercancel', end);
}

/* ------------------------------------------------------------------ */
/* Walk                                                               */
/* ------------------------------------------------------------------ */

function enterWalk(world) {
  const w = world.walk;
  const baseY = world.interior ? world.interior.position.y : 0;
  world.camera.position.set(w.pos.x, baseY + 1.55, w.pos.z);
  world.camera.rotation.set(w.pitch, w.yaw, 0, 'YXZ');
  world.controls.enabled = false;
  $('#walkHint').textContent = window.matchMedia('(pointer: coarse)').matches
    ? 'Joystick to walk · drag to look · tap a room marker'
    : 'WASD / arrows to walk · drag to look · click a room marker';
}

function collides(world, x, z) {
  const r = 0.3;
  for (const c of world.colliders) {
    if (x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r) return true;
  }
  return false;
}

function updateWalk(world, dt) {
  const w = world.walk;
  const keys = w.keys;
  let fwd = 0;
  let str = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) str -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) str += 1;
  fwd += w.joyY;
  str += w.joyX;
  const len = Math.hypot(fwd, str);
  if (len > 1) {
    fwd /= len;
    str /= len;
  }
  const speed = 2.7;
  if (!w.vel) w.vel = new THREE.Vector2();
  const s = Math.sin(w.yaw);
  const c = Math.cos(w.yaw);
  const desiredX = (-s * fwd + c * str) * speed;
  const desiredZ = (-c * fwd - s * str) * speed;
  // Damped velocity gives smooth acceleration/deceleration while walking.
  const smooth = 1 - Math.exp(-dt * 9);
  w.vel.x += (desiredX - w.vel.x) * smooth;
  w.vel.y += (desiredZ - w.vel.y) * smooth;
  const dx = w.vel.x * dt;
  const dz = w.vel.y * dt;
  if (Math.abs(dx) > 1e-5) {
    const nx = w.pos.x + dx;
    if (!collides(world, nx, w.pos.z)) w.pos.x = nx; else w.vel.x = 0;
  }
  if (Math.abs(dz) > 1e-5) {
    const nz = w.pos.z + dz;
    if (!collides(world, w.pos.x, nz)) w.pos.z = nz; else w.vel.y = 0;
  }
  const baseY = world.interior ? world.interior.position.y : 0;
  world.camera.position.set(w.pos.x, baseY + 1.55, w.pos.z);
  world.camera.rotation.set(w.pitch, w.yaw, 0, 'YXZ');

  const dot = $('#minimapDot');
  if (dot) {
    dot.setAttribute('cx', w.pos.x.toFixed(2));
    dot.setAttribute('cy', w.pos.z.toFixed(2));
  }
  const rn = $('#walkRoomName');
  if (rn) {
    const x = w.pos.x;
    const z = w.pos.z;
    const hd = world.walkConfig?.hd || 5.1;
    const bhk = world.walkConfig?.bhk || '2BHK';
    rn.textContent =
      z > hd ? (bhk === '3BHK' ? 'Formed Terrace' : 'Balcony · Shirwal View') :
      z < 0.9 && ((bhk === '1.5BHK' && x > 2.2) || (bhk !== '1.5BHK' && x < -2.6)) ? 'Modular Kitchen' :
      z < 0.9 ? 'Living & Dining' :
      x < -1.8 ? 'Master Bedroom' :
      x < 1.6 && bhk !== '1BHK' ? (bhk === '1.5BHK' ? 'Study / Kids Room' : 'Bedroom 2') :
      'Bathroom';
  }
}

function selectBhkLayout(world, bhkType) {
  buildInterior(world, { WALL_H, addBox, openRoomModal, applyPbr, models: FURNITURE }, bhkType);
  for (const b of document.querySelectorAll('#bhkSwitcher [data-bhk]')) {
    b.classList.toggle('active', b.dataset.bhk === bhkType);
  }
  const tag = $('#walkUnitTag');
  if (tag && world.walkConfig) tag.textContent = world.walkConfig.tag;
  const mm = $('#walkMinimap');
  if (mm && world.walkConfig?.minimapSvg) mm.innerHTML = world.walkConfig.minimapSvg;
  if (state.theme === 'charcoal') {
    const palette = THEMES.charcoal;
    for (const [role, material] of Object.entries(world.themeMats)) {
      if (palette[role] != null) material.color.setHex(palette[role]);
    }
  }
  if (state.mode === 'walk') enterWalk(world);
}

function openRoomModal(world, key) {
  const room = world.rooms[key];
  if (!room) return;
  $('#roomModalImg').src = `${BASE}images/${room.img}`;
  $('#roomModalImg').alt = room.name;
  $('#roomModalTitle').textContent = room.name;
  $('#roomModalDesc').textContent = room.desc;
  $('#roomModal').hidden = false;
}

/* ------------------------------------------------------------------ */
/* Interior theme                                                     */
/* ------------------------------------------------------------------ */

const THEMES = {
  warm: { floor: 0xb9976e, wall: 0xe6dcc7, ceiling: 0xf1eadb, sofa: 0x8a6f52, bed: 0xd9cbb3, wood: 0x6d5338, kitchen: 0x8c7a60, stone: 0xd7d2c8, rug: 0xa9583d, accent: 0xc9a97a },
  charcoal: { floor: 0x3f4144, wall: 0x2f3234, ceiling: 0x26282a, sofa: 0x2f6f6a, bed: 0xcfd3d6, wood: 0x1f2224, kitchen: 0x232629, stone: 0x8f9598, rug: 0x6b4a3c, accent: 0x9fb6bd },
};

function toggleTheme(world) {
  state.theme = state.theme === 'warm' ? 'charcoal' : 'warm';
  const palette = THEMES[state.theme];
  for (const [role, material] of Object.entries(world.themeMats)) {
    if (palette[role] != null) material.color.setHex(palette[role]);
  }
  $('#btnTheme').textContent = state.theme === 'warm' ? 'Try different interior' : 'Back to Warm Sandstone';
}

/* ------------------------------------------------------------------ */
/* Time of day                                                        */
/* ------------------------------------------------------------------ */

const TOD = [
  { t: 0.0, sky: 0xcfe0ea, sun: 0xfff1dc, sunI: 2.0, amb: 0.55, elev: 14, azim: 70, night: 0 },
  { t: 0.35, sky: 0xd9ecf3, sun: 0xffffff, sunI: 2.7, amb: 0.72, elev: 62, azim: 12, night: 0 },
  { t: 0.65, sky: 0xf3c193, sun: 0xffa95c, sunI: 1.7, amb: 0.48, elev: 9, azim: -68, night: 0.08 },
  { t: 1.0, sky: 0x132038, sun: 0x9eb8e8, sunI: 0.65, amb: 0.42, elev: 32, azim: -30, night: 1 },
];

function sampleTOD(t) {
  let i = 0;
  while (i < TOD.length - 2 && t > TOD[i + 1].t) i++;
  const a = TOD[i];
  const b = TOD[i + 1];
  const f = clamp((t - a.t) / (b.t - a.t), 0, 1);
  const num = (p, q) => lerp(p, q, f);
  const col = (p, q) => new THREE.Color(p).lerp(new THREE.Color(q), f);
  return {
    sky: col(a.sky, b.sky),
    sun: col(a.sun, b.sun),
    sunI: num(a.sunI, b.sunI),
    amb: num(a.amb, b.amb),
    elev: num(a.elev, b.elev),
    azim: num(a.azim, b.azim),
    night: num(a.night, b.night),
  };
}

function applyTimeOfDay(t) {
  state.time = t;
  const world = window.__world;
  if (!world) return;
  const s = sampleTOD(t);
  world.scene.background.copy(s.sky);
  world.scene.fog.color.copy(s.sky);
  world.sun.color.copy(s.sun);
  world.sun.intensity = s.sunI;
  world.hemi.intensity = s.amb;
  const az = THREE.MathUtils.degToRad(s.azim);
  const el = THREE.MathUtils.degToRad(s.elev);
  world.sun.position.set(Math.cos(el) * Math.sin(az) * 140, Math.sin(el) * 140, Math.cos(el) * Math.cos(az) * 140);
  markShadowsDirty(world);
  if (mat.glass) mat.glass.emissiveIntensity = s.night * 1.6;
  updateSiteNight(world, s.night);
  for (const light of world.interiorLights) light.intensity = 2.1 * (0.85 + s.night * 0.45);
  if (world.interiorAmbient) world.interiorAmbient.intensity = 1.05 + s.night * 0.15;
  if (world.themeMats?.lamp) world.themeMats.lamp.emissiveIntensity = 0.6 + s.night * 1.4;
  $('#sunLabel').textContent = t < 0.16 ? 'Morning' : t < 0.52 ? 'Midday' : t < 0.78 ? 'Golden Hour' : 'Night';
  world.renderer.toneMappingExposure = 0.98 + s.night * 0.18;
}

/* ------------------------------------------------------------------ */
/* Animation loop                                                     */
/* ------------------------------------------------------------------ */

const INTRO_POS = [
  new THREE.Vector3(-78, 7.5, -23),
  new THREE.Vector3(-48, 22, -44),
  new THREE.Vector3(-72, 48, -74),
];
const INTRO_TGT = [
  new THREE.Vector3(-42, 6, -23),
  new THREE.Vector3(-18, 9, -20),
  new THREE.Vector3(-14, 10, -10),
];

function applyIntroPose(world, p) {
  const t = clamp(p, 0, 1);
  const seg = t < 0.5 ? 0 : 1;
  const f = seg === 0 ? t * 2 : (t - 0.5) * 2;
  const ease = f * f * (3 - 2 * f);
  world.camera.position.lerpVectors(INTRO_POS[seg], INTRO_POS[seg + 1], ease);
  world.controls.target.lerpVectors(INTRO_TGT[seg], INTRO_TGT[seg + 1], ease);
  world.camera.lookAt(world.controls.target);
}

function animate(world) {
  const clock = new THREE.Clock();
  const loop = () => {
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    updateCars(world, dt);
    if (world.liftAnim) updateLiftAnim(world, dt);
    if (world.tween) {
      updateTween(world, dt);
    } else if (state.mode === 'tower' && world.introProgress < 1) {
      // Frame-rate independent damping instead of a raw lerp.
      const k = 1 - Math.exp(-dt * 7.5);
      world.introProgress = lerp(world.introProgress, world.introTarget ?? 0, Math.min(1, k));
      applyIntroPose(world, world.introProgress);
      if (world.introProgress >= 0.985 && (world.introTarget ?? 0) >= 0.985) {
        world.introProgress = 1;
        applyIntroPose(world, 1);
        world.controls.enabled = true;
        world.controls.update();
        $('#towerHint').textContent = 'Drag to orbit · scroll to zoom · hover a floor · click to open its plan';
      }
    } else if (state.mode !== 'walk') {
      world.controls.update();
    }
    if (state.mode === 'walk') updateWalk(world, dt);
    if (world.composer) world.composer.render(dt);
    else world.renderer.render(world.scene, world.camera);
  };
  loop();
}

/* ------------------------------------------------------------------ */

init()
  .then(() => {
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      window.addEventListener('load', () => navigator.serviceWorker.register(`${BASE}sw.js`).catch(() => {}));
    }
  })
  .catch((err) => {
    console.error(err);
    const loader = $('#loader');
    if (loader) loader.querySelector('.loader-note').textContent = 'Could not start the 3D view. Please reload.';
  });
