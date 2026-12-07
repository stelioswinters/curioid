/* Optional fictional HYPNOGRAFT sample card for the Room 00-59 story arc. */
(() => {
  'use strict';
  const STORAGE_KEY = 'curioid-anomaly-state-v1';
  const CHANNEL_NAME = 'curioid-anomaly-events-v1';
  const EVENT_ID = 'duo:side-room-sign:001';
  const MAX_STATE_CHARS = 32768;
  const card = document.getElementById('room0059Sample');
  if (!card) return;
  const isPlain = value => !!value && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
  function shouldShow() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (typeof raw !== 'string' || raw.length > MAX_STATE_CHARS) return false;
      const state = JSON.parse(raw);
      if (!isPlain(state) || state.version !== 1 || !['curious', 'deep-explorer'].includes(state.mode) || !Array.isArray(state.notes) || state.notes.length > 100) return false;
      return state.notes.some(note => isPlain(note) && note.eventId === EVENT_ID && note.sourceProjectId === 'duo' && ['discovered', 'read'].includes(note.status));
    } catch (_) { return false; }
  }
  function render() { card.hidden = !shouldShow(); }
  let channel = null;
  try {
    if (typeof BroadcastChannel === 'function') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.addEventListener('message', event => {
        const message = event?.data;
        if (!isPlain(message) || message.schemaVersion !== 1 || message.type !== 'refresh' || typeof message.sourceTab !== 'string' || message.sourceTab.length > 80 || !Number.isSafeInteger(message.timestamp) || message.timestamp < 0 || message.timestamp > Date.now() + 86400000 || (message.eventId !== '' && !['registry:unclaimed-receipt:001','registry:extra-room:001','signal:unfinished-transmission:001','registry:room-00-59:001',EVENT_ID].includes(message.eventId))) return;
        render();
      });
    }
  } catch (_) { channel = null; }
  window.addEventListener('storage', event => { if (event.key === STORAGE_KEY || event.key === null) render(); });
  window.addEventListener('pagehide', () => { try { channel?.close(); } catch (_) {} channel = null; }, { once: true });
  render();
})();
