# Open 3D Sign Language Atlas (`sign-language-3d`)

An open CC0 animated 3D ASL Sign Language Atlas built in Blender on a shared **sculpted alabaster mannequin with 22-DOF articulated hands**, brushed-bronze joints, honed dark-slate pedestal, and luminous golden/cyan 3D motion trails.

- **Live 3D Sign Studio & Phrase Player:** https://loopfunder.github.io/sign-language-3d/
- **Contribute on Loopfunder:** https://loopfunder.com/help-build/sign-language-3d

> **MACHINE-CHECKED · PENDING FLUENT DEAF SIGNER REVIEW**
>
> The signs in this atlas have not yet been reviewed by a fluent Deaf signer. Do not rely on them to learn ASL until they have been.

[**Inspecting a sign in motion**](docs/CRAFT.md) pairs the still previews with a guide to checking the moving rig.

## Why Sculpted Alabaster + 22-DOF Articulation?

Photorealistic skin shaders frequently fall into the uncanny valley and obscure subtle finger articulation. Instead, every sign in this atlas uses the shared **matte warm-alabaster porcelain mannequin** (`tools/rig/signer_rig.py`) with **brushed-bronze joint rings** at shoulders, elbows, wrists, and knuckles so handshape, palm orientation, and finger curl read clearly from every camera angle.

## Quickstart for Contributors

1. Claim an open sign slot (`s001`–`s030`) on [Loopfunder](https://loopfunder.com/help-build/sign-language-3d).
2. Import `tools/rig/signer_rig.py` in Blender 4.2+ (or 5.x) headless:
   ```python
   import sys, os
   sys.path.insert(0, os.path.abspath("tools/rig"))
   from signer_rig import build_sign_scene, HANDSHAPES
   ```
3. Author smooth keyframes across frames `1..60` (24 fps) with **frame 30** set to the peak expressive apex pose, plus `right_trail_pts` (luminous gold) and `left_trail_pts` (luminous cyan, for 2-hand signs).
4. Export to `parts/sNNN/part.gltf` and write `parts/sNNN/part.json`.
5. Verify locally:
   ```bash
   node tools/desk-check/local.mjs parts/s001
   node tools/gauntlet-rubric.mjs parts/s001 --markdown
   ```

## Local Development

```bash
npm test       # run unit, workflow, sandbox, and smoke tests
npm run items  # regenerate desk/items/s001.json..s030.json
npm run thumbs # regenerate dark-slate kinematic blueprint SVGs
npm run serve  # preview the 3D Sign Studio locally on http://localhost:8080
```

## Licensing

- Code: `Apache-2.0` (`LICENSE`)
- Animated 3D sign assets: `CC0-1.0` or `CC-BY-4.0` (`LICENSE-ASSETS`)

## Use these animated signs

Each built piece is CC0-1.0 or CC-BY-4.0, given per piece; pieces under a licence other than CC0-1.0 require credit. To build with them:

- Instructions for an agent or developer: https://loopfunder.github.io/sign-language-3d/use.txt
- The catalogue of built pieces (titles, makers, sizes, and `.gltf`, `.glb`, and `.usdz` URLs with SHA-256 hashes): https://loopfunder.github.io/sign-language-3d/catalog.json

Rebuild the catalogue and the release zip locally:

```sh
node tools/remix/build-formats.mjs --out dist/formats --usdz --verify
node tools/remix/build-catalog.mjs --site dist/formats --out dist/formats/catalog.json --served gltf,glb,usdz
node tools/remix/build-release.mjs --usdz --verify
```
