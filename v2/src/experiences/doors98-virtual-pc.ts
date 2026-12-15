const V86_LIMITS = Object.freeze({
  engine: 32 * 1024 * 1024,
  wasm: 64 * 1024 * 1024,
  bios: 4 * 1024 * 1024,
  vgaBios: 4 * 1024 * 1024,
  boot: 768 * 1024 * 1024,
  secondary: 512 * 1024 * 1024,
  extra: 768 * 1024 * 1024,
  floppy: 8 * 1024 * 1024,
  restoreState: 512 * 1024 * 1024,
  total: 1536 * 1024 * 1024,
  workingSet: 2048 * 1024 * 1024,
});

type V86BootType = 'cdrom' | 'floppy' | 'disk';
type V86ExtraType = 'none' | 'cdrom' | 'floppy';

interface V86BootPayload {
  readonly type: 'boot';
  readonly bootType: V86BootType;
  readonly extraType: V86ExtraType;
  readonly memoryMiB: number;
  readonly engine: ArrayBuffer;
  readonly wasm: ArrayBuffer;
  readonly bios: ArrayBuffer;
  readonly vgaBios: ArrayBuffer;
  readonly boot: ArrayBuffer;
  readonly secondary?: ArrayBuffer;
  readonly extra?: ArrayBuffer;
  readonly restoreState: ArrayBuffer | null;
}

interface V86FrameMessage {
  readonly type?: string;
  readonly token?: string;
  readonly state?: string;
  readonly message?: string;
  readonly buffer?: ArrayBuffer;
  readonly width?: number;
  readonly height?: number;
  readonly operationId?: string;
  readonly fatal?: boolean;
}

export interface Doors98VirtualPcController {
  open(): void;
  close(): void;
  pause(): void;
  resume(): void;
  dispose(): void;
}

function readSelectedFile(input: HTMLInputElement, label: string, maximumBytes: number, required = true): Promise<ArrayBuffer | null> {
  const file = input.files?.[0];
  if (!file) {
    if (required) throw new Error('Select ' + label + ' before starting the Virtual PC.');
    return Promise.resolve(null);
  }
  if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > maximumBytes) {
    throw new Error(label + ' must be between 1 byte and ' + Math.floor(maximumBytes / (1024 * 1024)) + ' MiB.');
  }
  return file.arrayBuffer();
}

function saveLocalDownload(buffer: ArrayBuffer, fileName: string, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([buffer], { type: mimeType }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.hidden = true;
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function randomFrameToken(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
}

export function createDoors98VirtualPc(root: HTMLElement): Doors98VirtualPcController {
  const panel = root.querySelector<HTMLElement>('[data-vpc-root]');
  const frameSlot = root.querySelector<HTMLElement>('[data-vpc-frame-slot]');
  const status = root.querySelector<HTMLElement>('[data-vpc-status]');
  const engineInput = root.querySelector<HTMLInputElement>('[data-vpc-engine]');
  const wasmInput = root.querySelector<HTMLInputElement>('[data-vpc-wasm]');
  const biosInput = root.querySelector<HTMLInputElement>('[data-vpc-bios]');
  const vgaBiosInput = root.querySelector<HTMLInputElement>('[data-vpc-vga-bios]');
  const bootInput = root.querySelector<HTMLInputElement>('[data-vpc-boot]');
  const secondaryInput = root.querySelector<HTMLInputElement>('[data-vpc-secondary]');
  const extraInput = root.querySelector<HTMLInputElement>('[data-vpc-extra]');
  const restoreInput = root.querySelector<HTMLInputElement>('[data-vpc-restore]');
  const bootType = root.querySelector<HTMLSelectElement>('[data-vpc-boot-type]');
  const extraType = root.querySelector<HTMLSelectElement>('[data-vpc-extra-type]');
  const memory = root.querySelector<HTMLSelectElement>('[data-vpc-memory]');
  const startButton = root.querySelector<HTMLButtonElement>('[data-vpc-start]');
  const pauseButton = root.querySelector<HTMLButtonElement>('[data-vpc-pause]');
  const resumeButton = root.querySelector<HTMLButtonElement>('[data-vpc-resume]');
  const resetButton = root.querySelector<HTMLButtonElement>('[data-vpc-reset]');
  const keyButton = root.querySelector<HTMLButtonElement>('[data-vpc-ctrl-alt-del]');
  const saveButton = root.querySelector<HTMLButtonElement>('[data-vpc-save]');
  const screenshotButton = root.querySelector<HTMLButtonElement>('[data-vpc-screenshot]');
  const stopButton = root.querySelector<HTMLButtonElement>('[data-vpc-stop]');
  const frameSource = panel?.dataset.vpcFrameSrc || '';

  if (!panel || !frameSlot || !status || !engineInput || !wasmInput || !biosInput ||
      !vgaBiosInput || !bootInput || !secondaryInput || !extraInput || !restoreInput || !bootType ||
      !extraType || !memory || !startButton || !pauseButton || !resumeButton ||
      !resetButton || !keyButton || !saveButton || !screenshotButton || !stopButton ||
      !frameSource) {
    throw new Error('Doors98 Virtual PC controls are incomplete.');
  }

  let iframe: HTMLIFrameElement | null = null;
  let port: MessagePort | null = null;
  let token = '';
  let pendingBoot: V86BootPayload | null = null;
  let opened = false;
  let disposed = false;
  let running = false;
  let paused = false;
  let handshakeTimer: number | undefined;
  let nextOperationId = 0;

  const setStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
    status.textContent = message;
    status.dataset.tone = tone;
  };

  const updateControls = () => {
    const connected = !!port;
    startButton.disabled = !opened || connected || disposed;
    pauseButton.disabled = !connected || !running || paused;
    resumeButton.disabled = !connected || !paused;
    resetButton.disabled = !connected || !running;
    keyButton.disabled = !connected || !running;
    saveButton.disabled = !connected || (!running && !paused);
    screenshotButton.disabled = !connected || (!running && !paused);
    stopButton.disabled = !connected;
  };

  const clearHandshakeTimer = () => {
    if (handshakeTimer !== undefined) window.clearTimeout(handshakeTimer);
    handshakeTimer = undefined;
  };

  const removeFrame = () => {
    clearHandshakeTimer();
    window.removeEventListener('message', onFrameReady);
    port?.close();
    port = null;
    iframe?.remove();
    iframe = null;
    token = '';
    pendingBoot = null;
    running = false;
    paused = false;
    frameSlot.hidden = true;
    updateControls();
  };

  const onPortMessage = (event: MessageEvent<V86FrameMessage>) => {
    const message = event.data;
    if (!message || message.token !== token) return;
    if (message.type === 'status') {
      running = message.state === 'running';
      paused = message.state === 'paused';
      if (message.state === 'stopped') {
        running = false;
        paused = false;
      }
      setStatus(message.message || 'Virtual PC: ' + (message.state || 'connected').toUpperCase(),
        message.state === 'running' ? 'good' : 'normal');
      updateControls();
      return;
    }
    if (message.type === 'ready') {
      setStatus('V86 ENGINE INITIALIZED / WAITING FOR GUEST HARDWARE…');
      return;
    }
    if (message.type === 'error' || message.type === 'command-error') {
      setStatus((message.message || 'Virtual PC reported an error.').slice(0, 360), 'bad');
      if (message.fatal) {
        running = false;
        paused = false;
      }
      updateControls();
      return;
    }
    if (message.type === 'state' && message.buffer instanceof ArrayBuffer) {
      saveLocalDownload(message.buffer, 'CURIOID-DOORS98-VIRTUAL-PC-STATE-' + new Date().toISOString().slice(0, 10) + '.bin', 'application/octet-stream');
      setStatus('VM SNAPSHOT SAVED / KEEP THIS FILE TO RESTORE THE LOCAL GUEST.', 'good');
      return;
    }
    if (message.type === 'screenshot' && message.buffer instanceof ArrayBuffer) {
      saveLocalDownload(message.buffer, 'CURIOID-DOORS98-VIRTUAL-PC-SCREENSHOT-' + new Date().toISOString().slice(0, 10) + '.png', 'image/png');
      setStatus('GUEST SCREENSHOT SAVED / ' + (message.width || 0) + ' × ' + (message.height || 0) + '.', 'good');
    }
  };

  const onFrameReady = (event: MessageEvent) => {
    if (!iframe || event.source !== iframe.contentWindow || event.origin !== 'null') return;
    const message = event.data as V86FrameMessage | null;
    if (!message || message.type !== 'curioid-v86-ready' || message.token !== token || event.ports.length !== 1) return;
    clearHandshakeTimer();
    const connectedPort = event.ports[0];
    if (!connectedPort) {
      setStatus('VIRTUAL PC CHANNEL COULD NOT BE ESTABLISHED.', 'bad');
      return;
    }
    port = connectedPort;
    connectedPort.onmessage = onPortMessage;
    connectedPort.start();
    const payload = pendingBoot;
    pendingBoot = null;
    if (!payload) {
      setStatus('PRIVATE GUEST CHANNEL READY / NO BOOT PAYLOAD WAS RETAINED.', 'bad');
      updateControls();
      return;
    }
    const transfer = [payload.engine, payload.wasm, payload.bios, payload.vgaBios, payload.boot];
    if (payload.secondary) transfer.push(payload.secondary);
    if (payload.extra) transfer.push(payload.extra);
    if (payload.restoreState) transfer.push(payload.restoreState);
    connectedPort.postMessage(payload, transfer);
    setStatus('PRIVATE GUEST CHANNEL READY / LOADING THE SELECTED LOCAL ENGINE…', 'good');
    updateControls();
  };

  const readBootPayload = async (): Promise<V86BootPayload> => {
    const selectedBootType = bootType.value as V86BootType;
    const selectedExtraType = extraType.value as V86ExtraType;
    const memoryMiB = Number(memory.value);
    if (!['cdrom', 'floppy', 'disk'].includes(selectedBootType) ||
        !['none', 'cdrom', 'floppy'].includes(selectedExtraType) ||
        ![64, 128, 256].includes(memoryMiB)) {
      throw new Error('Choose a supported boot device, extra device and memory size.');
    }
    if (selectedExtraType !== 'none' && selectedExtraType === selectedBootType) {
      throw new Error('The extra device must be a different device type from the primary boot device.');
    }
    const bootLimit = selectedBootType === 'floppy' ? V86_LIMITS.floppy : V86_LIMITS.boot;
    const extraLimit = selectedExtraType === 'floppy' ? V86_LIMITS.floppy : V86_LIMITS.extra;
    const [engine, wasm, bios, vgaBios, boot, secondary, extra, restoreState] = await Promise.all([
      readSelectedFile(engineInput, 'the v86 JavaScript engine', V86_LIMITS.engine),
      readSelectedFile(wasmInput, 'the matching v86 WebAssembly file', V86_LIMITS.wasm),
      readSelectedFile(biosInput, 'the guest BIOS', V86_LIMITS.bios),
      readSelectedFile(vgaBiosInput, 'the VGA BIOS', V86_LIMITS.vgaBios),
      readSelectedFile(bootInput, 'a local guest boot image', bootLimit),
      readSelectedFile(secondaryInput, 'a secondary hard disk image', V86_LIMITS.secondary, false),
      readSelectedFile(extraInput, 'the extra guest image', extraLimit, selectedExtraType !== 'none'),
      readSelectedFile(restoreInput, 'the VM snapshot', V86_LIMITS.restoreState, false),
    ]);
    if (!engine || !wasm || !bios || !vgaBios || !boot) {
      throw new Error('The required local v86 engine, WASM, BIOS and boot image are missing.');
    }
    if ((selectedExtraType === 'none' && extra) || (selectedExtraType !== 'none' && !extra)) {
      throw new Error('The extra device type and extra image must be selected together.');
    }
    const total = engine.byteLength + wasm.byteLength + bios.byteLength + vgaBios.byteLength +
      boot.byteLength + (secondary?.byteLength || 0) + (extra?.byteLength || 0);
    const working = total + (restoreState?.byteLength || 0) + memoryMiB * 1024 * 1024;
    if (total > V86_LIMITS.total || working > V86_LIMITS.workingSet) {
      throw new Error('The selected files, snapshot and RAM exceed the Virtual PC memory safety limits.');
    }
    const payload: V86BootPayload = {
      type: 'boot',
      bootType: selectedBootType,
      extraType: selectedExtraType,
      memoryMiB,
      engine,
      wasm,
      bios,
      vgaBios,
      boot,
      ...(secondary ? { secondary } : {}),
      ...(extra ? { extra } : {}),
      restoreState,
    };
    return payload;
  };

  const start = async () => {
    if (!opened || port || disposed) return;
    startButton.disabled = true;
    setStatus('CHECKING LOCAL INPUTS AND PREPARING AN ISOLATED GUEST…');
    try {
      pendingBoot = await readBootPayload();
      if (disposed || !opened) {
        pendingBoot = null;
        updateControls();
        return;
      }
      token = randomFrameToken();
      const url = new URL(frameSource, window.location.href);
      if (url.origin !== window.location.origin) throw new Error('The Virtual PC frame must remain on this CURIOID origin.');
      url.searchParams.set('parentOrigin', window.location.origin);
      url.hash = 'curioid-token=' + token;
      iframe = document.createElement('iframe');
      iframe.title = 'Isolated Doors98 Virtual PC guest display';
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.referrerPolicy = 'no-referrer';
      iframe.loading = 'eager';
      iframe.src = url.toString();
      iframe.className = 'd98-vpc-frame';
      frameSlot.replaceChildren(iframe);
      frameSlot.hidden = false;
      window.addEventListener('message', onFrameReady);
      handshakeTimer = window.setTimeout(() => {
        if (!port) {
          removeFrame();
          setStatus('GUEST CHANNEL TIMEOUT / CHECK THE LOCAL FRAME ASSET AND RELOAD DOORS98.', 'bad');
        }
      }, 20000);
      setStatus('WAITING FOR THE OPAQUE-ORIGIN GUEST CHANNEL…');
    } catch (error) {
      pendingBoot = null;
      setStatus(String(error).slice(0, 360), 'bad');
      updateControls();
    }
  };

  const sendCommand = (type: string) => {
    if (!port) return;
    const operationId = String(++nextOperationId);
    port.postMessage({ type, token, operationId });
  };

  const onStart = () => { void start(); };
  const onPause = () => sendCommand('pause');
  const onResume = () => sendCommand('resume');
  const onReset = () => sendCommand('reset');
  const onKey = () => sendCommand('ctrl-alt-del');
  const onSave = () => sendCommand('save');
  const onScreenshot = () => sendCommand('screenshot');
  const onStop = () => {
    if (port) {
      try { port.postMessage({ type: 'stop', token }); } catch { /* the guest may already have closed */ }
    }
    removeFrame();
    setStatus('VIRTUAL PC STOPPED / GUEST MEMORY RELEASED.');
  };

  startButton.addEventListener('click', onStart);
  pauseButton.addEventListener('click', onPause);
  resumeButton.addEventListener('click', onResume);
  resetButton.addEventListener('click', onReset);
  keyButton.addEventListener('click', onKey);
  saveButton.addEventListener('click', onSave);
  screenshotButton.addEventListener('click', onScreenshot);
  stopButton.addEventListener('click', onStop);
  updateControls();

  return {
    open() {
      if (disposed) return;
      opened = true;
      panel.hidden = false;
      setStatus('VIRTUAL PC READY / SUPPLY MATCHING LOCAL V86 FILES AND YOUR OWN GUEST MEDIA.');
      updateControls();
    },
    close() {
      if (port) {
        try { port.postMessage({ type: 'stop', token }); } catch { /* the guest may already have closed */ }
      }
      removeFrame();
      opened = false;
      panel.hidden = true;
    },
    pause() {
      if (port && running && !paused) sendCommand('pause');
    },
    resume() {
      if (port && paused) sendCommand('resume');
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (port) {
        try { port.postMessage({ type: 'stop', token }); } catch { /* the guest may already have closed */ }
      }
      removeFrame();
      opened = false;
      startButton.removeEventListener('click', onStart);
      pauseButton.removeEventListener('click', onPause);
      resumeButton.removeEventListener('click', onResume);
      resetButton.removeEventListener('click', onReset);
      keyButton.removeEventListener('click', onKey);
      saveButton.removeEventListener('click', onSave);
      screenshotButton.removeEventListener('click', onScreenshot);
      stopButton.removeEventListener('click', onStop);
    },
  };
}
