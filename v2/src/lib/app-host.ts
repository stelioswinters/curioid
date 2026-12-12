import type {
  AppPresentation,
  ExperienceContext,
  ExperienceManifest,
  ExperienceModule,
  MountedExperience,
} from './app-contract';

export type ExperienceSessionState = 'mounting' | 'active' | 'paused' | 'disposing' | 'disposed';
type Cleanup = { readonly label: string; readonly run: () => void | Promise<void> };


export function validateExperienceManifest(manifest: ExperienceManifest): void {
  if (!manifest.id.trim()) throw new Error('An experience manifest must have a stable ID.');
  if (!manifest.title.trim() || !manifest.summary.trim() || !manifest.version.trim() || !manifest.coreApiVersion.trim()) {
    throw new Error(`Experience ${manifest.id} is missing required identity metadata.`);
  }
  if (!manifest.entry.trim()) throw new Error(`Experience ${manifest.id} has no entry module.`);
  if (manifest.presentations.length === 0) throw new Error(`Experience ${manifest.id} declares no supported presentation.`);
  const hostedPresentation = manifest.presentations.includes('doors98-hosted');
  if (hostedPresentation && !manifest.parentId) throw new Error(`Hosted experience ${manifest.id} must declare its parent app.`);
  if (manifest.parentId && !hostedPresentation) throw new Error(`Experience ${manifest.id} declares a parent but not a hosted presentation.`);
  if (manifest.parentId === manifest.id) throw new Error(`Experience ${manifest.id} cannot host itself.`);
  if (manifest.storage.owner !== manifest.id) throw new Error(`Experience ${manifest.id} must remain the owner of its saved records.`);
  if (!manifest.storage.namespace.trim() || !Number.isInteger(manifest.storage.schemaVersion) || manifest.storage.schemaVersion < 1) {
    throw new Error(`Experience ${manifest.id} has an invalid storage contract.`);
  }
  const uniqueFields: readonly (readonly string[])[] = [manifest.routeAliases, manifest.capabilities, manifest.presentations, manifest.storage.migrationIds, manifest.nestedModeIds];
  for (const values of uniqueFields) {
    if (new Set(values).size !== values.length) throw new Error(`Experience ${manifest.id} contains a duplicated manifest value.`);
  }
}

export interface ExperienceSession {
  readonly appId: string;
  readonly state: ExperienceSessionState;
  pause(): Promise<void>;
  resume(): Promise<void>;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

/**
 * Owns first-party app lifecycles and transient resources.
 * First-party modules share the page origin and are not security sandboxes.
 * Untrusted extensions need a separate sandbox and explicit message protocol.
 */
export class ExperienceHost {
  private readonly sessions = new Map<string, ExperienceSession>();

  get activeCount(): number {
    return this.sessions.size;
  }

  has(appId: string): boolean {
    return this.sessions.has(appId);
  }

  get(appId: string): ExperienceSession | undefined {
    return this.sessions.get(appId);
  }

  async mount(
    manifest: ExperienceManifest,
    root: HTMLElement,
    module: ExperienceModule,
    presentation: AppPresentation,
    navigate: (href: string) => void,
  ): Promise<ExperienceSession> {
    validateExperienceManifest(manifest);
    if (this.sessions.has(manifest.id)) throw new Error(`Experience ${manifest.id} is already mounted.`);
    if (!manifest.presentations.includes(presentation)) {
      throw new Error(`Experience ${manifest.id} does not support ${presentation} presentation.`);
    }

    const controller = new AbortController();
    const cleanups: Cleanup[] = [];
    let mounted: MountedExperience | undefined;
    let state: ExperienceSessionState = 'mounting';
    let cleanupPromise: Promise<void> | undefined;

    const registerCleanup = (run: () => void | Promise<void>, label = 'unnamed cleanup'): void => {
      if (state === 'disposing' || state === 'disposed') {
        throw new Error(`Cannot register ${label} after ${manifest.id} disposal has started.`);
      }
      cleanups.push({ label, run });
    };

    const context: ExperienceContext = {
      appId: manifest.id,
      root,
      signal: controller.signal,
      presentation,
      navigate,
      registerCleanup,
    };

    const disposeResources = async (): Promise<void> => {
      if (cleanupPromise) return cleanupPromise;
      state = 'disposing';
      controller.abort();
      cleanupPromise = (async () => {
        const errors: Error[] = [];
        try {
          await mounted?.dispose();
        } catch (error) {
          errors.push(new Error(`${manifest.id} dispose hook failed.`, { cause: error }));
        }
        for (const cleanup of cleanups.reverse()) {
          try {
            await cleanup.run();
          } catch (error) {
            errors.push(new Error(`${manifest.id} cleanup failed: ${cleanup.label}.`, { cause: error }));
          }
        }
        state = 'disposed';
        delete root.dataset.curioidAppActive;
        this.sessions.delete(manifest.id);
        if (errors.length > 0) throw new AggregateError(errors, `One or more resources from ${manifest.id} failed to clean up.`);
      })();
      return cleanupPromise;
    };

    const session: ExperienceSession = {
      appId: manifest.id,
      get state() { return state; },
      pause: async () => {
        if (state === 'disposed' || state === 'disposing' || state === 'paused') return;
        if (state !== 'active') throw new Error(`Cannot pause ${manifest.id} while it is ${state}.`);
        await mounted?.pause?.();
        state = 'paused';
      },
      resume: async () => {
        if (state === 'disposed' || state === 'disposing' || state === 'active') return;
        if (state !== 'paused') throw new Error(`Cannot resume ${manifest.id} while it is ${state}.`);
        await mounted?.resume?.();
        state = 'active';
      },
      save: async () => {
        if (state === 'disposed' || state === 'disposing') throw new Error(`Cannot save disposed experience ${manifest.id}.`);
        await mounted?.save?.();
      },
      dispose: disposeResources,
    };

    this.sessions.set(manifest.id, session);
    root.dataset.curioidAppId = manifest.id;
    root.dataset.curioidAppActive = 'true';
    try {
      mounted = await module.mount(context);
      if (controller.signal.aborted) {
        await disposeResources();
        throw new Error(`Experience ${manifest.id} was disposed while mounting.`);
      }
      state = 'active';
      return session;
    } catch (error) {
      try {
        await disposeResources();
      } catch (cleanupError) {
        throw new AggregateError([error, cleanupError], `Experience ${manifest.id} failed to mount and clean up.`);
      }
      throw error;
    }
  }

  async disposeAll(): Promise<void> {
    const results = await Promise.allSettled([...this.sessions.values()].map((session) => session.dispose()));
    const errors = results.flatMap((result) => result.status === 'rejected' ? [result.reason] : []);
    if (errors.length > 0) throw new AggregateError(errors, 'One or more active experiences failed to dispose.');
  }
}
