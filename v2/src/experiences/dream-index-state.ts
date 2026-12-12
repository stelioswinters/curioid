export interface DreamNotebook {
  kept: [string, string, string][];
  visited: number[];
  lastIndex: number;
}

export function emptyDreamNotebook(): DreamNotebook {
  return { kept: [], visited: [], lastIndex: 0 };
}

export function normalizeDreamNotebook(value: unknown, locationCount = 28): DreamNotebook {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('The saved notebook has an invalid record shape.');
  }
  const saved = value as { kept?: unknown; visited?: unknown; lastIndex?: unknown };
  if (saved.kept !== undefined && !Array.isArray(saved.kept)) {
    throw new Error('The saved fragment list is malformed.');
  }
  if (saved.visited !== undefined && !Array.isArray(saved.visited)) {
    throw new Error('The visited-location list is malformed.');
  }
  const entries = (saved.kept ?? []) as unknown[];
  if (entries.some(item => !Array.isArray(item) || item.length < 3
    || !item.slice(0, 3).every(value => typeof value === 'string'))) {
    throw new Error('The saved fragment list contains malformed entries.');
  }
  if ((entries as unknown[][]).some(item => item.some((value: unknown) => typeof value === 'string' && value.length > 8000))) {
    throw new Error('A saved fragment is too large to open safely.');
  }
  const visited = (saved.visited ?? []) as unknown[];
  if (visited.some(index => !Number.isInteger(index) || Number(index) < 0 || Number(index) >= locationCount)) {
    throw new Error('The visited-location list contains invalid locations.');
  }
  if (saved.lastIndex !== undefined && !Number.isInteger(saved.lastIndex)) {
    throw new Error('The saved current location is invalid.');
  }
  const uniqueVisited = [...new Set(visited as number[])].sort((left, right) => left - right);
  return {
    kept: entries.slice(-80).map(item => (item as string[]).slice(0, 3) as [string, string, string]),
    visited: uniqueVisited,
    lastIndex: Number.isInteger(saved.lastIndex)
      ? Math.min(locationCount - 1, Math.max(0, Number(saved.lastIndex)))
      : 0,
  };
}

export function parseLegacyDreamNotebook(raw: string | null, locationCount = 28): DreamNotebook {
  if (raw === null) return emptyDreamNotebook();
  if (typeof raw !== 'string' || raw.length > 65536) {
    throw new Error('The saved notebook is unreadable or exceeds 64 KB.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('The saved notebook is not valid JSON. Its original contents were preserved.');
  }
  return normalizeDreamNotebook(parsed, locationCount);
}

export function mergeLegacyDreamNotebooks(
  currentRaw: string | null,
  previousRaw: string | null,
  locationCount = 28,
): DreamNotebook {
  const current = parseLegacyDreamNotebook(currentRaw, locationCount);
  if (!previousRaw || current.kept.length > 0) return current;

  const previous = parseLegacyDreamNotebook(previousRaw, locationCount);
  return {
    kept: previous.kept,
    visited: [...new Set([...current.visited, ...previous.visited])].sort((left, right) => left - right),
    lastIndex: current.lastIndex,
  };
}
