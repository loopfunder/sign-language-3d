# Bundle Format Specification (`sign-language-3d`)

Each accepted sign occupies one slot folder `parts/s001/` through `parts/s030/` containing **up to 3 UTF-8 files** (`part.gltf`, `part.json`, and optional `build.py`, `<= 8 MiB` combined):

1. `parts/sNNN/part.gltf` — Self-contained embedded glTF 2.0 JSON (all buffers and JPEG/PNG textures embedded as `data:` URIs; zero external URIs).
2. `parts/sNNN/part.json` — Clean metadata JSON:
   ```json
   {
     "title": "HELLO — Temple Salute Greeting",
     "note": "Dominant flat-B hand salutes cleanly outward from the right temple along a luminous golden motion arc.",
     "licence": "CC0-1.0",
     "tool": "Blender",
     "tool_version": "4.2.9"
   }
   ```

## Coordinate Frame & Envelope

- **Blender authoring space (Z-up):** Signer faces `-Y`, Right side is `-X`, Left side is `+X`, pedestal rests strictly on `Z = 0.0 m`.
- **Exported glTF space (Y-up):** Signer faces `+Z`, Right side is `-X`, Left side is `+X`, pedestal rests strictly on `Y = 0.0 m`.
- **Studio Envelope:** `X in [-1.2, 1.2] m`, `Z in [-1.2, 1.2] m`, height `Y in [0.75, 2.20] m`.

## Animation & Extensions

- **Timeline:** Frames `1..60` at `24 fps` (2.5 seconds), with **frame 30** set active before export so Cycles portraits capture the peak expressive apex sign pose.
- **Allowed glTF features:** `animations`, `skins`, `KHR_materials_emissive_strength` (for luminous golden/cyan motion trail ribbons), `KHR_materials_clearcoat`, `KHR_texture_transform`.
- **Disallowed glTF features:** `cameras`, `lights`, `KHR_lights_punctual`, external URIs, `KHR_materials_unlit`.
- **Trail Naming Convention:** Name luminous trail meshes with `Trail` (e.g. `Trail_Gold_Right`, `Trail_Cyan_Left`) so the 3D Sign Studio's **Motion Trails: On / Off** toggle controls them cleanly.
