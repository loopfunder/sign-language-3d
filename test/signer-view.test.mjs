import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from '../vendor/three.mjs';
import { loadAnimatedSignModel } from '../src/gltf-loader.js';
import { studioFov } from '../src/backdrop.js';
import * as studio from '../src/viewer3d.js';

const parts = new URL('../parts/', import.meta.url);
const signs = readdirSync(parts).filter(id => /^s\d{3}$/.test(id));
const aspectRatios = [270 / 400, 340 / 400, 910 / 500];

for (const id of signs) {
  test(id + ' fits the complete movement from the front, 3/4 and signer’s side', async () => {
    const { root, animations } = await loadAnimatedSignModel(id + '/part.gltf', {
      fetchImpl: async path => new Response(readFileSync(new URL(path, parts))),
    });
    const bounds = studio.measureHandMotion(root, animations);
    const mixer = new THREE.AnimationMixer(root);
    const action = mixer.clipAction(animations[0]).setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    const hands = [];
    root.traverse(mesh => {
      if (mesh.isMesh && /^(Palm|Knuckle|Phalanx|Thenar)_/.test(mesh.name)) hands.push(mesh);
    });

    const views = ['front', 'three_quarter', 'pov', 'povWithoutTrails'].flatMap(key => aspectRatios.map(aspect => {
      const preset = key.startsWith('pov')
        ? studio.signerCamera(bounds, aspect, key === 'pov' ? root : null)
        : studio.CAMERA_PRESETS[key];
      const camera = new THREE.PerspectiveCamera(studioFov(aspect), aspect, 0.05, 40);
      camera.position.set(...preset.pos);
      camera.lookAt(...preset.target);
      camera.updateMatrixWorld();
      if (key === 'pov') assert.ok(camera.getWorldDirection(new THREE.Vector3()).z > 0, 'signer faces forward');
      return { key, camera, edge: 0 };
    }));
    const p = new THREE.Vector3();
    for (let frame = 0; frame <= 60; frame++) {
      mixer.setTime(frame * animations[0].duration / 60);
      root.updateMatrixWorld(true);
      for (const mesh of hands) {
        const { min, max } = mesh.geometry.boundingBox;
        for (let i = 0; i < 8; i++) {
          for (const view of views) {
            p.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z)
              .applyMatrix4(mesh.matrixWorld).project(view.camera);
            view.edge = Math.max(view.edge, Math.abs(p.x), Math.abs(p.y));
            assert.ok(Math.abs(p.z) < 1);
          }
        }
      }
    }
    root.traverse(mesh => {
      if (!mesh.isMesh || !mesh.name.startsWith('Trail_')) return;
      const points = mesh.geometry.getAttribute('position');
      for (const view of views.filter(camera => camera.key === 'pov')) {
        for (let i = 0; i < points.count; i++) {
          p.fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld).project(view.camera);
          view.edge = Math.max(view.edge, Math.abs(p.x), Math.abs(p.y));
        }
      }
    });
    const clipped = views.filter(view => view.edge > 0.97);
    assert.deepEqual(clipped.map(view => [view.key, view.camera.aspect, view.edge.toFixed(3)]), []);
  });
}

test('the signer can see TIME through the mannequin shell and switching back restores it', async () => {
  const { root } = await loadAnimatedSignModel('s013/part.gltf', {
    fetchImpl: async path => new Response(readFileSync(new URL(path, parts))),
  });
  const head = root.getObjectByName('Mannequin_Head');
  const torso = root.getObjectByName('Mannequin_Torso');
  const palms = ['Palm_R', 'Palm_L', 'Forearm_R', 'Forearm_L'].map(name => root.getObjectByName(name));
  const camera = new THREE.PerspectiveCamera();
  const rendered = mesh => mesh.visible && mesh.layers.test(camera.layers);
  studio.setSignerView(root, true);
  assert.equal(rendered(head), false, 'back of head covers the signed space');
  assert.equal(rendered(torso), false, 'torso covers the wrist');
  assert.ok(palms.every(rendered));
  studio.setSignerView(root, false);
  assert.ok([head, torso, ...palms].every(rendered));
});
