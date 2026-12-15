import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import { ExperienceHost, type ExperienceSession } from '../lib/app-host.ts';
import { createSandboxWorkspaceModule, SANDBOX_MANIFEST } from './sandbox-workspace.ts';
import doors98ProgramsData from '../data/doors98-programs.json' with { type: 'json' };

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
      if (!startButton || !startMenu || !windowPanel || !sandboxRoot || !status || !wallpaperButton || !closeButton || !minimizeButton || !restoreButton || openButtons.length === 0 || !programSearch || !programGroup || !programRoom || !programCount || !programEmpty || programItems.length !== doors98ProgramsData.programs.length) {
        throw new Error('Doors98 desktop is missing a required control.');
      }

      let childSession: ExperienceSession | undefined;
      let windowOpen = false;
      let disposed = false;
      let wallpaper: DesktopState['wallpaper'] = 'teal';
      let saveQueue = Promise.resolve();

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
