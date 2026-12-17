import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue } from '../lib/storage/model.ts';
import type { Doors98ArcadeClassicsGame } from './doors98-arcade-classics-batch.ts';

export const DOORS98_ODDITIES_IDS = Object.freeze([
  'window-oracle', 'minute-bureau', 'dream-printer', 'lost-property', 'signal-post',
  'weather-ledger', 'paperclip-theatre', 'door-census', 'lost-frequency', 'moth-library',
] as const);
export type Doors98OdditiesId = typeof DOORS98_ODDITIES_IDS[number];

export interface Doors98OdditiesProgram {
  readonly id: string;
  readonly title: string;
  readonly groupTitle?: string;
  readonly roomTitle?: string;
  readonly description?: string;
  readonly migrationStatus?: string;
}
interface OddityRecord {
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
  readonly fields: Readonly<Record<string, string | number | boolean>>;
}

function required<T extends Element>(root: HTMLElement, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error('Doors98 Oddities is missing ' + selector + '.');
  return element;
}
function makeGame(
  view: HTMLElement,
  setup: (
    view: HTMLElement,
    listen: (target: EventTarget, type: string, handler: EventListener) => void,
  ) => {
    open?(): void | Promise<void>;
    close?(): void | Promise<void>;
    pause?(): void;
    resume?(): void;
    save?(): void | Promise<void>;
    dispose?(): void | Promise<void>;
  },
): Doors98ArcadeClassicsGame {
  const cleanups: (() => void)[] = [];
  let active = false;
  let paused = false;
  const listen = (target: EventTarget, type: string, handler: EventListener) => {
    const guarded: EventListener = event => { if (active && !paused) handler(event); };
    target.addEventListener(type, guarded);
    cleanups.push(() => target.removeEventListener(type, guarded));
  };
  const hooks = setup(view, listen);
  return {
    async open() { active = true; paused = false; await hooks.open?.(); },
    async close() { active = false; paused = false; await hooks.close?.(); },
    pause() { paused = true; hooks.pause?.(); },
    resume() { paused = false; hooks.resume?.(); },
    async save() { await hooks.save?.(); },
    async dispose() {
      active = false; paused = true;
      await hooks.dispose?.();
      cleanups.splice(0).forEach(cleanup => cleanup());
    },
  };
}
function validRecords(value: unknown): OddityRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is OddityRecord => {
    if (!item || typeof item !== 'object') return false;
    const record = item as Record<string, unknown>;
    return typeof record.id === 'string' && typeof record.title === 'string' &&
      typeof record.createdAt === 'string' && !!record.fields &&
      typeof record.fields === 'object' && !Array.isArray(record.fields);
  }).slice(0, 250);
}
async function loadRecords(storage: AppStorage, id: Doors98OdditiesId): Promise<OddityRecord[]> {
  return validRecords(await storage.get('oddities-' + id));
}
async function saveRecords(storage: AppStorage, id: Doors98OdditiesId, records: readonly OddityRecord[]): Promise<void> {
  const key = 'oddities-' + id;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const current = await storage.getRecord(key);
    if (await storage.compareAndPut(key, current?.updatedAt ?? null, records as unknown as JsonValue)) return;
  }
  throw new Error('Another Doors98 tab changed this list. Close and reopen the program before saving again.');
}
function downloadText(filename: string, text: string, type = 'text/plain;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = filename; anchor.hidden = true;
  document.body.append(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}
function makeRecord(title: string, fields: Record<string, string | number | boolean>): OddityRecord {
  return { id: 'item-' + crypto.randomUUID(), title: title.slice(0, 140), createdAt: new Date().toISOString(), fields };
}

export function formatDoors98Duration(start: string, end: string): { minutes: number; hours: string; label: string } {
  const parse = (value: string): number => {
    const match = /^(\d{2}):(\d{2})$/.exec(value);
    if (!match) throw new RangeError('Enter both times in HH:MM format.');
    const hours = Number(match[1]), minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) throw new RangeError('Time must be a valid 24-hour clock value.');
    return hours * 60 + minutes;
  };
  const from = parse(start), to = parse(end);
  const duration = (to - from + 1440) % 1440;
  if (duration === 0) throw new RangeError('Start and end times are identical. Use a different end time for a full-day span.');
  const hours = (duration / 60).toFixed(2);
  return { minutes: duration, hours, label: Math.floor(duration / 60) + ' h ' + (duration % 60) + ' min' };
}
export function buildDoors98OracleLayout(mode: 'focus' | 'split' | 'three', width: number, height: number): string {
  const w = Math.max(320, Math.round(width));
  const h = Math.max(240, Math.round(height));
  const safe = mode === 'focus' ? [1] : mode === 'split' ? [0.5, 0.5] : [1 / 3, 1 / 3, 1 / 3];
  return mode.toUpperCase() + ' / ' + safe.map((fraction, index) =>
    'PANE ' + (index + 1) + ' ' + Math.round(fraction * 100) + '% WIDTH / ' + w + ' × ' + h,
  ).join(' · ');
}
const DREAM_SUBJECTS = ['a lighthouse that remembers names', 'a city built inside a sleeping clock', 'a train carrying unfinished letters', 'a garden growing tiny moons', 'a museum of borrowed shadows', 'a radio tuned to tomorrow'];
const DREAM_PLACES = ['beneath a violet sea', 'inside a quiet mountain', 'at the end of an endless corridor', 'on a platform above the clouds', 'in a library with moving shelves', 'under a sky full of paper birds'];
const DREAM_DETAILS = ['every door opens onto the same room', 'the floor is warm glass', 'a small bell rings without sound', 'the map changes when nobody looks', 'a blue thread connects every object', 'the wind smells faintly of oranges'];
const DREAM_RULES = ['include no clocks', 'use only three colours', 'let the ending remain unresolved', 'make one ordinary object important', 'write in six short sentences', 'keep the tone gently hopeful'];
export function createDoors98DreamPrompt(random: () => number = Math.random): string {
  const choose = (items: readonly string[]) => items[Math.min(items.length - 1, Math.max(0, Math.floor(random() * items.length)))] || '';
  return 'DREAM SEED\n' + choose(DREAM_SUBJECTS) + ' / ' + choose(DREAM_PLACES) + '.\n' +
    choose(DREAM_DETAILS) + '.\nCONSTRAINT: ' + choose(DREAM_RULES) + '.';
}
export function summarizeDoors98Census(programs: readonly Doors98OdditiesProgram[]): {
  total: number; native: number; pending: number; groups: { name: string; total: number; native: number }[];
} {
  const groups = new Map<string, { total: number; native: number }>();
  let native = 0;
  for (const program of programs) {
    const isNative = program.migrationStatus === 'native-2.1';
    if (isNative) native += 1;
    const name = program.groupTitle || 'UNCATEGORISED';
    const entry = groups.get(name) || { total: 0, native: 0 };
    entry.total += 1;
    if (isNative) entry.native += 1;
    groups.set(name, entry);
  }
  return {
    total: programs.length, native, pending: programs.length - native,
    groups: [...groups.entries()].map(([name, value]) => ({ name, ...value })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

function createWindowOracle(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const mode = required<HTMLSelectElement>(root, '[data-oracle-mode]');
    const preview = required<HTMLElement>(root, '[data-oracle-preview]');
    const detail = required<HTMLElement>(root, '[data-oracle-detail]');
    const status = required<HTMLElement>(root, '[data-oracle-status]');
    const copy = required<HTMLButtonElement>(root, '[data-oracle-copy]');
    let last = '';
    const render = () => {
      const width = Math.max(320, root.clientWidth || window.innerWidth);
      const height = Math.max(240, Math.min(900, window.innerHeight - 200));
      const kind = mode.value === 'split' || mode.value === 'three' ? mode.value : 'focus';
      preview.replaceChildren();
      const count = kind === 'focus' ? 1 : kind === 'split' ? 2 : 3;
      for (let i = 0; i < count; i += 1) {
        const pane = document.createElement('div');
        pane.className = 'd98-oracle-pane';
        pane.textContent = 'DESKTOP PANE ' + (i + 1);
        pane.style.flexBasis = (100 / count) + '%';
        preview.append(pane);
      }
      last = buildDoors98OracleLayout(kind, width, height);
      detail.textContent = last;
      status.textContent = 'LAYOUT PREVIEW ONLY / WINDOWS ARE NOT MOVED OR RESIZED.';
    };
    listen(mode, 'change', render);
    listen(window, 'resize', render);
    listen(copy, 'click', async () => {
      try { await navigator.clipboard.writeText(last); status.textContent = 'LAYOUT DESCRIPTION COPIED.'; }
      catch { status.textContent = 'CLIPBOARD UNAVAILABLE / SELECT THE LAYOUT DESCRIPTION MANUALLY.'; }
    });
    render();
    return { open: render };
  });
}
function createMinuteBureau(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const start = required<HTMLInputElement>(root, '[data-minute-start]');
    const end = required<HTMLInputElement>(root, '[data-minute-end]');
    const result = required<HTMLElement>(root, '[data-minute-result]');
    const status = required<HTMLElement>(root, '[data-minute-status]');
    const calculate = required<HTMLButtonElement>(root, '[data-minute-calculate]');
    const copy = required<HTMLButtonElement>(root, '[data-minute-copy]');
    let report = '';
    const run = () => {
      try {
        const duration = formatDoors98Duration(start.value, end.value);
        report = 'TIME WINDOW\n' + start.value + ' → ' + end.value + '\nDURATION ' + duration.label +
          '\nDECIMAL HOURS ' + duration.hours + '\nTOTAL MINUTES ' + duration.minutes;
        result.textContent = report;
        status.textContent = duration.minutes > 8 * 60 ? 'LONG WINDOW / CHECK THE START AND END TIMES.' : 'CALCULATION READY.';
      } catch (error) {
        report = ''; result.textContent = '';
        status.textContent = String((error as Error).message || error).slice(0, 180);
      }
    };
    listen(calculate, 'click', run);
    listen(start, 'change', run);
    listen(end, 'change', run);
    listen(copy, 'click', async () => {
      if (!report) return;
      try { await navigator.clipboard.writeText(report); status.textContent = 'DURATION REPORT COPIED.'; }
      catch { status.textContent = 'CLIPBOARD UNAVAILABLE / SELECT THE REPORT TO COPY.'; }
    });
    run();
    return {};
  });
}
function createDreamPrinter(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const output = required<HTMLTextAreaElement>(root, '[data-dream-output]');
    const status = required<HTMLElement>(root, '[data-dream-status]');
    const generate = required<HTMLButtonElement>(root, '[data-dream-generate]');
    const save = required<HTMLButtonElement>(root, '[data-dream-save]');
    const exportButton = required<HTMLButtonElement>(root, '[data-dream-export]');
    const list = required<HTMLElement>(root, '[data-dream-list]');
    let records: OddityRecord[] = [];
    const render = () => {
      list.replaceChildren();
      for (const record of records.slice().reverse().slice(0, 30)) {
        const row = document.createElement('div'); row.className = 'd98-oddity-item';
        const title = document.createElement('strong'); title.textContent = record.title;
        const text = document.createElement('p'); text.textContent = String(record.fields.prompt || '');
        row.append(title, text); list.append(row);
      }
      exportButton.disabled = records.length === 0;
    };
    listen(generate, 'click', () => { output.value = createDoors98DreamPrompt(); status.textContent = 'NEW DREAM SEED GENERATED / EDIT IT BEFORE SAVING.'; });
    listen(save, 'click', async () => {
      const prompt = output.value.trim();
      if (!prompt) { status.textContent = 'GENERATE OR WRITE A DREAM SEED FIRST.'; return; }
      if (records.length >= 100) { status.textContent = 'DREAM ARCHIVE LIMIT / EXPORT OR REMOVE OLD ENTRIES.'; return; }
      try {
        const record = makeRecord('Dream ' + new Date().toLocaleString(), { prompt });
        const next = [...records, record];
        await saveRecords(storage, 'dream-printer', next);
        records = next; render(); status.textContent = 'DREAM SEED SAVED LOCALLY.';
      } catch (error) { status.textContent = 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 140); }
    });
    listen(exportButton, 'click', () => downloadText('doors98-dream-archive.txt',
      records.map(item => item.title + '\n\n' + String(item.fields.prompt || '')).join('\n\n---\n\n')));
    return { async open() { records = await loadRecords(storage, 'dream-printer'); render(); status.textContent = records.length + ' LOCAL DREAM SEED(S) SAVED.'; } };
  });
}
function createLostProperty(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const form = required<HTMLFormElement>(root, '[data-lost-form]');
    const list = required<HTMLElement>(root, '[data-lost-list]');
    const status = required<HTMLElement>(root, '[data-lost-status]');
    const count = required<HTMLElement>(root, '[data-lost-count]');
    let records: OddityRecord[] = [];
    const render = () => {
      list.replaceChildren();
      for (const item of records) {
        const card = document.createElement('article'); card.className = 'd98-oddity-item';
        const title = document.createElement('strong'); title.textContent = item.title;
        const meta = document.createElement('small'); meta.textContent = String(item.fields.location || 'UNKNOWN LOCATION') + ' / ' + String(item.fields.date || '') + ' / ' + String(item.fields.status || 'FOUND');
        const detail = document.createElement('p'); detail.textContent = String(item.fields.detail || '');
        const toggle = document.createElement('button'); toggle.type = 'button'; toggle.dataset.lostToggle = item.id;
        toggle.textContent = item.fields.status === 'Returned' ? 'MARK UNCLAIMED' : 'MARK RETURNED';
        card.append(title, meta, detail, toggle); list.append(card);
      }
      count.textContent = records.length + ' ITEM(S) IN THIS LOCAL REGISTER.';
    };
    listen(form, 'submit', async event => {
      event.preventDefault();
      const data = new FormData(form);
      const name = String(data.get('name') || '').trim();
      if (!name) { status.textContent = 'ITEM NAME REQUIRED.'; return; }
      if (records.length >= 200) { status.textContent = 'REGISTER FULL / EXPORT OR REMOVE OLD ITEMS.'; return; }
      const record = makeRecord(name, {
        location: String(data.get('location') || '').trim().slice(0, 120),
        date: String(data.get('date') || ''),
        detail: String(data.get('detail') || '').trim().slice(0, 800),
        status: 'Unclaimed',
      });
      try {
        const next = [...records, record];
        await saveRecords(storage, 'lost-property', next);
        records = next; form.reset(); render(); status.textContent = 'FOUND ITEM RECORDED LOCALLY.';
      } catch (error) { status.textContent = 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 140); }
    });
    listen(list, 'click', async event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-lost-toggle]') : null;
      const item = records.find(record => record.id === button?.dataset.lostToggle);
      if (!item || !button) return;
      const next = records.map(record => record.id === item.id ? {
        ...record, fields: { ...record.fields, status: item.fields.status === 'Returned' ? 'Unclaimed' : 'Returned' },
      } : record);
      try { await saveRecords(storage, 'lost-property', next); records = next; render(); status.textContent = 'ITEM STATUS UPDATED.'; }
      catch (error) { status.textContent = 'UPDATE FAILED / ' + String((error as Error).message || error).slice(0, 140); }
    });
    return { async open() { records = await loadRecords(storage, 'lost-property'); render(); }, async save() { await saveRecords(storage, 'lost-property', records); } };
  });
}
function createSignalPost(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const form = required<HTMLFormElement>(root, '[data-signal-form]');
    const list = required<HTMLElement>(root, '[data-signal-list]');
    const status = required<HTMLElement>(root, '[data-signal-status]');
    let records: OddityRecord[] = [];
    const render = () => {
      list.replaceChildren();
      for (const item of records.slice().reverse()) {
        const article = document.createElement('article'); article.className = 'd98-oddity-item';
        const title = document.createElement('strong'); title.textContent = item.title;
        const meta = document.createElement('small'); meta.textContent = String(item.fields.priority || 'NORMAL') + ' / ' + new Date(item.createdAt).toLocaleString();
        const body = document.createElement('p'); body.textContent = String(item.fields.message || '');
        article.append(title, meta, body); list.append(article);
      }
    };
    listen(form, 'submit', async event => {
      event.preventDefault();
      const data = new FormData(form);
      const title = String(data.get('title') || '').trim();
      const message = String(data.get('message') || '').trim();
      if (!title || !message) { status.textContent = 'SUBJECT AND MESSAGE ARE REQUIRED.'; return; }
      if (records.length >= 120) { status.textContent = 'LOCAL BULLETIN IS FULL / EXPORT BEFORE CLEARING.'; return; }
      const record = makeRecord(title, { message: message.slice(0, 4000), priority: String(data.get('priority') || 'NORMAL') });
      try {
        const next = [...records, record]; await saveRecords(storage, 'signal-post', next);
        records = next; render(); form.reset(); status.textContent = 'POST SAVED TO THIS DEVICE ONLY / NOT TRANSMITTED.';
      } catch (error) { status.textContent = 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 140); }
    });
    return { async open() { records = await loadRecords(storage, 'signal-post'); render(); status.textContent = records.length + ' LOCAL POST(S) / NO NETWORK DELIVERY.'; } };
  });
}
const WEATHER_SKIES = ['CLEAR', 'CLOUD VEIL', 'SOFT RAIN', 'ELECTRIC DUSK', 'MIST', 'PAPER SNOW'];
const WEATHER_WIND = ['STILL', 'NORTH WINDOW', 'GENTLE WEST', 'RESTLESS EAST', 'SOUTHERN BREEZE'];
function createWeatherLedger(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const sky = required<HTMLSelectElement>(root, '[data-weather-sky]');
    const temperature = required<HTMLInputElement>(root, '[data-weather-temp]');
    const wind = required<HTMLSelectElement>(root, '[data-weather-wind]');
    const note = required<HTMLInputElement>(root, '[data-weather-note]');
    const report = required<HTMLElement>(root, '[data-weather-report]');
    const status = required<HTMLElement>(root, '[data-weather-status]');
    const generate = required<HTMLButtonElement>(root, '[data-weather-generate]');
    const save = required<HTMLButtonElement>(root, '[data-weather-save]');
    const list = required<HTMLElement>(root, '[data-weather-list]');
    let records: OddityRecord[] = [];
    const build = () => {
      const celsius = Number(temperature.value);
      if (!Number.isFinite(celsius) || celsius < -60 || celsius > 60) throw new RangeError('Set a fictional temperature between −60°C and 60°C.');
      return 'FICTIONAL WEATHER / ' + new Date().toLocaleString() + '\n' +
        sky.value + ' / ' + celsius + '°C / ' + wind.value + '\n' +
        (note.value.trim() ? 'OBSERVATION: ' + note.value.trim().slice(0, 160) : 'OBSERVATION: The sky keeps its own counsel.');
    };
    const render = () => {
      list.replaceChildren();
      for (const record of records.slice().reverse().slice(0, 30)) {
        const item = document.createElement('div'); item.className = 'd98-oddity-item';
        const title = document.createElement('strong'); title.textContent = record.title;
        const text = document.createElement('p'); text.textContent = String(record.fields.report || '');
        item.append(title, text); list.append(item);
      }
    };
    listen(generate, 'click', () => { try { report.textContent = build(); status.textContent = 'FICTIONAL OBSERVATION GENERATED.'; } catch (error) { report.textContent = ''; status.textContent = String((error as Error).message || error); } });
    listen(save, 'click', async () => {
      const text = report.textContent || '';
      if (!text) { status.textContent = 'GENERATE A WEATHER OBSERVATION FIRST.'; return; }
      if (records.length >= 120) { status.textContent = 'LEDGER FULL / EXPORT OLD OBSERVATIONS FIRST.'; return; }
      const record = makeRecord('Observation ' + new Date().toLocaleString(), { report: text });
      try { const next = [...records, record]; await saveRecords(storage, 'weather-ledger', next); records = next; render(); status.textContent = 'FICTIONAL OBSERVATION SAVED LOCALLY.'; }
      catch (error) { status.textContent = 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 140); }
    });
    return { async open() { records = await loadRecords(storage, 'weather-ledger'); render(); status.textContent = 'SIMULATED WEATHER ONLY / ' + records.length + ' SAVED OBSERVATION(S).'; } };
  });
}
function createPaperclipTheatre(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const canvas = required<HTMLCanvasElement>(root, '[data-paperclip-canvas]');
    const mode = required<HTMLSelectElement>(root, '[data-paperclip-mode]');
    const start = required<HTMLButtonElement>(root, '[data-paperclip-start]');
    const stopButton = required<HTMLButtonElement>(root, '[data-paperclip-stop]');
    const status = required<HTMLElement>(root, '[data-paperclip-status]');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Paperclip Theatre drawing surface is unavailable.');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, running = false, paused = false, startedAt = 0;
    const paint = (time = 0) => {
      const width = Math.max(320, canvas.clientWidth || 640), height = 260;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.fillStyle = '#0a1512'; context.fillRect(0, 0, width, height);
      const elapsed = (time - startedAt) / 1000;
      for (let i = 0; i < 9; i += 1) {
        const x = width * (0.12 + i * 0.095);
        const y = height * (0.48 + Math.sin(elapsed * (0.4 + i * 0.04) + i) * (mode.value === 'parade' ? 40 : 18));
        const angle = elapsed * (mode.value === 'parade' ? 0.55 : 0.12) + i * 0.4;
        context.save(); context.translate(x, y); context.rotate(angle);
        context.strokeStyle = i % 3 === 0 ? '#e5c27b' : i % 3 === 1 ? '#83b6a1' : '#a9a0d4';
        context.lineWidth = 3; context.beginPath();
        context.moveTo(-14, -20); context.bezierCurveTo(-30, -34, -26, 18, 0, 18);
        context.bezierCurveTo(26, 18, 30, -34, 14, -20); context.stroke();
        context.restore();
      }
      if (running && !paused && !reduced.matches) frame = requestAnimationFrame(paint);
    };
    const halt = (message: string) => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0; running = false; paused = false; paint(performance.now()); status.textContent = message;
    };
    listen(start, 'click', () => {
      if (reduced.matches) { paint(performance.now()); status.textContent = 'REDUCED MOTION / STATIC CAST DISPLAYED.'; return; }
      running = true; paused = false; startedAt = performance.now(); status.textContent = 'THE PAPERCLIPS ARE ON STAGE.'; frame = requestAnimationFrame(paint);
    });
    listen(stopButton, 'click', () => halt('CURTAIN / ANIMATION STOPPED.'));
    listen(mode, 'change', () => paint(performance.now()));
    listen(reduced, 'change', () => { if (reduced.matches && running) halt('REDUCED MOTION / STATIC CAST DISPLAYED.'); });
    return {
      open() { paint(performance.now()); status.textContent = reduced.matches ? 'REDUCED MOTION / STATIC CAST.' : 'READY / START THE PERFORMANCE WHEN YOU CHOOSE.'; },
      close() { halt('CURTAIN / ANIMATION STOPPED.'); },
      pause() { paused = true; if (frame) cancelAnimationFrame(frame); frame = 0; status.textContent = 'PERFORMANCE PAUSED.'; },
      resume() { if (paused && !reduced.matches) { paused = false; frame = requestAnimationFrame(paint); } },
      dispose() { halt('THEATRE CLOSED.'); },
    };
  });
}
function createDoorCensus(view: HTMLElement, programs: readonly Doors98OdditiesProgram[]): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const query = required<HTMLInputElement>(root, '[data-census-search]');
    const overview = required<HTMLElement>(root, '[data-census-overview]');
    const groups = required<HTMLElement>(root, '[data-census-groups]');
    const list = required<HTMLElement>(root, '[data-census-list]');
    const status = required<HTMLElement>(root, '[data-census-status]');
    const render = () => {
      const summary = summarizeDoors98Census(programs);
      overview.replaceChildren();
      for (const [label, value] of [['CATALOGUE', summary.total], ['NATIVE 2.1', summary.native], ['PENDING', summary.pending]] as const) {
        const card = document.createElement('div'); card.className = 'd98-census-card';
        const number = document.createElement('strong'); number.textContent = String(value);
        const caption = document.createElement('small'); caption.textContent = label;
        card.append(number, caption); overview.append(card);
      }
      groups.replaceChildren();
      for (const group of summary.groups) {
        const row = document.createElement('div'); row.className = 'd98-census-group';
        const name = document.createElement('strong'); name.textContent = group.name;
        const count = document.createElement('span'); count.textContent = group.native + ' / ' + group.total + ' NATIVE';
        row.append(name, count); groups.append(row);
      }
      const term = query.value.trim().toLowerCase();
      const filtered = programs.filter(program =>
        (program.title + ' ' + program.id + ' ' + (program.groupTitle || '') + ' ' + (program.roomTitle || '')).toLowerCase().includes(term),
      ).slice(0, 100);
      list.replaceChildren();
      for (const program of filtered) {
        const row = document.createElement('div'); row.className = 'd98-oddity-item';
        const name = document.createElement('strong'); name.textContent = program.title;
        const meta = document.createElement('small'); meta.textContent = program.groupTitle + ' / ' + program.roomTitle + ' / ' + (program.migrationStatus === 'native-2.1' ? 'NATIVE' : 'MIGRATION PENDING');
        row.append(name, meta); list.append(row);
      }
      status.textContent = filtered.length + ' MATCHING ENTRIES / COUNTS COME FROM THE 186-ITEM CATALOGUE.';
    };
    listen(query, 'input', render);
    render();
    return { open: render };
  });
}
function createLostFrequency(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const canvas = required<HTMLCanvasElement>(root, '[data-frequency-canvas]');
    const frequency = required<HTMLInputElement>(root, '[data-frequency-value]');
    const noise = required<HTMLInputElement>(root, '[data-frequency-noise]');
    const report = required<HTMLElement>(root, '[data-frequency-report]');
    const status = required<HTMLElement>(root, '[data-frequency-status]');
    const scan = required<HTMLButtonElement>(root, '[data-frequency-scan]');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Lost Frequency canvas is unavailable.');
    let last = 0;
    const draw = () => {
      const hz = Math.max(20, Math.min(20000, Number(frequency.value) || 440));
      const level = Math.max(0, Math.min(100, Number(noise.value) || 0));
      const width = Math.max(320, canvas.clientWidth || 640), height = 240;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.fillStyle = '#08121a'; context.fillRect(0, 0, width, height);
      context.strokeStyle = '#244457'; context.lineWidth = 1;
      for (let i = 1; i < 8; i += 1) { context.beginPath(); context.moveTo(0, i * height / 8); context.lineTo(width, i * height / 8); context.stroke(); }
      context.strokeStyle = '#9ad9c2'; context.lineWidth = 2; context.beginPath();
      for (let x = 0; x <= width; x += 2) {
        const t = x / width * Math.PI * 8;
        const perturbation = ((Math.sin(x * 12.9898) * 43758.5453) % 1) * level * 0.0014;
        const y = height / 2 + Math.sin(t * (0.3 + hz / 5000)) * (height * 0.24) + perturbation * height;
        if (x === 0) context.moveTo(x, y); else context.lineTo(x, y);
      }
      context.stroke();
      report.textContent = hz.toLocaleString() + ' HZ / ' + level + '% SIMULATED NOISE / SYNTHETIC TRACE ONLY.';
    };
    listen(frequency, 'input', draw);
    listen(noise, 'input', draw);
    listen(scan, 'click', () => {
      const hz = Number(frequency.value), level = Number(noise.value);
      if (!Number.isFinite(hz) || hz < 20 || hz > 20000 || !Number.isFinite(level) || level < 0 || level > 100) {
        status.textContent = 'USE 20–20,000 HZ AND 0–100% NOISE.'; return;
      }
      last += 1; draw(); status.textContent = 'SYNTHETIC SWEEP ' + last + ' COMPLETE / NO HARDWARE OR NETWORK INPUT.';
    });
    draw();
    return { open: draw };
  });
}
const MOTHS = [
  { id: 'lantern-fold', name: 'Lantern Fold', palette: 'amber / charcoal', note: 'A folded-wing silhouette that gathers the last warm colour of evening.' },
  { id: 'glass-orbit', name: 'Glass Orbit', palette: 'silver / midnight blue', note: 'A circular marking suggests a tiny moon caught in a clear wing.' },
  { id: 'moss-post', name: 'Moss Post', palette: 'fern / pale stone', note: 'Soft-edged markings look like moss on a weathered letterbox.' },
  { id: 'velvet-comet', name: 'Velvet Comet', palette: 'plum / copper', note: 'A long tail mark gives this imagined specimen its comet name.' },
  { id: 'paper-sail', name: 'Paper Sail', palette: 'cream / ink', note: 'Broad pale wings resemble a small folded paper sail.' },
  { id: 'blue-hour', name: 'Blue Hour', palette: 'indigo / lavender', note: 'A quiet blue pattern belongs to the hour between day and night.' },
  { id: 'cinder-map', name: 'Cinder Map', palette: 'rust / graphite', note: 'Fine broken lines resemble a map drawn in ash.' },
  { id: 'rain-thread', name: 'Rain Thread', palette: 'teal / pearl', note: 'A narrow wing stripe resembles a drop travelling down glass.' },
] as const;
function createMothLibrary(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const list = required<HTMLElement>(root, '[data-moth-list]');
    const detail = required<HTMLElement>(root, '[data-moth-detail]');
    const note = required<HTMLTextAreaElement>(root, '[data-moth-note]');
    const save = required<HTMLButtonElement>(root, '[data-moth-save]');
    const status = required<HTMLElement>(root, '[data-moth-status]');
    const filter = required<HTMLInputElement>(root, '[data-moth-search]');
    let selected: string = MOTHS[0].id;
    let records: OddityRecord[] = [];
    const current = () => MOTHS.find(item => item.id === selected) || MOTHS[0];
    const render = () => {
      const term = filter.value.trim().toLowerCase();
      list.replaceChildren();
      for (const moth of MOTHS.filter(item => (item.name + ' ' + item.palette + ' ' + item.note).toLowerCase().includes(term))) {
        const button = document.createElement('button'); button.type = 'button';
        button.className = 'd98-moth-choice'; button.dataset.mothId = moth.id;
        button.setAttribute('aria-pressed', String(moth.id === selected));
        button.textContent = moth.name + ' / ' + moth.palette;
        list.append(button);
      }
      const entry = current();
      const saved = records.find(item => item.fields.mothId === entry.id);
      detail.replaceChildren();
      const title = document.createElement('h3'); title.textContent = entry.name;
      const palette = document.createElement('p'); palette.textContent = 'IMAGINED PALETTE / ' + entry.palette;
      const description = document.createElement('p'); description.textContent = entry.note;
      const fiction = document.createElement('small'); fiction.textContent = 'FICTIONAL FIELD GUIDE SPECIMEN / CREATIVE DESCRIPTIVE ENTRY';
      detail.append(title, palette, description, fiction);
      note.value = String(saved?.fields.note || '');
      status.textContent = saved ? 'YOUR LOCAL OBSERVATION IS SAVED.' : 'ADD A NOTE TO THIS FICTIONAL SPECIMEN.';
    };
    listen(filter, 'input', render);
    listen(list, 'click', event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-moth-id]') : null;
      if (!button || !list.contains(button)) return;
      selected = button.dataset.mothId || MOTHS[0].id; render();
    });
    listen(save, 'click', async () => {
      const item = current();
      const next = records.filter(record => record.fields.mothId !== item.id);
      next.push(makeRecord(item.name, { mothId: item.id, note: note.value.trim().slice(0, 3000) }));
      try { await saveRecords(storage, 'moth-library', next); records = next; render(); status.textContent = 'SPECIMEN NOTE SAVED LOCALLY.'; }
      catch (error) { status.textContent = 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 140); }
    });
    return { async open() { records = await loadRecords(storage, 'moth-library'); render(); } };
  });
}

export interface Doors98OdditiesBatch {
  has(id: string): id is Doors98OdditiesId;
  open(id: Doors98OdditiesId): Promise<void>;
  close(id: Doors98OdditiesId): Promise<void>;
  pause(id: Doors98OdditiesId): void;
  resume(id: Doors98OdditiesId): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}
export function createDoors98OdditiesBatch(
  root: HTMLElement,
  programs: readonly Doors98OdditiesProgram[],
  storage: AppStorage,
): Doors98OdditiesBatch {
  const views = Object.fromEntries(DOORS98_ODDITIES_IDS.map(id => {
    const view = root.querySelector<HTMLElement>('[data-native-program-view="' + id + '"]');
    if (!view) throw new Error('Doors98 Oddities is missing native view ' + id + '.');
    return [id, view];
  })) as Record<Doors98OdditiesId, HTMLElement>;
  const games: Record<Doors98OdditiesId, Doors98ArcadeClassicsGame> = {
    'window-oracle': createWindowOracle(views['window-oracle']),
    'minute-bureau': createMinuteBureau(views['minute-bureau']),
    'dream-printer': createDreamPrinter(views['dream-printer'], storage),
    'lost-property': createLostProperty(views['lost-property'], storage),
    'signal-post': createSignalPost(views['signal-post'], storage),
    'weather-ledger': createWeatherLedger(views['weather-ledger'], storage),
    'paperclip-theatre': createPaperclipTheatre(views['paperclip-theatre']),
    'door-census': createDoorCensus(views['door-census'], programs),
    'lost-frequency': createLostFrequency(views['lost-frequency']),
    'moth-library': createMothLibrary(views['moth-library'], storage),
  };
  const has = (id: string): id is Doors98OdditiesId =>
    (DOORS98_ODDITIES_IDS as readonly string[]).includes(id);
  return {
    has,
    async open(id) { await games[id].open(); },
    async close(id) { await games[id].close(); },
    pause(id) { games[id].pause(); },
    resume(id) { games[id].resume(); },
    async save() { await Promise.all(Object.values(games).map(game => game.save())); },
    async dispose() { await Promise.all(Object.values(games).map(game => game.dispose())); },
  };
}
