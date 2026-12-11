// Open 3D Sign Language Atlas — Interactive 3D Sign Dictionary & Phrase Player UI.
// Zero innerHTML usage: all DOM nodes are built via safe DOM APIs.
import { createSignStudio } from './viewer3d.js';
import { claimUrl, relativeTime, slotLabel, watchActivity } from './activity.js';
import { createPresenceController } from './presence.js';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) continue;
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = String(v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else node.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child == null) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function clearNode(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

async function boot() {
  const res = await fetch('./parts/index.json');
  if (!res.ok) throw new Error(`Failed to load parts/index.json (${res.status})`);
  const index = await res.json();
  const items = Array.isArray(index.items) ? index.items : [];
  const byId = new Map(items.map((it) => [it.id, it]));

  // DOM refs
  const statsEl = document.getElementById('atlas-stats');
  const stageEl = document.getElementById('stage');
  const hudEl = document.getElementById('studio-hud');
  const playBtn = document.getElementById('btn-play');
  const speedGroup = document.getElementById('speed-group');
  const scrubber = document.getElementById('timeline-scrubber');
  const timeReadout = document.getElementById('timeline-readout');
  const trailsBtn = document.getElementById('btn-trails');
  const cameraGroup = document.getElementById('camera-group');
  const phraseChipsEl = document.getElementById('phrase-chips');
  const phraseQueueEl = document.getElementById('phrase-queue');
  const phrasePlayBtn = document.getElementById('btn-phrase-play');
  const phraseClearBtn = document.getElementById('btn-phrase-clear');
  const inspectorEl = document.getElementById('inspector');
  const listEl = document.getElementById('sign-list');
  const searchInput = document.getElementById('sign-search');
  const filterSelect = document.getElementById('tier-filter');
  const categorySelect = document.getElementById('category-filter');
  const creditsListEl = document.getElementById('credits-list');
  const liveToggle = document.getElementById('live-toggle');
  const presenceToggle = document.getElementById('presence-toggle');
  const liveStatus = document.getElementById('live-status');

  // Stats banner
  statsEl.textContent = `${index.counts.built} animated signs published · ${index.counts.open} open tickets · 30-sign ASL atlas`;

  // Populate category filter
  const categories = [...new Set(items.map((i) => i.category).filter(Boolean))].sort();
  for (const cat of categories) {
    categorySelect.appendChild(el('option', { value: cat, text: cat }));
  }

  let selectedId = items.find((i) => i.built)?.id || items[0]?.id || 's001';
  const hashId = window.location.hash.replace(/^#/, '');
  if (byId.has(hashId)) selectedId = hashId;

  let phraseQueue = [];
  let phraseIndex = -1;
  let phrasePlaying = false;
  let trailsOn = true;
  let liveState = null;

  const studio = createSignStudio(stageEl, {
    onTimeUpdate(norm, currentSec, totalSec) {
      const pct = Math.round(norm * 100);
      if (document.activeElement !== scrubber) scrubber.value = String(pct);
      const frame = Math.max(1, Math.min(60, Math.round(norm * 59) + 1));
      timeReadout.textContent = `${pct}% · F${String(frame).padStart(2, '0')}/60 (${currentSec.toFixed(1)}s/${totalSec.toFixed(1)}s)`;
    },
    onClipEnd() {
      if (!phrasePlaying) return;
      phraseIndex += 1;
      if (phraseIndex < phraseQueue.length) {
        const nextItem = byId.get(phraseQueue[phraseIndex]);
        if (nextItem) {
          selectSign(nextItem.id, { phraseMode: true, keepPhrase: true });
          return;
        }
      }
      phrasePlaying = false;
      phraseIndex = -1;
      renderPhraseQueue();
      const curr = byId.get(selectedId);
      if (curr) studio.loadSign(curr, { phraseMode: false });
    },
    onStatus(text) {
      hudEl.textContent = text;
    },
  });

  function renderInspector(item) {
    clearNode(inspectorEl);
    if (!item) return;

    const liveRow = liveState?.live?.get(item.id) || null;
    const statusText = item.built
      ? `Published · ${item.builder || 'contributor'}`
      : liveRow ? slotLabel(liveRow) : 'Open ticket · Ready to claim';

    inspectorEl.appendChild(
      el('div', { className: 'inspector-head' }, [
        el('span', { className: `badge badge-${item.tier}`, text: `${item.id.toUpperCase()} · ${item.tier.toUpperCase()}` }),
        el('span', { className: `status-dot ${item.built ? 'is-built' : 'is-open'}`, text: statusText }),
      ]),
    );
    inspectorEl.appendChild(el('h2', { className: 'inspector-gloss', text: item.gloss }));
    inspectorEl.appendChild(el('p', { className: 'inspector-sub', text: item.title }));
    inspectorEl.appendChild(el('p', { className: 'inspector-summary', text: item.detail?.summary || '' }));

    const metaList = el('dl', { className: 'kinematic-meta' }, [
      el('dt', { text: 'Handedness' }),
      el('dd', { text: item.handedness || '1-hand' }),
      el('dt', { text: 'Handshape' }),
      el('dd', { text: item.handshape || '—' }),
      el('dt', { text: 'Location & Path' }),
      el('dd', { text: item.location || '—' }),
      el('dt', { text: 'Category' }),
      el('dd', { text: item.category || 'ASL' }),
    ]);
    inspectorEl.appendChild(metaList);

    if (item.built && item.geometry) {
      const g = item.geometry;
      inspectorEl.appendChild(
        el('div', { className: 'geom-stats' }, [
          el('span', { text: `${g.triangles.toLocaleString()} tris` }),
          el('span', { text: `${g.materials} PBR mats` }),
          el('span', { text: `${g.textures} textures` }),
          el('span', { text: `${g.animations ?? 1} anim` }),
        ]),
      );
      if (item.part?.note) {
        inspectorEl.appendChild(el('p', { className: 'maker-note', text: item.part.note }));
      }
    } else if (Array.isArray(item.detail?.needs)) {
      const ul = el('ul', { className: 'needs-list' }, item.detail.needs.map((n) => el('li', { text: n })));
      inspectorEl.appendChild(el('h3', { className: 'inspector-h3', text: 'Rig & Rung 3 Verification' }));
      inspectorEl.appendChild(ul);
    }

    const actionsRow = el('div', { className: 'inspector-actions' }, [
      el('button', {
        className: 'btn btn-accent',
        type: 'button',
        text: '+ Add to Phrase Queue',
        onClick: () => {
          phraseQueue.push(item.id);
          renderPhraseQueue();
        },
      }),
      el('a', {
        className: 'btn btn-outline',
        href: claimUrl(item.id),
        target: '_blank',
        rel: 'noopener',
        text: item.built ? 'View on Loopfunder' : `Claim ${item.id.toUpperCase()} (${item.points} pts)`,
      }),
    ]);
    inspectorEl.appendChild(actionsRow);
  }

  function selectSign(id, { phraseMode = false, keepPhrase = false } = {}) {
    const item = byId.get(id);
    if (!item) return;
    if (!keepPhrase) {
      phrasePlaying = false;
      phraseIndex = -1;
    }
    selectedId = id;
    if (window.location.hash !== `#${id}`) {
      history.replaceState(null, '', `#${id}`);
    }
    renderInspector(item);
    renderPhraseQueue();
    highlightActiveCard();
    studio.loadSign(item, { phraseMode });
    studio.setPlaying(true);
    playBtn.textContent = 'Pause';
    playBtn.setAttribute('aria-pressed', 'true');
  }

  function highlightActiveCard() {
    for (const card of listEl.querySelectorAll('.sign-card')) {
      card.classList.toggle('is-selected', card.dataset.id === selectedId);
    }
  }

  function renderPhraseChips() {
    clearNode(phraseChipsEl);
    const built = items.filter((i) => i.built);
    const pool = built.length > 0 ? built : items.slice(0, 8);
    for (const item of pool) {
      phraseChipsEl.appendChild(
        el('button', {
          type: 'button',
          className: `chip ${item.built ? 'chip-built' : 'chip-preview'}`,
          text: `+ ${item.gloss}`,
          title: item.built ? `Queue built animated sign ${item.gloss}` : `Queue preview sign ${item.gloss}`,
          onClick: () => {
            phraseQueue.push(item.id);
            renderPhraseQueue();
          },
        }),
      );
    }
  }

  function renderPhraseQueue() {
    clearNode(phraseQueueEl);
    if (phraseQueue.length === 0) {
      phraseQueueEl.appendChild(el('span', { className: 'queue-empty', text: 'Click sign chips to assemble an ASL phrase sequence…' }));
      phrasePlayBtn.disabled = true;
      phraseClearBtn.disabled = true;
      return;
    }
    phrasePlayBtn.disabled = false;
    phraseClearBtn.disabled = false;
    phraseQueue.forEach((id, idx) => {
      const item = byId.get(id);
      if (!item) return;
      const pill = el('button', {
        type: 'button',
        className: `queue-pill ${phrasePlaying && idx === phraseIndex ? 'is-speaking' : ''}`,
        text: `${idx + 1}. ${item.gloss} ×`,
        title: 'Click to remove from phrase',
        onClick: () => {
          phraseQueue.splice(idx, 1);
          renderPhraseQueue();
        },
      });
      phraseQueueEl.appendChild(pill);
    });
  }

  function renderDictionary() {
    clearNode(listEl);
    const q = (searchInput.value || '').trim().toLowerCase();
    const tier = filterSelect.value;
    const cat = categorySelect.value;

    const filtered = items.filter((item) => {
      if (tier === 'built' && !item.built) return false;
      if (tier === 'open' && item.built) return false;
      if ((tier === 'starter' || tier === 'standard' || tier === 'showcase') && item.tier !== tier) return false;
      if (cat !== 'all' && item.category !== cat) return false;
      if (q) {
        const hay = `${item.id} ${item.gloss} ${item.title} ${item.category} ${item.handshape} ${item.detail?.summary || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    for (const item of filtered) {
      const card = el('article', {
        className: `sign-card ${item.id === selectedId ? 'is-selected' : ''} ${item.built ? 'is-built' : ''}`,
        dataset: { id: item.id },
        onClick: () => {
          selectSign(item.id);
          document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        },
      }, [
        el('img', {
          className: 'sign-thumb',
          src: `./${item.preview}`,
          alt: `${item.gloss} kinematic blueprint`,
          loading: 'lazy',
        }),
        el('div', { className: 'sign-card-body' }, [
          el('div', { className: 'sign-card-top' }, [
            el('strong', { text: item.gloss }),
            el('span', { className: `badge badge-${item.tier}`, text: item.built ? 'BUILT' : item.id.toUpperCase() }),
          ]),
          el('div', { className: 'sign-card-meta', text: `${item.handedness} · ${item.handshape} · ${item.category}` }),
        ]),
      ]);
      listEl.appendChild(card);
    }
  }

  function renderCredits() {
    clearNode(creditsListEl);
    const credits = Array.isArray(index.credits) ? index.credits : [];
    if (credits.length === 0) {
      creditsListEl.appendChild(
        el('li', { text: 'No merged sign bundles yet — claim s001 HELLO on Loopfunder to become the founding signer.' }),
      );
      return;
    }
    for (const c of credits) {
      const names = (c.signs || []).map((s) => `${s.id.toUpperCase()} ${s.gloss}`).join(', ');
      creditsListEl.appendChild(el('li', { text: `${c.handle} — ${names}` }));
    }
  }

  // Bind studio controls
  playBtn.addEventListener('click', () => {
    const next = !studio.isPlaying();
    studio.setPlaying(next);
    playBtn.textContent = next ? 'Pause' : 'Play';
    playBtn.setAttribute('aria-pressed', String(next));
  });

  for (const btn of speedGroup.querySelectorAll('button[data-speed]')) {
    btn.addEventListener('click', () => {
      const spd = Number(btn.dataset.speed);
      studio.setSpeed(spd);
      for (const b of speedGroup.querySelectorAll('button[data-speed]')) {
        b.classList.toggle('is-active', b === btn);
      }
    });
  }

  scrubber.addEventListener('input', () => {
    const norm = Number(scrubber.value) / 100;
    studio.setPlaying(false);
    playBtn.textContent = 'Play';
    playBtn.setAttribute('aria-pressed', 'false');
    studio.scrubTo(norm);
  });

  document.getElementById('studio-light').addEventListener('change',e=>studio.setBackdrop(e.target.value));
  document.getElementById('finish').addEventListener('change', e => studio.setFinish(e.target.value));

  trailsBtn.addEventListener('click', () => {
    trailsOn = !trailsOn;
    studio.setTrailsVisible(trailsOn);
    trailsBtn.textContent = trailsOn ? 'Motion Trails: On' : 'Motion Trails: Off';
    trailsBtn.classList.toggle('is-active', trailsOn);
    trailsBtn.setAttribute('aria-pressed', String(trailsOn));
  });

  for (const btn of cameraGroup.querySelectorAll('button[data-cam]')) {
    btn.addEventListener('click', () => {
      studio.setCameraPreset(btn.dataset.cam);
      for (const b of cameraGroup.querySelectorAll('button[data-cam]')) {
        b.classList.toggle('is-active', b === btn);
      }
    });
  }

  phrasePlayBtn.addEventListener('click', () => {
    if (!phraseQueue.length) return;
    phrasePlaying = true;
    phraseIndex = 0;
    selectSign(phraseQueue[0], { phraseMode: true, keepPhrase: true });
  });

  phraseClearBtn.addEventListener('click', () => {
    phraseQueue = [];
    phrasePlaying = false;
    phraseIndex = -1;
    renderPhraseQueue();
  });

  searchInput.addEventListener('input', renderDictionary);
  filterSelect.addEventListener('change', renderDictionary);
  categorySelect.addEventListener('change', renderDictionary);

  // Live desk activity & presence
  const activity = watchActivity({
    onUpdate(state) {
      liveState = state;
      const latest = state.recent[0];
      liveStatus.textContent = latest
        ? `Live · ${latest.item_id.toUpperCase()} ${latest.kind} (${relativeTime(latest.at)})`
        : `Live · ${state.live.size} active ticket(s)`;
      renderInspector(byId.get(selectedId));
    },
    onOffline() {
      liveStatus.textContent = 'Live desk offline — retrying';
    },
  });
  liveToggle.addEventListener('change', () => {
    activity.setLive(liveToggle.checked);
    if (!liveToggle.checked) liveStatus.textContent = 'Live activity off';
  });

  const presence = createPresenceController({
    onChange(_peers, count) {
      if (presenceToggle.checked) {
        liveStatus.textContent = count > 1 ? `${count} visitors studying signs` : 'Presence active';
      }
    },
  });
  presenceToggle.addEventListener('change', () => {
    presence.enable(presenceToggle.checked);
  });

  window.addEventListener('hashchange', () => {
    const id = window.location.hash.replace(/^#/, '');
    if (byId.has(id) && id !== selectedId) selectSign(id);
  });

  renderPhraseChips();
  renderPhraseQueue();
  renderDictionary();
  renderCredits();
  selectSign(selectedId);
}

boot().catch((err) => {
  const hud = document.getElementById('studio-hud');
  if (hud) hud.textContent = `Studio error: ${err.message}`;
});
