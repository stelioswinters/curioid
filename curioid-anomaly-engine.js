/* CURIOID shared Anomaly Registry / Field Notes.
 * Reviewed static definitions only. Event payloads never contain HTML or executable data.
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'curioid-anomaly-state-v1';
  const LOCK_NAME = 'curioid:anomaly-state:v1';
  const CHANNEL_NAME = 'curioid-anomaly-events-v1';
  const MAX_NOTES = 100;
  const MAX_RAW_CHARS = 32768;
  const MODES = Object.freeze(['off', 'subtle', 'curious', 'deep-explorer']);
  const MODE_RANK = Object.freeze({ off: 0, subtle: 1, curious: 2, 'deep-explorer': 3 });
  const PROJECTS = new Set([
    'spark-palace', 'missing-minutes', 'duo', 'frequency-garden', 'hypnograft'
  ]);

  const REGISTRY = Object.freeze({
    'registry:unclaimed-receipt:001': Object.freeze({
      eventId: 'registry:unclaimed-receipt:001', schemaVersion: 1, worldId: 'the-back-corridor',
      sourceProjectId: 'spark-palace', eventType: 'artifact-discovered', severity: 1,
      modeMin: 'subtle', trigger: 'run-completed', cooldownKey: 'registry:receipt:001',
      maxOccurrences: 1, ttlDays: 0, presentation: 'receipt-margin-note',
      title: 'Unclaimed Receipt',
      fragment: 'REGISTRY / 00-59. A duplicate receipt lists Room 00-59. The attached floor plan contains 58 rooms. The clerk has underlined the final digit twice.',
      destinationProjectId: 'missing-minutes', nextLabel: 'Inspect the Office of Missing Minutes'
    }),
    'registry:extra-room:001': Object.freeze({
      eventId: 'registry:extra-room:001', schemaVersion: 1, worldId: 'the-back-corridor',
      sourceProjectId: 'spark-palace', eventType: 'artifact-discovered', severity: 2,
      modeMin: 'curious', trigger: 'inspect-extra-room', cooldownKey: 'registry:extra-room:001',
      maxOccurrences: 1, ttlDays: 0, presentation: 'map-margin-note',
      title: 'The Extra Room',
      fragment: 'The Palace directory lists a room beyond the final numbered door. Its entry is printed in the same ink as the real rooms. The reverse side is blank.',
      destinationProjectId: 'missing-minutes', nextLabel: 'Compare the room register'
    }),
    'signal:unfinished-transmission:001': Object.freeze({
      eventId: 'signal:unfinished-transmission:001', schemaVersion: 1, worldId: 'the-signal-layer',
      sourceProjectId: 'spark-palace', eventType: 'artifact-discovered', severity: 3,
      modeMin: 'deep-explorer', trigger: 'inspect-transmission', cooldownKey: 'signal:unfinished-transmission:001',
      maxOccurrences: 1, ttlDays: 0, presentation: 'signal-slip',
      title: 'The Unfinished Transmission',
      fragment: 'A maintenance slip records a clean 59-second gap in a transmission. No audio is attached. The technician wrote: “The silence appears to have been received.”',
      destinationProjectId: 'frequency-garden', nextLabel: 'Visit Frequency Garden'
    }),
    'registry:room-00-59:001': Object.freeze({
      eventId: 'registry:room-00-59:001', schemaVersion: 1, worldId: 'the-back-corridor',
      sourceProjectId: 'missing-minutes', eventType: 'archive-record-opened', severity: 2,
      modeMin: 'curious', trigger: 'archive-opened', cooldownKey: 'registry:room-00-59:001',
      maxOccurrences: 1, ttlDays: 0, presentation: 'case-file-margin-note',
      prerequisites: ['registry:unclaimed-receipt:001'],
      title: 'Room 00-59',
      fragment: 'Case MM-0059 is filed under “time discrepancy”, not “building access”. The witness statement says the room was empty. The inventory lists one warm ticket on the desk.',
      destinationProjectId: 'duo', nextLabel: 'Look at the DUO bulletin board'
    }),
    'duo:side-room-sign:001': Object.freeze({
      eventId: 'duo:side-room-sign:001', schemaVersion: 1, worldId: 'the-arcade',
      sourceProjectId: 'duo', eventType: 'bulletin-note-discovered', severity: 2,
      modeMin: 'curious', trigger: 'inspect-duo-bulletin', cooldownKey: 'duo:side-room-sign:001',
      maxOccurrences: 1, ttlDays: 0, presentation: 'bulletin-board-card',
      prerequisites: ['registry:room-00-59:001'],
      title: 'Side Room / 00-59',
      fragment: 'A small paper sign has been pinned beside the match listings: “Room 00-59 · Please leave the light on.” The attendant has added: “We do not have a room by that number. The sign is welcome to stay.”',
      destinationProjectId: 'hypnograft', nextLabel: 'Return to HYPNOGRAFT'
    })
  });

  const listeners = new Set();
  let channel = null;
  let tabId = '';
  try { tabId = crypto.randomUUID(); } catch (_) { tabId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`; }

  const isPlain = value => !!value && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
  const isTime = value => Number.isSafeInteger(value) && value >= 0 && value <= Date.now() + 86400000;
  const clone = value => JSON.parse(JSON.stringify(value));
  const emptyState = () => ({ version: 1, mode: 'subtle', notes: [], updatedAt: Date.now() });

  function normalize(value) {
    if (!isPlain(value) || value.version !== 1 || !MODES.includes(value.mode) || !Array.isArray(value.notes) || value.notes.length > MAX_NOTES) return null;
    if (!Number.isSafeInteger(value.updatedAt) || value.updatedAt < 0) return null;
    const seen = new Set();
    const notes = [];
    for (const note of value.notes) {
      if (!isPlain(note) || typeof note.eventId !== 'string' || !Object.hasOwn(REGISTRY, note.eventId) || seen.has(note.eventId)) return null;
      if (!['discovered', 'read', 'archived'].includes(note.status) || !isTime(note.discoveredAt) || !isTime(note.updatedAt)) return null;
      const definition = REGISTRY[note.eventId];
      if (note.sourceProjectId !== definition.sourceProjectId) return null;
      seen.add(note.eventId);
      notes.push({ eventId: note.eventId, sourceProjectId: definition.sourceProjectId, status: note.status, discoveredAt: note.discoveredAt, updatedAt: note.updatedAt });
    }
    return { version: 1, mode: value.mode, notes, updatedAt: value.updatedAt };
  }

  function readState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) return { ok: true, state: emptyState(), fresh: true };
      if (typeof raw !== 'string' || raw.length > MAX_RAW_CHARS) return { ok: false, reason: 'The Field Notes file is larger than the supported limit.' };
      const state = normalize(JSON.parse(raw));
      return state ? { ok: true, state, fresh: false } : { ok: false, reason: 'The Field Notes file is malformed. Existing data was left untouched.' };
    } catch (_) {
      return { ok: false, reason: 'Browser storage is unavailable. Field Notes are temporarily read-only.' };
    }
  }

  function snapshot() {
    const loaded = readState();
    if (!loaded.ok) return Object.freeze({ available: false, reason: loaded.reason, mode: 'subtle', notes: [] });
    return Object.freeze({ available: true, mode: loaded.state.mode, notes: loaded.state.notes.map(note => ({ ...note, ...REGISTRY[note.eventId] })), count: loaded.state.notes.length });
  }

  function notify(change = {}) {
    const snap = snapshot();
    for (const listener of [...listeners]) { try { listener(snap, change); } catch (_) {} }
  }

  function broadcast(eventId = '') {
    const message = { schemaVersion: 1, type: 'refresh', sourceTab: tabId, eventId, timestamp: Date.now() };
    try { channel?.postMessage(message); } catch (_) {}
  }

  async function mutate(mutator) {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : null;
    if (!locks || typeof locks.request !== 'function') return { ok: false, saved: false, reason: 'Safe cross-tab coordination is unavailable. Field Notes changes are paused to protect the record.' };
    try {
      const result = await locks.request(LOCK_NAME, { mode: 'exclusive' }, () => {
        const loaded = readState();
        if (!loaded.ok) return loaded;
        const state = loaded.state;
        const action = mutator(state);
        if (action?.write !== true) return { ok: action?.ok !== false, saved: true, state, ...(action || {}) };
        state.updatedAt = Date.now();
        const raw = JSON.stringify(state);
        if (raw.length > MAX_RAW_CHARS) return { ok: false, saved: false, reason: 'Field Notes reached its storage limit. Export or clear old notes before continuing.' };
        localStorage.setItem(STORAGE_KEY, raw);
        if (localStorage.getItem(STORAGE_KEY) !== raw) throw new Error('Field Notes could not verify the saved record.');
        return { ok: true, saved: true, state, ...(action || {}) };
      });
      if (result?.ok && result.write) { notify({ type: 'updated', eventId: result.eventId || '' }); broadcast(result.eventId || ''); }
      return result;
    } catch (_) { return { ok: false, saved: false, reason: 'Field Notes could not safely save. The previous record was preserved.' }; }
  }

  async function setMode(mode) {
    if (!MODES.includes(mode)) return { ok: false, saved: false, reason: 'Unknown discovery mode.' };
    return mutate(state => { if (state.mode === mode) return { ok: true, write: false }; state.mode = mode; return { ok: true, write: true }; });
  }

  async function file(eventId, context = {}) {
    if (typeof eventId !== 'string' || !Object.hasOwn(REGISTRY, eventId) || !isPlain(context)) return { ok: false, saved: false, reason: 'This discovery is not in the reviewed registry.' };
    const definition = REGISTRY[eventId];
    if (context.explicit !== true || context.sourceProjectId !== definition.sourceProjectId || context.trigger !== definition.trigger) return { ok: false, saved: false, reason: 'The discovery did not come from its approved action.' };
    return mutate(state => {
      if (state.mode === 'off') return { ok: false, write: false, reason: 'Discovery mode is OFF. Your existing notes are unchanged.' };
      if (MODE_RANK[state.mode] < MODE_RANK[definition.modeMin]) return { ok: false, write: false, reason: 'This detail needs a deeper discovery setting.' };
      if (Array.isArray(definition.prerequisites) && !definition.prerequisites.every(required => state.notes.some(note => note.eventId === required))) return { ok: false, write: false, reason: 'The earlier record has not been filed yet.' };
      if (state.notes.some(note => note.eventId === eventId)) return { ok: true, write: false, duplicate: true, eventId };
      if (state.notes.length >= MAX_NOTES) return { ok: false, write: false, reason: 'Field Notes is full. Export or clear notes before filing another.' };
      const now = Date.now();
      state.notes.push({ eventId, sourceProjectId: definition.sourceProjectId, status: 'discovered', discoveredAt: now, updatedAt: now });
      return { ok: true, write: true, eventId };
    });
  }

  async function updateNote(eventId, status) {
    if (!Object.hasOwn(REGISTRY, eventId) || !['read', 'archived'].includes(status)) return { ok: false, saved: false, reason: 'Invalid Field Note operation.' };
    return mutate(state => {
      const note = state.notes.find(item => item.eventId === eventId);
      if (!note) return { ok: false, write: false, reason: 'That note has not been filed.' };
      if (note.status === status || note.status === 'archived') return { ok: true, write: false, duplicate: true };
      note.status = status; note.updatedAt = Date.now();
      return { ok: true, write: true, eventId };
    });
  }

  async function clearNotes() {
    return mutate(state => { if (!state.notes.length) return { ok: true, write: false }; state.notes = []; return { ok: true, write: true, eventId: '' }; });
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function handleBroadcast(event) {
    const message = event?.data;
    if (!isPlain(message) || message.schemaVersion !== 1 || message.type !== 'refresh' || typeof message.sourceTab !== 'string' || message.sourceTab.length > 80 || message.sourceTab === tabId || !isTime(message.timestamp) || (message.eventId !== '' && !Object.hasOwn(REGISTRY, message.eventId))) return;
    notify({ type: 'remote-update', eventId: message.eventId });
  }

  try {
    if (typeof BroadcastChannel === 'function') { channel = new BroadcastChannel(CHANNEL_NAME); channel.addEventListener('message', handleBroadcast); }
  } catch (_) { channel = null; }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => { if (event.key === STORAGE_KEY || event.key === null) notify({ type: 'storage-update' }); });
    window.addEventListener('pagehide', () => { try { channel?.close(); } catch (_) {} channel = null; }, { once: true });
  }

  const api = Object.freeze({
    snapshot, subscribe, setMode, file, markRead: id => updateNote(id, 'read'), archive: id => updateNote(id, 'archived'), clearNotes,
    hasNote: id => snapshot().notes.some(note => note.eventId === id),
    definition: id => Object.hasOwn(REGISTRY, id) ? REGISTRY[id] : null,
    exportData: () => { const snap = snapshot(); return { schema: 'curioid-field-notes', version: 1, exportedAt: new Date().toISOString(), mode: snap.mode, notes: snap.notes.filter(note => note.status !== 'archived').map(({ eventId, sourceProjectId, status, discoveredAt, title, fragment, destinationProjectId }) => ({ eventId, sourceProjectId, status, discoveredAt, title, fragment, destinationProjectId })) }; }
  });
  Object.defineProperty(window, 'CurioidAnomalies', { value: api, configurable: false, writable: false });

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function initUI() {
    const openButton = document.getElementById('openFieldNotes');
    const dialog = document.getElementById('fieldNotesDialog');
    if (!openButton || !dialog) return;
    const list = dialog.querySelector('[data-field-notes-list]');
    const modeSelect = dialog.querySelector('[data-field-notes-mode]');
    const status = dialog.querySelector('[data-field-notes-status]');
    const count = document.querySelector('[data-field-note-count]');
    const exportButton = dialog.querySelector('[data-field-notes-export]');
    const clearButton = dialog.querySelector('[data-field-notes-clear]');

    function setStatus(message) { if (status) status.textContent = String(message || ''); }
    function render() {
      const snap = snapshot();
      if (modeSelect && modeSelect.value !== snap.mode) modeSelect.value = snap.mode;
      if (count) { count.textContent = String(snap.count || 0); count.hidden = !snap.count; }
      if (!list) return;
      list.replaceChildren();
      if (!snap.available) { list.appendChild(node('p', 'field-notes-empty', snap.reason)); return; }
      const active = snap.notes.filter(note => note.status !== 'archived');
      if (!active.length) { list.appendChild(node('p', 'field-notes-empty', 'Nothing has been filed yet. The notebook only fills when you choose to keep a clue.')); return; }
      for (const note of active.slice().sort((a,b) => b.discoveredAt - a.discoveredAt)) {
        const article = node('article', 'field-note');
        const meta = node('div', 'field-note-meta', `${note.worldId.toUpperCase()}  /  ${new Date(note.discoveredAt).toLocaleDateString()}`);
        const title = node('h3', '', note.title);
        const fragment = node('p', '', note.fragment);
        const actions = node('div', 'field-note-actions');
        if (note.destinationProjectId && PROJECTS.has(note.destinationProjectId)) {
          const open = node('button', 'field-note-open', note.nextLabel || 'Open related room');
          open.type = 'button'; open.addEventListener('click', () => {
            dialog.close();
            if (typeof window.CurioidNavigateToProject === 'function') window.CurioidNavigateToProject(note.destinationProjectId);
            else setStatus('The project launcher is not ready yet.');
          });
          actions.appendChild(open);
        }
        if (note.status === 'discovered') {
          const read = node('button', 'field-note-secondary', 'Mark read');
          read.type = 'button'; read.addEventListener('click', async () => { const result = await api.markRead(note.eventId); setStatus(result.ok ? 'Filed as read.' : result.reason); render(); });
          actions.appendChild(read);
        }
        const archive = node('button', 'field-note-secondary', 'Archive');
        archive.type = 'button'; archive.addEventListener('click', async () => { const result = await api.archive(note.eventId); setStatus(result.ok ? 'Note archived.' : result.reason); render(); });
        actions.appendChild(archive);
        article.append(meta, title, fragment, actions); list.appendChild(article);
      }
    }

    openButton.addEventListener('click', () => { render(); if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', ''); });
    dialog.querySelector('[data-field-notes-close]')?.addEventListener('click', () => dialog.close());
    modeSelect?.addEventListener('change', async () => { const result = await api.setMode(modeSelect.value); setStatus(result.ok ? `Discovery level: ${modeSelect.value}. Existing notes remain saved.` : result.reason); render(); });
    exportButton?.addEventListener('click', () => {
      const payload = JSON.stringify(api.exportData(), null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = node('a'); anchor.href = url; anchor.download = `curioid-field-notes-${new Date().toISOString().slice(0,10)}.json`; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus('A copy of your filed notes was exported.');
    });
    clearButton?.addEventListener('click', async () => {
      if (!window.confirm('Clear filed Field Notes? This does not change Sparks, project files or app saves.')) return;
      const result = await api.clearNotes(); setStatus(result.ok ? 'Field Notes cleared. Other CURIOID data is untouched.' : result.reason); render();
    });
    subscribe(() => render());
    render();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUI, { once: true });
    else initUI();
  }
})();
