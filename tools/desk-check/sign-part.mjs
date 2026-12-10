// Pure-Node deterministic verifier for Open 3D Sign Language Atlas (Rung 3 animated PBR glTF 2.0 bundles).
// Supports glTF animations, skins, and KHR_materials_emissive_strength (for luminous motion trail ribbons)
// while enforcing zero external URIs, <= 8 MiB bundle cap, studio grounding, and PBR texture/geometry floors.
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { geometryDistance, inspectGltfGeometry, MAX_GLTF_BYTES } from './lib/glb-geometry.mjs';
import { parseStrictJson } from './lib/strict-json.mjs';

export const STAGE = 'sign-part';
export const MAX_BUNDLE_FILES = 3;
export const MAX_BUNDLE_BYTES = 8 * 1024 * 1024; // 8 MiB
export const MAX_BUILD_PY_BYTES = 65536;
export const ALLOWED_BUNDLE_FILES = new Set(['build.py', 'part.gltf', 'part.json']);
export const ALLOWED_LICENCES = new Set(['CC0-1.0', 'CC-BY-4.0']);

export const TIER_TRIANGLE_RANGES = {
  starter: { min: 2500, max: 65000 },
  standard: { min: 2500, max: 65000 },
  showcase: { min: 2500, max: 65000 },
};

export const TIER_HEIGHT_BANDS = {
  starter: { min: 0.75, max: 2.2 },
  standard: { min: 0.75, max: 2.2 },
  showcase: { min: 0.75, max: 2.2 },
};

const PART_META_KEYS = new Set(['title', 'note', 'licence', 'tool', 'tool_version']);
const DISALLOWED_TEXT_RE = /[\x00-\x1f\x7f-\x9f\u061c\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/;

function checkCleanTextField(name, value, minLen, maxLen) {
  if (typeof value !== 'string') {
    throw new Error(`part.json ${name} is missing (needs ${minLen} to ${maxLen} characters)`);
  }
  if (DISALLOWED_TEXT_RE.test(value)) {
    throw new Error(`part.json ${name} contains disallowed control, bidi, or zero-width characters`);
  }
  const trimmed = value.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    throw new Error(`part.json ${name} length ${trimmed.length}, needs ${minLen} to ${maxLen} single-line characters`);
  }
  return trimmed;
}

export function parsePartMetadata(rawText) {
  if (typeof rawText !== 'string' || !rawText.length || Buffer.byteLength(rawText, 'utf8') > 8192) {
    throw new Error('part.json is empty or exceeds 8192 bytes');
  }
  let doc;
  try {
    doc = parseStrictJson(rawText, { maxDepth: 4, unsignedIntegers: false });
  } catch (err) {
    throw new Error(`part.json is not valid JSON (${err.message})`);
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new Error('part.json must be a JSON object');
  }
  for (const key of Object.keys(doc)) {
    if (!PART_META_KEYS.has(key)) {
      throw new Error(`part.json has unknown key '${key}' (allowed: title, note, licence, tool, tool_version)`);
    }
  }
  const title = checkCleanTextField('title', doc.title, 2, 100);
  const note = checkCleanTextField('note', doc.note, 10, 240);
  if (typeof doc.licence !== 'string' || !ALLOWED_LICENCES.has(doc.licence)) {
    throw new Error(`part.json licence '${doc.licence ?? 'missing'}' is not allowed (needed CC0-1.0 or CC-BY-4.0)`);
  }
  const tool = checkCleanTextField('tool', doc.tool, 2, 60);
  const tool_version = checkCleanTextField('tool_version', doc.tool_version, 1, 40);
  return { title, note, licence: doc.licence, tool, tool_version };
}

export function loadExistingPartsContext(partsDir, excludeItemId = null) {
  const fingerprints = [];
  if (!existsSync(partsDir) || !lstatSync(partsDir).isDirectory()) {
    return { fingerprints };
  }
  for (const name of readdirSync(partsDir).sort()) {
    if (name === excludeItemId || name.startsWith('.') || name === 'index.json') continue;
    const slotDir = join(partsDir, name);
    if (!lstatSync(slotDir).isDirectory()) continue;
    const gltfPath = join(slotDir, 'part.gltf');
    if (!existsSync(gltfPath) || !lstatSync(gltfPath).isFile()) continue;
    try {
      const geom = inspectGltfGeometry(readFileSync(gltfPath), {
        maxTriangles: 120_000,
        maxVertices: 200_000,
        allowAnimations: true,
        allowSkins: true,
        fastContext: true,
      });
      if (geom.ok && geom.fingerprint) {
        fingerprints.push({ item_id: name, fingerprint: geom.fingerprint });
      }
    } catch {
      // Skip unreadable sibling entries; registry verification catches corrupted slots independently.
    }
  }
  return { fingerprints };
}

export function verifyPartBundle({
  itemId,
  files,
  spec,
  existingFingerprints = [],
  bundleSha256 = '',
}) {
  const fail = (reason) => ({
    stage: STAGE,
    item_id: itemId,
    bundle_sha256: bundleSha256,
    accepted: false,
    reason,
  });

  if (!Array.isArray(files) || files.length === 0) {
    return fail('found 0 files in bundle, need part.gltf and part.json (with optional build.py)');
  }
  const maxFiles = Math.min(spec?.limits?.max_files ?? MAX_BUNDLE_FILES, MAX_BUNDLE_FILES);
  if (files.length > maxFiles) {
    return fail(`found ${files.length} files in bundle, maximum allowed is ${maxFiles} (only build.py, part.gltf, and part.json)`);
  }

  const maxBytes = spec?.limits?.max_bytes ?? MAX_BUNDLE_BYTES;
  let totalBytes = 0;
  const byRel = new Map();
  for (const f of files) {
    if (!ALLOWED_BUNDLE_FILES.has(f.rel)) {
      return fail(`disallowed bundle file '${f.rel}'; only build.py, part.gltf, and part.json are allowed`);
    }
    const byteLen = Number.isSafeInteger(f.bytes) ? f.bytes : Buffer.byteLength(f.text ?? '', 'utf8');
    totalBytes += byteLen;
    byRel.set(f.rel, f);
  }
  if (totalBytes > maxBytes) {
    return fail(`bundle total size is ${totalBytes} bytes, maximum allowed is ${maxBytes} bytes`);
  }

  const metaFile = byRel.get('part.json');
  const gltfFile = byRel.get('part.gltf');
  if (!metaFile) return fail('missing required bundle file part.json');
  if (!gltfFile) return fail('missing required bundle file part.gltf');

  const buildPyFile = byRel.get('build.py');
  if (buildPyFile) {
    const buildPyBytes = Number.isSafeInteger(buildPyFile.bytes)
      ? buildPyFile.bytes
      : Buffer.byteLength(buildPyFile.text ?? '', 'utf8');
    if (buildPyBytes === 0 || buildPyBytes > MAX_BUILD_PY_BYTES) {
      return fail(`build.py is ${buildPyBytes} bytes, needs 1 to ${MAX_BUILD_PY_BYTES} bytes`);
    }
  }

  let meta;
  try {
    meta = parsePartMetadata(metaFile.text);
  } catch (err) {
    return fail(err.message);
  }

  const limits = spec?.limits ?? {};
  const tier = spec?.tier ?? 'starter';
  const tierTri = TIER_TRIANGLE_RANGES[tier] ?? TIER_TRIANGLE_RANGES.starter;
  const tierHeight = TIER_HEIGHT_BANDS[tier] ?? TIER_HEIGHT_BANDS.starter;
  const minTriangles = limits.min_triangles ?? tierTri.min;
  const maxTriangles = limits.max_triangles ?? tierTri.max;
  const maxVertices = limits.max_vertices ?? Math.max(120_000, maxTriangles * 3);
  const maxDegenerateRatio = limits.max_degenerate_ratio ?? 0.02;
  const maxTextureDim = limits.max_texture_dim ?? 2048;
  const maxTextures = limits.max_textures ?? 24;

  const gltfBytes = Buffer.byteLength(gltfFile.text, 'utf8');
  if (gltfBytes > MAX_GLTF_BYTES) {
    return fail(`part.gltf is ${gltfBytes} bytes, maximum allowed is ${MAX_GLTF_BYTES} bytes`);
  }

  const parseTriCeiling = Math.max(maxTriangles + 10_000, 75_000);
  const geom = inspectGltfGeometry(gltfFile.text, {
    maxTriangles: parseTriCeiling,
    maxVertices,
    maxTextures,
    maxTextureDim,
    maxDegenerateRatio,
    requireMaterial: true,
    allowAnimations: true,
    allowSkins: true,
  });
  if (!geom.ok) {
    return fail(geom.reason);
  }

  if (geom.triangles < minTriangles) {
    return fail(`found ${geom.triangles} unique triangles, this ${tier} sign needs at least ${minTriangles} (allowed range ${minTriangles} to ${maxTriangles})`);
  }
  if (geom.triangles > maxTriangles) {
    return fail(`found ${geom.triangles} unique triangles, this ${tier} sign allows at most ${maxTriangles} (allowed range ${minTriangles} to ${maxTriangles})`);
  }

  // Studio pedestal envelope in local metres (glTF Y-up: X, Z in [-1.2, 1.2], Y in [0, 2.2])
  const env = spec?.envelope ?? { min: [-1.2, -0.02, -1.2], max: [1.2, 2.2, 1.2] };
  const envEps = 0.02;
  const eb = geom.accessorBounds;
  for (let k = 0; k < 3; k++) {
    const axis = ['X', 'Y', 'Z'][k];
    if (eb.min[k] < env.min[k] - envEps || eb.max[k] > env.max[k] + envEps) {
      return fail(
        `sign figure exceeds studio envelope on ${axis}: found [${eb.min[k].toFixed(3)}, ${eb.max[k].toFixed(3)}] m, studio allows [${env.min[k]}, ${env.max[k]}] m`,
      );
    }
  }

  // Height band check
  const minHeight = spec?.height_band?.min_m ?? tierHeight.min;
  const maxHeight = spec?.height_band?.max_m ?? tierHeight.max;
  const figureHeight = geom.bounds.max[1];
  if (figureHeight < minHeight) {
    return fail(`sign figure height is ${figureHeight.toFixed(2)} m, needs at least ${minHeight} m (band ${minHeight} to ${maxHeight} m)`);
  }
  if (figureHeight > maxHeight + 0.02) {
    return fail(`sign figure height is ${figureHeight.toFixed(2)} m, allows at most ${maxHeight} m (band ${minHeight} to ${maxHeight} m)`);
  }

  // Grounding check: pedestal rests cleanly on studio floor Y = 0.0 m (Blender Z = 0.0 m).
  // Luminous motion trail ribbons intentionally hover in air along the hand path, so floating trails are allowed.
  const tol = spec?.tolerance_m ?? 0.03;
  const gp = spec?.ground_plane ?? { axis: 'y', value: 0.0, label: 'studio pedestal floor Y = 0.0 m' };
  const actualMin = geom.bounds.min[1];
  const gap = Math.abs(actualMin - gp.value);
  if (gap > tol) {
    return fail(
      `sign pedestal does not rest on ${gp.label}: found min Y = ${actualMin.toFixed(4)} m (gap ${gap.toFixed(4)} m), needed ${gp.value.toFixed(4)} m within ${tol.toFixed(3)} m`,
    );
  }

  // Animation requirement
  const minAnimations = limits.min_animations ?? 1;
  if (geom.animations < minAnimations) {
    return fail(`found ${geom.animations} glTF animation clip(s), each sign must include at least ${minAnimations} kinematic animation clip`);
  }

  // Craft & PBR richness checks
  const minTextures = limits.min_textures ?? 2;
  if (geom.textures < minTextures) {
    return fail(
      `found ${geom.textures} embedded PBR texture(s), this sign requires at least ${minTextures} baked PBR textures (albedo + roughness/normal maps)`,
    );
  }
  const minMaterials = limits.min_materials ?? 3;
  if (geom.materials < minMaterials) {
    return fail(`found ${geom.materials} materials, this sign needs at least ${minMaterials} (alabaster porcelain, brushed bronze joints, slate pedestal, luminous motion trails)`);
  }
  if (limits.min_parts !== undefined && geom.parts < limits.min_parts) {
    return fail(`found ${geom.parts} mesh parts, this sign needs at least ${limits.min_parts}`);
  }

  // Smooth sculpted silhouette floor (prevents raw axis-aligned cubes)
  const minOffAxis = limits.min_off_axis_area_share ?? 0.35;
  const minNormals = limits.min_distinct_normals ?? 36;
  if (geom.offAxisAreaShare < minOffAxis) {
    return fail(
      `sign mannequin is too blocky: ${(geom.offAxisAreaShare * 100).toFixed(1)}% of surface area has off-axis normals, needs at least ${(minOffAxis * 100).toFixed(1)}%`,
    );
  }
  if (geom.distinctNormals < minNormals) {
    return fail(
      `sign mannequin is too blocky: found ${geom.distinctNormals} distinct face normal directions, needs at least ${minNormals}`,
    );
  }

  // Duplicate prevention (calibrated for shared alabaster rig with distinct arm/hand poses and trails)
  const minDist = limits.min_distance ?? 0.005;
  for (const prev of existingFingerprints) {
    if (prev.item_id === itemId) continue;
    const dist = geometryDistance(geom.fingerprint, prev.fingerprint);
    if (dist < minDist) {
      return fail(
        `sign geometry is too similar to accepted sign ${prev.item_id} (distance ${dist.toFixed(4)}, needs at least ${minDist})`,
      );
    }
  }

  return {
    stage: STAGE,
    item_id: itemId,
    bundle_sha256: bundleSha256,
    accepted: true,
    summary: `${itemId}: ${geom.triangles} tris, ${figureHeight.toFixed(2)} m, ${geom.materials} mats, ${geom.textures} tex, ${geom.animations} anim, ${totalBytes} B`,
    meta,
    stats: {
      triangles: geom.triangles,
      vertices: geom.vertices,
      parts: geom.parts,
      materials: geom.materials,
      textures: geom.textures,
      animations: geom.animations,
      skins: geom.skins,
      height_m: Math.round(figureHeight * 100) / 100,
      surface_area_m2: Math.round(geom.surfaceArea * 100) / 100,
      degenerate_triangles: geom.degenerateTriangles,
      degenerate_ratio: geom.degenerateRatio,
      off_axis_area_share: geom.offAxisAreaShare,
      distinct_normals: geom.distinctNormals,
      total_bytes: totalBytes,
      file_count: files.length,
      bounds: geom.bounds,
      fingerprint_hash: geom.fingerprint.hash,
    },
    fingerprint: geom.fingerprint,
  };
}
