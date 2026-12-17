import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue } from '../lib/storage/model.ts';
import type { Doors98ArcadeClassicsGame } from './doors98-arcade-classics-batch.ts';
import {
  encodeDoors98Base64, decodeDoors98Base64,
  encodeDoors98HtmlEntities, decodeDoors98HtmlEntities,
} from './doors98-tools-batch.ts';

export const DOORS98_FILE_UTILITY_IDS = Object.freeze([
  'image-metadata', 'file-splitter', 'csv-analyzer', 'image-compressor', 'file-converter',
  'scientific-calculator', 'colour-vision-lab', 'backup-verifier', 'clipboard-bridge', 'keyboard-map',
] as const);
export type Doors98FileUtilityId = typeof DOORS98_FILE_UTILITY_IDS[number];

function required<T extends Element>(root: HTMLElement, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error('Doors98 file utility is missing ' + selector + '.');
  return element;
}

function sanitizeDoors98Filename(value: string, fallback = 'doors98-export.bin'): string {
  const clean = value.replace(/[\u0000-\u001f\u007f/\\<>:"|?*]/g, '_').trim().replace(/[. ]+$/g, '').slice(0, 120);
  return clean && clean !== '.' && clean !== '..' ? clean : fallback;
}

function downloadDoors98Blob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = sanitizeDoors98Filename(filename);
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyDoors98Text(value: string): Promise<void> {
  if (!value) throw new Error('There is nothing to copy.');
  if (!navigator.clipboard?.writeText) throw new Error('Clipboard permission is unavailable. Select the result and copy it manually.');
  await navigator.clipboard.writeText(value);
}

function bytesDoors98(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0 B';
  if (value < 1024) return value + ' B';
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB';
  if (value < 1024 ** 3) return (value / (1024 ** 2)).toFixed(2) + ' MB';
  return (value / (1024 ** 3)).toFixed(2) + ' GB';
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) [x, y] = [y, x % y];
  return x || 1;
}

export interface Doors98ImageMetadata {
  readonly name: string;
  readonly type: string;
  readonly width: number;
  readonly height: number;
  readonly aspectRatio: string;
  readonly megapixels: string;
  readonly bytes: number;
}

export function inspectDoors98ImageMetadata(name: string, type: string, width: number, height: number, bytes: number): Doors98ImageMetadata {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0 ||
      !Number.isSafeInteger(bytes) || bytes < 0) throw new TypeError('Image metadata values are invalid.');
  const divisor = gcd(width, height);
  return {
    name: name.slice(0, 180), type: type || 'Unknown browser image type', width, height,
    aspectRatio: String(width / divisor) + ':' + String(height / divisor),
    megapixels: (width * height / 1_000_000).toFixed(2), bytes,
  };
}

export interface Doors98CsvAnalysis {
  readonly headers: readonly string[];
  readonly rows: number;
  readonly columns: number;
  readonly previewRows: readonly (readonly string[])[];
  readonly numeric: readonly { readonly name: string; readonly count: number; readonly min: number; readonly max: number; readonly mean: number; }[];
  readonly emptyRows: number;
}

export function parseDoors98AnalysisCsv(value: string): string[][] {
  if (value.length > 1_000_000) throw new RangeError('CSV Analyzer is limited to 1 MB.');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let quoteClosed = false;
  let totalCells = 0;
  const pushCell = () => {
    if (cell.length > 100_000) throw new RangeError('A CSV cell exceeds 100,000 characters.');
    if (row.length >= 100) throw new RangeError('CSV Analyzer supports at most 100 columns.');
    row.push(cell);
    totalCells += 1;
    if (totalCells > 150_000) throw new RangeError('CSV Analyzer supports at most 150,000 cells.');
    cell = '';
    quoteClosed = false;
  };
  const pushRow = () => {
    pushCell();
    rows.push(row);
    row = [];
    if (rows.length > 50_000) throw new RangeError('CSV Analyzer supports at most 50,000 rows.');
  };
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index] ?? '';
    if (quoted) {
      if (char === '"') {
        if (value[index + 1] === '"') { cell += '"'; index += 1; }
        else { quoted = false; quoteClosed = true; }
      } else cell += char;
    } else if (char === '"' && !cell.trim() && !quoteClosed) {
      cell = '';
      quoted = true;
    } else if (char === ',') pushCell();
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && value[index + 1] === '\n') index += 1;
      pushRow();
    } else if (quoteClosed) {
      if (!/\s/.test(char)) throw new SyntaxError('Unexpected text after a quoted CSV field.');
    } else cell += char;
  }
  if (quoted) throw new SyntaxError('A quoted CSV field is not closed.');
  if (cell.length || row.length || quoteClosed) pushRow();
  if (!rows.length) throw new Error('No CSV rows were found.');
  return rows;
}

export function analyzeDoors98Csv(value: string): Doors98CsvAnalysis {
  const parsed = parseDoors98AnalysisCsv(value);
  const headers = (parsed[0] ?? []).map((item, index) => item.trim() || 'Column ' + (index + 1));
  if (!headers.length) throw new Error('The CSV header row is empty.');
  const data = parsed.slice(1).filter(row => row.some(item => item.trim().length > 0));
  const numeric: { name: string; count: number; min: number; max: number; mean: number; }[] = [];
  for (let column = 0; column < headers.length; column += 1) {
    let count = 0, min = Infinity, max = -Infinity, sum = 0;
    for (const row of data) {
      const raw = String(row[column] ?? '').trim();
      if (!raw) continue;
      const number = Number(raw);
      if (!Number.isFinite(number)) continue;
      count += 1; min = Math.min(min, number); max = Math.max(max, number); sum += number;
    }
    if (count > 0 && count >= Math.max(2, data.length * 0.7)) {
      numeric.push({ name: headers[column] ?? 'Column ' + (column + 1), count, min, max, mean: sum / count });
    }
  }
  return {
    headers, rows: data.length, columns: headers.length,
    previewRows: data.slice(0, 30).map(row => headers.map((_, index) => String(row[index] ?? ''))),
    numeric, emptyRows: parsed.length - data.length - 1,
  };
}

function quoteCsvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' :
    typeof value === 'string' ? value : typeof value === 'object' ? JSON.stringify(value) : String(value);
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function serializeCsv(rows: readonly (readonly unknown[])[]): string {
  return rows.map(row => row.map(quoteCsvCell).join(',')).join('\r\n');
}

export function convertDoors98FileText(mode: string, source: string): string {
  if (source.length > 500_000) throw new RangeError('File conversion is limited to 500,000 characters.');
  switch (mode) {
    case 'url-encode': return encodeURIComponent(source);
    case 'url-decode': return decodeURIComponent(source);
    case 'base64-encode': return encodeDoors98Base64(source);
    case 'base64-decode': return decodeDoors98Base64(source.trim());
    case 'html-escape': return encodeDoors98HtmlEntities(source);
    case 'html-unescape': return decodeDoors98HtmlEntities(source);
    case 'json-format': return JSON.stringify(JSON.parse(source), null, 2);
    case 'json-minify': return JSON.stringify(JSON.parse(source));
    case 'csv-json': {
      const rows = parseDoors98AnalysisCsv(source);
      const headers = (rows[0] ?? []).map((value, index) => value.trim() || 'Column ' + (index + 1));
      if (!headers.length || new Set(headers.map(value => value.toLocaleLowerCase())).size !== headers.length) {
        throw new Error('CSV headers must be present and unique before conversion.');
      }
      const data = rows.slice(1).filter(row => row.some(value => value.trim().length > 0));
      if (data.some(row => row.length !== headers.length)) throw new Error('Every CSV row must match the header column count.');
      if (data.length * headers.length > 150_000) throw new RangeError('CSV to JSON output is limited to 150,000 cells.');
      return JSON.stringify(data.map(row => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? '']))), null, 2);
    }
    case 'json-csv': {
      const data: unknown = JSON.parse(source);
      if (!Array.isArray(data) || data.length > 10_000 ||
          data.some(item => !item || typeof item !== 'object' || Array.isArray(item))) {
        throw new TypeError('JSON to CSV expects an array of up to 10,000 objects.');
      }
      const headers: string[] = [];
      const seen = new Set<string>();
      for (const item of data as Record<string, unknown>[]) {
        for (const key of Object.keys(item)) {
          if (!seen.has(key)) {
            seen.add(key); headers.push(key);
            if (headers.length > 100) throw new RangeError('JSON to CSV supports at most 100 columns.');
          }
        }
      }
      if (data.length * headers.length > 150_000) throw new RangeError('JSON to CSV output is limited to 150,000 cells.');
      return serializeCsv([headers, ...(data as Record<string, unknown>[]).map(item => headers.map(key => item[key] ?? ''))]);
    }
    default: throw new TypeError('Choose a supported conversion operation.');
  }
}

type CalculatorToken = { readonly kind: 'number' | 'name' | 'operator'; readonly value: string; };

export function calculateDoors98ScientificExpression(expression: string): number {
  if (expression.length > 256) throw new RangeError('Expression is limited to 256 characters.');
  const tokens: CalculatorToken[] = [];
  const pattern = /\s+|(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|(?:sqrt|asin|acos|atan|floor|ceil|round|exp|sin|cos|tan|abs|log|ln|pi|π|e)|[()+\-*/^]/igy;
  let offset = 0;
  for (const match of expression.matchAll(pattern)) {
    const token = match[0], index = match.index ?? 0;
    if (index !== offset) throw new TypeError('Expression contains an unsupported character or function.');
    offset += token.length;
    if (/^\s+$/.test(token)) continue;
    const kind = /^[0-9.]/.test(token) ? 'number' : /^[a-zπ]/i.test(token) ? 'name' : 'operator';
    tokens.push({ kind, value: token });
    if (tokens.length > 128) throw new RangeError('Expression has too many tokens.');
  }
  if (offset !== expression.length || !tokens.length) throw new TypeError('Enter a valid mathematical expression.');
  let cursor = 0, depth = 0;
  const peek = () => tokens[cursor]?.value;
  const take = () => tokens[cursor++];
  const functions: Record<string, (value: number) => number> = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sqrt: Math.sqrt, abs: Math.abs, log: Math.log10, ln: Math.log, exp: Math.exp,
    floor: Math.floor, ceil: Math.ceil, round: Math.round,
  };
  const parseAdd = (): number => {
    let value = parseMultiply();
    while (peek() === '+' || peek() === '-') {
      const operation = take()?.value, right = parseMultiply();
      value = operation === '+' ? value + right : value - right;
    }
    return value;
  };
  const parseMultiply = (): number => {
    let value = parseUnary();
    while (peek() === '*' || peek() === '/') {
      const operation = take()?.value, right = parseUnary();
      if (operation === '/' && right === 0) throw new Error('Division by zero.');
      value = operation === '*' ? value * right : value / right;
    }
    return value;
  };
  const parseUnary = (): number => {
    if (peek() === '+') { take(); return parseUnary(); }
    if (peek() === '-') { take(); return -parseUnary(); }
    return parsePower();
  };
  const parsePower = (): number => {
    const left = parsePrimary();
    if (peek() === '^') { take(); return left ** parseUnary(); }
    return left;
  };
  const parsePrimary = (): number => {
    const token = take();
    if (!token) throw new Error('Unexpected end of expression.');
    if (token.value === '(') {
      depth += 1;
      if (depth > 32) throw new RangeError('Expression nesting is too deep.');
      const value = parseAdd();
      if (take()?.value !== ')') throw new Error('A closing parenthesis is missing.');
      depth -= 1;
      return value;
    }
    if (token.value === ')') throw new Error('Unexpected closing parenthesis.');
    if (token.kind === 'number') {
      const value = Number(token.value);
      if (!Number.isFinite(value)) throw new Error('Invalid numeric value.');
      return value;
    }
    if (token.kind === 'name') {
      const name = token.value.toLowerCase();
      if (name === 'pi' || name === 'π') return Math.PI;
      if (name === 'e') return Math.E;
      const fn = functions[name];
      if (!fn) throw new Error('Unknown function: ' + name);
      if (take()?.value !== '(') throw new Error(name + ' requires parentheses.');
      depth += 1;
      if (depth > 32) throw new RangeError('Expression nesting is too deep.');
      const value = parseAdd();
      if (take()?.value !== ')') throw new Error('A function closing parenthesis is missing.');
      depth -= 1;
      return fn(value);
    }
    throw new Error('Unexpected token: ' + token.value);
  };
  const result = parseAdd();
  if (cursor !== tokens.length) throw new Error('Unexpected token: ' + (peek() ?? 'end'));
  if (!Number.isFinite(result)) throw new RangeError('Result is outside the finite numeric range.');
  return result;
}

export type Doors98ColourVisionMode = 'normal' | 'protan' | 'deutan' | 'tritan' | 'mono';
const COLOUR_VISION_MATRICES: Readonly<Record<Exclude<Doors98ColourVisionMode, 'normal'>, readonly number[]>> = {
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
  mono: [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722],
};

function srgbToLinear(value: number): number {
  const normalized = value / 255;
  return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(value: number): number {
  const clamped = Math.max(0, Math.min(1, value));
  const normalized = clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * clamped ** (1 / 2.4) - 0.055;
  return Math.round(normalized * 255);
}

export function simulateDoors98ColourVision(hex: string, mode: Doors98ColourVisionMode): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new TypeError('Choose a six-digit HEX colour.');
  if (mode === 'normal') return hex.toLowerCase();
  const matrix = COLOUR_VISION_MATRICES[mode];
  if (!matrix) throw new TypeError('Choose a supported colour-vision simulation.');
  const raw = Number.parseInt(hex.slice(1), 16);
  const linear = [srgbToLinear((raw >> 16) & 255), srgbToLinear((raw >> 8) & 255), srgbToLinear(raw & 255)];
  const output = [0, 1, 2].map(row =>
    linearToSrgb(matrix[row * 3]! * linear[0]! + matrix[row * 3 + 1]! * linear[1]! + matrix[row * 3 + 2]! * linear[2]!));
  return '#' + output.map(value => value.toString(16).padStart(2, '0')).join('');
}

function createUtilityGame(
  view: HTMLElement,
  setup: (
    view: HTMLElement,
    listen: (target: EventTarget, type: string, handler: EventListener) => void,
  ) => {
    open?(): void | Promise<void>; close?(): void | Promise<void>;
    pause?(): void; resume?(): void; save?(): void | Promise<void>; dispose?(): void | Promise<void>;
  },
): Doors98ArcadeClassicsGame {
  const cleanups: (() => void)[] = [];
  let active = false, paused = false;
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
    async dispose() { active = false; paused = true; await hooks.dispose?.(); cleanups.splice(0).forEach(cleanup => cleanup()); },
  };
}

function createImageMetadataTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createUtilityGame(view, (root, listen) => {
    const input = required<HTMLInputElement>(root, '[data-imgmeta-file]');
    const preview = required<HTMLElement>(root, '[data-imgmeta-preview]');
    const report = required<HTMLElement>(root, '[data-imgmeta-result]');
    const status = required<HTMLElement>(root, '[data-imgmeta-status]');
    let file: File | null = null, objectUrl = '', generation = 0;
    const clear = () => { if (objectUrl) URL.revokeObjectURL(objectUrl); objectUrl = ''; preview.replaceChildren(); };
    const inspect = async () => {
      const current = ++generation;
      clear();
      if (!file) { report.textContent = 'WAITING FOR AN IMAGE'; return; }
      if (!file.type.startsWith('image/') || file.size > 200_000_000) {
        report.textContent = 'Choose a supported image under 200 MB.';
        status.textContent = 'UNSUPPORTED FILE OR TOO LARGE';
        return;
      }
      status.textContent = 'READING IMAGE DIMENSIONS LOCALLY...';
      try {
        const bitmap = await createImageBitmap(file);
        if (current !== generation) { bitmap.close(); return; }
        const data = inspectDoors98ImageMetadata(file.name, file.type, bitmap.width, bitmap.height, file.size);
        bitmap.close();
        objectUrl = URL.createObjectURL(file);
        const image = document.createElement('img');
        image.src = objectUrl; image.alt = 'Local preview of ' + data.name; image.loading = 'lazy';
        preview.replaceChildren(image);
        report.textContent = [
          'FILE       ' + data.name, 'FORMAT     ' + data.type,
          'DIMENSIONS ' + data.width + ' × ' + data.height + ' px',
          'ASPECT     ' + data.aspectRatio, 'PIXELS     ' + data.megapixels + ' megapixels',
          'SIZE       ' + bytesDoors98(data.bytes),
        ].join('\n');
        status.textContent = 'INSPECTED LOCALLY / EXIF METADATA IS NOT READ';
      } catch (error) {
        if (current !== generation) return;
        report.textContent = 'The browser could not decode this image: ' + String((error as Error).message || error).slice(0, 160);
        status.textContent = 'IMAGE COULD NOT BE OPENED';
      }
    };
    listen(input, 'change', () => {
      file = input.files?.[0] ?? null;
      void inspect();
    });
    return {
      async open() { if (file) await inspect(); },
      close() { generation += 1; clear(); },
      dispose() { generation += 1; clear(); file = null; },
    };
  });
}

function createFileSplitterTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createUtilityGame(view, (root, listen) => {
    const input = required<HTMLInputElement>(root, '[data-split-file]');
    const size = required<HTMLSelectElement>(root, '[data-split-size]');
    const split = required<HTMLButtonElement>(root, '[data-split-run]');
    const splitStatus = required<HTMLElement>(root, '[data-split-status]');
    const partList = required<HTMLElement>(root, '[data-split-parts]');
    const joinInput = required<HTMLInputElement>(root, '[data-join-parts]');
    const joinName = required<HTMLInputElement>(root, '[data-join-name]');
    const join = required<HTMLButtonElement>(root, '[data-join-run]');
    const joinStatus = required<HTMLElement>(root, '[data-join-status]');
    let file: File | null = null;
    let parts: { name: string; blob: Blob; }[] = [];
    listen(root, 'change', event => {
      if (event.target === input) {
        file = input.files?.[0] ?? null;
        split.disabled = !file;
        splitStatus.textContent = file ? 'SELECTED / ' + bytesDoors98(file.size) : 'CHOOSE A FILE';
        partList.replaceChildren();
        parts = [];
      }
      if (event.target === joinInput) {
        join.disabled = !joinInput.files?.length;
        joinStatus.textContent = join.disabled ? 'SELECT ALL PARTS FROM ONE SPLIT.' : String(joinInput.files?.length) + ' PART(S) SELECTED';
      }
    });
    listen(root, 'click', event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-split-action="download-part"]') : null;
      if (!button) return;
      const index = Number(button.dataset.index);
      const part = parts[index];
      if (part) downloadDoors98Blob(part.blob, part.name);
    });
    listen(split, 'click', () => {
      if (!file) return;
      const chunkBytes = Number(size.value) * 1024 * 1024;
      if (!Number.isSafeInteger(chunkBytes) || chunkBytes < 1024 * 1024 || chunkBytes > 25 * 1024 * 1024) {
        splitStatus.textContent = 'CHOOSE A VALID CHUNK SIZE.'; return;
      }
      if (file.size > 512 * 1024 * 1024) { splitStatus.textContent = 'SPLITTER LIMIT / 512 MB PER FILE.'; return; }
      const count = Math.ceil(file.size / chunkBytes);
      if (!count || count > 256) { splitStatus.textContent = 'TOO MANY CHUNKS / MAXIMUM 256 PARTS. CHOOSE A LARGER CHUNK SIZE.'; return; }
      const base = file.name;
      parts = Array.from({ length: count }, (_, index) => {
        const name = base + '.part' + String(index + 1).padStart(4, '0') + '-of-' + String(count).padStart(4, '0');
        return { name, blob: file!.slice(index * chunkBytes, Math.min(file!.size, (index + 1) * chunkBytes), file!.type || 'application/octet-stream') };
      });
      const fragment = document.createDocumentFragment();
      parts.forEach((part, index) => {
        const row = document.createElement('div'); row.className = 'd98-file-part-row';
        const label = document.createElement('span'); label.textContent = part.name + ' / ' + bytesDoors98(part.blob.size);
        const button = document.createElement('button'); button.type = 'button';
        button.dataset.splitAction = 'download-part'; button.dataset.index = String(index); button.textContent = 'DOWNLOAD PART';
        row.append(label, button); fragment.append(row);
      });
      partList.replaceChildren(fragment);
      splitStatus.textContent = count + ' PART(S) READY / ORIGINAL FILE LEFT UNCHANGED';
    });
    listen(join, 'click', () => {
      const files = [...(joinInput.files ?? [])];
      if (!files.length) return;
      const parsed = files.map(part => {
        const match = /^(.*)\.part(\d{4})-of-(\d{4})$/i.exec(part.name);
        return match ? { file: part, base: match[1] ?? '', index: Number(match[2]), total: Number(match[3]) } : null;
      });
      if (parsed.some(item => !item)) { joinStatus.textContent = 'PART NAMES ARE INVALID. SELECT PARTS CREATED BY THIS TOOL.'; return; }
      const valid = parsed as { file: File; base: string; index: number; total: number; }[];
      const first = valid[0]!;
      if (valid.some(item => item.base !== first.base || item.total !== first.total) || valid.length !== first.total ||
          new Set(valid.map(item => item.index)).size !== first.total ||
          valid.some(item => item.index < 1 || item.index > first.total)) {
        joinStatus.textContent = 'PART SET IS INCOMPLETE OR MIXED. SELECT ALL PARTS FROM ONE ORIGINAL FILE.'; return;
      }
      valid.sort((a, b) => a.index - b.index);
      const totalBytes = valid.reduce((sum, item) => sum + item.file.size, 0);
      if (totalBytes > 512 * 1024 * 1024) { joinStatus.textContent = 'JOIN LIMIT / 512 MB PER FILE.'; return; }
      const blob = new Blob(valid.map(item => item.file), { type: valid[0]?.file.type || 'application/octet-stream' });
      const outputName = sanitizeDoors98Filename(joinName.value || first.base, first.base || 'joined-file.bin');
      downloadDoors98Blob(blob, outputName);
      joinStatus.textContent = 'JOINED ' + valid.length + ' PART(S) / ' + bytesDoors98(totalBytes) + ' / ORIGINAL PARTS LEFT UNCHANGED';
    });
    return { close() { partList.replaceChildren(); }, dispose() { parts = []; } };
  });
}

function createCsvAnalyzerTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createUtilityGame(view, (root, listen) => {
    const fileInput = required<HTMLInputElement>(root, '[data-csv-analysis-file]');
    const source = required<HTMLTextAreaElement>(root, '[data-csv-analysis-source]');
    const run = required<HTMLButtonElement>(root, '[data-csv-analysis-run]');
    const exportButton = required<HTMLButtonElement>(root, '[data-csv-analysis-export]');
    const status = required<HTMLElement>(root, '[data-csv-analysis-status]');
    const metrics = required<HTMLElement>(root, '[data-csv-analysis-metrics]');
    const preview = required<HTMLElement>(root, '[data-csv-analysis-preview]');
    let summary: Doors98CsvAnalysis | null = null;
    let generation = 0;
    const render = (value: Doors98CsvAnalysis) => {
      summary = value;
      const cards = [['ROWS', value.rows], ['COLUMNS', value.columns], ['NUMERIC COLUMNS', value.numeric.length], ['EMPTY ROWS', value.emptyRows]] as const;
      metrics.replaceChildren(...cards.map(([label, amount]) => {
        const card = document.createElement('article');
        const title = document.createElement('small'); title.textContent = label;
        const number = document.createElement('b'); number.textContent = String(amount);
        card.append(title, number); return card;
      }));
      const table = document.createElement('table');
      const head = document.createElement('thead'), headRow = document.createElement('tr'), body = document.createElement('tbody');
      value.headers.forEach(name => { const th = document.createElement('th'); th.textContent = name; headRow.append(th); });
      head.append(headRow);
      value.previewRows.forEach(row => {
        const tr = document.createElement('tr');
        row.forEach(cell => { const td = document.createElement('td'); td.textContent = cell; tr.append(td); });
        body.append(tr);
      });
      table.append(head, body); preview.replaceChildren(table);
      status.textContent = 'ANALYZED / ' + value.rows + ' ROW(S) / FIRST ' + value.previewRows.length + ' PREVIEWED';
    };
    const analyze = async () => {
      const current = ++generation;
      const text = source.value;
      if (!text.trim()) { status.textContent = 'ADD CSV DATA TO ANALYZE.'; return; }
      if (text.length > 1_000_000) { status.textContent = 'CSV ANALYZER LIMIT / 1 MB.'; return; }
      summary = null; metrics.replaceChildren(); preview.replaceChildren();
      status.textContent = 'ANALYZING LOCALLY...';
      await new Promise<void>(resolve => window.setTimeout(resolve, 0));
      if (current !== generation) return;
      try {
        const result = analyzeDoors98Csv(text);
        if (current === generation) render(result);
      } catch (error) {
        if (current !== generation) return;
        status.textContent = 'ANALYSIS ERROR / ' + String((error as Error).message || error).slice(0, 200);
      }
    };
    listen(source, 'input', () => { generation += 1; summary = null; status.textContent = 'CSV CHANGED / RUN ANALYSIS AGAIN.'; });
    listen(fileInput, 'change', event => {
      const input = event.target as HTMLInputElement;
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      if (file.size > 1_000_000) { status.textContent = 'FILE TOO LARGE / MAXIMUM 1 MB'; return; }
      void file.text().then(text => { source.value = text; void analyze(); })
        .catch(() => { status.textContent = 'CSV FILE COULD NOT BE READ.'; });
    });
    listen(run, 'click', () => { void analyze(); });
    listen(exportButton, 'click', () => {
      if (!summary) { status.textContent = 'ANALYZE THE CSV BEFORE EXPORTING.'; return; }
      downloadDoors98Blob(new Blob([JSON.stringify(summary, null, 2)], { type: 'application/json' }), 'doors98-csv-analysis.json');
      status.textContent = 'ANALYSIS SUMMARY EXPORTED';
    });
    return { close() { generation += 1; }, dispose() { generation += 1; summary = null; } };
  });
}

function createImageCompressorTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createUtilityGame(view, (root, listen) => {
    const fileInput = required<HTMLInputElement>(root, '[data-imgcomp-file]');
    const widthSelect = required<HTMLSelectElement>(root, '[data-imgcomp-width]');
    const quality = required<HTMLInputElement>(root, '[data-imgcomp-q]');
    const qualityLabel = required<HTMLOutputElement>(root, '[data-imgcomp-quality]');
    const format = required<HTMLSelectElement>(root, '[data-imgcomp-format]');
    const preview = required<HTMLElement>(root, '[data-imgcomp-preview]');
    const run = required<HTMLButtonElement>(root, '[data-imgcomp-run]');
    const download = required<HTMLButtonElement>(root, '[data-imgcomp-download]');
    const status = required<HTMLElement>(root, '[data-imgcomp-status]');
    let file: File | null = null, output: Blob | null = null, outputName = 'compressed-image.webp';
    let originalUrl = '', outputUrl = '', generation = 0;
    const cleanUrls = () => {
      if (originalUrl) URL.revokeObjectURL(originalUrl);
      if (outputUrl) URL.revokeObjectURL(outputUrl);
      originalUrl = ''; outputUrl = '';
    };
    const clearOutput = () => { output = null; download.disabled = true; };
    const showOriginal = async () => {
      const current = ++generation;
      cleanUrls(); clearOutput();
      if (!file) { preview.textContent = 'Choose an image to begin.'; status.textContent = 'WAITING FOR AN IMAGE'; run.disabled = true; return; }
      if (!file.type.startsWith('image/') || file.size > 200_000_000) {
        preview.textContent = 'Choose an image under 200 MB.'; status.textContent = 'UNSUPPORTED FILE OR TOO LARGE'; run.disabled = true; return;
      }
      run.disabled = false;
      originalUrl = URL.createObjectURL(file);
      const image = document.createElement('img'); image.src = originalUrl; image.alt = 'Original image preview';
      preview.replaceChildren(image);
      status.textContent = 'ORIGINAL / ' + bytesDoors98(file.size);
      try {
        const bitmap = await createImageBitmap(file);
        if (current !== generation) { bitmap.close(); return; }
        status.textContent = 'ORIGINAL / ' + bitmap.width + ' × ' + bitmap.height + ' / ' + bytesDoors98(file.size);
        bitmap.close();
      } catch { status.textContent = 'ORIGINAL PREVIEW READY'; }
    };
    listen(root, 'change', event => {
      if (event.target === fileInput) { file = fileInput.files?.[0] ?? null; void showOriginal(); }
      if (event.target === quality) qualityLabel.textContent = quality.value + '%';
    });
    listen(run, 'click', async () => {
      if (!file) return;
      const current = ++generation;
      run.disabled = true; download.disabled = true; status.textContent = 'COMPRESSING LOCALLY...';
      try {
        const bitmap = await createImageBitmap(file);
        if (current !== generation) { bitmap.close(); return; }
        const maxWidth = Number(widthSelect.value), scale = maxWidth === 4096 ? 1 : Math.min(1, maxWidth / bitmap.width);
        const width = Math.max(1, Math.round(bitmap.width * scale)), height = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) { bitmap.close(); throw new Error('Canvas support is unavailable.'); }
        context.drawImage(bitmap, 0, 0, width, height); bitmap.close();
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(result => result ? resolve(result) : reject(new Error('The browser could not encode this image.')),
            format.value, Number(quality.value) / 100);
        });
        canvas.width = 0; canvas.height = 0;
        if (current !== generation) return;
        output = blob;
        const extension = blob.type === 'image/png' ? 'png' : blob.type === 'image/jpeg' ? 'jpg' : 'webp';
        const base = file.name.replace(/\.[^.]+$/, '');
        outputName = sanitizeDoors98Filename(base + '-compressed.' + extension, 'compressed-image.' + extension);
        cleanUrls(); originalUrl = URL.createObjectURL(file); outputUrl = URL.createObjectURL(blob);
        const original = document.createElement('img'); original.src = originalUrl; original.alt = 'Original image';
        const result = document.createElement('img'); result.src = outputUrl; result.alt = 'Compressed image';
        const originalCard = document.createElement('div'), resultCard = document.createElement('div');
        const originalLabel = document.createElement('small'), resultLabel = document.createElement('small');
        originalLabel.textContent = 'ORIGINAL / ' + bytesDoors98(file.size);
        resultLabel.textContent = blob.type.toUpperCase() + ' / ' + bytesDoors98(blob.size);
        originalCard.append(original, originalLabel); resultCard.append(result, resultLabel);
        preview.replaceChildren(originalCard, resultCard); download.disabled = false;
        status.textContent = width + ' × ' + height + ' / ' + blob.type + ' / ' +
          (blob.size < file.size ? Math.round((1 - blob.size / Math.max(1, file.size)) * 100) + '% SMALLER' : 'OUTPUT NOT SMALLER');
      } catch (error) {
        status.textContent = 'COMPRESSION ERROR / ' + String((error as Error).message || error).slice(0, 200);
      } finally { if (current === generation) run.disabled = false; }
    });
    listen(download, 'click', () => {
      if (!output) return;
      downloadDoors98Blob(output, outputName);
      status.textContent = 'COMPRESSED COPY EXPORTED / ORIGINAL LEFT UNCHANGED';
    });
    return {
      async open() { if (file) await showOriginal(); },
      close() { generation += 1; cleanUrls(); preview.textContent = file ? 'Image selected. Reopen to preview.' : 'Choose an image to begin.'; },
      dispose() { generation += 1; cleanUrls(); file = null; output = null; },
    };
  });
}

function createFileConverterTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createUtilityGame(view, (root, listen) => {
    const mode = required<HTMLSelectElement>(root, '[data-convert-mode]');
    const source = required<HTMLTextAreaElement>(root, '[data-convert-source]');
    const result = required<HTMLTextAreaElement>(root, '[data-convert-result]');
    const status = required<HTMLElement>(root, '[data-convert-status]');
    const run = required<HTMLButtonElement>(root, '[data-convert-run]');
    const swap = required<HTMLButtonElement>(root, '[data-convert-swap]');
    const copy = required<HTMLButtonElement>(root, '[data-convert-copy]');
    const download = required<HTMLButtonElement>(root, '[data-convert-download]');
    listen(run, 'click', () => {
      try { result.value = convertDoors98FileText(mode.value, source.value); status.textContent = 'CONVERTED / ' + result.value.length + ' CHARACTERS / LOCAL ONLY'; }
      catch (error) { result.value = ''; status.textContent = 'CONVERSION ERROR / ' + String((error as Error).message || error).slice(0, 220); }
    });
    listen(swap, 'click', () => { source.value = result.value; result.value = ''; status.textContent = 'RESULT MOVED TO SOURCE'; });
    listen(copy, 'click', () => {
      void copyDoors98Text(result.value).then(
        () => { status.textContent = 'RESULT COPIED'; },
        error => { status.textContent = 'COPY FAILED / ' + String((error as Error).message || error).slice(0, 160); },
      );
    });
    listen(download, 'click', () => {
      if (!result.value) { status.textContent = 'NOTHING TO EXPORT'; return; }
      downloadDoors98Blob(new Blob([result.value], { type: 'text/plain;charset=utf-8' }), 'doors98-converted-output.txt');
      status.textContent = 'RESULT EXPORTED';
    });
    return {};
  });
}

function createScientificCalculatorTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createUtilityGame(view, (root, listen) => {
    const expression = required<HTMLInputElement>(root, '[data-sci-expression]');
    const result = required<HTMLOutputElement>(root, '[data-sci-result]');
    const history = required<HTMLElement>(root, '[data-sci-history]');
    const calculate = () => {
      try {
        const value = calculateDoors98ScientificExpression(expression.value);
        result.textContent = 'RESULT / ' + Number(value.toPrecision(12)).toString();
        const existing = [...history.querySelectorAll<HTMLButtonElement>('[data-sci-recall]')].map(button => button.dataset.sciRecall || '');
        const items = [expression.value, ...existing.filter(item => item !== expression.value)].slice(0, 12);
        history.replaceChildren(...items.map(item => {
          const button = document.createElement('button');
          button.type = 'button'; button.dataset.sciRecall = item; button.textContent = item; return button;
        }));
      } catch (error) { result.textContent = 'ERROR / ' + String((error as Error).message || error).slice(0, 200); }
    };
    listen(root, 'click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-sci-action]') : null;
      if (target?.dataset.sciAction === 'run') calculate();
      if (target?.dataset.sciAction === 'clear') { expression.value = ''; result.textContent = 'CLEARED'; }
      if (target?.dataset.sciAction === 'copy') {
        void copyDoors98Text(result.textContent.replace(/^RESULT \/ /, '')).then(
          () => { result.dataset.copyStatus = 'COPIED'; },
          () => { result.dataset.copyStatus = 'COPY FAILED'; },
        );
      }
      const key = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-sci-key]') : null;
      if (key?.dataset.sciKey) {
        const value = ({ '÷': '/', '×': '*', '−': '-' } as Record<string, string>)[key.dataset.sciKey] ?? key.dataset.sciKey;
        const start = expression.selectionStart ?? expression.value.length, end = expression.selectionEnd ?? expression.value.length;
        expression.setRangeText(value, start, end, 'end'); expression.focus();
      }
      const recall = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-sci-recall]') : null;
      if (recall?.dataset.sciRecall) { expression.value = recall.dataset.sciRecall; calculate(); }
    });
    listen(expression, 'keydown', event => {
      const keyboard = event as KeyboardEvent;
      if (keyboard.key === 'Enter') { keyboard.preventDefault(); calculate(); }
    });
    calculate();
    return {};
  });
}

function createColourVisionTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createUtilityGame(view, (root, listen) => {
    const mode = required<HTMLSelectElement>(root, '[data-cv-mode]');
    const base = required<HTMLInputElement>(root, '[data-cv-base]');
    const preview = required<HTMLElement>(root, '[data-cv-preview]');
    const status = required<HTMLElement>(root, '[data-cv-status]');
    const names = ['BASE', 'GREEN', 'BLUE', 'YELLOW', 'PURPLE', 'CYAN', 'ORANGE', 'NEUTRAL'];
    const render = () => {
      const fragment = document.createDocumentFragment();
      const colors = [base.value, '#65b76b', '#477bd4', '#e8c748', '#a46bc3', '#48b8b2', '#e88a42', '#8a8a8a'];
      colors.forEach((colour, index) => {
        const row = document.createElement('div'); row.className = 'd98-cv-row';
        const original = document.createElement('span'); original.className = 'd98-cv-chip';
        original.style.backgroundColor = colour; original.setAttribute('aria-label', names[index] + ' original ' + colour);
        const simulated = document.createElement('span'); simulated.className = 'd98-cv-chip';
        const output = simulateDoors98ColourVision(colour, mode.value as Doors98ColourVisionMode);
        simulated.style.backgroundColor = output; simulated.setAttribute('aria-label', names[index] + ' simulated ' + output);
        const label = document.createElement('b'); label.textContent = names[index] + ' / ' + colour.toUpperCase() + ' → ' + output.toUpperCase();
        row.append(original, simulated, label); fragment.append(row);
      });
      preview.replaceChildren(fragment);
      status.textContent = mode.value === 'normal' ? 'NORMAL VISION / REFERENCE' : mode.value.toUpperCase() + ' APPROXIMATION / EDUCATIONAL ONLY';
    };
    listen(mode, 'change', render); listen(base, 'input', render); listen(base, 'change', render); render();
    return {};
  });
}

function createBackupVerifierTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createUtilityGame(view, (root, listen) => {
    const input = required<HTMLInputElement>(root, '[data-bv-file]');
    const expected = required<HTMLInputElement>(root, '[data-bv-expected]');
    const hashButton = required<HTMLButtonElement>(root, '[data-bv-hash]');
    const copyButton = required<HTMLButtonElement>(root, '[data-bv-copy]');
    const report = required<HTMLElement>(root, '[data-bv-report]');
    const status = required<HTMLElement>(root, '[data-bv-status]');
    let file: File | null = null, digest = '', generation = 0;
    listen(input, 'change', event => {
      generation += 1;
      file = (event.target as HTMLInputElement).files?.[0] ?? null;
      digest = ''; copyButton.disabled = true; hashButton.disabled = !file;
      report.textContent = file ? file.name + '\n' + bytesDoors98(file.size) + '\nREADY TO VERIFY' : 'WAITING FOR A FILE';
      status.textContent = file ? 'FILE SELECTED / NOT UPLOADED' : 'CHOOSE A FILE';
    });
    listen(hashButton, 'click', async () => {
      const selected = file;
      if (!selected) return;
      if (selected.size > 256 * 1024 * 1024) { status.textContent = 'FILE TOO LARGE / MAXIMUM 256 MB'; return; }
      const current = ++generation;
      hashButton.disabled = true; status.textContent = 'CALCULATING SHA-256 LOCALLY...';
      try {
        if (!crypto.subtle?.digest) throw new Error('Web Crypto SHA-256 is unavailable in this browser.');
        const bytes = await selected.arrayBuffer();
        if (current !== generation) return;
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        if (current !== generation) return;
        digest = [...hash].map(value => value.toString(16).padStart(2, '0')).join('');
        const match = expected.value.trim().toLowerCase();
        report.textContent = [
          'FILE       ' + selected.name, 'SIZE       ' + bytesDoors98(selected.size), 'SHA-256    ' + digest,
          match ? 'COMPARE    ' + (match === digest ? 'MATCH' : 'DOES NOT MATCH') : 'COMPARE    NOT REQUESTED',
        ].join('\n');
        copyButton.disabled = false;
        status.textContent = match ? (match === digest ? 'FINGERPRINT MATCHES' : 'FINGERPRINT DOES NOT MATCH') : 'SHA-256 COMPLETE / FILE REMAINS LOCAL';
      } catch (error) {
        status.textContent = 'HASH ERROR / ' + String((error as Error).message || error).slice(0, 160);
      } finally { if (current === generation) hashButton.disabled = false; }
    });
    listen(copyButton, 'click', () => {
      if (!digest) return;
      void copyDoors98Text(digest).then(
        () => { status.textContent = 'SHA-256 COPIED'; },
        error => { status.textContent = 'COPY FAILED / ' + String((error as Error).message || error).slice(0, 150); },
      );
    });
    return { close() { generation += 1; }, dispose() { generation += 1; file = null; digest = ''; } };
  });
}

const DOORS98_INTERNAL_CLIPBOARD_ID = 'internal-clipboard-text';
const DOORS98_INTERNAL_CLIPBOARD_FORMAT = 'curioid-doors98-internal-clipboard';
const MAX_DOORS98_CLIPBOARD_TEXT = 500_000;

function parseDoors98InternalClipboard(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const data = payload as Record<string, unknown>;
  return data.format === DOORS98_INTERNAL_CLIPBOARD_FORMAT && data.version === 1 &&
    typeof data.text === 'string' && data.text.length <= MAX_DOORS98_CLIPBOARD_TEXT ? data.text : null;
}

export async function readDoors98InternalClipboard(storage: AppStorage): Promise<string> {
  const record = await storage.getRecord(DOORS98_INTERNAL_CLIPBOARD_ID);
  if (!record) return '';
  const text = parseDoors98InternalClipboard(record.payload);
  if (text === null) throw new Error('The saved Doors98 clipboard record is invalid. The original record was left untouched.');
  return text;
}

export async function writeDoors98InternalClipboard(storage: AppStorage, text: string): Promise<void> {
  if (text.length > MAX_DOORS98_CLIPBOARD_TEXT) throw new RangeError('The Doors98 clipboard is limited to 500,000 characters.');
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const current = await storage.getRecord(DOORS98_INTERNAL_CLIPBOARD_ID);
    if (current && parseDoors98InternalClipboard(current.payload) === null) {
      throw new Error('The saved Doors98 clipboard record is invalid. The original record was left untouched.');
    }
    const payload = { format: DOORS98_INTERNAL_CLIPBOARD_FORMAT, version: 1, text } as JsonValue;
    const saved = await storage.compareAndPut(DOORS98_INTERNAL_CLIPBOARD_ID, current?.updatedAt ?? null, payload);
    if (!saved) continue;
    const verified = await storage.getRecord(DOORS98_INTERNAL_CLIPBOARD_ID);
    if (verified?.updatedAt === saved.updatedAt && parseDoors98InternalClipboard(verified.payload) === text) return;
  }
  throw new Error('Clipboard save could not be verified after concurrent updates.');
}

function createClipboardBridgeTool(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  return createUtilityGame(view, (root, listen) => {
    const input = required<HTMLTextAreaElement>(root, '[data-clipbridge-text]');
    const read = required<HTMLButtonElement>(root, '[data-clipbridge-read]');
    const write = required<HTMLButtonElement>(root, '[data-clipbridge-write]');
    const status = required<HTMLElement>(root, '[data-clipbridge-status]');
    const download = required<HTMLButtonElement>(root, '[data-clipbridge-download]');
    listen(read, 'click', async () => {
      read.disabled = true;
      status.textContent = 'READING INTERNAL CLIPBOARD...';
      try {
        const savedText = await readDoors98InternalClipboard(storage);
        input.value = savedText;
        status.textContent = savedText
          ? 'READ FROM THE DOORS98 INTERNAL CLIPBOARD'
          : 'INTERNAL CLIPBOARD IS EMPTY';
      } catch (error) {
        status.textContent = 'READ FAILED / ' + String((error as Error).message || error).slice(0, 160);
      } finally {
        read.disabled = false;
      }
    });
    listen(write, 'click', async () => {
      write.disabled = true;
      const textToSave = input.value;
      status.textContent = 'SAVING INTERNAL CLIPBOARD...';
      try {
        await writeDoors98InternalClipboard(storage, textToSave);
        const roundTrip = await readDoors98InternalClipboard(storage);
        if (roundTrip !== textToSave) throw new Error('The saved clipboard did not match its verified read-back.');
        status.textContent = 'CLIPBOARD SAVED AND VERIFIED / ' + textToSave.length + ' CHARACTERS / DOORS98 ONLY';
      } catch (error) {
        status.textContent = 'NOT SAVED / ' + String((error as Error).message || error).slice(0, 180);
      } finally {
        write.disabled = false;
      }
    });
    listen(download, 'click', () => {
      downloadDoors98Blob(new Blob([input.value], { type: 'text/plain;charset=utf-8' }), 'doors98-clipboard.txt');
      status.textContent = 'TEXT EXPORTED / INTERNAL CLIPBOARD LEFT UNCHANGED';
    });
    const controls = [input, read, write, download];
    return {
      async open() {
        // Keep the editor locked until its asynchronous initial read completes.
        // Otherwise a fast user action can be overwritten by this late read.
        controls.forEach(control => { control.disabled = true; });
        try {
          input.value = await readDoors98InternalClipboard(storage);
          status.textContent = 'INTERNAL CLIPBOARD READY';
        } catch {
          status.textContent = 'CLIPBOARD COULD NOT BE READ';
        } finally {
          controls.forEach(control => { control.disabled = false; });
        }
      },
    };
  });
}

const DOORS98_KEY_REFERENCE = Object.freeze([
  { key: 'Enter', code: 'Enter', group: 'Navigation', description: 'Activate a focused button or submit a form.' },
  { key: 'Escape', code: 'Escape', group: 'Navigation', description: 'Dismiss a dialog or cancel the current interaction.' },
  { key: 'Tab', code: 'Tab', group: 'Navigation', description: 'Move focus to the next control.' },
  { key: 'Shift + Tab', code: 'Tab', group: 'Navigation', description: 'Move focus to the previous control.' },
  { key: 'Space', code: 'Space', group: 'Activation', description: 'Activate a focused button or toggle a checkbox.' },
  { key: 'Arrow keys', code: 'ArrowUp / ArrowDown / ArrowLeft / ArrowRight', group: 'Movement', description: 'Move within grids, menus and directional controls.' },
  { key: 'Home / End', code: 'Home / End', group: 'Navigation', description: 'Move to the start or end of a field or list.' },
  { key: 'Page Up / Page Down', code: 'PageUp / PageDown', group: 'Navigation', description: 'Move through a long document or list.' },
  { key: 'Backspace', code: 'Backspace', group: 'Editing', description: 'Remove the character before the caret.' },
  { key: 'Delete', code: 'Delete', group: 'Editing', description: 'Remove the character after the caret.' },
  { key: 'Ctrl / Cmd + A', code: 'Control / Meta + A', group: 'Editing', description: 'Select all text in the current editable field.' },
  { key: 'Ctrl / Cmd + C', code: 'Control / Meta + C', group: 'Editing', description: 'Copy the current selection when permitted by the browser.' },
  { key: 'Ctrl / Cmd + V', code: 'Control / Meta + V', group: 'Editing', description: 'Paste when the browser grants clipboard permission.' },
  { key: 'F1 - F12', code: 'F1 ... F12', group: 'Function', description: 'Function keys. Their behaviour depends on the application and operating system.' },
]);

function createKeyboardMapTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createUtilityGame(view, (root, listen) => {
    const search = required<HTMLInputElement>(root, '[data-hotkey-search]');
    const list = required<HTMLElement>(root, '[data-hotkey-list]');
    const current = required<HTMLElement>(root, '[data-hotkey-current]');
    const copy = required<HTMLButtonElement>(root, '[data-hotkey-copy]');
    let lastKey = '';
    const render = () => {
      const query = search.value.trim().toLocaleLowerCase();
      const results = DOORS98_KEY_REFERENCE.filter(item =>
        !query || (item.key + ' ' + item.code + ' ' + item.group + ' ' + item.description).toLocaleLowerCase().includes(query));
      const fragment = document.createDocumentFragment();
      results.forEach(item => {
        const row = document.createElement('article'); row.className = 'd98-key-reference-row';
        const key = document.createElement('kbd'); key.textContent = item.key;
        const details = document.createElement('div');
        const title = document.createElement('b'); title.textContent = item.group + ' / ' + item.code;
        const description = document.createElement('small'); description.textContent = item.description;
        details.append(title, description); row.append(key, details); fragment.append(row);
      });
      list.replaceChildren(fragment);
      current.textContent = lastKey || 'PRESS A KEY TO INSPECT ITS BROWSER EVENT';
    };
    listen(search, 'input', render);
    listen(copy, 'click', () => {
      const text = DOORS98_KEY_REFERENCE.map(item => item.key + ' / ' + item.code + '\n' + item.description).join('\n\n');
      void copyDoors98Text(text).then(() => { copy.textContent = 'COPIED'; }, () => { copy.textContent = 'COPY FAILED'; });
    });
    listen(window, 'keydown', event => {
      const keyboard = event as KeyboardEvent;
      if (keyboard.target instanceof HTMLElement && keyboard.target.closest('input,textarea,select,button')) return;
      const modifiers = [
        keyboard.ctrlKey ? 'CTRL' : '', keyboard.metaKey ? 'CMD' : '',
        keyboard.altKey ? 'ALT' : '', keyboard.shiftKey ? 'SHIFT' : '',
      ].filter(Boolean);
      lastKey = 'KEY ' + (modifiers.length ? modifiers.join(' + ') + ' + ' : '') +
        keyboard.key + ' / CODE ' + keyboard.code;
      current.textContent = lastKey;
    });
    render();
    return {};
  });
}

export interface Doors98FileUtilityBatch {
  has(programId: string): programId is Doors98FileUtilityId;
  open(programId: Doors98FileUtilityId): Promise<void>;
  close(programId: Doors98FileUtilityId): Promise<void>;
  pause(programId: Doors98FileUtilityId): void;
  resume(programId: Doors98FileUtilityId): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

function createGames(root: HTMLElement, storage: AppStorage): Record<Doors98FileUtilityId, Doors98ArcadeClassicsGame> {
  const views = Object.fromEntries(DOORS98_FILE_UTILITY_IDS.map(id => {
    const view = root.querySelector<HTMLElement>('[data-native-program-view="' + id + '"]');
    if (!view) throw new Error('Doors98 is missing file utility view ' + id + '.');
    return [id, view];
  })) as Record<Doors98FileUtilityId, HTMLElement>;
  return {
    'image-metadata': createImageMetadataTool(views['image-metadata']),
    'file-splitter': createFileSplitterTool(views['file-splitter']),
    'csv-analyzer': createCsvAnalyzerTool(views['csv-analyzer']),
    'image-compressor': createImageCompressorTool(views['image-compressor']),
    'file-converter': createFileConverterTool(views['file-converter']),
    'scientific-calculator': createScientificCalculatorTool(views['scientific-calculator']),
    'colour-vision-lab': createColourVisionTool(views['colour-vision-lab']),
    'backup-verifier': createBackupVerifierTool(views['backup-verifier']),
    'clipboard-bridge': createClipboardBridgeTool(views['clipboard-bridge'], storage),
    'keyboard-map': createKeyboardMapTool(views['keyboard-map']),
  };
}

export function createDoors98FileUtilityBatch(root: HTMLElement, storage: AppStorage): Doors98FileUtilityBatch {
  const games = createGames(root, storage);
  const has = (id: string): id is Doors98FileUtilityId =>
    (DOORS98_FILE_UTILITY_IDS as readonly string[]).includes(id);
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
