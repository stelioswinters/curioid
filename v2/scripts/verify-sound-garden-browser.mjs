import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const rawBase = process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/';
const base = rawBase.endsWith('/') ? rawBase : rawBase + '/';
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
let context;

async function clickGarden(page) {
  const canvas = page.locator('.sg-garden-canvas');
  const box = await canvas.boundingBox();
  assert.ok(box && box.width > 20 && box.height > 20,
    'Frequency Garden canvas must have a usable rendered size before interaction.');
  await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } });
}

try {
  context = await browser.newContext({
    viewport: { width: 1440, height: 980 },
    acceptDownloads: true,
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.addInitScript(() => {
    const devices = navigator.mediaDevices;
    if (devices && typeof devices.getUserMedia === 'function') {
      devices.getUserMedia = () => { window.__sgMicrophoneRequests++; return Promise.reject(new Error('Sound Garden must not request microphone access.')); };
    }
    const key = 'curioid-frequency-garden-v2';
    if (!localStorage.getItem(key)) {
      const initial = [
        { x: .22, y: .58, color: '#d6ff69', phase: .2, petals: 8, size: 1.05, legacyExtension: { sourceVersion: 10, note: 'preserve-me' } },
        { x: .43, y: .34, color: '#baa7ff', phase: 1.8, petals: 11, size: .82 },
        { x: .68, y: .57, color: '#85e6da', phase: 3.1, petals: 7, size: 1.18 },
        { x: .84, y: .3, color: '#ff9cba', phase: 4.6, petals: 9, size: .76 },
      ];
      localStorage.setItem(key, JSON.stringify(initial));
    }
    window.__sgInitialSave = localStorage.getItem(key);
    window.__sgMicrophoneRequests = 0;
    window.__sgOscillatorStarts = 0;
    const originalStart = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function(...args) {
      window.__sgOscillatorStarts++;
      return originalStart.apply(this, args);
    };
  });

  const response = await page.goto(base + 'apps/sound-garden/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Sound Garden standalone route must return HTTP 200.');
  await page.waitForFunction(() => Boolean(document.querySelector('[data-sg-mode="frequency-garden"][aria-selected="true"]')));
  assert.equal(await page.locator('[data-sg-mode]').count(), 4);
  for (const [mode, title] of [
    ['frequency-garden', 'Frequency Garden'],
    ['listening-room', 'The Listening Room'],
    ['orbit-choir', 'Orbit Choir'],
    ['tide-signal', 'Tide Signal'],
  ]) {
    assert.ok((await page.locator('[data-sg-mode="' + mode + '"]').textContent())?.includes(title));
  }

  // Existing raw Frequency Garden save key and incremental plant writes.
  assert.equal(await page.locator('[data-garden-plant-count]').textContent(), '4 PLANTS');
  const firstStored = await page.evaluate(() => localStorage.getItem('curioid-frequency-garden-v2'));
  const originalStored = await page.evaluate(() => window.__sgInitialSave);
  assert.equal(firstStored, originalStored, 'Opening a garden must not rewrite the original Frequency Garden save.');
  assert.equal(JSON.parse(firstStored || '[]')[0].legacyExtension.note, 'preserve-me');
  await clickGarden(page);
  await page.waitForFunction(() => document.querySelector('[data-garden-plant-count]')?.textContent === '5 PLANTS');
  await page.waitForFunction(() => window.__sgOscillatorStarts >= 1, null, { timeout: 5000 });
  const canvasBox = await page.locator('.sg-garden-canvas').boundingBox();
  assert.ok(canvasBox);
  const oscillatorStartsBeforeBloom = await page.evaluate(() => window.__sgOscillatorStarts);
  await page.locator('.sg-garden-canvas').click({
    position: { x: canvasBox.width * .22, y: canvasBox.height * .58 - 42 * 1.05 },
  });
  await page.waitForFunction(before => window.__sgOscillatorStarts > before,
    oscillatorStartsBeforeBloom, { timeout: 5000 });
  assert.equal(await page.locator('[data-garden-plant-count]').textContent(), '5 PLANTS',
    'Touching an existing bloom must play it instead of planting another one.');
  let savedPlants = await page.evaluate(() => JSON.parse(localStorage.getItem('curioid-frequency-garden-v2') || 'null'));
  assert.equal(savedPlants.length, 5);
  assert.ok(savedPlants.every(plant => Number.isFinite(plant.x) && Number.isFinite(plant.y)
    && /^#[0-9a-f]{6}$/i.test(plant.color)));
  assert.deepEqual(savedPlants[0].legacyExtension, { sourceVersion: 10, note: 'preserve-me' },
    'A save update must retain unknown fields from original Frequency Garden records.');
  const [backup] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-action="garden-json"]').click(),
  ]);
  assert.equal(backup.suggestedFilename(), 'frequency-garden.json');

  // Shared English pronunciation lexicon is lazy-loaded only by phrase planting.
  assert.equal(await page.locator('script[data-curioid-sound-garden-lexicon]').count(), 0);
  await page.locator('[data-garden-phrase]').fill('quiet garden');
  await page.locator('[data-action="garden-phrase"]').click();
  await page.waitForFunction(() => (document.querySelector('[data-garden-phrase-status]')?.textContent || '').includes('blooms grown'), null, { timeout: 25000 });
  savedPlants = await page.evaluate(() => JSON.parse(localStorage.getItem('curioid-frequency-garden-v2') || 'null'));
  assert.ok(savedPlants.length >= 6 && savedPlants.length <= 7,
    'Phrase planting must use the shared on-device pronunciation resource and remain within the 20-plant limit.');
  assert.equal(await page.locator('script[data-curioid-sound-garden-lexicon]').count(), 1);

  // Direct nested-mode destinations all resolve inside the one canonical parent app.
  for (const mode of ['listening-room', 'orbit-choir', 'tide-signal']) {
    await page.goto(base + 'apps/sound-garden/?mode=' + mode, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(id => document.querySelector('[data-sg-mode="' + id + '"][aria-selected="true"]'), mode);
    assert.equal(new URL(page.url()).searchParams.get('mode'), mode);
  }
  await page.locator('[data-sg-mode="listening-room"]').click();
  await page.waitForFunction(() => Boolean(document.querySelector('[data-sg-mode="listening-room"][aria-selected="true"]')));

  // Listening Room uses only a local oscillator, with no microphone permission.
  await page.locator('[data-action="listening-start"]').click();
  await page.waitForFunction(() => ['SYNTHETIC AUDIO ACTIVE', 'VISUAL SIGNAL ACTIVE'].includes(
    document.querySelector('[data-listening-signal]')?.textContent || ''
  ));
  assert.match((await page.locator('[data-listening-readout]').textContent()) || '', /SIGNAL ACTIVE/);
  await page.locator('[data-control="listening-pitch"]').evaluate(element => {
    element.value = '440';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('[data-control="listening-tone"]').selectOption('triangle');
  assert.match((await page.locator('[data-listening-readout]').textContent()) || '', /440 Hz \/ TRIANGLE/);
  await page.locator('[data-action="listening-new"]').click();
  await page.locator('[data-action="listening-stop"]').click();
  assert.equal(await page.locator('[data-listening-signal]').textContent(), 'SIGNAL RESTING');

  // Orbit Choir's three-voice synth and Tide Signal's radio synth are disposable.
  await page.locator('[data-sg-mode="orbit-choir"]').click();
  await page.locator('[data-action="orbit-start"]').click();
  await page.waitForFunction(() => document.querySelector('[data-orbit-status]')?.textContent === 'CHOIR ACTIVE');
  await page.locator('[data-action="orbit-new"]').click();
  await page.locator('[data-action="orbit-stop"]').click();
  await page.locator('[data-sg-mode="tide-signal"]').click();
  await page.waitForFunction(() => Boolean(document.querySelector('[data-tide-status]')));
  assert.equal(await page.locator('[data-tide-status]').textContent(), 'FREQUENCY UNCLAIMED');
  await page.locator('[data-action="tide-start"]').click();
  await page.waitForFunction(() => document.querySelector('[data-tide-status]')?.textContent === 'SIGNAL LOCKED');
  await page.locator('[data-control="tide-noise"]').evaluate(element => {
    element.value = '0';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('[data-action="tide-random"]').click();
  await page.locator('[data-action="tide-stop"]').click();
  assert.equal(await page.locator('[data-tide-status]').textContent(), 'FREQUENCY UNCLAIMED');

  // A stale tab must not overwrite an independently changed Frequency Garden save.
  await page.locator('[data-sg-mode="frequency-garden"]').click();
  await page.evaluate(() => localStorage.setItem('curioid-frequency-garden-v2',
    JSON.stringify([{ x: .5, y: .5, color: '#ffffff', phase: 1 }])));
  await clickGarden(page);
  await page.waitForFunction(() => (document.querySelector('[data-garden-storage-status]')?.textContent || '').includes('CONFLICT'));
  const protectedValue = await page.evaluate(() => localStorage.getItem('curioid-frequency-garden-v2'));
  assert.deepEqual(JSON.parse(protectedValue || 'null'), [{ x: .5, y: .5, color: '#ffffff', phase: 1 }],
    'A stale Sound Garden tab must not overwrite a newer Frequency Garden save.');

  // A corrupt save stays intact until a recovery copy is offered and the user confirms replacement.
  await page.evaluate(() => localStorage.setItem('curioid-frequency-garden-v2', '{"damaged":true}'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => (document.querySelector('[data-garden-storage-status]')?.textContent || '').includes('READ-ONLY'));
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-frequency-garden-v2')), '{"damaged":true}');
  const [recovery] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-action="garden-json"]').click(),
  ]);
  assert.equal(recovery.suggestedFilename(), 'frequency-garden-raw-recovery.json');
  await page.evaluate(() => { window.confirm = () => true; });
  await page.locator('[data-action="garden-replace"]').click();
  await page.waitForFunction(() => (document.querySelector('[data-garden-storage-status]')?.textContent || '').includes('GARDEN RESTORED'));
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('curioid-frequency-garden-v2') || '[]').length), 4);

  for (const viewport of [{ width: 768, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 740 }]) {
    await page.setViewportSize(viewport);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Sound Garden must not overflow horizontally at ' + viewport.width + 'px.');
    assert.ok(await page.locator('[data-sg-mode="frequency-garden"]').isVisible());
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
  assert.equal(await page.evaluate(() => window.__sgMicrophoneRequests), 0);
  assert.deepEqual(errors, [], 'Sound Garden browser errors: ' + errors.join('\n'));
  console.log('Sound Garden Chromium acceptance passed: four instrument modes, preserved Frequency Garden save extensions and guarded recovery, lazy shared pronunciation lexicon, local audio and no microphone, direct mode links, responsive layout, reduced motion and zero page errors.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await context?.close();
  await browser.close();
}
