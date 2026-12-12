import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4351;
const baseUrl = `http://127.0.0.1:${port}/curioid/`;
const astroBin = process.platform === 'win32'
  ? 'node_modules/.bin/astro.cmd'
  : 'node_modules/.bin/astro';
const server = spawn(astroBin, ['dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: process.cwd(),
  stdio: ['ignore', 'pipe', 'pipe'],
  detached: process.platform !== 'win32',
  shell: process.platform === 'win32',
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });
let browser;

function legacyProject(version) {
  return {
    app: 'Espen Pro',
    version,
    duration: 30,
    canvasSize: { width: 1280, height: 720 },
    frame: { bg: 'slate', pad: 28, rad: 14, zoom: 1.15, panX: -4, panY: 7, audioOffset: 0.2 },
    color: { lut: 'teal-cinema', exp: 104, con: 112, sat: 106 },
    audio: { gain: 92, fade: 0.8, voiceEq: true },
    clips: [
      {
        id: 'screen-main', track: 'media', kind: 'video', title: 'Screen capture',
        start: 0, end: 12, sourceStart: 1.5, volume: 95, behavior: 'kenBurns',
        mediaName: 'screen-capture.webm', mediaSourceId: 'screen-capture',
        requiresMediaRelink: false,
        keyframes: [
          { time: 6, x: 90, y: 40, scale: 1.4, rotation: 8, opacity: 85, easing: 'easeOut' },
          { time: 2, x: 0, y: 0, scale: 1, rotation: 0, opacity: 100, easing: 'linear' },
        ],
      },
      {
        id: 'voice-main', track: 'audio', kind: 'audio', title: 'Voiceover',
        start: 0, end: 18, mediaName: 'voice.wav', mediaSourceId: 'voice-source',
        requiresMediaRelink: true,
      },
      {
        id: 'still-main', track: 'media', kind: 'image', title: 'Story still',
        start: 3, end: 16, mediaName: 'still.png', mediaSourceId: 'still-source',
        requiresMediaRelink: false,
      },
      {
        id: 'headline', track: 'caption', kind: 'title', title: 'Opening title',
        text: 'A new story, told in motion.', start: 1, end: 5,
        behavior: 'wordCascade',
        keyframes: [
          { time: 0, x: 0, y: 0, scale: 1, rotation: 0, opacity: 0, easing: 'easeIn' },
          { time: 3, x: 80, y: -12, scale: 1.2, rotation: 0, opacity: 100, easing: 'easeInOut' },
        ],
      },
    ],
  };
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Astro dev server exited early.\n${serverOutput}`);
    try {
      const response = await fetch(baseUrl, { signal: AbortSignal.timeout(1000) });
      if (response.ok) { ready = true; break; }
    } catch { /* the server is still starting */ }
    await delay(500);
  }
  if (!ready) throw new Error(`Astro dev server did not become ready.\n${serverOutput}`);

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const response = await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'The Espen Pro browser fixture host did not load.');

  const firstPass = await page.evaluate(async (fixtures) => {
    const assert = (condition, message) => { if (!condition) throw new Error(message); };
    const [projectModule, driverModule, appModule, assetModule] = await Promise.all([
      import('/curioid/src/experiences/espen-pro-project.ts'),
      import('/curioid/src/lib/storage/driver.ts'),
      import('/curioid/src/lib/storage/app-storage.ts'),
      import('/curioid/src/lib/storage/opfs-assets.ts'),
    ]);
    const driver = new driverModule.IndexedDbRecordStorageDriver(indexedDB);
    const projectStorage = appModule.createAppStorage(projectModule.ESPEN_PRO_PROJECT_CONTRACT, driver);
    const assetStore = new assetModule.OpfsBinaryAssetStore();
    assert(assetStore.supported, 'Chromium did not expose Origin Private File System on localhost.');
    const service = projectModule.createEspenProProjectService(projectStorage, assetStore);

    const makeLegacy = version => ({
      app: 'Espen Pro',
      version,
      duration: 30,
      canvasSize: { width: 1280, height: 720 },
      frame: { bg: 'slate', pad: 28, rad: 14, zoom: 1.15, panX: -4, panY: 7, audioOffset: 0.2 },
      color: { lut: 'teal-cinema', exp: 104, con: 112, sat: 106 },
      audio: { gain: 92, fade: 0.8, voiceEq: true },
      clips: [
        {
          id: 'screen-main', track: 'media', kind: 'video', title: 'Screen capture',
          start: 0, end: 12, sourceStart: 1.5, volume: 95, behavior: 'kenBurns',
          mediaName: 'screen-capture.webm', mediaSourceId: 'screen-capture',
          keyframes: [
            { time: 6, x: 90, y: 40, scale: 1.4, rotation: 8, opacity: 85, easing: 'easeOut' },
            { time: 2, x: 0, y: 0, scale: 1, rotation: 0, opacity: 100, easing: 'linear' },
          ],
        },
        {
          id: 'voice-main', track: 'audio', kind: 'audio', title: 'Voiceover',
          start: 0, end: 18, mediaName: 'voice.wav', mediaSourceId: 'voice-source',
        },
        {
          id: 'still-main', track: 'media', kind: 'image', title: 'Story still',
          start: 3, end: 16, mediaName: 'still.png', mediaSourceId: 'still-source',
        },
        {
          id: 'headline', track: 'caption', kind: 'title', title: 'Opening title',
          text: 'A new story, told in motion.', start: 1, end: 5, behavior: 'wordCascade',
          keyframes: [
            { time: 0, x: 0, y: 0, scale: 1, rotation: 0, opacity: 0, easing: 'easeIn' },
            { time: 3, x: 80, y: -12, scale: 1.2, rotation: 0, opacity: 100, easing: 'easeInOut' },
          ],
        },
      ],
    });
    const projectIds = ['browser-espen-v3', 'browser-espen-v4'];
    const recordV3 = await service.createFromLegacy(makeLegacy(3), { id: projectIds[0], title: 'Browser V3 Project' });
    const recordV4 = await service.createFromLegacy(makeLegacy(4), { id: projectIds[1], title: 'Browser V4 Project' });
    assert(recordV3.ownerAppId === 'espen-pro' && recordV3.namespace === 'espen-pro/projects', 'Legacy v3 project is not owned by Espen Pro.');
    assert(recordV4.ownerAppId === 'espen-pro' && recordV4.namespace === 'espen-pro/projects', 'Legacy v4 project is not owned by Espen Pro.');
    const before = await service.load(projectIds[1]);
    assert(before && before.project.sourceVersion === 4, 'Legacy v4 project did not reopen from IndexedDB.');
    assert(before.project.project.clips.filter(clip => ['media', 'audio'].includes(clip.track)).every(clip => clip.requiresMediaRelink),
      'Imported v3/v4 media must stay in explicit relink state until a local file is attached.');
    assert(before.project.project.clips.find(clip => clip.id === 'headline')?.text === 'A new story, told in motion.',
      'The imported title layer lost its editable text.');

    const assets = [
      { sourceId: 'screen-capture', name: 'screen-capture.webm', type: 'video/webm', content: fixtures.video },
      { sourceId: 'voice-source', name: 'voice.wav', type: 'audio/wav', content: fixtures.audio },
      { sourceId: 'still-source', name: 'still.png', type: 'image/png', content: fixtures.image },
    ];
    let currentRecord = before.record;
    for (const asset of assets) {
      const bytes = new TextEncoder().encode(asset.content);
      const blob = new Blob([bytes], { type: asset.type });
      const saved = await service.attachMedia(projectIds[1], asset.sourceId, asset.name, blob, currentRecord.updatedAt);
      assert(saved, 'A real OPFS media attachment did not persist for ' + asset.sourceId + '.');
      assert(saved.ownerAppId === 'espen-pro' && saved.namespace === 'espen-pro/projects',
        'An attached media project changed owner or namespace.');
      currentRecord = saved;
    }

    const loaded = await service.load(projectIds[1]);
    assert(loaded && loaded.project.mediaAssets.length === 3, 'Three local media references were not persisted in IndexedDB.');
    assert(loaded.project.mediaAssets.every(asset => asset.reference.storage === 'opfs' &&
      asset.reference.ownerAppId === 'espen-pro' && asset.reference.namespace === 'espen-pro/media'),
      'A media reference escaped the Espen Pro OPFS namespace.');
    assert(loaded.project.project.clips.filter(clip => ['media', 'audio'].includes(clip.track)).every(clip => !clip.requiresMediaRelink),
      'Attached video, audio and image clips were not cleared from relink state.');

    for (const asset of assets) {
      const restored = await service.readMedia(projectIds[1], asset.sourceId);
      assert(restored.type === asset.type, 'The original media type changed for ' + asset.sourceId + '.');
      assert(await restored.text() === asset.content, 'OPFS media read-back returned different bytes for ' + asset.sourceId + '.');
    }

    const oldRevision = loaded.record.updatedAt;
    const updatedProject = { ...loaded.project, title: 'Browser V4 Project Saved' };
    const savedProject = await service.save(updatedProject, oldRevision);
    assert(savedProject?.ownerAppId === 'espen-pro', 'The IndexedDB project revision save failed.');
    assert(await service.save(loaded.project, oldRevision) === null, 'A stale project save overwrote a newer IndexedDB revision.');

    const relinkExport = await service.exportLegacy(projectIds[1]);
    assert(relinkExport.version === 4, 'Legacy export did not use the v4 interchange schema.');
    assert(relinkExport.clips.filter(clip => ['media', 'audio'].includes(clip.track)).every(clip => clip.requiresMediaRelink),
      'Legacy JSON export must clearly mark external media as requiring relink.');
    assert(relinkExport.clips.find(clip => clip.id === 'headline')?.text === 'A new story, told in motion.',
      'Legacy export dropped the title layer text.');

    const foreignStorage = appModule.createAppStorage({
      appId: 'umbra-os', namespace: 'umbra-os/documents', schemaVersion: 1,
    }, driver);
    await foreignStorage.put(projectIds[1], { title: 'Separate owner, same project ID' });
    assert((await projectStorage.list()).length === 2, 'Espen Pro listed a record from another app owner.');
    assert((await foreignStorage.list()).length === 1, 'The second app owner could not read its own same-ID record.');
    assert((await driver.listAll()).length === 3, 'The raw IndexedDB record count does not match the two owners.');

    let noAssetRelinkBlocked = false;
    try {
      await service.readMedia(projectIds[0], 'screen-capture');
    } catch (error) {
      noAssetRelinkBlocked = String(error).includes('needs to be relinked');
    }
    assert(noAssetRelinkBlocked, 'The v3 project unexpectedly read media before explicit relinking.');

    return {
      projectVersions: 'legacy v3 and v4 imported into IndexedDB',
      ownerIsolation: 'passed with identical record IDs under separate owners',
      opfsMedia: 'video/webm, audio/wav and image/png attached and verified',
      relink: 'import flags, local attachment and legacy export relink flags passed',
      compareAndPut: 'fresh save accepted and stale revision rejected',
      savedRecordCount: 3,
    };
  }, {
    video: 'synthetic video bytes for Chromium OPFS',
    audio: 'synthetic audio bytes for Chromium OPFS',
    image: 'synthetic image bytes for Chromium OPFS',
  });
  assert.deepEqual(pageErrors, [], 'The Espen Pro browser page raised runtime errors.');

  await page.reload({ waitUntil: 'domcontentloaded' });
  const recovery = await page.evaluate(async () => {
    const [projectModule, driverModule, appModule, assetModule] = await Promise.all([
      import('/curioid/src/experiences/espen-pro-project.ts'),
      import('/curioid/src/lib/storage/driver.ts'),
      import('/curioid/src/lib/storage/app-storage.ts'),
      import('/curioid/src/lib/storage/opfs-assets.ts'),
    ]);
    const driver = new driverModule.IndexedDbRecordStorageDriver(indexedDB);
    const storage = appModule.createAppStorage(projectModule.ESPEN_PRO_PROJECT_CONTRACT, driver);
    const assets = new assetModule.OpfsBinaryAssetStore();
    const service = projectModule.createEspenProProjectService(storage, assets);
    const v3 = await service.load('browser-espen-v3');
    const v4 = await service.load('browser-espen-v4');
    if (!v3 || v3.project.sourceVersion !== 3) throw new Error('Legacy v3 project did not survive a browser reload.');
    if (!v4 || v4.project.sourceVersion !== 4 || v4.project.title !== 'Browser V4 Project Saved') {
      throw new Error('The saved v4 project did not survive a browser reload.');
    }
    const checks = [];
    for (const [sourceId, expected, mimeType] of [
      ['screen-capture', 'synthetic video bytes for Chromium OPFS', 'video/webm'],
      ['voice-source', 'synthetic audio bytes for Chromium OPFS', 'audio/wav'],
      ['still-source', 'synthetic image bytes for Chromium OPFS', 'image/png'],
    ]) {
      const media = await service.readMedia('browser-espen-v4', sourceId);
      if (media.type !== mimeType || await media.text() !== expected) {
        throw new Error('The OPFS media asset did not recover after reload: ' + sourceId);
      }
      checks.push(sourceId + ': passed');
    }
    if ((await storage.list()).length !== 2) throw new Error('Espen Pro project ownership changed after reload.');
    return { indexedDbProjects: '2 recovered', opfsAssets: checks, browserRestart: 'passed' };
  });
  assert.deepEqual(pageErrors, [], 'The Espen Pro browser reload raised runtime errors.');
  console.log('Espen Pro real-browser storage acceptance passed:', JSON.stringify({ ...firstPass, ...recovery }));
  await context.close();
} catch (error) {
  console.error(`Espen Pro browser verification failed.\n${serverOutput}`);
  throw error;
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    try {
      if (process.platform !== 'win32' && server.pid) process.kill(-server.pid, 'SIGTERM');
      else server.kill('SIGTERM');
    } catch { /* the process group may already have exited */ }
    const exited = await Promise.race([
      new Promise(resolve => server.once('exit', () => resolve(true))),
      delay(5000).then(() => false),
    ]);
    if (!exited && server.exitCode === null) {
      try {
        if (process.platform !== 'win32' && server.pid) process.kill(-server.pid, 'SIGKILL');
        else server.kill('SIGKILL');
      } catch { /* best-effort final cleanup */ }
    }
  }
}
