// Sign content on this site has not been reviewed by a fluent Deaf signer. Every page that shows
// a sign carries the same notice banner the fingerspelling-asl site shows, in the same words.
// The site also describes itself in plain words (no "museum-grade" style hype).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// Exact wording of the fingerspelling-asl banner (index.html, <div class="banner">).
const NOTICE = 'MACHINE-CHECKED · PENDING FLUENT DEAF SIGNER REVIEW';
const HYPE_RE = /\b(?:museum|museum-grade|museum-sculptural|stunning|world-class|breathtaking|cutting-edge|state-of-the-art|best-in-class)\b/i;

// Pages that show a sign. index.html is the only HTML page this site publishes.
const SIGN_PAGES = readdirSync(ROOT).filter((f) => f.endsWith('.html'));

test('every page that shows a sign carries the review notice banner in the fingerspelling site words', () => {
  assert.ok(SIGN_PAGES.includes('index.html'));
  for (const page of SIGN_PAGES) {
    const html = readFileSync(join(ROOT, page), 'utf8');
    const m = html.match(/<div class="banner[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    assert.ok(m, `${page} has no notice banner`);
    assert.ok(m[1].includes(`<strong>${NOTICE}</strong>`), `${page} banner does not carry the exact notice`);
    // The banner comes before the sign studio, so it is in view before any sign plays.
    assert.ok(html.indexOf(NOTICE) < html.indexOf('id="studio"'), `${page} banner must come before the studio`);
  }
});

test('the banner is styled and visible (not hidden)', () => {
  const css = readFileSync(join(ROOT, 'src/style.css'), 'utf8');
  const rule = css.match(/\.banner\s*\{([^}]*)\}/);
  assert.ok(rule, 'src/style.css has no .banner rule');
  assert.equal(/display\s*:\s*none|visibility\s*:\s*hidden/.test(rule[1]), false);
});

test('use.txt tells anyone reusing the signs about the review status, in the same words', () => {
  const txt = readFileSync(join(ROOT, 'use.txt'), 'utf8');
  assert.ok(txt.includes(NOTICE), 'use.txt must carry the notice');
});

test('no hype wording on the site, its docs, scripts or styles', () => {
  const files = [
    ...SIGN_PAGES,
    'README.md',
    'CONTRIBUTING.md',
    'use.txt',
    ...readdirSync(join(ROOT, 'docs')).map((f) => `docs/${f}`),
    ...readdirSync(join(ROOT, 'src')).map((f) => `src/${f}`),
  ].filter((f) => existsSync(join(ROOT, f)));
  const hits = [];
  for (const f of files) {
    readFileSync(join(ROOT, f), 'utf8').split('\n').forEach((line, i) => {
      if (HYPE_RE.test(line)) hits.push(`${f}:${i + 1}: ${line.trim().slice(0, 120)}`);
    });
  }
  assert.deepEqual(hits, [], `hype wording found:\n${hits.join('\n')}`);
});
