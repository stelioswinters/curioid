/**
 * CURIOID 2.0 first-party app contract.
 *
 * A same-origin module is not a security sandbox. This contract standardizes
 * ownership and lifecycle only; untrusted extensions require a separate,
 * permissioned sandbox and message protocol.
 */
export type AppCapability =
  | 'storage'
  | 'files'
  | 'audio'
  | 'graphics'
  | 'network'
  | 'clipboard'
  | 'camera'
  | 'screen-capture';

export type AppPresentation = 'standalone' | 'doors98-hosted' | 'mobile-compact';
export type PresentationRole = 'standalone' | 'hosted' | 'sandbox-module' | 'studio-mode' | 'specialist-sidebar' | 'compatibility-only';

import type { LegacyStorageSource } from './storage/model.ts';

export interface ExperienceManifest {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly version: string;
  readonly coreApiVersion: string;
  readonly category: string;
  readonly presentationRole?: PresentationRole;
  /** Required when this experience is mounted as a child inside another app. */
  readonly parentId?: string;
  readonly entry: string;
  readonly routeAliases: readonly string[];
  readonly capabilities: readonly AppCapability[];
  readonly presentations: readonly AppPresentation[];
  readonly storage: {
    readonly owner: string;
    readonly namespace: string;
    readonly schemaVersion: number;
    readonly migrationIds: readonly string[];
    readonly legacySources?: readonly LegacyStorageSource[];
  };
  readonly nestedModeIds: readonly string[];
}

export interface ExperienceContext {
  readonly appId: string;
  readonly root: HTMLElement;
  readonly signal: AbortSignal;
  readonly presentation: AppPresentation;
  readonly navigate: (href: string) => void;
  readonly registerCleanup: (cleanup: () => void, label?: string) => void;
}

export interface MountedExperience {
  pause?(): void | Promise<void>;
  resume?(): void | Promise<void>;
  save?(): void | Promise<void>;
  dispose(): void | Promise<void>;
}

export interface ExperienceModule {
  mount(context: ExperienceContext): MountedExperience | Promise<MountedExperience>;
}
