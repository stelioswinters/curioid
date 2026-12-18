import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
let context;
try {
  context = await browser.newContext({
    viewport: { width: 1365, height: 900 },
    serviceWorkers: 'block',
    acceptDownloads: true,
  });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });

  const response = await page.goto('http://127.0.0.1:4321/curioid/apps/sprite-sheet-studio/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200);
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-experience-root]')?.dataset.spriteReady === 'true');
  assert.equal(await page.title(), 'Sprite Sheet Studio | CURIOID');
  assert.equal((await page.getByRole('heading', { level: 1, name: 'Sprite Sheet Studio' }).textContent())?.trim(), 'Sprite Sheet Studio');

  const canvas = page.locator('[data-sprite-preview]');
  assert.equal(await canvas.getAttribute('data-frame-count'), '8');
  assert.equal(await page.locator('[data-sprite-frames-value]').textContent(), '8');
  assert.equal(await page.locator('[data-sprite-speed-value]').textContent(), '8 FPS');
  assert.equal(await page.locator('[data-sprite-detail-value]').textContent(), '65%');
  assert.match((await page.locator('[data-sprite-css]').inputValue()), /background-size: 800% 100%/);

  await page.locator('[data-sprite-play]').click();
  assert.equal(await page.locator('[data-sprite-play]').getAttribute('aria-pressed'), 'false');
  await page.locator('[data-sprite-body]').selectOption('moth');
  await page.locator('[data-sprite-motion]').selectOption('hover');
  await page.locator('[data-sprite-palette]').selectOption('ultraviolet');
  await page.locator('[data-sprite-frames]').evaluate(input => { input.value = '12'; input.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.locator('[data-sprite-speed]').evaluate(input => { input.value = '6'; input.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.locator('[data-sprite-detail]').evaluate(input => { input.value = '42'; input.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await canvas.getAttribute('data-frame-count'), '12');
  assert.equal(await page.locator('[data-sprite-frames-value]').textContent(), '12');
  assert.equal(await page.locator('[data-sprite-speed-value]').textContent(), '6 FPS');
  assert.equal(await page.locator('[data-sprite-detail-value]').textContent(), '42%');
  const css = await page.locator('[data-sprite-css]').inputValue();
  assert.match(css, /background-size: 1200% 100%/);
  assert.match(css, /animation: sprite-loop 2\.00s steps\(12\) infinite/);

  const before = Number(await canvas.getAttribute('data-frame'));
  const step = page.locator('[data-sprite-next]');
  if (await step.isDisabled()) await page.locator('[data-sprite-previous]').click();
  else await step.click();
  const after = Number(await canvas.getAttribute('data-frame'));
  assert.notEqual(after, before, 'Manual frame navigation must change the preview.');
  assert.match((await page.locator('[data-sprite-frame]').textContent()) || '', /^FRAME \d{2} \/ 12$/);

  await page.locator('[data-sprite-random]').click();
  assert.ok(['orb','bot','moth','blob','mask','bird'].includes(await page.locator('[data-sprite-body]').inputValue()));
  assert.ok(['walk','hover','bounce','glitch','blink'].includes(await page.locator('[data-sprite-motion]').inputValue()));
  assert.ok(Object.keys({mineral:1,signal:1,bruise:1,dusk:1,ultraviolet:1,toxic:1,infrared:1,archive:1,abyss:1,candy:1,oxidized:1,lunar:1,fever:1,sediment:1})
    .includes(await page.locator('[data-sprite-palette]').inputValue()));

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-sprite-export]').click(),
  ]);
  assert.equal(download.suggestedFilename(), 'sprite-sheet.png');
  const stream = await download.createReadStream(), chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const png = Buffer.concat(chunks);
  assert.ok(png.length > 1000, 'PNG export should contain the character frames.');
  assert.deepEqual([...png.subarray(0, 8)], [137,80,78,71,13,10,26,10]);
  assert.equal(png.readUInt32BE(16), 128 * 12);
  assert.equal(png.readUInt32BE(20), 128);

  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await canvas.isVisible());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Sprite Sheet Studio must not overflow on a phone.');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.spriteReady === 'true');
  assert.equal(await page.locator('[data-sprite-play]').getAttribute('aria-pressed'), 'false');
  await page.locator('[data-sprite-next]').click();
  assert.match((await page.locator('[data-sprite-status]').textContent()) || '', /Reduced motion is enabled|ready/i);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Reduced-motion phone layout must remain within the viewport.');
  assert.deepEqual(errors, [], 'Sprite Sheet Studio browser errors: ' + errors.join('\n'));
  console.log('Sprite Sheet Studio Chromium acceptance passed: mounting, six-shape controls, motion/palette settings, frame navigation, CSS generation, transparent PNG dimensions, phone layout and reduced-motion behavior.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await context?.close();
  await browser.close();
}
