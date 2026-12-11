import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.mjs';
import * as studio from '../src/viewer3d.js';

test('contrast mode separates hands from torso, leaves motion trails and poses intact and restores the original material', () => {
  const root = new T.Group();
  const porcelain = new T.MeshStandardMaterial({ color: 0xfff1dd });
  porcelain.name = 'AlabasterPorcelain';
  for (const name of ['Mannequin_Torso', 'Phalanx_L_index_Dist', 'Trail']) {
    const mesh = new T.Mesh(new T.BoxGeometry(), porcelain);
    mesh.name = name;
    root.add(mesh);
  }
  const [torso, hand, trail] = root.children;
  assert.ok(studio.applyFinish);
  studio.applyFinish(root, 'contrast');
  assert.notEqual(torso.material.color.getHex(), hand.material.color.getHex());
  assert.equal(trail.material, porcelain);
  assert.equal(hand.position.length(), 0);
  studio.applyFinish(root, 'original');
  assert.equal(torso.material, porcelain);
  assert.equal(hand.material, porcelain);
});

test('the porcelain face remains separate from the dark jacket under a torso node', () => {
  const body = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  body.name = 'Mannequin_Torso';
  const head = new T.Mesh(new T.BoxGeometry(), body.material);
  head.name = 'Mannequin_Head';
  body.add(head);
  studio.applyFinish(body, 'contrast');
  assert.notEqual(body.material.color.getHex(), head.material.color.getHex());
});
