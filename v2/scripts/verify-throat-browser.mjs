import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const repoRoot = path.resolve('..');
const scope = '/curioid/';
const mime = {
  '.html':'text/html; charset=utf-8',
  '.js':'text/javascript; charset=utf-8',
  '.json':'application/json; charset=utf-8',
  '.svg':'image/svg+xml',
  '.css':'text/css; charset=utf-8',
  '.txt':'text/plain; charset=utf-8'
};
const server = createServer(async (request, response) => {
  try {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow:'GET, HEAD' }); response.end(); return;
    }
    const url = new URL(request.url || '/', 'http://127.0.0.1');
    if (!url.pathname.startsWith(scope)) { response.writeHead(404); response.end(); return; }
    let relative = decodeURIComponent(url.pathname.slice(scope.length));
    if (!relative || relative.endsWith('/')) relative = path.join(relative, 'index.html');
    const builtRoute = relative.startsWith('apps/throat-lab/') ||
       relative.startsWith('_astro/') ||
       ['homepage.js','service-worker-current.js','favicon.svg','manifest.webmanifest'].includes(relative);
     const filePath = path.resolve(repoRoot, builtRoute ? path.join('v2/dist', relative) : relative);
    if (filePath !== repoRoot && !filePath.startsWith(repoRoot + path.sep)) {
      response.writeHead(403); response.end(); return;
    }
    const bytes = await readFile(filePath).catch(() => null);
    if (!bytes) { response.writeHead(404); response.end('Not found'); return; }
    response.writeHead(200, {
      'Content-Type':mime[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Content-Length':String(bytes.length),
      'Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff'
    });
    response.end(request.method === 'HEAD' ? undefined : bytes);
  } catch (error) {
    response.writeHead(500); response.end(String(error?.message || error));
  }
});

let browser;
let context;
const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'curioid-throat-'));
const responseLog = [];
const failedRequests = [];
const pageErrors = [];

try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const serverAddress = server.address();
  browser = await chromium.launch({ headless:true, args:['--autoplay-policy=no-user-gesture-required'] });
  context = await browser.newContext({ acceptDownloads:true, serviceWorkers:'block' });
  await context.addInitScript(() => {
    localStorage.setItem('curioid-echonoise-state-v1', JSON.stringify({
      vocalPronunciationOverrides:'neon = N IY1 AO0 N'
    }));
    window.__throatAudioContexts = [];
    window.__throatWorkletCalls = 0;
    window.__throatFailNextWorklet = true;
    const NativeAudioContext = window.AudioContext;
    if (NativeAudioContext) {
      window.AudioContext = class extends NativeAudioContext {
        constructor(...args) {
          super(...args);
          window.__throatAudioContexts.push(this);
          const worklet = this.audioWorklet;
          if (worklet) {
            const nativeAddModule = worklet.addModule.bind(worklet);
            Object.defineProperty(worklet, 'addModule', {
              configurable:true,
              writable:true,
              value:(...moduleArgs) => {
                window.__throatWorkletCalls++;
                if (window.__throatFailNextWorklet) {
                  window.__throatFailNextWorklet = false;
                  return Promise.reject(new Error('Test-injected AudioWorklet module failure.'));
                }
                return nativeAddModule(...moduleArgs);
              }
            });
          }
        }
      };
    }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('requestfailed', request => failedRequests.push(request.url() + ' :: ' + (request.failure()?.errorText || 'failed')));
  page.on('response', response => {
    const url = response.url();
    if (url.includes('/throat-lab.html') || url.includes('/apps/throat-lab/') || url.includes('/apps/audio/') || url.includes('/data/audio/')) {
      responseLog.push({ url, status:response.status() });
    }
  });

  const baseUrl = 'http://127.0.0.1:' + serverAddress.port + scope;
  const phrase = 'the neon river carries us home';
  const navigation = await page.goto(baseUrl + 'throat-lab.html?phrase=' + encodeURIComponent(phrase), { waitUntil:'domcontentloaded' });
  assert.equal(navigation?.status(), 200, 'The THROAT route did not return HTTP 200.');
  assert.equal(await page.locator('#word-input').inputValue(), phrase, 'Echonoise phrase deep-link was not loaded.');

  await page.locator('#start-voice').click();
  await page.waitForFunction(() => document.querySelector('#audio-status')?.textContent === 'AUDIO UNAVAILABLE');
  const firstWorkletCalls = await page.evaluate(() => window.__throatWorkletCalls);
  assert.equal(firstWorkletCalls, 1, 'The controlled AudioWorklet failure was not injected exactly once.');
  const failedSetup = await page.evaluate(() => ({
    count:window.__throatAudioContexts.length,
    states:window.__throatAudioContexts.map(audio => audio.state)
  }));
  assert.equal(failedSetup.count, 1, 'Expected one AudioContext during the deliberate worklet failure.');
  assert.deepEqual(failedSetup.states, ['closed'], 'Failed AudioWorklet initialization leaked an open AudioContext.');

  await page.locator('#start-voice').click();
  await page.waitForFunction(() => document.querySelector('#audio-status')?.textContent === 'VOICE ACTIVE');
  const activeSetup = await page.evaluate(() => ({
    count:window.__throatAudioContexts.length,
    states:window.__throatAudioContexts.map(audio => audio.state)
  }));
  assert.equal(activeSetup.count, 2, 'A retry should create one fresh AudioContext after cleanup.');
  assert.equal(activeSetup.states[0], 'closed', 'The failed AudioContext must stay closed after retry.');
  assert.notEqual(activeSetup.states[1], 'closed', 'The successful AudioContext must remain active.');
  assert.equal(await page.evaluate(() => window.__throatWorkletCalls), 2,
    'The second attempt must call the real AudioWorklet loader after the injected failure.');

  await page.locator('#word-input').fill(phrase);
  await page.locator('#build-phrase').click();
  await page.waitForFunction(() => document.querySelector('#word-status')?.textContent === 'READY TO PERFORM', null, { timeout:30000 });
  const phraseResult = await page.evaluate(() => {
    const chips = Array.from(document.querySelectorAll('.phoneme-chip'));
    const neon = chips.find(chip => chip.dataset.word === 'neon');
    return {
      chips:chips.length,
      neonPhones:neon?.querySelector('small')?.textContent || '',
      savedOverride:localStorage.getItem('curioid-echonoise-state-v1')
    };
  });
  assert.ok(phraseResult.chips >= 5, 'The shared dictionary did not map the phrase into word chips.');
  assert.match(phraseResult.neonPhones, /N IY1 AO0 N/, 'THROAT did not apply Echonoise saved pronunciation overrides.');
  assert.equal(phraseResult.savedOverride, JSON.stringify({
    vocalPronunciationOverrides:'neon = N IY1 AO0 N'
  }), 'THROAT changed the Echonoise-owned pronunciation settings.');

  const dataResponse = responseLog.find(item => item.url.includes('/data/audio/vocal-lexicon-data.json'));
  assert.ok(dataResponse, 'THROAT did not request the shared pronunciation dataset.');
  assert.equal(dataResponse.status, 200, 'Shared pronunciation data did not load successfully.');

  await page.locator('#play-words').click();
  await page.waitForFunction(() => (document.querySelector('#status')?.textContent || '').startsWith('Performing '));
  await page.locator('#stop-words').click();
  await page.locator('#start-voice').click();
  await page.waitForFunction(() => document.querySelector('#audio-status')?.textContent === 'VOICE ACTIVE');

  await page.locator('#record-start').click();
  await page.waitForFunction(() => document.querySelector('#record-indicator')?.textContent === 'RECORDING');
  await page.waitForTimeout(1200);
  await page.locator('#record-stop').click();
  await page.waitForFunction(() => !document.querySelector('#take-ready')?.hidden && document.querySelector('#export-wav')?.disabled === false, null, { timeout:20000 });

  const downloadWait = page.waitForEvent('download');
  await page.locator('#export-wav').click();
  const download = await downloadWait;
  assert.equal(download.suggestedFilename(), 'throat-lab-take.wav', 'WAV export filename changed.');
  const downloadedFile = path.join(temporaryDirectory, download.suggestedFilename());
  await download.saveAs(downloadedFile);
  const wav = await readFile(downloadedFile);
  assert.ok(wav.length > 44, 'WAV export is empty.');
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF', 'WAV export is missing its RIFF header.');
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE', 'WAV export is missing its WAVE header.');
  assert.equal(wav.toString('ascii', 36, 40), 'data', 'WAV export is missing its data chunk.');

  // AudioWorklet.addModule() is fetched from the audio execution context and
  // is not consistently surfaced through Playwright's page response event.
  // Its successful second invocation and VOICE ACTIVE state above verify the
  // real module load without relying on an unavailable page-level network log.
  for (const asset of [
    '/apps/audio/vocal-tract-app.js',
    '/apps/audio/vocal-lexicon.js',
    '/data/audio/vocal-lexicon-data.json'
  ]) {
    const response = responseLog.find(item => item.url.includes(asset));
    assert.ok(response, 'Browser did not request ' + asset);
    assert.equal(response.status, 200, 'Browser asset failed: ' + asset);
  }
  assert.equal(await page.locator('#export-mp3').isEnabled(), true, 'Optional MP3 export should remain available after a take.');
  assert.equal(responseLog.some(item => item.url.includes('vocal-tract-mp3-worker.js')), false,
    'Optional MP3 worker must not load before the visitor selects MP3 export.');
  responseLog.length = 0;
  const standaloneNavigation = await page.goto(baseUrl + 'apps/throat-lab/?phrase=' + encodeURIComponent(phrase), { waitUntil:'domcontentloaded' });
  assert.equal(standaloneNavigation?.status(), 200, 'The standalone THROAT 2.1 route did not return HTTP 200.');
  assert.equal(await page.title(), 'THROAT by Goaty | CURIOID', 'Standalone THROAT document title changed.');
  assert.equal(await page.locator('.brand').getAttribute('href'), '/curioid/', 'Standalone THROAT brand must return to CURIOID.');
  await page.waitForFunction(expected => document.querySelector('#word-input')?.value === expected, phrase);
  assert.equal(await page.locator('#word-input').inputValue(), phrase, 'Echonoise phrase deep-link was not loaded.');
  assert.equal(await page.locator('base').getAttribute('href'), '/curioid/', 'THROAT asset base must point at the canonical site root.');
  await page.locator('#build-phrase').click();
  await page.waitForFunction(() => document.querySelector('#word-status')?.textContent === 'READY TO PERFORM', null, { timeout:30000 });
  const standaloneOverrides = await page.evaluate(() => localStorage.getItem('curioid-echonoise-state-v1'));
  assert.equal(standaloneOverrides, JSON.stringify({ vocalPronunciationOverrides:'neon = N IY1 AO0 N' }), 'THROAT must keep Echonoise-owned pronunciation settings read-only.');
  for (const asset of ['/apps/audio/vocal-tract-app.js','/apps/audio/vocal-lexicon.js','/data/audio/vocal-lexicon-data.json']) {
    const assetResponse = responseLog.find(item => item.url.includes(asset));
    assert.ok(assetResponse, 'Standalone THROAT did not request ' + asset);
    assert.equal(assetResponse.status, 200, 'Standalone THROAT asset failed: ' + asset);
  }
  await page.setViewportSize({ width:390, height:844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Standalone THROAT must not overflow horizontally on a phone.');

  assert.deepEqual(pageErrors, [], 'THROAT raised uncaught browser errors.');
  assert.deepEqual(failedRequests.filter(item => !item.includes('vocal-tract-worklet.js')), [],
    'THROAT had unexpected failed browser requests.');

  console.log('THROAT Chromium integration passed: ' + JSON.stringify({
    route:'HTTP 200',
    audioWorkletFailureCleanup:'passed',
    audioWorkletRetry:'passed',
    sharedPronunciationAndOverride:'passed',
    echonoiseStorageReadOnly:'passed',
    syntheticPhrasePerformance:'passed',
    localRecording:'passed',
    wavExport:'valid RIFF/WAVE',
    optionalMp3:'lazy, not fetched before user selection',
    browserErrors:pageErrors.length
  }));
} finally {
  await context?.close();
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  await rm(temporaryDirectory, { recursive:true, force:true });
}
