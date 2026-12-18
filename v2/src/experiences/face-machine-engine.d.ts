export interface FaceEdit {
  key: string;
  x: number;
  y: number;
  sx: number;
  sy: number;
  skewX: number;
  skewY: number;
  distort: number;
  rotation: number;
  flipX: boolean;
}
export interface FaceConfig {
  seed: number;
  mood: string;
  anatomy: string;
  eyeStyle: string;
  mouthStyle: string;
  structure: string;
  weirdness: number;
  number: number;
  edits: FaceEdit[];
}
export function randomSeed(): number;
export function sanitizeFaceConfig(value: unknown): FaceConfig | null;
export function sanitizeFaceLabel(value: unknown, fallback?: string): string;
export function makeFace(config: FaceConfig): string;
export function specimenName(config: FaceConfig): string;
export function faceSummary(config: FaceConfig): { mood: string; anatomy: string; eyes: string };
export const PALETTES: readonly unknown[];
export const MOODS: readonly string[];
export const ANATOMIES: readonly string[];
export const FACE_ENUMS: {
  readonly mood: ReadonlySet<string>;
  readonly anatomy: ReadonlySet<string>;
  readonly eyeStyle: ReadonlySet<string>;
  readonly mouthStyle: ReadonlySet<string>;
  readonly structure: ReadonlySet<string>;
};
export const FACE_DEFAULTS: {
  readonly mood: string;
  readonly anatomy: string;
  readonly eyeStyle: string;
  readonly mouthStyle: string;
  readonly structure: string;
  readonly weirdness: number;
  readonly number: number;
  readonly edits: readonly FaceEdit[];
};
