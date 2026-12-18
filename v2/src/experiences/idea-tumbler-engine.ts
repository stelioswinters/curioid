export type IdeaMethod = 'collision' | 'scamper' | 'matrix' | 'analogy' | 'constraint' | 'blossom' | 'contradiction' | 'perspective' | 'artifact';

export interface IdeaSeed {
  readonly id: string;
  readonly n: number;
  readonly title: string;
  readonly pitch: string;
  readonly format: string;
  readonly limit: string;
  readonly detail: string;
  readonly first: string;
  readonly bridge: string;
  readonly test: string;
  readonly twist: string;
  readonly method: IdeaMethod;
  readonly subject: string;
  readonly anchor: string;
}
export interface IdeaCollection {
  readonly version: 2;
  readonly legacyReviewed: true;
  readonly seeds: readonly IdeaSeed[];
}
export interface IdeaSeedOptions {
  readonly number: number;
  readonly anchor?: string;
  readonly direction?: string;
  readonly method?: IdeaMethod;
  readonly strangeness?: number;
}
export const IDEA_METHODS: readonly { readonly id: IdeaMethod; readonly label: string; readonly hint: string }[] = Object.freeze([
  { id: 'collision', label: 'Wild collision', hint: 'Put two unrelated things in the same room.' },
  { id: 'scamper', label: 'SCAMPER transformation', hint: 'Change one part of an idea to unlock another.' },
  { id: 'matrix', label: 'Combination matrix', hint: 'Cross a material, a system and a behavior.' },
  { id: 'analogy', label: 'System analogy', hint: 'Borrow the rules of a living or mechanical system.' },
  { id: 'constraint', label: 'Impossible rule', hint: 'Make a severe limitation become the central mechanic.' },
  { id: 'blossom', label: 'Idea expansion', hint: 'Grow one small seed into a family of variations.' },
  { id: 'contradiction', label: 'Creative tension', hint: 'Make two incompatible promises coexist.' },
  { id: 'perspective', label: 'Point of view', hint: 'Let an unexpected observer explain the experience.' },
  { id: 'artifact', label: 'Found artifact', hint: 'Design a fragment from a world that almost existed.' },
]);
const SUBJECTS = [
  'a pocket-sized museum', 'a public bench', 'a kitchen timer', 'a quiet elevator', 'a paper map',
  'a night garden', 'a lost receipt', 'a waiting room', 'a desk lamp', 'an empty aquarium',
  'a weather station', 'a borrowed key', 'a forgotten message', 'a tiny train platform',
  'a room with no door', 'a collection of almost identical objects', 'a vending machine for memories',
  'a library of unfinished sounds', 'a machine that remembers its operator',
];
const OBJECTS = [
  'a tide pool', 'a postal sorting machine', 'a theatre rehearsal', 'a greenhouse', 'a weather balloon',
  'a museum accession ledger', 'a railway timetable', 'a flock of migrating birds', 'a vending machine',
  'a lighthouse lens', 'a tiny courtroom', 'a public noticeboard', 'a mechanical clock',
];
const ACTIONS = [
  'quietly rearranges its own history', 'collects evidence of things that never happened',
  'trades one ordinary object for a strange new rule', 'reveals a different answer each time',
  'waits for the visitor to notice a pattern', 'turns a routine into a small ceremony',
  'keeps one detail deliberately unfinished', 'records what people leave behind',
];
const FORMATS: Record<string, readonly string[]> = {
  any: ['a browser experience', 'a small physical-digital experiment', 'a generative artwork', 'a playable fiction', 'a useful creative tool'],
  interactive: ['a browser experience', 'a one-screen interactive', 'a local web toy', 'a small interactive fiction'],
  game: ['a tiny game', 'a one-room puzzle', 'a short replayable challenge', 'a quiet score experiment'],
  visual: ['a generative artwork', 'a visual instrument', 'an image-making experiment', 'a kinetic poster'],
  sound: ['a sound experiment', 'a listening instrument', 'a short audio ritual', 'a playable sound object'],
  archive: ['a fictional archive', 'an annotated collection', 'a found-document story', 'a small museum interface'],
  tool: ['a useful creative tool', 'a focused maker utility', 'a personal browser instrument', 'a one-purpose workspace'],
};
const LIMITS = [
  'using only one button', 'with no written instructions', 'in less than thirty seconds',
  'with a single repeated sound', 'without showing a score', 'using only two colours',
  'with no scrolling', 'where every action can be undone', 'with one object and one rule',
  'using no text until the final moment', 'where waiting is an active choice',
];
const DETAILS = [
  'The result should feel useful before it feels unusual.',
  'A tiny inconsistency slowly becomes the main attraction.',
  'The interface remembers one detail the visitor thought was temporary.',
  'The visitor can never see the whole system at once.',
  'The ending quietly changes the meaning of the first action.',
  'A small failure is treated as a collectible result.',
  'The most important interaction happens just before the expected one.',
  'The experience behaves as though it has been used for years.',
  'An ordinary object has a second purpose that is never fully explained.',
  'The visitor is allowed to leave something unfinished.',
];
const FIRST_STEPS = [
  'Build one complete interaction on a single screen before adding features.',
  'Make a clickable paper prototype with one action and one visible consequence.',
  'Create the smallest working version that can be understood in thirty seconds.',
  'Test the central rule with three people before building the surrounding world.',
  'Make one screen, one surprising result and a clear way to begin again.',
  'Prototype the most unusual detail with plain text and one button.',
];
const TEST_QUESTIONS = [
  'Can someone explain what changed after using it once?',
  'Does the central rule make sense without an instruction panel?',
  'Would a visitor want to try a second time for a different result?',
  'Can the unusual detail be noticed without being explained?',
  'Does the first action create a meaningful consequence?',
];
const TWISTS = [
  'The interface keeps one harmless secret from the visitor.',
  'The system is reliable, but its explanation is not.',
  'Every repetition changes one small piece of context.',
  'The most useful feature is hidden inside the least important object.',
  'The result looks familiar until the visitor tries to repeat it.',
  'The experience leaves a trace that can be taken away.',
];
function pick<T>(items: readonly T[], random: () => number): T {
  const value = random();
  const normalized = Number.isFinite(value) ? Math.min(0.999999999, Math.max(0, value)) : 0.5;
  return items[Math.floor(normalized * items.length)]!;
}
function bounded(value: unknown, maximum: number, fallback = ''): string {
  return typeof value === 'string' ? value.trim().slice(0, maximum) : fallback;
}
function hash(value: string): string {
  let result = 2166136261;
  for (const character of value) result = Math.imul(result ^ character.charCodeAt(0), 16777619);
  return (result >>> 0).toString(36);
}
export function ideaByteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}
export function ideaSeedCopyText(seed: IdeaSeed): string {
  const method = IDEA_METHODS.find(item => item.id === seed.method)?.label ?? 'Creative seed';
  return [
    seed.title, '', seed.pitch, '', 'METHOD: ' + method, 'FORMAT: ' + seed.format,
    'RULE: ' + seed.limit, 'CONNECTION: ' + seed.bridge, 'FIRST PROTOTYPE: ' + seed.first,
    'FIRST TEST: ' + seed.test, 'UNUSUAL DETAIL: ' + seed.twist,
  ].join('\n');
}
function normaliseMethod(value: unknown): IdeaMethod {
  return IDEA_METHODS.some(item => item.id === value) ? value as IdeaMethod : 'collision';
}
function normaliseSeed(value: unknown, index: number): IdeaSeed {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('A saved idea is not a valid object.');
  const item = value as Record<string, unknown>;
  if (!Number.isSafeInteger(item.n) || Number(item.n) < 0
    || typeof item.title !== 'string' || !item.title.trim() || item.title.length > 240
    || typeof item.pitch !== 'string' || !item.pitch.trim() || item.pitch.length > 2000
    || typeof item.format !== 'string' || item.format.length > 120
    || typeof item.limit !== 'string' || item.limit.length > 240
    || ('detail' in item && (typeof item.detail !== 'string' || item.detail.length > 1200))
    || ('first' in item && (typeof item.first !== 'string' || item.first.length > 500))
    || ('bridge' in item && (typeof item.bridge !== 'string' || item.bridge.length > 800))
    || ('test' in item && (typeof item.test !== 'string' || item.test.length > 500))
    || ('twist' in item && (typeof item.twist !== 'string' || item.twist.length > 600))) {
    throw new TypeError('Saved ideas contain an invalid entry. The original data was preserved.');
  }
  const n = Number(item.n), title = bounded(item.title, 240), pitch = bounded(item.pitch, 2000);
  const format = bounded(item.format, 120), limit = bounded(item.limit, 240), detail = bounded(item.detail, 1200);
  const first = bounded(item.first, 500, 'Build one screen, one action and one surprising result.');
  const bridge = bounded(item.bridge, 800, 'The connection is left open for your own interpretation.');
  const test = bounded(item.test, 500, 'Can someone understand the central rule without an explanation?');
  const twist = bounded(item.twist, 600, detail || 'Let one small detail change the meaning of the result.');
  const method = normaliseMethod(item.method);
  const subject = bounded(item.subject, 180, pitch.split(/\s+through\s+/i)[0]?.slice(0, 180) || title);
  const anchor = bounded(item.anchor, 180);
  const requestedId = typeof item.id === 'string' ? item.id : '';
  const id = /^[a-z0-9][a-z0-9._:-]{0,159}$/i.test(requestedId)
    ? requestedId : 'legacy-' + String(n) + '-' + hash(title + '|' + pitch + '|' + index);
  return { id, n, title, pitch, format, limit, detail, first, bridge, test, twist, method, subject, anchor };
}
export function parseLegacyIdeaSeeds(raw: string | null): IdeaSeed[] {
  if (raw === null) return [];
  if (ideaByteLength(raw) > 65536) throw new RangeError('Saved idea collection exceeds the 64 KB limit.');
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error('Saved idea collection contains invalid JSON.'); }
  if (!Array.isArray(parsed) || parsed.length > 30) throw new Error('Saved idea collection has an invalid shape or too many entries.');
  const seeds = parsed.map((item, index) => normaliseSeed(item, index));
  const seen = new Set<string>();
  return seeds.map((seed, index) => {
    if (!seen.has(seed.id)) { seen.add(seed.id); return seed; }
    const id = seed.id + '-' + index;
    seen.add(id);
    return { ...seed, id };
  });
}
export function validateIdeaCollection(value: unknown): IdeaCollection {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('The Idea Tumbler record is not an object.');
  const record = value as Record<string, unknown>;
  if (record.version !== 2 || record.legacyReviewed !== true || !Array.isArray(record.seeds) || record.seeds.length > 30) {
    throw new Error('The Idea Tumbler record has an unsupported version or shape. Its contents were preserved.');
  }
  const seeds = record.seeds.map((item, index) => normaliseSeed(item, index));
  if (new Set(seeds.map(seed => seed.id)).size !== seeds.length) throw new Error('The Idea Tumbler record contains duplicate seed IDs. Its contents were preserved.');
  const collection: IdeaCollection = { version: 2, legacyReviewed: true, seeds };
  if (ideaByteLength(JSON.stringify(collection)) > 65536) throw new RangeError('The saved Idea Tumbler collection exceeds 64 KB.');
  return collection;
}
export function createIdeaCollection(seeds: readonly IdeaSeed[] = []): IdeaCollection {
  return validateIdeaCollection({ version: 2, legacyReviewed: true, seeds: [...seeds] });
}

const LOCAL_SOUND_WORDS = [
  'amber','anchor','apple','archive','ash','atlas','awake','bell','bloom','blue',
  'bloom','book','brass','bright','brook','button','candle','canyon','catalogue','change',
  'chime','cinder','circle','clay','clock','cloud','compass','copper','coral','cradle',
  'crane','creak','cricket','crystal','current','day','drift','drum','dust','echo',
  'ember','engine','feather','field','flower','frame','glass','glow','gold','grain',
  'green','grove','hall','hollow','home','hush','ink','island','ivory','june',
  'key','kindle','lace','lamp','lantern','leaf','letter','light','little','lumen',
  'map','marble','memory','metal','midnight','mirror','mist','museum','murmur','needle',
  'night','north','note','ocean','olive','orbit','paper','petal','picture','plum',
  'pocket','quiet','ribbon','river','room','rust','salt','shadow','signal','silver',
  'small','snow','soft','sound','space','static','stone','story','summer','thread',
  'time','tide','tin','velvet','violet','warm','water','weather','window','wire',
  'wish','wood','yellow','zinc',
];
export interface IdeaSoundCompanions {
  readonly target: string;
  readonly syllables: number;
  readonly nearRhymes: readonly string[];
  readonly alliterations: readonly string[];
}
export function findIdeaSoundCompanions(subject: string): IdeaSoundCompanions | null {
  const tokens = subject.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) ?? [];
  const target = tokens.at(-1)?.toLowerCase() ?? '';
  if (!target) return null;
  const vowelGroups = target.match(/[aeiouy]+/g);
  const syllables = Math.max(1, vowelGroups?.length ?? 1);
  const ending = target.length >= 4 ? target.slice(-2) : target.slice(-1);
  const nearRhymes = LOCAL_SOUND_WORDS.filter(word => word !== target && word.length > 2 && word.slice(-ending.length) === ending).slice(0, 6);
  const first = target[0];
  const alliterations = LOCAL_SOUND_WORDS.filter(word => word !== target && word[0] === first && word.length > 2).slice(0, 6);
  return { target, syllables, nearRhymes, alliterations };
}

export function createIdeaSeed(options: IdeaSeedOptions, random: () => number = Math.random): IdeaSeed {
  if (!Number.isSafeInteger(options.number) || options.number < 1) throw new RangeError('Idea numbers must be positive safe integers.');
  const anchor = bounded(options.anchor, 180);
  const subject = anchor || pick(SUBJECTS, random);
  const method = options.method ?? 'collision';
  const descriptor = IDEA_METHODS.find(item => item.id === method) ?? IDEA_METHODS[0]!;
  const strangeness = Math.min(1, Math.max(0, Number.isFinite(options.strangeness) ? Number(options.strangeness) : 0.72));
  const direction = options.direction && options.direction in FORMATS ? options.direction : 'any';
  const format = pick(FORMATS[direction] ?? FORMATS.any!, random);
  const limit = pick(LIMITS, random), detail = pick(strangeness > 0.78 ? DETAILS.slice(4) : DETAILS, random);
  const twist = pick(TWISTS, random), object = pick(OBJECTS, random), action = pick(ACTIONS, random);
  const scamper = pick([
    'replace its main action with a reversible choice', 'combine two ordinary steps into one strange ritual',
    'adapt a natural process into a human interface', 'remove the obvious control and reveal a quieter one',
    'reverse the expected reward so the absence becomes useful', 'magnify its smallest detail until it becomes the whole experience',
  ], random);
  const analogy = pick(['a tide table', 'a postal route', 'a mycelium network', 'a theatre cue sheet', 'a flock changing direction', 'a mechanical escapement'], random);
  const contradiction = pick([
    'be precise while refusing to explain itself', 'feel private while inviting a shared interpretation',
    'reward patience but never ask the visitor to wait', 'preserve every detail while changing its overall meaning',
  ], random);
  const perspective = pick(['the object being catalogued', 'the person who arrived too late', 'the room itself', 'a future visitor', 'the machine that maintains the system'], random);
  const artifact = pick(['a maintenance card', 'an undelivered letter', 'a museum label', 'a damaged instruction sheet', 'a receipt from an impossible shop'], random);
  let bridge = '', pitch = '';
  if (method === 'scamper') {
    bridge = 'SCAMPER move: ' + scamper + '.';
    pitch = subject + ' becomes ' + format + ' by ' + scamper + ', ' + limit + '.';
  } else if (method === 'matrix') {
    const pair = pick(['paper + motion', 'weather + memory', 'inventory + music', 'maps + touch', 'waiting + geometry'], random);
    bridge = 'The matrix crosses ' + pair + ' with ' + object + '.';
    pitch = subject + ' combines ' + pair + ' with ' + object + ' to create ' + format + ', ' + limit + '.';
  } else if (method === 'analogy') {
    bridge = 'Borrow the behavior of ' + analogy + ': small local changes affect the whole system.';
    pitch = subject + ' behaves like ' + analogy + ', turning the idea into ' + format + ', ' + limit + '.';
  } else if (method === 'constraint') {
    const rule = pick(['one input only', 'no visible text', 'a single room', 'ten seconds per visit', 'every action must be reversible', 'the screen never scrolls'], random);
    bridge = 'The impossible rule is: ' + rule + '. Treat the limitation as the main creative material.';
    pitch = subject + ' is a ' + format + ' governed by ' + rule + '; ' + limit + '.';
  } else if (method === 'blossom') {
    const variation = pick(['change the scale', 'change the audience', 'change the time of day', 'change the material', 'change the direction of control'], random);
    bridge = 'Grow one seed through five variations. Start with ' + variation + ', then keep only the version with the clearest consequence.';
    pitch = subject + ' grows into ' + format + ' through a family of small variations, each ' + variation + ', ' + limit + '.';
  } else if (method === 'contradiction') {
    bridge = 'Creative tension: ' + contradiction + '. Keep both sides visible rather than resolving the conflict.';
    pitch = subject + ' tries to ' + contradiction + ' as ' + format + ', ' + limit + '.';
  } else if (method === 'perspective') {
    bridge = 'Point of view: tell the story through ' + perspective + '. Their priorities become the interface rules.';
    pitch = subject + ', seen through ' + perspective + ', ' + action + ' as ' + format + ', ' + limit + '.';
  } else if (method === 'artifact') {
    bridge = 'Found artifact: begin with ' + artifact + '. Its marks and omissions reveal how the system was used.';
    pitch = subject + ' is discovered through ' + artifact + ', a fragment of ' + format + ' that ' + action + ', ' + limit + '.';
  } else {
    bridge = 'Wild collision: place ' + subject + ' beside ' + object + ' and let one rule pass between them.';
    pitch = subject + ' borrows the logic of ' + object + ' and ' + action + ' as ' + format + ', ' + limit + '.';
  }
  const titleSubject = subject.replace(/^(a|an|the)\s+/i, '').split(/\s+/).slice(-3)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  const title = (titleSubject || 'Unsorted idea') + ' / ' + descriptor.label;
  const first = pick(FIRST_STEPS, random), test = pick(TEST_QUESTIONS, random);
  const fullPitch = pitch + ' ' + detail;
  const id = 'idea-' + options.number + '-' + hash(title + '|' + fullPitch);
  return { id, n: options.number, title: title.slice(0, 240), pitch: fullPitch.slice(0, 2000), format, limit, detail, first, bridge, test, twist, method, subject, anchor };
}
