import type { Doors98ArcadeClassicsGame } from './doors98-arcade-classics-batch.ts';

export const DOORS98_WORKBENCH_NEXT_IDS = Object.freeze([
  'passphrase-lab', 'diff-studio', 'colour-workshop', 'html-workshop',
  'csv-workshop', 'regex-bench', 'type-studio', 'receipt-press',
] as const);
export type Doors98WorkbenchNextId = typeof DOORS98_WORKBENCH_NEXT_IDS[number];

type DiffRow = { readonly kind: 'same' | 'add' | 'remove'; readonly text: string };
type CsvRow = readonly string[];

function required<T extends Element>(root: HTMLElement, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error('Doors98 Workbench is missing ' + selector + '.');
  return element;
}

function downloadText(filename: string, value: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([value], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename.replace(/[\u0000-\u001f\u007f/\\<>:"|?*]/g, '_').slice(0, 120) || 'doors98-export.txt';
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

async function copyText(value: string): Promise<void> {
  if (!value) throw new Error('There is nothing to copy.');
  if (!navigator.clipboard?.writeText) throw new Error('Clipboard permission is unavailable. Select and copy the result manually.');
  await navigator.clipboard.writeText(value);
}

function createWorkbenchGame(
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
    const guarded: EventListener = event => {
      if (active && !paused) handler(event);
    };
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
      active = false;
      paused = true;
      await hooks.dispose?.();
      cleanups.splice(0).forEach(cleanup => cleanup());
    },
  };
}

const PASSPHRASE_WORDS = Object.freeze((
  'amber atlas birch brisk cedar circle cobalt coral creek delta ember fern field frost garden glass ' +
  'harbor hazel ivory juniper kestrel lantern lemon linen lunar maple meadow mellow mineral mint ' +
  'morning moss nickel north olive orbit paper pebble pepper pine planet plum quartz quiet river ' +
  'saffron silver slate solar sparrow spring stone summit tidal timber violet walnut window winter willow yellow'
).split(' '));

export function createDoors98Passphrase(
  wordCount: number,
  separator: string,
  capitalize: boolean,
  includeDigits: boolean,
  random: (target: Uint32Array) => Uint32Array,
): string {
  if (!Number.isInteger(wordCount) || wordCount < 3 || wordCount > 10) {
    throw new RangeError('Choose between three and ten words.');
  }
  if (separator.length > 4) throw new RangeError('The separator is too long.');
  const limit = Math.floor(0x1_0000_0000 / PASSPHRASE_WORDS.length) * PASSPHRASE_WORDS.length;
  const selected: string[] = [];
  while (selected.length < wordCount) {
    const values = random(new Uint32Array(Math.max(4, wordCount - selected.length)));
    for (const raw of values) {
      const value = raw >>> 0;
      if (value >= limit) continue;
      const word = PASSPHRASE_WORDS[value % PASSPHRASE_WORDS.length];
      selected.push(capitalize && word ? word[0]!.toUpperCase() + word.slice(1) : word ?? '');
      if (selected.length === wordCount) break;
    }
  }
  let result = selected.join(separator);
  if (includeDigits) {
    const digits = random(new Uint32Array(1))[0] ?? 0;
    result += separator + String((digits >>> 0) % 10_000).padStart(4, '0');
  }
  return result;
}

export function compareDoors98Text(left: string, right: string, maxLines = 500): DiffRow[] {
  const a = String(left).replace(/\r\n?/g, '\n').split('\n');
  const b = String(right).replace(/\r\n?/g, '\n').split('\n');
  if (a.length > maxLines || b.length > maxLines || a.length * b.length > 250_000) {
    throw new RangeError('Comparison is limited to 500 lines per side.');
  }
  const rows = a.length + 1;
  const columns = b.length + 1;
  const dp = Array.from({ length: rows }, () => new Uint16Array(columns));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      dp[i]![j] = a[i] === b[j]
        ? (dp[i + 1]![j + 1] ?? 0) + 1
        : Math.max(dp[i + 1]![j] ?? 0, dp[i]![j + 1] ?? 0);
    }
  }
  const output: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      output.push({ kind: 'same', text: a[i] ?? '' });
      i += 1;
      j += 1;
    } else if (j < b.length && (i === a.length || (dp[i]![j + 1] ?? 0) >= (dp[i + 1]![j] ?? 0))) {
      output.push({ kind: 'add', text: b[j] ?? '' });
      j += 1;
    } else {
      output.push({ kind: 'remove', text: a[i] ?? '' });
      i += 1;
    }
  }
  return output;
}

function hexToRgb(hex: string): [number, number, number] {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new TypeError('Choose a six-digit HEX colour.');
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function srgbLinear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function getDoors98ContrastRatio(first: string, second: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = hexToRgb(hex).map(srgbLinear);
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const a = luminance(first), b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function createDoors98ColourPalette(base: string): string[] {
  const [r, g, b] = hexToRgb(base);
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const lightness = (max + min) / 2;
  const delta = max - min;
  let hue = 0;
  let saturation = 0;
  if (delta) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));
    if (max === r / 255) hue = ((g - b) / 255 / delta) % 6;
    else if (max === g / 255) hue = (b - r) / 255 / delta + 2;
    else hue = (r - g) / 255 / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  const make = (degrees: number, light: number) => {
    const c = (1 - Math.abs(2 * light - 1)) * saturation;
    const x = c * (1 - Math.abs((degrees / 60) % 2 - 1));
    const m = light - c / 2;
    const raw = degrees < 60 ? [c, x, 0] : degrees < 120 ? [x, c, 0] :
      degrees < 180 ? [0, c, x] : degrees < 240 ? [0, x, c] :
      degrees < 300 ? [x, 0, c] : [c, 0, x];
    return rgbToHex((raw[0]! + m) * 255, (raw[1]! + m) * 255, (raw[2]! + m) * 255);
  };
  return [
    base.toLowerCase(), make((hue + 30) % 360, lightness), make((hue + 180) % 360, lightness),
    make((hue + 210) % 360, lightness), make((hue + 300) % 360, lightness),
  ];
}

export function parseDoors98Csv(text: string): CsvRow[] {
  if (text.length > 1_000_000) throw new RangeError('CSV source is limited to 1 MB.');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let afterQuote = false;
  let cells = 0;
  const pushCell = () => {
    if (field.length > 10_000) throw new RangeError('A CSV cell exceeds 10,000 characters.');
    if (row.length >= 30) throw new RangeError('CSV supports at most 30 columns.');
    row.push(field);
    field = '';
    afterQuote = false;
    cells += 1;
    if (cells > 6_000) throw new RangeError('CSV supports at most 6,000 cells.');
  };
  const pushRow = () => {
    pushCell();
    rows.push(row);
    row = [];
    if (rows.length > 200) throw new RangeError('CSV supports at most 200 rows.');
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] ?? '';
    if (i === 0 && ch === '\uFEFF') continue;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') { quoted = false; afterQuote = true; }
      else field += ch;
    } else if (afterQuote) {
      if (ch === ',') pushCell();
      else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') i += 1;
        pushRow();
      } else throw new Error('Unexpected character after a quoted CSV field.');
    } else if (ch === '"') {
      if (field.length) throw new Error('A quote must appear at the start of a CSV field.');
      quoted = true;
    } else if (ch === ',') pushCell();
    else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      pushRow();
    } else field += ch;
    if (field.length > 10_000) throw new RangeError('A CSV cell exceeds 10,000 characters.');
  }
  if (quoted) throw new Error('CSV ends inside an unfinished quoted field.');
  if (field !== '' || row.length || afterQuote) pushRow();
  return rows;
}

function quoteCsvCell(value: string): string {
  return /[",\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
}

export function buildDoors98HtmlPreviewDocument(html: string, css: string): string {
  if (html.length > 250_000 || css.length > 100_000) throw new RangeError('HTML is limited to 250 KB and CSS to 100 KB.');
  const policy = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="' + policy + '">' +
    '<style>' + css + '</style></head><body>' + html + '</body></html>';
}

export function formatDoors98Receipt(
  merchant: string,
  rows: readonly { readonly name: string; readonly quantity: number; readonly price: number }[],
  taxPercent: number,
  date: string,
): string {
  if (merchant.trim().length < 1 || merchant.length > 100) throw new TypeError('Enter a shop or merchant name.');
  if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) throw new RangeError('Tax must be between zero and one hundred percent.');
  if (rows.length < 1 || rows.length > 30) throw new RangeError('A receipt needs between one and thirty items.');
  let subtotal = 0;
  const lines = rows.map(row => {
    if (!row.name.trim() || row.name.length > 100 || !Number.isSafeInteger(row.quantity) ||
        row.quantity < 1 || row.quantity > 999 || !Number.isFinite(row.price) ||
        row.price < 0 || row.price > 1_000_000) throw new TypeError('Check each item name, quantity and unit price.');
    const total = row.quantity * row.price;
    if (!Number.isFinite(total) || total > 10_000_000) throw new RangeError('Receipt total exceeds the limit.');
    subtotal += total;
    return row.name.trim() + '  x' + row.quantity + '  ' + total.toFixed(2);
  });
  const tax = subtotal * taxPercent / 100;
  const total = subtotal + tax;
  return [
    merchant.trim().toUpperCase(), date, '--------------------------------',
    ...lines, '--------------------------------',
    'SUBTOTAL  ' + subtotal.toFixed(2), 'TAX ' + taxPercent.toFixed(2) + '%  ' + tax.toFixed(2),
    'TOTAL  ' + total.toFixed(2), 'Thank you.',
  ].join('\n');
}

function createPassphraseTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createWorkbenchGame(view, (root, listen) => {
    const words = required<HTMLSelectElement>(root, '[data-passphrase-words]');
    const separator = required<HTMLSelectElement>(root, '[data-passphrase-separator]');
    const digits = required<HTMLInputElement>(root, '[data-passphrase-digits]');
    const capital = required<HTMLInputElement>(root, '[data-passphrase-capitalize]');
    const output = required<HTMLElement>(root, '[data-passphrase-output]');
    const status = required<HTMLElement>(root, '[data-passphrase-status]');
    const generate = required<HTMLButtonElement>(root, '[data-passphrase-generate]');
    const copy = required<HTMLButtonElement>(root, '[data-passphrase-copy]');
    const run = () => {
      try {
        if (!window.crypto?.getRandomValues) throw new Error('Secure browser randomness is unavailable.');
        output.textContent = createDoors98Passphrase(Number(words.value), separator.value,
          capital.checked, digits.checked, target => window.crypto.getRandomValues(target));
        status.textContent = 'SECURE PASSPHRASE GENERATED / KEEP IT PRIVATE';
      } catch (error) {
        output.textContent = '';
        status.textContent = String((error as Error).message || error).slice(0, 180);
      }
    };
    listen(generate, 'click', run);
    listen(copy, 'click', () => {
      void copyText(output.textContent ?? '').then(
        () => { status.textContent = 'PASSPHRASE COPIED'; },
        () => { status.textContent = 'COPY UNAVAILABLE / SELECT THE PASSPHRASE MANUALLY'; },
      );
    });
    listen(words, 'change', run);
    listen(separator, 'change', run);
    listen(digits, 'change', run);
    listen(capital, 'change', run);
    run();
    return { open() { run(); } };
  });
}

function createDiffTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createWorkbenchGame(view, (root, listen) => {
    const left = required<HTMLTextAreaElement>(root, '[data-diff-left]');
    const right = required<HTMLTextAreaElement>(root, '[data-diff-right]');
    const result = required<HTMLElement>(root, '[data-diff-result]');
    const status = required<HTMLElement>(root, '[data-diff-status]');
    const runButton = required<HTMLButtonElement>(root, '[data-diff-run]');
    const exportButton = required<HTMLButtonElement>(root, '[data-diff-export]');
    let report = '';
    const compare = () => {
      try {
        const rows = compareDoors98Text(left.value, right.value);
        const fragment = document.createDocumentFragment();
        let added = 0, removed = 0, same = 0;
        for (const entry of rows) {
          const line = document.createElement('div');
          line.className = 'd98-diff-' + entry.kind;
          const marker = document.createElement('b');
          marker.textContent = entry.kind === 'same' ? ' ' : entry.kind === 'add' ? '+' : '−';
          const text = document.createElement('code');
          text.textContent = entry.text || ' ';
          line.append(marker, text);
          fragment.append(line);
          if (entry.kind === 'add') added += 1;
          else if (entry.kind === 'remove') removed += 1;
          else same += 1;
        }
        result.replaceChildren(fragment);
        report = rows.map(entry => (entry.kind === 'same' ? ' ' : entry.kind === 'add' ? '+' : '-') + ' ' + entry.text).join('\n');
        status.textContent = added + ' ADDED / ' + removed + ' REMOVED / ' + same + ' UNCHANGED';
        exportButton.disabled = false;
      } catch (error) {
        report = '';
        result.replaceChildren();
        status.textContent = String((error as Error).message || error).slice(0, 180);
        exportButton.disabled = true;
      }
    };
    listen(runButton, 'click', compare);
    listen(left, 'input', () => { status.textContent = 'UNSAVED COMPARISON'; });
    listen(right, 'input', () => { status.textContent = 'UNSAVED COMPARISON'; });
    listen(exportButton, 'click', () => {
      if (report) downloadText('doors98-text-diff.txt', report);
    });
    compare();
    return {};
  });
}

function createColourTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createWorkbenchGame(view, (root, listen) => {
    const input = required<HTMLInputElement>(root, '[data-colour-input]');
    const swatch = required<HTMLElement>(root, '[data-colour-swatch]');
    const hex = required<HTMLElement>(root, '[data-colour-hex]');
    const palette = required<HTMLElement>(root, '[data-colour-palette]');
    const white = required<HTMLElement>(root, '[data-colour-white]');
    const black = required<HTMLElement>(root, '[data-colour-black]');
    const aa = required<HTMLElement>(root, '[data-colour-aa]');
    const copy = required<HTMLButtonElement>(root, '[data-colour-copy]');
    const save = required<HTMLButtonElement>(root, '[data-colour-save]');
    const status = required<HTMLElement>(root, '[data-colour-status]');
    let css = '';
    const update = () => {
      try {
        const colours = createDoors98ColourPalette(input.value);
        palette.replaceChildren();
        for (const colour of colours) {
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.colourChoice = colour;
          button.style.setProperty('--swatch', colour);
          button.textContent = colour;
          button.title = colour;
          palette.append(button);
        }
        swatch.style.setProperty('--selected-colour', input.value);
        hex.textContent = input.value.toLowerCase();
        const onWhite = getDoors98ContrastRatio(input.value, '#ffffff');
        const onBlack = getDoors98ContrastRatio(input.value, '#000000');
        white.textContent = onWhite.toFixed(2) + ':1';
        black.textContent = onBlack.toFixed(2) + ':1';
        aa.textContent = Math.max(onWhite, onBlack) >= 4.5 ? 'PASS / BEST TEXT COLOUR' : 'FAIL';
        const ink = onWhite > onBlack ? '#ffffff' : '#000000';
        css = ':root { --room-accent: ' + input.value.toLowerCase() + '; --room-accent-ink: ' + ink + '; }\n';
        status.textContent = 'PALETTE READY / WCAG CONTRAST CALCULATED';
      } catch (error) {
        status.textContent = String((error as Error).message || error).slice(0, 160);
      }
    };
    listen(input, 'input', update);
    listen(palette, 'click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-colour-choice]') : null;
      if (!target || !palette.contains(target)) return;
      input.value = target.dataset.colourChoice ?? input.value;
      update();
    });
    listen(copy, 'click', () => {
      void copyText(css).then(() => { status.textContent = 'CSS COPIED'; }, () => { status.textContent = 'COPY UNAVAILABLE / SELECT THE HEX OR CSS MANUALLY'; });
    });
    listen(save, 'click', () => downloadText('doors98-colour-palette.css', css, 'text/css;charset=utf-8'));
    update();
    return {};
  });
}

function createHtmlTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createWorkbenchGame(view, (root, listen) => {
    const html = required<HTMLTextAreaElement>(root, '[data-html-source]');
    const css = required<HTMLTextAreaElement>(root, '[data-html-css]');
    const preview = required<HTMLIFrameElement>(root, '[data-html-preview]');
    const status = required<HTMLElement>(root, '[data-html-status]');
    const render = required<HTMLButtonElement>(root, '[data-html-render]');
    const exportButton = required<HTMLButtonElement>(root, '[data-html-export]');
    preview.setAttribute('sandbox', '');
    preview.referrerPolicy = 'no-referrer';
    const build = () => buildDoors98HtmlPreviewDocument(html.value, css.value);
    const update = () => {
      try {
        preview.srcdoc = build();
        status.textContent = 'PREVIEW UPDATED / SCRIPTS AND NETWORK ARE BLOCKED';
      } catch (error) {
        status.textContent = String((error as Error).message || error).slice(0, 180);
      }
    };
    listen(render, 'click', update);
    listen(html, 'input', () => { status.textContent = 'UNSAVED SOURCE / PREVIEW NOT UPDATED'; });
    listen(css, 'input', () => { status.textContent = 'UNSAVED SOURCE / PREVIEW NOT UPDATED'; });
    listen(exportButton, 'click', () => {
      try { downloadText('doors98-page.html', build(), 'text/html;charset=utf-8'); }
      catch (error) { status.textContent = String((error as Error).message || error).slice(0, 180); }
    });
    update();
    return { close() { preview.srcdoc = ''; }, open() { update(); } };
  });
}

function createCsvTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createWorkbenchGame(view, (root, listen) => {
    const source = required<HTMLTextAreaElement>(root, '[data-csv-source]');
    const grid = required<HTMLElement>(root, '[data-csv-grid]');
    const status = required<HTMLElement>(root, '[data-csv-status]');
    const preview = required<HTMLButtonElement>(root, '[data-csv-preview]');
    const addRow = required<HTMLButtonElement>(root, '[data-csv-add-row]');
    const exportButton = required<HTMLButtonElement>(root, '[data-csv-export]');
    const draw = () => {
      try {
        const rows = parseDoors98Csv(source.value);
        const table = document.createElement('table');
        const body = document.createElement('tbody');
        rows.forEach((row, index) => {
          const tr = document.createElement('tr');
          row.forEach(value => {
            const cell = document.createElement(index === 0 ? 'th' : 'td');
            cell.textContent = value;
            tr.append(cell);
          });
          body.append(tr);
        });
        table.append(body);
        grid.replaceChildren(table);
        status.textContent = rows.length + ' ROWS / ' + Math.max(0, ...rows.map(row => row.length)) + ' COLUMNS';
        exportButton.disabled = rows.length === 0;
        return rows;
      } catch (error) {
        grid.replaceChildren();
        status.textContent = 'CSV NOT READY / ' + String((error as Error).message || error).slice(0, 160);
        exportButton.disabled = true;
        return null;
      }
    };
    listen(preview, 'click', draw);
    listen(source, 'input', () => { status.textContent = 'UNSAVED CSV SOURCE'; });
    listen(addRow, 'click', () => {
      const rows = draw();
      if (!rows) return;
      const columns = Math.max(1, ...rows.map(row => row.length));
      if (rows.length >= 200 || rows.length * columns >= 6_000) {
        status.textContent = 'TABLE LIMIT / 200 ROWS OR 6,000 CELLS';
        return;
      }
      rows.push(Array(columns).fill(''));
      source.value = rows.map(row => row.map(quoteCsvCell).join(',')).join('\r\n');
      draw();
    });
    listen(exportButton, 'click', () => {
      const rows = draw();
      if (!rows) return;
      const csv = rows.map(row => row.map(quoteCsvCell).join(',')).join('\r\n');
      downloadText('doors98-table.csv', '\uFEFF' + csv, 'text/csv;charset=utf-8');
    });
    draw();
    return {};
  });
}

function createRegexTool(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createWorkbenchGame(view, (root, listen) => {
    const pattern = required<HTMLInputElement>(root, '[data-regex-pattern]');
    const flags = required<HTMLInputElement>(root, '[data-regex-flags]');
    const source = required<HTMLTextAreaElement>(root, '[data-regex-source]');
    const count = required<HTMLElement>(root, '[data-regex-count]');
    const result = required<HTMLElement>(root, '[data-regex-results]');
    const run = required<HTMLButtonElement>(root, '[data-regex-run]');
    let worker: Worker | null = null;
    let workerUrl = '';
    let timeout = 0;
    const stop = () => {
      if (timeout) window.clearTimeout(timeout);
      timeout = 0;
      if (worker) worker.terminate();
      worker = null;
      if (workerUrl) URL.revokeObjectURL(workerUrl);
      workerUrl = '';
    };
    const showError = (label: string, message: string) => {
      count.textContent = label;
      result.textContent = message.slice(0, 1_200);
      stop();
    };
    const execute = () => {
      stop();
      if (pattern.value.length > 300 || source.value.length > 50_000) {
        showError('INPUT LIMIT EXCEEDED', 'Patterns are limited to 300 characters and source text to 50,000 characters.');
        return;
      }
      if (!/^[gimsuyd]*$/.test(flags.value) || new Set(flags.value).size !== flags.value.length) {
        showError('INVALID FLAGS', 'Use each supported regular-expression flag at most once.');
        return;
      }
      const workerSource = "self.onmessage=e=>{try{const d=e.data,r=new RegExp(d.pattern,d.flags),out=[];let m,n=0,truncated=false;while((m=r.exec(d.text))!==null){n++;if(out.length<250)out.push({index:m.index,match:String(m[0]??'').slice(0,240),groups:Array.from(m).slice(1,13).map(x=>x===undefined?null:String(x).slice(0,160))});else{truncated=true;break;}if(!r.global)break;if(m[0]===''){r.lastIndex++;if(r.lastIndex>d.text.length)break;}if(n>=5000){truncated=true;break;}}self.postMessage({ok:true,out,scanned:n,truncated});}catch(error){self.postMessage({ok:false,error:String(error).slice(0,1000)});}};";
      count.textContent = 'SEARCHING...';
      result.textContent = '';
      try {
        workerUrl = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
        worker = new Worker(workerUrl);
        worker.onmessage = event => {
          const data = event.data as { ok?: boolean; error?: string; out?: { index: number; match: string; groups: (string | null)[] }[]; scanned?: number; truncated?: boolean } | null;
          if (!data || typeof data !== 'object') { showError('WORKER ERROR', 'The regular-expression worker returned an invalid result.'); return; }
          if (!data.ok) { showError('REGEX ERROR', data.error ?? 'Invalid expression.'); return; }
          const matches = Array.isArray(data.out) ? data.out : [];
          count.textContent = String(data.scanned ?? matches.length) + ' MATCHES' + (data.truncated ? ' / OUTPUT CAPPED' : '');
          result.textContent = matches.map(item =>
            item.index + ': ' + JSON.stringify(item.match) + (item.groups.length ? ' / GROUPS ' + JSON.stringify(item.groups) : '')
          ).join('\n') || 'No matches.';
          stop();
        };
        worker.onerror = event => { event.preventDefault(); showError('WORKER ERROR', 'The worker failed or exceeded its time budget and was terminated.'); };
        worker.postMessage({ pattern: pattern.value, flags: flags.value, text: source.value });
        timeout = window.setTimeout(() => showError('TIME LIMIT', 'The expression exceeded 300 ms and was terminated. Simplify the pattern or shorten the input.'), 300);
      } catch (error) {
        showError('WORKER UNAVAILABLE', String((error as Error).message || error));
      }
    };
    listen(run, 'click', execute);
    listen(pattern, 'input', () => { count.textContent = 'PATTERN CHANGED / RUN AGAIN'; });
    listen(flags, 'input', () => { count.textContent = 'FLAGS CHANGED / RUN AGAIN'; });
    listen(source, 'input', () => { count.textContent = 'SOURCE CHANGED / RUN AGAIN'; });
    return { close() { stop(); }, dispose() { stop(); } };
  });
}

function createTypeStudio(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createWorkbenchGame(view, (root, listen) => {
    const sample = required<HTMLInputElement>(root, '[data-type-sample]');
    const font = required<HTMLSelectElement>(root, '[data-type-font]');
    const size = required<HTMLInputElement>(root, '[data-type-size]');
    const weight = required<HTMLSelectElement>(root, '[data-type-weight]');
    const spacing = required<HTMLInputElement>(root, '[data-type-spacing]');
    const preview = required<HTMLElement>(root, '[data-type-preview]');
    const cssOut = required<HTMLElement>(root, '[data-type-css]');
    const status = required<HTMLElement>(root, '[data-type-status]');
    const copy = required<HTMLButtonElement>(root, '[data-type-copy]');
    const download = required<HTMLButtonElement>(root, '[data-type-download]');
    let css = '';
    const update = () => {
      const fontSize = Math.max(12, Math.min(80, Number(size.value) || 32));
      const letterSpacing = Math.max(-2, Math.min(12, Number(spacing.value) || 0));
      preview.textContent = sample.value || 'The quick brown fox jumps over the lazy dog.';
      preview.style.fontFamily = font.value;
      preview.style.fontSize = fontSize + 'px';
      preview.style.fontWeight = weight.value;
      preview.style.letterSpacing = letterSpacing / 10 + 'em';
      css = '.doors98-type-specimen {\\n' +
        '  font-family: ' + font.value + ';\\n' +
        '  font-size: ' + fontSize + 'px;\\n' +
        '  font-weight: ' + weight.value + ';\\n' +
        '  letter-spacing: ' + (letterSpacing / 10) + 'em;\\n' +
        '}\\n';
      cssOut.textContent = css;
      status.textContent = 'TYPE SPECIMEN UPDATED';
    };
    listen(sample, 'input', update);
    listen(font, 'change', update);
    listen(size, 'input', update);
    listen(weight, 'change', update);
    listen(spacing, 'input', update);
    listen(copy, 'click', () => {
      void copyText(css).then(() => { status.textContent = 'CSS COPIED'; }, () => { status.textContent = 'COPY UNAVAILABLE / SELECT THE CSS MANUALLY'; });
    });
    listen(download, 'click', () => downloadText('doors98-type-specimen.css', css, 'text/css;charset=utf-8'));
    update();
    return {};
  });
}

function createReceiptPress(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createWorkbenchGame(view, (root, listen) => {
    const merchant = required<HTMLInputElement>(root, '[data-receipt-merchant]');
    const date = required<HTMLInputElement>(root, '[data-receipt-date]');
    const items = required<HTMLTextAreaElement>(root, '[data-receipt-items]');
    const tax = required<HTMLInputElement>(root, '[data-receipt-tax]');
    const report = required<HTMLElement>(root, '[data-receipt-report]');
    const status = required<HTMLElement>(root, '[data-receipt-status]');
    const create = required<HTMLButtonElement>(root, '[data-receipt-create]');
    const download = required<HTMLButtonElement>(root, '[data-receipt-download]');
    let receipt = '';
    const build = () => {
      const rows = items.value.split(/\r?\n/).filter(line => line.trim()).map(line => {
        const [name = '', quantity = '1', price = ''] = line.split('|');
        return { name: name.trim(), quantity: Number(quantity), price: Number(price) };
      });
      return formatDoors98Receipt(merchant.value, rows, Number(tax.value), date.value);
    };
    const render = () => {
      try {
        receipt = build();
        report.textContent = receipt;
        status.textContent = 'RECEIPT READY / REVIEW BEFORE USE';
        download.disabled = false;
      } catch (error) {
        receipt = '';
        report.textContent = '';
        status.textContent = String((error as Error).message || error).slice(0, 180);
        download.disabled = true;
      }
    };
    listen(create, 'click', render);
    listen(merchant, 'input', () => { status.textContent = 'UNSAVED RECEIPT'; });
    listen(items, 'input', () => { status.textContent = 'UNSAVED RECEIPT'; });
    listen(tax, 'input', () => { status.textContent = 'UNSAVED RECEIPT'; });
    listen(download, 'click', () => { if (receipt) downloadText('doors98-receipt.txt', receipt); });
    render();
    return {};
  });
}

export interface Doors98WorkbenchNextBatch {
  has(programId: string): programId is Doors98WorkbenchNextId;
  open(programId: Doors98WorkbenchNextId): Promise<void>;
  close(programId: Doors98WorkbenchNextId): Promise<void>;
  pause(programId: Doors98WorkbenchNextId): void;
  resume(programId: Doors98WorkbenchNextId): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

function createGames(root: HTMLElement): Record<Doors98WorkbenchNextId, Doors98ArcadeClassicsGame> {
  const views = Object.fromEntries(DOORS98_WORKBENCH_NEXT_IDS.map(id => {
    const view = root.querySelector<HTMLElement>('[data-native-program-view="' + id + '"]');
    if (!view) throw new Error('Doors98 Workbench is missing native view ' + id + '.');
    return [id, view];
  })) as Record<Doors98WorkbenchNextId, HTMLElement>;
  return {
    'passphrase-lab': createPassphraseTool(views['passphrase-lab']),
    'diff-studio': createDiffTool(views['diff-studio']),
    'colour-workshop': createColourTool(views['colour-workshop']),
    'html-workshop': createHtmlTool(views['html-workshop']),
    'csv-workshop': createCsvTool(views['csv-workshop']),
    'regex-bench': createRegexTool(views['regex-bench']),
    'type-studio': createTypeStudio(views['type-studio']),
    'receipt-press': createReceiptPress(views['receipt-press']),
  };
}

export function createDoors98WorkbenchNextBatch(root: HTMLElement): Doors98WorkbenchNextBatch {
  const games = createGames(root);
  const has = (id: string): id is Doors98WorkbenchNextId =>
    (DOORS98_WORKBENCH_NEXT_IDS as readonly string[]).includes(id);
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
