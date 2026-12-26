#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
const root = path.resolve(process.argv[2] || 'website/v2');
const healthPath = path.join(root, 'public/runtime/diagnostics/health-check.js');
const panelPath = path.join(root, 'public/site-control-panel.js');
const cssPath = path.join(root, 'src/styles/control-panel.css');
let health = fs.readFileSync(healthPath, 'utf8');
let panel = fs.readFileSync(panelPath, 'utf8');
function rx(source, pattern, replacement, label) {
  if (!pattern.test(source)) throw new Error(label + ': required pattern not found');
  return source.replace(pattern, replacement);
}
function one(source, before, after, label) {
  const n = source.split(before).length - 1;
  if (n !== 1) throw new Error(label + ': expected one anchor, found ' + n);
  return source.replace(before, after);
}

// Compare canonical URLs against the configured production host when running on localhost.
health = one(health,
  "      await run('Canonical URL alignment', () => {\n        const canonical = document.querySelector('link[rel=\"canonical\"]')?.href;\n        if (!canonical) return { ok: false, warning: true, detail: 'No canonical link is present in this document.' };\n        const url = new URL(canonical);\n        return { ok: url.origin === location.origin && url.pathname === location.pathname, warning: url.origin !== location.origin, detail: `Canonical origin ${url.origin === location.origin ? 'matches' : 'differs from'} the active page origin; canonical path ${url.pathname}.` };\n      }, 'Site shell');",
  "      await run('Canonical URL alignment', () => {\n        const canonical = document.querySelector('link[rel=\"canonical\"]')?.href;\n        if (!canonical) return { ok: false, warning: true, detail: 'No canonical link is present in this document.' };\n        const url = new URL(canonical);\n        const localPreview = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);\n        const expectedOrigin = localPreview ? 'https://stelioswinters.com' : location.origin;\n        const aligned = url.origin === expectedOrigin && url.pathname === location.pathname;\n        const detail = localPreview\n          ? 'Canonical URL ' + (aligned ? 'matches the configured production origin and path' : 'does not match the configured production origin and path') + '; localhost preview origin is intentionally different.'\n          : 'Canonical origin ' + (aligned ? 'matches' : 'differs from') + ' the active page origin; canonical path ' + url.pathname + '.';\n        return { ok: aligned, warning: !aligned, detail };\n      }, 'Site shell');",
  'configured canonical origin in local preview'
);

// Keep HSTS strict in production while treating the local HTTP preview as a transport exception.
health = one(health,
  "      await run('HTTPS transport policy', () => ({ ok: location.protocol === 'https:' && Boolean(headerValue('strict-transport-security')), warning: !headerValue('strict-transport-security'), detail: \`Page protocol \${location.protocol}; HSTS \${headerValue('strict-transport-security') || 'not exposed'}.\` }), 'Security');",
  "      await run('HTTPS transport policy', () => {\n        const hsts = headerValue('strict-transport-security');\n        const localPreview = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);\n        const ok = Boolean(hsts) && (location.protocol === 'https:' || localPreview);\n        const detail = localPreview\n          ? 'HSTS policy is present (' + (hsts || 'not exposed') + '); localhost uses HTTP only for the local browser preview.'\n          : 'Page protocol ' + location.protocol + '; HSTS ' + (hsts || 'not exposed') + '.';\n        return { ok, warning: !hsts, detail };\n      }, 'Security');",
  'treat localhost HSTS transport as a preview exception'
);

// Group the visible UI by diagnostic category; the report JSON retains all technical detail.
health = one(health,
  '    let reportUrl = null;\n    let runPromise = null;',
  '    let reportUrl = null;\n    let runPromise = null;\n    const resultGroupNodes = new Map();',
  'group registry');

health = one(health,
  '      if (results) results.replaceChildren();',
  '      if (results) results.replaceChildren();\n      resultGroupNodes.clear();',
  'reset grouped result registry between runs');
health = one(health,
`      if (results) {
        const item = document.createElement('li');
        item.dataset.state = row.ok ? 'ok' : row.warning ? 'warning' : 'error';
        const title = document.createElement('b');
        title.textContent = row.label;
        const description = document.createElement('span');
        description.textContent = row.detail;
        item.append(title, description);
        results.append(item);
      }`,
`      if (results) {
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
      }`,
  'grouped result display');

health = one(health,
  "headerResponse = await fetch(deployment.href, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin' });\n        return { ok: headerResponse.ok, detail: `Homepage HEAD response: HTTP ${headerResponse.status}.` };",
  "headerResponse = await fetch(deployment.href, { method: 'GET', cache: 'no-store', credentials: 'same-origin', headers: { Range: 'bytes=0-0' } });\n        if (headerResponse.body?.getReader) await readResponsePrefix(headerResponse, 1);\n        return { ok: headerResponse.ok, detail: `Homepage GET response: HTTP ${headerResponse.status}; response headers are available for inspection.` };",
  'GET response headers');
health = rx(health,
  /      for \(const \[label, available\] of capabilities\) await run\([\s\S]*?\n/,
`      const capabilityGroups = [
        { name: 'Core storage and security APIs', labels: ['Web Crypto subtle','Cryptographic random values','IndexedDB','Cache Storage','Storage estimate','Persistent storage API','Origin Private File System'] },
        { name: 'Offline, worker and coordination APIs', labels: ['Service Worker API','Web Workers','BroadcastChannel','Web Locks','CompressionStream'] },
        { name: 'Graphics and media APIs', labels: ['Canvas 2D','WebGL','WebGPU API','Web Audio API','MediaRecorder','OffscreenCanvas','WebAssembly'] },
        { name: 'Layout and observation APIs', labels: ['ResizeObserver','IntersectionObserver','MutationObserver','Visual Viewport'] },
      ];
      const capabilityDetails = capabilityGroups.map(group => {
        const items = group.labels.map(label => ({ label, available: Boolean(capabilities.find(item => item[0] === label)?.[1]) }));
        const missing = items.filter(item => !item.available).map(item => item.label);
        add(rows, group.name, missing.length === 0, missing.length ? (items.length - missing.length) + '/' + items.length + ' APIs available; unavailable: ' + missing.join(', ') + '. Fallbacks remain app-specific.' : 'All ' + items.length + ' APIs in this group are exposed.', missing.length > 0, 'Browser APIs');
        return { name: group.name, total: items.length, available: items.length - missing.length, missing };
      });
      window.__CURIOID_HEALTH_V2_CAPABILITIES = capabilityDetails;
`,
  'grouped browser API capabilities');

// Fix route probes: retry transient failures, GET thumbnails, validate actual WebP bytes.
health = one(health,
"              result.response = await fetch(routeUrl, { method: 'GET', cache: 'no-store', credentials: 'same-origin', redirect: 'follow', signal: controller.signal, headers: { Range: 'bytes=0-65535' } });\n              result.prefix = await readResponsePrefix(result.response, 65536);",
"              for (let attempt = 0; attempt < 3; attempt++) {\n                try {\n                  result.response = await fetch(routeUrl, { method: 'GET', cache: attempt ? 'reload' : 'no-store', credentials: 'same-origin', redirect: 'follow', signal: controller.signal, headers: { Range: 'bytes=0-65535' } });\n                  if (result.response.ok || result.response.status < 500 || attempt === 2) break;\n                } catch (error) { if (attempt === 2) throw error; await sleep(180 * (attempt + 1)); }\n              }\n              result.prefix = await readResponsePrefix(result.response, 65536);",
  'retry app route fetch');
health = one(health,
"            result.thumbResponse = await fetch(thumbUrl, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin', redirect: 'follow', signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) });",
"            for (let attempt = 0; attempt < 3; attempt++) {\n              try {\n                result.thumbResponse = await fetch(thumbUrl, { method: 'GET', cache: attempt ? 'reload' : 'no-store', credentials: 'same-origin', redirect: 'follow', signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) });\n                if (result.thumbResponse.ok) {\n                  const bytes = new Uint8Array(await result.thumbResponse.arrayBuffer());\n                  result.thumbBytes = bytes.byteLength;\n                  result.thumbSignatureOk = bytes.byteLength > 16 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;\n                  break;\n                }\n                if (result.thumbResponse.status < 500 || attempt === 2) break;\n                await sleep(180 * (attempt + 1));\n              } catch (error) { if (attempt === 2) throw error; await sleep(180 * (attempt + 1)); }\n            }\n            if (result.thumbResponse?.ok && result.thumbBytes === undefined) {\n              const bytes = new Uint8Array(await result.thumbResponse.arrayBuffer()); result.thumbBytes = bytes.byteLength;\n              result.thumbSignatureOk = bytes.byteLength > 16 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;\n            }",
  'GET thumbnail integrity probe');

// Replace per-app rows (up to 6 x 58) with five aggregate matrix rows and retain the full per-app matrix in report data.
health = rx(health,
  /        for \(const item of routeResults\) \{[\s\S]*?\n        window\.__CURIOID_HEALTH_V2_ROUTE_SUMMARY = \{[\s\S]*?\n        \};/,
`        const routeEvidence = routeResults.map(item => {
          const safe = Boolean(item.url && item.url.origin === location.origin && item.url.pathname.startsWith(deployment.pathname));
          const contentType = item.response?.headers.get('content-type') || '';
          const hasTitle = /<title\\b[^>]*>\\s*[^<\\s]/i.test(item.prefix);
          const releaseInPage = item.prefix.includes('v' + release) || item.prefix.includes('curioid-release');
          const thumbType = item.thumbResponse?.headers.get('content-type') || '';
          const thumbOk = item.thumbResponse?.ok === true && /image\\/webp/i.test(thumbType) && item.thumbBytes > 16 && item.thumbSignatureOk === true;
          return { id:item.id, title:item.title, route:item.rawRoute, safe, routeOk:item.response?.ok === true, status:item.response?.status || null, contentType, html:/text\\/html/i.test(contentType), hasTitle, releaseInPage, thumbnailOk:thumbOk, thumbnailStatus:item.thumbResponse?.status || null, thumbnailType:thumbType, thumbnailBytes:item.thumbBytes || 0, error:item.error || item.thumbError || null };
        });
        const count = test => routeEvidence.filter(test).length;
        const safeCount = count(item => item.safe), routeCount = count(item => item.routeOk), htmlCount = count(item => item.html), titleCount = count(item => item.hasTitle), thumbCount = count(item => item.thumbnailOk), releaseCount = count(item => item.releaseInPage);
        const exceptions = routeEvidence.filter(item => !item.safe || !item.routeOk || !item.html || !item.hasTitle || !item.thumbnailOk);
        add(rows, 'Catalogue route safety', safeCount === manifest.length, safeCount + '/' + manifest.length + ' routes resolve inside the active CURIOID origin and base path.' + (exceptions.length ? ' Exceptions: ' + exceptions.map(item => item.id + (item.error ? ' (' + item.error + ')' : '')).join('; ') : ''), false, 'App catalogue');
        add(rows, 'App route delivery and HTML shell', routeCount === manifest.length && htmlCount === manifest.length && titleCount === manifest.length, routeCount + '/' + manifest.length + ' routes returned successful HTTP responses; ' + htmlCount + ' served HTML and ' + titleCount + ' contained a non-empty title. ' + (exceptions.length ? 'Review per-app evidence in the route matrix.' : 'All catalogue routes passed.'), false, 'App catalogue');
        add(rows, 'App thumbnail delivery and file integrity', thumbCount === manifest.length, thumbCount + '/' + manifest.length + ' real thumbnails returned image/webp with a valid RIFF/WEBP signature and non-empty bytes. ' + (thumbCount === manifest.length ? 'No broken catalogue previews.' : 'Exceptions: ' + routeEvidence.filter(item => !item.thumbnailOk).map(item => item.id + ' (' + (item.thumbnailStatus || 'no response') + ', ' + item.thumbnailBytes + ' bytes)').join('; ')), false, 'App assets');
        add(rows, 'App release metadata coverage', releaseCount === manifest.length, releaseCount + '/' + manifest.length + ' app HTML responses expose release metadata; pages without a local marker may inherit the shell release. Missing: ' + routeEvidence.filter(item => !item.releaseInPage).map(item => item.id).join(', '), releaseCount !== manifest.length, 'App catalogue');
        window.__CURIOID_HEALTH_V2_ROUTE_SUMMARY = {
          expected:manifest.length, routeResponsesOk:routeCount, thumbnailResponsesOk:thumbCount,
          htmlResponsesOk:htmlCount, titlesOk:titleCount, safeRoutesOk:safeCount, releaseMetadataOk:releaseCount,
          failures:routeEvidence.filter(item => !item.safe || !item.routeOk || !item.html || !item.hasTitle || !item.thumbnailOk).map(item => ({id:item.id,route:item.route,routeStatus:item.status,thumbnailStatus:item.thumbnailStatus,error:item.error})),
          entries:routeEvidence,
        };`,
  'aggregate catalogue route matrix');

// Group per-control and option details by element type instead of generating hundreds of rows.
health = rx(health,
  /        for \(const item of controlAudit\.controls\) \{[\s\S]*?\n        \}\n        for \(const item of controlAudit\.options\) \{[\s\S]*?\n        \}/,
`        const kinds = [
          ['Buttons', item => item.tag === 'button' || item.role === 'button'],
          ['Links', item => item.tag === 'a'],
          ['Text and numeric inputs', item => item.tag === 'input'],
          ['Select controls', item => item.tag === 'select'],
          ['Text areas and editable regions', item => item.tag === 'textarea' || item.tag === 'div' || item.tag === 'span'],
          ['Other interactive controls', item => !['button','a','input','select','textarea','div','span'].includes(item.tag) && item.role !== 'button'],
        ];
        const controlGroups = kinds.map(([name, predicate]) => {
          const items = controlAudit.controls.filter(predicate);
          const missing = items.filter(item => !item.hasName);
          add(rows, name + ' accessible names', missing.length === 0, items.length + ' controls inspected; ' + missing.length + ' unnamed. ' + (missing.length ? 'Review: ' + missing.map(item => (item.tag + (item.id ? '#' + item.id : '')).slice(0,80)).join(', ') : 'Every control in this group has an accessible name.'), missing.length > 0, 'Accessibility');
          return { name, total:items.length, named:items.length-missing.length, unnamed:missing.map(item => ({tag:item.tag,id:item.id,role:item.role})) };
        });
        const missingOptions = controlAudit.options.filter(item => !item.hasLabel);
        add(rows, 'Select option labels', missingOptions.length === 0, controlAudit.options.length + ' options across ' + new Set(controlAudit.options.map(item => item.selectId)).size + ' select controls; ' + missingOptions.length + ' blank labels. ' + (missingOptions.length ? JSON.stringify(missingOptions) : 'All options have readable labels.'), missingOptions.length > 0, 'Accessibility');
        controlAudit.groups = controlGroups;`,
  'aggregate controls and select options');

// Add higher-value accessibility checks and reduce false-positive text-clipping candidates.
health = one(health,
"      await run('Text clipping candidate scan', () => {\n        const clipped = [...document.querySelectorAll('body *')].filter(node => isRendered(node) && node.children.length === 0 && (node.scrollWidth > node.clientWidth + 2 || node.scrollHeight > node.clientHeight + 3));\n        return { ok: clipped.length === 0, warning: clipped.length > 0, detail: `${clipped.length} text leaf element(s) have content dimensions larger than their client box. Intentional scroll regions may be counted.` };\n      }, 'Layout');",
"      await run('Text clipping and overflow candidates', () => {\n        const clipped = [...document.querySelectorAll('body *')].filter(node => {\n          if (!isRendered(node) || node.children.length || !(node.scrollWidth > node.clientWidth + 2 || node.scrollHeight > node.clientHeight + 3)) return false;\n          const style = getComputedStyle(node);\n          if (style.textOverflow === 'ellipsis' || /line-clamp/.test(style.webkitLineClamp || '') || style.whiteSpace === 'nowrap') return false;\n          let parent = node.parentElement;\n          while (parent && parent !== document.body) { const overflow = getComputedStyle(parent).overflowX + getComputedStyle(parent).overflowY; if (/auto|scroll|hidden|clip/.test(overflow)) return false; parent = parent.parentElement; }\n          return true;\n        });\n        const examples = clipped.slice(0,8).map(node => (node.id ? '#' + node.id : node.tagName.toLowerCase() + (typeof node.className === 'string' && node.className ? '.' + node.className.toString().trim().split(/\\s+/).slice(0,2).join('.') : '')));\n        return { ok: clipped.length === 0, warning: clipped.length > 0, detail: clipped.length + ' likely unintended text overflow candidate(s) after excluding ellipsis, nowrap and scroll containers. Examples: ' + examples.join(', ') };\n      }, 'Layout');",
  'reduce text overflow false positives');

health = one(health,
"      await run('Image alternative text', () => {\n        const images = [...document.images].filter(image => !image.closest('[aria-hidden=\"true\"]'));\n        const missing = images.filter(image => !image.hasAttribute('alt'));\n        return { ok: missing.length === 0, detail: `${images.length} meaningful image element(s) inspected; ${missing.length} are missing an alt attribute.` };\n      }, 'Accessibility');",
"      await run('Image alternative text', () => {\n        const images = [...document.images].filter(image => !image.closest('[aria-hidden=\"true\"]'));\n        const missing = images.filter(image => !image.hasAttribute('alt'));\n        const emptyMeaningful = images.filter(image => image.hasAttribute('alt') && !image.alt.trim() && !image.closest('a,button,[role=\"button\"]'));\n        return { ok: missing.length === 0, warning: emptyMeaningful.length > 0, detail: images.length + ' meaningful image element(s) inspected; ' + missing.length + ' missing alt attributes; ' + emptyMeaningful.length + ' empty-alt images outside an interactive control. Empty alt is valid for decorative images, so review only likely meaningful candidates.' };\n      }, 'Accessibility');",
  'improve image alt audit');

// Exclude extension-injected scripts from web security results; keep true HTTP(S) third-party origins visible.
health = one(health,
"        const origins = new Set([...document.scripts].filter(item => item.src).map(item => { try { return new URL(item.src).origin; } catch { return 'invalid'; } }).filter(origin => origin !== location.origin));",
"        const origins = new Set([...document.scripts].filter(item => item.src).map(item => { try { const url = new URL(item.src); return /^https?:$/.test(url.protocol) ? url.origin : null; } catch { return null; } }).filter(origin => origin && origin !== location.origin));",
  'exclude extension origins');
health = one(health,
"        const scripts = [...document.querySelectorAll('script[src]')];\n        const unpinnedExternal = scripts.filter(script => {\n          try { return new URL(script.src).origin !== location.origin && !script.integrity; } catch { return true; }\n        });\n        return { ok: unpinnedExternal.length === 0, detail: `${scripts.length} external script resource(s) are present; ${unpinnedExternal.length} cross-origin script(s) lack an integrity attribute.` };",
"        const scripts = [...document.querySelectorAll('script[src]')].filter(script => { try { return /^https?:$/.test(new URL(script.src).protocol); } catch { return false; } });\n        const unpinnedExternal = scripts.filter(script => new URL(script.src).origin !== location.origin && !script.integrity);\n        const external = [...new Set(scripts.map(script => new URL(script.src).origin).filter(origin => origin !== location.origin))];\n        return { ok: unpinnedExternal.length === 0, warning: unpinnedExternal.length > 0, detail: scripts.length + ' HTTP(S) script(s) inspected; ' + unpinnedExternal.length + ' third-party script(s) lack SRI. Third-party origins: ' + (external.join(', ') || 'none') + '. Browser extensions and non-web schemes are excluded.' };",
  'HTTP script integrity audit');

// Additional accessibility and interaction safety checks.
const marker = "      await run('External new-tab link safety', () => {";
const extra = `      await run('Positive tabindex sequence', () => {\n        const nodes = [...document.querySelectorAll('[tabindex]')].filter(isRendered);\n        const positive = nodes.filter(node => Number(node.getAttribute('tabindex')) > 0);\n        return { ok: positive.length === 0, warning: positive.length > 0, detail: positive.length + ' visible element(s) use a positive tabindex. Positive tabindex can break natural keyboard order; examples: ' + positive.slice(0,8).map(node => node.id || node.tagName.toLowerCase()).join(', ') };\n      }, 'Accessibility');\n      await run('Nested interactive element audit', () => {\n        const parents = [...document.querySelectorAll('a[href],button,[role=\"button\"]')].filter(isRendered);\n        const nested = parents.filter(node => node.querySelector('a[href],button,input,select,textarea,[role=\"button\"],[tabindex]:not([tabindex=\"-1\"])'));\n        return { ok: nested.length === 0, detail: nested.length + ' interactive parent(s) contain another focusable control. Examples: ' + nested.slice(0,8).map(node => node.id || node.tagName.toLowerCase()).join(', ') };\n      }, 'Accessibility');\n      await run('Heading level progression', () => {\n        const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(isRendered);\n        const skipped = []; let previous = 0;\n        for (const node of headings) { const level = Number(node.tagName.slice(1)); if (previous && level > previous + 1) skipped.push('h' + previous + '→h' + level); previous = level; }\n        return { ok: skipped.length === 0, warning: skipped.length > 0, detail: headings.length + ' visible headings inspected; ' + skipped.length + ' downward level skip(s): ' + skipped.slice(0,8).join(', ') };\n      }, 'Accessibility');\n      await run('Iframe title and sandbox policy', () => {\n        const frames = [...document.querySelectorAll('iframe')];\n        const untitled = frames.filter(frame => !clampText(frame.title,100));\n        const unsandboxed = frames.filter(frame => !frame.hasAttribute('sandbox'));\n        const opaque = frames.filter(frame => frame.hasAttribute('sandbox') && !frame.sandbox.contains('allow-same-origin'));\n        return { ok: untitled.length === 0, warning: untitled.length > 0 || unsandboxed.length > 0, detail: frames.length + ' iframe(s); ' + untitled.length + ' missing accessible titles; ' + unsandboxed.length + ' without a sandbox attribute; ' + opaque.length + ' use an opaque sandbox origin. Same-origin exceptions should be reviewed individually.' };\n      }, 'Security');\n      await run('Interactive target size candidates', () => {\n        const nodes = [...document.querySelectorAll('button,a[href],input:not([type=\"hidden\"]),select,textarea,[role=\"button\"]')].filter(isRendered);\n        const small = nodes.filter(node => {
          const rect = node.getBoundingClientRect();
          if (node instanceof HTMLInputElement && ['checkbox','radio'].includes(node.type)) {
            const labels = [...(node.labels || [])];
            if (labels.some(label => { const box = label.getBoundingClientRect(); return box.width >= 24 && box.height >= 24; })) return false;
          }
          return rect.width < 24 || rect.height < 24;
        });\n        const examples = small.slice(0,10).map(node => ({ tag:node.tagName.toLowerCase(), id:node.id || null, label:clampText(node.textContent || node.getAttribute('aria-label') || node.title,55), width:Math.round(node.getBoundingClientRect().width), height:Math.round(node.getBoundingClientRect().height) }));\n        return { ok: small.length === 0, warning: small.length > 0, detail: nodes.length + ' visible interactive targets measured; ' + small.length + ' smaller than 24×24 CSS px. Candidate exceptions need spacing/context review. Examples: ' + JSON.stringify(examples) };\n      }, 'Accessibility');\n`;
if (health.includes(extra)) throw new Error('Additional diagnostic checks already applied.');
health = one(health, marker, extra + marker, 'extended accessibility checks');

health = rx(health,
  /      await run\('Control target-size candidates', \(\) => \{\n[\s\S]*?\n      \}, 'Accessibility'\);\n/,
  '',
  'remove duplicate target-size scan');
health = one(health,
  "      const resources = performance.getEntriesByType('resource');",
  "      const allResources = performance.getEntriesByType('resource');\n      const resources = allResources.filter(item => item.startTime < started);\n      const diagnosticProbeCount = allResources.length - resources.length;",
  'exclude diagnostic probes from page-load timing');
health = rx(health,
  /      await run\('Resource delivery count',[^\n]*\n/,
  "      await run('Resource delivery count', () => ({ ok: resources.length > 0, detail: resources.length + ' initial page resource timing entries are available; ' + diagnosticProbeCount + ' Health Check probe requests were excluded.' }), 'Performance');\n",
  'clarify page-load resource count');
health = one(health,
  "performance: { resources: resources.length, longTasks: longTasks.length, navigationMs: navigation ? Math.round(navigation.loadEventEnd) : null },",
  "performance: { resources: resources.length, diagnosticProbes: diagnosticProbeCount, longTasks: longTasks.length, navigationMs: navigation ? Math.round(navigation.loadEventEnd) : null },",
  'retain separate diagnostic probe count');


// Aggregate the current API list without discarding capability-level data.
health = one(health,
"        routeAudit: window.__CURIOID_HEALTH_V2_ROUTE_SUMMARY || null,\n        controlAudit: window.__CURIOID_HEALTH_V2_CONTROL_AUDIT || null,",
"        routeAudit: window.__CURIOID_HEALTH_V2_ROUTE_SUMMARY || null,\n        controlAudit: window.__CURIOID_HEALTH_V2_CONTROL_AUDIT || null,\n        browserCapabilities: window.__CURIOID_HEALTH_V2_CAPABILITIES || null,",
  'include grouped API details in report');

// Use a longer report description and a clear grouped-results count.
health = one(health,
"      if (detailsSummary) detailsSummary.textContent = `View detailed results (${rows.length} checks)`;",
"      if (detailsSummary) detailsSummary.textContent = `View grouped results (${rows.length} checks across ${resultGroupNodes.size} categories)`;",
  'grouped report summary');

// Pin the lazy Health Check URL to the exact generated bytes. The query key
// intentionally bypasses the service worker cache and stale CDN/browser copies.

function applyDiagnosticReliabilityPatch() {
  const oldHeader = `      await run('Homepage response headers', () => {
        headerResponse = await fetch(deployment.href, { method: 'GET', cache: 'no-store', credentials: 'same-origin', headers: { Range: 'bytes=0-0' } });
        if (headerResponse.body?.getReader) await readResponsePrefix(headerResponse, 1);
        return { ok: headerResponse.ok, detail: \`Homepage GET response: HTTP \${headerResponse.status}; response headers are available for inspection.\` };
      }, 'Security');`;
  const newHeader = `      await run('Homepage response headers', async () => {
        let lastError = null;
        headerResponse = null;
        try { headerResponse = await fetch(deployment.href, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS), redirect: 'follow' }); }
        catch (error) { lastError = error; }
        if (!headerResponse || headerResponse.status === 405 || headerResponse.status === 501) {
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              headerResponse = await fetch(deployment.href, { method: 'GET', cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS), redirect: 'follow' });
              break;
            } catch (error) { lastError = error; if (attempt < 2) await sleep(350 * (attempt + 1)); }
          }
        }
        if (!headerResponse) return { ok: false, warning: true, detail: 'HEAD and fallback GET could not complete after retries. Header findings are inconclusive: ' + safeError(lastError) };
        const status = headerResponse.status, ok = headerResponse.ok;
        try { await headerResponse.body?.cancel(); } catch { }
        return { ok, detail: 'Homepage same-origin response: HTTP ' + status + '; response headers inspected without retaining the page body.' };
      }, 'Security');`;
  health = one(health, oldHeader, newHeader, "resilient homepage header probe");

  const oldRoute = `            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), ROUTE_TIMEOUT_MS);
            try {
              for (let attempt = 0; attempt < 3; attempt++) {
                try {
                  result.response = await fetch(routeUrl, { method: 'GET', cache: attempt ? 'reload' : 'no-store', credentials: 'same-origin', redirect: 'follow', signal: controller.signal, headers: { Range: 'bytes=0-65535' } });
                  if (result.response.ok || result.response.status < 500 || attempt === 2) break;
                } catch (error) { if (attempt === 2) throw error; await sleep(180 * (attempt + 1)); }
              }
              result.prefix = await readResponsePrefix(result.response, 65536);
            } finally { clearTimeout(timer); }`;
  const newRoute = `            let lastRouteError = null;
            for (let attempt = 0; attempt < 3; attempt++) {
              result.response = null;
              const controller = new AbortController();
              const timer = setTimeout(() => controller.abort(), ROUTE_TIMEOUT_MS);
              try {
                const response = await fetch(routeUrl, { method: 'GET', cache: attempt ? 'reload' : 'no-store', credentials: 'same-origin', redirect: 'follow', signal: controller.signal, headers: { Range: 'bytes=0-32767' } });
                result.response = response;
                const retryableStatus = response.status === 429 || response.status >= 500;
                if (retryableStatus && attempt < 2) { try { await response.body?.cancel(); } catch { } result.response = null; }
                else { result.prefix = await readResponsePrefix(response, 32768); break; }
              } catch (error) { lastRouteError = error; result.response = null; if (attempt === 2) break; }
              finally { clearTimeout(timer); }
              await sleep(350 * (attempt + 1));
            }
            if (!result.response) throw lastRouteError || new Error('No HTTP response was received for this app route.');`;
  health = one(health, oldRoute, newRoute, "isolated per-attempt route retries");

  health = one(health,
    '            const thumbUrl = new URL(`app-thumbnails/${encodeURIComponent(id)}.webp`, deployment);',
    "            const thumbPath = String(item?.thumbnail || (`app-thumbnails/${encodeURIComponent(id)}.webp`)).replace(/^\\/+/, '');\n            const thumbUrl = new URL(thumbPath, deployment);\n            result.thumbnailSafe = thumbUrl.origin === location.origin && thumbUrl.pathname.startsWith(deployment.pathname);\n            if (!result.thumbnailSafe) throw new Error('Thumbnail path resolves outside the current CURIOID origin or base path.');",
    "manifest-defined thumbnail path");
  health = one(health,
    "              try {\n                result.thumbResponse = await fetch(thumbUrl, { method: 'GET', cache: attempt ? 'reload' : 'no-store', credentials: 'same-origin', redirect: 'follow', signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) });",
    "              try {\n                result.thumbResponse = null;\n                result.thumbBytes = null;\n                result.thumbSignatureOk = false;\n                result.thumbResponse = await fetch(thumbUrl, { method: 'GET', cache: attempt ? 'reload' : 'no-store', credentials: 'same-origin', redirect: 'follow', signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) });",
    "reset thumbnail state on retry");
  health = one(health,
    '                  result.thumbSignatureOk = bytes.byteLength > 16 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;\n                  break;',
    `                  result.thumbSignatureOk = bytes.byteLength > 16 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
                  const mimeOk = /image\\/webp/i.test(result.thumbResponse.headers.get('content-type') || '');
                  if (mimeOk && result.thumbSignatureOk) break;
                  if (attempt === 2) break;
                  try { await result.thumbResponse.body?.cancel(); } catch { }
                  await sleep(350 * (attempt + 1));`,
    "retry invalid thumbnail payloads");

  const oldClassification = `        const count = test => routeEvidence.filter(test).length;
        const safeCount = count(item => item.safe), routeCount = count(item => item.routeOk), htmlCount = count(item => item.html), titleCount = count(item => item.hasTitle), thumbCount = count(item => item.thumbnailOk), releaseCount = count(item => item.releaseInPage);
        const exceptions = routeEvidence.filter(item => !item.safe || !item.routeOk || !item.html || !item.hasTitle || !item.thumbnailOk);
        add(rows, 'Catalogue route safety', safeCount === manifest.length, safeCount + '/' + manifest.length + ' routes resolve inside the active CURIOID origin and base path.' + (exceptions.length ? ' Exceptions: ' + exceptions.map(item => item.id + (item.error ? ' (' + item.error + ')' : '')).join('; ') : ''), false, 'App catalogue');
        add(rows, 'App route delivery and HTML shell', routeCount === manifest.length && htmlCount === manifest.length && titleCount === manifest.length, routeCount + '/' + manifest.length + ' routes returned successful HTTP responses; ' + htmlCount + ' served HTML and ' + titleCount + ' contained a non-empty title. ' + (exceptions.length ? 'Review per-app evidence in the route matrix.' : 'All catalogue routes passed.'), false, 'App catalogue');
        add(rows, 'App thumbnail delivery and file integrity', thumbCount === manifest.length, thumbCount + '/' + manifest.length + ' real thumbnails returned image/webp with a valid RIFF/WEBP signature and non-empty bytes. ' + (thumbCount === manifest.length ? 'No broken catalogue previews.' : 'Exceptions: ' + routeEvidence.filter(item => !item.thumbnailOk).map(item => item.id + ' (' + (item.thumbnailStatus || 'no response') + ', ' + item.thumbnailBytes + ' bytes)').join('; ')), false, 'App assets');
        add(rows, 'App release metadata coverage', releaseCount === manifest.length, releaseCount + '/' + manifest.length + ' app HTML responses expose release metadata; pages without a local marker may inherit the shell release. Missing: ' + routeEvidence.filter(item => !item.releaseInPage).map(item => item.id).join(', '), releaseCount !== manifest.length, 'App catalogue');`;
  const newClassification = `        const count = test => routeEvidence.filter(test).length;
        const safeCount = count(item => item.safe), routeCount = count(item => item.routeOk), htmlCount = count(item => item.html), titleCount = count(item => item.hasTitle), thumbCount = count(item => item.thumbnailOk), releaseCount = count(item => item.releaseInPage);
        const routeFailures = routeEvidence.filter(item => !item.safe || (item.status !== null && (!item.routeOk || !item.html || (!item.hasTitle && !item.routeError))));
        const routeInconclusive = routeEvidence.filter(item => item.safe && (item.status === null || (item.routeOk && item.html && !item.hasTitle && Boolean(item.routeError))));
        const thumbnailFailures = routeEvidence.filter(item => item.thumbnailStatus !== null && (!item.thumbnailSafe || !item.thumbnailHttpOk || (item.thumbnailBytes !== null && (!item.thumbnailMimeOk || !item.thumbnailSignatureOk))));
        const thumbnailInconclusive = routeEvidence.filter(item => item.thumbnailStatus === null || (item.thumbnailHttpOk && item.thumbnailBytes === null && Boolean(item.thumbnailError)));
        const routeDetail = routeCount + '/' + manifest.length + ' routes returned successful HTTP responses; ' + htmlCount + ' served HTML and ' + titleCount + ' had titles. Confirmed failures: ' + routeFailures.map(item => item.id + ' (HTTP ' + (item.status || 'unsafe path') + ', ' + (item.contentType || 'no content type') + ')').join('; ') + '. Inconclusive probes: ' + routeInconclusive.map(item => item.id + ' (' + (item.routeError || 'no response') + ')').join('; ') + '. Network/body-read errors are not proof that an app is broken.';
        const thumbDetail = thumbCount + '/' + manifest.length + ' thumbnails passed MIME, byte-length, origin and RIFF/WEBP signature checks. Confirmed failures: ' + thumbnailFailures.map(item => item.id + ' (HTTP ' + item.thumbnailStatus + ', ' + (item.thumbnailBytes === null ? 'body unread' : item.thumbnailBytes + ' bytes') + ', ' + (item.thumbnailType || 'no MIME') + ')').join('; ') + '. Inconclusive probes: ' + thumbnailInconclusive.map(item => item.id + ' (' + (item.thumbnailError || 'no response') + ')').join('; ') + '. Unavailable assets remain unverified, not passed.';
        add(rows, 'Catalogue route safety', safeCount === manifest.length, safeCount + '/' + manifest.length + ' routes resolve inside the active CURIOID origin and base path.', false, 'App catalogue');
        add(rows, 'App route delivery and HTML shell', routeFailures.length === 0 && routeInconclusive.length === 0, routeDetail, routeFailures.length === 0 && routeInconclusive.length > 0, 'App catalogue');
        add(rows, 'App thumbnail delivery and file integrity', thumbnailFailures.length === 0 && thumbnailInconclusive.length === 0, thumbDetail, thumbnailFailures.length === 0 && thumbnailInconclusive.length > 0, 'App assets');
        add(rows, 'App release metadata coverage', releaseCount === manifest.length, releaseCount + '/' + manifest.length + ' app HTML responses expose release metadata; pages without a local marker may inherit the shell release. Missing: ' + routeEvidence.filter(item => !item.releaseInPage).map(item => item.id).join(', '), releaseCount !== manifest.length, 'App catalogue');`;
  health = one(health, oldClassification, newClassification, "failure vs inconclusive classification");

  health = one(health,
    'return { id:item.id, title:item.title, route:item.rawRoute, safe, routeOk:item.response?.ok === true, status:item.response?.status || null, contentType, html:/text\\/html/i.test(contentType), hasTitle, releaseInPage, thumbnailOk:thumbOk, thumbnailStatus:item.thumbResponse?.status || null, thumbnailType:thumbType, thumbnailBytes:item.thumbBytes || 0, error:item.error || item.thumbError || null };',
    "const finalRouteUrl = item.response?.url ? new URL(item.response.url) : null;\n          const routeFinalSafe = !finalRouteUrl || (finalRouteUrl.origin === location.origin && finalRouteUrl.pathname.startsWith(deployment.pathname));\n          const finalThumbUrl = item.thumbResponse?.url ? new URL(item.thumbResponse.url) : null;\n          const thumbnailSafe = item.thumbnailSafe !== false && (!finalThumbUrl || (finalThumbUrl.origin === location.origin && finalThumbUrl.pathname.startsWith(deployment.pathname)));\n          const thumbnailMimeOk = /image\\/webp/i.test(thumbType);\n          return { id:item.id, title:item.title, route:item.rawRoute, safe:safe && routeFinalSafe, routeOk:item.response?.ok === true, status:item.response?.status ?? null, contentType, html:/text\\/html/i.test(contentType), hasTitle, releaseInPage, routeError:item.error || null, finalUrl:item.response?.url || null, thumbnailOk:thumbOk && thumbnailSafe, thumbnailSafe, thumbnailHttpOk:item.thumbResponse?.ok === true, thumbnailMimeOk, thumbnailSignatureOk:item.thumbSignatureOk === true, thumbnailStatus:item.thumbResponse?.status ?? null, thumbnailType:thumbType, thumbnailBytes:item.thumbBytes ?? null, thumbnailError:item.thumbError || null, error:item.error || item.thumbError || null };",
    "per-app diagnostic evidence fields");
  health = one(health,
    '          failures:routeEvidence.filter(item => !item.safe || !item.routeOk || !item.html || !item.hasTitle || !item.thumbnailOk).map(item => ({id:item.id,route:item.route,routeStatus:item.status,thumbnailStatus:item.thumbnailStatus,error:item.error})),\n          entries:routeEvidence,',
    '          routeFailures:routeFailures.length, routeInconclusive:routeInconclusive.length, thumbnailFailures:thumbnailFailures.length, thumbnailInconclusive:thumbnailInconclusive.length,\n          failures:routeEvidence.filter(item => routeFailures.includes(item) || thumbnailFailures.includes(item)).map(item => ({id:item.id,route:item.route,routeStatus:item.status,thumbnailStatus:item.thumbnailStatus,routeError:item.routeError,thumbnailError:item.thumbnailError})),\n          inconclusive:routeEvidence.filter(item => routeInconclusive.includes(item) || thumbnailInconclusive.includes(item)).map(item => ({id:item.id,routeError:item.routeError,thumbnailError:item.thumbnailError})),\n          entries:routeEvidence,',
    "detailed failure and inconclusive counts");
}
applyDiagnosticReliabilityPatch();
const healthVersion = createHash('sha256').update(Buffer.from(health)).digest('hex').slice(0, 16);
panel = one(panel,
  "    const url = new URL('runtime/diagnostics/health-check.js', new URL('.', location.href));",
  "    const url = new URL('runtime/diagnostics/health-check.js', new URL('.', location.href));\n    url.searchParams.set('v', '" + healthVersion + "');",
  'cache-bust lazy Health Check module URL',
);

fs.writeFileSync(healthPath, health);
const newHealthSri = 'sha384-' + createHash('sha384').update(Buffer.from(health)).digest('base64');
const oldHealthSriMatch = panel.match(/script\.integrity = 'sha384-[^']+'/);
if (!oldHealthSriMatch) throw new Error('Control Panel Health Check SRI assignment not found.');
panel = panel.replace(oldHealthSriMatch[0], "script.integrity = '" + newHealthSri + "'");
fs.writeFileSync(panelPath, panel);

// The overlay applies the first panel SRI before this enhancement mutates the
// panel bundle. Refresh the homepage pin to the exact final bytes, or browsers
// correctly block the complete Expert Control Panel before it can open.
const homepagePath = path.join(root, 'src/pages/index.astro');
let homepage = fs.readFileSync(homepagePath, 'utf8');
const panelSri = 'sha384-' + createHash('sha384').update(Buffer.from(panel)).digest('base64');
const panelSriPattern = /(site-control-panel\.js[^>]*integrity=")sha384-[^"]+(")/;
if (!panelSriPattern.test(homepage)) throw new Error('Homepage Site Control Panel integrity attribute was not found.');
homepage = homepage.replace(panelSriPattern, '$1' + panelSri + '$2');
fs.writeFileSync(homepagePath, homepage);
if (!homepage.includes('integrity="' + panelSri + '"')) throw new Error('Homepage Site Control Panel SRI refresh failed.');

const groupedCss = `\n/* Dense, expandable Health Check category results. */\n.site-control-health-results>.health-result-group{display:block;grid-template-columns:none;padding:0;background:#171922;border:1px solid #343744;border-radius:7px;overflow:hidden}\n.site-control-health-results>.health-result-group>details>summary{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;color:var(--ink);cursor:pointer;font:750 9px ui-monospace,monospace;list-style-position:inside}\n.site-control-health-results>.health-result-group>details>summary b{color:var(--ink)}\n.site-control-health-results .health-result-counts{color:var(--ink-faint);font:650 8px ui-monospace,monospace;text-align:right}\n.site-control-health-results .health-result-items{display:grid;gap:5px;margin:0;padding:0 9px 9px;list-style:none}\n.site-control-health-results .health-result-items>li{display:grid}\n@media(max-width:600px){.site-control-health-results>.health-result-group>details>summary{align-items:flex-start;flex-direction:column;gap:4px}.site-control-health-results .health-result-items>li{grid-template-columns:minmax(0,1fr)}}\n`;
let css = fs.readFileSync(cssPath, 'utf8');
if (!css.includes('health-result-group')) fs.writeFileSync(cssPath, css + groupedCss);
console.log('Enhanced Health Check: grouped controls, route matrix and browser APIs; fixed GET probes; retained the corrected IndexedDB rollback canary; added target-size, tabindex, nested-control, heading and iframe audits; refreshed Health Check SRI.');
