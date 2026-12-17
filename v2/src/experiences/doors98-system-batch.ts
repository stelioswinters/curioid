import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';

export const DOORS98_SYSTEM_BATCH_IDS = Object.freeze([
  'settings', 'task-manager', 'program-manager', 'network-console', 'terminal', 'help',
  'defrag', 'archive-cabinet', 'registry-editor', 'print-queue', 'device-manager',
  'system-restore', 'passphrase-lab', 'cipher-room', 'password-studio',
  'system-dashboard', 'startup-manager',
] as const);
export type Doors98SystemProgramId = typeof DOORS98_SYSTEM_BATCH_IDS[number];

export interface Doors98SystemProgram { readonly id: string; readonly title: string; readonly groupTitle?: string; readonly roomTitle?: string; readonly description?: string; readonly migrationStatus?: string; }
export interface Doors98SystemBatch {
  has(id: string): id is Doors98SystemProgramId;
  open(id: Doors98SystemProgramId): Promise<void>;
  close(id: string): Promise<void>;
  pause(id: string): void;
  resume(id: string): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
  setLaunchHandler(handler: (id: string) => Promise<void> | void): void;
  setActiveProgramProvider(provider: () => string): void;
}

const SETTINGS_RECORD = 'system-settings';
const STARTUP_RECORD = 'system-startup-profile';
const PRINT_QUEUE_RECORD = 'system-print-queue';
const SNAPSHOT_FORMAT = 'curioid-doors98-system-restore';
const MAX_SNAPSHOT_CHARS = 10_000_000;
const MAX_PRINT_TEXT = 25_000;
const WORDS = Object.freeze(('amber anchor apple arch atlas autumn badge bamboo beacon berry birch bison bloom blue breeze brick brook cabin cactus cedar cello chalk cherry cinder citrus cloud cobalt comet coral copper crane creek crystal dawn delta desert dove drift ember falcon fern field fjord flame forest fossil frost garden harbor hazel heron honey indigo island ivory jasmine jigsaw juniper kernel kiwi lagoon lantern laurel lemon linen lotus lunar maple marble meadow mercury meteor mint mosaic mountain nectar nickel night ocean olive onyx opal orbit orchid otter paddle paper pebble pepper phoenix pine planet plum pocket prairie prism quartz radar rain raven reed ribbon river rocket saffron sail silver sky solstice sparrow spruce star stone summit sunrise thistle timber topaz tulip umber valley velvet violet walnut willow wind winter yonder').split(' '));

const HELP = [
  ['Start menu and program catalogue','Desktop','Search the Start menu by name, group or room. Entries marked NOT YET MIGRATED cannot be launched as native programs.'],
  ['Windows and program lifecycle','Desktop','Doors98 hosts one foreground native program at a time. Return to the desktop before opening another program. Closing a window does not erase its saved records.'],
  ['Key Ring and Returned Keys','Files','The Key Ring stores user-selected files in this browser. Use Key Ring Portable Backup for original binary attachments. Record-only snapshots do not contain file bytes.'],
  ['Downloads Room','Files','Connect a folder only after the browser asks for permission. Folder handles must be reconnected by the user after a new profile or permission reset.'],
  ['System Restore','Recovery','System Restore validates owner and schema, then adds only missing records. Existing records are never overwritten. Key Ring binary assets are excluded.'],
  ['Archive Cabinet','Files','Archive Cabinet exports JSON records. It does not execute files or include Key Ring binary bytes.'],
  ['Privacy and local storage','Privacy','These system utilities work in this browser. Browser diagnostics show only values the browser exposes.'],
  ['Terminal command safety','Tools','Terminal accepts a small allowlist of informational commands and native program launch requests. It does not execute JavaScript or operating-system commands.'],
  ['Passwords and passphrases','Security','Password Studio and Passphrase Lab use the browser cryptographic random generator. Cipher Room is educational, not secure encryption.'],
  ['Print Queue','Tools','Print Queue manages text jobs inside Doors98. The browser does not expose the operating-system print spooler or installed printers.'],
] as const;

function required<T extends Element>(root: ParentNode, selector: string): T {
  const item = root.querySelector<T>(selector);
  if (!item) throw new Error('Doors98 System program is missing ' + selector + '.');
  return item;
}
function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function bytesLabel(bytes: number): string {
  if (bytes < 1024) return Math.round(bytes) + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}
function downloadText(filename: string, value: string, mime = 'application/json;charset=utf-8'): void {
  const blob = new Blob([value], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.replace(/[\u0000-\u001f\u007f/\\<>:"|?*]/g, '_').slice(0, 120);
  link.hidden = true; document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function randomIndex(length: number): number {
  if (!Number.isSafeInteger(length) || length < 1 || length > 256) throw new RangeError('Random selection size is invalid.');
  const limit = 256 - (256 % length);
  const sample = new Uint8Array(1);
  for (let attempt = 0; attempt < 256; attempt += 1) {
    crypto.getRandomValues(sample);
    const value = sample[0] ?? 0;
    if (value < limit) return value % length;
  }
  throw new Error('Secure random sampling failed.');
}
export function transformDoors98Cipher(value: string, shift: number, direction: 'encode' | 'decode' = 'encode'): string {
  if (typeof value !== 'string' || value.length > 50_000) throw new RangeError('Cipher Room supports up to 50,000 characters.');
  if (!Number.isInteger(shift) || shift < -25 || shift > 25) throw new RangeError('Shift must be an integer from -25 to 25.');
  const applied = ((direction === 'decode' ? -shift : shift) % 26 + 26) % 26;
  return value.replace(/[a-z]/gi, character => {
    const base = character === character.toUpperCase() ? 65 : 97;
    return String.fromCharCode(base + ((character.charCodeAt(0) - base + applied) % 26));
  });
}
export function generateDoors98Password(length: number, groups: { upper: boolean; lower: boolean; digits: boolean; symbols: boolean }): string {
  if (!Number.isSafeInteger(length) || length < 8 || length > 128) throw new RangeError('Password length must be between 8 and 128 characters.');
  const sets: string[] = [];
  if (groups.upper) sets.push('ABCDEFGHJKLMNPQRSTUVWXYZ');
  if (groups.lower) sets.push('abcdefghijkmnopqrstuvwxyz');
  if (groups.digits) sets.push('23456789');
  if (groups.symbols) sets.push('!#$%&()*+,-./:;<=>?@[]^_{|}~');
  if (!sets.length) throw new Error('Choose at least one character group.');
  const pool = sets.join('');
  const chars = sets.map(set => set[randomIndex(set.length)] ?? '');
  while (chars.length < length) chars.push(pool[randomIndex(pool.length)] ?? '');
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j] ?? '', chars[i] ?? ''];
  }
  return chars.join('');
}
export function generateDoors98Passphrase(wordCount: number): string {
  if (!Number.isSafeInteger(wordCount) || wordCount < 4 || wordCount > 8) throw new RangeError('Choose between four and eight words.');
  return Array.from({ length: wordCount }, () => WORDS[randomIndex(WORDS.length)] ?? 'river').join('-');
}

type RestoreRecord = { readonly id: string; readonly schemaVersion: number; readonly payload: JsonValue };
export function validateDoors98SystemSnapshot(value: unknown, owner: string, namespace: string, schemaVersion = 1): { readonly createdAt: string; readonly records: readonly RestoreRecord[] } {
  const snapshot = object(value);
  if (!snapshot || snapshot.format !== SNAPSHOT_FORMAT || snapshot.version !== 1 ||
      snapshot.ownerAppId !== owner || snapshot.namespace !== namespace ||
      typeof snapshot.createdAt !== 'string' || !Number.isFinite(Date.parse(snapshot.createdAt)) ||
      !Array.isArray(snapshot.records) || snapshot.records.length > 1000) {
    throw new Error('This restore file does not match the Doors98 owner, namespace or supported format.');
  }
  const seen = new Set<string>();
  const records = snapshot.records.map((entry): RestoreRecord => {
    const record = object(entry);
    if (!record || typeof record.id !== 'string' || !/^[a-z0-9][a-z0-9._:-]{0,159}$/i.test(record.id) ||
        record.id === 'key-ring' || record.id === 'system-restore-points' ||
        record.schemaVersion !== schemaVersion || !('payload' in record) || seen.has(record.id)) {
      throw new Error('The restore file contains an invalid, duplicate or unsupported record. No records were changed.');
    }
    const serialized = JSON.stringify(record.payload);
    if (serialized.length > 2_000_000) throw new Error('A restore record exceeds the supported size.');
    const check = (item: unknown, depth: number, budget: { count: number }): boolean => {
      budget.count += 1;
      if (budget.count > 50_000 || depth > 32) return false;
      if (item === null || typeof item === 'string' || typeof item === 'boolean') return true;
      if (typeof item === 'number') return Number.isFinite(item);
      if (Array.isArray(item)) return item.every(child => check(child, depth + 1, budget));
      const data = object(item);
      if (!data) return false;
      return Object.entries(data).every(([key, child]) => key !== '__proto__' && key !== 'prototype' && key !== 'constructor' && check(child, depth + 1, budget));
    };
    if (!check(record.payload, 0, { count: 0 })) throw new Error('The restore file contains unsafe or deeply nested data.');
    seen.add(record.id);
    return { id: record.id, schemaVersion: record.schemaVersion, payload: record.payload as JsonValue };
  });
  return { createdAt: snapshot.createdAt, records };
}

const DEFINITIONS: Record<Doors98SystemProgramId, { title: string; intro: string; html: string }> = {
  settings: { title: 'Control Panel', intro: 'Change workspace preferences saved under the Doors98 owner.', html: '<div class="d98-sys-grid"><label>WORKSPACE DENSITY<select data-sys-density><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label><label>MOTION<select data-sys-motion><option value="normal">Normal</option><option value="reduced">Reduced</option></select></label><label>CONTRAST<select data-sys-contrast><option value="normal">Standard</option><option value="high">High contrast</option></select></label></div><div class="d98-sys-actions"><button data-sys-action="save-settings">SAVE PREFERENCES</button><button data-sys-action="reset-settings">RESET PANEL</button></div><p data-sys-status role="status" aria-live="polite"></p>' },
  'task-manager': { title: 'Doors98 Task Manager', intro: 'Inspect the current foreground program and its Doors98 record usage.', html: '<div class="d98-sys-grid" data-sys-task-stats></div><div class="d98-sys-actions"><button data-sys-action="refresh-task">REFRESH SESSION</button><button data-sys-action="return-desktop">RETURN TO DESKTOP</button></div><p class="d98-sys-note">This view reports the browser session only. It cannot inspect operating-system processes, CPU utilization or physical RAM.</p>' },
  'program-manager': { title: 'Program Manager', intro: 'Browse the full legacy catalogue. Only native 2.1 launch paths can be opened.', html: '<input class="d98-sys-search" type="search" data-sys-program-search placeholder="Filter by name, group or room" aria-label="Filter programs" /><div class="d98-sys-list" data-sys-program-list></div><p data-sys-status role="status" aria-live="polite"></p>' },
  'network-console': { title: 'Network Console', intro: 'Review browser network hints without scanning networks or contacting remote services.', html: '<div class="d98-sys-grid" data-sys-network-stats></div><button data-sys-action="refresh-network">REFRESH NETWORK HINTS</button><p class="d98-sys-note">This console does not probe hosts, enumerate networks or send test traffic.</p>' },
  terminal: { title: 'INDOS Terminal', intro: 'A local command prompt for Doors98 information and native program shortcuts.', html: '<div class="d98-sys-terminal" data-sys-terminal-log role="log" aria-live="polite">INDOS 2.1 / LOCAL DESKTOP SHELL\nType HELP to list supported commands.</div><form data-sys-terminal-form><label>COMMAND<input data-sys-terminal-input maxlength="120" autocomplete="off" spellcheck="false" /></label><button type="submit">RUN</button></form><p class="d98-sys-note">No JavaScript, host shell, external command or arbitrary file execution is available.</p>' },
  help: { title: 'Doors98 Help', intro: 'Search the built-in guide to programs, files, privacy and recovery.', html: '<input class="d98-sys-search" type="search" data-sys-help-search placeholder="Search help" aria-label="Search Help" /><div class="d98-sys-list" data-sys-help-list></div><p data-sys-status role="status" aria-live="polite"></p>' },
  defrag: { title: 'Desktop Organizer', intro: 'Rebuild and sort the Doors98 record index. This does not modify or defragment your computer disk.', html: '<label>SORT INDEX<select data-sys-sort><option value="id">Record ID</option><option value="size">Payload size</option><option value="updated">Last updated</option></select></label><button data-sys-action="scan-records">SCAN DOORS98 INDEX</button><div class="d98-sys-list" data-sys-record-list></div><p data-sys-status role="status" aria-live="polite">No records scanned yet.</p>' },
  'archive-cabinet': { title: 'Archive Cabinet', intro: 'Create a portable JSON archive of owner-scoped records or inspect a previous archive.', html: '<div class="d98-sys-actions"><button data-sys-action="export-archive">EXPORT RECORD ARCHIVE</button><label>INSPECT ARCHIVE<input type="file" data-sys-archive-file accept=".json,application/json" /></label></div><div data-sys-archive-preview></div><p class="d98-sys-note">JSON archives exclude Key Ring binary attachments. Use Key Ring Portable Backup for original file bytes.</p><p data-sys-status role="status" aria-live="polite"></p>' },
  'registry-editor': { title: 'Registry Editor', intro: 'Inspect the program catalogue and owner-scoped records. Direct editing is disabled to prevent data corruption.', html: '<input class="d98-sys-search" type="search" data-sys-registry-search placeholder="Filter registry entries" /><div class="d98-sys-registry"><div class="d98-sys-list" data-sys-registry-list></div><pre data-sys-registry-detail>Select an entry to inspect.</pre></div>' },
  'print-queue': { title: 'Print Queue', intro: 'Manage text jobs inside Doors98. The operating-system print spooler is not exposed to browser applications.', html: '<label>DOCUMENT NAME<input data-sys-print-name maxlength="100" value="Doors98 document.txt" /></label><label>PRINT CONTENT<textarea data-sys-print-text maxlength="25000" rows="8"></textarea></label><div class="d98-sys-actions"><button data-sys-action="add-print">ADD TO QUEUE</button><button data-sys-action="export-print" disabled>EXPORT SELECTED</button><button data-sys-action="remove-print" disabled>REMOVE SELECTED</button></div><div class="d98-sys-list" data-sys-print-list></div><p data-sys-status role="status" aria-live="polite"></p>' },
  'device-manager': { title: 'Device Manager', intro: 'Review capabilities explicitly exposed by the current browser and device.', html: '<div class="d98-sys-grid" data-sys-device-stats></div><button data-sys-action="refresh-device">REFRESH DEVICE REPORT</button><p class="d98-sys-note">This report does not enumerate installed devices, drivers, attached storage, cameras or microphones.</p>' },
  'system-restore': { title: 'System Restore', intro: 'Validate a Doors98 record snapshot and recover missing records without overwriting existing data.', html: '<div class="d98-sys-actions"><button data-sys-action="create-restore">CREATE RESTORE FILE</button><label>CHOOSE RESTORE FILE<input type="file" data-sys-restore-file accept=".json,application/json" /></label><button data-sys-action="apply-restore" disabled>RESTORE MISSING RECORDS</button></div><div data-sys-restore-preview></div><p class="d98-sys-note">Existing records are never replaced. Key Ring binary attachments are excluded and must be restored through Key Ring Portable Backup.</p><p data-sys-status role="status" aria-live="polite"></p>' },
  'passphrase-lab': { title: 'Passphrase Lab', intro: 'Create memorable multi-word passphrases with the browser cryptographic random generator.', html: '<label>WORD COUNT<select data-sys-words><option>4</option><option>5</option><option selected>6</option><option>7</option><option>8</option></select></label><div class="d98-sys-actions"><button data-sys-action="passphrase">GENERATE PASSPHRASE</button><button data-sys-action="copy-result" disabled>COPY RESULT</button></div><output data-sys-passphrase class="d98-sys-output">No passphrase generated.</output><p class="d98-sys-note">Generated locally and not saved by this tool.</p>' },
  'cipher-room': { title: 'Cipher Room', intro: 'Explore a Caesar shift cipher. This is a learning tool, not modern encryption.', html: '<label>MESSAGE<textarea data-sys-cipher-text maxlength="50000" rows="8"></textarea></label><div class="d98-sys-grid"><label>ACTION<select data-sys-cipher-direction><option value="encode">Encode</option><option value="decode">Decode</option></select></label><label>SHIFT<input type="number" data-sys-cipher-shift min="-25" max="25" value="3" /></label></div><div class="d98-sys-actions"><button data-sys-action="cipher">TRANSFORM</button><button data-sys-action="copy-result" disabled>COPY RESULT</button></div><output data-sys-cipher-result class="d98-sys-output">Result appears here.</output><p class="d98-sys-note">Caesar ciphers are trivial to break. Never use them for confidential data.</p>' },
  'password-studio': { title: 'Password Studio', intro: 'Generate random passwords locally with selectable character groups.', html: '<div class="d98-sys-grid"><label>LENGTH<input type="number" data-sys-password-length min="8" max="128" value="24" /></label><label><input type="checkbox" data-sys-upper checked /> UPPERCASE</label><label><input type="checkbox" data-sys-lower checked /> LOWERCASE</label><label><input type="checkbox" data-sys-digits checked /> DIGITS</label><label><input type="checkbox" data-sys-symbols checked /> SYMBOLS</label></div><div class="d98-sys-actions"><button data-sys-action="password">GENERATE PASSWORD</button><button data-sys-action="copy-result" disabled>COPY RESULT</button></div><output data-sys-password-result class="d98-sys-output">No password generated.</output><p class="d98-sys-note">Uses crypto.getRandomValues with rejection sampling. Passwords are not stored by this tool.</p>' },
  'system-dashboard': { title: 'System Dashboard', intro: 'View Doors98 records and current browser-session measurements.', html: '<div class="d98-sys-grid" data-sys-dashboard-stats></div><button data-sys-action="refresh-dashboard">REFRESH DASHBOARD</button><p class="d98-sys-note">No operating-system CPU, RAM, process or server-health measurements are inferred.</p>' },
  'startup-manager': { title: 'Startup Manager', intro: 'Choose native programs to pin in your Doors98 quick-launch profile.', html: '<input class="d98-sys-search" type="search" data-sys-startup-search placeholder="Filter native programs" /><div class="d98-sys-list" data-sys-startup-list></div><p data-sys-status role="status" aria-live="polite">Shortcuts are saved locally. Programs do not auto-launch.</p>' },
};

function styleNode(): HTMLStyleElement {
  const style = document.createElement('style');
  style.dataset.doors98SystemStyles = 'true';
  style.textContent = '.d98-system-view{padding:16px;display:grid;gap:12px;align-content:start;color:#dce7d8}.d98-system-view[hidden]{display:none!important}.d98-system-view [data-sys-status]{margin:0;color:#d7ff70;font-size:11px;line-height:1.55}.d98-system-view label{display:grid;gap:6px;color:#b9c9b9;font-size:10px;font-weight:900;letter-spacing:.07em}.d98-system-view input,.d98-system-view select,.d98-system-view textarea{box-sizing:border-box;min-width:0;width:100%;border:1px solid #54725c;border-radius:5px;background:#0a120e;color:#eff7e9;padding:9px;font:13px ui-monospace,monospace;letter-spacing:normal}.d98-system-view textarea{resize:vertical;line-height:1.5}.d98-system-view button{border:1px solid #6b8a61;border-radius:5px;background:#d7ff70;color:#172514;padding:9px 12px;font:900 9px ui-monospace,monospace;cursor:pointer}.d98-system-view button:disabled{opacity:.45;cursor:not-allowed}.d98-sys-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:9px}.d98-sys-card{border:1px solid #405b48;border-radius:7px;background:#0b1711;padding:11px;min-width:0}.d98-sys-card small{display:block;color:#9bb39e;font:800 9px ui-monospace,monospace}.d98-sys-card strong{display:block;margin-top:8px;color:#e5f4d0;font:700 15px ui-monospace,monospace;overflow-wrap:anywhere}.d98-sys-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.d98-sys-list{display:grid;gap:7px;max-height:350px;overflow:auto}.d98-sys-row{display:flex;gap:10px;justify-content:space-between;align-items:center;border:1px solid #334d3c;border-radius:6px;background:#0a140f;padding:9px;min-width:0}.d98-sys-row>span{display:grid;gap:4px;min-width:0}.d98-sys-row strong{color:#e4eedf;font:800 11px ui-monospace,monospace;overflow-wrap:anywhere}.d98-sys-row small{color:#a1b5a2;font-size:10px;line-height:1.45}.d98-sys-note{margin:0;color:#9fb1a1;font-size:10px;line-height:1.65}.d98-sys-output,.d98-sys-terminal{display:block;max-width:100%;padding:13px;border:1px solid #536c52;border-radius:6px;background:#070e0a;color:#e8ffb7;font:13px ui-monospace,monospace;overflow-wrap:anywhere;white-space:pre-wrap;user-select:text}.d98-sys-terminal{min-height:150px;max-height:320px;overflow:auto}.d98-sys-registry{display:grid;grid-template-columns:minmax(180px,.8fr) minmax(0,1.2fr);gap:10px}.d98-sys-registry pre{max-height:350px;overflow:auto;margin:0;padding:10px;border:1px solid #334d3c;border-radius:6px;background:#070e0a;color:#d3e2cf;font:10px/1.5 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}.d98-system-view[data-density=compact] .d98-sys-row,.d98-system-view[data-density=compact] .d98-sys-card{padding:6px}.d98-system-view[data-contrast=high]{filter:contrast(1.25)}[data-doors98-density=compact] .d98-shortcut,[data-doors98-density=compact] .d98-room-shortcut{padding:7px;gap:4px}[data-doors98-density=compact] .d98-program-list li{padding-block:4px}[data-doors98-motion=reduced] *,[data-doors98-motion=reduced] *::before,[data-doors98-motion=reduced] *::after{scroll-behavior:auto!important;transition-duration:.01ms!important;animation-duration:.01ms!important;animation-iteration-count:1!important}[data-doors98-contrast=high]{filter:contrast(1.18)}@media(max-width:620px){.d98-system-view{padding:10px}.d98-sys-registry{grid-template-columns:1fr}}@media(prefers-reduced-motion:reduce){.d98-system-view *{scroll-behavior:auto!important;transition:none!important;animation:none!important}}';
  return style;
}
function card(label: string, value: string): HTMLElement {
  const el = document.createElement('div'); el.className = 'd98-sys-card';
  const small = document.createElement('small'); small.textContent = label;
  const strong = document.createElement('strong'); strong.textContent = value; el.append(small, strong); return el;
}
function status(view: HTMLElement, value: string): void {
  const el = view.querySelector<HTMLElement>('[data-sys-status]'); if (el) el.textContent = value;
}

export function createDoors98SystemBatch(root: HTMLElement, storage: AppStorage, programs: readonly Doors98SystemProgram[]): Doors98SystemBatch {
  const panel = required<HTMLElement>(root, '[data-doors98-native-panel]');
  const workspaceRoot = root.closest<HTMLElement>('[data-experience-root]') ?? root;
  const created: HTMLElement[] = [];
  if (!panel.querySelector('[data-doors98-system-styles]')) panel.prepend(styleNode());
  const views = {} as Record<Doors98SystemProgramId, HTMLElement>;
  for (const id of DOORS98_SYSTEM_BATCH_IDS) {
    let view = panel.querySelector<HTMLElement>('[data-native-program-view="' + id + '"]');
    if (!view) {
      const definition = DEFINITIONS[id];
      view = document.createElement('section'); view.className = 'd98-native-program-view d98-system-view';
      view.dataset.nativeProgramView = id; view.hidden = true; view.setAttribute('aria-label', definition.title);
      const intro = document.createElement('p'); intro.className = 'd98-system-intro'; intro.textContent = definition.intro;
      const body = document.createElement('div'); body.innerHTML = definition.html; view.append(intro, body); panel.append(view); created.push(view);
    }
    view.classList.add('d98-system-view'); views[id] = view;
  }
  const nativeIds = new Set(programs.filter(program => program.migrationStatus === 'native-2.1').map(program => program.id));
  const programById = new Map(programs.map(program => [program.id, program]));
  let active: Doors98SystemProgramId | '' = '';
  let paused = false;
  let disposed = false;
  let launchHandler: (id: string) => Promise<void> | void = () => undefined;
  let activeProvider: () => string = () => active;
  let latestCopy = '';
  let selectedPrint = '';
  let pendingRestore: ReturnType<typeof validateDoors98SystemSnapshot> | null = null;
  const sessionStarted = Date.now();

  const read = async (id: string) => storage.get(id);
  const write = async (id: string, payload: JsonValue) => {
    for (let i = 0; i < 5; i += 1) {
      const current = await storage.getRecord(id);
      if (await storage.compareAndPut(id, current?.updatedAt ?? null, payload)) return;
    }
    throw new Error('Another Doors98 tab changed this record repeatedly. Reload before trying again.');
  };
  const mutate = async (id: string, update: (payload: unknown) => JsonValue): Promise<void> => {
    for (let i = 0; i < 5; i += 1) {
      const current = await storage.getRecord(id);
      const next = update(current?.payload ?? null);
      if (await storage.compareAndPut(id, current?.updatedAt ?? null, next)) return;
    }
    throw new Error('Another Doors98 tab changed this record repeatedly. Reload before trying again.');
  };
  const loadSettings = async (): Promise<{ density: 'compact' | 'comfortable'; motion: 'normal' | 'reduced'; contrast: 'normal' | 'high' }> => {
    const v = object(await read(SETTINGS_RECORD));
    return { density: v?.density === 'compact' ? 'compact' : 'comfortable', motion: v?.motion === 'reduced' ? 'reduced' : 'normal', contrast: v?.contrast === 'high' ? 'high' : 'normal' };
  };
  const loadFavorites = async (): Promise<string[]> => {
    const v = object(await read(STARTUP_RECORD));
    return Array.isArray(v?.favorites) ? [...new Set(v.favorites.filter((id): id is string => typeof id === 'string' && nativeIds.has(id)))].slice(0, 100) : [];
  };
  const loadPrints = async (): Promise<{ id: string; name: string; text: string; createdAt: string }[]> => {
    const v = object(await read(PRINT_QUEUE_RECORD));
    return Array.isArray(v?.jobs) ? v.jobs.filter((item): item is {id:string;name:string;text:string;createdAt:string} => {
      const job = object(item); return !!job && typeof job.id === 'string' && typeof job.name === 'string' && typeof job.text === 'string' && job.text.length <= MAX_PRINT_TEXT && typeof job.createdAt === 'string' && Number.isFinite(Date.parse(job.createdAt));
    }).slice(0, 100) : [];
  };
  const sizeOf = (record: StoredRecord) => new TextEncoder().encode(JSON.stringify(record.payload)).byteLength;
  const getSnapshot = async () => {
    const records = await storage.list();
    const snapshot = { format: SNAPSHOT_FORMAT, version: 1, ownerAppId: storage.ownerAppId, namespace: storage.namespace, createdAt: new Date().toISOString(),
      records: records.filter(record => record.id !== 'key-ring' && record.id !== 'system-restore-points').map(record => ({ id: record.id, schemaVersion: record.schemaVersion, payload: record.payload })) };
    const serialized = JSON.stringify(snapshot);
    if (serialized.length > MAX_SNAPSHOT_CHARS) throw new RangeError('Snapshot is larger than the 10 MB supported limit.');
    return { snapshot, serialized };
  };
  const parseSnapshot = async (file: File) => {
    if (file.size < 2 || file.size > MAX_SNAPSHOT_CHARS) throw new RangeError('Choose a JSON restore file up to 10 MB.');
    return validateDoors98SystemSnapshot(JSON.parse(await file.text()) as unknown, storage.ownerAppId, storage.namespace, storage.schemaVersion);
  };
  const applySettings = (value: { density: 'compact' | 'comfortable'; motion: 'normal' | 'reduced'; contrast: 'normal' | 'high' }) => {
    const view = views.settings;
    required<HTMLSelectElement>(view, '[data-sys-density]').value = value.density;
    required<HTMLSelectElement>(view, '[data-sys-motion]').value = value.motion;
    required<HTMLSelectElement>(view, '[data-sys-contrast]').value = value.contrast;
    view.dataset.density = value.density; view.dataset.motion = value.motion; view.dataset.contrast = value.contrast;
    workspaceRoot.dataset.doors98Density = value.density;
    workspaceRoot.dataset.doors98Motion = value.motion;
    workspaceRoot.dataset.doors98Contrast = value.contrast;
  };
  const fillSettings = async () => applySettings(await loadSettings());
  const fillTask = async () => {
    const records = await storage.list();
    required<HTMLElement>(views['task-manager'], '[data-sys-task-stats]').replaceChildren(
      card('FOREGROUND PROGRAM', (activeProvider() || 'DESKTOP').toUpperCase()),
      card('OWNER RECORDS', String(records.length)),
      card('PAYLOAD SIZE', bytesLabel(records.reduce((sum, record) => sum + sizeOf(record), 0))),
      card('NATIVE PROGRAMS', String(nativeIds.size)),
    );
  };
  const renderPrograms = (query = '') => {
    const list = required<HTMLElement>(views['program-manager'], '[data-sys-program-list]');
    const q = query.trim().toLowerCase();
    const matches = programs.filter(p => !q || (p.title + ' ' + p.id + ' ' + (p.groupTitle || '') + ' ' + (p.roomTitle || '')).toLowerCase().includes(q));
    const fragment = document.createDocumentFragment();
    for (const p of matches) {
      const row = document.createElement('div'); row.className = 'd98-sys-row';
      const span = document.createElement('span'); const title = document.createElement('strong'); title.textContent = p.title;
      const meta = document.createElement('small'); meta.textContent = (p.groupTitle || 'PROGRAM') + ' / ' + (p.roomTitle || 'ROOM') + ' / ' + (nativeIds.has(p.id) ? 'NATIVE 2.1' : 'MIGRATION PENDING');
      span.append(title, meta); row.append(span);
      if (nativeIds.has(p.id)) { const button = document.createElement('button'); button.type = 'button'; button.dataset.sysLaunch = p.id; button.textContent = 'OPEN'; row.append(button); }
      fragment.append(row);
    }
    list.replaceChildren(fragment); status(views['program-manager'], matches.length + ' OF ' + programs.length + ' CATALOGUE ENTRIES / ' + nativeIds.size + ' NATIVE LAUNCH PATHS.');
  };
  const renderHelp = (query = '') => {
    const list = required<HTMLElement>(views.help, '[data-sys-help-list]');
    const q = query.trim().toLowerCase();
    const matches = HELP.filter(([title, category, body]) => (title + ' ' + category + ' ' + body).toLowerCase().includes(q));
    const fragment = document.createDocumentFragment();
    for (const [titleText, category, bodyText] of matches) {
      const row = document.createElement('div'); row.className = 'd98-sys-row'; const span = document.createElement('span');
      const title = document.createElement('strong'); title.textContent = titleText; const body = document.createElement('small'); body.textContent = category + ' / ' + bodyText;
      span.append(title, body); row.append(span); fragment.append(row);
    }
    list.replaceChildren(fragment); status(views.help, matches.length + ' HELP ARTICLE(S).');
  };
  const renderNetwork = () => {
    const connection = (navigator as Navigator & { connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean } }).connection;
    const values: [string,string][] = [['BROWSER ONLINE HINT', navigator.onLine ? 'ONLINE' : 'OFFLINE'], ['SECURE CONTEXT', window.isSecureContext ? 'YES' : 'NO'],
      ['CONNECTION TYPE', connection?.effectiveType || 'NOT EXPOSED'], ['DOWNLINK HINT', Number.isFinite(connection?.downlink) ? String(connection?.downlink) + ' Mb/s' : 'NOT EXPOSED'],
      ['ROUND-TRIP HINT', Number.isFinite(connection?.rtt) ? String(connection?.rtt) + ' ms' : 'NOT EXPOSED'], ['DATA SAVER', connection?.saveData === undefined ? 'NOT EXPOSED' : connection.saveData ? 'ON' : 'OFF']];
    required<HTMLElement>(views['network-console'], '[data-sys-network-stats]').replaceChildren(...values.map(v => card(v[0],v[1])));
  };
  const renderDevice = () => {
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const values: [string,string][] = [['LOGICAL CPU CORES (HINT)', Number.isSafeInteger(navigator.hardwareConcurrency) ? String(navigator.hardwareConcurrency) : 'NOT EXPOSED'],
      ['DEVICE MEMORY (APPROX.)', Number.isFinite(memory) ? String(memory) + ' GB' : 'NOT EXPOSED'], ['TOUCH POINTS', String(navigator.maxTouchPoints || 0)],
      ['VIEWPORT', window.innerWidth + ' × ' + window.innerHeight], ['SCREEN', screen.width + ' × ' + screen.height], ['PIXEL RATIO', String(window.devicePixelRatio || 1)],
      ['POINTER', matchMedia('(pointer:coarse)').matches ? 'COARSE' : 'FINE / NONE'], ['MEDIA DEVICES API', navigator.mediaDevices ? 'AVAILABLE / PERMISSION NOT REQUESTED' : 'NOT EXPOSED']];
    required<HTMLElement>(views['device-manager'], '[data-sys-device-stats]').replaceChildren(...values.map(v => card(v[0],v[1])));
  };
  const renderRecords = (records: readonly StoredRecord[], list: HTMLElement, sort: string, inspect: boolean) => {
    const ordered = [...records];
    if (sort === 'size') ordered.sort((a,b) => sizeOf(b)-sizeOf(a));
    else if (sort === 'updated') ordered.sort((a,b) => b.updatedAt.localeCompare(a.updatedAt));
    else ordered.sort((a,b) => a.id.localeCompare(b.id));
    const fragment = document.createDocumentFragment();
    for (const record of ordered.slice(0,250)) {
      const row = document.createElement('div'); row.className='d98-sys-row'; const span=document.createElement('span');
      const title=document.createElement('strong'); title.textContent=record.id; const meta=document.createElement('small'); meta.textContent=bytesLabel(sizeOf(record))+' / '+new Date(record.updatedAt).toLocaleString();
      span.append(title,meta); row.append(span);
      if(inspect){const button=document.createElement('button');button.type='button';button.dataset.sysInspect=record.id;button.textContent='INSPECT';row.append(button);}
      fragment.append(row);
    }
    list.replaceChildren(fragment);
  };
  const renderDefrag = async () => {
    const records=await storage.list(); const view=views.defrag;
    renderRecords(records,required<HTMLElement>(view,'[data-sys-record-list]'),required<HTMLSelectElement>(view,'[data-sys-sort]').value,false);
    status(view,'INDEX READY / '+records.length+' RECORDS / '+bytesLabel(records.reduce((sum,r)=>sum+sizeOf(r),0))+' PAYLOADS / NO HOST DISK WRITES.');
  };
  const renderRegistry = async (query='') => {
    const view=views['registry-editor']; const list=required<HTMLElement>(view,'[data-sys-registry-list]'); const q=query.trim().toLowerCase();
    const records=await storage.list(); const fragment=document.createDocumentFragment();
    for(const p of programs.filter(p=>!q||(p.id+' '+p.title+' '+(p.groupTitle||'')).toLowerCase().includes(q)).slice(0,100)){
      const button=document.createElement('button');button.type='button';button.className='d98-sys-row';button.dataset.sysProgram=p.id;
      button.textContent='PROGRAM / '+p.id+' / '+(nativeIds.has(p.id)?'NATIVE':'PENDING');fragment.append(button);
    }
    for(const record of records.slice(0,100)){
      const button=document.createElement('button');button.type='button';button.className='d98-sys-row';button.dataset.sysRecord=record.id;button.textContent='RECORD / '+record.id;fragment.append(button);
    }
    list.replaceChildren(fragment);required<HTMLElement>(view,'[data-sys-registry-detail]').textContent='READ-ONLY REGISTRY\n'+records.length+' owner-scoped storage records\nSelect a program or record to inspect.';
  };
  const renderStartup = async (query='') => {
    const view=views['startup-manager'];const list=required<HTMLElement>(view,'[data-sys-startup-list]');const favorites=await loadFavorites();const q=query.trim().toLowerCase();
    const items=programs.filter(p=>nativeIds.has(p.id)&&(p.title+' '+p.id+' '+(p.groupTitle||'')).toLowerCase().includes(q));
    const fragment=document.createDocumentFragment();
    for(const p of items){const row=document.createElement('div');row.className='d98-sys-row';const span=document.createElement('span');const title=document.createElement('strong');title.textContent=p.title;const meta=document.createElement('small');meta.textContent=favorites.includes(p.id)?'PINNED QUICK-LAUNCH SHORTCUT':'NOT PINNED';span.append(title,meta);const actions=document.createElement('div');actions.className='d98-sys-actions';const openButton=document.createElement('button');openButton.type='button';openButton.dataset.sysLaunch=p.id;openButton.textContent='OPEN';const pinButton=document.createElement('button');pinButton.type='button';pinButton.dataset.sysFavorite=p.id;pinButton.textContent=favorites.includes(p.id)?'UNPIN':'PIN';actions.append(openButton,pinButton);row.append(span,actions);fragment.append(row);}
    list.replaceChildren(fragment);status(view,favorites.length+' QUICK-LAUNCH SHORTCUT(S) / NO AUTOMATIC STARTUP.');
  };
  const renderPrint = async () => {
    const view=views['print-queue'];const jobs=await loadPrints();const list=required<HTMLElement>(view,'[data-sys-print-list]');const fragment=document.createDocumentFragment();
    for(const job of jobs){const row=document.createElement('div');row.className='d98-sys-row';const span=document.createElement('span');const title=document.createElement('strong');title.textContent=job.name;const meta=document.createElement('small');meta.textContent=job.text.length+' CHARACTERS / '+new Date(job.createdAt).toLocaleString();span.append(title,meta);const button=document.createElement('button');button.type='button';button.dataset.sysSelectPrint=job.id;button.textContent=selectedPrint===job.id?'SELECTED':'SELECT';row.append(span,button);fragment.append(row);}
    list.replaceChildren(fragment);required<HTMLButtonElement>(view,'[data-sys-action="export-print"]').disabled=!jobs.some(j=>j.id===selectedPrint);required<HTMLButtonElement>(view,'[data-sys-action="remove-print"]').disabled=!jobs.some(j=>j.id===selectedPrint);status(view,jobs.length+' OF 100 QUEUE SLOTS USED.');
  };
  const renderDashboard = async () => {
    const records=await storage.list();const favorites=await loadFavorites();const jobs=await loadPrints();
    const elapsed=Math.max(0,Math.floor((Date.now()-sessionStarted)/1000));const uptime=String(Math.floor(elapsed/3600)).padStart(2,'0')+':'+String(Math.floor(elapsed/60)%60).padStart(2,'0')+':'+String(elapsed%60).padStart(2,'0');
    const values:[string,string][]=[['SESSION UPTIME',uptime],['NATIVE PROGRAM PATHS',String(nativeIds.size)],['OWNER RECORDS',String(records.length)],['RECORD PAYLOAD SIZE',bytesLabel(records.reduce((sum,r)=>sum+sizeOf(r),0))],['QUICK-LAUNCH SHORTCUTS',String(favorites.length)],['LOCAL PRINT JOBS',String(jobs.length)],['NETWORK HINT',navigator.onLine?'ONLINE':'OFFLINE'],['SECURE CONTEXT',window.isSecureContext?'YES':'NO']];
    required<HTMLElement>(views['system-dashboard'],'[data-sys-dashboard-stats]').replaceChildren(...values.map(v=>card(v[0],v[1])));
  };
  const appendTerminal=(value:string)=>{const log=required<HTMLElement>(views.terminal,'[data-sys-terminal-log]');log.textContent=((log.textContent||'')+'\n> '+value).slice(-10000);log.scrollTop=log.scrollHeight;};
  const exportSnapshot=async(kind:'archive'|'restore')=>{const records=await storage.list();const snapshot={format:SNAPSHOT_FORMAT,version:1,ownerAppId:storage.ownerAppId,namespace:storage.namespace,createdAt:new Date().toISOString(),records:records.filter(r=>r.id!=='key-ring'&&r.id!=='system-restore-points').map(r=>({id:r.id,schemaVersion:r.schemaVersion,payload:r.payload}))};const json=JSON.stringify(snapshot);if(json.length>MAX_SNAPSHOT_CHARS)throw new RangeError('Snapshot exceeds the 10 MB limit.');downloadText(kind==='archive'?'doors98-record-archive.json':'doors98-system-restore.json',json);return snapshot.records.length;};

  const onClick=async(event:Event)=>{
    if(disposed||paused||!active)return;const target=event.target instanceof Element?event.target:null;if(!target)return;const view=views[active];
    const action=target.closest<HTMLElement>('[data-sys-action]');
    if(action&&view.contains(action)){
      const name=action.dataset.sysAction||'';
      try{
        if(name==='save-settings'){const density=required<HTMLSelectElement>(view,'[data-sys-density]').value==='compact'?'compact':'comfortable';const motion=required<HTMLSelectElement>(view,'[data-sys-motion]').value==='reduced'?'reduced':'normal';const contrast=required<HTMLSelectElement>(view,'[data-sys-contrast]').value==='high'?'high':'normal';const preferences: { density: 'compact' | 'comfortable'; motion: 'normal' | 'reduced'; contrast: 'normal' | 'high' } = { density, motion, contrast };await write(SETTINGS_RECORD,{version:1,...preferences});applySettings(preferences);status(view,'PREFERENCES SAVED IN THE DOORS98 OWNER NAMESPACE.');}
        else if(name==='reset-settings'){await write(SETTINGS_RECORD,{version:1,density:'comfortable',motion:'normal',contrast:'normal'});await fillSettings();status(view,'PANEL PREFERENCES RESET.');}
        else if(name==='refresh-task')await fillTask();
        else if(name==='return-desktop')required<HTMLButtonElement>(root,'[data-doors98-action="room-home"]').click();
        else if(name==='refresh-network')renderNetwork();
        else if(name==='scan-records')await renderDefrag();
        else if(name==='export-archive'||name==='create-restore'){const count=await exportSnapshot(name==='export-archive'?'archive':'restore');status(view,'EXPORTED '+count+' RECORDS / KEY RING BINARY BYTES REQUIRE KEY RING BACKUP.');}
        else if(name==='apply-restore'){
          if(!pendingRestore)throw new Error('Choose and validate a restore file first.');
          if(!window.confirm('Restore missing records from '+pendingRestore.records.length+' validated entries? Existing records will remain unchanged.'))return;
          let restored=0,skipped=0;for(const record of pendingRestore.records){const saved=await storage.compareAndPut(record.id,null,record.payload);if(saved)restored+=1;else skipped+=1;}
          pendingRestore=null;required<HTMLButtonElement>(view,'[data-sys-action="apply-restore"]').disabled=true;required<HTMLElement>(view,'[data-sys-restore-preview]').textContent='RESTORE COMPLETE / '+restored+' ADDED / '+skipped+' EXISTING RECORDS PRESERVED.';status(view,'RESTORE FINISHED / EXISTING DATA WAS NOT OVERWRITTEN.');
        }
        else if(name==='passphrase'){latestCopy=generateDoors98Passphrase(Number(required<HTMLSelectElement>(view,'[data-sys-words]').value));required<HTMLOutputElement>(view,'[data-sys-passphrase]').textContent=latestCopy;required<HTMLButtonElement>(view,'[data-sys-action="copy-result"]').disabled=false;}
        else if(name==='cipher'){latestCopy=transformDoors98Cipher(required<HTMLTextAreaElement>(view,'[data-sys-cipher-text]').value,Number(required<HTMLInputElement>(view,'[data-sys-cipher-shift]').value),required<HTMLSelectElement>(view,'[data-sys-cipher-direction]').value==='decode'?'decode':'encode');required<HTMLOutputElement>(view,'[data-sys-cipher-result]').textContent=latestCopy;required<HTMLButtonElement>(view,'[data-sys-action="copy-result"]').disabled=false;}
        else if(name==='password'){latestCopy=generateDoors98Password(Number(required<HTMLInputElement>(view,'[data-sys-password-length]').value),{upper:required<HTMLInputElement>(view,'[data-sys-upper]').checked,lower:required<HTMLInputElement>(view,'[data-sys-lower]').checked,digits:required<HTMLInputElement>(view,'[data-sys-digits]').checked,symbols:required<HTMLInputElement>(view,'[data-sys-symbols]').checked});required<HTMLOutputElement>(view,'[data-sys-password-result]').textContent=latestCopy;required<HTMLButtonElement>(view,'[data-sys-action="copy-result"]').disabled=false;}
        else if(name==='copy-result'){if(!latestCopy)throw new Error('Generate a result first.');if(!navigator.clipboard?.writeText)throw new Error('Clipboard permission unavailable. Select and copy the result manually.');await navigator.clipboard.writeText(latestCopy);status(view,'RESULT COPIED BY THE BROWSER.');}
        else if(name==='refresh-device')renderDevice();
        else if(name==='refresh-dashboard')await renderDashboard();
        else if(name==='add-print'){
          const text=required<HTMLTextAreaElement>(view,'[data-sys-print-text]').value;const name=required<HTMLInputElement>(view,'[data-sys-print-name]').value.trim().slice(0,100)||'Untitled.txt';if(!text.trim())throw new Error('Enter document text first.');if(text.length>MAX_PRINT_TEXT)throw new RangeError('Print jobs are limited to 25,000 characters.');
          const job={id:'print-'+crypto.randomUUID(),name,text,createdAt:new Date().toISOString()};
          await mutate(PRINT_QUEUE_RECORD,payload=>{const current=object(payload);const jobs=Array.isArray(current?.jobs)?current.jobs.filter(item=>{const value=object(item);return !!value&&typeof value.id==='string'&&typeof value.name==='string'&&typeof value.text==='string'&&typeof value.createdAt==='string';}):[];if(jobs.length>=100)throw new RangeError('Print queue is full. Remove an old job first.');return {version:1,jobs:[...jobs,job]} as JsonValue;});
          selectedPrint=job.id;required<HTMLTextAreaElement>(view,'[data-sys-print-text]').value='';await renderPrint();status(view,'JOB ADDED TO THE LOCAL DOORS98 PRINT QUEUE.');
        }
        else if(name==='export-print'){const job=(await loadPrints()).find(j=>j.id===selectedPrint);if(!job)throw new Error('Select a print job first.');downloadText(job.name.endsWith('.txt')?job.name:job.name+'.txt',job.text,'text/plain;charset=utf-8');status(view,'TEXT COPY EXPORTED / QUEUE SOURCE UNCHANGED.');}
        else if(name==='remove-print'){const selected=selectedPrint;await mutate(PRINT_QUEUE_RECORD,payload=>{const current=object(payload);const jobs=Array.isArray(current?.jobs)?current.jobs.filter(item=>object(item)?.id!==selected):[];return {version:1,jobs} as JsonValue;});selectedPrint='';await renderPrint();}
        else if(name==='clear-terminal')required<HTMLElement>(view,'[data-sys-terminal-log]').textContent='INDOS 2.1 / LOCAL DESKTOP SHELL';
      }catch(error){status(view,'ACTION FAILED / '+String((error as Error).message||error).slice(0,180));}
      return;
    }
    const launch=target.closest<HTMLElement>('[data-sys-launch]');if(launch&&view.contains(launch)){const id=launch.dataset.sysLaunch||'';if(nativeIds.has(id))await launchHandler(id);return;}
    const favorite=target.closest<HTMLElement>('[data-sys-favorite]');if(favorite&&view.contains(favorite)){const id=favorite.dataset.sysFavorite||'';if(!nativeIds.has(id))return;try{await mutate(STARTUP_RECORD,payload=>{const current=object(payload);const currentFavorites=Array.isArray(current?.favorites)?current.favorites.filter((item):item is string=>typeof item==='string'&&nativeIds.has(item)):[];const next=currentFavorites.includes(id)?currentFavorites.filter(item=>item!==id):[...currentFavorites,id].slice(-100);return {version:1,favorites:next} as JsonValue;});await renderStartup(required<HTMLInputElement>(view,'[data-sys-startup-search]').value);}catch(error){status(view,'SHORTCUT UPDATE FAILED / '+String((error as Error).message||error));}return;}
    const selectPrint=target.closest<HTMLElement>('[data-sys-select-print]');if(selectPrint&&view.contains(selectPrint)){selectedPrint=selectPrint.dataset.sysSelectPrint||'';await renderPrint();return;}
    const inspect=target.closest<HTMLElement>('[data-sys-inspect]');if(inspect&&view.contains(inspect)){const record=await storage.getRecord(inspect.dataset.sysInspect||'');required<HTMLElement>(view,'[data-sys-registry-detail]').textContent=record?'OWNER: '+record.ownerAppId+'\nNAMESPACE: '+record.namespace+'\nID: '+record.id+'\nSCHEMA: '+record.schemaVersion+'\nUPDATED: '+record.updatedAt+'\nPAYLOAD:\n'+JSON.stringify(record.payload).slice(0,20000):'Record no longer exists.';return;}
    const registryRecord=target.closest<HTMLElement>('[data-sys-record]');if(registryRecord&&view.contains(registryRecord)){const record=await storage.getRecord(registryRecord.dataset.sysRecord||'');required<HTMLElement>(view,'[data-sys-registry-detail]').textContent=record?'OWNER: '+record.ownerAppId+'\nNAMESPACE: '+record.namespace+'\nID: '+record.id+'\nSCHEMA: '+record.schemaVersion+'\nCREATED: '+record.createdAt+'\nUPDATED: '+record.updatedAt+'\nPAYLOAD:\n'+JSON.stringify(record.payload).slice(0,20000):'Record no longer exists.';return;}
    const registryProgram=target.closest<HTMLElement>('[data-sys-program]');if(registryProgram&&view.contains(registryProgram)){const p=programById.get(registryProgram.dataset.sysProgram||'');required<HTMLElement>(view,'[data-sys-registry-detail]').textContent=p?'PROGRAM ID: '+p.id+'\nTITLE: '+p.title+'\nGROUP: '+(p.groupTitle||'UNKNOWN')+'\nROOM: '+(p.roomTitle||'UNKNOWN')+'\nNATIVE LAUNCH: '+(nativeIds.has(p.id)?'YES':'NO')+'\n\n'+(p.description||'No description provided.'):'Program not found.';}
  };
  const onInput=(event:Event)=>{
    if(disposed||paused||!active||!(event.target instanceof HTMLInputElement))return;const el=event.target;
    if(active==='program-manager'&&el.matches('[data-sys-program-search]'))renderPrograms(el.value);
    else if(active==='help'&&el.matches('[data-sys-help-search]'))renderHelp(el.value);
    else if(active==='startup-manager'&&el.matches('[data-sys-startup-search]'))void renderStartup(el.value);
    else if(active==='registry-editor'&&el.matches('[data-sys-registry-search]'))void renderRegistry(el.value);
  };
  const onChange=async(event:Event)=>{
    if(disposed||paused||!active)return;const el=event.target;if(!(el instanceof HTMLInputElement||el instanceof HTMLSelectElement))return;const view=views[active];
    try{
      if(active==='archive-cabinet'&&el.matches('[data-sys-archive-file]')){const file=(el as HTMLInputElement).files?.[0];if(!file)return;const parsed=await parseSnapshot(file);required<HTMLElement>(view,'[data-sys-archive-preview]').textContent=parsed.records.length+' validated owner-scoped records. Select System Restore to preview missing-only recovery.';status(view,'ARCHIVE FORMAT VERIFIED / ORIGINAL FILE LEFT UNCHANGED.');}
      else if(active==='system-restore'&&el.matches('[data-sys-restore-file]')){const file=(el as HTMLInputElement).files?.[0];if(!file)return;pendingRestore=await parseSnapshot(file);const existing=new Set((await storage.list()).map(r=>r.id));const missing=pendingRestore.records.filter(r=>!existing.has(r.id)).length;const present=pendingRestore.records.length-missing;required<HTMLElement>(view,'[data-sys-restore-preview]').textContent=pendingRestore.records.length+' VALIDATED RECORDS\n'+missing+' missing records can be recovered\n'+present+' existing records will be preserved.';required<HTMLButtonElement>(view,'[data-sys-action="apply-restore"]').disabled=missing===0;status(view,missing?'RESTORE PREVIEW READY / EXISTING RECORDS WILL NOT BE OVERWRITTEN.':'NO MISSING RECORDS / DATA UNCHANGED.');}
      else if(active==='defrag'&&el.matches('[data-sys-sort]'))await renderDefrag();
    }catch(error){pendingRestore=null;if(active==='system-restore')required<HTMLButtonElement>(view,'[data-sys-action="apply-restore"]').disabled=true;status(view,'FILE REJECTED / '+String((error as Error).message||error).slice(0,180));}
  };
  const onSubmit=async(event:Event)=>{
    if(disposed||paused||active!=='terminal'||!(event.target instanceof HTMLFormElement)||!event.target.matches('[data-sys-terminal-form]'))return;event.preventDefault();
    const input=required<HTMLInputElement>(views.terminal,'[data-sys-terminal-input]');const command=input.value.trim().slice(0,120);input.value='';if(!command)return;appendTerminal(command);
    const parts=command.split(/\s+/);const verb=(parts.shift()||'').toLowerCase();const arg=parts.join(' ').toLowerCase();const out=(s:string)=>appendTerminal(s);
    if(verb==='help')out('HELP | DATE | TIME | VERSION | WHOAMI | PWD | PROGRAMS | STATUS | OPEN <native-program-id> | CLEAR');
    else if(verb==='date')out(new Date().toLocaleDateString());
    else if(verb==='time')out(new Date().toLocaleTimeString());
    else if(verb==='version')out('CURIOID DOORS98 / NATIVE 2.1 SYSTEM TOOLS');
    else if(verb==='whoami')out('LOCAL DOORS98 SESSION / NO ACCOUNT CONNECTED');
    else if(verb==='pwd')out('/DOORS98/LOCAL-DESKTOP');
    else if(verb==='programs')out(nativeIds.size+' native launch paths / '+programs.length+' catalogue entries');
    else if(verb==='status')out('BROWSER '+(navigator.onLine?'ONLINE':'OFFLINE')+' / '+(window.isSecureContext?'SECURE CONTEXT':'NON-SECURE CONTEXT'));
    else if(verb==='clear')required<HTMLElement>(views.terminal,'[data-sys-terminal-log]').textContent='INDOS 2.1 / LOCAL DESKTOP SHELL';
    else if(verb==='open'&&nativeIds.has(arg)){out('Opening '+(programById.get(arg)?.title||arg)+'...');await launchHandler(arg);}
    else out('COMMAND NOT RECOGNIZED / TYPE HELP.');
  };
  const clickListener: EventListener = event => { void onClick(event); };
  const changeListener: EventListener = event => { void onChange(event); };
  const submitListener: EventListener = event => { void onSubmit(event); };
  root.addEventListener('click', clickListener);
  root.addEventListener('input', onInput);
  root.addEventListener('change', changeListener);
  root.addEventListener('submit', submitListener);
  void fillSettings().catch(() => applySettings({ density: 'comfortable', motion: 'normal', contrast: 'normal' }));

  const has=(id:string):id is Doors98SystemProgramId=>(DOORS98_SYSTEM_BATCH_IDS as readonly string[]).includes(id);
  const open=async(id:Doors98SystemProgramId)=>{
    if(!has(id))throw new Error('Unknown Doors98 System program: '+id);active=id;paused=false;latestCopy='';
    if(id==='settings')await fillSettings();
    else if(id==='task-manager')await fillTask();
    else if(id==='program-manager')renderPrograms();
    else if(id==='network-console')renderNetwork();
    else if(id==='help')renderHelp();
    else if(id==='defrag')await renderDefrag();
    else if(id==='registry-editor')await renderRegistry();
    else if(id==='print-queue')await renderPrint();
    else if(id==='device-manager')renderDevice();
    else if(id==='system-restore'){pendingRestore=null;required<HTMLInputElement>(views[id],'[data-sys-restore-file]').value='';required<HTMLButtonElement>(views[id],'[data-sys-action="apply-restore"]').disabled=true;required<HTMLElement>(views[id],'[data-sys-restore-preview]').textContent='Choose a restore file to inspect it.';}
    else if(id==='system-dashboard')await renderDashboard();
    else if(id==='startup-manager')await renderStartup();
    else if(id==='terminal'){required<HTMLInputElement>(views.terminal,'[data-sys-terminal-input]').value='';required<HTMLInputElement>(views.terminal,'[data-sys-terminal-input]').focus();}
  };
  return {
    has, open, async close(id){if(active===id){active='';paused=false;latestCopy='';pendingRestore=null;}},
    pause(id){if(active===id)paused=true;}, resume(id){if(active===id)paused=false;},
    async save(){/* Persistent changes commit immediately with revision checks. */},
    async dispose(){disposed=true;active='';paused=true;root.removeEventListener('click',clickListener);root.removeEventListener('input',onInput);root.removeEventListener('change',changeListener);root.removeEventListener('submit',submitListener);created.forEach(view=>view.remove());panel.querySelector('[data-doors98-system-styles]')?.remove();},
    setLaunchHandler(handler){launchHandler=handler;}, setActiveProgramProvider(provider){activeProvider=provider;},
  };
}
