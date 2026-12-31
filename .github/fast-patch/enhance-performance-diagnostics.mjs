#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { applyDeepDiagnosticCoverage, patchWorkerRegistrationRelease } from './deep-health-diagnostics.mjs';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const healthPath = path.join(dist, 'runtime/diagnostics/health-check.js');
const panelPath = path.join(dist, 'site-control-panel.js');
const workerPath = path.join(dist, 'service-worker-current.js');
// Fast-lane patch contract: preserve the warning thresholds and expose causal evidence only.
const marker = 'CURIOID_PERFORMANCE_ATTRIBUTION_V1';
const imageDiagnosticsMarker = 'CURIOID_IMAGE_DECODE_DIAGNOSTICS_V1';

function replaceBlock(source, start, end, replacement, label) {
  const from = source.indexOf(start);
  if (from < 0) throw new Error(label + ': start anchor not found.');
  const finish = source.indexOf(end, from + start.length);
  if (finish < 0) throw new Error(label + ': end anchor not found.');
  if (source.indexOf(start, from + start.length) >= 0) throw new Error(label + ': start anchor is not unique.');
  return source.slice(0, from) + replacement + source.slice(finish + end.length);
}
function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}
function sri(bytes, algorithm = 'sha384') {
  return algorithm + '-' + crypto.createHash(algorithm).update(bytes).digest('base64');
}
function inside(root, file) {
  return file !== root && file.startsWith(root + path.sep);
}
async function refreshHtmlIntegrity() {
  const pages = [];
  async function walk(directory, relative = '') {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      const rel = path.posix.join(relative, entry.name);
      if (entry.isDirectory()) await walk(absolute, rel);
      else if (entry.isFile() && /\.html?$/i.test(entry.name)) pages.push({ absolute, relative: rel });
    }
  }
  await walk(dist);
  let integrityUpdates = 0;
  let imageDecodeHints = 0;
  for (const page of pages) {
    const original = await fs.readFile(page.absolute, 'utf8');
    const normalized = original.replace(/<\/(script|style)\s+decoding\s*=\s*(["'])async\2\s*>/gi, (_match, tag) => '</' + tag + '>');
    if (/<\/(?:script|style)\s+[^>]+>/i.test(normalized)) {
      throw new Error('Unsupported script/style end-tag attributes in ' + page.relative + '; refusing to emit malformed HTML.');
    }
    const prepared = normalized.replace(/<script\b[\s\S]*?<\/script\s*>|<style\b[\s\S]*?<\/style\s*>|<img\b[^>]*>/gi, tag => {
      if (!/^<img\b/i.test(tag)) return tag;
      if (/\bdecoding\s*=/i.test(tag) || /\bloading\s*=\s*(["'])eager\1/i.test(tag)) return tag;
      imageDecodeHints += 1;
      return tag.replace(/\s*\/?>$/, ending => ' decoding="async"' + ending);
    });
    const pageDirectory = path.posix.dirname('/' + page.relative) + '/';
    const tags = [...prepared.matchAll(/<(?:script|link|img|audio|video|source)\b[^>]*>/gi)];
    let updated = '';
    let cursor = 0;
    for (const match of tags) {
      updated += prepared.slice(cursor, match.index);
      let tag = match[0];
      const integrity = tag.match(/\bintegrity\s*=\s*(["'])(.*?)\1/i);
      const source = tag.match(/\b(?:src|href)\s*=\s*(["'])(.*?)\1/i);
      if (integrity && source) {
        const url = new URL(source[2].trim(), 'https://curioid.invalid' + pageDirectory);
        if (url.origin === 'https://curioid.invalid') {
          const assetPath = path.resolve(dist, '.' + decodeURIComponent(url.pathname));
          if (inside(dist, assetPath)) {
            try {
              const bytes = await fs.readFile(assetPath);
              const algorithms = [...new Set(integrity[2].trim().split(/\s+/)
                .map(token => token.split('-', 1)[0])
                .filter(name => ['sha256', 'sha384', 'sha512'].includes(name)))];
              if (algorithms.length) {
                const next = algorithms.map(name => sri(bytes, name)).join(' ');
                if (next !== integrity[2]) {
                  tag = tag.replace(integrity[0], 'integrity=' + integrity[1] + next + integrity[1]);
                  integrityUpdates += 1;
                }
              }
            } catch (error) {
              if (error?.code !== 'ENOENT') throw error;
            }
          }
        }
      }
      updated += tag;
      cursor = match.index + match[0].length;
    }
    updated += prepared.slice(cursor);
    if (updated !== original) await fs.writeFile(page.absolute, updated);
  }
  return { integrityUpdates, imageDecodeHints };
}

function applyResultBatching(source) {
  const marker = 'CURIOID_DIAGNOSTICS_BATCHING_V1';
  if (source.includes(marker)) return source;
  const registry = "    const resultGroupNodes = new Map();";
  if (source.split(registry).length - 1 !== 1) throw new Error('Expected one Health Check result-group registry.');
  source = source.replace(registry, registry + "\n    let deferResultRows = false;\n    const deferredResultRows = [];\n    let checksSinceYield = 0;");
  const signature = "    function addRow(rows, label, result) {";
  const renderFunction = String.raw`    function renderResultRows(batch) {
      if (!results || !batch.length) return;
      const fragment = document.createDocumentFragment();
      for (const row of batch) {
        let group = resultGroupNodes.get(row.group);
        if (!group) {
          const item = document.createElement('li'); item.className = 'health-result-group';
          const disclosure = document.createElement('details');
          const heading = document.createElement('summary');
          const label = document.createElement('b'); label.textContent = row.group;
          const counts = document.createElement('span'); counts.className = 'health-result-counts';
          const nested = document.createElement('ul'); nested.className = 'health-result-items';
          heading.append(label, counts); disclosure.append(heading, nested); item.append(disclosure); fragment.append(item);
          group = { disclosure, nested, counts, passed: 0, warnings: 0, failures: 0 };
          resultGroupNodes.set(row.group, group);
        }
        if (row.ok) group.passed++; else if (row.warning) group.warnings++; else group.failures++;
        group.counts.textContent = group.passed + ' passed · ' + group.warnings + ' warnings · ' + group.failures + ' issues';
        if (!row.ok && !row.warning) group.disclosure.open = true;
        const item = document.createElement('li'); item.dataset.state = row.ok ? 'ok' : row.warning ? 'warning' : 'error';
        const title = document.createElement('b'); title.textContent = row.label;
        const description = document.createElement('span'); description.textContent = row.detail;
        item.append(title, description); group.nested.append(item);
      }
      results.append(fragment);
    }`;
  if (source.split(signature).length - 1 !== 1) throw new Error('Expected one Health Check addRow function.');
  source = source.replace(signature, renderFunction + "\n" + signature);
  const oldRender = String.raw`      if (results) {
        let group = resultGroupNodes.get(row.group);
        if (!group) {
          const item = document.createElement('li'); item.className = 'health-result-group';
          const disclosure = document.createElement('details');
          const heading = document.createElement('summary');
          const label = document.createElement('b'); label.textContent = row.group;
          const counts = document.createElement('span'); counts.className = 'health-result-counts';
          const nested = document.createElement('ul'); nested.className = 'health-result-items';
          heading.append(label, counts); disclosure.append(heading, nested); item.append(disclosure); results.append(item);
          group = { disclosure, nested, counts, passed: 0, warnings: 0, failures: 0 };
          resultGroupNodes.set(row.group, group);
        }
        if (row.ok) group.passed++; else if (row.warning) group.warnings++; else group.failures++;
        group.counts.textContent = group.passed + ' passed · ' + group.warnings + ' warnings · ' + group.failures + ' issues';
        if (!row.ok && !row.warning) group.disclosure.open = true;
        const item = document.createElement('li'); item.dataset.state = row.ok ? 'ok' : row.warning ? 'warning' : 'error';
        const title = document.createElement('b'); title.textContent = row.label;
        const description = document.createElement('span'); description.textContent = row.detail;
        item.append(title, description); group.nested.append(item);
      }`;
  const newRender = String.raw`      if (results) {
        if (deferResultRows) deferredResultRows.push(row);
        else renderResultRows([row]);
      }`;
  if (source.split(oldRender).length - 1 !== 1) throw new Error('Expected one grouped result rendering block.');
  source = source.replace(oldRender, newRender);
  const oldStatus = "      if (status) status.textContent = " + String.fromCharCode(96) + "Running diagnostics · \${rows.length} checks completed…" + String.fromCharCode(96) + ";";
  const newStatus = "      if (status && (!deferResultRows || deferredResultRows.length % 12 === 0)) status.textContent = 'Running diagnostics · ' + rows.length + ' checks completed…';";
  if (source.split(oldStatus).length - 1 !== 1) throw new Error('Expected one diagnostic progress status update.');
  source = source.replace(oldStatus, newStatus);
  const reset = "      const rows = [];\n      const assetsChecked = [];";
  if (source.split(reset).length - 1 !== 1) throw new Error('Expected one runSuite row initialization.');
  source = source.replace(reset, reset + "\n      deferResultRows = true;\n      deferredResultRows.length = 0;\n      checksSinceYield = 0;");
  const oldPromise = "      runPromise = runSuite().finally(() => { runPromise = null; });";
  const newPromise = String.raw`      runPromise = runSuite().finally(() => {
        flushDeferredResultRows();
        deferResultRows = false;
        checksSinceYield = 0;
        runPromise = null;
      });`;
  if (source.split(oldPromise).length - 1 !== 1) throw new Error('Expected one runSafe promise cleanup.');
  source = source.replace(oldPromise, newPromise);
  const runEnd = String.raw`        } catch (error) {
          add(rows, label, false, safeError(error), false, group);
          return { ok: false, error };
        }
      };`;
  const runEndNext = String.raw`        } catch (error) {
          add(rows, label, false, safeError(error), false, group);
          return { ok: false, error };
        } finally {
          if (deferResultRows && ++checksSinceYield >= 12) {
            checksSinceYield = 0;
            if (status) status.textContent = 'Running diagnostics · ' + rows.length + ' checks completed…';
            await new Promise(resolve => requestAnimationFrame(() => window.setTimeout(resolve, 0)));
          }
        }
      };`;
  if (source.split(runEnd).length - 1 !== 1) throw new Error('Expected one run() error-handling block.');
  source = source.replace(runEnd, runEndNext);
  const summaryAnchor = "      const passed = rows.filter(row => row.ok).length;";
  if (source.split(summaryAnchor).length - 1 !== 1) throw new Error('Expected one summary calculation.');
  source = source.replace(summaryAnchor, "      flushDeferredResultRows();\n      deferResultRows = false;\n" + summaryAnchor);
  const flushFunction = String.raw`    function flushDeferredResultRows() {
      if (!deferredResultRows.length) return;
      const pending = deferredResultRows.splice(0);
      renderResultRows(pending);
    }

`;
  const runSafeAnchor = "    async function runSafe() {";
  if (source.split(runSafeAnchor).length - 1 !== 1) throw new Error('Expected one runSafe function.');
  source = source.replace(runSafeAnchor, flushFunction + runSafeAnchor);
  return '/* ' + marker + ' */\n' + source;
}

function applyFrameClassification(source) {
  const marker = 'CURIOID_PERFORMANCE_FRAME_CLASSIFICATION_V1';
  const provenanceMarker = 'CURIOID_PERFORMANCE_PROVENANCE_CLASSIFICATION_V1';
  if (source.includes(provenanceMarker)) return source;

  const oldFrames = "        const longFrames = frameEntries.filter(item => item.duration >= 50).sort((a,b) => b.duration - a.duration);";
  const newFrames = oldFrames + "\n" +
    "        const scriptBlockingFrames = longFrames.filter(frame => Number(frame.blockingDuration || 0) >= 50);\n" +
    "        const renderingHeavyFrames = longFrames.length - scriptBlockingFrames.length;\n" +
    "        const forcedLayoutMs = longFrames.reduce((sum, frame) => sum + Array.from(frame.scripts || []).reduce((value, script) => value + (Number(script.forcedStyleAndLayoutDuration) || 0), 0), 0);\n" +
    "        const performanceSitePath = new URL(deployment, location.href).pathname.replace(/\\/?$/, '/');\n" +
    "        const classifyPerformanceScript = script => {\n" +
    "          const invoker = String(script?.invoker || '');\n" +
    "          const inferredUrl = invoker.split('src=')[1]?.split(' ')[0]?.replaceAll(String.fromCharCode(34), '').replaceAll(String.fromCharCode(39), '');\n" +
    "          const rawUrl = String(script?.sourceURL || inferredUrl || '').trim();\n" +
    "          if (!rawUrl) return 'unattributed';\n" +
    "          try {\n" +
    "            const url = new URL(rawUrl, location.href);\n" +
    "            if (url.origin !== location.origin) return 'external';\n" +
    "            if (url.pathname.startsWith('/cdn-cgi/')) return 'edge';\n" +
    "            if (url.pathname === performanceSitePath.replace(/\\/$/, '') || url.pathname.startsWith(performanceSitePath)) return 'site';\n" +
    "            return 'same-origin-outside-site';\n" +
    "          } catch { return 'unattributed'; }\n" +
    "        };\n" +
    "        const frameProvenance = frame => {\n" +
    "          const totals = new Map();\n" +
    "          for (const script of Array.from(frame.scripts || [])) {\n" +
    "            const kind = classifyPerformanceScript(script);\n" +
    "            totals.set(kind, (totals.get(kind) || 0) + (Number(script.duration) || 0));\n" +
    "          }\n" +
    "          if (!totals.size) return 'unattributed';\n" +
    "          return [...totals].sort((a, b) => b[1] - a[1])[0][0];\n" +
    "        };\n" +
    "        const countBlockingFrames = kind => scriptBlockingFrames.filter(frame => frameProvenance(frame) === kind).length;\n" +
    "        const siteScriptBlockingFrames = countBlockingFrames('site');\n" +
    "        const edgeInjectedBlockingFrames = countBlockingFrames('edge');\n" +
    "        const externalScriptBlockingFrames = countBlockingFrames('external');\n" +
    "        const outsideSiteBlockingFrames = countBlockingFrames('same-origin-outside-site');\n" +
    "        const unattributedScriptBlockingFrames = countBlockingFrames('unattributed');\n" +
    "        const siteForcedLayoutMs = longFrames.reduce((sum, frame) => sum + Array.from(frame.scripts || []).reduce((value, script) => value + (classifyPerformanceScript(script) === 'site' ? (Number(script.forcedStyleAndLayoutDuration) || 0) : 0), 0), 0);";
  if (source.split(oldFrames).length - 1 !== 1) throw new Error('Expected one long-animation-frame classifier anchor.');
  source = source.replace(oldFrames, newFrames);

  const oldScripts =
    "            const source = script.sourceURL ? safePath(script.sourceURL) || '[external script]' : '[source unavailable]';\n" +
    "            const name = clampText(script.sourceFunctionName || script.invoker || 'anonymous', 70);";
  const newScripts =
    "            const invoker = String(script.invoker || '');\n" +
    "            const inferredUrl = invoker.split('src=')[1]?.split(' ')[0]?.replaceAll(String.fromCharCode(34), '').replaceAll(String.fromCharCode(39), '');\n" +
    "            const source = script.sourceURL ? safePath(script.sourceURL) || '[external script]' : inferredUrl ? safePath(inferredUrl) || '[external script]' : '[source unavailable]';\n" +
    "            const name = clampText(script.sourceFunctionName || (inferredUrl ? 'script evaluation' : invoker || 'anonymous'), 70);";
  if (source.split(oldScripts).length - 1 !== 1) throw new Error('Expected one long-frame script attribution block.');
  source = source.replace(oldScripts, newScripts);

  const oldWarning = "        if (scriptBlockingFrames.length) warnings.push(scriptBlockingFrames.length + ' long animation frame(s) with >=50 ms main-thread blocking');\n" +
    "        if (forcedLayoutMs >= 50) warnings.push('forced style/layout activity exceeds 50 ms');";
  const newWarning = "        if (siteScriptBlockingFrames.length) warnings.push(siteScriptBlockingFrames + ' first-party CURIOID long animation frame(s) with >=50 ms main-thread blocking');\n" +
    "        if (siteForcedLayoutMs >= 50) warnings.push('first-party CURIOID forced style/layout activity exceeds 50 ms');";
  if (source.split(oldWarning).length - 1 !== 1) throw new Error('Expected one performance warning classifier block.');
  source = source.replace(oldWarning, newWarning);

  const oldDetail = "          '; long animation frames=' + longFrames.length + '; attribution=' + (frameDetails.join(' | ') || 'none observed') +";
  const newDetail = "          '; long animation frames=' + longFrames.length + ' (' + scriptBlockingFrames.length + ' with >=50 ms main-thread blocking; ' + siteScriptBlockingFrames + ' first-party CURIOID blocking; ' + edgeInjectedBlockingFrames + ' Cloudflare edge-injected; ' + externalScriptBlockingFrames + ' external; ' + outsideSiteBlockingFrames + ' same-origin outside site scope; ' + unattributedScriptBlockingFrames + ' unattributed; ' + renderingHeavyFrames + ' with <50 ms blocking; ' + Math.round(forcedLayoutMs) + ' ms all-origin forced layout; ' + Math.round(siteForcedLayoutMs) + ' ms CURIOID forced layout); attribution=' + (frameDetails.join(' | ') || 'none observed') +";
  if (source.split(oldDetail).length - 1 !== 1) throw new Error('Expected one long-frame diagnostic detail line.');
  source = source.replace(oldDetail, newDetail);

  const oldEvidence = "        window.__CURIOID_HEALTH_V2_PERFORMANCE_EVIDENCE = { lcpMs:lcp, lcpTarget, lcpAsset, cls, shiftSources, interactionP75Ms:p75, slowInteractions, longFrames:longFrames.length, scriptBlockingFrames:scriptBlockingFrames.length, renderingHeavyFrames, forcedLayoutMs, frameDetails };";
  const newEvidence = "        window.__CURIOID_HEALTH_V2_PERFORMANCE_EVIDENCE = { lcpMs:lcp, lcpTarget, lcpAsset, cls, shiftSources, interactionP75Ms:p75, slowInteractions, longFrames:longFrames.length, scriptBlockingFrames:scriptBlockingFrames.length, siteScriptBlockingFrames, edgeInjectedBlockingFrames, externalScriptBlockingFrames, outsideSiteBlockingFrames, unattributedScriptBlockingFrames, renderingHeavyFrames, forcedLayoutMs, siteForcedLayoutMs, frameDetails };";
  if (source.split(oldEvidence).length - 1 !== 1) throw new Error('Expected one performance evidence export.');
  source = source.replace(oldEvidence, newEvidence);

  return '/* ' + marker + ' */\n/* ' + provenanceMarker + ' */\n' + source;
}

async function main() {
  let health = await fs.readFile(healthPath, 'utf8');
  health = applyResultBatching(health);
  health = applyDeepDiagnosticCoverage(health);
  let patched = false;
  const imagePaintAnchor = "      await run('Current-session paint and interaction signals', () => {";
      const imageCheck = [
        "      await run('Image decode and layout stability', () => {",
        "        const images = [...document.images];",
        "        const eligible = images.filter(image => image.getAttribute('loading') !== 'eager');",
        "        const notAsync = eligible.filter(image => image.getAttribute('decoding') !== 'async');",
        "        const missingDimensions = images.filter(image => !(Number(image.getAttribute('width')) > 0 && Number(image.getAttribute('height')) > 0));",
        "        const loadedBroken = images.filter(image => image.currentSrc && image.complete && image.naturalWidth === 0);",
        "        const lazy = images.filter(image => image.getAttribute('loading') === 'lazy').length;",
        "        const attributedImageShifts = RENDER_SIGNALS.layout.filter(entry => !entry.hadRecentInput).flatMap(entry => Array.from(entry.sources || []).map(source => source.node).filter(Boolean)).filter(node => node.tagName === 'IMG' || Boolean(node.querySelector?.('img'))).length;",
        "        const detail = images.length + ' image(s); ' + lazy + ' explicitly lazy-loaded; ' + (eligible.length - notAsync.length) + '/' + eligible.length + ' non-eager images request async decoding; ' + missingDimensions.length + ' lack explicit width/height attributes (advisory only); ' + attributedImageShifts + ' layout-shift source(s) involve an image; ' + loadedBroken.length + ' completed image loads are confirmed broken. Missing dimensions alone do not prove layout instability: intrinsic sizing, CSS aspect-ratio and wrappers may reserve space. Decode policy is a hint, not a correctness requirement.';",
        "        return { ok:loadedBroken.length===0, warning:loadedBroken.length>0, detail };",
        "      }, 'Performance');",
        ""
      ].join('\n');
  if (!health.includes(imageDiagnosticsMarker)) {
    if (!health.includes("await run('Image decode and layout stability'")) {
      const imageInsert = health.indexOf(imagePaintAnchor);
      if (imageInsert < 0 || health.indexOf(imagePaintAnchor, imageInsert + imagePaintAnchor.length) >= 0) {
        throw new Error('Could not locate a unique image diagnostics insertion point.');
      }
      health = health.slice(0, imageInsert) + '/* ' + imageDiagnosticsMarker + ' */\n' + imageCheck + '\n' + health.slice(imageInsert);
    } else {
      const imageRunAnchor = "await run('Image decode and layout stability'";
      const imageRunIndex = health.indexOf(imageRunAnchor);
      if (imageRunIndex < 0) throw new Error('Image decode diagnostic exists in an unexpected format; could not pin its version marker.');
      const lineStart = health.lastIndexOf(String.fromCharCode(10), imageRunIndex) + 1;
      const indentation = health.slice(lineStart, imageRunIndex);
      health = health.slice(0, lineStart) + indentation + '/* ' + imageDiagnosticsMarker + ' */' + String.fromCharCode(10) + health.slice(lineStart);
    }
    patched = true;
  }
  if (!health.includes(marker)) {
    const paintStart = imagePaintAnchor;
    const paintEnd = "      }, 'Performance');";
    const paintBlock = [
      "      await run('Current-session paint and interaction signals', () => {",
      "        const lcpEntries = RENDER_SIGNALS.lcp.filter(item => item.startTime < started);",
      "        const layoutEntries = RENDER_SIGNALS.layout.filter(item => item.startTime < started);",
      "        const eventEntries = RENDER_SIGNALS.events.filter(item => item.startTime < started);",
      "        const frameEntries = RENDER_SIGNALS.frames.filter(item => item.startTime < started);",
      "        const lcp = lcpEntries.length ? Math.max(...lcpEntries.map(item => item.startTime || 0)) : null;",
      "        const clsEntries = layoutEntries.filter(item => !item.hadRecentInput);",
      "        const cls = clsEntries.reduce((sum, item) => sum + (item.value || 0), 0);",
      "        const durations = eventEntries.filter(item => item.interactionId > 0 && Number.isFinite(item.duration)).map(item => item.duration).sort((a,b) => a-b);",
      "        const p75 = durations.length ? durations[Math.min(durations.length - 1, Math.ceil(durations.length * .75) - 1)] : null;",
      "        const longFrames = frameEntries.filter(item => item.duration >= 50).sort((a,b) => b.duration - a.duration);",
      "        const describeNode = node => {",
      "          if (!node || !node.tagName) return 'target unavailable';",
      "          const tag = String(node.tagName).toLowerCase();",
      "          const id = typeof node.id === 'string' && node.id ? '#' + clampText(node.id, 60) : '';",
      "          const classes = typeof node.className === 'string' ? node.className.trim().split(/\\s+/).filter(Boolean).slice(0,2).map(name => '.' + clampText(name, 32)).join('') : '';",
      "          return (tag + id + classes).slice(0, 130);",
      "        };",
      "        const latestLcp = lcpEntries.slice().sort((a,b) => b.startTime - a.startTime)[0];",
      "        const lcpTarget = latestLcp ? describeNode(latestLcp.element) : 'not sampled';",
      "        const lcpAsset = latestLcp?.url ? safePath(latestLcp.url) || '[external asset]' : '';",
      "        const shiftSources = clsEntries.flatMap(item => Array.from(item.sources || []).map(source => describeNode(source.node))).filter(Boolean).slice(0,6);",
      "        const slowInteractions = eventEntries.filter(item => item.interactionId > 0 && Number.isFinite(item.duration)).sort((a,b) => b.duration - a.duration).slice(0,4).map(item =>",
      "          (item.name || 'event') + ' ' + Math.round(item.duration) + ' ms on ' + describeNode(item.target));",
      "        const frameDetails = longFrames.slice(0,4).map((frame,index) => {",
      "          const scripts = Array.from(frame.scripts || []).sort((a,b) => (b.duration || 0) - (a.duration || 0)).slice(0,3);",
      "          const scriptDetails = scripts.map(script => {",
      "            const source = script.sourceURL ? safePath(script.sourceURL) || '[external script]' : '[source unavailable]';",
      "            const name = clampText(script.sourceFunctionName || script.invoker || 'anonymous', 70);",
      "            const forced = Number(script.forcedStyleAndLayoutDuration) || 0;",
      "            return source + '::' + name + ' ' + Math.round(script.duration || 0) + ' ms' + (forced ? ' (' + Math.round(forced) + ' ms forced layout)' : '');",
      "          });",
      "          return 'frame ' + (index + 1) + ' at ' + Math.round(frame.startTime || 0) + ' ms: ' + Math.round(frame.duration) + ' ms total, ' + Math.round(frame.blockingDuration || 0) + ' ms blocking; ' + (scriptDetails.join(' | ') || 'script attribution not exposed by this browser');",
      "        });",
      "        const warnings = [];",
      "        if (lcp !== null && lcp > 2500) warnings.push('LCP sample exceeds 2.5 s');",
      "        if (cls > .1) warnings.push('CLS sample exceeds 0.1');",
      "        if (p75 !== null && p75 > 200) warnings.push('interaction p75 exceeds 200 ms');",
      "        if (scriptBlockingFrames.length) warnings.push(scriptBlockingFrames.length + ' long animation frame(s) with >=50 ms main-thread blocking');",
      "        if (forcedLayoutMs >= 50) warnings.push('forced style/layout activity exceeds 50 ms');",
      "        const sampled = lcp !== null || layoutEntries.length > 0 || p75 !== null || frameEntries.length > 0;",
      "        const detail = 'Current-session only, not field Web Vitals: LCP=' + (lcp === null ? 'not sampled' : Math.round(lcp) + ' ms') +",
      "          '; LCP element=' + lcpTarget + (lcpAsset ? ' (' + lcpAsset + ')' : '') +",
      "          '; CLS=' + cls.toFixed(3) + ' from ' + clsEntries.length + ' shift(s); affected elements=' + (shiftSources.join(', ') || 'none exposed') +",
      "          '; interaction p75=' + (p75 === null ? 'not sampled' : Math.round(p75) + ' ms') + ' across ' + durations.length + ' events; slowest=' + (slowInteractions.join(' | ') || 'no interaction targets exposed') +",
      "          '; long animation frames=' + longFrames.length + '; attribution=' + (frameDetails.join(' | ') || 'none observed') +",
      "          '. ' + (warnings.join('; ') || 'No threshold candidates in this sample.');",
      "        window.__CURIOID_HEALTH_V2_PERFORMANCE_EVIDENCE = { lcpMs:lcp, lcpTarget, lcpAsset, cls, shiftSources, interactionP75Ms:p75, slowInteractions, longFrames:longFrames.length, frameDetails };",
      "        return { ok: sampled && warnings.length === 0, warning: !sampled || warnings.length > 0, detail };",
      "      }, 'Performance');"
    ].join('\n');
    health = replaceBlock(health, paintStart, paintEnd, paintBlock, 'paint and interaction attribution');

    const duplicateStart = "      await run('Resource transfer and duplicate-load budget', () => {";
    const duplicateEnd = "      }, 'Performance');";
    const duplicateBlock = [
      "      await run('Resource transfer and duplicate-load budget', () => {",
      "        const entries = resources.filter(item => item.name && item.startTime >= 0);",
      "        const transfer = entries.reduce((sum,item) => sum + (item.transferSize || 0),0);",
      "        const slow = entries.filter(item => item.duration > 1500);",
      "        /* CURIOID_HEALTH_RESOURCE_DUPLICATE_EXEMPTIONS_V1 */",
      "        const duplicateCandidates = entries.filter(item => { try { const url = new URL(item.name, location.href); return !(url.pathname.endsWith('/runtime/diagnostics/health-check.js') && item.initiatorType === 'fetch'); } catch { return true; } });",
      "        const intentionalIntegrityReads = entries.length - duplicateCandidates.length;",
      "        const counts = new Map();",
      "        for (const item of duplicateCandidates) counts.set(item.name,(counts.get(item.name)||0)+1);",
      "        const repeatedGroups = [...counts].filter(([,count]) => count > 1).map(([name,count]) => ({name,path:safePath(name),count}));",
      "        const repeatedEvidence = repeatedGroups.map(group => {",
      "          const matching = duplicateCandidates.filter(item => item.name === group.name);",
      "          const repeated = matching.slice(1);",
      "          const bodyTransfers = repeated.filter(item => Number(item.transferSize) > 512 && Number(item.encodedBodySize) > 512 && Number(item.decodedBodySize) > 512);",
      "          const cachedOrRevalidated = repeated.filter(item => !(Number(item.transferSize) > 512 && Number(item.encodedBodySize) > 512 && Number(item.decodedBodySize) > 512));",
      "          const initiators = [...new Set(matching.map(item => item.initiatorType || 'unknown'))];",
      "          const encoded = matching.reduce((sum,item) => sum + (Number(item.encodedBodySize) || 0),0);",
      "          const repeatedTransfer = repeated.reduce((sum,item) => sum + (Number(item.transferSize) || 0),0);",
      "          const elapsed = matching.reduce((sum,item) => sum + (Number(item.duration) || 0),0);",
      "          return {...group, initiators, encodedBytes:encoded, repeatedTransferBytes:repeatedTransfer, bodyTransferCount:bodyTransfers.length, cachedOrRevalidatedCount:cachedOrRevalidated.length, elapsedMs:Math.round(elapsed)};",
      "        });",
      "        const duplicates = repeatedEvidence.filter(item => item.bodyTransferCount > 0);",
      "        const cachedOnlyRepeats = repeatedEvidence.filter(item => item.bodyTransferCount === 0);",
      "        const warnings = [];",
      "        if (transfer > 5 * 1024 * 1024) warnings.push('initial measurable transfer exceeds 5 MB');",
      "        if (slow.length) warnings.push(slow.length + ' resource(s) exceed 1.5 s');",
      "        if (duplicates.length) warnings.push(duplicates.length + ' URL(s) repeated with a non-trivial response body');",
      "        const duplicateDetails = duplicates.slice(0,8).map(group => (group.path || '[resource]') + ' x' + group.count + ' via ' + group.initiators.join('/') + '; repeated body downloads ' + group.bodyTransferCount + '; encoded ' + formatBytes(group.encodedBytes) + '; repeated transfer ' + formatBytes(group.repeatedTransferBytes) + '; summed duration ' + group.elapsedMs + ' ms');",
      "        const cachedDetails = cachedOnlyRepeats.slice(0,8).map(group => (group.path || '[resource]') + ' x' + group.count + ' (' + group.cachedOrRevalidatedCount + ' cache/conditional response(s))');",
      "        const detail = entries.length + ' initial resource entries; ' + formatBytes(transfer) + ' measurable transfer; ' + slow.length + ' slow resources; ' + duplicates.length + ' repeated URL(s) downloaded a second non-trivial body; ' + cachedOnlyRepeats.length + ' repeated URL(s) were cache/304/revalidated or lacked measurable response-body bytes; ' + intentionalIntegrityReads + ' intentional Health Check SRI verification fetch(es) excluded from duplicate-execution counting. ' +",
      "          (duplicateDetails.length ? 'Duplicate evidence: ' + duplicateDetails.join(' | ') + '. ' : '') +",
      "          (cachedDetails.length ? 'Cached repeat evidence: ' + cachedDetails.join(' | ') + '. ' : '') +",
      "          (warnings.join('; ') || 'No material duplicate body transfers or slow resources detected.') + ' A repeat is actionable only when the repeated entry has >512 B transfer, encoded body and decoded body; cached/revalidated repeats are not treated as downloads.';",
      "        window.__CURIOID_HEALTH_V2_RESOURCE_EVIDENCE = { entries:entries.length, transferBytes:transfer, slowResources:slow.length, duplicateBodyTransfers:duplicates, cachedRepeats:cachedOnlyRepeats };",
      "        return { ok: warnings.length === 0, warning: warnings.length > 0, detail };",
      "      }, 'Performance');"
    ].join('\n');
    health = replaceBlock(health, duplicateStart, duplicateEnd, duplicateBlock, 'duplicate resource attribution');
    if (!health.includes('/* CURIOID 2.1 Health Check.')) {
      throw new Error('Could not place the performance attribution version marker in the Health Check module.');
    }
    health = health.replace('/* CURIOID 2.1 Health Check.', '/* ' + marker + ' */\n/* CURIOID 2.1 Health Check.');
    patched = true;
  }
  health = applyFrameClassification(health);
  const requiredMarkers = [
    marker,
    imageDiagnosticsMarker,
    'CURIOID_DIAGNOSTICS_BATCHING_V1',
    'CURIOID_PERFORMANCE_FRAME_CLASSIFICATION_V1',
    'CURIOID_PERFORMANCE_PROVENANCE_CLASSIFICATION_V1',
    'CURIOID_DEEP_DIAGNOSTICS_V1',
    'CURIOID_VISIBILITY_AND_REACHABILITY_V1',
    'CURIOID_APP_DEPENDENCY_AUDIT_V1',
  ];
  const missingMarkers = requiredMarkers.filter(value => !health.includes(value));
  if (missingMarkers.length) throw new Error('Performance diagnostics patch is missing required Health Check markers: ' + missingMarkers.join(', '));

  if (patched) await fs.writeFile(healthPath, health);

  // The Health Check is lazy-loaded from the Control Panel with a pinned digest
  // and a content-addressed URL version. Refresh both for the new module bytes.
  const healthBytes = await fs.readFile(healthPath);
  let panel = await fs.readFile(panelPath, 'utf8');
  if (!panel.includes('CURIOID_HEALTH_MODULE_SINGLE_FLIGHT_V1')) throw new Error('Lazy Health Check loader is missing its single-flight request guard.');
  const panelIntegrity = /script\.integrity\s*=\s*(['"])sha384-[A-Za-z0-9+/=]+\1/g;
  const panelVersion = /url\.searchParams\.set\(\s*(['"])v\1\s*,\s*(['"])[a-f0-9]{16}\2\s*\)/g;
  if ([...panel.matchAll(panelIntegrity)].length !== 1) throw new Error('Expected exactly one Health Check SRI pin in the lazy loader.');
  if ([...panel.matchAll(panelVersion)].length !== 1) throw new Error('Expected exactly one Health Check cache key in the lazy loader.');
  const newSri = sri(healthBytes);
  const newVersion = sha256(healthBytes).slice(0, 16);
  panel = panel.replace(panelIntegrity, "script.integrity = '" + newSri + "'");
  panel = panel.replace(panelVersion, "url.searchParams.set('v', '" + newVersion + "')");
  await fs.writeFile(panelPath, panel);

  // The homepage pins this loader with Subresource Integrity. Refresh that
  // pin immediately after updating the loader, before any integrity gate runs.
  const homepagePath = path.join(dist, 'index.html');
  let homepage = await fs.readFile(homepagePath, 'utf8');
  const homepagePanelSri = sri(Buffer.from(panel));
  const homepagePanelTag = /(<script\b(?=[^>]*data-curioid-panel-bootstrap)[^>]*\bdata-panel-sri\s*=\s*)(["'])(.*?)\2/i;
  const homepagePanelMatch = homepage.match(homepagePanelTag);
  if (!homepagePanelMatch) throw new Error('Homepage Site Control Panel SRI pin was not found after the performance patch.');
  if (homepagePanelMatch[3] !== homepagePanelSri) {
    homepage = homepage.replace(homepagePanelTag, (_match, prefix, quote) => prefix + quote + homepagePanelSri + quote);
    await fs.writeFile(homepagePath, homepage);
  }

  // Invalidate the protected offline shell and install a fresh copy of the
  // homepage, Control Panel and Health Check module for returning visitors.
  let worker = await fs.readFile(workerPath, 'utf8');
  const cacheMatch = worker.match(/const CACHE_NAME\s*=\s*(['"])curioid-v2-runtime-shell-([^'"]+)\1;/);
  if (!cacheMatch) throw new Error('Could not identify the versioned offline shell cache.');
  const oldCache = 'curioid-v2-runtime-shell-' + cacheMatch[2];
  const nextCache = 'curioid-v2-runtime-shell-' +
    sha256(Buffer.concat([healthBytes, Buffer.from(panel), Buffer.from(worker)])).slice(0, 16);
  worker = worker.replace(cacheMatch[0], "const CACHE_NAME = '" + nextCache + "';");
  const obsoletePattern = /const OBSOLETE_CACHE_NAMES\s*=\s*new Set\(\[([\s\S]*?)\]\);/;
  const obsoleteMatch = worker.match(obsoletePattern);
  if (!obsoleteMatch) throw new Error('Could not identify obsolete offline shell caches.');
  if (!obsoleteMatch[1].includes("'" + oldCache + "'") && !obsoleteMatch[1].includes('"' + oldCache + '"')) {
    worker = worker.replace(obsoletePattern, (whole, entries) =>
      "const OBSOLETE_CACHE_NAMES = new Set([\n  '" + oldCache + "'," + entries + ']);'
    );
  }
  await fs.writeFile(workerPath, worker);
  const workerRegistrationPatch = await patchWorkerRegistrationRelease(dist);

  const { integrityUpdates, imageDecodeHints } = await refreshHtmlIntegrity();
  for (const file of [healthPath, panelPath, workerPath]) {
    const { spawnSync } = await import('node:child_process');
    const check = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (check.status !== 0) throw new Error('JavaScript syntax check failed for ' + file + ': ' + (check.stderr || check.stdout));
  }
  console.log('Service-worker registration alignment: ' + workerRegistrationPatch.references + ' reference(s); ' + (patched ? 'Added ' + marker : 'Attribution marker already present') + '; refreshed lazy Health Check pin and URL key; updated ' + integrityUpdates + ' HTML SRI reference(s); added async decode hints to ' + imageDecodeHints + ' non-eager image(s); bumped offline cache to ' + nextCache + '.');
}

await main().catch(error => {
  console.error(error?.stack || error);
  process.exitCode = 1;
});

// Keep this patcher in the no-Astro Pages lane; static changes must not require a full site rebuild.
