#!/usr/bin/env node
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { attachCurioidOriginRateLimitBreaker, createCurioidAuditUserAgent } from './curioid-audit-user-agent.mjs';
import { createRequire } from 'node:module';

const require = createRequire(process.env.PLAYWRIGHT_PACKAGE_JSON || path.join(process.cwd(), 'package.json'));
const { chromium } = require('playwright');
const baseUrl = new URL((process.argv[2] || 'https://curioid.pages.dev/').replace(/\/?$/, '/'));
const isCanonicalProduction = baseUrl.protocol === 'https:' &&
  baseUrl.origin === 'https://curioid.pages.dev' && baseUrl.pathname === '/';
const isIsolatedLocalPreview = baseUrl.protocol === 'http:' &&
  ['127.0.0.1', 'localhost'].includes(baseUrl.hostname) &&
  baseUrl.port === '4321' && baseUrl.pathname === '/';
if (!isCanonicalProduction && !isIsolatedLocalPreview) {
  throw new Error('Multi-tier audit permits only the canonical Pages root or isolated local preview at 127.0.0.1:4321.');
}
const reportDir = path.resolve(process.env.CURIOID_MULTI_TIER_REPORT_DIR || 'production-multi-tier-report');
await fs.mkdir(reportDir, { recursive: true });

const focusRoutes = [
  { id: 'glitchyard', route: 'apps/glitchyard/' },
  { id: 'food-foundry', route: 'apps/food-foundry/' },
  { id: 'curioid-exchange', route: 'apps/curioid-exchange/' },
  { id: 'idea-tumbler', route: 'apps/idea-tumbler/' },
  { id: 'aether', route: 'apps/aether/' },
  { id: 'sandbox-os', route: 'apps/doors98/?workspace=sandbox-os' },
  { id: 'echonoise', route: 'apps/echonoise/' },
  { id: 'dark-looper', route: 'apps/dark-looper/' },
  { id: 'kineta-hyperion', route: 'apps/kineta-hyperion/' },
  { id: 'texture-press', route: 'apps/texture-press/' },
  { id: 'contact-sheet', route: 'apps/contact-sheet/' },
  { id: 'missing-minutes', route: 'apps/missing-minutes/' },
  { id: 'unreturned-doors', route: 'apps/unreturned-doors/' },
  { id: 'umbra', route: 'apps/umbra/' },
];

const report = {
  site: baseUrl.href,
  testedAt: new Date().toISOString(),
  release: null,
  counts: { passed: 0, failed: 0, skipped: 0 },
  syntax: { pages: 0, scripts: 0, jsonScripts: 0, uniqueAssets: 0 },
  state: { prototypeChecks: 0, storageInventories: [] },
  lifecycle: { dialogsOpened: 0, dialogsClosed: 0, cycles: 0, maxDomGrowth: 0 },
  timersAudio: { timerControlsTested: 0, audioAppsTested: 0, audioPlayStopCycles: 0, activeSourcesAfterStop: [], mediaPlayingAfterStop: [] },
  schemas: { jsonExportsParsed: 0, jsonImportsTested: 0, hostileJsonInputs: 0, csvInputsTested: 0, malformedCsvTested: 0, malformedJsonTested: 0 },
  print: { printMediaPages: 0, printCalls: 0, blankPrintPages: [], failures: [] },
  filters: { pagesTested: 0, searchInputsTested: 0, selectFiltersTested: 0, pages: [] },
  specialized: { curioidsBattleReplay: null },
  oldDomainRequests: [],
  findings: [],
  skipped: [],
};
const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'curioid-multi-tier-'));
const openedPages = new Set();

function addFinding(layer, message, evidence) {
  report.findings.push({ layer, message: String(message).slice(0, 1000), evidence: evidence || null });
}
function addSkip(layer, message) {
  report.skipped.push({ layer, message: String(message).slice(0, 500) });
  report.counts.skipped += 1;
}
async function check(name, fn) {
  const started = Date.now();
  try {
    const evidence = await fn();
    report.counts.passed += 1;
    console.log('MULTI-TIER PASS: ' + name + ' (' + (Date.now() - started) + 'ms)');
    return evidence;
  } catch (error) {
    report.counts.failed += 1;
    addFinding(name.split('/')[0] || 'unknown', name + ': ' + (error?.stack || error?.message || error));
    console.error('MULTI-TIER FAIL: ' + name + ': ' + String(error?.message || error).slice(0, 500));
    return null;
  }
}

function installInstrumentation() {
  const state = {
    runtimeErrors: [],
    intervalIds: new Set(),
    intervalCreated: 0,
    intervalCleared: 0,
    rafIds: new Set(),
    rafCreated: 0,
    rafCancelled: 0,
    printCalls: 0,
    dialogShows: 0,
    dialogCloses: 0,
    playCalls: 0,
    pauseCalls: 0,
    playingMedia: new Set(),
    audioContexts: [],
    audioSources: new Set(),
    prototypeBefore: Object.getOwnPropertyNames(Object.prototype).sort().join('|'),
  };
  Object.defineProperty(window, '__CURIOID_MULTI_TIER_STATE__', { value: state, configurable: false });
  window.addEventListener('error', function (event) {
    state.runtimeErrors.push(String(event.message || 'window error').slice(0, 500));
  });
  window.addEventListener('unhandledrejection', function (event) {
    state.runtimeErrors.push('unhandledrejection: ' + String(event.reason?.message || event.reason || 'unknown').slice(0, 500));
  });

  const setIntervalOriginal = window.setInterval.bind(window);
  const clearIntervalOriginal = window.clearInterval.bind(window);
  window.setInterval = function () {
    const id = setIntervalOriginal.apply(window, arguments);
    state.intervalIds.add(id);
    state.intervalCreated += 1;
    return id;
  };
  window.clearInterval = function (id) {
    if (state.intervalIds.delete(id)) state.intervalCleared += 1;
    return clearIntervalOriginal(id);
  };

  const requestFrameOriginal = window.requestAnimationFrame.bind(window);
  const cancelFrameOriginal = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = function (callback) {
    let id = 0;
    id = requestFrameOriginal(function (timestamp) {
      state.rafIds.delete(id);
      callback(timestamp);
    });
    state.rafIds.add(id);
    state.rafCreated += 1;
    return id;
  };
  window.cancelAnimationFrame = function (id) {
    if (state.rafIds.delete(id)) state.rafCancelled += 1;
    return cancelFrameOriginal(id);
  };

  window.print = function () { state.printCalls += 1; };

  if (window.HTMLDialogElement) {
    const showModalOriginal = HTMLDialogElement.prototype.showModal;
    const showOriginal = HTMLDialogElement.prototype.show;
    const closeOriginal = HTMLDialogElement.prototype.close;
    if (showModalOriginal) HTMLDialogElement.prototype.showModal = function () {
      state.dialogShows += 1;
      return showModalOriginal.apply(this, arguments);
    };
    if (showOriginal) HTMLDialogElement.prototype.show = function () {
      state.dialogShows += 1;
      return showOriginal.apply(this, arguments);
    };
    if (closeOriginal) HTMLDialogElement.prototype.close = function () {
      state.dialogCloses += 1;
      return closeOriginal.apply(this, arguments);
    };
  }

  if (window.HTMLMediaElement) {
    const playOriginal = HTMLMediaElement.prototype.play;
    const pauseOriginal = HTMLMediaElement.prototype.pause;
    HTMLMediaElement.prototype.play = function () {
      state.playCalls += 1;
      state.playingMedia.add(this);
      let result;
      try { result = playOriginal.apply(this, arguments); }
      catch (error) { state.playingMedia.delete(this); throw error; }
      if (result && typeof result.catch === 'function') {
        result.catch(function () { state.playingMedia.delete(this); }.bind(this));
      }
      return result;
    };
    HTMLMediaElement.prototype.pause = function () {
      state.pauseCalls += 1;
      state.playingMedia.delete(this);
      return pauseOriginal.apply(this, arguments);
    };
  }

  const AudioContextOriginal = window.AudioContext || window.webkitAudioContext;
  if (AudioContextOriginal) {
    const WrappedAudioContext = new Proxy(AudioContextOriginal, {
      construct(target, args) {
        const instance = Reflect.construct(target, args, target);
        state.audioContexts.push(instance);
        return instance;
      },
    });
    try { window.AudioContext = WrappedAudioContext; } catch {}
    try { if (window.webkitAudioContext) window.webkitAudioContext = WrappedAudioContext; } catch {}
  }
  if (window.AudioScheduledSourceNode?.prototype) {
    const startOriginal = AudioScheduledSourceNode.prototype.start;
    const stopOriginal = AudioScheduledSourceNode.prototype.stop;
    AudioScheduledSourceNode.prototype.start = function () {
      state.audioSources.add(this);
      try {
        this.addEventListener('ended', function () { state.audioSources.delete(this); }.bind(this), { once: true });
      } catch {}
      return startOriginal.apply(this, arguments);
    };
    AudioScheduledSourceNode.prototype.stop = function () {
      state.audioSources.delete(this);
      return stopOriginal.apply(this, arguments);
    };
  }
}

async function openPage(route, label) {
  const context = await browser.newContext({
    userAgent: createCurioidAuditUserAgent(browser, 'Multi-Tier-Audit'),
    viewport: { width: 1365, height: 900 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    acceptDownloads: true,
  });
  attachCurioidOriginRateLimitBreaker(context);
  await context.addInitScript(installInstrumentation);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const runtimeErrors = [];
  const consoleErrors = [];
  const sameOriginFailures = [];
  const oldDomainRequests = [];
  page.on('pageerror', error => runtimeErrors.push(String(error?.stack || error?.message || error).slice(0, 1000)));
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 500));
  });
  page.on('request', request => {
    try {
      const url = new URL(request.url());
      if (url.hostname === 'stelioswinters.com' || url.hostname.endsWith('.stelioswinters.com')) {
        oldDomainRequests.push(request.url());
        report.oldDomainRequests.push({ route: label, url: request.url() });
      }
    } catch {}
  });
  page.on('requestfailed', request => {
    const failure = request.failure()?.errorText || '';
    if (!/net::ERR_ABORTED/i.test(failure)) {
      try {
        if (new URL(request.url()).origin === baseUrl.origin) {
          sameOriginFailures.push({ url: request.url(), error: failure });
        }
      } catch {}
    }
  });

  const url = new URL(route, baseUrl);
  const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
  assert.ok(response && response.status() >= 200 && response.status() < 400,
    label + ' returned HTTP ' + (response ? response.status() : 'no response'));
  assert.equal(new URL(page.url()).origin, baseUrl.origin, label + ' navigated away from the single production origin.');
  await page.waitForLoadState('load', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(350);
  const result = { context, page, route: url.href, label, runtimeErrors, consoleErrors, sameOriginFailures, oldDomainRequests };
  openedPages.add(result);
  return result;
}

async function stateOf(page) {
  return page.evaluate(async () => {
    const visible = element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 1 && rect.height > 1 && style.display !== 'none' &&
        style.visibility !== 'hidden' && Number(style.opacity || 1) > 0.01;
    };
    const state = window.__CURIOID_MULTI_TIER_STATE__ || {};
    const databases = await (indexedDB.databases ? indexedDB.databases().catch(() => []) : Promise.resolve([]));
    return {
      url: location.href,
      title: document.title,
      bodyChars: (document.body?.innerText || '').trim().length,
      nodeCount: document.getElementsByTagName('*').length,
      visibleDialogs: Array.from(document.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"]')).filter(visible).length,
      visibleFileInputs: Array.from(document.querySelectorAll('input[type="file"]')).filter(visible).length,
      fileInputs: Array.from(document.querySelectorAll('input[type="file"]')).map(input => ({
        accept: input.accept || '', name: input.name || '', id: input.id || '', hidden: !visible(input),
      })),
      searchFields: Array.from(document.querySelectorAll('input[type="search"],input[placeholder*="search" i],input[aria-label*="search" i]'))
        .filter(visible).map(input => ({ placeholder: input.placeholder || '', aria: input.getAttribute('aria-label') || '', value: input.value || '' })),
      selects: Array.from(document.querySelectorAll('select')).filter(visible).map(select => ({
        label: select.getAttribute('aria-label') || select.name || '',
        value: select.value,
        options: Array.from(select.options).map(option => ({ value: option.value, text: option.textContent || '', disabled: option.disabled })),
      })),
      visibleButtons: Array.from(document.querySelectorAll('button,[role="button"]')).filter(visible)
        .map(button => (button.innerText || button.getAttribute('aria-label') || button.title || '').trim().replace(/\s+/g, ' ').slice(0, 100))
        .filter(Boolean).slice(0, 140),
      objectPrototypeKeys: Object.getOwnPropertyNames(Object.prototype).sort(),
      prototypeBefore: state.prototypeBefore || [],
      ownPrototypePollution: ['polluted', 'isAdmin', 'admin', 'role', 'constructorPrototype'].filter(key =>
        Object.prototype.hasOwnProperty.call(Object.prototype, key)),
      objectPolluted: ({}).polluted === true || ({}).isAdmin === true,
      activeIntervals: state.intervalIds ? state.intervalIds.size : 0,
      intervalCreated: state.intervalCreated || 0,
      intervalCleared: state.intervalCleared || 0,
      pendingAnimationFrames: state.rafIds ? state.rafIds.size : 0,
      audioContextCount: state.audioContexts ? state.audioContexts.length : 0,
      runningAudioContexts: state.audioContexts ? state.audioContexts.filter(context => context.state === 'running').length : 0,
      activeAudioSources: state.audioSources ? state.audioSources.size : 0,
      playingMedia: state.playingMedia ? Array.from(state.playingMedia).filter(media => !media.paused && !media.ended).length : 0,
      printCalls: state.printCalls || 0,
      dialogShows: state.dialogShows || 0,
      dialogCloses: state.dialogCloses || 0,
      localStorageKeys: Object.keys(localStorage),
      indexedDBNames: databases.map(database => database.name).filter(Boolean),
    };
  });
}

async function assertPageClean(item, label) {
  const state = await stateOf(item.page);
  assert.equal(new URL(item.page.url()).origin, baseUrl.origin, label + ' left the production Pages origin.');
  assert.equal(item.oldDomainRequests.length, 0,
    label + ' requested the retired custom domain: ' + JSON.stringify(item.oldDomainRequests.slice(0, 3)));
  assert.equal(item.runtimeErrors.length, 0,
    label + ' produced uncaught runtime errors: ' + JSON.stringify(item.runtimeErrors.slice(0, 3)));
  assert.equal(item.consoleErrors.length, 0,
    label + ' produced browser console errors: ' + JSON.stringify(item.consoleErrors.slice(0, 5)));
  assert.equal(item.sameOriginFailures.length, 0,
    label + ' produced same-origin request failures: ' + JSON.stringify(item.sameOriginFailures.slice(0, 3)));
  assert.equal(state.objectPolluted, false, label + ' polluted Object.prototype.');
  assert.equal(state.ownPrototypePollution.length, 0,
    label + ' introduced prototype pollution keys: ' + JSON.stringify(state.ownPrototypePollution));
  return state;
}

async function closePage(item) {
  openedPages.delete(item);
  await item.context.close().catch(() => {});
}

async function testLiveSyntax(item) {
  const scripts = await item.page.evaluate(async () => {
    const nodes = Array.from(document.scripts);
    const output = [];
    for (let index = 0; index < nodes.length; index += 1) {
      const node = nodes[index];
      const type = String(node.type || '').trim().toLowerCase().split(';')[0];
      if (['application/json', 'application/ld+json', 'importmap', 'speculationrules'].includes(type)) {
        output.push({ kind: 'json', type, source: node.src || 'inline-' + index, text: node.src ? '' : node.textContent || '' });
        continue;
      }
      const isJs = !type || type === 'module' || /(?:java|ecma)script/i.test(type);
      if (!isJs) continue;
      if (node.src) {
        try {
          const url = new URL(node.src, location.href);
          if (url.origin !== location.origin) continue;
          const response = await fetch(url.href, { cache: 'no-store', credentials: 'same-origin' });
          if (!response.ok) throw new Error('HTTP ' + response.status + ' for ' + url.pathname);
          output.push({ kind: 'js', type: type, source: url.pathname, text: await response.text() });
        } catch (error) {
          output.push({ kind: 'fetch-error', source: node.src, text: String(error?.message || error) });
        }
      } else if ((node.textContent || '').trim()) {
        output.push({ kind: 'js', type: type, source: 'inline-' + index, text: node.textContent || '' });
      }
    }
    return output;
  });

  let count = 0;
  let jsonCount = 0;
  for (const script of scripts) {
    if (script.kind === 'fetch-error') throw new Error('Could not fetch live script ' + script.source + ': ' + script.text);
    if (script.kind === 'json') {
      if (script.text) {
        JSON.parse(script.text);
        jsonCount += 1;
      }
      continue;
    }
    const module = script.type === 'module';
    const file = path.join(tempRoot, crypto.createHash('sha256').update(script.source + script.text).digest('hex') +
      (module ? '.mjs' : '.cjs'));
    await fs.writeFile(file, script.text, 'utf8');
    execFileSync(process.execPath, ['--check', file], { timeout: 12000, stdio: 'pipe' });
    count += 1;
  }
  report.syntax.pages += 1;
  report.syntax.scripts += count;
  report.syntax.jsonScripts += jsonCount;
  return { scripts: count, jsonScripts: jsonCount };
}

async function testSearchAndSelectFilters(item) {
  const page = item.page;
  let searchCount = 0;
  const searches = page.locator('input[type="search"]:visible,input[placeholder*="search" i]:visible,input[aria-label*="search" i]:visible');
  for (let index = 0, total = Math.min(await searches.count(), 3); index < total; index += 1) {
    const field = searches.nth(index);
    const oldValue = await field.inputValue().catch(() => '');
    await field.fill('CURIOID_FILTER_NO_MATCH_8472');
    await page.waitForTimeout(100);
    await field.fill(oldValue);
    await page.waitForTimeout(80);
    searchCount += 1;
  }

  let selectCount = 0;
  const selects = page.locator('select:visible');
  for (let index = 0, total = Math.min(await selects.count(), 3); index < total; index += 1) {
    const select = selects.nth(index);
    const original = await select.inputValue().catch(() => '');
    const options = await select.locator('option:not([disabled])').evaluateAll(nodes =>
      nodes.map(node => ({ value: node.value, text: node.textContent || '' })));
    const alternate = options.find(option => option.value !== original && option.value !== '');
    if (!alternate) continue;
    await select.selectOption({ value: alternate.value });
    await page.waitForTimeout(90);
    await select.selectOption({ value: original }).catch(() => {});
    await page.waitForTimeout(60);
    selectCount += 1;
  }
  report.filters.pagesTested += 1;
  report.filters.searchInputsTested += searchCount;
  report.filters.selectFiltersTested += selectCount;
  report.filters.pages.push({ route: item.label, searchInputs: searchCount, selects: selectCount });
  return { searchInputs: searchCount, selectFilters: selectCount };
}

async function testPrintLayout(item) {
  const page = item.page;
  const before = await page.evaluate(() => ({
    printCalls: window.__CURIOID_MULTI_TIER_STATE__?.printCalls || 0,
    bodyChars: (document.body?.innerText || '').trim().length,
  }));
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(100);
  const printState = await page.evaluate(() => ({
    bodyChars: (document.body?.innerText || '').trim().length,
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }));
  assert.ok(printState.bodyChars > 10, 'Print media rendered a blank document on ' + item.label);
  assert.ok(printState.width < 6000, 'Print media produced extreme horizontal overflow on ' + item.label);
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.print());
  const after = await page.evaluate(() => ({
    printCalls: window.__CURIOID_MULTI_TIER_STATE__?.printCalls || 0,
    bodyChars: (document.body?.innerText || '').trim().length,
  }));
  assert.equal(after.printCalls, before.printCalls + 1, 'Print action was not invoked or was overridden on ' + item.label);
  assert.ok(after.bodyChars > 10, 'Page became blank after print on ' + item.label);
  report.print.printMediaPages += 1;
  report.print.printCalls += after.printCalls - before.printCalls;
  return { printMedia: 'passed', bodyChars: printState.bodyChars, width: printState.width };
}

async function cycleDialogs(item, labels) {
  const page = item.page;
  const baseline = await stateOf(page);
  let opened = 0;
  let closed = 0;
  for (const label of labels) {
    const trigger = page.getByRole('button', { name: new RegExp(label, 'i') }).first();
    if (!(await trigger.count().catch(() => 0))) continue;
    for (let cycle = 0; cycle < 3; cycle += 1) {
      await trigger.click();
      await page.waitForTimeout(100);
      const afterOpen = await stateOf(page);
      if (afterOpen.visibleDialogs <= baseline.visibleDialogs) break;
      opened += 1;
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);
      const afterClose = await stateOf(page);
      assert.ok(afterClose.visibleDialogs <= baseline.visibleDialogs,
        label + ' left a dialog/modal open after Escape.');
      assert.ok(afterClose.nodeCount <= baseline.nodeCount + 18,
        label + ' accumulated DOM nodes across open/close cycles.');
      closed += 1;
    }
  }
  report.lifecycle.dialogsOpened += opened;
  report.lifecycle.dialogsClosed += closed;
  report.lifecycle.cycles += opened;
  report.lifecycle.maxDomGrowth = Math.max(report.lifecycle.maxDomGrowth,
    (await stateOf(page)).nodeCount - baseline.nodeCount);
  return { opened, closed, baselineDialogs: baseline.visibleDialogs, finalDialogs: (await stateOf(page)).visibleDialogs };
}

async function checkPrototype(page, label) {
  const current = await page.evaluate(() => {
    const state = window.__CURIOID_MULTI_TIER_STATE__ || {};
    const now = Object.getOwnPropertyNames(Object.prototype).sort().join('|');
    return {
      changedKeys: now !== state.prototypeBefore,
      keys: Object.getOwnPropertyNames(Object.prototype),
      polluted: Object.prototype.hasOwnProperty.call(Object.prototype, 'polluted') ||
        Object.prototype.hasOwnProperty.call(Object.prototype, 'isAdmin') ||
        ({}).polluted === true || ({}).isAdmin === true,
    };
  });
  assert.equal(current.changedKeys, false, label + ' added properties to Object.prototype: ' + JSON.stringify(current.keys));
  assert.equal(current.polluted, false, label + ' applied a prototype-pollution payload.');
  report.state.prototypeChecks += 1;
  return current;
}

async function uploadHostileJson(item, label) {
  const page = item.page;
  const fileInputs = page.locator('input[type="file"]');
  const count = await fileInputs.count();
  if (!count) {
    addSkip('schema/import', label + ' exposes no file input.');
    return { tested: false, reason: 'no-file-input' };
  }
  let jsonInput = null;
  for (let index = 0; index < count; index += 1) {
    const input = fileInputs.nth(index);
    const accept = (await input.getAttribute('accept').catch(() => '')) || '';
    if (!accept || /json|curioid-sandbox/i.test(accept)) { jsonInput = input; break; }
  }
  if (!jsonInput) {
    addSkip('schema/import', label + ' file inputs do not accept JSON.');
    return { tested: false, reason: 'no-json-input' };
  }
  const hostile = JSON.stringify({
    ['__proto__']: { polluted: true, isAdmin: true },
    constructor: { prototype: { polluted: true, isAdmin: true } },
    prototype: { polluted: true },
    items: [{ id: 'debug-canary', title: 'Unicode / null / quotes', value: '雪🌌\u0000"' }],
  });
  assert.equal(Object.prototype.hasOwnProperty.call(JSON.parse(hostile), '__proto__'), true,
    label + ' hostile JSON test payload omitted its own __proto__ field.');
  await jsonInput.setInputFiles({
    name: 'curioid-prototype-boundary.json',
    mimeType: 'application/json',
    buffer: Buffer.from(hostile, 'utf8'),
  });
  await page.waitForTimeout(300);
  await checkPrototype(page, label + ' JSON import');
  report.schemas.hostileJsonInputs += 1;
  const malformed = '{ "items": [ }';
  await jsonInput.setInputFiles({
    name: 'curioid-malformed-boundary.json',
    mimeType: 'application/json',
    buffer: Buffer.from(malformed, 'utf8'),
  });
  await page.waitForTimeout(250);
  await checkPrototype(page, label + ' malformed JSON import');
  report.schemas.jsonImportsTested += 2;
  report.schemas.malformedJsonTested += 1;
  return { tested: true, accept: await jsonInput.getAttribute('accept') };
}

async function testDownloadJson(item, buttonPattern, label) {
  const button = item.page.getByRole('button', { name: buttonPattern }).first();
  if (!(await button.count().catch(() => 0))) {
    addSkip('schema/export', label + ' export button not present.');
    return { tested: false, reason: 'no-export-button' };
  }
  let download;
  const waiting = item.page.waitForEvent('download', { timeout: 10000 }).then(value => {
    download = value;
    return value;
  }).catch(() => null);
  await button.click();
  await waiting;
  if (!download) {
    addSkip('schema/export', label + ' button did not trigger a browser download.');
    return { tested: false, reason: 'no-download' };
  }
  const filename = download.suggestedFilename();
  const filePath = await download.path();
  if (!filePath) throw new Error(label + ' download has no readable temporary file.');
  const bytes = await fs.readFile(filePath);
  assert.ok(bytes.byteLength <= 12 * 1024 * 1024, label + ' export exceeds the 12 MiB safety budget.');
  if (/\.json$/i.test(filename) || /json/i.test(download.suggestedFilename())) {
    const parsed = JSON.parse(bytes.toString('utf8'));
    assert.ok(parsed !== undefined, label + ' JSON export parsed as undefined.');
    assert.equal(Object.prototype.hasOwnProperty.call(Object.prototype, 'polluted'), false,
      label + ' export polluted Object.prototype.');
    report.schemas.jsonExportsParsed += 1;
    return { tested: true, filename, bytes: bytes.byteLength, topLevelType: Array.isArray(parsed) ? 'array' : typeof parsed };
  }
  return { tested: true, filename, bytes: bytes.byteLength, topLevelType: 'non-json-download' };
}

async function testGlitchyard() {
  const item = await openPage('apps/glitchyard/', 'GLITCHYARD');
  try {
    const page = item.page;
    await assertPageClean(item, 'GLITCHYARD');
    await testLiveSyntax(item);
    const input = page.locator('textarea:visible').first();
    assert.ok(await input.count(), 'GLITCHYARD JSON formatter has no visible input textarea.');
    const run = page.getByRole('button', { name: /Run tool/i }).first();
    assert.ok(await run.count(), 'GLITCHYARD JSON formatter has no Run tool action.');
    const hostileObject = {
      ['__proto__']: { polluted: true, isAdmin: true },
      constructor: { prototype: { polluted: true, isAdmin: true } },
      prototype: { polluted: true },
      records: [
        { name: 'Alpha, "one"\r\nsecond line', enabled: false, score: 0, note: null, icon: '🧭' },
        { name: 'Zoë', enabled: true, score: -1.25, note: '', icon: '雪🌌' },
      ],
      largeText: 'B'.repeat(30000),
    };
    await input.fill(JSON.stringify(hostileObject));
    await run.click();
    await page.waitForTimeout(180);
    await checkPrototype(page, 'GLITCHYARD valid hostile JSON');
    report.schemas.hostileJsonInputs += 1;

    await input.fill('{"broken":]');
    await run.click();
    await page.waitForTimeout(180);
    await checkPrototype(page, 'GLITCHYARD malformed JSON');
    report.schemas.malformedJsonTested += 1;

    const csvNav = page.getByText('JSON ↔ CSV', { exact: true }).first();
    assert.ok(await csvNav.count(), 'GLITCHYARD JSON ↔ CSV tool is missing from its tool navigation.');
    await csvNav.click();
    await page.waitForTimeout(130);
    const csvInput = page.locator('textarea:visible').first();
    assert.ok(await csvInput.count(), 'GLITCHYARD CSV converter has no visible input textarea.');
    const modeSelects = page.locator('select:visible');
    for (let index = 0, total = await modeSelects.count(); index < total; index += 1) {
      const select = modeSelects.nth(index);
      const options = await select.locator('option').evaluateAll(nodes => nodes.map(node => ({
        value: node.value, text: node.textContent || '', disabled: node.disabled,
      })));
      const mode = options.find(option => !option.disabled && /csv\s*(?:to|→|↔)\s*json/i.test(option.text));
      if (mode) { await select.selectOption({ value: mode.value }); break; }
    }
    const csv = 'name,note,empty,flag,unicode\r\n"Alpha, one","line 1\nline 2",,true,"雪🌌"\r\n"quote ""inside""",null,0,false,""\r\n';
    await csvInput.fill(csv);
    await page.getByRole('button', { name: /Run tool/i }).first().click();
    await page.waitForTimeout(180);
    await checkPrototype(page, 'GLITCHYARD CSV schema boundary');
    report.schemas.csvInputsTested += 1;
    await csvInput.fill('"unterminated,cell\r\nsecond row,broken');
    await page.getByRole('button', { name: /Run tool/i }).first().click();
    await page.waitForTimeout(180);
    await checkPrototype(page, 'GLITCHYARD malformed CSV');
    report.schemas.malformedCsvTested += 1;
    await assertPageClean(item, 'GLITCHYARD after JSON/CSV boundaries');
    return { validJson: 'tested', malformedJson: 'tested', csv: 'tested', malformedCsv: 'tested' };
  } finally { await closePage(item); }
}

async function testFoodFoundry() {
  const item = await openPage('apps/food-foundry/', 'Food Foundry');
  try {
    const page = item.page;
    await assertPageClean(item, 'Food Foundry');
    await testLiveSyntax(item);
    const search = page.locator('input[placeholder*="Search" i]:visible').first();
    if (await search.count()) {
      const original = await search.inputValue().catch(() => '');
      await search.fill('CURIOID_NO_MATCH_8472');
      await page.waitForTimeout(100);
      await search.fill(original);
      report.filters.searchInputsTested += 1;
    }
    await cycleDialogs(item, ['Help', 'Settings']);

    const timerTile = page.getByText('Kitchen Timer', { exact: true }).first();
    if (await timerTile.count()) {
      const intervalBaseline = (await stateOf(page)).activeIntervals;
      await timerTile.click();
      await page.waitForTimeout(150);
      const timerInput = page.locator('input[type="number"]:visible').first();
      if (await timerInput.count()) await timerInput.fill('2').catch(() => {});
      const start = page.getByRole('button', { name: /Start(?:\s*\/\s*Resume|\s+timer)?/i }).first();
      if (await start.count()) {
        await start.click();
        await page.waitForTimeout(250);
        const stop = page.getByRole('button', { name: /Pause|Stop|Reset/i }).first();
        if (await stop.count()) await stop.click();
        await page.keyboard.press('Escape').catch(() => {});
        await page.waitForTimeout(900);
        const afterTimer = await stateOf(page);
        assert.ok(afterTimer.activeIntervals <= intervalBaseline + 1,
          'Kitchen Timer left an unbounded interval after stop/close: ' + afterTimer.activeIntervals +
          ' active versus ' + intervalBaseline + ' at baseline.');
        assert.equal(afterTimer.playingMedia, 0, 'Kitchen Timer left media playback active after stop/close.');
        report.timersAudio.timerControlsTested += 1;
      } else {
        addSkip('timer-cleanup', 'Food Foundry timer panel did not expose a Start control to the automated session.');
      }
    } else {
      addSkip('timer-cleanup', 'Food Foundry Kitchen Timer entry was not exposed as a clickable control.');
    }

    await page.keyboard.press('Escape').catch(() => {});
    const upload = await uploadHostileJson(item, 'Food Foundry');
    await assertPageClean(item, 'Food Foundry after timer/import boundaries');
    const storage = await stateOf(page);
    report.state.storageInventories.push({ app: 'Food Foundry', localStorageKeys: storage.localStorageKeys, indexedDBNames: storage.indexedDBNames });
    return { dialogs: 'cycled', timer: report.timersAudio.timerControlsTested > 0, jsonImport: upload.tested };
  } finally { await closePage(item); }
}

async function testExchange() {
  const item = await openPage('apps/curioid-exchange/', 'CURIOID Exchange');
  try {
    const page = item.page;
    await assertPageClean(item, 'CURIOID Exchange');
    await testLiveSyntax(item);
    const search = page.getByPlaceholder('Search title, text, source or type').first();
    assert.ok(await search.count(), 'CURIOID Exchange search field is missing.');
    await search.fill('CURIOID_FILTER_NO_MATCH_8472');
    await page.waitForTimeout(120);
    await search.fill('');
    const folder = page.locator('select:visible').first();
    if (await folder.count()) {
      const original = await folder.inputValue();
      const options = await folder.locator('option:not([disabled])').evaluateAll(nodes =>
        nodes.map(option => ({ value: option.value, text: option.textContent || '' })));
      const alternative = options.find(option => option.value && option.value !== original);
      if (alternative) {
        await folder.selectOption({ value: alternative.value });
        await page.waitForTimeout(100);
        await folder.selectOption({ value: original });
      }
    }
    const title = page.locator('input[placeholder*="clear title" i]').first();
    const note = page.locator('textarea:visible').first();
    if (await title.count() && await note.count()) {
      await title.fill('CURIOID temporary boundary note');
      await note.fill('Unicode: 雪🌌. JSON-shaped: {"__proto__":{"polluted":true}}. Boundary value: 30000 chars.');
      const save = page.getByRole('button', { name: /Save locally/i }).first();
      if (await save.count()) {
        await save.click();
        await page.waitForTimeout(180);
        await checkPrototype(page, 'CURIOID Exchange saved-note state');
      }
    }
    await assertPageClean(item, 'CURIOID Exchange filters and storage');
    const storage = await stateOf(page);
    report.state.storageInventories.push({ app: 'CURIOID Exchange', localStorageKeys: storage.localStorageKeys, indexedDBNames: storage.indexedDBNames });
    report.filters.pagesTested += 1;
    report.filters.pages.push({ route: 'CURIOID Exchange', searchInputs: 1, selects: await folder.count() ? 1 : 0 });
    return { search: 'tested', folderSelect: await folder.count() > 0, localNote: await title.count() > 0 && await note.count() > 0 };
  } finally { await closePage(item); }
}

async function testDownloadOnRoute(route, label, pattern) {
  const item = await openPage(route, label);
  try {
    await assertPageClean(item, label);
    await testLiveSyntax(item);
    const result = await testDownloadJson(item, pattern, label);
    await assertPageClean(item, label + ' after export');
    return result;
  } finally { await closePage(item); }
}

async function testImportsOnRoute(route, label) {
  const item = await openPage(route, label);
  try {
    await assertPageClean(item, label);
    await testLiveSyntax(item);
    const result = await uploadHostileJson(item, label);
    await assertPageClean(item, label + ' after import boundary');
    const storage = await stateOf(item.page);
    report.state.storageInventories.push({ app: label, localStorageKeys: storage.localStorageKeys, indexedDBNames: storage.indexedDBNames });
    return result;
  } finally { await closePage(item); }
}

async function testAudioRoute(route, label, playPattern, stopPattern, controlSelector = null, setupSelector = null) {
  const item = await openPage(route, label);
  try {
    await assertPageClean(item, label);
    await testLiveSyntax(item);
    const page = item.page;

    // Exercise the same useful first-run path a visitor sees before testing transport.
    if (setupSelector) {
      const setup = page.locator(setupSelector).first();
      assert.ok(await setup.count(), label + ' audio setup control is missing.');
      await setup.scrollIntoViewIfNeeded();
      await setup.click();
      await page.waitForTimeout(120);
      await assertPageClean(item, label + ' after audio setup');
    }

    // Use a stable app-owned selector when the transport changes its accessible name
    // from Play to Stop. This avoids stale or ambiguous role-name matching.
    const play = controlSelector
      ? page.locator(controlSelector).first()
      : page.getByRole('button', { name: playPattern }).first();
    const stop = controlSelector
      ? page.locator(controlSelector).first()
      : page.getByRole('button', { name: stopPattern }).first();
    if (!(await play.count()) || !(await stop.count())) {
      addSkip('timer-audio-cleanup', label + ' did not expose both Play and Stop controls.');
      return { tested: false };
    }

    await play.scrollIntoViewIfNeeded();
    await play.waitFor({ state: 'visible' });
    assert.equal(await play.isEnabled(), true, label + ' Play control is disabled before playback.');
    if (controlSelector) {
      assert.match((await play.innerText()).trim(), playPattern,
        label + ' transport did not start in its Play state.');
    }

    const baseline = await stateOf(page);
    for (let cycle = 0; cycle < 2; cycle += 1) {
      await play.click({ timeout: 15000 });
      if (controlSelector) {
        await page.waitForFunction(
          selector => document.querySelector(selector)?.getAttribute('aria-pressed') === 'true',
          controlSelector,
          { timeout: 5000 },
        );
        assert.match((await stop.innerText()).trim(), stopPattern,
          label + ' transport did not change to its Stop state.');
      }
      await page.waitForTimeout(350);
      const duringPlayback = await stateOf(page);
      if (controlSelector) {
        assert.ok(duringPlayback.activeIntervals > baseline.activeIntervals,
          label + ' did not start its playback scheduler.');
      }

      await stop.click({ timeout: 15000 });
      if (controlSelector) {
        await page.waitForFunction(
          selector => document.querySelector(selector)?.getAttribute('aria-pressed') === 'false',
          controlSelector,
          { timeout: 5000 },
        );
      }
      await page.waitForTimeout(450);
      const after = await stateOf(page);
      assert.equal(after.activeAudioSources, 0,
        label + ' left scheduled audio sources after Stop (cycle ' + (cycle + 1) + ').');
      assert.equal(after.playingMedia, 0,
        label + ' left media playback active after Stop (cycle ' + (cycle + 1) + ').');
      assert.ok(after.activeIntervals <= baseline.activeIntervals + 1,
        label + ' accumulated timers after Play/Stop (cycle ' + (cycle + 1) + ').');
      report.timersAudio.audioPlayStopCycles += 1;
    }
    const final = await stateOf(page);
    report.timersAudio.audioAppsTested += 1;
    await assertPageClean(item, label + ' after Play/Stop');
    return { tested: true, cycles: 2, contexts: final.audioContextCount, runningContexts: final.runningAudioContexts, activeSources: final.activeAudioSources };
  } finally { await closePage(item); }
}

async function testPrintAndFilters(route, label) {
  const item = await openPage(route, label);
  try {
    await assertPageClean(item, label);
    await testLiveSyntax(item);
    const print = await testPrintLayout(item);
    const filters = await testSearchAndSelectFilters(item);
    await assertPageClean(item, label + ' after print/filter interactions');
    return { print, filters };
  } finally { await closePage(item); }
}

async function testCurioidsBattleReplay() {
  const item = await openPage('games/curioids.html', 'Curioids battle replay');
  try {
    const page = item.page;
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await assertPageClean(item, 'Curioids: The Oddity League');
    await testLiveSyntax(item);

    const guideClose = page.locator('#egg-hunt-guide-close');
    if (await guideClose.isVisible().catch(() => false)) {
      await guideClose.click();
      await page.waitForTimeout(80);
    }

    const recruit = page.locator('#shop-grid [data-shop-action="buy-unit"]:not([disabled])').first();
    await recruit.waitFor({ state: 'visible', timeout: 12000 });
    await recruit.click();
    await page.waitForFunction(
      () => document.querySelectorAll('#player-board .slot.occupied').length > 0,
      null,
      { timeout: 6000 },
    );

    const endTurn = page.locator('#btn-end-turn');
    assert.equal(await endTurn.isEnabled(), true,
      'Curioids did not enable End Turn after recruiting its first unit.');

    await page.evaluate(() => {
      const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
      if (!descriptor || typeof descriptor.get !== 'function') {
        throw new Error('Native HTMLElement.offsetWidth getter is unavailable for replay instrumentation.');
      }
      window.__curioidsReplayWidthReads = 0;
      window.__curioidsReplayAnimationEvidence = [];
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
        configurable: true,
        enumerable: descriptor.enumerable,
        get() {
          if (this.id === 'battle-stage-content') window.__curioidsReplayWidthReads += 1;
          return descriptor.get.call(this);
        },
      });
      const target = document.getElementById('battle-stage-content');
      if (!target) throw new Error('Curioids battle replay content element is missing.');
      const observer = new MutationObserver(() => {
        for (const creature of target.querySelectorAll('.fx-creature')) {
          const animations = creature.getAnimations().map(animation => ({
            name: animation.animationName || '',
            playState: animation.playState,
          }));
          if (animations.length) {
            window.__curioidsReplayAnimationEvidence.push(...animations);
          }
        }
      });
      observer.observe(target, { childList: true, subtree: true });
      window.__curioidsReplayObserver = observer;
    });

    await endTurn.click();
    await page.waitForFunction(() => {
      const stage = document.getElementById('battle-stage');
      const content = document.getElementById('battle-stage-content');
      return Boolean(stage && !stage.hidden && content?.querySelector('.fx-creature') &&
        window.__curioidsReplayAnimationEvidence?.length);
    }, null, { timeout: 12000 });

    const evidence = await page.evaluate(() => {
      window.__curioidsReplayObserver?.disconnect();
      return {
        forcedWidthReads: window.__curioidsReplayWidthReads || 0,
        animationCount: window.__curioidsReplayAnimationEvidence?.length || 0,
        animationNames: [...new Set((window.__curioidsReplayAnimationEvidence || []).map(item => item.name).filter(Boolean))],
        step: document.getElementById('battle-stage-step')?.textContent || '',
        replayVisible: document.getElementById('battle-stage')?.hidden === false,
      };
    });
    assert.equal(evidence.forcedWidthReads, 0,
      'Curioids battle replay forced a synchronous offsetWidth layout read.');
    assert.ok(evidence.animationCount > 0,
      'Curioids battle replay inserted its cards but did not start a CSS animation.');
    assert.equal(evidence.replayVisible, true,
      'Curioids battle replay did not become visible.');
    await page.locator('#btn-skip-battle').click();
    await page.waitForFunction(
      () => document.getElementById('battle-stage')?.hidden === true,
      null,
      { timeout: 6000 },
    );
    await page.waitForFunction(
      () => document.getElementById('btn-end-turn')?.disabled === false,
      null,
      { timeout: 6000 },
    );
    await assertPageClean(item, 'Curioids after battle replay and skip cleanup');
    report.specialized.curioidsBattleReplay = evidence;
    return evidence;
  } finally { await closePage(item); }
}

const primaryPage = await openPage('', 'CURIOID homepage');
try {
  const release = await primaryPage.page.evaluate(async () => {
    const response = await fetch('/curioid-release.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Release marker HTTP ' + response.status);
    return response.json();
  });
  assert.equal(release.site, 'CURIOID');
  assert.equal(release.branch, 'main');
  assert.equal(release.environment, 'production');
  assert.match(release.commit || '', /^[a-f0-9]{40,64}$/i);
  report.release = { version: release.version, commit: release.commit, branch: release.branch, environment: release.environment };
  await check('syntax/homepage live script parse', () => testLiveSyntax(primaryPage));
  await check('origin/homepage single-origin and no legacy host', () => assertPageClean(primaryPage, 'CURIOID homepage'));
  await check('print/homepage print-media and print-call lifecycle', () => testPrintLayout(primaryPage));
} finally { await closePage(primaryPage); }

await check('syntax/GLITCHYARD JSON and CSV live modules', testGlitchyard);
await check('state+prototype/Food Foundry import, timer and dialog boundaries', testFoodFoundry);
await check('state+filter/CURIOID Exchange owner-scoped state and filters', testExchange);
await check('schema/Idea Tumbler seed JSON export', () => testDownloadOnRoute('apps/idea-tumbler/', 'Idea Tumbler', /Export seed JSON/i));
await check('schema/Aether full-vault JSON export', () => testDownloadOnRoute('apps/aether/', 'Aether', /Export entire vault/i));
await check('schema/Aether backup import', () => testImportsOnRoute('apps/aether/', 'Aether'));
await check('schema/Sandbox workspace import', () => testImportsOnRoute('apps/doors98/?workspace=sandbox-os', 'Sandbox'));
await check('schema/KINETA DNA JSON export', () => testDownloadOnRoute('apps/kineta-hyperion/', 'KINETA HYPERION', /Export DNA/i));
await check('audio/EchoNoise Play-Stop source and timer cleanup', () => testAudioRoute('apps/echonoise/', 'EchoNoise', /PLAY/i, /STOP/i));
await check('audio/D4RK L00PER Play-Stop source and timer cleanup', () => testAudioRoute('apps/dark-looper/', 'D4RK L00PER', /PLAY LOOP/i, /STOP LOOP/i, '#loopToggle', '[data-pattern-preset="boom-bap"]'));
await check('animation+performance/Curioids battle replay CSS animation and zero forced layout', testCurioidsBattleReplay);

for (const item of [
  ['apps/texture-press/', 'Image Lab'],
  ['apps/contact-sheet/', 'Contact Sheet'],
  ['apps/curioid-exchange/', 'CURIOID Exchange print'],
  ['apps/missing-minutes/', 'Office of Missing Minutes'],
  ['apps/unreturned-doors/', 'Registry of Unreturned Doors'],
  ['apps/umbra/', 'UMBRA Studio'],
  ['apps/glitchyard/', 'GLITCHYARD print/filter'],
  ['apps/food-foundry/', 'Food Foundry filters'],
]) {
  await check('print+filter/' + item[1], () => testPrintAndFilters(item[0], item[1]));
}

for (const item of [...openedPages]) await closePage(item);
await browser.close();
await fs.rm(tempRoot, { recursive: true, force: true });

const summary = [
  '# CURIOID live multi-tier debug audit',
  '',
  '- Canonical origin: **' + baseUrl.href + '**',
  '- Release: **' + (report.release?.version || 'unknown') + '**',
  '- Syntax-checked scripts: **' + report.syntax.scripts + '** across **' + report.syntax.pages + '** live routes; JSON config scripts: **' + report.syntax.jsonScripts + '**.',
  '- Prototype checks: **' + report.state.prototypeChecks + '**; hostile JSON inputs: **' + report.schemas.hostileJsonInputs + '**; JSON imports: **' + report.schemas.jsonImportsTested + '**.',
  '- DOM/dialog lifecycle: **' + report.lifecycle.dialogsOpened + '** opened, **' + report.lifecycle.dialogsClosed + '** closed; repeated cycles: **' + report.lifecycle.cycles + '**; maximum observed node growth: **' + report.lifecycle.maxDomGrowth + '**.',
  '- Timer/audio: **' + report.timersAudio.timerControlsTested + '** timer controls; **' + report.timersAudio.audioAppsTested + '** audio apps; **' + report.timersAudio.audioPlayStopCycles + '** Play/Stop cycles.',
  '- JSON/CSV: **' + report.schemas.jsonExportsParsed + '** JSON exports parsed; **' + report.schemas.csvInputsTested + '** CSV payloads; **' + report.schemas.malformedJsonTested + '** malformed JSON boundaries; **' + report.schemas.malformedCsvTested + '** malformed CSV boundaries.',
  '- Print/filter: **' + report.print.printMediaPages + '** print-media pages, **' + report.print.printCalls + '** print-hook calls; **' + report.filters.searchInputsTested + '** search inputs and **' + report.filters.selectFiltersTested + '** select filters exercised.',
  '- Specialized Curioids replay: **' + (report.specialized.curioidsBattleReplay ? 'passed' : 'not run') + '**; forced width reads **' + (report.specialized.curioidsBattleReplay?.forcedWidthReads ?? 'n/a') + '**; CSS animations observed **' + (report.specialized.curioidsBattleReplay?.animationCount ?? 'n/a') + '**.',
  '- Old-domain requests: **' + report.oldDomainRequests.length + '**.',
  '- Test result: **' + report.counts.passed + ' passed / ' + report.counts.failed + ' failed / ' + report.counts.skipped + ' coverage skips**.',
];
if (report.skipped.length) summary.push('', '## Coverage skips', ...report.skipped.map(item => '- [' + item.layer + '] ' + item.message));
if (report.findings.length) summary.push('', '## Findings', ...report.findings.map(item => '- [' + item.layer + '] ' + item.message));
await fs.writeFile(path.join(reportDir, 'report.json'), JSON.stringify(report, null, 2));
await fs.writeFile(path.join(reportDir, 'summary.md'), summary.join('\n') + '\n');
console.log(summary.join('\n'));
if (report.counts.failed > 0 || report.oldDomainRequests.length > 0) process.exitCode = 1;
