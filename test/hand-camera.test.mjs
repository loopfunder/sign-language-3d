import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../vendor/three.mjs';
import { loadAnimatedSignModel } from '../src/gltf-loader.js';
import { studioFov } from '../src/backdrop.js';
import * as studio from '../src/viewer3d.js';

const ids = 's001 s002 s003 s004 s005 s006 s007 s010 s012 s013 s014 s015 s017 s018 s019 s020 s021'.split(' ');
const screens = [320 / 560, 390 / 412, 920 / 540];
const point = new THREE.Vector3();
function view(preset, aspect) {
  const camera = new THREE.PerspectiveCamera(studioFov(aspect), aspect, 0.05, 40);
  camera.position.set(...preset.pos);
  camera.lookAt(...preset.target);
  camera.updateMatrixWorld(true);
  return camera;
}

for (const id of ids) {
  test(id + ' keeps both hands in the close-up during playback, including portrait screens', async () => {
    const { root, animations } = await loadAnimatedSignModel('parts/' + id + '/part.gltf', {
      fetchImpl: async path => new Response(readFileSync(new URL('../' + path, import.meta.url))),
    });
    assert.equal(animations.length, 1);
    const original = [];
    const hands = [];
    root.traverse(node => {
      original.push(node.quaternion.toArray());
      if (node.isMesh && /^(Palm|Knuckle|Phalanx|Thenar)_/.test(node.name)) hands.push(node);
    });
    assert.ok(hands.length > 40);
    const bounds = studio.measureHandMotion?.(root, animations);
    let j = 0;
    root.traverse(node => assert.deepEqual(node.quaternion.toArray(), original[j++], 'measurement changed the live pose'));
    const cameras = screens.map(aspect => view(
      studio.handCamera?.(bounds, aspect) ?? studio.CAMERA_PRESETS.hands, aspect
    ));
    const mixer = new THREE.AnimationMixer(root);
    const action = mixer.clipAction(animations[0]).setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    let max = 0;
    // Include the half-frames where rapid rotations could carry a fingertip out of view.
    for (let frame = 0; frame <= 120; frame++) {
      mixer.setTime(frame / 120 * animations[0].duration);
      root.updateMatrixWorld(true);
      for (const mesh of hands) {
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        const { min, max: hi } = mesh.geometry.boundingBox;
        for (let c = 0; c < 8; c++) {
          for (const camera of cameras) {
            point.set(c & 1 ? hi.x : min.x, c & 2 ? hi.y : min.y, c & 4 ? hi.z : min.z)
              .applyMatrix4(mesh.matrixWorld).project(camera);
            max = Math.max(max, Math.abs(point.x), Math.abs(point.y));
            assert.ok(point.z > -1 && point.z < 1, 'hand lies outside the depth range');
          }
        }
      }
    }
    assert.ok(max <= 0.97, 'projected edge at ' + max.toFixed(3) + ' (screen edge is 1)');
    assert.ok(max > 0.6, 'hands should fill the close-up');
    assert.ok(bounds && !bounds.isEmpty());
  });
}

test('an unrigged ticket keeps the preview camera', () => {
  const bounds = studio.measureHandMotion(new THREE.Group(), []);
  assert.equal(studio.handCamera(bounds, 1), studio.CAMERA_PRESETS.hands);
});
