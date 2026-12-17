import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue } from '../lib/storage/model.ts';

export const DOORS98_FINAL_BATCH_IDS = Object.freeze([
  'clipboard-vault', 'slide-studio', 'form-studio', 'web-room', 'language-studio',
  'time-tracker', 'invoice-studio', 'habit-grid', 'daily-journal', 'shopping-list',
  'colour-studio', 'pixel-studio', 'svg-workshop', 'mind-map',
] as const);
export type Doors98FinalBatchId = typeof DOORS98_FINAL_BATCH_IDS[number];

export interface Doors98InvoiceLine {
  readonly quantity: number;
  readonly unitPrice: number;
}
export interface Doors98InvoiceTotals {
  readonly subtotalCents: number;
  readonly taxCents: number;
  readonly totalCents: number;
}

export function calculateDoors98Invoice(lines: readonly Doors98InvoiceLine[], taxPercent: number): Doors98InvoiceTotals {
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 100) {
    throw new RangeError('An invoice must contain between one and 100 lines.');
  }
  if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) {
    throw new RangeError('Tax percentage must be between zero and 100.');
  }
  let subtotalCents = 0;
  for (const line of lines) {
    if (!Number.isFinite(line.quantity) || line.quantity <= 0 || line.quantity > 100_000 ||
        !Number.isFinite(line.unitPrice) || line.unitPrice < 0 || line.unitPrice > 100_000_000) {
      throw new RangeError('Invoice quantity or unit price is outside the supported range.');
    }
    const cents = Math.round(line.quantity * line.unitPrice * 100);
    if (!Number.isSafeInteger(cents) || subtotalCents > Number.MAX_SAFE_INTEGER - cents) {
      throw new RangeError('Invoice total exceeds the supported range.');
    }
    subtotalCents += cents;
  }
  const taxCents = Math.round(subtotalCents * taxPercent / 100);
  return Object.freeze({ subtotalCents, taxCents, totalCents: subtotalCents + taxCents });
}

export function normalizeDoors98BookmarkUrl(value: string): string {
  if (typeof value !== 'string' || value.trim().length < 8 || value.trim().length > 2048) {
    throw new TypeError('Enter a web address between 8 and 2,048 characters.');
  }
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new TypeError('Enter a complete HTTP or HTTPS address.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new TypeError('Only HTTP and HTTPS addresses without embedded credentials are allowed.');
  }
  return url.href;
}

function dateKey(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value + 'T00:00:00.000Z');
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) return null;
  return time;
}
export function calculateDoors98HabitStreak(doneDates: readonly string[], today: string): number {
  const start = dateKey(today);
  if (start === null || !Array.isArray(doneDates) || doneDates.length > 10_000) {
    throw new TypeError('Habit dates must be valid ISO calendar dates.');
  }
  const completed = new Set<number>();
  for (const value of doneDates) {
    const time = dateKey(value);
    if (time === null) throw new TypeError('Habit completion contains an invalid date.');
    completed.add(time);
  }
  let streak = 0;
  for (let day = start; completed.has(day); day -= 86_400_000) streak += 1;
  return streak;
}

export function createDoors98PixelSvg(cells: readonly string[], width = 16): string {
  if (!Number.isInteger(width) || width < 1 || width > 64 || cells.length !== width * width) {
    throw new RangeError('Pixel artwork must be a square grid between 1 and 64 cells per side.');
  }
  const rectangles = cells.map((colour, index) => {
    if (!/^#[0-9a-f]{6}$/i.test(colour)) throw new TypeError('Pixel colours must be six-digit HEX values.');
    const x = index % width;
    const y = Math.floor(index / width);
    return '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + colour.toLowerCase() + '"/>';
  }).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + width + ' ' + width +
    '" width="' + width * 24 + '" height="' + width * 24 + '" shape-rendering="crispEdges">' + rectangles + '</svg>';
}

export interface Doors98MindMapNode {
  readonly id: string;
  readonly label: string;
  readonly parentId: string | null;
}
export interface Doors98MindMapPosition extends Doors98MindMapNode {
  readonly depth: number;
  readonly x: number;
  readonly y: number;
}
export function layoutDoors98MindMap(nodes: readonly Doors98MindMapNode[]): Doors98MindMapPosition[] {
  if (!Array.isArray(nodes) || nodes.length > 100) throw new RangeError('Mind maps support up to 100 nodes.');
  const byId = new Map<string, Doors98MindMapNode>();
  for (const node of nodes) {
    if (!/^[a-z0-9_-]{1,48}$/i.test(node.id) || typeof node.label !== 'string' || node.label.length > 120 || byId.has(node.id)) {
      throw new TypeError('Mind map contains an invalid or duplicate node.');
    }
    byId.set(node.id, node);
  }
  const depths = new Map<string, number>();
  const visiting = new Set<string>();
  const depthOf = (id: string): number => {
    const cached = depths.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) throw new TypeError('Mind map links contain a cycle.');
    visiting.add(id);
    const node = byId.get(id);
    if (!node) throw new TypeError('Mind map link points to a missing node.');
    const depth = node.parentId === null ? 0 : depthOf(node.parentId) + 1;
    visiting.delete(id);
    depths.set(id, depth);
    return depth;
  };
  const rows = new Map<number, number>();
  return nodes.map(node => {
    const depth = depthOf(node.id);
    const row = rows.get(depth) ?? 0;
    rows.set(depth, row + 1);
    return Object.freeze({ ...node, depth, x: 32 + depth * 210, y: 38 + row * 88 });
  });
}

interface FinalItem {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly createdAt: string;
  readonly done: boolean;
  readonly data: Record<string, JsonValue>;
}
interface FinalState {
  items: FinalItem[];
  extra: Record<string, JsonValue>;
  revision: string | null;
  dirty: boolean;
  blocked: boolean;
  saving: Promise<void> | null;
}
interface FinalBatch {
  has(id: string): id is Doors98FinalBatchId;
  open(id: Doors98FinalBatchId): Promise<void>;
  close(id: Doors98FinalBatchId): Promise<void>;
  pause(id: Doors98FinalBatchId): void;
  resume(id: Doors98FinalBatchId): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}
const STORE_PREFIX = 'doors98-final-';
const MAX_ITEMS = 500;
const SVG_NS = 'http://www.w3.org/2000/svg';

function required<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error('Doors98 final program is missing ' + selector + '.');
  return element;
}
function text(value: unknown, limit = 5000): string {
  return String(value ?? '').replace(/\u0000/g, '').slice(0, limit);
}
function input(view: HTMLElement, key: string): HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement {
  return required(view, '[data-final-field="' + key + '"]');
}
function value(view: HTMLElement, key: string, limit = 5000): string {
  return text(input(view, key).value, limit).trim();
}
function localDate(): string {
  const now = new Date();
  return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
}
function safeMoney(cents: number): string {
  return (cents / 100).toFixed(2);
}
function svgElement(name: string, attrs: Record<string, string>, content?: string): SVGElement {
  const element = document.createElementNS(SVG_NS, name) as SVGElement;
  for (const [key, val] of Object.entries(attrs)) element.setAttribute(key, val);
  if (content !== undefined) element.textContent = content;
  return element;
}
function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename.replace(/[\u0000-\u001f\u007f/\\<>:"|?*]/g, '_').slice(0, 120);
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}
function makeItem(title: string, detail: string, data: Record<string, JsonValue> = {}): FinalItem {
  return Object.freeze({
    id: 'f-' + crypto.randomUUID(),
    title: text(title, 200) || 'UNTITLED',
    detail: text(detail, 5000),
    createdAt: new Date().toISOString(),
    done: false,
    data,
  });
}
function storedPayload(state: FinalState): JsonValue {
  return {
    format: 'doors98-final-tools-v1',
    items: state.items as unknown as JsonValue,
    extra: state.extra,
  };
}
function todayKey(): string {
  return localDate();
}
function setStatus(view: HTMLElement, message: string): void {
  const status = view.querySelector<HTMLElement>('[data-final-status]');
  if (status) status.textContent = message;
}
function makeButton(label: string, action: string, id: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.dataset.finalItemAction = action;
  button.dataset.finalItemId = id;
  return button;
}
function renderItems(view: HTMLElement, id: Doors98FinalBatchId, state: FinalState): void {
  const list = view.querySelector<HTMLElement>('[data-final-list]');
  if (!list) return;
  list.replaceChildren();
  if (!state.items.length) {
    const empty = document.createElement('p');
    empty.className = 'd98-final-empty';
    empty.textContent = 'Nothing saved here yet.';
    list.append(empty);
    return;
  }
  for (const item of state.items) {
    const article = document.createElement('article');
    article.className = 'd98-final-item';
    const heading = document.createElement('strong');
    heading.textContent = item.title;
    const detail = document.createElement('p');
    if (id === 'language-studio' && state.extra['reveal-' + item.id] !== true) {
      detail.textContent = 'TRANSLATION HIDDEN / REVEAL WHEN READY';
    } else if (id === 'habit-grid') {
      const dates = Array.isArray(item.data.doneDates) ? item.data.doneDates.map(String) : [];
      detail.textContent = item.detail + ' / CURRENT STREAK ' + calculateDoors98HabitStreak(dates, todayKey()) + ' DAY(S)';
    } else {
      detail.textContent = item.detail;
    }
    const meta = document.createElement('small');
    meta.textContent = new Date(item.createdAt).toLocaleString();
    article.append(heading, detail, meta);
    const actions = document.createElement('div');
    actions.className = 'd98-final-item-actions';
    if (id === 'shopping-list' || id === 'habit-grid') {
      actions.append(makeButton(item.done ? 'MARK OPEN' : id === 'habit-grid' ? 'DONE TODAY' : 'MARK BOUGHT', 'toggle', item.id));
    }
    if (id === 'slide-studio') {
      actions.append(makeButton('↑', 'up', item.id), makeButton('↓', 'down', item.id));
    }
    if (id === 'web-room') actions.append(makeButton('OPEN LINK', 'open', item.id));
    if (id === 'language-studio') actions.append(makeButton('SHOW / HIDE', 'reveal', item.id));
    if (id === 'mind-map') actions.append(makeButton('DELETE NODE', 'delete', item.id));
    else actions.append(makeButton('DELETE', 'delete', item.id));
    article.append(actions);
    list.append(article);
  }
}
function drawPixelGrid(view: HTMLElement, state: FinalState): void {
  const grid = view.querySelector<HTMLElement>('[data-final-pixel-grid]');
  if (!grid) return;
  const cells = Array.isArray(state.extra.cells) ? state.extra.cells.map(cell => String(cell)) : Array(256).fill('#ffffff');
  grid.replaceChildren();
  grid.style.gridTemplateColumns = 'repeat(16,minmax(0,1fr))';
  cells.forEach((colour, index) => {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.dataset.finalPixel = String(index);
    cell.setAttribute('aria-label', 'Pixel ' + (index + 1));
    cell.style.backgroundColor = /^#[0-9a-f]{6}$/i.test(colour) ? colour : '#ffffff';
    grid.append(cell);
  });
}
function renderSvgPreview(view: HTMLElement, state: FinalState): void {
  const preview = view.querySelector<HTMLElement>('[data-final-svg-preview]');
  if (!preview) return;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 640 400');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'SVG composition preview');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', 'auto');
  svg.setAttribute('style', 'max-width:640px;background:#fff;aspect-ratio:8/5');
  for (const item of state.items) {
    const shape = item.data;
    const fill = typeof shape.fill === 'string' && /^#[0-9a-f]{6}$/i.test(shape.fill) ? shape.fill : '#4d9475';
    if (shape.kind === 'circle') {
      svg.append(svgElement('circle', {
        cx: String(shape.x ?? 100), cy: String(shape.y ?? 100), r: String(shape.r ?? 40), fill,
      }));
    } else if (shape.kind === 'text') {
      svg.append(svgElement('text', {
        x: String(shape.x ?? 20), y: String(shape.y ?? 60), fill, 'font-size': String(shape.size ?? 28),
      }, item.title));
    } else {
      svg.append(svgElement('rect', {
        x: String(shape.x ?? 20), y: String(shape.y ?? 20), width: String(shape.width ?? 160),
        height: String(shape.height ?? 100), rx: '4', fill,
      }));
    }
  }
  preview.replaceChildren(svg);
}
function renderMindMap(view: HTMLElement, state: FinalState): void {
  const preview = view.querySelector<HTMLElement>('[data-final-map-preview]');
  if (!preview) return;
  try {
    const nodes = state.items.map(item => ({
      id: item.id, label: item.title,
      parentId: typeof item.data.parentId === 'string' ? item.data.parentId : null,
    }));
    const positioned = layoutDoors98MindMap(nodes);
    const svg = document.createElementNS(SVG_NS, 'svg');
    const maxX = Math.max(640, ...positioned.map(node => node.x + 185));
    const maxY = Math.max(180, ...positioned.map(node => node.y + 55));
    svg.setAttribute('viewBox', '0 0 ' + maxX + ' ' + maxY);
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', String(Math.min(maxY, 500)));
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Mind map preview');
    const byId = new Map(positioned.map(node => [node.id, node]));
    for (const node of positioned) {
      if (!node.parentId) continue;
      const parent = byId.get(node.parentId);
      if (parent) svg.append(svgElement('path', {
        d: 'M ' + (parent.x + 170) + ' ' + (parent.y + 18) + ' C ' + (parent.x + 195) + ' ' + (parent.y + 18) + ', ' + (node.x - 20) + ' ' + (node.y + 18) + ', ' + node.x + ' ' + (node.y + 18),
        fill: 'none', stroke: '#7fa38a', 'stroke-width': '2',
      }));
    }
    for (const node of positioned) {
      svg.append(svgElement('rect', { x: String(node.x), y: String(node.y), width: '170', height: '38', rx: '6', fill: '#173c2c', stroke: '#94bd9b' }));
      svg.append(svgElement('text', { x: String(node.x + 9), y: String(node.y + 24), fill: '#eff8e9', 'font-size': '12' }, node.label));
    }
    preview.replaceChildren(svg);
  } catch (error) {
    preview.textContent = String((error as Error).message || error);
  }
}
function render(view: HTMLElement, id: Doors98FinalBatchId, state: FinalState): void {
  renderItems(view, id, state);
  if (id === 'pixel-studio') drawPixelGrid(view, state);
  if (id === 'svg-workshop') renderSvgPreview(view, state);
  if (id === 'mind-map') renderMindMap(view, state);
  if (id === 'slide-studio') {
    const preview = view.querySelector<HTMLElement>('[data-final-slide-preview]');
    if (preview) {
      const current = Number(state.extra.selectedSlide ?? 0);
      const slide = state.items[Math.max(0, Math.min(state.items.length - 1, current))];
      preview.textContent = slide ? slide.title + '\n\n' + slide.detail : 'Add a slide to begin the deck.';
    }
  }
  if (id === 'form-studio') {
    const parent = view.querySelector<HTMLElement>('[data-final-field-list]');
    if (parent) {
      parent.replaceChildren();
      for (const field of state.items) {
        const row = document.createElement('p');
        row.textContent = field.title + ' / ' + String(field.data.type || 'text') + (field.data.required ? ' / REQUIRED' : '');
        parent.append(row);
      }
    }
  }
  if (id === 'invoice-studio') {
    const output = view.querySelector<HTMLElement>('[data-final-invoice-total]');
    if (output) {
      try {
        const totals = calculateDoors98Invoice(
          [{ quantity: Number(value(view, 'quantity')) || 1, unitPrice: Number(value(view, 'unit-price')) || 0 }],
          Number(value(view, 'tax')) || 0,
        );
        output.textContent = 'SUBTOTAL ' + safeMoney(totals.subtotalCents) + ' / TAX ' + safeMoney(totals.taxCents) + ' / TOTAL ' + safeMoney(totals.totalCents);
      } catch (error) { output.textContent = String((error as Error).message || error); }
    }
  }
  if (id === 'time-tracker') {
    const elapsed = Number(state.extra.elapsedMs ?? 0) + (state.extra.running === true ? Math.max(0, Date.now() - Number(state.extra.startedAt ?? Date.now())) : 0);
    const output = view.querySelector<HTMLElement>('[data-final-timer-display]');
    if (output) output.textContent = Math.floor(elapsed / 60000).toString().padStart(2, '0') + ':' + Math.floor((elapsed % 60000) / 1000).toString().padStart(2, '0');
  }
  if (id === 'mind-map') {
    const select = view.querySelector<HTMLSelectElement>('[data-final-field="parent"]');
    if (select) {
      const selected = select.value;
      select.replaceChildren(new Option('ROOT NODE', ''));
      for (const item of state.items) select.add(new Option(item.title, item.id));
      if (state.items.some(item => item.id === selected)) select.value = selected;
    }
  }
}

export function createDoors98FinalBatch(root: HTMLElement, storage: AppStorage): FinalBatch {
  const states = new Map<Doors98FinalBatchId, FinalState>();
  const views = Object.fromEntries(DOORS98_FINAL_BATCH_IDS.map(id => {
    const view = root.querySelector<HTMLElement>('[data-native-program-view="' + id + '"]');
    if (!view) throw new Error('Doors98 Final batch is missing native view ' + id + '.');
    return [id, view];
  })) as Record<Doors98FinalBatchId, HTMLElement>;
  let active: Doors98FinalBatchId | '' = '';
  let paused = false;
  let timer: number | undefined;

  const stateFor = (id: Doors98FinalBatchId): FinalState => {
    let state = states.get(id);
    if (!state) {
      state = { items: [], extra: {}, revision: null, dirty: false, blocked: false, saving: null };
      states.set(id, state);
    }
    return state;
  };
  const stopInterval = () => {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
  };
  const tick = () => {
    if (active && !paused && active === 'time-tracker') render(views[active], active, stateFor(active));
  };
  const startInterval = () => {
    stopInterval();
    if (active === 'time-tracker' && !paused && stateFor(active).extra.running === true) {
      timer = window.setInterval(tick, 1000);
      tick();
    }
  };
  const today = () => todayKey();
  const persist = async (id: Doors98FinalBatchId): Promise<void> => {
    const state = stateFor(id);
    if (state.blocked) {
      setStatus(views[id], 'SAVE BLOCKED / This record needs review. Existing stored bytes were preserved.');
      return;
    }
    state.dirty = true;
    if (state.saving) return state.saving;
    state.saving = (async () => {
      while (state.dirty && !state.blocked) {
        state.dirty = false;
        const payload = storedPayload(state);
        const saved = await storage.compareAndPut(STORE_PREFIX + id, state.revision, payload);
        if (!saved) {
          state.dirty = true;
          state.blocked = true;
          setStatus(views[id], 'SAVE CONFLICT / A newer tab changed this program. Reload before editing again.');
          break;
        }
        state.revision = saved.updatedAt;
      }
    })().catch(error => {
      state.dirty = true;
      state.blocked = true;
      setStatus(views[id], 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 160) + ' / Original stored data is unchanged.');
    }).finally(() => { state.saving = null; });
    await state.saving;
    if (!state.blocked && !state.dirty) setStatus(views[id], 'SAVED LOCALLY / ' + state.items.length + ' RECORDS / ORIGINAL SOURCE DATA IS UNCHANGED.');
  };
  const load = async (id: Doors98FinalBatchId) => {
    const state = stateFor(id);
    const record = await storage.getRecord(STORE_PREFIX + id);
    if (!record) { state.revision = null; return; }
    const payload = record.payload as Record<string, JsonValue>;
    if (!payload || payload.format !== 'doors98-final-tools-v1' || !Array.isArray(payload.items) ||
        payload.items.length > MAX_ITEMS || !payload.extra || typeof payload.extra !== 'object' || Array.isArray(payload.extra)) {
      state.blocked = true;
      setStatus(views[id], 'SAVED RECORD INVALID / Original data was left untouched. Export the browser profile before repairing it.');
      return;
    }
    const parsed: FinalItem[] = [];
    for (const raw of payload.items) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        state.blocked = true;
        setStatus(views[id], 'SAVED RECORD INVALID / Original data was left untouched.');
        return;
      }
      const item = raw as Record<string, JsonValue>;
      if (typeof item.id !== 'string' || typeof item.title !== 'string' || typeof item.detail !== 'string' ||
          typeof item.createdAt !== 'string' || typeof item.done !== 'boolean' || !item.data ||
          typeof item.data !== 'object' || Array.isArray(item.data)) {
        state.blocked = true;
        setStatus(views[id], 'SAVED RECORD INVALID / Original data was left untouched.');
        return;
      }
      parsed.push({
        id: item.id, title: text(item.title, 200), detail: text(item.detail, 5000),
        createdAt: item.createdAt, done: item.done, data: item.data as Record<string, JsonValue>,
      });
    }
    state.items = parsed;
    state.extra = payload.extra as Record<string, JsonValue>;
    state.revision = record.updatedAt;
  };
  const setExtra = (state: FinalState, key: string, val: JsonValue) => { state.extra[key] = val; };
  const addItem = (id: Doors98FinalBatchId, item: FinalItem) => {
    const state = stateFor(id);
    if (state.items.length >= MAX_ITEMS) throw new RangeError('This program has reached its 500-record limit.');
    state.items.push(item);
  };
  const exportJson = (id: Doors98FinalBatchId) => {
    const state = stateFor(id);
    downloadText('doors98-' + id + '.json', JSON.stringify(storedPayload(state), null, 2), 'application/json;charset=utf-8');
    setStatus(views[id], 'JSON COPY EXPORTED / SAVED RECORDS WERE NOT CHANGED.');
  };
  const finalizeTimer = async (id: Doors98FinalBatchId) => {
    const state = stateFor(id);
    if (state.extra.running !== true && state.extra.wasRunning !== true) return;
    const started = Number(state.extra.startedAt ?? Date.now());
    const elapsed = Math.max(0, Number(state.extra.elapsedMs ?? 0) +
      (state.extra.running === true ? Date.now() - started : 0));
    state.extra.elapsedMs = 0;
    state.extra.startedAt = 0;
    state.extra.running = false;
    state.extra.wasRunning = false;
    addItem(id, makeItem(
      text(state.extra.project || 'Untitled project', 120),
      text(state.extra.task || 'Work session', 240) + ' / ' + Math.floor(elapsed / 60000) + 'm ' + Math.floor((elapsed % 60000) / 1000) + 's',
      { elapsedMs: elapsed },
    ));
    stopInterval();
    render(views[id], id, state);
    await persist(id);
  };
  const onSubmit = async (event: Event) => {
    if (disposed || paused || !active) return;
    const form = event.target instanceof HTMLFormElement ? event.target : null;
    if (!form || !form.matches('[data-final-form]')) return;
    event.preventDefault();
    const id = active;
    const view = views[id];
    const state = stateFor(id);
    try {
      if (id === 'clipboard-vault') {
        const title = value(view, 'title', 120);
        const body = value(view, 'body', 50_000);
        if (!body) throw new TypeError('Paste or type text before saving it.');
        addItem(id, makeItem(title || 'Clipboard note', body, { characters: body.length }));
      } else if (id === 'slide-studio') {
        const title = value(view, 'title', 120);
        const body = value(view, 'body', 3000);
        if (!title && !body) throw new TypeError('A slide needs a heading or body.');
        addItem(id, makeItem(title || 'Untitled slide', body, { index: state.items.length }));
        setExtra(state, 'selectedSlide', state.items.length - 1);
      } else if (id === 'form-studio') {
        const name = value(view, 'field-name', 64);
        if (!/^[a-z][a-z0-9_-]{0,47}$/i.test(name)) throw new TypeError('Use a field name beginning with a letter, followed by letters, digits, _ or -.');
        if (state.items.some(item => item.title.toLowerCase() === name.toLowerCase())) throw new TypeError('That field name already exists.');
        const type = value(view, 'field-type', 20);
        if (!['text', 'number', 'email', 'date'].includes(type)) throw new TypeError('Choose a supported field type.');
        addItem(id, makeItem(name, type + (view.querySelector<HTMLInputElement>('[data-final-field="required"]')?.checked ? ' / required' : ' / optional'), {
          type, required: Boolean(view.querySelector<HTMLInputElement>('[data-final-field="required"]')?.checked),
        }));
      } else if (id === 'web-room') {
        const title = value(view, 'title', 120);
        const url = normalizeDoors98BookmarkUrl(value(view, 'url', 2048));
        addItem(id, makeItem(title || new URL(url).hostname, url, { url }));
      } else if (id === 'language-studio') {
        const phrase = value(view, 'phrase', 500);
        const answer = value(view, 'answer', 500);
        if (!phrase || !answer) throw new TypeError('Enter both the phrase and its translation.');
        addItem(id, makeItem(phrase, answer, { language: value(view, 'language', 48) || 'Unspecified' }));
      } else if (id === 'invoice-studio') {
        const merchant = value(view, 'merchant', 120) || 'Untitled invoice';
        const description = value(view, 'description', 200);
        const quantity = Number(value(view, 'quantity'));
        const unitPrice = Number(value(view, 'unit-price'));
        const tax = Number(value(view, 'tax'));
        const totals = calculateDoors98Invoice([{ quantity, unitPrice }], tax);
        addItem(id, makeItem(merchant, description + ' / QTY ' + quantity + ' / UNIT ' + safeMoney(Math.round(unitPrice * 100)), {
          quantity, unitPrice, tax, subtotalCents: totals.subtotalCents, taxCents: totals.taxCents, totalCents: totals.totalCents,
        }));
        const output = view.querySelector<HTMLElement>('[data-final-invoice-total]');
        if (output) output.textContent = 'INVOICE SAVED / TOTAL ' + safeMoney(totals.totalCents);
      } else if (id === 'habit-grid') {
        const name = value(view, 'habit', 120);
        if (!name) throw new TypeError('Enter a habit name.');
        if (state.items.some(item => item.title.toLowerCase() === name.toLowerCase())) throw new TypeError('That habit already exists.');
        addItem(id, makeItem(name, 'Daily habit / no external account or health data', { doneDates: [] }));
      } else if (id === 'daily-journal') {
        const title = value(view, 'title', 120);
        const body = value(view, 'body', 10_000);
        if (!body) throw new TypeError('Write an entry before saving it.');
        const date = value(view, 'date', 10) || today();
        if (!dateKey(date)) throw new TypeError('Choose a valid journal date.');
        addItem(id, makeItem(title || date, body, { date }));
      } else if (id === 'shopping-list') {
        const name = value(view, 'item', 160);
        const quantity = value(view, 'quantity', 40) || '1';
        const category = value(view, 'category', 48) || 'General';
        if (!name) throw new TypeError('Enter an item name.');
        addItem(id, makeItem(name, 'QTY ' + quantity + ' / ' + category, { quantity, category }));
      } else if (id === 'colour-studio') {
        const colour = value(view, 'colour', 7);
        if (!/^#[0-9a-f]{6}$/i.test(colour)) throw new TypeError('Choose a valid HEX colour.');
        addItem(id, makeItem(colour.toUpperCase(), 'PALETTE COLOUR', { colour: colour.toLowerCase() }));
      } else if (id === 'svg-workshop') {
        const kind = value(view, 'shape', 12);
        const fill = value(view, 'fill', 7);
        if (!['rect', 'circle', 'text'].includes(kind) || !/^#[0-9a-f]{6}$/i.test(fill)) throw new TypeError('Choose a supported shape and six-digit HEX fill.');
        const x = Math.max(0, Math.min(600, Number(value(view, 'x')) || 0));
        const y = Math.max(0, Math.min(360, Number(value(view, 'y')) || 0));
        const width = Math.max(1, Math.min(640, Number(value(view, 'width')) || 100));
        const height = Math.max(1, Math.min(400, Number(value(view, 'height')) || 80));
        const radius = Math.max(1, Math.min(200, Number(value(view, 'radius')) || 36));
        const label = value(view, 'label', 80) || 'SVG text';
        addItem(id, makeItem(kind === 'text' ? label : kind.toUpperCase(), 'SVG ' + kind.toUpperCase(), {
          kind, fill: fill.toLowerCase(), x, y, width, height, r: radius, size: 28,
        }));
      } else if (id === 'mind-map') {
        const label = value(view, 'label', 120);
        const parentId = value(view, 'parent', 60) || null;
        if (!label) throw new TypeError('Enter a node label.');
        const item = makeItem(label, parentId ? 'CHILD NODE' : 'ROOT NODE', { parentId });
        const next = [...state.items, item].map(node => ({
          id: node.id, label: node.title, parentId: typeof node.data.parentId === 'string' ? node.data.parentId : null,
        }));
        layoutDoors98MindMap(next);
        addItem(id, item);
      } else {
        throw new Error('This program does not accept a form submission.');
      }
      if (id !== 'invoice-studio') form.reset();
      render(view, id, state);
      await persist(id);
    } catch (error) {
      setStatus(view, 'NOT SAVED / ' + String((error as Error).message || error).slice(0, 180));
    }
  };
  let disposed = false;
  const onClick = async (event: Event) => {
    if (disposed || paused || !active) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const id = active;
    const view = views[id];
    const state = stateFor(id);
    const pixel = target.closest<HTMLElement>('[data-final-pixel]');
    if (pixel && view.contains(pixel) && id === 'pixel-studio') {
      const index = Number(pixel.dataset.finalPixel);
      if (!Number.isInteger(index) || index < 0 || index >= 256) return;
      const cells = Array.isArray(state.extra.cells) ? state.extra.cells.map(String) : Array(256).fill('#ffffff');
      cells[index] = value(view, 'colour', 7) || '#2d7654';
      setExtra(state, 'cells', cells);
      state.dirty = true;
      render(view, id, state);
      return;
    }
    const itemButton = target.closest<HTMLButtonElement>('[data-final-item-action]');
    if (itemButton && view.contains(itemButton)) {
      const itemId = itemButton.dataset.finalItemId || '';
      const index = state.items.findIndex(item => item.id === itemId);
      if (index < 0) return;
      const item = state.items[index]!;
      const action = itemButton.dataset.finalItemAction;
      if (action === 'open' && id === 'web-room') {
        const url = normalizeDoors98BookmarkUrl(String(item.data.url || ''));
        const opened = window.open(url, '_blank', 'noopener,noreferrer');
        setStatus(view, opened ? 'BOOKMARK OPENED IN A NEW TAB.' : 'POP-UP BLOCKED / USE YOUR BROWSER LINK PERMISSION.');
        return;
      }
      if (action === 'delete' && id === 'mind-map' &&
          state.items.some(candidate => candidate.data.parentId === item.id)) {
        setStatus(view, 'NODE NOT DELETED / MOVE OR DELETE ITS CHILDREN FIRST.');
        return;
      } else if (action === 'delete') state.items.splice(index, 1);
      else if (action === 'toggle') {
        if (id === 'habit-grid') {
          const dates = Array.isArray(item.data.doneDates) ? item.data.doneDates.map(String) : [];
          const day = today();
          const updated = dates.includes(day) ? dates.filter(value => value !== day) : [...dates, day];
          state.items[index] = { ...item, done: updated.includes(day), data: { ...item.data, doneDates: updated } };
        } else state.items[index] = { ...item, done: !item.done };
      } else if (action === 'up' && index > 0) {
        [state.items[index - 1], state.items[index]] = [state.items[index]!, state.items[index - 1]!];
        setExtra(state, 'selectedSlide', index - 1);
      } else if (action === 'down' && index < state.items.length - 1) {
        [state.items[index + 1], state.items[index]] = [state.items[index]!, state.items[index + 1]!];
        setExtra(state, 'selectedSlide', index + 1);
      } else if (action === 'reveal') {
        setExtra(state, 'reveal-' + item.id, state.extra['reveal-' + item.id] !== true);
      }
      render(view, id, state);
      await persist(id);
      return;
    }
    const actionButton = target.closest<HTMLButtonElement>('[data-final-action]');
    if (!actionButton || !view.contains(actionButton)) return;
    const action = actionButton.dataset.finalAction;
    try {
      if (action === 'paste' && id === 'clipboard-vault') {
        if (!navigator.clipboard?.readText) throw new Error('Clipboard read access is unavailable. You can paste into the text field manually.');
        const pasted = await navigator.clipboard.readText();
        (input(view, 'body') as HTMLTextAreaElement).value = text(pasted, 50_000);
        setStatus(view, pasted ? 'CLIPBOARD TEXT LOADED BY YOUR REQUEST / REVIEW BEFORE SAVING.' : 'CLIPBOARD IS EMPTY.');
      } else if (action === 'reveal' && id === 'language-studio') {
        const reveal = state.extra.revealed !== true;
        setExtra(state, 'revealed', reveal);
        for (const item of state.items) setExtra(state, 'reveal-' + item.id, reveal);
        actionButton.textContent = reveal ? 'HIDE TRANSLATIONS' : 'SHOW TRANSLATIONS';
        render(view, id, state);
        await persist(id);
      } else if (action === 'validate' && id === 'form-studio') {
        const raw = value(view, 'sample', 5000);
        const sample = JSON.parse(raw || '{}') as Record<string, unknown>;
        if (!sample || typeof sample !== 'object' || Array.isArray(sample)) throw new TypeError('Sample response must be a JSON object.');
        const missing = state.items.filter(field => field.data.required === true && !String(sample[field.title] ?? '').trim()).map(field => field.title);
        const output = view.querySelector<HTMLElement>('[data-final-form-result]');
        if (output) output.textContent = missing.length ? 'MISSING REQUIRED FIELDS / ' + missing.join(', ') : 'VALID SAMPLE RESPONSE / ' + state.items.length + ' FIELDS CHECKED.';
        setStatus(view, missing.length ? 'VALIDATION NEEDS ATTENTION.' : 'SAMPLE RESPONSE VALIDATED.');
      } else if (action === 'export-json') exportJson(id);
      else if (action === 'export-css' && id === 'colour-studio') {
        const css = [':root {', ...state.items.map((item, index) => '  --palette-' + (index + 1) + ': ' + String(item.data.colour) + ';'), '}', ''].join(String.fromCharCode(10));
        downloadText('doors98-colour-palette.css', css, 'text/css;charset=utf-8');
        setStatus(view, 'CSS TOKEN FILE EXPORTED / PALETTE DATA REMAINS LOCAL.');
      } else if (action === 'clear-completed' && id === 'shopping-list') {
        state.items = state.items.filter(item => !item.done);
        render(view, id, state);
        await persist(id);
      } else if (action === 'add-colour' && id === 'colour-studio') {
        const colour = value(view, 'colour', 7);
        if (!/^#[0-9a-f]{6}$/i.test(colour)) throw new TypeError('Choose a valid HEX colour.');
        addItem(id, makeItem(colour.toUpperCase(), 'PALETTE COLOUR', { colour: colour.toLowerCase() }));
        render(view, id, state);
        const css = [':root {', ...state.items.map((item, index) => '  --palette-' + (index + 1) + ': ' + String(item.data.colour) + ';'), '}', ''].join(String.fromCharCode(10));
        const output = view.querySelector<HTMLElement>('[data-final-colour-output]');
        if (output) output.textContent = css;
        await persist(id);
      } else if (action === 'clear-pixels' && id === 'pixel-studio') {
        setExtra(state, 'cells', Array(256).fill('#ffffff'));
        render(view, id, state);
        await persist(id);
      } else if (action === 'save-pixels' && id === 'pixel-studio') {
        await persist(id);
      } else if (action === 'export-pixels' && id === 'pixel-studio') {
        const cells = Array.isArray(state.extra.cells) ? state.extra.cells.map(String) : Array(256).fill('#ffffff');
        downloadText('doors98-pixel-art.svg', createDoors98PixelSvg(cells, 16), 'image/svg+xml;charset=utf-8');
        setStatus(view, 'SVG EXPORT READY / STORED PIXEL GRID WAS NOT CHANGED.');
      } else if (action === 'export-svg' && id === 'svg-workshop') {
        const svg = view.querySelector<SVGElement>('[data-final-svg-preview] svg');
        if (!svg) throw new Error('Add a shape before exporting.');
        downloadText('doors98-svg-art.svg', new XMLSerializer().serializeToString(svg), 'image/svg+xml;charset=utf-8');
      } else if (action === 'export-map' && id === 'mind-map') {
        const nodes = state.items.map(item => ({ id: item.id, label: item.title, parentId: typeof item.data.parentId === 'string' ? item.data.parentId : null }));
        downloadText('doors98-mind-map.json', JSON.stringify(nodes, null, 2), 'application/json;charset=utf-8');
      } else if (action === 'start' && id === 'time-tracker') {
        if (state.extra.running === true) throw new Error('The timer is already running.');
        setExtra(state, 'project', value(view, 'project', 120) || 'Untitled project');
        setExtra(state, 'task', value(view, 'task', 240) || 'Work session');
        setExtra(state, 'startedAt', Date.now());
        setExtra(state, 'running', true);
        setExtra(state, 'wasRunning', false);
        setStatus(view, 'TIMER RUNNING / TIME IS MEASURED WHILE THIS PROGRAM IS ACTIVE.');
        startInterval();
        await persist(id);
      } else if (action === 'stop' && id === 'time-tracker') {
        await finalizeTimer(id);
      } else if (action === 'reset-timer' && id === 'time-tracker') {
        setExtra(state, 'elapsedMs', 0);
        setExtra(state, 'startedAt', 0);
        setExtra(state, 'running', false);
        setExtra(state, 'wasRunning', false);
        stopInterval();
        render(view, id, state);
        await persist(id);
      } else {
        setStatus(view, 'ACTION UNAVAILABLE FOR THIS PROGRAM.');
      }
    } catch (error) {
      setStatus(view, 'ACTION FAILED / ' + String((error as Error).message || error).slice(0, 180));
    }
  };
  const onInput = (event: Event) => {
    if (disposed || paused || !active) return;
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement)) return;
    if (active === 'invoice-studio') render(views[active], active, stateFor(active));
    if (active === 'pixel-studio') return;
  };

  root.addEventListener('click', onClick);
  root.addEventListener('submit', onSubmit);
  root.addEventListener('input', onInput);

  const has = (id: string): id is Doors98FinalBatchId => (DOORS98_FINAL_BATCH_IDS as readonly string[]).includes(id);
  const open = async (id: Doors98FinalBatchId) => {
    if (!has(id)) throw new Error('Unknown Doors98 final program: ' + id);
    active = id;
    paused = false;
    await load(id);
    if (id === 'time-tracker' && stateFor(id).extra.running === true) {
      setExtra(stateFor(id), 'startedAt', Date.now());
      setExtra(stateFor(id), 'wasRunning', false);
    }
    render(views[id], id, stateFor(id));
    if (id === 'time-tracker' && stateFor(id).extra.running === true) startInterval();
    setStatus(views[id], stateFor(id).blocked ? 'SAVED DATA NEEDS REVIEW / Original bytes preserved.' :
      'READY / LOCAL-ONLY PROGRAM / ' + stateFor(id).items.length + ' SAVED RECORDS.');
  };
  const close = async (id: Doors98FinalBatchId) => {
    if (active === id) {
      if (id === 'time-tracker') await finalizeTimer(id);
      stopInterval();
      active = '';
      paused = false;
    }
  };
  const pause = (id: Doors98FinalBatchId) => {
    if (active !== id) return;
    paused = true;
    if (id === 'time-tracker' && stateFor(id).extra.running === true) {
      const state = stateFor(id);
      const elapsed = Number(state.extra.elapsedMs ?? 0) + Math.max(0, Date.now() - Number(state.extra.startedAt ?? Date.now()));
      setExtra(state, 'elapsedMs', elapsed);
      setExtra(state, 'startedAt', 0);
      setExtra(state, 'running', false);
      setExtra(state, 'wasRunning', true);
      stopInterval();
      render(views[id], id, state);
      void persist(id);
    }
  };
  const resume = (id: Doors98FinalBatchId) => {
    if (active !== id) return;
    paused = false;
    if (id === 'time-tracker' && stateFor(id).extra.wasRunning === true) {
      const state = stateFor(id);
      setExtra(state, 'wasRunning', false);
      setExtra(state, 'startedAt', Date.now());
      setExtra(state, 'running', true);
      startInterval();
    }
  };
  return {
    has, open, close, pause, resume,
    async save() { for (const id of DOORS98_FINAL_BATCH_IDS) { const state = states.get(id); if (state?.dirty && !state.blocked) await persist(id); } },
    async dispose() {
      if (active === 'time-tracker') await finalizeTimer(active);
      disposed = true;
      stopInterval();
      root.removeEventListener('click', onClick);
      root.removeEventListener('submit', onSubmit);
      root.removeEventListener('input', onInput);
      active = '';
    },
  };
}
