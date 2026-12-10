import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSyntheticGltf, inspectGltfGeometry } from '../tools/desk-check/lib/glb-geometry.mjs';
import { verifyPartBundle } from '../tools/desk-check/sign-part.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('sign-language-3d index, 30 thumbs, vendored Three.js, and zero innerHTML', async () => {
  const idx = JSON.parse(readFileSync(join(ROOT, 'parts/index.json'), 'utf8'));
  assert.equal(idx.project, 'sign-language-3d');
  assert.equal(idx.counts.total, 30);
  assert.equal(idx.counts.built + idx.counts.open, 30);
  assert.equal(existsSync(join(ROOT, 'vendor/three.mjs')), true);
  assert.equal(existsSync(join(ROOT, 'tools/rig/signer_rig.py')), true);

  const rigSrc = readFileSync(join(ROOT, 'tools/rig/signer_rig.py'), 'utf8');
  assert.match(rigSrc, /def build_sign_scene\(/);
  assert.match(rigSrc, /HANDSHAPES\s*=/);

  for (let i = 1; i <= 30; i++) {
    const id = `s${String(i).padStart(3, '0')}`;
    assert.equal(existsSync(join(ROOT, `thumbs/slot-${id}.svg`)), true, `missing thumbs/slot-${id}.svg`);
    assert.equal(existsSync(join(ROOT, `desk/items/${id}.json`)), true, `missing desk/items/${id}.json`);
  }

  const THREE = await import(new URL('../vendor/three.mjs', import.meta.url));
  assert.equal(typeof THREE.AnimationMixer, 'function');
  assert.equal(typeof THREE.Clock, 'function');
  assert.equal(typeof THREE.PMREMGenerator, 'function');
  assert.equal(typeof THREE.GLTFLoader, 'function');

  for (const f of readdirSync(join(ROOT, 'src')).filter((x) => x.endsWith('.js'))) {
    const code = readFileSync(join(ROOT, 'src', f), 'utf8');
    assert.equal(/\.innerHTML\b/.test(code), false, `src/${f} must not use innerHTML`);
    for (const m of code.matchAll(/THREE\.([A-Za-z0-9_]+)/g)) {
      assert.equal(m[1] in THREE, true, `src/${f} references THREE.${m[1]} missing from vendor/three.mjs`);
    }
  }
});

test('glb-geometry allows glTF animations, skins, and KHR_materials_emissive_strength while blocking external URIs and cameras', () => {
  const baseShapes = [
    { kind: 'cylinder', center: [0, 0.5, 0], radius: 0.3, height: 1.0, segments: 24, material: 0 },
  ];

  const animGltf = JSON.parse(buildSyntheticGltf(baseShapes, { addAnimation: true, addSkin: true }));
  animGltf.extensionsUsed = ['KHR_materials_emissive_strength'];
  animGltf.materials[0].emissiveFactor = [1, 0.75, 0.25];
  animGltf.materials[0].extensions = { KHR_materials_emissive_strength: { emissiveStrength: 2.5 } };
  const okRes = inspectGltfGeometry(JSON.stringify(animGltf), { allowAnimations: true, allowSkins: true });
  assert.equal(okRes.ok, true, okRes.reason);
  assert.equal(okRes.animations, 1);
  assert.equal(okRes.skins, 1);

  const extUri = buildSyntheticGltf(baseShapes, { injectExternalUri: true });
  assert.equal(inspectGltfGeometry(extUri).ok, false);

  const withCam = buildSyntheticGltf(baseShapes, { addCamera: true });
  assert.equal(inspectGltfGeometry(withCam).ok, false);

  const withLight = buildSyntheticGltf(baseShapes, { addLight: true });
  assert.equal(inspectGltfGeometry(withLight).ok, false);
});

test('sign-part rejects oversized bundles and out-of-envelope geometry', () => {
  const project = JSON.parse(readFileSync(join(ROOT, 'desk/project.json'), 'utf8'));
  assert.equal(project.slots[0].max_files, 3);

  const oversize = verifyPartBundle({
    itemId: 's001',
    files: [
      { rel: 'part.gltf', text: '{}', bytes: 8 * 1024 * 1024 + 10 },
      { rel: 'part.json', text: '{}', bytes: 2 },
    ],
    spec: { tier: 'starter', limits: { max_bytes: 8388608, max_files: 3 } },
  });
  assert.equal(oversize.accepted, false);
  assert.match(oversize.reason, /maximum allowed/);

  const partDir = join(ROOT, 'parts/s001');
  const gltfText = readFileSync(join(partDir, 'part.gltf'), 'utf8');
  const metaText = readFileSync(join(partDir, 'part.json'), 'utf8');
  const buildPyPath = join(partDir, 'build.py');
  const buildPyText = existsSync(buildPyPath) ? readFileSync(buildPyPath, 'utf8') : 'def build():\n    pass\n';
  const threeFileBundle = verifyPartBundle({
    itemId: 's001',
    files: [
      { rel: 'build.py', text: buildPyText, bytes: Buffer.byteLength(buildPyText, 'utf8') },
      { rel: 'part.gltf', text: gltfText, bytes: Buffer.byteLength(gltfText, 'utf8') },
      { rel: 'part.json', text: metaText, bytes: Buffer.byteLength(metaText, 'utf8') },
    ],
    spec: { tier: 'starter', limits: { max_bytes: 8388608, max_files: 3 } },
  });
  assert.equal(threeFileBundle.accepted, true, threeFileBundle.reason);
  assert.equal(threeFileBundle.stats.file_count, 3);

  const hugeBuildPy = 'x'.repeat(65537);
  const badBuildPy = verifyPartBundle({
    itemId: 's001',
    files: [
      { rel: 'build.py', text: hugeBuildPy, bytes: Buffer.byteLength(hugeBuildPy, 'utf8') },
      { rel: 'part.gltf', text: gltfText, bytes: Buffer.byteLength(gltfText, 'utf8') },
      { rel: 'part.json', text: metaText, bytes: Buffer.byteLength(metaText, 'utf8') },
    ],
    spec: { tier: 'starter', limits: { max_bytes: 8388608, max_files: 3 } },
  });
  assert.equal(badBuildPy.accepted, false);
  assert.match(badBuildPy.reason, /build\.py/);
});
