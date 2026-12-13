import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = (process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/').replace(/\/?$/, '/');
const browser = await chromium.launch({ headless: true });
const errors = [];

function watch(page, label) {
  page.on('pageerror', error => errors.push(label + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(label + ': ' + message.text());
  });
}

async function dismissFirstVisitDialog(page) {
  const dialog = page.locator('dialog[open]').first();
  if (!(await dialog.count())) return;
  const snapshot = await dialog.evaluate(element => ({
    id: element.id,
    title: element.querySelector('h1,h2,h3,[aria-labelledby]')?.textContent?.trim() || '',
    text: (element.innerText || '').slice(0, 900),
    buttons: [...element.querySelectorAll('button')].map(button => ({
      text: (button.innerText || '').trim(),
      label: button.getAttribute('aria-label') || '',
      title: button.title || ''
    }))
  }));
  const dismiss = dialog.locator(
    'button[aria-label*="close" i], button[aria-label*="dismiss" i], ' +
    'button[aria-label*="continue" i], button[data-dialog-close], button[data-close]'
  ).first();
  if (await dismiss.count()) {
    await dismiss.click();
  } else {
    const buttons = dialog.locator('button');
    if (!(await buttons.count())) throw new Error('Blocking first-visit dialog has no accessible close or continue control: ' + JSON.stringify(snapshot));
    await buttons.first().click();
  }
  await dialog.waitFor({ state: 'hidden', timeout: 5000 }).catch(async () => {
    throw new Error('The first-visit dialog did not close after its visible control was activated: ' + JSON.stringify(snapshot));
  });
}

async function openLegacyStudio(page, parentId, modeId) {
  const destination = base + 'original.html#curioid=' + encodeURIComponent(parentId);
  const target = new URL(destination);
  const current = new URL(page.url());
  const sameDocument = current.origin === target.origin &&
    current.pathname === target.pathname && current.search === target.search;
  if (sameDocument) {
    await page.evaluate(hash => {
      if (window.location.hash !== hash) window.location.hash = hash;
    }, target.hash);
  } else {
    const response = await page.goto(destination, { waitUntil: 'domcontentloaded' });
    assert.equal(response?.status(), 200, parentId + ' legacy route must return HTTP 200.');
  }
  await dismissFirstVisitDialog(page);
  const tab = page.locator('[data-workspace-mode="' + modeId + '"]');
  await tab.waitFor({ state: 'visible', timeout: 20000 });
  await dismissFirstVisitDialog(page);
  try {
    await tab.click({ timeout: 2000 });
  } catch (error) {
    const blocker = page.locator('dialog[open]').first();
    if (!(await blocker.count())) throw error;
    await dismissFirstVisitDialog(page);
    await tab.click({ timeout: 10000 });
  }
  await dismissFirstVisitDialog(page);
  return tab;
}
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 980 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  watch(page, 'desktop');

  await page.addInitScript(() => {
    const Probe = { created: 0, closed: 0 };
    Object.defineProperty(window, '__curioidAudioProbe', { value: Probe, configurable: false });
    const AudioCtor = window.AudioContext;
    if (!AudioCtor?.prototype) return;
    const createOscillator = AudioCtor.prototype.createOscillator;
    const close = AudioCtor.prototype.close;
    AudioCtor.prototype.createOscillator = function (...args) {
      Probe.created += 1;
      return createOscillator.apply(this, args);
    };
    AudioCtor.prototype.close = function (...args) {
      Probe.closed += 1;
      return close.apply(this, args);
    };
  });

  // Sound Garden and Listening Room.
  await openLegacyStudio(page, 'frequency-garden', 'listening-room');
  await page.waitForFunction(() => Boolean(document.querySelector('[data-listening-canvas]')));
  assert.equal(await page.locator('[data-listening-status]').isVisible(), true);
  assert.equal(await page.locator('[data-listening-signal]').textContent(), 'SIGNAL RESTING');
  assert.equal(await page.locator('[data-range="listening-pitch"]').inputValue(), '220');
  assert.equal(await page.locator('[data-select="listening-tone"]').inputValue(), 'sine');

  await page.locator('[data-range="listening-volume"]').evaluate(element => {
    element.value = '12';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('[data-range="listening-pitch"]').evaluate(element => {
    element.value = '440';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('[data-select="listening-tone"]').selectOption('triangle');
  assert.match((await page.locator('[data-listening-readout]').textContent()) || '', /440 Hz · TRIANGLE/);

  await page.locator('[data-action="listening-start"]').click();
  await page.waitForFunction(() => {
    const label = document.querySelector('[data-listening-signal]')?.textContent?.trim();
    return label === 'SYNTHETIC AUDIO ACTIVE' || label === 'VISUAL SIGNAL ACTIVE';
  }, null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => window.__curioidAudioProbe.created), 1,
    'Start must create one local oscillator when Web Audio is available.');
  assert.match((await page.locator('[data-listening-readout]').textContent()) || '', /440 Hz · TRIANGLE · SIGNAL ACTIVE/);

  const oldTone = await page.locator('[data-select="listening-tone"]').inputValue();
  await page.locator('[data-action="listening-demo"]').click();
  assert.notEqual(await page.locator('[data-select="listening-tone"]').inputValue(), oldTone,
    'New signal must change the oscillator waveform.');
  await page.waitForFunction(() => window.__curioidAudioProbe.created >= 2, null, { timeout: 5000 });
  await page.locator('[data-action="listening-stop"]').click();
  assert.match((await page.locator('[data-listening-status]').textContent()) || '', /^Signal stopped/);
  assert.equal(await page.locator('[data-listening-signal]').textContent(), 'SIGNAL RESTING');

  await page.locator('[data-workspace-mode="frequency-garden"]').click();
  await page.waitForFunction(() => !document.querySelector('[data-listening-canvas]'));
  await page.waitForFunction(() => window.__curioidAudioProbe.closed >= 1, null, { timeout: 5000 });
  assert.equal(await page.locator('[data-workspace-mode="frequency-garden"]').getAttribute('aria-selected'), 'true',
    'Switching modes must return cleanly to Frequency Garden and close Listening Room audio resources.');

  // Weather Studio and Pixel Weather.
  await openLegacyStudio(page, 'velvet-weather', 'pixel-weather');
  await page.waitForFunction(() => Boolean(document.querySelector('canvas.weather-canvas'))
    && Boolean(document.querySelector('[data-weather-brief]')?.textContent?.trim()));
  assert.match((await page.locator('[data-weather-brief]').textContent()) || '', /°C/);
  const firstCode = await page.locator('[data-weather-code]').textContent();
  assert.match(firstCode || '', /WX-\d{6,10}/);
  await page.locator('[data-action="weather-new"]').click();
  await page.waitForFunction(previous => document.querySelector('[data-weather-code]')?.textContent !== previous, firstCode);

  await page.locator('[data-select="climate"]').selectOption('ember');
  await page.waitForFunction(() => /EMBERFALL/.test(document.querySelector('[data-weather-state]')?.textContent || ''));
  await page.locator('[data-range="wind"]').evaluate(element => {
    element.value = '82';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('[data-range="cloud"]').evaluate(element => {
    element.value = '18';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('[data-range="weather-odd"]').evaluate(element => {
    element.value = '76';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const brief = (await page.locator('[data-weather-brief]').textContent()) || '';
  assert.match(brief, /strong gusts/);
  assert.match(brief, /clear sky/);
  assert.match(brief, /anomalous pattern/);

  const pauseButton = page.locator('[data-action="weather-pause"]');
  await pauseButton.click();
  assert.equal(await pauseButton.textContent(), '▶ Resume sky');
  await pauseButton.click();
  assert.equal(await pauseButton.textContent(), 'Ⅱ Pause sky');

  const expectedFilename = await page.locator('[data-weather-code]').textContent().then(value =>
    'curioid-pixel-weather-wx-' + String(value || '').match(/WX-(\d{6,10})/)?.[1] + '.png'
  );
  const vaultSaved = page.evaluate(expected => new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      window.removeEventListener('curioid:vault-saved', onSaved);
      reject(new Error('Pixel Weather PNG was not committed to Browser Vault within 10 seconds.'));
    }, 10000);
    function onSaved(event) {
      if (event.detail?.name !== expected) return;
      clearTimeout(timer);
      window.removeEventListener('curioid:vault-saved', onSaved);
      resolve({ id: event.detail.id, name: event.detail.name, size: event.detail.size });
    }
    window.addEventListener('curioid:vault-saved', onSaved);
  }), expectedFilename);
  await page.locator('[data-action="weather-export"]').click();
  const savedArtifact = await vaultSaved;
  assert.equal(savedArtifact.name, expectedFilename, 'Pixel Weather export must retain its forecast-specific filename.');
  assert.ok(savedArtifact.size > 500, 'Pixel Weather export must save a non-empty image in Browser Vault.');
  const vaultPng = await page.evaluate(async id => {
    const record = await window.curioidVault.get(id);
    if (!record?.blob || typeof record.blob.arrayBuffer !== 'function') throw new Error('Saved Browser Vault PNG record is missing its image bytes.');
    return {
      name: record.name,
      type: record.type,
      bytes: Array.from(new Uint8Array(await record.blob.arrayBuffer()).subarray(0, 8)),
      size: record.size
    };
  }, savedArtifact.id);
  assert.equal(vaultPng.name, expectedFilename);
  assert.match(vaultPng.type, /^image\/png(?:;|$)/i);
  assert.deepEqual(vaultPng.bytes, [137, 80, 78, 71, 13, 10, 26, 10],
    'Pixel Weather Browser Vault export must contain a valid PNG signature.');
  assert.ok(vaultPng.size > 500, 'Pixel Weather Browser Vault record must contain image data.');

  await page.locator('[data-workspace-mode="velvet-weather"]').click();
  await page.waitForFunction(() => !document.querySelector('canvas.weather-canvas'));
  await context.close();

  // Pixel Weather must remain usable in a narrow touch viewport.
  const phoneContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  const phone = await phoneContext.newPage();
  watch(phone, 'phone');
  await openLegacyStudio(phone, 'velvet-weather', 'pixel-weather');
  await phone.waitForFunction(() => Boolean(document.querySelector('canvas.weather-canvas')));
  const phoneLayout = await phone.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    canvas: Math.round(document.querySelector('canvas.weather-canvas')?.getBoundingClientRect().width || 0),
    canvasHeight: Math.round(document.querySelector('canvas.weather-canvas')?.getBoundingClientRect().height || 0),
    button: document.querySelector('[data-action="weather-new"]')?.getBoundingClientRect().width || 0,
  }));
  assert.ok(phoneLayout.canvas > 0 && phoneLayout.canvas <= phoneLayout.viewport,
    'Pixel Weather canvas must fit inside the phone viewport: ' + JSON.stringify(phoneLayout));
  assert.ok(phoneLayout.canvasHeight > 100 && phoneLayout.button > 0,
    'Pixel Weather controls and visual should remain usable on phone.');
  assert.equal(await phone.locator('[data-select="climate"]').isVisible(), true);
  await phone.locator('[data-action="weather-pause"]').tap();
  assert.equal(await phone.locator('[data-action="weather-pause"]').textContent(), '▶ Resume sky');
  await phoneContext.close();

  assert.deepEqual(errors, [], 'Nested studio browser checks must have no JavaScript or console errors: ' + errors.join('; '));
  console.log('Listening Room and Pixel Weather browser acceptance passed: parent studio launches, audio start/stop and oscillator cleanup, waveform/pitch controls, seeded forecast updates, five weather climates, condition readouts, pause/resume, verified Browser Vault PNG export, phone layout and zero browser errors.');
} finally {
  await browser.close();
}
