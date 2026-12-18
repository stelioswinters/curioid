import type { Doors98ArcadeClassicsGame } from './doors98-arcade-classics-batch.ts';

export const DOORS98_ROOMS_BATCH_IDS = Object.freeze([
  'observatory', 'screensaver', 'modem', 'room', 'tape', 'room-atlas', 'room-index',
] as const);
export type Doors98RoomsBatchId = typeof DOORS98_ROOMS_BATCH_IDS[number];

export interface Doors98RoomsProgram {
  readonly id: string;
  readonly title: string;
  readonly groupTitle?: string;
  readonly roomTitle?: string;
  readonly description?: string;
  readonly migrationStatus?: string;
}
export interface Doors98RoomsBatch {
  has(programId: string): programId is Doors98RoomsBatchId;
  open(programId: Doors98RoomsBatchId): Promise<void>;
  close(programId: Doors98RoomsBatchId): Promise<void>;
  pause(programId: Doors98RoomsBatchId): void;
  resume(programId: Doors98RoomsBatchId): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
  setLaunchHandler(handler: (programId: string) => Promise<void>): void;
}

function required<T extends Element>(root: HTMLElement, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error('Doors98 Rooms & Signals is missing ' + selector + '.');
  return element;
}

function createRoomsGame(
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

function createObservatory(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createRoomsGame(view, (root, listen) => {
    const canvas = required<HTMLCanvasElement>(root, '[data-observatory-canvas]');
    const bodySelect = required<HTMLSelectElement>(root, '[data-observatory-body]');
    const daySlider = required<HTMLInputElement>(root, '[data-observatory-day]');
    const dayValue = required<HTMLElement>(root, '[data-observatory-day-value]');
    const facts = required<HTMLElement>(root, '[data-observatory-facts]');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('The local Observatory drawing surface is unavailable.');
    const bodies = [
      { id: 'mercury', name: 'Mercury', period: 88, distance: 0.39, color: '#b7b1a6', size: 4, phase: 0.4, note: 'Smallest planet; a fast orbit close to the Sun.' },
      { id: 'venus', name: 'Venus', period: 224.7, distance: 0.72, color: '#e8c887', size: 6, phase: 1.8, note: 'A dense atmosphere and a very slow rotation.' },
      { id: 'earth', name: 'Earth', period: 365.256, distance: 1, color: '#6eb4df', size: 7, phase: 2.4, note: 'One astronomical unit is defined from Earth’s mean orbital distance.' },
      { id: 'mars', name: 'Mars', period: 687, distance: 1.52, color: '#dd875f', size: 6, phase: 3.2, note: 'A smaller rocky world with a thin carbon-dioxide atmosphere.' },
      { id: 'jupiter', name: 'Jupiter', period: 4332.6, distance: 5.2, color: '#d8b18b', size: 12, phase: 4.3, note: 'The largest planet; its orbit takes nearly twelve Earth years.' },
      { id: 'saturn', name: 'Saturn', period: 10759, distance: 9.58, color: '#e4d4a0', size: 10, phase: 5.1, note: 'A gas giant with a broad, bright ring system.' },
    ] as const;
    const draw = () => {
      const width = Math.max(320, canvas.clientWidth || 640);
      const height = 320;
      const scale = Math.min(1.5, width / 640);
      canvas.width = Math.round(width * Math.min(2, window.devicePixelRatio || 1));
      canvas.height = Math.round(height * Math.min(2, window.devicePixelRatio || 1));
      context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      context.fillStyle = '#07121c';
      context.fillRect(0, 0, width, height);
      for (let i = 0; i < 80; i += 1) {
        const x = (i * 97 + 31) % width;
        const y = (i * 53 + 17) % height;
        context.fillStyle = i % 7 === 0 ? '#b9d1e5' : '#607c91';
        context.fillRect(x, y, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
      }
      const cx = width / 2, cy = height / 2;
      const day = Number(daySlider.value) || 0;
      const selected = bodies.find(body => body.id === bodySelect.value) || bodies[2];
      const maxRadius = Math.min(width * 0.43, height * 0.43);
      for (const body of bodies) {
        const radius = 20 + body.distance / 9.58 * maxRadius;
        context.beginPath();
        context.strokeStyle = body.id === selected.id ? '#8bb9ce' : '#244153';
        context.lineWidth = body.id === selected.id ? 1.5 : 0.8;
        context.ellipse(cx, cy, radius, radius * 0.64, -0.22, 0, Math.PI * 2);
        context.stroke();
        const angle = (day / body.period) * Math.PI * 2 + body.phase;
        const x = cx + Math.cos(angle) * radius;
        const y = cy + Math.sin(angle) * radius * 0.64;
        context.beginPath();
        context.fillStyle = body.color;
        context.arc(x, y, body.size * scale, 0, Math.PI * 2);
        context.fill();
        if (body.id === 'saturn') {
          context.strokeStyle = '#dfd1a2';
          context.lineWidth = 3;
          context.beginPath();
          context.ellipse(x, y, body.size * 1.8, body.size * 0.65, -0.25, 0, Math.PI * 2);
          context.stroke();
        }
      }
      context.beginPath();
      context.fillStyle = '#f8d77b';
      context.arc(cx, cy, 10 * scale, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#e5f0f8';
      context.font = '12px system-ui, sans-serif';
      context.fillText('SIMPLIFIED HELIOCENTRIC MODEL / NOT TO SCALE', 12, height - 14);
      dayValue.textContent = day.toLocaleString() + ' EARTH DAYS';
      facts.textContent = selected.name.toUpperCase() + ' / ' + selected.period.toLocaleString() +
        ' DAY ORBIT / ' + selected.distance + ' AU\n' + selected.note;
    };
    listen(bodySelect, 'change', draw);
    listen(daySlider, 'input', draw);
    listen(window, 'resize', draw);
    draw();
    return { open: draw, resume: draw };
  });
}

function createScreensaver(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createRoomsGame(view, (root, listen) => {
    const canvas = required<HTMLCanvasElement>(root, '[data-screensaver-canvas]');
    const mode = required<HTMLSelectElement>(root, '[data-screensaver-mode]');
    const status = required<HTMLElement>(root, '[data-screensaver-status]');
    const startButton = required<HTMLButtonElement>(root, '[data-screensaver-start]');
    const stopButton = required<HTMLButtonElement>(root, '[data-screensaver-stop]');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Screensaver canvas is unavailable.');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let running = false;
    let paused = false;
    let startTime = 0;
    const paint = (time = 0) => {
      const width = Math.max(320, canvas.clientWidth || 640);
      const height = 300;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.fillStyle = '#07111b';
      context.fillRect(0, 0, width, height);
      const elapsed = (time - startTime) / 1000;
      if (mode.value === 'constellation') {
        const points = Array.from({ length: 16 }, (_, i) => ({
          x: width * (0.12 + ((i * 37) % 79) / 100),
          y: height * (0.14 + ((i * 29) % 68) / 100),
        }));
        context.strokeStyle = '#335b70';
        context.lineWidth = 1;
        for (let i = 0; i < points.length - 1; i += 1) {
          context.beginPath(); context.moveTo(points[i]!.x, points[i]!.y); context.lineTo(points[i + 1]!.x, points[i + 1]!.y); context.stroke();
        }
        points.forEach((point, i) => {
          context.fillStyle = i % 3 ? '#8ec7d8' : '#ecd38a';
          context.beginPath(); context.arc(point.x, point.y, 2.5, 0, Math.PI * 2); context.fill();
        });
      } else {
        for (let i = 0; i < 26; i += 1) {
          const phase = i * 0.51 + elapsed * (mode.value === 'orbit' ? 0.08 : 0.045);
          const radius = 14 + i * 5.8;
          const x = width / 2 + Math.cos(phase) * radius;
          const y = height / 2 + Math.sin(phase * 0.77) * radius * 0.48;
          context.strokeStyle = i % 2 ? '#2b7c8e' : '#8267a7';
          context.lineWidth = 1.4;
          context.beginPath(); context.arc(x, y, 4 + (i % 5), 0, Math.PI * 2); context.stroke();
        }
      }
      if (running && !paused && !reduced.matches) frame = requestAnimationFrame(paint);
    };
    const stop = () => {
      running = false; paused = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      paint(performance.now());
      status.textContent = 'SCREENSAVER STOPPED / MOTION RESOURCES RELEASED.';
    };
    const start = () => {
      if (reduced.matches) {
        running = false; paused = false;
        paint(performance.now());
        status.textContent = 'REDUCED MOTION PREFERENCE / STATIC SCENE DISPLAYED.';
        return;
      }
      running = true; paused = false; startTime = performance.now();
      status.textContent = 'SCREENSAVER RUNNING / LOCAL CANVAS ONLY.';
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(paint);
    };
    listen(startButton, 'click', start);
    listen(stopButton, 'click', stop);
    listen(mode, 'change', () => paint(performance.now()));
    listen(reduced, 'change', () => {
      if (reduced.matches && running) {
        if (frame) cancelAnimationFrame(frame);
        frame = 0; running = false; paint(performance.now());
        status.textContent = 'REDUCED MOTION PREFERENCE / STATIC SCENE DISPLAYED.';
      }
    });
    return {
      open() { paint(performance.now()); status.textContent = reduced.matches ? 'REDUCED MOTION / STATIC SCENE.' : 'READY / START THE SCREENSAVER WHEN YOU CHOOSE.'; },
      close: stop,
      pause() { paused = true; if (frame) cancelAnimationFrame(frame); frame = 0; status.textContent = 'SCREENSAVER PAUSED.'; },
      resume() { if (running || paused) start(); },
      dispose: stop,
    };
  });
}

function createModem(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createRoomsGame(view, (root, listen) => {
    const number = required<HTMLInputElement>(root, '[data-modem-number]');
    const dial = required<HTMLButtonElement>(root, '[data-modem-dial]');
    const cancel = required<HTMLButtonElement>(root, '[data-modem-cancel]');
    const status = required<HTMLElement>(root, '[data-modem-status]');
    const log = required<HTMLElement>(root, '[data-modem-log]');
    const stages = [
      'INITIALISING LOCAL MODEM PROFILE',
      'SEIZING SIMULATED LINE',
      'DIAL TONES GENERATED LOCALLY',
      'REMOTE CARRIER SIGNAL SIMULATED',
      '56K HANDSHAKE NEGOTIATED',
      'LOCAL SESSION CONNECTED / NO NETWORK TRAFFIC',
    ];
    let timer: number | undefined;
    let stage = 0;
    const stop = (message: string) => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = undefined; stage = 0;
      status.textContent = message;
      cancel.disabled = true; dial.disabled = false;
    };
    const next = () => {
      timer = undefined;
      if (stage >= stages.length) { stop('SIMULATION COMPLETE / THIS TOOL NEVER DIALS A REAL NUMBER.'); return; }
      const line = document.createElement('p');
      line.textContent = String(stage + 1).padStart(2, '0') + ' / ' + stages[stage];
      log.append(line);
      status.textContent = stages[stage] || '';
      stage += 1;
      timer = window.setTimeout(next, 430);
    };
    listen(dial, 'click', () => {
      const target = number.value.trim();
      if (!/^[0-9+*# ().-]{3,32}$/.test(target)) {
        status.textContent = 'ENTER A SIMULATED DIAL STRING (3-32 SAFE CHARACTERS).';
        return;
      }
      if (timer !== undefined) window.clearTimeout(timer);
      log.replaceChildren();
      dial.disabled = true; cancel.disabled = false;
      status.textContent = 'LOCAL MODEM SIMULATION STARTED / ' + target;
      stage = 0; next();
    });
    listen(cancel, 'click', () => stop('SIMULATION CANCELLED / NO CALL WAS PLACED.'));
    return {
      open() { status.textContent = 'READY / OFFLINE MODEM HANDSHAKE SIMULATOR.'; },
      close() { stop('MODEM CLOSED / SESSION CANCELLED.'); },
      pause() { if (timer !== undefined) window.clearTimeout(timer); timer = undefined; status.textContent = 'SIMULATION PAUSED.'; },
      resume() { if (stage > 0 && stage < stages.length && timer === undefined) timer = window.setTimeout(next, 430); },
      dispose() { stop('MODEM DISPOSED.'); },
    };
  });
}

function roomKey(value: string | undefined): string {
  return String(value || 'UNASSIGNED').trim() || 'UNASSIGNED';
}
function createRoomGroups(programs: readonly Doors98RoomsProgram[]): Map<string, Doors98RoomsProgram[]> {
  const rooms = new Map<string, Doors98RoomsProgram[]>();
  for (const program of programs) {
    const key = roomKey(program.roomTitle || 'UNASSIGNED');
    const entries = rooms.get(key) || [];
    entries.push(program);
    rooms.set(key, entries);
  }
  for (const entries of rooms.values()) entries.sort((a, b) => a.title.localeCompare(b.title));
  return new Map([...rooms.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

function createRoomFinder(
  view: HTMLElement,
  programs: readonly Doors98RoomsProgram[],
  launch: (programId: string) => Promise<void>,
): Doors98ArcadeClassicsGame {
  return createRoomsGame(view, (root, listen) => {
    const search = required<HTMLInputElement>(root, '[data-room-finder-search]');
    const roomFilter = required<HTMLSelectElement>(root, '[data-room-finder-room]');
    const list = required<HTMLElement>(root, '[data-room-finder-results]');
    const status = required<HTMLElement>(root, '[data-room-finder-status]');
    const render = () => {
      const query = search.value.trim().toLowerCase();
      const room = roomFilter.value;
      const filtered = programs.filter(program =>
        (room === 'all' || roomKey(program.roomTitle) === room) &&
        (program.title + ' ' + program.id + ' ' + (program.description || '')).toLowerCase().includes(query),
      ).slice(0, 80);
      const fragment = document.createDocumentFragment();
      for (const program of filtered) {
        const row = document.createElement('div'); row.className = 'd98-room-row';
        const copy = document.createElement('div'); const title = document.createElement('strong'); title.textContent = program.title;
        const meta = document.createElement('small'); meta.textContent = roomKey(program.roomTitle) + ' / ' + (program.migrationStatus === 'native-2.1' ? 'NATIVE 2.1' : 'LEGACY ENTRY');
        copy.append(title, meta); row.append(copy);
        if (program.migrationStatus === 'native-2.1') {
          const button = document.createElement('button'); button.type = 'button'; button.dataset.roomOpenProgram = program.id; button.textContent = 'OPEN';
          row.append(button);
        }
        fragment.append(row);
      }
      list.replaceChildren(fragment);
      status.textContent = filtered.length + ' PROGRAM MATCH(ES) / ' + programs.length + ' CATALOGUE ENTRIES PRESERVED.';
    };
    listen(search, 'input', render);
    listen(roomFilter, 'change', render);
    listen(list, 'click', event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-room-open-program]') : null;
      if (button && list.contains(button)) void launch(button.dataset.roomOpenProgram || '').catch(error => {
        status.textContent = 'PROGRAM COULD NOT OPEN / ' + String((error as Error).message || error).slice(0, 140);
      });
    });
    render();
    return { open: render };
  });
}

function createRoomDirectory(view: HTMLElement, programs: readonly Doors98RoomsProgram[]): Doors98ArcadeClassicsGame {
  return createRoomsGame(view, (root, listen) => {
    const search = required<HTMLInputElement>(root, '[data-room-index-search]');
    const list = required<HTMLElement>(root, '[data-room-index-list]');
    const detail = required<HTMLElement>(root, '[data-room-index-detail]');
    const groups = createRoomGroups(programs);
    const renderDetail = (room: string) => {
      const entries = groups.get(room) || [];
      detail.replaceChildren();
      const heading = document.createElement('h3'); heading.textContent = room;
      const meta = document.createElement('p'); meta.textContent = entries.length + ' programme(s) / ' + entries.filter(x => x.migrationStatus === 'native-2.1').length + ' native 2.1.';
      const names = document.createElement('ul');
      for (const entry of entries) { const li = document.createElement('li'); li.textContent = entry.title; names.append(li); }
      detail.append(heading, meta, names);
    };
    const render = () => {
      const query = search.value.trim().toLowerCase();
      const fragment = document.createDocumentFragment();
      for (const [room, entries] of groups) {
        if (query && !(room + ' ' + entries.map(x => x.title + ' ' + x.id).join(' ')).toLowerCase().includes(query)) continue;
        const button = document.createElement('button'); button.type = 'button'; button.className = 'd98-room-chip'; button.dataset.roomIndexRoom = room;
        button.textContent = room + ' / ' + entries.length + ' PROGRAMS'; fragment.append(button);
      }
      list.replaceChildren(fragment);
      const first = [...groups.keys()].find(room => !query || (room + ' ' + (groups.get(room) || []).map(x => x.title).join(' ')).toLowerCase().includes(query));
      if (first) renderDetail(first); else detail.textContent = 'NO ROOMS MATCH THIS SEARCH.';
    };
    listen(search, 'input', render);
    listen(list, 'click', event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-room-index-room]') : null;
      if (button && list.contains(button)) renderDetail(button.dataset.roomIndexRoom || '');
    });
    render();
    return { open: render };
  });
}

function createRoomAtlas(view: HTMLElement, programs: readonly Doors98RoomsProgram[]): Doors98ArcadeClassicsGame {
  return createRoomsGame(view, (root, listen) => {
    const map = required<HTMLElement>(root, '[data-room-atlas-map]');
    const detail = required<HTMLElement>(root, '[data-room-atlas-detail]');
    const groups = createRoomGroups(programs);
    const layout = [
      ['RECEPTION', 1], ['ROOM 00', 2], ['WORKSHOP', 3], ['IMAGE STUDIO', 4],
      ['RECORDS', 5], ['SIGNAL EXCHANGE', 6], ['OBSERVATORY', 7], ['ODDITIES ANNEX', 8], ['SERVICE', 9],
    ] as const;
    const render = () => {
      const fragment = document.createDocumentFragment();
      for (const [room, corridor] of layout) {
        const entries = groups.get(room) || [];
        const button = document.createElement('button'); button.type = 'button';
        button.className = 'd98-atlas-node'; button.dataset.atlasRoom = room;
        button.innerHTML = '<span class="d98-atlas-index">0' + corridor + '</span>';
        const title = document.createElement('strong'); title.textContent = room;
        const count = document.createElement('small'); count.textContent = entries.length + ' ENTRIES';
        button.append(title, count); fragment.append(button);
      }
      map.replaceChildren(fragment);
      const firstRoom = layout[0]?.[0] || '';
      show(firstRoom);
    };
    const show = (room: string) => {
      const entries = groups.get(room) || [];
      detail.textContent = room + ' / ' + entries.length + ' PROGRAM ENTRIES / ' +
        entries.filter(item => item.migrationStatus === 'native-2.1').length + ' NATIVE 2.1. ' +
        (entries.map(item => item.title).join(' · ') || 'ROOM IS READY FOR NEW ENTRIES.');
    };
    listen(map, 'click', event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-atlas-room]') : null;
      if (!button || !map.contains(button)) return;
      for (const node of map.querySelectorAll<HTMLButtonElement>('[data-atlas-room]')) node.setAttribute('aria-pressed', String(node === button));
      show(button.dataset.atlasRoom || '');
    });
    render();
    return { open: render };
  });
}

function createTapeDeck(view: HTMLElement): Doors98ArcadeClassicsGame {
  return createRoomsGame(view, (root, listen) => {
    const file = required<HTMLInputElement>(root, '[data-tape-file]');
    const audio = required<HTMLAudioElement>(root, '[data-tape-audio]');
    const status = required<HTMLElement>(root, '[data-tape-status]');
    const unload = required<HTMLButtonElement>(root, '[data-tape-unload]');
    const rate = required<HTMLSelectElement>(root, '[data-tape-rate]');
    let objectUrl = '';
    const release = () => {
      audio.pause(); audio.removeAttribute('src'); audio.load();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = ''; unload.disabled = true;
    };
    listen(file, 'change', () => {
      const selected = file.files?.[0];
      if (!selected) return;
      if (!selected.type.startsWith('audio/') || selected.size < 1 || selected.size > 64 * 1024 * 1024) {
        release(); status.textContent = 'SELECT AN AUDIO FILE BETWEEN 1 BYTE AND 64 MIB.';
        file.value = ''; return;
      }
      release();
      objectUrl = URL.createObjectURL(selected);
      audio.src = objectUrl; audio.load();
      unload.disabled = false;
      status.textContent = 'LOCAL AUDIO LOADED / PLAYBACK REQUIRES USER ACTION / ' + selected.name.slice(0, 100);
    });
    listen(unload, 'click', () => { release(); file.value = ''; status.textContent = 'TAPE EJECTED / LOCAL FILE REFERENCE RELEASED.'; });
    listen(rate, 'change', () => { audio.playbackRate = Number(rate.value) || 1; });
    listen(audio, 'play', () => { status.textContent = 'TAPE PLAYING / LOCAL FILE ONLY.'; });
    listen(audio, 'pause', () => { status.textContent = 'TAPE PAUSED.'; });
    listen(audio, 'ended', () => { status.textContent = 'TAPE FINISHED.'; });
    return {
      close() { release(); file.value = ''; },
      pause() { audio.pause(); },
      resume() { if (objectUrl) status.textContent = 'TAPE READY / PRESS PLAY TO RESUME.'; },
      dispose: release,
    };
  });
}

export function createDoors98RoomsBatch(
  root: HTMLElement,
  programs: readonly Doors98RoomsProgram[],
): Doors98RoomsBatch {
  const views = Object.fromEntries(DOORS98_ROOMS_BATCH_IDS.map(id => {
    const view = root.querySelector<HTMLElement>('[data-native-program-view="' + id + '"]');
    if (!view) throw new Error('Doors98 Rooms & Signals is missing native view ' + id + '.');
    return [id, view];
  })) as Record<Doors98RoomsBatchId, HTMLElement>;
  let launchHandler: (programId: string) => Promise<void> = async () => {
    throw new Error('The native launcher is not ready.');
  };
  const launch = (programId: string) => launchHandler(programId);
  const games: Record<Doors98RoomsBatchId, Doors98ArcadeClassicsGame> = {
    observatory: createObservatory(views.observatory),
    screensaver: createScreensaver(views.screensaver),
    modem: createModem(views.modem),
    room: createRoomFinder(views.room, programs, launch),
    tape: createTapeDeck(views.tape),
    'room-atlas': createRoomAtlas(views['room-atlas'], programs),
    'room-index': createRoomDirectory(views['room-index'], programs),
  };
  const has = (id: string): id is Doors98RoomsBatchId =>
    (DOORS98_ROOMS_BATCH_IDS as readonly string[]).includes(id);
  return {
    has,
    async open(id) { await games[id].open(); },
    async close(id) { await games[id].close(); },
    pause(id) { games[id].pause(); },
    resume(id) { games[id].resume(); },
    async save() { await Promise.all(Object.values(games).map(game => game.save())); },
    async dispose() { await Promise.all(Object.values(games).map(game => game.dispose())); },
    setLaunchHandler(handler) { launchHandler = handler; },
  };
}
