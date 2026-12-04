#!/usr/bin/env node
// Deterministic 100-point Rung 3 animated PBR & kinematic quality rubric scorer for sign-language-3d.
// Strictly reads a glTF JSON bundle as untrusted data (no code execution).
import { readFileSync, realpathSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 16 * 1024 * 1024;

export function scoreGltf(gltfPath) {
  const st = statSync(gltfPath);
  if (!st.isFile() || st.size > MAX_BYTES) throw new Error("glTF file missing or oversized");
  const doc = JSON.parse(readFileSync(gltfPath, "utf8"));
  const meshes = Array.isArray(doc.meshes) ? doc.meshes : [];
  const materials = Array.isArray(doc.materials) ? doc.materials : [];
  const textures = Array.isArray(doc.textures) ? doc.textures : [];
  const images = Array.isArray(doc.images) ? doc.images : [];
  const accessors = Array.isArray(doc.accessors) ? doc.accessors : [];
  const animations = Array.isArray(doc.animations) ? doc.animations : [];

  let triangles = 0;
  let hasNormals = false;
  let hasUVs = false;
  for (const m of meshes) {
    for (const p of m.primitives || []) {
      const attrs = p.attributes || {};
      if (attrs.NORMAL != null) hasNormals = true;
      if (attrs.TEXCOORD_0 != null) hasUVs = true;
      if (p.indices != null && accessors[p.indices]) {
        triangles += Math.floor((accessors[p.indices].count || 0) / 3);
      } else if (attrs.POSITION != null && accessors[attrs.POSITION]) {
        triangles += Math.floor((accessors[attrs.POSITION].count || 0) / 3);
      }
    }
  }

  let texturedMats = 0;
  let normalMappedMats = 0;
  let metallicRoughnessMats = 0;
  let emissiveMats = 0;
  let clearcoatMats = 0;
  for (const mat of materials) {
    const pbr = mat.pbrMetallicRoughness || {};
    const hasBaseTex = !!pbr.baseColorTexture;
    const hasMRTex = !!pbr.metallicRoughnessTexture;
    const hasNorm = !!mat.normalTexture;
    const hasCC = !!(mat.extensions && mat.extensions.KHR_materials_clearcoat);
    const hasEmissive = !!(mat.extensions && mat.extensions.KHR_materials_emissive_strength) ||
      (Array.isArray(mat.emissiveFactor) && mat.emissiveFactor.some((v) => v > 0.05));
    if (hasBaseTex || hasMRTex) texturedMats++;
    if (hasNorm) normalMappedMats++;
    if (hasMRTex || (typeof pbr.metallicFactor === "number" && pbr.metallicFactor > 0.2)) metallicRoughnessMats++;
    if (hasCC) clearcoatMats++;
    if (hasEmissive) emissiveMats++;
  }

  const animChannels = animations.reduce((acc, a) => acc + (Array.isArray(a.channels) ? a.channels.length : 0), 0);

  // Score breakdown (100 points total):
  // 1. Sculpted anatomy & geometry craft (25 pts)
  const geoPts = Math.min(25,
    (triangles >= 8000 ? 12 : triangles >= 4000 ? 8 : triangles >= 2500 ? 5 : 1) +
    (meshes.length >= 16 ? 5 : meshes.length >= 6 ? 3 : 1) +
    (hasNormals ? 4 : 0) +
    (hasUVs ? 4 : 0)
  );

  // 2. Baked PBR textures (30 pts)
  const texPts = Math.min(30,
    (images.length >= 4 ? 12 : images.length >= 2 ? 8 : images.length >= 1 ? 4 : 0) +
    (texturedMats >= 3 ? 10 : texturedMats >= 1 ? 6 : 0) +
    (normalMappedMats >= 2 ? 8 : normalMappedMats >= 1 ? 5 : 0)
  );

  // 3. Material polish & motion trails (25 pts)
  const matPts = Math.min(25,
    (materials.length >= 4 ? 10 : materials.length >= 3 ? 6 : 2) +
    (metallicRoughnessMats >= 1 ? 6 : 0) +
    (emissiveMats >= 1 ? 6 : 0) +
    (clearcoatMats >= 1 ? 3 : 0)
  );

  // 4. Kinematic articulation & animation (20 pts)
  const animPts = Math.min(20,
    (animations.length >= 1 ? 10 : 0) +
    (animChannels >= 12 ? 10 : animChannels >= 4 ? 6 : animChannels >= 1 ? 3 : 0)
  );

  const total = geoPts + texPts + matPts + animPts;
  const tier = total >= 85 ? "Rung 3 Showcase" : total >= 65 ? "Rung 2 PBR" : total >= 40 ? "Rung 1 Procedural" : "Needs Polish";
  const advice = [];
  if (images.length < 2) advice.push("Embed baked PBR image textures (albedo, roughness, normal) for alabaster porcelain, brushed bronze, and slate pedestal.");
  if (normalMappedMats === 0) advice.push("Add normal maps so Cycles studio lighting reveals subtle porcelain micro-grain and brushed bronze tooling.");
  if (emissiveMats === 0) advice.push("Add a luminous golden or cyan motion-trail ribbon (KHR_materials_emissive_strength) tracing the signing arc.");
  if (animations.length === 0 || animChannels < 6) advice.push("Export smooth 24fps glTF node animations across frames 1..60 with frame 30 set to the peak expressive apex pose.");

  return {
    project: "sign-language-3d",
    preset: "studio_sculpt",
    score: total,
    tier,
    breakdown: { geometry: geoPts, textures: texPts, materials: matPts, kinematics: animPts },
    metrics: {
      triangles,
      meshes: meshes.length,
      materials: materials.length,
      textures: textures.length,
      images: images.length,
      texturedMaterials: texturedMats,
      normalMappedMaterials: normalMappedMats,
      emissiveMaterials: emissiveMats,
      clearcoatMaterials: clearcoatMats,
      animations: animations.length,
      animationChannels: animChannels,
      hasUVs,
      hasNormals,
      bytes: st.size,
    },
    advice,
  };
}

const isMain = process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
if (isMain) {
  const target = process.argv[2];
  if (!target) {
    console.error("Usage: node tools/gauntlet-rubric.mjs <slot-dir-or-gltf-file> [--markdown]");
    process.exit(2);
  }
  const resolved = resolve(target);
  const gltfPath = statSync(resolved).isDirectory() ? join(resolved, "part.gltf") : resolved;
  const r = scoreGltf(gltfPath);
  if (process.argv.includes("--markdown")) {
    console.log(`### Gauntlet Visual & Kinematic Rubric (${r.project})\n`);
    console.log(`**Score:** ${r.score} / 100 — **${r.tier}**  `);
    console.log(`**Lookdev preset:** \`${r.preset}\`\n`);
    console.log(`| Dimension | Score | Details |`);
    console.log(`| --- | --- | --- |`);
    console.log(`| Sculpted geometry | ${r.breakdown.geometry} / 25 | ${r.metrics.triangles.toLocaleString()} tris, ${r.metrics.meshes} meshes, UVs: ${r.metrics.hasUVs ? "yes" : "no"} |`);
    console.log(`| Baked PBR textures | ${r.breakdown.textures} / 30 | ${r.metrics.images} baked images, ${r.metrics.texturedMaterials} textured mats, ${r.metrics.normalMappedMaterials} normal-mapped |`);
    console.log(`| Materials & trails | ${r.breakdown.materials} / 25 | ${r.metrics.materials} materials, ${r.metrics.emissiveMaterials} luminous trails, ${r.metrics.clearcoatMaterials} clearcoat |`);
    console.log(`| Kinematic animation | ${r.breakdown.kinematics} / 20 | ${r.metrics.animations} clip(s), ${r.metrics.animationChannels} animated channels |`);
    if (r.advice.length) {
      console.log("\n**Pass 2 visual-critique checklist:**");
      for (const a of r.advice) console.log(`- ${a}`);
    } else {
      console.log("\nAll deterministic PBR and kinematic rubric checks are green. Visually inspect the 4-view Cycles contact sheet before submitting.");
    }
  } else {
    console.log(JSON.stringify(r, null, 2));
  }
}
