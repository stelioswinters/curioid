import type { ExperienceManifest } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { AppStorageContract, JsonValue, StoredAssetReference, StoredRecord } from '../lib/storage/model.ts';
import type { BinaryAssetStore } from '../lib/storage/opfs-assets.ts';

export const ESPEN_PRO_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'espen-pro',
  title: 'Espen Pro',
  summary: 'A local-first multi-track video editor and motion-graphics studio.',
  version: '2.0.0',
  coreApiVersion: '2.0',
  category: 'creative-workspaces',
  entry: 'espen-pro',
  routeAliases: ['espen-pro.html'],
  capabilities: ['storage', 'files', 'audio', 'graphics', 'camera', 'screen-capture'] as const,
  presentations: ['standalone'] as const,
  storage: {
    owner: 'espen-pro',
    namespace: 'espen-pro/projects',
    schemaVersion: 1,
    migrationIds: ['espen-pro-project-json-v3-read-only', 'espen-pro-project-json-v4-read-only'],
  },
  nestedModeIds: [],
});

export const ESPEN_PRO_PROJECT_CONTRACT: AppStorageContract = Object.freeze({
  appId: 'espen-pro',
  namespace: 'espen-pro/projects',
  schemaVersion: 1,
});
export const ESPEN_PRO_MEDIA_CONTRACT: AppStorageContract = Object.freeze({
  appId: 'espen-pro',
  namespace: 'espen-pro/media',
  schemaVersion: 1,
});

export const ESPEN_PRO_PROJECT_FORMAT = 'curioid-espen-pro-project' as const;
export const ESPEN_PRO_PROJECT_SCHEMA_VERSION = 1 as const;
export const ESPEN_PRO_LEGACY_JSON_MAX_BYTES = 2 * 1024 * 1024;
export const ESPEN_PRO_MEDIA_MAX_BYTES = 256 * 1024 * 1024;
export const ESPEN_PRO_MAX_CLIPS = 256;
export const ESPEN_PRO_MAX_KEYFRAMES = 64;

const SAFE_PROJECT_ID = /^[a-z0-9][a-z0-9_-]{0,79}$/i;
const SAFE_SOURCE_ID = /^[a-zA-Z0-9_-]{1,80}$/;
const SAFE_ASSET_NAME = /^[a-zA-Z0-9][a-zA-Z0-9 ._()-]{0,179}$/;
const ALLOWED_TRACKS = new Set(['media', 'audio', 'overlay', 'caption']);
const ALLOWED_KINDS = new Set(['video', 'audio', 'image', 'callout', 'blur', 'spotlight', 'caption', 'title', 'lower-third']);
const TRACK_KINDS: Record<string, readonly string[]> = {
  media: ['video', 'image'],
  audio: ['audio'],
  overlay: ['callout', 'blur', 'spotlight', 'title', 'lower-third'],
  caption: ['caption', 'title'],
};
const FONT_FAMILIES = new Set(['sans-serif', 'serif', 'monospace', 'Arial', 'Georgia', 'Inter']);
const EASINGS = new Set(['linear', 'easeIn', 'easeOut', 'easeInOut', 'hold']);
export const ESPEN_PRO_EFFECT_IDS: readonly string[] = Object.freeze([
  'spring', 'bounceWobble', 'slideGlow', 'fadeIn', 'zoomPop', 'spinIn', 'riseIn', 'fallIn',
  'blurIn', 'wipeLeft', 'wipeRight', 'wipeUp', 'elasticIn', 'trackingIn', 'fadeOut',
  'slideOutLeft', 'slideOutRight', 'shrinkAway', 'typewriter', 'typewriterWords', 'wordPop',
  'wordRise', 'wordDrop', 'wordBounce', 'wordSlide', 'wordWave', 'wordCascade', 'letterCascade',
  'karaoke', 'markerSweep', 'splitReveal', 'characterReveal', 'pulseBeat', 'floatHover', 'kenBurns',
  'focusZoom', 'drift', 'bob', 'sway', 'pendulum', 'orbit', 'figureEight', 'wiggle', 'shake',
  'jitter', 'bounceLoop', 'spinLoop', 'turntable', 'hop', 'spiral', 'zoomBreath', 'yoyo', 'zigzag',
  'cursorLoupe', 'cursorHalo', 'cursorSpot', 'vignetteFocus', 'flashBeat', 'spotlightPulse',
  'focusSweep', 'blurPulse',
]);
const EFFECTS = new Set(ESPEN_PRO_EFFECT_IDS);

export interface EspenProKeyframe {
  readonly time: number;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly rotation: number;
  readonly opacity: number;
  readonly easing: 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'hold';
}
export interface EspenProClip {
  readonly id: string;
  readonly track: 'media' | 'audio' | 'overlay' | 'caption';
  readonly kind: 'video' | 'audio' | 'image' | 'callout' | 'blur' | 'spotlight' | 'caption' | 'title' | 'lower-third';
  readonly title: string;
  readonly start: number;
  readonly end: number;
  readonly behavior: string;
  readonly sourceStart: number;
  readonly volume: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly fontSize: number;
  readonly fontFamily: string;
  readonly align: 'left' | 'center' | 'right';
  readonly textColor: string;
  readonly accentColor: string;
  readonly fit: 'contain' | 'cover';
  readonly requiresMediaRelink: boolean;
  readonly mediaName: string;
  readonly mediaSourceId: string;
  readonly trackIndex: number;
  readonly mediaLayout: 'full' | 'pip';
  readonly text?: string;
  readonly keyframes: readonly EspenProKeyframe[];
}
export interface EspenProLegacyProjectV4 {
  readonly app: 'Espen Pro';
  readonly version: 4;
  readonly duration: number;
  readonly canvasSize: { readonly width: number; readonly height: number };
  readonly frame: {
    readonly bg: 'midnight' | 'slate' | 'dark';
    readonly pad: number;
    readonly rad: number;
    readonly zoom: number;
    readonly panX: number;
    readonly panY: number;
    readonly audioOffset: number;
  };
  readonly color: {
    readonly lut: 'none' | 'teal-cinema' | 'crisp-doc' | 'warm-studio';
    readonly exp: number;
    readonly con: number;
    readonly sat: number;
  };
  readonly audio: { readonly gain: number; readonly fade: number; readonly voiceEq: boolean };
  readonly clips: readonly EspenProClip[];
}
export interface EspenProMediaAsset {
  readonly sourceId: string;
  readonly fileName: string;
  readonly reference: StoredAssetReference;
}
export interface EspenProProjectV1 {
  readonly format: typeof ESPEN_PRO_PROJECT_FORMAT;
  readonly schemaVersion: typeof ESPEN_PRO_PROJECT_SCHEMA_VERSION;
  readonly id: string;
  readonly title: string;
  readonly sourceVersion: 3 | 4;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly project: EspenProLegacyProjectV4;
  readonly mediaAssets: readonly EspenProMediaAsset[];
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
function jsonBytes(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}
function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}
function safeDate(value: string, label: string): string {
  if (!Number.isFinite(Date.parse(value))) throw new TypeError(label + ' must be a valid ISO date.');
  return new Date(value).toISOString();
}
function safeTitle(value: unknown): string {
  if (typeof value !== 'string') throw new TypeError('An Espen Pro project title must be text.');
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 180);
  if (!cleaned) throw new TypeError('An Espen Pro project title cannot be empty.');
  return cleaned;
}
function safeFileName(value: unknown): string {
  if (typeof value !== 'string') throw new TypeError('An imported media file needs a name.');
  const cleaned = value.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 180);
  if (!cleaned || !SAFE_ASSET_NAME.test(cleaned)) throw new TypeError('The media file name is not supported.');
  return cleaned;
}
function normaliseLegacyInput(input: unknown): { raw: Record<string, unknown>; sourceVersion: 3 | 4 } {
  let parsed: unknown = input;
  if (typeof input === 'string') {
    if (jsonBytes(input) > ESPEN_PRO_LEGACY_JSON_MAX_BYTES) throw new RangeError('Espen Pro project JSON exceeds the 2 MiB import limit.');
    try { parsed = JSON.parse(input) as unknown; }
    catch { throw new TypeError('Espen Pro project JSON is malformed.'); }
  } else {
    let serialized: string;
    try { serialized = JSON.stringify(input); }
    catch { throw new TypeError('Espen Pro project data must be serializable JSON.'); }
    if (typeof serialized !== 'string' || jsonBytes(serialized) > ESPEN_PRO_LEGACY_JSON_MAX_BYTES) {
      throw new RangeError('Espen Pro project JSON exceeds the 2 MiB import limit.');
    }
  }
  if (!isPlainRecord(parsed) || parsed.app !== 'Espen Pro') throw new TypeError('This file is not an Espen Pro project.');
  const version = Number(parsed.version);
  if (version !== 3 && version !== 4) throw new Error('Unsupported Espen Pro project version.');
  return { raw: parsed, sourceVersion: version };
}
function normalizeLegacyProject(input: unknown): { project: EspenProLegacyProjectV4; sourceVersion: 3 | 4 } {
  const { raw, sourceVersion } = normaliseLegacyInput(input);
  const duration = Number(raw.duration);
  if (!Number.isFinite(duration) || duration < 0.25 || duration > 3600) {
    throw new RangeError('Project duration must be between 0.25 seconds and 60 minutes.');
  }
  const width = Number((raw.canvasSize as Record<string, unknown> | null)?.width);
  const height = Number((raw.canvasSize as Record<string, unknown> | null)?.height);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 320 || height < 240 ||
      width > 3840 || height > 3840 || width * height > 14_745_600) {
    throw new RangeError('Canvas dimensions exceed safe Espen Pro project limits.');
  }
  if (!Array.isArray(raw.clips) || raw.clips.length > ESPEN_PRO_MAX_CLIPS) {
    throw new RangeError('A project may contain no more than 256 clips.');
  }
  const ids = new Set<string>();
  const clips = raw.clips.map((candidate, index): EspenProClip => {
    if (!isPlainRecord(candidate)) throw new TypeError('Clip ' + (index + 1) + ' is invalid.');
    const clipId = typeof candidate.id === 'string' ? candidate.id : '';
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(clipId) || ids.has(clipId)) {
      throw new TypeError('Clip ' + (index + 1) + ' has an invalid or duplicate ID.');
    }
    ids.add(clipId);
    const track = candidate.track;
    const kind = candidate.kind;
    if (typeof track !== 'string' || !ALLOWED_TRACKS.has(track) ||
        typeof kind !== 'string' || !ALLOWED_KINDS.has(kind) ||
        !TRACK_KINDS[track]?.includes(kind)) {
      throw new TypeError('Clip ' + clipId + ' has an unsupported track/type combination.');
    }
    const start = Number(candidate.start), end = Number(candidate.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > duration + 0.01) {
      throw new RangeError('Clip ' + clipId + ' has invalid timing.');
    }
    const behavior = typeof candidate.behavior === 'string' ? candidate.behavior : 'none';
    if (behavior !== 'none' && !EFFECTS.has(behavior)) throw new TypeError('Clip ' + clipId + ' uses an unknown motion effect.');
    if (candidate.text != null && typeof candidate.text !== 'string') throw new TypeError('Clip ' + clipId + ' text must be a string.');
    if (candidate.title != null && typeof candidate.title !== 'string') throw new TypeError('Clip ' + clipId + ' title must be a string.');
    const title = String(candidate.title || kind).slice(0, 180);
    const rawSourceId = typeof candidate.mediaSourceId === 'string' ? candidate.mediaSourceId : '';
    if (rawSourceId && !SAFE_SOURCE_ID.test(rawSourceId)) throw new TypeError('Clip ' + clipId + ' has an invalid media source ID.');
    const sourceId = ['media', 'audio'].includes(track) ? (rawSourceId || clipId) : '';
    let keyframes: EspenProKeyframe[] = [];
    if (candidate.keyframes !== undefined) {
      if (!Array.isArray(candidate.keyframes) || candidate.keyframes.length > ESPEN_PRO_MAX_KEYFRAMES) {
        throw new RangeError('Clip ' + clipId + ' has too many keyframes.');
      }
      const seen = new Set<number>();
      keyframes = candidate.keyframes.map((value, keyIndex) => {
        if (!isPlainRecord(value)) throw new TypeError('Clip ' + clipId + ' keyframe ' + (keyIndex + 1) + ' is invalid.');
        const time = Number(value.time);
        if (!Number.isFinite(time) || time < 0 || time > end - start) {
          throw new RangeError('Clip ' + clipId + ' keyframe ' + (keyIndex + 1) + ' has invalid time.');
        }
        const rounded = Math.round(time * 1000) / 1000;
        if (seen.has(rounded)) throw new TypeError('Clip ' + clipId + ' contains duplicate keyframe times.');
        seen.add(rounded);
        const easing = typeof value.easing === 'string' && EASINGS.has(value.easing) ? value.easing : 'easeInOut';
        return {
          time: rounded,
          x: clampNumber(value.x, -width, width, 0),
          y: clampNumber(value.y, -height, height, 0),
          scale: clampNumber(value.scale, 0.1, 4, 1),
          rotation: clampNumber(value.rotation, -360, 360, 0),
          opacity: clampNumber(value.opacity, 0, 100, 100),
          easing: easing as EspenProKeyframe['easing'],
        };
      }).sort((a, b) => a.time - b.time);
    }
    const text = candidate.text == null ? undefined : String(candidate.text).slice(0, 4000);
    const normalized: EspenProClip = {
      id: clipId,
      track: track as EspenProClip['track'],
      kind: kind as EspenProClip['kind'],
      title,
      start,
      end,
      behavior,
      sourceStart: clampNumber(candidate.sourceStart, 0, 3600, 0),
      volume: clampNumber(candidate.volume, 0, 200, 100),
      x: clampNumber(candidate.x, 0, width, 80),
      y: clampNumber(candidate.y, 0, height, 80),
      w: clampNumber(candidate.w, 40, width, 280),
      h: clampNumber(candidate.h, 28, height, 64),
      fontSize: clampNumber(candidate.fontSize, 10, 180, kind === 'title' ? 64 : 24),
      fontFamily: typeof candidate.fontFamily === 'string' && FONT_FAMILIES.has(candidate.fontFamily) ? candidate.fontFamily : 'sans-serif',
      align: candidate.align === 'center' || candidate.align === 'right' ? candidate.align : 'left',
      textColor: typeof candidate.textColor === 'string' && /^#[0-9a-f]{6}$/i.test(candidate.textColor) ? candidate.textColor : '#f8fafc',
      accentColor: typeof candidate.accentColor === 'string' && /^#[0-9a-f]{6}$/i.test(candidate.accentColor) ? candidate.accentColor : '#2dd4bf',
      fit: candidate.fit === 'contain' ? 'contain' : 'cover',
      requiresMediaRelink: ['media', 'audio'].includes(track) ? Boolean(candidate.requiresMediaRelink) : false,
      mediaName: typeof candidate.mediaName === 'string' ? candidate.mediaName.slice(0, 180) : title,
      mediaSourceId: sourceId,
      trackIndex: Math.round(clampNumber(candidate.trackIndex, 0, 2, 0)),
      mediaLayout: candidate.mediaLayout === 'pip' || (candidate.mediaLayout == null && Number(candidate.trackIndex) > 0) ? 'pip' : 'full',
      keyframes,
      ...(text === undefined ? {} : { text }),
    };
    return normalized;
  });
  const frame = isPlainRecord(raw.frame) ? raw.frame : {};
  const color = isPlainRecord(raw.color) ? raw.color : {};
  const audio = isPlainRecord(raw.audio) ? raw.audio : {};
  const bg = frame.bg === 'slate' || frame.bg === 'dark' ? frame.bg : 'midnight';
  const lut = color.lut === 'teal-cinema' || color.lut === 'crisp-doc' || color.lut === 'warm-studio' ? color.lut : 'none';
  return {
    sourceVersion,
    project: {
      app: 'Espen Pro',
      version: 4,
      duration,
      canvasSize: { width, height },
      frame: {
        bg,
        pad: clampNumber(frame.pad, 0, 140, 34),
        rad: clampNumber(frame.rad, 0, 64, 16),
        zoom: clampNumber(frame.zoom, 0.5, 3, 1),
        panX: clampNumber(frame.panX, -100, 100, 0),
        panY: clampNumber(frame.panY, -100, 100, 0),
        audioOffset: clampNumber(frame.audioOffset, -10, 10, 0),
      },
      color: {
        lut,
        exp: clampNumber(color.exp, 0, 200, 100),
        con: clampNumber(color.con, 0, 200, 100),
        sat: clampNumber(color.sat, 0, 200, 100),
      },
      audio: {
        gain: clampNumber(audio.gain, 0, 150, 100),
        fade: clampNumber(audio.fade, 0, 10, 0.5),
        voiceEq: Boolean(audio.voiceEq),
      },
      clips,
    },
  };
}

export function importLegacyEspenProject(
  input: unknown,
  options: { readonly id: string; readonly title: string; readonly now?: () => Date } ,
): EspenProProjectV1 {
  if (!SAFE_PROJECT_ID.test(options.id)) throw new TypeError('The Espen Pro project ID is invalid.');
  const title = safeTitle(options.title);
  const normalized = normalizeLegacyProject(input);
  const timestamp = (options.now ?? (() => new Date()))().toISOString();
  safeDate(timestamp, 'The project timestamp');
  const project = {
    ...normalized.project,
    clips: normalized.project.clips.map(clip => ({
      ...clip,
      requiresMediaRelink: ['media', 'audio'].includes(clip.track) ? true : false,
    })),
  };
  return Object.freeze({
    format: ESPEN_PRO_PROJECT_FORMAT,
    schemaVersion: ESPEN_PRO_PROJECT_SCHEMA_VERSION,
    id: options.id,
    title,
    sourceVersion: normalized.sourceVersion,
    createdAt: timestamp,
    updatedAt: timestamp,
    project,
    mediaAssets: [],
  });
}

function isValidAssetReference(value: unknown): value is StoredAssetReference {
  if (!isPlainRecord(value)) return false;
  return value.ownerAppId === 'espen-pro' &&
    value.namespace === ESPEN_PRO_MEDIA_CONTRACT.namespace &&
    value.storage === 'opfs' &&
    typeof value.id === 'string' &&
    Number.isSafeInteger(value.sizeBytes) && Number(value.sizeBytes) >= 0 && Number(value.sizeBytes) <= ESPEN_PRO_MEDIA_MAX_BYTES &&
    typeof value.mimeType === 'string' && /^(video|audio|image)\//i.test(value.mimeType) &&
    typeof value.sha256 === 'string' && /^[a-f0-9]{64}$/.test(value.sha256) &&
    typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt));
}

export function validateEspenProProject(value: unknown): value is EspenProProjectV1 {
  if (!isPlainRecord(value) || value.format !== ESPEN_PRO_PROJECT_FORMAT || value.schemaVersion !== ESPEN_PRO_PROJECT_SCHEMA_VERSION) return false;
  if (typeof value.id !== 'string' || !SAFE_PROJECT_ID.test(value.id) || typeof value.title !== 'string') return false;
  if (value.sourceVersion !== 3 && value.sourceVersion !== 4) return false;
  if (typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt)) ||
      typeof value.updatedAt !== 'string' || !Number.isFinite(Date.parse(value.updatedAt))) return false;
  try {
    const normalized = normalizeLegacyProject(value.project);
    if (normalized.sourceVersion !== 4) return false;
    if (!Array.isArray(value.mediaAssets) || value.mediaAssets.length > ESPEN_PRO_MAX_CLIPS) return false;
    const sources = new Map<string, { readonly kind: string; readonly fileName: string }>();
    for (const asset of value.mediaAssets) {
      if (!isPlainRecord(asset) || typeof asset.sourceId !== 'string' || !SAFE_SOURCE_ID.test(asset.sourceId) ||
          typeof asset.fileName !== 'string' || !isValidAssetReference(asset.reference)) return false;
      if (sources.has(asset.sourceId) || safeFileName(asset.fileName) !== asset.fileName) return false;
      if (asset.reference.id !== 'media-' + asset.sourceId || asset.reference.sizeBytes <= 0) return false;
      const matchingClips = normalized.project.clips.filter(clip =>
        clip.mediaSourceId === asset.sourceId && ['media', 'audio'].includes(clip.track));
      if (!matchingClips.length) return false;
      const kinds = new Set(matchingClips.map(clip => clip.kind));
      if (kinds.size !== 1) return false;
      const kind = matchingClips[0]!.kind;
      const expectedMimePrefix = kind === 'video' ? 'video/' : kind === 'audio' ? 'audio/' : kind === 'image' ? 'image/' : '';
      if (!expectedMimePrefix || !asset.reference.mimeType.toLowerCase().startsWith(expectedMimePrefix)) return false;
      sources.set(asset.sourceId, { kind, fileName: asset.fileName });
    }
    for (const clip of normalized.project.clips) {
      if (['media', 'audio'].includes(clip.track) && !clip.requiresMediaRelink && !sources.has(clip.mediaSourceId)) {
        return false;
      }
    }
  } catch {
    return false;
  }
  return value.title.trim().length > 0 && value.title.length <= 180;
}

function envelopeAsJson(value: EspenProProjectV1): JsonValue {
  return JSON.parse(JSON.stringify(value)) as JsonValue;
}

export interface EspenProProjectService {
  load(id: string): Promise<{ project: EspenProProjectV1; record: StoredRecord } | null>;
  createFromLegacy(input: unknown, options: { readonly id: string; readonly title: string; readonly now?: () => Date }): Promise<StoredRecord>;
  save(project: EspenProProjectV1, expectedUpdatedAt: string | null): Promise<StoredRecord | null>;
  attachMedia(id: string, sourceId: string, fileName: string, blob: Blob, expectedUpdatedAt: string): Promise<StoredRecord | null>;
  readMedia(id: string, sourceId: string): Promise<Blob>;
  exportLegacy(id: string): Promise<EspenProLegacyProjectV4>;
}

export function createEspenProProjectService(storage: AppStorage, assets: BinaryAssetStore): EspenProProjectService {
  if (storage.ownerAppId !== ESPEN_PRO_PROJECT_CONTRACT.appId || storage.namespace !== ESPEN_PRO_PROJECT_CONTRACT.namespace ||
      storage.schemaVersion !== ESPEN_PRO_PROJECT_CONTRACT.schemaVersion) {
    throw new Error('Espen Pro project storage must use the espen-pro/projects owner contract.');
  }

  return {
    async load(id) {
      if (!SAFE_PROJECT_ID.test(id)) throw new TypeError('The Espen Pro project ID is invalid.');
      const record = await storage.getRecord(id);
      if (!record) return null;
      if (!validateEspenProProject(record.payload)) throw new Error('The saved Espen Pro project record failed its schema checks.');
      return { project: record.payload, record };
    },
    async createFromLegacy(input, options) {
      const project = importLegacyEspenProject(input, options);
      const saved = await storage.compareAndPut(project.id, null, envelopeAsJson(project));
      if (!saved) throw new Error('An Espen Pro project with this ID already exists. The existing project was preserved.');
      return saved;
    },
    async save(project, expectedUpdatedAt) {
      if (!validateEspenProProject(project)) throw new TypeError('The Espen Pro project failed validation before saving.');
      return storage.compareAndPut(project.id, expectedUpdatedAt, envelopeAsJson(project));
    },
    async attachMedia(id, sourceId, fileName, blob, expectedUpdatedAt) {
      if (!SAFE_PROJECT_ID.test(id) || !SAFE_SOURCE_ID.test(sourceId)) throw new TypeError('The Espen Pro project or media source ID is invalid.');
      if (!(blob instanceof Blob)) throw new TypeError('Espen Pro media must be selected as a local File or Blob.');
      if (blob.size > ESPEN_PRO_MEDIA_MAX_BYTES) throw new RangeError('A media file exceeds the 256 MiB local import limit.');
      const loaded = await this.load(id);
      if (!loaded) throw new Error('The Espen Pro project no longer exists.');
      if (loaded.record.updatedAt !== expectedUpdatedAt) return null;
      const clips = loaded.project.project.clips.filter(clip => clip.mediaSourceId === sourceId && ['media', 'audio'].includes(clip.track));
      if (!clips.length) throw new Error('This media source is not referenced by the selected project.');
      const kinds = new Set(clips.map(clip => clip.kind));
      if (kinds.size !== 1) throw new Error('One media source cannot be relinked to incompatible clip types.');
      const kind = clips[0]?.kind;
      const prefix = kind === 'video' ? 'video/' : kind === 'audio' ? 'audio/' : kind === 'image' ? 'image/' : '';
      if (!prefix || !blob.type.toLowerCase().startsWith(prefix)) {
        throw new TypeError('The selected file type does not match the project media source.');
      }
      if (blob.size <= 0) throw new RangeError('An empty media file cannot be attached to a project.');
      const cleanName = safeFileName(fileName);
      const reference = await assets.put(ESPEN_PRO_MEDIA_CONTRACT, 'media-' + sourceId, blob);
      if (!isValidAssetReference(reference) || reference.id !== 'media-' + sourceId) {
        throw new Error('The local media store returned an invalid or foreign asset reference.');
      }
      const mediaAssets = loaded.project.mediaAssets.filter(asset => asset.sourceId !== sourceId);
      mediaAssets.push({ sourceId, fileName: cleanName, reference });
      const project: EspenProProjectV1 = {
        ...loaded.project,
        updatedAt: new Date().toISOString(),
        mediaAssets,
        project: {
          ...loaded.project.project,
          clips: loaded.project.project.clips.map(clip => clip.mediaSourceId === sourceId
            ? { ...clip, requiresMediaRelink: false }
            : clip),
        },
      };
      return storage.compareAndPut(id, expectedUpdatedAt, envelopeAsJson(project));
    },
    async readMedia(id, sourceId) {
      const loaded = await this.load(id);
      if (!loaded) throw new Error('The Espen Pro project no longer exists.');
      const asset = loaded.project.mediaAssets.find(item => item.sourceId === sourceId);
      if (!asset) throw new Error('This project media source still needs to be relinked from a local file.');
      return assets.get(ESPEN_PRO_MEDIA_CONTRACT, asset.reference);
    },
    async exportLegacy(id) {
      const loaded = await this.load(id);
      if (!loaded) throw new Error('The Espen Pro project could not be found.');
      return {
        ...loaded.project.project,
        version: 4,
        clips: loaded.project.project.clips.map(clip => ({
          ...clip,
          requiresMediaRelink: ['media', 'audio'].includes(clip.track),
        })),
      };
    },
  };
}

export function keyframeAt(clip: EspenProClip, absoluteTime: number): EspenProKeyframe | {
  readonly time: number;
  readonly easing: EspenProKeyframe['easing'];
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly rotation: number;
  readonly opacity: number;
} {
  const keys = clip.keyframes;
  if (!keys.length) return { time: 0, easing: 'linear', x: 0, y: 0, scale: 1, rotation: 0, opacity: 100 };
  const local = Math.min(Math.max(absoluteTime - clip.start, 0), clip.end - clip.start);
  let before = keys[0]!;
  let after = keys[keys.length - 1]!;
  for (const key of keys) {
    if (key.time <= local) before = key;
    if (key.time >= local) { after = key; break; }
  }
  if (before === after) return before;
  const raw = Math.min(1, Math.max(0, (local - before.time) / Math.max(0.0001, after.time - before.time)));
  const easing = before.easing;
  const amount = easing === 'linear' ? raw : easing === 'easeIn' ? raw * raw :
    easing === 'easeOut' ? 1 - Math.pow(1 - raw, 2) : easing === 'hold' ? 0 : raw * raw * (3 - 2 * raw);
  return {
    time: local,
    easing,
    x: before.x + (after.x - before.x) * amount,
    y: before.y + (after.y - before.y) * amount,
    scale: before.scale + (after.scale - before.scale) * amount,
    rotation: before.rotation + (after.rotation - before.rotation) * amount,
    opacity: before.opacity + (after.opacity - before.opacity) * amount,
  };
}
