# Rung 3 Quality Floor (`sign-language-3d`)

Every sign in the Open 3D Sign Language Atlas is held to a museum-sculptural standard:

1. **Zero Uncanny Valley:** Use matte warm-alabaster / bisque porcelain (`AlabasterPorcelain`) paired with subtle satin brushed-bronze joints (`BrushedBronzeJoint`) and a honed dark-slate pedestal (`SlatePedestal`) from `tools/rig/signer_rig.py`.
2. **Anatomical 22-DOF Clarity:** Articulated proximal, intermediate, and distal phalanges plus an opposable thumb must clearly communicate the canonical ASL handshape (no melted mittens or intersecting fingers).
3. **Baked PBR Textures:** At least 2 embedded PBR image textures (target all 9 procedural albedo/roughness/normal maps from `signer_rig.py`).
4. **Expressive Motion Trails:** Include smooth 3D beveled luminous ribbons (`GoldMotionTrail` for dominant right hand, `CyanMotionTrail` for non-dominant left hand) with directional chevron arrowheads showing movement trajectory.
5. **Smooth Bezier Kinematics:** Natural ease-in/ease-out across frames `1..60` with subtle non-manual neck/head nuance at apex frame 30.
6. **Deterministic & Visual Jury Gate:** Must pass `node tools/desk-check/local.mjs parts/sNNN`, score `>= 85/100` on `tools/gauntlet-rubric.mjs`, and pass the Modal L4 4-view Cycles visual jury (`median >= 0.70`).
