import assert from 'node:assert/strict';
import { ExperienceHost, validateExperienceManifest } from '../src/lib/app-host.ts';

const manifest = {
  id: 'contract-smoke',
  title: 'Contract smoke test',
  summary: 'Exercise lifecycle and cleanup sequencing.',
  version: '2.0.0',
  coreApiVersion: '2.0',
  category: 'web-experiments',
  entry: 'contract-smoke',
  routeAliases: [],
  capabilities: [],
  presentations: ['standalone'],
  storage: { owner: 'contract-smoke', namespace: 'curioid.contract-smoke', schemaVersion: 1, migrationIds: [] },
  nestedModeIds: [],
};

validateExperienceManifest(manifest);
assert.throws(() => validateExperienceManifest({ ...manifest, storage: { ...manifest.storage, owner: 'another-app' } }), /must remain the owner/);
assert.throws(() => validateExperienceManifest({ ...manifest, nestedModeIds: ['same-mode', 'same-mode'] }), /duplicated manifest value/);
assert.throws(() => validateExperienceManifest({ ...manifest, presentations: ['doors98-hosted'] }), /must declare its parent app/);
assert.throws(() => validateExperienceManifest({ ...manifest, parentId: 'dead-interface' }), /not a hosted presentation/);
assert.throws(() => validateExperienceManifest({ ...manifest, parentId: 'contract-smoke', presentations: ['doors98-hosted'] }), /cannot host itself/);
validateExperienceManifest({ ...manifest, parentId: 'dead-interface', presentations: ['doors98-hosted'] });

const root = { dataset: {} };
const host = new ExperienceHost();
const order = [];
let contextSignal;
const module = {
  mount(context) {
    contextSignal = context.signal;
    context.registerCleanup(() => order.push('first'), 'first resource');
    context.registerCleanup(() => order.push('second'), 'second resource');
    return {
      pause() { order.push('pause'); },
      resume() { order.push('resume'); },
      save() { order.push('save'); },
      dispose() { order.push('dispose'); },
    };
  },
};

const session = await host.mount(manifest, root, module, 'standalone', () => {});
await assert.rejects(() => host.mount(manifest, { dataset: {} }, module, 'standalone', () => {}), /already mounted/);
assert.equal(session.state, 'active');
assert.equal(host.activeCount, 1);
assert.equal(root.dataset.curioidAppId, manifest.id);
await session.pause();
assert.equal(session.state, 'paused');
await session.resume();
await session.save();
await session.dispose();
await session.dispose();
assert.equal(session.state, 'disposed');
assert.equal(host.activeCount, 0);
assert.equal(contextSignal.aborted, true);
assert.equal(root.dataset.curioidAppActive, undefined);
assert.deepEqual(order, ['pause', 'resume', 'save', 'dispose', 'second', 'first']);

const failedRoot = { dataset: {} };
await assert.rejects(() => host.mount(
  { ...manifest, id: 'broken-mount', storage: { ...manifest.storage, owner: 'broken-mount' } },
  failedRoot,
  { mount(context) { context.registerCleanup(() => order.push('failed-mount-cleanup')); throw new Error('mount failed'); } },
  'standalone',
  () => {},
), /mount failed/);
assert.equal(host.activeCount, 0, 'Failed mount must release its app slot.');
assert.equal(failedRoot.dataset.curioidAppActive, undefined, 'Failed mount must clear its active marker.');
assert.equal(order.at(-1), 'failed-mount-cleanup');

await assert.rejects(() => host.mount(manifest, { dataset: {} }, module, 'mobile-compact', () => {}), /does not support mobile-compact/);
console.log('CURIOID 2.0 app host: PASS');
console.log('- manifest identity, storage ownership and duplicate-field checks pass');
console.log('- duplicate mounts blocked');
console.log('- mount, pause, resume and save lifecycle passes');
console.log('- reverse-order cleanup and abort signal pass');
console.log('- idempotent disposal and failed-mount recovery pass');
