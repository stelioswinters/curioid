#!/usr/bin/env node
import path from 'node:path';
import { mkdir, writeFile, appendFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(process.env.PLAYWRIGHT_PACKAGE_JSON || path.join(process.cwd(), 'package.json'));
const { chromium } = require('playwright');
let baseUrl = (process.argv[2] || 'https://stelioswinters.com/curioid/').replace(/\/?$/, '/');
const out = path.resolve(process.env.AUDIT_OUTPUT_DIR || 'qa-live-app-entry');
await mkdir(out, { recursive: true });
function msg(e) { return String(e && e.message || e).replace(/\s+/g, ' ').slice(0, 500); }

async function inspect(page) {
  return page.evaluate(function () {
    function visible(el) {
      const r = el.getBoundingClientRect(), s = getComputedStyle(el);
      return r.width > 2 && r.height > 2 && s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity || 1) > 0.01;
    }
    const body = (document.body && document.body.innerText || '').trim();
    const controls = Array.from(document.querySelectorAll('button:not([disabled]),[role="button"]:not([aria-disabled="true"]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),a[href],[contenteditable="true"]')).filter(visible);
    const canvases = Array.from(document.querySelectorAll('canvas')).filter(visible);
    const frames = Array.from(document.querySelectorAll('iframe')).filter(visible);
    const svgs = Array.from(document.querySelectorAll('svg')).filter(visible);
    const headings = Array.from(document.querySelectorAll('h1,h2,[role="heading"]')).filter(visible);
    const labels = controls.slice(0, 25).map(function (el) {
      return (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('title') || el.value || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 90);
    });
    const broken = Array.from(document.images).filter(function (img) {
      if (!visible(img)) return false;
      const src = img.currentSrc || img.src;
      return src && new URL(src, location.href).origin === location.origin && (!img.complete || img.naturalWidth === 0);
    }).map(function (img) { return img.currentSrc || img.src; }).slice(0, 10);
    return { title: document.title, bodyChars: body.length, bodyPreview: body.slice(0, 2000),
      heading: headings.length ? headings[0].innerText.trim().slice(0, 150) : null,
      controls: controls.length, canvases: canvases.length, frames: frames.length, svgs: svgs.length,
      labels: labels, brokenLocalImages: broken };
  });
}
async function interact(page) {
  const preferred = /^(start|enter|launch|begin|play|open|continue|explore|next|try|load|draw|compose|new project|new game)\b/i;
  const unsafe = /\b(delete|remove|erase|reset|clear all|wipe|logout|log out|quit|close app|format|purchase|buy|subscribe|publish|send|payment)\b/i;
  const nativeButtons = page.locator('button:visible:not([disabled]):not([type="submit"])');
  const roleButtons = page.locator('[role="button"]:visible:not([aria-disabled="true"])');
  const buttons = (await nativeButtons.count()) ? nativeButtons : roleButtons;
  let chosen = null, label = '';
  for (let i = 0, n = Math.min(await buttons.count(), 100); i < n; i++) {
    const b = buttons.nth(i);
    const t = ((await b.innerText().catch(function () { return ''; })) || (await b.getAttribute('aria-label').catch(function () { return ''; })) || (await b.getAttribute('title').catch(function () { return ''; }))).trim().replace(/\s+/g, ' ');
    if (!t || unsafe.test(t)) continue;
    if (preferred.test(t)) { chosen = b; label = t; break; }
    if (!chosen) { chosen = b; label = t; }
  }
  if (chosen) {
    await chosen.click({ timeout: 2500 });
    await page.waitForTimeout(300);
    const after = await inspect(page);
    return { method: 'click', label: label.slice(0, 90), bodyChars: after.bodyChars, controls: after.controls, ok: after.bodyChars >= 10 || after.canvases > 0 || after.frames > 0 };
  }
  const fields = page.locator('input:visible:not([disabled]):not([type="file"]):not([type="password"]),textarea:visible:not([disabled]),[contenteditable="true"]:visible');
  if (await fields.count()) {
    await fields.first().fill('CURIOID startup check', { timeout: 2500 });
    await page.waitForTimeout(200);
    return { method: 'fill', ok: true };
  }
  const canvas = page.locator('canvas:visible').first();
  if (await canvas.count()) {
    const box = await canvas.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    return { method: 'canvas-click', ok: true };
  }
  const links = page.locator('a[href]:visible');
  let chosenLink = null, chosenLabel = '';
  for (let i = 0, n = Math.min(await links.count(), 40); i < n; i++) {
    const candidate = links.nth(i);
    const label = ((await candidate.innerText().catch(function () { return ''; })) ||
      (await candidate.getAttribute('aria-label').catch(function () { return ''; })) ||
      (await candidate.getAttribute('title').catch(function () { return ''; }))).trim().replace(/\\s+/g, ' ');
    if (/open in new tab|open (the )?(game|app|experience)|launch|focus game|play now/i.test(label)) {
      chosenLink = candidate;
      chosenLabel = label;
      break;
    }
  }
  if (!chosenLink && await links.count()) {
    chosenLink = links.first();
    chosenLabel = (await chosenLink.innerText().catch(function () { return ''; })).trim();
  }
  if (chosenLink) {
    const href = await chosenLink.getAttribute('href');
    const popupPromise = page.waitForEvent('popup', { timeout: 5000 }).catch(function () { return null; });
    await chosenLink.click({ timeout: 2500 });
    const popup = await popupPromise;
    if (popup) {
      const popupErrors = [], popupFailures = [];
      popup.on('pageerror', function (error) { popupErrors.push(msg(error)); });
      popup.on('response', function (response) {
        try {
          const requested = new URL(response.url()), base = new URL(baseUrl);
          if (requested.origin === base.origin && requested.pathname.startsWith(base.pathname) && response.status() >= 400) {
            popupFailures.push({ status: response.status(), url: response.url() });
          }
        } catch {}
      });
      await popup.waitForLoadState('domcontentloaded', { timeout: 8000 }).catch(function () {});
      await popup.waitForTimeout(500);
      const popupState = await inspect(popup);
      return { method: 'open-app', label: chosenLabel.slice(0, 90), href: href, popupTitle: popupState.title,
        popupBodyChars: popupState.bodyChars, popupControls: popupState.controls,
        popupErrors: popupErrors, popupResourceFailures: popupFailures,
        ok: (popupState.bodyChars >= 18 || popupState.canvases > 0 || popupState.frames > 0) && popupErrors.length === 0 && popupFailures.length === 0 };
    }
    await page.waitForTimeout(200);
    return { method: 'internal-link', label: (chosenLabel || href || '').slice(0, 90), ok: (await inspect(page)).bodyChars >= 10 };
  }
  return { method: 'none', ok: false, error: 'No visible safe control, field, canvas, or internal link.' };
}

const results = [], setupFailures = [];
let browser;
try {
  let mr = null;
  const candidates = [baseUrl];
  if (new URL(baseUrl).hostname === 'stelioswinters.com') candidates.push('https://stelioswinters.github.io/curioid/');
  const probeResults = [];
  for (const candidate of candidates) {
    const response = await fetch(new URL('app-thumbnails/manifest.json', candidate), { cache: 'no-store', headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } });
    probeResults.push(candidate + ' -> HTTP ' + response.status);
    if (response.ok) {
      baseUrl = candidate.replace(/\/?$/, '/');
      mr = response;
      break;
    }
  }
  if (!mr) throw new Error('Could not access a public app manifest: ' + probeResults.join('; '));
  const manifest = await mr.json();
  if (!Array.isArray(manifest) || manifest.length !== 58) throw new Error('Expected 58 app entries; got ' + (Array.isArray(manifest) ? manifest.length : 'non-array'));
  if (new Set(manifest.map(function (a) { return a.id; })).size !== manifest.length) throw new Error('Duplicate app IDs in live manifest');
  browser = await chromium.launch({ headless: true });
  for (let index = 0; index < manifest.length; index++) {
    const app = manifest[index], url = new URL(app.route, baseUrl).toString();
    const context = await browser.newContext({ viewport: { width: 1365, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    const pageErrors = [], localFailures = [], consoleErrors = [];
    page.on('pageerror', function (e) { pageErrors.push(msg(e)); });
    page.on('console', function (m) { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300)); });
    page.on('response', function (r) {
      try {
        const u = new URL(r.url()), b = new URL(baseUrl);
        if (u.origin === b.origin && u.pathname.startsWith(b.pathname) && r.status() >= 400) localFailures.push({ status: r.status(), url: r.url() });
      } catch {}
    });
    page.on('dialog', function (d) { d.dismiss().catch(function () {}); });
    const item = { id: app.id, title: app.title, route: app.route, url: url, httpStatus: null, ok: false, entry: null, interaction: null, diagnostics: [] };
    results.push(item);
    try {
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      item.httpStatus = response ? response.status() : null;
      if (!response || !response.ok()) throw new Error('Route HTTP status ' + item.httpStatus);
      await page.waitForTimeout(app.id === 'duo' ? 2200 : 1100);
      if (app.id === 'duo') await page.locator('#catalog .game-card,.game-card').first().waitFor({ state: 'visible', timeout: 15000 });
      item.entry = await inspect(page);
      if (item.entry.bodyChars < 18 && item.entry.canvases === 0 && item.entry.frames === 0) throw new Error('Empty entry screen: ' + item.entry.bodyChars + ' text chars and no canvas/frame');
      if (item.entry.controls === 0 && item.entry.canvases === 0 && item.entry.frames === 0 && item.entry.svgs === 0 && item.entry.bodyChars < 100) throw new Error('No visible usable interface on entry');
      if (item.entry.brokenLocalImages.length) throw new Error('Broken visible local images: ' + item.entry.brokenLocalImages.join(', '));
      if (app.id === 'duo') {
        item.duoGameCards = await page.locator('.game-card').count();
        if (item.duoGameCards < 1) throw new Error('DUO game catalogue did not render');
      }
      item.interaction = await interact(page);
      if (!item.interaction.ok) throw new Error('First safe interaction failed: ' + (item.interaction.error || item.interaction.label || item.interaction.method));
      if (pageErrors.length) throw new Error('Uncaught JavaScript error: ' + pageErrors[0]);
      if (localFailures.length) throw new Error('Missing local resource: ' + JSON.stringify(localFailures[0]));
      const after = await inspect(page);
      if (after.bodyChars < 10 && after.canvases === 0 && after.frames === 0) throw new Error('App became blank after first interaction');
      item.afterInteraction = { bodyChars: after.bodyChars, controls: after.controls, canvases: after.canvases, url: page.url() };
      item.ok = true;
    } catch (e) {
      item.failure = msg(e);
      item.diagnostics.push.apply(item.diagnostics, pageErrors.map(function (x) { return 'pageerror: ' + x; }));
      item.diagnostics.push.apply(item.diagnostics, localFailures.map(function (x) { return 'resource ' + x.status + ': ' + x.url; }));
      item.diagnostics.push.apply(item.diagnostics, consoleErrors.slice(0, 8).map(function (x) { return 'console: ' + x; }));
      item.screenshot = path.join(out, app.id + '-FAIL.png');
      await page.screenshot({ path: item.screenshot, fullPage: false, animations: 'disabled' }).catch(function () {});
    }
    console.log('[' + String(index + 1).padStart(2, '0') + '/' + manifest.length + '] ' + (item.ok ? 'PASS ' : 'FAIL ') + app.id +
      ' HTTP=' + (item.httpStatus || 'ERR') + ' controls=' + (item.entry ? item.entry.controls : 0) +
      ' action=' + (item.interaction ? item.interaction.method : 'none') + (item.failure ? ' reason=' + item.failure : ''));
    await context.close();
  }
} catch (e) {
  setupFailures.push(msg(e));
  console.error('AUDIT SETUP FAILURE: ' + msg(e));
} finally {
  if (browser) await browser.close();
}
const report = { baseUrl: baseUrl, testedAt: new Date().toISOString(), expectedApps: 58, testedApps: results.length,
  passed: results.filter(function (x) { return x.ok; }).length, failed: results.filter(function (x) { return !x.ok; }).length,
  setupFailures: setupFailures, results: results };
await writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) {
  let summary = '# CURIOID live app-entry audit\n\n- Tested: **' + results.length + ' / 58**\n- Passed: **' + report.passed + '**\n- Failed: **' + report.failed + '**\n- Target: ' + baseUrl + '\n\n';
  summary += '| App | HTTP | Controls | First action | Status |\n|---|---:|---:|---|---|\n';
  results.forEach(function (x) { summary += '| ' + x.title + ' (' + x.id + ') | ' + (x.httpStatus || 'ERR') + ' | ' + (x.entry ? x.entry.controls : 0) + ' | ' + (x.interaction ? x.interaction.method : 'none') + ' | ' + (x.ok ? 'PASS' : 'FAIL') + ' |\n'; });
  if (report.failed) summary += '\n## Failures\n' + results.filter(function (x) { return !x.ok; }).map(function (x) { return '- **' + x.title + '**: ' + x.failure; }).join('\n') + '\n';
  await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
}
console.log('LIVE APP ENTRY AUDIT: ' + report.passed + '/' + report.testedApps + ' passed; ' + report.failed + ' failed.');
if (setupFailures.length || report.failed || report.testedApps !== 58) process.exitCode = 1;
