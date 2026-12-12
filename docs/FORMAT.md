# Bundle Format Specification (`sign-language-3d`)

Use one slot directory from `parts/s001/` through `parts/s030/`. Keep the full UTF-8 bundle within 8 MiB.

1. `parts/sNNN/part.gltf` (required) — Embed glTF 2.0 buffers and PNG or JPEG textures. Include at least one animation clip, three PBR materials and two baked textures. Use 2,500–65,000 unique triangles and images up to 2048 px per side.
2. `parts/sNNN/part.json` (required) — Use exactly the five fields shown below in strict JSON up to 8 KiB. Use 2–100 characters for the title and 10–240 for the note.
   ```json
   {
     "title": "HELLO — Temple Salute Greeting",
     "note": "Dominant flat-B hand salutes cleanly outward from the right temple along a luminous golden motion arc.",
     "licence": "CC0-1.0",
     "tool": "Blender",
     "tool_version": "4.2.9"
   }
   ```
3. `parts/sNNN/build.py` (optional) — Supply a non-empty UTF-8 Blender script of at most 65,536 bytes with the executable bit off. Keep the shared rig in `tools/rig/signer_rig.py`, outside the bundle.

## Coordinate Frame & Envelope

- **Blender authoring space (Z-up):** Signer faces `-Y`, Right side is `-X`, Left side is `+X`, pedestal rests strictly on `Z = 0.0 m`.
- **Exported glTF space (Y-up):** Signer faces `+Z`, Right side is `-X`, Left side is `+X`, pedestal rests strictly on `Y = 0.0 m`.
- In the **studio envelope**, keep X and Z within ±1.2 m. The pedestal starts at Y = 0. The top of the figure must reach 0.75–2.20 m above that floor.

## Animation & Extensions

- **Timeline:** Frames `1..60` at `24 fps` (2.5 seconds), with **frame 30** set active before export so Cycles portraits capture the peak expressive apex sign pose.
- **Allowed glTF features:** `animations`, `skins`, `KHR_materials_emissive_strength` (for luminous golden/cyan motion trail ribbons), `KHR_materials_clearcoat`, `KHR_texture_transform`.
- **Disallowed glTF features:** `cameras`, `lights`, `KHR_lights_punctual`, external URIs, `KHR_materials_unlit`.
- **Trail Naming Convention:** Name luminous trail meshes with `Trail` (e.g. `Trail_Gold_Right`, `Trail_Cyan_Left`) so the 3D Sign Studio's **Motion Trails: On / Off** toggle controls them cleanly.
