import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4342;
const base = 'http://127.0.0.1:' + port + '/curioid/';
const astroBin = process.platform === 'win32' ? 'node_modules/.bin/astro.cmd' : 'node_modules/.bin/astro';
const server = spawn(astroBin, ['dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', shell: process.platform === 'win32',
});
let output = '';
server.stdout.on('data', chunk => { output += chunk.toString(); });
server.stderr.on('data', chunk => { output += chunk.toString(); });
let browser;

async function waitForRoute(url) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error('Astro dev server exited early.\n' + output);
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch { /* Wait for the dev server. */ }
    await delay(500);
  }
  throw new Error('Astro dev server did not become ready.\n' + output);
}

async function stored(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('records')) { db.close(); resolve([]); return; }
      const transaction = db.transaction('records', 'readonly');
      const get = transaction.objectStore('records').getAll();
      get.onsuccess = () => { const rows = get.result; db.close(); resolve(rows); };
      get.onerror = () => { db.close(); reject(db.error); };
    };
  }));
}

async function openArchive(context, item) {
  const page = await context.newPage();
  const response = await page.goto(base + 'apps/' + item.id + '/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, item.id + ' must return HTTP 200.');
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true');
  return page;
}

const items = [
  { kind:'atlas', id:'atlas-unclaimed', count:32, key:'curioid-atlas-claims-v1', seed:'[1,4]', changed:'[2,5]', needle:'Avenfall', owner:'atlas-unclaimed', namespace:'atlas-unclaimed/claims', expected:['atlas-place-002','atlas-place-005'] },
  { kind:'minutes', id:'missing-minutes', count:24, key:'curioid-missing-minutes', seed:'[1,5]', changed:'[2,6]', needle:'07:12', owner:'missing-minutes', namespace:'missing-minutes/cabinet', expected:['missing-minute-001','missing-minute-005'] },
  { kind:'doors', id:'unreturned-doors', count:18, key:'curioid-unreturned-doors', seed:'[0,3]', changed:'[1,4]', needle:'The Room With the Unused Light', owner:'unreturned-doors', namespace:'unreturned-doors/visits', expected:['unreturned-door-001','unreturned-door-004'] },
];

try {
  await waitForRoute(base + 'apps/atlas-unclaimed/');
  browser = await chromium.launch({ headless:true });

  // Import path for each archive owner: no destination write before explicit approval.
  for (const item of items) {
    const context = await browser.newContext({ viewport:{ width:1365, height:900 }, serviceWorkers:'block' });
    await context.addInitScript(({key,value}) => localStorage.setItem(key,value), {key:item.key,value:item.seed});
    const page = await openArchive(context,item);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.waitForFunction(() => document.querySelector('[data-archive-migration]')?.hidden === false);
    assert.equal(await page.locator('[data-archive-kind]').getAttribute('data-archive-kind'),item.kind);
    assert.ok((await page.locator('[data-archive-count]').textContent())?.includes(String(item.count)));
    assert.equal(await page.locator('[data-archive-saved]').textContent(), item.kind==='atlas'?'0 CLAIMED':item.kind==='minutes'?'0 IN YOUR CABINET':'0 VISITED');
    assert.equal(await page.locator('[data-archive-claim], [data-archive-open]').first().isDisabled(),true,
      item.id + ' must disable record changes while the migration decision is pending.');
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),item.key),item.seed,
      item.id + ' must preserve its exact legacy source before approval.');
    let ownerRows = (await stored(page)).filter(row=>row.ownerAppId===item.owner);
    assert.equal(ownerRows.length,0,item.id + ' must not create data before import approval.');

    await page.locator('[data-archive-migration-import]').click();
    await page.waitForFunction(() =>
      document.querySelector('[data-archive-migration]')?.hidden === true &&
      (document.querySelector('[data-archive-status]')?.textContent || '').includes('imported and verified'),
    null,{timeout:15000});
    ownerRows = (await stored(page)).filter(row=>row.ownerAppId===item.owner);
    assert.equal(ownerRows.length,2,'Import must create exactly one profile and one owner-scoped safety record.');
    const profile = ownerRows.find(row=>row.id==='records');
    const safety = ownerRows.find(row=>row.id.startsWith('migration-safety-'));
    assert.equal(profile?.namespace,item.namespace);
    assert.deepEqual(profile?.payload?.recordIds,item.expected);
    assert.equal(profile?.payload?.source,item.key);
    assert.ok(safety,'The import must create a durable same-owner rollback record.');
    assert.equal(safety.payload.format,'curioid-owner-migration-safety');
    assert.equal(safety.payload.ownerAppId,item.owner);
    assert.equal(safety.payload.destinationNamespace,item.namespace);
    assert.equal(safety.payload.destinationRecordId,'records');
    assert.equal(safety.payload.sourceSnapshot?.key,item.key);
    assert.equal(safety.payload.sourceSnapshot?.rawValue,item.seed);
    assert.equal(safety.payload.previousDestinationRecord,null);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),item.key),item.seed,
      'The original legacy key must remain byte-identical after import.');

    await page.locator('[data-archive-search]').fill(item.needle);
    assert.ok(await page.locator('[data-archive-index]').count()>=1);
    await page.locator('[data-archive-search]').fill('');
    if(item.kind==='minutes') await page.locator('[data-archive-index="1"]').click();
    if(item.kind==='doors') {
      const desktopColumns = await page.locator('[data-archive-list]').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
      assert.equal(desktopColumns,2,'The door register should use a two-column desktop grid.');
      await page.setViewportSize({width:390,height:844});
      const mobileColumns = await page.locator('[data-archive-list]').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
      assert.equal(mobileColumns,1,'The door register should collapse to one column on mobile.');
      await page.setViewportSize({width:1365,height:900});
      await page.locator('[data-archive-index]').filter({hasText:'UNOPENED'}).first().click();
      await page.locator('[data-archive-open]').click();
    } else {
      await page.locator('[data-archive-claim]').click();
    }
    await page.waitForFunction(()=>document.querySelector('[data-archive-saved]')?.textContent?.includes('3'));
    ownerRows = (await stored(page)).filter(row=>row.ownerAppId===item.owner);
    const updatedProfile = ownerRows.find(row=>row.id==='records');
    assert.equal(updatedProfile?.payload?.recordIds.length,3);
    assert.equal(updatedProfile?.payload?.source,item.key,'Normal saves must preserve migration provenance.');
    assert.equal(ownerRows.filter(row=>row.id.startsWith('migration-safety-')).length,1);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),item.key),item.seed);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
    await page.waitForFunction(()=>document.querySelector('[data-archive-status]')?.dataset.tone==='good');
    ownerRows = (await stored(page)).filter(row=>row.ownerAppId===item.owner);
    assert.equal(ownerRows.find(row=>row.id==='records')?.payload?.recordIds.length,3);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),item.key),item.seed);
    assert.deepEqual(errors,[]);
    await context.close();
  }

  // Fresh path for each owner: keep the previous save but create no import safety record.
  for (const item of items) {
    const context = await browser.newContext({ viewport:{ width:900, height:800 }, serviceWorkers:'block' });
    await context.addInitScript(({key,value})=>localStorage.setItem(key,value),{key:item.key,value:item.seed});
    const page = await openArchive(context,item);
    await page.waitForFunction(()=>document.querySelector('[data-archive-migration]')?.hidden===false);
    await page.locator('[data-archive-migration-fresh]').click();
    await page.waitForFunction(()=>document.querySelector('[data-archive-migration]')?.hidden===true);
    const rows = (await stored(page)).filter(row=>row.ownerAppId===item.owner);
    assert.equal(rows.length,1);
    assert.deepEqual(rows[0].payload.recordIds,[]);
    assert.equal(rows[0].payload.source,'2.1-fresh');
    assert.equal(rows[0].namespace,item.namespace);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),item.key),item.seed);
    await context.close();
  }

  // Stale source path for each owner: changes after preview must be rejected before writes.
  for (const item of items) {
    const context = await browser.newContext({ viewport:{ width:900, height:800 }, serviceWorkers:'block' });
    await context.addInitScript(({key,value})=>localStorage.setItem(key,value),{key:item.key,value:item.seed});
    const page = await openArchive(context,item);
    await page.waitForFunction(()=>document.querySelector('[data-archive-migration]')?.hidden===false);
    await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:item.key,value:item.changed});
    await page.locator('[data-archive-migration-import]').click();
    await page.waitForFunction(()=>
      (document.querySelector('[data-archive-status]')?.textContent||'').includes('changed after review'),
    null,{timeout:10000});
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),item.key),item.changed);
    assert.equal((await stored(page)).filter(row=>row.ownerAppId===item.owner).length,0,
      'A stale ' + item.id + ' source must be rejected before profile or safety writes.');
    await page.locator('[data-archive-migration-fresh]').click();
    await page.waitForFunction(()=>document.querySelector('[data-archive-migration]')?.hidden===true);
    assert.equal((await stored(page)).filter(row=>row.ownerAppId===item.owner).length,1);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),item.key),item.changed);
    await context.close();
  }

  // Tomorrow has no saved state and is not included in legacy import prompts.
  const tomorrowContext = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  const tomorrow = await tomorrowContext.newPage();
  assert.equal((await tomorrow.goto(base+'apps/unbuilt-tomorrow/',{waitUntil:'domcontentloaded'}))?.status(),200);
  await tomorrow.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
  assert.equal(await tomorrow.locator('[data-tomorrow-index]').textContent(),'01 / 54');
  assert.equal(await tomorrow.locator('[data-tomorrow-title]').textContent(),'The Quiet Tram');
  assert.equal(await tomorrow.locator('[data-archive-migration]').count(),0);
  await tomorrow.locator('[data-tomorrow-next]').click();
  assert.equal(await tomorrow.locator('[data-tomorrow-title]').textContent(),'Window Orchard');
  await tomorrow.locator('[data-tomorrow-filter]').selectOption({label:'Transit'});
  assert.equal(await tomorrow.locator('[data-tomorrow-title]').textContent(),'The Quiet Tram');
  await tomorrowContext.close();

  // Malformed data remains untouched and read-only; it is never converted into an empty profile.
  for (const item of items) {
    const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
    await context.addInitScript(({key})=>localStorage.setItem(key,'[999]'),{key:item.key});
    const page = await openArchive(context,item);
    await page.waitForFunction(()=>document.querySelector('[data-archive-status]')?.dataset.tone==='warning');
    assert.equal(await page.locator('[data-archive-migration]').isHidden(),true);
    assert.equal(await page.locator('[data-archive-claim], [data-archive-open]').first().isDisabled(),true);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),item.key),'[999]');
    assert.equal((await stored(page)).filter(row=>row.ownerAppId===item.owner).length,0);
    await context.close();
  }

  console.log('Story archive Chromium acceptance passed: three explicit owner migrations, same-owner rollback snapshots, original-source preservation, fresh profiles, stale-source rejection, malformed read-only recovery, persisted claims/visits, four-route catalogue and responsive UI.');
} catch (error) {
  console.error('Story archive browser verification failed.\n' + output);
  throw error;
} finally {
  await browser?.close();
  if(server.pid&&server.exitCode===null){
    try{if(process.platform!=='win32')process.kill(-server.pid,'SIGTERM');else server.kill('SIGTERM');}catch{/* best effort */}
    const exited=await Promise.race([
      new Promise(resolve=>server.once('exit',()=>resolve(true))),
      delay(5000).then(()=>false),
    ]);
    if(!exited&&server.exitCode===null){
      try{if(process.platform!=='win32')process.kill(-server.pid,'SIGKILL');else server.kill('SIGKILL');}catch{/* best effort */}
    }
  }
}
