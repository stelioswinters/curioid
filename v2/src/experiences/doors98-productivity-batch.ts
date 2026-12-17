import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue } from '../lib/storage/model.ts';
import type { Doors98ArcadeClassicsGame } from './doors98-arcade-classics-batch.ts';

export const DOORS98_PRODUCTIVITY_IDS = Object.freeze([
  'key-search', 'budget-ledger', 'snippet-vault', 'reading-list', 'batch-renamer',
  'kanban-board', 'daily-planner', 'goal-tracker', 'pomodoro-desk',
  'meeting-minutes', 'work-log', 'window-layouts', 'resume-studio',
  'expense-splitter', 'meal-planner', 'trip-planner', 'recipe-notebook', 'decision-desk', 'finance-calculator',
  'grade-book', 'flashcard-studio', 'typing-practice', 'source-notebook', 'citation-maker', 'web-clipper',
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

const DEFINITIONS: Record<Exclude<Doors98ProductivityId, 'pomodoro-desk' | 'key-search' | 'batch-renamer' | 'flashcard-studio' | 'typing-practice'>, ProductivityDefinition> = {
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
  id: Exclude<Doors98ProductivityId, 'pomodoro-desk' | 'key-search' | 'batch-renamer' | 'flashcard-studio' | 'typing-practice'>,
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
