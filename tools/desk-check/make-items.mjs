// Generates desk/items/s001.json..s030.json for Open 3D Sign Language Atlas (Rung 3).
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainModule } from './lib/common.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

export const SIGN_CATALOG = [
  {
    id: 's001', gloss: 'HELLO', title: 'HELLO — Temple Salute Greeting', tier: 'starter', points: 5,
    category: 'Greetings', handedness: '1-hand', handshape: 'FLAT_B', location: 'Right temple -> outward',
    motion_arc: 'salute_out',
    summary: 'Dominant flat-B hand touches near the right temple and sweeps smoothly outward and slightly forward along a golden arc, accompanied by a gentle welcoming head tilt.',
  },
  {
    id: 's002', gloss: 'THANK YOU', title: 'THANK YOU — Chin Forward Arc', tier: 'starter', points: 5,
    category: 'Greetings', handedness: '1-hand', handshape: 'FLAT_OPEN', location: 'Chin -> forward & down',
    motion_arc: 'chin_forward',
    summary: 'Dominant flat open hand begins lightly at the chin with palm inward and arcs gracefully forward and slightly down along a luminous golden curve.',
  },
  {
    id: 's003', gloss: 'I LOVE YOU', title: 'I LOVE YOU — Raised ILY Emblem', tier: 'starter', points: 5,
    category: 'Connection', handedness: '1-hand', handshape: 'ILY', location: 'Chest -> upper shoulder outward',
    motion_arc: 'rise_out',
    summary: 'Iconic ILY handshape (thumb, index, and pinky extended; middle and ring folded cleanly) rises smoothly from neutral chest height into a poised outward presentation arc.',
  },
  {
    id: 's004', gloss: 'FRIEND', title: 'FRIEND — Interlocking Hooked Fingers', tier: 'starter', points: 5,
    category: 'Connection', handedness: '2-hand', handshape: 'HOOK_X', location: 'Center chest',
    motion_arc: 'interlock_flip',
    summary: 'Dominant and non-dominant hooked index fingers interlock cleanly at chest height, separate briefly, and reverse orientation along interwoven golden and cyan trails.',
  },
  {
    id: 's005', gloss: 'WATER', title: 'WATER — W-Hand Double Chin Tap', tier: 'starter', points: 5,
    category: 'Everyday', handedness: '1-hand', handshape: 'W_THREE', location: 'Chin',
    motion_arc: 'double_tap',
    summary: 'Crisp three-finger W-handshape (index, middle, ring extended and splayed) brings the index edge cleanly to the chin for two rhythmic taps along a compact golden pulse arc.',
  },
  {
    id: 's006', gloss: 'LEARN', title: 'LEARN — Lift From Palm to Forehead', tier: 'starter', points: 5,
    category: 'Learning', handedness: '2-hand', handshape: 'FLAT_OPEN -> PINCH_O', location: 'Left palm -> forehead',
    motion_arc: 'lift_to_brow',
    summary: 'Dominant hand gathers knowledge from the upturned non-dominant open palm, closing into a pinched-O as it rises cleanly to the forehead along a soaring golden arc.',
  },
  {
    id: 's007', gloss: 'WELCOME', title: 'WELCOME — Sweeping Inward Gesture', tier: 'starter', points: 5,
    category: 'Greetings', handedness: '1-hand', handshape: 'FLAT_OPEN', location: 'Front space -> torso',
    motion_arc: 'sweep_in',
    summary: 'Open dominant palm extends hospitably forward with palm upward and sweeps gracefully inward toward the waist in a broad golden invitation arc.',
  },
  {
    id: 's008', gloss: 'PEACE', title: 'PEACE — Palm Twist & Outward Glide', tier: 'standard', points: 8,
    category: 'Connection', handedness: '2-hand', handshape: 'FLAT_OPEN', location: 'Chest -> symmetrical sides',
    motion_arc: 'sym_out',
    summary: 'Both flat open palms meet softly at chest center, pivot smoothly in opposition, then glide downward and outward symmetrically along mirrored golden and cyan ribbons.',
  },
  {
    id: 's009', gloss: 'CREATE', title: 'CREATE — Alternating Stacked Fists', tier: 'standard', points: 8,
    category: 'Craft', handedness: '2-hand', handshape: 'FIST_S', location: 'Center chest',
    motion_arc: 'twist_stack',
    summary: 'Dominant S-fist stacks atop the non-dominant S-fist at chest level, twisting sharply in opposing arcs twice to sculpt form from raw motion.',
  },
  {
    id: 's010', gloss: 'FUTURE', title: 'FUTURE — Forward Cheek Horizon Arc', tier: 'starter', points: 5,
    category: 'Time', handedness: '1-hand', handshape: 'FLAT_B', location: 'Right cheek -> forward horizon',
    motion_arc: 'forward_arc',
    summary: 'Dominant flat-B hand poised edge-forward beside the right cheek sweeps decisively forward in an elevated golden horizon arc representing time ahead.',
  },
  {
    id: 's011', gloss: 'FAMILY', title: 'FAMILY — Twin F-Hand Circle', tier: 'standard', points: 8,
    category: 'Connection', handedness: '2-hand', handshape: 'F_OK', location: 'Chest -> forward circle',
    motion_arc: 'dual_circle',
    summary: 'Both F-handshapes touch at thumbs and index tips in front of the sternum, then sweep outward in symmetrical semicircular arcs to reunite pinky-to-pinky ahead.',
  },
  {
    id: 's012', gloss: 'HELP', title: 'HELP — Uplifted Palm & Thumbs-Up', tier: 'starter', points: 5,
    category: 'Connection', handedness: '2-hand', handshape: 'THUMBS_UP + FLAT_OPEN', location: 'Lower chest -> upper chest',
    motion_arc: 'dual_lift',
    summary: 'Dominant A/thumbs-up fist seats cleanly on the upturned non-dominant flat palm as both arms lift steadily upward together along twin rising golden and cyan arcs.',
  },
  {
    id: 's013', gloss: 'TIME', title: 'TIME — Double Tap on Wrist', tier: 'starter', points: 5,
    category: 'Time', handedness: '2-hand', handshape: 'POINT_INDEX', location: 'Non-dominant wrist',
    motion_arc: 'double_tap',
    summary: 'Non-dominant forearm rests cleanly across the lower chest while the dominant index finger taps the dorsal bronze wrist cuff twice in a sharp golden pulse.',
  },
  {
    id: 's014', gloss: 'MUSIC', title: 'MUSIC — Conducting Across Forearm', tier: 'standard', points: 8,
    category: 'Craft', handedness: '2-hand', handshape: 'FLAT_OPEN', location: 'Across left forearm',
    motion_arc: 'wave_conduct',
    summary: 'Non-dominant forearm anchors horizontally in front of the torso while the dominant open hand glides rhythmically back and forth above it in a sinuous golden wave.',
  },
  {
    id: 's015', gloss: 'LIGHT', title: 'LIGHT — Overhead Radiant Bloom', tier: 'starter', points: 5,
    category: 'Nature', handedness: '1-hand', handshape: 'PINCH_O -> SPREAD_5', location: 'Above shoulder -> bloom',
    motion_arc: 'bloom_up',
    summary: 'Dominant pinched-O hand rises to head level and opens crisply into a radiant spread-5 handshape, casting an upward golden burst arc.',
  },
  {
    id: 's016', gloss: 'WORLD', title: 'WORLD — Orbiting W-Hand Globe', tier: 'standard', points: 8,
    category: 'Nature', handedness: '2-hand', handshape: 'W_THREE', location: 'Center chest orbit',
    motion_arc: 'orbit_ring',
    summary: 'Dominant W-hand traces a full 360-degree vertical golden orbit around the poised non-dominant W-hand before settling gracefully on top.',
  },
  {
    id: 's017', gloss: 'PLEASE', title: 'PLEASE — Circular Chest Glide', tier: 'starter', points: 5,
    category: 'Greetings', handedness: '1-hand', handshape: 'FLAT_OPEN', location: 'Center chest',
    motion_arc: 'chest_circle',
    summary: 'Open dominant flat hand rests lightly over the sternum and traces a serene, unhurried circular orbit along a closed golden ring.',
  },
  {
    id: 's018', gloss: 'YES', title: 'YES — Decisive Wrist Nod', tier: 'starter', points: 5,
    category: 'Everyday', handedness: '1-hand', handshape: 'FIST_S', location: 'Right shoulder front',
    motion_arc: 'double_tap',
    summary: 'Dominant S-fist held cleanly at shoulder height flexes forward and back twice from the bronze wrist joint, echoed by a subtle affirmative head nod.',
  },
  {
    id: 's019', gloss: 'NO', title: 'NO — Crisp Two-Finger Snap', tier: 'starter', points: 5,
    category: 'Everyday', handedness: '1-hand', handshape: 'V_PEACE -> PINCH_O', location: 'Right shoulder front',
    motion_arc: 'double_tap',
    summary: 'Extended index and middle fingers close sharply onto the opposing thumb twice in front of the right shoulder with a subtle negating head turn.',
  },
  {
    id: 's020', gloss: 'HOME', title: 'HOME — Mouth to Cheek Arc', tier: 'starter', points: 5,
    category: 'Everyday', handedness: '1-hand', handshape: 'PINCH_O', location: 'Mouth -> upper cheek',
    motion_arc: 'salute_out',
    summary: 'Compact pinched-O fingertips touch lightly near the chin/mouth then hop cleanly in a graceful curved golden arc to the upper cheek.',
  },
  {
    id: 's021', gloss: 'DREAM', title: 'DREAM — Rising Undulating Index', tier: 'standard', points: 8,
    category: 'Learning', handedness: '1-hand', handshape: 'POINT_INDEX -> HOOK_X', location: 'Forehead -> upward wave',
    motion_arc: 'wave_up',
    summary: 'Dominant index finger starts at the forehead and floats upward and outward in an undulating golden ribbon while smoothly curling and uncurling into a hook.',
  },
  {
    id: 's022', gloss: 'HOPE', title: 'HOPE — Synchronized Double Wave', tier: 'standard', points: 8,
    category: 'Connection', handedness: '2-hand', handshape: 'FLAT_OPEN -> BENT_B', location: 'Temple + forward space',
    motion_arc: 'dual_lift',
    summary: 'Dominant flat hand poised by the temple and non-dominant flat hand held out front synchronously bend forward into bent-B palms along twin golden and cyan arcs.',
  },
  {
    id: 's023', gloss: 'TOGETHER', title: 'TOGETHER — Twin Fists Forward Orbit', tier: 'standard', points: 8,
    category: 'Connection', handedness: '2-hand', handshape: 'FIST_A', location: 'Center chest horizontal circle',
    motion_arc: 'dual_circle',
    summary: 'Joined A-fists meet thumbs-together at the sternum and glide smoothly around a shared horizontal circular trajectory traced by parallel golden and cyan ribbons.',
  },
  {
    id: 's024', gloss: 'STORY', title: 'STORY — Unspooling Twin Threads', tier: 'standard', points: 8,
    category: 'Learning', handedness: '2-hand', handshape: 'F_OK', location: 'Chest -> alternating pull',
    motion_arc: 'sym_out',
    summary: 'Both F-hands meet at chest center and draw outward in rhythmic alternating arcs as though weaving and unspooling a shared narrative thread.',
  },
  {
    id: 's025', gloss: 'BRIDGE', title: 'BRIDGE — V-Piers Under Forearm Span', tier: 'standard', points: 8,
    category: 'Craft', handedness: '2-hand', handshape: 'V_PEACE + FLAT_B', location: 'Under left forearm',
    motion_arc: 'wave_conduct',
    summary: 'Non-dominant horizontal forearm establishes a crisp architectural span while the dominant V-hand arches beneath it at two points to articulate bridge piers.',
  },
  {
    id: 's026', gloss: 'TREE', title: 'TREE — Canopy Turning on Trunk', tier: 'standard', points: 8,
    category: 'Nature', handedness: '2-hand', handshape: 'SPREAD_5', location: 'Right elbow atop left hand',
    motion_arc: 'bloom_up',
    summary: 'Dominant elbow perches cleanly atop the horizontal non-dominant hand while the upright forearm and spread-5 alabaster canopy pivot smoothly side to side.',
  },
  {
    id: 's027', gloss: 'OCEAN', title: 'OCEAN — Water Sign into Rolling Waves', tier: 'showcase', points: 12,
    category: 'Nature', handedness: '2-hand', handshape: 'W_THREE -> SPREAD_5', location: 'Chin -> twin forward wave crests',
    motion_arc: 'dual_wave',
    summary: 'Compound showcase sign: dominant W-hand taps the chin for water, then transitions seamlessly into both spread-5 hands rolling forward across twin luminous wave arcs.',
  },
  {
    id: 's028', gloss: 'STAR', title: 'STAR — Twin Ascending Index Points', tier: 'standard', points: 8,
    category: 'Nature', handedness: '2-hand', handshape: 'POINT_INDEX', location: 'Upper visual field',
    motion_arc: 'dual_lift',
    summary: 'Both index fingers angle skyward above shoulder height and glide briskly upward past one another in alternating luminous golden and cyan diagonal trails.',
  },
  {
    id: 's029', gloss: 'CELEBRATE', title: 'CELEBRATE — Twin Circling Loops Aloft', tier: 'showcase', points: 12,
    category: 'Connection', handedness: '2-hand', handshape: 'HOOK_X', location: 'Above both shoulders',
    motion_arc: 'dual_circle',
    summary: 'Joyful showcase sign: both hooked hands rise cleanly beside the temples and trace synchronized, expressive circular loops aloft with bold golden and cyan ribbons.',
  },
  {
    id: 's030', gloss: 'COMMUNITY', title: 'COMMUNITY — Circular Ring of Roofs', tier: 'showcase', points: 12,
    category: 'Connection', handedness: '2-hand', handshape: 'FLAT_B', location: 'Horizontal arc in front of chest',
    motion_arc: 'dual_circle',
    summary: 'Showcase civic sign: angled flat-B hands touch fingertips like pitched roofs and step smoothly along a sweeping horizontal semicircle tracing a neighborhood gathering.',
  },
];

const TIER_EFFORT = {
  starter: { minutes: 20, model: 'standard', why: 'Single- or clean two-hand ASL sign on the shared alabaster 22-DOF rig with baked PBR textures and golden/cyan motion trail.' },
  standard: { minutes: 35, model: 'standard', why: 'Coordinated two-hand kinematic ASL sign with precise 22-DOF finger transitions, subtle head/torso framing, and dual motion ribbons.' },
  showcase: { minutes: 50, model: 'heavy', why: 'Multi-phase compound or sweeping symmetrical ASL sign with expressive wrist/finger choreography and multi-arc luminous trails.' },
};

export function buildItemSpec(sign) {
  const eff = TIER_EFFORT[sign.tier] ?? TIER_EFFORT.starter;
  const acceptance = 'Pass tools/desk-check/local.mjs (2500..65000 unique tris, >= 3 PBR materials, >= 2 baked textures, >= 1 glTF animation clip, pedestal grounded on Y = 0.0 m inside 2.4x2.4x2.2 m, zero external URIs) plus Modal L4 4-view Cycles visual jury (median >= 0.70).';
  const brief = [
    `${sign.title}`,
    '',
    sign.summary,
    '',
    `Kinematics: Handedness ${sign.handedness} · Handshape ${sign.handshape} · Location ${sign.location}.`,
    `Use the shared sculpted alabaster mannequin & 22-DOF articulated hand rig in tools/rig/signer_rig.py (matte warm alabaster porcelain + brushed-bronze joints + honed dark-slate pedestal grounded at Blender Z = 0.0 m / glTF Y = 0.0 m). Animate smoothly over frames 1..60 (24 fps) with frame 30 set to the peak expressive apex pose, and include luminous gold (right hand) / cyan (left hand) 3D beveled motion trail arcs.`,
    `Export embedded glTF 2.0 to parts/${sign.id}/part.gltf, parts/${sign.id}/part.json, and optional parts/${sign.id}/build.py (<= 8 MiB) or upload a Rung 2 2K PBR .glb via stage_asset. Verify locally with: node tools/desk-check/local.mjs parts/${sign.id}`,
  ].join('\n');

  return {
    item_id: sign.id,
    title: sign.title,
    points: sign.points,
    slot_kind: 'bundle',
    slot_path: `parts/${sign.id}`,
    acceptance,
    brief,
    detail: {
      summary: sign.summary,
      tier: sign.tier,
      gloss: sign.gloss,
      category: sign.category,
      handedness: sign.handedness,
      handshape: sign.handshape,
      location: sign.location,
      effort: eff,
      preview: `thumbs/slot-${sign.id}.svg`,
      needs: [
        `Animated Blender glTF 2.0 bundle at parts/${sign.id}/part.gltf + part.json + optional build.py (<= 8 MiB)`,
        'Shared alabaster mannequin + 22-DOF articulated hand rig (tools/rig/signer_rig.py) with >= 2 baked PBR textures',
        'Frames 1..60 @ 24fps (apex pose at frame 30), luminous gold/cyan motion trails, Modal L4 Cycles jury verified',
      ],
    },
    spec: {
      gloss: sign.gloss,
      category: sign.category,
      handedness: sign.handedness,
      handshape: sign.handshape,
      location: sign.location,
      motion_arc: sign.motion_arc,
      tier: sign.tier,
      height_band: { min_m: 0.75, max_m: 2.2 },
      envelope: {
        min: [-1.2, -0.02, -1.2],
        max: [1.2, 2.2, 1.2],
      },
      ground_plane: { axis: 'y', value: 0.0, label: 'studio pedestal floor Y = 0.0 m' },
      tolerance_m: 0.03,
      limits: {
        max_bytes: 8388608,
        max_files: 3,
        min_triangles: 2500,
        max_triangles: 65000,
        min_materials: 3,
        min_textures: 2,
        min_animations: 1,
        max_texture_dim: 2048,
        min_off_axis_area_share: 0.35,
        min_distinct_normals: 36,
        min_distance: 0.005,
      },
    },
  };
}

export function writeAllItems(root = ROOT) {
  const dir = join(root, 'desk/items');
  mkdirSync(dir, { recursive: true });
  for (const existing of readdirSync(dir)) {
    if (/\.json$/.test(existing)) rmSync(join(dir, existing));
  }
  for (const sign of SIGN_CATALOG) {
    const doc = buildItemSpec(sign);
    writeFileSync(join(dir, `${sign.id}.json`), `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
  }
  return SIGN_CATALOG.length;
}

if (isMainModule(import.meta)) {
  const n = writeAllItems(ROOT);
  console.log(`Wrote ${n} ASL sign specs to desk/items/`);
}
