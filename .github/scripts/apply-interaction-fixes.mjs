#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const homepagePath = path.join(dist, 'homepage.js');
const workerPath = path.join(dist, 'service-worker-current.js');
const interactionSourcePath = path.join(scriptDir, 'assets/interaction-dismissals.js');
const interactionDestinationPath = path.join(dist, 'interaction-dismissals.js');
const toSri = bytes => 'sha384-' + createHash('sha384').update(bytes).digest('base64');

function replaceOnce(source, before, after, label) {
  if (source.includes(after)) return source;
  const matches = source.split(before).length - 1;
  assert.equal(matches, 1, `${label}: expected exactly one matching source block, found ${matches}`);
  return source.replace(before, after);
}

let homepage = await readFile(homepagePath, 'utf8');
if (!homepage.includes('Reopen Settings on the next frame so the selected mode stays visible.')) {
  homepage = replaceOnce(
    homepage,
    `  settingsModeToggle?.setAttribute('aria-checked', String(advanced));\n  document.querySelector('[data-settings-mode-label="basic"]')?.classList.toggle('is-active', !advanced);\n  document.querySelector('[data-settings-mode-label="expert"]')?.classList.toggle('is-active', advanced);`,
    `  if (settingsModeToggle) {\n    settingsModeToggle.setAttribute('aria-checked', String(advanced));\n    settingsModeToggle.setAttribute('aria-label', advanced ? 'Switch to Basic mode' : 'Switch to Expert mode');\n    settingsModeToggle.setAttribute('title', advanced ? 'Switch to Basic mode' : 'Switch to Expert mode');\n    settingsModeToggle.dataset.mode = advanced ? 'expert' : 'basic';\n  }\n  document.documentElement.dataset.curioidMode = advanced ? 'expert' : 'basic';\n  document.querySelector('[data-settings-mode-label="basic"]')?.classList.toggle('is-active', !advanced);\n  document.querySelector('[data-settings-mode-label="expert"]')?.classList.toggle('is-active', advanced);`,
    'synchronize the visible and accessible mode switch',
  );
  homepage = replaceOnce(
    homepage,
    `      window.localStorage.setItem(sharedExperienceLevelKey, savedMode);\n      window.localStorage.setItem(legacyExperienceLevelKey, savedMode);`,
    `      window.localStorage.setItem(sharedExperienceLevelKey, savedMode);\n      window.localStorage.setItem(legacyExperienceLevelKey, savedMode);\n      window.localStorage.setItem(legacyRootExperienceLevelKey, savedMode);`,
    'keep all supported experience preference keys synchronized',
  );
  homepage = replaceOnce(
    homepage,
    `  if (target) {\n    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;`,
    `  document.dispatchEvent(new CustomEvent('curioid:experience-mode-change', {\n    detail: Object.freeze({ mode: homepageMode, advanced }),\n  }));\n\n  if (target) {\n    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;`,
    'notify independent controls when the experience mode changes',
  );
  homepage = replaceOnce(
    homepage,
    `const toggleHomepageMode = () => {\n  setHomepageMode(homepageMode === 'advanced' ? 'basic' : 'advanced');\n  if (settingsMenu?.open) {\n    settingsMenu.open = false;\n    settingsSummary?.focus();\n  }\n};\nsettingsModeToggle?.addEventListener('click', toggleHomepageMode);`,
    `const toggleHomepageMode = (event) => {\n  event?.preventDefault();\n  setHomepageMode(homepageMode === 'advanced' ? 'basic' : 'advanced');\n  // The native details/summary default action can run after this click handler.\n  // Reopen Settings on the next frame so the selected mode stays visible.\n  if (window.__CURIOID_SETTINGS_REOPEN_FRAME__) {\n    cancelAnimationFrame(window.__CURIOID_SETTINGS_REOPEN_FRAME__);\n  }\n  window.__CURIOID_SETTINGS_REOPEN_FRAME__ = requestAnimationFrame(() => {\n    window.__CURIOID_SETTINGS_REOPEN_FRAME__ = 0;\n    if (document.activeElement !== settingsModeToggle) return;\n    if (settingsMenu) settingsMenu.open = true;\n    settingsModeToggle?.focus({ preventScroll: true });\n  });\n};\nsettingsModeToggle?.addEventListener('click', toggleHomepageMode);`,
    'keep Settings open while the user changes Basic/Expert mode',
  );
  await writeFile(homepagePath, homepage, 'utf8');
}

const interactionBytes = await readFile(interactionSourcePath);
await mkdir(path.dirname(interactionDestinationPath), { recursive: true });
await writeFile(interactionDestinationPath, interactionBytes);
const interactionSri = toSri(interactionBytes);
const workerSource = await readFile(workerPath, 'utf8');
const scopeMatch = workerSource.match(/\bSCOPE_PATH\s*=\s*(['"])([^'"]+)\1/);
if (!scopeMatch) throw new Error('Could not determine the live service-worker scope for the interaction controller.');
const scopePath = scopeMatch[2].endsWith('/') ? scopeMatch[2] : scopeMatch[2] + '/';
const interactionUrl = scopePath + 'interaction-dismissals.js';

// Put the controller into every generated document, not only the homepage.
// This also covers a visitor's first navigation directly to an app/game route,
// before any service worker has had a chance to take control of the origin.
const interactionTag = '<script defer src="' + interactionUrl + '" integrity="' + interactionSri + '" crossorigin="anonymous"></script>';
const htmlFiles = [];
async function collectHtml(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) await collectHtml(absolute);
    else if (entry.isFile() && /\.html?$/i.test(entry.name)) htmlFiles.push(absolute);
  }
}
await collectHtml(dist);
let htmlDocumentsUpdated = 0;
for (const htmlPath of htmlFiles) {
  let html = await readFile(htmlPath, 'utf8');
  const existing = html.match(/<script\b[^>]*src=["'][^"']*interaction-dismissals\.js["'][^>]*>/i);
  if (existing) {
    if (!existing[0].includes('src="' + interactionUrl + '"') ||
        !existing[0].includes('integrity="' + interactionSri + '"') ||
        !/crossorigin=["']anonymous["']/i.test(existing[0])) {
      html = html.replace(existing[0], interactionTag);
      await writeFile(htmlPath, html, 'utf8');
      htmlDocumentsUpdated += 1;
    }
    continue;
  }
  assert.match(html, /<\/body\s*>/i, 'HTML document has no closing body tag for the interaction controller: ' + path.relative(dist, htmlPath));
  html = html.replace(/<\/body\s*>/i, interactionTag + '</body>');
  await writeFile(htmlPath, html, 'utf8');
  htmlDocumentsUpdated += 1;
}
let worker = workerSource;
if (!worker.includes('async function enhanceNavigationResponse(response)')) {
  const cacheMatch = worker.match(/const CACHE_NAME\s*=\s*(['"`])curioid-v2-runtime-shell-([^'"`]+)\1;/);
  if (!cacheMatch) throw new Error('Could not identify the versioned CURIOID service-worker cache.');
  const oldCache = 'curioid-v2-runtime-shell-' + cacheMatch[2];
  const nextCache = 'curioid-v2-runtime-shell-' +
    createHash('sha256').update(worker).update(interactionBytes).digest('hex').slice(0, 16);
  worker = worker.replace(cacheMatch[0], "const CACHE_NAME = '" + nextCache + "';");
  const obsoletePattern = /const OBSOLETE_CACHE_NAMES\s*=\s*new Set\(\[([\s\S]*?)\]\);/;
  const obsoleteMatch = worker.match(obsoletePattern);
  if (!obsoleteMatch) throw new Error('Could not identify the obsolete service-worker cache list.');
  if (!obsoleteMatch[1].includes("'" + oldCache + "'") && !obsoleteMatch[1].includes('"' + oldCache + '"')) {
    worker = worker.replace(obsoletePattern, (whole, entries) =>
      "const OBSOLETE_CACHE_NAMES = new Set([\n  '" + oldCache + "'," + entries + ']);'
    );
  }
  const interactionPrecacheEntry = "SCOPE_PATH + 'interaction-dismissals.js'";
  const shellAssetsMatch = worker.match(/const SHELL_ASSETS\s*=\s*\[([\s\S]*?)\];/);
  if (!shellAssetsMatch) throw new Error('Could not identify the offline SHELL_ASSETS precache array.');
  if (!shellAssetsMatch[1].includes("interaction-dismissals.js")) {
    const currentArrayBody = shellAssetsMatch[1].trimEnd();
    const separator = currentArrayBody.trimEnd().endsWith(',') ? '\n  ' : ',\n  ';
    const nextArrayBody = currentArrayBody + separator + interactionPrecacheEntry + ',';
    worker = replaceOnce(
      worker,
      shellAssetsMatch[0],
      shellAssetsMatch[0].replace(shellAssetsMatch[1], nextArrayBody + '\n'),
      'precache the shared dismissal controller in SHELL_ASSETS',
    );
  }
  worker = replaceOnce(
    worker,
    `async function cacheSafeAsset(cache, asset) {`,
    `async function enhanceNavigationResponse(response) {\n  if (!response?.ok || !String(response.headers.get('Content-Type') || '').toLowerCase().includes('text/html')) return response;\n  const html = await response.text();\n  const headers = new Headers(response.headers);\n  for (const name of ['Content-Length', 'Content-Encoding', 'ETag', 'Content-MD5', 'Content-Range', 'Accept-Ranges']) headers.delete(name);\n  if (html.includes('${interactionUrl}')) {\n    return new Response(html, { status: response.status, statusText: response.statusText, headers });\n  }\n  const script = '<script defer src="${interactionUrl}" integrity="${interactionSri}" crossorigin="anonymous"></script>';\n  const enhanced = /<\\/body\\s*>/i.test(html)\n    ? html.replace(/<\\/body\\s*>/i, script + '</body>')\n    : html + script;\n  return new Response(enhanced, { status: response.status, statusText: response.statusText, headers });\n}\n\nasync function cacheSafeAsset(cache, asset) {`,
    'add the site-wide HTML interaction layer',
  );
  worker = replaceOnce(
    worker,
    `      return response;\n    } catch (error) {\n      const cached = await cache.match(request);\n      if (cached) {\n        event.waitUntil(storeWithinBudget(cache, request, cached).catch(() => false));\n        return cached;\n      }\n      if (request.mode === 'navigate') {\n        const shell = await cache.match(SCOPE_PATH);\n        if (shell) return shell;\n      }`,
    `      return request.mode === 'navigate' ? await enhanceNavigationResponse(response) : response;\n    } catch (error) {\n      const cached = await cache.match(request);\n      if (cached) {\n        event.waitUntil(storeWithinBudget(cache, request, cached).catch(() => false));\n        return request.mode === 'navigate' ? await enhanceNavigationResponse(cached) : cached;\n      }\n      if (request.mode === 'navigate') {\n        const shell = await cache.match(SCOPE_PATH);\n        if (shell) return await enhanceNavigationResponse(shell);\n      }`,
    'inject the shared layer for online and offline page navigations',
  );
  await writeFile(workerPath, worker, 'utf8');
}
worker = await readFile(workerPath, 'utf8');

assert.ok(worker.includes(interactionSri), 'Service worker does not contain the exact interaction-script SRI.');
assert.ok(worker.includes("return request.mode === 'navigate' ? await enhanceNavigationResponse(response) : response;"), 'Navigation responses are not transformed.');
assert.ok(worker.includes("event.waitUntil(storeWithinBudget(cache, request, response).catch(() => false));"), 'Original network HTML must remain the cached offline response.');

console.log(JSON.stringify({
  homepage: 'Basic/Expert state now updates in place and Settings remains open',
  globalDismissals: 'shared controller injected into every HTML document, plus service-worker navigation safety net',
  htmlDocumentsUpdated,
  offlineShell: 'r4 retired; r5 precaches the shared controller',
  interactionScriptBytes: interactionBytes.length,
  interactionScriptSri: interactionSri,
}));
