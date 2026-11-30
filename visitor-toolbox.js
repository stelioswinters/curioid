(() => {
  'use strict';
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
  const read = (key, fallback) => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || 'null');
      return value == null ? fallback : value;
    } catch (_) { return fallback; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (_) { return false; }
  };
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
  const countWords = value => (String(value).trim().match(/\S+/gu) || []).length;

  let notes = read(STORE.notes, []);
  let tasks = read(STORE.tasks, []);
  let tickets = read(STORE.tickets, []);
  let drafts = read(STORE.drafts, []);
  let bookmarks = read(STORE.bookmarks, []);
  if (!Array.isArray(notes)) notes = [];
  if (!Array.isArray(tasks)) tasks = [];
  if (!Array.isArray(tickets)) tickets = [];
  if (!Array.isArray(drafts)) drafts = [];
  if (!Array.isArray(bookmarks)) bookmarks = [];
  notes = notes.filter(item => item && typeof item.id === 'string').slice(0, MAX_NOTES);
  tasks = tasks.filter(item => item && typeof item.id === 'string').slice(0, MAX_TASKS);
  tickets = tickets.filter(item => item && typeof item.id === 'string' && typeof item.token === 'string').slice(0, MAX_TICKETS);
  drafts = drafts.filter(item => item && typeof item.id === 'string').slice(0, 10);
  bookmarks = bookmarks.filter(item => item && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.url === 'string' && /^https?:\/\//i.test(item.url)).slice(0, MAX_BOOKMARKS);

  let activeTab = 'inbox';
  let selectedNote = notes[0]?.id || '';
  let noteSaveTimer = 0;
  let currentPalette = PALETTES[0];
  let currentPrompt = '';
  let preparedEmail = null;
  let emailFormState = { type: 'feedback', subject: '', message: '' };

  const root = node('div', 'visitor-toolbox-root');
  root.id = 'curioid-toolbox-root';
  const launcher = button('Tools', 'toggle', 'vt-launcher');
  launcher.setAttribute('aria-haspopup', 'dialog');
  launcher.setAttribute('aria-expanded', 'false');
  launcher.setAttribute('aria-controls', 'curioid-toolbox-panel');
  launcher.setAttribute('aria-label', 'Open CURIOID visitor toolbox');
  const launchIcon = node('span', 'vt-launch-icon', '✧');
  launchIcon.setAttribute('aria-hidden', 'true');
  launcher.prepend(launchIcon);

  const panel = node('section', 'vt-panel');
  panel.id = 'curioid-toolbox-panel';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'false');
  panel.setAttribute('aria-labelledby', 'vt-title');
  const header = node('header', 'vt-header');
  const heading = node('div', 'vt-heading');
  heading.append(node('span', 'vt-eyebrow', 'CURIOID / VISITOR TOOLS'));
  const title = node('h2', '', 'A little toolbox');
  title.id = 'vt-title';
  heading.append(title, node('p', 'vt-subtitle', 'Small useful things, ready whenever you are.'));
  const close = button('×', 'close', 'vt-close');
  close.setAttribute('aria-label', 'Close toolbox');
  header.append(heading, close);

  const tabs = node('nav', 'vt-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Toolbox mini apps');
  const tabDefinitions = [
    ['inbox', 'Message desk'], ['notes', 'Notepad'], ['tasks', 'Checklist'], ['text', 'Text lab'],
    ['palette', 'Palette'], ['prompts', 'Prompts'], ['bookmarks', 'Bookmarks'], ['about', 'About']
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
  const status = node('p', 'vt-status', 'Your mini apps work without an account.');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const body = node('div', 'vt-body');
  panel.append(header, tabs, status, body);
  root.append(launcher, panel);
  document.body.append(root);

  function setStatus(message, kind = '') {
    status.textContent = message;
    status.dataset.kind = kind;
  }
  function saveNotes() {
    if (!write(STORE.notes, notes)) setStatus('Could not save notes. Your browser storage may be full or disabled.', 'error');
    else setStatus('Saved on this device.', 'success');
  }
  function saveTasks() {
    if (!write(STORE.tasks, tasks)) setStatus('Could not save the checklist. Browser storage may be unavailable.', 'error');
    else setStatus('Checklist saved on this device.', 'success');
  }
  function saveTickets() {
    const saved = write(STORE.tickets, tickets.slice(0, MAX_TICKETS));
    if (!saved) setStatus('Ticket recovery details could not be saved. Copy your recovery code before closing this page.', 'error');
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
    wrap.append(field, stats, actions);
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
  function saveNoteContent(title, content) {
    if (notes.length >= MAX_NOTES) { setStatus('The notepad holds up to ' + MAX_NOTES + ' notes. Export or delete one first.', 'warning'); return false; }
    const item = { id: randomId(), title: cleanText(title, 80) || 'Untitled note', body: String(content || '').slice(0, MAX_NOTE_CHARS), updatedAt: Date.now() };
    notes.unshift(item); selectedNote = item.id; saveNotes();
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

  function renderView() {
    body.replaceChildren();
    if (activeTab === 'inbox') renderInbox();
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
  function saveDraft(payload) {
    const draft = { id: randomId(), type: payload.type, subject: payload.subject, message: payload.message, savedAt: Date.now() };
    const next = [draft, ...drafts].slice(0, 10);
    if (!write(STORE.drafts, next)) { setStatus('This browser could not save the draft. Copy the email text before closing this page.', 'error'); return false; }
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
  function exportToolboxBackup() {
    if (noteSaveTimer) { window.clearTimeout(noteSaveTimer); noteSaveTimer = 0; saveNotes(); }
    if (!window.confirm('This backup includes saved notes, checklist items, bookmarks, unsent drafts and private ticket recovery codes. Anyone with the file may be able to view ticket replies. Keep it private. Export this backup?')) return;
    const payload = {
      format: BACKUP_FORMAT,
      schemaVersion: BACKUP_SCHEMA,
      exportedAt: new Date().toISOString(),
      data: { notes, tasks, tickets, drafts, bookmarks }
    };
    downloadJson(payload, 'curioid-toolbox-backup-' + new Date().toISOString().slice(0, 10) + '.json');
    setStatus('Full toolbox backup exported. Keep the file private.', 'success');
  }
  function persistImportedData(next) {
    const entries = [
      [STORE.notes, next.notes], [STORE.tasks, next.tasks], [STORE.tickets, next.tickets],
      [STORE.drafts, next.drafts], [STORE.bookmarks, next.bookmarks]
    ];
    const previous = entries.map(([key]) => [key, localStorage.getItem(key)]);
    try {
      for (const [key, value] of entries) localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      let rollbackFailed = false;
      for (const [key, value] of previous.reverse()) {
        try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); }
        catch (_) { rollbackFailed = true; }
      }
      throw new Error(rollbackFailed ? 'Browser storage ran out of space and could not fully roll back. Check your saved data before continuing.' : 'Browser storage could not save the backup. Your previous toolbox data was restored.');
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
      persistImportedData(next);
      notes = next.notes; tasks = next.tasks; tickets = next.tickets; drafts = next.drafts; bookmarks = next.bookmarks;
      selectedNote = notes[0]?.id || '';
      if (noteSaveTimer) { window.clearTimeout(noteSaveTimer); noteSaveTimer = 0; }
      renderView();
      setStatus('Backup restored on this device.', 'success');
    } catch (error) {
      setStatus(error?.message || 'The backup could not be restored. Your existing data was not intentionally changed.', 'error');
    }
  }
  function clearToolboxData() {
    if (!window.confirm('Delete all local CURIOID toolbox data on this device? This removes notes, checklist items, archived tickets, old recovery codes, saved email drafts and bookmarks. It does not delete copies saved elsewhere or emails already sent. Export a backup first if you may need it.')) return;
    if (noteSaveTimer) { window.clearTimeout(noteSaveTimer); noteSaveTimer = 0; }
    try {
      for (const key of [STORE.notes, STORE.tasks, STORE.tickets, STORE.drafts, STORE.bookmarks]) localStorage.removeItem(key);
      notes = []; tasks = []; tickets = []; drafts = []; bookmarks = []; selectedNote = '';
      renderView(); setStatus('Local toolbox data deleted from this device.', 'success');
    } catch (_) {
      setStatus('The browser blocked part of the data deletion. Some local data may remain.', 'error');
    }
  }

  function currentNote() { return notes.find(item => item.id === selectedNote); }
  function newNote() {
    if (notes.length >= MAX_NOTES) { setStatus('The notepad holds up to ' + MAX_NOTES + ' notes. Export or delete one first.', 'warning'); return; }
    const item = { id: randomId(), title: 'Untitled note', body: '', updatedAt: Date.now() };
    notes.unshift(item); selectedNote = item.id; saveNotes(); renderView();
    panel.querySelector('[data-note-field="title"]')?.focus();
  }
  function deleteNote(id) {
    const target = notes.find(item => item.id === id);
    if (!target || !window.confirm('Delete this note from this device?')) return;
    notes = notes.filter(item => item.id !== id);
    selectedNote = notes[0]?.id || '';
    saveNotes(); renderView();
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

  root.addEventListener('click', event => {
    const target = event.target.closest('[data-action]');
    if (!target || !root.contains(target)) return;
    const action = target.dataset.action;
    if (action === 'toggle') {
      const open = panel.hidden; panel.hidden = !open; launcher.setAttribute('aria-expanded', String(open));
      if (open) { renderView(); close.focus(); }
    } else if (action === 'close') {
      panel.hidden = true; launcher.setAttribute('aria-expanded', 'false'); launcher.focus();
    } else if (action === 'tab') activateTab(target.dataset.tab);
    else if (action === 'new-note') newNote();
    else if (action === 'select-note') { selectedNote = target.dataset.noteId; renderView(); }
    else if (action === 'delete-note') deleteNote(target.dataset.noteId);
    else if (action === 'export-note') downloadNote();
    else if (action === 'delete-task') { tasks = tasks.filter(task => task.id !== target.dataset.taskId); saveTasks(); renderView(); }
    else if (action === 'clear-tasks') { tasks = tasks.filter(task => !task.done); saveTasks(); renderView(); }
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
      if (saveNoteContent('Text Lab draft', field.value)) { activateTab('notes'); setStatus('Text Lab saved to Notepad.', 'success'); }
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
      if (saveNoteContent('Palette · ' + currentPalette.name, content)) { activateTab('notes'); setStatus('Palette saved to Notepad.', 'success'); }
    } else if (action === 'generate-prompt') {
      currentPrompt = makePrompt(); renderView(); setStatus('A fresh prompt is ready.', 'success');
    } else if (action === 'copy-prompt') {
      copyText(currentPrompt, 'Creative prompt copied.');
    } else if (action === 'save-prompt-note') {
      if (saveNoteContent('Creative prompt', currentPrompt)) { activateTab('notes'); setStatus('Prompt saved to Notepad.', 'success'); }
    } else if (action === 'delete-bookmark') {
      bookmarks = bookmarks.filter(item => item.id !== target.dataset.bookmarkId);
      write(STORE.bookmarks, bookmarks); renderView(); setStatus('Bookmark removed from this device.', 'success');
    } else if (action === 'export-bookmarks') {
      const blob = new Blob([JSON.stringify({ format: 'curioid-bookmarks', version: 1, bookmarks }, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob); const link = node('a'); link.href = url; link.download = 'curioid-bookmarks.json';
      document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus('Bookmarks exported as JSON.', 'success');
    } else if (action === 'export-backup') exportToolboxBackup();
    else if (action === 'import-backup') panel.querySelector('[data-action="import-file"]')?.click();
    else if (action === 'clear-toolbox-data') clearToolboxData();
    else if (action === 'save-email-draft') {
      const payload = readEmailPayload(panel.querySelector('[data-form="prepare-email"]'));
      if (payload) saveDraft(payload);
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
      if (write(STORE.drafts, next)) { drafts = next; renderView(); setStatus('Draft deleted from this device.', 'success'); }
      else setStatus('The draft could not be deleted from browser storage.', 'error');
    } else if (action === 'copy-email-draft') {
      copyPreparedEmail();
    } else if (action === 'open-email') {
      setStatus('Your email app should open with this draft. Review it and press Send there; CURIOID cannot confirm delivery.', 'success');
    }
  });
  root.addEventListener('submit', event => {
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
      tasks.unshift({ id: randomId(), text: value, done: false, createdAt: Date.now() }); saveTasks(); renderView();
    } else if (form.dataset.form === 'add-bookmark') {
      const title = cleanText(form.elements.title.value, 100);
      const rawUrl = cleanText(form.elements.url.value, 2048);
      let parsed;
      try { parsed = new URL(rawUrl); } catch (_) { setStatus('Enter a valid website address.', 'warning'); return; }
      if (!title || !['http:', 'https:'].includes(parsed.protocol)) { setStatus('Bookmarks must have a title and an HTTP or HTTPS address.', 'warning'); return; }
      if (bookmarks.length >= MAX_BOOKMARKS) { setStatus('The bookmark shelf holds up to ' + MAX_BOOKMARKS + ' links. Export or remove one first.', 'warning'); return; }
      if (bookmarks.some(item => item.url === parsed.href)) { setStatus('That address is already on your shelf.', 'warning'); return; }
      bookmarks.unshift({ id: randomId(), title, url: parsed.href, createdAt: Date.now() });
      if (!write(STORE.bookmarks, bookmarks)) { bookmarks.shift(); setStatus('The bookmark could not be saved. Browser storage may be unavailable.', 'error'); return; }
      renderView(); setStatus('Bookmark saved on this device.', 'success');
    }
  });
  root.addEventListener('change', event => {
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
      if (task) { task.done = target.checked; saveTasks(); renderView(); }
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
        saveNotes();
        const fresh = panel.querySelector('.vt-note-editor .vt-footnote');
        if (fresh) fresh.textContent = item.body.length + ' characters · saved';
        const selectedNoteButton = panel.querySelector('.vt-note-select.is-active');
        if (selectedNoteButton) {
          selectedNoteButton.textContent = item.title;
          const deleteButton = selectedNoteButton.closest('.vt-note-item')?.querySelector('[data-action="delete-note"]');
          if (deleteButton) deleteButton.setAttribute('aria-label', 'Delete ' + (item.title || 'note'));
        }
      }, 350);
    } else if (target.matches('[data-text-lab]')) updateTextStats();
  });
  tabs.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = tabDefinitions.findIndex(item => item[0] === activeTab);
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? tabDefinitions.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabDefinitions.length) % tabDefinitions.length;
    const tab = tabs.querySelector('[data-tab="' + tabDefinitions[index][0] + '"]');
    activateTab(tabDefinitions[index][0]); tab?.focus();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) { panel.hidden = true; launcher.setAttribute('aria-expanded', 'false'); launcher.focus(); }
  });

  function updateTextStats() {
    const field = panel.querySelector('[data-text-lab]');
    const stats = panel.querySelector('.vt-text-stats');
    if (!field || !stats) return;
    const value = field.value;
    stats.replaceChildren(node('span', '', value.length + ' characters'), node('span', '', countWords(value) + ' words'), node('span', '', (value ? value.split(/\r\n|\r|\n/).length : 0) + ' lines'));
  }

  renderView();
})();
