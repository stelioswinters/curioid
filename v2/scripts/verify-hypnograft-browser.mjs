import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const rawBase = process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/';
const base = rawBase.endsWith('/') ? rawBase : rawBase + '/';
const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    serviceWorkers: 'allow',
  });
  await context.addInitScript(() => {
    localStorage.setItem('dreamforge.archive.v1', '[]');
    localStorage.setItem('dreamforge.studio.v1', '[]');
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400 && response.url().includes('/hypnograft/')) {
      errors.push('HYPNOGRAFT asset request failed: ' + response.status() + ' ' + response.url());
    }
  });

  const response = await page.goto(base + 'apps/hypnograft/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'HYPNOGRAFT 2.1 route failed.');
  await page.waitForFunction(() =>
    document.querySelector('#hypnograft-frame')?.contentDocument?.readyState === 'complete'
  );
  const frame = page.frames().find(item => new URL(item.url()).pathname.endsWith('/hypnograft/index.html'));
  assert.ok(frame, 'HYPNOGRAFT original first-party workspace did not load from its protected same-origin path.');
  await frame.waitForFunction(() => Boolean(document.querySelector('#appShell')));
  assert.equal(await frame.locator('.brand').first().textContent().then(value => value?.includes('HYPNOGRAFT')), true);
  for (const id of ['home', 'forge', 'studio', 'explore', 'archive', 'files', 'system']) {
    assert.equal(await frame.locator('.nav-item[data-view="' + id + '"]').count(), 1, 'Missing HYPNOGRAFT workspace view: ' + id);
  }

  await frame.locator('.nav-item[data-view="forge"]').click();
  await frame.locator('#view-forge').waitFor({ state: 'visible' });
  assert.ok(await frame.locator('#generateButton').isVisible(), 'Concept Forge did not activate.');
  await frame.locator('.nav-item[data-view="studio"]').click();
  await frame.locator('#view-studio').waitFor({ state: 'visible' });
  assert.ok(await frame.locator('#studioSaveState').isVisible(), 'Studio local autosave state is missing.');
  await frame.locator('#settingsButton').click();
  assert.ok(await frame.locator('#settingsDialog[open]').isVisible(), 'Desktop settings did not open.');
  await frame.locator('#settingsClose').click();

  const storage = await frame.evaluate(() => ({
    oldArchive: localStorage.getItem('dreamforge.archive.v1'),
    newArchive: localStorage.getItem('hypnograft.archive.v1'),
    oldStudio: localStorage.getItem('dreamforge.studio.v1'),
    newStudio: localStorage.getItem('hypnograft.studio.v1'),
  }));
  assert.equal(storage.oldArchive, '[]', 'Legacy HYPNOGRAFT archive source was overwritten or deleted.');
  assert.equal(storage.newArchive, '[]', 'Verified archive copy was not created in the current owner key.');
  assert.equal(storage.oldStudio, '[]', 'Legacy HYPNOGRAFT studio source was overwritten or deleted.');
  assert.equal(storage.newStudio, '[]', 'Verified studio copy was not created in the current owner key.');

  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.getRegistration('/curioid/hypnograft/');
    return Boolean(registration?.active && registration.active.state === 'activated');
  }, { timeout: 20000 });
  await frame.waitForFunction(() =>
    Boolean(navigator.serviceWorker.controller?.scriptURL?.includes('/hypnograft/sw.js')),
    { timeout: 15000 },
  );
  const scope = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration('/curioid/hypnograft/');
    return registration?.scope || '';
  });
  assert.ok(scope.endsWith('/curioid/hypnograft/'), 'HYPNOGRAFT offline worker has an unexpected scope.');

  await context.setOffline(true);
  await frame.goto(frame.url(), { waitUntil: 'domcontentloaded', timeout: 20000 });
  await frame.locator('#appShell').waitFor({ state: 'visible', timeout: 10000 });
  await context.setOffline(false);
  await context.close();

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'allow',
  });
  const phone = await mobile.newPage();
  phone.on('pageerror', error => errors.push('mobile: ' + error.message));
  await phone.goto(base + 'apps/hypnograft/', { waitUntil: 'domcontentloaded' });
  await phone.waitForFunction(() =>
    document.querySelector('#hypnograft-frame')?.contentDocument?.readyState === 'complete'
  );
  const mobileFrame = phone.frames().find(item => new URL(item.url()).pathname.endsWith('/hypnograft/index.html'));
  assert.ok(mobileFrame, 'HYPNOGRAFT did not open on phone.');
  await mobileFrame.waitForFunction(() => Boolean(document.querySelector('#appShell')));
  await mobileFrame.locator('.nav-item[data-view="forge"]').click();
  const dimensions = await phone.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
    frame: Math.round(document.querySelector('#hypnograft-frame')?.getBoundingClientRect().width || 0),
  }));
  assert.equal(dimensions.page, dimensions.viewport, 'HYPNOGRAFT wrapper overflows in phone portrait.');
  assert.ok(dimensions.frame <= dimensions.viewport);
  assert.deepEqual(errors, [], 'HYPNOGRAFT browser errors: ' + errors.join('\n'));
  await mobile.close();

  console.log('HYPNOGRAFT Chromium acceptance passed: first-party route and views, settings, preserved legacy localStorage, verified current keys, release-pinned nested worker, offline reload and phone layout.');
} finally {
  await browser.close();
}
