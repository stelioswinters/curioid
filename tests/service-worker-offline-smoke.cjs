'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const { chromium } = require('playwright');

const BASE = process.env.CURIOID_TEST_BASE_URL || 'http://127.0.0.1:4173';
const ROOT = process.cwd();
const workerSource = fs.readFileSync('service-worker-current.js', 'utf8');
const moduleBytes = fs.readFileSync('projects-os-food-foundry.js');
const expectedHash = crypto.createHash('sha256').update(moduleBytes).digest('hex');
const declaredHash = workerSource.match(/"projects-os-food-foundry\.js"\s*:\s*"([a-f0-9]{64})"/)?.[1];
const aetherModuleBytes = fs.readFileSync('projects-os-aether.js');
const aetherExpectedHash = crypto.createHash('sha256').update(aetherModuleBytes).digest('hex');
const aetherDeclaredHash = workerSource.match(/"projects-os-aether\.js"\s*:\s*"([a-f0-9]{64})"/)?.[1];
const release = workerSource.match(/\bconst RELEASE_ID\s*=\s*['"](v1\.\d+)['"]/)?.[1];

assert.ok(declaredHash, 'The service worker must declare a SHA-256 identity for the Food Foundry module.');
assert.equal(declaredHash, expectedHash, 'The service worker Food Foundry hash must match the exact module bytes.');
assert.ok(aetherDeclaredHash, 'The service worker must declare a SHA-256 identity for the Aether module.');
assert.equal(aetherDeclaredHash, aetherExpectedHash, 'The service worker Aether hash must match the exact module bytes.');
assert.ok(release, 'The service worker release identity is missing.');

(async () => {
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: 1365, height: 900 },
      serviceWorkers: 'allow'
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => typeof window.CurioidNavigateToProject === 'function', null, { timeout: 45000 });

    // A first visit activates and claims the shell; wait for the real controlling worker.
    await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller), null, { timeout: 30000 });

    const precache = await page.evaluate(() => new Promise((resolve, reject) => {
      const controller = navigator.serviceWorker?.controller;
      if (!controller) return reject(new Error('No active service worker controls this page.'));
      const channel = new MessageChannel();
      const timeout = setTimeout(() => reject(new Error('Service-worker offline precache did not answer within 120 seconds.')), 120000);
      channel.port1.onmessage = event => {
        clearTimeout(timeout);
        resolve(event.data);
      };
      controller.postMessage({ type: 'CURIOID_PRECACHE_CURRENT_RELEASE' }, [channel.port2]);
    }));

    assert.equal(precache?.type, 'CURIOID_PRECACHE_RESULT', 'Unexpected service-worker precache response.');
    assert.equal(precache.release, release, 'The active service worker release differs from the checked-out worker.');
    assert.equal(precache.ok, true,
      'The explicit diagnostic offline precache must verify every asset: ' +
      JSON.stringify((precache.results || []).filter(item => !item.ok).slice(0, 12)));
    const foodAsset = (precache.results || []).find(item => item.file === 'projects-os-food-foundry.js');
    assert.equal(foodAsset?.ok, true, 'Food Foundry must be included in the verified offline diagnostic precache.');
    const aetherAsset = (precache.results || []).find(item => item.file === 'projects-os-aether.js');
    assert.equal(aetherAsset?.ok, true, 'Aether must be included in the verified offline diagnostic precache.');

    // The following requests must be answered from Cache Storage, not the network.
    await context.setOffline(true);
    const cachedModule = await page.evaluate(async hash => {
      const response = await fetch('./projects-os-food-foundry.js?v=sha256-' + hash, { cache: 'no-store' });
      const bytes = await response.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const actual = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
      return { status: response.status, ok: response.ok, hash: actual, bytes: bytes.byteLength };
    }, expectedHash);
    assert.equal(cachedModule.status, 200, 'The verified Food Foundry module should remain fetchable while offline.');
    assert.equal(cachedModule.hash, expectedHash, 'The offline module bytes differ from the expected release hash.');
    assert.equal(cachedModule.bytes, moduleBytes.byteLength, 'The offline module byte length changed.');

    const cachedAetherModule = await page.evaluate(async hash => {
      const response = await fetch('./projects-os-aether.js?v=sha256-' + hash, { cache: 'no-store' });
      const bytes = await response.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const actual = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
      return { status: response.status, ok: response.ok, hash: actual, bytes: bytes.byteLength };
    }, aetherExpectedHash);
    assert.equal(cachedAetherModule.status, 200, 'The verified Aether module should remain fetchable while offline.');
    assert.equal(cachedAetherModule.hash, aetherExpectedHash, 'The offline Aether module bytes differ from the expected release hash.');
    assert.equal(cachedAetherModule.bytes, aetherModuleBytes.byteLength, 'The offline Aether module byte length changed.');

    const wrongHashStatus = await page.evaluate(async () => {
      const response = await fetch('./projects-os-food-foundry.js?v=sha256-' + '0'.repeat(64), { cache: 'no-store' });
      return response.status;
    });
    assert.equal(wrongHashStatus, 409, 'The offline worker must reject a stale or forged module hash.');

    // Open NOURISH for the first time only after the network is disabled. This
    // exercises the full cached path: category bundle -> loader -> SRI module -> binder.
    await page.evaluate(() => window.CurioidNavigateToProject('food-alchemy'));
    await page.waitForFunction(() =>
      document.getElementById('room-food-alchemy')?.dataset.loaded === 'true',
    null, { timeout: 30000 });

    await page.waitForFunction(() => {
      const root = document.querySelector('#room-food-alchemy .room-mount');
      const script = document.querySelector('script[data-curioid-os-module="food-alchemy"]');
      return root?.dataset.curioidOsBinderReady === 'food-alchemy' &&
        script?.dataset.curioidReady === 'true' &&
        typeof window.CurioidOperatingSystemBinders?.['food-alchemy'] === 'function';
    }, null, { timeout: 30000 });

    // Open Aether for the first time only after networking has been disabled too.
    await page.evaluate(() => window.CurioidNavigateToProject('aether-os'));
    await page.waitForFunction(() =>
      document.getElementById('room-aether-os')?.dataset.loaded === 'true',
    null, { timeout: 30000 });
    await page.waitForFunction(() => {
      const root = document.querySelector('#room-aether-os .room-mount');
      const script = document.querySelector('script[data-curioid-os-module="aether-os"]');
      return root?.dataset.curioidOsBinderReady === 'aether-os' &&
        script?.dataset.curioidReady === 'true' &&
        typeof window.CurioidOperatingSystemBinders?.['aether-os'] === 'function';
    }, null, { timeout: 30000 });

    assert.deepEqual(pageErrors, [], 'Offline Food Foundry/Aether launch generated browser errors.');
    console.log('Service-worker offline smoke passed: release ' + release +
      '; ' + precache.cachedCount + '/' + precache.expectedCount +
      ' diagnostic assets verified; Food Foundry and Aether opened on their first try with the network disabled.');
  } catch (error) {
    console.error('CURIOID SERVICE-WORKER OFFLINE SMOKE FAILURE');
    console.error(error?.stack || error);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
})();
