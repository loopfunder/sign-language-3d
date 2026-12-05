// Hardened client-side glTF 2.0 (embedded JSON and binary GLB) loader for Three.js.
// Preserves full AnimationMixer glTF animations and skins while enforcing strict URI allowlists,
// bounded fetch timeouts/byte caps, accessor/bufferView/primitive/node-graph validation,
// and desktop/mobile texture dimension caps.
import * as THREE from '../vendor/three.mjs';

const GLB_MAGIC = 0x46546c67;
const GLB_VERSION = 2;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

export const FETCH_TIMEOUT_MS = 15_000;
export const MAX_GLTF_BYTES = 6 * 1024 * 1024; // 6 MiB per glTF/GLB asset
export const MAX_VERTICES = 2_000_000;
export const MAX_INDICES = 6_000_000;
export const MAX_NODE_DEPTH = 64;
export const MAX_TEXTURE_DIM_DESKTOP = 2048;
export const MAX_TEXTURE_DIM_MOBILE = 1024;
export const MAX_ANISOTROPY_MOBILE = 2;

const DATA_URI_RE = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/i;
const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;

const BUFFER_DATA_MIMES = new Set([
  'application/octet-stream',
  'application/gltf-buffer',
]);
const MODEL_DATA_MIMES = new Set([
  'application/octet-stream',
  'application/gltf-buffer',
  'model/gltf+json',
  'model/gltf-binary',
  'application/json',
]);
const IMAGE_DATA_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);
const ALL_ALLOWED_DATA_MIMES = new Set([
  ...BUFFER_DATA_MIMES,
  ...MODEL_DATA_MIMES,
  ...IMAGE_DATA_MIMES,
]);

const COMPONENT_BYTES = {
  5120: 1, // BYTE
  5121: 1, // UNSIGNED_BYTE
  5122: 2, // SHORT
  5123: 2, // UNSIGNED_SHORT
  5125: 4, // UNSIGNED_INT
  5126: 4, // FLOAT
};

const TYPE_COMPONENTS = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16,
};

const INDEX_COMPONENT_TYPES = new Set([5121, 5123, 5125]);
const ALLOWED_ANIM_INTERP = new Set(['LINEAR', 'STEP', 'CUBICSPLINE']);
const ALLOWED_ANIM_PATHS = new Set(['translation', 'rotation', 'scale', 'weights']);
const TEXTURE_SLOTS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap',
  'alphaMap', 'bumpMap', 'displacementMap', 'lightMap', 'clearcoatMap',
  'clearcoatNormalMap', 'clearcoatRoughnessMap',
];

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function validIndex(idx, arr) {
  return Number.isInteger(idx) && idx >= 0 && idx < arr.length;
}

export function isMobileDevice(env = globalThis) {
  const win = env?.window ?? env;
  const nav = env?.navigator ?? win?.navigator;
  if (nav && typeof nav.userAgent === 'string' && /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent)) {
    return true;
  }
  if (win && typeof win.matchMedia === 'function') {
    try {
      if (win.matchMedia('(pointer: coarse)').matches) return true;
    } catch {
      // Ignore matchMedia errors in partial environments.
    }
  }
  if (win && typeof win.innerWidth === 'number' && win.innerWidth > 0 && win.innerWidth <= 768) {
    return true;
  }
  return false;
}

export function validateGltfUri(uri, { allowData = true, allowedDataMimes = ALL_ALLOWED_DATA_MIMES, context = 'URI' } = {}) {
  if (typeof uri !== 'string' || uri.length === 0) {
    throw new Error(`Invalid ${context}: must be a non-empty string`);
  }
  if (uri !== uri.trim() || CONTROL_CHAR_RE.test(uri)) {
    throw new Error(`Invalid ${context}: contains whitespace padding or control characters`);
  }
  if (uri.startsWith('data:') || uri.startsWith('DATA:')) {
    if (!allowData) {
      throw new Error(`Invalid ${context}: data URIs are not permitted here`);
    }
    const match = uri.match(DATA_URI_RE);
    if (!match) {
      throw new Error(`Invalid ${context}: malformed base64 data URI`);
    }
    const mime = match[1].toLowerCase();
    if (allowedDataMimes && !allowedDataMimes.has(mime)) {
      throw new Error(`Invalid ${context}: disallowed data URI MIME type '${mime}'`);
    }
    return { kind: 'data', mime, base64: match[2] };
  }

  if (uri.includes('\\')) {
    throw new Error(`Invalid ${context}: backslashes are not allowed`);
  }
  if (SCHEME_RE.test(uri)) {
    throw new Error(`Invalid ${context}: external URI schemes are not allowed`);
  }
  if (uri.startsWith('//') || uri.startsWith('/') || uri.includes('//')) {
    throw new Error(`Invalid ${context}: absolute or protocol-relative paths are not allowed`);
  }

  const rawPath = uri.split(/[?#]/)[0];
  if (!rawPath) {
    throw new Error(`Invalid ${context}: empty path`);
  }
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    throw new Error(`Invalid ${context}: malformed percent-encoding`);
  }
  for (const candidate of [rawPath, decodedPath]) {
    if (CONTROL_CHAR_RE.test(candidate) || candidate.includes('\\') || candidate.includes(':')) {
      throw new Error(`Invalid ${context}: disallowed characters in relative path`);
    }
    if (candidate.startsWith('/') || candidate.includes('//')) {
      throw new Error(`Invalid ${context}: path escapes project root`);
    }
    const segments = candidate.split('/');
    for (const seg of segments) {
      if (seg === '..') {
        throw new Error(`Invalid ${context}: parent directory traversal ('..') is not allowed`);
      }
    }
  }

  const base = 'https://project.invalid/project/';
  let resolved;
  try {
    resolved = new URL(rawPath, base);
  } catch {
    throw new Error(`Invalid ${context}: cannot resolve relative path`);
  }
  if (resolved.origin !== 'https://project.invalid' || !resolved.pathname.startsWith('/project/')) {
    throw new Error(`Invalid ${context}: resolved path escapes same-origin project boundary`);
  }
  return { kind: 'relative', uri };
}

function decodeBase64ToUint8(b64, maxBytes = MAX_GLTF_BYTES) {
  if (!b64 || b64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) {
    throw new Error('Malformed base64 payload');
  }
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  const expectedLen = (b64.length / 4) * 3 - pad;
  if (expectedLen > maxBytes) {
    throw new Error(`Embedded base64 payload (${expectedLen} bytes) exceeds byte cap (${maxBytes} bytes)`);
  }
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    if (buf.byteLength !== expectedLen) {
      throw new Error('Decoded base64 length mismatch');
    }
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binStr = atob(b64);
  if (binStr.length !== expectedLen) {
    throw new Error('Decoded base64 length mismatch');
  }
  const out = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) out[i] = binStr.charCodeAt(i);
  return out;
}

export function inspectImageHeader(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 12) {
    return { ok: false, format: 'unknown', reason: 'image buffer is empty or truncated' };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // PNG
  if (
    bytes.byteLength >= 24 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    const ihdrLen = view.getUint32(8, false);
    if (
      ihdrLen !== 13 ||
      bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52
    ) {
      return { ok: false, format: 'image/png', reason: 'PNG header is malformed (missing IHDR chunk)' };
    }
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    if (width < 1 || height < 1) {
      return { ok: false, format: 'image/png', reason: `PNG has invalid dimensions ${width}x${height}` };
    }
    return { ok: true, format: 'image/png', width, height };
  }

  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let off = 2;
    let segments = 0;
    while (off + 3 < bytes.byteLength && segments < 512) {
      while (off < bytes.byteLength && bytes[off] === 0xff) off += 1;
      if (off >= bytes.byteLength) break;
      const marker = bytes[off++];
      segments += 1;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
      if (marker === 0xd9 || marker === 0xda) break;
      if (off + 2 > bytes.byteLength) break;
      const segLen = view.getUint16(off, false);
      if (segLen < 2 || off + segLen > bytes.byteLength) {
        return { ok: false, format: 'image/jpeg', reason: 'JPEG segment length is truncated or invalid' };
      }
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof) {
        if (segLen < 7) {
          return { ok: false, format: 'image/jpeg', reason: 'JPEG SOF header is truncated' };
        }
        const height = view.getUint16(off + 3, false);
        const width = view.getUint16(off + 5, false);
        if (width < 1 || height < 1) {
          return { ok: false, format: 'image/jpeg', reason: `JPEG has invalid dimensions ${width}x${height}` };
        }
        return { ok: true, format: 'image/jpeg', width, height };
      }
      off += segLen;
    }
    return { ok: false, format: 'image/jpeg', reason: 'JPEG header missing SOF frame dimensions' };
  }

  // WebP
  if (
    bytes.byteLength >= 30 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    const c0 = bytes[12], c1 = bytes[13], c2 = bytes[14], c3 = bytes[15];
    if (c0 === 0x56 && c1 === 0x50 && c2 === 0x38 && c3 === 0x20 && bytes.byteLength >= 30) {
      const width = view.getUint16(26, true) & 0x3fff;
      const height = view.getUint16(28, true) & 0x3fff;
      if (width >= 1 && height >= 1) return { ok: true, format: 'image/webp', width, height };
    }
    if (c0 === 0x56 && c1 === 0x50 && c2 === 0x38 && c3 === 0x4c && bytes.byteLength >= 25) {
      const bits = view.getUint32(21, true);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >>> 14) & 0x3fff) + 1;
      if (width >= 1 && height >= 1) return { ok: true, format: 'image/webp', width, height };
    }
    if (c0 === 0x56 && c1 === 0x50 && c2 === 0x38 && c3 === 0x58 && bytes.byteLength >= 30) {
      const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      if (width >= 1 && height >= 1) return { ok: true, format: 'image/webp', width, height };
    }
    return { ok: false, format: 'image/webp', reason: 'WebP header is truncated or invalid' };
  }

  // GIF
  if (
    bytes.byteLength >= 10 &&
    bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38
  ) {
    const width = view.getUint16(6, true);
    const height = view.getUint16(8, true);
    if (width >= 1 && height >= 1) return { ok: true, format: 'image/gif', width, height };
    return { ok: false, format: 'image/gif', reason: `GIF has invalid dimensions ${width}x${height}` };
  }

  return { ok: false, format: 'unknown', reason: 'image is not a valid PNG, JPEG, WebP, or GIF header' };
}

function accessorElementByteLength(type, compBytes) {
  if (type === 'MAT2') {
    return compBytes === 4 ? 16 : 8;
  }
  if (type === 'MAT3') {
    return compBytes === 1 ? 12 : compBytes === 2 ? 24 : 36;
  }
  return TYPE_COMPONENTS[type] * compBytes;
}

export function validateGltfDocument(doc, buffers = null, options = {}) {
  const maxVertices = options.maxVertices ?? MAX_VERTICES;
  const maxIndices = options.maxIndices ?? MAX_INDICES;
  const maxNodeDepth = options.maxNodeDepth ?? MAX_NODE_DEPTH;
  const maxBytes = options.maxBytes ?? MAX_GLTF_BYTES;
  const mobile = options.mobile ?? isMobileDevice();
  const maxTextureDim = options.maxTextureDim ?? (mobile ? MAX_TEXTURE_DIM_MOBILE : MAX_TEXTURE_DIM_DESKTOP);

  if (!isPlainObject(doc)) {
    throw new Error('glTF root must be a JSON object');
  }

  const arrayKeys = [
    'scenes', 'nodes', 'meshes', 'materials', 'textures', 'images',
    'samplers', 'buffers', 'bufferViews', 'accessors', 'animations', 'skins',
  ];
  for (const key of arrayKeys) {
    if (doc[key] !== undefined) {
      if (!Array.isArray(doc[key]) || !doc[key].every(isPlainObject)) {
        throw new Error(`glTF '${key}' must be an array of objects`);
      }
    }
  }

  const docBuffers = doc.buffers ?? [];
  const bufferViews = doc.bufferViews ?? [];
  const accessors = doc.accessors ?? [];
  const meshes = doc.meshes ?? [];
  const materials = doc.materials ?? [];
  const textures = doc.textures ?? [];
  const images = doc.images ?? [];
  const samplers = doc.samplers ?? [];
  const nodes = doc.nodes ?? [];
  const scenes = doc.scenes ?? [];
  const skins = doc.skins ?? [];
  const animations = doc.animations ?? [];

  // 1. Validate buffers & URIs
  let totalDeclaredBufferBytes = 0;
  for (let i = 0; i < docBuffers.length; i++) {
    const b = docBuffers[i];
    if (!Number.isSafeInteger(b.byteLength) || b.byteLength < 1) {
      throw new Error(`glTF buffer ${i} has invalid byteLength`);
    }
    totalDeclaredBufferBytes += b.byteLength;
    if (b.byteLength > maxBytes || totalDeclaredBufferBytes > maxBytes) {
      throw new Error(`glTF buffer byteLength (${totalDeclaredBufferBytes}) exceeds cap (${maxBytes} bytes)`);
    }
    if (b.uri !== undefined) {
      validateGltfUri(b.uri, { allowData: true, allowedDataMimes: BUFFER_DATA_MIMES, context: `buffer[${i}].uri` });
    }
    if (buffers && buffers[i] !== undefined) {
      if (!(buffers[i] instanceof Uint8Array)) {
        throw new Error(`glTF buffer ${i} binary data is missing or invalid`);
      }
      if (buffers[i].byteLength < b.byteLength) {
        throw new Error(`glTF buffer ${i} binary data (${buffers[i].byteLength} bytes) is shorter than declared byteLength (${b.byteLength})`);
      }
      if (buffers[i].byteLength > maxBytes) {
        throw new Error(`glTF buffer ${i} binary data exceeds cap (${maxBytes} bytes)`);
      }
    }
  }

  // 2. Validate bufferViews
  for (let i = 0; i < bufferViews.length; i++) {
    const bv = bufferViews[i];
    if (!validIndex(bv.buffer, docBuffers)) {
      throw new Error(`glTF bufferView ${i} references out-of-range buffer ${bv.buffer}`);
    }
    const bvOffset = bv.byteOffset ?? 0;
    const bvLength = bv.byteLength;
    if (!Number.isSafeInteger(bvOffset) || bvOffset < 0) {
      throw new Error(`glTF bufferView ${i} has invalid byteOffset ${bv.byteOffset}`);
    }
    if (!Number.isSafeInteger(bvLength) || bvLength < 1) {
      throw new Error(`glTF bufferView ${i} has invalid byteLength ${bv.byteLength}`);
    }
    const declaredLen = docBuffers[bv.buffer].byteLength;
    if (bvOffset + bvLength > declaredLen) {
      throw new Error(`glTF bufferView ${i} overruns buffer ${bv.buffer} (${bvOffset + bvLength} > ${declaredLen})`);
    }
    if (buffers && buffers[bv.buffer] && bvOffset + bvLength > buffers[bv.buffer].byteLength) {
      throw new Error(`glTF bufferView ${i} overruns loaded buffer ${bv.buffer}`);
    }
    if (bv.byteStride !== undefined) {
      if (!Number.isSafeInteger(bv.byteStride) || bv.byteStride < 4 || bv.byteStride > 252 || bv.byteStride % 4 !== 0) {
        throw new Error(`glTF bufferView ${i} has invalid byteStride ${bv.byteStride}`);
      }
    }
  }

  // 3. Validate accessors (no unbacked, no sparse, strict bounds & stride)
  for (let i = 0; i < accessors.length; i++) {
    const acc = accessors[i];
    if (acc.sparse !== undefined) {
      throw new Error(`glTF accessor ${i} uses disallowed sparse accessor storage`);
    }
    if (acc.bufferView === undefined || !validIndex(acc.bufferView, bufferViews)) {
      throw new Error(`glTF accessor ${i} is unbacked (missing or out-of-range bufferView)`);
    }
    const compBytes = COMPONENT_BYTES[acc.componentType];
    if (!compBytes) {
      throw new Error(`glTF accessor ${i} has unknown componentType ${acc.componentType}`);
    }
    if (!Object.hasOwn(TYPE_COMPONENTS, acc.type)) {
      throw new Error(`glTF accessor ${i} has unknown type '${acc.type}'`);
    }
    if (!Number.isSafeInteger(acc.count) || acc.count < 1) {
      throw new Error(`glTF accessor ${i} has invalid count ${acc.count}`);
    }
    const accOffset = acc.byteOffset ?? 0;
    if (!Number.isSafeInteger(accOffset) || accOffset < 0) {
      throw new Error(`glTF accessor ${i} has invalid byteOffset ${acc.byteOffset}`);
    }
    if (acc.normalized !== undefined && typeof acc.normalized !== 'boolean') {
      throw new Error(`glTF accessor ${i} normalized flag must be boolean`);
    }
    if (acc.normalized === true && (acc.componentType === 5126 || acc.componentType === 5125)) {
      throw new Error(`glTF accessor ${i} cannot set normalized on componentType ${acc.componentType}`);
    }

    const bv = bufferViews[acc.bufferView];
    const bvOffset = bv.byteOffset ?? 0;
    const elemBytes = accessorElementByteLength(acc.type, compBytes);
    const stride = bv.byteStride !== undefined ? bv.byteStride : elemBytes;
    if (bv.byteStride !== undefined && bv.byteStride < elemBytes) {
      throw new Error(`glTF accessor ${i} element size (${elemBytes}) exceeds bufferView byteStride (${bv.byteStride})`);
    }
    if (accOffset % compBytes !== 0 || (bvOffset + accOffset) % compBytes !== 0) {
      throw new Error(`glTF accessor ${i} has misaligned byteOffset for componentType ${acc.componentType}`);
    }
    const requiredEnd = bv.byteStride === undefined
      ? accOffset + acc.count * stride
      : accOffset + (acc.count - 1) * stride + elemBytes;
    if (!Number.isSafeInteger(requiredEnd) || requiredEnd > bv.byteLength) {
      throw new Error(`glTF accessor ${i} overruns bufferView ${acc.bufferView} (${requiredEnd} > ${bv.byteLength})`);
    }
  }

  // 4. Validate meshes, primitives, morph targets, and raw vertex/index budgets
  let rawMeshVertices = 0;
  let rawMeshIndices = 0;
  for (let mIdx = 0; mIdx < meshes.length; mIdx++) {
    const mesh = meshes[mIdx];
    if (!Array.isArray(mesh.primitives) || mesh.primitives.length === 0) {
      throw new Error(`glTF mesh ${mIdx} must contain at least 1 primitive`);
    }
    for (let pIdx = 0; pIdx < mesh.primitives.length; pIdx++) {
      const prim = mesh.primitives[pIdx];
      if (!isPlainObject(prim) || !isPlainObject(prim.attributes)) {
        throw new Error(`glTF mesh ${mIdx} primitive ${pIdx} is missing attributes`);
      }
      const attrEntries = Object.entries(prim.attributes);
      if (attrEntries.length === 0) {
        throw new Error(`glTF mesh ${mIdx} primitive ${pIdx} has empty attributes`);
      }
      for (const [semantic, accIdx] of attrEntries) {
        if (!validIndex(accIdx, accessors)) {
          throw new Error(`glTF mesh ${mIdx} primitive ${pIdx} attribute '${semantic}' references out-of-range accessor ${accIdx}`);
        }
      }
      if (prim.attributes.POSITION !== undefined) {
        const posAcc = accessors[prim.attributes.POSITION];
        if (posAcc.type !== 'VEC3' || posAcc.componentType !== 5126 || posAcc.normalized === true) {
          throw new Error(`glTF mesh ${mIdx} primitive ${pIdx} POSITION accessor must be unnormalized float32 VEC3`);
        }
        rawMeshVertices += posAcc.count;
        if (rawMeshVertices > maxVertices) {
          throw new Error(`glTF vertex count (${rawMeshVertices}) exceeds cap (${maxVertices})`);
        }
      }
      if (prim.targets !== undefined) {
        if (!Array.isArray(prim.targets)) {
          throw new Error(`glTF mesh ${mIdx} primitive ${pIdx} targets must be an array`);
        }
        for (let tIdx = 0; tIdx < prim.targets.length; tIdx++) {
          const target = prim.targets[tIdx];
          if (!isPlainObject(target)) {
            throw new Error(`glTF mesh ${mIdx} primitive ${pIdx} morph target ${tIdx} must be an object`);
          }
          for (const [semantic, accIdx] of Object.entries(target)) {
            if (!validIndex(accIdx, accessors)) {
              throw new Error(`glTF mesh ${mIdx} primitive ${pIdx} morph target ${tIdx} '${semantic}' references out-of-range accessor ${accIdx}`);
            }
          }
        }
      }
      if (prim.indices !== undefined) {
        if (!validIndex(prim.indices, accessors)) {
          throw new Error(`glTF mesh ${mIdx} primitive ${pIdx} references out-of-range indices accessor ${prim.indices}`);
        }
        const idxAcc = accessors[prim.indices];
        if (idxAcc.type !== 'SCALAR' || !INDEX_COMPONENT_TYPES.has(idxAcc.componentType)) {
          throw new Error(`glTF mesh ${mIdx} primitive ${pIdx} indices accessor must be SCALAR unsigned integer`);
        }
        rawMeshIndices += idxAcc.count;
        if (rawMeshIndices > maxIndices) {
          throw new Error(`glTF index count (${rawMeshIndices}) exceeds cap (${maxIndices})`);
        }
      }
      if (prim.material !== undefined && !validIndex(prim.material, materials)) {
        throw new Error(`glTF mesh ${mIdx} primitive ${pIdx} references out-of-range material ${prim.material}`);
      }
    }
  }

  // 5. Validate skins
  for (let sIdx = 0; sIdx < skins.length; sIdx++) {
    const skin = skins[sIdx];
    if (!Array.isArray(skin.joints) || skin.joints.length === 0) {
      throw new Error(`glTF skin ${sIdx} must declare a non-empty joints array`);
    }
    for (const jIdx of skin.joints) {
      if (!validIndex(jIdx, nodes)) {
        throw new Error(`glTF skin ${sIdx} references out-of-range joint node ${jIdx}`);
      }
    }
    if (skin.skeleton !== undefined && !validIndex(skin.skeleton, nodes)) {
      throw new Error(`glTF skin ${sIdx} references out-of-range skeleton node ${skin.skeleton}`);
    }
    if (skin.inverseBindMatrices !== undefined) {
      if (!validIndex(skin.inverseBindMatrices, accessors)) {
        throw new Error(`glTF skin ${sIdx} references out-of-range inverseBindMatrices accessor ${skin.inverseBindMatrices}`);
      }
      const ibm = accessors[skin.inverseBindMatrices];
      if (ibm.type !== 'MAT4' || ibm.componentType !== 5126 || ibm.count < skin.joints.length) {
        throw new Error(`glTF skin ${sIdx} inverseBindMatrices accessor must be MAT4 float32 with at least ${skin.joints.length} entries`);
      }
    }
  }

  // 6. Validate animations
  for (let aIdx = 0; aIdx < animations.length; aIdx++) {
    const anim = animations[aIdx];
    const animSamplers = anim.samplers ?? [];
    const animChannels = anim.channels ?? [];
    if (!Array.isArray(animSamplers) || !Array.isArray(animChannels)) {
      throw new Error(`glTF animation ${aIdx} samplers and channels must be arrays`);
    }
    for (let sIdx = 0; sIdx < animSamplers.length; sIdx++) {
      const s = animSamplers[sIdx];
      if (!isPlainObject(s)) {
        throw new Error(`glTF animation ${aIdx} sampler ${sIdx} must be an object`);
      }
      if (!validIndex(s.input, accessors)) {
        throw new Error(`glTF animation ${aIdx} sampler ${sIdx} references out-of-range input accessor ${s.input}`);
      }
      if (!validIndex(s.output, accessors)) {
        throw new Error(`glTF animation ${aIdx} sampler ${sIdx} references out-of-range output accessor ${s.output}`);
      }
      if (s.interpolation !== undefined && !ALLOWED_ANIM_INTERP.has(s.interpolation)) {
        throw new Error(`glTF animation ${aIdx} sampler ${sIdx} has invalid interpolation '${s.interpolation}'`);
      }
      const inAcc = accessors[s.input];
      const outAcc = accessors[s.output];
      if (inAcc.type !== 'SCALAR' || inAcc.componentType !== 5126) {
        throw new Error(`glTF animation ${aIdx} sampler ${sIdx} input must be SCALAR float32`);
      }
      if (outAcc.count < inAcc.count) {
        throw new Error(`glTF animation ${aIdx} sampler ${sIdx} output count (${outAcc.count}) is smaller than input count (${inAcc.count})`);
      }
    }
    for (let cIdx = 0; cIdx < animChannels.length; cIdx++) {
      const ch = animChannels[cIdx];
      if (!isPlainObject(ch) || !validIndex(ch.sampler, animSamplers) || !isPlainObject(ch.target)) {
        throw new Error(`glTF animation ${aIdx} channel ${cIdx} has invalid sampler or target`);
      }
      if (ch.target.node !== undefined && !validIndex(ch.target.node, nodes)) {
        throw new Error(`glTF animation ${aIdx} channel ${cIdx} targets out-of-range node ${ch.target.node}`);
      }
      if (!ALLOWED_ANIM_PATHS.has(ch.target.path)) {
        throw new Error(`glTF animation ${aIdx} channel ${cIdx} has invalid target path '${ch.target.path}'`);
      }
    }
  }

  // 7. Validate scene & node graph (no cycles, no shared children, no out-of-range children, depth <= 64, drawn vertex/index caps)
  if (scenes.length !== 1) {
    throw new Error(`glTF must declare exactly 1 scene (found ${scenes.length})`);
  }
  const sceneIdx = Number.isInteger(doc.scene) ? doc.scene : 0;
  if (sceneIdx !== 0 || !Array.isArray(scenes[0]?.nodes) || scenes[0].nodes.length < 1) {
    throw new Error('glTF scene 0 must contain at least 1 root node');
  }
  if (nodes.length < 1) {
    throw new Error('glTF must declare at least 1 node');
  }

  const parentCount = new Uint32Array(nodes.length);
  for (const rIdx of scenes[0].nodes) {
    if (!validIndex(rIdx, nodes)) {
      throw new Error(`glTF scene 0 references out-of-range root node ${rIdx}`);
    }
    parentCount[rIdx] += 1;
    if (parentCount[rIdx] > 1) {
      throw new Error(`glTF node ${rIdx} is referenced multiple times as a root`);
    }
  }

  for (let nIdx = 0; nIdx < nodes.length; nIdx++) {
    const n = nodes[nIdx];
    if (n.mesh !== undefined && !validIndex(n.mesh, meshes)) {
      throw new Error(`glTF node ${nIdx} references out-of-range mesh ${n.mesh}`);
    }
    if (n.skin !== undefined && !validIndex(n.skin, skins)) {
      throw new Error(`glTF node ${nIdx} references out-of-range skin ${n.skin}`);
    }
    if (n.children !== undefined) {
      if (!Array.isArray(n.children)) {
        throw new Error(`glTF node ${nIdx} children must be an array`);
      }
      for (const cIdx of n.children) {
        if (!validIndex(cIdx, nodes)) {
          throw new Error(`glTF node ${nIdx} references out-of-range child node ${cIdx}`);
        }
        parentCount[cIdx] += 1;
        if (parentCount[cIdx] > 1) {
          throw new Error(`glTF node ${cIdx} has multiple parents or cycle (shared child)`);
        }
      }
    }
  }

  // 0 = unvisited, 1 = on recursion stack, 2 = completed
  const visitState = new Uint8Array(nodes.length);
  let drawnVertices = 0;
  let drawnIndices = 0;
  let maxDepthObserved = 0;

  function walkNode(nIdx, depth, countDrawn) {
    if (depth > maxNodeDepth) {
      throw new Error(`glTF node hierarchy depth ${depth} exceeds limit ${maxNodeDepth}`);
    }
    if (depth > maxDepthObserved) maxDepthObserved = depth;
    if (visitState[nIdx] === 1) {
      throw new Error(`glTF node cycle detected at node ${nIdx}`);
    }
    if (visitState[nIdx] === 2) {
      throw new Error(`glTF node ${nIdx} has multiple parents or cycle`);
    }
    visitState[nIdx] = 1;
    const n = nodes[nIdx];
    if (countDrawn && n.mesh !== undefined) {
      for (const prim of meshes[n.mesh].primitives) {
        if (prim.attributes.POSITION !== undefined) {
          drawnVertices += accessors[prim.attributes.POSITION].count;
          if (drawnVertices > maxVertices) {
            throw new Error(`glTF drawn vertex count (${drawnVertices}) exceeds cap (${maxVertices})`);
          }
        }
        if (prim.indices !== undefined) {
          drawnIndices += accessors[prim.indices].count;
          if (drawnIndices > maxIndices) {
            throw new Error(`glTF drawn index count (${drawnIndices}) exceeds cap (${maxIndices})`);
          }
        }
      }
    }
    for (const cIdx of n.children ?? []) {
      walkNode(cIdx, depth + 1, countDrawn);
    }
    visitState[nIdx] = 2;
  }

  for (const rIdx of scenes[0].nodes) {
    walkNode(rIdx, 0, true);
  }
  // Also catch disconnected cycles or deep chains in unreferenced nodes.
  for (let i = 0; i < nodes.length; i++) {
    if (visitState[i] === 0) {
      walkNode(i, 0, false);
    }
  }

  // 8. Validate textures & images (URIs and pixel dimension caps)
  for (let i = 0; i < textures.length; i++) {
    const tex = textures[i];
    if (tex.source !== undefined && !validIndex(tex.source, images)) {
      throw new Error(`glTF texture ${i} references out-of-range image ${tex.source}`);
    }
    if (tex.sampler !== undefined && !validIndex(tex.sampler, samplers)) {
      throw new Error(`glTF texture ${i} references out-of-range sampler ${tex.sampler}`);
    }
  }

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    if (img.uri !== undefined) {
      const parsed = validateGltfUri(img.uri, {
        allowData: true,
        allowedDataMimes: IMAGE_DATA_MIMES,
        context: `image[${i}].uri`,
      });
      if (parsed.kind === 'data') {
        const imgBytes = decodeBase64ToUint8(parsed.base64, maxBytes);
        const hdr = inspectImageHeader(imgBytes);
        if (!hdr.ok) {
          throw new Error(`glTF image ${i}: ${hdr.reason}`);
        }
        if (hdr.width > maxTextureDim || hdr.height > maxTextureDim) {
          throw new Error(`glTF image ${i} dimensions ${hdr.width}x${hdr.height} exceed max ${maxTextureDim}px`);
        }
      }
    } else if (img.bufferView !== undefined) {
      if (!validIndex(img.bufferView, bufferViews)) {
        throw new Error(`glTF image ${i} references out-of-range bufferView ${img.bufferView}`);
      }
      const bv = bufferViews[img.bufferView];
      if (buffers && buffers[bv.buffer]) {
        const start = bv.byteOffset ?? 0;
        const imgBytes = buffers[bv.buffer].subarray(start, start + bv.byteLength);
        const hdr = inspectImageHeader(imgBytes);
        if (!hdr.ok) {
          throw new Error(`glTF image ${i}: ${hdr.reason}`);
        }
        if (hdr.width > maxTextureDim || hdr.height > maxTextureDim) {
          throw new Error(`glTF image ${i} dimensions ${hdr.width}x${hdr.height} exceed max ${maxTextureDim}px`);
        }
      }
    } else {
      throw new Error(`glTF image ${i} must specify either uri or bufferView`);
    }
  }

  return {
    drawnVertices,
    drawnIndices,
    maxDepth: maxDepthObserved,
    animations: animations.length,
    skins: skins.length,
    images: images.length,
  };
}

function readAccessorArray(doc, buffers, accIdx, { requireFloat = false } = {}) {
  const acc = doc.accessors[accIdx];
  if (!acc) throw new Error(`Missing glTF accessor ${accIdx}`);
  if (requireFloat && (acc.componentType !== 5126 || acc.normalized === true)) {
    throw new Error(`POSITION accessor must be unnormalized float32 (got componentType ${acc.componentType})`);
  }
  const bv = doc.bufferViews[acc.bufferView];
  const binBytes = buffers[bv.buffer ?? 0];
  const byteOffset = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const compPerElem = TYPE_COMPONENTS[acc.type];
  if (!compPerElem) throw new Error(`Unsupported glTF accessor type ${acc.type}`);
  const total = acc.count * compPerElem;
  const view = new DataView(binBytes.buffer, binBytes.byteOffset + byteOffset, bv.byteLength - (acc.byteOffset ?? 0));

  if (acc.componentType === 5126) {
    const out = new Float32Array(total);
    const stride = bv.byteStride ?? compPerElem * 4;
    for (let i = 0; i < acc.count; i++) {
      for (let c = 0; c < compPerElem; c++) out[i * compPerElem + c] = view.getFloat32(i * stride + c * 4, true);
    }
    return out;
  }
  if (acc.componentType === 5123) {
    const out = new Uint16Array(total);
    const stride = bv.byteStride ?? compPerElem * 2;
    for (let i = 0; i < acc.count; i++) {
      for (let c = 0; c < compPerElem; c++) out[i * compPerElem + c] = view.getUint16(i * stride + c * 2, true);
    }
    return out;
  }
  if (acc.componentType === 5125) {
    const out = new Uint32Array(total);
    const stride = bv.byteStride ?? compPerElem * 4;
    for (let i = 0; i < acc.count; i++) {
      for (let c = 0; c < compPerElem; c++) out[i * compPerElem + c] = view.getUint32(i * stride + c * 4, true);
    }
    return out;
  }
  if (acc.componentType === 5121) {
    const out = new Uint8Array(total);
    const stride = bv.byteStride ?? compPerElem;
    for (let i = 0; i < acc.count; i++) {
      for (let c = 0; c < compPerElem; c++) out[i * compPerElem + c] = view.getUint8(i * stride + c);
    }
    return out;
  }
  if (acc.componentType === 5122) {
    const out = new Int16Array(total);
    const stride = bv.byteStride ?? compPerElem * 2;
    for (let i = 0; i < acc.count; i++) {
      for (let c = 0; c < compPerElem; c++) out[i * compPerElem + c] = view.getInt16(i * stride + c * 2, true);
    }
    return out;
  }
  if (acc.componentType === 5120) {
    const out = new Int8Array(total);
    const stride = bv.byteStride ?? compPerElem;
    for (let i = 0; i < acc.count; i++) {
      for (let c = 0; c < compPerElem; c++) out[i * compPerElem + c] = view.getInt8(i * stride + c);
    }
    return out;
  }
  throw new Error(`Unsupported glTF accessor componentType ${acc.componentType}`);
}

function buildGroupFromDoc(doc, buffers, options = {}) {
  validateGltfDocument(doc, buffers, options);

  const materials = (doc.materials ?? []).map((m) => {
    const pbr = m.pbrMetallicRoughness ?? {};
    const c = pbr.baseColorFactor ?? [0.65, 0.62, 0.58, 1];
    const emissive = m.emissiveFactor ?? [0, 0, 0];
    const emissiveStrength = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
    const isBlend = m.alphaMode === 'BLEND' || (c[3] !== undefined && c[3] < 0.99);
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace),
      metalness: pbr.metallicFactor ?? 0.1,
      roughness: pbr.roughnessFactor ?? 0.65,
      emissive: new THREE.Color().setRGB(emissive[0], emissive[1], emissive[2], THREE.LinearSRGBColorSpace),
      emissiveIntensity: emissiveStrength,
      transparent: isBlend,
      opacity: c[3] ?? 1,
      side: m.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
  });
  const defaultMat = new THREE.MeshStandardMaterial({ color: 0x6f685f, metalness: 0.2, roughness: 0.7 });

  function buildMeshObject(meshDef) {
    const group = new THREE.Group();
    group.name = meshDef.name || 'mesh';
    for (const prim of meshDef.primitives ?? []) {
      const geo = new THREE.BufferGeometry();
      const pos = readAccessorArray(doc, buffers, prim.attributes.POSITION, { requireFloat: true });
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      if (prim.attributes.NORMAL !== undefined) {
        const norm = readAccessorArray(doc, buffers, prim.attributes.NORMAL);
        geo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
      }
      if (prim.attributes.TEXCOORD_0 !== undefined) {
        const uv = readAccessorArray(doc, buffers, prim.attributes.TEXCOORD_0);
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      }
      if (prim.indices !== undefined) {
        const idx = readAccessorArray(doc, buffers, prim.indices);
        geo.setIndex(new THREE.BufferAttribute(idx, 1));
      }
      if (!geo.getAttribute('normal')) geo.computeVertexNormals();
      const mat = Number.isInteger(prim.material) ? (materials[prim.material] || defaultMat) : defaultMat;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }

  const root = new THREE.Group();
  const nodes = doc.nodes ?? [];
  const visited = new Set();

  function buildNode(nodeIdx, depth) {
    if (depth > (options.maxNodeDepth ?? MAX_NODE_DEPTH)) {
      throw new Error(`glTF node hierarchy depth exceeds limit ${options.maxNodeDepth ?? MAX_NODE_DEPTH}`);
    }
    if (visited.has(nodeIdx)) throw new Error(`glTF node ${nodeIdx} has multiple parents or cycle`);
    visited.add(nodeIdx);
    const n = nodes[nodeIdx];
    const obj = new THREE.Group();
    obj.name = n?.name || `node_${nodeIdx}`;
    if (Array.isArray(n?.matrix) && n.matrix.length === 16) {
      const m = new THREE.Matrix4().fromArray(n.matrix);
      m.decompose(obj.position, obj.quaternion, obj.scale);
    } else {
      if (Array.isArray(n?.translation)) obj.position.fromArray(n.translation);
      if (Array.isArray(n?.rotation)) obj.quaternion.fromArray(n.rotation);
      if (Array.isArray(n?.scale)) obj.scale.fromArray(n.scale);
    }
    if (Number.isInteger(n?.mesh) && doc.meshes?.[n.mesh]) {
      obj.add(buildMeshObject(doc.meshes[n.mesh]));
    }
    for (const childIdx of n?.children ?? []) {
      obj.add(buildNode(childIdx, depth + 1));
    }
    return obj;
  }

  for (const rIdx of doc.scenes[0].nodes) {
    root.add(buildNode(rIdx, 0));
  }
  return root;
}

function parseGlbContainer(arrayBuffer, maxBytes = MAX_GLTF_BYTES) {
  const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
  if (bytes.byteLength < 20 || bytes.byteLength > maxBytes) {
    throw new Error(`Invalid GLB size (${bytes.byteLength} bytes)`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC) throw new Error('Invalid GLB header');
  if (view.getUint32(4, true) !== GLB_VERSION) throw new Error('Unsupported GLB version');
  const declaredTotal = view.getUint32(8, true);
  if (declaredTotal < 20 || declaredTotal > bytes.byteLength) {
    throw new Error('GLB declared length exceeds payload size');
  }
  const jsonLen = view.getUint32(12, true);
  if (view.getUint32(16, true) !== CHUNK_JSON) throw new Error('Missing GLB JSON chunk');
  if (20 + jsonLen > declaredTotal) throw new Error('GLB JSON chunk overruns file');
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen)));

  const binOff = 20 + jsonLen;
  const buffers = [];
  if (binOff < declaredTotal) {
    if (binOff + 8 > declaredTotal) throw new Error('Truncated GLB BIN chunk header');
    const binLen = view.getUint32(binOff, true);
    if (view.getUint32(binOff + 4, true) !== CHUNK_BIN) throw new Error('Missing GLB BIN chunk');
    if (binOff + 8 + binLen > declaredTotal) throw new Error('GLB BIN chunk overruns file');
    buffers.push(bytes.subarray(binOff + 8, binOff + 8 + binLen));
  }
  return { doc, buffers };
}

function packSingleBufferGlb(doc, binBytes) {
  const stripped = {
    ...doc,
    buffers: (doc.buffers ?? []).map((b, i) => (i === 0 ? { byteLength: b.byteLength } : b)),
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(stripped));
  const jsonPad = (4 - (jsonBytes.byteLength % 4)) % 4;
  const jsonChunkLen = jsonBytes.byteLength + jsonPad;

  const hasBin = binBytes instanceof Uint8Array && binBytes.byteLength > 0;
  const binPad = hasBin ? (4 - (binBytes.byteLength % 4)) % 4 : 0;
  const binChunkLen = hasBin ? binBytes.byteLength + binPad : 0;
  const totalLen = 12 + 8 + jsonChunkLen + (hasBin ? 8 + binChunkLen : 0);

  const out = new Uint8Array(totalLen);
  const view = new DataView(out.buffer);
  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, GLB_VERSION, true);
  view.setUint32(8, totalLen, true);
  view.setUint32(12, jsonChunkLen, true);
  view.setUint32(16, CHUNK_JSON, true);
  out.set(jsonBytes, 20);
  out.fill(0x20, 20 + jsonBytes.byteLength, 20 + jsonChunkLen);

  if (hasBin) {
    const binOff = 20 + jsonChunkLen;
    view.setUint32(binOff, binChunkLen, true);
    view.setUint32(binOff + 4, CHUNK_BIN, true);
    out.set(binBytes, binOff + 8);
  }
  return out.buffer;
}

export function parseEmbeddedGltf(jsonText, options = {}) {
  const maxBytes = options.maxBytes ?? MAX_GLTF_BYTES;
  if (typeof jsonText === 'string' && jsonText.length > maxBytes) {
    throw new Error(`glTF JSON payload exceeds byte cap (${maxBytes} bytes)`);
  }
  const doc = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
  if (!isPlainObject(doc)) throw new Error('glTF root must be a JSON object');
  let totalDecoded = 0;
  const buffers = (doc.buffers ?? []).map((b, i) => {
    if (!isPlainObject(b) || typeof b.uri !== 'string') {
      throw new Error(`buffer ${i} must use an embedded base64 data URI`);
    }
    const parsed = validateGltfUri(b.uri, {
      allowData: true,
      allowedDataMimes: BUFFER_DATA_MIMES,
      context: `buffer[${i}].uri`,
    });
    if (parsed.kind !== 'data') {
      throw new Error(`buffer ${i} must use an embedded base64 data URI`);
    }
    const bytes = decodeBase64ToUint8(parsed.base64, maxBytes - totalDecoded);
    totalDecoded += bytes.byteLength;
    return bytes;
  });
  return buildGroupFromDoc(doc, buffers, options);
}

export function parseGlb(arrayBuffer, options = {}) {
  const maxBytes = options.maxBytes ?? MAX_GLTF_BYTES;
  const { doc, buffers } = parseGlbContainer(arrayBuffer, maxBytes);
  return buildGroupFromDoc(doc, buffers, options);
}

export async function fetchBoundedBytes(url, {
  timeoutMs = FETCH_TIMEOUT_MS,
  maxBytes = MAX_GLTF_BYTES,
  fetchImpl = globalThis.fetch,
  allowedDataMimes = MODEL_DATA_MIMES,
  context = 'model URL',
} = {}) {
  const parsed = validateGltfUri(url, { allowData: true, allowedDataMimes, context });
  if (parsed.kind === 'data') {
    return decodeBase64ToUint8(parsed.base64, maxBytes);
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('Fetch API is unavailable');
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error(`Fetch timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  try {
    const res = await fetchImpl(url, {
      signal: controller.signal,
      credentials: 'same-origin',
      redirect: 'error',
    });
    if (!res || !res.ok) {
      throw new Error(`HTTP ${res?.status ?? 'error'} for ${url}`);
    }

    const contentLengthHeader = res.headers?.get?.('content-length');
    if (contentLengthHeader !== null && contentLengthHeader !== undefined && contentLengthHeader !== '') {
      const declared = Number(contentLengthHeader);
      if (Number.isFinite(declared) && declared > maxBytes) {
        try { await res.body?.cancel?.(); } catch { /* ignore */ }
        throw new Error(`glTF response Content-Length (${declared} bytes) exceeds byte cap (${maxBytes} bytes)`);
      }
    }

    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
        total += chunk.byteLength;
        if (total > maxBytes) {
          try { await reader.cancel(); } catch { /* ignore */ }
          throw new Error(`glTF response exceeds byte cap (${maxBytes} bytes)`);
        }
        chunks.push(chunk);
      }
      const combined = new Uint8Array(total);
      let off = 0;
      for (const chunk of chunks) {
        combined.set(chunk, off);
        off += chunk.byteLength;
      }
      return combined;
    }

    let bytes;
    if (typeof res.arrayBuffer === 'function') {
      bytes = new Uint8Array(await res.arrayBuffer());
    } else if (typeof res.text === 'function') {
      bytes = new TextEncoder().encode(await res.text());
    } else {
      throw new Error(`Unsupported fetch response for ${url}`);
    }
    if (bytes.byteLength > maxBytes) {
      throw new Error(`glTF response (${bytes.byteLength} bytes) exceeds byte cap (${maxBytes} bytes)`);
    }
    return bytes;
  } catch (err) {
    if (timedOut || err?.name === 'AbortError') {
      throw new Error(`glTF fetch timed out after ${timeoutMs}ms for ${url}`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function resolveRelativeAssetPath(baseUrl, relUri) {
  if (baseUrl.startsWith('data:') || baseUrl.startsWith('DATA:')) {
    throw new Error(`Relative URI '${relUri}' cannot be resolved against a data URI`);
  }
  const cleanBase = baseUrl.split(/[?#]/)[0];
  const slash = cleanBase.lastIndexOf('/');
  const dir = slash >= 0 ? cleanBase.slice(0, slash + 1) : '';
  const combined = `${dir}${relUri}`;
  validateGltfUri(combined, { allowData: false, context: 'resolved relative URI' });
  return combined;
}

function disposeRootOnFailure(root) {
  if (!root || typeof root.traverse !== 'function') return;
  const mats = new Set();
  const geos = new Set();
  const texs = new Set();
  root.traverse((obj) => {
    if (obj.geometry && !geos.has(obj.geometry)) {
      geos.add(obj.geometry);
      obj.geometry.dispose?.();
    }
    const list = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of list) {
      if (!mat || mats.has(mat)) continue;
      mats.add(mat);
      for (const slot of TEXTURE_SLOTS) {
        const tex = mat[slot];
        if (tex && tex.isTexture && !texs.has(tex)) {
          texs.add(tex);
          tex.dispose?.();
        }
      }
      mat.dispose?.();
    }
    obj.skeleton?.dispose?.();
  });
}

function finalizeLoadedScene(root, { maxTextureDim, maxAnisotropy }) {
  try {
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        if (mat.isMeshStandardMaterial) {
          mat.envMapIntensity = 1.2;
        }
        for (const slot of TEXTURE_SLOTS) {
          const tex = mat[slot];
          if (!tex || !tex.isTexture) continue;
          const img = tex.image;
          if (img && typeof img.width === 'number' && typeof img.height === 'number') {
            if (img.width > maxTextureDim || img.height > maxTextureDim) {
              throw new Error(`Loaded texture '${slot}' (${img.width}x${img.height}) exceeds max ${maxTextureDim}px`);
            }
          }
          if (typeof maxAnisotropy === 'number' && maxAnisotropy >= 1) {
            tex.anisotropy = Math.min(tex.anisotropy || 1, maxAnisotropy);
          }
        }
      }
    });
  } catch (err) {
    disposeRootOnFailure(root);
    throw err;
  }
}

export async function loadAnimatedSignModel(url, options = {}) {
  const timeoutMs = options.timeoutMs ?? FETCH_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? MAX_GLTF_BYTES;
  const mobile = options.mobile ?? isMobileDevice();
  const maxTextureDim = options.maxTextureDim ?? (mobile ? MAX_TEXTURE_DIM_MOBILE : MAX_TEXTURE_DIM_DESKTOP);
  const maxAnisotropy = options.maxAnisotropy ?? (mobile ? MAX_ANISOTROPY_MOBILE : 4);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  const rawBytes = await fetchBoundedBytes(url, {
    timeoutMs,
    maxBytes,
    fetchImpl,
    allowedDataMimes: MODEL_DATA_MIMES,
    context: 'model URL',
  });

  const isGlb =
    rawBytes.byteLength >= 4 &&
    new DataView(rawBytes.buffer, rawBytes.byteOffset, 4).getUint32(0, true) === GLB_MAGIC;

  let doc;
  let buffers;
  let jsonText = null;

  if (isGlb) {
    ({ doc, buffers } = parseGlbContainer(rawBytes, maxBytes));
  } else {
    jsonText = new TextDecoder('utf-8', { fatal: true }).decode(rawBytes);
    doc = JSON.parse(jsonText);
    if (!isPlainObject(doc)) throw new Error('glTF root must be a JSON object');
    let remaining = maxBytes;
    buffers = [];
    for (let i = 0; i < (doc.buffers ?? []).length; i++) {
      const b = doc.buffers[i];
      if (!isPlainObject(b) || typeof b.uri !== 'string') {
        throw new Error(`glTF buffer ${i} must specify a valid URI`);
      }
      const parsed = validateGltfUri(b.uri, {
        allowData: true,
        allowedDataMimes: BUFFER_DATA_MIMES,
        context: `buffer[${i}].uri`,
      });
      let bufBytes;
      if (parsed.kind === 'data') {
        bufBytes = decodeBase64ToUint8(parsed.base64, remaining);
      } else {
        const relPath = resolveRelativeAssetPath(url, b.uri);
        bufBytes = await fetchBoundedBytes(relPath, {
          timeoutMs,
          maxBytes: remaining,
          fetchImpl,
          allowedDataMimes: BUFFER_DATA_MIMES,
          context: `buffer[${i}].uri`,
        });
      }
      remaining -= bufBytes.byteLength;
      if (remaining < 0) {
        throw new Error(`glTF buffers exceed total byte cap (${maxBytes} bytes)`);
      }
      buffers.push(bufBytes);
    }
  }

  const stats = validateGltfDocument(doc, buffers, {
    mobile,
    maxTextureDim,
    maxBytes,
    maxVertices: options.maxVertices ?? MAX_VERTICES,
    maxIndices: options.maxIndices ?? MAX_INDICES,
    maxNodeDepth: options.maxNodeDepth ?? MAX_NODE_DEPTH,
  });

  if (typeof THREE.GLTFLoader === 'function') {
    const loader = new THREE.GLTFLoader();
    const isBrowser = typeof document !== 'undefined';
    let gltf;
    if (isBrowser) {
      const resourcePath = url.startsWith('data:') || url.startsWith('DATA:')
        ? ''
        : (() => {
            const clean = url.split(/[?#]/)[0];
            const idx = clean.lastIndexOf('/');
            return idx >= 0 ? clean.slice(0, idx + 1) : '';
          })();
      const payload = isGlb
        ? rawBytes.buffer.slice(rawBytes.byteOffset, rawBytes.byteOffset + rawBytes.byteLength)
        : jsonText;
      gltf = await loader.parseAsync(payload, resourcePath);
    } else if (isGlb || buffers.length <= 1) {
      // Headless / Node path: pack single-buffer glTF into an in-memory GLB and stub texture
      // decoding so THREE.GLTFLoader builds real scenes, skins, and animation clips without DOM globals.
      loader.register(() => ({
        name: 'headless-texture-stub',
        loadTexture() {
          return Promise.resolve(new THREE.Texture());
        },
      }));
      const payload = isGlb
        ? rawBytes.buffer.slice(rawBytes.byteOffset, rawBytes.byteOffset + rawBytes.byteLength)
        : packSingleBufferGlb(doc, buffers[0] ?? null);
      gltf = await loader.parseAsync(payload, '');
    }

    if (gltf) {
      const root = gltf.scene || new THREE.Group();
      finalizeLoadedScene(root, { maxTextureDim, maxAnisotropy });
      return {
        root,
        animations: Array.isArray(gltf.animations) ? gltf.animations : [],
        stats,
      };
    }
  }

  const root = buildGroupFromDoc(doc, buffers, { mobile, maxTextureDim, maxBytes });
  return { root, animations: [], stats };
}

export async function loadPartModel(url, options = {}) {
  const { root } = await loadAnimatedSignModel(url, options);
  return root;
}
