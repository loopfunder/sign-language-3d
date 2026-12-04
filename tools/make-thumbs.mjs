// Deterministic dark-slate kinematic study blueprint SVG generator for Open 3D Sign Language Atlas.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainModule } from './desk-check/lib/common.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const TIER_BADGES = {
  starter: { bg: '#215c54', text: '#d8f5ee' },
  standard: { bg: '#8a5b24', text: '#fef1dc' },
  showcase: { bg: '#6e3460', text: '#fce8f5' },
};

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function motionArcSvg(arcKind, twoHand) {
  const gold = '#f5be4f';
  const cyan = '#45cde8';
  switch (arcKind) {
    case 'salute_out':
      return `
        <path d="M108,64 Q82,50 54,60" fill="none" stroke="${gold}" stroke-width="2.4" stroke-linecap="round"/>
        <polygon points="50,61 59,55 58,64" fill="${gold}"/>
        <circle cx="108" cy="64" r="2.6" fill="${gold}"/>`;
    case 'chin_forward':
      return `
        <path d="M116,80 Q90,94 64,110" fill="none" stroke="${gold}" stroke-width="2.4" stroke-linecap="round"/>
        <polygon points="60,113 65,104 70,111" fill="${gold}"/>
        <circle cx="116" cy="80" r="2.6" fill="${gold}"/>`;
    case 'rise_out':
      return `
        <path d="M96,114 Q74,88 64,58" fill="none" stroke="${gold}" stroke-width="2.4" stroke-linecap="round"/>
        <polygon points="63,54 70,62 61,64" fill="${gold}"/>
        <circle cx="96" cy="114" r="2.6" fill="${gold}"/>`;
    case 'interlock_flip':
      return `
        <path d="M84,104 C98,88 122,88 136,104" fill="none" stroke="${gold}" stroke-width="2.2" stroke-linecap="round"/>
        <polygon points="140,107 131,105 137,99" fill="${gold}"/>
        <path d="M156,108 C142,122 118,122 104,108" fill="none" stroke="${cyan}" stroke-width="2.2" stroke-linecap="round"/>
        <polygon points="100,105 109,107 103,113" fill="${cyan}"/>`;
    case 'double_tap':
      return `
        <path d="M88,82 Q98,74 110,80" fill="none" stroke="${gold}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M84,92 Q96,84 110,88" fill="none" stroke="${gold}" stroke-width="1.8" stroke-dasharray="3 2" stroke-linecap="round"/>
        <circle cx="112" cy="82" r="3.2" fill="none" stroke="${gold}" stroke-width="1.3"/>
        <circle cx="112" cy="82" r="1.5" fill="${gold}"/>`;
    case 'lift_to_brow':
      return `
        <path d="M138,118 Q106,110 112,64" fill="none" stroke="${gold}" stroke-width="2.4" stroke-linecap="round"/>
        <polygon points="113,59 117,68 108,67" fill="${gold}"/>
        <path d="M148,120 Q138,122 128,118" fill="none" stroke="${cyan}" stroke-width="2" stroke-linecap="round"/>`;
    case 'sweep_in':
      return `
        <path d="M56,96 Q82,116 112,114" fill="none" stroke="${gold}" stroke-width="2.4" stroke-linecap="round"/>
        <polygon points="117,113 108,118 109,109" fill="${gold}"/>`;
    case 'sym_out':
      return `
        <path d="M114,96 Q86,102 58,118" fill="none" stroke="${gold}" stroke-width="2.2" stroke-linecap="round"/>
        <polygon points="54,120 60,112 64,119" fill="${gold}"/>
        <path d="M126,96 Q154,102 182,118" fill="none" stroke="${cyan}" stroke-width="2.2" stroke-linecap="round"/>
        <polygon points="186,120 176,119 180,112" fill="${cyan}"/>`;
    case 'twist_stack':
      return `
        <path d="M100,96 A20,10 0 1 1 138,100" fill="none" stroke="${gold}" stroke-width="2.2" stroke-linecap="round"/>
        <polygon points="140,104 133,99 141,96" fill="${gold}"/>
        <path d="M140,112 A20,10 0 1 1 102,108" fill="none" stroke="${cyan}" stroke-width="2.2" stroke-linecap="round"/>
        <polygon points="100,104 107,109 99,112" fill="${cyan}"/>`;
    case 'forward_arc':
      return `
        <path d="M106,72 Q76,66 50,86" fill="none" stroke="${gold}" stroke-width="2.4" stroke-linecap="round"/>
        <polygon points="46,89 51,80 56,87" fill="${gold}"/>`;
    case 'dual_circle':
      return `
        <path d="M116,96 C84,96 74,118 112,122" fill="none" stroke="${gold}" stroke-width="2.2" stroke-linecap="round"/>
        <polygon points="116,122 108,126 109,118" fill="${gold}"/>
        <path d="M124,96 C156,96 166,118 128,122" fill="none" stroke="${cyan}" stroke-width="2.2" stroke-linecap="round"/>
        <polygon points="124,122 131,118 132,126" fill="${cyan}"/>`;
    case 'dual_lift':
      return `
        <path d="M96,124 Q88,96 96,68" fill="none" stroke="${gold}" stroke-width="2.3" stroke-linecap="round"/>
        <polygon points="97,64 100,73 92,71" fill="${gold}"/>
        <path d="M144,124 Q152,96 144,68" fill="none" stroke="${cyan}" stroke-width="2.3" stroke-linecap="round"/>
        <polygon points="143,64 148,71 140,73" fill="${cyan}"/>`;
    case 'wave_conduct':
      return `
        <path d="M74,104 Q94,88 116,104 T158,104" fill="none" stroke="${gold}" stroke-width="2.3" stroke-linecap="round"/>
        <polygon points="163,104 154,108 155,100" fill="${gold}"/>
        <line x1="88" y1="118" x2="152" y2="118" stroke="${cyan}" stroke-width="2" stroke-linecap="round" opacity="0.8"/>`;
    case 'bloom_up':
      return `
        <path d="M84,110 Q74,84 78,56" fill="none" stroke="${gold}" stroke-width="2.3" stroke-linecap="round"/>
        <line x1="78" y1="56" x2="66" y2="48" stroke="${gold}" stroke-width="1.5" stroke-linecap="round"/>
        <line x1="78" y1="56" x2="78" y2="43" stroke="${gold}" stroke-width="1.5" stroke-linecap="round"/>
        <line x1="78" y1="56" x2="90" y2="48" stroke="${gold}" stroke-width="1.5" stroke-linecap="round"/>`;
    case 'orbit_ring':
      return `
        <ellipse cx="120" cy="104" rx="34" ry="18" fill="none" stroke="${gold}" stroke-width="2.2" stroke-dasharray="4 2"/>
        <circle cx="120" cy="104" r="7" fill="none" stroke="${cyan}" stroke-width="2"/>
        <polygon points="154,104 148,98 148,110" fill="${gold}"/>`;
    case 'chest_circle':
      return `
        <circle cx="120" cy="106" r="18" fill="none" stroke="${gold}" stroke-width="2.2"/>
        <polygon points="138,106 133,99 142,99" fill="${gold}"/>`;
    case 'wave_up':
      return `
        <path d="M110,64 C96,58 92,72 78,64 C66,58 62,70 52,60" fill="none" stroke="${gold}" stroke-width="2.3" stroke-linecap="round"/>
        <polygon points="48,57 57,57 52,64" fill="${gold}"/>`;
    case 'dual_wave':
      return `
        <path d="M64,108 Q80,90 96,108 T128,108" fill="none" stroke="${gold}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M112,118 Q128,100 144,118 T176,118" fill="none" stroke="${cyan}" stroke-width="2.2" stroke-linecap="round"/>
        <polygon points="180,118 172,114 173,122" fill="${cyan}"/>`;
    default:
      return twoHand
        ? `<path d="M74,104 Q96,76 116,96" fill="none" stroke="${gold}" stroke-width="2.2"/><path d="M166,104 Q144,76 124,96" fill="none" stroke="${cyan}" stroke-width="2.2"/>`
        : `<path d="M108,68 Q82,56 58,72" fill="none" stroke="${gold}" stroke-width="2.2"/>`;
  }
}

function renderSvg(item, built = false) {
  const tier = item.spec?.tier ?? 'starter';
  const badge = TIER_BADGES[tier] ?? TIER_BADGES.starter;
  const gloss = item.spec?.gloss ?? item.title;
  const twoHand = item.spec?.handedness === '2-hand';
  const arc = motionArcSvg(item.spec?.motion_arc, twoHand);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180" width="240" height="180">
  <defs>
    <pattern id="grid" width="12" height="12" patternUnits="userSpaceOnUse">
      <path d="M 12 0 L 0 0 0 12" fill="none" stroke="#1e2736" stroke-width="0.6"/>
    </pattern>
    <linearGradient id="alabaster" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f2ece2"/>
      <stop offset="100%" stop-color="#cbc1b3"/>
    </linearGradient>
    <linearGradient id="bronze" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#c69b63"/>
      <stop offset="100%" stop-color="#8c6438"/>
    </linearGradient>
  </defs>

  <rect width="240" height="180" rx="8" fill="#0d121a" stroke="#253042" stroke-width="1"/>
  <rect x="10" y="32" width="220" height="122" rx="4" fill="#101722"/>
  <rect x="10" y="32" width="220" height="122" rx="4" fill="url(#grid)"/>

  <!-- Header -->
  <text x="12" y="21" font-family="ui-sans-serif,system-ui,sans-serif" font-size="10.2" font-weight="700" letter-spacing="0.03em" fill="#f3eee6">${esc(item.item_id.toUpperCase())} · ${esc(gloss)}</text>
  <rect x="174" y="9" width="56" height="16" rx="8" fill="${badge.bg}"/>
  <text x="202" y="20" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="7.4" font-weight="700" fill="${badge.text}">${esc(tier.toUpperCase())}</text>
  <line x1="10" y1="31" x2="230" y2="31" stroke="#243043" stroke-width="1"/>

  <!-- Subtle dark-slate studio pedestal -->
  <polygon points="88,148 152,148 145,137 95,137" fill="#1c2330" stroke="#39465c" stroke-width="1"/>
  <line x1="94" y1="138" x2="146" y2="138" stroke="url(#bronze)" stroke-width="1.6"/>
  <rect x="114" y="128" width="12" height="10" rx="2" fill="url(#bronze)"/>

  <!-- Sculpted alabaster bust-to-waist mannequin silhouette -->
  <path d="M102,128 L96,94 Q95,84 106,81 L114,79 L126,79 L134,81 Q145,84 144,94 L138,128 Z" fill="url(#alabaster)" fill-opacity="0.92" stroke="#d8cfc0" stroke-width="0.9"/>
  <rect x="115" y="70" width="10" height="10" rx="3" fill="url(#alabaster)"/>
  <ellipse cx="120" cy="58" rx="11.5" ry="14.5" fill="url(#alabaster)" stroke="#d8cfc0" stroke-width="0.9"/>

  <!-- Brushed bronze shoulder & collar joint accents -->
  <line x1="113" y1="79" x2="127" y2="79" stroke="url(#bronze)" stroke-width="2" stroke-linecap="round"/>
  <circle cx="96" cy="87" r="4.2" fill="url(#bronze)"/>
  <circle cx="144" cy="87" r="4.2" fill="url(#bronze)"/>
  <line x1="102" y1="128" x2="138" y2="128" stroke="url(#bronze)" stroke-width="1.8" stroke-linecap="round"/>

  <!-- Luminous Golden (Right) & Cyan (Left) Kinematic Motion Arc Diagram -->
  ${arc}

  <!-- Handshape & Handedness telemetry callout -->
  <text x="16" y="45" font-family="ui-monospace,monospace" font-size="6.8" fill="#9fb0c8">${esc(item.spec?.handedness ?? '1-hand').toUpperCase()}</text>
  <text x="224" y="45" text-anchor="end" font-family="ui-monospace,monospace" font-size="6.8" fill="#d9b26f">${esc(item.spec?.handshape ?? '')}</text>

  <!-- Studio datum floor line -->
  <line x1="18" y1="148" x2="222" y2="148" stroke="#3c4a61" stroke-width="1.2"/>

  <!-- Footer -->
  <text x="12" y="169" font-family="ui-monospace,monospace" font-size="7.4" fill="#9fb0c8">SIGN ${esc(item.item_id.toUpperCase())} · ASL ATLAS</text>
  <text x="228" y="169" text-anchor="end" font-family="ui-monospace,monospace" font-size="7.4" font-weight="700" fill="${built ? '#5eead4' : '#f5be4f'}">${built ? 'BUILT' : 'OPEN'}</text>
</svg>
`;
}

function detectBuiltSet(root) {
  const built = new Set();
  const partsDir = join(root, 'parts');
  if (!existsSync(partsDir)) return built;
  for (const name of readdirSync(partsDir)) {
    if (/^s\d{3}$/.test(name) && existsSync(join(partsDir, name, 'part.gltf'))) {
      built.add(name);
    }
  }
  return built;
}

export function generateAllThumbs(root = ROOT, builtSet = null) {
  const resolvedBuilt = builtSet instanceof Set ? builtSet : detectBuiltSet(root);
  const itemsDir = join(root, 'desk/items');
  const thumbsDir = join(root, 'thumbs');
  mkdirSync(thumbsDir, { recursive: true });
  const files = readdirSync(itemsDir).filter((f) => /^s\d{3}\.json$/.test(f)).sort();
  for (const file of files) {
    const item = JSON.parse(readFileSync(join(itemsDir, file), 'utf8'));
    const isBuilt = resolvedBuilt.has(item.item_id);
    const svg = renderSvg(item, isBuilt);
    writeFileSync(join(thumbsDir, `slot-${item.item_id}.svg`), svg, 'utf8');
    if (isBuilt) {
      writeFileSync(join(thumbsDir, `${item.item_id}.svg`), svg, 'utf8');
    }
  }
  return files.length;
}

if (isMainModule(import.meta)) {
  const n = generateAllThumbs(ROOT);
  console.log(`Generated ${n} ASL kinematic study SVG thumbnails in thumbs/`);
}
