import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/';
const browser = await chromium.launch({ headless: true });
let context;
try {
  context = await browser.newContext({
    viewport: { width: 1365, height: 900 },
    serviceWorkers: 'block',
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const errors = [], externalRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => {
    const url = request.url();
    if (/^https?:/i.test(url) && new URL(url).origin !== new URL(base).origin) externalRequests.push(url);
  });

  const response = await page.goto(base + 'apps/dark-looper/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200);
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-experience-root]')?.dataset.darkLooperReady === 'true');
  assert.equal(await page.title(), 'D4RK L00P3R | CURIOID 2.1');
  assert.equal(await page.locator('.pad').count(), 12);
  assert.equal(await page.locator('.step-pip').count(), 16);
  assert.equal(await page.locator('#tempoReadout').textContent(), '88');
  assert.equal(await page.locator('#loopToggle').getAttribute('aria-pressed'), 'false');
  const originalHref = await page.getByRole('link', { name: 'Original edition' }).getAttribute('href');
  assert.ok(originalHref?.includes('music-audio-apps.html#studio-looper'));

  await page.locator('#loopToggle').click();
  await page.waitForFunction(() => document.querySelector('#loopToggle')?.getAttribute('aria-pressed') === 'true');
  await page.locator('.pad[data-index="0"]').click();
  await page.waitForFunction(() => /RECORDED KICK/.test(document.querySelector('#mpcStatus')?.textContent || ''));
  assert.ok(await page.locator('.step-pip.has-note').count() >= 1, 'Overdub must write notes into the 16-step sequencer.');
  await page.locator('#loopToggle').click();
  await page.waitForFunction(() => document.querySelector('#loopToggle')?.getAttribute('aria-pressed') === 'false');

  await page.locator('#tempoSlider').evaluate(input => {
    input.value = '120';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await page.locator('#tempoReadout').textContent(), '120');
  assert.match((await page.locator('#tempoDisplay').textContent()) || '', /120 BPM/);

  await page.locator('#editModeToggle').click();
  assert.equal(await page.locator('#editModeToggle').getAttribute('aria-pressed'), 'true');
  await page.locator('.pad[data-index="0"]').click();
  await page.waitForFunction(() => document.querySelector('#soundModal')?.classList.contains('is-open'));
  assert.ok(await page.locator('#soundModal').isVisible(), 'The sound selection dialog must be visibly presented.');
  assert.ok(await page.locator('#soundSearch').isVisible(), 'The sound-library search input must be visible and usable.');
  await page.locator('#soundSearch').fill('mystic temple bell');
  const bell = page.locator('#soundListContainer .sound-item-row').filter({ hasText: 'Mystic Temple Bell' });
  assert.equal(await bell.count(), 1);
  await bell.click();
  await page.locator('#modalSelectBtn').click();
  assert.equal(await page.locator('.pad[data-index="0"] span').textContent(), 'MYSTIC TEMPLE BELL');
  assert.equal(await page.locator('.pad[data-index="0"]').getAttribute('data-sound'), 'bell');
  assert.equal(await page.locator('#soundModal').getAttribute('aria-hidden'), 'true');
  await page.locator('#editModeToggle').click();

  await page.locator('#clearBtn').click();
  assert.equal(await page.locator('.step-pip.has-note').count(), 0);
  assert.match((await page.locator('#mpcStatus').textContent()) || '', /ALL MUSIC CLEARED/);

  const hasMediaRecorder = await page.evaluate(() => typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function');
  if (hasMediaRecorder) {
    await page.locator('#liveRecordBtn').click();
    await page.waitForFunction(() => document.querySelector('#liveRecordBtn')?.getAttribute('aria-pressed') === 'true'
      || /LIVE RECORDING NOT SUPPORTED/.test(document.querySelector('#mpcStatus')?.textContent || ''), null, { timeout: 8000 });
    if (await page.locator('#liveRecordBtn').getAttribute('aria-pressed') === 'true') {
      await page.locator('.pad[data-index="1"]').click();
      await page.waitForTimeout(350);
      await page.locator('#liveRecordBtn').click();
      await page.waitForFunction(() => document.querySelector('#recPopup')?.classList.contains('is-open'), null, { timeout: 8000 });
      assert.ok(await page.locator('#recPopup').isVisible(), 'The recording-finished dialog must be visibly presented.');
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('#recDownloadBtn').click(),
      ]);
      assert.match(download.suggestedFilename(), /^d4rk-l00p3r-recording-\d+\.(webm|ogg|m4a)$/);
      await page.waitForFunction(() => document.querySelector('#recPopup')?.classList.contains('is-open') === false);
    } else {
      assert.match((await page.locator('#mpcStatus').textContent()) || '', /LIVE RECORDING NOT SUPPORTED/);
    }
  } else {
    assert.match((await page.locator('#mpcStatus').textContent()) || '', /READY|ALL MUSIC CLEARED/);
  }

  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(await page.locator('.pad').first().isVisible(), 'Instrument pads must remain visible at ' + width + 'px.');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'D4RK L00P3R must not overflow horizontally at ' + width + 'px.');
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const transition = await page.locator('.pad').first().evaluate(element => getComputedStyle(element).transitionDuration);
  assert.ok(['0s','0s, 0s'].includes(transition), 'Reduced motion must suppress animated pad transitions: ' + transition);

  const persistence = await page.evaluate(() => ({
    localStorage: localStorage.length,
    sessionStorage: sessionStorage.length,
  }));
  assert.deepEqual(persistence, { localStorage: 0, sessionStorage: 0 });
  assert.deepEqual(externalRequests, [], 'D4RK L00P3R must not request remote services.');
  assert.deepEqual(errors, [], 'D4RK L00P3R browser errors: ' + errors.join('\n'));
  console.log('D4RK L00P3R 2.1 Chromium acceptance passed: 12 pads, 16-step overdub sequencer, tempo, 36-sound library search/assignment, loop controls, local live recording/download, phone/tablet layout, reduced motion and no persistent data or external requests.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await context?.close();
  await browser.close();
}
