import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import { ExperienceHost, type ExperienceSession } from '../lib/app-host.ts';
import { createSandboxWorkspaceModule, SANDBOX_MANIFEST } from './sandbox-workspace.ts';
import doors98ProgramsData from '../data/doors98-programs.json' with { type: 'json' };
import type { JsonValue } from '../lib/storage/model.ts';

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
        /[\\u0000-\\u001f\\u007f]/.test(room.name) ||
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
      if (!startButton || !startMenu || !windowPanel || !sandboxRoot || !status || !wallpaperButton || !closeButton || !minimizeButton || !restoreButton || openButtons.length === 0 || !programSearch || !programGroup || !programRoom || !programCount || !programEmpty || programItems.length !== doors98ProgramsData.programs.length || !roomView || !roomViewCode || !roomViewTitle || !roomViewDescription || !roomViewProgramCount || !personalRoomForm || !personalRoomName || !personalRoomStatus || !personalRoomList) {
        throw new Error('Doors98 desktop is missing a required control.');
      }

      let childSession: ExperienceSession | undefined;
      let windowOpen = false;
      let disposed = false;
      let wallpaper: DesktopState['wallpaper'] = 'teal';
      let saveQueue = Promise.resolve();
      let personalRooms: PersonalRoom[] = [];
      let personalRoomsRecord: Awaited<ReturnType<AppStorage['getRecord']>> = null;
      let personalRoomsReadOnly = false;
      let currentRoomId = '';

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
        const name = personalRoomName.value.replace(/[\\u0000-\\u001f\\u007f]/g, ' ').replace(/\\s+/g, ' ').trim().slice(0, 40);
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
      const openRoom = (roomId: string) => {
        const baseRoom = doors98ProgramsData.rooms.find(room => room.id === roomId);
        const personalRoom = personalRooms.find(room => room.id === roomId);
        if (!baseRoom && !personalRoom) {
          setStatus('ROOM NOT FOUND / THE DESKTOP DIRECTORY WAS NOT CHANGED.', 'bad');
          return;
        }
        currentRoomId = roomId;
        homePanels.forEach(panel => { panel.hidden = true; });
        roomView.hidden = false;
        roomViewCode.textContent = baseRoom?.code || 'USER / PERSONAL';
        roomViewTitle.textContent = baseRoom?.title || personalRoom?.name || 'Personal Room';
        roomViewDescription.textContent = baseRoom?.description || 'A room you created in this browser. Its directory entry is stored under the Doors98 desktop owner; file-key migration is still pending.';
        const count = doors98ProgramsData.programs.filter(program => program.room === roomId).length;
        roomViewProgramCount.textContent = baseRoom
          ? `${count} PROGRAM${count === 1 ? '' : 'S'} INDEXED IN THIS ROOM`
          : 'PERSONAL ROOM / NO LEGACY PROGRAMS ASSIGNED';
        roomView.hidden = false;
        startMenu.hidden = true;
        startButton.setAttribute('aria-expanded', 'false');
        setStatus(`ROOM OPEN / ${roomViewTitle.textContent}`, 'good');
      };
      const returnToDesktop = () => {
        currentRoomId = '';
        roomView.hidden = true;
        homePanels.forEach(panel => { panel.hidden = false; });
        setStatus('DESKTOP READY / CHOOSE A ROOM OR OPEN THE PROGRAM DIRECTORY.');
      };
      const browseCurrentRoomPrograms = () => {
        const roomId = currentRoomId;
        if (!roomId) return;
        const isBaseRoom = doors98ProgramsData.rooms.some(room => room.id === roomId);
        roomView.hidden = true;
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


      const setStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        status.textContent = message;
        status.dataset.tone = tone;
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
      const minimizeSandbox = async () => {
        if (!childSession || childSession.state !== 'active') return;
        await childSession.pause();
        setWindowVisible(false);
        restoreButton.hidden = false;
        await saveDesktopState();
        setStatus('SANDBOX MINIMIZED / WORKSPACE PAUSED.');
      };

      const onClick = async (event: Event) => {
        const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-doors98-action]') : null;
        if (!target || !root.contains(target)) return;
        switch (target.dataset.doors98Action) {
          case 'start':
            startMenu.hidden = !startMenu.hidden;
            startButton.setAttribute('aria-expanded', String(!startMenu.hidden));
            break;
          case 'sandbox':
            await openSandbox();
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
            openRoom(target.dataset.roomId || '');
            break;
          case 'room-home':
            returnToDesktop();
            break;
          case 'room-programs':
            browseCurrentRoomPrograms();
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
        },
        async resume() {
          if (childSession?.state === 'paused' && windowOpen) await childSession.resume();
        },
        async save() {
          await childSession?.save();
          await saveDesktopState();
        },
        async dispose() {
          disposed = true;
          root.removeEventListener('click', onClick);
          personalRoomForm.removeEventListener('submit', onPersonalRoomSubmit);
          programSearch.removeEventListener('input', onProgramSearch);
          programGroup.removeEventListener('change', onProgramFilter);
          programRoom.removeEventListener('change', onProgramFilter);
          await childSession?.dispose();
          childSession = undefined;
          await saveQueue;
          await childHost.disposeAll();
        },
      };
    },
  };
}
