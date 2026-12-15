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
    migrationIds: ['Doors98_C_Memory-v2-read-only', 'curioid-user-desktops-v1-read-only'],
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
      if (!startButton || !startMenu || !windowPanel || !sandboxRoot || !status || !wallpaperButton || !closeButton || !minimizeButton || !restoreButton || openButtons.length === 0 || !programSearch || !programGroup || !programRoom || !programCount || !programEmpty || programItems.length !== doors98ProgramsData.programs.length || !roomView || !roomViewCode || !roomViewTitle || !roomViewDescription || !roomViewProgramCount || !personalRoomForm || !personalRoomName || !personalRoomStatus || !personalRoomList || !keyRingPanel || !downloadsPanel || !nativeProgramPanel || !nativeProgramTitle || nativeProgramViews.length !== 13 || !nativePaintCanvas || !nativePaintColor || !nativePaintSize || !nativePaintStatus || !nativePaintUndo || !nativePaintRedo || !nativePaintClear || !nativePaintSave || !nativePaintExport || !nativeCalcDisplay || !nativeClockDisplay || !nativeClockDate || nativeWorldClockRows.length !== 5 || !nativeCalendarHeading || !nativeCalendarGrid || !nativeCalendarSelected || !nativeConverterKind || !nativeConverterValue || !nativeConverterFrom || !nativeConverterTo || !nativeConverterResult || !nativeTextInput || !nativeTextStats || !nativeJsonInput || !nativeJsonStatus || !nativeTimerInput || !nativeTimerDisplay || !nativeTimerStatus || !nativeNotesText || !nativeNotesStatus || !nativeAddressForm || !nativeAddressName || !nativeAddressEmail || !nativeAddressPhone || !nativeAddressCompany || !nativeAddressNotes || !nativeAddressSearch || !nativeAddressList || !nativeAddressCount || !nativeAddressSave || !nativeAddressNew || !nativeAddressDelete || !nativeAddressStatus || !monitorUptime || !monitorViewport || !monitorNetwork || !monitorHeap || !monitorScale || !monitorActive || !keyImport || !keyAssetCollectButton || !keyAssetCollectStatus || !keyRoom || !keyUsage || !keyMeter || !keyCount || !keyActiveList || !keyReturnedList || !keyEmpty || !keyStatus) {
        throw new Error('Doors98 desktop is missing a required control.');
      }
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
      const legacyMigration = createDoors98LegacyMigration(root, async (files, metadata) =>
        importKeyFiles(files, metadata),
      );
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

      const closeNativeProgram = async () => {
        if (activeNativeProgram === 'notes') await saveNativeNotes();
        if (activeNativeProgram === 'address' && addressBookDirty && nativeAddressName.value.trim()) await saveNativeAddressContact();
        if (activeNativeProgram === 'paint') await saveNativePaint();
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
        if (!['calculator', 'clock', 'world-clock', 'calendar', 'timer-desk', 'notes', 'address', 'unit-converter', 'text-toolkit', 'json-workbench', 'virtual-pc', 'system-monitor', 'paint'].includes(programId)) {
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
        nativeProgramViews.forEach(view => { view.hidden = view.dataset.nativeProgramView !== programId; });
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
        } else if (programId === 'address') {
          await loadNativeAddressBook();
        } else if (programId === 'paint') {
          await loadNativePaint();
        } else if (programId === 'virtual-pc') {
          await v86Room.open();
        } else if (programId === 'system-monitor') {
          startSystemMonitor();
        }
        setStatus(`${program?.title || programId.toUpperCase()} OPEN / NATIVE DOORS98 2.1 PROGRAM.`, 'good');
      };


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
        if (await onNativeNotesClick(event) || await onNativePaintClick(event) || onNativeUtilityClick(event)) return;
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
      nativeAddressForm.addEventListener('submit', onNativeAddressSubmit);
      nativeAddressForm.addEventListener('input', onNativeAddressInput);
      nativeAddressSearch.addEventListener('input', onNativeAddressSearchInput);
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
        },
        async resume() {
          if (childSession?.state === 'paused' && windowOpen) await childSession.resume();
          if (activeNativeProgram === 'clock') startClock();
          if (activeNativeProgram === 'world-clock') startWorldClock();
          if (activeNativeProgram === 'timer-desk' && timerRunning) startTimerTicker();
          if (activeNativeProgram === 'system-monitor') startSystemMonitor();
          if (activeNativeProgram === 'paint') renderNativePaint();
          if (activeNativeProgram === 'virtual-pc') v86Room.resume();
        },
        async save() {
          await childSession?.save();
          await saveNativeNotes();
          if (activeNativeProgram === 'address' && addressBookDirty && nativeAddressName.value.trim()) await saveNativeAddressContact();
          await saveNativePaint();
          await saveDesktopState();
        },
        async dispose() {
          disposed = true;
          await saveNativeNotes();
          if (activeNativeProgram === 'address' && addressBookDirty && nativeAddressName.value.trim()) await saveNativeAddressContact();
          await saveNativePaint();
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
