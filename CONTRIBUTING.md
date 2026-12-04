# Contributing to Open 3D Sign Language Atlas

Every ASL sign slot (`s001` through `s030`) is a self-contained animated 3D glTF 2.0 bundle (`parts/sNNN/part.gltf` + `parts/sNNN/part.json`) verified on **Rung 3**:

1. **Deterministic Sandbox Check (`desk-check`):** runs inside a digest-pinned, network-free Node 22 container verifying bundle size (`<= 2 MiB`), zero external URIs, studio envelope (`2.4m × 2.4m × 2.2m`), grounding on `Y = 0.0 m`, PBR materials & baked textures, and glTF animations.
2. **Gauntlet Rubric (`gauntlet-rubric`):** scores geometry craft, baked PBR textures, luminous motion trails, and kinematic animation channels out of 100.
3. **Modal L4 Cycles Visual Jury:** renders 4-view Cycles contact sheets at frame 30 (apex pose) and verifies museum-grade sculpting, accurate ASL handshape, and clean lighting (median score `>= 0.70`).

## Using the Shared Alabaster Signer Rig

Import `tools/rig/signer_rig.py` in Blender to inherit the exact museum alabaster porcelain mannequin, brushed-bronze joints, dark-slate pedestal, 22-DOF articulated hands, 20 canonical `HANDSHAPES`, and luminous 3D beveled motion-trail ribbons.

Read [docs/FORMAT.md](./docs/FORMAT.md) and [docs/QUALITY.md](./docs/QUALITY.md) for the exact bundle schema and craft bar.
