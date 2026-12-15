export const DOORS98_V86_API_TARGET = '0.5.476' as const;
export const DOORS98_V86_LIMITS = Object.freeze({
  engine: 32 * 1024 * 1024,
  wasm: 64 * 1024 * 1024,
  firmware: 4 * 1024 * 1024,
  boot: 768 * 1024 * 1024,
  secondary: 512 * 1024 * 1024,
  extra: 768 * 1024 * 1024,
  total: 1536 * 1024 * 1024,
  state: 512 * 1024 * 1024,
  header: 64 * 1024,
  workingSet: 2048 * 1024 * 1024,
});
const STATE_MAGIC = 'CURIOID-V86-STATE-V1|';
const MAX_KEY_FILE_BYTES = 250 * 1024 * 1024;

type V86BootType = 'cdrom' | 'floppy' | 'disk';
type V86ExtraType = 'none' | 'cdrom' | 'floppy';
type V86FileKey = 'engine' | 'wasm' | 'bios' | 'vgaBios' | 'boot' | 'secondary' | 'extra';
type V86Selection = Record<V86FileKey, File | null>;
type V86Settings = { bootType: V86BootType; extraType: V86ExtraType; memoryMiB: number };
type V86MachineFingerprint = {
  format: 'curioid-v86-machine';
  version: 1;
  engineApiTarget: typeof DOORS98_V86_API_TARGET;
  bootType: V86BootType;
  extraType: V86ExtraType;
  memoryMiB: number;
  network: 'disabled';
  assets: Record<string, { name: string; size: number; sha256: string }>;
};
type V86KeySummary = { id: string; name: string; sizeBytes: number };
type V86Port = MessagePort & { _curioidToken?: string };
type V86Message = {
  type: string;
  token?: string;
  message?: string;
  state?: string;
  operationId?: string;
  buffer?: ArrayBuffer;
  width?: number;
  height?: number;
  fatal?: boolean;
};

export interface Doors98V86Options {
  readonly saveArtifact: (file: File) => Promise<boolean>;
  readonly listKeyRingFiles: () => readonly V86KeySummary[];
  readonly readKeyRingFile: (id: string) => Promise<Blob>;
  readonly onStatus?: (message: string, tone?: 'normal' | 'good' | 'bad') => void;
}
export interface Doors98V86Room {
  open(): Promise<void>;
  close(): void;
  pause(): void;
  resume(): void;
  dispose(): void;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
}
function bytesEqualMachine(left: V86MachineFingerprint, right: V86MachineFingerprint): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

export function validateDoors98V86Selection(selection: V86Selection, settings: V86Settings) {
  if (!selection || typeof selection !== 'object') throw new Error('Virtual PC files are missing.');
  const { bootType, extraType, memoryMiB } = settings;
  if (!['cdrom', 'floppy', 'disk'].includes(bootType)) throw new Error('Choose a supported boot device.');
  if (!['none', 'cdrom', 'floppy'].includes(extraType) || extraType === bootType) {
    throw new Error('Choose a distinct optional extra CD/DVD or floppy device.');
  }
  if ((extraType === 'none' && selection.extra) || (extraType !== 'none' && !selection.extra)) {
    throw new Error('Select extra installer media that matches its device type.');
  }
  if (![64, 128, 256].includes(memoryMiB)) throw new Error('Virtual PC RAM must be 64, 128 or 256 MiB.');
  const required: V86FileKey[] = ['engine', 'wasm', 'bios', 'vgaBios', 'boot'];
  const labels: Record<V86FileKey, string> = {
    engine: 'v86 JavaScript engine',
    wasm: 'v86 WebAssembly engine',
    bios: 'system BIOS',
    vgaBios: 'VGA BIOS',
    boot: 'boot media',
    secondary: 'attached hard disk',
    extra: 'extra guest media',
  };
  let totalBytes = 0;
  const files: Record<string, { name: string; size: number }> = {};
  for (const key of [...required, 'secondary', 'extra'] as V86FileKey[]) {
    const file = selection[key];
    if (!file) {
      if (key === 'secondary' || key === 'extra') continue;
      throw new Error('Select the ' + labels[key] + '.');
    }
    if (typeof file.arrayBuffer !== 'function' || !Number.isSafeInteger(file.size) || file.size <= 0) {
      throw new Error(labels[key] + ' is not a readable local file.');
    }
    let limit = key === 'bios' || key === 'vgaBios'
      ? DOORS98_V86_LIMITS.firmware
      : DOORS98_V86_LIMITS[key];
    if (key === 'boot' && bootType === 'floppy') limit = 8 * 1024 * 1024;
    if (key === 'extra' && extraType === 'floppy') limit = 8 * 1024 * 1024;
    if (file.size > limit) {
      throw new Error(labels[key] + ' exceeds its ' + Math.floor(limit / 1048576) + ' MiB safety limit.');
    }
    totalBytes += file.size;
    files[key] = { name: String(file.name || labels[key]).slice(0, 160), size: file.size };
  }
  if (!Number.isSafeInteger(totalBytes) || totalBytes > DOORS98_V86_LIMITS.total) {
    throw new Error('Selected emulator, firmware and guest media exceed the 1,536 MiB input limit.');
  }
  if (totalBytes + memoryMiB * 1048576 > DOORS98_V86_LIMITS.workingSet) {
    throw new Error('Guest inputs plus allocated RAM exceed the 2,048 MiB working-set limit.');
  }
  return Object.freeze({
    bootType, extraType, memoryMiB, totalBytes, files: Object.freeze(files),
    engineApiTarget: DOORS98_V86_API_TARGET, network: 'disabled' as const,
  });
}

export function createDoors98V86BlankDisk(sizeMiB: number): File {
  if (![32, 64, 128, 256, 512].includes(sizeMiB)) {
    throw new Error('Choose a blank disk size of 32, 64, 128, 256 or 512 MiB.');
  }
  const zeroChunk = new Blob([new Uint8Array(1024 * 1024)]);
  const blob = new Blob(new Array(sizeMiB).fill(zeroChunk), { type: 'application/octet-stream' });
  return new File([blob], 'doors98-blank-' + sizeMiB + 'mb.img', { type: 'application/octet-stream' });
}

export async function fingerprintDoors98V86Machine(
  selection: V86Selection,
  settings: V86Settings,
  subtle: SubtleCrypto | undefined = window.crypto?.subtle,
  preloadedBuffers?: Partial<Record<V86FileKey, ArrayBuffer>>,
): Promise<V86MachineFingerprint> {
  if (!subtle?.digest) throw new Error('Web Crypto SHA-256 is required for Virtual PC snapshots.');
  const policy = validateDoors98V86Selection(selection, settings);
  const assets: V86MachineFingerprint['assets'] = {};
  for (const key of ['engine', 'wasm', 'bios', 'vgaBios', 'boot', 'secondary', 'extra'] as V86FileKey[]) {
    const file = selection[key];
    if (!file) continue;
    const buffer = preloadedBuffers?.[key] ?? await file.arrayBuffer();
    if (!(buffer instanceof ArrayBuffer) || buffer.byteLength !== file.size) {
      throw new Error(key + ' changed while Virtual PC was reading it.');
    }
    const digest = new Uint8Array(await subtle.digest('SHA-256', buffer));
    assets[key] = {
      name: String(file.name || key).slice(0, 160),
      size: buffer.byteLength,
      sha256: bytesToHex(digest),
    };
  }
  return Object.freeze({
    format: 'curioid-v86-machine',
    version: 1,
    engineApiTarget: DOORS98_V86_API_TARGET,
    bootType: policy.bootType,
    extraType: policy.extraType,
    memoryMiB: policy.memoryMiB,
    network: 'disabled',
    assets: Object.freeze(assets),
  });
}

export async function createDoors98V86Snapshot(
  stateBuffer: ArrayBuffer,
  machine: V86MachineFingerprint,
  subtle: SubtleCrypto | undefined = window.crypto?.subtle,
): Promise<Blob> {
  if (!(stateBuffer instanceof ArrayBuffer) || stateBuffer.byteLength < 1 ||
      stateBuffer.byteLength > DOORS98_V86_LIMITS.state) {
    throw new Error('VM snapshot is empty or exceeds the 512 MiB safety limit.');
  }
  if (!machine || machine.format !== 'curioid-v86-machine' || machine.version !== 1 ||
      machine.engineApiTarget !== DOORS98_V86_API_TARGET || machine.network !== 'disabled') {
    throw new Error('Virtual PC machine fingerprint is invalid.');
  }
  if (!subtle?.digest) throw new Error('Web Crypto SHA-256 is required to save a VM snapshot.');
  const digest = new Uint8Array(await subtle.digest('SHA-256', stateBuffer));
  const header = {
    format: 'curioid-v86-state',
    version: 1,
    created: new Date().toISOString(),
    machine,
    stateBytes: stateBuffer.byteLength,
    stateSha256: bytesToHex(digest),
  };
  const headerBytes = new TextEncoder().encode(JSON.stringify(header));
  if (headerBytes.byteLength > DOORS98_V86_LIMITS.header) throw new Error('VM snapshot header is unexpectedly large.');
  const prefix = new ArrayBuffer(STATE_MAGIC.length + 4 + headerBytes.byteLength);
  const prefixBytes = new Uint8Array(prefix);
  prefixBytes.set(new TextEncoder().encode(STATE_MAGIC), 0);
  new DataView(prefix).setUint32(STATE_MAGIC.length, headerBytes.byteLength, true);
  prefixBytes.set(headerBytes, STATE_MAGIC.length + 4);
  return new Blob([prefix, stateBuffer], { type: 'application/vnd.curioid.v86-state' });
}

export async function readDoors98V86Snapshot(
  snapshotBuffer: ArrayBuffer,
  expectedMachine: V86MachineFingerprint,
  subtle: SubtleCrypto | undefined = window.crypto?.subtle,
): Promise<ArrayBuffer> {
  if (!(snapshotBuffer instanceof ArrayBuffer) ||
      snapshotBuffer.byteLength < STATE_MAGIC.length + 5 ||
      snapshotBuffer.byteLength > DOORS98_V86_LIMITS.state + DOORS98_V86_LIMITS.header + STATE_MAGIC.length + 4) {
    throw new Error('VM snapshot has an invalid size.');
  }
  if (!subtle?.digest) throw new Error('Web Crypto SHA-256 is required to restore a VM snapshot.');
  const bytes = new Uint8Array(snapshotBuffer);
  const magic = new TextEncoder().encode(STATE_MAGIC);
  for (let index = 0; index < magic.length; index += 1) {
    if (bytes[index] !== magic[index]) throw new Error('This is not a CURIOID Virtual PC snapshot.');
  }
  const headerLength = new DataView(snapshotBuffer).getUint32(magic.length, true);
  const headerStart = magic.length + 4;
  const stateStart = headerStart + headerLength;
  if (!headerLength || headerLength > DOORS98_V86_LIMITS.header || stateStart >= snapshotBuffer.byteLength) {
    throw new Error('VM snapshot header length is invalid.');
  }
  let header: unknown;
  try {
    header = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(headerStart, stateStart)));
  } catch {
    throw new Error('VM snapshot header is malformed.');
  }
  if (!header || typeof header !== 'object' || Array.isArray(header)) throw new Error('VM snapshot metadata is invalid.');
  const parsed = header as Record<string, unknown>;
  if (parsed.format !== 'curioid-v86-state' || parsed.version !== 1 ||
      !Number.isSafeInteger(parsed.stateBytes) || parsed.stateBytes !== snapshotBuffer.byteLength - stateStart ||
      Number(parsed.stateBytes) < 1 || Number(parsed.stateBytes) > DOORS98_V86_LIMITS.state ||
      typeof parsed.stateSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(parsed.stateSha256)) {
    throw new Error('VM snapshot metadata is invalid or unsupported.');
  }
  const machine = parsed.machine as V86MachineFingerprint | undefined;
  if (!machine || machine.format !== 'curioid-v86-machine' ||
      machine.engineApiTarget !== DOORS98_V86_API_TARGET || machine.network !== 'disabled' ||
      !bytesEqualMachine(machine, expectedMachine)) {
    throw new Error('Snapshot belongs to different engine, firmware, boot media or machine settings. Re-select the exact original files and settings.');
  }
  const state = snapshotBuffer.slice(stateStart);
  const digest = new Uint8Array(await subtle.digest('SHA-256', state));
  if (bytesToHex(digest) !== parsed.stateSha256) throw new Error('VM snapshot state hash does not match; the file may be damaged or modified.');
  return state;
}

function formatMiB(bytes: number): string {
  return (bytes / 1048576).toFixed(1) + ' MiB';
}
function asMessage(value: unknown, fallback: string): string {
  return value instanceof Error ? value.message : String(value || fallback);
}

export function createDoors98V86Room(root: HTMLElement, options: Doors98V86Options): Doors98V86Room {
  const panel = root.querySelector<HTMLElement>('[data-doors98-v86-panel]');
  const fields: Record<V86FileKey, HTMLInputElement | null> = {
    engine: root.querySelector<HTMLInputElement>('[data-v86-engine]'),
    wasm: root.querySelector<HTMLInputElement>('[data-v86-wasm]'),
    bios: root.querySelector<HTMLInputElement>('[data-v86-bios]'),
    vgaBios: root.querySelector<HTMLInputElement>('[data-v86-vga-bios]'),
    boot: root.querySelector<HTMLInputElement>('[data-v86-boot]'),
    secondary: root.querySelector<HTMLInputElement>('[data-v86-secondary]'),
    extra: root.querySelector<HTMLInputElement>('[data-v86-extra]'),
  };
  const bootType = root.querySelector<HTMLSelectElement>('[data-v86-boot-type]');
  const extraType = root.querySelector<HTMLSelectElement>('[data-v86-extra-type]');
  const memory = root.querySelector<HTMLSelectElement>('[data-v86-memory]');
  const status = root.querySelector<HTMLElement>('[data-v86-status]');
  const screenShell = root.querySelector<HTMLElement>('[data-v86-screen-shell]');
  const frameHost = root.querySelector<HTMLElement>('[data-v86-frame-host]');
  const engineStatus = root.querySelector<HTMLElement>('[data-v86-engine-status]');
  const start = root.querySelector<HTMLButtonElement>('[data-v86-start]');
  const pause = root.querySelector<HTMLButtonElement>('[data-v86-pause]');
  const resume = root.querySelector<HTMLButtonElement>('[data-v86-resume]');
  const reset = root.querySelector<HTMLButtonElement>('[data-v86-reset]');
  const save = root.querySelector<HTMLButtonElement>('[data-v86-save]');
  const restore = root.querySelector<HTMLInputElement>('[data-v86-restore]');
  const restoreKey = root.querySelector<HTMLButtonElement>('[data-v86-restore-key]');
  const snapshotPicker = root.querySelector<HTMLSelectElement>('[data-v86-keyring-snapshot]');
  const stop = root.querySelector<HTMLButtonElement>('[data-v86-stop]');
  const blankDiskSize = root.querySelector<HTMLSelectElement>('[data-v86-blank-disk-size]');
  const createDisk = root.querySelector<HTMLButtonElement>('[data-v86-create-disk]');
  const diskStatus = root.querySelector<HTMLElement>('[data-v86-disk-status]');
  const ctrlAltDel = root.querySelector<HTMLButtonElement>('[data-v86-ctrl-alt-del]');
  const screenshot = root.querySelector<HTMLButtonElement>('[data-v86-screenshot]');
  const presetNote = root.querySelector<HTMLElement>('[data-v86-preset-note]');
  if (!panel || Object.values(fields).some(field => !field) || !bootType || !extraType || !memory ||
      !status || !screenShell || !frameHost || !engineStatus || !start || !pause || !resume ||
      !reset || !save || !restore || !restoreKey || !snapshotPicker || !stop || !blankDiskSize ||
      !createDisk || !diskStatus || !ctrlAltDel || !screenshot) {
    throw new Error('Doors98 Virtual PC controls are incomplete.');
  }

  let vmFrame: HTMLIFrameElement | null = null;
  let vmPort: V86Port | null = null;
  let handshakeHandler: ((event: MessageEvent) => void) | null = null;
  let machineFingerprint: V86MachineFingerprint | null = null;
  let generation = 0;
  let vmState = 'stopped';
  let saveBusy = false;
  let handshakeTimer = 0;
  let bootTimer = 0;
  let operationTimer = 0;
  let pendingOperation = '';
  let handshakeReady = false;
  let generatedDisk: File | null = null;
  let disposed = false;
  let opened = false;

  const postStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
    status.textContent = message.slice(0, 1000);
    status.dataset.tone = tone;
    options.onStatus?.(message, tone);
  };
  const fileSelection = (): V86Selection => ({
    engine: fields.engine!.files?.[0] || null,
    wasm: fields.wasm!.files?.[0] || null,
    bios: fields.bios!.files?.[0] || null,
    vgaBios: fields.vgaBios!.files?.[0] || null,
    boot: fields.boot!.files?.[0] || null,
    secondary: fields.secondary!.files?.[0] || generatedDisk,
    extra: fields.extra!.files?.[0] || null,
  });
  const settings = (): V86Settings => ({
    bootType: bootType.value as V86BootType,
    extraType: extraType.value as V86ExtraType,
    memoryMiB: Number(memory.value),
  });
  const updateSnapshotPicker = () => {
    const previous = snapshotPicker.value;
    const snapshots = options.listKeyRingFiles().filter(item =>
      item.name.toLowerCase().endsWith('.v86state') && item.sizeBytes <= DOORS98_V86_LIMITS.state + DOORS98_V86_LIMITS.header + 128,
    );
    snapshotPicker.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = snapshots.length ? 'Choose a saved Key Ring snapshot…' : 'No saved VM snapshots in Key Ring';
    snapshotPicker.append(placeholder);
    for (const snapshot of snapshots) {
      const option = document.createElement('option');
      option.value = snapshot.id;
      option.textContent = snapshot.name + ' · ' + formatMiB(snapshot.sizeBytes);
      snapshotPicker.append(option);
    }
    snapshotPicker.value = snapshots.some(item => item.id === previous) ? previous : '';
    restoreKey.disabled = !snapshotPicker.value || vmState === 'starting' || saveBusy;
  };
  const updateControls = () => {
    const live = Boolean(vmFrame?.isConnected && vmPort);
    const active = live && (vmState === 'running' || vmState === 'paused');
    pause.disabled = !live || vmState !== 'running' || saveBusy;
    resume.disabled = !live || vmState !== 'paused' || saveBusy;
    reset.disabled = !active || saveBusy;
    ctrlAltDel.disabled = !live || vmState !== 'running' || saveBusy;
    screenshot.disabled = !active || saveBusy;
    save.disabled = !active || saveBusy;
    stop.disabled = !live;
    start.disabled = vmState === 'starting' || saveBusy;
    engineStatus.textContent = vmState.replace(/-/g, ' ').toUpperCase();
    restoreKey.disabled = !snapshotPicker.value || vmState === 'starting' || saveBusy;
  };
  const finishOperation = (operationId: string) => {
    if (!operationId || operationId !== pendingOperation) return false;
    if (operationTimer) window.clearTimeout(operationTimer);
    operationTimer = 0;
    pendingOperation = '';
    saveBusy = false;
    updateControls();
    return true;
  };
  const beginOperation = (kind: string, timeoutMs: number) => {
    if (operationTimer) window.clearTimeout(operationTimer);
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    const operationId = bytesToHex(bytes);
    pendingOperation = operationId;
    saveBusy = true;
    updateControls();
    operationTimer = window.setTimeout(() => {
      if (pendingOperation !== operationId) return;
      pendingOperation = '';
      operationTimer = 0;
      saveBusy = false;
      postStatus(kind.toUpperCase() + ' TIMED OUT / The guest may still be running. Retry or stop the VM.', 'bad');
      updateControls();
    }, timeoutMs);
    return operationId;
  };
  const clearVm = () => {
    generation += 1;
    if (handshakeHandler) window.removeEventListener('message', handshakeHandler);
    handshakeHandler = null;
    if (handshakeTimer) window.clearTimeout(handshakeTimer);
    if (bootTimer) window.clearTimeout(bootTimer);
    if (operationTimer) window.clearTimeout(operationTimer);
    handshakeTimer = 0;
    bootTimer = 0;
    operationTimer = 0;
    pendingOperation = '';
    handshakeReady = false;
    if (vmPort) {
      try { vmPort.postMessage({ type: 'stop', token: vmPort._curioidToken }); } catch { /* the port may be closed */ }
      try { vmPort.close(); } catch { /* already closed */ }
    }
    vmPort = null;
    vmFrame?.remove();
    vmFrame = null;
    frameHost.replaceChildren();
    screenShell.hidden = true;
    machineFingerprint = null;
    vmState = 'stopped';
    saveBusy = false;
    updateControls();
  };
  const downloadBlob = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.hidden = true;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  const saveArtifact = async (file: File): Promise<string> => {
    if (file.size <= MAX_KEY_FILE_BYTES) {
      try {
        if (await options.saveArtifact(file)) {
          updateSnapshotPicker();
          return 'KEY RING';
        }
      } catch {
        // Keep the explicit-download fallback below; the Key Ring status explains quota failures.
      }
    }
    const downloads = (window as Window & { curioidDownloads?: {
      status?: () => Promise<{ connected?: boolean }>;
      writeFile?: (blob: Blob, name: string, options: { userGesture: boolean }) => Promise<{ name?: string }>;
    } }).curioidDownloads;
    if (typeof downloads?.status === 'function' && typeof downloads.writeFile === 'function') {
      try {
        const state = await downloads.status();
        if (state.connected) {
          const saved = await downloads.writeFile(file, file.name, { userGesture: true });
          return 'PC DOWNLOADS / ' + String(saved.name || file.name);
        }
      } catch {
        // The host may not have a connected Downloads folder. Browser download remains available.
      }
    }
    downloadBlob(file, file.name);
    return 'BROWSER DOWNLOAD / ' + file.name;
  };
  const readFileBytes = async (file: File | null) => {
    if (!file) return null;
    const bytes = await file.arrayBuffer();
    if (bytes.byteLength !== file.size) throw new Error(file.name + ' changed while it was being read.');
    return bytes;
  };
  const readSnapshotFromFile = async (file: File, fingerprint: V86MachineFingerprint) => {
    const max = DOORS98_V86_LIMITS.state + DOORS98_V86_LIMITS.header + STATE_MAGIC.length + 4;
    if (file.size < STATE_MAGIC.length + 5 || file.size > max) throw new Error('Selected VM snapshot is empty or exceeds the size limit.');
    return readDoors98V86Snapshot(await file.arrayBuffer(), fingerprint);
  };

  const startVirtualPc = async (snapshotFile: File | null = null) => {
    if (disposed || !opened) return;
    if (vmFrame && ['running', 'paused', 'starting'].includes(vmState) &&
        !window.confirm('Replace the current guest computer? Unsaved guest changes will be lost. Save a snapshot first if needed.')) return;
    clearVm();
    const runGeneration = ++generation;
    start.disabled = true;
    try {
      const selected = fileSelection();
      const machineSettings = settings();
      const policy = validateDoors98V86Selection(selected, machineSettings);
      const hostReserveBytes = selected.secondary && selected.secondary === generatedDisk ? generatedDisk.size : 0;
      if (policy.totalBytes + machineSettings.memoryMiB * 1048576 + hostReserveBytes > DOORS98_V86_LIMITS.workingSet) {
        throw new Error('Guest inputs, allocated RAM and retained blank-disk data exceed the 2,048 MiB working-set limit.');
      }
      postStatus('VALIDATING LOCAL FILES / ' + formatMiB(policy.totalBytes) + ' INPUT / NETWORK DISABLED');
      const buffers: Partial<Record<V86FileKey, ArrayBuffer>> = {};
      for (const key of ['engine', 'wasm', 'bios', 'vgaBios', 'boot', 'secondary', 'extra'] as V86FileKey[]) {
        const file = selected[key];
        if (file) buffers[key] = await readFileBytes(file) as ArrayBuffer;
        if (runGeneration !== generation || !opened) return;
      }
      const fingerprint = await fingerprintDoors98V86Machine(
        selected, machineSettings, window.crypto?.subtle, buffers,
      );
      if (runGeneration !== generation || !opened) return;
      let restoredState: ArrayBuffer | null = null;
      if (snapshotFile) {
        if (policy.totalBytes + snapshotFile.size + machineSettings.memoryMiB * 1048576 + hostReserveBytes > DOORS98_V86_LIMITS.workingSet) {
          throw new Error('Guest inputs, allocated RAM and the selected snapshot exceed the 2,048 MiB working-set limit.');
        }
        restoredState = await readSnapshotFromFile(snapshotFile, fingerprint);
      }
      if (runGeneration !== generation || !opened) return;
      const engineSha256 = fingerprint.assets.engine?.sha256;
      if (!engineSha256) throw new Error('The selected engine has no integrity fingerprint.');
      machineFingerprint = fingerprint;
      postStatus('MACHINE FINGERPRINT READY / ENGINE SHA-256 ' +
        engineSha256.slice(0, 16) + '… / SNAPSHOTS REQUIRE THESE EXACT INPUTS', 'good');
      const token = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
      const startMessage = {
        type: 'boot', token,
        engine: buffers.engine,
        wasm: buffers.wasm,
        bios: buffers.bios,
        vgaBios: buffers.vgaBios,
        boot: buffers.boot,
        secondary: buffers.secondary || null,
        extra: buffers.extra || null,
        bootType: machineSettings.bootType,
        extraType: machineSettings.extraType,
        memoryMiB: machineSettings.memoryMiB,
        hostReserveBytes,
        restoreState: restoredState,
      };
      const transfer = [
        buffers.engine!, buffers.wasm!, buffers.bios!, buffers.vgaBios!, buffers.boot!,
        ...(buffers.secondary ? [buffers.secondary] : []),
        ...(buffers.extra ? [buffers.extra] : []),
        ...(restoredState ? [restoredState] : []),
      ];
      const attachPort = (port: MessagePort) => {
        if (runGeneration !== generation || vmPort || !frame.isConnected) {
          try { port.close(); } catch { /* port no longer needed */ }
          return;
        }
        vmPort = port as V86Port;
        vmPort._curioidToken = token;
        vmPort.onmessage = async (event: MessageEvent<V86Message>) => {
          const message = event.data;
          if (!message || message.token !== token || runGeneration !== generation || !opened) return;
          if (message.type === 'status') {
            if (message.message === 'OPAQUE-ORIGIN GUEST CHANNEL READY') {
              handshakeReady = true;
              if (handshakeTimer) window.clearTimeout(handshakeTimer);
              handshakeTimer = 0;
            }
            if (message.state === 'running') {
              vmState = 'running';
              if (bootTimer) window.clearTimeout(bootTimer);
              bootTimer = 0;
            } else if (message.state === 'paused') vmState = 'paused';
            else if (message.state === 'stopped') {
              vmState = 'stopped';
              if (bootTimer) window.clearTimeout(bootTimer);
              bootTimer = 0;
            }
            postStatus(String(message.message || message.state || 'Virtual PC updated.'), 'normal');
            updateControls();
          } else if (message.type === 'ready') {
            postStatus('V86 ENGINE READY / GUEST INITIALIZING…');
          } else if (message.type === 'error') {
            vmState = 'error';
            saveBusy = false;
            pendingOperation = '';
            if (handshakeTimer) window.clearTimeout(handshakeTimer);
            if (bootTimer) window.clearTimeout(bootTimer);
            if (operationTimer) window.clearTimeout(operationTimer);
            handshakeTimer = bootTimer = operationTimer = 0;
            postStatus('VIRTUAL PC ERROR / ' + String(message.message || 'Unknown emulator failure').slice(0, 700), 'bad');
            updateControls();
          } else if (message.type === 'command-error') {
            if (message.operationId && message.operationId !== pendingOperation) return;
            if (message.operationId) finishOperation(message.operationId);
            if (message.fatal) {
              vmState = 'error';
              if (handshakeTimer) window.clearTimeout(handshakeTimer);
              if (bootTimer) window.clearTimeout(bootTimer);
              handshakeTimer = bootTimer = 0;
            }
            postStatus((message.fatal ? 'VIRTUAL PC BOOT FAILED' : 'GUEST COMMAND FAILED') +
              ' / ' + String(message.message || 'Operation did not complete.').slice(0, 500), 'bad');
            updateControls();
          } else if (message.type === 'state' && message.buffer instanceof ArrayBuffer) {
            const operationId = message.operationId || '';
            if (!operationId || operationId !== pendingOperation || !machineFingerprint) return;
            try {
              if (message.buffer.byteLength < 1 || message.buffer.byteLength > DOORS98_V86_LIMITS.state) {
                throw new Error('Guest snapshot is empty or exceeds 512 MiB.');
              }
              const blob = await createDoors98V86Snapshot(message.buffer, machineFingerprint);
              if (runGeneration !== generation || !opened || operationId !== pendingOperation) return;
              const stamp = new Date().toISOString().replace(/[:.]/g, '-');
              const file = new File([blob], 'doors98-virtual-pc-' + stamp + '.v86state', { type: blob.type });
              const destination = await saveArtifact(file);
              if (runGeneration !== generation || !opened || operationId !== pendingOperation) return;
              postStatus('SHA-256 VERIFIED VM SNAPSHOT SAVED / ' + formatMiB(file.size) + ' / ' + destination +
                ' / RESTORE REQUIRES THE EXACT SAME ENGINE, BIOS, DISKS AND SETTINGS.', 'good');
            } catch (error) {
              if (runGeneration === generation) postStatus('SNAPSHOT SAVE FAILED / ' + asMessage(error, 'Unknown error').slice(0, 500), 'bad');
            } finally {
              if (runGeneration === generation) finishOperation(operationId);
            }
          } else if (message.type === 'screenshot' && message.buffer instanceof ArrayBuffer) {
            const operationId = message.operationId || '';
            if (!operationId || operationId !== pendingOperation) return;
            try {
              if (message.buffer.byteLength < 1 || message.buffer.byteLength > 64 * 1024 * 1024) {
                throw new Error('Guest screenshot is empty or exceeds 64 MiB.');
              }
              const bytes = new Uint8Array(message.buffer);
              const owned = new ArrayBuffer(bytes.byteLength);
              new Uint8Array(owned).set(bytes);
              const file = new File([owned], 'doors98-guest-' + new Date().toISOString().replace(/[:.]/g, '-') + '.png', { type: 'image/png' });
              const destination = await saveArtifact(file);
              if (runGeneration !== generation || !opened || operationId !== pendingOperation) return;
              postStatus('GUEST SCREENSHOT SAVED / ' + (message.width || '?') + ' × ' + (message.height || '?') +
                ' / ' + formatMiB(file.size) + ' / ' + destination, 'good');
            } catch (error) {
              if (runGeneration === generation) postStatus('SCREENSHOT SAVE FAILED / ' + asMessage(error, 'Unknown error').slice(0, 400), 'bad');
            } finally {
              if (runGeneration === generation) finishOperation(operationId);
            }
          }
        };
        vmPort.start();
        try { vmPort.postMessage(startMessage, transfer); }
        catch (error) {
          try { vmPort.close(); } catch { /* already closed */ }
          vmPort = null;
          throw error;
        }
      };

      const frame = document.createElement('iframe');
      frame.title = 'Isolated Doors98 Virtual PC guest';
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.setAttribute('referrerpolicy', 'no-referrer');
      frame.style.cssText = 'display:block;width:100%;height:100%;min-height:320px;border:0;background:#101820;';
      frameHost.replaceChildren(frame);
      vmFrame = frame;
      screenShell.hidden = false;
      handshakeHandler = event => {
        const data = event.data as { type?: string; token?: string } | null;
        if (runGeneration !== generation || !frame.isConnected ||
            event.source !== frame.contentWindow || event.origin !== 'null' ||
            !data || typeof data !== 'object' || Array.isArray(data) ||
            data.type !== 'curioid-v86-ready' || data.token !== token ||
            event.ports?.length !== 1 || vmPort) return;
        const port = event.ports?.[0];
        if (!port) return;
        attachPort(port);
      };
      window.addEventListener('message', handshakeHandler);
      frame.addEventListener('load', () => {
        if (runGeneration !== generation || !frame.isConnected) return;
        handshakeTimer = window.setTimeout(() => {
          if (runGeneration === generation && !vmPort) {
            vmState = 'error';
            postStatus('PRIVATE V86 SANDBOX HANDSHAKE FAILED / Check the deployed doors98-v86-frame.html.', 'bad');
            updateControls();
          }
        }, 15000);
      }, { once: true });
      frame.addEventListener('error', () => {
        if (runGeneration === generation) {
          vmState = 'error';
          postStatus('VIRTUAL PC FRAME COULD NOT LOAD / Check the public asset path and CSP.', 'bad');
          updateControls();
        }
      }, { once: true });
      const sandboxUrl = new URL('../../doors98-v86-frame.html', window.location.href);
      sandboxUrl.searchParams.set('parentOrigin', window.location.origin);
      sandboxUrl.hash = 'curioid-token=' + token;
      frame.src = sandboxUrl.href;
      vmState = 'starting';
      postStatus(snapshotFile ? 'RESTORING VERIFIED SNAPSHOT…' : 'STARTING ISOLATED x86 GUEST…');
      updateControls();
      window.setTimeout(() => {
        if (runGeneration === generation && vmState === 'starting' && !handshakeReady) return;
        if (runGeneration === generation && vmState === 'starting') {
          postStatus('GUEST IS STILL INITIALIZING / Check the selected v86 JS/WASM pair and boot media.', 'normal');
        }
      }, 180000);
    } catch (error) {
      clearVm();
      postStatus('VIRTUAL PC COULD NOT START / ' + asMessage(error, 'Unknown error').slice(0, 700), 'bad');
    }
  };

  const getPreset = (name: string) => {
    const presets: Record<string, {
      boot: V86BootType; extra: V86ExtraType; memory: number; disk: number | null; note: string;
    }> = {
      'win9x-floppy': { boot: 'floppy', extra: 'cdrom', memory: 128, disk: 256, note: 'Windows 9x floppy-first workflow: boot floppy, blank HDD target and install CD.' },
      'win9x-cd': { boot: 'cdrom', extra: 'floppy', memory: 128, disk: 256, note: 'Windows 9x CD-first workflow with an optional support floppy.' },
      'freedos-floppy': { boot: 'floppy', extra: 'none', memory: 64, disk: 32, note: 'FreeDOS floppy-first workflow with an optional blank HDD.' },
      'linux-i386-live': { boot: 'cdrom', extra: 'none', memory: 256, disk: null, note: 'Experimental lightweight 32-bit Linux i386 live CD. No x86-64 or multicore guest support.' },
      'existing-disk': { boot: 'disk', extra: 'none', memory: 128, disk: null, note: 'Boot an existing disk image as the primary drive.' },
    };
    return presets[name];
  };
  const syncExtraDevice = () => {
    if (extraType.value === bootType.value) extraType.value = 'none';
    const active = extraType.value !== 'none';
    fields.extra!.disabled = !active;
    fields.extra!.accept = extraType.value === 'floppy'
      ? '.img,.ima,.dsk,application/octet-stream'
      : '.iso,.bin,application/octet-stream';
    if (!active) fields.extra!.value = '';
  };
  const updateFileLabels = () => {
    syncExtraDevice();
    const selected = fileSelection();
    const missing = (['engine', 'wasm', 'bios', 'vgaBios', 'boot'] as V86FileKey[]).filter(key => !selected[key]);
    if (missing.length) {
      postStatus('SELECT ' + missing.length + ' REQUIRED FILES / V86 JS, WASM, BIOS, VGA BIOS AND BOOT MEDIA.');
    } else {
      postStatus('READY / ' + bootType.value.toUpperCase() + ' FIRST / ' +
        (extraType.value === 'none' ? 'NO EXTRA DEVICE' : extraType.value.toUpperCase()) + ' / NETWORK DISABLED.');
    }
    if (selected.secondary) {
      diskStatus.textContent = 'ATTACHED HDD READY / ' + selected.secondary.name + ' / ' + formatMiB(selected.secondary.size) +
        '. It appears as primary HDD when booting from CD/DVD or floppy.';
    } else if (!generatedDisk) {
      diskStatus.textContent = 'No HDD attached. Create a blank image or select an existing disk if the guest installer needs a target.';
    }
  };

  const onPresetClick = (event: Event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-v86-preset]') : null;
    if (!button) return;
    const preset = getPreset(button.dataset.v86Preset || '');
    if (!preset) return;
    const currentDisk = fields.secondary!.files?.[0] || generatedDisk;
    if (currentDisk && preset.disk !== null &&
        !window.confirm('This preset keeps the selected disk but changes the boot-device arrangement. Continue?')) return;
    bootType.value = preset.boot;
    extraType.value = preset.extra;
    memory.value = String(preset.memory);
    if (preset.disk !== null && !fields.secondary!.files?.[0] && !generatedDisk) blankDiskSize.value = String(preset.disk);
    fields.extra!.value = '';
    if (presetNote) presetNote.textContent = preset.note + ' No installer media is downloaded or created.';
    updateFileLabels();
  };
  const onCreateDisk = async () => {
    if ((fields.secondary!.files?.[0] || generatedDisk) &&
        !window.confirm('Replace the currently selected installation disk? Its contents will no longer be attached to the next guest boot.')) return;
    try {
      const disk = createDoors98V86BlankDisk(Number(blankDiskSize.value));
      generatedDisk = disk;
      fields.secondary!.value = '';
      diskStatus.textContent = 'CREATING ' + disk.name.toUpperCase() + ' / ' + disk.size.toLocaleString() + ' BYTES…';
      updateFileLabels();
      let destination = 'SESSION ONLY';
      if (disk.size <= MAX_KEY_FILE_BYTES) {
        try {
          if (await options.saveArtifact(disk)) {
            destination = 'KEY RING';
            updateSnapshotPicker();
          } else {
            downloadBlob(disk, disk.name);
            destination = 'BROWSER DOWNLOAD';
          }
        } catch {
          downloadBlob(disk, disk.name);
          destination = 'BROWSER DOWNLOAD';
        }
      } else {
        const downloads = (window as Window & { curioidDownloads?: {
          status?: () => Promise<{ connected?: boolean }>;
          writeFile?: (blob: Blob, name: string, options: { userGesture: boolean }) => Promise<{ name?: string }>;
        } }).curioidDownloads;
        try {
          const state = await downloads?.status?.();
          if (state?.connected && downloads?.writeFile) {
            const result = await downloads.writeFile(disk, disk.name, { userGesture: true });
            destination = 'PC DOWNLOADS / ' + String(result.name || disk.name);
          } else {
            downloadBlob(disk, disk.name);
            destination = 'BROWSER DOWNLOAD';
          }
        } catch {
          downloadBlob(disk, disk.name);
          destination = 'BROWSER DOWNLOAD';
        }
      }
      if (generatedDisk === disk) {
        diskStatus.textContent = 'BLANK HDD READY / ' + disk.name + ' / ' + destination + ' / CONTAINS NO OPERATING SYSTEM.';
        postStatus('BLANK ' + blankDiskSize.value + ' MiB HDD CREATED / ' + destination + ' / READY FOR INSTALLATION.', 'good');
      }
    } catch (error) {
      diskStatus.textContent = 'DISK CREATION FAILED / ' + asMessage(error, 'Unknown error').slice(0, 400);
      postStatus(diskStatus.textContent, 'bad');
    }
  };
  const onStart = () => { void startVirtualPc(null); };
  const onPause = () => { if (vmPort && vmState === 'running') vmPort.postMessage({ type: 'pause', token: vmPort._curioidToken }); };
  const onResume = () => { if (vmPort && vmState === 'paused') vmPort.postMessage({ type: 'resume', token: vmPort._curioidToken }); };
  const onReset = () => {
    if (vmPort && ['running', 'paused'].includes(vmState) &&
        window.confirm('Reset the guest computer? Unsaved guest work may be lost.')) {
      vmPort.postMessage({ type: 'reset', token: vmPort._curioidToken });
    }
  };
  const onCtrlAltDel = () => {
    if (vmPort && vmState === 'running' && !saveBusy) vmPort.postMessage({ type: 'ctrl-alt-del', token: vmPort._curioidToken });
  };
  const onScreenshot = () => {
    if (!vmPort || saveBusy || !['running', 'paused'].includes(vmState)) return;
    const operationId = beginOperation('screenshot capture', 30000);
    postStatus('CAPTURING GUEST DISPLAY / SAVING PNG…');
    vmPort.postMessage({ type: 'screenshot', token: vmPort._curioidToken, operationId });
  };
  const onSave = () => {
    if (!vmPort || saveBusy || !['running', 'paused'].includes(vmState)) return;
    const operationId = beginOperation('snapshot save', 120000);
    postStatus('SAVING VM STATE / THIS MAY TAKE A WHILE…');
    vmPort.postMessage({ type: 'save', token: vmPort._curioidToken, operationId });
  };
  const onRestoreChange = () => {
    const file = restore.files?.[0] || null;
    restore.value = '';
    if (file) void startVirtualPc(file);
  };
  const onRestoreKey = async () => {
    const id = snapshotPicker.value;
    if (!id || !opened || disposed) return;
    try {
      const blob = await options.readKeyRingFile(id);
      const item = options.listKeyRingFiles().find(file => file.id === id);
      if (!item || !item.name.toLowerCase().endsWith('.v86state') || blob.size !== item.sizeBytes) {
        throw new Error('The selected Key Ring file is not a valid unchanged VM snapshot.');
      }
      const file = new File([blob], item.name, { type: 'application/vnd.curioid.v86-state' });
      await startVirtualPc(file);
    } catch (error) {
      postStatus('KEY RING SNAPSHOT COULD NOT BE READ / ' + asMessage(error, 'Unknown error').slice(0, 400), 'bad');
    }
  };
  const onStop = () => {
    clearVm();
    postStatus('GUEST STOPPED / SANDBOX FRAME AND WORKERS RELEASED.', 'good');
  };
  const onFileChange = () => updateFileLabels();
  const onRestoreKeyClick = () => { void onRestoreKey(); };
  const onCreateDiskClick = () => { void onCreateDisk(); };

  panel.addEventListener('click', onPresetClick);
  start.addEventListener('click', onStart);
  pause.addEventListener('click', onPause);
  resume.addEventListener('click', onResume);
  reset.addEventListener('click', onReset);
  ctrlAltDel.addEventListener('click', onCtrlAltDel);
  screenshot.addEventListener('click', onScreenshot);
  save.addEventListener('click', onSave);
  restore.addEventListener('change', onRestoreChange);
  restoreKey.addEventListener('click', onRestoreKeyClick);
  stop.addEventListener('click', onStop);
  createDisk.addEventListener('click', onCreateDiskClick);
  Object.values(fields).forEach(field => field!.addEventListener('change', onFileChange));
  bootType.addEventListener('change', updateFileLabels);
  extraType.addEventListener('change', updateFileLabels);
  snapshotPicker.addEventListener('change', updateControls);
  syncExtraDevice();
  updateFileLabels();
  updateControls();

  return {
    async open() {
      if (disposed) return;
      opened = true;
      panel.hidden = false;
      updateSnapshotPicker();
      updateControls();
      postStatus('VIRTUAL PC READY / SUPPLY V86 ENGINE, FIRMWARE AND LEGALLY OWNED GUEST MEDIA.');
    },
    close() {
      opened = false;
      clearVm();
      panel.hidden = true;
    },
    pause() {
      if (vmPort && vmState === 'running') vmPort.postMessage({ type: 'pause', token: vmPort._curioidToken });
    },
    resume() {
      if (vmPort && vmState === 'paused') vmPort.postMessage({ type: 'resume', token: vmPort._curioidToken });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      opened = false;
      clearVm();
      panel.removeEventListener('click', onPresetClick);
      start.removeEventListener('click', onStart);
      pause.removeEventListener('click', onPause);
      resume.removeEventListener('click', onResume);
      reset.removeEventListener('click', onReset);
      ctrlAltDel.removeEventListener('click', onCtrlAltDel);
      screenshot.removeEventListener('click', onScreenshot);
      save.removeEventListener('click', onSave);
      restore.removeEventListener('change', onRestoreChange);
      stop.removeEventListener('click', onStop);
      restoreKey.removeEventListener('click', onRestoreKeyClick);
      createDisk.removeEventListener('click', onCreateDiskClick);
      Object.values(fields).forEach(field => field!.removeEventListener('change', onFileChange));
      bootType.removeEventListener('change', updateFileLabels);
      extraType.removeEventListener('change', updateFileLabels);
      snapshotPicker.removeEventListener('change', updateControls);
    },
  };
}
