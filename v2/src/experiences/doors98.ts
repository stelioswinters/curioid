import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import { ExperienceHost, type ExperienceSession } from '../lib/app-host.ts';
import { createSandboxWorkspaceModule, SANDBOX_MANIFEST } from './sandbox-workspace.ts';
import doors98ProgramsData from '../data/doors98-programs.json' with { type: 'json' };
import type { AppStorageContract, JsonValue, StoredAssetReference } from '../lib/storage/model.ts';
import { OpfsBinaryAssetStore } from '../lib/storage/opfs-assets.ts';
import { getDownloadsBridge } from '../lib/storage/downloads-bridge.ts';
import { createDoors98DownloadsRoom } from './doors98-downloads-room.ts';
import { createDoors98LegacyMigration, type LegacyKeyImportMetadata } from './doors98-legacy-migration.ts';
import { createDoors98KeyRingBackup } from './doors98-keyring-backup.ts';
import { createDoors98V86Room } from './doors98-v86.ts';
import { createDoors98SnakeGame } from './doors98-snake.ts';
import { createDoors98NumberMergeGame } from './doors98-number-merge.ts';
import { createDoors98MemoryMatchGame } from './doors98-memory-match.ts';
import { createDoors98LightsOutGame, createDoors98TicTacToeGame } from './doors98-arcade-classics.ts';
import { createDoors98ArcadeBatch } from './doors98-arcade-batch.ts';
import { createDoors98ArcadeClassicsBatch } from './doors98-arcade-classics-batch.ts';
import { createDoors98ArcadeNextBatch } from './doors98-arcade-next-batch.ts';
import { createDoors98ToolsBatch } from './doors98-tools-batch.ts';
import { createDoors98FileUtilityBatch } from './doors98-file-utility-batch.ts';
import { createDoors98ScienceLabsBatch } from './doors98-science-labs-batch.ts';
import { createDoors98SystemBatch, DOORS98_SYSTEM_BATCH_IDS } from './doors98-system-batch.ts';
import { createDoors98WorkbenchNextBatch, DOORS98_WORKBENCH_NEXT_IDS } from './doors98-workbench-next-batch.ts';
import { createDoors98RoomsBatch, DOORS98_ROOMS_BATCH_IDS } from './doors98-rooms-batch.ts';
import { createDoors98ProductivityBatch, DOORS98_PRODUCTIVITY_IDS } from './doors98-productivity-batch.ts';
import { createDoors98OdditiesBatch, DOORS98_ODDITIES_IDS } from './doors98-oddities-batch.ts';
import { createDoors98MediaBatch, DOORS98_MEDIA_IDS } from './doors98-media-batch.ts';
import { createDoors98FinalBatch, DOORS98_FINAL_BATCH_IDS } from './doors98-final-batch.ts';

export const DOORS98_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'dead-interface',
  title: 'Doors98',
  summary: 'A single retro desktop that hosts focused workspaces without duplicating operating-system shells.',
  version: '2.0.0',
  coreApiVersion: '2.0',
  category: 'web-experiments',
  presentationRole: 'standalone',
  entry: 'doors98',
  routeAliases: ['dead-interface', 'original.html#curioid=dead-interface'],
  capabilities: ['storage'] as const,
  presentations: ['standalone'] as const,
  storage: {
    owner: 'dead-interface',
    namespace: 'dead-interface/desktop',
    schemaVersion: 1,
    migrationIds: ['Doors98_C_Memory-v2-read-only', 'curioid-user-desktops-v1-read-only', 'doors98-arcade-score-import-choice-v1'],
  },
  nestedModeIds: ['sandbox-os'],
});

const DOORS98_ASSET_CONTRACT: AppStorageContract = Object.freeze({
  appId: DOORS98_MANIFEST.storage.owner,
  namespace: DOORS98_MANIFEST.storage.namespace,
  schemaVersion: DOORS98_MANIFEST.storage.schemaVersion,
});
const doors98AssetStore = new OpfsBinaryAssetStore();

const KEY_RING_RECORD_ID = 'key-ring';
const KEY_RING_FORMAT = 'curioid-doors98-key-ring';
const MAX_CDRIVE_BYTES = 512 * 1024 * 1024;
const MAX_CDRIVE_ITEMS = 2000;
const MAX_IMPORT_BATCH = 50;
const MAX_KEY_BYTES = 250 * 1024 * 1024;
const MAX_TEXT_KEY_BYTES = 32 * 1024 * 1024;
const MAX_TEXT_WORKSHOP_BYTES = 1024 * 1024;

const DOORS98_INBOX_MESSAGES: ReadonlyArray<Readonly<{ sender: string; subject: string; body: string }>> = Object.freeze([
  Object.freeze({ sender: 'building.manager', subject: 'Re: the hallway light', body: 'Please stop leaving the east corridor light on. There is no east corridor. The wall has been repainted twice.' }),
  Object.freeze({ sender: 'system', subject: 'Clock correction', body: 'The clock was corrected. It has asked not to be corrected again.' }),
  Object.freeze({ sender: 'unknown', subject: 'You left something open', body: 'You left the window open. I am not referring to the computer.' }),
  Object.freeze({ sender: 'maintenance', subject: 'Weekly maintenance', body: 'The small door beside the printer is not a service entrance. Please leave the hinge untouched.' }),
  Object.freeze({ sender: 'reception', subject: 'Parcel awaiting collection', body: 'A parcel with no sender has been waiting at reception since tomorrow morning.' }),
  Object.freeze({ sender: 'you', subject: 'Draft to yourself', body: 'I found the note you asked me to write. You have not asked me yet.' }),
]);

const TASK_BOARD_RECORD_ID = 'native-task-board';
const TASK_BOARD_FORMAT = 'curioid-doors98-task-board';
const MAX_NATIVE_TASKS = 200;
const MAX_TASK_BOARD_BYTES = 512 * 1024;
type NativeTask = { id: string; text: string; due: string; done: boolean; created: string };
function isValidTaskDate(value: string): boolean {
  if (value === '') return true;
  if (value.length !== 10 || value[4] !== '-' || value[7] !== '-') return false;
  const digits = value.slice(0, 4) + value.slice(5, 7) + value.slice(8, 10);
  if (!Array.from(digits).every(character => character >= '0' && character <= '9')) return false;
  return Number.isFinite(Date.parse(value + 'T00:00:00')) &&
    new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
}
function parseNativeTaskItems(value: unknown): NativeTask[] | null {
  if (!Array.isArray(value) || value.length > MAX_NATIVE_TASKS) return null;
  const ids = new Set<string>();
  const tasks: NativeTask[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const item = raw as Record<string, unknown>;
    if (item.due !== undefined && typeof item.due !== 'string') return null;
    const due = typeof item.due === 'string' ? item.due : '';
    if (typeof item.id !== 'string' || !/^t[a-z0-9]{6,40}$/i.test(item.id) || ids.has(item.id) ||
        typeof item.text !== 'string' || !item.text.trim() || item.text.length > 120 ||
        Array.from(item.text).some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127) ||
        !isValidTaskDate(due) || typeof item.done !== 'boolean' || typeof item.created !== 'string' ||
        item.created.length > 40 || !Number.isFinite(Date.parse(item.created))) return null;
    ids.add(item.id);
    tasks.push({ id: item.id, text: item.text.trim(), due, done: item.done, created: item.created });
  }
  return tasks;
}
function parseNativeTaskBoard(value: unknown): NativeTask[] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.format !== TASK_BOARD_FORMAT || record.version !== 1) return null;
  return parseNativeTaskItems(record.tasks);
}

const STICKY_NOTE_RECORD_ID = 'native-sticky-note';
const STICKY_NOTE_FORMAT = 'curioid-doors98-sticky-note';
const MAX_STICKY_NOTE_TEXT = 4000;

const ADDRESS_BOOK_RECORD_ID = 'native-address-book';
const ADDRESS_BOOK_FORMAT = 'curioid-doors98-address-book';
const MAX_ADDRESS_BOOK_CONTACTS = 500;
type NativeAddressContact = {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
};
function parseNativeAddressBook(value: unknown): NativeAddressContact[] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  if (source.format !== ADDRESS_BOOK_FORMAT || source.version !== 1 ||
      !Array.isArray(source.contacts) || source.contacts.length > MAX_ADDRESS_BOOK_CONTACTS) return null;
  const ids = new Set<string>();
  const contacts: NativeAddressContact[] = [];
  const invalidControl = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  for (const raw of source.contacts) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const item = raw as Record<string, unknown>;
    if (typeof item.id !== 'string' || !/^address-[a-f0-9]{32}$/i.test(item.id) || ids.has(item.id) ||
        typeof item.name !== 'string' || !item.name.trim() || item.name.length > 120 || invalidControl.test(item.name) ||
        typeof item.email !== 'string' || item.email.length > 254 || (item.email !== '' && !emailPattern.test(item.email)) ||
        typeof item.phone !== 'string' || item.phone.length > 60 || invalidControl.test(item.phone) ||
        typeof item.company !== 'string' || item.company.length > 120 || invalidControl.test(item.company) ||
        typeof item.notes !== 'string' || item.notes.length > 1600 || invalidControl.test(item.notes) ||
        typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt)) ||
        typeof item.updatedAt !== 'string' || !Number.isFinite(Date.parse(item.updatedAt))) return null;
    ids.add(item.id);
    contacts.push({
      id: item.id,
      name: item.name.trim(),
      email: item.email,
      phone: item.phone,
      company: item.company,
      notes: item.notes,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  }
  return contacts;
}

interface KeyRingFile {
  readonly id: string;
  readonly name: string;
  readonly roomId: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly asset: StoredAssetReference;
}

interface KeyRingState {
  readonly files: readonly KeyRingFile[];
  readonly returned: readonly KeyRingFile[];
}

const EMPTY_KEY_RING: KeyRingState = Object.freeze({ files: [], returned: [] });
const KEY_FILE_ID = /^key-[a-f0-9]{32}$/i;
const PERSONAL_KEY_ROOM_ID = /^personal-room-[a-z0-9]{1,20}-[a-z0-9]{4}$/i;

function isTextKey(mimeType: string, name: string): boolean {
  const extension = name.split('.').pop()?.toLowerCase() || '';
  return /^text\//i.test(mimeType) ||
    ['txt', 'md', 'csv', 'json', 'html', 'htm', 'css', 'js', 'xml', 'svg', 'log', 'yaml', 'yml', 'ini', 'tsv'].includes(extension);
}

function parseKeyRingState(value: unknown): KeyRingState | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  if (source.format !== KEY_RING_FORMAT || source.version !== 1 ||
      !Array.isArray(source.files) || !Array.isArray(source.returned) ||
      source.files.length + source.returned.length > MAX_CDRIVE_ITEMS) return null;
  const roomIds = new Set(doors98ProgramsData.rooms.map(room => room.id));
  const ids = new Set<string>();
  const files: KeyRingFile[] = [];
  const returned: KeyRingFile[] = [];
  let totalBytes = 0;
  for (const [collection, target] of [[source.files, files], [source.returned, returned]] as const) {
    for (const raw of collection) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
      const item = raw as Record<string, unknown>;
      if (typeof item.id !== 'string' || !KEY_FILE_ID.test(item.id) || ids.has(item.id) ||
          typeof item.name !== 'string' || !item.name.trim() || item.name.length > 160 ||
          /[\u0000-\u001f\u007f]/.test(item.name) ||
          typeof item.roomId !== 'string' ||
          (!roomIds.has(item.roomId) && !PERSONAL_KEY_ROOM_ID.test(item.roomId)) ||
          typeof item.mimeType !== 'string' || item.mimeType.length > 160 ||
          !Number.isSafeInteger(item.sizeBytes) || Number(item.sizeBytes) < 0 ||
          Number(item.sizeBytes) > MAX_KEY_BYTES ||
          (isTextKey(item.mimeType, item.name) && Number(item.sizeBytes) > MAX_TEXT_KEY_BYTES) ||
          typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt)) ||
          typeof item.updatedAt !== 'string' || !Number.isFinite(Date.parse(item.updatedAt)) ||
          !item.asset || typeof item.asset !== 'object' || Array.isArray(item.asset)) return null;
      const asset = item.asset as Record<string, unknown>;
      if (asset.id !== item.id || asset.ownerAppId !== DOORS98_ASSET_CONTRACT.appId ||
          asset.namespace !== DOORS98_ASSET_CONTRACT.namespace || asset.storage !== 'opfs' ||
          asset.mimeType !== item.mimeType || asset.sizeBytes !== item.sizeBytes ||
          typeof asset.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(asset.sha256) ||
          typeof asset.createdAt !== 'string' || !Number.isFinite(Date.parse(asset.createdAt))) return null;
      ids.add(item.id);
      totalBytes += Number(item.sizeBytes);
      if (!Number.isSafeInteger(totalBytes) || totalBytes > MAX_CDRIVE_BYTES) return null;
      target.push({
        id: item.id,
        name: item.name.trim(),
        roomId: item.roomId,
        mimeType: item.mimeType || 'application/octet-stream',
        sizeBytes: Number(item.sizeBytes),
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        asset: {
          id: item.id,
          ownerAppId: DOORS98_ASSET_CONTRACT.appId,
          namespace: DOORS98_ASSET_CONTRACT.namespace,
          mimeType: item.mimeType,
          sizeBytes: Number(item.sizeBytes),
          sha256: asset.sha256,
          storage: 'opfs',
          createdAt: asset.createdAt,
        },
      });
    }
  }
  return { files, returned };
}



const PAINT_RECORD_ID = "native-paint-document";
const PAINT_DOCUMENT_FORMAT = "curioid-doors98-paint-document";
const PAINT_CANVAS_WIDTH = 960;
const PAINT_CANVAS_HEIGHT = 540;
const MAX_PAINT_STROKES = 120;
const MAX_PAINT_POINTS = 12_000;
const MAX_PAINT_POINTS_PER_STROKE = 3_000;

type NativePaintPoint = { x: number; y: number };
type NativePaintStroke = { color: string; size: number; points: NativePaintPoint[] };

function parseNativePaintState(value: unknown): NativePaintStroke[] | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.format !== PAINT_DOCUMENT_FORMAT || record.version !== 1 ||
      !Array.isArray(record.strokes) || record.strokes.length > MAX_PAINT_STROKES) return null;
  const strokes: NativePaintStroke[] = [];
  let totalPoints = 0;
  for (const raw of record.strokes) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const stroke = raw as Record<string, unknown>;
    if (typeof stroke.color !== "string" || !/^#[0-9a-f]{6}$/i.test(stroke.color) ||
        typeof stroke.size !== "number" || !Number.isFinite(stroke.size) ||
        stroke.size < 1 || stroke.size > 48 || !Array.isArray(stroke.points) ||
        stroke.points.length < 1 || stroke.points.length > MAX_PAINT_POINTS_PER_STROKE) return null;
    totalPoints += stroke.points.length;
    if (totalPoints > MAX_PAINT_POINTS) return null;
    const points: NativePaintPoint[] = [];
    for (const rawPoint of stroke.points) {
      if (!rawPoint || typeof rawPoint !== "object" || Array.isArray(rawPoint)) return null;
      const point = rawPoint as Record<string, unknown>;
      if (typeof point.x !== "number" || !Number.isFinite(point.x) ||
          typeof point.y !== "number" || !Number.isFinite(point.y) ||
          point.x < 0 || point.x > PAINT_CANVAS_WIDTH ||
          point.y < 0 || point.y > PAINT_CANVAS_HEIGHT) return null;
      points.push({ x: point.x, y: point.y });
    }
    strokes.push({ color: stroke.color, size: stroke.size, points });
  }
  return strokes;
}

interface PersonalRoom {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
}

const PERSONAL_ROOMS_RECORD_ID = 'personal-rooms';
const PERSONAL_ROOMS_FORMAT = 'curioid-doors98-personal-rooms';
const MAX_PERSONAL_ROOMS = 40;
const PERSONAL_ROOM_ID = /^personal-room-[a-z0-9]{1,20}-[a-z0-9]{4}$/i;

function parsePersonalRoomsState(value: unknown): PersonalRoom[] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.format !== PERSONAL_ROOMS_FORMAT || record.version !== 1 ||
      !Array.isArray(record.rooms) || record.rooms.length > MAX_PERSONAL_ROOMS) return null;
  const ids = new Set<string>();
  const names = new Set<string>();
  const rooms: PersonalRoom[] = [];
  for (const raw of record.rooms) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const room = raw as Record<string, unknown>;
    if (typeof room.id !== 'string' || !PERSONAL_ROOM_ID.test(room.id) || ids.has(room.id) ||
        typeof room.name !== 'string' || !room.name.trim() || room.name.length > 40 ||
        /[\u0000-\u001f\u007f]/.test(room.name) ||
        typeof room.createdAt !== 'string' || !Number.isFinite(Date.parse(room.createdAt))) return null;
    const normalizedName = room.name.trim().toLocaleLowerCase();
    if (names.has(normalizedName)) return null;
    ids.add(room.id);
    names.add(normalizedName);
    rooms.push({ id: room.id, name: room.name.trim(), createdAt: room.createdAt });
  }
  return rooms;
}

interface DesktopState {
  readonly wallpaper: 'teal' | 'paper';
  readonly lastWorkspace: 'sandbox-os' | null;
}

function readDesktopState(value: unknown): DesktopState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { wallpaper: 'teal', lastWorkspace: null };
  const state = value as Record<string, unknown>;
  return {
    wallpaper: state.wallpaper === 'paper' ? 'paper' : 'teal',
    lastWorkspace: state.lastWorkspace === 'sandbox-os' ? 'sandbox-os' : null,
  };
}

export function createDoors98Module(childHost: ExperienceHost, desktopStorage: AppStorage, sandboxStorage: AppStorage): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      const startButton = root.querySelector<HTMLButtonElement>('[data-doors98-action="start"]');
      const startMenu = root.querySelector<HTMLElement>('[data-doors98-start-menu]');
      const windowPanel = root.querySelector<HTMLElement>('[data-doors98-window]');
      const sandboxRoot = root.querySelector<HTMLElement>('[data-sandbox-root]');
      const status = root.querySelector<HTMLElement>('[data-doors98-status]');
      const wallpaperButton = root.querySelector<HTMLButtonElement>('[data-doors98-action="wallpaper"]');
      const closeButton = root.querySelector<HTMLButtonElement>('[data-doors98-action="close"]');
      const minimizeButton = root.querySelector<HTMLButtonElement>('[data-doors98-action="minimize"]');
      const restoreButton = root.querySelector<HTMLButtonElement>('[data-doors98-action="restore"]');
      const openButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-doors98-action="sandbox"]')];
      const programSearch = root.querySelector<HTMLInputElement>('[data-doors98-program-search]');
      const programGroup = root.querySelector<HTMLSelectElement>('[data-doors98-program-group]');
      const programRoom = root.querySelector<HTMLSelectElement>('[data-doors98-program-room]');
      const programCount = root.querySelector<HTMLElement>('[data-doors98-program-count]');
      const programEmpty = root.querySelector<HTMLElement>('[data-doors98-program-empty]');
      const programItems = [...root.querySelectorAll<HTMLElement>('[data-doors98-program]')];
      const homePanels = [...root.querySelectorAll<HTMLElement>('[data-doors98-home-panel]')];
      const roomView = root.querySelector<HTMLElement>('[data-doors98-room-view]');
      const roomViewCode = root.querySelector<HTMLElement>('[data-doors98-room-code]');
      const roomViewTitle = root.querySelector<HTMLElement>('[data-doors98-room-title]');
      const roomViewDescription = root.querySelector<HTMLElement>('[data-doors98-room-description]');
      const roomViewProgramCount = root.querySelector<HTMLElement>('[data-doors98-room-program-count]');
      const personalRoomForm = root.querySelector<HTMLFormElement>('[data-doors98-personal-room-form]');
      const personalRoomName = root.querySelector<HTMLInputElement>('[data-doors98-personal-room-name]');
      const personalRoomStatus = root.querySelector<HTMLElement>('[data-doors98-personal-room-status]');
      const personalRoomList = root.querySelector<HTMLElement>('[data-doors98-personal-room-list]');
      const keyRingPanel = root.querySelector<HTMLElement>('[data-doors98-keyring-panel]');
      const downloadsPanel = root.querySelector<HTMLElement>('[data-doors98-downloads-panel]');
      const nativeProgramPanel = root.querySelector<HTMLElement>('[data-doors98-native-panel]');
      if (!nativeProgramPanel) throw new Error('Doors98 native program panel is missing.');
      const systemBatch = createDoors98SystemBatch(root, desktopStorage, doors98ProgramsData.programs);
      const workbenchNextBatch = createDoors98WorkbenchNextBatch(root);
      const roomsBatch = createDoors98RoomsBatch(root, doors98ProgramsData.programs);
      const productivityBatch = createDoors98ProductivityBatch(root, desktopStorage);
      const odditiesBatch = createDoors98OdditiesBatch(root, doors98ProgramsData.programs, desktopStorage);
      const mediaBatch = createDoors98MediaBatch(root, desktopStorage);
      const finalBatch = createDoors98FinalBatch(root, desktopStorage);
      const nativeProgramTitle = root.querySelector<HTMLElement>('[data-native-program-title]');
      const nativeProgramViews = [...root.querySelectorAll<HTMLElement>('[data-native-program-view]')];
      const nativeCalcDisplay = root.querySelector<HTMLOutputElement>('[data-native-calc-display]');
      const nativeClockDisplay = root.querySelector<HTMLTimeElement>('[data-native-clock-display]');
      const nativeClockDate = root.querySelector<HTMLElement>('[data-native-clock-date]');
      const nativeWorldClockRows = [...root.querySelectorAll<HTMLTimeElement>('[data-native-world-zone]')];
      const nativeCalendarHeading = root.querySelector<HTMLElement>('[data-native-calendar-heading]');
      const nativeCalendarGrid = root.querySelector<HTMLElement>('[data-native-calendar-grid]');
      const nativeCalendarSelected = root.querySelector<HTMLElement>('[data-native-calendar-selected]');
      const nativeConverterKind = root.querySelector<HTMLSelectElement>('[data-native-converter-kind]');
      const nativeConverterValue = root.querySelector<HTMLInputElement>('[data-native-converter-value]');
      const nativeConverterFrom = root.querySelector<HTMLSelectElement>('[data-native-converter-from]');
      const nativeConverterTo = root.querySelector<HTMLSelectElement>('[data-native-converter-to]');
      const nativeConverterResult = root.querySelector<HTMLOutputElement>('[data-native-converter-result]');
      const nativeTextInput = root.querySelector<HTMLTextAreaElement>('[data-native-text-input]');
      const nativeTextStats = root.querySelector<HTMLElement>('[data-native-text-stats]');
      const nativeJsonInput = root.querySelector<HTMLTextAreaElement>('[data-native-json-input]');
      const nativeJsonStatus = root.querySelector<HTMLElement>('[data-native-json-status]');
      const nativeTimerInput = root.querySelector<HTMLInputElement>('[data-native-timer-input]');
      const nativeTimerDisplay = root.querySelector<HTMLOutputElement>('[data-native-timer-display]');
      const nativeTimerStatus = root.querySelector<HTMLElement>('[data-native-timer-status]');
      const nativeNotesText = root.querySelector<HTMLTextAreaElement>('[data-native-notes-text]');
      const nativeDocumentSource = root.querySelector<HTMLSelectElement>('[data-native-document-source]');
      const nativeDocumentName = root.querySelector<HTMLInputElement>('[data-native-document-name]');
      const nativeDocumentText = root.querySelector<HTMLTextAreaElement>('[data-native-document-text]');
      const nativeDocumentStatus = root.querySelector<HTMLElement>('[data-native-document-status]');
      const nativeMailList = root.querySelector<HTMLElement>('[data-native-mail-list]');
      const nativeMailCount = root.querySelector<HTMLElement>('[data-native-mail-count]');
      const nativeMailStatus = root.querySelector<HTMLElement>('[data-native-mail-status]');
      const nativeMailSender = root.querySelector<HTMLElement>('[data-native-mail-sender]');
      const nativeMailSubject = root.querySelector<HTMLElement>('[data-native-mail-subject]');
      const nativeMailBody = root.querySelector<HTMLElement>('[data-native-mail-body]');
      const nativeTaskForm = root.querySelector<HTMLFormElement>('[data-native-task-form]');
      const nativeTaskText = root.querySelector<HTMLInputElement>('[data-native-task-text]');
      const nativeTaskDue = root.querySelector<HTMLInputElement>('[data-native-task-due]');
      const nativeTaskSearch = root.querySelector<HTMLInputElement>('[data-native-task-search]');
      const nativeTaskFilter = root.querySelector<HTMLSelectElement>('[data-native-task-filter]');
      const nativeTaskCount = root.querySelector<HTMLElement>('[data-native-task-count]');
      const nativeTaskList = root.querySelector<HTMLElement>('[data-native-task-list]');
      const nativeTaskStatus = root.querySelector<HTMLElement>('[data-native-task-status]');
      const nativeTaskImport = root.querySelector<HTMLButtonElement>('[data-native-task-action="import-legacy"]');
      const nativeTaskImportFile = root.querySelector<HTMLInputElement>('[data-native-task-import-file]');
      const nativeTaskReset = root.querySelector<HTMLButtonElement>('[data-native-task-action="reset"]');
      const nativeTaskRecoveryExport = root.querySelector<HTMLButtonElement>('[data-native-task-action="export-recovery"]');
      const nativeSnakeView = root.querySelector<HTMLElement>('[data-native-program-view="snake"]');
      const nativeMergeView = root.querySelector<HTMLElement>('[data-native-program-view="tile-2048"]');
      const nativeMemoryView = root.querySelector<HTMLElement>('[data-native-program-view="memory-match"]');
      const nativeLightsView = root.querySelector<HTMLElement>('[data-native-program-view="lights-out"]');
      const nativeTicTacToeView = root.querySelector<HTMLElement>('[data-native-program-view="tic-tac-toe"]');
      const nativeStickyTitle = root.querySelector<HTMLInputElement>('[data-native-sticky-title]');
      const nativeStickyColor = root.querySelector<HTMLSelectElement>('[data-native-sticky-color]');
      const nativeStickyText = root.querySelector<HTMLTextAreaElement>('[data-native-sticky-text]');
      const nativeStickyStatus = root.querySelector<HTMLElement>('[data-native-sticky-status]');
      const nativePaintCanvas = root.querySelector<HTMLCanvasElement>('[data-native-paint-canvas]');
      const nativePaintColor = root.querySelector<HTMLInputElement>('[data-native-paint-color]');
      const nativePaintSize = root.querySelector<HTMLInputElement>('[data-native-paint-size]');
      const nativePaintStatus = root.querySelector<HTMLElement>('[data-native-paint-status]');
      const nativePaintUndo = root.querySelector<HTMLButtonElement>('[data-native-paint-action="undo"]');
      const nativePaintRedo = root.querySelector<HTMLButtonElement>('[data-native-paint-action="redo"]');
      const nativePaintClear = root.querySelector<HTMLButtonElement>('[data-native-paint-action="clear"]');
      const nativePaintSave = root.querySelector<HTMLButtonElement>('[data-native-paint-action="save"]');
      const nativePaintExport = root.querySelector<HTMLButtonElement>('[data-native-paint-action="export"]');
      const monitorUptime = root.querySelector<HTMLElement>('[data-monitor-uptime]');
      const monitorViewport = root.querySelector<HTMLElement>('[data-monitor-viewport]');
      const monitorNetwork = root.querySelector<HTMLElement>('[data-monitor-network]');
      const monitorHeap = root.querySelector<HTMLElement>('[data-monitor-heap]');
      const monitorScale = root.querySelector<HTMLElement>('[data-monitor-scale]');
      const monitorActive = root.querySelector<HTMLElement>('[data-monitor-active]');
      const nativeNotesStatus = root.querySelector<HTMLElement>('[data-native-notes-status]');
      const nativeAddressForm = root.querySelector<HTMLFormElement>('[data-native-address-form]');
      const nativeAddressName = root.querySelector<HTMLInputElement>('[data-native-address-name]');
      const nativeAddressEmail = root.querySelector<HTMLInputElement>('[data-native-address-email]');
      const nativeAddressPhone = root.querySelector<HTMLInputElement>('[data-native-address-phone]');
      const nativeAddressCompany = root.querySelector<HTMLInputElement>('[data-native-address-company]');
      const nativeAddressNotes = root.querySelector<HTMLTextAreaElement>('[data-native-address-notes]');
      const nativeAddressSearch = root.querySelector<HTMLInputElement>('[data-native-address-search]');
      const nativeAddressList = root.querySelector<HTMLElement>('[data-native-address-list]');
      const nativeAddressCount = root.querySelector<HTMLElement>('[data-native-address-count]');
      const nativeAddressSave = root.querySelector<HTMLButtonElement>('[data-native-address-save]');
      const nativeAddressNew = root.querySelector<HTMLButtonElement>('[data-native-address-new]');
      const nativeAddressDelete = root.querySelector<HTMLButtonElement>('[data-native-address-delete]');
      const nativeAddressStatus = root.querySelector<HTMLElement>('[data-native-address-status]');
      const nativeUfdSearch = root.querySelector<HTMLInputElement>('[data-native-ufd-search]');
      const nativeUfdFilter = root.querySelector<HTMLSelectElement>('[data-native-ufd-filter]');
      const nativeUfdCount = root.querySelector<HTMLElement>('[data-native-ufd-count]');
      const nativeUfdList = root.querySelector<HTMLElement>('[data-native-ufd-list]');
      const nativeUfdDetails = root.querySelector<HTMLElement>('[data-native-ufd-details]');
      const nativeUfdPreview = root.querySelector<HTMLElement>('[data-native-ufd-preview]');
      const nativeUfdStatus = root.querySelector<HTMLElement>('[data-native-ufd-status]');
      const keyImport = root.querySelector<HTMLInputElement>('[data-doors98-key-import]');
      const keyAssetCollectButton = root.querySelector<HTMLButtonElement>('[data-key-assets-collect]');
      const keyAssetCollectStatus = root.querySelector<HTMLElement>('[data-key-assets-collect-status]');
      const keyRoom = root.querySelector<HTMLSelectElement>('[data-doors98-key-room]');
      const keyUsage = root.querySelector<HTMLElement>('[data-doors98-drive-usage]');
      const keyMeter = root.querySelector<HTMLElement>('[data-doors98-drive-meter]');
      const keyCount = root.querySelector<HTMLElement>('[data-doors98-drive-count]');
      const keyActiveList = root.querySelector<HTMLElement>('[data-doors98-key-active-list]');
      const keyReturnedList = root.querySelector<HTMLElement>('[data-doors98-key-return-list]');
      const keyEmpty = root.querySelector<HTMLElement>('[data-doors98-key-empty]');
      const keyStatus = root.querySelector<HTMLElement>('[data-doors98-key-status]');
      if (!startButton || !startMenu || !windowPanel || !sandboxRoot || !status || !wallpaperButton || !closeButton || !minimizeButton || !restoreButton || openButtons.length === 0 || !programSearch || !programGroup || !programRoom || !programCount || !programEmpty || programItems.length !== doors98ProgramsData.programs.length || !roomView || !roomViewCode || !roomViewTitle || !roomViewDescription || !roomViewProgramCount || !personalRoomForm || !personalRoomName || !personalRoomStatus || !personalRoomList || !keyRingPanel || !downloadsPanel || !nativeProgramPanel || !nativeProgramTitle || nativeProgramViews.length !== 77 + DOORS98_SYSTEM_BATCH_IDS.length + DOORS98_WORKBENCH_NEXT_IDS.length + DOORS98_ROOMS_BATCH_IDS.length + DOORS98_PRODUCTIVITY_IDS.length + DOORS98_ODDITIES_IDS.length + DOORS98_MEDIA_IDS.length + DOORS98_FINAL_BATCH_IDS.length || !nativeSnakeView || !nativeMergeView || !nativeMemoryView || !nativeLightsView || !nativeTicTacToeView || !nativeTaskForm || !nativeTaskText || !nativeTaskDue || !nativeTaskSearch || !nativeTaskFilter || !nativeTaskCount || !nativeTaskList || !nativeTaskStatus || !nativeTaskImport || !nativeTaskImportFile || !nativeTaskReset || !nativeTaskRecoveryExport || !nativeMailList || !nativeMailCount || !nativeMailStatus || !nativeMailSender || !nativeMailSubject || !nativeMailBody || !nativeDocumentSource || !nativeDocumentName || !nativeDocumentText || !nativeDocumentStatus || !nativeStickyTitle || !nativeStickyColor || !nativeStickyText || !nativeStickyStatus || !nativePaintCanvas || !nativePaintColor || !nativePaintSize || !nativePaintStatus || !nativePaintUndo || !nativePaintRedo || !nativePaintClear || !nativePaintSave || !nativePaintExport || !nativeCalcDisplay || !nativeClockDisplay || !nativeClockDate || nativeWorldClockRows.length !== 5 || !nativeCalendarHeading || !nativeCalendarGrid || !nativeCalendarSelected || !nativeConverterKind || !nativeConverterValue || !nativeConverterFrom || !nativeConverterTo || !nativeConverterResult || !nativeTextInput || !nativeTextStats || !nativeJsonInput || !nativeJsonStatus || !nativeTimerInput || !nativeTimerDisplay || !nativeTimerStatus || !nativeNotesText || !nativeNotesStatus || !nativeAddressForm || !nativeAddressName || !nativeAddressEmail || !nativeAddressPhone || !nativeAddressCompany || !nativeAddressNotes || !nativeAddressSearch || !nativeAddressList || !nativeAddressCount || !nativeAddressSave || !nativeAddressNew || !nativeAddressDelete || !nativeAddressStatus || !nativeUfdSearch || !nativeUfdFilter || !nativeUfdCount || !nativeUfdList || !nativeUfdDetails || !nativeUfdPreview || !nativeUfdStatus || !monitorUptime || !monitorViewport || !monitorNetwork || !monitorHeap || !monitorScale || !monitorActive || !keyImport || !keyAssetCollectButton || !keyAssetCollectStatus || !keyRoom || !keyUsage || !keyMeter || !keyCount || !keyActiveList || !keyReturnedList || !keyEmpty || !keyStatus) {
        throw new Error('Doors98 desktop is missing a required control.');
      }
      const snakeGame = createDoors98SnakeGame(nativeSnakeView, desktopStorage);
      const numberMergeGame = createDoors98NumberMergeGame(nativeMergeView, desktopStorage);
      const memoryMatchGame = createDoors98MemoryMatchGame(nativeMemoryView, desktopStorage);
      const lightsOutGame = createDoors98LightsOutGame(nativeLightsView);
      const ticTacToeGame = createDoors98TicTacToeGame(nativeTicTacToeView);
      const arcadeBatch = createDoors98ArcadeBatch(root, desktopStorage);
      const arcadeClassicsBatch = createDoors98ArcadeClassicsBatch(root, desktopStorage);
      const arcadeNextBatch = createDoors98ArcadeNextBatch(root, desktopStorage);
      const toolsBatch = createDoors98ToolsBatch(root);
      const fileUtilityBatch = createDoors98FileUtilityBatch(root, desktopStorage);
      const scienceLabsBatch = createDoors98ScienceLabsBatch(root, {
        listKeyRingFiles: () => [...keyRingState.files, ...keyRingState.returned].map(file => ({
          id: file.id, name: file.name, sizeBytes: file.sizeBytes,
        })),
        readKeyRingFile: async id => {
          const file = [...keyRingState.files, ...keyRingState.returned].find(item => item.id === id);
          if (!file) throw new Error('The selected Science Lab Key Ring file no longer exists.');
          return doors98AssetStore.get(DOORS98_ASSET_CONTRACT, file.asset);
        },
        saveArtifact: file => importKeyFiles([file]),
      });
      const nativePaintContext = nativePaintCanvas.getContext('2d', { alpha: false });
      if (!nativePaintContext) throw new Error('Doors98 Paint canvas is unavailable.');

      let childSession: ExperienceSession | undefined;
      let windowOpen = false;
      let disposed = false;
      let wallpaper: DesktopState['wallpaper'] = 'teal';
      let saveQueue = Promise.resolve();
      let personalRooms: PersonalRoom[] = [];
      let personalRoomsRecord: Awaited<ReturnType<AppStorage['getRecord']>> = null;
      let personalRoomsReadOnly = false;
      let currentRoomId = '';
      let keyRingRecord: Awaited<ReturnType<AppStorage['getRecord']>> = null;
      let keyRingState: KeyRingState = EMPTY_KEY_RING;
      let keyRingReadOnly = false;
      let activeKeyFolder: 'active' | 'returned' = 'active';
      let keyImportBusy = false;
      const filterProgramCatalogue = () => {
        const query = programSearch.value.trim().toLocaleLowerCase();
        const selectedGroup = programGroup.value;
        const selectedRoom = programRoom.value;
        let visible = 0;
        for (const item of programItems) {
          const matches = (!query || (item.dataset.programSearch || '').includes(query)) &&
            (selectedGroup === 'all' || item.dataset.programGroup === selectedGroup) &&
            (selectedRoom === 'all' || item.dataset.programRoom === selectedRoom);
          item.hidden = !matches;
          if (matches) visible += 1;
        }
        programCount.textContent = `${visible} / ${programItems.length} PROGRAMS`;
        programEmpty.hidden = visible !== 0;
      };
      const onProgramSearch = () => filterProgramCatalogue();
      const onProgramFilter = () => filterProgramCatalogue();
      programSearch.addEventListener('input', onProgramSearch);
      programGroup.addEventListener('change', onProgramFilter);
      programRoom.addEventListener('change', onProgramFilter);
      filterProgramCatalogue();

      const setKeyStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        keyStatus.textContent = message;
        keyStatus.dataset.tone = tone;
      };
      const formatKeyBytes = (bytes: number) => {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
        if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
        return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
      };
      const renderKeyRing = () => {
        const usedBytes = [...keyRingState.files, ...keyRingState.returned].reduce((sum, item) => sum + item.sizeBytes, 0);
        const itemCount = keyRingState.files.length + keyRingState.returned.length;
        keyUsage.textContent = `${formatKeyBytes(usedBytes)} / 512 MiB`;
        keyMeter.style.width = `${Math.min(100, usedBytes / MAX_CDRIVE_BYTES * 100)}%`;
        keyCount.textContent = `${itemCount.toLocaleString()} / 2,000 KEYS`;
        const selectedRoom = keyRoom.value || 'records';
        keyRoom.replaceChildren();
        for (const room of doors98ProgramsData.rooms) {
          const option = document.createElement('option');
          option.value = room.id;
          option.textContent = room.title;
          keyRoom.append(option);
        }
        for (const room of personalRooms) {
          const option = document.createElement('option');
          option.value = room.id;
          option.textContent = room.name;
          keyRoom.append(option);
        }
        keyRoom.value = [...keyRoom.options].some(option => option.value === selectedRoom) ? selectedRoom : 'records';
        const fill = (host: HTMLElement, records: readonly KeyRingFile[], returned: boolean) => {
          host.replaceChildren();
          for (const file of records) {
            const row = document.createElement('li');
            row.className = 'd98-key-row';
            row.dataset.keyId = file.id;
            const copy = document.createElement('div');
            copy.className = 'd98-key-row-copy';
            const name = document.createElement('strong');
            name.textContent = file.name;
            const roomName = doors98ProgramsData.rooms.find(room => room.id === file.roomId)?.title ||
              personalRooms.find(room => room.id === file.roomId)?.name || 'Personal Room';
            const detail = document.createElement('small');
            detail.textContent = `${formatKeyBytes(file.sizeBytes)} / ${file.mimeType} / ${roomName}`;
            copy.append(name, detail);
            const actions = document.createElement('div');
            actions.className = 'd98-key-row-actions';
            const download = document.createElement('button');
            download.type = 'button';
            download.dataset.doors98KeyAction = 'download';
            download.dataset.keyId = file.id;
            download.textContent = 'DOWNLOAD';
            actions.append(download);
            const send = document.createElement('button');
            send.type = 'button';
            send.dataset.doors98KeyAction = 'send-downloads';
            send.dataset.keyId = file.id;
            send.textContent = 'SEND TO DOWNLOADS';
            actions.append(send);
            const move = document.createElement('button');
            move.type = 'button';
            move.dataset.doors98KeyAction = returned ? 'restore' : 'return';
            move.dataset.keyId = file.id;
            move.textContent = returned ? 'RESTORE' : 'SEND TO KEY RETURN';
            actions.append(move);
            row.append(copy, actions);
            host.append(row);
          }
        };
        fill(keyActiveList, keyRingState.files, false);
        fill(keyReturnedList, keyRingState.returned, true);
        keyActiveList.hidden = activeKeyFolder !== 'active';
        keyReturnedList.hidden = activeKeyFolder !== 'returned';
        keyEmpty.hidden = (activeKeyFolder === 'active' ? keyRingState.files : keyRingState.returned).length !== 0;
        for (const tab of root.querySelectorAll<HTMLButtonElement>('[data-doors98-key-tab]')) {
          tab.setAttribute('aria-pressed', String(tab.dataset.doors98KeyTab === activeKeyFolder));
        }
        keyImport.disabled = keyImportBusy || keyRingReadOnly || !doors98AssetStore.supported || itemCount >= MAX_CDRIVE_ITEMS;
        keyRoom.disabled = keyRingReadOnly;
        if (!doors98AssetStore.supported) {
          setKeyStatus('This browser does not support OPFS. Existing C: metadata is preserved read-only; no file bytes are imported.', 'bad');
        } else if (keyRingReadOnly) {
          setKeyStatus('C: SYSTEM MEMORY IS READ ONLY. Malformed or conflicting data was preserved.', 'bad');
        }
      };
      const loadKeyRing = async () => {
        try {
          keyRingRecord = await desktopStorage.getRecord(KEY_RING_RECORD_ID);
        } catch (error) {
          keyRingReadOnly = true;
          renderKeyRing();
          setKeyStatus('C: SYSTEM MEMORY COULD NOT BE READ: ' + String(error).slice(0, 150), 'bad');
          return;
        }
        if (!keyRingRecord) {
          keyRingState = EMPTY_KEY_RING;
          renderKeyRing();
          if (doors98AssetStore.supported) setKeyStatus('KEY RING READY / NO FILES HAVE BEEN IMPORTED.');
          return;
        }
        const parsed = parseKeyRingState(keyRingRecord.payload);
        if (!parsed) {
          keyRingReadOnly = true;
          keyRingState = EMPTY_KEY_RING;
          renderKeyRing();
          setKeyStatus('Stored C: metadata is malformed. Its original value is preserved read-only.', 'bad');
          return;
        }
        keyRingState = parsed;
        renderKeyRing();
        setKeyStatus(`KEY RING READY / ${keyRingState.files.length} ACTIVE / ${keyRingState.returned.length} IN KEY RETURN.`, 'good');
      };
      const persistKeyRing = async (nextState: KeyRingState, lockAlreadyHeld = false): Promise<boolean> => {
        if (keyRingReadOnly || !doors98AssetStore.supported) return false;
        const allItems = [...nextState.files, ...nextState.returned];
        const usedBytes = allItems.reduce((sum, item) => sum + item.sizeBytes, 0);
        if (allItems.length > MAX_CDRIVE_ITEMS || usedBytes > MAX_CDRIVE_BYTES) {
          setKeyStatus('C: QUOTA EXCEEDED / NO KEY METADATA WAS CHANGED.', 'bad');
          return false;
        }
        const payload = JSON.parse(JSON.stringify({
          format: KEY_RING_FORMAT,
          version: 1,
          files: nextState.files,
          returned: nextState.returned,
        })) as JsonValue;
        const commit = async (): Promise<boolean> => {
          try {
            const saved = await desktopStorage.compareAndPut(
              KEY_RING_RECORD_ID,
              keyRingRecord?.updatedAt ?? null,
              payload,
            );
            if (!saved) {
              keyRingReadOnly = true;
              renderKeyRing();
              setKeyStatus('C: changed in another tab. The newer record was preserved; reload before editing.', 'bad');
              return false;
            }
            keyRingRecord = saved;
            keyRingState = nextState;
            renderKeyRing();
            return true;
          } catch (error) {
            keyRingReadOnly = true;
            renderKeyRing();
            setKeyStatus('C: SAVE STOPPED / ' + String(error).slice(0, 150), 'bad');
            return false;
          }
        };
        try {
          return lockAlreadyHeld
            ? await commit()
            : await doors98AssetStore.withExclusive(DOORS98_ASSET_CONTRACT, async () => commit());
        } catch (error) {
          keyRingReadOnly = true;
          renderKeyRing();
          setKeyStatus('C: LOCKED SAVE STOPPED / ' + String(error).slice(0, 150), 'bad');
          return false;
        }
      };
      const keyRingBackup = createDoors98KeyRingBackup(root, {
        contract: DOORS98_ASSET_CONTRACT,
        recordId: KEY_RING_RECORD_ID,
        assetStore: doors98AssetStore,
        snapshot: () => ({ record: keyRingRecord, state: keyRingState, readOnly: keyRingReadOnly }),
        validateState: parseKeyRingState,
        commit: (state, lockAlreadyHeld) => persistKeyRing(state, lockAlreadyHeld),
      });
      const collectAssetReferences = (value: unknown, hashes: Set<string>, visited = new WeakSet<object>()): void => {
        if (!value || typeof value !== 'object') return;
        if (visited.has(value)) return;
        visited.add(value);
        if (Array.isArray(value)) {
          for (const item of value) collectAssetReferences(item, hashes, visited);
          return;
        }
        const item = value as Record<string, unknown>;
        if (item.storage === 'opfs' &&
            (item.ownerAppId === DOORS98_ASSET_CONTRACT.appId || item.namespace === DOORS98_ASSET_CONTRACT.namespace)) {
          if (item.ownerAppId !== DOORS98_ASSET_CONTRACT.appId ||
              item.namespace !== DOORS98_ASSET_CONTRACT.namespace ||
              typeof item.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(item.sha256)) {
            throw new Error('A Doors98-owned OPFS reference is malformed. Asset cleanup was stopped without deleting anything.');
          }
          hashes.add(item.sha256);
          return;
        }
        for (const child of Object.values(item)) collectAssetReferences(child, hashes, visited);
      };
      const collectUnusedAssets = async () => {
        if (keyImportBusy || keyRingReadOnly) {
          keyAssetCollectStatus.textContent = 'CLEANUP DISABLED / KEY RING IS BUSY OR READ ONLY.';
          keyAssetCollectStatus.dataset.tone = 'bad';
          return;
        }
        keyAssetCollectButton.disabled = true;
        keyAssetCollectStatus.textContent = 'CHECKING ALL DOORS98 STORAGE REFERENCES…';
        keyAssetCollectStatus.dataset.tone = 'normal';
        try {
          const result = await doors98AssetStore.withExclusive(DOORS98_ASSET_CONTRACT, async lease => {
            const records = await desktopStorage.list();
            const hashes = new Set<string>();
            for (const record of records) collectAssetReferences(record.payload, hashes);
            return lease.collectUnreferenced(DOORS98_ASSET_CONTRACT, [...hashes], preview => {
              if (preview.unreferencedFiles === 0) return true;
              return window.confirm(
                'Reclaim ' + preview.unreferencedFiles + ' verified, unreferenced file(s) (' +
                formatKeyBytes(preview.bytesReclaimable) + ')?\n\n' +
                'The active Key Ring, returned Keys and every Doors98 storage record were checked. ' +
                preview.invalidFilesPreserved + ' file(s) with invalid content will be preserved. ' +
                'This action cannot be undone.',
              );
            });
          });
          if (result.cancelled) {
            keyAssetCollectStatus.textContent = 'CLEANUP CANCELLED / NO FILES REMOVED.';
            keyAssetCollectStatus.dataset.tone = 'normal';
          } else {
            keyAssetCollectStatus.textContent = 'CLEANUP COMPLETE / ' + result.filesRemoved +
              ' FILE(S) / ' + formatKeyBytes(result.bytesReclaimed) + ' RECLAIMED / ' +
              result.invalidFilesPreserved + ' INVALID FILE(S) PRESERVED.';
            keyAssetCollectStatus.dataset.tone = 'good';
          }
        } catch (error) {
          keyAssetCollectStatus.textContent = 'CLEANUP STOPPED / ' + String(error).slice(0, 190);
          keyAssetCollectStatus.dataset.tone = 'bad';
        } finally {
          keyAssetCollectButton.disabled = false;
        }
      };

      const importKeyFiles = async (
        supplied?: readonly File[],
        legacyMetadata: readonly LegacyKeyImportMetadata[] = [],
      ): Promise<boolean> => {
        const selected = supplied ? Array.from(supplied) : Array.from(keyImport.files || []);
        if (!supplied) keyImport.value = '';
        if (!selected.length) return false;
        if (keyRingReadOnly || !doors98AssetStore.supported) {
          setKeyStatus('FILE IMPORT IS UNAVAILABLE / ORIGINAL C: DATA WAS NOT CHANGED.', 'bad');
          return false;
        }
        if (selected.length > MAX_IMPORT_BATCH) {
          setKeyStatus('CHOOSE NO MORE THAN 50 FILES AT A TIME / NOTHING WAS IMPORTED.', 'bad');
          return false;
        }
        if (legacyMetadata.length && legacyMetadata.length !== selected.length) {
          setKeyStatus('LEGACY IMPORT METADATA DID NOT MATCH THE SELECTED SOURCE RECORDS. NO FILES WERE IMPORTED.', 'bad');
          return false;
        }
        const allItems = [...keyRingState.files, ...keyRingState.returned];
        const existingIds = new Set(allItems.map(item => item.id));
        const incomingIds = new Set<string>();
        const stagedFiles = selected.map((file, index) => ({ file, metadata: legacyMetadata[index] }))
          .filter(item => !item.metadata || !existingIds.has(item.metadata.id));
        if (!stagedFiles.length) {
          setKeyStatus('ALL SELECTED LEGACY KEYS ARE ALREADY PRESENT / NO DUPLICATES CREATED.', 'good');
          return true;
        }
        for (const { metadata } of stagedFiles) {
          if (!metadata) continue;
          if (!KEY_FILE_ID.test(metadata.id) || incomingIds.has(metadata.id) ||
              !(doors98ProgramsData.rooms.some(room => room.id === metadata.roomId) ||
                PERSONAL_KEY_ROOM_ID.test(metadata.roomId))) {
            setKeyStatus('A LEGACY KEY ID OR ROOM ASSIGNMENT FAILED VALIDATION. NOTHING WAS IMPORTED.', 'bad');
            return false;
          }
          incomingIds.add(metadata.id);
        }
        const existingBytes = allItems.reduce((sum, item) => sum + item.sizeBytes, 0);
        let batchBytes = 0;
        for (const { file } of stagedFiles) {
          const textFile = isTextKey(file.type, file.name);
          if (!file.name.trim() || !Number.isSafeInteger(file.size) || file.size < 0 ||
              file.size > MAX_KEY_BYTES || (textFile && file.size > MAX_TEXT_KEY_BYTES)) {
            setKeyStatus('“' + file.name.slice(0, 70) + '” is invalid or exceeds its per-file safety limit. Nothing was imported.', 'bad');
            return false;
          }
          batchBytes += file.size;
          if (!Number.isSafeInteger(batchBytes) || existingBytes + batchBytes > MAX_CDRIVE_BYTES ||
              allItems.length + stagedFiles.length > MAX_CDRIVE_ITEMS) {
            setKeyStatus('C: QUOTA EXCEEDED / THE ENTIRE SELECTED BATCH WAS REJECTED.', 'bad');
            return false;
          }
        }
        keyImportBusy = true;
        renderKeyRing();
        const stagedActive: KeyRingFile[] = [];
        const stagedReturned: KeyRingFile[] = [];
        try {
          const committed = await doors98AssetStore.withExclusive(DOORS98_ASSET_CONTRACT, async lease => {
            for (const { file, metadata } of stagedFiles) {
              const cleanName = file.name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/[\\/:*?"<>|]/g, '-').replace(/[. ]+$/g, '').trim().slice(0, 100) || 'UNTITLED.KEY';
              const id = metadata?.id || 'key-' + globalThis.crypto.randomUUID().replace(/-/g, '');
              const mimeType = file.type || 'application/octet-stream';
              const asset = await lease.put(DOORS98_ASSET_CONTRACT, id, new Blob([file], { type: mimeType }));
              const now = new Date().toISOString();
              const entry: KeyRingFile = {
                id, name: cleanName, roomId: metadata?.roomId || keyRoom.value,
                mimeType, sizeBytes: file.size, createdAt: now, updatedAt: now, asset,
              };
              if (metadata?.returned) stagedReturned.push(entry);
              else stagedActive.push(entry);
            }
            const nextState: KeyRingState = {
              files: [...keyRingState.files, ...stagedActive],
              returned: [...keyRingState.returned, ...stagedReturned],
            };
            return persistKeyRing(nextState, true);
          });
          if (!committed) {
            setKeyStatus('The selected batch bytes were verified in OPFS, but its single directory commit could not be confirmed. Existing keys were preserved; unreferenced assets can be reclaimed safely later.', 'bad');
            return false;
          }
          setKeyStatus(stagedFiles.length + ' FILE' + (stagedFiles.length === 1 ? '' : 'S') +
            ' IMPORTED / SHA-256 VERIFIED / ' + stagedReturned.length + ' PRESERVED IN KEY RETURN.', 'good');
          return true;
        } catch (error) {
          setKeyStatus('IMPORT FAILED / ' + String(error).slice(0, 160) + '. NO KEY DIRECTORY CHANGES WERE COMMITTED.', 'bad');
          return false;
        } finally {
          keyImportBusy = false;
          renderKeyRing();
        }
      };
      const v86Room = createDoors98V86Room(root, {
        saveArtifact: file => importKeyFiles([file]),
        listKeyRingFiles: () => [...keyRingState.files, ...keyRingState.returned].map(file => ({
          id: file.id, name: file.name, sizeBytes: file.sizeBytes,
        })),
        readKeyRingFile: async id => {
          const file = [...keyRingState.files, ...keyRingState.returned].find(item => item.id === id);
          if (!file) throw new Error('The selected Virtual PC Key Ring file no longer exists.');
          return doors98AssetStore.get(DOORS98_ASSET_CONTRACT, file.asset);
        },
      });
      const downloadKey = async (id: string) => {
        const file = [...keyRingState.files, ...keyRingState.returned].find(item => item.id === id);
        if (!file) return;
        try {
          const blob = await doors98AssetStore.get(DOORS98_ASSET_CONTRACT, file.asset);
          const downloadsStatus = await downloadsBridge.status().catch(() => null);
          if (downloadsStatus?.connected) {
            try {
              const saved = await downloadsBridge.writeFile(blob, file.name, { userGesture: true });
              setKeyStatus(`VERIFIED COPY SAVED TO CONNECTED DOWNLOADS / ${saved.name}`, 'good');
              return;
            } catch (error) {
              setKeyStatus('CONNECTED DOWNLOADS DID NOT ACCEPT THE FILE. Preparing a browser download instead: ' + String(error).slice(0, 100), 'bad');
            }
          }
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = file.name;
          anchor.rel = 'noopener';
          anchor.hidden = true;
          document.body.append(anchor);
          anchor.click();
          anchor.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1500);
          setKeyStatus(`SHA-256 VERIFIED COPY SENT TO THE BROWSER DOWNLOADS DESTINATION / ${file.name}`, 'good');
        } catch (error) {
          setKeyStatus('DOWNLOAD FAILED / ' + String(error).slice(0, 150), 'bad');
        }
      };
      const setNativeTaskStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        nativeTaskStatus.textContent = message;
        nativeTaskStatus.dataset.tone = tone;
      };
      const downloadNativeTaskJson = (content: string, fileName: string) => {
        const url = URL.createObjectURL(new Blob([content], { type: 'application/json;charset=utf-8' }));
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = fileName;
        anchor.rel = 'noopener';
        anchor.hidden = true;
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      };
      const renderNativeTaskBoard = () => {
        const query = nativeTaskSearch.value.trim().toLocaleLowerCase();
        const filter = nativeTaskFilter.value;
        const openCount = taskBoardTasks.filter(task => !task.done).length;
        nativeTaskCount.textContent = openCount + ' OPEN / ' + taskBoardTasks.length + ' TOTAL';
        const filtered = taskBoardTasks.filter(task =>
          (filter === 'all' || (filter === 'open' ? !task.done : task.done)) &&
          (!query || task.text.toLocaleLowerCase().includes(query)));
        const fragment = document.createDocumentFragment();
        for (const task of filtered) {
          const card = document.createElement('article');
          card.className = 'd98-task-card' + (task.done ? ' done' : '');
          card.setAttribute('role', 'listitem');
          const label = document.createElement('label');
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.checked = task.done;
          checkbox.dataset.nativeTaskDone = task.id;
          checkbox.disabled = taskBoardReadOnly || taskBoardBusy;
          const text = document.createElement('span');
          text.textContent = task.text;
          label.append(checkbox, text);
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'd98-task-delete';
          remove.dataset.nativeTaskDelete = task.id;
          remove.textContent = 'REMOVE';
          remove.setAttribute('aria-label', 'Remove task ' + task.text);
          remove.disabled = taskBoardReadOnly || taskBoardBusy;
          const created = new Date(task.created);
          const createdLabel = Number.isFinite(created.getTime()) ? created.toLocaleDateString() : '';
          const meta = document.createElement('small');
          meta.className = 'd98-task-meta';
          meta.textContent = (task.due ? 'DUE ' + task.due : 'NO DUE DATE') + (createdLabel ? ' · ADDED ' + createdLabel : '');
          card.append(label, remove, meta);
          fragment.append(card);
        }
        if (!filtered.length) {
          const empty = document.createElement('p');
          empty.className = 'd98-task-empty';
          empty.textContent = taskBoardReadOnly
            ? 'The saved task record is protected. Export its raw contents before resetting it.'
            : query || filter !== 'all' ? 'No tasks match this view.' : 'No tasks yet. Add one above.';
          fragment.append(empty);
        }
        nativeTaskList.replaceChildren(fragment);
        nativeTaskForm.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled = taskBoardReadOnly || taskBoardBusy;
        nativeTaskText.disabled = taskBoardReadOnly || taskBoardBusy;
        nativeTaskDue.disabled = taskBoardReadOnly || taskBoardBusy;
        nativeTaskImport.disabled = taskBoardReadOnly || taskBoardBusy;
        nativeTaskReset.disabled = !taskBoardReadOnly || !taskBoardRecoveryExported || taskBoardBusy;
        nativeTaskRecoveryExport.hidden = taskBoardRawRecovery === null;
        nativeTaskReset.hidden = taskBoardRawRecovery === null;
      };
      const loadNativeTaskBoard = async () => {
        if (taskBoardLoading) return;
        taskBoardLoading = true;
        try {
          taskBoardRecord = await desktopStorage.getRecord(TASK_BOARD_RECORD_ID);
          taskBoardReadOnly = false;
          taskBoardRawRecovery = null;
          taskBoardRecoveryExported = false;
          if (taskBoardRecord) {
            const parsed = parseNativeTaskBoard(taskBoardRecord.payload);
            if (!parsed) {
              taskBoardTasks = [];
              taskBoardReadOnly = true;
              try { taskBoardRawRecovery = JSON.stringify(taskBoardRecord.payload); } catch { taskBoardRawRecovery = null; }
              setNativeTaskStatus('TASK BOARD READ-ONLY / Saved data is malformed. Export raw recovery before resetting; no data was replaced.', 'bad');
            } else {
              taskBoardTasks = parsed;
              setNativeTaskStatus(taskBoardTasks.length + ' task(s) loaded from this browser.', 'good');
            }
          } else {
            taskBoardTasks = [];
            setNativeTaskStatus('No native board saved yet. Existing legacy tasks can be imported without deleting their source.');
          }
          if (!taskBoardRecord) {
            setNativeTaskStatus('No native board saved yet. Import a JSON export from the previous Task Board to migrate existing cards.');
          }
        } catch (error) {
          taskBoardReadOnly = true;
          setNativeTaskStatus('TASK BOARD LOAD FAILED / ' + String(error).slice(0, 150) + '. Existing data was not changed.', 'bad');
        } finally {
          taskBoardLoading = false;
          renderNativeTaskBoard();
        }
      };
      const saveNativeTaskBoard = async (next: NativeTask[], message: string): Promise<boolean> => {
        if (taskBoardBusy || taskBoardReadOnly) return false;
        if (next.length > MAX_NATIVE_TASKS || !parseNativeTaskItems(next)) {
          setNativeTaskStatus('SAVE STOPPED / Tasks must be valid and the board is limited to 200 cards.', 'bad');
          return false;
        }
        const payload = {
          format: TASK_BOARD_FORMAT,
          version: 1,
          tasks: next.map(task => ({ id: task.id, text: task.text, due: task.due, done: task.done, created: task.created })),
        };
        if (new TextEncoder().encode(JSON.stringify(payload)).byteLength > MAX_TASK_BOARD_BYTES) {
          setNativeTaskStatus('SAVE STOPPED / The task board exceeds its 512 KiB storage limit.', 'bad');
          return false;
        }
        taskBoardBusy = true;
        renderNativeTaskBoard();
        try {
          const saved = await desktopStorage.compareAndPut(
            TASK_BOARD_RECORD_ID,
            taskBoardRecord?.updatedAt ?? null,
            payload as JsonValue,
          );
          if (!saved) {
            taskBoardReadOnly = true;
            setNativeTaskStatus('TASK BOARD CONFLICT / A newer record exists in another tab. Reload before editing; its data was preserved.', 'bad');
            return false;
          }
          taskBoardRecord = saved;
          taskBoardTasks = next;
          setNativeTaskStatus(message, 'good');
          return true;
        } catch (error) {
          setNativeTaskStatus('TASK BOARD SAVE FAILED / ' + String(error).slice(0, 140) + '. Previous tasks were preserved.', 'bad');
          return false;
        } finally {
          taskBoardBusy = false;
          renderNativeTaskBoard();
        }
      };
      const resetNativeTaskBoardAfterExport = async () => {
        if (!taskBoardReadOnly || !taskBoardRecoveryExported || !taskBoardRecord || taskBoardBusy) return;
        if (!window.confirm('Reset the malformed native Task Board only after exporting its raw recovery?')) return;
        taskBoardBusy = true;
        renderNativeTaskBoard();
        try {
          const saved = await desktopStorage.compareAndPut(
            TASK_BOARD_RECORD_ID,
            taskBoardRecord.updatedAt,
            { format: TASK_BOARD_FORMAT, version: 1, tasks: [] } as JsonValue,
          );
          if (!saved) {
            setNativeTaskStatus('RESET STOPPED / Another tab changed the record. The protected source was not replaced.', 'bad');
            return;
          }
          taskBoardRecord = saved;
          taskBoardTasks = [];
          taskBoardReadOnly = false;
          taskBoardRawRecovery = null;
          taskBoardRecoveryExported = false;
          setNativeTaskStatus('A new empty board was created after raw recovery export.', 'good');
        } catch (error) {
          setNativeTaskStatus('RESET FAILED / ' + String(error).slice(0, 130) + '. Recovery copy remains available.', 'bad');
        } finally {
          taskBoardBusy = false;
          renderNativeTaskBoard();
        }
      };
      const handleNativeTaskAction = async (event: Event): Promise<boolean> => {
        const element = event.target instanceof Element ? event.target : null;
        const button = element?.closest<HTMLButtonElement>('[data-native-task-action]');
        if (!button || !nativeProgramPanel.contains(button)) return false;
        const action = button.dataset.nativeTaskAction;
        if (action === 'import-legacy') {
          if (taskBoardReadOnly || taskBoardBusy) return true;
          nativeTaskImportFile.click();
        } else if (action === 'export') {
          downloadNativeTaskJson(JSON.stringify({ format: TASK_BOARD_FORMAT, version: 1, tasks: taskBoardTasks }, null, 2), 'doors98-task-board.json');
          setNativeTaskStatus('TASK BOARD JSON EXPORTED BY THE BROWSER.', 'good');
        } else if (action === 'clear-completed') {
          const next = taskBoardTasks.filter(task => !task.done);
          if (next.length === taskBoardTasks.length) setNativeTaskStatus('No completed tasks to clear.');
          else if (window.confirm('Remove all completed tasks from this local board?')) await saveNativeTaskBoard(next, 'Completed tasks cleared.');
        } else if (action === 'export-recovery') {
          if (taskBoardRawRecovery === null) return true;
          downloadNativeTaskJson(taskBoardRawRecovery, 'doors98-task-board-raw-recovery.json');
          taskBoardRecoveryExported = true;
          setNativeTaskStatus('RAW RECOVERY EXPORTED. The reset action is now enabled; original bytes have been exported.', 'good');
        } else if (action === 'reset') {
          await resetNativeTaskBoardAfterExport();
        }
        return true;
      };
      const onNativeTaskSubmit = async (event: Event) => {
        event.preventDefault();
        if (taskBoardReadOnly || taskBoardBusy) return;
        const text = nativeTaskText.value.trim();
        const due = nativeTaskDue.value;
        if (!text || text.length > 120 || !isValidTaskDate(due)) {
          setNativeTaskStatus('Enter a task of up to 120 characters and a valid optional due date.', 'bad');
          return;
        }
        if (taskBoardTasks.length >= MAX_NATIVE_TASKS) {
          setNativeTaskStatus('TASK BOARD FULL / The limit is 200 tasks.', 'bad');
          return;
        }
        const next: NativeTask = {
          id: 't' + crypto.randomUUID().replace(/-/g, ''),
          text, due, done: false, created: new Date().toISOString(),
        };
        if (await saveNativeTaskBoard([next, ...taskBoardTasks], 'Task saved in the Doors98 browser profile.')) nativeTaskForm.reset();
      };
      const onNativeTaskListChange = async (event: Event) => {
        const target = event.target instanceof Element ? event.target.closest<HTMLInputElement>('[data-native-task-done]') : null;
        if (!target || !nativeTaskList.contains(target)) return;
        const next = taskBoardTasks.map(task => task.id === target.dataset.nativeTaskDone ? { ...task, done: target.checked } : task);
        await saveNativeTaskBoard(next, target.checked ? 'Task marked complete.' : 'Task reopened.');
      };
      const onNativeTaskListClick = async (event: Event) => {
        const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-native-task-delete]') : null;
        if (!target || !nativeTaskList.contains(target)) return;
        if (taskBoardReadOnly || taskBoardBusy) return;
        const next = taskBoardTasks.filter(task => task.id !== target.dataset.nativeTaskDelete);
        await saveNativeTaskBoard(next, 'Task removed.');
      };
      const onNativeTaskImportFileChange = async () => {
        const file = nativeTaskImportFile.files?.[0] || null;
        if (!file) return;
        if (file.size > MAX_TASK_BOARD_BYTES) {
          setNativeTaskStatus('IMPORT STOPPED / JSON file exceeds the 512 KiB limit. Existing tasks were not changed.', 'bad');
          nativeTaskImportFile.value = '';
          return;
        }
        try {
          const decoded: unknown = JSON.parse(await file.text());
          const parsed = Array.isArray(decoded) ? parseNativeTaskItems(decoded) : parseNativeTaskBoard(decoded);
          if (!parsed) throw new Error('The selected JSON is neither a valid legacy task array nor a valid native Task Board export.');
          const existingIds = new Set(taskBoardTasks.map(task => task.id));
          const incoming = parsed.filter(task => !existingIds.has(task.id));
          if (!incoming.length) {
            setNativeTaskStatus('No new task IDs found in this import. Existing tasks were not changed.', 'good');
          } else {
            const next = [...taskBoardTasks, ...incoming];
            if (next.length > MAX_NATIVE_TASKS) throw new Error('Import would exceed the 200-task board limit.');
            await saveNativeTaskBoard(next, incoming.length + ' task(s) imported from ' + file.name + '. Original JSON file was not changed.');
          }
        } catch (error) {
          setNativeTaskStatus('TASK IMPORT FAILED / ' + String(error).slice(0, 160) + '. Existing tasks were preserved.', 'bad');
        } finally {
          nativeTaskImportFile.value = '';
        }
      };
      const onNativeTaskSearch = () => renderNativeTaskBoard();

      const showNativeInboxMessage = (index: number) => {
        const message = DOORS98_INBOX_MESSAGES[index];
        if (!message) return;
        nativeMailSelectedIndex = index;
        nativeMailSender.textContent = message.sender;
        nativeMailSubject.textContent = message.subject;
        nativeMailBody.textContent = message.body;
        for (const button of nativeMailList.querySelectorAll<HTMLButtonElement>('[data-native-mail-message]')) {
          button.setAttribute('aria-pressed', String(Number(button.dataset.nativeMailMessage) === index));
        }
      };
      const renderNativeInbox = () => {
        nativeMailCount.textContent = DOORS98_INBOX_MESSAGES.length + ' MESSAGES / LOCAL ARCHIVE';
        const fragment = document.createDocumentFragment();
        DOORS98_INBOX_MESSAGES.forEach((message, index) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'd98-inbox-message';
          button.dataset.nativeMailMessage = String(index);
          button.setAttribute('aria-pressed', String(index === nativeMailSelectedIndex));
          const subject = document.createElement('strong');
          subject.textContent = message.subject;
          const sender = document.createElement('small');
          sender.textContent = message.sender;
          button.append(subject, sender);
          button.addEventListener('click', () => showNativeInboxMessage(index));
          fragment.append(button);
        });
        nativeMailList.replaceChildren(fragment);
        if (nativeMailSelectedIndex !== null) showNativeInboxMessage(nativeMailSelectedIndex);
        else {
          nativeMailSender.textContent = 'SELECT A MESSAGE';
          nativeMailSubject.textContent = 'INBOX ARCHIVE';
          nativeMailBody.textContent = 'The original six built-in messages are stored in this read-only local archive.';
        }
        nativeMailStatus.textContent = 'LOCAL LEGACY CONTENT / NO MAIL ACCOUNT CONNECTED';
      };
      const setNativeDocumentStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        nativeDocumentStatus.textContent = message;
        nativeDocumentStatus.dataset.tone = tone;
      };
      const renderNativeDocumentSources = () => {
        const previous = nativeDocumentSource.value;
        const textKeys = keyRingState.files
          .filter(file => isTextKey(file.mimeType, file.name))
          .sort((a, b) => a.name.localeCompare(b.name));
        const options = textKeys.map(file => {
          const option = document.createElement('option');
          option.value = file.id;
          option.textContent = file.name + ' · ' + formatKeyBytes(file.sizeBytes);
          return option;
        });
        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = textKeys.length ? 'Choose a text Key…' : 'No active text Keys available';
        nativeDocumentSource.replaceChildren(placeholder, ...options);
        if (previous && textKeys.some(file => file.id === previous)) nativeDocumentSource.value = previous;
      };
      const newNativeTextDocument = () => {
        if (textWorkshopDirty && !window.confirm('Discard the unsaved Text Workshop draft? The original Key Ring source remains unchanged.')) return;
        textWorkshopSourceId = null;
        textWorkshopDirty = false;
        nativeDocumentSource.value = '';
        nativeDocumentName.value = 'UNTITLED.TXT';
        nativeDocumentText.value = '';
        setNativeDocumentStatus('NEW DOCUMENT / Save as New Key to add it to C:.');
      };
      const openNativeTextDocument = async () => {
        const id = nativeDocumentSource.value;
        const file = keyRingState.files.find(item => item.id === id);
        if (!file || !isTextKey(file.mimeType, file.name)) {
          setNativeDocumentStatus('Choose an active text Key first.', 'bad');
          return;
        }
        if (file.sizeBytes > MAX_TEXT_WORKSHOP_BYTES) {
          setNativeDocumentStatus('This Key exceeds the 1 MiB Text Workshop editing limit. Its original bytes are preserved.', 'bad');
          return;
        }
        nativeDocumentText.disabled = true;
        setNativeDocumentStatus('Reading and verifying the original Key…');
        try {
          const blob = await doors98AssetStore.get(DOORS98_ASSET_CONTRACT, file.asset);
          if (blob.size !== file.sizeBytes || blob.size > MAX_TEXT_WORKSHOP_BYTES) {
            throw new Error('Stored byte length does not match the Key Ring record or exceeds the editor limit.');
          }
          const text = await blob.text();
          if (text.length > MAX_TEXT_WORKSHOP_BYTES) throw new Error('Decoded text exceeds the editor limit.');
          textWorkshopSourceId = file.id;
          nativeDocumentName.value = file.name;
          nativeDocumentText.value = text;
          textWorkshopDirty = false;
          setNativeDocumentStatus('OPENED AND SHA-256 VERIFIED / Original Key is read-only.', 'good');
        } catch (error) {
          setNativeDocumentStatus('OPEN FAILED / ' + String(error).slice(0, 180) + ' / Original Key was not changed.', 'bad');
        } finally {
          nativeDocumentText.disabled = false;
        }
      };
      const uniqueNativeDocumentName = (requested: string): string => {
        let safe = requested.replace(/[\u0000-\u001f\u007f]/g, '')
          .replace(/[\\/:*?"<>|]/g, '-').replace(/[. ]+$/g, '').trim().slice(0, 100) || 'UNTITLED.TXT';
        if (!/\.[a-z0-9]{1,8}$/i.test(safe)) safe += '.TXT';
        const used = new Set([...keyRingState.files, ...keyRingState.returned].map(item => item.name.toLocaleLowerCase()));
        if (!used.has(safe.toLocaleLowerCase())) return safe;
        const dot = safe.lastIndexOf('.');
        const stem = dot > 0 ? safe.slice(0, dot) : safe;
        const extension = dot > 0 ? safe.slice(dot) : '.TXT';
        for (let index = 2; index < 10000; index += 1) {
          const candidate = (stem.slice(0, Math.max(1, 94 - String(index).length)) + ' (' + index + ')' + extension).slice(0, 100);
          if (!used.has(candidate.toLocaleLowerCase())) return candidate;
        }
        throw new Error('A unique Key filename could not be created.');
      };
      const saveNativeTextDocumentCopy = async () => {
        if (nativeDocumentText.disabled) return false;
        const body = nativeDocumentText.value;
        const requestedName = nativeDocumentName.value || 'UNTITLED.TXT';
        const fileName = uniqueNativeDocumentName(requestedName);
        const file = new File([body], fileName, { type: 'text/plain;charset=utf-8', lastModified: Date.now() });
        if (file.size > MAX_TEXT_WORKSHOP_BYTES) {
          setNativeDocumentStatus('SAVE STOPPED / Plain-text documents are limited to 1 MiB. No Key was created.', 'bad');
          return false;
        }
        const previousIds = new Set(keyRingState.files.map(item => item.id));
        nativeDocumentName.value = fileName;
        setNativeDocumentStatus('SAVING A NEW KEY / The source Key will not be overwritten.');
        const imported = await importKeyFiles([file]);
        if (!imported) {
          setNativeDocumentStatus('SAVE FAILED / No new Key was confirmed. The original source remains unchanged.', 'bad');
          return false;
        }
        const created = keyRingState.files.find(item => !previousIds.has(item.id));
        if (!created) {
          setNativeDocumentStatus('SAVE UNCONFIRMED / Reopen Key Ring and verify the new item. Existing Keys were not intentionally overwritten.', 'bad');
          return false;
        }
        textWorkshopSourceId = created.id;
        textWorkshopDirty = false;
        renderNativeDocumentSources();
        nativeDocumentSource.value = created.id;
        setNativeDocumentStatus('SAVED AS NEW KEY / ' + created.name + ' / SHA-256 verified / Original source preserved.', 'good');
        return true;
      };
      const onNativeDocumentInput = () => {
        textWorkshopDirty = true;
        setNativeDocumentStatus('UNSAVED CHANGES / Save as New Key to preserve the original source.');
      };
      const onNativeDocumentClick = async (event: Event) => {
        const button = event.target instanceof Element
          ? event.target.closest<HTMLButtonElement>('[data-native-document-action]')
          : null;
        if (!button || !nativeProgramPanel.contains(button)) return false;
        if (button.dataset.nativeDocumentAction === 'new') newNativeTextDocument();
        else if (button.dataset.nativeDocumentAction === 'open') await openNativeTextDocument();
        else if (button.dataset.nativeDocumentAction === 'save-copy') await saveNativeTextDocumentCopy();
        return true;
      };

      const returnKey = async (id: string) => {
        const file = keyRingState.files.find(item => item.id === id);
        if (!file) return;
        if (await persistKeyRing({ files: keyRingState.files.filter(item => item.id !== id), returned: [...keyRingState.returned, file] })) {
          setKeyStatus(`${file.name} MOVED TO KEY RETURN / RESTORABLE.`, 'good');
        }
      };
      const restoreKey = async (id: string) => {
        const file = keyRingState.returned.find(item => item.id === id);
        if (!file) return;
        if (await persistKeyRing({ files: [...keyRingState.files, file], returned: keyRingState.returned.filter(item => item.id !== id) })) {
          setKeyStatus(`${file.name} RESTORED TO KEY RING.`, 'good');
        }
      };
      const onKeyImportChange = () => { void importKeyFiles(); };
      keyImport.addEventListener('change', onKeyImportChange);
      const downloadsBridge = getDownloadsBridge();
      const downloadsRoom = createDoors98DownloadsRoom(root, downloadsBridge, async files => {
        if (!await importKeyFiles(files)) throw new Error('The files were not committed to Key Ring. Review the Key Ring status for details.');
      });
      const legacyMigration = createDoors98LegacyMigration(root, async (files, metadata) => {
        const existingIds = new Set(
          [...keyRingState.files, ...keyRingState.returned].map(item => item.id),
        );
        const needsNewKeys = metadata.some(item => !existingIds.has(item.id));
        if (needsNewKeys) {
          if (keyRingReadOnly || !doors98AssetStore.supported) {
            setKeyStatus('LEGACY IMPORT STOPPED / THE DESTINATION KEY RING IS READ ONLY OR UNSUPPORTED. NO LEGACY KEYS WERE COPIED.', 'bad');
            return false;
          }
          const beforeRecord = await desktopStorage.getRecord(KEY_RING_RECORD_ID);
          const expectedRevision = keyRingRecord?.updatedAt ?? null;
          if ((beforeRecord?.updatedAt ?? null) !== expectedRevision) {
            setKeyStatus('LEGACY IMPORT STOPPED / THE DESTINATION KEY RING CHANGED IN ANOTHER TAB. RELOAD AND CREATE A FRESH BACKUP.', 'bad');
            return false;
          }
          const beforeState = JSON.stringify(keyRingState);
          const backupReady = await keyRingBackup.exportVerifiedBackup();
          if (!backupReady) {
            setKeyStatus('LEGACY IMPORT STOPPED / A COMPLETE PORTABLE KEY RING BACKUP COULD NOT BE CREATED AND VERIFIED. NO LEGACY KEYS WERE COPIED.', 'bad');
            return false;
          }
          const afterRecord = await desktopStorage.getRecord(KEY_RING_RECORD_ID);
          if (keyRingReadOnly ||
              (afterRecord?.updatedAt ?? null) !== expectedRevision ||
              (keyRingRecord?.updatedAt ?? null) !== expectedRevision ||
              JSON.stringify(keyRingState) !== beforeState) {
            setKeyStatus('LEGACY IMPORT STOPPED / THE DESTINATION KEY RING CHANGED DURING BACKUP. NO LEGACY KEYS WERE COPIED.', 'bad');
            return false;
          }
        }
        return importKeyFiles(files, metadata);
      });
      const openKeyRing = async () => {
        await closeNativeProgram();
        if (windowOpen) await closeSandbox();
        homePanels.forEach(panel => { panel.hidden = true; });
        roomView.hidden = true;
        keyRingPanel.hidden = false;
        downloadsPanel.hidden = true;
        startMenu.hidden = true;
        startButton.setAttribute('aria-expanded', 'false');
        renderKeyRing();
        setStatus('KEY RING OPEN / C: SYSTEM MEMORY IS LOCAL TO THIS BROWSER.', 'good');
      };
      const setKeyFolder = (folder: 'active' | 'returned') => {
        activeKeyFolder = folder;
        renderKeyRing();
      };
      const openKeyReturn = async () => {
        await openKeyRing();
        setKeyFolder('returned');
        setKeyStatus('KEY RETURN OPEN / RESTORABLE KEYS ARE SHOWN FIRST.', 'good');
      };
      const focusKeyRingTarget = (selector: string) => {
        const target = keyRingPanel.querySelector<HTMLElement>(selector);
        if (!target) throw new Error('The requested Key Ring workspace is unavailable.');
        target.scrollIntoView({ block: 'center', behavior: 'auto' });
        target.focus({ preventScroll: true });
      };
      const openSystemMemory = async () => {
        await openKeyRing();
        focusKeyRingTarget('[data-key-drive-meter]');
        setKeyStatus('C: SYSTEM MEMORY OPEN / LOCAL STORAGE USAGE AND KEY LIMITS.', 'good');
      };
      const openBackupCenter = async () => {
        await openKeyRing();
        focusKeyRingTarget('[data-key-backup-panel]');
        setKeyStatus('BACKUP CENTRE OPEN / EXPORT OR RESTORE A VERIFIED PORTABLE BACKUP.', 'good');
      };
      const openDiskManager = async () => {
        await openKeyRing();
        focusKeyRingTarget('[data-key-assets-collect]');
        setKeyStatus('DISK MANAGER OPEN / RECLAIM ONLY VERIFIED UNREFERENCED ASSETS.', 'good');
      };


      const setPersonalRoomStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        personalRoomStatus.textContent = message;
        personalRoomStatus.dataset.tone = tone;
      };
      const renderPersonalRooms = () => {
        personalRoomList.replaceChildren();
        for (const room of personalRooms) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'd98-personal-room';
          button.dataset.doors98Action = 'open-room';
          button.dataset.roomId = room.id;
          const name = document.createElement('strong');
          name.textContent = room.name;
          const meta = document.createElement('small');
          meta.textContent = 'PERSONAL ROOM';
          button.append(name, meta);
          personalRoomList.append(button);
        }
        personalRoomName.disabled = personalRoomsReadOnly || personalRooms.length >= MAX_PERSONAL_ROOMS;
        const submit = personalRoomForm.querySelector<HTMLButtonElement>('button[type="submit"]');
        if (submit) submit.disabled = personalRoomName.disabled;
        if (personalRoomsReadOnly) {
          setPersonalRoomStatus('PERSONAL ROOM DIRECTORY IS READ ONLY. Its stored value was preserved.', 'bad');
        } else if (personalRooms.length >= MAX_PERSONAL_ROOMS) {
          setPersonalRoomStatus('40 / 40 PERSONAL ROOMS. The directory limit has been reached.');
        } else if (personalRooms.length) {
          setPersonalRoomStatus(`${personalRooms.length} PERSONAL ROOM${personalRooms.length === 1 ? '' : 'S'} SAVED LOCALLY.`);
        } else {
          setPersonalRoomStatus('No personal Rooms have been created.');
        }
      };
      const loadPersonalRooms = async () => {
        try {
          personalRoomsRecord = await desktopStorage.getRecord(PERSONAL_ROOMS_RECORD_ID);
        } catch (error) {
          personalRoomsReadOnly = true;
          setPersonalRoomStatus('PERSONAL ROOM DIRECTORY COULD NOT BE READ: ' + String(error).slice(0, 130), 'bad');
          renderPersonalRooms();
          return;
        }
        if (!personalRoomsRecord) {
          personalRooms = [];
          renderPersonalRooms();
          return;
        }
        const parsed = parsePersonalRoomsState(personalRoomsRecord.payload);
        if (!parsed) {
          personalRoomsReadOnly = true;
          personalRooms = [];
          renderPersonalRooms();
          setPersonalRoomStatus('Stored Personal Room data is malformed. It was preserved and opened read-only.', 'bad');
          return;
        }
        personalRooms = parsed;
        renderPersonalRooms();
      };
      const persistPersonalRooms = async (nextRooms: readonly PersonalRoom[]): Promise<boolean> => {
        if (personalRoomsReadOnly) return false;
        const payload = JSON.parse(JSON.stringify({
          format: PERSONAL_ROOMS_FORMAT,
          version: 1,
          rooms: [...nextRooms],
        })) as JsonValue;
        try {
          const saved = await desktopStorage.compareAndPut(
            PERSONAL_ROOMS_RECORD_ID,
            personalRoomsRecord?.updatedAt ?? null,
            payload,
          );
          if (!saved) {
            personalRoomsReadOnly = true;
            renderPersonalRooms();
            setPersonalRoomStatus('Personal Rooms changed in another tab. The newer record was preserved; reload before editing.', 'bad');
            return false;
          }
          personalRoomsRecord = saved;
          personalRooms = [...nextRooms];
          renderPersonalRooms();
          return true;
        } catch (error) {
          personalRoomsReadOnly = true;
          renderPersonalRooms();
          setPersonalRoomStatus('Personal Room save stopped: ' + String(error).slice(0, 130), 'bad');
          return false;
        }
      };
      const createPersonalRoom = async () => {
        if (personalRoomsReadOnly || personalRooms.length >= MAX_PERSONAL_ROOMS) return;
        const name = personalRoomName.value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
        if (!name) {
          setPersonalRoomStatus('Enter a Room name before creating it.', 'bad');
          personalRoomName.focus();
          return;
        }
        if (personalRooms.some(room => room.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
          setPersonalRoomStatus('A Personal Room with that name already exists.', 'bad');
          personalRoomName.focus();
          return;
        }
        const suffix = globalThis.crypto?.randomUUID?.().replace(/-/g, '').slice(0, 4) || Math.random().toString(36).slice(2, 6);
        const id = `personal-room-${Date.now().toString(36)}-${suffix}`;
        const room: PersonalRoom = { id, name, createdAt: new Date().toISOString() };
        if (await persistPersonalRooms([...personalRooms, room])) {
          personalRoomName.value = '';
          setPersonalRoomStatus(`“${name}” was saved in this Doors98 desktop.`, 'good');
        }
      };
      const openRoom = async (roomId: string) => {
        await closeNativeProgram();
        const baseRoom = doors98ProgramsData.rooms.find(room => room.id === roomId);
        const personalRoom = personalRooms.find(room => room.id === roomId);
        if (!baseRoom && !personalRoom) {
          setStatus('ROOM NOT FOUND / THE DESKTOP DIRECTORY WAS NOT CHANGED.', 'bad');
          return;
        }
        currentRoomId = roomId;
        homePanels.forEach(panel => { panel.hidden = true; });
        roomView.hidden = false;
        keyRingPanel.hidden = true;
        downloadsPanel.hidden = true;
        roomViewCode.textContent = baseRoom?.code || 'USER / PERSONAL';
        roomViewTitle.textContent = baseRoom?.title || personalRoom?.name || 'Personal Room';
        roomViewDescription.textContent = baseRoom?.description || 'A room you created in this browser. Its directory entry is stored under the Doors98 desktop owner; file-key migration is still pending.';
        const count = doors98ProgramsData.programs.filter(program => program.room === roomId).length;
        roomViewProgramCount.textContent = baseRoom
          ? `${count} PROGRAM${count === 1 ? '' : 'S'} INDEXED IN THIS ROOM`
          : 'PERSONAL ROOM / NO LEGACY PROGRAMS ASSIGNED';
        roomView.hidden = false;
        keyRingPanel.hidden = true;
        startMenu.hidden = true;
        startButton.setAttribute('aria-expanded', 'false');
        setStatus(`ROOM OPEN / ${roomViewTitle.textContent}`, 'good');
      };
      const returnToDesktop = async () => {
        await closeNativeProgram();
        currentRoomId = '';
        roomView.hidden = true;
        keyRingPanel.hidden = true;
        downloadsPanel.hidden = true;
        homePanels.forEach(panel => { panel.hidden = false; });
        setStatus('DESKTOP READY / CHOOSE A ROOM OR OPEN THE PROGRAM DIRECTORY.');
      };
      const browseCurrentRoomPrograms = async () => {
        await closeNativeProgram();
        const roomId = currentRoomId;
        if (!roomId) return;
        const isBaseRoom = doors98ProgramsData.rooms.some(room => room.id === roomId);
        roomView.hidden = true;
        keyRingPanel.hidden = true;
        downloadsPanel.hidden = true;
        homePanels.forEach(panel => { panel.hidden = false; });
        startMenu.hidden = false;
        startButton.setAttribute('aria-expanded', 'true');
        programSearch.value = '';
        programGroup.value = 'all';
        programRoom.value = isBaseRoom ? roomId : 'all';
        filterProgramCatalogue();
        programSearch.focus();
      };
      const onPersonalRoomSubmit = async (event: Event) => {
        event.preventDefault();
        await createPersonalRoom();
      };
      personalRoomForm.addEventListener('submit', onPersonalRoomSubmit);
      await loadPersonalRooms();
      await loadKeyRing();


      const setStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        status.textContent = message;
        status.dataset.tone = tone;
      };
      let activeNativeProgram = '';
      let nativeUfdSelectedId: string | null = null;
      let nativeUfdPreviewUrl: string | null = null;
      let nativeUfdSelectionToken = 0;
      let clockInterval: number | undefined;
      let worldClockInterval: number | undefined;
      let timerInterval: number | undefined;
      let monitorInterval: number | undefined;
      const monitorSessionStartedAt = Date.now();
      let calendarCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
      let calendarSelected = new Date();
      let timerRunning = false;
      let timerRemaining = 0;
      let timerDeadline = 0;
      let timerPaused = false;
      let notesDirty = false;
      let notesLoading = false;
      let textWorkshopDirty = false;
      let textWorkshopSourceId: string | null = null;
      let nativeMailSelectedIndex: number | null = null;
      let taskBoardRecord: Awaited<ReturnType<AppStorage['getRecord']>> = null;
      let taskBoardTasks: NativeTask[] = [];
      let taskBoardLoading = false;
      let taskBoardBusy = false;
      let taskBoardReadOnly = false;
      let taskBoardRawRecovery: string | null = null;
      let taskBoardRecoveryExported = false;
      let stickyNoteDirty = false;
      let stickyNoteRecord: Awaited<ReturnType<AppStorage['getRecord']>> = null;
      let addressBookRecord: Awaited<ReturnType<AppStorage['getRecord']>> = null;
      let addressBookContacts: NativeAddressContact[] = [];
      let addressBookSelectedId: string | null = null;
      let addressBookLoaded = false;
      let addressBookLoading = false;
      let addressBookReadOnly = false;
      let addressBookBusy = false;
      let addressBookDirty = false;
      let paintRecord: Awaited<ReturnType<AppStorage['getRecord']>> = null;
      let paintStrokes: NativePaintStroke[] = [];
      let paintRedo: NativePaintStroke[] = [];
      let paintReadOnly = false;
      let paintDirty = false;
      let paintPointerId: number | null = null;
      let activePaintStroke: NativePaintStroke | null = null;
      let calcCurrent = '0';
      let calcAccumulator: number | null = null;
      let calcOperator: string | null = null;
      let calcAwaitingOperand = false;

      const renderCalculator = () => {
        nativeCalcDisplay.textContent = calcCurrent;
      };
      const calculate = (left: number, right: number, operator: string): number | null => {
        if (operator === '+') return left + right;
        if (operator === '-') return left - right;
        if (operator === '*') return left * right;
        if (operator === '/') return right === 0 ? null : left / right;
        return null;
      };
      const pressCalculatorKey = (key: string) => {
        if (/^\d$/.test(key)) {
          calcCurrent = calcAwaitingOperand || calcCurrent === 'Error' ? key : calcCurrent === '0' ? key : calcCurrent + key;
          calcAwaitingOperand = false;
        } else if (key === 'clear') {
          calcCurrent = '0';
          calcAccumulator = null;
          calcOperator = null;
          calcAwaitingOperand = false;
        } else if (key === 'backspace') {
          if (calcAwaitingOperand || calcCurrent === 'Error') calcCurrent = '0';
          else calcCurrent = calcCurrent.length > 1 ? calcCurrent.slice(0, -1) : '0';
        } else if (key === 'decimal') {
          if (calcAwaitingOperand || calcCurrent === 'Error') calcCurrent = '0.';
          else if (!calcCurrent.includes('.')) calcCurrent += '.';
          calcAwaitingOperand = false;
        } else if (key === 'sign') {
          if (calcCurrent !== '0' && calcCurrent !== 'Error') calcCurrent = String(-Number(calcCurrent));
        } else if (key === 'percent') {
          if (calcCurrent !== 'Error') calcCurrent = String(Number(calcCurrent) / 100);
        } else if (['+', '-', '*', '/'].includes(key)) {
          const value = Number(calcCurrent);
          if (!Number.isFinite(value)) return;
          if (calcAccumulator !== null && calcOperator && !calcAwaitingOperand) {
            const result = calculate(calcAccumulator, value, calcOperator);
            if (result === null || !Number.isFinite(result)) {
              calcCurrent = 'Error';
              calcAccumulator = null;
              calcOperator = null;
              calcAwaitingOperand = true;
              renderCalculator();
              return;
            }
            calcAccumulator = Number(result.toPrecision(12));
            calcCurrent = String(calcAccumulator);
          } else {
            calcAccumulator = value;
          }
          calcOperator = key;
          calcAwaitingOperand = true;
        } else if (key === '=') {
          if (calcAccumulator !== null && calcOperator && !calcAwaitingOperand) {
            const result = calculate(calcAccumulator, Number(calcCurrent), calcOperator);
            calcCurrent = result === null || !Number.isFinite(result) ? 'Error' : String(Number(result.toPrecision(12)));
            calcAccumulator = null;
            calcOperator = null;
            calcAwaitingOperand = true;
          }
        }
        renderCalculator();
      };

      const renderClock = () => {
        const now = new Date();
        nativeClockDisplay.dateTime = now.toISOString();
        nativeClockDisplay.textContent = now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        nativeClockDate.textContent = now.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      };
      const startClock = () => {
        if (clockInterval !== undefined) window.clearInterval(clockInterval);
        renderClock();
        clockInterval = window.setInterval(renderClock, 1000);
      };
      const renderWorldClock = () => {
        const now = new Date();
        for (const row of nativeWorldClockRows) {
          const zone = row.dataset.nativeWorldZone || 'UTC';
          try {
            row.dateTime = now.toISOString();
            row.textContent = new Intl.DateTimeFormat(undefined, {
              timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit',
            }).format(now);
          } catch {
            row.textContent = 'Unavailable';
          }
        }
      };
      const startWorldClock = () => {
        if (worldClockInterval !== undefined) window.clearInterval(worldClockInterval);
        renderWorldClock();
        worldClockInterval = window.setInterval(renderWorldClock, 1000);
      };
      const renderSystemMonitor = () => {
        const elapsed = Math.max(0, Math.floor((Date.now() - monitorSessionStartedAt) / 1000));
        const hours = Math.floor(elapsed / 3600);
        const minutes = Math.floor((elapsed % 3600) / 60);
        const seconds = elapsed % 60;
        monitorUptime.textContent = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
        monitorViewport.textContent = `${window.innerWidth} × ${window.innerHeight}`;
        monitorNetwork.textContent = navigator.onLine ? 'ONLINE / BROWSER HINT' : 'OFFLINE / BROWSER HINT';
        const memory = (performance as Performance & { memory?: { usedJSHeapSize?: number; jsHeapSizeLimit?: number } }).memory;
        monitorHeap.textContent = memory && Number.isFinite(memory.usedJSHeapSize) && Number.isFinite(memory.jsHeapSizeLimit)
          ? `${(Number(memory.usedJSHeapSize) / 1048576).toFixed(1)} MB / ${(Number(memory.jsHeapSizeLimit) / 1048576).toFixed(1)} MB LIMIT`
          : 'NOT EXPOSED';
        monitorScale.textContent = `${window.devicePixelRatio || 1}×`;
        monitorActive.textContent = (nativeProgramTitle.textContent || 'DESKTOP').toUpperCase();
      };
      const stopSystemMonitor = () => {
        if (monitorInterval !== undefined) window.clearInterval(monitorInterval);
        monitorInterval = undefined;
      };
      const startSystemMonitor = () => {
        stopSystemMonitor();
        renderSystemMonitor();
        monitorInterval = window.setInterval(renderSystemMonitor, 1000);
      };
      const renderCalendar = () => {
        const year = calendarCursor.getFullYear();
        const month = calendarCursor.getMonth();
        nativeCalendarHeading.textContent = new Intl.DateTimeFormat(undefined, {
          month: 'long', year: 'numeric',
        }).format(calendarCursor);
        nativeCalendarGrid.replaceChildren();
        const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
        for (let blank = 0; blank < firstWeekday; blank += 1) {
          const spacer = document.createElement('span');
          spacer.setAttribute('aria-hidden', 'true');
          nativeCalendarGrid.append(spacer);
        }
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const today = new Date();
        for (let day = 1; day <= daysInMonth; day += 1) {
          const date = new Date(year, month, day);
          const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.nativeCalendarDay = key;
          button.textContent = String(day);
          button.setAttribute('aria-label', date.toLocaleDateString(undefined, {
            weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
          }));
          button.setAttribute('aria-pressed', String(
            calendarSelected.getFullYear() === year &&
            calendarSelected.getMonth() === month &&
            calendarSelected.getDate() === day,
          ));
          if (today.getFullYear() === year && today.getMonth() === month && today.getDate() === day) {
            button.classList.add('is-today');
          }
          nativeCalendarGrid.append(button);
        }
        nativeCalendarSelected.textContent = calendarSelected.toLocaleDateString(undefined, {
          weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
        });
      };
      const moveCalendar = (offset: number) => {
        calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + offset, 1);
        calendarSelected = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth(), 1);
        renderCalendar();
      };
      const selectCalendarToday = () => {
        calendarSelected = new Date();
        calendarCursor = new Date(calendarSelected.getFullYear(), calendarSelected.getMonth(), 1);
        renderCalendar();
      };

      type ConverterKind = 'length' | 'mass' | 'volume' | 'temperature';
      const converterUnits: Record<ConverterKind, { value: string; label: string; factor?: number }[]> = {
        length: [
          { value: 'mm', label: 'Millimetres', factor: 0.001 },
          { value: 'cm', label: 'Centimetres', factor: 0.01 },
          { value: 'm', label: 'Metres', factor: 1 },
          { value: 'km', label: 'Kilometres', factor: 1000 },
          { value: 'in', label: 'Inches', factor: 0.0254 },
          { value: 'ft', label: 'Feet', factor: 0.3048 },
          { value: 'mi', label: 'Miles', factor: 1609.344 },
        ],
        mass: [
          { value: 'mg', label: 'Milligrams', factor: 0.000001 },
          { value: 'g', label: 'Grams', factor: 0.001 },
          { value: 'kg', label: 'Kilograms', factor: 1 },
          { value: 'oz', label: 'Ounces', factor: 0.028349523125 },
          { value: 'lb', label: 'Pounds', factor: 0.45359237 },
        ],
        volume: [
          { value: 'mL', label: 'Millilitres', factor: 0.001 },
          { value: 'L', label: 'Litres', factor: 1 },
          { value: 'cup', label: 'US cups', factor: 0.2365882365 },
          { value: 'gal', label: 'US gallons', factor: 3.785411784 },
        ],
        temperature: [
          { value: 'C', label: 'Celsius' },
          { value: 'F', label: 'Fahrenheit' },
          { value: 'K', label: 'Kelvin' },
        ],
      };
      const getConverterKind = (): ConverterKind => {
        const selected = nativeConverterKind.value;
        return selected === 'mass' || selected === 'volume' || selected === 'temperature' ? selected : 'length';
      };
      const populateConverterUnits = () => {
        const kind = getConverterKind();
        const units = converterUnits[kind];
        const defaults: Record<ConverterKind, [string, string]> = {
          length: ['km', 'm'], mass: ['kg', 'g'], volume: ['L', 'mL'], temperature: ['C', 'F'],
        };
        const [fromDefault, toDefault] = defaults[kind];
        for (const [select, selected] of [[nativeConverterFrom, fromDefault], [nativeConverterTo, toDefault]] as const) {
          select.replaceChildren(...units.map(unit => {
            const option = document.createElement('option');
            option.value = unit.value;
            option.textContent = unit.label;
            return option;
          }));
          select.value = selected;
        }
      };
      const renderConverter = () => {
        const kind = getConverterKind();
        const units = converterUnits[kind];
        const from = units.find(unit => unit.value === nativeConverterFrom.value);
        const to = units.find(unit => unit.value === nativeConverterTo.value);
        const valueText = nativeConverterValue.value.trim();
        const value = Number(valueText);
        if (!from || !to || valueText === '' || !Number.isFinite(value)) {
          nativeConverterResult.textContent = 'Enter a finite number and select valid units.';
          return;
        }
        let converted: number;
        if (kind === 'temperature') {
          const celsius = from.value === 'C' ? value : from.value === 'F' ? (value - 32) * 5 / 9 : value - 273.15;
          converted = to.value === 'C' ? celsius : to.value === 'F' ? celsius * 9 / 5 + 32 : celsius + 273.15;
        } else {
          converted = value * Number(from.factor) / Number(to.factor);
        }
        const formatted = Number(converted.toPrecision(10)).toLocaleString(undefined, { maximumFractionDigits: 8 });
        nativeConverterResult.textContent = `${value.toLocaleString()} ${from.value} = ${formatted} ${to.value}`;
      };
      const onNativeConverterChange = () => renderConverter();

      const updateTextStats = () => {
        const value = nativeTextInput.value;
        const words = value.trim() ? value.trim().split(/\s+/).length : 0;
        const lines = value ? value.split(/\r\n|\r|\n/).length : 1;
        nativeTextStats.textContent = `${value.length.toLocaleString()} characters / ${words.toLocaleString()} words / ${lines.toLocaleString()} lines`;
      };
      const runTextAction = (action: string) => {
        const value = nativeTextInput.value;
        if (action === 'uppercase') nativeTextInput.value = value.toLocaleUpperCase();
        else if (action === 'lowercase') nativeTextInput.value = value.toLocaleLowerCase();
        else if (action === 'title-case') nativeTextInput.value = value.toLocaleLowerCase().replace(/\b[\p{L}\p{N}]/gu, match => match.toLocaleUpperCase());
        else if (action === 'trim') nativeTextInput.value = value.trim();
        else if (action === 'remove-empty-lines') nativeTextInput.value = value.split(/\r\n|\r|\n/).filter(line => line.trim().length > 0).join('\n');
        updateTextStats();
      };
      const runJsonAction = (action: string) => {
        try {
          const parsed = JSON.parse(nativeJsonInput.value);
          if (action === 'format') nativeJsonInput.value = JSON.stringify(parsed, null, 2);
          else if (action === 'minify') nativeJsonInput.value = JSON.stringify(parsed);
          nativeJsonStatus.textContent = 'JSON VALID / PARSED AS DATA ONLY.';
          nativeJsonStatus.dataset.tone = 'good';
        } catch (error) {
          nativeJsonStatus.textContent = 'INVALID JSON / ' + String(error).slice(0, 180);
          nativeJsonStatus.dataset.tone = 'bad';
        }
      };
      const onNativeUtilityClick = (event: Event) => {
        const element = event.target instanceof Element ? event.target : null;
        const textButton = element?.closest<HTMLButtonElement>('[data-native-text-action]');
        if (textButton && nativeProgramPanel.contains(textButton)) {
          runTextAction(textButton.dataset.nativeTextAction || '');
          return true;
        }
        const jsonButton = element?.closest<HTMLButtonElement>('[data-native-json-action]');
        if (jsonButton && nativeProgramPanel.contains(jsonButton)) {
          runJsonAction(jsonButton.dataset.nativeJsonAction || '');
          return true;
        }
        return false;
      };
      const onNativeCalendarClick = (event: Event) => {
        const element = event.target instanceof Element ? event.target : null;
        const dayButton = element?.closest<HTMLButtonElement>('[data-native-calendar-day]');
        if (dayButton && nativeCalendarGrid.contains(dayButton)) {
          const parts = (dayButton.dataset.nativeCalendarDay || '').split('-').map(Number);
          const year = parts[0];
          const month = parts[1];
          const day = parts[2];
          if (year !== undefined && month !== undefined && day !== undefined &&
              Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12 &&
              Number.isInteger(day) && day >= 1 && day <= 31) {
            calendarSelected = new Date(year, month - 1, day);
            if (calendarSelected.getFullYear() === year &&
                calendarSelected.getMonth() === month - 1 &&
                calendarSelected.getDate() === day) renderCalendar();
          }
          return true;
        }
        const action = element?.closest<HTMLButtonElement>('[data-native-calendar-action]');
        if (!action || !nativeProgramPanel.contains(action)) return false;
        if (action.dataset.nativeCalendarAction === 'previous') moveCalendar(-1);
        else if (action.dataset.nativeCalendarAction === 'next') moveCalendar(1);
        else if (action.dataset.nativeCalendarAction === 'today') selectCalendarToday();
        return true;
      };
      const formatTimer = (seconds: number) => {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const remainder = seconds % 60;
        return hours > 0
          ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
          : `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
      };
      const renderTimer = () => {
        nativeTimerDisplay.textContent = formatTimer(timerRemaining);
      };
      const stopTimerTicker = () => {
        if (timerInterval !== undefined) window.clearInterval(timerInterval);
        timerInterval = undefined;
      };
      const tickTimer = () => {
        if (!timerRunning) return;
        timerRemaining = Math.max(0, Math.ceil((timerDeadline - Date.now()) / 1000));
        renderTimer();
        if (timerRemaining === 0) {
          timerRunning = false;
          timerPaused = false;
          stopTimerTicker();
          nativeTimerStatus.textContent = 'TIME COMPLETE.';
        }
      };
      const startTimerTicker = () => {
        if (timerInterval !== undefined) return;
        tickTimer();
        if (timerRunning) timerInterval = window.setInterval(tickTimer, 200);
      };
      const readTimerInput = (): number | null => {
        const value = Number(nativeTimerInput.value);
        if (!Number.isSafeInteger(value) || value < 1 || value > 86400) {
          nativeTimerStatus.textContent = 'Enter a whole number from 1 to 86,400 seconds.';
          return null;
        }
        return value;
      };
      const startTimer = () => {
        if (timerRunning) return;
        if (!timerPaused) {
          const supplied = readTimerInput();
          if (supplied === null) return;
          timerRemaining = supplied;
        }
        timerPaused = false;
        timerRunning = true;
        timerDeadline = Date.now() + timerRemaining * 1000;
        nativeTimerStatus.textContent = 'TIMER RUNNING.';
        startTimerTicker();
      };
      const pauseTimer = () => {
        if (!timerRunning) return;
        timerRemaining = Math.max(0, Math.ceil((timerDeadline - Date.now()) / 1000));
        timerRunning = false;
        timerPaused = timerRemaining > 0;
        stopTimerTicker();
        renderTimer();
        nativeTimerStatus.textContent = timerRemaining === 0 ? 'TIME COMPLETE.' : 'TIMER PAUSED.';
      };
      const resetTimer = () => {
        timerRunning = false;
        timerPaused = false;
        stopTimerTicker();
        const supplied = readTimerInput();
        if (supplied === null) return;
        timerRemaining = supplied;
        renderTimer();
        nativeTimerStatus.textContent = 'TIMER RESET.';
      };

      const setNativeNotesStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        nativeNotesStatus.textContent = message;
        nativeNotesStatus.dataset.tone = tone;
      };

      const countNativePaintPoints = () => paintStrokes.reduce((total, stroke) => total + stroke.points.length, 0);
      const setNativePaintStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        nativePaintStatus.textContent = message;
        nativePaintStatus.dataset.tone = tone;
      };
      const updateNativePaintControls = () => {
        nativePaintUndo.disabled = paintReadOnly || paintStrokes.length === 0;
        nativePaintRedo.disabled = paintReadOnly || paintRedo.length === 0 || paintStrokes.length >= MAX_PAINT_STROKES;
        nativePaintClear.disabled = paintReadOnly || paintStrokes.length === 0;
        nativePaintSave.disabled = paintReadOnly || !paintDirty;
        nativePaintExport.disabled = paintStrokes.length === 0;
        nativePaintCanvas.setAttribute('aria-disabled', String(paintReadOnly));
      };
      const renderNativePaint = () => {
        nativePaintContext.fillStyle = '#f8f6ec';
        nativePaintContext.fillRect(0, 0, PAINT_CANVAS_WIDTH, PAINT_CANVAS_HEIGHT);
        for (const stroke of paintStrokes) {
          nativePaintContext.beginPath();
          nativePaintContext.strokeStyle = stroke.color;
          nativePaintContext.fillStyle = stroke.color;
          nativePaintContext.lineWidth = stroke.size;
          nativePaintContext.lineCap = 'round';
          nativePaintContext.lineJoin = 'round';
          const firstPoint = stroke.points[0];
          if (!firstPoint) continue;
          if (stroke.points.length === 1) {
            nativePaintContext.arc(firstPoint.x, firstPoint.y, stroke.size / 2, 0, Math.PI * 2);
            nativePaintContext.fill();
          } else {
            nativePaintContext.moveTo(firstPoint.x, firstPoint.y);
            for (const point of stroke.points.slice(1)) nativePaintContext.lineTo(point.x, point.y);
            nativePaintContext.stroke();
          }
        }
        updateNativePaintControls();
      };
      const loadNativePaint = async () => {
        paintRecord = null;
        paintStrokes = [];
        paintRedo = [];
        paintReadOnly = false;
        paintDirty = false;
        try {
          paintRecord = await desktopStorage.getRecord(PAINT_RECORD_ID);
          if (!paintRecord) {
            renderNativePaint();
            setNativePaintStatus('New canvas. Draw, then save locally.');
            return;
          }
          const parsed = parseNativePaintState(paintRecord.payload);
          if (!parsed) {
            paintReadOnly = true;
            renderNativePaint();
            setNativePaintStatus('Saved Paint data is malformed. It was preserved and opened read-only.', 'bad');
            return;
          }
          paintStrokes = parsed;
          renderNativePaint();
          setNativePaintStatus('Saved Paint document loaded.', 'good');
        } catch (error) {
          paintReadOnly = true;
          renderNativePaint();
          setNativePaintStatus('PAINT LOAD FAILED / ' + String(error).slice(0, 130), 'bad');
        }
      };
      const saveNativePaint = async (): Promise<boolean> => {
        if (!paintDirty) return true;
        if (paintReadOnly) return false;
        try {
          const payload = JSON.parse(JSON.stringify({
            format: PAINT_DOCUMENT_FORMAT,
            version: 1,
            strokes: paintStrokes,
          })) as JsonValue;
          const saved = await desktopStorage.compareAndPut(
            PAINT_RECORD_ID,
            paintRecord?.updatedAt ?? null,
            payload,
          );
          if (!saved) {
            paintReadOnly = true;
            setNativePaintStatus('Paint changed in another tab. The newer document was preserved; reload before editing.', 'bad');
            updateNativePaintControls();
            return false;
          }
          paintRecord = saved;
          paintDirty = false;
          setNativePaintStatus('PAINT SAVED LOCALLY.', 'good');
          updateNativePaintControls();
          return true;
        } catch (error) {
          setNativePaintStatus('PAINT SAVE FAILED / ' + String(error).slice(0, 130), 'bad');
          return false;
        }
      };
      const nativePaintPoint = (event: PointerEvent): NativePaintPoint => {
        const bounds = nativePaintCanvas.getBoundingClientRect();
        return {
          x: Math.max(0, Math.min(PAINT_CANVAS_WIDTH, (event.clientX - bounds.left) * PAINT_CANVAS_WIDTH / Math.max(1, bounds.width))),
          y: Math.max(0, Math.min(PAINT_CANVAS_HEIGHT, (event.clientY - bounds.top) * PAINT_CANVAS_HEIGHT / Math.max(1, bounds.height))),
        };
      };
      const onNativePaintPointerDown = (event: PointerEvent) => {
        if (activeNativeProgram !== 'paint' || paintReadOnly || event.button !== 0 || paintPointerId !== null) return;
        if (paintStrokes.length >= MAX_PAINT_STROKES || countNativePaintPoints() >= MAX_PAINT_POINTS) {
          setNativePaintStatus('Canvas limit reached. Undo a stroke before drawing more.', 'bad');
          return;
        }
        event.preventDefault();
        paintPointerId = event.pointerId;
        activePaintStroke = {
          color: nativePaintColor.value,
          size: Math.max(1, Math.min(48, Number(nativePaintSize.value) || 6)),
          points: [nativePaintPoint(event)],
        };
        paintStrokes.push(activePaintStroke);
        paintRedo = [];
        try { nativePaintCanvas.setPointerCapture(event.pointerId); } catch { /* pointer may have ended */ }
        paintDirty = true;
        renderNativePaint();
        setNativePaintStatus('Drawing. Save to keep this document on this device.');
      };
      const onNativePaintPointerMove = (event: PointerEvent) => {
        if (paintPointerId !== event.pointerId || !activePaintStroke) return;
        const point = nativePaintPoint(event);
        const previous = activePaintStroke.points[activePaintStroke.points.length - 1];
        if (!previous || Math.hypot(point.x - previous.x, point.y - previous.y) < 1.5) return;
        if (countNativePaintPoints() >= MAX_PAINT_POINTS ||
            activePaintStroke.points.length >= MAX_PAINT_POINTS_PER_STROKE) {
          setNativePaintStatus('Point limit reached. Save or undo before drawing more.', 'bad');
          return;
        }
        activePaintStroke.points.push(point);
        renderNativePaint();
      };
      const finishNativePaintStroke = (event: PointerEvent) => {
        if (paintPointerId !== event.pointerId || !activePaintStroke) return;
        paintPointerId = null;
        activePaintStroke = null;
        try {
          if (nativePaintCanvas.hasPointerCapture(event.pointerId)) nativePaintCanvas.releasePointerCapture(event.pointerId);
        } catch { /* pointer capture may already have been released */ }
        paintDirty = true;
        renderNativePaint();
        setNativePaintStatus('Drawing updated. Save to keep it on this device.');
      };
      const onNativePaintPointerUp = (event: PointerEvent) => finishNativePaintStroke(event);
      const onNativePaintPointerCancel = (event: PointerEvent) => finishNativePaintStroke(event);
      const exportNativePaint = () => {
        if (!paintStrokes.length) {
          setNativePaintStatus('There is no drawing to export.');
          return;
        }
        nativePaintCanvas.toBlob(blob => {
          if (!blob) {
            setNativePaintStatus('PNG EXPORT FAILED.', 'bad');
            return;
          }
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'doors98-paint.png';
          document.body.append(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1200);
          setNativePaintStatus('PNG EXPORT READY.', 'good');
        }, 'image/png');
      };

      let stickyNoteReadOnly = false;
      const applyNativeStickyColor = () => {
        const colors: Record<string, string> = {
          yellow: '#fff2b8', pink: '#ffe0e8', blue: '#dcecff', green: '#ddf5df',
        };
        nativeStickyText.style.backgroundColor = colors[nativeStickyColor.value] ?? '#fff2b8';
        nativeStickyText.style.color = '#252525';
      };
      const setNativeStickyStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        nativeStickyStatus.textContent = message;
        nativeStickyStatus.dataset.tone = tone;
      };
      const loadNativeStickyNote = async () => {
        stickyNoteReadOnly = false;
        nativeStickyTitle.disabled = true;
        nativeStickyColor.disabled = true;
        nativeStickyText.disabled = true;
        setNativeStickyStatus('Loading saved note...');
        try {
          stickyNoteRecord = await desktopStorage.getRecord(STICKY_NOTE_RECORD_ID);
          const stored = stickyNoteRecord?.payload;
          if (stored === null || stored === undefined) {
            stickyNoteDirty = false;
            nativeStickyTitle.value = '';
            nativeStickyColor.value = 'yellow';
            nativeStickyText.value = '';
            setNativeStickyStatus('No saved note yet.');
            return;
          }
          if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
            stickyNoteReadOnly = true;
            setNativeStickyStatus('Saved note is malformed and was preserved unchanged. Editing is locked.', 'bad');
            return;
          }
          const record = stored as Record<string, unknown>;
          if (record.format !== STICKY_NOTE_FORMAT || record.version !== 1 ||
              typeof record.title !== 'string' || record.title.length > 80 ||
              typeof record.text !== 'string' || record.text.length > MAX_STICKY_NOTE_TEXT ||
              !['yellow', 'pink', 'blue', 'green'].includes(String(record.color)) ||
              typeof record.updatedAt !== 'string' || !Number.isFinite(Date.parse(record.updatedAt))) {
            stickyNoteReadOnly = true;
            setNativeStickyStatus('Saved note is invalid and was preserved unchanged. Editing is locked.', 'bad');
            return;
          }
          nativeStickyTitle.value = record.title;
          nativeStickyColor.value = String(record.color);
          nativeStickyText.value = record.text;
          applyNativeStickyColor();
          stickyNoteDirty = false;
          setNativeStickyStatus('Saved note loaded.', 'good');
        } catch (error) {
          stickyNoteReadOnly = true;
          setNativeStickyStatus('LOAD FAILED / ' + String(error).slice(0, 120) + ' / editing locked', 'bad');
        } finally {
          nativeStickyTitle.disabled = stickyNoteReadOnly;
          nativeStickyColor.disabled = stickyNoteReadOnly;
          nativeStickyText.disabled = stickyNoteReadOnly;
        }
      };
      const saveNativeStickyNote = async () => {
        if (stickyNoteReadOnly || nativeStickyTitle.disabled || nativeStickyText.disabled || !stickyNoteDirty) return;
        const record = {
          format: STICKY_NOTE_FORMAT,
          version: 1,
          title: nativeStickyTitle.value.slice(0, 80),
          text: nativeStickyText.value.slice(0, MAX_STICKY_NOTE_TEXT),
          color: ['yellow', 'pink', 'blue', 'green'].includes(nativeStickyColor.value) ? nativeStickyColor.value : 'yellow',
          updatedAt: new Date().toISOString(),
        };
        try {
          const savedRecord = await desktopStorage.compareAndPut(
            STICKY_NOTE_RECORD_ID,
            stickyNoteRecord?.updatedAt ?? null,
            record,
          );
          if (!savedRecord) {
            throw new Error('Another tab changed this note. Reopen Sticky Notes before saving again.');
          }
          stickyNoteRecord = savedRecord;
          const saved = await desktopStorage.get(STICKY_NOTE_RECORD_ID) as Record<string, unknown> | null;
          if (!saved || saved.format !== STICKY_NOTE_FORMAT || saved.version !== 1 ||
              saved.title !== record.title || saved.text !== record.text || saved.color !== record.color ||
              saved.updatedAt !== record.updatedAt) throw new Error('Saved note read-back did not match.');
          stickyNoteDirty = false;
          setNativeStickyStatus('NOTE SAVED AND VERIFIED LOCALLY.', 'good');
        } catch (error) {
          setNativeStickyStatus('SAVE FAILED / ' + String(error).slice(0, 120), 'bad');
        }
      };
      const onNativeStickyInput = () => {
        if (stickyNoteReadOnly) return;
        stickyNoteDirty = true;
        applyNativeStickyColor();
        setNativeStickyStatus('Unsaved changes.');
      };
      const loadNativeNotes = async () => {
        if (notesLoading) return;
        notesLoading = true;
        nativeNotesText.disabled = true;
        nativeNotesText.setAttribute('aria-busy', 'true');
        setNativeNotesStatus('Loading saved notes…');
        try {
          const stored = await desktopStorage.get('native-notes');
          if (stored === null || stored === undefined) {
            nativeNotesText.value = '';
            notesDirty = false;
            setNativeNotesStatus('No saved notes yet.');
            return;
          }
          const storedRecord = stored as Record<string, unknown>;
          const storedText = storedRecord.text;
          if (!stored || typeof stored !== 'object' || Array.isArray(stored) ||
              typeof storedText !== 'string' || storedText.length > 12000) {
            setNativeNotesStatus('Saved note record is malformed. It was preserved without changes.', 'bad');
            return;
          }
          nativeNotesText.value = storedText;
          notesDirty = false;
          setNativeNotesStatus('Saved notes loaded.', 'good');
        } catch (error) {
          setNativeNotesStatus('NOTES LOAD FAILED / ' + String(error).slice(0, 120), 'bad');
        } finally {
          notesLoading = false;
          nativeNotesText.disabled = false;
          nativeNotesText.removeAttribute('aria-busy');
        }
      };
      const saveNativeNotes = async () => {
        if (!notesDirty) return;
        try {
          await desktopStorage.put('native-notes', {
            version: 1,
            text: nativeNotesText.value.slice(0, 12000),
            updatedAt: new Date().toISOString(),
          });
          notesDirty = false;
          setNativeNotesStatus('NOTES SAVED LOCALLY.', 'good');
        } catch (error) {
          setNativeNotesStatus('SAVE FAILED / ' + String(error).slice(0, 120), 'bad');
        }
      };
      const onNativeNotesInput = () => {
        if (notesLoading || nativeNotesText.disabled) return;
        notesDirty = true;
        setNativeNotesStatus('Unsaved changes.');
      };


      const setNativeAddressStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        nativeAddressStatus.textContent = message;
        nativeAddressStatus.dataset.tone = tone;
      };
      const setNativeAddressControls = () => {
        const disabled = addressBookReadOnly || addressBookLoading || addressBookBusy;
        [nativeAddressName, nativeAddressEmail, nativeAddressPhone, nativeAddressCompany, nativeAddressNotes]
          .forEach(field => { field.disabled = disabled; });
        nativeAddressSave.disabled = disabled;
        nativeAddressNew.disabled = addressBookLoading || addressBookBusy;
        nativeAddressDelete.disabled = disabled || !addressBookSelectedId;
        nativeAddressSave.textContent = addressBookSelectedId ? 'UPDATE CONTACT' : 'SAVE CONTACT';
      };
      const renderNativeAddressBook = () => {
        const query = nativeAddressSearch.value.trim().toLocaleLowerCase();
        const filtered = addressBookContacts.filter(contact =>
          [contact.name, contact.email, contact.phone, contact.company, contact.notes]
            .some(value => value.toLocaleLowerCase().includes(query)));
        nativeAddressList.replaceChildren();
        for (const contact of filtered) {
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.nativeAddressSelect = contact.id;
          button.setAttribute('aria-pressed', String(contact.id === addressBookSelectedId));
          button.className = 'd98-address-contact';
          const name = document.createElement('strong');
          name.textContent = contact.name;
          const detail = document.createElement('small');
          detail.textContent = [contact.company, contact.email, contact.phone].filter(Boolean).join(' · ') || 'NO EXTRA DETAILS';
          button.append(name, detail);
          nativeAddressList.append(button);
        }
        if (!filtered.length) {
          const empty = document.createElement('p');
          empty.className = 'd98-address-empty';
          empty.textContent = addressBookContacts.length ? 'No contacts match this search.' : 'No contacts saved yet.';
          nativeAddressList.append(empty);
        }
        nativeAddressCount.textContent = filtered.length + ' shown / ' + addressBookContacts.length + ' saved';
        setNativeAddressControls();
      };
      const fillNativeAddressForm = (contact: NativeAddressContact | null) => {
        addressBookSelectedId = contact?.id || null;
        nativeAddressName.value = contact?.name || '';
        nativeAddressEmail.value = contact?.email || '';
        nativeAddressPhone.value = contact?.phone || '';
        nativeAddressCompany.value = contact?.company || '';
        nativeAddressNotes.value = contact?.notes || '';
        addressBookDirty = false;
        renderNativeAddressBook();
      };
      const loadNativeAddressBook = async () => {
        if (addressBookLoading) return;
        if (addressBookLoaded) {
          renderNativeAddressBook();
          setNativeAddressStatus(addressBookContacts.length + ' contact(s) loaded from this browser.', addressBookContacts.length ? 'good' : 'normal');
          return;
        }
        addressBookLoading = true;
        setNativeAddressControls();
        setNativeAddressStatus('Loading locally saved contacts…');
        try {
          const record = await desktopStorage.getRecord(ADDRESS_BOOK_RECORD_ID);
          addressBookRecord = record;
          if (!record) {
            addressBookContacts = [];
            addressBookReadOnly = false;
            setNativeAddressStatus('No contacts saved yet. Add a contact to begin.');
          } else {
            const parsed = parseNativeAddressBook(record.payload);
            if (!parsed) {
              addressBookContacts = [];
              addressBookReadOnly = true;
              setNativeAddressStatus('Saved address book is malformed. Existing data was preserved read-only.', 'bad');
            } else {
              addressBookContacts = parsed;
              addressBookReadOnly = false;
              setNativeAddressStatus(parsed.length + ' contact(s) loaded from this browser.', 'good');
            }
          }
          addressBookSelectedId = null;
          nativeAddressForm.reset();
          addressBookDirty = false;
          addressBookLoaded = true;
        } catch (error) {
          addressBookReadOnly = true;
          setNativeAddressStatus('ADDRESS BOOK LOAD FAILED / ' + String(error).slice(0, 150) + '. Existing data was not changed.', 'bad');
        } finally {
          addressBookLoading = false;
          setNativeAddressControls();
          renderNativeAddressBook();
        }
      };
      const onNativeAddressInput = () => {
        if (addressBookLoading || addressBookReadOnly || addressBookBusy) return;
        addressBookDirty = true;
        setNativeAddressStatus('Unsaved contact changes. Save to keep them in this browser.');
        setNativeAddressControls();
      };
      const saveNativeAddressContact = async () => {
        if (addressBookBusy || addressBookReadOnly || !addressBookDirty) return;
        const name = nativeAddressName.value.trim();
        const email = nativeAddressEmail.value.trim();
        const phone = nativeAddressPhone.value.trim();
        const company = nativeAddressCompany.value.trim();
        const notes = nativeAddressNotes.value;
        if (!name) {
          setNativeAddressStatus('A contact name is required.', 'bad');
          nativeAddressName.focus();
          return;
        }
        if (name.length > 120 || email.length > 254 || phone.length > 60 || company.length > 120 || notes.length > 1600) {
          setNativeAddressStatus('One or more fields exceed their length limit.', 'bad');
          return;
        }
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          setNativeAddressStatus('Enter a valid email address or leave it blank.', 'bad');
          nativeAddressEmail.focus();
          return;
        }
        const existing = addressBookContacts.find(item => item.id === addressBookSelectedId);
        if (!existing && addressBookContacts.length >= MAX_ADDRESS_BOOK_CONTACTS) {
          setNativeAddressStatus('Address Book is full. The limit is 500 contacts.', 'bad');
          return;
        }
        const now = new Date().toISOString();
        const contact: NativeAddressContact = {
          id: existing?.id || ('address-' + crypto.randomUUID().replace(/-/g, '')),
          name, email, phone, company, notes,
          createdAt: existing?.createdAt || now,
          updatedAt: now,
        };
        const nextContacts = existing
          ? addressBookContacts.map(item => item.id === contact.id ? contact : item)
          : [...addressBookContacts, contact];
        addressBookBusy = true;
        setNativeAddressControls();
        try {
          const saved = await desktopStorage.compareAndPut(ADDRESS_BOOK_RECORD_ID, addressBookRecord?.updatedAt ?? null, {
            format: ADDRESS_BOOK_FORMAT,
            version: 1,
            contacts: nextContacts.map(item => ({
              id: item.id, name: item.name, email: item.email, phone: item.phone,
              company: item.company, notes: item.notes, createdAt: item.createdAt, updatedAt: item.updatedAt,
            })),
          });
          if (!saved) {
            setNativeAddressStatus('Another tab changed the Address Book. Your edits remain here; reopen the program before saving again.', 'bad');
            return;
          }
          addressBookRecord = saved;
          addressBookContacts = nextContacts;
          addressBookSelectedId = contact.id;
          addressBookDirty = false;
          nativeAddressForm.reset();
          nativeAddressName.value = contact.name;
          nativeAddressEmail.value = contact.email;
          nativeAddressPhone.value = contact.phone;
          nativeAddressCompany.value = contact.company;
          nativeAddressNotes.value = contact.notes;
          setNativeAddressStatus('CONTACT SAVED LOCALLY. No contact data was uploaded or synced.', 'good');
        } catch (error) {
          setNativeAddressStatus('CONTACT SAVE FAILED / ' + String(error).slice(0, 150) + '. Existing contacts were preserved.', 'bad');
        } finally {
          addressBookBusy = false;
          renderNativeAddressBook();
        }
      };
      const onNativeAddressSubmit = (event: Event) => {
        event.preventDefault();
        void saveNativeAddressContact();
      };
      const startNativeAddressContact = () => {
        if (addressBookReadOnly || addressBookBusy) return;
        if (addressBookDirty && !window.confirm('Discard the unsaved contact edits?')) return;
        fillNativeAddressForm(null);
        setNativeAddressStatus('New contact. Save when the details are ready.');
      };
      const deleteNativeAddressContact = async () => {
        if (addressBookBusy || addressBookReadOnly || !addressBookSelectedId) return;
        const selected = addressBookContacts.find(item => item.id === addressBookSelectedId);
        if (!selected || !window.confirm('Delete ' + selected.name + ' from this browser? This cannot be undone.')) return;
        const nextContacts = addressBookContacts.filter(item => item.id !== selected.id);
        addressBookBusy = true;
        setNativeAddressControls();
        try {
          const saved = await desktopStorage.compareAndPut(ADDRESS_BOOK_RECORD_ID, addressBookRecord?.updatedAt ?? null, {
            format: ADDRESS_BOOK_FORMAT,
            version: 1,
            contacts: nextContacts.map(item => ({
              id: item.id, name: item.name, email: item.email, phone: item.phone,
              company: item.company, notes: item.notes, createdAt: item.createdAt, updatedAt: item.updatedAt,
            })),
          });
          if (!saved) {
            setNativeAddressStatus('Another tab changed the Address Book. The selected contact was not deleted.', 'bad');
            return;
          }
          addressBookRecord = saved;
          addressBookContacts = nextContacts;
          fillNativeAddressForm(null);
          setNativeAddressStatus('CONTACT DELETED FROM THIS BROWSER.', 'good');
        } catch (error) {
          setNativeAddressStatus('CONTACT DELETE FAILED / ' + String(error).slice(0, 150) + '. Existing contacts were preserved.', 'bad');
        } finally {
          addressBookBusy = false;
          renderNativeAddressBook();
        }
      };
      const onNativeAddressClick = async (event: Event) => {
        const element = event.target instanceof Element ? event.target : null;
        const select = element?.closest<HTMLButtonElement>('[data-native-address-select]');
        if (select && nativeAddressList.contains(select)) {
          if (addressBookDirty && !window.confirm('Discard the unsaved contact edits?')) return true;
          const contact = addressBookContacts.find(item => item.id === select.dataset.nativeAddressSelect);
          if (contact) {
            fillNativeAddressForm(contact);
            setNativeAddressStatus('Editing ' + contact.name + '. Save to keep changes.');
          }
          return true;
        }
        const action = element?.closest<HTMLButtonElement>('[data-native-address-action]');
        if (action && nativeProgramPanel.contains(action)) {
          if (action.dataset.nativeAddressAction === 'new') startNativeAddressContact();
          else if (action.dataset.nativeAddressAction === 'delete') await deleteNativeAddressContact();
          return true;
        }
        return false;
      };
      const onNativeAddressSearchInput = () => renderNativeAddressBook();


      type NativeUfdKind = 'native' | 'wasm' | 'source' | 'media' | 'archive' | 'data';
      type NativeUfdPreviewKind = 'text' | 'image' | 'audio' | 'video' | 'none';
      type NativeUfdInspection = { kind: NativeUfdKind; format: string; platform: string; preview: NativeUfdPreviewKind; previewMime: string; signature: string };
      const UFD_TEXT_PREVIEW_LIMIT = 256 * 1024;
      const UFD_MEDIA_PREVIEW_LIMIT = 40 * 1024 * 1024;
      const releaseNativeUfdPreview = () => {
        if (nativeUfdPreviewUrl) URL.revokeObjectURL(nativeUfdPreviewUrl);
        nativeUfdPreviewUrl = null;
        nativeUfdPreview.replaceChildren();
      };
      const nativeUfdItems = () => [
        ...keyRingState.files.map(file => ({ file, returned: false })),
        ...keyRingState.returned.map(file => ({ file, returned: true })),
      ];
      const nativeUfdIsImage = (file: KeyRingFile): boolean => {
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        return /^image\//i.test(file.mimeType) ||
          ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp'].includes(ext);
      };
      const nativeUfdIsAudio = (file: KeyRingFile): boolean => {
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        return /^audio\//i.test(file.mimeType) ||
          ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'].includes(ext);
      };
      const nativeUfdQuickKind = (file: KeyRingFile): NativeUfdKind => {
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        const mime = file.mimeType.toLowerCase();
        if (['exe','dll','sys','com','msi','msix','appx','apk','aab','ipa','dmg','elf','so','dylib'].includes(ext)) return 'native';
        if (ext === 'wasm' || mime === 'application/wasm') return 'wasm';
        if (['zip','7z','rar','tar','gz','bz2','xz','zst','iso','pkg','deb','rpm','curioapp'].includes(ext)) return 'archive';
        if (/^(image|audio|video)\//.test(mime) || ['png','jpg','jpeg','gif','webp','avif','bmp','mp3','wav','ogg','m4a','mp4','webm','mov'].includes(ext)) return 'media';
        if (isTextKey(file.mimeType, file.name) || ['ts','tsx','jsx','mjs','c','h','cpp','rs','go','py','sh','sql','toml','ini'].includes(ext)) return 'source';
        return 'data';
      };
      const classifyNativeUfd = (file: KeyRingFile, header: Uint8Array): NativeUfdInspection => {
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        const mime = file.mimeType.toLowerCase();
        const starts = (...bytes: number[]) => bytes.every((value, index) => header[index] === value);
        const ascii = (start: number, length: number) => String.fromCharCode(...header.slice(start, start + length));
        const signature = header.length ? Array.from(header.slice(0, 16), value => value.toString(16).padStart(2, '0')).join(' ').toUpperCase() : 'EMPTY FILE';
        const nativeExtension = ['exe','dll','sys','com','msi','msix','appx','appxbundle','apk','aab','ipa','dmg','pkg','deb','rpm','so','dylib'];
        const sourceExtension = ['txt','md','csv','tsv','json','xml','yaml','yml','ini','log','css','js','mjs','cjs','ts','tsx','jsx','html','htm','svg','py','sh','sql','toml','c','h','cpp','rs','go','java','php','rb','ps1'];
        const archiveExtension = ['zip','7z','rar','tar','gz','bz2','xz','zst','iso','whl','jar','curioapp'];
        let kind: NativeUfdKind = 'data';
        let format = mime || (ext ? ext.toUpperCase() + ' data' : 'Unknown binary data');
        let platform = 'Browser-safe data';
        let preview: NativeUfdPreviewKind = 'none';
        let previewMime = mime;
        const isWasm = starts(0x00,0x61,0x73,0x6d);
        const isElf = starts(0x7f,0x45,0x4c,0x46);
        const isMachO = starts(0xfe,0xed,0xfa,0xce) || starts(0xce,0xfa,0xed,0xfe) || starts(0xfe,0xed,0xfa,0xcf) || starts(0xcf,0xfa,0xed,0xfe) || starts(0xca,0xfe,0xba,0xbe);
        const isMz = starts(0x4d,0x5a);
        const isPng = starts(0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a);
        const isJpeg = starts(0xff,0xd8,0xff);
        const isGif = ascii(0,6) === 'GIF87a' || ascii(0,6) === 'GIF89a';
        const isWebp = ascii(0,4) === 'RIFF' && ascii(8,4) === 'WEBP';
        const isPdf = ascii(0,5) === '%PDF-';
        const isZip = starts(0x50,0x4b,0x03,0x04) || starts(0x50,0x4b,0x05,0x06) || starts(0x50,0x4b,0x07,0x08);
        const isGzip = starts(0x1f,0x8b);
        const is7z = starts(0x37,0x7a,0xbc,0xaf,0x27,0x1c);
        const isRar = starts(0x52,0x61,0x72,0x21,0x1a,0x07);
        const isOgg = ascii(0,4) === 'OggS';
        const isWav = ascii(0,4) === 'RIFF' && ascii(8,4) === 'WAVE';
        const isMp4 = ascii(4,4) === 'ftyp';
        const isMp3 = ascii(0,3) === 'ID3' || starts(0xff,0xfb) || starts(0xff,0xf3) || starts(0xff,0xf2);
        const isSqlite = ascii(0,16) === 'SQLite format 3\u0000';
        if (isWasm || ext === 'wasm' || mime === 'application/wasm') {
          kind = 'wasm'; format = 'WebAssembly module'; platform = 'Portable WebAssembly / inspection only';
        } else if (isMz || isElf || isMachO || nativeExtension.includes(ext)) {
          kind = 'native';
          format = isElf ? 'ELF executable / shared object' : isMachO ? 'Mach-O / Apple binary' : isMz ? 'MZ / DOS or Windows executable' : ext.toUpperCase() + ' native package';
          platform = isElf ? 'Linux / Unix / inspection only' : isMachO ? 'macOS / Apple / inspection only' : 'Windows / DOS / native package / inspection only';
        } else if (isPng || isJpeg || isGif || isWebp || (mime.startsWith('image/') && mime !== 'image/svg+xml') || ['png','jpg','jpeg','gif','webp','avif','bmp'].includes(ext)) {
          kind = 'media';
          const types: Record<string,string> = { png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', gif:'image/gif', webp:'image/webp', avif:'image/avif', bmp:'image/bmp' };
          previewMime = mime.startsWith('image/') ? mime : (types[ext] || 'application/octet-stream');
          format = isPng ? 'PNG image' : isJpeg ? 'JPEG image' : isGif ? 'GIF image' : isWebp ? 'WebP image' : previewMime;
          preview = 'image'; platform = 'Browser media preview';
        } else if (isWav || isOgg || isMp3 || mime.startsWith('audio/') || ['mp3','wav','ogg','m4a','aac','flac'].includes(ext)) {
          kind = 'media';
          const types: Record<string,string> = { mp3:'audio/mpeg', wav:'audio/wav', ogg:'audio/ogg', m4a:'audio/mp4', aac:'audio/aac', flac:'audio/flac' };
          previewMime = mime.startsWith('audio/') ? mime : (types[ext] || 'application/octet-stream');
          format = isWav ? 'WAVE audio' : isOgg ? 'Ogg audio / media' : isMp3 ? 'MP3 audio' : previewMime;
          preview = 'audio'; platform = 'Browser media preview';
        } else if (isMp4 || mime.startsWith('video/') || ['mp4','webm','mov','m4v','ogv'].includes(ext)) {
          kind = 'media';
          const types: Record<string,string> = { mp4:'video/mp4', webm:'video/webm', mov:'video/quicktime', m4v:'video/x-m4v', ogv:'video/ogg' };
          previewMime = mime.startsWith('video/') ? mime : (types[ext] || 'application/octet-stream');
          format = isMp4 ? 'ISO Base Media / MP4 video' : previewMime;
          preview = 'video'; platform = 'Browser media preview';
        } else if (isPdf || mime === 'application/pdf' || ext === 'pdf') {
          kind = 'data'; format = 'PDF document'; platform = 'Document / export for viewing';
        } else if (isZip || isGzip || is7z || isRar || archiveExtension.includes(ext)) {
          kind = 'archive'; format = isZip ? 'ZIP / OOXML archive' : isGzip ? 'GZIP archive' : is7z ? '7-Zip archive' : isRar ? 'RAR archive' : ext.toUpperCase() + ' archive';
        } else if (isSqlite) {
          kind = 'data'; format = 'SQLite database'; platform = 'Structured data / not executed';
        } else if (isTextKey(file.mimeType,file.name) || sourceExtension.includes(ext)) {
          kind = 'source'; format = (ext ? ext.toUpperCase() : 'Plain text') + ' source / document'; preview = 'text';
        } else if (ext === 'svg' || mime === 'image/svg+xml') {
          kind = 'source'; format = 'SVG XML source'; preview = 'text';
        }
        return { kind, format, platform, preview, previewMime, signature };
      };
      const renderNativeUfdList = () => {
        const all = nativeUfdItems();
        const query = nativeUfdSearch.value.trim().toLocaleLowerCase();
        const filter = nativeUfdFilter.value;
        const visible = all.filter(item => {
          const file = item.file;
          const matchesKind = filter === 'image'
            ? nativeUfdIsImage(file)
            : filter === 'audio'
              ? nativeUfdIsAudio(file)
              : filter === 'all' || nativeUfdQuickKind(file) === filter;
          const roomName = doors98ProgramsData.rooms.find(room => room.id === file.roomId)?.title || file.roomId;
          const searchable = [file.name,file.mimeType,file.roomId,roomName,file.id,item.returned ? 'key return' : 'active'].join(' ').toLocaleLowerCase();
          return matchesKind && (!query || searchable.includes(query));
        }).sort((a,b) => a.file.name.localeCompare(b.file.name));
        const nodes: HTMLElement[] = [];
        for (const item of visible) {
          const button = document.createElement('button');
          button.type = 'button'; button.className = 'd98-ufd-item';
          button.dataset.nativeUfdSelect = item.file.id;
          button.dataset.nativeUfdReturned = String(item.returned);
          button.setAttribute('aria-pressed',String(item.file.id === nativeUfdSelectedId));
          const name = document.createElement('strong'); name.textContent = item.file.name;
          const meta = document.createElement('small');
          meta.textContent = nativeUfdQuickKind(item.file).toUpperCase() + ' · ' + formatKeyBytes(item.file.sizeBytes) + ' · ' + (item.returned ? 'KEY RETURN' : 'ACTIVE KEY');
          button.append(name,meta); nodes.push(button);
        }
        if (!nodes.length) {
          const empty = document.createElement('p'); empty.className = 'd98-ufd-empty';
          empty.textContent = all.length ? 'No keys match this search or file-type filter.' : 'No C: keys yet. Import a file through Key Ring to inspect it here.';
          nodes.push(empty);
        }
        nativeUfdList.replaceChildren(...nodes);
        nativeUfdCount.textContent = visible.length + ' MATCHING / ' + all.length + ' ACTIVE + RETURNED KEYS';
      };
      const addNativeUfdDetail = (list: HTMLElement,label: string,value: string) => {
        const row = document.createElement('div'), term = document.createElement('dt'), detail = document.createElement('dd');
        term.textContent = label; detail.textContent = value; row.append(term,detail); list.append(row);
      };
      const selectNativeUfdFile = async (id: string) => {
        const file = nativeUfdItems().find(item => item.file.id === id)?.file;
        if (!file) return;
        nativeUfdSelectedId = id;
        const token = ++nativeUfdSelectionToken;
        releaseNativeUfdPreview(); renderNativeUfdList(); nativeUfdDetails.replaceChildren();
        const loading = document.createElement('p'); loading.className = 'd98-ufd-empty';
        loading.textContent = 'READING AND VERIFYING THE STORED FILE…'; nativeUfdDetails.append(loading);
        nativeUfdStatus.textContent = 'Reading through the Doors98 owner-scoped OPFS reference.';
        nativeUfdStatus.dataset.tone = 'normal';
        try {
          const blob = await doors98AssetStore.get(DOORS98_ASSET_CONTRACT,file.asset);
          if (blob.size !== file.sizeBytes) throw new Error('Stored byte length does not match the Key Ring record.');
          const header = new Uint8Array(await blob.slice(0,4096).arrayBuffer());
          const info = classifyNativeUfd(file,header);
          if (disposed || token !== nativeUfdSelectionToken || !nativeProgramPanel.contains(nativeUfdDetails)) return;
          const head = document.createElement('header'); head.className = 'd98-ufd-detail-head';
          const identity = document.createElement('div'), name = document.createElement('strong'), format = document.createElement('small');
          name.textContent = file.name; format.textContent = info.format; identity.append(name,format); head.append(identity);
          const details = document.createElement('dl'); details.className = 'd98-ufd-meta';
          const roomName = doors98ProgramsData.rooms.find(room => room.id === file.roomId)?.title || file.roomId;
          addNativeUfdDetail(details,'FILE ID',file.id);
          addNativeUfdDetail(details,'LOCATION',roomName);
          addNativeUfdDetail(details,'KEY STATUS',keyRingState.returned.some(item => item.id === file.id) ? 'RETURNED / RESTORABLE' : 'ACTIVE');
          addNativeUfdDetail(details,'SIZE',file.sizeBytes.toLocaleString() + ' bytes (' + formatKeyBytes(file.sizeBytes) + ')');
          addNativeUfdDetail(details,'MIME TYPE',file.mimeType || 'application/octet-stream');
          addNativeUfdDetail(details,'FILE TYPE',info.kind.toUpperCase());
          addNativeUfdDetail(details,'SIGNATURE / FIRST 16 BYTES',info.signature);
          addNativeUfdDetail(details,'PLATFORM / ROUTE',info.platform);
          addNativeUfdDetail(details,'SHA-256',file.asset.sha256);
          const warning = document.createElement('p'); warning.className = 'd98-ufd-warning';
          warning.textContent = info.kind === 'native'
            ? 'NATIVE APPLICATION / INSPECTION ONLY. A browser page cannot execute host operating-system files. Export a verified copy to use it with the computer’s own operating system.'
            : info.kind === 'wasm'
              ? 'WEBASSEMBLY MODULE / INSPECTION ONLY. This File Desk never executes imported modules or package files.'
              : 'READ-ONLY INSPECTION. File bytes are read from the owner-scoped, SHA-256 verified Key Ring asset. No source file is modified.';
          const exportButton = document.createElement('button');
          exportButton.type = 'button'; exportButton.className = 'd98-ufd-export';
          exportButton.dataset.nativeUfdAction = 'export'; exportButton.dataset.nativeUfdExport = 'true'; exportButton.dataset.keyId = file.id;
          exportButton.textContent = 'EXPORT VERIFIED ORIGINAL';
          nativeUfdDetails.replaceChildren(head,warning,details,exportButton);
          if (info.preview === 'text') {
            if (blob.size > UFD_TEXT_PREVIEW_LIMIT) {
              const note = document.createElement('p'); note.className = 'd98-ufd-empty';
              note.textContent = 'Text preview is limited to ' + formatKeyBytes(UFD_TEXT_PREVIEW_LIMIT) + '. Export the original for full contents.';
              nativeUfdPreview.append(note);
            } else {
              const pre = document.createElement('pre'); pre.className = 'd98-ufd-text-preview';
              pre.textContent = await blob.text();
              if (token !== nativeUfdSelectionToken) return;
              nativeUfdPreview.append(pre);
            }
          } else if (info.preview !== 'none') {
            if (blob.size > UFD_MEDIA_PREVIEW_LIMIT) {
              const note = document.createElement('p'); note.className = 'd98-ufd-empty';
              note.textContent = 'Media preview is limited to ' + formatKeyBytes(UFD_MEDIA_PREVIEW_LIMIT) + '. Export the original to inspect the full file.';
              nativeUfdPreview.append(note);
            } else {
              const previewBlob = info.previewMime && info.previewMime !== blob.type ? new Blob([blob],{type:info.previewMime}) : blob;
              nativeUfdPreviewUrl = URL.createObjectURL(previewBlob);
              if (info.preview === 'image') {
                const image = document.createElement('img'); image.className = 'd98-ufd-media-preview';
                image.alt = 'Preview of ' + file.name; image.src = nativeUfdPreviewUrl; nativeUfdPreview.append(image);
              } else if (info.preview === 'audio') {
                const audio = document.createElement('audio'); audio.controls = true; audio.preload = 'none';
                audio.src = nativeUfdPreviewUrl; nativeUfdPreview.append(audio);
              } else if (info.preview === 'video') {
                const video = document.createElement('video'); video.controls = true; video.preload = 'metadata';
                video.playsInline = true; video.src = nativeUfdPreviewUrl; nativeUfdPreview.append(video);
              }
            }
          } else {
            const note = document.createElement('p'); note.className = 'd98-ufd-empty';
            note.textContent = 'No inline preview is provided for this format. Its signature and metadata are available above; export the verified original for a dedicated application.';
            nativeUfdPreview.append(note);
          }
          nativeUfdStatus.textContent = 'INSPECTION COMPLETE / ' + info.kind.toUpperCase() + ' / STORED BYTES SHA-256 VERIFIED.';
          nativeUfdStatus.dataset.tone = 'good';
        } catch (error) {
          if (token !== nativeUfdSelectionToken) return;
          nativeUfdDetails.replaceChildren();
          const failed = document.createElement('p'); failed.className = 'd98-ufd-warning';
          failed.textContent = 'FILE INSPECTION FAILED / ' + String(error).slice(0,180) + '. The Key Ring record and original asset were not changed.';
          nativeUfdDetails.append(failed);
          nativeUfdStatus.textContent = 'INSPECTION FAILED / ORIGINAL KEY PRESERVED.';
          nativeUfdStatus.dataset.tone = 'bad';
        }
      };
      const onNativeUfdSearch = () => renderNativeUfdList();
      const onNativeUfdClick = async (event: Event) => {
        const target = event.target instanceof Element ? event.target : null;
        const selected = target?.closest<HTMLButtonElement>('[data-native-ufd-select]');
        if (selected && nativeUfdList.contains(selected)) {
          await selectNativeUfdFile(selected.dataset.nativeUfdSelect || '');
          return true;
        }
        const action = target?.closest<HTMLButtonElement>('[data-native-ufd-action]');
        if (action && nativeProgramPanel.contains(action)) {
          if (action.dataset.nativeUfdAction === 'export') await downloadKey(action.dataset.keyId || '');
          return true;
        }
        return false;
      };


      const closeNativeProgram = async () => {
        if (activeNativeProgram === 'notes') await saveNativeNotes();
        if (activeNativeProgram === 'document-editor' && textWorkshopDirty) {
          await saveNativeTextDocumentCopy();
        }
        if (activeNativeProgram === 'sticky-notes') await saveNativeStickyNote();
        if (activeNativeProgram === 'address' && addressBookDirty && nativeAddressName.value.trim()) await saveNativeAddressContact();
        if (['universal-file-desk', 'image-viewer', 'audio-player'].includes(activeNativeProgram)) {
          nativeUfdSelectionToken += 1;
          releaseNativeUfdPreview();
        }
        if (activeNativeProgram === 'paint') await saveNativePaint();
        if (activeNativeProgram === 'snake') await snakeGame.close();
        if (activeNativeProgram === 'tile-2048') await numberMergeGame.close();
        if (activeNativeProgram === 'memory-match') await memoryMatchGame.close();
        if (activeNativeProgram === 'lights-out') await lightsOutGame.close();
        if (activeNativeProgram === 'tic-tac-toe') await ticTacToeGame.close();
        if (systemBatch.has(activeNativeProgram)) await systemBatch.close(activeNativeProgram);
        if (workbenchNextBatch.has(activeNativeProgram)) await workbenchNextBatch.close(activeNativeProgram);
        if (roomsBatch.has(activeNativeProgram)) await roomsBatch.close(activeNativeProgram);
        if (productivityBatch.has(activeNativeProgram)) await productivityBatch.close(activeNativeProgram);
        if (odditiesBatch.has(activeNativeProgram)) await odditiesBatch.close(activeNativeProgram);
        if (mediaBatch.has(activeNativeProgram)) await mediaBatch.close(activeNativeProgram);
        if (finalBatch.has(activeNativeProgram)) await finalBatch.close(activeNativeProgram);
        if (arcadeBatch.has(activeNativeProgram)) await arcadeBatch.close(activeNativeProgram);
        if (arcadeClassicsBatch.has(activeNativeProgram)) await arcadeClassicsBatch.close(activeNativeProgram);
        if (arcadeNextBatch.has(activeNativeProgram)) await arcadeNextBatch.close(activeNativeProgram);
        if (toolsBatch.has(activeNativeProgram)) await toolsBatch.close(activeNativeProgram);
        if (fileUtilityBatch.has(activeNativeProgram)) await fileUtilityBatch.close(activeNativeProgram);
        if (scienceLabsBatch.has(activeNativeProgram)) await scienceLabsBatch.close(activeNativeProgram);
        if (activeNativeProgram === 'virtual-pc') v86Room.close();
        if (clockInterval !== undefined) window.clearInterval(clockInterval);
        clockInterval = undefined;
        if (worldClockInterval !== undefined) window.clearInterval(worldClockInterval);
        worldClockInterval = undefined;
        stopTimerTicker();
        stopSystemMonitor();
        nativeProgramPanel.hidden = true;
        nativeProgramViews.forEach(view => { view.hidden = true; });
        activeNativeProgram = '';
      };

      const saveDesktopState = () => {
        saveQueue = saveQueue.then(async () => {
          await desktopStorage.put('desktop-state', {
            wallpaper,
            lastWorkspace: windowOpen || childSession ? 'sandbox-os' : null,
          });
        });
        return saveQueue;
      };
      const setWindowVisible = (visible: boolean) => {
        windowPanel.hidden = !visible;
        restoreButton.hidden = visible;
        windowOpen = visible;
      };
      const openSandbox = async () => {
        if (disposed) return;
        await closeNativeProgram();
        const requestedModule = root.dataset.requestedModule || '';
        if (requestedModule) sandboxRoot.dataset.requestedModule = requestedModule;
        startMenu.hidden = true;
        startButton.setAttribute('aria-expanded', 'false');
        setWindowVisible(true);
        if (childSession?.state === 'paused') {
          await childSession.resume();
        } else if (!childSession) {
          try {
            childSession = await childHost.mount(
              SANDBOX_MANIFEST,
              sandboxRoot,
              createSandboxWorkspaceModule(sandboxStorage),
              'doors98-hosted',
              context.navigate,
            );
          } catch (error) {
            setWindowVisible(false);
            setStatus(`SANDBOX COULD NOT OPEN / ${String(error).slice(0, 140)}`, 'bad');
            return;
          }
        }
        await saveDesktopState();
        setStatus('SANDBOX OPEN / HOSTED INSIDE DOORS98', 'good');
      };
      const closeSandbox = async () => {
        await childSession?.save();
        await childSession?.dispose();
        childSession = undefined;
        setWindowVisible(false);
        restoreButton.hidden = true;
        await saveDesktopState();
        setStatus('SANDBOX CLOSED / ITS SAVED DOCUMENTS REMAIN IN ITS OWN LIBRARY.');
      };
      const openNativeProgram = async (programId: string) => {
        if (!(['calculator', 'clock', 'world-clock', 'calendar', 'timer-desk', 'notes', 'address', 'universal-file-desk', 'unit-converter', 'text-toolkit', 'json-workbench', 'virtual-pc', 'system-monitor', 'paint', 'sticky-notes', 'image-viewer', 'audio-player', 'document-editor', 'mail', 'task-board', 'snake', 'tile-2048', 'memory-match', 'lights-out', 'tic-tac-toe', 'room-code', 'simon-sequence', 'reaction-test', 'whack-a-mole', 'connect-four', 'word-guess', 'math-rush', 'window-pairs', 'room-sweep', 'pong', 'breakout', 'minefield', 'sliding-puzzle', 'maze-runner', 'pyramid-solitaire', 'tetris', 'flappy-bell', 'match-three', 'space-invaders', 'asteroids-mini', 'doodle-hop', 'bubble-pop', 'base64-lab', 'url-toolkit', 'text-analyzer', 'date-calculator', 'html-entity-tool', 'ascii-studio', 'password-generator', 'colour-palette', 'contrast-checker', 'csv-cleaner', 'image-metadata', 'file-splitter', 'csv-analyzer', 'image-compressor', 'file-converter', 'scientific-calculator', 'colour-vision-lab', 'backup-verifier', 'clipboard-bridge', 'keyboard-map', 'pendulum-lab', 'orbit-desk', 'spectral-lab', 'molecule-desk', 'cellular-desk', 'probability-desk', 'signal-scope', 'weather-station', 'afterimage-lab', 'data-forge', 'checksum-lab', 'chart-room'].includes(programId) || systemBatch.has(programId) || workbenchNextBatch.has(programId) || roomsBatch.has(programId) || productivityBatch.has(programId) || odditiesBatch.has(programId) || mediaBatch.has(programId) || finalBatch.has(programId))) {
          setStatus('PROGRAM NOT AVAILABLE IN THE NATIVE 2.1 CATALOGUE.', 'bad');
          return;
        }
        await closeNativeProgram();
        if (windowOpen) await closeSandbox();
        currentRoomId = '';
        homePanels.forEach(panel => { panel.hidden = true; });
        roomView.hidden = true;
        keyRingPanel.hidden = true;
        downloadsPanel.hidden = true;
        nativeProgramPanel.hidden = false;
        startMenu.hidden = true;
        startButton.setAttribute('aria-expanded', 'false');
        const nativeViewId = programId === 'image-viewer' || programId === 'audio-player'
          ? 'universal-file-desk'
          : programId;
        nativeProgramViews.forEach(view => { view.hidden = view.dataset.nativeProgramView !== nativeViewId; });
        const program = doors98ProgramsData.programs.find(item => item.id === programId);
        nativeProgramTitle.textContent = program?.title || 'PROGRAM';
        activeNativeProgram = programId;
        if (programId === 'calculator') {
          calcCurrent = '0';
          calcAccumulator = null;
          calcOperator = null;
          calcAwaitingOperand = false;
          renderCalculator();
        } else if (programId === 'clock') {
          startClock();
        } else if (programId === 'world-clock') {
          startWorldClock();
        } else if (programId === 'calendar') {
          selectCalendarToday();
        } else if (programId === 'unit-converter') {
          populateConverterUnits();
          renderConverter();
        } else if (programId === 'text-toolkit') {
          updateTextStats();
        } else if (programId === 'json-workbench') {
          nativeJsonStatus.textContent = 'JSON is parsed as data only. It is never executed.';
          nativeJsonStatus.dataset.tone = 'normal';
        } else if (programId === 'timer-desk') {
          if (!timerRunning && !timerPaused) {
            const supplied = readTimerInput();
            if (supplied !== null) timerRemaining = supplied;
          }
          renderTimer();
          if (timerRunning) startTimerTicker();
        } else if (programId === 'notes') {
          await loadNativeNotes();
        } else if (programId === 'task-board') {
          await loadNativeTaskBoard();
        } else if (programId === 'snake') {
          await snakeGame.open();
        } else if (programId === 'tile-2048') {
          await numberMergeGame.open();
        } else if (programId === 'memory-match') {
          await memoryMatchGame.open();
        } else if (programId === 'lights-out') {
          await lightsOutGame.open();
        } else if (programId === 'tic-tac-toe') {
          await ticTacToeGame.open();
        } else if (arcadeBatch.has(programId)) {
          await arcadeBatch.open(programId);
        } else if (arcadeClassicsBatch.has(programId)) {
          await arcadeClassicsBatch.open(programId);
        } else if (arcadeNextBatch.has(programId)) {
          await arcadeNextBatch.open(programId);
        } else if (toolsBatch.has(programId)) {
          await toolsBatch.open(programId);
        } else if (fileUtilityBatch.has(programId)) {
          await fileUtilityBatch.open(programId);
        } else if (scienceLabsBatch.has(programId)) {
          await scienceLabsBatch.open(programId);
        } else if (systemBatch.has(programId)) {
          await systemBatch.open(programId);
        } else if (workbenchNextBatch.has(programId)) {
          await workbenchNextBatch.open(programId);
        } else if (roomsBatch.has(programId)) {
          await roomsBatch.open(programId);
        } else if (productivityBatch.has(programId)) {
          await productivityBatch.open(programId);
        } else if (odditiesBatch.has(programId)) {
          await odditiesBatch.open(programId);
        } else if (mediaBatch.has(programId)) {
          await mediaBatch.open(programId);
        } else if (finalBatch.has(programId)) {
          await finalBatch.open(programId);
        } else if (programId === 'mail') {
          nativeMailSelectedIndex = null;
          renderNativeInbox();
          setStatus('INBOX OPEN / SIX BUILT-IN ARCHIVE MESSAGES / NO MAIL ACCOUNT CONNECTED.', 'good');
        } else if (programId === 'document-editor') {
          renderNativeDocumentSources();
          if (!textWorkshopSourceId || !keyRingState.files.some(file => file.id === textWorkshopSourceId)) {
            textWorkshopSourceId = null;
            nativeDocumentName.value = 'UNTITLED.TXT';
            nativeDocumentText.value = '';
            textWorkshopDirty = false;
          }
          if (textWorkshopSourceId) nativeDocumentSource.value = textWorkshopSourceId;
          setNativeDocumentStatus('TEXT WORKSHOP READY / Open a verified text Key or create a new document.');
        } else if (programId === 'sticky-notes') {
          await loadNativeStickyNote();
        } else if (programId === 'address') {
          await loadNativeAddressBook();
        } else if (programId === 'universal-file-desk' || programId === 'image-viewer' || programId === 'audio-player') {
          nativeUfdSelectionToken += 1;
          nativeUfdSelectedId = null;
          nativeUfdSearch.value = '';
          nativeUfdFilter.value = programId === 'image-viewer' ? 'image' : programId === 'audio-player' ? 'audio' : 'all';
          releaseNativeUfdPreview();
          nativeUfdDetails.textContent = programId === 'image-viewer'
            ? 'Choose an image Key to preview. Original stored bytes are verified before display.'
            : programId === 'audio-player'
              ? 'Choose an audio Key to listen. Playback is user-controlled and never starts automatically.'
              : 'Choose a Key Ring item to inspect its format, owner-scoped reference and supported preview.';
          renderNativeUfdList();
          nativeUfdStatus.textContent = programId === 'image-viewer'
            ? 'IMAGE VIEWER / IMAGE KEYS ONLY / ORIGINAL ASSETS ARE READ-ONLY.'
            : programId === 'audio-player'
              ? 'MEDIA PLAYER / AUDIO KEYS ONLY / PLAYBACK REQUIRES USER ACTION.'
              : 'READ-ONLY FILE INSPECTION / NATIVE FILES AND WEBASSEMBLY ARE NEVER EXECUTED.';
          nativeUfdStatus.dataset.tone = 'normal';
        } else if (programId === 'paint') {
          await loadNativePaint();
        } else if (programId === 'virtual-pc') {
          await v86Room.open();
        } else if (programId === 'system-monitor') {
          startSystemMonitor();
        }
        systemBatch.setLaunchHandler(launchSystemProgram);
        systemBatch.setActiveProgramProvider(() => activeNativeProgram);
        setStatus(`${program?.title || programId.toUpperCase()} OPEN / NATIVE DOORS98 2.1 PROGRAM.`, 'good');
      };

      const launchSystemProgram = async (programId: string): Promise<void> => {
        const specialActions: Record<string, string> = {
          'downloads-room': 'downloads',
          'file-manager': 'keyring',
          computer: 'system-memory',
          'backup-center': 'backup-center',
          'disk-manager': 'disk-manager',
          trash: 'key-return',
        };
        const specialAction = specialActions[programId];
        if (specialAction) {
          const catalogueButton = root.querySelector<HTMLButtonElement>(
            '[data-doors98-program][data-program-id="' + programId + '"] [data-doors98-action="' + specialAction + '"]',
          );
          if (!catalogueButton) throw new Error('The native Doors98 launch path is unavailable for ' + programId + '.');
          catalogueButton.click();
          return;
        }
        await openNativeProgram(programId);
      };

      roomsBatch.setLaunchHandler(launchSystemProgram);

      const onNativePaintClick = async (event: Event) => {
        const button = event.target instanceof Element
          ? event.target.closest<HTMLButtonElement>('[data-native-paint-action]')
          : null;
        if (!button || !nativeProgramPanel.contains(button)) return false;
        if (button.dataset.nativePaintAction === 'save') {
          if (!paintDirty) setNativePaintStatus('PAINT IS UP TO DATE.', 'good');
          else await saveNativePaint();
        } else if (button.dataset.nativePaintAction === 'undo') {
          if (!paintReadOnly && paintStrokes.length) {
            const stroke = paintStrokes.pop();
            if (stroke) paintRedo.push(stroke);
            paintDirty = true;
            renderNativePaint();
            setNativePaintStatus('LAST STROKE UNDONE. SAVE TO KEEP THE CHANGE.');
          }
        } else if (button.dataset.nativePaintAction === 'redo') {
          if (!paintReadOnly && paintRedo.length && paintStrokes.length < MAX_PAINT_STROKES) {
            const stroke = paintRedo.pop();
            if (stroke) paintStrokes.push(stroke);
            paintDirty = true;
            renderNativePaint();
            setNativePaintStatus('STROKE RESTORED. SAVE TO KEEP THE CHANGE.');
          }
        } else if (button.dataset.nativePaintAction === 'clear') {
          if (!paintReadOnly && paintStrokes.length && window.confirm('Clear this Paint canvas?')) {
            paintStrokes = [];
            paintRedo = [];
            paintDirty = true;
            renderNativePaint();
            setNativePaintStatus('CANVAS CLEARED. SAVE TO KEEP THE CHANGE.');
          }
        } else if (button.dataset.nativePaintAction === 'export') {
          exportNativePaint();
        }
        return true;
      };

      const onNativeCalculatorClick = (event: Event) => {
        const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-native-calc-key]') : null;
        if (!button || !nativeProgramPanel.contains(button)) return false;
        pressCalculatorKey(button.dataset.nativeCalcKey || '');
        return true;
      };
      const onNativeTimerClick = (event: Event) => {
        const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-native-timer-action]') : null;
        if (!button || !nativeProgramPanel.contains(button)) return false;
        if (button.dataset.nativeTimerAction === 'start') startTimer();
        else if (button.dataset.nativeTimerAction === 'pause') pauseTimer();
        else if (button.dataset.nativeTimerAction === 'reset') resetTimer();
        return true;
      };
      const onNativeStickyClick = async (event: Event) => {
        const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-native-sticky-action]') : null;
        if (!button || !nativeProgramPanel.contains(button)) return false;
        if (button.dataset.nativeStickyAction === 'save') await saveNativeStickyNote();
        return true;
      };
      const onNativeNotesClick = async (event: Event) => {
        const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-native-notes-action]') : null;
        if (!button || !nativeProgramPanel.contains(button)) return false;
        if (button.dataset.nativeNotesAction === 'save') await saveNativeNotes();
        return true;
      };

      const openDownloads = async () => {
        if (disposed) return;
        await closeNativeProgram();
        if (windowOpen) await closeSandbox();
        homePanels.forEach(panel => { panel.hidden = true; });
        roomView.hidden = true;
        keyRingPanel.hidden = true;
        downloadsPanel.hidden = false;
        startMenu.hidden = true;
        startButton.setAttribute('aria-expanded', 'false');
        await downloadsRoom.open();
        setStatus('DOWNLOADS ROOM OPEN / ACCESS IS LIMITED TO THE FOLDER YOU EXPLICITLY CONNECTED.', 'good');
      };
      const sendKeyToDownloads = async (id: string) => {
        const file = [...keyRingState.files, ...keyRingState.returned].find(item => item.id === id);
        if (!file) return;
        try {
          const info = await downloadsBridge.status();
          if (!info.connected) {
            setKeyStatus((info.label || 'DOWNLOADS IS NOT CONNECTED.') + ' OPEN DOWNLOADS ROOM TO CONNECT FIRST.', 'bad');
            await openDownloads();
            return;
          }
          const blob = await doors98AssetStore.get(DOORS98_ASSET_CONTRACT, file.asset);
          const saved = await downloadsBridge.writeFile(blob, file.name, { userGesture: true });
          setKeyStatus('SHA-256 VERIFIED COPY SAVED TO PC DOWNLOADS / ' + saved.name, 'good');
        } catch (error) {
          setKeyStatus('DOWNLOADS COPY FAILED / ' + String(error).slice(0, 170), 'bad');
        }
      };
      const minimizeSandbox = async () => {
        if (!childSession || childSession.state !== 'active') return;
        await childSession.pause();
        setWindowVisible(false);
        restoreButton.hidden = false;
        await saveDesktopState();
        setStatus('SANDBOX MINIMIZED / WORKSPACE PAUSED.');
      };

      const onClick = async (event: Event) => {
        if (onNativeCalculatorClick(event) || onNativeTimerClick(event) || onNativeCalendarClick(event)) return;
        if (await onNativeAddressClick(event)) return;
        if (await handleNativeTaskAction(event)) return;
        if (await onNativeUfdClick(event)) return;
        if (await onNativeNotesClick(event) || await onNativeStickyClick(event) || await onNativeDocumentClick(event) || await onNativePaintClick(event) || onNativeUtilityClick(event)) return;
        const tab = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-doors98-key-tab]') : null;
        if (tab && root.contains(tab)) {
          setKeyFolder(tab.dataset.doors98KeyTab === 'returned' ? 'returned' : 'active');
          return;
        }
        const keyAction = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-doors98-key-action]') : null;
        if (keyAction && root.contains(keyAction)) {
          const keyId = keyAction.dataset.keyId || '';
          if (keyAction.dataset.doors98KeyAction === 'download') await downloadKey(keyId);
          else if (keyAction.dataset.doors98KeyAction === 'send-downloads') await sendKeyToDownloads(keyId);
          else if (keyAction.dataset.doors98KeyAction === 'return') await returnKey(keyId);
          else if (keyAction.dataset.doors98KeyAction === 'restore') await restoreKey(keyId);
          return;
        }
        const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-doors98-action]') : null;
        if (!target || !root.contains(target)) return;
        switch (target.dataset.doors98Action) {
          case 'collect-assets':
            await collectUnusedAssets();
            break;
          case 'start':
            startMenu.hidden = !startMenu.hidden;
            startButton.setAttribute('aria-expanded', String(!startMenu.hidden));
            break;
          case 'keyring':
            await openKeyRing();
            break;
          case 'key-return':
            await openKeyReturn();
            break;
          case 'system-memory':
            await openSystemMemory();
            break;
          case 'backup-center':
            await openBackupCenter();
            break;
          case 'disk-manager':
            await openDiskManager();
            break;
          case 'downloads':
            await openDownloads();
            break;
          case 'sandbox':
            await openSandbox();
            break;
          case 'program':
            await openNativeProgram(target.dataset.programId || '');
            break;
          case 'close':
            await closeSandbox();
            break;
          case 'minimize':
            await minimizeSandbox();
            break;
          case 'restore':
            await openSandbox();
            break;
          case 'open-room':
            await openRoom(target.dataset.roomId || '');
            break;
          case 'room-home':
            await returnToDesktop();
            break;
          case 'room-programs':
            await browseCurrentRoomPrograms();
            break;
          case 'wallpaper':
            wallpaper = wallpaper === 'teal' ? 'paper' : 'teal';
            root.dataset.doors98Wallpaper = wallpaper;
            await saveDesktopState();
            setStatus(`DESKTOP APPEARANCE SAVED / ${wallpaper.toUpperCase()}`, 'good');
            break;
        }
      };
      root.addEventListener('click', onClick);
      nativePaintCanvas.addEventListener('pointerdown', onNativePaintPointerDown);
      nativePaintCanvas.addEventListener('pointermove', onNativePaintPointerMove);
      nativePaintCanvas.addEventListener('pointerup', onNativePaintPointerUp);
      nativePaintCanvas.addEventListener('pointercancel', onNativePaintPointerCancel);
      nativeNotesText.addEventListener('input', onNativeNotesInput);
      nativeTaskForm.addEventListener('submit', onNativeTaskSubmit);
      nativeTaskImportFile.addEventListener('change', () => { void onNativeTaskImportFileChange(); });
      nativeTaskList.addEventListener('change', onNativeTaskListChange);
      nativeTaskList.addEventListener('click', onNativeTaskListClick);
      nativeTaskSearch.addEventListener('input', onNativeTaskSearch);
      nativeTaskFilter.addEventListener('change', onNativeTaskSearch);
      nativeDocumentText.addEventListener('input', onNativeDocumentInput);
      nativeStickyTitle.addEventListener('input', onNativeStickyInput);
      nativeStickyColor.addEventListener('change', onNativeStickyInput);
      nativeStickyText.addEventListener('input', onNativeStickyInput);
      nativeAddressForm.addEventListener('submit', onNativeAddressSubmit);
      nativeAddressForm.addEventListener('input', onNativeAddressInput);
      nativeAddressSearch.addEventListener('input', onNativeAddressSearchInput);
      nativeUfdSearch.addEventListener('input', onNativeUfdSearch);
      nativeUfdFilter.addEventListener('change', onNativeUfdSearch);
      nativeConverterKind.addEventListener('change', populateConverterUnits);
      nativeConverterKind.addEventListener('change', onNativeConverterChange);
      nativeConverterValue.addEventListener('input', onNativeConverterChange);
      nativeConverterFrom.addEventListener('change', onNativeConverterChange);
      nativeConverterTo.addEventListener('change', onNativeConverterChange);
      nativeTextInput.addEventListener('input', updateTextStats);

      const saved = readDesktopState(await desktopStorage.get('desktop-state'));
      wallpaper = saved.wallpaper;
      root.dataset.doors98Wallpaper = wallpaper;
      const requestedWorkspace = root.dataset.requestedWorkspace;
      const requestedModule = root.dataset.requestedModule;
      if (requestedWorkspace === 'sandbox-os' || requestedModule) await openSandbox();
      else setStatus('DESKTOP READY / OPEN SANDBOX FROM START OR THE DESKTOP SHORTCUT.');

      return {
        async pause() {
          if (childSession?.state === 'active') await childSession.pause();
          if (clockInterval !== undefined) window.clearInterval(clockInterval);
          clockInterval = undefined;
          if (worldClockInterval !== undefined) window.clearInterval(worldClockInterval);
          worldClockInterval = undefined;
          stopTimerTicker();
          stopSystemMonitor();
          if (activeNativeProgram === 'virtual-pc') v86Room.pause();
          if (activeNativeProgram === 'paint') await saveNativePaint();
          if (activeNativeProgram === 'snake') snakeGame.pause();
          if (activeNativeProgram === 'tile-2048') numberMergeGame.pause();
          if (activeNativeProgram === 'memory-match') memoryMatchGame.pause();
          if (activeNativeProgram === 'lights-out') lightsOutGame.pause();
          if (activeNativeProgram === 'tic-tac-toe') ticTacToeGame.pause();
          if (arcadeBatch.has(activeNativeProgram)) arcadeBatch.pause(activeNativeProgram);
          if (arcadeClassicsBatch.has(activeNativeProgram)) arcadeClassicsBatch.pause(activeNativeProgram);
          if (arcadeNextBatch.has(activeNativeProgram)) arcadeNextBatch.pause(activeNativeProgram);
          if (toolsBatch.has(activeNativeProgram)) toolsBatch.pause(activeNativeProgram);
          if (fileUtilityBatch.has(activeNativeProgram)) fileUtilityBatch.pause(activeNativeProgram);
          if (scienceLabsBatch.has(activeNativeProgram)) scienceLabsBatch.pause(activeNativeProgram);
          if (systemBatch.has(activeNativeProgram)) systemBatch.pause(activeNativeProgram);
          if (workbenchNextBatch.has(activeNativeProgram)) workbenchNextBatch.pause(activeNativeProgram);
          if (roomsBatch.has(activeNativeProgram)) roomsBatch.pause(activeNativeProgram);
          if (productivityBatch.has(activeNativeProgram)) productivityBatch.pause(activeNativeProgram);
          if (odditiesBatch.has(activeNativeProgram)) odditiesBatch.pause(activeNativeProgram);
          if (mediaBatch.has(activeNativeProgram)) mediaBatch.pause(activeNativeProgram);
          if (finalBatch.has(activeNativeProgram)) finalBatch.pause(activeNativeProgram);
        },
        async resume() {
          if (childSession?.state === 'paused' && windowOpen) await childSession.resume();
          if (activeNativeProgram === 'clock') startClock();
          if (activeNativeProgram === 'world-clock') startWorldClock();
          if (activeNativeProgram === 'timer-desk' && timerRunning) startTimerTicker();
          if (activeNativeProgram === 'system-monitor') startSystemMonitor();
          if (activeNativeProgram === 'paint') renderNativePaint();
          if (activeNativeProgram === 'snake') snakeGame.resume();
          if (activeNativeProgram === 'tile-2048') numberMergeGame.resume();
          if (activeNativeProgram === 'memory-match') memoryMatchGame.resume();
          if (activeNativeProgram === 'lights-out') lightsOutGame.resume();
          if (activeNativeProgram === 'tic-tac-toe') ticTacToeGame.resume();
          if (arcadeBatch.has(activeNativeProgram)) arcadeBatch.resume(activeNativeProgram);
          if (arcadeClassicsBatch.has(activeNativeProgram)) arcadeClassicsBatch.resume(activeNativeProgram);
          if (arcadeNextBatch.has(activeNativeProgram)) arcadeNextBatch.resume(activeNativeProgram);
          if (toolsBatch.has(activeNativeProgram)) toolsBatch.resume(activeNativeProgram);
          if (fileUtilityBatch.has(activeNativeProgram)) fileUtilityBatch.resume(activeNativeProgram);
          if (scienceLabsBatch.has(activeNativeProgram)) scienceLabsBatch.resume(activeNativeProgram);
          if (systemBatch.has(activeNativeProgram)) systemBatch.resume(activeNativeProgram);
          if (workbenchNextBatch.has(activeNativeProgram)) workbenchNextBatch.resume(activeNativeProgram);
          if (roomsBatch.has(activeNativeProgram)) roomsBatch.resume(activeNativeProgram);
          if (productivityBatch.has(activeNativeProgram)) productivityBatch.resume(activeNativeProgram);
          if (odditiesBatch.has(activeNativeProgram)) odditiesBatch.resume(activeNativeProgram);
          if (mediaBatch.has(activeNativeProgram)) mediaBatch.resume(activeNativeProgram);
          if (finalBatch.has(activeNativeProgram)) finalBatch.resume(activeNativeProgram);
          if (activeNativeProgram === 'virtual-pc') v86Room.resume();
        },
        async save() {
          await childSession?.save();
          await saveNativeNotes();
          if (activeNativeProgram === 'address' && addressBookDirty && nativeAddressName.value.trim()) await saveNativeAddressContact();
          await saveNativePaint();
          await snakeGame.save();
          await numberMergeGame.save();
          await memoryMatchGame.save();
          await lightsOutGame.save();
          await ticTacToeGame.save();
          await arcadeBatch.save();
          await arcadeClassicsBatch.save();
          await arcadeNextBatch.save();
          await toolsBatch.save();
          await fileUtilityBatch.save();
          await scienceLabsBatch.save();
          await systemBatch.save();
          await workbenchNextBatch.save();
          await roomsBatch.save();
          await productivityBatch.save();
          await odditiesBatch.save();
          await mediaBatch.save();
          await finalBatch.save();
          await saveDesktopState();
        },
        async dispose() {
          disposed = true;
          await saveNativeNotes();
          if (activeNativeProgram === 'address' && addressBookDirty && nativeAddressName.value.trim()) await saveNativeAddressContact();
          await saveNativePaint();
          await snakeGame.dispose();
          await numberMergeGame.dispose();
          await memoryMatchGame.dispose();
          await lightsOutGame.dispose();
          await ticTacToeGame.dispose();
          await arcadeBatch.dispose();
          await arcadeClassicsBatch.dispose();
          await arcadeNextBatch.dispose();
          await toolsBatch.dispose();
          await fileUtilityBatch.dispose();
          await scienceLabsBatch.dispose();
          await systemBatch.dispose();
          await workbenchNextBatch.dispose();
          await roomsBatch.dispose();
          await productivityBatch.dispose();
          await odditiesBatch.dispose();
          await mediaBatch.dispose();
          await finalBatch.dispose();
          if (clockInterval !== undefined) window.clearInterval(clockInterval);
          clockInterval = undefined;
          if (worldClockInterval !== undefined) window.clearInterval(worldClockInterval);
          worldClockInterval = undefined;
          stopTimerTicker();
          stopSystemMonitor();
          root.removeEventListener('click', onClick);
          nativePaintCanvas.removeEventListener('pointerdown', onNativePaintPointerDown);
          nativePaintCanvas.removeEventListener('pointermove', onNativePaintPointerMove);
          nativePaintCanvas.removeEventListener('pointerup', onNativePaintPointerUp);
          nativePaintCanvas.removeEventListener('pointercancel', onNativePaintPointerCancel);
          nativeNotesText.removeEventListener('input', onNativeNotesInput);
          nativeAddressForm.removeEventListener('submit', onNativeAddressSubmit);
          nativeAddressForm.removeEventListener('input', onNativeAddressInput);
          nativeAddressSearch.removeEventListener('input', onNativeAddressSearchInput);
          nativeUfdSearch.removeEventListener('input', onNativeUfdSearch);
          nativeUfdFilter.removeEventListener('change', onNativeUfdSearch);
          nativeUfdSelectionToken += 1;
          releaseNativeUfdPreview();
          nativeConverterKind.removeEventListener('change', populateConverterUnits);
          nativeConverterKind.removeEventListener('change', onNativeConverterChange);
          nativeConverterValue.removeEventListener('input', onNativeConverterChange);
          nativeConverterFrom.removeEventListener('change', onNativeConverterChange);
          nativeConverterTo.removeEventListener('change', onNativeConverterChange);
          nativeTextInput.removeEventListener('input', updateTextStats);
          personalRoomForm.removeEventListener('submit', onPersonalRoomSubmit);
          programSearch.removeEventListener('input', onProgramSearch);
          programGroup.removeEventListener('change', onProgramFilter);
          programRoom.removeEventListener('change', onProgramFilter);
          keyImport.removeEventListener('change', onKeyImportChange);
          legacyMigration.dispose();
          keyRingBackup.dispose();
          downloadsRoom.dispose();
          v86Room.dispose();
          await childSession?.dispose();
          childSession = undefined;
          await saveQueue;
          await childHost.disposeAll();
        },
      };
    },
  };
}
