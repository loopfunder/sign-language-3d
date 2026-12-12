// Interactive 3D Sign Language Playback Studio (Three.js + AnimationMixer + PMREM studio lighting).
// Supports native glTF 2.0 animations, speed control, frame-by-frame timeline scrubbing,
// Motion Trails toggle, 4 camera presets, sequential Phrase Queue callbacks, and an interactive
// alabaster + luminous arc preview when inspecting open sign slots.
import { lightStage, softbox, studioFov } from './backdrop.js';
import * as THREE from '../vendor/three.mjs';
import {
  isMobileDevice,
  loadAnimatedSignModel,
  MAX_ANISOTROPY_MOBILE,
  MAX_TEXTURE_DIM_DESKTOP,
  MAX_TEXTURE_DIM_MOBILE,
} from './gltf-loader.js';

export const WEBGL_BUDGETS = Object.freeze({
  mobile: Object.freeze({
    maxPixelRatio: 1.5,
    maxAnisotropy: MAX_ANISOTROPY_MOBILE,
    shadowMapSize: 1024,
    maxTextureDim: MAX_TEXTURE_DIM_MOBILE,
  }),
  desktop: Object.freeze({
    maxPixelRatio: 2,
    maxAnisotropy: 4,
    shadowMapSize: 2048,
    maxTextureDim: MAX_TEXTURE_DIM_DESKTOP,
  }),
});

export function getWebGLBudget(mobile = isMobileDevice()) {
  return mobile ? WEBGL_BUDGETS.mobile : WEBGL_BUDGETS.desktop;
}

export function disposeAnimationMixer(mixer, root, clips = []) {
  if (!mixer) return;
  mixer.stopAllAction();
  for (const clip of clips) {
    if (!clip) continue;
    if (root && typeof mixer.uncacheAction === 'function') {
      mixer.uncacheAction(clip, root);
    }
    if (typeof mixer.uncacheClip === 'function') {
      mixer.uncacheClip(clip);
    }
  }
  if (root && typeof mixer.uncacheRoot === 'function') {
    mixer.uncacheRoot(root);
  }
}

export function disposeObject3D(root, { ignoreTextures = null } = {}) {
  const counts = { geometries: 0, materials: 0, textures: 0, skeletons: 0 };
  if (!root || typeof root.traverse !== 'function') return counts;

  const disposedGeometries = new Set();
  const disposedMaterials = new Set();
  const disposedTextures = new Set();
  const disposedSkeletons = new Set();

  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function' && !disposedGeometries.has(obj.geometry)) {
      disposedGeometries.add(obj.geometry);
      obj.geometry.dispose();
      counts.geometries += 1;
    }
    if (obj.skeleton && typeof obj.skeleton.dispose === 'function' && !disposedSkeletons.has(obj.skeleton)) {
      disposedSkeletons.add(obj.skeleton);
      obj.skeleton.dispose();
      counts.skeletons += 1;
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      if (!mat || disposedMaterials.has(mat)) continue;
      disposedMaterials.add(mat);
      for (const val of Object.values(mat)) {
        if (
          val &&
          typeof val === 'object' &&
          val.isTexture &&
          typeof val.dispose === 'function' &&
          !disposedTextures.has(val) &&
          !(ignoreTextures && ignoreTextures.has(val))
        ) {
          disposedTextures.add(val);
          val.dispose();
          if (typeof val.source?.data?.close === 'function') {
            try { val.source.data.close(); } catch { /* ignore closed ImageBitmap */ }
          }
          counts.textures += 1;
        }
      }
      if (typeof mat.dispose === 'function') {
        mat.dispose();
        counts.materials += 1;
      }
    }
  });

  return counts;
}

export function applyTextureAnisotropy(root, maxAnisotropy) {
  if (!root || typeof root.traverse !== 'function' || !Number.isFinite(maxAnisotropy) || maxAnisotropy < 1) return;
  root.traverse((obj) => {
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      if (!mat) continue;
      for (const val of Object.values(mat)) {
        if (val && typeof val === 'object' && val.isTexture) {
          val.anisotropy = Math.min(val.anisotropy || 1, maxAnisotropy);
        }
      }
    }
  });
}

export const CAMERA_PRESETS = {
  front: {
    label: 'Front Studio',
    pos: [0.0, 1.06, 2.76],
    target: [0.0, 0.82, 0.0],
  },
  three_quarter: {
    label: '3/4 Orbit',
    pos: [1.48, 1.27, 2.22],
    target: [0.0, 0.82, 0.0],
  },
  pov: {
    label: "Signer's POV",
    pos: [-1.18, 1.66, -1.34],
    target: [0.0, 1.00, 0.26],
  },
  hands: {
    label: 'Hand Close-up',
    pos: [-0.22, 1.18, 1.12],
    target: [-0.14, 1.05, 0.14],
  },
};

// Sample a detached copy once per sign. A static pose misses the fingertips
// between beats. Moving the camera every frame makes a stroke harder to follow.
export function measureHandMotion(root, clips) {
  const bounds = new THREE.Box3();
  if (!root || !clips.length) return bounds;
  const rig = root.clone(true);
  const hands = [];
  rig.traverse(node => {
    if (!node.isMesh || !/^(Palm|Knuckle|Phalanx|Thenar)_/.test(node.name)) return;
    if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
    hands.push(node);
  });
  if (!hands.length) return bounds;

  const probe = new THREE.AnimationMixer(rig);
  const box = new THREE.Box3();
  let duration = 0;
  for (const clip of clips) {
    duration = Math.max(duration, clip.duration);
    const action = probe.clipAction(clip).setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
  }
  // Current clips run for 60 frames at 24 fps. Limit the work for longer clips.
  const steps = THREE.MathUtils.clamp(Math.ceil(duration * 24), 1, 120);
  for (let i = 0; i <= steps; i++) {
    probe.setTime(duration * i / steps);
    rig.updateMatrixWorld(true);
    for (const hand of hands) {
      bounds.union(box.copy(hand.geometry.boundingBox).applyMatrix4(hand.matrixWorld));
    }
  }
  probe.stopAllAction();
  probe.uncacheRoot(rig);
  return bounds;
}

export function handCamera(bounds, aspect) {
  if (!bounds || bounds.isEmpty()) return CAMERA_PRESETS.hands;
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const slope = Math.tan(THREE.MathUtils.degToRad(studioFov(aspect) / 2));
  // Use the nearest depth for perspective. Leave space around fast fingertips.
  const distance = Math.max(size.x / aspect, size.y) * 0.55 / slope;
  return {
    pos: [center.x, center.y, bounds.max.z + Math.max(distance, 0.30)],
    target: center.toArray(),
  };
}

// Look along the signer’s +Z axis, down towards the hands. Fit the complete
// movement once so that the camera remains stationary during each stroke.
export function signerCamera(bounds, aspect, trails) {
  if (!bounds || bounds.isEmpty()) return CAMERA_PRESETS.pov;
  const space = bounds.clone();
  trails?.traverseVisible(mesh => {
    if (mesh.isMesh && mesh.name.startsWith('Trail_')) space.expandByObject(mesh);
  });
  const center = space.getCenter(new THREE.Vector3());
  const size = space.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  // Look across a raised hand and down at signs made at chest height.
  const pitch = THREE.MathUtils.clamp(Math.atan2(1.33 - bounds.max.y, center.z), 0.24, 0.88);
  const sin = Math.sin(pitch), cos = Math.cos(pitch);
  const slope = Math.tan(THREE.MathUtils.degToRad(studioFov(aspect) / 2)) * 0.9;
  let distance = 0.3;
  for (const y of [-size.y, size.y]) {
    for (const z of [-size.z, size.z]) {
      const height = Math.abs(y * cos + z * sin);
      const depth = z * cos - y * sin;
      distance = Math.max(distance, Math.max(size.x / aspect, height) / slope - depth);
    }
  }
  return {
    pos: [center.x, center.y + distance * sin, center.z - distance * cos],
    target: center.toArray(),
  };
}

// The bust blocks the signed space from behind. Change only the render layer,
// keeping the arm hierarchy, authored animation and trail visibility intact.
export function setSignerView(root, enabled) {
  root?.traverse(mesh => {
    if (!mesh.isMesh || !/^(Mannequin_|Neck_Collar|Torso|Pedestal_|Shoulder_|UpperArm_)/.test(mesh.name)) return;
    if (enabled) mesh.layers.disable(0);
    else mesh.layers.enable(0);
  });
}

function buildStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x101622);

  // Overhead warm softbox panel
  const topPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6),
    new THREE.MeshBasicMaterial({ color: 0xfff5e4, side: THREE.DoubleSide }),
  );
  topPanel.position.set(0, 4.5, 0.5);
  topPanel.rotation.x = Math.PI / 2;
  envScene.add(topPanel);

  // Key softbox left-front
  const keyPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 3),
    new THREE.MeshBasicMaterial({ color: 0xffe8cc, side: THREE.DoubleSide }),
  );
  keyPanel.position.set(-4.2, 2.2, 3.0);
  keyPanel.lookAt(0, 1, 0);
  envScene.add(keyPanel);

  // Cool fill softbox right
  const fillPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 3.5),
    new THREE.MeshBasicMaterial({ color: 0x99bddb, side: THREE.DoubleSide }),
  );
  fillPanel.position.set(4.5, 1.8, 2.2);
  fillPanel.lookAt(0, 1, 0);
  envScene.add(fillPanel);

  // Warm rim panel behind
  const rimPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 2.6),
    new THREE.MeshBasicMaterial({ color: 0xf4c77c, side: THREE.DoubleSide }),
  );
  rimPanel.position.set(1.2, 2.8, -4.4);
  rimPanel.lookAt(0, 1, 0);
  envScene.add(rimPanel);

  const rt = pmrem.fromScene(envScene, 0.04);
  disposeObject3D(envScene);
  pmrem.dispose();
  return rt.texture;
}

function makeTrailCurve(arcKind, side) {
  const s = side === 'left' ? 1 : -1;
  switch (arcKind) {
    case 'salute_out':
      return new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.11, 1.24, 0.14),
        new THREE.Vector3(-0.22, 1.28, 0.24),
        new THREE.Vector3(-0.36, 1.30, 0.32),
        new THREE.Vector3(-0.48, 1.26, 0.36),
      ]);
    case 'chin_forward':
      return new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.02, 1.16, 0.14),
        new THREE.Vector3(-0.05, 1.12, 0.28),
        new THREE.Vector3(-0.08, 1.03, 0.42),
        new THREE.Vector3(-0.10, 0.94, 0.50),
      ]);
    case 'rise_out':
      return new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.12, 0.86, 0.20),
        new THREE.Vector3(-0.22, 1.02, 0.26),
        new THREE.Vector3(-0.30, 1.20, 0.30),
        new THREE.Vector3(-0.36, 1.32, 0.34),
      ]);
    case 'lift_to_brow':
      return side === 'left'
        ? new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.24, 0.82, 0.26),
            new THREE.Vector3(0.14, 0.84, 0.30),
            new THREE.Vector3(0.06, 0.84, 0.30),
          ])
        : new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.04, 0.86, 0.30),
            new THREE.Vector3(-0.08, 1.04, 0.26),
            new THREE.Vector3(-0.06, 1.22, 0.20),
            new THREE.Vector3(-0.02, 1.30, 0.15),
          ]);
    case 'sym_out':
    case 'dual_circle':
      return new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.04, 0.96, 0.26),
        new THREE.Vector3(s * 0.22, 0.98, 0.32),
        new THREE.Vector3(s * 0.30, 0.92, 0.40),
        new THREE.Vector3(s * 0.14, 0.88, 0.46),
      ]);
    case 'dual_lift':
      return new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.14, 0.78, 0.28),
        new THREE.Vector3(s * 0.16, 0.98, 0.30),
        new THREE.Vector3(s * 0.18, 1.20, 0.28),
      ]);
    case 'orbit_ring':
    case 'chest_circle':
      return new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.14, 0.96, 0.28),
        new THREE.Vector3(0.0, 1.08, 0.30),
        new THREE.Vector3(0.14, 0.96, 0.28),
        new THREE.Vector3(0.0, 0.84, 0.28),
        new THREE.Vector3(-0.12, 0.94, 0.28),
      ]);
    case 'wave_conduct':
    case 'dual_wave':
      return new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.32, 0.96, 0.28),
        new THREE.Vector3(s * 0.16, 1.08, 0.34),
        new THREE.Vector3(0.0, 0.94, 0.38),
        new THREE.Vector3(-s * 0.18, 1.06, 0.36),
      ]);
    default:
      return new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.12, 1.06, 0.18),
        new THREE.Vector3(s * 0.24, 1.14, 0.28),
        new THREE.Vector3(s * 0.36, 1.18, 0.34),
      ]);
  }
}

function buildOpenSlotSculptPreview(item) {
  const root = new THREE.Group();
  root.name = `Preview_${item.id}`;

  const alabasterMat = new THREE.MeshStandardMaterial({
    color: 0xeae3d8,
    roughness: 0.36,
    metalness: 0.02,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0xb08652,
    roughness: 0.28,
    metalness: 0.86,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x1b212c,
    roughness: 0.48,
    metalness: 0.08,
  });

  // Pedestal grounded cleanly at Y = 0
  const baseLower = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.07, 36), slateMat);
  baseLower.position.y = 0.035;
  baseLower.castShadow = true;
  baseLower.receiveShadow = true;
  root.add(baseLower);

  const baseUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, 0.14, 36), slateMat);
  baseUpper.position.y = 0.14;
  baseUpper.castShadow = true;
  baseUpper.receiveShadow = true;
  root.add(baseUpper);

  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.007, 12, 40), bronzeMat);
  ring1.rotation.x = Math.PI / 2;
  ring1.position.y = 0.205;
  root.add(ring1);

  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.072, 0.19, 28), bronzeMat);
  col.position.y = 0.30;
  col.castShadow = true;
  root.add(col);

  // Sculpted torso bust-to-waist
  const torsoPts = [
    new THREE.Vector2(0.00, 0.39),
    new THREE.Vector2(0.12, 0.40),
    new THREE.Vector2(0.13, 0.50),
    new THREE.Vector2(0.17, 0.68),
    new THREE.Vector2(0.21, 0.90),
    new THREE.Vector2(0.19, 0.99),
    new THREE.Vector2(0.07, 1.05),
    new THREE.Vector2(0.05, 1.07),
  ];
  alabasterMat.name = 'AlabasterPorcelain';
  bronzeMat.name = 'BrushedBronzeJoint';
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 32), alabasterMat);
  torso.name = 'Torso';
  torso.scale.set(1.0, 1.0, 0.64);
  torso.castShadow = true;
  torso.receiveShadow = true;
  root.add(torso);

  const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(0.060, 0.006, 10, 28), bronzeMat);
  neckCollar.rotation.x = Math.PI / 2;
  neckCollar.position.y = 1.06;
  root.add(neckCollar);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.11, 24), alabasterMat);
  neck.position.y = 1.11;
  neck.castShadow = true;
  root.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.088, 28, 20), alabasterMat);
  head.scale.set(0.88, 1.24, 1.02);
  head.position.set(0, 1.26, 0.006);
  head.castShadow = true;
  root.add(head);

  // Shoulder caps & resting sculpted arms
  for (const s of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.055, 18, 14), bronzeMat);
    sh.position.set(s * 0.22, 0.95, 0);
    sh.castShadow = true;
    root.add(sh);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.20, 8, 16), alabasterMat);
    upper.position.set(s * 0.23, 0.80, 0.02);
    upper.rotation.x = -0.14;
    upper.castShadow = true;
    root.add(upper);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 10), bronzeMat);
    elbow.position.set(s * 0.23, 0.67, 0.05);
    root.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.18, 8, 16), alabasterMat);
    forearm.position.set(s * 0.20, 0.61, 0.14);
    forearm.rotation.x = -0.82;
    forearm.rotation.z = s * 0.18;
    forearm.castShadow = true;
    root.add(forearm);
  }

  // Luminous Gold (Right) & optional Cyan (Left) kinematic study trails
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf5be4f,
    emissive: 0xf5b43c,
    emissiveIntensity: 2.2,
    roughness: 0.24,
    metalness: 0.35,
  });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: 0x45cde8,
    emissive: 0x35bfe0,
    emissiveIntensity: 2.0,
    roughness: 0.24,
    metalness: 0.30,
  });

  const animatedMarkers = [];
  const addTrail = (name, curve, mat) => {
    const group = new THREE.Group();
    group.name = name;
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.009, 10, false), mat);
    tube.name = `${name}_Ribbon`;
    group.add(tube);

    const endPt = curve.getPoint(1);
    const tangent = curve.getTangent(1).normalize();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.056, 12), mat);
    cone.name = `${name}_Chevron`;
    cone.position.copy(endPt);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    group.add(cone);

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), mat);
    orb.name = `${name}_PulseOrb`;
    group.add(orb);
    animatedMarkers.push({ curve, orb });

    root.add(group);
  };

  addTrail('Trail_Gold_Right', makeTrailCurve(item.motion_arc, 'right'), goldMat);
  if (item.handedness === '2-hand') {
    addTrail('Trail_Cyan_Left', makeTrailCurve(item.motion_arc, 'left'), cyanMat);
  }

  return { root, animatedMarkers, duration: 2.5 };
}

// Keep the rig and its authored animation clips untouched. One clone per surface/role.
const finishes = {
  contrast: [0x173346, 0xffe5b9, 0xd99a5c],
  merlot: [0x521d39, 0xffefdc, 0xc98962],
  jade: [0x0c5955, 0xbaf2df, 0xc58b49],
  cobalt: [0x213269, 0xeff7ff, 0x98beda],
};
const overrides = new WeakMap();

export function applyFinish(root, name) {
  if (!root) return;
  overrides.get(root)?.();
  overrides.delete(root);
  const colors = finishes[name];
  if (!Array.isArray(colors)) return;
  const originals = new Map();
  const coatings = new Map();
  root.traverse(mesh => {
    const original = mesh.material;
    if (!mesh.isMesh || !original?.isMeshStandardMaterial) return;
    const part = [mesh.name, mesh.parent?.name, mesh.parent?.parent?.name, original.name].join(' ');
    if (/trail|pedestal|marker|slate/i.test(part)) return;
    const role = /bronze|joint|knuckle|collar/i.test(original.name) ? 2
      : /head|nose|ear_|palm|thenar|phalanx/i.test(mesh.name) ? 1
      : /torso|upperarm|upper_arm|forearm/i.test(part) ? 0
      : /alabaster|mannequin|phalanx|palm/i.test(part) ? 1 : -1;
    if (role < 0) return;
    const key = original.uuid + role;
    if (!coatings.has(key)) {
      const mat = original.clone();
      mat.color.setHex(colors[role]);
      mat.map = null;
      mat.roughness = role === 0 ? .68 : .39;
      // Keep fine texture on the jacket but take the leather grain off the face and hands.
      if (role===1) { mat.normalMap=null; mat.roughnessMap=null; mat.metalnessMap=null; }
      mat.metalness = role === 2 ? .64 : .06;
      coatings.set(key, mat);
    }
    originals.set(mesh, original);
    mesh.material = coatings.get(key);
  });
  overrides.set(root, () => {
    for (const [mesh, mat] of originals) mesh.material = mat;
    for (const mat of coatings.values()) mat.dispose();
  });
}

export function createSignStudio(container, { onTimeUpdate, onClipEnd, onStatus } = {}) {
  const mobile = isMobileDevice();
  const budget = getWebGLBudget(mobile);

  const scene = new THREE.Scene();
  scene.background = softbox(new THREE.Color(0x488897));
  scene.fog = new THREE.Fog(0x0b0f17, 6.5, 14.0);

  const width = container.clientWidth || 640;
  const height = Math.max(container.clientHeight || 480, 320);
  const camera = new THREE.PerspectiveCamera(studioFov(width / height), width / height, 0.05, 40);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const maxAnisotropy = Math.min(
    budget.maxAnisotropy,
    renderer.capabilities?.getMaxAnisotropy?.() || budget.maxAnisotropy,
  );
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, budget.maxPixelRatio));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);

  scene.environment = buildStudioEnvironment(renderer);
  const protectedTextures = scene.environment ? new Set([scene.environment]) : null;

  // 3-point softbox lighting
  const hemi = new THREE.HemisphereLight(0xeef3ff, 0x1c2230, 0.65);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff4e2, 2.2);
  keyLight.position.set(-2.2, 3.2, 2.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(budget.shadowMapSize, budget.shadowMapSize);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 10;
  keyLight.shadow.camera.left = -1.6;
  keyLight.shadow.camera.right = 1.6;
  keyLight.shadow.camera.top = 2.2;
  keyLight.shadow.camera.bottom = -0.4;
  keyLight.shadow.bias = -0.0004;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xaad0f5, 0.9);
  fillLight.position.set(2.6, 1.8, 1.8);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xf6c978, 1.35);
  rimLight.position.set(0.8, 2.5, -2.6);
  scene.add(rimLight);

  // Sleek dark-slate studio turntable stage
  const stageGroup = new THREE.Group();
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x101c2a, roughness: 0.76, metalness: 0.03 });
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.2, 0.04, 64), floorMat);
  floor.position.y = -0.022;
  floor.material.envMapIntensity = .28;
  floor.receiveShadow = true;
  stageGroup.add(floor);

  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.635, 64),
    new THREE.MeshBasicMaterial({ color: 0x3b4961, side: THREE.DoubleSide }),
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.001;
  stageGroup.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.37, 64),
    new THREE.MeshBasicMaterial({ color: 0x8f6b3e, side: THREE.DoubleSide }),
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.0015;
  stageGroup.add(innerRing);
  const dial=lightStage(.57,new THREE.Color(0xf8ce84));
  dial.position.y=.003;
  stageGroup.add(dial);
  scene.add(stageGroup);

  // Orbit state with smooth camera preset interpolation
  const camTarget = new THREE.Vector3(0, 0.88, 0);
  const camGoalPos = new THREE.Vector3(...CAMERA_PRESETS.front.pos);
  const camGoalTarget = new THREE.Vector3(...CAMERA_PRESETS.front.target);
  camera.position.copy(camGoalPos);
  camera.lookAt(camTarget);

  let isDragging = false;
  let lastX = 0;
  let lastY = 0;
  let sphericalYaw = 0;
  let sphericalPitch = 0.08;
  let sphericalDist = 2.4;
  let userOrbiting = false;
  let presetKey = 'front';
  let handBounds = null;

  function syncSphericalFromCamera() {
    const offset = camera.position.clone().sub(camTarget);
    sphericalDist = Math.max(0.75, Math.min(5.5, offset.length()));
    sphericalYaw = Math.atan2(offset.x, offset.z);
    sphericalPitch = Math.asin(THREE.MathUtils.clamp(offset.y / sphericalDist, -0.75, 0.85));
  }
  syncSphericalFromCamera();

  const dom = renderer.domElement;
  dom.style.touchAction = 'none';
  dom.addEventListener('pointerdown', (e) => {
    isDragging = true;
    userOrbiting = true;
    lastX = e.clientX;
    lastY = e.clientY;
    syncSphericalFromCamera();
    dom.setPointerCapture?.(e.pointerId);
  });
  dom.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    sphericalYaw -= dx * 0.007;
    sphericalPitch = THREE.MathUtils.clamp(sphericalPitch + dy * 0.006, -0.35, 1.05);
    camera.position.set(
      camTarget.x + sphericalDist * Math.cos(sphericalPitch) * Math.sin(sphericalYaw),
      camTarget.y + sphericalDist * Math.sin(sphericalPitch),
      camTarget.z + sphericalDist * Math.cos(sphericalPitch) * Math.cos(sphericalYaw),
    );
    camGoalPos.copy(camera.position);
    camGoalTarget.copy(camTarget);
  });
  const endDrag = () => { isDragging = false; };
  dom.addEventListener('pointerup', endDrag);
  dom.addEventListener('pointercancel', endDrag);
  dom.addEventListener('wheel', (e) => {
    e.preventDefault();
    userOrbiting = true;
    syncSphericalFromCamera();
    sphericalDist = THREE.MathUtils.clamp(sphericalDist * (1 + e.deltaY * 0.001), 0.78, 4.8);
    camera.position.set(
      camTarget.x + sphericalDist * Math.cos(sphericalPitch) * Math.sin(sphericalYaw),
      camTarget.y + sphericalDist * Math.sin(sphericalPitch),
      camTarget.z + sphericalDist * Math.cos(sphericalPitch) * Math.cos(sphericalYaw),
    );
    camGoalPos.copy(camera.position);
  }, { passive: false });

  // Active sign state (never retain disposed signs so 30-sign phrase queues stay within iOS WebGL memory)
  let activeGroup = null;
  let finish = 'contrast';
  let activeClips = [];
  let mixer = null;
  let actions = [];
  let previewMarkers = [];
  let clipDuration = 2.5;
  let currentTime = 0;
  let isPlaying = true;
  let playbackSpeed = 1.0;
  let showTrails = true;
  let loadSerial = 0;
  let isPhraseMode = false;

  function applyTrailVisibility(root) {
    if (!root) return;
    root.traverse((obj) => {
      const name = (obj.name || '').toLowerCase();
      const matName = obj.material && !Array.isArray(obj.material) ? (obj.material.name || '').toLowerCase() : '';
      if (name.includes('trail') || matName.includes('trail')) {
        obj.visible = showTrails;
      }
    });
  }

  function clearActiveModel() {
    handBounds = null;
    if (mixer) {
      disposeAnimationMixer(mixer, activeGroup, activeClips);
      mixer = null;
    }
    actions = [];
    activeClips = [];
    previewMarkers = [];
    if (activeGroup) {
      applyFinish(activeGroup, 'original');
      scene.remove(activeGroup);
      disposeObject3D(activeGroup, { ignoreTextures: protectedTextures });
      activeGroup = null;
    }
  }

  function setTimeNormalized(norm) {
    const clamped = THREE.MathUtils.clamp(norm, 0, 1);
    currentTime = clamped * clipDuration;
    if (mixer && actions.length) {
      for (const act of actions) {
        act.time = Math.min(currentTime, act.getClip().duration);
      }
      mixer.update(0);
    }
    for (const m of previewMarkers) {
      m.orb.position.copy(m.curve.getPoint(clamped));
    }
    onTimeUpdate?.(clamped, currentTime, clipDuration);
  }

  async function loadSign(item, { phraseMode = false } = {}) {
    const token = ++loadSerial;
    isPhraseMode = phraseMode;
    clearActiveModel();

    if (item.built && item.part?.gltfUrl) {
      onStatus?.(`Loading animated 3D sign ${item.gloss}…`);
      try {
        const entry = await loadAnimatedSignModel(item.part.gltfUrl, {
          mobile,
          maxAnisotropy,
          maxTextureDim: budget.maxTextureDim,
        });
        if (token !== loadSerial) {
          disposeObject3D(entry.root, { ignoreTextures: protectedTextures });
          return;
        }
        const root = entry.root;
        applyTextureAnisotropy(root, maxAnisotropy);
        activeGroup = root;
        applyFinish(root, finish);
        activeClips = Array.isArray(entry.animations) ? entry.animations : [];
        scene.add(root);
        applyTrailVisibility(root);

        if (activeClips.length > 0) {
          mixer = new THREE.AnimationMixer(root);
          clipDuration = Math.max(...activeClips.map((c) => c.duration || 2.5), 0.5);
          actions = activeClips.map((clip) => {
            const act = mixer.clipAction(clip);
            act.setLoop(phraseMode ? THREE.LoopOnce : THREE.LoopRepeat, phraseMode ? 1 : Infinity);
            act.clampWhenFinished = phraseMode;
            act.reset();
            act.play();
            return act;
          });
        } else {
          clipDuration = 2.5;
        }
        currentTime = 0;
        setTimeNormalized(0);
        updateStudyCamera();
        onStatus?.(`${item.id.toUpperCase()} · ${item.gloss} (${activeClips.length} animation clip${activeClips.length === 1 ? '' : 's'})`);
        return;
      } catch (err) {
        if (token !== loadSerial) return;
        onStatus?.(`Skipped malformed sign ${item.gloss} (${err.message})`);
        if (phraseMode) {
          queueMicrotask(() => {
            if (token === loadSerial && isPhraseMode) {
              isPhraseMode = false;
              onClipEnd?.();
            }
          });
          return;
        }
      }
    }

    // Open slot interactive alabaster + motion trail preview
    const preview = buildOpenSlotSculptPreview(item);
    activeGroup = preview.root;
    applyFinish(activeGroup, finish);
    previewMarkers = preview.animatedMarkers;
    clipDuration = preview.duration;
    currentTime = 0;
    scene.add(activeGroup);
    applyTrailVisibility(activeGroup);
    setTimeNormalized(phraseMode ? 0 : 0.5);
    updateStudyCamera();
    onStatus?.(`${item.id.toUpperCase()} · ${item.gloss} (open ticket kinematic preview)`);
  }

  function updateStudyCamera(leavingSigner = false) {
    const signer = presetKey === 'pov' && activeClips.length > 0;
    setSignerView(activeGroup, signer);
    stageGroup.visible = !signer;
    if (userOrbiting) return;
    let preset = CAMERA_PRESETS[presetKey];
    if (signer || presetKey === 'hands') {
      if (!handBounds && activeGroup) handBounds = measureHandMotion(activeGroup, activeClips);
      preset = signer
        ? signerCamera(handBounds, camera.aspect, activeGroup)
        : handCamera(handBounds, camera.aspect);
    }
    camGoalPos.set(...preset.pos);
    camGoalTarget.set(...preset.target);
    // A switch between opposite sides would otherwise travel through the model.
    if (presetKey === 'pov' || leavingSigner) {
      camera.position.copy(camGoalPos);
      camTarget.copy(camGoalTarget);
    }
  }

  function setCameraPreset(key) {
    const fromSigner = presetKey === 'pov';
    presetKey = Object.hasOwn(CAMERA_PRESETS, key) ? key : 'front';
    userOrbiting = false;
    updateStudyCamera(fromSigner);
  }

  let lastFrame = performance.now();
  let rafId = 0;

  function animate() {
    rafId = requestAnimationFrame(animate);
    const now = performance.now();
    const dt = Math.min((now-lastFrame)*.001, .08);
    lastFrame = now;

    // Smooth camera preset easing
    if (!userOrbiting) {
      camera.position.lerp(camGoalPos, 0.10);
      camTarget.lerp(camGoalTarget, 0.10);
    }
    camera.lookAt(camTarget);

    if (isPlaying && activeGroup) {
      const step = dt * playbackSpeed;
      currentTime += step;
      if (currentTime >= clipDuration) {
        if (isPhraseMode) {
          currentTime = clipDuration;
          if (mixer) {
            for (const act of actions) act.time = act.getClip().duration;
            mixer.update(0);
          }
          for (const m of previewMarkers) m.orb.position.copy(m.curve.getPoint(1));
          onTimeUpdate?.(1, clipDuration, clipDuration);
          isPhraseMode = false;
          onClipEnd?.();
        } else {
          currentTime = currentTime % clipDuration;
        }
      }

      const norm = clipDuration > 0 ? currentTime / clipDuration : 0;
      if (mixer && actions.length) {
        for (const act of actions) {
          const d = act.getClip().duration || clipDuration;
          act.time = Math.min(currentTime, d);
        }
        mixer.update(0);
      }
      for (const m of previewMarkers) {
        m.orb.position.copy(m.curve.getPoint(norm));
      }
      onTimeUpdate?.(norm, currentTime, clipDuration);
    }

    renderer.render(scene, camera);
  }
  animate();

  const onResize = () => {
    const w = container.clientWidth || 640;
    const h = Math.max(container.clientHeight || 480, 320);
    camera.aspect = w / h;
    camera.fov = studioFov(camera.aspect);
    camera.updateProjectionMatrix();
    updateStudyCamera();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, budget.maxPixelRatio));
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  return {
    loadSign,
    setBackdrop(style) {
      const tint=new THREE.Color(style==='teal'?0x20c1a7:0x6296d5);
      scene.background.dispose();
      scene.background=softbox(tint,style==='quiet');
      dial.visible=style!=='quiet';
      outerRing.visible=innerRing.visible=dial.visible;
      rimLight.color.setHex(style==='teal'?0x89ffe2:0xf6c978);
    },
    setFinish(name) {
      finish = name;
      applyFinish(activeGroup, finish);
    },
    setPlaying(next) {
      isPlaying = Boolean(next);
    },
    isPlaying: () => isPlaying,
    setSpeed(mult) {
      playbackSpeed = Number(mult) || 1.0;
    },
    scrubTo(norm) {
      setTimeNormalized(norm);
    },
    setTrailsVisible(visible) {
      showTrails = Boolean(visible);
      applyTrailVisibility(activeGroup);
      if (presetKey === 'pov') updateStudyCamera();
    },
    setCameraPreset,
    dispose() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      clearActiveModel();
      scene.background.dispose();
      scene.remove(stageGroup);
      disposeObject3D(stageGroup, { ignoreTextures: protectedTextures });
      if (scene.environment && typeof scene.environment.dispose === 'function') {
        scene.environment.dispose();
        scene.environment = null;
      }
      renderer.dispose();
    },
  };
}
