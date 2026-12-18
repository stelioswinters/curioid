(() => {
  'use strict';
  // Host-controlled visual quality hint for this opaque, sandboxed app frame.
  // event.source is the parent WindowProxy; message payload is a two-value enum.
  if (window.parent !== window) {
    window.addEventListener('message', event => {
      if (event.source !== window.parent || event.data?.type !== 'CURIOID_PERFORMANCE_MODE') return;
      const mode = event.data.mode === 'lite' ? 'lite' : event.data.mode === 'full' ? 'full' : null;
      if (!mode) return;
      document.documentElement.classList.toggle('curioid-performance-lite', mode === 'lite');
      document.documentElement.dataset.curioidPerformance = mode;
    });
  }
  try { if (window.top !== window.self) return; } catch (_) { return; }
  if (document.getElementById('curioid-toolbox-root')) return;

  const STORE = Object.freeze({
    notes: 'curioid.toolbox.notes.v1',
    tasks: 'curioid.toolbox.tasks.v1',
    tickets: 'curioid.toolbox.tickets.v1',
    drafts: 'curioid.toolbox.drafts.v1',
    bookmarks: 'curioid.toolbox.bookmarks.v1'
  });
  const MAX_NOTES = 40;
  const MAX_NOTE_CHARS = 60000;
  const MAX_TASKS = 100;
  const MAX_TICKETS = 30;
  const MAX_BOOKMARKS = 60;
  const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
  const BACKUP_FORMAT = 'CURIOID-TOOLBOX-BACKUP';
  const BACKUP_SCHEMA = 1;
  const TYPES = new Set(['support', 'feedback', 'bug', 'idea']);
  const SUPPORT_EMAIL = 'info@stelioswinters.com';
  const TYPE_LABELS = Object.freeze({ support: 'Support request', feedback: 'Feedback', bug: 'Bug report', idea: 'Suggestion / idea' });
  const PALETTES = Object.freeze([
    { name: 'Afterglow arcade', colors: ['#17152B','#5B4B8A','#D16A85','#F2A65A','#F7E7B3'] },
    { name: 'Moss and mineral', colors: ['#172B25','#315B48','#8BAA76','#D6C9A1','#E9E4D2'] },
    { name: 'Soft machinery', colors: ['#20242C','#5A6872','#9EADB5','#D9C7A5','#E7E1D8'] },
    { name: 'Neon greenhouse', colors: ['#111B28','#1B887A','#B2D95B','#E5A4C8','#F2E8A6'] },
    { name: 'Desert signal', colors: ['#3E2533','#874C55','#C77D60','#E4B77D','#F3E2C2'] },
    { name: 'Deep water', colors: ['#101D35','#1B4965','#2C7DA0','#61A5C2','#D5E8E8'] },
    { name: 'Paper garden', colors: ['#3A3A32','#75866B','#B6C5A5','#E4CDA2','#F5EFE1'] },
    { name: 'Electric plum', colors: ['#1D1930','#493B75','#8D63B8','#DC8FA7','#F1C7A7'] },
    { name: 'Citrus cassette', colors: ['#20262E','#4A665B','#A4B96A','#E8B94F','#E77D55'] },
    { name: 'Midnight candy', colors: ['#15172B','#463E77','#9A6BC2','#E48EAD','#F4D6C8'] }
  ]);
  const PROMPT_SUBJECTS = ['a tiny forgotten shop','a machine that collects shadows','a floating neighbourhood','an impossible museum exhibit','a creature made from household objects','a weather system with a personality','a message from an abandoned satellite','a room that changes its purpose'];
  const PROMPT_MEDIA = ['a low-poly 3D scene','a one-page comic','a short ambient loop','a playable micro-game','a handmade-looking poster','a pixel-art environment','a miniature physical-looking diorama','a surreal editorial illustration'];
  const PROMPT_MOODS = ['quietly optimistic','strangely comforting','playfully ominous','nostalgic but futuristic','bright and slightly absurd','dreamlike and tactile','calm with one unexpected detail'];
  const PROMPT_RULES = ['use only three main colours','include one useful object and one useless object','make the scale deliberately unclear','hide a small visual joke in plain sight','avoid symmetry','make the first version in under ten minutes','include a detail that rewards a second look','use no text'];

  const node = (tag, className, value) => {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (value !== undefined) item.textContent = value;
    return item;
  };
  const button = (label, action, className = 'vt-button') => {
    const item = node('button', className, label);
    item.type = 'button';
    item.dataset.action = action;
    return item;
  };
  // All Toolbox lists share one cross-tab writer lock. Each tab remembers the
  // exact bytes it loaded and refuses to replace a newer snapshot from another
  // tab. This is intentionally conservative: on conflict, keep the newer saved
  // copy intact and make the stale tab read-only instead of silently merging
  // ambiguous edits or losing notes.
  const TOOLBOX_STORAGE_LOCK = 'curioid:visitor-toolbox:storage:v1';
  const STORE_SNAPSHOTS = Object.create(null);
  const STORE_CONFLICTS = new Set();
  let storeWritePending = 0;
  const read = (key, fallback) => {
    let raw;
    try {
      raw = localStorage.getItem(key);
      // Preserve the exact bytes even when parsing fails. An explicit import or
      // clear can then compare against the damaged-but-current value safely.
      STORE_SNAPSHOTS[key] = raw;
      if (raw === null) return fallback;
      const value = JSON.parse(raw);
      if (!Array.isArray(value)) throw new Error('Saved Toolbox data is not a list.');
      return value;
    } catch (_) {
      STORE_SNAPSHOTS[key] = raw;
      STORE_CONFLICTS.add(key);
      return fallback;
    }
  };
  async function write(key, valueOrReader) {
    if (!Object.values(STORE).includes(key)) return false;
    if (STORE_CONFLICTS.has(key)) {
      setStatus('This Toolbox list changed elsewhere or could not be read safely. This tab will not overwrite it. Export any unsaved text, then close and reopen the Toolbox to load the saved copy.', 'error');
      return false;
    }
    const locks = window.navigator?.locks;
    if (!locks || typeof locks.request !== 'function') {
      STORE_CONFLICTS.add(key);
      setStatus('This browser cannot safely coordinate Toolbox saves across tabs. No data was changed. Use a browser with Web Locks support to save these items.', 'error');
      return false;
    }
    storeWritePending++;
    updateToolboxStorageBusy();
    let serialized = null;
    try {
      return await locks.request(TOOLBOX_STORAGE_LOCK, { mode: 'exclusive' }, () => {
        const currentRaw = localStorage.getItem(key);
        if (currentRaw !== STORE_SNAPSHOTS[key]) {
          STORE_CONFLICTS.add(key);
          throw new Error('This list was updated in another tab. The newer saved copy was preserved; reload the Toolbox before editing it again.');
        }
        const value = typeof valueOrReader === 'function' ? valueOrReader() : valueOrReader;
        serialized = JSON.stringify(value);
        if (typeof serialized !== 'string') throw new Error('Toolbox data could not be serialized.');
        localStorage.setItem(key, serialized);
        if (localStorage.getItem(key) !== serialized) throw new Error('Browser storage did not confirm the saved Toolbox data.');
        STORE_SNAPSHOTS[key] = serialized;
        return true;
      });
    } catch (error) {
      // A storage exception may occur immediately after a successful set. Verify
      // before reporting failure so a committed write is not mislabelled.
      try {
        const currentRaw = localStorage.getItem(key);
        if (typeof serialized === 'string' && currentRaw === serialized) {
          STORE_SNAPSHOTS[key] = serialized;
          return true;
        }
        if (currentRaw !== STORE_SNAPSHOTS[key]) STORE_CONFLICTS.add(key);
      } catch (_) { STORE_CONFLICTS.add(key); }
      setStatus(String(error?.message || 'The Toolbox could not save this list. Your previous saved copy was not intentionally replaced.').slice(0, 240), 'error');
      return false;
    } finally {
      storeWritePending = Math.max(0, storeWritePending - 1);
      updateToolboxStorageBusy();
    }
  }
  const randomId = () => {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
  };
  const cleanText = (value, limit) => Array.from(String(value || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim()).slice(0, limit).join('');
  const dateLabel = value => {
    const date = new Date(Number(value));
    return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date) : 'Date unavailable';
  };
  const countWords = value => {
    const text=String(value??'').trim();if(!text)return 0;
    if(typeof Intl?.Segmenter==='function'){
      try{return [...new Intl.Segmenter(undefined,{granularity:'word'}).segment(text)].filter(item=>item.isWordLike).length;}catch(_){}
    }
    return (text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)||[]).length;
  };

  const isPlainRecord = item => !!item && typeof item === 'object' && !Array.isArray(item);
  function cleanStoredList(key, source, maximum, validate) {
    const result = [];
    const seen = new Set();
    let changed = source.length > maximum;
    for (const item of source.slice(0, maximum)) {
      let valid = false;
      try { valid = isPlainRecord(item) && typeof item.id === 'string' && item.id.length >= 16 && item.id.length <= 120 && validate(item); } catch (_) { valid = false; }
      if (!valid || seen.has(item.id)) { changed = true; continue; }
      seen.add(item.id);
      result.push(item);
    }
    if (changed) STORE_CONFLICTS.add(key);
    return result;
  }
  let notes = read(STORE.notes, []);
  let tasks = read(STORE.tasks, []);
  let tickets = read(STORE.tickets, []);
  let drafts = read(STORE.drafts, []);
  let bookmarks = read(STORE.bookmarks, []);
  notes = cleanStoredList(STORE.notes, notes, MAX_NOTES, item =>
    typeof item.title === 'string' && item.title.length <= 80 && typeof item.body === 'string' && item.body.length <= MAX_NOTE_CHARS && Number.isFinite(item.updatedAt) && item.updatedAt >= 0);
  tasks = cleanStoredList(STORE.tasks, tasks, MAX_TASKS, item =>
    typeof item.text === 'string' && item.text.trim().length > 0 && item.text.length <= 140 && typeof item.done === 'boolean' && Number.isFinite(item.createdAt) && item.createdAt >= 0);
  tickets = cleanStoredList(STORE.tickets, tickets, MAX_TICKETS, item =>
    typeof item.token === 'string' && /^[A-Za-z0-9_-]{40,64}$/.test(item.token) && TYPES.has(item.type) &&
    typeof item.subject === 'string' && item.subject.length <= 80 && typeof item.message === 'string' && item.message.length <= 3000 &&
    ['open', 'answered', 'closed'].includes(item.status) && Number.isFinite(item.createdAt) && item.createdAt >= 0 &&
    Number.isFinite(item.updatedAt) && item.updatedAt >= 0 && Array.isArray(item.replies) && item.replies.length <= 20 &&
    item.replies.every(reply => isPlainRecord(reply) && typeof reply.body === 'string' && reply.body.length <= 2000 && Number.isFinite(reply.createdAt) && reply.createdAt >= 0));
  drafts = cleanStoredList(STORE.drafts, drafts, 10, item =>
    TYPES.has(item.type) && typeof item.subject === 'string' && item.subject.length <= 80 && typeof item.message === 'string' && item.message.length <= 3000 && Number.isFinite(item.savedAt) && item.savedAt >= 0);
  bookmarks = cleanStoredList(STORE.bookmarks, bookmarks, MAX_BOOKMARKS, item => {
    if (typeof item.title !== 'string' || !item.title.trim() || item.title.length > 100 || typeof item.url !== 'string' || item.url.length > 2048 || !Number.isFinite(item.createdAt) || item.createdAt < 0) return false;
    try { return ['http:', 'https:'].includes(new URL(item.url).protocol); } catch (_) { return false; }
  });

  let activeTab = 'inbox';
  let selectedNote = notes[0]?.id || '';
  let noteSaveTimer = 0;
  let currentPalette = PALETTES[0];
  let currentPrompt = '';
  let preparedEmail = null;
  let emailFormState = { type: 'feedback', subject: '', message: '' };

  const root = node('div', 'visitor-toolbox-root');
  root.id = 'curioid-toolbox-root';
  let lastTrigger = null;
  function updateToolboxStorageBusy() {
    const busy = storeWritePending > 0;
    root.inert = busy;
    if (busy) root.setAttribute('aria-busy', 'true');
    else root.removeAttribute('aria-busy');
  }

  const panel = node('section', 'vt-panel');
  panel.id = 'curioid-toolbox-panel';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'false');
  panel.setAttribute('aria-labelledby', 'vt-title');
  const header = node('header', 'vt-header');
  const heading = node('div', 'vt-heading');
  heading.append(node('span', 'vt-eyebrow', 'CURIOID / TOOLBOX'));
  const title = node('h2', '', 'Toolbox');
  title.id = 'vt-title';
  heading.append(title, node('p', 'vt-subtitle', 'Useful things, all in one quiet place.'));
  const close = button('×', 'close', 'vt-close');
  close.setAttribute('aria-label', 'Close toolbox');
  header.append(heading, close);

  const tabs = node('nav', 'vt-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Toolbox sections');
  const tabDefinitions = [
    ['inbox', 'Message desk'], ['notes', 'Notepad'], ['tasks', 'Checklist'], ['text', 'Text lab'],
    ['palette', 'Palette'], ['prompts', 'Prompts'], ['bookmarks', 'Bookmarks'], ['field-notes', 'Field Notes'], ['about', 'About']
  ];
  for (const [id, label] of tabDefinitions) {
    const tab = button(label, 'tab', 'vt-tab');
    tab.dataset.tab = id;
    tab.id = 'vt-tab-' + id;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', 'vt-view-' + id);
    tab.setAttribute('aria-selected', String(id === activeTab));
    tab.tabIndex = id === activeTab ? 0 : -1;
    tabs.append(tab);
  }
  const status = node('p', 'vt-status', 'Your tools work without an account.');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const body = node('div', 'vt-body');
  panel.append(header, tabs, status, body);
  root.append(panel);
  document.body.append(root);
  window.addEventListener('storage', event => {
    if (event.key === null) {
      for (const key of Object.values(STORE)) STORE_CONFLICTS.add(key);
      setStatus('Browser storage was cleared in another tab. This Toolbox copy is read-only so it cannot recreate deleted data. Export any unsaved text before closing.', 'error');
      return;
    }
    if (Object.values(STORE).includes(event.key) && event.newValue !== STORE_SNAPSHOTS[event.key]) {
      STORE_CONFLICTS.add(event.key);
      const label = Object.entries(STORE).find(([, key]) => key === event.key)?.[0] || 'saved';
      setStatus(`Your ${label} list changed in another tab. This tab will not overwrite the newer copy. Export any unsaved text, then close and reopen the Toolbox to load it.`, 'warning');
    }
  });

  // The dialog is created lazily, so attach its relationship after insertion.
  // This avoids dangling aria-controls references on the initial homepage DOM.
  document.querySelectorAll('[data-open-visitor-toolbox], [data-mobile-quick="tools"]').forEach(trigger => {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', panel.id);
  });

  function openPanel(trigger) {
    lastTrigger = trigger && trigger.isConnected ? trigger : (document.activeElement?.isConnected ? document.activeElement : null);
    panel.hidden = false;
    renderView();
    close.focus();
  }
  function closePanel(restoreFocus = true) {
    toolboxSpeechQueue?.stop(false);
    panel.hidden = true;
    if (restoreFocus && lastTrigger?.isConnected) lastTrigger.focus();
    lastTrigger = null;
  }
  document.addEventListener('curioid:toolbox-open', event => {
    window.__CURIOID_TOOLBOX_OPEN_REQUESTED = false;
    window.__CURIOID_TOOLBOX_OPEN_TRIGGER = null;
    openPanel(event.detail?.trigger);
  });
  if (window.__CURIOID_TOOLBOX_OPEN_REQUESTED) {
    window.__CURIOID_TOOLBOX_OPEN_REQUESTED = false;
    const trigger = window.__CURIOID_TOOLBOX_OPEN_TRIGGER;
    window.__CURIOID_TOOLBOX_OPEN_TRIGGER = null;
    openPanel(trigger || document.getElementById('mobileQuickHubToggle'));
  }

  function setStatus(message, kind = '') {
    status.textContent = message;
    status.dataset.kind = kind;
  }
  let toolboxSpeechQueue = null;
  function getToolboxSpeechQueue() {
    if (toolboxSpeechQueue) return toolboxSpeechQueue;
    const createQueue = window.CurioidSpeech?.createQueue;
    if (typeof createQueue !== 'function') throw new Error('The shared speech service is unavailable.');
    toolboxSpeechQueue = createQueue((state, detail) => {
      const output = panel.querySelector('[data-text-speech-status]');
      const stop = panel.querySelector('[data-action="stop-text-speech"]');
      const messages = {
        queued: 'Speech queued with a device-local voice.',
        speaking: 'Reading aloud. You can stop at any time.',
        finished: 'Read-aloud finished.',
        stopped: 'Read-aloud stopped.',
        unsupported: String(detail || 'No device-local speech voice is available.'),
        error: `Read-aloud error: ${String(detail || 'voice unavailable').slice(0,120)}`
      };
      if (output && messages[state]) output.textContent = messages[state];
      if (stop && ['finished','stopped','unsupported','error','empty'].includes(state)) stop.disabled = true;
      if (stop && ['queued','speaking'].includes(state)) stop.disabled = false;
    });
    return toolboxSpeechQueue;
  }
  async function saveNotes() {
    const saved = await write(STORE.notes, () => notes);
    if (!saved) setStatus('Notes were not saved. The newer stored copy was preserved; export any unsaved text before reloading.', 'error');
    else setStatus('Saved on this device.', 'success');
    return saved;
  }
  function makeField(tag, className, placeholder, labelText) {
    const field = node(tag, className);
    if (placeholder) field.placeholder = placeholder;
    if (labelText) field.setAttribute('aria-label', labelText);
    return field;
  }
  function section(titleText, description) {
    const wrap = node('section', 'vt-view-section');
    wrap.append(node('h3', '', titleText));
    if (description) wrap.append(node('p', 'vt-help', description));
    return wrap;
  }
  function activateTab(id) {
    if (!tabDefinitions.some(item => item[0] === id)) return;
    activeTab = id;
    for (const tab of tabs.querySelectorAll('[role="tab"]')) {
      const selected = tab.dataset.tab === id;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    renderView();
  }

  function makeTicketRow(ticket) {
    const item = node('article', 'vt-ticket');
    const meta = node('div', 'vt-ticket-meta');
    meta.append(node('span', 'vt-ticket-type', ticket.type || 'Message'), node('time', '', dateLabel(ticket.updatedAt || ticket.createdAt)));
    const heading = node('h4', '', ticket.subject || 'Previous message');
    const statusLabel = ticket.status === 'answered' ? 'Saved reply available' : ticket.status === 'closed' ? 'Archived · was closed' : 'Archived · previously submitted';
    const detail = node('p', 'vt-ticket-detail', statusLabel);
    detail.dataset.state = ticket.status === 'answered' ? 'answered' : ticket.status === 'closed' ? 'closed' : 'open';
    const actions = node('div', 'vt-ticket-actions');
    const copy = button('Copy archived ticket details', 'copy-ticket', 'vt-text-action');
    copy.dataset.ticketId = ticket.id;
    const exportButton = button('Export .txt', 'export-ticket', 'vt-text-action');
    exportButton.dataset.ticketId = ticket.id;
    actions.append(copy, exportButton);
    item.append(meta, heading, detail, actions);
    if (Array.isArray(ticket.replies) && ticket.replies.length) {
      const reply = node('div', 'vt-reply-preview');
      const latest = ticket.replies[ticket.replies.length - 1];
      reply.append(node('strong', '', 'Previously saved reply'), node('p', '', latest.body || ''));
      item.append(reply);
    }
    return item;
  }

  function renderInbox() {
    const wrap = section('Message desk', 'Send us a private note through your own email app. CURIOID does not send or store new messages on a server.');
    wrap.append(node('p', 'vt-help', 'Recipient: ' + SUPPORT_EMAIL + '. Your email app will open with the details filled in; review the message and press Send there.'));
    const form = node('form', 'vt-form');
    form.dataset.form = 'prepare-email';
    const typeLabel = node('label', 'vt-label', 'Message type');
    const type = makeField('select', 'vt-select', '', 'Choose message type'); type.name = 'type';
    for (const [value, label] of [['support','Support request'],['feedback','Feedback'],['bug','Bug report'],['idea','Suggestion / idea']]) { const option = node('option', '', label); option.value = value; type.append(option); }
    type.value = emailFormState.type;
    typeLabel.append(type);
    const subjectLabel = node('label', 'vt-label', 'Subject');
    const subject = makeField('input', 'vt-input', 'A few words about it', 'Message subject'); subject.name = 'subject'; subject.maxLength = 80; subject.required = true;
    subject.value = emailFormState.subject;
    subjectLabel.append(subject);
    const messageLabel = node('label', 'vt-label', 'Your message');
    const message = makeField('textarea', 'vt-textarea', 'Tell us what happened or what you would like to share…', 'Your message'); message.name = 'message'; message.maxLength = 3000; message.minLength = 10; message.required = true; message.rows = 4;
    message.value = emailFormState.message;
    messageLabel.append(message);
    const actions = node('div', 'vt-form-actions');
    const prepare = button('Prepare email', 'prepare-email', 'vt-button vt-button-primary'); prepare.type = 'submit';
    const save = button('Save draft on this device', 'save-email-draft', 'vt-button vt-button-secondary');
    actions.append(node('span', 'vt-footnote', 'No account or CURIOID inbox is required.'), prepare, save);
    form.append(typeLabel, subjectLabel, messageLabel, actions); wrap.append(form);
    const ready = section('Email draft ready', 'Nothing has been sent yet. Open your email app and review the message, or copy it if you do not have an email app configured.');
    ready.classList.add('vt-email-ready'); ready.hidden = true; ready.dataset.emailReady = 'true';
    const open = node('a', 'vt-button vt-button-primary', 'Open email app'); open.dataset.action = 'open-email'; open.rel = 'noopener noreferrer';
    const copy = button('Copy email draft', 'copy-email-draft', 'vt-button vt-button-secondary');
    const fallback = makeField('textarea', 'vt-textarea vt-email-fallback', '', 'Email draft text to copy manually'); fallback.readOnly = true; fallback.rows = 8; fallback.hidden = true;
    ready.append(open, copy, fallback);
    if (preparedEmail) {
      const mailLinkIsShortEnough = preparedEmail.uri.length <= 1800;
      open.href = preparedEmail.uri;
      open.hidden = !mailLinkIsShortEnough;
      fallback.value = mailLinkIsShortEnough ? '' : preparedEmail.copyText;
      fallback.hidden = mailLinkIsShortEnough;
      ready.hidden = false;
    }
    wrap.append(ready);
    if (drafts.length) {
      const pending = node('div', 'vt-pending-drafts'); pending.append(node('strong', '', 'Saved drafts on this device'));
      for (const draft of drafts) {
        const row = node('div', 'vt-draft-row'); row.append(node('span', '', draft.subject || 'Untitled message'));
        const load = button('Load draft', 'load-email-draft', 'vt-text-action'); load.dataset.draftId = draft.id;
        const remove = button('Delete', 'delete-email-draft', 'vt-text-action'); remove.dataset.draftId = draft.id;
        row.append(load, remove); pending.append(row);
      }
      wrap.append(pending);
    }
    if (tickets.length) {
      const archived = section('Previous online tickets', 'These are local copies from the retired online inbox. Replies already saved here remain readable, but CURIOID can no longer check for new replies. Export any details you need.');
      for (const ticket of tickets) archived.append(makeTicketRow(ticket));
      wrap.append(archived);
    }
    body.append(wrap);
  }

  function renderNotes() {
    const wrap = section('Notepad', 'Private notes saved automatically in this browser. Notes are not uploaded or synced.');
    const toolbar = node('div', 'vt-toolbar');
    toolbar.append(button('+ New note', 'new-note', 'vt-button vt-button-primary'));
    const exportButton = button('Export .txt', 'export-note', 'vt-button vt-button-secondary');
    exportButton.disabled = !selectedNote;
    toolbar.append(exportButton);
    wrap.append(toolbar);
    const layout = node('div', 'vt-notes-layout');
    const list = node('div', 'vt-notes-list');
    list.setAttribute('aria-label', 'Saved notes');
    if (!notes.length) list.append(node('p', 'vt-empty', 'No notes yet. Make one whenever you need a place to think.'));
    for (const note of notes) {
      const item = node('div', 'vt-note-item');
      const select = button(note.title || 'Untitled note', 'select-note', 'vt-note-select');
      select.dataset.noteId = note.id;
      if (note.id === selectedNote) select.classList.add('is-active');
      const remove = button('×', 'delete-note', 'vt-note-delete');
      remove.dataset.noteId = note.id; remove.setAttribute('aria-label', 'Delete ' + (note.title || 'note'));
      item.append(select, remove); list.append(item);
    }
    const editor = node('div', 'vt-note-editor');
    const chosen = notes.find(item => item.id === selectedNote);
    if (chosen) {
      const heading = makeField('input', 'vt-input vt-note-title', '', 'Note title');
      heading.value = chosen.title || ''; heading.maxLength = 80; heading.dataset.noteField = 'title';
      const content = makeField('textarea', 'vt-textarea vt-note-content', 'Write anything…', 'Note contents');
      content.value = chosen.body || ''; content.maxLength = MAX_NOTE_CHARS; content.rows = 14; content.dataset.noteField = 'body';
      editor.append(heading, content, node('p', 'vt-footnote', (chosen.body || '').length + ' characters · saves automatically'));
    } else editor.append(node('p', 'vt-empty', 'Select a note or create a new one.'));
    layout.append(list, editor);
    wrap.append(layout);
    body.append(wrap);
  }

  function renderTasks() {
    const wrap = section('Checklist', 'A tiny to-do list for the thing you want to remember next. Saved only on this device.');
    const form = node('form', 'vt-task-form'); form.dataset.form = 'add-task';
    const input = makeField('input', 'vt-input', 'Add a task…', 'New checklist item'); input.name = 'task'; input.maxLength = 140; input.required = true;
    const add = button('Add', 'add-task', 'vt-button vt-button-primary'); add.type = 'submit';
    form.append(input, add);
    const counts = node('p', 'vt-footnote', tasks.filter(item => item.done).length + ' of ' + tasks.length + ' completed');
    const list = node('ul', 'vt-task-list');
    for (const task of tasks) {
      const item = node('li', 'vt-task-item');
      const label = node('label', 'vt-task-label');
      const checkbox = node('input'); checkbox.type = 'checkbox'; checkbox.checked = Boolean(task.done); checkbox.dataset.taskId = task.id; checkbox.dataset.action = 'toggle-task';
      const copy = node('span', task.done ? 'is-done' : '', task.text);
      label.append(checkbox, copy);
      const remove = button('×', 'delete-task', 'vt-note-delete'); remove.dataset.taskId = task.id; remove.setAttribute('aria-label', 'Delete task');
      item.append(label, remove); list.append(item);
    }
    if (!tasks.length) list.append(node('li', 'vt-empty', 'Nothing on the list. Enjoy the freedom, or add one small thing.'));
    const actions = node('div', 'vt-toolbar');
    actions.append(button('Clear completed', 'clear-tasks', 'vt-button vt-button-secondary'));
    wrap.append(form, counts, list, actions);
    body.append(wrap);
  }

  function renderTextLab() {
    const wrap = section('Text lab', 'A quick offline scratchpad for counting and changing text. Nothing here is uploaded.');
    const field = makeField('textarea', 'vt-textarea vt-text-lab', 'Paste or type text here…', 'Text lab input');
    field.dataset.textLab = 'true'; field.rows = 9; field.maxLength = MAX_NOTE_CHARS;
    const stats = node('div', 'vt-text-stats');
    stats.append(node('span', '', '0 characters'), node('span', '', '0 words'), node('span', '', '0 lines'));
    const actions = node('div', 'vt-toolbar vt-wrap-toolbar');
    for (const [label, action] of [['UPPERCASE','uppercase'],['lowercase','lowercase'],['Title Case','titlecase'],['Copy','copy-text'],['Clear','clear-text'],['Save to Notepad','save-text-note']]) {
      actions.append(button(label, action, action === 'save-text-note' ? 'vt-button vt-button-primary' : 'vt-button vt-button-secondary'));
    }
    const formatBench=node('section','vt-format-tools');
    formatBench.append(node('h4','','Structured data formats'));
    formatBench.append(node('p','vt-word-hint','Use CURIOID’s shared local Format Bench for JSON, CSV and TSV. A successful conversion replaces this scratchpad only; it is not saved automatically.'));
    const formatLabel=node('label','','Conversion');
    const formatMode=makeField('select','vt-select','','Format operation');
    formatMode.dataset.textFormatMode='true';
    for(const [value,label] of [['json-pretty','Pretty-print JSON'],['json-minify','Minify JSON'],['json-to-csv','JSON → CSV'],['csv-to-json','CSV → JSON'],['tsv-to-json','TSV → JSON'],['csv-to-tsv','CSV → TSV'],['tsv-to-csv','TSV → CSV']]){const option=node('option');option.value=value;option.textContent=label;formatMode.append(option);}
    formatLabel.append(formatMode);
    const formatActions=node('div','vt-toolbar vt-wrap-toolbar');
    formatActions.append(button('Convert with Format Bench','convert-text-format','vt-button vt-button-secondary'));
    formatBench.append(formatLabel,formatActions);
    const formatStatus=node('p','vt-word-hint','Conversions run locally and respect the shared Format Bench input/output limits.');
    formatStatus.dataset.textFormatStatus='true';formatStatus.setAttribute('role','status');formatStatus.setAttribute('aria-live','polite');
    formatBench.append(formatStatus);
    const intelligence=node('section','vt-word-intelligence');
    intelligence.append(node('h4','','English word intelligence'));
    intelligence.append(node('p','vt-word-hint','Optional local analysis using CURIOID’s pronunciation register. Text stays in this browser; unmatched names or specialist terms are not automatically spelling errors.'));
    const speechActions=node('div','vt-toolbar vt-wrap-toolbar');
    speechActions.append(button('Read aloud on this device','speak-text','vt-button vt-button-secondary'));
    const stopSpeech=button('Stop voice','stop-text-speech','vt-button vt-button-secondary');stopSpeech.disabled=true;speechActions.append(stopSpeech);
    intelligence.append(speechActions);
    const speechStatus=node('p','vt-word-hint','Read-aloud is manual and uses a browser/OS voice marked device-local. Voice availability varies; no microphone or speech recognition is used.');speechStatus.dataset.textSpeechStatus='true';speechStatus.setAttribute('role','status');speechStatus.setAttribute('aria-live','polite');
    intelligence.append(speechStatus);
    intelligence.append(button('Analyze draft','analyze-word-text','vt-button vt-button-primary'));
    const report=node('div','vt-word-report','No analysis yet. Run it when you need syllable, sound and rhyme hints.');
    report.dataset.wordReport='true';report.setAttribute('role','status');report.setAttribute('aria-live','polite');
    const lookup=node('div','vt-word-lookup');
    const lookupLabel=node('label','','Look up an English word');
    const lookupInput=node('input','vt-input');lookupInput.type='text';lookupInput.maxLength=64;lookupInput.autocomplete='off';lookupInput.spellcheck=false;lookupInput.dataset.wordLookup='true';lookupInput.setAttribute('aria-label','English word to look up');
    lookupLabel.append(lookupInput);
    lookup.append(lookupLabel,button('Find pronunciation','lookup-word','vt-button vt-button-secondary'));
    const lookupResult=node('div','vt-word-lookup-result');lookupResult.dataset.wordLookupResult='true';lookupResult.setAttribute('aria-live','polite');
    intelligence.append(lookup,lookupResult,report);
    wrap.append(field, stats, actions, formatBench, intelligence);
    body.append(wrap);
  }

  function randomFrom(values) { return values[Math.floor(Math.random() * values.length)]; }
  function renderPalette() {
    const wrap = section('Colour palette lab', 'Generate a small, ready-to-use colour family. Copy the full palette or save it into your Notepad.');
    const heading = node('div', 'vt-palette-heading');
    heading.append(node('h4', '', currentPalette.name));
    const actions = node('div', 'vt-toolbar');
    actions.append(button('New palette', 'random-palette', 'vt-button vt-button-primary'));
    actions.append(button('Copy HEX values', 'copy-palette', 'vt-button vt-button-secondary'));
    actions.append(button('Save as note', 'save-palette-note', 'vt-button vt-button-secondary'));
    const grid = node('div', 'vt-palette-grid');
    for (const hex of currentPalette.colors) {
      const swatch = button('', 'copy-color', 'vt-palette-swatch');
      swatch.dataset.color = hex;
      swatch.style.backgroundColor = hex;
      swatch.append(node('span', 'vt-palette-hex', hex));
      swatch.setAttribute('aria-label', 'Copy colour ' + hex);
      grid.append(swatch);
    }
    const note = node('p', 'vt-footnote', 'Tap a colour to copy its HEX value. The palettes are curated starting points, not accessibility guarantees; check contrast before using text on a colour.');
    wrap.append(heading, actions, grid, note);
    body.append(wrap);
  }
  function makePrompt() {
    return 'Create ' + randomFrom(PROMPT_MEDIA) + ' about ' + randomFrom(PROMPT_SUBJECTS) + '. Make it ' + randomFrom(PROMPT_MOODS) + '; ' + randomFrom(PROMPT_RULES) + '.';
  }
  function renderPrompts() {
    if (!currentPrompt) currentPrompt = makePrompt();
    const wrap = section('Creative prompt generator', 'A little nudge for when you want to make something but do not know where to begin.');
    const card = node('div', 'vt-prompt-card', currentPrompt);
    card.setAttribute('aria-live', 'polite');
    const actions = node('div', 'vt-toolbar');
    actions.append(button('Surprise me', 'generate-prompt', 'vt-button vt-button-primary'));
    actions.append(button('Copy prompt', 'copy-prompt', 'vt-button vt-button-secondary'));
    actions.append(button('Save to Notepad', 'save-prompt-note', 'vt-button vt-button-secondary'));
    wrap.append(card, actions, node('p', 'vt-footnote', 'Prompts are generated locally. Nothing is sent to a service.'));
    body.append(wrap);
  }
  function renderBookmarks() {
    const wrap = section('Bookmark shelf', 'Keep a small collection of useful links in this browser. Bookmarks stay local until you export them.');
    const form = node('form', 'vt-bookmark-form');
    form.dataset.form = 'add-bookmark';
    const title = makeField('input', 'vt-input', 'Name this link', 'Bookmark title');
    title.name = 'title'; title.maxLength = 100; title.required = true;
    const url = makeField('input', 'vt-input', 'https://example.com', 'Bookmark URL');
    url.name = 'url'; url.type = 'url'; url.maxLength = 2048; url.required = true;
    const add = button('Save bookmark', 'add-bookmark', 'vt-button vt-button-primary'); add.type = 'submit';
    form.append(title, url, add);
    const actions = node('div', 'vt-toolbar');
    actions.append(button('Export bookmarks', 'export-bookmarks', 'vt-button vt-button-secondary'));
    const list = node('div', 'vt-bookmark-list');
    if (!bookmarks.length) list.append(node('p', 'vt-empty', 'Your shelf is empty. Add a link you want to find again.'));
    for (const item of bookmarks) {
      const row = node('article', 'vt-bookmark-item');
      const link = node('a', 'vt-bookmark-link', item.title);
      link.href = item.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      const urlLabel = node('span', 'vt-bookmark-url', item.url);
      const remove = button('Remove', 'delete-bookmark', 'vt-text-action'); remove.dataset.bookmarkId = item.id;
      row.append(link, urlLabel, remove);
      list.append(row);
    }
    wrap.append(form, actions, list, node('p', 'vt-footnote', bookmarks.length + ' / ' + MAX_BOOKMARKS + ' saved links. Only HTTP and HTTPS addresses are accepted.'));
    body.append(wrap);
  }
  async function saveNoteContent(title, content) {
    if (notes.length >= MAX_NOTES) { setStatus('The notepad holds up to ' + MAX_NOTES + ' notes. Export or delete one first.', 'warning'); return false; }
    const item = { id: randomId(), title: cleanText(title, 80) || 'Untitled note', body: String(content || '').slice(0, MAX_NOTE_CHARS), updatedAt: Date.now() };
    const next = [item, ...notes];
    if (!await write(STORE.notes, next)) return false;
    notes = next;
    selectedNote = item.id;
    return true;
  }
  function renderAbout() {
    const wrap = section('Made for quiet moments', 'CURIOID should still be useful when the community is quiet. These tools do not depend on other visitors being online.');
    const items = [
      ['Message desk','Prepare a private email to the CURIOID contact address, copy it as text, or save a draft locally. You review and send it yourself.'],
      ['Notepad','Write private notes that stay in this browser. Export them as plain text whenever you need a copy.'],
      ['Checklist','Keep a small personal to-do list without signing up.'],
      ['Text lab','Count words and characters, change letter case, copy text or save a draft directly into Notepad. Works offline.'],
      ['Colour palette lab','Generate, copy and save compact colour palettes.'],
      ['Creative prompts','Get a locally generated idea when you feel stuck.'],
      ['Bookmark shelf','Keep and export a small list of useful links on this device.']
    ];
    for (const [name, description] of items) {
      const card = node('article', 'vt-about-card'); card.append(node('strong', '', name), node('p', '', description)); wrap.append(card);
    }

    const dataCard = node('article', 'vt-about-card vt-data-card');
    dataCard.append(
      node('strong', '', 'Your data, your choice'),
      node('p', '', 'Export or restore your notes, checklist, bookmarks, saved email drafts and archived online tickets in one file. The file stays on your device unless you choose where to put it.')
    );
    const dataActions = node('div', 'vt-toolbar vt-data-actions');
    dataActions.append(
      button('Export full backup (.json)', 'export-backup', 'vt-button vt-button-primary'),
      button('Import backup', 'import-backup', 'vt-button vt-button-secondary'),
      button('Delete local toolbox data', 'clear-toolbox-data', 'vt-button vt-button-danger')
    );
    const importInput = node('input', 'vt-import-input');
    importInput.type = 'file'; importInput.accept = '.json,application/json'; importInput.hidden = true;
    importInput.dataset.action = 'import-file'; importInput.setAttribute('aria-label', 'Choose a CURIOID toolbox backup JSON file');
    dataCard.append(dataActions, importInput);
    dataCard.append(node('p', 'vt-data-warning', 'Important: backups may include messages, old ticket recovery codes and replies from the previous online inbox. Keep the file private. Imports replace the current toolbox data on this device.'));
    wrap.append(dataCard);

    wrap.append(node('p', 'vt-privacy', 'Privacy: notes, checklists, bookmarks and saved email drafts stay in this browser unless you export them. When you open the email app, CURIOID hands it a prefilled draft; your email provider handles sending and delivery. CURIOID cannot see the email or provide in-site replies. Previously saved online tickets remain local archive copies.'));
    body.append(wrap);
  }


  function renderFieldNotes() {
    const wrap = section('Field Notes', 'Clues and discoveries you chose to file live here. They use their own saved records and export, separate from Toolbox notes and backups.');
    const snapshot = window.CurioidAnomalies?.snapshot?.();
    const count = Array.isArray(snapshot?.notes) ? snapshot.notes.filter(note => note.status !== 'archived').length : 0;
    wrap.append(node('p', 'vt-help', count + ' saved ' + (count === 1 ? 'note' : 'notes') + ' on this device.'));
    const open = button('Open Field Notes', 'open-field-notes', 'vt-button vt-button-primary');
    wrap.append(open, node('p', 'vt-footnote', 'Field Notes remain a separate feature. Opening them does not mix their data with your Notepad or Toolbox backup.'));
    body.append(wrap);
  }

  function renderView() {
    body.replaceChildren();
    if (activeTab === 'field-notes') renderFieldNotes();
    else if (activeTab === 'inbox') renderInbox();
    else if (activeTab === 'notes') renderNotes();
    else if (activeTab === 'tasks') renderTasks();
    else if (activeTab === 'text') renderTextLab();
    else if (activeTab === 'palette') renderPalette();
    else if (activeTab === 'prompts') renderPrompts();
    else if (activeTab === 'bookmarks') renderBookmarks();
    else renderAbout();
  }

  function readEmailPayload(form) {
    if (!form) return null;
    const payload = { type: TYPES.has(form.elements.type.value) ? form.elements.type.value : 'feedback', subject: cleanText(form.elements.subject.value, 80), message: cleanText(form.elements.message.value, 3000) };
    if (payload.subject.length < 2 || payload.message.length < 10) { setStatus('Add a short subject and a message of at least 10 characters.', 'warning'); return null; }
    return payload;
  }
  function buildEmailDraft(payload) {
    const pageUrl = new URL(location.href); pageUrl.search = ''; pageUrl.hash = '';
    const subject = '[CURIOID] ' + TYPE_LABELS[payload.type] + ': ' + payload.subject;
    const bodyText = ['Message type: ' + TYPE_LABELS[payload.type], 'Page: ' + document.title, 'Page URL: ' + pageUrl.href, '', payload.message].join('\n');
    return { uri: 'mailto:' + SUPPORT_EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(bodyText), copyText: 'To: ' + SUPPORT_EMAIL + '\nSubject: ' + subject + '\n\n' + bodyText };
  }
  async function saveDraft(payload) {
    const draft = { id: randomId(), type: payload.type, subject: payload.subject, message: payload.message, savedAt: Date.now() };
    const next = [draft, ...drafts].slice(0, 10);
    if (!await write(STORE.drafts, next)) { setStatus('This browser could not safely save the draft. Copy the email text before closing this page.', 'error'); return false; }
    drafts = next; renderView(); setStatus('Draft saved on this device. It has not been sent.', 'success'); return true;
  }
  async function copyPreparedEmail() {
    if (!preparedEmail) { setStatus('Prepare an email first.', 'warning'); return; }
    try { await navigator.clipboard.writeText(preparedEmail.copyText); setStatus('Email address, subject and message copied. Paste them into any email app.', 'success'); }
    catch (_) { const fallback = panel.querySelector('[data-email-ready] .vt-email-fallback'); if (fallback) { fallback.value = preparedEmail.copyText; fallback.hidden = false; fallback.focus(); fallback.select(); } setStatus('Clipboard access was blocked. The email text is selected below so you can copy it manually.', 'warning'); }
  }

  function backupTimestamp(value, label) {
    if (!Number.isFinite(value) || value < 0) throw new Error('The backup contains an invalid date in ' + label + '.');
    return value;
  }
  function backupId(value, label) {
    if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{16,120}$/.test(value)) throw new Error('The backup contains an invalid item ID in ' + label + '.');
    return value;
  }
  function backupArray(data, key, maximum, normalize) {
    const source = data[key];
    if (!Array.isArray(source) || source.length > maximum) throw new Error('The backup has an invalid or oversized ' + key + ' list.');
    const seen = new Set();
    return source.map((item, index) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('The backup contains an invalid ' + key + ' item.');
      const result = normalize(item, index);
      if (result.id) {
        if (seen.has(result.id)) throw new Error('The backup contains duplicate IDs in ' + key + '.');
        seen.add(result.id);
      }
      return result;
    });
  }
  function validateToolboxBackup(payload) {
    if (!payload || payload.format !== BACKUP_FORMAT || payload.schemaVersion !== BACKUP_SCHEMA || !payload.data || typeof payload.data !== 'object') {
      throw new Error('This is not a supported CURIOID toolbox backup.');
    }
    const data = payload.data;
    const next = {};
    next.notes = backupArray(data, 'notes', MAX_NOTES, item => ({
      id: backupId(item.id, 'notes'),
      title: typeof item.title === 'string' ? cleanText(item.title, 80) || 'Untitled note' : 'Untitled note',
      body: typeof item.body === 'string' && item.body.length <= MAX_NOTE_CHARS ? item.body : (() => { throw new Error('A note in the backup is too large or invalid.'); })(),
      updatedAt: backupTimestamp(item.updatedAt, 'notes')
    }));
    next.tasks = backupArray(data, 'tasks', MAX_TASKS, item => {
      if (typeof item.text !== 'string' || !item.text.trim() || item.text.length > 140 || typeof item.done !== 'boolean') throw new Error('A checklist item in the backup is invalid.');
      return { id: backupId(item.id, 'tasks'), text: cleanText(item.text, 140), done: item.done, createdAt: backupTimestamp(item.createdAt, 'tasks') };
    });
    next.tickets = backupArray(data, 'tickets', MAX_TICKETS, item => {
      if (typeof item.token !== 'string' || !/^[A-Za-z0-9_-]{40,64}$/.test(item.token) || !TYPES.has(item.type) ||
          typeof item.subject !== 'string' || item.subject.length > 80 || typeof item.message !== 'string' || item.message.length > 3000 ||
          !['open', 'answered', 'closed'].includes(item.status)) throw new Error('A saved message ticket in the backup is invalid.');
      if (!Array.isArray(item.replies) || item.replies.length > 20) throw new Error('A ticket has an invalid reply list.');
      const replies = item.replies.map(reply => {
        if (!reply || typeof reply.body !== 'string' || reply.body.length > 2000) throw new Error('A ticket reply in the backup is invalid.');
        return { body: reply.body, createdAt: backupTimestamp(reply.createdAt, 'ticket replies') };
      });
      return {
        id: backupId(item.id, 'tickets'), token: item.token, type: item.type,
        subject: cleanText(item.subject, 80), message: item.message, status: item.status,
        createdAt: backupTimestamp(item.createdAt, 'tickets'), updatedAt: backupTimestamp(item.updatedAt, 'tickets'), replies
      };
    });
    next.drafts = backupArray(data, 'drafts', 10, item => {
      if (!TYPES.has(item.type) || typeof item.subject !== 'string' || item.subject.length > 80 || typeof item.message !== 'string' || item.message.length > 3000) throw new Error('An unsent message draft in the backup is invalid.');
      return { id: backupId(item.id, 'drafts'), type: item.type, subject: cleanText(item.subject, 80), message: cleanText(item.message, 3000), savedAt: backupTimestamp(item.savedAt, 'drafts') };
    });
    next.bookmarks = backupArray(data, 'bookmarks', MAX_BOOKMARKS, item => {
      if (typeof item.title !== 'string' || !item.title.trim() || item.title.length > 100 || typeof item.url !== 'string' || item.url.length > 2048) throw new Error('A bookmark in the backup is invalid.');
      let parsed;
      try { parsed = new URL(item.url); } catch (_) { throw new Error('A bookmark in the backup has an invalid address.'); }
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Only HTTP and HTTPS bookmarks can be restored.');
      return { id: backupId(item.id, 'bookmarks'), title: cleanText(item.title, 100), url: parsed.href, createdAt: backupTimestamp(item.createdAt, 'bookmarks') };
    });
    return next;
  }
  function downloadJson(value, filename) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json;charset=utf-8' }));
    const link = node('a'); link.href = url; link.download = filename;
    document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function exportToolboxBackup() {
    let notesSaved = true;
    if (noteSaveTimer) { window.clearTimeout(noteSaveTimer); noteSaveTimer = 0; notesSaved = await saveNotes(); }
    if (!window.confirm('This backup includes saved notes, checklist items, bookmarks, unsent drafts and private ticket recovery codes. Anyone with the file may be able to view ticket replies. Keep it private. Export this backup?')) return;
    const capture = () => {
      for (const key of Object.values(STORE)) {
        try {
          if (localStorage.getItem(key) !== STORE_SNAPSHOTS[key]) STORE_CONFLICTS.add(key);
        } catch (_) { STORE_CONFLICTS.add(key); }
      }
      const hasConflict = !notesSaved || !coordinated || Object.values(STORE).some(key => STORE_CONFLICTS.has(key));
      const payload = {
        format: BACKUP_FORMAT,
        schemaVersion: BACKUP_SCHEMA,
        exportedAt: new Date().toISOString(),
        data: { notes, tasks, tickets, drafts, bookmarks }
      };
      downloadJson(payload, 'curioid-toolbox-backup-' + new Date().toISOString().slice(0, 10) + '.json');
      setStatus(hasConflict
        ? 'Backup exported from this tab, but at least one list may be stale or unsaved. Keep this file as a recovery copy and reopen the Toolbox to load the latest saved data.'
        : 'Full toolbox backup exported. Keep the file private.', hasConflict ? 'warning' : 'success');
    };
    const locks = window.navigator?.locks;
    let coordinated = false;
    if (!locks || typeof locks.request !== 'function') { capture(); return; }
    storeWritePending++;
    updateToolboxStorageBusy();
    try {
      await locks.request(TOOLBOX_STORAGE_LOCK, { mode: 'shared' }, () => { coordinated = true; capture(); });
    } catch (_) { STORE_CONFLICTS.add(STORE.notes); capture(); }
    finally { storeWritePending = Math.max(0, storeWritePending - 1); updateToolboxStorageBusy(); }
  }
  async function persistImportedData(next) {
    const entries = [
      [STORE.notes, next.notes], [STORE.tasks, next.tasks], [STORE.tickets, next.tickets],
      [STORE.drafts, next.drafts], [STORE.bookmarks, next.bookmarks]
    ];
    const locks = window.navigator?.locks;
    if (!locks || typeof locks.request !== 'function') throw new Error('This browser cannot safely coordinate a Toolbox restore across tabs. No data was changed. Use a browser with Web Locks support.');
    storeWritePending++;
    updateToolboxStorageBusy();
    try {
      return await locks.request(TOOLBOX_STORAGE_LOCK, { mode: 'exclusive' }, () => {
        const previous = entries.map(([key]) => [key, localStorage.getItem(key)]);
        for (const [key, raw] of previous) {
          if (raw !== STORE_SNAPSHOTS[key]) {
            STORE_CONFLICTS.add(key);
            throw new Error('The Toolbox changed in another tab. The newer saved copy was preserved; close and reopen the Toolbox before restoring a backup.');
          }
        }
        try {
          for (const [key, value] of entries) localStorage.setItem(key, JSON.stringify(value));
          for (const [key, value] of entries) {
            const serialized = JSON.stringify(value);
            if (localStorage.getItem(key) !== serialized) throw new Error('Browser storage did not confirm the restored Toolbox data.');
          }
          for (const [key, value] of entries) {
            STORE_SNAPSHOTS[key] = JSON.stringify(value);
            STORE_CONFLICTS.delete(key);
          }
          return true;
        } catch (error) {
          let rollbackFailed = false;
          for (const [key, raw] of previous.slice().reverse()) {
            try { if (raw === null) localStorage.removeItem(key); else localStorage.setItem(key, raw); }
            catch (_) { rollbackFailed = true; }
          }
          for (const [key, raw] of previous) {
            try { if (localStorage.getItem(key) === raw) STORE_SNAPSHOTS[key] = raw; else rollbackFailed = true; }
            catch (_) { rollbackFailed = true; }
          }
          throw new Error(rollbackFailed ? 'Browser storage could not fully roll back the restore. Preserve the current browser data and inspect the saved Toolbox records before continuing.' : `Browser storage could not save the backup. Your previous toolbox data was restored. ${String(error?.message || '').slice(0, 120)}`);
        }
      });
    } finally {
      storeWritePending = Math.max(0, storeWritePending - 1);
      updateToolboxStorageBusy();
    }
  }
  async function importToolboxBackup(file) {
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) { setStatus('That backup is larger than the 5 MB safety limit.', 'error'); return; }
    try {
      const payload = JSON.parse(await file.text());
      const next = validateToolboxBackup(payload);
      const totalText = next.notes.reduce((sum, item) => sum + item.body.length, 0) + next.tickets.reduce((sum, item) => sum + item.message.length + item.replies.reduce((inner, reply) => inner + reply.body.length, 0), 0);
      if (totalText > 4 * 1024 * 1024) throw new Error('The backup exceeds the supported local text-data limit.');
      if (!window.confirm('Restore this backup and replace the current notes, checklist, bookmarks, drafts and saved tickets on this device? This cannot be undone.')) return;
      if (noteSaveTimer) { window.clearTimeout(noteSaveTimer); noteSaveTimer = 0; }
      if (notes.length && !await saveNotes()) throw new Error('The current note could not be saved safely. Export it or reopen the Toolbox before restoring another backup.');
      await persistImportedData(next);
      notes = next.notes; tasks = next.tasks; tickets = next.tickets; drafts = next.drafts; bookmarks = next.bookmarks;
      selectedNote = notes[0]?.id || '';
      if (noteSaveTimer) { window.clearTimeout(noteSaveTimer); noteSaveTimer = 0; }
      renderView();
      setStatus('Backup restored on this device.', 'success');
    } catch (error) {
      setStatus(error?.message || 'The backup could not be restored. Your existing data was not intentionally changed.', 'error');
    }
  }
  async function clearToolboxData() {
    if (!window.confirm('Delete all local CURIOID toolbox data on this device? This removes notes, checklist items, archived tickets, old recovery codes, saved email drafts and bookmarks. It does not delete copies saved elsewhere or emails already sent. Export a backup first if you may need it.')) return;
    if (noteSaveTimer) { window.clearTimeout(noteSaveTimer); noteSaveTimer = 0; }
    const locks = window.navigator?.locks;
    if (!locks || typeof locks.request !== 'function') { setStatus('This browser cannot safely coordinate Toolbox deletion across tabs. No data was changed.', 'error'); return; }
    storeWritePending++;
    updateToolboxStorageBusy();
    try {
      await locks.request(TOOLBOX_STORAGE_LOCK, { mode: 'exclusive' }, () => {
        const keys = Object.values(STORE);
        const previous = keys.map(key => [key, localStorage.getItem(key)]);
        for (const [key, raw] of previous) {
          if (raw !== STORE_SNAPSHOTS[key]) {
            STORE_CONFLICTS.add(key);
            throw new Error('The Toolbox changed in another tab. The newer saved copy was preserved; reload before deleting it.');
          }
        }
        try {
          for (const key of keys) localStorage.removeItem(key);
          if (keys.some(key => localStorage.getItem(key) !== null)) throw new Error('Browser storage did not confirm deletion of every Toolbox list.');
          for (const key of keys) { STORE_SNAPSHOTS[key] = null; STORE_CONFLICTS.delete(key); }
        } catch (error) {
          let rollbackFailed = false;
          for (const [key, raw] of previous.slice().reverse()) {
            try { if (raw === null) localStorage.removeItem(key); else localStorage.setItem(key, raw); } catch (_) { rollbackFailed = true; }
          }
          for (const [key, raw] of previous) {
            try { if (localStorage.getItem(key) === raw) STORE_SNAPSHOTS[key] = raw; else rollbackFailed = true; } catch (_) { rollbackFailed = true; }
          }
          throw new Error(rollbackFailed ? 'Toolbox deletion was incomplete and rollback could not be verified. Preserve your browser data and inspect it before continuing.' : `The browser could not delete all Toolbox data. The previous copies were restored. ${String(error?.message || '').slice(0, 100)}`);
        }
      });
      notes = []; tasks = []; tickets = []; drafts = []; bookmarks = []; selectedNote = '';
      renderView(); setStatus('Local toolbox data deleted from this device.', 'success');
    } catch (error) {
      setStatus(String(error?.message || 'The browser blocked Toolbox deletion. Some local data may remain.').slice(0, 240), 'error');
    } finally {
      storeWritePending = Math.max(0, storeWritePending - 1);
      updateToolboxStorageBusy();
    }
  }

  function currentNote() { return notes.find(item => item.id === selectedNote); }
  async function newNote() {
    if (notes.length >= MAX_NOTES) { setStatus('The notepad holds up to ' + MAX_NOTES + ' notes. Export or delete one first.', 'warning'); return; }
    const item = { id: randomId(), title: 'Untitled note', body: '', updatedAt: Date.now() };
    const next = [item, ...notes];
    if (!await write(STORE.notes, next)) return;
    notes = next; selectedNote = item.id; renderView();
    panel.querySelector('[data-note-field="title"]')?.focus();
  }
  async function deleteNote(id) {
    const target = notes.find(item => item.id === id);
    if (!target || !window.confirm('Delete this note from this device?')) return;
    const next = notes.filter(item => item.id !== id);
    if (!await write(STORE.notes, next)) return;
    notes = next;
    selectedNote = notes[0]?.id || '';
    renderView();
  }
  function downloadNote() {
    const item = currentNote(); if (!item) return;
    const blob = new Blob([item.title + '\n' + '='.repeat(Math.min(60, Math.max(3, item.title.length))) + '\n\n' + item.body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = node('a'); link.href = url; link.download = (item.title || 'curioid-note').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60) + '.txt';
    document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('Note exported as plain text.', 'success');
  }
  async function copyText(value, success) {
    try { await navigator.clipboard.writeText(value); setStatus(success, 'success'); }
    catch (_) { setStatus('Clipboard access was blocked by the browser. Select and copy the text manually.', 'warning'); }
  }
  function exportTicket(ticket) {
    const value = 'CURIOID archived ticket\nTicket ID: ' + ticket.id + '\nRecovery code (historical): ' + ticket.token + '\nStatus at last save: ' + ticket.status + '\nSubject: ' + ticket.subject + '\n\nThis is a local archive of a previous online ticket. The old reply service is no longer available through CURIOID. Keep this archive private.';
    copyText(value, 'Ticket ID and recovery code copied. Keep them private.');
  }
  function downloadTicket(ticket) {
    const lines = [
      'CURIOID MESSAGE DESK - ARCHIVED TICKET',
      'Ticket ID: ' + ticket.id,
      'Status: ' + ticket.status,
      'Type: ' + ticket.type,
      'Subject: ' + ticket.subject,
      'Historical recovery code: ' + ticket.token,
      '',
      'Original message:',
      ticket.message || '(Original message is available from the inbox.)',
      '',
      'Replies:',
      ...(Array.isArray(ticket.replies) ? ticket.replies.flatMap(reply => [dateLabel(reply.createdAt), reply.body || '', '']) : []),
      'This is a local archive of a previous online ticket. The old reply service is no longer available through CURIOID. Keep this archive private.'
    ];
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
    const link = node('a'); link.href = url; link.download = 'curioid-ticket-' + ticket.id.slice(0, 8) + '.txt';
    document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('Ticket recovery file exported. Keep it private.', 'success');
  }

  root.addEventListener('click', async event => {
    const target = event.target.closest('[data-action]');
    if (!target || !root.contains(target)) return;
    const action = target.dataset.action;
    if (action === 'open-field-notes') {
      closePanel(true);
      document.getElementById('openFieldNotes')?.click();
    } else if (action === 'close') {
      closePanel(true);
    } else if (action === 'tab') activateTab(target.dataset.tab);
    else if (action === 'new-note') await newNote();
    else if (action === 'select-note') { selectedNote = target.dataset.noteId; renderView(); }
    else if (action === 'delete-note') await deleteNote(target.dataset.noteId);
    else if (action === 'export-note') downloadNote();
    else if (action === 'delete-task') {
      const next = tasks.filter(task => task.id !== target.dataset.taskId);
      if (await write(STORE.tasks, next)) { tasks = next; renderView(); setStatus('Task removed.', 'success'); }
    } else if (action === 'clear-tasks') {
      const next = tasks.filter(task => !task.done);
      if (await write(STORE.tasks, next)) { tasks = next; renderView(); setStatus('Completed tasks cleared.', 'success'); }
    }
    else if (action === 'uppercase' || action === 'lowercase' || action === 'titlecase' || action === 'copy-text' || action === 'clear-text') {
      const field = panel.querySelector('[data-text-lab]'); if (!field) return;
      if (action === 'uppercase') field.value = field.value.toLocaleUpperCase();
      if (action === 'lowercase') field.value = field.value.toLocaleLowerCase();
      if (action === 'titlecase') field.value = field.value.toLocaleLowerCase().replace(/(^|[\s([{])([\p{L}\p{N}])/gu, (_, prefix, char) => prefix + char.toLocaleUpperCase());
      if (action === 'clear-text') field.value = '';
      if (action === 'copy-text') copyText(field.value, 'Text copied.');
      updateTextStats();
    } else if (action === 'save-text-note') {
      const field = panel.querySelector('[data-text-lab]');
      if (!field || !field.value.trim()) { setStatus('Add some text before saving it to Notepad.', 'warning'); return; }
      if (await saveNoteContent('Text Lab draft', field.value)) { activateTab('notes'); setStatus('Text Lab saved to Notepad.', 'success'); }
    } else if (action === 'convert-text-format') {
      const field=panel.querySelector('[data-text-lab]'),mode=panel.querySelector('[data-text-format-mode]')?.value,status=panel.querySelector('[data-text-format-status]');
      if(!field||!field.value.trim()){if(status)status.textContent='Add JSON, CSV or TSV text before converting.';return;}
      if(field.value.length>MAX_NOTE_CHARS){if(status)status.textContent=`Text Lab is limited to ${MAX_NOTE_CHARS.toLocaleString()} characters. Use the full Format Bench for larger inputs.`;return;}
      const original=field.value;target.disabled=true;target.setAttribute('aria-busy','true');if(status)status.textContent='Converting locally with the shared Format Bench…';
      try{
        const convert=window.CurioidWorkshop?.convert;if(typeof convert!=='function')throw new Error('The shared Format Bench service is unavailable.');
        const result=await convert(original,mode||'json-pretty');
        if(field.value!==original)throw new Error('The scratchpad changed while conversion was running. The newer text was preserved and the conversion result was not applied.');
        if(typeof result?.output!=='string')throw new Error('The Format Bench returned an invalid result. The original text was preserved.');
        if(result.output.length>MAX_NOTE_CHARS)throw new Error(`The converted result exceeds Text Lab’s ${MAX_NOTE_CHARS.toLocaleString()} character limit. Use the full Format Bench to export a larger result.`);
        field.value=result.output;updateTextStats();if(status)status.textContent=`Converted locally · ${result.inputBytes.toLocaleString()} input bytes → ${result.outputBytes.toLocaleString()} output bytes (${result.mediaType}). Review the result before saving.`;setStatus('Text converted locally with Format Bench.','success');
      }catch(error){if(status)status.textContent=String(error?.message||'Format conversion failed.').slice(0,240);setStatus('Format Bench could not apply the conversion. Your previous text was preserved.','warning');}
      finally{target.disabled=false;target.removeAttribute('aria-busy');}
    } else if (action === 'speak-text') {
      const field=panel.querySelector('[data-text-lab]'),output=panel.querySelector('[data-text-speech-status]'),stop=panel.querySelector('[data-action="stop-text-speech"]');
      const value=String(field?.value||'').trim();
      if(!value){setStatus('Add text before reading it aloud.','warning');return;}
      if(value.length>5000){setStatus('Read-aloud is limited to 5,000 characters. Shorten the draft first.','warning');return;}
      try{
        const speech=getToolboxSpeechQueue();
        if(!speech.supported){if(output)output.textContent='This browser does not provide speech synthesis.';setStatus('Speech output is unavailable in this browser.','warning');return;}
        const started=speech.speak(value,{lang:'en-US',rate:1,localOnly:true});
        if(stop)stop.disabled=!started;
        if(!started&&output)output.textContent='Read-aloud could not be started.';
      }catch(error){if(output)output.textContent=String(error?.message||error).slice(0,180);setStatus('Read-aloud is unavailable.','warning');}
    } else if (action === 'stop-text-speech') {
      toolboxSpeechQueue?.stop(true);const stop=panel.querySelector('[data-action="stop-text-speech"]');if(stop)stop.disabled=true;
    } else if (action === 'analyze-word-text') {
      const field=panel.querySelector('[data-text-lab]'),host=panel.querySelector('[data-word-report]');
      if(!field||!host||!field.value.trim()){setStatus('Add some text before running word analysis.','warning');return;}
      target.disabled=true;target.setAttribute('aria-busy','true');host.textContent='Loading the local pronunciation register and analyzing up to 10,000 characters…';
      try{
        const ensure=window.CurioidWordServices?.ensure;if(typeof ensure!=='function')throw new Error('The shared local word service is unavailable.');
        const tools=await ensure(),analysis=tools.analyzeText(field.value),fragment=document.createDocumentFragment();
        const summary=node('p','vt-word-summary',`${analysis.knownCount}/${analysis.tokenCount} English words matched · ${analysis.syllableCount} matched syllables · ${analysis.unknownWordCount} unmatched`);
        const metrics=node('div','vt-word-result-grid');
        for(const [label,value] of [['Matched',`${analysis.knownCount}/${analysis.tokenCount}`],['Syllables',analysis.syllableCount],['Alliteration groups',analysis.alliteration.length],['End-rhyme pairs',analysis.endRhymes.length]]){const card=node('div','vt-word-result-card');card.append(node('small','',label),node('b','',String(value)));metrics.append(card);}
        fragment.append(summary,metrics);
        const addGroups=(title,groups)=>{const section=node('div','vt-word-groups');section.append(node('b','',title));if(!groups.length)section.append(node('p','vt-word-muted','No repeated sound pattern found in the matched words.'));else for(const group of groups.slice(0,4))section.append(node('p','',group.words.slice(0,8).join(' · ')));fragment.append(section);};
        addGroups('ALLITERATION',analysis.alliteration);addGroups('ASSONANCE',analysis.assonance);
        const rhymeLines=analysis.endRhymes.map(group=>group.words.join(' ↔ '));
        const rhymeSection=node('div','vt-word-groups');rhymeSection.append(node('b','','LINE-END RHYMES'));
        rhymeSection.append(node('p','',rhymeLines.length?rhymeLines.slice(0,5).join(' · '):'No repeated phonetic line-ending groups found.'));fragment.append(rhymeSection);
        const unmatched=node('p','vt-word-muted',analysis.unknownWords.length?`Unmatched sample: ${analysis.unknownWords.slice(0,18).join(', ')}${analysis.unknownWordsTruncated?'…':''}. These may be proper names, specialist terms, inflections or words outside this US-English register.`:'Every analyzed English token matched the pronunciation register.');fragment.append(unmatched);
        if(analysis.truncated)fragment.append(node('p','vt-word-limit',`Partial analysis: ${analysis.truncationReasons.join(', ')} limit reached. Maximums: ${analysis.limits.characters.toLocaleString()} characters, ${analysis.limits.tokens.toLocaleString()} tokens, ${analysis.limits.lines} lines.`));
        host.replaceChildren(fragment);setStatus(`Local word analysis complete: ${analysis.knownCount} pronunciation matches.`,'success');
      }catch(error){host.textContent=`Word analysis could not run: ${String(error?.message||error).slice(0,220)}`;setStatus('The local word register is unavailable. Your draft was not changed.','warning');}
      finally{target.disabled=false;target.removeAttribute('aria-busy');}
    } else if (action === 'lookup-word') {
      const input=panel.querySelector('[data-word-lookup]'),host=panel.querySelector('[data-word-lookup-result]'),word=String(input?.value||'').trim();
      if(!host||!word){setStatus('Enter one English word to look up.','warning');return;}
      target.disabled=true;target.setAttribute('aria-busy','true');host.textContent='Looking up the local pronunciation…';
      try{
        const ensure=window.CurioidWordServices?.ensure;if(typeof ensure!=='function')throw new Error('The shared local word service is unavailable.');
        const tools=await ensure(),info=tools.lookup(word);host.replaceChildren();
        if(!info){host.append(node('p','vt-word-muted',`“${word.slice(0,64)}” has no entry in this US-English pronunciation register. It may still be a valid name, specialist term or regional form.`));return;}
        const line=node('div','vt-word-lookup-line');line.append(node('b','',info.word),node('strong','vt-word-ipa',info.ipa||'Pronunciation unavailable'));
        const details=node('p','vt-word-muted',`${info.syllables} syllable(s) · stress ${info.stress||'not marked'} · ${info.ipaDialect}`);
        const copy=button('Copy IPA','copy-word-ipa','vt-button vt-button-secondary vt-button-small');copy.dataset.ipa=info.ipa||'';
        const sounds=button('Find rhymes & alliterations','word-sound-links','vt-button vt-button-secondary vt-button-small');sounds.dataset.word=info.word;
        host.append(line,details,copy,sounds);
      }catch(error){host.textContent=`Lookup failed: ${String(error?.message||error).slice(0,220)}`;setStatus('The local pronunciation lookup failed.','warning');}
      finally{target.disabled=false;target.removeAttribute('aria-busy');}
    } else if (action === 'word-sound-links') {
      const host=panel.querySelector('[data-word-lookup-result]'),word=String(target.dataset.word||'');if(!host||!word)return;
      target.disabled=true;target.textContent='Building sound index…';
      try{const tools=await window.CurioidWordServices.ensure(),[rhymes,alliterations]=await Promise.all([tools.rhymes(word,8),tools.alliterations(word,8)]);const result=node('div','vt-word-sound-result');result.append(node('p','',`RHYMES: ${rhymes.length?rhymes.join(' · '):'None found.'}`),node('p','',`ALLITERATIONS: ${alliterations.length?alliterations.join(' · '):'None found.'}`));host.append(result);}
      catch(error){host.append(node('p','vt-word-muted',`Sound suggestions unavailable: ${String(error?.message||error).slice(0,180)}`));}
      finally{target.disabled=false;target.textContent='Find rhymes & alliterations';}
    } else if (action === 'copy-word-ipa') {
      copyText(target.dataset.ipa||'','IPA copied.');
    } else if (action === 'copy-ticket') {
      const ticket = tickets.find(item => item.id === target.dataset.ticketId); if (ticket) exportTicket(ticket);
    } else if (action === 'export-ticket') {
      const ticket = tickets.find(item => item.id === target.dataset.ticketId); if (ticket) downloadTicket(ticket);
    } else if (action === 'random-palette') {
      const choices = PALETTES.filter(item => item.name !== currentPalette.name);
      currentPalette = randomFrom(choices.length ? choices : PALETTES); renderView();
      setStatus('New palette ready.', 'success');
    } else if (action === 'copy-palette') {
      copyText(currentPalette.name + '\n' + currentPalette.colors.join(' '), 'Palette HEX values copied.');
    } else if (action === 'copy-color') {
      copyText(target.dataset.color || '', 'Colour copied.');
    } else if (action === 'save-palette-note') {
      const content = currentPalette.name + '\n' + currentPalette.colors.join('\n');
      if (await saveNoteContent('Palette · ' + currentPalette.name, content)) { activateTab('notes'); setStatus('Palette saved to Notepad.', 'success'); }
    } else if (action === 'generate-prompt') {
      currentPrompt = makePrompt(); renderView(); setStatus('A fresh prompt is ready.', 'success');
    } else if (action === 'copy-prompt') {
      copyText(currentPrompt, 'Creative prompt copied.');
    } else if (action === 'save-prompt-note') {
      if (await saveNoteContent('Creative prompt', currentPrompt)) { activateTab('notes'); setStatus('Prompt saved to Notepad.', 'success'); }
    } else if (action === 'delete-bookmark') {
      const next = bookmarks.filter(item => item.id !== target.dataset.bookmarkId);
      if (await write(STORE.bookmarks, next)) { bookmarks = next; renderView(); setStatus('Bookmark removed from this device.', 'success'); }
    } else if (action === 'export-bookmarks') {
      const blob = new Blob([JSON.stringify({ format: 'curioid-bookmarks', version: 1, bookmarks }, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob); const link = node('a'); link.href = url; link.download = 'curioid-bookmarks.json';
      document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus('Bookmarks exported as JSON.', 'success');
    } else if (action === 'export-backup') await exportToolboxBackup();
    else if (action === 'import-backup') panel.querySelector('[data-action="import-file"]')?.click();
    else if (action === 'clear-toolbox-data') clearToolboxData();
    else if (action === 'save-email-draft') {
      const payload = readEmailPayload(panel.querySelector('[data-form="prepare-email"]'));
      if (payload) await saveDraft(payload);
    } else if (action === 'load-email-draft') {
      const draft = drafts.find(item => item.id === target.dataset.draftId);
      const form = panel.querySelector('[data-form="prepare-email"]');
      if (draft && form) {
        form.elements.type.value = draft.type; form.elements.subject.value = draft.subject; form.elements.message.value = draft.message;
        emailFormState = { type: draft.type, subject: draft.subject, message: draft.message };
        preparedEmail = null; const ready = panel.querySelector('[data-email-ready]'); if (ready) ready.hidden = true;
        setStatus('Draft loaded. Prepare the email when you are ready.', 'success');
      }
    } else if (action === 'delete-email-draft') {
      const next = drafts.filter(item => item.id !== target.dataset.draftId);
      if (await write(STORE.drafts, next)) { drafts = next; renderView(); setStatus('Draft deleted from this device.', 'success'); }
      else setStatus('The draft could not be deleted from browser storage.', 'error');
    } else if (action === 'copy-email-draft') {
      copyPreparedEmail();
    } else if (action === 'open-email') {
      setStatus('Your email app should open with this draft. Review it and press Send there; CURIOID cannot confirm delivery.', 'success');
    }
  });
  root.addEventListener('submit', async event => {
    const form = event.target.closest('form[data-form]'); if (!form) return;
    event.preventDefault();
    if (form.dataset.form === 'prepare-email') {
      const payload = readEmailPayload(form); if (!payload) return;
      preparedEmail = buildEmailDraft(payload);
      const ready = panel.querySelector('[data-email-ready]');
      const open = ready?.querySelector('[data-action="open-email"]');
      const fallback = ready?.querySelector('.vt-email-fallback');
      const mailLinkIsShortEnough = preparedEmail.uri.length <= 1800;
      if (open) { open.href = preparedEmail.uri; open.hidden = !mailLinkIsShortEnough; }
      if (fallback) {
        fallback.value = mailLinkIsShortEnough ? '' : preparedEmail.copyText;
        fallback.hidden = mailLinkIsShortEnough;
      }
      if (ready) ready.hidden = false;
      setStatus(mailLinkIsShortEnough
        ? 'Email draft prepared. Nothing has been sent yet.'
        : 'This message is too long for a reliable email-app link. Copy the full draft and paste it into your email app.',
        mailLinkIsShortEnough ? 'success' : 'warning');
    } else if (form.dataset.form === 'add-task') {
      const value = cleanText(form.elements.task.value, 140);
      if (!value) return;
      if (tasks.length >= MAX_TASKS) { setStatus('The checklist holds up to ' + MAX_TASKS + ' items.', 'warning'); return; }
      const next = [{ id: randomId(), text: value, done: false, createdAt: Date.now() }, ...tasks];
      if (await write(STORE.tasks, next)) { tasks = next; renderView(); }
      else setStatus('The task was not added because the saved checklist changed elsewhere or storage is unavailable.', 'error');
    } else if (form.dataset.form === 'add-bookmark') {
      const title = cleanText(form.elements.title.value, 100);
      const rawUrl = cleanText(form.elements.url.value, 2048);
      let parsed;
      try { parsed = new URL(rawUrl); } catch (_) { setStatus('Enter a valid website address.', 'warning'); return; }
      if (!title || !['http:', 'https:'].includes(parsed.protocol)) { setStatus('Bookmarks must have a title and an HTTP or HTTPS address.', 'warning'); return; }
      if (bookmarks.length >= MAX_BOOKMARKS) { setStatus('The bookmark shelf holds up to ' + MAX_BOOKMARKS + ' links. Export or remove one first.', 'warning'); return; }
      if (bookmarks.some(item => item.url === parsed.href)) { setStatus('That address is already on your shelf.', 'warning'); return; }
      const next = [{ id: randomId(), title, url: parsed.href, createdAt: Date.now() }, ...bookmarks];
      if (!await write(STORE.bookmarks, next)) { setStatus('The bookmark could not be saved. The previous saved copy was preserved.', 'error'); return; }
      bookmarks = next; renderView(); setStatus('Bookmark saved on this device.', 'success');
    }
  });
  root.addEventListener('change', async event => {
    const target = event.target;
    if (target.closest('[data-form="prepare-email"]')) {
      if (target.name === 'type' || target.name === 'subject' || target.name === 'message') emailFormState[target.name] = target.value;
      preparedEmail = null;
      const ready = panel.querySelector('[data-email-ready]');
      if (ready) ready.hidden = true;
    }
    if (target.matches('[data-action="import-file"]')) {
      const file = target.files?.[0];
      target.value = '';
      if (file) importToolboxBackup(file);
    } else if (target.matches('[data-action="toggle-task"]')) {
      const task = tasks.find(item => item.id === target.dataset.taskId);
      if (task) {
        const next = tasks.map(item => item.id === task.id ? { ...item, done: target.checked } : item);
        if (await write(STORE.tasks, next)) { tasks = next; renderView(); }
        else renderView();
      }
    }
  });
  root.addEventListener('input', event => {
    const target = event.target;
    if (target.closest('[data-form="prepare-email"]')) {
      if (target.name === 'type' || target.name === 'subject' || target.name === 'message') emailFormState[target.name] = target.value;
      preparedEmail = null;
      const ready = panel.querySelector('[data-email-ready]');
      if (ready) ready.hidden = true;
    }
    if (target.matches('[data-note-field]')) {
      const item = currentNote(); if (!item) return;
      if (target.dataset.noteField === 'title') item.title = cleanText(target.value, 80) || 'Untitled note';
      else item.body = String(target.value).slice(0, MAX_NOTE_CHARS);
      item.updatedAt = Date.now();
      const label = panel.querySelector('.vt-note-editor .vt-footnote');
      if (label) label.textContent = item.body.length + ' characters · saving…';
      if (noteSaveTimer) window.clearTimeout(noteSaveTimer);
      noteSaveTimer = window.setTimeout(() => {
        noteSaveTimer = 0;
        void (async () => {
          const saved = await saveNotes();
          const fresh = panel.querySelector('.vt-note-editor .vt-footnote');
          if (fresh) fresh.textContent = item.body.length + (saved ? ' characters · saved' : ' characters · not saved - copy your text before reloading');
          const selectedNoteButton = panel.querySelector('.vt-note-select.is-active');
          if (selectedNoteButton) {
            selectedNoteButton.textContent = item.title;
            const deleteButton = selectedNoteButton.closest('.vt-note-item')?.querySelector('[data-action="delete-note"]');
            if (deleteButton) deleteButton.setAttribute('aria-label', 'Delete ' + (item.title || 'note'));
          }
        })().catch(error => setStatus(String(error?.message || 'The note could not be saved.'), 'error'));
      }, 350);
    } else if (target.matches('[data-text-lab]')) { toolboxSpeechQueue?.stop(false); const speechStatus=panel.querySelector('[data-text-speech-status]'); if(speechStatus)speechStatus.textContent='Draft changed. Press Read aloud again when ready.'; const stop=panel.querySelector('[data-action="stop-text-speech"]');if(stop)stop.disabled=true; updateTextStats(); }
  });
  document.addEventListener('visibilitychange', () => { if(document.hidden){toolboxSpeechQueue?.stop(false);const stop=panel.querySelector('[data-action="stop-text-speech"]');if(stop)stop.disabled=true;} });
  window.addEventListener('pagehide', () => toolboxSpeechQueue?.dispose(), { once:true });
  tabs.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = tabDefinitions.findIndex(item => item[0] === activeTab);
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? tabDefinitions.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabDefinitions.length) % tabDefinitions.length;
    const tab = tabs.querySelector('[data-tab="' + tabDefinitions[index][0] + '"]');
    activateTab(tabDefinitions[index][0]); tab?.focus();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) { event.stopPropagation(); closePanel(true); }
  });

  function updateTextStats() {
    const field = panel.querySelector('[data-text-lab]');
    const stats = panel.querySelector('.vt-text-stats');
    if (!field || !stats) return;
    const value = field.value;
    stats.replaceChildren(node('span', '', value.length + ' characters'), node('span', '', countWords(value) + ' words'), node('span', '', (value ? value.split(/\r\n|\r|\n/).length : 0) + ' lines'));
    const report=panel.querySelector('[data-word-report]');
    if(report&&report.childElementCount)report.replaceChildren(node('p','vt-word-muted','Draft changed. Run analysis again to refresh the pronunciation and sound report.'));
  }

  renderView();
})();
