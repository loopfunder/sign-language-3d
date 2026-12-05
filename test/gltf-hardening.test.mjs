import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from '../vendor/three.mjs';
import {
  FETCH_TIMEOUT_MS,
  MAX_GLTF_BYTES,
  MAX_INDICES,
  MAX_NODE_DEPTH,
  MAX_TEXTURE_DIM_DESKTOP,
  MAX_TEXTURE_DIM_MOBILE,
  MAX_VERTICES,
  fetchBoundedBytes,
  inspectImageHeader,
  loadAnimatedSignModel,
  parseEmbeddedGltf,
  validateGltfDocument,
  validateGltfUri,
} from '../src/gltf-loader.js';
import {
  applyTextureAnisotropy,
  disposeAnimationMixer,
  disposeObject3D,
  getWebGLBudget,
} from '../src/viewer3d.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function makeMinimalValidGltf() {
  // 3 vertices (VEC3 float32 = 36 bytes) + 3 indices (SCALAR uint16 = 6 bytes, padded to 8) = 44 bytes
  const buf = Buffer.alloc(44);
  const verts = [0, 0, 0, 1, 0, 0, 0, 1, 0];
  for (let i = 0; i < verts.length; i++) buf.writeFloatLE(verts[i], i * 4);
  buf.writeUInt16LE(0, 36);
  buf.writeUInt16LE(1, 38);
  buf.writeUInt16LE(2, 40);

  return {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'Root', mesh: 0 }],
    meshes: [
      {
        name: 'Tri',
        primitives: [{ attributes: { POSITION: 0 }, indices: 1 }],
      },
    ],
    buffers: [
      {
        byteLength: buf.length,
        uri: `data:application/octet-stream;base64,${buf.toString('base64')}`,
      },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 6 },
    ],
    accessors: [
      { bufferView: 0, byteOffset: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 1, byteOffset: 0, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
  };
}

function makeMinimalPngHeader(width, height) {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13, false);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12); // IHDR
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return bytes;
}

test('URI allowlist accepts inline data URIs and safe relative paths, and rejects external hosts and traversals', () => {
  assert.equal(validateGltfUri('parts/s001/part.gltf').kind, 'relative');
  assert.equal(validateGltfUri('./parts/s001/part.gltf').kind, 'relative');
  assert.equal(validateGltfUri('data:application/octet-stream;base64,AAAA').kind, 'data');
  assert.equal(validateGltfUri('data:image/png;base64,AAAA').kind, 'data');

  const badUris = [
    'https://evil.example/part.gltf',
    'http://evil.example/part.gltf',
    '//evil.example/part.gltf',
    '/etc/passwd',
    '../secret/part.gltf',
    'parts/../../secret.gltf',
    'parts/%2e%2e/secret.gltf',
    'parts/s001//part.gltf',
    'parts\\s001\\part.gltf',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'data:text/html;base64,PHNjcmlwdD4=',
    'data:image/svg+xml;base64,PHN2Zz4=',
    ' parts/s001/part.gltf',
    '',
  ];
  for (const uri of badUris) {
    assert.throws(() => validateGltfUri(uri), `expected rejection for URI: ${uri}`);
  }
});

test('accessor & bufferView hardening rejects unbacked accessors, sparse accessors, bad strides, and bufferView overruns', () => {
  // Baseline passes
  const valid = makeMinimalValidGltf();
  assert.doesNotThrow(() => parseEmbeddedGltf(JSON.stringify(valid)));

  // Unbacked accessor (missing bufferView)
  const unbacked = makeMinimalValidGltf();
  delete unbacked.accessors[0].bufferView;
  assert.throws(() => parseEmbeddedGltf(JSON.stringify(unbacked)), /unbacked|bufferView/i);

  // Sparse accessor
  const sparse = makeMinimalValidGltf();
  sparse.accessors[0].sparse = {
    count: 1,
    indices: { bufferView: 1, componentType: 5123 },
    values: { bufferView: 0 },
  };
  assert.throws(() => parseEmbeddedGltf(JSON.stringify(sparse)), /sparse/i);

  // Accessor overruns bufferView (byteOffset + count * stride > bufferView.byteLength)
  const accOverrun = makeMinimalValidGltf();
  accOverrun.accessors[0].count = 4; // 4 * 12 = 48 > 36
  assert.throws(() => parseEmbeddedGltf(JSON.stringify(accOverrun)), /overruns bufferView/i);

  // BufferView overruns buffer
  const bvOverrun = makeMinimalValidGltf();
  bvOverrun.bufferViews[0].byteLength = 100;
  assert.throws(() => parseEmbeddedGltf(JSON.stringify(bvOverrun)), /overruns buffer/i);

  // Unknown componentType
  const badComp = makeMinimalValidGltf();
  badComp.accessors[1].componentType = 9999;
  assert.throws(() => parseEmbeddedGltf(JSON.stringify(badComp)), /componentType/i);

  // Unknown type
  const badType = makeMinimalValidGltf();
  badType.accessors[1].type = 'VEC9';
  assert.throws(() => parseEmbeddedGltf(JSON.stringify(badType)), /unknown type/i);

  // Bad byteStride (unaligned or too small)
  const badStrideAlign = makeMinimalValidGltf();
  badStrideAlign.bufferViews[0].byteStride = 14;
  assert.throws(() => parseEmbeddedGltf(JSON.stringify(badStrideAlign)), /byteStride/i);

  const badStrideSmall = makeMinimalValidGltf();
  badStrideSmall.bufferViews[0].byteStride = 8; // smaller than VEC3 float (12)
  assert.throws(() => parseEmbeddedGltf(JSON.stringify(badStrideSmall)), /byteStride/i);
});

test('primitive, morph target, animation sampler validation and vertex/index caps', () => {
  // Missing attribute accessor
  const badAttr = makeMinimalValidGltf();
  badAttr.meshes[0].primitives[0].attributes.NORMAL = 99;
  assert.throws(() => validateGltfDocument(badAttr), /out-of-range accessor/i);

  // Missing morph target accessor
  const badMorph = makeMinimalValidGltf();
  badMorph.meshes[0].primitives[0].targets = [{ POSITION: 77 }];
  assert.throws(() => validateGltfDocument(badMorph), /morph target.*out-of-range accessor/i);

  // Missing animation sampler accessor
  const badAnim = makeMinimalValidGltf();
  badAnim.animations = [{
    name: 'Broken',
    samplers: [{ input: 0, output: 99, interpolation: 'LINEAR' }],
    channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }],
  }];
  assert.throws(() => validateGltfDocument(badAnim), /animation 0 sampler 0/i);

  // Vertex cap overrun via multi-node instancing (exceeds 2,000,000 drawn vertices)
  const instanced = makeMinimalValidGltf();
  const bigVertCount = 250_000;
  const bigBufLen = bigVertCount * 12;
  instanced.buffers = [{ byteLength: bigBufLen }];
  instanced.bufferViews = [{ buffer: 0, byteOffset: 0, byteLength: bigBufLen }];
  instanced.accessors = [{ bufferView: 0, byteOffset: 0, componentType: 5126, count: bigVertCount, type: 'VEC3' }];
  instanced.meshes = [{ primitives: [{ attributes: { POSITION: 0 } }] }];
  // 9 instances * 250,000 = 2,250,000 > MAX_VERTICES (2,000,000)
  instanced.nodes = Array.from({ length: 9 }, (_, i) => ({ name: `n${i}`, mesh: 0 }));
  instanced.scenes = [{ nodes: instanced.nodes.map((_, i) => i) }];
  assert.throws(() => validateGltfDocument(instanced), /vertex count.*exceeds cap/i);

  // Index cap overrun (> 6,000,000 drawn indices)
  const manyIdx = makeMinimalValidGltf();
  const idxCount = 1_000_000;
  manyIdx.buffers = [{ byteLength: 36 + idxCount * 2 }];
  manyIdx.bufferViews = [
    { buffer: 0, byteOffset: 0, byteLength: 36 },
    { buffer: 0, byteOffset: 36, byteLength: idxCount * 2 },
  ];
  manyIdx.accessors = [
    { bufferView: 0, byteOffset: 0, componentType: 5126, count: 3, type: 'VEC3' },
    { bufferView: 1, byteOffset: 0, componentType: 5123, count: idxCount, type: 'SCALAR' },
  ];
  // 7 instances * 1,000,000 = 7,000,000 > MAX_INDICES (6,000,000)
  manyIdx.nodes = Array.from({ length: 7 }, (_, i) => ({ name: `n${i}`, mesh: 0 }));
  manyIdx.scenes = [{ nodes: manyIdx.nodes.map((_, i) => i) }];
  assert.throws(() => validateGltfDocument(manyIdx), /index count.*exceeds cap/i);

  assert.equal(MAX_VERTICES, 2_000_000);
  assert.equal(MAX_INDICES, 6_000_000);
});

test('node graph hardening rejects cycles, shared children, out-of-range children, and depth > 64', () => {
  // Direct cycle (0 -> 1 -> 0)
  const cycle = makeMinimalValidGltf();
  cycle.nodes = [
    { name: 'A', children: [1] },
    { name: 'B', children: [0] },
  ];
  assert.throws(() => validateGltfDocument(cycle), /cycle|multiple parents/i);

  // Disconnected cycle (1 -> 2 -> 1 while scene root is 0)
  const disconnectedCycle = makeMinimalValidGltf();
  disconnectedCycle.nodes = [
    { name: 'Root', mesh: 0 },
    { name: 'C1', children: [2] },
    { name: 'C2', children: [1] },
  ];
  assert.throws(() => validateGltfDocument(disconnectedCycle), /cycle/i);

  // Shared child (0 -> [1, 2], 1 -> [3], 2 -> [3])
  const shared = makeMinimalValidGltf();
  shared.nodes = [
    { name: 'Root', children: [1, 2] },
    { name: 'Left', children: [3] },
    { name: 'Right', children: [3] },
    { name: 'Shared', mesh: 0 },
  ];
  assert.throws(() => validateGltfDocument(shared), /shared child|multiple parents/i);

  // Out-of-range child index
  const badChild = makeMinimalValidGltf();
  badChild.nodes = [{ name: 'Root', children: [42] }];
  assert.throws(() => validateGltfDocument(badChild), /out-of-range child/i);

  // Deep chain: depth 64 passes, depth 65 (> MAX_NODE_DEPTH) is rejected
  const depth64 = makeMinimalValidGltf();
  depth64.nodes = Array.from({ length: MAX_NODE_DEPTH + 1 }, (_, i) => (
    i < MAX_NODE_DEPTH ? { name: `n${i}`, children: [i + 1] } : { name: `n${i}`, mesh: 0 }
  ));
  assert.equal(validateGltfDocument(depth64).maxDepth, 64);

  const depth65 = makeMinimalValidGltf();
  depth65.nodes = Array.from({ length: MAX_NODE_DEPTH + 2 }, (_, i) => (
    i < MAX_NODE_DEPTH + 1 ? { name: `n${i}`, children: [i + 1] } : { name: `n${i}`, mesh: 0 }
  ));
  assert.throws(() => validateGltfDocument(depth65), /depth 65 exceeds limit 64/i);
});

test('image dimension bounds enforce <= 2048px desktop and <= 1024px mobile, and external image/buffer URIs are rejected', () => {
  const png1536 = makeMinimalPngHeader(1536, 1536);
  const png2049 = makeMinimalPngHeader(2049, 512);

  const doc1536 = makeMinimalValidGltf();
  doc1536.images = [{ uri: `data:image/png;base64,${Buffer.from(png1536).toString('base64')}` }];
  assert.doesNotThrow(() => validateGltfDocument(doc1536, null, { mobile: false }));
  assert.throws(() => validateGltfDocument(doc1536, null, { mobile: true }), /1536x1536 exceed max 1024px/i);

  const doc2049 = makeMinimalValidGltf();
  doc2049.images = [{ uri: `data:image/png;base64,${Buffer.from(png2049).toString('base64')}` }];
  assert.throws(() => validateGltfDocument(doc2049, null, { mobile: false }), /2049x512 exceed max 2048px/i);

  const extImg = makeMinimalValidGltf();
  extImg.images = [{ uri: 'https://evil.example/tracker.png' }];
  assert.throws(() => validateGltfDocument(extImg), /external URI schemes/i);

  const extBuf = makeMinimalValidGltf();
  extBuf.buffers[0].uri = 'https://evil.example/payload.bin';
  assert.throws(() => validateGltfDocument(extBuf), /external URI schemes/i);

  assert.equal(MAX_TEXTURE_DIM_DESKTOP, 2048);
  assert.equal(MAX_TEXTURE_DIM_MOBILE, 1024);
});

test('fetchBoundedBytes enforces AbortController timeout, 6 MiB byte cap, and rejects external URLs', async () => {
  assert.equal(FETCH_TIMEOUT_MS, 15_000);
  assert.equal(MAX_GLTF_BYTES, 6 * 1024 * 1024);

  // External host rejected before fetch is ever called
  let called = false;
  await assert.rejects(
    () => fetchBoundedBytes('https://evil.example/sign.gltf', {
      fetchImpl: async () => { called = true; return new Response('{}'); },
    }),
    /external URI schemes/i,
  );
  assert.equal(called, false);

  // Timeout via AbortController
  await assert.rejects(
    () => fetchBoundedBytes('parts/s001/part.gltf', {
      timeoutMs: 30,
      fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        });
      }),
    }),
    /timed out after 30ms/i,
  );

  // Byte cap exceeded via Content-Length
  await assert.rejects(
    () => fetchBoundedBytes('parts/s001/part.gltf', {
      maxBytes: 1024,
      fetchImpl: async () => new Response('ok', { headers: { 'content-length': '2048' } }),
    }),
    /exceeds byte cap/i,
  );

  // Byte cap exceeded via streaming body without Content-Length
  await assert.rejects(
    () => fetchBoundedBytes('parts/s001/part.gltf', {
      maxBytes: 1024,
      fetchImpl: async () => {
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(600));
            controller.enqueue(new Uint8Array(600));
            controller.close();
          },
        });
        return new Response(stream);
      },
    }),
    /exceeds byte cap/i,
  );
});

test('all 3 live animated signs (parts/s001-s003/part.gltf) pass hardened policy with animation clips intact', async () => {
  const localFetch = async (relUrl) => {
    const abs = join(ROOT, relUrl);
    const buf = readFileSync(abs);
    return new Response(buf, { status: 200 });
  };

  for (const id of ['s001', 's002', 's003']) {
    const url = `parts/${id}/part.gltf`;
    for (const mobile of [false, true]) {
      const { root, animations, stats } = await loadAnimatedSignModel(url, {
        fetchImpl: localFetch,
        mobile,
      });
      assert.ok(root instanceof THREE.Object3D, `${id}: root should be an Object3D`);
      assert.ok(stats.drawnVertices > 0 && stats.drawnVertices <= MAX_VERTICES);
      assert.ok(stats.drawnIndices > 0 && stats.drawnIndices <= MAX_INDICES);
      assert.ok(stats.maxDepth <= MAX_NODE_DEPTH);
      assert.equal(stats.animations, 1, `${id}: expected 1 animation in glTF`);
      assert.equal(animations.length, 1, `${id}: expected 1 parsed animation clip`);
      assert.equal(animations[0].name, 'Scene');
      assert.equal(animations[0].tracks.length, 23, `${id}: expected 23 animation tracks`);
      assert.ok(animations[0].duration >= 2.0, `${id}: clip duration should be >= 2s`);

      // Verify AnimationMixer plays and cleanly uncaches + disposes the sign
      const mixer = new THREE.AnimationMixer(root);
      const act = mixer.clipAction(animations[0]);
      act.play();
      mixer.update(1.25);
      assert.ok(Math.abs(act.time - 1.25) < 1e-6);

      disposeAnimationMixer(mixer, root, animations);
      const freed = disposeObject3D(root);
      assert.ok(freed.geometries > 0, `${id}: should dispose geometries`);
      assert.ok(freed.materials > 0, `${id}: should dispose materials`);
    }
  }
});

test('mobile WebGL budgets and 30-sign switch disposal prevent GPU leaks', () => {
  const mob = getWebGLBudget(true);
  const desk = getWebGLBudget(false);
  assert.ok(mob.maxPixelRatio <= 1.5);
  assert.ok(desk.maxPixelRatio <= 2);
  assert.ok(mob.maxAnisotropy <= 2);
  assert.ok(mob.shadowMapSize <= 1024);
  assert.ok(mob.maxTextureDim <= 1024);
  assert.ok(desk.maxTextureDim <= 2048);

  // Simulate queuing 30 signs and verify every previous geometry/material/texture & mixer is disposed.
  let geoDisposed = 0;
  let matDisposed = 0;
  let texDisposed = 0;
  let stopCalls = 0;
  let uncacheClipCalls = 0;
  let uncacheRootCalls = 0;

  for (let i = 0; i < 30; i++) {
    const group = new THREE.Group();
    const tex = new THREE.Texture();
    tex.anisotropy = 16;
    const origTexDispose = tex.dispose.bind(tex);
    tex.dispose = () => { texDisposed += 1; origTexDispose(); };

    const geo = new THREE.BoxGeometry(1, 1, 1);
    const origGeoDispose = geo.dispose.bind(geo);
    geo.dispose = () => { geoDisposed += 1; origGeoDispose(); };

    const mat = new THREE.MeshStandardMaterial({ map: tex });
    const origMatDispose = mat.dispose.bind(mat);
    mat.dispose = () => { matDisposed += 1; origMatDispose(); };

    group.add(new THREE.Mesh(geo, mat));
    applyTextureAnisotropy(group, mob.maxAnisotropy);
    assert.equal(tex.anisotropy, 2);

    const fakeClip = { name: `sign_${i}`, uuid: `clip-${i}` };
    const fakeMixer = {
      stopAllAction() { stopCalls += 1; },
      uncacheAction() {},
      uncacheClip() { uncacheClipCalls += 1; },
      uncacheRoot() { uncacheRootCalls += 1; },
    };

    disposeAnimationMixer(fakeMixer, group, [fakeClip]);
    const counts = disposeObject3D(group);
    assert.deepEqual(counts, { geometries: 1, materials: 1, textures: 1, skeletons: 0 });
  }

  assert.equal(geoDisposed, 30);
  assert.equal(matDisposed, 30);
  assert.equal(texDisposed, 30);
  assert.equal(stopCalls, 30);
  assert.equal(uncacheClipCalls, 30);
  assert.equal(uncacheRootCalls, 30);
});

test('skins and animations pass hardened validation while malformed signs isolate errors without breaking playback', async () => {
  // Valid skin with 1 joint and MAT4 float32 inverseBindMatrices (64 bytes)
  const skinned = makeMinimalValidGltf();
  const baseBuf = Buffer.from(skinned.buffers[0].uri.split(',')[1], 'base64');
  const ibmBuf = Buffer.alloc(64);
  const ident = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (let i = 0; i < 16; i++) ibmBuf.writeFloatLE(ident[i], i * 4);
  const combined = Buffer.concat([baseBuf, ibmBuf]);
  skinned.buffers = [{ byteLength: combined.length, uri: `data:application/octet-stream;base64,${combined.toString('base64')}` }];
  skinned.bufferViews.push({ buffer: 0, byteOffset: baseBuf.length, byteLength: 64 });
  skinned.accessors.push({ bufferView: 2, byteOffset: 0, componentType: 5126, count: 1, type: 'MAT4' });
  skinned.nodes = [
    { name: 'MeshNode', mesh: 0, skin: 0, children: [1] },
    { name: 'Joint0' },
  ];
  skinned.skins = [{ joints: [1], skeleton: 1, inverseBindMatrices: 2 }];
  const res = validateGltfDocument(skinned, [new Uint8Array(combined)]);
  assert.equal(res.skins, 1);

  // Invalid skin joint index is rejected
  const badSkin = structuredClone(skinned);
  badSkin.skins[0].joints = [99];
  assert.throws(() => validateGltfDocument(badSkin, [new Uint8Array(combined)]), /out-of-range joint/i);

  // Error isolation: a malformed sign fails cleanly and does not break loading a valid sign right after
  const mixedFetch = async (relUrl) => {
    if (relUrl === 'parts/bad/part.gltf') {
      const broken = makeMinimalValidGltf();
      delete broken.accessors[0].bufferView;
      return new Response(JSON.stringify(broken), { status: 200 });
    }
    return new Response(readFileSync(join(ROOT, relUrl)), { status: 200 });
  };

  await assert.rejects(() => loadAnimatedSignModel('parts/bad/part.gltf', { fetchImpl: mixedFetch }), /unbacked/i);
  const ok = await loadAnimatedSignModel('parts/s001/part.gltf', { fetchImpl: mixedFetch });
  assert.equal(ok.animations.length, 1);
  disposeObject3D(ok.root);
});

test('shots/world.jpg is a valid non-empty JPEG', () => {
  const bytes = new Uint8Array(readFileSync(join(ROOT, 'shots/world.jpg')));
  assert.ok(bytes.byteLength > 10_000, 'shots/world.jpg should be non-empty');
  const hdr = inspectImageHeader(bytes);
  assert.equal(hdr.ok, true, hdr.reason);
  assert.equal(hdr.format, 'image/jpeg');
  assert.ok(hdr.width >= 800 && hdr.height >= 500);
});
