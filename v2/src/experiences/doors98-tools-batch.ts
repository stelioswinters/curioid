import type { Doors98ArcadeClassicsGame } from './doors98-arcade-classics-batch.ts';

export const DOORS98_TOOLS_BATCH_IDS = Object.freeze([
  'base64-lab', 'url-toolkit', 'text-analyzer', 'date-calculator', 'html-entity-tool',
  'ascii-studio', 'password-generator', 'colour-palette', 'contrast-checker', 'csv-cleaner',
] as const);
export type Doors98ToolsBatchId = typeof DOORS98_TOOLS_BATCH_IDS[number];

function required<T extends Element>(view: HTMLElement, selector: string): T {
  const element = view.querySelector<T>(selector);
  if (!element) throw new Error('Doors98 workbench is missing ' + selector + '.');
  return element;
}

function downloadText(filename: string, value: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([value], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function copyText(value: string): Promise<void> {
  if (!value) throw new Error('There is nothing to copy yet.');
  if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable. Select the result and copy it manually.');
  await navigator.clipboard.writeText(value);
}

export function encodeDoors98Base64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(bytes.length, offset + 0x8000)));
  }
  return btoa(binary);
}

export function decodeDoors98Base64(value: string): string {
  const compact = value.replace(/\s+/g, '');
  if (!compact || compact.length > 1_000_000 || compact.length % 4 !== 0 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(compact)) {
    throw new TypeError('Enter valid padded Base64 text.');
  }
  const binary = atob(compact);
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function inspectDoors98Url(value: string): string {
  const source = value.trim();
  if (!source || source.length > 8000) throw new TypeError('Enter a URL under 8,000 characters.');
  const url = new URL(source);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new TypeError('Only HTTP and HTTPS addresses are recognised as web URLs.');
  }
  const rows = [
    'PROTOCOL   ' + url.protocol.replace(':', '').toUpperCase(),
    'HOST       ' + url.host,
    'HOSTNAME   ' + url.hostname,
    'PORT       ' + (url.port || '(default)'),
    'PATH       ' + (url.pathname || '/'),
    'QUERY      ' + (url.search || '(none)'),
    'FRAGMENT   ' + (url.hash || '(none)'),
    'ORIGIN     ' + url.origin,
  ];
  const entries = [...url.searchParams.entries()];
  if (entries.length) {
    rows.push('', 'QUERY PARAMETERS');
    entries.forEach(([key, item], index) => rows.push(String(index + 1).padStart(2, '0') + '  ' + key + ' = ' + item));
  }
  return rows.join('\n');
}

export interface Doors98TextAnalysis {
  readonly characters: number;
  readonly charactersWithoutSpaces: number;
  readonly words: number;
  readonly lines: number;
  readonly paragraphs: number;
  readonly sentences: number;
  readonly readingMinutes: number;
  readonly repeatedWords: readonly { readonly word: string; readonly count: number }[];
}

export function analyzeDoors98Text(value: string): Doors98TextAnalysis {
  const words = value.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) ?? [];
  const frequencies = new Map<string, number>();
  for (const word of words) {
    const key = word.toLocaleLowerCase();
    frequencies.set(key, (frequencies.get(key) ?? 0) + 1);
  }
  const repeatedWords = [...frequencies.entries()]
    .filter(([, count]) => count > 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([word, count]) => ({ word, count }));
  const trimmed = value.trim();
  const paragraphs = trimmed ? trimmed.split(/\n\s*\n+/).filter(item => item.trim()).length : 0;
  const sentences = trimmed ? (trimmed.match(/[.!?]+(?=\s|$)/g) ?? []).length : 0;
  return {
    characters: value.length,
    charactersWithoutSpaces: [...value].filter(char => !/\s/u.test(char)).length,
    words: words.length,
    lines: value ? value.split(/\r\n|\r|\n/).length : 0,
    paragraphs,
    sentences,
    readingMinutes: words.length ? Math.max(1, Math.ceil(words.length / 220)) : 0,
    repeatedWords,
  };
}

function parseUtcDate(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new TypeError('Choose a valid date.');
  const time = Date.parse(value + 'T00:00:00.000Z');
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) {
    throw new TypeError('Choose a real calendar date.');
  }
  return time;
}

export function differenceDoors98Dates(start: string, end: string): number {
  return Math.round((parseUtcDate(end) - parseUtcDate(start)) / 86_400_000);
}

export function offsetDoors98Date(base: string, days: number): string {
  if (!Number.isSafeInteger(days) || Math.abs(days) > 3_650_000) {
    throw new RangeError('The day offset must be a whole number between -3,650,000 and 3,650,000.');
  }
  const date = new Date(parseUtcDate(base) + days * 86_400_000);
  if (!Number.isFinite(date.getTime())) throw new RangeError('The resulting date is outside the supported range.');
  return date.toISOString().slice(0, 10);
}

const NAMED_HTML_ENTITIES: Readonly<Record<string, string>> = Object.freeze({
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0',
  copy: '\u00a9', reg: '\u00ae', trade: '\u2122', hellip: '\u2026',
  mdash: '\u2014', ndash: '\u2013', lsquo: '\u2018', rsquo: '\u2019',
  ldquo: '\u201c', rdquo: '\u201d', bull: '\u2022', euro: '\u20ac',
});

export function encodeDoors98HtmlEntities(value: string): string {
  return value.replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] ?? char);
}

export function decodeDoors98HtmlEntities(value: string): string {
  return value.replace(/&(#(?:x[0-9a-f]{1,6}|[0-9]{1,7})|[a-z][a-z0-9]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const hex = entity[1]?.toLowerCase() === 'x';
      const number = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (!Number.isInteger(number) || number <= 0 || number > 0x10ffff ||
          (number >= 0xd800 && number <= 0xdfff)) return match;
      try { return String.fromCodePoint(number); } catch { return match; }
    }
    return NAMED_HTML_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

export function createDoors98AsciiArt(value: string, style: 'block' | 'outline' | 'simple' = 'block'): string {
  const text = value.toUpperCase().slice(0, 22);
  if (style === 'simple') return text.split('').join(' ');
  if (style === 'outline') {
    const edge = '─'.repeat(Math.max(2, text.length * 2));
    return '╭' + edge + '╮\n│ ' + text.split('').join(' ') + ' │\n╰' + edge + '╯';
  }
  return text.split('').map(char => char === ' ' ? '   ' : '█' + char + '█').join(' ');
}

function secureIndex(limit: number): number {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 0xffffffff) throw new RangeError('Invalid random range.');
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) throw new Error('A secure browser random generator is unavailable.');
  const range = 0x1_0000_0000;
  const cutoff = Math.floor(range / limit) * limit;
  const sample = new Uint32Array(1);
  let value = range;
  while (value >= cutoff) {
    cryptoApi.getRandomValues(sample);
    value = sample[0] ?? 0;
  }
  return value % limit;
}

export interface Doors98PasswordOptions {
  readonly length: number;
  readonly upper: boolean;
  readonly lower: boolean;
  readonly numbers: boolean;
  readonly symbols: boolean;
}

export function generateDoors98Password(options: Doors98PasswordOptions): string {
  if (!Number.isSafeInteger(options.length) || options.length < 8 || options.length > 64) {
    throw new RangeError('Password length must be between 8 and 64 characters.');
  }
  const groups = [
    options.upper ? 'ABCDEFGHJKLMNPQRSTUVWXYZ' : '',
    options.lower ? 'abcdefghijkmnopqrstuvwxyz' : '',
    options.numbers ? '23456789' : '',
    options.symbols ? '!#$%&()*+,-./:;=?@[]^_{|}~' : '',
  ].filter(Boolean);
  if (!groups.length) throw new TypeError('Choose at least one character group.');
  if (groups.length > options.length) throw new RangeError('Password length is too short for the selected character groups.');
  const pool = groups.join('');
  const result = groups.map(group => group[secureIndex(group.length)] ?? '');
  while (result.length < options.length) result.push(pool[secureIndex(pool.length)] ?? '');
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = secureIndex(index + 1);
    [result[index], result[target]] = [result[target]!, result[index]!];
  }
  return result.join('');
}

interface Rgb { readonly r: number; readonly g: number; readonly b: number; }
interface Hsl { readonly h: number; readonly s: number; readonly l: number; }

function parseDoors98Hex(hex: string): Rgb {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new TypeError('Choose a six-digit HEX colour.');
  const value = Number.parseInt(hex.slice(1), 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function rgbToDoors98Hsl({ r, g, b }: Rgb): Hsl {
  const red = r / 255, green = g / 255, blue = b / 255;
  const max = Math.max(red, green, blue), min = Math.min(red, green, blue);
  const delta = max - min;
  let hue = 0;
  if (delta) {
    if (max === red) hue = ((green - blue) / delta) % 6;
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  const lightness = (max + min) / 2;
  const saturation = delta ? delta / (1 - Math.abs(2 * lightness - 1)) : 0;
  return { h: hue, s: saturation, l: lightness };
}

function hslToDoors98Hex({ h, s, l }: Hsl): string {
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const x = chroma * (1 - Math.abs((h / 60) % 2 - 1));
  const m = l - chroma / 2;
  const values = h < 60 ? [chroma, x, 0] : h < 120 ? [x, chroma, 0] :
    h < 180 ? [0, chroma, x] : h < 240 ? [0, x, chroma] :
      h < 300 ? [x, 0, chroma] : [chroma, 0, x];
  const hex = values.map(value => Math.round((value + m) * 255).toString(16).padStart(2, '0')).join('');
  return '#' + hex;
}

export function createDoors98Palette(base: string): string[] {
  const hsl = rgbToDoors98Hsl(parseDoors98Hex(base));
  const variants: Hsl[] = [
    hsl,
    { h: (hsl.h + 24) % 360, s: Math.min(1, hsl.s * 1.08), l: Math.min(0.82, hsl.l + 0.12) },
    { h: (hsl.h + 180) % 360, s: hsl.s, l: hsl.l },
    { h: (hsl.h + 210) % 360, s: Math.min(1, hsl.s * 0.9), l: Math.max(0.18, hsl.l - 0.12) },
    { h: (hsl.h + 300) % 360, s: Math.max(0.18, hsl.s * 0.72), l: Math.min(0.84, hsl.l + 0.2) },
  ];
  return variants.map(hslToDoors98Hex);
}

function relativeDoors98Luminance(color: Rgb): number {
  const channels = [color.r, color.g, color.b].map(value => {
    const normalized = value / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
}

export function calculateDoors98Contrast(foreground: string, background: string): number {
  const first = relativeDoors98Luminance(parseDoors98Hex(foreground));
  const second = relativeDoors98Luminance(parseDoors98Hex(background));
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export interface Doors98CsvCleanResult {
  readonly rows: readonly (readonly string[])[];
  readonly output: string;
  readonly removedEmpty: number;
  readonly removedDuplicates: number;
}

export function parseDoors98Csv(value: string): string[][] {
  if (value.length > 1_000_000) throw new RangeError('CSV input is limited to 1 MiB.');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let quoteClosed = false;
  const finishField = () => {
    row.push(field.trim());
    field = '';
    quoteClosed = false;
    if (row.length > 100) throw new RangeError('CSV files are limited to 100 columns.');
  };
  const finishRow = () => {
    finishField();
    rows.push(row);
    row = [];
    if (rows.length > 5000) throw new RangeError('CSV files are limited to 5,000 rows.');
  };
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index] ?? '';
    if (quoted) {
      if (char === '"') {
        if (value[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
          quoteClosed = true;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"' && !field.trim() && !quoteClosed) {
      field = '';
      quoted = true;
    } else if (char === ',' ) {
      finishField();
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && value[index + 1] === '\n') index += 1;
      finishRow();
    } else if (quoteClosed) {
      if (!/\s/.test(char)) throw new SyntaxError('Unexpected text after a quoted CSV field.');
    } else {
      field += char;
    }
  }
  if (quoted) throw new SyntaxError('A quoted CSV field was not closed.');
  if (field.length || row.length || quoteClosed) finishRow();
  return rows;
}

function serializeDoors98Csv(rows: readonly (readonly string[])[]): string {
  return rows.map(row => row.map(value => /[",\r\n]/.test(value)
    ? '"' + value.replace(/"/g, '""') + '"'
    : value).join(',')).join('\r\n');
}

export function cleanDoors98Csv(value: string): Doors98CsvCleanResult {
  const parsed = parseDoors98Csv(value);
  const nonEmpty = parsed.filter(row => row.some(cell => cell.trim().length > 0));
  const removedEmpty = parsed.length - nonEmpty.length;
  if (!nonEmpty.length) return { rows: [], output: '', removedEmpty, removedDuplicates: 0 };
  const header = nonEmpty[0]!;
  const retained = [header];
  const seen = new Set<string>([JSON.stringify(header)]);
  let removedDuplicates = 0;
  for (const row of nonEmpty.slice(1)) {
    const key = JSON.stringify(row);
    if (seen.has(key)) {
      removedDuplicates += 1;
      continue;
    }
    seen.add(key);
    retained.push(row);
  }
  return {
    rows: retained,
    output: serializeDoors98Csv(retained),
    removedEmpty,
    removedDuplicates,
  };
}

function createBatchGame(view: HTMLElement, setup: (view: HTMLElement, listen: (type: string, handler: EventListener) => void) => void): Doors98ArcadeClassicsGame {
  const cleanups: (() => void)[] = [];
  const listen = (type: string, handler: EventListener) => {
    view.addEventListener(type, handler);
    cleanups.push(() => view.removeEventListener(type, handler));
  };
  let opened = false;
  setup(view, (type, handler) => {
    const guarded: EventListener = event => { if (opened) handler(event); };
    listen(type, guarded);
  });
  return {
    async open() { opened = true; },
    async close() { opened = false; },
    pause() { opened = false; },
    resume() { opened = true; },
    async save() {},
    async dispose() { opened = false; cleanups.splice(0).forEach(cleanup => cleanup()); },
  };
}

function createBase64Tool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createBatchGame(view, (root, listen) => {
    const input = required<HTMLTextAreaElement>(root, '[data-b64-input]');
    const output = required<HTMLTextAreaElement>(root, '[data-b64-output]');
    const status = required<HTMLElement>(root, '[data-b64-status]');
    const run = (mode: 'encode' | 'decode') => {
      try {
        if (input.value.length > 1_000_000) throw new RangeError('Input is limited to 1,000,000 characters.');
        output.value = mode === 'encode' ? encodeDoors98Base64(input.value) : decodeDoors98Base64(input.value);
        status.textContent = mode.toUpperCase() + ' COMPLETE / ' + output.value.length + ' CHARACTERS';
      } catch (error) {
        output.value = '';
        status.textContent = 'CONVERSION ERROR / ' + String((error as Error).message || 'Invalid input.').slice(0, 180);
      }
    };
    const encode = () => run('encode');
    const decode = () => run('decode');
    const copy = async () => {
      try { await copyText(output.value); status.textContent = 'RESULT COPIED'; }
      catch (error) { status.textContent = 'COPY FAILED / ' + String((error as Error).message).slice(0, 160); }
    };
    const download = () => {
      if (!output.value) { status.textContent = 'NOTHING TO EXPORT'; return; }
      downloadText('doors98-base64-result.txt', output.value);
      status.textContent = 'RESULT EXPORTED TO DOWNLOADS';
    };
    required<HTMLButtonElement>(root, '[data-b64-encode]');
    root.querySelector('[data-b64-encode]')!.addEventListener('click', encode);
    root.querySelector('[data-b64-decode]')!.addEventListener('click', decode);
    root.querySelector('[data-b64-copy]')!.addEventListener('click', copy);
    root.querySelector('[data-b64-download]')!.addEventListener('click', download);
    listen('click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-b64-action]') : null;
      if (!target) return;
      if (target.dataset.b64Action === 'encode') encode();
      if (target.dataset.b64Action === 'decode') decode();
      if (target.dataset.b64Action === 'copy') void copy();
      if (target.dataset.b64Action === 'download') download();
    });
  });
}

function createUrlTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createBatchGame(view, (root, listen) => {
    const input = required<HTMLTextAreaElement>(root, '[data-url-input]');
    const output = required<HTMLElement>(root, '[data-url-output]');
    const status = required<HTMLElement>(root, '[data-url-status]');
    const run = (mode: 'parse' | 'encode' | 'decode') => {
      try {
        if (input.value.length > 8000) throw new RangeError('Input is limited to 8,000 characters.');
        if (mode === 'parse') output.textContent = inspectDoors98Url(input.value);
        if (mode === 'encode') output.textContent = encodeURIComponent(input.value);
        if (mode === 'decode') output.textContent = decodeURIComponent(input.value);
        status.textContent = mode === 'parse' ? 'URL INSPECTED LOCALLY / NO NAVIGATION' : mode.toUpperCase() + ' COMPLETE';
      } catch (error) {
        output.textContent = '';
        status.textContent = 'URL ERROR / ' + String((error as Error).message || 'Invalid URL.').slice(0, 180);
      }
    };
    listen('click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-url-action]') : null;
      if (!target) return;
      if (target.dataset.urlAction === 'parse') run('parse');
      if (target.dataset.urlAction === 'encode') run('encode');
      if (target.dataset.urlAction === 'decode') run('decode');
      if (target.dataset.urlAction === 'copy') void copyText(output.textContent || '').then(
        () => { status.textContent = 'RESULT COPIED'; },
        error => { status.textContent = 'COPY FAILED / ' + String(error.message || error).slice(0, 160); },
      );
      if (target.dataset.urlAction === 'download') {
        if (!output.textContent) status.textContent = 'NOTHING TO EXPORT';
        else { downloadText('doors98-url-result.txt', output.textContent); status.textContent = 'RESULT EXPORTED'; }
      }
    });
  });
}

function createTextAnalyzerTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createBatchGame(view, (root, listen) => {
    const input = required<HTMLTextAreaElement>(root, '[data-textan-input]');
    const metrics = required<HTMLElement>(root, '[data-textan-metrics]');
    const repeated = required<HTMLElement>(root, '[data-textan-words]');
    const status = required<HTMLElement>(root, '[data-textan-status]');
    const render = () => {
      const report = analyzeDoors98Text(input.value);
      const values: [string, number][] = [
        ['WORDS', report.words], ['CHARACTERS', report.characters],
        ['NO SPACES', report.charactersWithoutSpaces], ['LINES', report.lines],
        ['PARAGRAPHS', report.paragraphs], ['SENTENCES', report.sentences],
        ['READING', report.readingMinutes],
      ];
      metrics.replaceChildren(...values.map(([label, value]) => {
        const item = document.createElement('div');
        const strong = document.createElement('strong');
        strong.textContent = String(value);
        const small = document.createElement('small');
        small.textContent = label;
        item.append(strong, small);
        return item;
      }));
      repeated.textContent = report.repeatedWords.length
        ? report.repeatedWords.map(item => item.word + ' (' + item.count + ')').join('  /  ')
        : 'No repeated words yet.';
      status.textContent = report.readingMinutes ? 'LOCAL ANALYSIS / ABOUT ' + report.readingMinutes + ' MINUTE(S)' : 'LOCAL / READY';
    };
    listen('input', event => {
      if (event.target === input) render();
    });
    const copy = async () => {
      try {
        const r = analyzeDoors98Text(input.value);
        const output = [
          'TEXT ANALYSIS', 'Words: ' + r.words, 'Characters: ' + r.characters,
          'Characters without spaces: ' + r.charactersWithoutSpaces, 'Lines: ' + r.lines,
          'Paragraphs: ' + r.paragraphs, 'Sentences: ' + r.sentences,
          'Estimated reading: ' + r.readingMinutes + ' minute(s)',
          'Repeated words: ' + (r.repeatedWords.map(item => item.word + ' (' + item.count + ')').join(', ') || 'None'),
        ].join('\n');
        await copyText(output);
        status.textContent = 'REPORT COPIED';
      } catch (error) { status.textContent = 'COPY FAILED / ' + String((error as Error).message).slice(0, 150); }
    };
    const download = () => {
      const r = analyzeDoors98Text(input.value);
      const lines = [
        'TEXT ANALYSIS', 'Words: ' + r.words, 'Characters: ' + r.characters,
        'Characters without spaces: ' + r.charactersWithoutSpaces, 'Lines: ' + r.lines,
        'Paragraphs: ' + r.paragraphs, 'Sentences: ' + r.sentences,
        'Estimated reading: ' + r.readingMinutes + ' minute(s)',
        'Repeated words: ' + (r.repeatedWords.map(item => item.word + ' (' + item.count + ')').join(', ') || 'None'),
      ];
      downloadText('doors98-text-analysis.txt', lines.join('\n'));
      status.textContent = 'REPORT EXPORTED';
    };
    listen('click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-textan-action]') : null;
      if (target?.dataset.textanAction === 'copy') void copy();
      if (target?.dataset.textanAction === 'download') download();
    });
    render();
  });
}

function createDateTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createBatchGame(view, (root, listen) => {
    const start = required<HTMLInputElement>(root, '[data-date-start]');
    const end = required<HTMLInputElement>(root, '[data-date-end]');
    const diff = required<HTMLElement>(root, '[data-date-result]');
    const base = required<HTMLInputElement>(root, '[data-date-base]');
    const offset = required<HTMLInputElement>(root, '[data-date-offset]');
    const added = required<HTMLElement>(root, '[data-date-added]');
    const status = required<HTMLElement>(root, '[data-date-status]');
    const today = new Date();
    const isoToday = today.toISOString().slice(0, 10);
    if (!base.value) base.value = isoToday;
    if (!start.value) start.value = isoToday;
    if (!end.value) end.value = isoToday;
    const runDiff = () => {
      try {
        const days = differenceDoors98Dates(start.value, end.value);
        diff.textContent = Math.abs(days) + ' day(s) ' + (days < 0 ? 'earlier' : days > 0 ? 'later' : 'apart (same day)');
        status.textContent = 'DATE DIFFERENCE / UTC CALENDAR DAYS';
      } catch (error) { diff.textContent = 'Choose two valid dates.'; status.textContent = String((error as Error).message); }
    };
    const runAdd = () => {
      try {
        const days = Number(offset.value);
        added.textContent = offsetDoors98Date(base.value, days);
        status.textContent = 'DATE SHIFT CALCULATED';
      } catch (error) { added.textContent = '-'; status.textContent = String((error as Error).message).slice(0, 160); }
    };
    listen('click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-date-action]') : null;
      if (target?.dataset.dateAction === 'diff') runDiff();
      if (target?.dataset.dateAction === 'add') runAdd();
    });
  });
}

function createHtmlEntityTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createBatchGame(view, (root, listen) => {
    const input = required<HTMLTextAreaElement>(root, '[data-entity-input]');
    const output = required<HTMLTextAreaElement>(root, '[data-entity-output]');
    const status = required<HTMLElement>(root, '[data-entity-status]');
    const run = (mode: 'encode' | 'decode') => {
      try {
        if (input.value.length > 500_000) throw new RangeError('Input is limited to 500,000 characters.');
        output.value = mode === 'encode' ? encodeDoors98HtmlEntities(input.value) : decodeDoors98HtmlEntities(input.value);
        status.textContent = mode.toUpperCase() + ' COMPLETE / ' + output.value.length + ' CHARACTERS / LOCAL TEXT ONLY';
      } catch (error) {
        output.value = '';
        status.textContent = 'CONVERSION ERROR / ' + String((error as Error).message || 'Invalid input.').slice(0, 160);
      }
    };
    listen('click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-entity-action]') : null;
      if (!target) return;
      if (target.dataset.entityAction === 'encode') run('encode');
      if (target.dataset.entityAction === 'decode') run('decode');
      if (target.dataset.entityAction === 'copy') {
        void copyText(output.value).then(
          () => { status.textContent = 'RESULT COPIED'; },
          error => { status.textContent = 'COPY FAILED / ' + String(error.message || error).slice(0, 150); },
        );
      }
      if (target.dataset.entityAction === 'download' && output.value) {
        downloadText('doors98-html-entities.txt', output.value);
        status.textContent = 'RESULT EXPORTED';
      }
    });
  });
}

function createAsciiTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createBatchGame(view, (root, listen) => {
    const source = required<HTMLInputElement>(root, '[data-ascii-source]');
    const style = required<HTMLSelectElement>(root, '[data-ascii-style]');
    const output = required<HTMLElement>(root, '[data-ascii-output]');
    const status = required<HTMLElement>(root, '[data-ascii-status]');
    const render = () => {
      output.textContent = createDoors98AsciiArt(source.value, style.value as 'block' | 'outline' | 'simple');
      status.textContent = source.value.length > 22 ? 'OUTPUT LIMITED TO 22 CHARACTERS' : 'ASCII BANNER READY';
    };
    listen('input', event => { if (event.target === source) render(); });
    listen('change', event => { if (event.target === style) render(); });
    listen('click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-ascii-action]') : null;
      if (target?.dataset.asciiAction === 'generate') render();
      if (target?.dataset.asciiAction === 'copy') {
        void copyText(output.textContent || '').then(
          () => { status.textContent = 'ART COPIED'; },
          error => { status.textContent = 'COPY FAILED / ' + String(error.message || error).slice(0, 150); },
        );
      }
      if (target?.dataset.asciiAction === 'download') {
        downloadText('doors98-ascii.txt', output.textContent || '');
        status.textContent = 'ART EXPORTED';
      }
    });
    render();
  });
}

function createPasswordTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createBatchGame(view, (root, listen) => {
    const size = required<HTMLInputElement>(root, '[data-pgen-size]');
    const length = required<HTMLOutputElement>(root, '[data-pgen-length]');
    const upper = required<HTMLInputElement>(root, '[data-pgen-upper]');
    const lower = required<HTMLInputElement>(root, '[data-pgen-lower]');
    const numbers = required<HTMLInputElement>(root, '[data-pgen-numbers]');
    const symbols = required<HTMLInputElement>(root, '[data-pgen-symbols]');
    const output = required<HTMLOutputElement>(root, '[data-pgen-output]');
    const status = required<HTMLElement>(root, '[data-pgen-status]');
    const generate = () => {
      try {
        const password = generateDoors98Password({
          length: Number(size.value), upper: upper.checked, lower: lower.checked,
          numbers: numbers.checked, symbols: symbols.checked,
        });
        output.textContent = password;
        status.textContent = 'SECURE PASSWORD GENERATED / NOT SAVED';
      } catch (error) {
        output.textContent = '';
        status.textContent = 'GENERATION ERROR / ' + String((error as Error).message || error).slice(0, 150);
      }
    };
    const updateLength = () => { length.textContent = size.value; };
    listen('input', event => { if (event.target === size) updateLength(); });
    listen('click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-pgen-action]') : null;
      if (target?.dataset.pgenAction === 'generate') generate();
      if (target?.dataset.pgenAction === 'copy') {
        void copyText(output.textContent || '').then(
          () => { status.textContent = 'PASSWORD COPIED'; },
          error => { status.textContent = 'COPY FAILED / ' + String(error.message || error).slice(0, 150); },
        );
      }
    });
    updateLength();
  });
}

function createPaletteTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createBatchGame(view, (root, listen) => {
    const base = required<HTMLInputElement>(root, '[data-palette-base]');
    const swatches = required<HTMLElement>(root, '[data-palette-swatches]');
    const status = required<HTMLElement>(root, '[data-palette-status]');
    let palette: string[] = [];
    const render = () => {
      try {
        palette = createDoors98Palette(base.value);
        const fragment = document.createDocumentFragment();
        palette.forEach((hex, index) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'd98-tool-swatch';
          button.dataset.paletteColour = hex;
          button.style.backgroundColor = hex;
          button.setAttribute('aria-label', 'Palette colour ' + (index + 1) + ' ' + hex);
          const code = document.createElement('span');
          code.textContent = hex.toUpperCase();
          button.append(code);
          fragment.append(button);
        });
        swatches.replaceChildren(fragment);
        status.textContent = 'FIVE COLOURS / ONE FAMILY';
      } catch (error) { status.textContent = String((error as Error).message).slice(0, 120); }
    };
    listen('input', event => { if (event.target === base) render(); });
    listen('click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-palette-action]') : null;
      if (target?.dataset.paletteAction === 'generate') render();
      if (target?.dataset.paletteAction === 'copy') {
        void copyText(palette.map((hex, index) => '--curioid-colour-' + (index + 1) + ': ' + hex + ';').join('\n')).then(
          () => { status.textContent = 'CSS VARIABLES COPIED'; },
          error => { status.textContent = 'COPY FAILED / ' + String(error.message || error).slice(0, 150); },
        );
      }
      const swatch = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-palette-colour]') : null;
      if (swatch?.dataset.paletteColour) {
        void copyText(swatch.dataset.paletteColour).then(
          () => { status.textContent = swatch.dataset.paletteColour + ' COPIED'; },
          error => { status.textContent = 'COPY FAILED / ' + String(error.message || error).slice(0, 150); },
        );
      }
      if (target?.dataset.paletteAction === 'download') {
        downloadText('doors98-palette.css', palette.map((hex, index) => '--curioid-colour-' + (index + 1) + ': ' + hex + ';').join('\n'));
        status.textContent = 'CSS PALETTE EXPORTED';
      }
    });
    render();
  });
}

function createContrastTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createBatchGame(view, (root, listen) => {
    const foreground = required<HTMLInputElement>(root, '[data-contrast-fg]');
    const background = required<HTMLInputElement>(root, '[data-contrast-bg]');
    const preview = required<HTMLElement>(root, '[data-contrast-preview]');
    const results = required<HTMLElement>(root, '[data-contrast-result]');
    const status = required<HTMLElement>(root, '[data-contrast-status]');
    const render = () => {
      try {
        const ratio = calculateDoors98Contrast(foreground.value, background.value);
        preview.style.color = foreground.value;
        preview.style.backgroundColor = background.value;
        const normalAa = ratio >= 4.5, largeAa = ratio >= 3, normalAaa = ratio >= 7, largeAaa = ratio >= 4.5;
        results.textContent = [
          'CONTRAST RATIO  ' + ratio.toFixed(2) + ':1',
          'AA NORMAL TEXT  ' + (normalAa ? 'PASS' : 'FAIL') + ' / 4.5:1',
          'AA LARGE TEXT   ' + (largeAa ? 'PASS' : 'FAIL') + ' / 3:1',
          'AAA NORMAL TEXT ' + (normalAaa ? 'PASS' : 'FAIL') + ' / 7:1',
          'AAA LARGE TEXT  ' + (largeAaa ? 'PASS' : 'FAIL') + ' / 4.5:1',
        ].join('\n');
        status.textContent = normalAa ? 'WCAG AA NORMAL TEXT PASSES' : largeAa ? 'LARGE TEXT PASSES AA; NORMAL TEXT DOES NOT' : 'CONTRAST NEEDS IMPROVEMENT';
      } catch (error) { results.textContent = ''; status.textContent = String((error as Error).message); }
    };
    listen('input', event => {
      if (event.target === foreground || event.target === background) render();
    });
    render();
  });
}

function createCsvTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createBatchGame(view, (root, listen) => {
    const input = required<HTMLTextAreaElement>(root, '[data-csvclean-input]');
    const output = required<HTMLTextAreaElement>(root, '[data-csvclean-output]');
    const status = required<HTMLElement>(root, '[data-csvclean-status]');
    let lastClean = '';
    const clean = () => {
      try {
        const result = cleanDoors98Csv(input.value);
        output.value = result.output;
        lastClean = result.output;
        status.textContent = result.rows.length + ' ROW(S) KEPT / ' + result.removedEmpty +
          ' EMPTY ROW(S) REMOVED / ' + result.removedDuplicates + ' DUPLICATE(S) REMOVED';
      } catch (error) {
        output.value = '';
        lastClean = '';
        status.textContent = 'CSV ERROR / ' + String((error as Error).message || 'Invalid CSV.').slice(0, 180);
      }
    };
    listen('click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-csvclean-action]') : null;
      if (!target) return;
      if (target.dataset.csvcleanAction === 'run') clean();
      if (target.dataset.csvcleanAction === 'copy') {
        void copyText(lastClean).then(
          () => { status.textContent = 'CLEANED CSV COPIED'; },
          error => { status.textContent = 'COPY FAILED / ' + String(error.message || error).slice(0, 150); },
        );
      }
      if (target.dataset.csvcleanAction === 'download' && lastClean) {
        downloadText('doors98-cleaned.csv', lastClean, 'text/csv;charset=utf-8');
        status.textContent = 'CLEANED CSV EXPORTED';
      }
    });
  });
}

export interface Doors98ToolsBatch {
  has(programId: string): programId is Doors98ToolsBatchId;
  open(programId: Doors98ToolsBatchId): Promise<void>;
  close(programId: Doors98ToolsBatchId): Promise<void>;
  pause(programId: Doors98ToolsBatchId): void;
  resume(programId: Doors98ToolsBatchId): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

function createGames(root: HTMLElement): Record<Doors98ToolsBatchId, Doors98ArcadeClassicsGame> {
  const views = Object.fromEntries(DOORS98_TOOLS_BATCH_IDS.map(id => {
    const view = root.querySelector<HTMLElement>('[data-native-program-view="' + id + '"]');
    if (!view) throw new Error('Doors98 is missing native tool view ' + id + '.');
    return [id, view];
  })) as Record<Doors98ToolsBatchId, HTMLElement>;
  return {
    'base64-lab': createBase64Tool(views['base64-lab']),
    'url-toolkit': createUrlTool(views['url-toolkit']),
    'text-analyzer': createTextAnalyzerTool(views['text-analyzer']),
    'date-calculator': createDateTool(views['date-calculator']),
    'html-entity-tool': createHtmlEntityTool(views['html-entity-tool']),
    'ascii-studio': createAsciiTool(views['ascii-studio']),
    'password-generator': createPasswordTool(views['password-generator']),
    'colour-palette': createPaletteTool(views['colour-palette']),
    'contrast-checker': createContrastTool(views['contrast-checker']),
    'csv-cleaner': createCsvTool(views['csv-cleaner']),
  };
}

export function createDoors98ToolsBatch(root: HTMLElement): Doors98ToolsBatch {
  const games = createGames(root);
  const has = (id: string): id is Doors98ToolsBatchId =>
    (DOORS98_TOOLS_BATCH_IDS as readonly string[]).includes(id);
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
