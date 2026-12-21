import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/* Internal fallbacks (used if caller omits helper options)           */
/* ------------------------------------------------------------------ */

function defaultAddBox(parent, w, h, d, material, x, y, z, ry = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  if (ry) mesh.rotation.y = ry;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function defaultMakeSignTexture(title, sub) {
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
/* Shared site props: trees, L-shaped street lamps, multi-part cars   */
/* ------------------------------------------------------------------ */

function addTree(parent, mat, x, z, s = 1, rand = Math.random) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.25 * s, 2.0 * s, 6), mat.trunk);
  trunk.position.y = 1.0 * s;
  trunk.castShadow = true;
  tree.add(trunk);

  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4 * s, 1), mat.leaf);
  crown.position.y = 2.8 * s;
  crown.castShadow = true;
  tree.add(crown);

  const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95 * s, 1), mat.leafDark);
  crown2.position.set((rand() - 0.5) * 0.8 * s, 3.6 * s, (rand() - 0.5) * 0.6 * s);
  crown2.castShadow = true;
  tree.add(crown2);

  parent.add(tree);
  return tree;
}

function addFrangipaniTree(parent, mat, x, z, s = 1) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  const blossomMat = new THREE.MeshStandardMaterial({ color: 0xfaf6e8, roughness: 0.7 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * s, 0.16 * s, 1.3 * s, 6), mat.trunk);
  trunk.position.y = 0.65 * s;
  trunk.castShadow = true;
  tree.add(trunk);

  for (const [bx, bz, rot] of [[-0.35, 0.15, 0.38], [0.35, -0.1, -0.35], [0.05, 0.35, 0.28]]) {
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.08 * s, 0.9 * s, 5), mat.trunk);
    branch.position.set(bx * s * 0.5, 1.45 * s, bz * s * 0.5);
    branch.rotation.z = rot;
    branch.castShadow = true;
    tree.add(branch);

    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55 * s, 1), mat.leaf);
    leaves.position.set(bx * s, 1.85 * s, bz * s);
    leaves.scale.set(1.1, 0.7, 1.1);
    leaves.castShadow = true;
    tree.add(leaves);

    const flower = new THREE.Mesh(new THREE.SphereGeometry(0.14 * s, 6, 6), blossomMat);
    flower.position.set(bx * s * 1.05, 2.05 * s, bz * s * 1.05);
    tree.add(flower);
  }

  parent.add(tree);
  return tree;
}

function registerNightLight(world, entry) {
  if (!world.nightLights) world.nightLights = [];
  world.nightLights.push(entry);
}

function addStreetLamp(parent, world, x, z, ry = 0, { height = 4.8, addPointLight = true } = {}) {
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.45, metalness: 0.55 });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xeaf2f7,
    emissive: 0xffe4b5,
    emissiveIntensity: 0.05,
    roughness: 0.25,
  });

  const lamp = new THREE.Group();
  lamp.position.set(x, 0, z);
  lamp.rotation.y = ry;

  // Base flange
  defaultAddBox(lamp, 0.34, 0.14, 0.34, poleMat, 0, 0.07, 0);
  // Vertical square post
  defaultAddBox(lamp, 0.14, height, 0.14, poleMat, 0, height / 2, 0);
  // Modern L-shaped horizontal arm extending along +X
  defaultAddBox(lamp, 1.55, 0.11, 0.13, poleMat, 0.72, height - 0.06, 0);
  // Slim LED luminaire head
  defaultAddBox(lamp, 0.52, 0.06, 0.24, headMat, 1.24, height - 0.14, 0);

  let pt = null;
  if (addPointLight) {
    pt = new THREE.PointLight(0xffdfb0, 0, 18, 1.6);
    pt.position.set(1.24, height - 0.35, 0);
    lamp.add(pt);
  }

  registerNightLight(world, {
    kind: 'streetLamp',
    light: pt,
    mat: headMat,
    maxIntensity: 4.5,
    maxEmissive: 2.2,
  });

  parent.add(lamp);
  return lamp;
}

function createCar(bodyColor, isSUV = false, dir = 1) {
  const car = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.32, metalness: 0.45 });
  const cabinGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1e2c38,
    roughness: 0.12,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcfd4da, roughness: 0.28, metalness: 0.8 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xfff0c8,
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xaa1a1a,
    emissive: 0xff2424,
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });

  const length = isSUV ? 4.25 : 4.05;
  const width = isSUV ? 1.82 : 1.72;
  const bodyH = isSUV ? 0.72 : 0.56;
  const bodyY = isSUV ? 0.62 : 0.52;

  // Lower chassis / body
  defaultAddBox(car, length, bodyH, width, bodyMat, 0, bodyY, 0);
  // Subtle front hood taper & rear bumper trim
  defaultAddBox(car, length * 0.96, 0.16, width * 1.02, tireMat, 0, 0.26, 0);

  // Sloped cabin & windshield
  const cabinLen = isSUV ? 2.45 : 2.05;
  const cabinH = isSUV ? 0.62 : 0.52;
  const cabinX = isSUV ? -0.25 * dir : -0.15 * dir;
  const cabinY = bodyY + bodyH / 2 + cabinH / 2 - 0.03;
  defaultAddBox(car, cabinLen, cabinH, width * 0.86, bodyMat, cabinX, cabinY, 0);
  // Side windows band
  defaultAddBox(car, cabinLen * 0.92, cabinH * 0.72, width * 0.88, cabinGlassMat, cabinX, cabinY - 0.02, 0);

  // Sloped front windshield
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(0.65, cabinH * 0.85, width * 0.83), cabinGlassMat);
  frontGlass.position.set(cabinX + dir * (cabinLen / 2 + 0.12), cabinY - 0.04, 0);
  frontGlass.rotation.z = dir * -0.58;
  frontGlass.castShadow = true;
  car.add(frontGlass);

  // Sloped rear window
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(0.55, cabinH * 0.82, width * 0.82), cabinGlassMat);
  rearGlass.position.set(cabinX - dir * (cabinLen / 2 + 0.08), cabinY - 0.04, 0);
  rearGlass.rotation.z = dir * (isSUV ? 0.28 : 0.52);
  rearGlass.castShadow = true;
  car.add(rearGlass);

  // 4 wheels with rims
  const wheelR = isSUV ? 0.36 : 0.32;
  const wheelW = 0.22;
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 14);
  wheelGeo.rotateX(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.58, wheelR * 0.58, wheelW + 0.02, 10);
  rimGeo.rotateX(Math.PI / 2);

  for (const wx of [-length * 0.32, length * 0.32]) {
    for (const wz of [-width * 0.46, width * 0.46]) {
      const wheel = new THREE.Mesh(wheelGeo, tireMat);
      wheel.position.set(wx, wheelR, wz);
      wheel.castShadow = true;
      car.add(wheel);

      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.set(wx, wheelR, wz);
      car.add(rim);
    }
  }

  // Headlights (+dir end) & red taillights (-dir end)
  const frontX = dir * (length / 2 + 0.01);
  const rearX = -dir * (length / 2 + 0.01);
  for (const lz of [-width * 0.33, width * 0.33]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.34), headlightMat);
    hl.position.set(frontX, bodyY + 0.06, lz);
    car.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.36), taillightMat);
    tl.position.set(rearX, bodyY + 0.08, lz);
    car.add(tl);
  }

  car.userData.headlightMat = headlightMat;
  car.userData.taillightMat = taillightMat;
  return car;
}

/* ------------------------------------------------------------------ */
/* Signature Clubhouse & Amphitheater (from Dev/WhatsApp 9.06.01 PM)  */
/* ------------------------------------------------------------------ */

function buildClubhouseAndAmphitheater(parent, world, mat, addBox, cx, cz, applyPbr = () => {}) {
  const club = new THREE.Group();
  club.name = 'clubhouse';
  club.position.set(cx, 0, cz);
  parent.add(club);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0xa46632, roughness: 0.68 });
  const concreteGreyMat = new THREE.MeshStandardMaterial({ color: 0x9fa2a6, roughness: 0.85 });
  const louverBlueMat = new THREE.MeshStandardMaterial({ color: 0x4b6387, roughness: 0.52, metalness: 0.25 });
  const whiteFasciaMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ed, roughness: 0.55 });
  const cyanGlassMat = new THREE.MeshStandardMaterial({
    color: 0x3b96b8,
    emissive: 0x2f88ab,
    emissiveIntensity: 0.08,
    roughness: 0.14,
    metalness: 0.55,
    transparent: true,
    opacity: 0.82,
  });
  const mullionMat = new THREE.MeshStandardMaterial({ color: 0x2f3842, roughness: 0.45, metalness: 0.5 });
  const terraceGlassMat = new THREE.MeshStandardMaterial({
    color: 0x9cc8d8,
    transparent: true,
    opacity: 0.42,
    roughness: 0.1,
    metalness: 0.5,
    depthWrite: false,
  });
  const stonePlanterMat = new THREE.MeshStandardMaterial({ color: 0x8d8f92, roughness: 0.9 });

  // Real CC0 PBR surfaces on the clubhouse finishes.
  applyPbr(woodMat, 'oak', 2);
  applyPbr(concreteGreyMat, 'concrete', 3);
  applyPbr(stonePlanterMat, 'concrete', 2);
  applyPbr(whiteFasciaMat, 'concrete', 2);

  // Raised stone plinth & front apron
  addBox(club, 19.6, 0.45, 16.5, stonePlanterMat, 0, 0.225, 0);
  addBox(club, 18.8, 0.06, 15.6, mat.charLight, 0, 0.48, 0);

  // Left/Rear ground-floor volume with horizontal architectural reveals
  addBox(club, 8.6, 3.6, 8.4, concreteGreyMat, -4.4, 2.25, -2.0);
  for (let i = 0; i < 4; i++) {
    addBox(club, 8.66, 0.06, 8.46, mat.char, -4.4, 1.15 + i * 0.78, -2.0);
  }

  // Right/Front lower lobby behind the cyan glass facade
  addBox(club, 7.8, 3.5, 6.2, concreteGreyMat, 3.8, 2.2, 0.4);

  // Twin outward-flaring angled wood-finish V-wing walls
  for (const [sx, tiltZ] of [[-1, 0.14], [1, -0.14]]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 6.6, 8.6), woodMat);
    wing.position.set(3.8 + sx * 4.25, 3.7, 1.1);
    wing.rotation.z = tiltZ;
    wing.castShadow = true;
    wing.receiveShadow = true;
    club.add(wing);
  }

  // 5 vertical slit windows on the left wood wing (per reference photo 5)
  for (let i = 0; i < 5; i++) {
    const slitZ = -1.6 + i * 1.25;
    addBox(club, 0.46, 1.7, 0.42, cyanGlassMat, -0.45, 2.3, slitZ);
    addBox(club, 0.48, 1.76, 0.46, mullionMat, -0.45, 2.3, slitZ);
    // Keep glass slightly proud of mullion frame
    addBox(club, 0.5, 1.62, 0.32, cyanGlassMat, -0.45, 2.3, slitZ);
  }

  // Diagonal-ribbed cyan/blue glass facade at front (+Z)
  const facadeGroup = new THREE.Group();
  facadeGroup.position.set(3.8, 2.25, 3.85);
  facadeGroup.rotation.x = 0.08;
  club.add(facadeGroup);

  addBox(facadeGroup, 7.2, 3.45, 0.14, cyanGlassMat, 0, 0, 0);
  // Perimeter frame
  addBox(facadeGroup, 7.4, 0.16, 0.22, stonePlanterMat, 0, 1.72, 0);
  addBox(facadeGroup, 7.4, 0.16, 0.22, stonePlanterMat, 0, -1.72, 0);
  // Horizontal & diagonal structural ribs
  for (const ry of [-0.85, 0, 0.85]) {
    addBox(facadeGroup, 7.1, 0.06, 0.2, mullionMat, 0, ry, 0.02);
  }
  for (const rx of [-2.4, -0.8, 0.8, 2.4]) {
    const diag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 3.55, 0.2), mullionMat);
    diag.position.set(rx, 0, 0.03);
    diag.rotation.z = rx < 0 ? 0.34 : -0.34;
    facadeGroup.add(diag);
  }

  // Glass balustrade on terrace above the cyan lobby
  addBox(club, 7.6, 1.05, 0.08, terraceGlassMat, 3.8, 4.5, 3.5);
  addBox(club, 7.6, 0.06, 0.12, mullionMat, 3.8, 5.02, 3.5);

  // Upper volume: blue vertical-louvered box with crisp white roof fascia
  addBox(club, 14.2, 2.7, 7.6, mat.char, -1.6, 5.4, -2.0);
  // White floor & roof fascia slabs
  addBox(club, 15.0, 0.22, 8.4, whiteFasciaMat, -1.6, 4.08, -2.0);
  addBox(club, 15.2, 0.26, 8.6, whiteFasciaMat, -1.6, 6.82, -2.0);
  // Vertical blue louvers across front & side of upper volume
  for (let lx = -8.6; lx <= 5.4; lx += 0.42) {
    addBox(club, 0.12, 2.52, 0.28, louverBlueMat, lx, 5.42, 1.88);
  }
  for (let lz = -5.6; lz <= 1.6; lz += 0.46) {
    addBox(club, 0.28, 2.52, 0.12, louverBlueMat, -8.78, 5.42, lz);
  }

  // Warm interior glow for clubhouse at night
  const clubLight = new THREE.PointLight(0x88dcff, 0, 22, 1.4);
  clubLight.position.set(3.8, 2.6, 2.6);
  club.add(clubLight);
  registerNightLight(world, {
    kind: 'clubhouse',
    light: clubLight,
    mat: cyanGlassMat,
    maxIntensity: 5.5,
    maxEmissive: 1.45,
  });

  // Green courtyard lawn + stone planters & frangipani trees in front
  addBox(club, 17.6, 0.12, 8.2, mat.lawn, 0, 0.06, 9.6);
  // Low stone courtyard borders
  addBox(club, 0.45, 0.48, 8.4, stonePlanterMat, -8.8, 0.24, 9.6);
  addBox(club, 0.45, 0.48, 8.4, stonePlanterMat, 8.8, 0.24, 9.6);

  for (const px of [-6.8, 7.6]) {
    addBox(club, 1.9, 0.55, 1.9, stonePlanterMat, px, 0.28, 6.4);
    addBox(club, 1.5, 0.12, 1.5, mat.trunk, px, 0.54, 6.4);
    const frang = addFrangipaniTree(club, mat, px, 6.4, 1.05);
    frang.position.y = 0.55;
  }

  // Stepped Amphitheater beside the clubhouse courtyard (east side of amenity plot)
  const amphi = new THREE.Group();
  amphi.position.set(11.6, 0, 3.2);
  club.add(amphi);
  // Stage deck
  addBox(amphi, 5.2, 0.32, 4.4, woodMat, 0, 0.16, 2.4);
  // 4 tiered concrete & wood seating steps
  for (let tier = 0; tier < 4; tier++) {
    const ty = 0.3 + tier * 0.42;
    const tz = -0.6 - tier * 1.15;
    const tw = 6.2 + tier * 1.35;
    addBox(amphi, tw, 0.42, 1.1, stonePlanterMat, 0, ty / 2 + tier * 0.21, tz);
    addBox(amphi, tw - 0.2, 0.08, 0.9, woodMat, 0, ty + 0.04, tz);
  }
}

/* ------------------------------------------------------------------ */
/* Grounds: G.NO - 347 Master Plan, Roads, 19 Plots, Clubhouse, Cars  */
/* ------------------------------------------------------------------ */

export function buildGrounds(world, mat, opts = {}) {
  const addBox = opts.addBox || defaultAddBox;
  const makeSignTexture = opts.makeSignTexture || defaultMakeSignTexture;
  const applyPbr = opts.applyPbr || (() => {});

  const g = new THREE.Group();
  g.name = 'grounds';
  world.grounds = g;
  world.cars = [];
  if (!world.nightLights) world.nightLights = [];
  world.scene.add(g);

  const concreteRoadMat = new THREE.MeshStandardMaterial({ color: 0xc2bfb7, roughness: 0.9 });
  const earthPlotMat = new THREE.MeshStandardMaterial({ color: 0x7b654c, roughness: 0.96 });
  const dividerMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.85 });
  applyPbr(concreteRoadMat, 'concrete', 8);
  applyPbr(earthPlotMat, 'concrete', 4);
  applyPbr(dividerMat, 'concrete', 2);

  // Base terrain
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(540, 540), mat.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  g.add(ground);

  // ------------------------------------------------------------------
  // 1. 18m Wide RP Road (primary angled road with street lamps & vehicles)
  // ------------------------------------------------------------------
  const road18 = new THREE.Group();
  road18.position.set(-64, 0, -24);
  road18.rotation.y = 0.14;
  addBox(road18, 14, 0.1, 240, mat.asphalt, 0, 0.05, 0);
  addBox(road18, 0.5, 0.12, 240, dividerMat, 0, 0.06, 0);
  addBox(road18, 0.9, 0.14, 240, mat.curb, 7.4, 0.07, 0);
  addBox(road18, 0.9, 0.14, 240, mat.curb, -7.4, 0.07, 0);
  for (let lz = -84; lz <= 84; lz += 28) {
    addStreetLamp(road18, world, 7.2, lz, 0, { height: 5.2, addPointLight: Math.abs(lz) <= 56 });
  }
  g.add(road18);

  // ------------------------------------------------------------------
  // 3. Two 9m North-South Internal Roads + 9m East-West Cross Road (behind Plot 20 & Amenity)
  // ------------------------------------------------------------------
  // East-West 9m cross road at z = -23 (separates Plot 20 & Amenity from all 19 Plots)
  addBox(g, 74, 0.1, 7.6, concreteRoadMat, -22, 0.05, -23);
  // West 9m N-S internal road (x = -33, z from -78 to -23)
  addBox(g, 7.6, 0.1, 56, concreteRoadMat, -33, 0.05, -51);
  // East 9m N-S internal road (x = -7, z from -78 to -23)
  addBox(g, 7.6, 0.1, 56, concreteRoadMat, -7, 0.05, -51);

  // Modern L-shaped black street lamps along the 9m internal roads
  for (const lz of [-68, -50, -34]) {
    addStreetLamp(g, world, -29.2, lz, Math.PI, { height: 4.5, addPointLight: lz === -50 });
    addStreetLamp(g, world, -3.2, lz, Math.PI, { height: 4.5, addPointLight: lz === -50 });
  }
  for (const lx of [-46, -20, 6]) {
    addStreetLamp(g, world, lx, -19.2, -Math.PI / 2, { height: 4.5, addPointLight: lx === -20 });
  }

  // ------------------------------------------------------------------
  // 4. 19 Residential Plots (North / behind Plot 20 & Amenity, vertical layout)
  // ------------------------------------------------------------------
  const addPlot = (px, pz, pw, pd, green = true) => {
    addBox(g, pw, 0.12, pd, green ? mat.lawn : earthPlotMat, px, 0.06, pz);
    addBox(g, pw + 0.25, 0.34, 0.22, mat.wallWhite, px, 0.17, pz - pd / 2);
    addBox(g, pw + 0.25, 0.34, 0.22, mat.wallWhite, px, 0.17, pz + pd / 2);
    addBox(g, 0.22, 0.34, pd + 0.25, mat.wallWhite, px - pw / 2, 0.17, pz);
    addBox(g, 0.22, 0.34, pd + 0.25, mat.wallWhite, px + pw / 2, 0.17, pz);
    addTree(g, mat, px - pw * 0.25, pz - pd * 0.22, 0.62);
  };

  // Block West of Road 1: Plots 1–3 (larger far-left) & Plots 4–7 (adjacent to Road 1)
  for (let r = 0; r < 3; r++) {
    addPlot(-52, -68 + r * 16.5, 11.5, 14.5, r % 2 === 0);
  }
  for (let r = 0; r < 4; r++) {
    addPlot(-41.5, -70 + r * 12.2, 8.2, 10.6, true);
  }
  // Middle Block between Road 1 & Road 2: Plots 8–15 (2 back-to-back rows of 4)
  for (let r = 0; r < 4; r++) {
    const pz = -70 + r * 12.2;
    addPlot(-24.5, pz, 8.4, 10.6, true);
    addPlot(-15.5, pz, 8.4, 10.6, r % 2 === 1);
  }
  // East Block East of Road 2: Plots 16–19
  for (let r = 0; r < 4; r++) {
    addPlot(1.5, -70 + r * 12.2, 8.8, 10.6, true);
  }

  // ------------------------------------------------------------------
  // 5. Clubhouse & Amphitheater (moved to NE Open Space per layout)
  // ------------------------------------------------------------------
  buildClubhouseAndAmphitheater(g, world, mat, addBox, 14.5, -51, applyPbr);

  // ------------------------------------------------------------------
  // 6. Amenity Park & Sit-outs (SW Plot 977.03 SQ.M, West of Plot 20)
  // ------------------------------------------------------------------
  addBox(g, 24, 0.14, 30, mat.lawn, -38, 0.07, 4);
  addBox(g, 24.4, 0.28, 0.3, mat.curb, -38, 0.14, -11);
  addBox(g, 24.4, 0.28, 0.3, mat.curb, -38, 0.14, 19);
  addBox(g, 3.2, 0.16, 26, mat.paving, -38, 0.08, 4);
  addBox(g, 4.5, 2.8, 4.5, mat.sand, -38, 1.4, 4);
  addBox(g, 5.2, 0.25, 5.2, mat.char, -38, 2.9, 4);
  for (const [tx, tz] of [[-46, -6], [-30, -6], [-46, 14], [-30, 14], [-44, 4], [-32, 4]]) {
    addTree(g, mat, tx, tz, 0.9);
  }

  // Internal Plots Entrance Gate (where 9m E-W road meets 18m Wide RP Road)
  const plotGate = new THREE.Group();
  plotGate.position.set(-57, 0, -23);
  plotGate.rotation.y = Math.PI / 2;
  g.add(plotGate);
  for (const gx of [-4.6, 4.6]) {
    addBox(plotGate, 1.1, 4.4, 1.1, mat.char, gx, 2.2, 0);
    addBox(plotGate, 1.45, 0.32, 1.45, mat.sand, gx, 4.55, 0);
  }
  addBox(plotGate, 10.6, 0.55, 0.95, mat.char, 0, 4.25, 0);
  const plotSignMat = new THREE.MeshBasicMaterial({
    map: makeSignTexture('PETALS', 'THE LUXURIOUS RESIDENCY'),
    toneMapped: false,
  });
  const plotSign = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.9), plotSignMat);
  plotSign.position.set(0, 5.45, 0.16);
  plotGate.add(plotSign);
  const plotSignBack = plotSign.clone();
  plotSignBack.position.z = -0.16;
  plotSignBack.rotation.y = Math.PI;
  plotGate.add(plotSignBack);
  const plotGateLight = new THREE.PointLight(0xffdca8, 0, 16, 1.5);
  plotGateLight.position.set(0, 3.8, -1.2);
  plotGate.add(plotGateLight);
  registerNightLight(world, { kind: 'gate', light: plotGateLight, maxIntensity: 3.2 });

  // ------------------------------------------------------------------
  // 7. Plot 20: Petals Tower Compound & Security Cabin
  // ------------------------------------------------------------------
  addBox(g, 40, 0.12, 36, mat.paving, 0, 0.06, 4);

  // ------------------------------------------------------------------
  // 8. Real Multi-Part Cars on the 18m RP Road
  // ------------------------------------------------------------------
  const carPalette = [0xe8e5de, 0x262c36, 0x8f98a3, 0x8c2f26, 0xc89b54, 0x3b5870];
  for (let i = 0; i < 8; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const laneX = dir === 1 ? -3.4 : 3.4;
    const isSUV = i % 3 === 0;
    const car = createCar(carPalette[i % carPalette.length], isSUV, dir);
    car.rotation.y = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
    car.position.set(laneX, 0.1, -100 + i * 26);
    car.userData = {
      dir,
      speed: 9.5 + (i % 4) * 2.2,
      headlightMat: car.userData.headlightMat,
      taillightMat: car.userData.taillightMat,
    };
    road18.add(car);
    world.cars.push(car);
  }

  // ------------------------------------------------------------------
  // 9. Surrounding Trees, Shirwal Skyline & Sahyadri Hills
  // ------------------------------------------------------------------
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 64; i++) {
    const x = -110 + rand() * 220;
    const z = -90 + rand() * 135;
    if (x > -88 && x < 34 && z > -82 && z < 54) continue;
    addTree(g, mat, x, z, 0.85 + rand() * 1.15, rand);
  }
  for (let i = 0; i < 18; i++) {
    const x = -165 + rand() * 330;
    const z = -88 - rand() * 85;
    const w = 12 + rand() * 24;
    const h = 6 + rand() * 15;
    addBox(g, w, h, 10 + rand() * 16, mat.distant, x, h / 2, z);
  }
  for (let i = 0; i < 5; i++) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(72, 20, 12), mat.hill);
    hill.scale.set(1.7, 0.25, 1);
    hill.position.set(-250 + i * 125, -4, -220 - (i % 2) * 55);
    g.add(hill);
  }
}

/* ------------------------------------------------------------------ */
/* Tower: Open Stilt Ground + 11 Upper Floors + 12th Terraces + Roof  */
/* ------------------------------------------------------------------ */

export function buildTower(world, mat, { FH = 3.2, FLOOR_COUNT = 12, Parts, addBox = defaultAddBox } = {}) {
  const tower = new THREE.Group();
  tower.name = 'tower';
  tower.position.z = 6; // Positioned slightly closer to front entrance gate
  world.tower = tower;
  world.floorGroups = [];
  world.floorHitMeshes = [];
  if (!world.nightLights) world.nightLights = [];
  world.scene.add(tower);

  const chhajjaMat = mat.sandDark;
  const solarMat = new THREE.MeshStandardMaterial({ color: 0x1c3554, roughness: 0.2, metalness: 0.75 });
  const stiltFloorMat = mat.paving;

  for (let f = 1; f <= FLOOR_COUNT; f++) {
    const g = new THREE.Group();
    g.position.y = (f - 1) * FH;
    g.userData.floor = f;
    g.userData.baseY = (f - 1) * FH;
    const parts = new Parts();
    const isStilt = f === 1;
    const isTop = f === FLOOR_COUNT;

    if (isStilt) {
      // Open Stilt Ground Floor on RCC columns (visible parking + entrance lobby)
      parts.add(stiltFloorMat, 33.4, 0.14, 21.6, 0, 0.07, 0);
      parts.add(mat.slab, 33.4, 0.24, 21.6, 0, FH - 0.12, 0);

      // Central lift & staircase core + glazed entrance lobby
      parts.add(mat.char, 6.4, FH - 0.24, 8.2, 0, FH / 2, -1.2);
      parts.add(mat.glass, 5.2, FH - 0.4, 0.16, 0, FH / 2, 5.6);
      parts.add(mat.char, 0.4, FH - 0.24, 2.8, -2.8, FH / 2, 4.3);
      parts.add(mat.char, 0.4, FH - 0.24, 2.8, 2.8, FH / 2, 4.3);

      // Grid of RCC structural columns across both wings
      const colXs = [-16.0, -11.2, -5.6, 5.6, 11.2, 16.0];
      const colZs = [-9.6, -3.2, 3.2, 9.6];
      for (const cx of colXs) {
        for (const cz of colZs) {
          parts.add(mat.slab, 0.55, FH - 0.2, 0.55, cx, FH / 2, cz);
        }
      }

      // Entrance portico canopy & columns
      parts.add(mat.slab, 8.8, 0.32, 4.8, 0, 3.1, 9.6);
      parts.add(mat.sand, 0.55, 3.0, 0.55, -3.8, 1.5, 11.4);
      parts.add(mat.sand, 0.55, 3.0, 0.55, 3.8, 1.5, 11.4);

      // Parked cars inside the open stilt bays
      for (const [px, pz, col] of [[-13.5, 6.4, 0xd9d6cf], [-8.4, -6.4, 0x3b4856], [8.4, 6.4, 0x8d3a2f], [13.5, -6.4, 0x5c6670]]) {
        const parked = createCar(col, false, 1);
        parked.position.set(px, 0.14, pz);
        parked.rotation.y = Math.PI / 2;
        g.add(parked);
      }

      // Stilt ceiling night lights
      for (const sx of [-11.5, 0, 11.5]) {
        const stiltLight = new THREE.PointLight(0xffe2b8, 0, 20, 1.5);
        stiltLight.position.set(sx, FH - 0.45, 2.5);
        g.add(stiltLight);
        registerNightLight(world, { kind: 'stilt', light: stiltLight, maxIntensity: 4.8 });
      }
    } else {
      // Upper residential floors (H-shape Petals footprint)
      // Central charcoal spine (Lobby, 2 Lifts, Staircase)
      parts.add(mat.slab, 11.4, 0.26, 15.2, 0, 0.13, 0);
      parts.add(mat.char, 10.6, FH - 0.3, 14.4, 0, FH / 2 + 0.1, 0);
      for (const side of [1, -1]) {
        parts.add(mat.glass, 4.2, 1.8, 0.18, 0, 1.75, side * 7.25);
        parts.add(mat.sandDark, 0.45, FH - 0.25, 0.45, -4.6, FH / 2, side * 7.25);
        parts.add(mat.sandDark, 0.45, FH - 0.25, 0.45, 4.6, FH / 2, side * 7.25);
      }

      // West & East stepped residential wings (Warm Sandstone / Terracotta)
      for (const sx of [-1, 1]) {
        // Inner 1BHK / 1.5BHK wing bay
        parts.add(mat.slab, 6.2, 0.26, 17.8, sx * 8.2, 0.13, 0);
        parts.add(f % 2 === 0 ? mat.sand : mat.sandDark, 5.8, FH - 0.3, 17.0, sx * 8.2, FH / 2 + 0.1, 0);

        // Outer protruding 2BHK corner bay (pulled inward on 12th floor for formed terraces)
        const outerW = isTop ? 4.8 : 5.8;
        const outerD = isTop ? 16.5 : 21.0;
        parts.add(mat.slab, outerW + 0.6, 0.26, outerD + 0.6, sx * 13.6, 0.13, 0);
        parts.add(mat.sand, outerW, FH - 0.3, outerD, sx * 13.6, FH / 2 + 0.1, 0);
        parts.add(mat.charLight, 0.5, FH - 0.2, outerD * 0.55, sx * (13.6 + outerW / 2 + 0.15), FH / 2, 0);

        // Deep projecting window-box chhajja frames & recessed balconies with glass railings
        for (const sz of [-1, 1]) {
          // Inner bay window + chhajja box + balcony
          const iz = sz * 8.55;
          parts.add(mat.glass, 3.0, 1.75, 0.16, sx * 8.2, 1.8, iz);
          parts.add(chhajjaMat, 3.4, 0.12, 0.52, sx * 8.2, 2.72, iz + sz * 0.24); // Top chhajja
          parts.add(chhajjaMat, 3.4, 0.1, 0.42, sx * 8.2, 0.88, iz + sz * 0.2);   // Bottom sill
          parts.add(chhajjaMat, 0.14, 1.86, 0.46, sx * 8.2 - 1.62, 1.8, iz + sz * 0.22);
          parts.add(chhajjaMat, 0.14, 1.86, 0.46, sx * 8.2 + 1.62, 1.8, iz + sz * 0.22);

          parts.add(mat.slab, 3.4, 0.16, 1.35, sx * 8.2, 0.25, sz * 9.2);
          parts.add(mat.rail, 3.4, 0.88, 0.06, sx * 8.2, 0.72, sz * 9.85);

          // Outer bay window + chhajja box + recessed balcony
          const bz = sz * (outerD / 2 + 0.08);
          parts.add(mat.glass, 3.2, 1.75, 0.16, sx * 13.6, 1.8, bz);
          parts.add(chhajjaMat, 3.6, 0.12, 0.55, sx * 13.6, 2.72, bz + sz * 0.24);
          parts.add(chhajjaMat, 3.6, 0.1, 0.42, sx * 13.6, 0.88, bz + sz * 0.2);
          parts.add(chhajjaMat, 0.14, 1.86, 0.48, sx * 13.6 - 1.72, 1.8, bz + sz * 0.22);
          parts.add(chhajjaMat, 0.14, 1.86, 0.48, sx * 13.6 + 1.72, 1.8, bz + sz * 0.22);

          parts.add(mat.slab, 3.8, 0.16, 1.45, sx * 13.6, 0.25, bz + sz * 0.7);
          parts.add(mat.rail, 3.8, 0.88, 0.06, sx * 13.6, 0.72, bz + sz * 1.4);
        }

        // Green terrace planters on 12th floor setbacks
        if (isTop) {
          for (const sz of [-1, 1]) {
            parts.add(mat.planter, 4.4, 0.45, 1.1, sx * 13.6, 0.4, sz * 9.6);
            parts.add(mat.leaf, 4.0, 0.55, 0.9, sx * 13.6, 0.85, sz * 9.6);
          }
        }
      }
    }

    parts.build(g);

    // Floor 1's pick box starts above the stilt podium, so the ground and the
    // parking base are not mistaken for the first residential floor.
    const hitH = f === 1 ? FH * 0.42 : FH;
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(34, hitH, 23),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hit.position.y = f === 1 ? FH - hitH / 2 : FH / 2;
    hit.userData.floor = f;
    g.add(hit);
    world.floorHitMeshes.push(hit);

    // Real tower meshes per floor, tagged so a pointer hit can be verified
    // against the geometry the user actually sees (not just the pick box).
    if (!world.floorSolidMeshes) world.floorSolidMeshes = {};
    const solids = [];
    g.traverse((o) => {
      if (o.isMesh && o !== hit) {
        o.userData.floor = f;
        solids.push(o);
      }
    });
    world.floorSolidMeshes[f] = solids;

    tower.add(g);
    world.floorGroups.push(g);
  }

  // Warm facade wash light at base of tower for night visibility
  const facadeWash = new THREE.PointLight(0xffcb8c, 0, 55, 1.2);
  facadeWash.position.set(0, 8, 18);
  tower.add(facadeWash);
  registerNightLight(world, { kind: 'facade', light: facadeWash, maxIntensity: 6.5 });

  // Rooftop: lift machine room, overhead water tank & solar PV array
  const roof = new THREE.Group();
  roof.position.y = FLOOR_COUNT * FH;
  roof.userData.baseY = FLOOR_COUNT * FH;
  world.roof = roof;

  addBox(roof, 11.6, 0.3, 15.4, mat.slab, 0, 0.15, 0);
  addBox(roof, 5.4, 2.3, 4.4, mat.char, 0, 1.25, 0); // Lift machine room
  for (const sx of [-1, 1]) {
    addBox(roof, 6.4, 0.3, 17.8, mat.slab, sx * 8.2, 0.15, 0);
    addBox(roof, 5.2, 0.3, 17.0, mat.slab, sx * 13.6, 0.15, 0);
    addBox(roof, 5.2, 0.65, 0.25, mat.sand, sx * 13.6, 0.5, 8.4);
    addBox(roof, 5.2, 0.65, 0.25, mat.sand, sx * 13.6, 0.5, -8.4);
  }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.1, 16), mat.sandDark);
  tank.position.set(0, 1.2, -5.2);
  tank.castShadow = true;
  roof.add(tank);

  for (let i = 0; i < 4; i++) {
    const pv = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 1.3), solarMat);
    pv.position.set(-3.6 + i * 2.4, 0.55, 5.0);
    pv.rotation.x = 0.22;
    pv.castShadow = true;
    roof.add(pv);
  }
  tower.add(roof);

  world.plate = new THREE.Group();
  world.plate.visible = false;
  world.scene.add(world.plate);
}

/* ------------------------------------------------------------------ */
/* Per-frame car motion & dusk/night illumination                     */
/* ------------------------------------------------------------------ */

export function updateCars(world, dt) {
  if (!world?.cars) return;
  for (const car of world.cars) {
    car.position.z += car.userData.dir * car.userData.speed * dt;
    if (car.position.z > 110) car.position.z = -110;
    if (car.position.z < -110) car.position.z = 110;
  }
}

export function updateSiteNight(world, nightFactor) {
  const n = Math.max(0, Math.min(1, nightFactor || 0));
  if (world?.nightLights) {
    for (const entry of world.nightLights) {
      if (entry.light) {
        entry.light.intensity = (entry.maxIntensity || 4) * n;
      }
      if (entry.mat) {
        const base = entry.kind === 'clubhouse' ? 0.08 : 0.05;
        entry.mat.emissiveIntensity = base + ((entry.maxEmissive || 1.8) - base) * n;
      }
    }
  }
  if (world?.cars) {
    for (const car of world.cars) {
      if (car.userData?.headlightMat) {
        car.userData.headlightMat.emissiveIntensity = 0.2 + n * 2.4;
      }
      if (car.userData?.taillightMat) {
        car.userData.taillightMat.emissiveIntensity = 0.25 + n * 1.9;
      }
    }
  }
}
