import * as THREE from 'three';

const TYPE_COLORS = { '1BHK': 0x7da4b5, '1.5BHK': 0xc8b288, '2BHK': 0xc48f70, '3BHK': 0x7ea08c };

// Each BHK gets its own material story: cool airy compact, warm terracotta,
// greige sage family, and a deep walnut penthouse.
const BHK_PALETTES = {
  '1BHK': { floor: 0xd9c6a5, wall: 0xf7f2e9, ceiling: 0xfdfbf5, sofa: 0x74879a, bed: 0xe9dfcf, wood: 0x8a6846, kitchen: 0x6d7b72, stone: 0xdad4c8, rug: 0x9c5b46, accent: 0xb99f6d },
  '1.5BHK': { floor: 0xcfb18a, wall: 0xf6ecdd, ceiling: 0xfbf6ee, sofa: 0x9a7a5c, bed: 0xe6d8c4, wood: 0x74553a, kitchen: 0x85745e, stone: 0xd6cec0, rug: 0xa8664a, accent: 0xc7a878 },
  '2BHK': { floor: 0xc9b291, wall: 0xf2eee6, ceiling: 0xf9f6f0, sofa: 0x8e8268, bed: 0xe4ddcf, wood: 0x6f563c, kitchen: 0x7d7a6a, stone: 0xd8d3c8, rug: 0x8f5b48, accent: 0xb9a582 },
  '3BHK': { floor: 0xb99a72, wall: 0xefe9dd, ceiling: 0xf7f3ea, sofa: 0x6b6157, bed: 0xd9cdb9, wood: 0x4f3b29, kitchen: 0x555a56, stone: 0xcfc8ba, rug: 0x7a3f33, accent: 0xa98b5f },
};

function furnishUnit(plate, cx, cz, w, d, dirZ, type, plateMats, addBox, slabMat, railMat) {
  const wh = 1.28;
  const wt = 0.14;
  const doorGap = 0.95;

  // Perimeter walls with real entrance doorway opening facing the central corridor
  const corrZ = cz - dirZ * (d / 2);
  const extZ = cz + dirZ * (d / 2);
  addBox(plate, w, wh, wt, plateMats.wall, cx, wh / 2 + 0.25, extZ);
  addBox(plate, (w - doorGap) * 0.5, wh, wt, plateMats.wall, cx - (w + doorGap) * 0.25, wh / 2 + 0.25, corrZ);
  addBox(plate, (w - doorGap) * 0.5, wh, wt, plateMats.wall, cx + (w + doorGap) * 0.25, wh / 2 + 0.25, corrZ);
  addBox(plate, wt, wh, d, plateMats.wall, cx - w / 2, wh / 2 + 0.25, cz);
  addBox(plate, wt, wh, d, plateMats.wall, cx + w / 2, wh / 2 + 0.25, cz);

  // Living + Dining zone (toward balcony/exterior)
  const livZ = cz + dirZ * (d * 0.2);
  const bedZ = cz - dirZ * (d * 0.22);

  // Interior partition with doorway gap
  addBox(plate, w * 0.54, wh * 0.92, 0.1, plateMats.wall, cx - w * 0.18, wh * 0.46 + 0.25, cz);
  addBox(plate, 0.1, wh * 0.92, d * 0.42, plateMats.wall, cx + w * 0.08, wh * 0.46 + 0.25, bedZ);

  // Living Room: Rug + L-Sofa + Cushions + Coffee Table + TV Console
  addBox(plate, 2.0, 0.04, 1.35, plateMats.rug, cx - 0.15, 0.28, livZ);
  addBox(plate, 1.65, 0.34, 0.65, plateMats.sofa, cx - 0.2, 0.44, livZ - dirZ * 0.45);
  addBox(plate, 0.62, 0.34, 0.72, plateMats.sofa, cx - 0.72, 0.44, livZ);
  addBox(plate, 0.78, 0.22, 0.46, plateMats.wood, cx - 0.05, 0.38, livZ + dirZ * 0.12);
  addBox(plate, 1.15, 0.44, 0.14, plateMats.dark, cx + 0.05, 0.49, livZ + dirZ * (d * 0.23));

  // Modular Kitchen: Granite L-counter + Hob + Sink + Fridge
  addBox(plate, 1.35, 0.54, 0.46, plateMats.counter, cx + w * 0.28, 0.52, livZ - dirZ * 0.18);
  addBox(plate, 0.42, 0.04, 0.32, plateMats.dark, cx + w * 0.24, 0.81, livZ - dirZ * 0.18);
  addBox(plate, 0.46, 0.95, 0.46, plateMats.metal, cx + w * 0.36, 0.72, livZ - dirZ * 0.58);

  // Master Bedroom: Bed + Headboard + Pillows + Side Tables + Wardrobe
  const bedW = type === '1BHK' ? 1.18 : 1.38;
  addBox(plate, bedW, 0.3, 1.55, plateMats.bed, cx - w * 0.2, 0.42, bedZ);
  addBox(plate, bedW, 0.54, 0.12, plateMats.wood, cx - w * 0.2, 0.54, bedZ - dirZ * 0.75);
  addBox(plate, bedW * 0.38, 0.1, 0.28, plateMats.white, cx - w * 0.28, 0.62, bedZ - dirZ * 0.55);
  addBox(plate, bedW * 0.38, 0.1, 0.28, plateMats.white, cx - w * 0.12, 0.62, bedZ - dirZ * 0.55);
  addBox(plate, 0.42, 0.98, 1.15, plateMats.wood, cx - w * 0.4, 0.74, bedZ);

  // Second Bedroom for 1.5BHK / 2BHK / 3BHK
  if (type !== '1BHK') {
    addBox(plate, 1.05, 0.28, 1.35, plateMats.bed, cx + w * 0.28, 0.41, bedZ);
    addBox(plate, 0.9, 0.1, 0.26, plateMats.white, cx + w * 0.28, 0.59, bedZ - dirZ * 0.5);
  }

  // Bathroom / WC tile + vanity
  addBox(plate, 1.1, 0.05, 0.95, plateMats.bath, cx + w * 0.28, 0.29, cz + dirZ * 0.15);
  addBox(plate, 0.48, 0.45, 0.34, plateMats.white, cx + w * 0.34, 0.5, cz + dirZ * 0.42);

  // Balcony / Formed Terrace with Glass Railing & Seating
  const balD = type === '3BHK' ? 2.25 : 1.1;
  const balZ = cz + dirZ * (d / 2 + balD / 2);
  addBox(plate, w * 0.76, 0.12, balD, type === '3BHK' ? plateMats.wood : slabMat, cx, 0.22, balZ);
  addBox(plate, w * 0.76, 0.52, 0.06, railMat, cx, 0.54, balZ + dirZ * (balD / 2));
  addBox(plate, 0.45, 0.35, 0.45, plateMats.wood, cx - 0.5, 0.44, balZ);
  addBox(plate, 0.45, 0.35, 0.45, plateMats.wood, cx + 0.5, 0.44, balZ);
}

export function buildPlate(world, floorNo, { state, mat, FH, addBox, makeLabel, applyPbr = () => {} }) {
  const plate = world.plate;
  plate.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
      else if (o.material && !Object.values(mat).includes(o.material)) o.material.dispose();
    } else if (o.isSprite) {
      o.material.map?.dispose();
      o.material.dispose();
    }
  });
  plate.clear();

  const floorY = (floorNo - 1) * FH;
  const floorUnits = state.units.filter((u) => u.floor === floorNo);
  const refuge = state.floors.find((f) => f.floor === floorNo)?.refuge || null;
  const is12 = floorNo === 12;

  const plateMats = {
    wall: new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.84 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x8f6948, roughness: 0.76 }),
    sofa: new THREE.MeshStandardMaterial({ color: 0xc9b9a3, roughness: 0.88 }),
    rug: new THREE.MeshStandardMaterial({ color: 0x9b7a62, roughness: 0.95 }),
    bed: new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.85 }),
    white: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x26282c, roughness: 0.5 }),
    counter: new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.4 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x98a2a8, metalness: 0.7, roughness: 0.3 }),
    bath: new THREE.MeshStandardMaterial({ color: 0xb7c9cf, roughness: 0.42 }),
  };
  applyPbr(plateMats.wall, 'concrete', 2);
  applyPbr(plateMats.wood, 'oak', 2);
  applyPbr(plateMats.sofa, 'fabric', 2);
  applyPbr(plateMats.bed, 'fabric', 2);
  applyPbr(plateMats.bath, 'marble', 2);

  // Symmetrical H-Shape Petals Structural Slab
  addBox(plate, 11.4, 0.24, 15.2, mat.slab, 0, 0.12, 0);
  addBox(plate, 6.2, 0.24, 17.8, mat.slab, -8.2, 0.12, 0);
  addBox(plate, 6.2, 0.24, 17.8, mat.slab, 8.2, 0.12, 0);
  addBox(plate, is12 ? 5.2 : 6.0, 0.24, is12 ? 17.2 : 21.0, mat.slab, -13.6, 0.12, 0);
  addBox(plate, is12 ? 5.2 : 6.0, 0.24, is12 ? 17.2 : 21.0, mat.slab, 13.6, 0.12, 0);

  // 5'0" Wide Passage + 23'0" x 16'6" Lobby + Twin OTIS Lifts
  addBox(plate, 24.5, 0.26, 2.2, mat.charLight, 0, 0.14, 0);
  addBox(plate, 6.4, 0.28, 6.2, mat.char, 0, 0.15, 0);
  for (const lx of [-1.7, 1.7]) {
    addBox(plate, 1.9, 1.65, 2.1, plateMats.metal, lx, 0.95, 0);
  }
  const lobby = makeLabel('LOBBY · 2 LIFTS', {
    height: 0.78,
    font: '700 50px "Segoe UI", sans-serif',
    bg: 'rgba(18,17,15,0.92)',
  });
  lobby.position.set(0, 2.35, 0);
  plate.add(lobby);

  const layout12 = [
    { idx: 1, x: -13.6, z: -5.8, w: 5.4, d: 8.6, dirZ: -1 },
    { idx: 2, x: -8.2, z: -5.2, w: 5.2, d: 7.2, dirZ: -1 },
    { idx: 3, x: -3.2, z: -4.8, w: 4.2, d: 6.0, dirZ: -1 },
    { idx: 4, x: 3.2, z: -4.8, w: 4.2, d: 6.0, dirZ: -1 },
    { idx: 5, x: 8.2, z: -5.2, w: 5.2, d: 7.2, dirZ: -1 },
    { idx: 6, x: 13.6, z: -5.8, w: 5.4, d: 8.6, dirZ: -1 },
    { idx: 7, x: 13.6, z: 5.8, w: 5.4, d: 8.6, dirZ: 1 },
    { idx: 8, x: 8.2, z: 5.2, w: 5.2, d: 7.2, dirZ: 1 },
    { idx: 9, x: 3.2, z: 4.8, w: 4.2, d: 6.0, dirZ: 1 },
    { idx: 10, x: -3.2, z: 4.8, w: 4.2, d: 6.0, dirZ: 1 },
    { idx: 11, x: -8.2, z: 5.2, w: 5.2, d: 7.2, dirZ: 1 },
    { idx: 12, x: -13.6, z: 5.8, w: 5.4, d: 8.6, dirZ: 1 },
  ];
  const layout8 = [
    { idx: 1, x: -13.4, z: -5.6, w: 5.8, d: 8.8, dirZ: -1 },
    { idx: 2, x: -3.2, z: -4.8, w: 4.4, d: 6.0, dirZ: -1 },
    { idx: 3, x: 3.2, z: -4.8, w: 4.4, d: 6.0, dirZ: -1 },
    { idx: 4, x: 13.4, z: -5.6, w: 5.8, d: 8.8, dirZ: -1 },
    { idx: 5, x: 13.4, z: 5.6, w: 5.8, d: 8.8, dirZ: 1 },
    { idx: 6, x: 3.2, z: 4.8, w: 4.4, d: 6.0, dirZ: 1 },
    { idx: 7, x: -3.2, z: 4.8, w: 4.4, d: 6.0, dirZ: 1 },
    { idx: 8, x: -13.4, z: 5.6, w: 5.8, d: 8.8, dirZ: 1 },
  ];
  const slots = is12 ? layout8 : layout12;

  world.platePads = [];
  for (const slot of slots) {
    const flatNo = floorNo * 100 + slot.idx;
    const unit = floorUnits.find((u) => u.id === String(flatNo));
    const isRefuge = refuge === String(flatNo);
    if (!unit && !isRefuge) continue;

    const color = isRefuge ? 0x8f3a2e : TYPE_COLORS[unit.type] ?? 0x9a9a8a;
    const padMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.1, roughness: 0.65 });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(slot.w, 0.14, slot.d), padMat);
    pad.position.set(slot.x, 0.25, slot.z);
    pad.receiveShadow = true;
    pad.userData.unitId = unit ? unit.id : null;
    pad.userData.refuge = isRefuge;
    plate.add(pad);

    if (isRefuge) {
      addBox(plate, slot.w * 0.85, 0.35, slot.d * 0.85, mat.leaf, slot.x, 0.4, slot.z);
    } else {
      world.platePads.push(pad);
      furnishUnit(plate, slot.x, slot.z, slot.w, slot.d, slot.dirZ, unit.type, plateMats, addBox, mat.slab, mat.rail);
    }

    // Large, crisp high-contrast label readable from default cutaway zoom
    const label = makeLabel(isRefuge ? 'REFUGE' : `${unit.id} · ${unit.type}`, {
      height: 1.05,
      font: '700 54px "Segoe UI", sans-serif',
      bg: isRefuge ? 'rgba(130,32,24,0.95)' : 'rgba(16,15,13,0.94)',
      color: '#fff8eb',
    });
    label.position.set(slot.x, 2.25, slot.z);
    plate.add(label);
  }

  plate.position.y = floorY;
  plate.visible = true;
}

const BHK_META = {
  '1BHK': { tag: '1BHK WALKTHROUGH · 610 SQ.FT', W: 12.2, D: 11.4, balcW: 4.6, balcD: 2.2, beds: 1 },
  '1.5BHK': { tag: '1.5BHK WALKTHROUGH · 798 SQ.FT', W: 15.6, D: 12.6, balcW: 6.2, balcD: 2.5, beds: 1.5 },
  '2BHK': { tag: '2BHK WALKTHROUGH · 1,015 SQ.FT', W: 18.0, D: 14.0, balcW: 7.4, balcD: 2.8, beds: 2 },
  '3BHK': { tag: '3BHK PENTHOUSE · 1,459 SQ.FT', W: 21.5, D: 15.6, balcW: 12.8, balcD: 4.4, beds: 3 },
};

function buildMinimapSvg(bhkType, hw, hd, balcCx, balcW, balcD) {
  const vb = `${(-hw - 0.6).toFixed(1)} ${(-hd - 0.6).toFixed(1)} ${(hw * 2 + 1.2).toFixed(1)} ${(hd * 2 + balcD + 1.2).toFixed(1)}`;
  const lines =
    bhkType === '1BHK'
      ? `<line x1="-4.4" y1="0.8" x2="2.6" y2="0.8"/><line x1="0.4" y1="0.8" x2="0.4" y2="4.1"/>`
      : bhkType === '1.5BHK'
      ? `<line x1="2.2" y1="-4.6" x2="2.2" y2="0.8"/><line x1="-5.7" y1="0.8" x2="3.8" y2="0.8"/><line x1="-1.5" y1="0.8" x2="-1.5" y2="4.6"/><line x1="1.6" y1="0.8" x2="1.6" y2="4.6"/>`
      : bhkType === '3BHK'
      ? `<line x1="-3.0" y1="-5.7" x2="-3.0" y2="0.8"/><line x1="4.4" y1="-5.7" x2="4.4" y2="0.2"/><line x1="-7.9" y1="0.8" x2="6.0" y2="0.8"/><line x1="-2.2" y1="0.8" x2="-2.2" y2="5.7"/><line x1="1.6" y1="0.8" x2="1.6" y2="5.7"/>`
      : `<line x1="-2.6" y1="-5.1" x2="-2.6" y2="0.9"/><line x1="-6.6" y1="0.9" x2="4.8" y2="0.9"/><line x1="-1.8" y1="0.9" x2="-1.8" y2="5.1"/><line x1="1.6" y1="0.9" x2="1.6" y2="5.1"/>`;
  return `<svg viewBox="${vb}" width="144" height="128">
    <rect x="${-hw}" y="${-hd}" width="${hw * 2}" height="${hd * 2}" fill="rgba(255,255,255,0.08)" stroke="rgba(217,199,165,0.55)" stroke-width="0.2"/>
    <rect x="${balcCx - balcW / 2}" y="${hd}" width="${balcW}" height="${balcD}" fill="rgba(255,255,255,0.05)" stroke="rgba(217,199,165,0.45)" stroke-width="0.16"/>
    <g stroke="rgba(217,199,165,0.45)" stroke-width="0.16">${lines}</g>
    <circle id="minimapDot" cx="0.5" cy="0.1" r="0.46" fill="#e5b869" stroke="#171512" stroke-width="0.14"/>
  </svg>`;
}

export function buildInterior(world, { WALL_H, addBox, openRoomModal, applyPbr = () => {}, models = {} }, bhkType = '2BHK') {
  const cfg = BHK_META[bhkType] || BHK_META['2BHK'];
  const palette = BHK_PALETTES[bhkType] || BHK_PALETTES['2BHK'];
  if (world.interior) {
    world.interior.traverse((o) => {
      if (o.isMesh && !o.userData.sharedAsset) {
        o.geometry.dispose();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material?.dispose();
      }
    });
    world.scene.remove(world.interior);
  }

  const interior = new THREE.Group();
  interior.name = 'interior';
  interior.visible = world.interior ? world.interior.visible : false;
  interior.position.y = 18;
  world.scene.add(interior);
  world.interior = interior;
  world.colliders = [];
  world.hotspots = [];
  world.interiorLights = [];

  const interiorAmbient = new THREE.AmbientLight(0xfff7eb, 1.15);
  interior.add(interiorAmbient);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xcab89e, 0.55);
  interior.add(hemi);
  world.interiorAmbient = interiorAmbient;

  const themeMats = {
    floor: new THREE.MeshStandardMaterial({ color: palette.floor, roughness: 0.58 }),
    wall: new THREE.MeshStandardMaterial({ color: palette.wall, roughness: 0.9 }),
    ceiling: new THREE.MeshStandardMaterial({ color: palette.ceiling, roughness: 0.95 }),
    sofa: new THREE.MeshStandardMaterial({ color: palette.sofa, roughness: 0.82 }),
    bed: new THREE.MeshStandardMaterial({ color: palette.bed, roughness: 0.85 }),
    wood: new THREE.MeshStandardMaterial({ color: palette.wood, roughness: 0.65 }),
    kitchen: new THREE.MeshStandardMaterial({ color: palette.kitchen, roughness: 0.52 }),
    stone: new THREE.MeshStandardMaterial({ color: palette.stone, roughness: 0.42 }),
    rug: new THREE.MeshStandardMaterial({ color: palette.rug, roughness: 0.95 }),
    accent: new THREE.MeshStandardMaterial({ color: palette.accent, roughness: 0.55 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xa4acb2, metalness: 0.72, roughness: 0.3 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xc4e0e8, transparent: true, opacity: 0.24, roughness: 0.06, metalness: 0.25 }),
    screen: new THREE.MeshStandardMaterial({ color: 0x16222c, emissive: 0x2c4b66, emissiveIntensity: 0.65, roughness: 0.2 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff5e0, emissive: 0xffd9a0, emissiveIntensity: 0.85 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x4f7840, roughness: 0.88 }),
  };
  world.themeMats = themeMats;

  // PBR surfaces per material role (falls back to plain colour if textures are absent).
  applyPbr(themeMats.floor, 'oak', 3);
  applyPbr(themeMats.wall, 'marble', 2);
  applyPbr(themeMats.sofa, 'fabric', 2);
  applyPbr(themeMats.bed, 'fabric', 2);
  applyPbr(themeMats.wood, 'oak', 2);
  applyPbr(themeMats.kitchen, 'marble', 1.5);
  applyPbr(themeMats.stone, 'marble', 2);
  applyPbr(themeMats.rug, 'fabric', 3);

  // Cached GLB furniture is cloned per flat; missing assets keep the box fallback.
  // Scale by the larger footprint axis so no model outgrows its room slot.
  const placeModel = (role, x, z, ry = 0, width = 1.2, y = 0) => {
    const src = models[role];
    if (!src || !src.userData.size) return false;
    const clone = src.clone(true);
    clone.traverse((o) => { if (o.isMesh) o.userData.sharedAsset = true; });
    const footprint = Math.max(src.userData.size.x, src.userData.size.z);
    const scale = width / Math.max(0.001, footprint);
    clone.scale.setScalar(scale);
    clone.position.set(x, y, z);
    clone.rotation.y = ry;
    clone.name = `${role}-model`;
    clone.userData.modelSize = { x: src.userData.size.x * scale, z: src.userData.size.z * scale };
    interior.add(clone);
    return true;
  };

  const hw = cfg.W / 2;
  const hd = cfg.D / 2;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(cfg.W, 0.14, cfg.D), themeMats.floor);
  floor.position.set(0, -0.07, 0);
  floor.receiveShadow = true;
  interior.add(floor);

  // Balcony / Formed Terrace
  const balcCx = 0.8;
  const balc = new THREE.Mesh(new THREE.BoxGeometry(cfg.balcW, 0.14, cfg.balcD), bhkType === '3BHK' ? themeMats.wood : themeMats.stone);
  balc.position.set(balcCx, -0.07, hd + cfg.balcD / 2);
  balc.receiveShadow = true;
  interior.add(balc);

  const addWall = (x1, z1, x2, z2) => {
    const t = 0.16;
    const w = Math.max(Math.abs(x2 - x1), t);
    const d = Math.max(Math.abs(z2 - z1), t);
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, WALL_H, d), themeMats.wall);
    mesh.position.set(cx, WALL_H / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    interior.add(mesh);
    world.colliders.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
  };

  // Outer perimeter walls with wide sliding balcony opening
  const openL = balcCx - cfg.balcW * 0.42;
  const openR = balcCx + cfg.balcW * 0.42;
  addWall(-hw, -hd, hw, -hd);
  addWall(-hw, -hd, -hw, hd);
  addWall(hw, -hd, hw, hd);
  addWall(-hw, hd, openL, hd);
  addWall(openR, hd, hw - 1.4, hd);

  // Balcony sliding glass doors
  addBox(interior, 0.08, WALL_H, 0.08, themeMats.metal, openL, WALL_H / 2, hd);
  addBox(interior, 0.08, WALL_H, 0.08, themeMats.metal, openR, WALL_H / 2, hd);
  addBox(interior, 1.1, WALL_H - 0.1, 0.05, themeMats.glass, openL + 0.55, WALL_H / 2, hd);
  addBox(interior, 1.1, WALL_H - 0.1, 0.05, themeMats.glass, openR - 0.55, WALL_H / 2, hd);

  // Interior partitions tailored per BHK plan
  const divZ = 0.9;
  if (bhkType === '1BHK') {
    // Open-plan Living + Kitchenette with breakfast bar, 1 Master Bedroom + Bath
    addWall(-hw, divZ, -2.0, divZ);
    addWall(-0.8, divZ, hw - 1.5, divZ);
    addWall(0.4, divZ, 0.4, hd);
  } else if (bhkType === '1.5BHK') {
    // Mirrored East Kitchen + Study/Kids Half-Bedroom + Master
    addWall(2.2, -hd, 2.2, -2.2);
    addWall(2.2, -1.0, 2.2, divZ);
    addWall(-hw, divZ, -3.4, divZ);
    addWall(-2.2, divZ, -0.8, divZ);
    addWall(0.4, divZ, hw - 1.5, divZ);
    addWall(-1.5, divZ, -1.5, hd);
    addWall(1.6, divZ, 1.6, hd);
  } else {
    // 2BHK & 3BHK standard + Penthouse suite
    addWall(-2.6, -hd, -2.6, -2.4);
    addWall(-2.6, -1.2, -2.6, -0.5);
    addWall(-hw, divZ, -3.6, divZ);
    addWall(-2.4, divZ, -0.8, divZ);
    addWall(0.4, divZ, 2.2, divZ);
    addWall(3.3, divZ, hw - 1.6, divZ);
    addWall(-1.8, divZ, -1.8, hd);
    addWall(1.6, divZ, 1.6, hd);
    if (bhkType === '3BHK') addWall(4.4, -hd, 4.4, divZ - 1.2);
  }

  // Main entrance door
  addBox(interior, 1.2, WALL_H - 0.15, 0.1, themeMats.wood, hw - 0.7, (WALL_H - 0.15) / 2, hd);
  world.colliders.push({ minX: hw - 1.4, maxX: hw, minZ: hd - 0.08, maxZ: hd + 0.08 });

  // Balcony glass balustrade
  const bL = balcCx - cfg.balcW / 2;
  const bR = balcCx + cfg.balcW / 2;
  const bF = hd + cfg.balcD;
  addBox(interior, cfg.balcW, 1.05, 0.06, themeMats.glass, balcCx, 0.52, bF - 0.04);
  addBox(interior, cfg.balcW, 0.06, 0.08, themeMats.metal, balcCx, 1.06, bF - 0.04);
  addBox(interior, 0.06, 1.05, cfg.balcD, themeMats.glass, bL + 0.04, 0.52, hd + cfg.balcD / 2);
  addBox(interior, 0.06, 1.05, cfg.balcD, themeMats.glass, bR - 0.04, 0.52, hd + cfg.balcD / 2);
  world.colliders.push({ minX: bL, maxX: bR, minZ: bF - 0.12, maxZ: bF + 0.12 });
  world.colliders.push({ minX: bL - 0.1, maxX: bL + 0.1, minZ: hd, maxZ: bF });
  world.colliders.push({ minX: bR - 0.1, maxX: bR + 0.1, minZ: hd, maxZ: bF });

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(cfg.W, 0.08, cfg.D), themeMats.ceiling);
  ceiling.position.set(0, WALL_H, 0);
  interior.add(ceiling);

  const furn = (w, h, d, m, x, y, z, ry = 0) => addBox(interior, w, h, d, m, x, y, z, ry);

  // Living Room tailored per BHK
  const tvX = bhkType === '1.5BHK' ? -1.4 : bhkType === '1BHK' ? -0.4 : 0.8;
  const northZ = -hd;
  const sofaW = bhkType === '1BHK' ? 2.1 : bhkType === '3BHK' ? 3.4 : 2.8;
  if (!placeModel('sofa', tvX, northZ + 1.55, Math.PI, sofaW * 1.2)) {
    furn(sofaW, 0.4, 0.92, themeMats.sofa, tvX, 0.2, northZ + 1.15);
    furn(sofaW, 0.5, 0.24, themeMats.sofa, tvX, 0.5, northZ + 0.72);
    furn(0.24, 0.54, 0.92, themeMats.sofa, tvX - sofaW / 2 + 0.12, 0.27, northZ + 1.15);
    furn(0.24, 0.54, 0.92, themeMats.sofa, tvX + sofaW / 2 - 0.12, 0.27, northZ + 1.15);
  }
  furn(0.45, 0.28, 0.18, themeMats.accent, tvX - 0.6, 0.48, northZ + 1.35, 0.2);
  furn(0.45, 0.28, 0.18, themeMats.accent, tvX + 0.6, 0.48, northZ + 1.35, -0.2);

  // Contemporary low-profile L-sofa chaise with a cushioned return.
  furn(1.0, 0.3, 2.1, themeMats.sofa, tvX - sofaW / 2 - 0.55, 0.15, northZ + 1.95);
  furn(1.0, 0.1, 2.1, themeMats.accent, tvX - sofaW / 2 - 0.55, 0.35, northZ + 1.95);
  furn(0.45, 0.32, 0.45, themeMats.accent, tvX - sofaW / 2 - 0.55, 0.48, northZ + 1.1);

  // Travertine coffee table on slim metal legs, with a lower oak shelf.
  furn(1.65, 0.05, 0.95, themeMats.stone, tvX, 0.43, northZ + 2.65);
  for (const [lx, lz] of [[-0.7, -0.35], [0.7, -0.35], [-0.7, 0.35], [0.7, 0.35]]) {
    furn(0.05, 0.41, 0.05, themeMats.metal, tvX + lx, 0.2, northZ + 2.65 + lz);
  }
  furn(1.35, 0.035, 0.65, themeMats.wood, tvX, 0.12, northZ + 2.65);
  furn(0.35, 0.18, 0.22, themeMats.accent, tvX - 0.35, 0.55, northZ + 2.65);
  furn(0.18, 0.26, 0.18, themeMats.stone, tvX + 0.45, 0.58, northZ + 2.65);

  // Sleek media wall: oak slats, floating console and a large screen.
  for (let i = 0; i < 20; i++) {
    furn(0.09, 2.55, 0.05, themeMats.wood, tvX - 1.52 + i * 0.16, 1.35, northZ + 0.12);
  }
  furn(3.0, 0.34, 0.44, themeMats.wood, tvX, 0.42, northZ + 0.32);
  furn(2.8, 0.05, 0.38, themeMats.stone, tvX, 0.61, northZ + 0.32);
  furn(0.35, 0.26, 0.24, themeMats.metal, tvX - 1.05, 0.76, northZ + 0.34);
  furn(0.18, 0.3, 0.18, themeMats.accent, tvX + 1.0, 0.78, northZ + 0.34);
  furn(2.15, 1.18, 0.05, themeMats.screen, tvX, 1.66, northZ + 0.2);

  // Standing floor lamp + Framed wall painting
  furn(0.28, 0.04, 0.28, themeMats.metal, tvX - sofaW / 2 - 0.35, 0.02, northZ + 0.9);
  furn(0.04, 1.55, 0.04, themeMats.metal, tvX - sofaW / 2 - 0.35, 0.78, northZ + 0.9);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.32, 16), themeMats.lamp);
  shade.position.set(tvX - sofaW / 2 - 0.35, 1.62, northZ + 0.9);
  interior.add(shade);
  placeModel('lamp', tvX - sofaW / 2 - 1.0, northZ + 1.5, 0, 0.55);
  furn(1.25, 0.85, 0.04, themeMats.wood, tvX + sofaW / 2 + 0.8, 1.55, northZ + 0.1);
  furn(1.08, 0.68, 0.05, themeMats.rug, tvX + sofaW / 2 + 0.8, 1.55, northZ + 0.12);

  // Black-grid window on East wall
  furn(0.08, 1.75, 2.4, themeMats.glass, hw - 0.08, 1.45, -2.0);
  for (const wy of [0.6, 1.45, 2.3]) furn(0.1, 0.05, 2.45, themeMats.metal, hw - 0.08, wy, -2.0);
  for (const wz of [-3.2, -2.4, -1.6, -0.8]) furn(0.1, 1.78, 0.05, themeMats.metal, hw - 0.08, 1.45, wz);

  const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.5), themeMats.rug);
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(tvX, 0.015, northZ + 2.5);
  interior.add(rug);

  // Dining / Breakfast Bar / Kitchen Island per BHK
  const dinX = bhkType === '1.5BHK' ? -4.1 : bhkType === '1BHK' ? 2.4 : hw - 2.4;
  if (bhkType === '1BHK') {
    // Open-plan breakfast bar + 2 stools
    furn(1.9, 0.92, 0.55, themeMats.kitchen, 2.2, 0.46, -1.2);
    furn(0.38, 0.62, 0.38, themeMats.sofa, 1.8, 0.31, -0.6);
    furn(0.38, 0.62, 0.38, themeMats.sofa, 2.6, 0.31, -0.6);
  } else {
    const tW = bhkType === '3BHK' ? 2.6 : bhkType === '2BHK' ? 2.1 : 1.7;
    furn(tW, 0.07, 1.0, themeMats.stone, dinX, 0.75, -2.2);
    furn(0.14, 0.72, 0.14, themeMats.metal, dinX - tW * 0.28, 0.36, -2.2);
    furn(0.14, 0.72, 0.14, themeMats.metal, dinX + tW * 0.28, 0.36, -2.2);
    for (const [dx, dz] of [[-tW * 0.3, -0.72], [tW * 0.3, -0.72], [-tW * 0.3, 0.72], [tW * 0.3, 0.72]]) {
      const face = dz > 0 ? 0.2 : -0.2;
      furn(0.44, 0.07, 0.44, themeMats.accent, dinX + dx, 0.45, -2.2 + dz);
      furn(0.44, 0.46, 0.07, themeMats.accent, dinX + dx, 0.68, -2.2 + dz + face);
      for (const [ox, oz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) {
        furn(0.03, 0.42, 0.03, themeMats.wood, dinX + dx + ox, 0.21, -2.2 + dz + oz);
      }
    }
    placeModel('dining', dinX - 1.25, -2.2, Math.PI / 2, 0.55);
  }

  // Modular Kitchen (Mirrored to East in 1.5BHK, West in 2BHK/3BHK, Island in 3BHK)
  const kX = bhkType === '1.5BHK' ? hw - 0.42 : bhkType === '1BHK' ? hw - 0.42 : -hw + 0.42;
  const kDir = bhkType === '1.5BHK' || bhkType === '1BHK' ? -1 : 1;
  furn(0.65, 0.9, 3.1, themeMats.kitchen, kX, 0.45, northZ + 1.9);
  furn(2.3, 0.9, 0.65, themeMats.kitchen, kX + kDir * 1.1, 0.45, northZ + 0.35);
  furn(0.42, 0.72, 2.3, themeMats.wood, kX + kDir * 0.1, 1.85, northZ + 1.9);
  furn(0.74, 1.92, 0.72, themeMats.metal, kX - kDir * 0.1, 0.96, northZ + 3.6);
  furn(0.55, 0.04, 0.42, themeMats.screen, kX + kDir * 1.1, 0.92, northZ + 0.35);
  if (bhkType === '3BHK') {
    furn(1.8, 0.9, 0.85, themeMats.stone, kX + 2.2, 0.45, northZ + 2.3);
  }

  // Modern island / breakfast counter (the compact 1BHK keeps its bar).
  if (bhkType !== '1BHK') {
    const islandX = kX - kDir * 1.35;
    furn(2.3, 0.9, 0.85, themeMats.kitchen, islandX, 0.45, northZ + 3.5);
    furn(2.5, 0.06, 1.0, themeMats.stone, islandX, 0.93, northZ + 3.5);
    furn(0.42, 0.05, 0.34, themeMats.metal, islandX - 0.75, 0.97, northZ + 3.5);
    furn(0.42, 0.05, 0.34, themeMats.metal, islandX + 0.75, 0.97, northZ + 3.5);
    for (const sx of [-0.7, 0.7]) {
      furn(0.38, 0.55, 0.38, themeMats.sofa, islandX + sx, 0.28, northZ + 4.2);
      furn(0.38, 0.08, 0.38, themeMats.accent, islandX + sx, 0.58, northZ + 4.2);
    }
  }

  // Master Bedroom (South-West): a real king-size footprint with walking clearance.
  const mbX = -hw + 2.4;
  const mbZ = hd - 2.6;
  if (!placeModel('bed', mbX, mbZ, 0, 1.9)) {
    furn(1.9, 0.46, 2.1, themeMats.bed, mbX, 0.23, mbZ);
    furn(2.0, 1.05, 0.14, themeMats.wood, mbX, 0.52, mbZ - 1.05);
  }
  // Floating headboard panel + integrated reading lights.
  furn(2.3, 1.35, 0.1, themeMats.wood, mbX, 1.35, mbZ - 1.15);
  furn(2.1, 0.05, 0.06, themeMats.accent, mbX, 1.5, mbZ - 1.09);
  furn(0.35, 0.05, 0.25, themeMats.lamp, mbX - 0.6, 1.7, mbZ - 1.05);
  furn(0.35, 0.05, 0.25, themeMats.lamp, mbX + 0.6, 1.7, mbZ - 1.05);
  furn(0.62, 0.1, 0.4, themeMats.ceiling, mbX - 0.5, 0.53, mbZ + 1.1);
  furn(0.62, 0.1, 0.4, themeMats.ceiling, mbX + 0.5, 0.53, mbZ + 1.1);
  furn(0.5, 0.48, 0.5, themeMats.wood, mbX - 1.45, 0.24, mbZ + 0.6);
  furn(0.5, 0.48, 0.5, themeMats.wood, mbX + 1.45, 0.24, mbZ + 0.6);
  furn(0.1, 0.32, 0.1, themeMats.accent, mbX - 1.45, 0.64, mbZ + 0.6);
  furn(0.1, 0.32, 0.1, themeMats.accent, mbX + 1.45, 0.64, mbZ + 0.6);
  // Full-height handleless wardrobe with a warm reveal.
  furn(0.62, 2.45, 2.8, themeMats.wood, -2.4, 1.22, hd - 1.9);
  furn(0.64, 0.03, 2.6, themeMats.accent, -2.4, 1.55, hd - 1.9);
  furn(0.64, 0.03, 2.6, themeMats.accent, -2.4, 0.9, hd - 1.9);

  // 1.5BHK Study / 2BHK Bedroom 2 (with Study Desk & Laptop matching screenshot)
  if (cfg.beds >= 1.5) {
    const b2X = -0.1;
    furn(1.15, 0.44, 1.9, themeMats.bed, b2X, 0.22, hd - 1.6);
    furn(1.2, 0.92, 0.15, themeMats.wood, b2X, 0.46, hd - 0.55);
    furn(1.05, 0.06, 0.55, themeMats.wood, b2X - 0.85, 0.74, divZ + 0.5);
    furn(0.45, 0.45, 0.45, themeMats.sofa, b2X - 0.85, 0.22, divZ + 1.1);
  }

  // 3BHK Bedroom 3 (North-East Suite)
  if (cfg.beds >= 3) {
    furn(1.75, 0.46, 2.0, themeMats.bed, hw - 1.5, 0.23, northZ + 1.4);
    furn(1.85, 1.05, 0.15, themeMats.wood, hw - 1.5, 0.52, northZ + 0.35);
    furn(0.52, 2.15, 1.8, themeMats.wood, 4.85, 1.08, northZ + 1.8);
  }

  // Bathroom
  const bathX = cfg.beds >= 1.5 ? 2.5 : -0.4;
  furn(0.45, 0.55, 0.62, themeMats.ceiling, bathX - 0.5, 0.27, divZ + 0.65);
  furn(0.85, 0.16, 0.5, themeMats.stone, bathX + 0.6, 0.82, divZ + 0.5);
  furn(1.2, 1.9, 0.05, themeMats.glass, bathX, 0.95, divZ + 2.0);

  // Balcony / Terrace: contemporary lounge seating with a stone side table.
  for (const bx of [balcCx - 1.25, balcCx + 1.25]) {
    furn(0.72, 0.34, 0.72, themeMats.wood, bx, 0.17, hd + cfg.balcD * 0.55);
    furn(0.72, 0.12, 0.72, themeMats.accent, bx, 0.4, hd + cfg.balcD * 0.55);
    furn(0.72, 0.5, 0.1, themeMats.accent, bx, 0.62, hd + cfg.balcD * 0.55 + 0.31);
  }
  furn(0.52, 0.44, 0.52, themeMats.stone, balcCx, 0.22, hd + cfg.balcD * 0.78);
  furn(0.34, 0.2, 0.26, themeMats.accent, balcCx, 0.54, hd + cfg.balcD * 0.78);
  if (!placeModel('plant', balcCx - cfg.balcW * 0.38, hd + cfg.balcD * 0.65, 0, 0.7)) {
    furn(0.58, 0.9, 0.58, themeMats.leaf, balcCx - cfg.balcW * 0.38, 0.9, hd + cfg.balcD * 0.65);
  }

  // 3BHK Formed Terrace Pergola
  if (bhkType === '3BHK') {
    for (let i = 0; i < 6; i++) {
      furn(0.14, 0.12, cfg.balcD, themeMats.wood, balcCx - 3.6 + i * 1.45, WALL_H - 0.1, hd + cfg.balcD / 2);
    }
  }

  // Recessed cove lighting: slim warm strips tucked at the ceiling edge.
  furn(cfg.W - 1.2, 0.035, 0.07, themeMats.lamp, 0, WALL_H - 0.05, -hd + 0.35);
  furn(cfg.W - 1.2, 0.035, 0.07, themeMats.lamp, 0, WALL_H - 0.05, hd - 0.35);
  furn(0.07, 0.035, cfg.D - 1.2, themeMats.lamp, -hw + 0.35, WALL_H - 0.05, 0);
  furn(0.07, 0.035, cfg.D - 1.2, themeMats.lamp, hw - 0.35, WALL_H - 0.05, 0);

  // Bright Ceiling Lights
  const lampSpots = [[tvX, northZ + 2.3], [dinX, -2.3], [kX + 1.0, northZ + 2.0], [mbX, mbZ], [balcCx, hd + 1.0]];
  for (const [x, z] of lampSpots) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 16), themeMats.lamp);
    disc.position.set(x, WALL_H - 0.05, z);
    interior.add(disc);
    const pt = new THREE.PointLight(0xfff0d6, 2.2, 15, 1.4);
    pt.position.set(x, WALL_H - 0.35, z);
    interior.add(pt);
    world.interiorLights.push(pt);
  }

  // Room Hotspots: invisible click targets only (no floor spots or orbs).
  const hotspotData = [
    { key: 'living', x: tvX, y: 1.5, z: northZ + 2.5 },
    { key: 'kitchen', x: kX + 1.1, y: 1.5, z: northZ + 2.0 },
    { key: 'master', x: mbX, y: 1.5, z: mbZ },
    { key: 'balcony', x: balcCx, y: 1.5, z: hd + cfg.balcD * 0.55 },
  ];
  for (const h of hotspotData) {
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 8, 6),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hit.position.set(h.x, h.y, h.z);
    hit.userData.room = h.key;
    interior.add(hit);
    world.hotspots.push(hit);
  }

  world.rooms = {
    living: { name: 'Living & Dining', desc: 'A generous living room opening onto the balcony, with space for dining and everyday calm.', img: 'page13-apartments-15-2bhk.png' },
    kitchen: { name: 'Kitchen', desc: 'Granite platform with stainless-steel sink, designer dado tiles and a separate drinking-water connection.', img: 'page14-apartment-3bhk-1.png' },
    master: { name: 'Master Bedroom', desc: 'A restful master bedroom with wardrobe, attached bath and vitrified flooring throughout.', img: 'page13-apartments-15-2bhk-1.png' },
    balcony: { name: bhkType === '3BHK' ? 'Formed Terrace' : 'Balcony', desc: 'An open outdoor space off the living room overlooking Shirwal.', img: 'page07-evening.png' },
  };

  world.walkConfig = {
    bhk: bhkType,
    tag: cfg.tag,
    hw,
    hd,
    balcCx,
    balcW: cfg.balcW,
    balcD: cfg.balcD,
    minimapSvg: buildMinimapSvg(bhkType, hw, hd, balcCx, cfg.balcW, cfg.balcD),
    jumpTargets: {
      living: { x: tvX + 0.4, z: 0.1, yaw: 0.12 },
      kitchen: { x: kX + kDir * 1.5, z: northZ + 2.2, yaw: kDir > 0 ? 1.25 : -1.25 },
      master: { x: mbX, z: mbZ - 1.2, yaw: Math.PI },
      balcony: { x: balcCx, z: hd + cfg.balcD * 0.45, yaw: Math.PI },
    },
  };

  world.walk = {
    pos: new THREE.Vector3(tvX + 0.4, 0, 0.1),
    yaw: 0.12,
    pitch: -0.06,
    keys: new Set(),
    joyX: 0,
    joyY: 0,
    vel: new THREE.Vector2(),
  };
}

export function registerInteriorHooks(world, openRoomModal) {
  world._openRoomModal = openRoomModal;
}
