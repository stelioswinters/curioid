import categoriesData from '../data/categories.json';
import storiesData from '../data/experiences/stories.json';
import webExperimentsData from '../data/experiences/web-experiments.json';
import gamesData from '../data/experiences/games.json';
import digitalArtData from '../data/experiences/digital-art.json';
import listenData from '../data/experiences/listen.json';
import creativeWorkspacesData from '../data/experiences/creative-workspaces.json';
import workspaceModesData from '../data/workspace-modes.json';

export interface Category {
  readonly id: string;
  readonly title: string;
  readonly eyebrow: string;
  readonly description: string;
}

export interface Experience {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly category: string;
  readonly icon: string;
  readonly featured: boolean;
  readonly parentId?: string;
  readonly presentation?: 'standalone' | 'hosted';
  readonly legacyPath?: string;
  readonly legacyFragment?: string;
  readonly crossListedCategories?: readonly string[];
  readonly migrationNote?: string;
  readonly v2Path?: string;
}

export interface WorkspaceMode {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly parentId: string;
  readonly modeId: string;
  readonly category: string;
  readonly parentTitle: string;
}

export const categories = categoriesData as readonly Category[];
export const experiences = [
  ...storiesData,
  ...webExperimentsData,
  ...gamesData,
  ...digitalArtData,
  ...listenData,
  ...creativeWorkspacesData,
] as readonly Experience[];
export const workspaceModes = workspaceModesData as readonly WorkspaceMode[];

const legacyBase = 'https://stelioswinters.com/curioid/';
const legacyHome = legacyBase + 'original.html';
const experienceIndex = new Map(experiences.map((experience) => [experience.id, experience]));
const modeIndex = new Map(workspaceModes.map((mode) => [mode.id, mode]));

export function experienceById(id: string): Experience | undefined {
  return experienceIndex.get(id);
}

export function workspaceModeById(id: string): WorkspaceMode | undefined {
  return modeIndex.get(id);
}

export function legacyHrefForExperience(experience: Experience): string {
  if (!experience.legacyPath) return `${legacyHome}#curioid=${experience.id}`;
  return `${legacyBase}${experience.legacyPath}${experience.legacyFragment ? `#${experience.legacyFragment}` : ''}`;
}

export function legacyHrefForMode(mode: WorkspaceMode): string {
  return `${legacyHome}#curioid=${mode.id}`;
}

export function legacyHrefForId(id: string): string {
  const experience = experienceIndex.get(id);
  if (experience) return legacyHrefForExperience(experience);
  const mode = modeIndex.get(id);
  if (mode) return legacyHrefForMode(mode);
  return legacyHome;
}

const categoryIds = new Set(categories.map((category) => category.id));
const experienceIds = new Set<string>();
for (const experience of experiences) {
  if (experienceIds.has(experience.id)) throw new Error(`Duplicate CURIOID experience ID: ${experience.id}`);
  experienceIds.add(experience.id);
  if (!categoryIds.has(experience.category)) throw new Error(`Unknown category "${experience.category}" on ${experience.id}`);
  for (const crossListedCategory of experience.crossListedCategories ?? []) {
    if (!categoryIds.has(crossListedCategory)) throw new Error(`Unknown cross-listed category "${crossListedCategory}" on ${experience.id}`);
    if (crossListedCategory === experience.category) throw new Error(`Primary category repeated as a cross-list on ${experience.id}`);
  }
  if (experience.v2Path && (experience.v2Path.startsWith('/') || experience.v2Path.includes('..') || !(experience.v2Path.endsWith('.html') || experience.v2Path.endsWith('/')))) {
    throw new Error(`Invalid 2.0 pilot path on ${experience.id}`);
  }
  if (experience.presentation === 'hosted' && (!experience.parentId || !experienceIds.has(experience.parentId))) {
    // Parent IDs may be declared later in the inventory, so the complete check runs below.
    if (!experience.parentId) throw new Error(`Hosted experience ${experience.id} has no parent ID`);
  }
  if (experience.presentation === 'hosted') {
    const parent = experience.parentId ? experienceIndex.get(experience.parentId) : undefined;
    if (!parent?.v2Path) throw new Error(`Hosted experience ${experience.id} requires a 2.0 parent route`);
  }
}

for (const mode of workspaceModes) {
  if (!experienceIds.has(mode.parentId)) throw new Error(`Unknown parent "${mode.parentId}" for workspace mode ${mode.id}`);
  if (experienceIds.has(mode.id)) throw new Error(`Workspace mode duplicates a primary experience ID: ${mode.id}`);
  if (mode.modeId !== mode.id) throw new Error(`Workspace mode selector mismatch: ${mode.id}`);
  const parent = experienceIndex.get(mode.parentId);
  if (parent && mode.category !== parent.category) throw new Error(`Workspace mode ${mode.id} must inherit its parent category`);
}

for (const experience of experiences) {
  if (experience.parentId && !experienceIds.has(experience.parentId)) {
    throw new Error(`Unknown host parent "${experience.parentId}" for ${experience.id}`);
  }
}

export const categoryCounts = Object.freeze(
  Object.fromEntries(categories.map((category) => [
    category.id,
    experiences.filter((experience) => experience.category === category.id).length,
  ])) as Record<string, number>,
);

export function modesForExperience(experienceId: string): readonly WorkspaceMode[] {
  return workspaceModes.filter((mode) => mode.parentId === experienceId);
}

export function categoryForExperience(categoryId: string): Category | undefined {
  return categories.find((category) => category.id === categoryId);
}


/** Resolve a launch destination without removing the stable original-edition fallback. */
export function launchHrefForExperience(experience: Experience): string {
  if (experience.v2Path) return `/curioid/${experience.v2Path}`;
  if (experience.presentation === 'hosted' && experience.parentId) {
    const parent = experienceIndex.get(experience.parentId);
    if (parent?.v2Path) {
      return `/curioid/${parent.v2Path}?workspace=${encodeURIComponent(experience.id)}`;
    }
  }
  return legacyHrefForExperience(experience);
}

export function launchHrefForId(id: string): string {
  const experience = experienceIndex.get(id);
  if (experience) return launchHrefForExperience(experience);
  return legacyHrefForId(id);
}
