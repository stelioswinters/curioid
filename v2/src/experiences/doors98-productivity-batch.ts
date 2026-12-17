import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue } from '../lib/storage/model.ts';
import type { Doors98ArcadeClassicsGame } from './doors98-arcade-classics-batch.ts';

export const DOORS98_PRODUCTIVITY_IDS = Object.freeze([
  'key-search', 'budget-ledger', 'snippet-vault', 'reading-list', 'batch-renamer',
  'kanban-board', 'daily-planner', 'goal-tracker', 'pomodoro-desk',
  'meeting-minutes', 'work-log', 'window-layouts', 'resume-studio',
  'expense-splitter', 'meal-planner', 'trip-planner', 'recipe-notebook', 'decision-desk', 'finance-calculator',
  'grade-book', 'flashcard-studio', 'typing-practice', 'source-notebook', 'citation-maker', 'web-clipper',
  'appointment-book', 'font-cabinet', 'table-studio', 'code-workshop', 'markdown-press', 'gzip-press', 'focus-room', 'quick-capture',
] as const);
export type Doors98ProductivityId = typeof DOORS98_PRODUCTIVITY_IDS[number];

interface ProductivityRecord {
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
  readonly fields: Readonly<Record<string, string | number | boolean>>;
}
interface ProductivityField {
  readonly key: string;
  readonly label: string;
  readonly type?: 'text' | 'number' | 'date' | 'url' | 'textarea' | 'select';
  readonly options?: readonly string[];
  readonly required?: boolean;
  readonly placeholder?: string;
}
interface ProductivityDefinition {
  readonly heading: string;
  readonly description: string;
  readonly fields: readonly ProductivityField[];
  readonly maxItems: number;
  readonly itemLabel: string;
  readonly summary: (record: ProductivityRecord) => string;
}

const DEFINITIONS: Record<Exclude<Doors98ProductivityId, 'pomodoro-desk' | 'key-search' | 'batch-renamer' | 'flashcard-studio' | 'typing-practice' | 'table-studio' | 'code-workshop' | 'markdown-press' | 'gzip-press' | 'focus-room'>, ProductivityDefinition> = {
  'budget-ledger': {
    heading: 'BUDGET LEDGER / INCOME AND EXPENSE RECORDS',
    description: 'Track entries in a simple ledger. Amounts are entered as positive values and classified as income or expense.',
    fields: [
      { key: 'description', label: 'DESCRIPTION', required: true, placeholder: 'Monthly groceries' },
      { key: 'amount', label: 'AMOUNT', type: 'number', required: true },
      { key: 'kind', label: 'TYPE', type: 'select', options: ['Expense', 'Income'] },
      { key: 'date', label: 'DATE', type: 'date' },
    ],
    maxItems: 500, itemLabel: 'ENTRY',
    summary: record => String(record.fields.kind || 'Expense').toUpperCase() + ' / ' +
      Number(record.fields.amount || 0).toFixed(2) + ' / ' + String(record.fields.date || ''),
  },
  'snippet-vault': {
    heading: 'SNIPPET VAULT / CODE AND TEXT SNIPPETS',
    description: 'Keep small reusable snippets locally in the Doors98 owner namespace. Export a copy whenever you need one.',
    fields: [
      { key: 'title', label: 'SNIPPET NAME', required: true, placeholder: 'Safe query helper' },
      { key: 'language', label: 'LANGUAGE', type: 'select', options: ['Plain text', 'JavaScript', 'TypeScript', 'HTML', 'CSS', 'SQL', 'Python', 'Shell'] },
      { key: 'content', label: 'SNIPPET', type: 'textarea', required: true },
      { key: 'tags', label: 'TAGS', placeholder: 'storage, helpers' },
    ],
    maxItems: 300, itemLabel: 'SNIPPET',
    summary: record => String(record.fields.language || 'Plain text') + ' / ' + String(record.fields.tags || ''),
  },
  'reading-list': {
    heading: 'READING LIST / PERSONAL QUEUE',
    description: 'Collect books, articles and resources. URLs are kept as text and are only opened when you choose.',
    fields: [
      { key: 'title', label: 'TITLE', required: true },
      { key: 'author', label: 'AUTHOR / SOURCE' },
      { key: 'url', label: 'LINK', type: 'url' },
      { key: 'status', label: 'STATUS', type: 'select', options: ['To read', 'Reading', 'Finished', 'Reference'] },
    ],
    maxItems: 300, itemLabel: 'READING ITEM',
    summary: record => String(record.fields.status || 'To read') + ' / ' + String(record.fields.author || ''),
  },
  'kanban-board': {
    heading: 'KANBAN BOARD / THREE-COLUMN WORKFLOW',
    description: 'Add cards and move them through To Do, In Progress and Done. Updates are saved to this Doors98 app only.',
    fields: [
      { key: 'title', label: 'CARD TITLE', required: true },
      { key: 'detail', label: 'DETAIL' },
      { key: 'status', label: 'COLUMN', type: 'select', options: ['To Do', 'In Progress', 'Done'] },
      { key: 'priority', label: 'PRIORITY', type: 'select', options: ['Normal', 'High', 'Low'] },
    ],
    maxItems: 300, itemLabel: 'CARD',
    summary: record => String(record.fields.status || 'To Do') + ' / ' + String(record.fields.priority || 'Normal'),
  },
  'daily-planner': {
    heading: 'DAILY PLANNER / DATE-BASED TASKS',
    description: 'Organise a day into clear actions. Mark tasks complete and export the daily plan.',
    fields: [
      { key: 'title', label: 'TASK', required: true },
      { key: 'date', label: 'DATE', type: 'date' },
      { key: 'time', label: 'TIME', placeholder: '09:30' },
      { key: 'detail', label: 'NOTES' },
      { key: 'status', label: 'STATUS', type: 'select', options: ['Planned', 'Done'] },
    ],
    maxItems: 250, itemLabel: 'TASK',
    summary: record => String(record.fields.date || 'No date') + ' / ' + String(record.fields.time || '') + ' / ' + String(record.fields.status || 'Planned'),
  },
  'goal-tracker': {
    heading: 'GOAL TRACKER / MEASURABLE PROGRESS',
    description: 'Set a goal, enter its current progress and see the percentage update. Values are capped to prevent invalid totals.',
    fields: [
      { key: 'title', label: 'GOAL', required: true },
      { key: 'current', label: 'CURRENT VALUE', type: 'number', required: true },
      { key: 'target', label: 'TARGET VALUE', type: 'number', required: true },
      { key: 'unit', label: 'UNIT', placeholder: 'pages, km, sessions' },
      { key: 'date', label: 'TARGET DATE', type: 'date' },
    ],
    maxItems: 150, itemLabel: 'GOAL',
    summary: record => {
      const current = Math.max(0, Number(record.fields.current) || 0);
      const target = Math.max(0, Number(record.fields.target) || 0);
      const progress = target > 0 ? Math.min(100, Math.round(current / target * 100)) : 0;
      return progress + '% / ' + current + ' of ' + target + ' ' + String(record.fields.unit || '');
    },
  },
  'meeting-minutes': {
    heading: 'MEETING MINUTES / DECISIONS AND ACTIONS',
    description: 'Record a meeting, its decisions and action items. The saved version remains local to Doors98.',
    fields: [
      { key: 'title', label: 'MEETING TITLE', required: true },
      { key: 'date', label: 'DATE', type: 'date' },
      { key: 'attendees', label: 'ATTENDEES' },
      { key: 'decisions', label: 'NOTES AND DECISIONS', type: 'textarea', required: true },
      { key: 'actions', label: 'ACTION ITEMS', type: 'textarea' },
    ],
    maxItems: 150, itemLabel: 'MEETING',
    summary: record => String(record.fields.date || '') + ' / ' + String(record.fields.attendees || '').slice(0, 100),
  },
  'work-log': {
    heading: 'WORK LOG / TIME AND ACTIVITY RECORD',
    description: 'Record work sessions and minutes spent. Entries can be exported as a CSV-compatible report.',
    fields: [
      { key: 'project', label: 'PROJECT', required: true },
      { key: 'activity', label: 'ACTIVITY', required: true },
      { key: 'minutes', label: 'MINUTES', type: 'number', required: true },
      { key: 'date', label: 'DATE', type: 'date' },
    ],
    maxItems: 500, itemLabel: 'WORK ENTRY',
    summary: record => String(record.fields.minutes || 0) + ' MIN / ' + String(record.fields.date || ''),
  },
  'window-layouts': {
    heading: 'WINDOW LAYOUTS / DESKTOP PRESET LIBRARY',
    description: 'Save named layout notes for your Doors98 workspace. Presets are descriptive and do not move or resize windows automatically.',
    fields: [
      { key: 'title', label: 'PRESET NAME', required: true },
      { key: 'layout', label: 'LAYOUT', type: 'select', options: ['Focus / one window', 'Side by side', 'Three columns', 'Research / notes', 'Custom'] },
      { key: 'windows', label: 'WINDOWS AND POSITIONS', type: 'textarea' },
      { key: 'detail', label: 'NOTES' },
    ],
    maxItems: 80, itemLabel: 'PRESET',
    summary: record => String(record.fields.layout || 'Custom') + ' / ' + String(record.fields.windows || '').slice(0, 80),
  },
  'resume-studio': {
    heading: 'RESUME STUDIO / STRUCTURED CV BUILDER',
    description: 'Build a clean text resume from your details. Review the preview before exporting; nothing is sent to a service.',
    fields: [
      { key: 'name', label: 'NAME', required: true },
      { key: 'role', label: 'ROLE / PROFESSIONAL TITLE' },
      { key: 'contact', label: 'CONTACT DETAILS' },
      { key: 'summary', label: 'PROFILE SUMMARY', type: 'textarea' },
      { key: 'experience', label: 'EXPERIENCE', type: 'textarea' },
      { key: 'education', label: 'EDUCATION', type: 'textarea' },
      { key: 'skills', label: 'SKILLS' },
    ],
    maxItems: 10, itemLabel: 'RESUME',
    summary: record => String(record.fields.role || 'Professional profile'),
  },
  'expense-splitter': {
    heading: 'EXPENSE SPLITTER / FAIR PER-PERSON SHARE',
    description: 'Record a shared expense and calculate an equal split. This is a simple arithmetic helper and does not send payment requests.',
    fields: [
      { key: 'description', label: 'EXPENSE', required: true },
      { key: 'amount', label: 'TOTAL AMOUNT', type: 'number', required: true },
      { key: 'participants', label: 'NUMBER OF PEOPLE', type: 'number', required: true },
      { key: 'paidBy', label: 'PAID BY' },
      { key: 'date', label: 'DATE', type: 'date' },
    ],
    maxItems: 300, itemLabel: 'SPLIT',
    summary: record => {
      const amount = Math.max(0, Number(record.fields.amount) || 0);
      const people = Math.max(1, Math.floor(Number(record.fields.participants) || 1));
      return amount.toFixed(2) + ' TOTAL / ' + people + ' PEOPLE / ' + (amount / people).toFixed(2) + ' EACH';
    },
  },
  'meal-planner': {
    heading: 'MEAL PLANNER / WEEKLY MENU NOTES',
    description: 'Plan meals and ingredients by date. This is a personal menu notebook, not a medical nutrition planner.',
    fields: [
      { key: 'date', label: 'DATE', type: 'date' },
      { key: 'meal', label: 'MEAL', type: 'select', options: ['Breakfast', 'Lunch', 'Dinner', 'Snack'] },
      { key: 'dish', label: 'DISH', required: true },
      { key: 'servings', label: 'SERVINGS', type: 'number' },
      { key: 'ingredients', label: 'INGREDIENTS', type: 'textarea' },
    ],
    maxItems: 250, itemLabel: 'MEAL',
    summary: record => String(record.fields.meal || 'Meal') + ' / ' + String(record.fields.date || '') + ' / ' + String(record.fields.servings || '—') + ' servings',
  },
  'trip-planner': {
    heading: 'TRIP PLANNER / ITINERARY NOTES',
    description: 'Keep destinations, travel dates, budget notes and practical reminders together. Prices are your own estimates, not live quotes.',
    fields: [
      { key: 'destination', label: 'DESTINATION', required: true },
      { key: 'startDate', label: 'START DATE', type: 'date' },
      { key: 'endDate', label: 'END DATE', type: 'date' },
      { key: 'budget', label: 'ESTIMATED BUDGET', type: 'number' },
      { key: 'notes', label: 'ITINERARY AND NOTES', type: 'textarea' },
    ],
    maxItems: 120, itemLabel: 'TRIP',
    summary: record => String(record.fields.startDate || '') + ' to ' + String(record.fields.endDate || '') + ' / EST. ' + Number(record.fields.budget || 0).toFixed(2),
  },
  'recipe-notebook': {
    heading: 'RECIPE NOTEBOOK / PERSONAL RECIPE CARDS',
    description: 'Save recipes with ingredients, preparation notes and serving counts. Recipes are kept locally in this app’s storage.',
    fields: [
      { key: 'title', label: 'RECIPE NAME', required: true },
      { key: 'servings', label: 'SERVINGS', type: 'number' },
      { key: 'prepMinutes', label: 'PREPARATION MINUTES', type: 'number' },
      { key: 'ingredients', label: 'INGREDIENTS', type: 'textarea', required: true },
      { key: 'method', label: 'METHOD', type: 'textarea' },
    ],
    maxItems: 200, itemLabel: 'RECIPE',
    summary: record => String(record.fields.servings || '—') + ' SERVINGS / ' + String(record.fields.prepMinutes || '—') + ' MIN',
  },
  'decision-desk': {
    heading: 'DECISION DESK / OPTIONS AND CRITERIA',
    description: 'Write down a decision, compare alternatives and record the choice. This tool structures thinking; it does not choose for you.',
    fields: [
      { key: 'decision', label: 'DECISION TO MAKE', required: true },
      { key: 'options', label: 'OPTIONS', type: 'textarea', required: true },
      { key: 'criteria', label: 'CRITERIA AND TRADE-OFFS', type: 'textarea' },
      { key: 'chosen', label: 'CHOSEN OPTION / OUTCOME' },
      { key: 'reviewDate', label: 'REVIEW DATE', type: 'date' },
    ],
    maxItems: 150, itemLabel: 'DECISION',
    summary: record => 'CHOICE / ' + String(record.fields.chosen || 'NOT DECIDED') + ' / REVIEW ' + String(record.fields.reviewDate || '—'),
  },
  'finance-calculator': {
    heading: 'FINANCE CALCULATOR / LOAN PAYMENT ESTIMATE',
    description: 'Estimate an amortising monthly payment from a principal, annual nominal rate and number of months. Excludes fees, taxes and changing rates.',
    fields: [
      { key: 'principal', label: 'PRINCIPAL', type: 'number', required: true },
      { key: 'annualRate', label: 'ANNUAL RATE (%)', type: 'number', required: true },
      { key: 'months', label: 'NUMBER OF MONTHS', type: 'number', required: true },
      { key: 'label', label: 'CALCULATION LABEL' },
    ],
    maxItems: 100, itemLabel: 'ESTIMATE',
    summary: record => {
      const principal = Number(record.fields.principal) || 0;
      const monthlyRate = (Number(record.fields.annualRate) || 0) / 1200;
      const months = Math.max(1, Math.floor(Number(record.fields.months) || 1));
      const payment = monthlyRate === 0 ? principal / months : principal * monthlyRate / (1 - Math.pow(1 + monthlyRate, -months));
      return 'EST. ' + payment.toFixed(2) + ' / MONTH / ' + (payment * months - principal).toFixed(2) + ' INTEREST';
    },
  },
  'grade-book': {
    heading: 'GRADE BOOK / ASSESSMENT RECORDS',
    description: 'Record assessment results and calculate a percentage against the supplied maximum. This does not predict official grades.',
    fields: [
      { key: 'student', label: 'STUDENT / LABEL', required: true },
      { key: 'assessment', label: 'ASSESSMENT', required: true },
      { key: 'score', label: 'SCORE', type: 'number', required: true },
      { key: 'maximum', label: 'MAXIMUM SCORE', type: 'number', required: true },
      { key: 'date', label: 'DATE', type: 'date' },
    ],
    maxItems: 400, itemLabel: 'RESULT',
    summary: record => {
      const score = Math.max(0, Number(record.fields.score) || 0);
      const maximum = Math.max(1, Number(record.fields.maximum) || 1);
      return (score / maximum * 100).toFixed(1) + '% / ' + score + ' OF ' + maximum;
    },
  },
  'source-notebook': {
    heading: 'SOURCE NOTEBOOK / RESEARCH REFERENCES',
    description: 'Keep source metadata, access dates and your own notes together. It does not crawl or verify source URLs.',
    fields: [
      { key: 'title', label: 'SOURCE TITLE', required: true },
      { key: 'author', label: 'AUTHOR / ORGANISATION' },
      { key: 'url', label: 'SOURCE URL', type: 'url' },
      { key: 'published', label: 'PUBLICATION DATE', type: 'date' },
      { key: 'accessed', label: 'DATE ACCESSED', type: 'date' },
      { key: 'notes', label: 'NOTES', type: 'textarea' },
    ],
    maxItems: 350, itemLabel: 'SOURCE',
    summary: record => String(record.fields.author || 'Author not supplied') + ' / ' + String(record.fields.accessed || ''),
  },
  'citation-maker': {
    heading: 'CITATION MAKER / FORMATTED REFERENCE DRAFTS',
    description: 'Create a citation draft from the details you supply. Verify punctuation, missing fields and the applicable style guide before submitting.',
    fields: [
      { key: 'author', label: 'AUTHOR', required: true },
      { key: 'title', label: 'WORK TITLE', required: true },
      { key: 'year', label: 'YEAR' },
      { key: 'site', label: 'PUBLISHER / WEBSITE' },
      { key: 'url', label: 'URL', type: 'url' },
      { key: 'style', label: 'STYLE', type: 'select', options: ['APA 7 draft', 'MLA 9 draft', 'Chicago draft'] },
    ],
    maxItems: 300, itemLabel: 'CITATION',
    summary: record => {
      const author = String(record.fields.author || '');
      const title = String(record.fields.title || '');
      const year = String(record.fields.year || 'n.d.');
      const site = String(record.fields.site || '');
      const url = String(record.fields.url || '');
      const style = String(record.fields.style || 'APA 7 draft');
      if (style.startsWith('MLA')) return author + '. "' + title + '." ' + site + ', ' + year + ', ' + url + '.';
      if (style.startsWith('Chicago')) return author + '. "' + title + '." ' + site + ' (' + year + '). ' + url + '.';
      return author + ' (' + year + '). ' + title + '. ' + site + '. ' + url;
    },
  },
  'web-clipper': {
    heading: 'WEB CLIPPER / OFFLINE READING EXCERPTS',
    description: 'Paste a title, URL and excerpt to keep a local research clip. The tool does not visit the URL or fetch page content.',
    fields: [
      { key: 'title', label: 'PAGE TITLE', required: true },
      { key: 'url', label: 'PAGE URL', type: 'url' },
      { key: 'excerpt', label: 'EXCERPT', type: 'textarea', required: true },
      { key: 'notes', label: 'YOUR NOTES', type: 'textarea' },
      { key: 'captured', label: 'CAPTURE DATE', type: 'date' },
    ],
    maxItems: 250, itemLabel: 'CLIP',
    summary: record => String(record.fields.captured || '') + ' / ' + String(record.fields.url || ''),
  },
  'appointment-book': {
    heading: 'APPOINTMENT BOOK / PERSONAL SCHEDULE',
    description: 'Keep appointments, people, locations and follow-up notes together. It does not send invitations or reminders.',
    fields: [
      { key: 'title', label: 'APPOINTMENT', required: true },
      { key: 'person', label: 'PERSON / CONTACT' },
      { key: 'date', label: 'DATE', type: 'date', required: true },
      { key: 'time', label: 'TIME', type: 'text' },
      { key: 'location', label: 'LOCATION' },
      { key: 'status', label: 'STATUS', type: 'select', options: ['Planned', 'Confirmed', 'Completed', 'Cancelled'] },
      { key: 'notes', label: 'NOTES', type: 'textarea' },
    ],
    maxItems: 300, itemLabel: 'APPOINTMENT',
    summary: record => String(record.fields.date || '') + ' / ' + String(record.fields.time || '') + ' / ' + String(record.fields.status || 'Planned'),
  },
  'font-cabinet': {
    heading: 'FONT CABINET / TYPEFACE REFERENCE SHELF',
    description: 'Catalogue available font families, weights and sample usage notes. It does not install fonts or download font files.',
    fields: [
      { key: 'title', label: 'FONT FAMILY / STACK', required: true },
      { key: 'category', label: 'CATEGORY', type: 'select', options: ['Sans serif', 'Serif', 'Monospace', 'Display', 'Handwriting', 'System UI'] },
      { key: 'weights', label: 'WEIGHTS AVAILABLE' },
      { key: 'foundry', label: 'FOUNDRY / SOURCE' },
      { key: 'sample', label: 'SAMPLE TEXT' },
      { key: 'notes', label: 'NOTES', type: 'textarea' },
    ],
    maxItems: 160, itemLabel: 'TYPEFACE',
    summary: record => String(record.fields.category || 'Typeface') + ' / ' + String(record.fields.weights || 'Weights not recorded'),
  },
  'quick-capture': {
    heading: 'QUICK CAPTURE / FAST LOCAL INBOX',
    description: 'Capture a thought before it disappears. Notes remain in the Doors98 owner namespace and can be exported later.',
    fields: [
      { key: 'title', label: 'TITLE', required: true },
      { key: 'content', label: 'CAPTURE', type: 'textarea', required: true },
      { key: 'tag', label: 'TAG' },
      { key: 'captured', label: 'CAPTURE DATE', type: 'date' },
    ],
    maxItems: 500, itemLabel: 'CAPTURE',
    summary: record => String(record.fields.tag || 'UNFILED') + ' / ' + String(record.fields.captured || ''),
  },
};

function required<T extends Element>(root: HTMLElement, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error('Doors98 Productivity is missing ' + selector + '.');
  return element;
}
function makeGame(
  view: HTMLElement,
  setup: (view: HTMLElement, listen: (target: EventTarget, type: string, handler: EventListener) => void) => {
    open?(): void | Promise<void>; close?(): void | Promise<void>; pause?(): void; resume?(): void;
    save?(): void | Promise<void>; dispose?(): void | Promise<void>;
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
    async dispose() { active = false; paused = true; await hooks.dispose?.(); cleanups.splice(0).forEach(fn => fn()); },
  };
}

function safeRecords(value: unknown): ProductivityRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is ProductivityRecord => {
    if (!item || typeof item !== 'object') return false;
    const record = item as Record<string, unknown>;
    return typeof record.id === 'string' && typeof record.title === 'string' &&
      typeof record.createdAt === 'string' && !!record.fields && typeof record.fields === 'object' &&
      !Array.isArray(record.fields);
  }).slice(0, 500);
}

async function loadRecords(storage: AppStorage, id: Doors98ProductivityId): Promise<ProductivityRecord[]> {
  return safeRecords(await storage.get('workspace-' + id));
}
async function saveRecords(storage: AppStorage, id: Doors98ProductivityId, records: readonly ProductivityRecord[]): Promise<void> {
  const recordId = 'workspace-' + id;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const current = await storage.getRecord(recordId);
    const saved = await storage.compareAndPut(recordId, current?.updatedAt ?? null, records as unknown as JsonValue);
    if (saved) return;
    if (attempt === 4) break;
  }
  throw new Error('This program was changed in another Doors98 tab. Close and reopen it before saving again; the newer stored data was preserved.');
}

function csvCell(value: unknown): string {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}
function downloadText(filename: string, text: string, mime = 'text/plain;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename;
  anchor.hidden = true; document.body.append(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}
function formatResume(record: ProductivityRecord): string {
  const value = record.fields;
  return [
    String(value.name || ''), String(value.role || ''), String(value.contact || ''), '',
    'PROFILE', String(value.summary || ''), '', 'EXPERIENCE', String(value.experience || ''),
    '', 'EDUCATION', String(value.education || ''), '', 'SKILLS', String(value.skills || ''),
  ].join('\n');
}

function createCollectionTool(
  view: HTMLElement,
  id: Exclude<Doors98ProductivityId, 'pomodoro-desk' | 'key-search' | 'batch-renamer' | 'flashcard-studio' | 'typing-practice' | 'table-studio' | 'code-workshop' | 'markdown-press' | 'gzip-press' | 'focus-room'>,
  storage: AppStorage,
): Doors98ArcadeClassicsGame {
  const definition = DEFINITIONS[id];
  return makeGame(view, (root, listen) => {
    const form = required<HTMLFormElement>(root, '[data-productivity-form]');
    const list = required<HTMLElement>(root, '[data-productivity-list]');
    const status = required<HTMLElement>(root, '[data-productivity-status]');
    const exportButton = required<HTMLButtonElement>(root, '[data-productivity-export]');
    const total = required<HTMLElement>(root, '[data-productivity-total]');
    let records: ProductivityRecord[] = [];
    let busy = false;
    const fields = new Map<string, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>();
    for (const spec of definition.fields) {
      const element = root.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[data-productivity-field="' + spec.key + '"]');
      if (!element) throw new Error('Missing field ' + spec.key + ' in ' + id + '.');
      fields.set(spec.key, element);
    }
    const render = () => {
      list.replaceChildren();
      const fragment = document.createDocumentFragment();
      for (const record of [...records].reverse()) {
        const row = document.createElement('article'); row.className = 'd98-productivity-item';
        const title = document.createElement('strong'); title.textContent = record.title;
        const summary = document.createElement('small'); summary.textContent = definition.summary(record);
        const detail = document.createElement('p');
        detail.textContent = Object.entries(record.fields).map(([key, value]) => key.toUpperCase() + ': ' + String(value)).join(' / ').slice(0, 600);
        if (id === 'kanban-board' || id === 'daily-planner') {
          const advance = document.createElement('button'); advance.type = 'button';
          advance.dataset.productivityAdvance = record.id;
          advance.textContent = id === 'kanban-board' ? 'MOVE TO NEXT COLUMN' : 'TOGGLE DONE';
          row.append(advance);
        }
        const remove = document.createElement('button'); remove.type = 'button'; remove.dataset.productivityRemove = record.id; remove.textContent = 'DELETE';
        row.append(title, summary, detail, remove); fragment.append(row);
      }
      list.append(fragment);
      if (id === 'budget-ledger') {
        const income = records.filter(record => record.fields.kind === 'Income').reduce((sum, record) => sum + Number(record.fields.amount || 0), 0);
        const expenses = records.filter(record => record.fields.kind !== 'Income').reduce((sum, record) => sum + Number(record.fields.amount || 0), 0);
        total.textContent = records.length + ' ENTRIES / INCOME ' + income.toFixed(2) + ' / EXPENSES ' + expenses.toFixed(2) + ' / BALANCE ' + (income - expenses).toFixed(2);
      } else if (id === 'work-log') {
        const minutes = records.reduce((sum, record) => sum + Number(record.fields.minutes || 0), 0);
        total.textContent = records.length + ' WORK ENTRIES / ' + minutes + ' MINUTES / ' + (minutes / 60).toFixed(2) + ' HOURS';
      } else total.textContent = records.length + ' / ' + definition.maxItems + ' ' + definition.itemLabel + '(S)';
      exportButton.disabled = records.length === 0;
    };
    const persist = async () => {
      if (busy) throw new Error('A save is already in progress.');
      busy = true;
      status.textContent = 'SAVING TO THE DOORS98 OWNER NAMESPACE...';
      try { await saveRecords(storage, id, records); status.textContent = 'SAVED / ' + records.length + ' ' + definition.itemLabel + '(S).'; }
      finally { busy = false; }
    };
    listen(form, 'submit', event => {
      event.preventDefault();
      if (records.length >= definition.maxItems) { status.textContent = 'LIMIT REACHED / EXPORT OR REMOVE AN ITEM FIRST.'; return; }
      const values: Record<string, string | number> = {};
      for (const spec of definition.fields) {
        const field = fields.get(spec.key)!;
        const raw = field.value.trim();
        if (spec.required && !raw) { field.focus(); status.textContent = spec.label + ' IS REQUIRED.'; return; }
        if (spec.type === 'number') {
          const number = Number(raw);
          if (!Number.isFinite(number) || number < 0 || number > 1_000_000_000) { field.focus(); status.textContent = spec.label + ' MUST BE A VALID NON-NEGATIVE NUMBER.'; return; }
          values[spec.key] = number;
        } else values[spec.key] = raw;
      }
      if (id === 'budget-ledger' && Number(values.amount) <= 0) { status.textContent = 'AMOUNT MUST BE GREATER THAN ZERO.'; return; }
      if (id === 'goal-tracker' && Number(values.target) <= 0) { status.textContent = 'TARGET MUST BE GREATER THAN ZERO.'; return; }
      if (id === 'work-log' && Number(values.minutes) <= 0) { status.textContent = 'MINUTES MUST BE GREATER THAN ZERO.'; return; }
      if (id === 'expense-splitter' && (!Number.isInteger(Number(values.participants)) || Number(values.participants) < 1 || Number(values.participants) > 100)) { status.textContent = 'PEOPLE MUST BE AN INTEGER BETWEEN 1 AND 100.'; return; }
      if (id === 'expense-splitter' && Number(values.amount) <= 0) { status.textContent = 'AMOUNT MUST BE GREATER THAN ZERO.'; return; }
      if (id === 'trip-planner' && Number(values.budget || 0) < 0) { status.textContent = 'BUDGET CANNOT BE NEGATIVE.'; return; }
      if (id === 'trip-planner' && values.startDate && values.endDate && String(values.endDate) < String(values.startDate)) { status.textContent = 'END DATE CANNOT PRECEDE START DATE.'; return; }
      if (id === 'finance-calculator' && (Number(values.principal) <= 0 || !Number.isInteger(Number(values.months)) || Number(values.months) < 1 || Number(values.months) > 600 || Number(values.annualRate) < 0 || Number(values.annualRate) > 100)) { status.textContent = 'CHECK THE PRINCIPAL, 1-600 MONTHS AND 0-100% ANNUAL RATE.'; return; }
      if (id === 'grade-book' && (Number(values.maximum) <= 0 || Number(values.score) < 0 || Number(values.score) > Number(values.maximum))) { status.textContent = 'SCORE MUST BE BETWEEN ZERO AND THE MAXIMUM.'; return; }
      const titleKey = id === 'budget-ledger' || id === 'expense-splitter' ? 'description' : id === 'work-log' ? 'project' : id === 'resume-studio' ? 'name' : id === 'meal-planner' ? 'dish' : id === 'trip-planner' ? 'destination' : id === 'decision-desk' ? 'decision' : 'title';
      const recordTitle = id === 'grade-book' ? String(values.student || '') + ' / ' + String(values.assessment || '') : String(values[titleKey] || definition.itemLabel);
      const record: ProductivityRecord = { id: 'item-' + crypto.randomUUID(), title: recordTitle, createdAt: new Date().toISOString(), fields: values };
      records = [...records, record];
      void persist().then(render).catch(error => { status.textContent = 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 180); });
      form.reset();
    });
    listen(list, 'click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-productivity-remove], [data-productivity-advance]') : null;
      if (!target || !list.contains(target)) return;
      const advanceId = target.dataset.productivityAdvance;
      if (advanceId) {
        records = records.map(record => {
          if (record.id !== advanceId) return record;
          const fields = { ...record.fields };
          if (id === 'kanban-board') {
            const states = ['To Do', 'In Progress', 'Done'];
            const index = states.indexOf(String(fields.status || 'To Do'));
            fields.status = states[Math.min(states.length - 1, index + 1)] || 'Done';
          } else fields.status = fields.status === 'Done' ? 'Planned' : 'Done';
          return { ...record, fields };
        });
      } else {
        records = records.filter(record => record.id !== target.dataset.productivityRemove);
      }
      void persist().then(render).catch(error => { status.textContent = 'UPDATE FAILED / ' + String((error as Error).message || error).slice(0, 180); });
    });
    listen(exportButton, 'click', () => {
      if (!records.length) return;
      if (id === 'resume-studio') downloadText('doors98-resume.txt', formatResume(records[records.length - 1]!));
      else downloadText('doors98-' + id + '.csv',
        [definition.fields.map(field => field.label), ...records.map(record => definition.fields.map(field => record.fields[field.key]))]
          .map(row => row.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
      status.textContent = 'EXPORT CREATED / SAVED OWNER RECORDS WERE NOT CHANGED.';
    });
    return {
      async open() { records = await loadRecords(storage, id); render(); status.textContent = 'LOADED / ' + records.length + ' SAVED ' + definition.itemLabel + '(S).'; },
      async close() { if (busy) status.textContent = 'SAVE IS STILL RUNNING / REOPEN AFTER IT FINISHES.'; },
      async save() { if (records.length) await saveRecords(storage, id, records); },
    };
  });
}

function createKeySearch(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const query = required<HTMLInputElement>(root, '[data-key-search-query]');
    const list = required<HTMLElement>(root, '[data-key-search-list]');
    const detail = required<HTMLElement>(root, '[data-key-search-detail]');
    const status = required<HTMLElement>(root, '[data-key-search-status]');
    let records: Awaited<ReturnType<AppStorage['list']>> = [];
    const render = () => {
      const q = query.value.trim().toLowerCase();
      const filtered = records.filter(item => (item.id + ' ' + item.ownerAppId + ' ' + item.namespace).toLowerCase().includes(q)).slice(0, 200);
      list.replaceChildren();
      const fragment = document.createDocumentFragment();
      for (const item of filtered) {
        const button = document.createElement('button'); button.type = 'button'; button.dataset.keySearchRecord = item.id;
        button.textContent = item.id + ' / ' + item.ownerAppId + ' / ' + item.namespace;
        fragment.append(button);
      }
      list.append(fragment); status.textContent = filtered.length + ' / ' + records.length + ' OWNER-SCOPED RECORDS';
    };
    listen(query, 'input', render);
    listen(list, 'click', event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-key-search-record]') : null;
      if (!button || !list.contains(button)) return;
      const record = records.find(item => item.id === button.dataset.keySearchRecord);
      detail.textContent = record ? 'OWNER: ' + record.ownerAppId + '\nNAMESPACE: ' + record.namespace +
        '\nRECORD: ' + record.id + '\nSCHEMA: ' + record.schemaVersion + '\nUPDATED: ' + record.updatedAt +
        '\nPAYLOAD SIZE: ' + new TextEncoder().encode(JSON.stringify(record.payload)).byteLength + ' BYTES' : 'RECORD NOT FOUND.';
    });
    return { async open() { records = await storage.list(); render(); detail.textContent = 'SELECT AN OWNER-SCOPED RECORD TO INSPECT ITS METADATA.'; } };
  });
}

function createBatchRenamer(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const files = required<HTMLInputElement>(root, '[data-renamer-files]');
    const prefix = required<HTMLInputElement>(root, '[data-renamer-prefix]');
    const find = required<HTMLInputElement>(root, '[data-renamer-find]');
    const replace = required<HTMLInputElement>(root, '[data-renamer-replace]');
    const list = required<HTMLElement>(root, '[data-renamer-preview]');
    const status = required<HTMLElement>(root, '[data-renamer-status]');
    const exportButton = required<HTMLButtonElement>(root, '[data-renamer-export]');
    let plan: { original: string; proposed: string }[] = [];
    const build = () => {
      const chosen = [...(files.files || [])].slice(0, 200);
      const used = new Set<string>();
      plan = chosen.map((file, index) => {
        const original = file.name;
        const dot = original.lastIndexOf('.');
        const extension = dot > 0 ? original.slice(dot) : '';
        const stem = dot > 0 ? original.slice(0, dot) : original;
        const changed = find.value ? stem.split(find.value).join(replace.value) : stem;
        const proposed = (prefix.value + changed).slice(0, 160) + extension;
        const unique = used.has(proposed.toLowerCase());
        const finalName = unique ? proposed.replace(/(\.[^.]+)?$/, '-' + (index + 1) + '$1') : proposed;
        used.add(finalName.toLowerCase());
        return { original, proposed: finalName };
      });
      list.replaceChildren();
      for (const item of plan) {
        const row = document.createElement('p');
        row.textContent = item.original + '  →  ' + item.proposed;
        list.append(row);
      }
      status.textContent = plan.length + ' RENAME PROPOSAL(S) / ORIGINAL FILES WERE NOT MODIFIED.';
      exportButton.disabled = plan.length === 0;
    };
    listen(files, 'change', build); listen(prefix, 'input', build); listen(find, 'input', build); listen(replace, 'input', build);
    listen(exportButton, 'click', () => {
      if (!plan.length) return;
      downloadText('doors98-rename-plan.csv',
        ['Original,Proposed', ...plan.map(item => [item.original, item.proposed].map(csvCell).join(','))].join('\r\n'),
        'text/csv;charset=utf-8');
    });
    return { close() { files.value = ''; plan = []; exportButton.disabled = true; list.replaceChildren(); }, };
  });
}

function createPomodoro(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const duration = required<HTMLInputElement>(root, '[data-pomodoro-duration]');
    const display = required<HTMLElement>(root, '[data-pomodoro-display]');
    const status = required<HTMLElement>(root, '[data-pomodoro-status]');
    const start = required<HTMLButtonElement>(root, '[data-pomodoro-start]');
    const pause = required<HTMLButtonElement>(root, '[data-pomodoro-pause]');
    const reset = required<HTMLButtonElement>(root, '[data-pomodoro-reset]');
    let remaining = 25 * 60, deadline = 0, timer = 0, running = false;
    const render = () => {
      const seconds = Math.max(0, Math.ceil(remaining));
      display.textContent = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
      start.disabled = running; pause.disabled = !running; duration.disabled = running;
    };
    const stop = (message: string) => { if (timer) window.clearInterval(timer); timer = 0; running = false; status.textContent = message; render(); };
    const tick = () => {
      remaining = Math.max(0, (deadline - Date.now()) / 1000);
      render();
      if (remaining <= 0) stop('SESSION COMPLETE / TAKE A BREAK.');
    };
    listen(start, 'click', () => {
      if (!running) { if (remaining <= 0 || remaining === 25 * 60) remaining = Math.max(60, Math.min(120 * 60, Number(duration.value) * 60 || 25 * 60)); deadline = Date.now() + remaining * 1000; running = true; status.textContent = 'FOCUS SESSION RUNNING.'; timer = window.setInterval(tick, 250); render(); }
    });
    listen(pause, 'click', () => { if (running) { remaining = Math.max(0, (deadline - Date.now()) / 1000); stop('SESSION PAUSED.'); } });
    listen(reset, 'click', () => { stop('SESSION RESET.'); remaining = Math.max(60, Math.min(120 * 60, Number(duration.value) * 60 || 25 * 60)); render(); });
    return { open() { if (!running) { remaining = Math.max(60, Math.min(120 * 60, Number(duration.value) * 60 || 25 * 60)); render(); } }, close() { if (running) { remaining = Math.max(0, (deadline - Date.now()) / 1000); stop('SESSION PAUSED WHEN PROGRAM CLOSED.'); } }, pause() { if (running) { remaining = Math.max(0, (deadline - Date.now()) / 1000); stop('SESSION PAUSED WITH DESKTOP.'); } }, resume() { render(); }, dispose() { stop('TIMER DISPOSED.'); } };
  });
}


function createFlashcardTool(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  const id: Doors98ProductivityId = 'flashcard-studio';
  return makeGame(view, (root, listen) => {
    const form = required<HTMLFormElement>(root, '[data-flashcard-form]');
    const frontInput = required<HTMLTextAreaElement>(root, '[data-flashcard-front]');
    const backInput = required<HTMLTextAreaElement>(root, '[data-flashcard-back]');
    const topicInput = required<HTMLInputElement>(root, '[data-flashcard-topic]');
    const card = required<HTMLButtonElement>(root, '[data-flashcard-card]');
    const counter = required<HTMLElement>(root, '[data-flashcard-counter]');
    const status = required<HTMLElement>(root, '[data-flashcard-status]');
    const previous = required<HTMLButtonElement>(root, '[data-flashcard-previous]');
    const next = required<HTMLButtonElement>(root, '[data-flashcard-next]');
    const shuffle = required<HTMLButtonElement>(root, '[data-flashcard-shuffle]');
    const exportButton = required<HTMLButtonElement>(root, '[data-flashcard-export]');
    let records: ProductivityRecord[] = [];
    let index = 0;
    let flipped = false;
    const render = () => {
      const record = records[index];
      card.textContent = record ? String(record.fields[flipped ? 'back' : 'front'] || '') : 'ADD A CARD TO BEGIN.';
      counter.textContent = records.length ? (index + 1) + ' / ' + records.length + (flipped ? ' / BACK' : ' / FRONT') : '0 CARDS';
      previous.disabled = records.length < 2;
      next.disabled = records.length < 2;
      shuffle.disabled = records.length < 2;
      exportButton.disabled = records.length === 0;
    };
    const persist = async () => { await saveRecords(storage, id, records); status.textContent = records.length + ' FLASHCARD(S) SAVED.'; render(); };
    listen(form, 'submit', event => {
      event.preventDefault();
      const front = frontInput.value.trim(), back = backInput.value.trim();
      if (!front || !back) { status.textContent = 'BOTH SIDES ARE REQUIRED.'; return; }
      records = [...records, { id: 'item-' + crypto.randomUUID(), title: topicInput.value.trim() || 'FLASHCARD', createdAt: new Date().toISOString(), fields: { front, back, topic: topicInput.value.trim() } }];
      index = records.length - 1; flipped = false; form.reset();
      void persist().catch(error => { status.textContent = 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 160); });
    });
    listen(card, 'click', () => { if (!records.length) return; flipped = !flipped; render(); });
    listen(previous, 'click', () => { if (!records.length) return; index = (index - 1 + records.length) % records.length; flipped = false; render(); });
    listen(next, 'click', () => { if (!records.length) return; index = (index + 1) % records.length; flipped = false; render(); });
    listen(shuffle, 'click', () => {
      for (let i = records.length - 1; i > 0; i -= 1) {
        const j = crypto.getRandomValues(new Uint32Array(1))[0]! % (i + 1);
        [records[i], records[j]] = [records[j]!, records[i]!];
      }
      index = 0; flipped = false; render(); status.textContent = 'DECK SHUFFLED / SAVING...';
      void persist().catch(error => { status.textContent = 'SHUFFLE SAVE FAILED / ' + String((error as Error).message || error).slice(0, 160); });
    });
    listen(exportButton, 'click', () => {
      if (!records.length) return;
      downloadText('doors98-flashcards.csv', [
        'Topic,Front,Back',
        ...records.map(record => [record.fields.topic, record.fields.front, record.fields.back].map(csvCell).join(',')),
      ].join('\r\n'), 'text/csv;charset=utf-8');
    });
    return { async open() { records = await loadRecords(storage, id); index = 0; flipped = false; render(); status.textContent = 'LOADED ' + records.length + ' SAVED FLASHCARD(S).'; } };
  });
}

function createTypingPractice(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const passage = required<HTMLElement>(root, '[data-typing-passage]');
    const input = required<HTMLTextAreaElement>(root, '[data-typing-input]');
    const start = required<HTMLButtonElement>(root, '[data-typing-start]');
    const stop = required<HTMLButtonElement>(root, '[data-typing-stop]');
    const reset = required<HTMLButtonElement>(root, '[data-typing-reset]');
    const status = required<HTMLElement>(root, '[data-typing-status]');
    const stats = required<HTMLElement>(root, '[data-typing-stats]');
    const text = 'Small steps make reliable progress. Practice accuracy before increasing speed.';
    let startedAt = 0;
    let timer = 0;
    let running = false;
    passage.textContent = text;
    const update = () => {
      const typed = input.value;
      let correct = 0;
      for (let i = 0; i < Math.min(typed.length, text.length); i += 1) if (typed[i] === text[i]) correct += 1;
      const elapsedMinutes = startedAt ? Math.max(1 / 60, (performance.now() - startedAt) / 60000) : 0;
      const words = typed.trim() ? typed.trim().split(/\s+/).length : 0;
      const wpm = elapsedMinutes ? Math.round(words / elapsedMinutes) : 0;
      const accuracy = typed.length ? Math.round(correct / typed.length * 100) : 100;
      stats.textContent = 'WPM ' + wpm + ' / ACCURACY ' + accuracy + '% / ' + correct + ' CORRECT CHARACTERS';
      if (running && typed.length >= text.length) {
        running = false; if (timer) window.clearInterval(timer); timer = 0;
        status.textContent = 'PASSAGE COMPLETE / REVIEW YOUR ACCURACY.';
        start.disabled = false; stop.disabled = true;
      }
    };
    const finish = (message: string) => {
      running = false; if (timer) window.clearInterval(timer); timer = 0;
      status.textContent = message; start.disabled = false; stop.disabled = true; update();
    };
    listen(start, 'click', () => {
      input.value = ''; input.disabled = false; input.focus(); startedAt = performance.now(); running = true;
      start.disabled = true; stop.disabled = false; status.textContent = 'PRACTICE RUNNING.';
      if (timer) window.clearInterval(timer); timer = window.setInterval(update, 500); update();
    });
    listen(stop, 'click', () => finish('PRACTICE STOPPED / PARTIAL RESULT SHOWN.'));
    listen(reset, 'click', () => {
      finish('READY / START A NEW PRACTICE RUN.');
      input.value = ''; input.disabled = true; startedAt = 0; stats.textContent = 'WPM — / ACCURACY —';
    });
    listen(input, 'input', update);
    return {
      open() { input.disabled = true; input.value = ''; startedAt = 0; stats.textContent = 'WPM — / ACCURACY —'; status.textContent = 'READY / START WHEN YOU ARE READY.'; },
      close() { if (running) finish('PRACTICE PAUSED WHEN PROGRAM CLOSED.'); },
      pause() { if (running) finish('PRACTICE PAUSED WITH DESKTOP.'); },
      dispose() { finish('PRACTICE STOPPED.'); },
    };
  });
}


function createTableStudio(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  const id: Doors98ProductivityId = 'table-studio';
  return makeGame(view, (root, listen) => {
    const name = required<HTMLInputElement>(root, '[data-table-name]');
    const delimiter = required<HTMLSelectElement>(root, '[data-table-delimiter]');
    const source = required<HTMLTextAreaElement>(root, '[data-table-source]');
    const preview = required<HTMLElement>(root, '[data-table-preview]');
    const status = required<HTMLElement>(root, '[data-table-status]');
    const parseButton = required<HTMLButtonElement>(root, '[data-table-parse]');
    const saveButton = required<HTMLButtonElement>(root, '[data-table-save]');
    const exportButton = required<HTMLButtonElement>(root, '[data-table-export]');
    let rows: string[][] = [];
    let records: ProductivityRecord[] = [];
    const parse = (input: string, separator: string): string[][] => {
      const result: string[][] = [];
      let row: string[] = [], cell = '', quoted = false;
      for (let index = 0; index < input.length; index += 1) {
        const character = input[index]!;
        if (character === '"') {
          if (quoted && input[index + 1] === '"') { cell += '"'; index += 1; }
          else quoted = !quoted;
        } else if (character === separator && !quoted) {
          row.push(cell); cell = '';
        } else if ((character === '\n' || character === '\r') && !quoted) {
          if (character === '\r' && input[index + 1] === '\n') index += 1;
          row.push(cell); cell = '';
          if (row.some(value => value.length)) result.push(row);
          row = [];
        } else cell += character;
        if (result.length > 200) throw new RangeError('Table is limited to 200 rows.');
      }
      if (quoted) throw new Error('Unclosed quoted cell.');
      row.push(cell);
      if (row.some(value => value.length)) result.push(row);
      if (result.length > 200 || result.reduce((sum, item) => sum + item.length, 0) > 6000) throw new RangeError('Table exceeds 200 rows or 6,000 cells.');
      const width = Math.max(0, ...result.map(item => item.length));
      return result.map(item => [...item, ...Array(Math.max(0, width - item.length)).fill('')]);
    };
    const render = () => {
      const fragment = document.createDocumentFragment();
      if (rows.length) {
        const table = document.createElement('table'); table.className = 'd98-table-preview';
        const head = document.createElement('thead'), headRow = document.createElement('tr');
        for (const cell of rows[0] || []) { const th = document.createElement('th'); th.textContent = cell; headRow.append(th); }
        head.append(headRow); table.append(head);
        const body = document.createElement('tbody');
        for (const row of rows.slice(1)) {
          const tr = document.createElement('tr');
          for (const cell of row) { const td = document.createElement('td'); td.textContent = cell; tr.append(td); }
          body.append(tr);
        }
        table.append(body); fragment.append(table);
      }
      preview.replaceChildren(fragment);
      status.textContent = rows.length + ' ROW(S) / ' + (rows[0]?.length || 0) + ' COLUMN(S). PREVIEW IS LOCAL.';
      exportButton.disabled = rows.length === 0;
      saveButton.disabled = rows.length === 0 || !name.value.trim();
    };
    const doParse = () => {
      try { rows = parse(source.value, delimiter.value); render(); }
      catch (error) { rows = []; preview.replaceChildren(); status.textContent = 'TABLE ERROR / ' + String((error as Error).message || error).slice(0, 180); exportButton.disabled = true; saveButton.disabled = true; }
    };
    listen(parseButton, 'click', doParse);
    listen(source, 'input', () => { exportButton.disabled = true; saveButton.disabled = true; status.textContent = 'SOURCE CHANGED / PARSE TO PREVIEW AGAIN.'; });
    listen(name, 'input', () => { saveButton.disabled = !rows.length || !name.value.trim(); });
    listen(saveButton, 'click', () => {
      if (!rows.length || !name.value.trim()) return;
      const record: ProductivityRecord = { id: 'item-' + crypto.randomUUID(), title: name.value.trim().slice(0, 120), createdAt: new Date().toISOString(), fields: { name: name.value.trim(), delimiter: delimiter.value, source: source.value } };
      records = [...records, record];
      void saveRecords(storage, id, records).then(() => { status.textContent = 'TABLE SAVED / ' + records.length + ' VERSION(S).'; }).catch(error => { status.textContent = 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 160); });
    });
    listen(exportButton, 'click', () => { if (rows.length) downloadText('doors98-table-studio.csv', rows.map(row => row.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8'); });
    return {
      async open() { records = await loadRecords(storage, id); if (records.length) { const latest = records[records.length - 1]!; name.value = String(latest.fields.name || latest.title); delimiter.value = String(latest.fields.delimiter || ','); source.value = String(latest.fields.source || ''); doParse(); status.textContent = 'LOADED LATEST TABLE / ' + records.length + ' SAVED VERSION(S).'; } else { rows = []; render(); } },
    };
  });
}

function createCodeWorkshop(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const name = required<HTMLInputElement>(root, '[data-code-name]');
    const language = required<HTMLSelectElement>(root, '[data-code-language]');
    const source = required<HTMLTextAreaElement>(root, '[data-code-source]');
    const preview = required<HTMLElement>(root, '[data-code-preview]');
    const status = required<HTMLElement>(root, '[data-code-status]');
    const save = required<HTMLButtonElement>(root, '[data-code-save]');
    const exportButton = required<HTMLButtonElement>(root, '[data-code-export]');
    const list = required<HTMLElement>(root, '[data-code-list]');
    let records: ProductivityRecord[] = [];
    const render = () => { preview.textContent = source.value; };
    const renderList = () => {
      const fragment = document.createDocumentFragment();
      for (const record of records.slice(-60).reverse()) {
        const button = document.createElement('button');
        button.type = 'button'; button.dataset.codeLoad = record.id;
        button.textContent = record.title + ' / ' + String(record.fields.language || 'Plain text');
        fragment.append(button);
      }
      list.replaceChildren(fragment);
    };
    listen(source, 'input', render);
    listen(list, 'click', event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-code-load]') : null;
      const record = records.find(item => item.id === button?.dataset.codeLoad);
      if (!record) return;
      name.value = String(record.fields.name || record.title);
      language.value = String(record.fields.language || 'Plain text');
      source.value = String(record.fields.source || '');
      render();
      status.textContent = 'LOADED / ' + record.title + ' / SOURCE IS NOT EXECUTED.';
    });
    listen(save, 'click', () => {
      if (!name.value.trim() || !source.value) { status.textContent = 'NAME AND SOURCE ARE REQUIRED.'; return; }
      records = [...records, { id: 'item-' + crypto.randomUUID(), title: name.value.trim().slice(0, 120), createdAt: new Date().toISOString(), fields: { name: name.value.trim(), language: language.value, source: source.value } }];
      void saveRecords(storage, 'code-workshop', records).then(() => { renderList(); status.textContent = 'SOURCE SAVED / NEVER EXECUTED.'; }).catch(error => { status.textContent = 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 160); });
    });
    listen(exportButton, 'click', () => {
      if (!source.value) return;
      const ext: Record<string, string> = { 'Plain text': 'txt', JavaScript: 'js', TypeScript: 'ts', HTML: 'html', CSS: 'css', SQL: 'sql', Python: 'py', Shell: 'sh' };
      downloadText(name.value.trim().replace(/[^a-z0-9._-]+/gi, '-') + '.' + (ext[language.value] || 'txt'), source.value);
    });
    return { async open() { records = await loadRecords(storage, 'code-workshop'); render(); renderList(); status.textContent = records.length + ' SAVED FILE(S) / CODE EXECUTION IS DISABLED.'; } };
  });
}

function createMarkdownPress(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const name = required<HTMLInputElement>(root, '[data-markdown-name]');
    const source = required<HTMLTextAreaElement>(root, '[data-markdown-source]');
    const preview = required<HTMLElement>(root, '[data-markdown-preview]');
    const status = required<HTMLElement>(root, '[data-markdown-status]');
    const save = required<HTMLButtonElement>(root, '[data-markdown-save]');
    const exportButton = required<HTMLButtonElement>(root, '[data-markdown-export]');
    const list = required<HTMLElement>(root, '[data-markdown-list]');
    let records: ProductivityRecord[] = [];
    const renderList = () => {
      const fragment = document.createDocumentFragment();
      for (const record of records.slice(-60).reverse()) {
        const button = document.createElement('button');
        button.type = 'button'; button.dataset.markdownLoad = record.id; button.textContent = record.title;
        fragment.append(button);
      }
      list.replaceChildren(fragment);
    };
    const render = () => {
      const fragment = document.createDocumentFragment();
      for (const line of source.value.split(/\r?\n/).slice(0, 500)) {
        const value = line.trim();
        if (!value) continue;
        let element: HTMLElement;
        let text = value;
        if (/^#{1,4}\s/.test(value)) {
          const level = Math.min(4, value.match(/^#+/)?.[0].length || 1);
          element = document.createElement('h' + level);
          text = value.replace(/^#{1,4}\s*/, '');
        } else if (/^>\s?/.test(value)) {
          element = document.createElement('blockquote');
          text = value.replace(/^>\s?/, '');
        } else if (/^[-*]\s/.test(value)) {
          element = document.createElement('p');
          text = '• ' + value.slice(2);
        } else element = document.createElement('p');
        element.textContent = text;
        fragment.append(element);
      }
      preview.replaceChildren(fragment);
    };
    listen(source, 'input', render);
    listen(list, 'click', event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-markdown-load]') : null;
      const record = records.find(item => item.id === button?.dataset.markdownLoad);
      if (!record) return;
      name.value = String(record.fields.name || record.title);
      source.value = String(record.fields.markdown || '');
      render(); status.textContent = 'LOADED / ' + record.title + ' / SAFE PREVIEW ONLY.';
    });
    listen(save, 'click', () => {
      if (!name.value.trim() || !source.value.trim()) { status.textContent = 'TITLE AND MARKDOWN ARE REQUIRED.'; return; }
      records = [...records, { id: 'item-' + crypto.randomUUID(), title: name.value.trim().slice(0, 120), createdAt: new Date().toISOString(), fields: { name: name.value.trim(), markdown: source.value } }];
      void saveRecords(storage, 'markdown-press', records).then(() => { renderList(); status.textContent = 'MARKDOWN SAVED / SAFE PREVIEW UPDATED.'; }).catch(error => { status.textContent = 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 160); });
    });
    listen(exportButton, 'click', () => { if (source.value) downloadText(name.value.trim().replace(/[^a-z0-9._-]+/gi, '-') + '.md', source.value, 'text/markdown;charset=utf-8'); });
    return { async open() { records = await loadRecords(storage, 'markdown-press'); render(); renderList(); status.textContent = records.length + ' SAVED DOCUMENT(S) / HTML IS NOT EXECUTED.'; } };
  });
}

async function blobFromStream(stream: ReadableStream<Uint8Array>): Promise<Blob> {
  const reader = stream.getReader();
  const chunks: ArrayBuffer[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) { size += value.byteLength; if (size > 12 * 1024 * 1024) throw new RangeError('GZIP output is larger than 12 MiB.'); const copy = new Uint8Array(value.byteLength); copy.set(value); chunks.push(copy.buffer); }
    }
  } finally { reader.releaseLock(); }
  return new Blob(chunks);
}
function createGzipPress(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const source = required<HTMLTextAreaElement>(root, '[data-gzip-source]');
    const file = required<HTMLInputElement>(root, '[data-gzip-file]');
    const compress = required<HTMLButtonElement>(root, '[data-gzip-compress]');
    const decompress = required<HTMLButtonElement>(root, '[data-gzip-decompress]');
    const download = required<HTMLButtonElement>(root, '[data-gzip-download]');
    const status = required<HTMLElement>(root, '[data-gzip-status]');
    let result: Blob | null = null;
    let resultFilename = 'doors98-output.txt';
    let busy = false;
    const setBusy = (value: boolean) => { busy = value; compress.disabled = value; decompress.disabled = value; };
    listen(compress, 'click', async () => {
      if (busy) return;
      if (source.value.length > 1_000_000) { status.textContent = 'INPUT LIMIT / 1,000,000 CHARACTERS.'; return; }
      if (typeof CompressionStream === 'undefined') { status.textContent = 'GZIP COMPRESSION IS NOT AVAILABLE IN THIS BROWSER.'; return; }
      setBusy(true);
      try {
        result = await blobFromStream(new Blob([source.value]).stream().pipeThrough(new CompressionStream('gzip')));
        resultFilename = 'doors98-output.gz';
        download.disabled = false;
        status.textContent = 'COMPRESSED / ' + source.value.length + ' CHARACTERS TO ' + result.size + ' BYTES.';
      } catch (error) { result = null; status.textContent = 'COMPRESSION FAILED / ' + String((error as Error).message || error).slice(0, 160); }
      finally { setBusy(false); }
    });
    listen(decompress, 'click', async () => {
      if (busy) return;
      const chosen = file.files?.[0];
      if (!chosen || chosen.size > 12 * 1024 * 1024) { status.textContent = 'CHOOSE A GZIP FILE UP TO 12 MIB.'; return; }
      if (typeof DecompressionStream === 'undefined') { status.textContent = 'GZIP DECOMPRESSION IS NOT AVAILABLE IN THIS BROWSER.'; return; }
      setBusy(true);
      try {
        const output = await new Response(chosen.stream().pipeThrough(new DecompressionStream('gzip'))).text();
        if (output.length > 1_000_000) throw new RangeError('Decompressed text exceeds the 1,000,000 character limit.');
        source.value = output;
        result = new Blob([output], { type: 'text/plain;charset=utf-8' });
        resultFilename = 'doors98-output.txt';
        download.disabled = false;
        status.textContent = 'DECOMPRESSED / ' + output.length + ' CHARACTERS.';
      } catch (error) { status.textContent = 'DECOMPRESSION FAILED / ' + String((error as Error).message || error).slice(0, 160); }
      finally { setBusy(false); }
    });
    listen(source, 'input', () => { result = null; download.disabled = true; status.textContent = 'SOURCE CHANGED / COMPRESS TO GENERATE AN OUTPUT.'; });
    listen(download, 'click', () => {
      if (!result) return;
      const url = URL.createObjectURL(result);
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = resultFilename; anchor.hidden = true;
      document.body.append(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1200);
    });
    return { close() { result = null; download.disabled = true; } };
  });
}

function createFocusRoom(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const focus = required<HTMLInputElement>(root, '[data-focus-minutes]');
    const shortBreak = required<HTMLInputElement>(root, '[data-focus-break]');
    const display = required<HTMLElement>(root, '[data-focus-display]');
    const status = required<HTMLElement>(root, '[data-focus-status]');
    const phase = required<HTMLElement>(root, '[data-focus-phase]');
    const start = required<HTMLButtonElement>(root, '[data-focus-start]');
    const pause = required<HTMLButtonElement>(root, '[data-focus-pause]');
    const skip = required<HTMLButtonElement>(root, '[data-focus-skip]');
    const reset = required<HTMLButtonElement>(root, '[data-focus-reset]');
    let remaining = 25 * 60, deadline = 0, timer = 0, running = false, phaseIndex = 0, completed = 0;
    const phases = () => [
      { name: 'FOCUS SESSION', seconds: Math.max(60, Math.min(120 * 60, Number(focus.value) * 60 || 25 * 60)) },
      { name: 'SHORT BREAK', seconds: Math.max(60, Math.min(60 * 60, Number(shortBreak.value) * 60 || 5 * 60)) },
      { name: 'LONG BREAK', seconds: 15 * 60 },
    ];
    const render = () => {
      const seconds = Math.max(0, Math.ceil(remaining));
      display.textContent = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
      phase.textContent = (phaseIndex === 0 ? 'FOCUS SESSION' : phaseIndex === 2 ? 'LONG BREAK' : 'SHORT BREAK') + ' / ' + completed + ' FOCUS SESSION(S) COMPLETE';
      start.disabled = running; pause.disabled = !running; skip.disabled = !running;
      focus.disabled = running; shortBreak.disabled = running;
    };
    const stop = (message: string) => { if (timer) window.clearInterval(timer); timer = 0; running = false; status.textContent = message; render(); };
    const chooseNext = () => {
      if (phaseIndex === 0) {
        completed += 1;
        phaseIndex = completed % 4 === 0 ? 2 : 1;
      } else phaseIndex = 0;
      remaining = phases()[phaseIndex]!.seconds;
      status.textContent = phases()[phaseIndex]!.name + ' READY.';
      render();
    };
    const tick = () => {
      remaining = Math.max(0, (deadline - Date.now()) / 1000);
      render();
      if (remaining <= 0) { stop('PHASE COMPLETE / NO SOUND OR NOTIFICATION WAS SENT.'); chooseNext(); }
    };
    listen(start, 'click', () => {
      if (!running) { if (remaining <= 0) chooseNext(); deadline = Date.now() + remaining * 1000; running = true; status.textContent = 'FOCUS CYCLE RUNNING.'; timer = window.setInterval(tick, 250); render(); }
    });
    listen(pause, 'click', () => { if (running) { remaining = Math.max(0, (deadline - Date.now()) / 1000); stop('FOCUS CYCLE PAUSED.'); } });
    listen(skip, 'click', () => { if (running) { stop('PHASE SKIPPED.'); chooseNext(); } });
    listen(reset, 'click', () => { stop('FOCUS CYCLE RESET.'); phaseIndex = 0; completed = 0; remaining = phases()[0]!.seconds; render(); });
    return { open() { if (!running) { remaining = phases()[phaseIndex]!.seconds; render(); status.textContent = 'READY / START YOUR FOCUS CYCLE.'; } }, close() { if (running) { remaining = Math.max(0, (deadline - Date.now()) / 1000); stop('CYCLE PAUSED WHEN PROGRAM CLOSED.'); } }, pause() { if (running) { remaining = Math.max(0, (deadline - Date.now()) / 1000); stop('CYCLE PAUSED WITH DESKTOP.'); } }, dispose() { stop('FOCUS TIMER DISPOSED.'); } };
  });
}
export interface Doors98ProductivityBatch {
  has(id: string): id is Doors98ProductivityId;
  open(id: Doors98ProductivityId): Promise<void>;
  close(id: Doors98ProductivityId): Promise<void>;
  pause(id: Doors98ProductivityId): void;
  resume(id: Doors98ProductivityId): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

export function createDoors98ProductivityBatch(root: HTMLElement, storage: AppStorage): Doors98ProductivityBatch {
  const views = Object.fromEntries(DOORS98_PRODUCTIVITY_IDS.map(id => {
    const view = root.querySelector<HTMLElement>('[data-native-program-view="' + id + '"]');
    if (!view) throw new Error('Doors98 Productivity is missing view ' + id + '.');
    return [id, view];
  })) as Record<Doors98ProductivityId, HTMLElement>;
  const games: Record<Doors98ProductivityId, Doors98ArcadeClassicsGame> = {
    'key-search': createKeySearch(views['key-search'], storage),
    'budget-ledger': createCollectionTool(views['budget-ledger'], 'budget-ledger', storage),
    'snippet-vault': createCollectionTool(views['snippet-vault'], 'snippet-vault', storage),
    'reading-list': createCollectionTool(views['reading-list'], 'reading-list', storage),
    'batch-renamer': createBatchRenamer(views['batch-renamer']),
    'kanban-board': createCollectionTool(views['kanban-board'], 'kanban-board', storage),
    'daily-planner': createCollectionTool(views['daily-planner'], 'daily-planner', storage),
    'goal-tracker': createCollectionTool(views['goal-tracker'], 'goal-tracker', storage),
    'pomodoro-desk': createPomodoro(views['pomodoro-desk']),
    'meeting-minutes': createCollectionTool(views['meeting-minutes'], 'meeting-minutes', storage),
    'work-log': createCollectionTool(views['work-log'], 'work-log', storage),
    'window-layouts': createCollectionTool(views['window-layouts'], 'window-layouts', storage),
    'resume-studio': createCollectionTool(views['resume-studio'], 'resume-studio', storage),
    'expense-splitter': createCollectionTool(views['expense-splitter'], 'expense-splitter', storage),
    'meal-planner': createCollectionTool(views['meal-planner'], 'meal-planner', storage),
    'trip-planner': createCollectionTool(views['trip-planner'], 'trip-planner', storage),
    'recipe-notebook': createCollectionTool(views['recipe-notebook'], 'recipe-notebook', storage),
    'decision-desk': createCollectionTool(views['decision-desk'], 'decision-desk', storage),
    'finance-calculator': createCollectionTool(views['finance-calculator'], 'finance-calculator', storage),
    'grade-book': createCollectionTool(views['grade-book'], 'grade-book', storage),
    'flashcard-studio': createFlashcardTool(views['flashcard-studio'], storage),
    'typing-practice': createTypingPractice(views['typing-practice']),
    'source-notebook': createCollectionTool(views['source-notebook'], 'source-notebook', storage),
    'citation-maker': createCollectionTool(views['citation-maker'], 'citation-maker', storage),
    'web-clipper': createCollectionTool(views['web-clipper'], 'web-clipper', storage),
    'appointment-book': createCollectionTool(views['appointment-book'], 'appointment-book', storage),
    'font-cabinet': createCollectionTool(views['font-cabinet'], 'font-cabinet', storage),
    'table-studio': createTableStudio(views['table-studio'], storage),
    'code-workshop': createCodeWorkshop(views['code-workshop'], storage),
    'markdown-press': createMarkdownPress(views['markdown-press'], storage),
    'gzip-press': createGzipPress(views['gzip-press']),
    'focus-room': createFocusRoom(views['focus-room']),
    'quick-capture': createCollectionTool(views['quick-capture'], 'quick-capture', storage),
  };
  return {
    has: (id): id is Doors98ProductivityId => (DOORS98_PRODUCTIVITY_IDS as readonly string[]).includes(id),
    async open(id) { await games[id].open(); },
    async close(id) { await games[id].close(); },
    pause(id) { games[id].pause(); },
    resume(id) { games[id].resume(); },
    async save() { await Promise.all(Object.values(games).map(game => game.save())); },
    async dispose() { await Promise.all(Object.values(games).map(game => game.dispose())); },
  };
}
