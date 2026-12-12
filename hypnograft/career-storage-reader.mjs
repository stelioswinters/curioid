import {
  createCareerDefaults,
  normalizeCareerData,
  hasCareerNormalizationLoss
} from './career-data.mjs';

const isRecord = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const WORKSPACE_LIBRARY_KEYS = new Set(['format', 'version', 'activeId', 'projects']);
const LEGACY_PROJECT_KEYS = new Set([
  'format', 'version', 'id', 'creation', 'title', 'tagline', 'audience', 'goal',
  'firstStep', 'success', 'notes', 'tasks', 'canvasNodes', 'career', 'snapshots',
  'updatedAt', 'parentProjectId', 'appVersion', 'exportedAt', 'exportNotice'
]);

/**
 * Read the Career Suite's project workspace without allowing denied browser
 * storage to escape as an uncaught exception. Invalid bytes are returned
 * unchanged for recovery export; unavailable storage is a distinct state.
 */
export function readCareerWorkspace(storage, storageKey) {
  if (!storage || typeof storage.getItem !== 'function') return { unavailable: true };
  let raw;
  try {
    raw = storage.getItem(storageKey);
  } catch {
    return { unavailable: true };
  }
  if (raw === null) return null;

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { invalid: true, raw };
  }

  if (isRecord(parsed)
      && parsed.format === 'dreamforge-studio-library'
      && parsed.version === 1
      && Array.isArray(parsed.projects)) {
    const invalidShape = parsed.projects.length > 8
      || Object.keys(parsed).some(key => !WORKSPACE_LIBRARY_KEYS.has(key))
      || (parsed.activeId != null
        && (typeof parsed.activeId !== 'string' || parsed.activeId.length > 120));
    const ids = parsed.projects.map(project => project?.id);
    if (invalidShape
        || ids.some(id => typeof id !== 'string' || !id || id.length > 120)
        || new Set(ids).size !== ids.length
        || (parsed.activeId != null && !ids.includes(parsed.activeId))) {
      return { invalid: true, raw };
    }
    const project = parsed.projects.find(item => item?.id === parsed.activeId)
      || parsed.projects[0]
      || null;
    return { raw: parsed, project, projectId: project?.id || null };
  }

  if (isRecord(parsed)
      && parsed.format === 'dreamforge-studio'
      && parsed.version === 1
      && isRecord(parsed.creation)) {
    if (Object.keys(parsed).some(key => !LEGACY_PROJECT_KEYS.has(key))
        || (parsed.id != null && (typeof parsed.id !== 'string' || parsed.id.length > 120))) {
      return { invalid: true, raw };
    }
    return { raw: parsed, project: parsed, projectId: parsed.id || null, legacy: true };
  }

  return { invalid: true, raw };
}

/**
 * Read the standalone legacy Career Suite draft. Corrupt bytes are retained
 * verbatim in a recovery envelope; blocked storage returns an unavailable
 * result instead of attempting a second unguarded read.
 */
export function readLegacyCareerDraft(storage, storageKey) {
  if (!storage || typeof storage.getItem !== 'function') {
    return { status: 'unavailable', data: null, raw: null };
  }
  let raw;
  try {
    raw = storage.getItem(storageKey);
  } catch {
    return { status: 'unavailable', data: null, raw: null };
  }
  if (raw === null) return { status: 'empty', data: null, raw: null };

  try {
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed) || hasCareerNormalizationLoss(parsed)) throw new Error('Invalid career draft');
    return { status: 'ready', data: normalizeCareerData(parsed), raw: null };
  } catch {
    return {
      status: 'recovery',
      data: { ...createCareerDefaults(), _recovery: raw },
      raw
    };
  }
}
