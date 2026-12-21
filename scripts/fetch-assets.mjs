/* Downloads lightweight CC0 assets from Poly Haven into public/.
   Run: node scripts/fetch-assets.mjs
   - 1K PBR texture sets (color / normal / roughness) for site + interior materials
   - compact GLB furniture (GLTF + BIN + JPG packed into a single .glb)
   Existing files are kept, so re-running is cheap. */

import fs from 'node:fs';
import path from 'node:path';

const API = 'https://api.polyhaven.com';
const ROOT = path.resolve(import.meta.dirname, '..');
const TEX_DIR = path.join(ROOT, 'public', 'textures');
const MODEL_DIR = path.join(ROOT, 'public', 'models');

const TEXTURE_ROLES = [
  { role: 'marble', cats: ['floor', 'wall'], include: /marble/i, avoid: /cliff|aerial/i, prefer: /^marble/i },
  { role: 'oak', cats: ['wood'], include: /oak/i, avoid: /bark/i, prefer: /oak_veneer/i },
  { role: 'fabric', cats: ['fabric'], prefer: /fabric/i },
  { role: 'concrete', cats: ['concrete'], prefer: /concrete/i },
  { role: 'asphalt', cats: ['asphalt', 'road'], prefer: /asphalt/i, avoid: /aerial/i },
  { role: 'paving', cats: ['paving stones', 'paving', 'cobblestone', 'tiles'], prefer: /paving/i },
  { role: 'grass', cats: ['grass', 'terrain', 'ground'], include: /grass/i, avoid: /aerial|path|pavement|cobble/i, prefer: /^grass/i },
];

const MODEL_ROLES = [
  { role: 'sofa', match: /^(sofa|couch)/i },
  { role: 'bed', match: /bed/i },
  { role: 'dining', match: /dining_chair|chair/i },
  { role: 'lamp', match: /lamp/i, prefer: /desk|table|floor/i, avoid: /street|wall|ceiling|hanging|industrial/i },
  { role: 'plant', match: /plant|monstera|fern|potted/i },
];

const fetchJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
};

const download = async (url, file) => {
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return fs.statSync(file).size;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buf);
  return buf.length;
};

function rankAssets(all, { cats, prefer, avoid, include }) {
  const candidates = Object.entries(all).filter(([id, meta]) => {
    const categories = (meta.categories || []).map((c) => c.toLowerCase());
    if (!cats.some((c) => categories.includes(c))) return false;
    if (include && !include.test(id)) return false;
    if (avoid && avoid.test(id)) return false;
    return true;
  });
  candidates.sort((a, b) => {
    const score = ([id, meta]) =>
      (prefer && prefer.test(id) ? 1e9 : 0) + (meta.download_count || 0) * 100 - id.length;
    return score(b) - score(a);
  });
  return candidates.map(([id]) => id);
}

function mapUrl(files, mapName) {
  const entry = files[mapName];
  const set = entry && (entry['1k'] || entry['2k']);
  const jpg = set && set.jpg;
  return jpg ? jpg.url : null;
}

function packGlb(gltf, bin, images) {
  const json = JSON.parse(JSON.stringify(gltf));
  const chunks = [Buffer.from(bin)];
  let offset = chunks[0].length;
  json.bufferViews = json.bufferViews || [];
  for (const img of images) {
    const pad = (4 - (offset % 4)) % 4;
    if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
    const view = json.bufferViews.length;
    json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: img.data.length });
    chunks.push(img.data);
    offset += img.data.length;
    (json.images || []).forEach((im) => {
      if (im.uri === img.uri) {
        delete im.uri;
        im.bufferView = view;
        im.mimeType = img.mime;
      }
    });
  }
  const binBuf = Buffer.concat(chunks);
  json.buffers = [{ byteLength: binBuf.length }];
  let jsonStr = JSON.stringify(json);
  jsonStr += ' '.repeat((4 - (Buffer.byteLength(jsonStr) % 4)) % 4);
  const jsonBuf = Buffer.from(jsonStr);
  const binPadded = Buffer.concat([binBuf, Buffer.alloc((4 - (binBuf.length % 4)) % 4)]);
  const total = 12 + 8 + jsonBuf.length + 8 + binPadded.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jsonBuf.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(binPadded.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jh, jsonBuf, bh, binPadded]);
}

async function fetchTextures() {
  const all = await fetchJson(`${API}/assets?t=textures`);
  for (const spec of TEXTURE_ROLES) {
    let chosen = null;
    for (const id of rankAssets(all, spec).slice(0, 8)) {
      const files = await fetchJson(`${API}/files/${id}`);
      if (mapUrl(files, 'Diffuse') && mapUrl(files, 'nor_gl') && mapUrl(files, 'Rough')) {
        chosen = { id, files };
        break;
      }
    }
    if (!chosen) { console.warn(`texture ${spec.role}: no candidate with color+normal+roughness`); continue; }
    const dir = path.join(TEX_DIR, spec.role);
    fs.rmSync(dir, { recursive: true, force: true });
    const wanted = [
      ['color.jpg', mapUrl(chosen.files, 'Diffuse')],
      ['normal.jpg', mapUrl(chosen.files, 'nor_gl')],
      ['roughness.jpg', mapUrl(chosen.files, 'Rough')],
    ];
    let bytes = 0;
    for (const [name, url] of wanted) {
      bytes += await download(url, path.join(dir, name));
    }
    console.log(`texture ${spec.role} <- ${chosen.id} (${(bytes / 1048576).toFixed(1)} MB)`);
  }
}

async function fetchModels() {
  const all = await fetchJson(`${API}/assets?t=models`);
  for (const spec of MODEL_ROLES) {
    const candidates = Object.keys(all).filter((id) => spec.match.test(id) && !(spec.avoid && spec.avoid.test(id)));
    candidates.sort((a, b) => {
      const s = (id) => (spec.prefer && spec.prefer.test(id) ? 1e9 : 0) + (all[id].download_count || 0) * 100 - id.length;
      return s(b) - s(a);
    });
    const id = candidates[0];
    if (!id) { console.warn(`model ${spec.role}: no candidate`); continue; }
    try {
      const files = await fetchJson(`${API}/files/${id}`);
      const set = files.gltf && (files.gltf['1k'] || files.gltf['2k']);
      const gltf = set && set.gltf;
      if (!gltf || !gltf.url || !gltf.include) { console.warn(`model ${spec.role}: no gltf`); continue; }
      const gltfUrl = gltf.url;
      const baseDir = gltfUrl.slice(0, gltfUrl.lastIndexOf('/') + 1);
      const gltfJson = await (await fetch(gltfUrl)).json();
      if (!gltfJson.buffers || gltfJson.buffers.length !== 1) { console.warn(`model ${spec.role}: multi-buffer, skipped`); continue; }
      const binName = gltfJson.buffers[0].uri;
      const includes = gltf.include;
      const binUrl = includes[binName] && includes[binName].url;
      if (!binUrl) { console.warn(`model ${spec.role}: no bin`); continue; }
      const bin = Buffer.from(await (await fetch(binUrl)).arrayBuffer());
      const images = [];
      for (const [incName, info] of Object.entries(includes)) {
        if (!/\.(jpe?g|png)$/i.test(incName)) continue;
        const data = Buffer.from(await (await fetch(info.url)).arrayBuffer());
        images.push({ uri: incName, data, mime: /\.png$/i.test(incName) ? 'image/png' : 'image/jpeg' });
      }
      const glb = packGlb(gltfJson, bin, images);
      fs.mkdirSync(MODEL_DIR, { recursive: true });
      fs.writeFileSync(path.join(MODEL_DIR, `${spec.role}.glb`), glb);
      console.log(`model ${spec.role} <- ${id} (${(glb.length / 1048576).toFixed(1)} MB)`);
    } catch (e) {
      console.warn(`model ${spec.role} failed: ${e.message}`);
    }
  }
}

await fetchTextures();
await fetchModels();

