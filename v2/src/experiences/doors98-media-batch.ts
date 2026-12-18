import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue } from '../lib/storage/model.ts';
import type { Doors98ArcadeClassicsGame } from './doors98-arcade-classics-batch.ts';

export const DOORS98_MEDIA_IDS = Object.freeze([
  'voice-recorder', 'audio-workbench', 'mail-composer', 'dictation-desk', 'metronome', 'speech-studio',
  'pdf-viewer', 'video-viewer', 'image-lab', 'screen-capture', 'camera-booth', 'screen-recorder', 'media-library',
] as const);
export type Doors98MediaId = typeof DOORS98_MEDIA_IDS[number];

interface MediaRecord {
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
  readonly fields: Readonly<Record<string, string | number | boolean>>;
}

function required<T extends Element>(root: HTMLElement, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error('Doors98 Media Desk is missing ' + selector + '.');
  return element;
}
function makeGame(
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
function safeRecords(value: unknown): MediaRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is MediaRecord => {
    if (!item || typeof item !== 'object') return false;
    const record = item as Record<string, unknown>;
    return typeof record.id === 'string' && typeof record.title === 'string' &&
      typeof record.createdAt === 'string' && !!record.fields &&
      typeof record.fields === 'object' && !Array.isArray(record.fields);
  }).slice(0, 250);
}
async function loadRecords(storage: AppStorage, id: Doors98MediaId): Promise<MediaRecord[]> {
  return safeRecords(await storage.get('media-' + id));
}
async function saveRecords(storage: AppStorage, id: Doors98MediaId, records: readonly MediaRecord[]): Promise<void> {
  const key = 'media-' + id;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const current = await storage.getRecord(key);
    if (await storage.compareAndPut(key, current?.updatedAt ?? null, records as unknown as JsonValue)) return;
  }
  throw new Error('Another Doors98 tab changed this list. Reopen this program before saving again.');
}
function makeRecord(title: string, fields: Record<string, string | number | boolean>): MediaRecord {
  return { id: 'item-' + crypto.randomUUID(), title: title.slice(0, 160), createdAt: new Date().toISOString(), fields };
}
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = filename; anchor.hidden = true;
  document.body.append(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}
function downloadText(filename: string, text: string, type = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob([text], { type }), filename);
}
function releaseUrl(value: string): void { if (value) URL.revokeObjectURL(value); }
function safeFilename(value: string, fallback: string): string {
  return String(value || fallback).replace(/[\u0000-\u001f\u007f/\\<>:"|?*]/g, '_').slice(0, 120) || fallback;
}

function createToneStudio(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const frequency = required<HTMLInputElement>(root, '[data-tone-frequency]');
    const waveform = required<HTMLSelectElement>(root, '[data-tone-wave]');
    const volume = required<HTMLInputElement>(root, '[data-tone-volume]');
    const display = required<HTMLElement>(root, '[data-tone-display]');
    const status = required<HTMLElement>(root, '[data-tone-status]');
    const start = required<HTMLButtonElement>(root, '[data-tone-start]');
    const stopButton = required<HTMLButtonElement>(root, '[data-tone-stop]');
    let context: AudioContext | null = null;
    let oscillator: OscillatorNode | null = null;
    let gain: GainNode | null = null;
    const render = () => { display.textContent = Math.round(Number(frequency.value) || 440) + ' HZ / ' + waveform.value.toUpperCase(); };
    const stop = async (message: string) => {
      try { oscillator?.stop(); } catch { /* oscillator may already have stopped */ }
      oscillator?.disconnect(); gain?.disconnect(); oscillator = null; gain = null;
      if (context && context.state !== 'closed') await context.close().catch(() => undefined);
      context = null; start.disabled = false; stopButton.disabled = true; status.textContent = message;
    };
    listen(frequency, 'input', () => { if (oscillator) oscillator.frequency.setTargetAtTime(Number(frequency.value), context!.currentTime, 0.015); render(); });
    listen(waveform, 'change', () => { if (oscillator) oscillator.type = waveform.value as OscillatorType; render(); });
    listen(volume, 'input', () => { if (gain && context) gain.gain.setTargetAtTime(Number(volume.value) / 100, context.currentTime, 0.015); });
    listen(start, 'click', async () => {
      if (oscillator) return;
      const AudioContextCtor = window.AudioContext;
      if (!AudioContextCtor) { status.textContent = 'WEB AUDIO IS UNAVAILABLE IN THIS BROWSER.'; return; }
      try {
        context = new AudioContextCtor();
        await context.resume();
        oscillator = context.createOscillator(); gain = context.createGain();
        oscillator.type = waveform.value as OscillatorType;
        oscillator.frequency.value = Number(frequency.value) || 440;
        gain.gain.value = Math.max(0, Math.min(0.4, (Number(volume.value) || 0) / 100));
        oscillator.connect(gain); gain.connect(context.destination); oscillator.start();
        start.disabled = true; stopButton.disabled = false;
        status.textContent = 'TONE PLAYING / USER-STARTED LOCAL OSCILLATOR.';
      } catch (error) {
        await stop('AUDIO START FAILED / ' + String((error as Error).message || error).slice(0, 120));
      }
    });
    listen(stopButton, 'click', () => { void stop('TONE STOPPED.'); });
    render();
    return { close() { void stop('TONE STOPPED WHEN PROGRAM CLOSED.'); }, pause() { void stop('TONE STOPPED WHEN DESKTOP PAUSED.'); }, dispose() { void stop('TONE STUDIO DISPOSED.'); } };
  });
}
function createAudioWorkbench(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const file = required<HTMLInputElement>(root, '[data-audio-file]');
    const audio = required<HTMLAudioElement>(root, '[data-audio-player]');
    const rate = required<HTMLSelectElement>(root, '[data-audio-rate]');
    const status = required<HTMLElement>(root, '[data-audio-status]');
    const eject = required<HTMLButtonElement>(root, '[data-audio-eject]');
    let url = '';
    const release = () => { audio.pause(); audio.removeAttribute('src'); audio.load(); releaseUrl(url); url = ''; eject.disabled = true; };
    listen(file, 'change', () => {
      const selected = file.files?.[0];
      if (!selected) return;
      if (!selected.type.startsWith('audio/') || selected.size < 1 || selected.size > 64 * 1024 * 1024) {
        release(); file.value = ''; status.textContent = 'CHOOSE A LOCAL AUDIO FILE UP TO 64 MIB.'; return;
      }
      release(); url = URL.createObjectURL(selected); audio.src = url; audio.load();
      audio.playbackRate = Number(rate.value) || 1; eject.disabled = false;
      status.textContent = 'LOCAL AUDIO LOADED / PRESS PLAY WHEN READY / NOT UPLOADED.';
    });
    listen(rate, 'change', () => { audio.playbackRate = Number(rate.value) || 1; });
    listen(eject, 'click', () => { release(); file.value = ''; status.textContent = 'LOCAL AUDIO EJECTED.'; });
    listen(audio, 'play', () => { status.textContent = 'PLAYING LOCAL FILE.'; });
    listen(audio, 'pause', () => { status.textContent = 'AUDIO PAUSED.'; });
    return { close() { release(); file.value = ''; }, pause() { audio.pause(); }, dispose: release };
  });
}
function createMailComposer(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const to = required<HTMLInputElement>(root, '[data-mail-to]');
    const subject = required<HTMLInputElement>(root, '[data-mail-subject]');
    const body = required<HTMLTextAreaElement>(root, '[data-mail-body]');
    const status = required<HTMLElement>(root, '[data-mail-status]');
    const save = required<HTMLButtonElement>(root, '[data-mail-save]');
    const exportButton = required<HTMLButtonElement>(root, '[data-mail-export]');
    const list = required<HTMLElement>(root, '[data-mail-drafts]');
    let drafts: MediaRecord[] = [];
    let selected = '';
    const render = () => {
      list.replaceChildren();
      for (const draft of drafts.slice().reverse()) {
        const row = document.createElement('div'); row.className = 'd98-media-item';
        const title = document.createElement('strong'); title.textContent = draft.title;
        const summary = document.createElement('small'); summary.textContent = 'TO: ' + String(draft.fields.to || '(not set)') + ' / ' + new Date(draft.createdAt).toLocaleString();
        const actions = document.createElement('div'); actions.className = 'd98-media-actions';
        const load = document.createElement('button'); load.type = 'button'; load.dataset.mailLoad = draft.id; load.textContent = 'LOAD';
        const remove = document.createElement('button'); remove.type = 'button'; remove.dataset.mailRemove = draft.id; remove.textContent = 'DELETE';
        actions.append(load, remove); row.append(title, summary, actions); list.append(row);
      }
      exportButton.disabled = !selected || !drafts.some(item => item.id === selected);
    };
    listen(save, 'click', async () => {
      const title = subject.value.trim();
      const text = body.value.trim();
      if (!title || !text) { status.textContent = 'SUBJECT AND MESSAGE ARE REQUIRED.'; return; }
      if (drafts.length >= 100) { status.textContent = 'DRAFT LIMIT REACHED / EXPORT OR REMOVE OLD DRAFTS.'; return; }
      const record = makeRecord(title, { to: to.value.trim().slice(0, 240), subject: title.slice(0, 240), body: text.slice(0, 20000) });
      try { const next = [...drafts, record]; await saveRecords(storage, 'mail-composer', next); drafts = next; selected = record.id; render(); status.textContent = 'DRAFT SAVED LOCALLY / NOT SENT.'; }
      catch (error) { status.textContent = 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 140); }
    });
    listen(list, 'click', async event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-mail-load],[data-mail-remove]') : null;
      const id = button?.dataset.mailLoad || button?.dataset.mailRemove || '';
      const record = drafts.find(item => item.id === id);
      if (!record || !button) return;
      if (button.dataset.mailLoad) {
        selected = record.id; to.value = String(record.fields.to || '');
        subject.value = String(record.fields.subject || record.title); body.value = String(record.fields.body || '');
        status.textContent = 'DRAFT LOADED / NOT SENT.';
      } else {
        try {
          const next = drafts.filter(item => item.id !== id);
          await saveRecords(storage, 'mail-composer', next); drafts = next;
          if (selected === id) selected = ''; render(); status.textContent = 'LOCAL DRAFT DELETED.';
        } catch (error) { status.textContent = 'DELETE FAILED / ' + String((error as Error).message || error).slice(0, 140); }
      }
    });
    listen(exportButton, 'click', () => {
      const record = drafts.find(item => item.id === selected);
      if (!record) return;
      const cleanHeader = (value: string) => value.replace(/[\r\n]+/g, ' ').slice(0, 240);
      const eml = 'To: ' + cleanHeader(String(record.fields.to || '')) + '\r\nSubject: ' +
        cleanHeader(String(record.fields.subject || record.title)) + '\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n' +
        String(record.fields.body || '').replace(/\r?\n/g, '\r\n');
      downloadText(safeFilename(record.title, 'doors98-draft') + '.eml', eml, 'message/rfc822;charset=utf-8');
    });
    return { async open() { drafts = await loadRecords(storage, 'mail-composer'); render(); status.textContent = drafts.length + ' LOCAL DRAFT(S) / NO MESSAGE SENT.'; } };
  });
}
function createTranscriptDesk(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const text = required<HTMLTextAreaElement>(root, '[data-transcript-text]');
    const add = required<HTMLButtonElement>(root, '[data-transcript-stamp]');
    const save = required<HTMLButtonElement>(root, '[data-transcript-save]');
    const exportButton = required<HTMLButtonElement>(root, '[data-transcript-export]');
    const status = required<HTMLElement>(root, '[data-transcript-status]');
    const update = () => { exportButton.disabled = !text.value.trim(); };
    listen(add, 'click', () => {
      const stamp = new Date();
      const time = stamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      text.value += (text.value.trim() ? '\n' : '') + '[' + time + '] ';
      text.focus(); update(); status.textContent = 'TIMESTAMP INSERTED / TYPE THE SPOKEN WORDS MANUALLY.';
    });
    listen(text, 'input', update);
    listen(save, 'click', async () => {
      const value = text.value.trim();
      if (!value) { status.textContent = 'ENTER OR TRANSCRIBE TEXT FIRST.'; return; }
      try {
        const current = await storage.getRecord('media-transcript-desk');
        const next = { text: value.slice(0, 100000), updatedAt: new Date().toISOString() };
        const saved = await storage.compareAndPut('media-transcript-desk', current?.updatedAt ?? null, next as unknown as JsonValue);
        if (!saved) throw new Error('The transcript changed in another tab. Reopen before saving.');
        status.textContent = 'TRANSCRIPT SAVED IN THE DOORS98 OWNER NAMESPACE.';
      } catch (error) { status.textContent = 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 140); }
    });
    listen(exportButton, 'click', () => { if (text.value.trim()) downloadText('doors98-transcript.txt', text.value); });
    return { async open() {
      const value = await storage.get('media-transcript-desk') as { text?: unknown } | null;
      if (value && typeof value.text === 'string') text.value = value.text.slice(0, 100000);
      update(); status.textContent = text.value ? 'LOCAL TRANSCRIPT RESTORED.' : 'READY / MANUAL TRANSCRIPTION DESK.';
    } };
  });
}
function createMetronome(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const bpm = required<HTMLInputElement>(root, '[data-metronome-bpm]');
    const signature = required<HTMLSelectElement>(root, '[data-metronome-signature]');
    const display = required<HTMLElement>(root, '[data-metronome-count]');
    const status = required<HTMLElement>(root, '[data-metronome-status]');
    const start = required<HTMLButtonElement>(root, '[data-metronome-start]');
    const stopButton = required<HTMLButtonElement>(root, '[data-metronome-stop]');
    let timer = 0, beat = 0, context: AudioContext | null = null;
    const count = () => {
      const total = Number(signature.value) || 4;
      beat = beat % total + 1; display.textContent = beat + ' / ' + total;
      if (!context || context.state !== 'running') return;
      const oscillator = context.createOscillator(), gain = context.createGain();
      oscillator.frequency.value = beat === 1 ? 1050 : 760;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.045);
      oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + 0.05);
    };
    const stop = async (message: string) => {
      if (timer) window.clearInterval(timer);
      timer = 0; beat = 0; display.textContent = '0 / ' + signature.value;
      if (context && context.state !== 'closed') await context.close().catch(() => undefined);
      context = null; start.disabled = false; stopButton.disabled = true; status.textContent = message;
    };
    listen(start, 'click', async () => {
      const tempo = Number(bpm.value);
      if (!Number.isFinite(tempo) || tempo < 30 || tempo > 240) { status.textContent = 'TEMPO MUST BE BETWEEN 30 AND 240 BPM.'; return; }
      const Ctor = window.AudioContext;
      if (!Ctor) { status.textContent = 'WEB AUDIO IS UNAVAILABLE / VISUAL COUNT ONLY.'; return; }
      try {
        context = new Ctor(); await context.resume(); count();
        timer = window.setInterval(count, 60000 / tempo);
        start.disabled = true; stopButton.disabled = false; status.textContent = 'METRONOME RUNNING / ' + tempo + ' BPM.';
      } catch (error) { await stop('AUDIO START FAILED / ' + String((error as Error).message || error).slice(0, 120)); }
    });
    listen(stopButton, 'click', () => { void stop('METRONOME STOPPED.'); });
    listen(bpm, 'change', () => { if (timer) { void stop('TEMPO CHANGED / RESTART TO APPLY.'); } });
    listen(signature, 'change', () => { beat = 0; display.textContent = '0 / ' + signature.value; });
    return { close() { void stop('METRONOME STOPPED WHEN PROGRAM CLOSED.'); }, pause() { void stop('METRONOME STOPPED WHEN DESKTOP PAUSED.'); }, dispose() { void stop('METRONOME DISPOSED.'); } };
  });
}
function createSpeechStudio(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const text = required<HTMLTextAreaElement>(root, '[data-speech-text]');
    const language = required<HTMLSelectElement>(root, '[data-speech-language]');
    const stats = required<HTMLElement>(root, '[data-speech-stats]');
    const voices = required<HTMLSelectElement>(root, '[data-speech-voice]');
    const status = required<HTMLElement>(root, '[data-speech-status]');
    const speak = required<HTMLButtonElement>(root, '[data-speech-speak]');
    const stopButton = required<HTMLButtonElement>(root, '[data-speech-stop]');
    let available: SpeechSynthesisVoice[] = [];
    const renderVoices = () => {
      const wanted = language.value;
      available = window.speechSynthesis?.getVoices().filter(voice => voice.localService && voice.lang.toLowerCase().startsWith(wanted.toLowerCase().slice(0, 2))) || [];
      voices.replaceChildren();
      for (const voice of available) {
        const option = document.createElement('option'); option.value = voice.voiceURI; option.textContent = voice.name + ' / ' + voice.lang; voices.append(option);
      }
      speak.disabled = available.length === 0;
      if (!available.length) status.textContent = 'NO DEVICE-LOCAL VOICE FOUND FOR THIS LANGUAGE.';
    };
    const analyse = () => {
      const words = text.value.trim().split(/\s+/).filter(Boolean);
      stats.textContent = words.length + ' WORD(S) / ' + text.value.length + ' CHARACTER(S) / ' + language.value;
      speak.disabled = !available.length || !text.value.trim();
    };
    listen(text, 'input', analyse);
    if (window.speechSynthesis) listen(window.speechSynthesis, 'voiceschanged', renderVoices);
    listen(language, 'change', () => { window.speechSynthesis?.cancel(); renderVoices(); analyse(); });
    listen(speak, 'click', () => {
      const voice = available.find(item => item.voiceURI === voices.value) || available[0];
      if (!voice || !text.value.trim()) { status.textContent = 'ENTER TEXT AND CHOOSE A LOCAL DEVICE VOICE.'; return; }
      const utterance = new SpeechSynthesisUtterance(text.value.slice(0, 4000));
      utterance.voice = voice; utterance.lang = voice.lang; utterance.onend = () => { status.textContent = 'LOCAL READ-ALOUD FINISHED.'; stopButton.disabled = true; };
      utterance.onerror = () => { status.textContent = 'LOCAL READ-ALOUD COULD NOT COMPLETE.'; stopButton.disabled = true; };
      window.speechSynthesis.cancel(); window.speechSynthesis.speak(utterance);
      stopButton.disabled = false; status.textContent = 'READING WITH A DEVICE-LOCAL VOICE.';
    });
    listen(stopButton, 'click', () => { window.speechSynthesis?.cancel(); stopButton.disabled = true; status.textContent = 'READ-ALOUD STOPPED.'; });
    renderVoices(); analyse(); stopButton.disabled = true;
    return {
      open() { renderVoices(); analyse(); },
      close() { window.speechSynthesis?.cancel(); stopButton.disabled = true; },
      pause() { window.speechSynthesis?.cancel(); stopButton.disabled = true; },
      dispose() { window.speechSynthesis?.cancel(); },
    };
  });
}
function createPdfRoom(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const file = required<HTMLInputElement>(root, '[data-pdf-file]');
    const frame = required<HTMLIFrameElement>(root, '[data-pdf-frame]');
    const status = required<HTMLElement>(root, '[data-pdf-status]');
    const clear = required<HTMLButtonElement>(root, '[data-pdf-clear]');
    let url = '';
    const release = () => { frame.removeAttribute('src'); releaseUrl(url); url = ''; clear.disabled = true; };
    listen(file, 'change', () => {
      const selected = file.files?.[0];
      if (!selected) return;
      const isPdf = selected.type === 'application/pdf' || /\.pdf$/i.test(selected.name);
      if (!isPdf || selected.size < 1 || selected.size > 80 * 1024 * 1024) {
        release(); file.value = ''; status.textContent = 'CHOOSE A PDF FILE UP TO 80 MIB.'; return;
      }
      release(); url = URL.createObjectURL(selected); frame.src = url; clear.disabled = false;
      status.textContent = 'LOCAL PDF OPENED / SANDBOXED VIEW / NOT UPLOADED.';
    });
    listen(clear, 'click', () => { release(); file.value = ''; status.textContent = 'PDF CLOSED / LOCAL REFERENCE RELEASED.'; });
    return { close() { release(); file.value = ''; }, dispose: release };
  });
}
function createVideoRoom(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const file = required<HTMLInputElement>(root, '[data-video-file]');
    const video = required<HTMLVideoElement>(root, '[data-video-player]');
    const status = required<HTMLElement>(root, '[data-video-status]');
    const clear = required<HTMLButtonElement>(root, '[data-video-clear]');
    let url = '';
    const release = () => { video.pause(); video.removeAttribute('src'); video.load(); releaseUrl(url); url = ''; clear.disabled = true; };
    listen(file, 'change', () => {
      const selected = file.files?.[0];
      if (!selected) return;
      if (!selected.type.startsWith('video/') || selected.size < 1 || selected.size > 150 * 1024 * 1024) {
        release(); file.value = ''; status.textContent = 'CHOOSE A VIDEO FILE UP TO 150 MIB.'; return;
      }
      release(); url = URL.createObjectURL(selected); video.src = url; video.load(); clear.disabled = false;
      status.textContent = 'LOCAL VIDEO LOADED / PRESS PLAY WHEN READY / NOT UPLOADED.';
    });
    listen(clear, 'click', () => { release(); file.value = ''; status.textContent = 'VIDEO CLOSED.'; });
    return { close() { release(); file.value = ''; }, pause() { video.pause(); }, dispose: release };
  });
}
function createImageLab(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const file = required<HTMLInputElement>(root, '[data-image-lab-file]');
    const canvas = required<HTMLCanvasElement>(root, '[data-image-lab-canvas]');
    const brightness = required<HTMLInputElement>(root, '[data-image-lab-brightness]');
    const contrast = required<HTMLInputElement>(root, '[data-image-lab-contrast]');
    const status = required<HTMLElement>(root, '[data-image-lab-status]');
    const exportButton = required<HTMLButtonElement>(root, '[data-image-lab-export]');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image Lab canvas is unavailable.');
    let image: HTMLImageElement | null = null, url = '';
    const draw = () => {
      if (!image) return;
      const width = Math.min(2400, image.naturalWidth), height = Math.min(2400, image.naturalHeight);
      const scale = Math.min(1, 2400 / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
      context.filter = 'brightness(' + brightness.value + '%) contrast(' + contrast.value + '%)';
      context.drawImage(image, 0, 0, canvas.width, canvas.height); context.filter = 'none';
      exportButton.disabled = false;
    };
    const release = () => { if (image) { image.onload = null; image.onerror = null; image.src = ''; } image = null; releaseUrl(url); url = ''; canvas.width = 1; canvas.height = 1; exportButton.disabled = true; };
    listen(file, 'change', () => {
      const selected = file.files?.[0];
      if (!selected) return;
      if (!selected.type.startsWith('image/') || selected.size < 1 || selected.size > 30 * 1024 * 1024) {
        release(); file.value = ''; status.textContent = 'CHOOSE AN IMAGE FILE UP TO 30 MIB.'; return;
      }
      release(); url = URL.createObjectURL(selected); image = new Image();
      image.onload = () => { draw(); status.textContent = 'IMAGE LOADED / LOCAL PIXEL ADJUSTMENTS READY.'; };
      image.onerror = () => { release(); status.textContent = 'IMAGE COULD NOT BE DECODED.'; };
      image.src = url;
    });
    listen(brightness, 'input', draw); listen(contrast, 'input', draw);
    listen(exportButton, 'click', () => canvas.toBlob(blob => { if (blob) downloadBlob(blob, 'doors98-image-lab.png'); }, 'image/png'));
    return { close() { release(); file.value = ''; }, dispose: release };
  });
}
function createImageBoard(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const file = required<HTMLInputElement>(root, '[data-board-files]');
    const canvas = required<HTMLCanvasElement>(root, '[data-board-canvas]');
    const status = required<HTMLElement>(root, '[data-board-status]');
    const exportButton = required<HTMLButtonElement>(root, '[data-board-export]');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image Board canvas is unavailable.');
    let bitmaps: ImageBitmap[] = [];
    const release = () => { bitmaps.forEach(bitmap => bitmap.close()); bitmaps = []; canvas.width = 1; canvas.height = 1; exportButton.disabled = true; };
    const draw = () => {
      const count = bitmaps.length;
      if (!count) return;
      canvas.width = 960; canvas.height = count > 2 ? 640 : 480;
      context.fillStyle = '#091710'; context.fillRect(0, 0, canvas.width, canvas.height);
      const columns = count === 1 ? 1 : 2, rows = Math.ceil(count / columns);
      const cellW = canvas.width / columns, cellH = canvas.height / rows, pad = 12;
      bitmaps.forEach((bitmap, index) => {
        const x = (index % columns) * cellW + pad, y = Math.floor(index / columns) * cellH + pad;
        const w = cellW - pad * 2, h = cellH - pad * 2;
        const scale = Math.min(w / bitmap.width, h / bitmap.height);
        const dw = bitmap.width * scale, dh = bitmap.height * scale;
        context.drawImage(bitmap, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      });
      exportButton.disabled = false;
    };
    listen(file, 'change', async () => {
      const files = Array.from(file.files || []);
      if (!files.length) return;
      if (files.length > 4 || files.some(item => !item.type.startsWith('image/') || item.size > 20 * 1024 * 1024)) {
        release(); file.value = ''; status.textContent = 'CHOOSE UP TO FOUR IMAGE FILES / 20 MIB EACH.'; return;
      }
      release();
      try {
        bitmaps = await Promise.all(files.map(item => createImageBitmap(item)));
        draw(); status.textContent = bitmaps.length + ' LOCAL IMAGE(S) PLACED ON THE BOARD / NOT UPLOADED.';
      } catch (error) {
        release(); status.textContent = 'IMAGE IMPORT FAILED / ' + String((error as Error).message || error).slice(0, 120);
      }
    });
    listen(exportButton, 'click', () => canvas.toBlob(blob => { if (blob) downloadBlob(blob, 'doors98-image-board.png'); }, 'image/png'));
    return { close() { release(); file.value = ''; }, dispose: release };
  });
}
function createPortraitStudio(view: HTMLElement): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const video = required<HTMLVideoElement>(root, '[data-portrait-video]');
    const canvas = required<HTMLCanvasElement>(root, '[data-portrait-canvas]');
    const start = required<HTMLButtonElement>(root, '[data-portrait-start]');
    const capture = required<HTMLButtonElement>(root, '[data-portrait-capture]');
    const stopButton = required<HTMLButtonElement>(root, '[data-portrait-stop]');
    const status = required<HTMLElement>(root, '[data-portrait-status]');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Portrait Studio canvas is unavailable.');
    let stream: MediaStream | null = null;
    const stop = () => {
      stream?.getTracks().forEach(track => track.stop());
      stream = null; video.srcObject = null; capture.disabled = true; stopButton.disabled = true; start.disabled = false;
    };
    listen(start, 'click', async () => {
      if (!navigator.mediaDevices?.getUserMedia) { status.textContent = 'CAMERA CAPTURE IS NOT AVAILABLE IN THIS BROWSER.'; return; }
      start.disabled = true; status.textContent = 'REQUESTING CAMERA PERMISSION / NO CAMERA ACCESS BEFORE THIS BUTTON.';
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        video.srcObject = stream; await video.play();
        capture.disabled = false; stopButton.disabled = false;
        status.textContent = 'CAMERA READY / CAPTURE ONLY WHEN YOU CHOOSE.';
      } catch (error) {
        stop(); status.textContent = 'CAMERA NOT AVAILABLE / ' + String((error as Error).message || error).slice(0, 120);
      }
    });
    listen(capture, 'click', () => {
      if (!video.videoWidth || !video.videoHeight) { status.textContent = 'WAIT FOR THE CAMERA FRAME BEFORE CAPTURING.'; return; }
      const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale)); canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      status.textContent = 'PORTRAIT FRAME CAPTURED LOCALLY / EXPORT WHEN READY.';
    });
    listen(stopButton, 'click', () => { stop(); status.textContent = 'CAMERA STOPPED / ALL MEDIA TRACKS RELEASED.'; });
    listen(canvas, 'click', () => undefined);
    const exportButton = required<HTMLButtonElement>(root, '[data-portrait-export]');
    listen(exportButton, 'click', () => canvas.toBlob(blob => { if (blob && canvas.width > 1) downloadBlob(blob, 'doors98-portrait.png'); }, 'image/png'));
    return { close() { stop(); }, pause() { stop(); }, dispose: stop };
  });
}
function createStoryboardStudio(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const form = required<HTMLFormElement>(root, '[data-storyboard-form]');
    const list = required<HTMLElement>(root, '[data-storyboard-list]');
    const status = required<HTMLElement>(root, '[data-storyboard-status]');
    const exportButton = required<HTMLButtonElement>(root, '[data-storyboard-export]');
    let scenes: MediaRecord[] = [];
    const render = () => {
      list.replaceChildren();
      scenes.forEach((scene, index) => {
        const row = document.createElement('article'); row.className = 'd98-media-item';
        const title = document.createElement('strong'); title.textContent = 'SCENE ' + (index + 1) + ' / ' + scene.title;
        const meta = document.createElement('small'); meta.textContent = String(scene.fields.duration || 5) + ' SEC';
        const detail = document.createElement('p'); detail.textContent = String(scene.fields.description || '');
        const remove = document.createElement('button'); remove.type = 'button'; remove.dataset.storyboardRemove = scene.id; remove.textContent = 'REMOVE SCENE';
        row.append(title, meta, detail, remove); list.append(row);
      });
      exportButton.disabled = scenes.length === 0;
    };
    listen(form, 'submit', async event => {
      event.preventDefault();
      const data = new FormData(form);
      const title = String(data.get('title') || '').trim();
      const duration = Number(data.get('duration'));
      if (!title || !Number.isFinite(duration) || duration < 1 || duration > 600) { status.textContent = 'ENTER A SCENE TITLE AND DURATION BETWEEN 1 AND 600 SECONDS.'; return; }
      if (scenes.length >= 80) { status.textContent = 'STORYBOARD LIMIT REACHED / EXPORT THE CURRENT BOARD.'; return; }
      const scene = makeRecord(title, { duration, description: String(data.get('description') || '').trim().slice(0, 1000) });
      try { const next = [...scenes, scene]; await saveRecords(storage, 'screen-recorder', next); scenes = next; render(); form.reset(); status.textContent = 'SCENE SAVED TO THE LOCAL STORYBOARD.'; }
      catch (error) { status.textContent = 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 140); }
    });
    listen(list, 'click', async event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-storyboard-remove]') : null;
      if (!button || !scenes.some(item => item.id === button.dataset.storyboardRemove)) return;
      const next = scenes.filter(item => item.id !== button.dataset.storyboardRemove);
      try { await saveRecords(storage, 'screen-recorder', next); scenes = next; render(); status.textContent = 'SCENE REMOVED.'; }
      catch (error) { status.textContent = 'REMOVE FAILED / ' + String((error as Error).message || error).slice(0, 140); }
    });
    listen(exportButton, 'click', () => downloadText('doors98-storyboard.json', JSON.stringify({ format: 'CURIOID-DOORS98-STORYBOARD', version: 1, scenes }, null, 2), 'application/json;charset=utf-8'));
    return { async open() { scenes = await loadRecords(storage, 'screen-recorder'); render(); status.textContent = scenes.length + ' SCENE(S) IN THIS LOCAL STORYBOARD.'; } };
  });
}
function createMediaLibrary(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  return makeGame(view, (root, listen) => {
    const input = required<HTMLInputElement>(root, '[data-library-files]');
    const query = required<HTMLInputElement>(root, '[data-library-search]');
    const list = required<HTMLElement>(root, '[data-library-list]');
    const status = required<HTMLElement>(root, '[data-library-status]');
    const save = required<HTMLButtonElement>(root, '[data-library-save]');
    const exportButton = required<HTMLButtonElement>(root, '[data-library-export]');
    let files: MediaRecord[] = [];
    let ready = false;
    let openGeneration = 0;
    const updateControls = () => {
      input.disabled = !ready;
      query.disabled = !ready;
      save.disabled = !ready;
      exportButton.disabled = !ready || files.length === 0;
    };
    const render = () => {
      const term = query.value.trim().toLowerCase();
      list.replaceChildren();
      for (const item of files.filter(file => (file.title + ' ' + file.fields.type).toLowerCase().includes(term)).slice(0, 200)) {
        const row = document.createElement('div'); row.className = 'd98-media-item';
        const title = document.createElement('strong'); title.textContent = item.title;
        const meta = document.createElement('small'); meta.textContent = String(item.fields.type || 'FILE') + ' / ' + Number(item.fields.bytes || 0).toLocaleString() + ' BYTES / ' + String(item.fields.modified || '');
        row.append(title, meta); list.append(row);
      }
      exportButton.disabled = !ready || files.length === 0;
    };
    listen(query, 'input', () => { if (ready) render(); });
    listen(input, 'change', () => {
      if (!ready) return;
      const selected = Array.from(input.files || []).slice(0, 200);
      const imported = selected.map(file => makeRecord(file.name, {
        type: file.type || 'application/octet-stream',
        bytes: file.size,
        modified: new Date(file.lastModified).toISOString(),
      }));
      files = [...files, ...imported].slice(-200); render();
      status.textContent = imported.length + ' FILE DESCRIPTION(S) ADDED / FILE BYTES WERE NOT COPIED.';
    });
    listen(save, 'click', async () => {
      if (!ready) return;
      try {
        const snapshot = files.slice();
        await saveRecords(storage, 'media-library', snapshot);
        const verified = await loadRecords(storage, 'media-library');
        if (JSON.stringify(verified) !== JSON.stringify(snapshot)) {
          throw new Error('The saved file descriptions did not match the inventory read back from local storage.');
        }
        status.textContent = 'FILE INVENTORY SAVED / ' + verified.length + ' DESCRIPTION(S) / FILE CONTENTS REMAIN ON YOUR DEVICE.';
      } catch (error) {
        status.textContent = 'SAVE FAILED / ' + String((error as Error).message || error).slice(0, 180);
        status.dataset.tone = 'bad';
      }
    });
    listen(exportButton, 'click', () => downloadText('doors98-media-inventory.json', JSON.stringify(files, null, 2), 'application/json;charset=utf-8'));
    return {
      async open() {
        const generation = ++openGeneration;
        ready = false;
        updateControls();
        status.textContent = 'LOADING SAVED FILE DESCRIPTIONS…';
        status.dataset.tone = 'normal';
        try {
          const loaded = await loadRecords(storage, 'media-library');
          if (generation !== openGeneration) return;
          files = loaded;
          ready = true;
          render();
          updateControls();
          status.textContent = files.length + ' SAVED FILE DESCRIPTION(S) / NO FILE CONTENTS STORED.';
        } catch (error) {
          if (generation !== openGeneration) return;
          ready = false;
          updateControls();
          status.textContent = 'LOAD FAILED / ' + String((error as Error).message || error).slice(0, 180) + ' / SAVED DATA WAS NOT CHANGED.';
          status.dataset.tone = 'bad';
        }
      },
      close() {
        openGeneration += 1;
        ready = false;
        updateControls();
      },
    };
  });
}

export interface Doors98MediaBatch {
  has(id: string): id is Doors98MediaId;
  open(id: Doors98MediaId): Promise<void>;
  close(id: Doors98MediaId): Promise<void>;
  pause(id: Doors98MediaId): void;
  resume(id: Doors98MediaId): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}
export function createDoors98MediaBatch(root: HTMLElement, storage: AppStorage): Doors98MediaBatch {
  const views = Object.fromEntries(DOORS98_MEDIA_IDS.map(id => {
    const view = root.querySelector<HTMLElement>('[data-native-program-view="' + id + '"]');
    if (!view) throw new Error('Doors98 Media Desk is missing native view ' + id + '.');
    return [id, view];
  })) as Record<Doors98MediaId, HTMLElement>;
  const games: Record<Doors98MediaId, Doors98ArcadeClassicsGame> = {
    'voice-recorder': createToneStudio(views['voice-recorder']),
    'audio-workbench': createAudioWorkbench(views['audio-workbench']),
    'mail-composer': createMailComposer(views['mail-composer'], storage),
    'dictation-desk': createTranscriptDesk(views['dictation-desk'], storage),
    metronome: createMetronome(views.metronome),
    'speech-studio': createSpeechStudio(views['speech-studio']),
    'pdf-viewer': createPdfRoom(views['pdf-viewer']),
    'video-viewer': createVideoRoom(views['video-viewer']),
    'image-lab': createImageLab(views['image-lab']),
    'screen-capture': createImageBoard(views['screen-capture']),
    'camera-booth': createPortraitStudio(views['camera-booth']),
    'screen-recorder': createStoryboardStudio(views['screen-recorder'], storage),
    'media-library': createMediaLibrary(views['media-library'], storage),
  };
  const has = (id: string): id is Doors98MediaId => (DOORS98_MEDIA_IDS as readonly string[]).includes(id);
  return {
    has,
    async open(id) { await games[id].open(); },
    async close(id) { await games[id].close(); },
    pause(id) { games[id].pause(); },
    resume(id) { games[id].resume(); },
    async save() { await Promise.all(Object.values(games).map(game => game.save())); },
    async dispose() { await Promise.all(Object.values(games).map(game => game.dispose())); },
  };
}
