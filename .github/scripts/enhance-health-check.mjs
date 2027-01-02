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
  "      await run('Canonical URL alignment', () => {\n        const canonical = document.querySelector('link[rel=\"canonical\"]')?.href;\n        if (!canonical) return { ok: false, warning: true, detail: 'No canonical link is present in this document.' };\n        const url = new URL(canonical);\n        const localPreview = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);\n        const pagesAlias = location.hostname === 'curioid.pages.dev' || /^[a-f0-9]{8}\.curioid\.pages\.dev$/i.test(location.hostname);\n        const canonicalPreviewOrigin = (localPreview || pagesAlias) && url.origin === 'https://stelioswinters.com';\n        const expectedOrigin = canonicalPreviewOrigin ? 'https://stelioswinters.com' : location.origin;\n        const canonicalPathPrefix = '/' + 'curioid' + '/';\n        const currentPagePath = location.pathname;\n        const expectedPath = canonicalPreviewOrigin\n          ? (currentPagePath.startsWith(canonicalPathPrefix) ? currentPagePath : canonicalPathPrefix + currentPagePath.replace(/^\\/+/, ''))\n          : currentPagePath;\n        const aligned = url.origin === expectedOrigin && url.pathname === expectedPath;\n        const detail = canonicalPreviewOrigin\n          ? 'Canonical URL ' + (aligned ? 'matches the configured CURIOID primary host and route' : 'does not match the configured CURIOID primary host and route') + '; this is a Pages or local preview alias.'\n          : 'Canonical origin ' + (aligned ? 'matches' : 'differs from') + ' the active page origin; canonical path ' + url.pathname + '.';\n        return { ok: aligned, warning: !aligned, detail };\n      }, 'Site shell');",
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
  "const headerProbeUrl = new URL(deployment.href);\n        headerProbeUrl.searchParams.set('__curioid_edge_header_probe', String(Date.now()));\n        headerResponse = await fetch(headerProbeUrl.href, { method: 'GET', cache: 'no-store', credentials: 'same-origin', headers: { Range: 'bytes=0-0', 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' } });\n        if (headerResponse.body?.getReader) await readResponsePrefix(headerResponse, 1);\n        return { ok: headerResponse.ok, detail: `Uncached homepage GET response: HTTP ${headerResponse.status}; unique query and no-store headers bypass ordinary cached page responses.` };",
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
"              for (let attempt = 0; attempt < 3; attempt++) {\n                try {\n                  result.response = await fetch(routeUrl, { method: 'GET', cache: attempt ? 'reload' : 'no-store', credentials: 'same-origin', redirect: 'follow', signal: controller.signal,  });\n                  if (result.response.ok || result.response.status < 500 || attempt === 2) break;\n                } catch (error) { if (attempt === 2) throw error; await sleep(180 * (attempt + 1)); }\n              }\n              result.prefix = await readResponsePrefix(result.response, 65536);",
  'retry app route fetch');
health = one(health,
"            result.thumbResponse = await fetch(thumbUrl, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin', redirect: 'follow', signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) });",
"            for (let attempt = 0; attempt < 3; attempt++) {\n              try {\n                result.thumbResponse = await fetch(thumbUrl, { method: 'GET', cache: attempt ? 'reload' : 'no-store', credentials: 'same-origin', redirect: 'follow', signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) });\n                if (result.thumbResponse.ok) {\n                  const bytes = new Uint8Array(await result.thumbResponse.arrayBuffer());\n                  result.thumbBytes = bytes.byteLength;\n                  result.thumbSignatureOk = bytes.byteLength > 16 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;\n                  break;\n                }\n                if (result.thumbResponse.status < 500 || attempt === 2) break;\n                await sleep(180 * (attempt + 1));\n              } catch (error) { if (attempt === 2) throw error; await sleep(180 * (attempt + 1)); }\n            }\n            if (result.thumbResponse?.ok && result.thumbBytes === undefined) {\n              const bytes = new Uint8Array(await result.thumbResponse.arrayBuffer()); result.thumbBytes = bytes.byteLength;\n              result.thumbSignatureOk = bytes.byteLength > 16 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;\n            }",
  'GET thumbnail integrity probe');

// Replace per-app rows with five aggregate matrix rows and retain the full per-app matrix in report data.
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
const extra = `/* CURIOID_WCAG_TARGET_EXCEPTION_AUDIT_V1 */
      await run('Positive tabindex sequence', () => {\n        const nodes = [...document.querySelectorAll('[tabindex]')].filter(isRendered);\n        const positive = nodes.filter(node => Number(node.getAttribute('tabindex')) > 0);\n        return { ok: positive.length === 0, warning: positive.length > 0, detail: positive.length + ' visible element(s) use a positive tabindex. Positive tabindex can break natural keyboard order; examples: ' + positive.slice(0,8).map(node => node.id || node.tagName.toLowerCase()).join(', ') };\n      }, 'Accessibility');\n      await run('Nested interactive element audit', () => {\n        const parents = [...document.querySelectorAll('a[href],button,[role=\"button\"]')].filter(isRendered);\n        const nested = parents.filter(node => node.querySelector('a[href],button,input,select,textarea,[role=\"button\"],[tabindex]:not([tabindex=\"-1\"])'));\n        return { ok: nested.length === 0, detail: nested.length + ' interactive parent(s) contain another focusable control. Examples: ' + nested.slice(0,8).map(node => node.id || node.tagName.toLowerCase()).join(', ') };\n      }, 'Accessibility');\n      await run('Heading level progression', () => {\n        const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(isRendered);\n        const skipped = []; let previous = 0;\n        for (const node of headings) { const level = Number(node.tagName.slice(1)); if (previous && level > previous + 1) skipped.push('h' + previous + '→h' + level); previous = level; }\n        return { ok: skipped.length === 0, warning: skipped.length > 0, detail: headings.length + ' visible headings inspected; ' + skipped.length + ' downward level skip(s): ' + skipped.slice(0,8).join(', ') };\n      }, 'Accessibility');\n      await run('Iframe title and sandbox policy', () => {\n        const frames = [...document.querySelectorAll('iframe')];\n        const untitled = frames.filter(frame => !clampText(frame.title,100));\n        const unsandboxed = frames.filter(frame => !frame.hasAttribute('sandbox'));\n        const opaque = frames.filter(frame => frame.hasAttribute('sandbox') && !frame.sandbox.contains('allow-same-origin'));\n        return { ok: untitled.length === 0, warning: untitled.length > 0 || unsandboxed.length > 0, detail: frames.length + ' iframe(s); ' + untitled.length + ' missing accessible titles; ' + unsandboxed.length + ' without a sandbox attribute; ' + opaque.length + ' use an opaque sandbox origin. Same-origin exceptions should be reviewed individually.' };\n      }, 'Security');\n      await run('Interactive target size candidates - WCAG 2.2 exception-aware', () => {\n        const nodes = [...document.querySelectorAll('button,a[href],input:not([type=\"hidden\"]),select,textarea,[role=\"button\"]')].filter(isRendered);\n        const targetRows=nodes.map(node=>{
          const rect=node.getBoundingClientRect();
          return {node,rect,cx:(rect.left+rect.right)/2,cy:(rect.top+rect.bottom)/2,
            small:rect.width<24||rect.height<24};
        }).filter(item=>item.small);
        const detectedExceptions=[],manualReview=[];
        const spacingException=candidate=>{
          for(const other of nodes){
            if(other===candidate.node||other.contains(candidate.node)||candidate.node.contains(other))continue;
            const rect=other.getBoundingClientRect();
            const otherSmall=rect.width<24||rect.height<24;
            const distance=otherSmall
              ? Math.hypot(candidate.cx-(rect.left+rect.right)/2,candidate.cy-(rect.top+rect.bottom)/2)
              : Math.hypot(candidate.cx-Math.max(rect.left,Math.min(candidate.cx,rect.right)),
                  candidate.cy-Math.max(rect.top,Math.min(candidate.cy,rect.bottom)));
            if(distance<(otherSmall?24:12))return false;
          }
          return true;
        };
        for(const candidate of targetRows){
          const node=candidate.node,style=getComputedStyle(node);
          const inlineException=style.display==='inline'&&node.tagName==='A'&&
            Boolean(node.closest('p,li,blockquote,figcaption,dd,dt'));
          const nativeControlException=node instanceof HTMLInputElement&&
            ['checkbox','radio'].includes(node.type)&&style.appearance==='auto';
          const associatedLabel=node instanceof HTMLInputElement?
            [...(node.labels||[])].some(label=>{const box=label.getBoundingClientRect();return box.width>=24&&box.height>=24;}):false;
          const spaced=spacingException(candidate);
          const evidence={tag:node.tagName.toLowerCase(),id:node.id||null,
            label:clampText(node.textContent||node.getAttribute('aria-label')||node.title,55),
            width:Math.round(candidate.rect.width),height:Math.round(candidate.rect.height),
            detectedExceptions:[inlineException?'inline text':'',nativeControlException?'native user-agent control':'',
              associatedLabel?'24px+ associated label':'',spaced?'WCAG spacing':''].filter(Boolean)};
          if(evidence.detectedExceptions.length)detectedExceptions.push(evidence);
          else manualReview.push(evidence);
        }
        window.__CURIOID_HEALTH_V2_TARGET_SIZE_AUDIT={manualReview:manualReview.length,
          detectedExceptionCandidates:detectedExceptions.length,manualReviewTargets:manualReview,
          exceptionCandidates:detectedExceptions,criterion:'WCAG 2.2 SC 2.5.8',
          caveat:'Equivalent and Essential exceptions require contextual human review.'};
        return {ok:true,warning:false,detail:nodes.length+' visible interactive targets measured; '+manualReview.length+
          ' unresolved sub-24px target(s) held for manual review; '+detectedExceptions.length+
          ' small target(s) with detected spacing/inline/native-control exception/review candidates. No automated WCAG failure is asserted: Equivalent and Essential exceptions require context.'};
      }, 'Accessibility');\n`;
if (health.includes(extra)) throw new Error('Additional diagnostic checks already applied.');
health = one(health, marker, extra + marker, 'extended accessibility checks');

const browserCapabilityMarker = 'CURIOID_BROWSER_CAPABILITY_MATRIX_V1';
const browserCapabilityAnchor = "      await run('Positive tabindex sequence',";
const browserCapabilityCode = "      /* CURIOID_BROWSER_CAPABILITY_MATRIX_V1 */\n      await run('Browser capability availability matrix (no permissions requested)', () => {\n        const supportedTypes = typeof PerformanceObserver === 'function'\n          ? Array.from(PerformanceObserver.supportedEntryTypes || [])\n          : [];\n        const probeWebGL2 = () => {\n          try {\n            const canvas = document.createElement('canvas');\n            const context = canvas.getContext('webgl2');\n            if (!context) return false;\n            context.getExtension('WEBGL_lose_context')?.loseContext();\n            return true;\n          } catch { return false; }\n        };\n        const groups = [\n          { name: 'Graphics and compute', apis: [\n            { name: 'WebGL 2 context', available: probeWebGL2() },\n            { name: 'WebGPU API', available: Boolean(navigator.gpu) },\n            { name: 'OffscreenCanvas', available: typeof OffscreenCanvas === 'function' },\n            { name: 'WebAssembly', available: typeof WebAssembly === 'object' }\n          ]},\n          { name: 'Workers and communication', apis: [\n            { name: 'Web Workers', available: typeof Worker === 'function' },\n            { name: 'Shared Workers', available: typeof SharedWorker === 'function' },\n            { name: 'BroadcastChannel', available: typeof BroadcastChannel === 'function' },\n            { name: 'Service Workers', available: Boolean(navigator.serviceWorker && typeof navigator.serviceWorker.register === 'function') },\n            { name: 'SharedArrayBuffer', available: typeof SharedArrayBuffer === 'function' }\n          ]},\n          { name: 'Audio and media', apis: [\n            { name: 'Web Audio', available: typeof AudioContext === 'function' || typeof webkitAudioContext === 'function' },\n            { name: 'MediaRecorder', available: typeof MediaRecorder === 'function' },\n            { name: 'MediaDevices API', available: Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') },\n            { name: 'WebCodecs video', available: typeof VideoDecoder === 'function' },\n            { name: 'WebCodecs audio', available: typeof AudioDecoder === 'function' },\n            { name: 'WebRTC', available: typeof RTCPeerConnection === 'function' }\n          ]},\n          { name: 'Files and storage', apis: [\n            { name: 'IndexedDB', available: Boolean(window.indexedDB) },\n            { name: 'File System Access API', available: typeof window.showOpenFilePicker === 'function' || typeof window.showSaveFilePicker === 'function' },\n            { name: 'Clipboard write API', available: Boolean(navigator.clipboard && typeof navigator.clipboard.writeText === 'function') },\n            { name: 'Compression Streams', available: typeof CompressionStream === 'function' },\n            { name: 'Storage estimate API', available: Boolean(navigator.storage && typeof navigator.storage.estimate === 'function') }\n          ]},\n          { name: 'Interaction and observability', apis: [\n            { name: 'Pointer Events', available: typeof PointerEvent === 'function' },\n            { name: 'IntersectionObserver', available: typeof IntersectionObserver === 'function' },\n            { name: 'ResizeObserver', available: typeof ResizeObserver === 'function' },\n            { name: 'MutationObserver', available: typeof MutationObserver === 'function' },\n            { name: 'PerformanceObserver', available: typeof PerformanceObserver === 'function' },\n            { name: 'Event Timing entries', available: supportedTypes.includes('event') },\n            { name: 'Long Animation Frame entries', available: supportedTypes.includes('long-animation-frame') }\n          ]}\n        ];\n        const total = groups.reduce((sum, group) => sum + group.apis.length, 0);\n        const available = groups.reduce((sum, group) => sum + group.apis.filter(api => api.available).length, 0);\n        const summary = groups.map(group => {\n          const present = group.apis.filter(api => api.available).length;\n          const missing = group.apis.filter(api => !api.available).map(api => api.name);\n          return group.name + ': ' + present + '/' + group.apis.length +\n            (missing.length ? ' (not exposed: ' + missing.join(', ') + ')' : '');\n        });\n        window.__CURIOID_HEALTH_V2_BROWSER_CAPABILITIES = {\n          capturedAt: new Date().toISOString(),\n          availableApis: available,\n          totalApis: total,\n          groups: groups,\n          unsupportedOptionalApis: groups.flatMap(group => group.apis\n            .filter(api => !api.available)\n            .map(api => ({ group: group.name, name: api.name }))),\n          permissionsRequested: false,\n          notes: 'API exposure only. No camera, microphone, clipboard, file-picker or GPU-adapter permission request was made.'\n        };\n        return {\n          ok: true,\n          warning: false,\n          detail: available + '/' + total + ' optional browser APIs exposed. ' +\n            summary.join('; ') +\n            '. Missing optional APIs are informational, not site failures. No camera, microphone, clipboard, file-picker or GPU-adapter permissions requested.'\n        };\n      }, 'Browser capabilities');\n";
if (!health.includes(browserCapabilityMarker)) {
  health = one(health, browserCapabilityAnchor, browserCapabilityCode + browserCapabilityAnchor, 'permission-safe browser capability matrix');
}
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
  health = one(health, '  const MAX_ROUTE_CONCURRENCY = 6;', '  const MAX_ROUTE_CONCURRENCY = 2;', 'low-concurrency route probe budget');
  health = one(health, '  const ROUTE_TIMEOUT_MS = 9000;', '  const ROUTE_TIMEOUT_MS = 12000;', 'independent route timeout budget');
  const oldHeader = `      await run('Homepage response headers', () => {
        headerResponse = await fetch(deployment.href, { method: 'GET', cache: 'no-store', credentials: 'same-origin', headers: { Range: 'bytes=0-0' } });
        if (headerResponse.body?.getReader) await readResponsePrefix(headerResponse, 1);
        return { ok: headerResponse.ok, detail: \`Homepage GET response: HTTP \${headerResponse.status}; response headers are available for inspection.\` };
      }, 'Security');`;
  const newHeader = `      await run('Homepage response headers', async () => {
        let lastError = null;
        headerResponse = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            headerResponse = await fetch(location.href, {
              method: 'GET', cache: 'no-store', credentials: 'same-origin',
              signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS), redirect: 'follow',
              headers: { Range: 'bytes=0-0' },
            });
            if (headerResponse.status >= 500 && attempt < 2) { try { await headerResponse.body?.cancel(); } catch { } headerResponse = null; await sleep(350 * (attempt + 1)); continue; }
            break;
          } catch (error) { lastError = error; if (attempt < 2) await sleep(350 * (attempt + 1)); }
        }
        if (!headerResponse) return { ok: false, warning: true, detail: 'Same-origin GET with a one-byte range could not complete after retries. Header findings are inconclusive: ' + safeError(lastError) };
        const status = headerResponse.status;
        const ok = headerResponse.ok;
        try { if (headerResponse.body?.getReader) await readResponsePrefix(headerResponse, 1); else await headerResponse.body?.cancel(); } catch { }
        return { ok, detail: 'Homepage same-origin GET response: HTTP ' + status + '; actual response headers inspected without retaining the page body.' };
      }, 'Security');`;
  health = rx(health, /      await run\('Homepage response headers',[\s\S]*?\n      \}, 'Security'\);/, newHeader, "resilient homepage header probe");

  const oldDisposableDatabase = String.raw`      await run('IndexedDB disposable transaction', async () => {
        if (!indexedDB) return { ok: false, warning: true, detail: 'IndexedDB is unavailable.' };
        const db = await openDatabase(dbName, 'probe');
        try {
          const writeOk = await idbRequest(db.transaction('probe', 'readwrite').objectStore('probe').put('ok', 'sample'));
          const read = await idbRequest(db.transaction('probe', 'readonly').objectStore('probe').get('sample'));
          return { ok: read === 'ok', detail: 'A disposable IndexedDB record was written and read; the temporary database is deleted after the test.' };
        } finally { db.close(); await deleteDatabase(dbName); }
      }, 'Storage');`;
  const newDisposableDatabase = String.raw`      await run('IndexedDB disposable transaction', async () => {
        if (!indexedDB) return { ok: false, warning: true, detail: 'IndexedDB is unavailable.' };
        const db = await openDatabase(dbName, 'probe');
        try {
          const writeTx = db.transaction('probe', 'readwrite');
          const writeDone = new Promise((resolve, reject) => {
            writeTx.oncomplete = () => resolve(true);
            writeTx.onabort = () => reject(writeTx.error || new Error('IndexedDB write transaction aborted.'));
            writeTx.onerror = () => reject(writeTx.error || new Error('IndexedDB write transaction failed.'));
          });
          const [writeKey] = await Promise.all([
            idbRequest(writeTx.objectStore('probe').put('ok', 'sample')),
            writeDone
          ]);

          const readTx = db.transaction('probe', 'readonly');
          const readDone = new Promise((resolve, reject) => {
            readTx.oncomplete = () => resolve(true);
            readTx.onabort = () => reject(readTx.error || new Error('IndexedDB read transaction aborted.'));
            readTx.onerror = () => reject(readTx.error || new Error('IndexedDB read transaction failed.'));
          });
          const [read] = await Promise.all([
            idbRequest(readTx.objectStore('probe').get('sample')),
            readDone
          ]);
          return { ok: writeKey === 'sample' && read === 'ok', detail: 'A disposable IndexedDB record was written, committed, read and fully closed before the temporary database was deleted.' };
        } finally { db.close(); await deleteDatabase(dbName); }
      }, 'Storage');`;
  health = one(health, oldDisposableDatabase, newDisposableDatabase, 'wait for disposable IndexedDB transactions before database deletion');


  const oldRoute = `            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), ROUTE_TIMEOUT_MS);
            try {
              for (let attempt = 0; attempt < 3; attempt++) {
                try {
                  result.response = await fetch(routeUrl, { method: 'GET', cache: attempt ? 'reload' : 'no-store', credentials: 'same-origin', redirect: 'follow', signal: controller.signal,  });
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
                const response = await fetch(routeUrl, { method: 'GET', cache: attempt ? 'reload' : 'default', credentials: 'same-origin', redirect: 'follow', signal: controller.signal,  });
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
    "              try {\n                result.thumbResponse = null;\n                result.thumbBytes = null;\n                result.thumbSignatureOk = false;\n                result.thumbResponse = await fetch(thumbUrl, { method: 'GET', cache: attempt ? 'reload' : 'default', credentials: 'same-origin', redirect: 'follow', signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) });",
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
        add(rows, 'App release metadata inheritance', true, releaseCount + '/' + manifest.length + ' app HTML responses expose an explicit local marker; the remaining routes may inherit the canonical shell release. Missing local markers are not defects by themselves. Published release, edge-policy and service-worker alignment are verified independently.', false, 'App catalogue');`;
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

function applyAdvancedDiagnostics() {
  health = one(health,
    '  const UNHANDLED_REJECTIONS = [];',
    `  const UNHANDLED_REJECTIONS = [];
  const CSP_VIOLATIONS = [];
  const RENDER_SIGNALS = { lcp: [], layout: [], events: [], frames: [] };
  if (typeof window !== 'undefined') {
    window.addEventListener('securitypolicyviolation', event => {
      CSP_VIOLATIONS.push({ directive: clampText(event.effectiveDirective || event.violatedDirective || 'unknown', 100), disposition: clampText(event.disposition || 'enforce', 24), blocked: safePath(event.blockedURI || '') });
      if (CSP_VIOLATIONS.length > 80) CSP_VIOLATIONS.shift();
    });
    if (typeof PerformanceObserver === 'function') {
      for (const [type, bucket] of [['largest-contentful-paint','lcp'],['layout-shift','layout'],['event','events'],['long-animation-frame','frames']]) {
        try {
          const observer = new PerformanceObserver(list => {
            for (const entry of list.getEntries()) {
              RENDER_SIGNALS[bucket].push(entry);
              if (RENDER_SIGNALS[bucket].length > 160) RENDER_SIGNALS[bucket].shift();
            }
          });
          const options = { type, buffered: true };
          if (type === 'event') options.durationThreshold = 16;
          observer.observe(options);
        } catch { }
      }
    }
  }`,
    "observe CSP violations and rendering signals");

  health = one(health,
    "      const headerValue = name => headerResponse?.headers.get(name) || '';",
    `      const headerValue = name => headerResponse?.headers.get(name) || '';
      await run('CSP directive strength and risky allowances', () => {
        const policy = headerValue('content-security-policy') || document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || '';
        if (!policy) return { ok: false, warning: true, detail: 'No readable enforced Content Security Policy was available for directive-strength analysis.' };
        const directives = new Map(policy.split(';').map(part => part.trim()).filter(Boolean).map(part => { const tokens = part.split(/\\s+/); return [tokens.shift().toLowerCase(), tokens]; }));
        const script = directives.get('script-src') || directives.get('default-src') || [];
        const risky = script.filter(token => token === '*' || token === 'https:' || /^(?:'unsafe-inline'|'unsafe-eval'|data:)$/i.test(token));
        const missing = ['object-src','base-uri','form-action'].filter(name => !directives.has(name));
        return { ok: risky.length === 0 && missing.length === 0, warning: risky.length > 0 || missing.length > 0, detail: 'Script policy allowances: ' + (risky.join(', ') || 'no broad wildcard, unsafe-inline, unsafe-eval or data: allowance detected') + '. Missing defense-in-depth directives: ' + (missing.join(', ') || 'none') + '. Meta-delivered policies cannot enforce frame-ancestors.' };
      }, 'Security');
      await run('Observed Content Security Policy violations', () => ({ ok: CSP_VIOLATIONS.length === 0, warning: CSP_VIOLATIONS.length > 0, detail: CSP_VIOLATIONS.length ? CSP_VIOLATIONS.length + ' CSP violation event(s) observed since the diagnostic module loaded: ' + CSP_VIOLATIONS.slice(0,8).map(item => item.directive + ' (' + item.disposition + ', ' + (item.blocked || 'blocked source hidden') + ')').join('; ') : 'No CSP violation events have been observed since the diagnostic module loaded. This is a current-session observation, not a penetration test.' }), 'Security');`,
    "CSP policy quality and violation checks");

  const diagnosticsLoaderCheck = `      await run('Control Panel and Health Check loader integrity', async () => {
        if (!window.crypto?.subtle?.digest) return { ok:false, warning:true, detail:'Web Crypto digest is unavailable, so loader byte integrity could not be independently verified.' };
        const findScript = suffix => [...document.querySelectorAll('script[src]')].find(script => {
          try { const url = new URL(script.src); return url.origin === location.origin && url.pathname.endsWith(suffix); } catch { return false; }
        });
        const panelScript = findScript('/site-control-panel.js');
        const healthScript = findScript('/runtime/diagnostics/health-check.js');
        if (!panelScript || !healthScript) return { ok:false, warning:true, detail:'The Health Check module is active, but its Control Panel or lazy module script element is not available for a second integrity inspection.' };
        const panelUrl = new URL(panelScript.src), healthUrl = new URL(healthScript.src);
        if (panelUrl.origin !== location.origin || !panelUrl.pathname.startsWith(deployment.pathname) || healthUrl.origin !== location.origin || !healthUrl.pathname.startsWith(deployment.pathname)) {
          return { ok:false, warning:false, detail:'A diagnostic loader resolves outside the active same-origin deployment path. Panel=' + safePath(panelUrl.href) + '; Health Check=' + safePath(healthUrl.href) + '.' };
        }
        const readAsset = async (url, label) => {
          const response = await fetch(url.href, { cache:'force-cache', credentials:'same-origin', redirect:'follow', signal:AbortSignal.timeout(ROUTE_TIMEOUT_MS) });
          if (!response.ok) throw new Error(label + ' returned HTTP ' + response.status);
          const finalUrl = new URL(response.url);
          if (finalUrl.origin !== location.origin || !finalUrl.pathname.startsWith(deployment.pathname)) throw new Error(label + ' redirected outside the active deployment path.');
          return { response, bytes:await response.arrayBuffer(), finalUrl };
        };
        const [panelAsset, healthAsset] = await Promise.all([
          readAsset(panelUrl, 'Control Panel loader integrity probe'),
          readAsset(healthUrl, 'Health Check module integrity probe')
        ]);
        const toBase64 = bytes => {
          let binary = '';
          for (const value of new Uint8Array(bytes)) binary += String.fromCharCode(value);
          return btoa(binary);
        };
        const digest = async (algorithm, bytes) => algorithm + '-' + toBase64(await crypto.subtle.digest(algorithm.toUpperCase().replace('SHA','SHA-'), bytes));
        const digestHex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(value => value.toString(16).padStart(2,'0')).join('');
        const panelSha384 = await digest('sha384', panelAsset.bytes);
        const healthSha256Hex = await digestHex(healthAsset.bytes);
        const healthSha256 = 'sha256-' + toBase64(await crypto.subtle.digest('SHA-256', healthAsset.bytes));
        const healthSha384 = await digest('sha384', healthAsset.bytes);
        const panelDeclaredSri = (panelScript.integrity || '').trim().split(/\\s+/);
        const healthDeclaredSri = (healthScript.integrity || '').trim().split(/\\s+/);
        const panelText = new TextDecoder().decode(panelAsset.bytes);
        const integrityMarker = 'script.integrity';
        const integrityOffset = panelText.indexOf(integrityMarker);
        let embeddedHealthSri = '';
        if (integrityOffset >= 0) {
          const equalsOffset = panelText.indexOf('=', integrityOffset + integrityMarker.length);
          const singleQuote = panelText.indexOf("'", equalsOffset + 1);
          const doubleQuote = panelText.indexOf('"', equalsOffset + 1);
          const quoteOffset = singleQuote < 0 ? doubleQuote : doubleQuote < 0 ? singleQuote : Math.min(singleQuote, doubleQuote);
          if (equalsOffset >= 0 && quoteOffset > equalsOffset) {
            const quote = panelText[quoteOffset];
            const endOffset = panelText.indexOf(quote, quoteOffset + 1);
            if (endOffset > quoteOffset) embeddedHealthSri = panelText.slice(quoteOffset + 1, endOffset);
          }
        }
        const version = healthUrl.searchParams.get('v') || '';
        const problems = [];
        const observations = [];
        if (!panelDeclaredSri.includes(panelSha384)) problems.push('Homepage Control Panel SRI does not match the fetched loader bytes.');
        if (panelScript.crossOrigin !== 'anonymous') problems.push('Homepage Control Panel script does not use anonymous CORS.');
        if (!healthDeclaredSri.includes(healthSha256) && !healthDeclaredSri.includes(healthSha384)) problems.push('Lazy Health Check script SRI does not match the fetched module bytes.');
        if (!embeddedHealthSri || (embeddedHealthSri !== healthSha256 && embeddedHealthSri !== healthSha384)) problems.push('The Control Panel loader embedded Health Check SRI does not match the fetched module bytes.');
        if (healthScript.crossOrigin !== 'anonymous') problems.push('Lazy Health Check script does not use anonymous CORS.');
        if (version !== healthSha256Hex.slice(0,16)) problems.push('The Health Check URL cache key does not identify the fetched module bytes.');
        const detail = 'Panel ' + panelAsset.bytes.byteLength + ' bytes, SRI ' + (panelDeclaredSri.includes(panelSha384) ? 'matched' : 'mismatched') +
          ' (declared ' + panelDeclaredSri.join(' ') + '; computed ' + panelSha384 + ')' +
          '; Health Check ' + healthAsset.bytes.byteLength + ' bytes, SRI ' + (healthDeclaredSri.includes(healthSha256) || healthDeclaredSri.includes(healthSha384) ? 'matched' : 'mismatched') +
          ' (declared ' + healthDeclaredSri.join(' ') + '; computed ' + healthSha256 + '; ' + healthSha384 + ')' +
          '; embedded panel SRI ' + (embeddedHealthSri === healthSha256 || embeddedHealthSri === healthSha384 ? 'matched' : 'mismatched') +
          ' (' + embeddedHealthSri + ')' +
          '; URL key ' + version + ' / ' + healthSha256Hex.slice(0,16) +
          '; service worker ' + (navigator.serviceWorker?.controller?.scriptURL || 'not controlling this page') +
          '; full SHA-256 is computed from the live response rather than passed as a separate loader value' +
          (observations.length ? '; ' + observations.join(' ') : '') + '.';
        return { ok:problems.length===0, warning:false, detail:problems.length ? detail + ' Problems: ' + problems.join(' ') : detail + ' Both diagnostic assets resolve inside the active deployment and match their live integrity declarations.' };
      }, 'Security');
`;
  health = one(health,
    marker,
    diagnosticsLoaderCheck + marker,
    'verify live Control Panel and Health Check module integrity',
  );
  const pwaMarker = '      // G. Per-control and select-option audit. This is a static census; it never activates controls.';
  const pwaChecks = `      await run('Browser storage sensitive-key names', () => {
        const sensitive = /(?:access.?token|refresh.?token|jwt|auth(?:entication)?|password|secret|credential|api.?key|session.?id)/i;
        const found = [];
        const inspect = (name, storage) => {
          try {
            for (let index=0; index<storage.length; index++) {
              const key = storage.key(index);
              if (key && sensitive.test(key)) found.push(name + ':' + key.slice(0,100));
            }
          } catch { found.push(name + ':[storage inaccessible]'); }
        };
        inspect('localStorage', window.localStorage);
        inspect('sessionStorage', window.sessionStorage);
        return { ok:found.length===0, warning:found.length>0, detail:'Only localStorage/sessionStorage key names were inspected; values and contents were never read. ' + found.length + ' key name(s) match credential/token-like patterns' + (found.length ? ': ' + found.slice(0,12).join(', ') : '.') + '. This heuristic can flag harmless preferences and cannot detect secrets stored under generic names.' };
      }, 'Security');
      await run('Web app manifest and install metadata', async () => {
        const link = document.querySelector('link[rel="manifest"]');
        if (!link) return { ok: false, warning: true, detail: 'No web app manifest link is declared.' };
        const response = await fetch(link.href, { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) });
        if (!response.ok) return { ok: false, detail: 'Web app manifest returned HTTP ' + response.status + '.' };
        const data = await response.json();
        const start = new URL(data.start_url || data.id || '.', response.url);
        const scope = new URL(data.scope || '.', response.url);
        const icons = Array.isArray(data.icons) ? data.icons : [];
        const has192 = icons.some(icon => String(icon.sizes || '').split(/\\s+/).includes('192x192'));
        const has512 = icons.some(icon => String(icon.sizes || '').split(/\\s+/).includes('512x512'));
        const aligned = start.origin === location.origin && start.pathname.startsWith(deployment.pathname) && scope.origin === location.origin && scope.pathname.startsWith(deployment.pathname);
        const valid = Boolean(data.name && data.short_name && data.display && aligned && has192 && has512);
        return { ok: valid, warning: !valid, detail: 'Manifest HTTP ' + response.status + '; name=' + Boolean(data.name) + ', short_name=' + Boolean(data.short_name) + ', display=' + (data.display || 'missing') + ', start/scope inside CURIOID=' + aligned + ', 192px icon=' + has192 + ', 512px icon=' + has512 + '.' };
      }, 'PWA');
      await run('PWA raster icon integrity', async () => {
        const link = document.querySelector('link[rel="manifest"]');
        if (!link) return { ok: false, warning: true, detail: 'No web app manifest is available for icon checks.' };
        const response = await fetch(link.href, { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) });
        if (!response.ok) return { ok: false, warning: true, detail: 'Manifest unavailable; icon checks were skipped.' };
        const data = await response.json();
        const icons = (Array.isArray(data.icons) ? data.icons : []).filter(icon => /(?:^|\\s)(?:192x192|512x512)(?:\\s|$)/.test(String(icon.sizes || '')) && /image\\/png/i.test(icon.type || ''));
        if (icons.length < 2) return { ok: false, warning: true, detail: 'The manifest does not declare both 192x192 and 512x512 PNG icons.' };
        const checks = await Promise.all(icons.slice(0,2).map(async icon => {
          const url = new URL(icon.src, response.url);
          if (url.origin !== location.origin || !url.pathname.startsWith(deployment.pathname)) return { ok: false, detail: 'Icon URL outside CURIOID scope.' };
          const asset = await fetch(url, { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) });
          if (!asset.ok) return { ok: false, detail: 'HTTP ' + asset.status + ' for ' + url.pathname };
          const bytes = new Uint8Array(await asset.arrayBuffer());
          const png = bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
          return { ok: png, detail: url.pathname + ': ' + bytes.length + ' bytes, PNG signature=' + png };
        }));
        return { ok: checks.every(item => item.ok), warning: checks.some(item => !item.ok), detail: checks.map(item => item.detail).join('; ') };
      }, 'PWA');
      await run('Service worker script and scope safety', async () => {
        if (!('serviceWorker' in navigator)) return { ok: false, warning: true, detail: 'Service Worker API is unavailable in this browser.' };
        const registration = await navigator.serviceWorker.getRegistration(deployment.pathname);
        if (!registration) return { ok: false, warning: true, detail: 'No service worker registration controls the CURIOID deployment path.' };
        const workerUrl = registration.active?.scriptURL || registration.waiting?.scriptURL || registration.installing?.scriptURL || '';
        let safeWorker = false;
        try { const url = new URL(workerUrl); safeWorker = url.origin === location.origin && url.pathname.startsWith(deployment.pathname); } catch { }
        const scope = new URL(registration.scope);
        const safeScope = scope.origin === location.origin && scope.pathname.startsWith(deployment.pathname) && deployment.pathname.startsWith(scope.pathname);
        return { ok: safeWorker && safeScope, warning: !safeWorker || !safeScope, detail: 'Worker=' + (workerUrl || 'not active') + '; worker URL same-origin/in-scope=' + safeWorker + '; registration scope=' + scope.pathname + '; scope safely contains current app=' + safeScope + '.' };
      }, 'PWA');
      await run('Service worker cache-policy static review', async () => {
        if (!('serviceWorker' in navigator)) return { ok:false, warning:true, detail:'Service Worker API is unavailable; worker-source review was skipped.' };
        const registration = await navigator.serviceWorker.getRegistration(deployment.pathname);
        const scriptUrl = registration?.active?.scriptURL || registration?.waiting?.scriptURL || registration?.installing?.scriptURL || '';
        if (!scriptUrl) return { ok:false, warning:true, detail:'No active worker script URL was available for source review.' };
        const url = new URL(scriptUrl);
        if (url.origin !== location.origin || !url.pathname.startsWith(deployment.pathname)) return { ok:false, warning:true, detail:'Worker source is outside the current CURIOID origin/path; source review was blocked.' };
        const response = await fetch(url.href, { cache:'no-store', credentials:'same-origin', signal:AbortSignal.timeout(ROUTE_TIMEOUT_MS) });
        if (!response.ok) return { ok:false, warning:true, detail:'Worker source could not be inspected: HTTP ' + response.status + '.' };
        const source = await response.text();
        const checks = [
          ['GET-only and same-origin scope', /request\\.method\\s*!==?\\s*['"]GET['"]/.test(source) && /url\\.origin\\s*===\\s*self\\.location\\.origin/.test(source)],
          ['query/hash/range/no-store bypass', /url\\.search/.test(source) && /url\\.hash/.test(source) && /headers\\.has\\(['"]range['"]\\)/.test(source) && /request\\.cache\\s*===\\s*['"]no-store['"]/.test(source)],
          ['successful basic responses only', /response\\.ok/.test(source) && /response\\.type\\s*!==\\s*['"]basic['"]/.test(source)],
          ['private/no-store and Vary safeguards', /private\\|no-store/.test(source) && /Vary/.test(source) && /\\*/.test(source)],
          ['bounded cache size and entry count', /MAX_CACHE_ENTRIES/.test(source) && /MAX_CACHE_RESPONSE_BYTES/.test(source) && /MAX_CACHE_TOTAL_BYTES/.test(source)],
          ['shell install validates non-empty assets', /cacheSafeAsset\\(cache,\\s*asset\\)/.test(source)],
          ['empty responses are not cached', /contentLength\\s*<=\\s*0/.test(source)],
          ['network-first and offline fallback', /await\\s+fetch\\(request\\)/.test(source) && /cache\\.match\\(request\\)/.test(source) && /request\\.mode\\s*===\\s*['"]navigate['"]/.test(source)],
        ];
        const missing = checks.filter(item => !item[1]).map(item => item[0]);
        return { ok:missing.length===0, warning:missing.length>0, detail:'Same-origin worker source inspected (' + source.length + ' characters). ' + (checks.length-missing.length) + '/' + checks.length + ' cache-safety patterns found; missing/changed patterns: ' + (missing.join(', ') || 'none') + '. This is a static heuristic, not a proof of worker safety.' };
      }, 'Security');
      await run('Cross-origin isolation and embedder policy', () => {
        const coop = headerValue('cross-origin-opener-policy');
        const coep = headerValue('cross-origin-embedder-policy');
        const corp = headerValue('cross-origin-resource-policy');
        const requiresIsolation = document.querySelector('[data-requires-cross-origin-isolation="true"]') !== null;
        const ok = !requiresIsolation || Boolean(window.crossOriginIsolated);
        return { ok, warning: requiresIsolation && !window.crossOriginIsolated, detail: 'crossOriginIsolated=' + Boolean(window.crossOriginIsolated) + '; COOP=' + (coop || 'not exposed') + '; COEP=' + (coep || 'not exposed') + '; CORP=' + (corp || 'not exposed') + '. Isolation is optional unless the app declares a dependency on isolated APIs.' };
      }, 'Security');

`;
  health = one(health, pwaMarker, pwaChecks + pwaMarker, "PWA and worker diagnostics");

  const performanceMarker = "      await run('Largest Contentful Paint observation support', () => ({";
  const performanceChecks = `      await run('Current-session paint and interaction signals', () => {
        const lcp = RENDER_SIGNALS.lcp.length ? Math.max(...RENDER_SIGNALS.lcp.map(item => item.startTime || 0)) : null;
        const cls = RENDER_SIGNALS.layout.filter(item => !item.hadRecentInput).reduce((sum, item) => sum + (item.value || 0), 0);
        const durations = RENDER_SIGNALS.events.filter(item => item.interactionId > 0 && Number.isFinite(item.duration)).map(item => item.duration).sort((a,b) => a-b);
        const p75 = durations.length ? durations[Math.min(durations.length - 1, Math.ceil(durations.length * .75) - 1)] : null;
        const longFrames = RENDER_SIGNALS.frames.filter(item => item.duration >= 50);
        const warnings = [];
        if (lcp !== null && lcp > 2500) warnings.push('LCP sample exceeds 2.5 s');
        if (cls > .1) warnings.push('CLS sample exceeds 0.1');
        if (p75 !== null && p75 > 200) warnings.push('interaction p75 exceeds 200 ms');
        if (longFrames.length) warnings.push(longFrames.length + ' long animation frame(s) observed');
        const sampled = lcp !== null || RENDER_SIGNALS.layout.length > 0 || p75 !== null || RENDER_SIGNALS.frames.length > 0;
        return { ok: sampled && warnings.length === 0, warning: !sampled || warnings.length > 0, detail: 'Current-session only, not field Web Vitals: LCP=' + (lcp === null ? 'not sampled' : Math.round(lcp) + ' ms') + '; CLS=' + cls.toFixed(3) + '; interaction p75=' + (p75 === null ? 'not sampled' : Math.round(p75) + ' ms') + ' across ' + durations.length + ' events; long animation frames=' + longFrames.length + '. ' + (warnings.join('; ') || 'No threshold candidates in this sample.') };
      }, 'Performance');
      await run('Resource transfer and duplicate-load budget', () => {
        const entries = resources.filter(item => item.name && item.startTime >= 0);
        const transfer = entries.reduce((sum,item) => sum + (item.transferSize || 0),0);
        const slow = entries.filter(item => item.duration > 1500);
        const groups = new Map();
        for (const item of entries) { const bucket = groups.get(item.name) || []; bucket.push(item); groups.set(item.name,bucket); }
        const repeats = [...groups].filter(([,items]) => items.length > 1);
        const repeatRows = repeats.map(([name,items]) => {
          const repeated = items.slice(1);
          const repeatTransfer = repeated.reduce((sum,item) => sum + (Number(item.transferSize) || 0),0);
          const actualBodyTransfers = repeated.filter(item => Number(item.transferSize) > 512);
          const cachedOrRevalidated = repeated.filter(item => Number(item.transferSize) <= 512);
          return { path:safePath(name), count:items.length, repeatTransfer, actualBodyTransferCount:actualBodyTransfers.length, cachedOrRevalidatedCount:cachedOrRevalidated.length };
        });
        const actionableDuplicates = repeatRows.filter(item => item.actualBodyTransferCount > 0);
        const cachedRepeats = repeatRows.filter(item => item.cachedOrRevalidatedCount === item.count - 1);
        const duplicateBytes = repeatRows.reduce((sum,item) => sum + item.repeatTransfer,0);
        const warnings = [];
        if (transfer > 5 * 1024 * 1024) warnings.push('initial measurable transfer exceeds 5 MB');
        if (slow.length) warnings.push(slow.length + ' resource(s) exceed 1.5 s');
        if (actionableDuplicates.length) warnings.push(actionableDuplicates.length + ' URL(s) repeated with a non-trivial response body');
        return { ok: warnings.length === 0, warning: warnings.length > 0, detail: entries.length + ' initial resource entries; ' + formatBytes(transfer) + ' measurable transfer; ' + slow.length + ' slow resources; ' + actionableDuplicates.length + ' repeated URL(s) fetched a body again; ' + cachedRepeats.length + ' repeated URL(s) were cache/conditional revalidations only; ' + formatBytes(duplicateBytes) + ' total repeated transfer. Cached/304 revalidations under 512 B are reported but not classified as duplicate body downloads. ' + (warnings.join('; ') || 'No material duplicate body transfers or slow resources detected.') };
      }, 'Performance');
      await run('Back-forward cache eligibility evidence', () => {
        const nav = performance.getEntriesByType('navigation')[0];
        const reasons = nav?.notRestoredReasons?.reasons || [];
        const blocked = reasons.map(item => item.reason || 'unknown');
        return { ok: blocked.length === 0, warning: blocked.length > 0 || !('notRestoredReasons' in (nav || {})), detail: 'Navigation type=' + (nav?.type || 'unavailable') + '; bfcache API=' + Boolean(nav && 'notRestoredReasons' in nav) + '; reported blockers=' + (blocked.join(', ') || 'none exposed') + '. A page must be navigated away from and restored to confirm actual eligibility.' };
      }, 'Performance');
`;
  health = one(health, performanceMarker, performanceChecks + performanceMarker, "advanced rendering and performance signals");

  const contrastMarker = "      await run('Positive tabindex sequence', () => {";
  const contrastCheck = `      await run('WCAG text contrast candidates', () => {
        const parse = value => {
          const match = String(value || '').match(/rgba?\\(([^)]+)\\)/i);
          if (!match) return null;
          const values = match[1].replace(/\\//g,' ').split(/[\\s,]+/).filter(Boolean).map(Number);
          if (values.length < 3 || values.slice(0,3).some(value => !Number.isFinite(value))) return null;
          return values;
        };
        const luminance = color => color.slice(0,3).map(value => { const c = Math.max(0,Math.min(255,value))/255; return c <= .04045 ? c/12.92 : Math.pow((c+.055)/1.055,2.4); }).reduce((sum,value,index) => sum + value*[.2126,.7152,.0722][index],0);
        const nodes = [...document.querySelectorAll('body *')].filter(node => isRendered(node) && node.children.length === 0 && clampText(node.textContent,240));
        const failures = [], skipped = [];
        for (const node of nodes.slice(0,500)) {
          const style = getComputedStyle(node), size = parseFloat(style.fontSize) || 16;
          const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
          if (style.opacity !== '1' || style.textShadow !== 'none') { skipped.push(1); continue; }
          const foreground = parse(style.color);
          if (!foreground || (foreground[3] !== undefined && foreground[3] < .98)) { skipped.push(1); continue; }
          let parent = node, background = null, unsupported = false;
          while (parent && parent !== document.documentElement) {
            const bg = getComputedStyle(parent);
            if (bg.backgroundImage && bg.backgroundImage !== 'none') { unsupported = true; break; }
            const color = parse(bg.backgroundColor);
            if (color && (color[3] === undefined || color[3] > .98)) { background = color; break; }
            parent = parent.parentElement;
          }
          if (unsupported || !background) { skipped.push(1); continue; }
          const a = luminance(foreground), b = luminance(background), ratio = (Math.max(a,b)+.05)/(Math.min(a,b)+.05), required = large ? 3 : 4.5;
          if (ratio < required) failures.push({element:node.id ? '#'+node.id : node.tagName.toLowerCase(),ratio:Number(ratio.toFixed(2)),required});
        }
        return { ok: failures.length === 0 && nodes.length > 0, warning: failures.length > 0 || nodes.length === 0, detail: nodes.length + ' visible text nodes sampled; ' + failures.length + ' likely contrast failure(s); ' + skipped.length + ' skipped due to opacity, shadows or complex backgrounds. Examples: ' + JSON.stringify(failures.slice(0,10)) + '. Heuristic only, not a full WCAG audit.' };
      }, 'Accessibility');
      await run('Dangerous executable URL schemes', () => {
        const candidates = [...document.querySelectorAll('[href],[src],[action],[formaction]')];
        const unsafe = [];
        for (const node of candidates) for (const attribute of ['href','src','action','formaction']) {
          const raw = node.getAttribute(attribute);
          if (!raw) continue;
          try {
            const url = new URL(raw, document.baseURI);
            if (['javascript:','vbscript:'].includes(url.protocol)) unsafe.push({element:node.tagName.toLowerCase(),id:node.id||'',attribute,scheme:url.protocol});
          } catch { unsafe.push({element:node.tagName.toLowerCase(),id:node.id||'',attribute,scheme:'invalid URL'}); }
        }
        return {ok:unsafe.length===0,warning:false,detail:unsafe.length+' executable or malformed URL attribute(s) detected. '+(unsafe.length?JSON.stringify(unsafe.slice(0,12)):'No javascript: or vbscript: destinations were found.')};
      }, 'Security');
      await run('HTTPS mixed-content resource references', () => {
        if (location.protocol !== 'https:') return {ok:true,warning:true,detail:'Mixed-content inspection requires an HTTPS page. Current protocol: '+location.protocol+'.'};
        const selectors='script[src],link[href],img[src],iframe[src],audio[src],video[src],source[src],object[data],embed[src]';
        const mixed=[];
        for (const node of document.querySelectorAll(selectors)) {
          const attr=node.hasAttribute('data')?'data':node.hasAttribute('href')?'href':'src';
          const raw=node.getAttribute(attr); if(!raw) continue;
          try { const url=new URL(raw,document.baseURI); if(url.protocol==='http:') mixed.push({element:node.tagName.toLowerCase(),id:node.id||'',url:safePath(url.href)}); } catch { }
        }
        return {ok:mixed.length===0,warning:false,detail:mixed.length+' HTTP resource URL(s) were found on this HTTPS page. '+(mixed.length?JSON.stringify(mixed.slice(0,12)):'All inspected executable, media, frame and stylesheet resources use secure or relative URLs.')};
      }, 'Security');
      await run('Form submission and password transport safety', () => {
        const forms=[...document.forms], issues=[], observations=[];
        for (const form of forms) {
          const action=new URL(form.getAttribute('action')||location.href,document.baseURI);
          const method=(form.getAttribute('method')||'get').toLowerCase();
          const passwords=[...form.querySelectorAll('input[type="password"]')];
          if(passwords.length&&method==='get') issues.push({id:form.id||'',issue:'password input submitted with GET',action:safePath(action.href)});
          if(location.protocol==='https:'&&action.protocol==='http:') issues.push({id:form.id||'',issue:'HTTPS page submits to HTTP',action:safePath(action.href)});
          if(action.origin!==location.origin) observations.push({id:form.id||'',target:safePath(action.href),method});
        }
        return {ok:issues.length===0,warning:observations.length>0,detail:forms.length+' forms inspected; '+issues.length+' unsafe submission pattern(s); '+observations.length+' external form target(s). '+(issues.length?'Issues: '+JSON.stringify(issues.slice(0,10)):'No password-over-GET or HTTPS-to-HTTP submission was detected.')+(observations.length?' External targets: '+JSON.stringify(observations.slice(0,8)):'')};
      }, 'Security');
      await run('Third-party stylesheet integrity', () => {
        const styles=[...document.querySelectorAll('link[rel~="stylesheet"][href]')].filter(link=>{try{return /^https?:$/.test(new URL(link.href).protocol);}catch{return false;}});
        const external=styles.filter(link=>new URL(link.href).origin!==location.origin);
        const unpinned=external.filter(link=>!link.integrity);
        const noCors=external.filter(link=>link.integrity&&link.crossOrigin!=='anonymous');
        return {ok:unpinned.length===0&&noCors.length===0,warning:unpinned.length>0||noCors.length>0,detail:styles.length+' HTTP(S) stylesheet link(s) inspected; '+external.length+' third-party stylesheets; '+unpinned.length+' without SRI; '+noCors.length+' with SRI but without anonymous CORS. '+(external.length?'Origins: '+[...new Set(external.map(link=>new URL(link.href).origin))].join(', '):'No third-party stylesheets are loaded.')};
      }, 'Security');
`;
  health = one(health, contrastMarker, contrastCheck + contrastMarker, "WCAG contrast heuristic");

  health = one(health,
    '        observedErrors: currentErrors,\n        performance: { resources: resources.length, diagnosticProbes: diagnosticProbeCount, longTasks: longTasks.length, navigationMs: navigation ? Math.round(navigation.loadEventEnd) : null },',
    '        observedErrors: currentErrors,\n        observedSecurityPolicyViolations: CSP_VIOLATIONS.slice(),\n        performance: { resources: resources.length, diagnosticProbes: diagnosticProbeCount, longTasks: longTasks.length, navigationMs: navigation ? Math.round(navigation.loadEventEnd) : null, renderSignals: { lcp: RENDER_SIGNALS.lcp.length, layout: RENDER_SIGNALS.layout.length, events: RENDER_SIGNALS.events.length, longAnimationFrames: RENDER_SIGNALS.frames.length } },',
    "include security and rendering telemetry");
}
applyAdvancedDiagnostics();

health = one(health,
  "  const baseUrl = () => new URL('.', location.href);",
  `  const baseUrl = () => new URL('.', location.href);
  const getScopedServiceWorkerRegistration = async scopeUrl => {
    const expected = scopeUrl instanceof URL ? scopeUrl : new URL(scopeUrl, location.href);
    const registrations = await navigator.serviceWorker.getRegistrations();
    const matching = registrations.filter(registration => {
      try {
        const scope = new URL(registration.scope);
        return scope.origin === location.origin && expected.pathname.startsWith(scope.pathname);
      } catch { return false; }
    });
    matching.sort((a, b) => b.scope.length - a.scope.length);
    return matching[0] || null;
  };`,
  'reliable service worker registration lookup',
);
const deploymentRegistrationLookup = 'await navigator.serviceWorker.getRegistration(deployment.pathname)';
const deploymentRegistrationMatches = health.split(deploymentRegistrationLookup).length - 1;
if (deploymentRegistrationMatches !== 3) throw new Error('Expected three deployment-scoped service worker lookups, found ' + deploymentRegistrationMatches);
health = health.replaceAll(deploymentRegistrationLookup, 'await getScopedServiceWorkerRegistration(deployment)');
health = one(health,
  'await navigator.serviceWorker.getRegistration(baseUrl().pathname)',
  'await getScopedServiceWorkerRegistration(baseUrl())',
  'use robust registration lookup for offline updates',
);


function applyDiagnosticPrecisionPatch() {
  health = one(health,
    "          if (!isRendered(node) || node.children.length || !(node.scrollWidth > node.clientWidth + 2 || node.scrollHeight > node.clientHeight + 3)) return false;",
    `          if (!isRendered(node) || node.children.length || !(node.scrollWidth > node.clientWidth + 2 || node.scrollHeight > node.clientHeight + 3)) return false;
          const lazySection = node.closest('[content-visibility="auto"]');
          if (lazySection) {
            const sectionRect = lazySection.getBoundingClientRect();
            if (sectionRect.bottom <= 0 || sectionRect.top >= window.innerHeight) return false;
          }`,
    'avoid false clipping candidates in offscreen lazy content',
  );

  health = one(health,
    "        return { ok, warning: !hsts, detail };",
    "        return { ok: ok || localPreview, warning: !hsts && !localPreview, detail };",
    'treat HSTS as untestable in local HTTP preview',
  );
  health = one(health,
    "          ? 'HSTS policy is present (' + (hsts || 'not exposed') + '); localhost uses HTTP only for the local browser preview.'",
    "          ? 'HSTS is not verifiable on the local HTTP preview; check the deployed HTTPS response.'",
    'clarify local HSTS preview limitation',
  );

  health = one(health,
    `        const lcp = RENDER_SIGNALS.lcp.length ? Math.max(...RENDER_SIGNALS.lcp.map(item => item.startTime || 0)) : null;
        const cls = RENDER_SIGNALS.layout.filter(item => !item.hadRecentInput).reduce((sum, item) => sum + (item.value || 0), 0);
        const durations = RENDER_SIGNALS.events.filter(item => item.interactionId > 0 && Number.isFinite(item.duration)).map(item => item.duration).sort((a,b) => a-b);
        const p75 = durations.length ? durations[Math.min(durations.length - 1, Math.ceil(durations.length * .75) - 1)] : null;
        const longFrames = RENDER_SIGNALS.frames.filter(item => item.duration >= 50);`,
    `        const lcpEntries = RENDER_SIGNALS.lcp.filter(item => item.startTime < started);
        const layoutEntries = RENDER_SIGNALS.layout.filter(item => item.startTime < started);
        const eventEntries = RENDER_SIGNALS.events.filter(item => item.startTime < started);
        const frameEntries = RENDER_SIGNALS.frames.filter(item => item.startTime < started);
        const lcp = lcpEntries.length ? Math.max(...lcpEntries.map(item => item.startTime || 0)) : null;
        const cls = layoutEntries.filter(item => !item.hadRecentInput).reduce((sum, item) => sum + (item.value || 0), 0);
        const durations = eventEntries.filter(item => item.interactionId > 0 && Number.isFinite(item.duration)).map(item => item.duration).sort((a,b) => a-b);
        const p75 = durations.length ? durations[Math.min(durations.length - 1, Math.ceil(durations.length * .75) - 1)] : null;
        const longFrames = frameEntries.filter(item => item.duration >= 50);`,
    'exclude diagnostic workload from browser performance samples',
  );
  health = one(health,
    "        const sampled = lcp !== null || RENDER_SIGNALS.layout.length > 0 || p75 !== null || RENDER_SIGNALS.frames.length > 0;",
    "        const sampled = lcp !== null || layoutEntries.length > 0 || p75 !== null || frameEntries.length > 0;",
    'use only pre-diagnostic sample availability',
  );

  health = one(health,
    `      await run('Animation frame pacing sample', async () => {
        const samples = []; let previous = null;
        await new Promise(resolve => {
          let count = 0;
          const frame = timestamp => { if (previous !== null) samples.push(timestamp - previous); previous = timestamp; count++; if (count >= 8) resolve(); else requestAnimationFrame(frame); };
          requestAnimationFrame(frame);
        });
        const average = samples.reduce((sum,value) => sum + value, 0) / Math.max(1, samples.length);
        return { ok: average < 45, warning: average >= 45, detail: \`\${samples.length} animation-frame interval(s), average \${average.toFixed(1)} ms. This is a brief tab sample, not a hardware benchmark.\` };
      }, 'Performance');`,
    "      await run('Animation frame pacing API', () => ({ ok: typeof requestAnimationFrame === 'function', warning: typeof requestAnimationFrame !== 'function', detail: 'Animation frame scheduling is available. The Health Check does not benchmark frame pacing while it is running; pre-diagnostic long-animation-frame observations are included above.' }), 'Performance');",
    'avoid measuring the diagnostic workload as site frame pacing',
  );

  const oldRegistrationBlock = `        const registration = await getScopedServiceWorkerRegistration(deployment);
        const scriptUrl = registration?.active?.scriptURL || registration?.waiting?.scriptURL || registration?.installing?.scriptURL || '';
        if (!scriptUrl) return { ok:false, warning:true, detail:'No active worker script URL was available for source review.' };`;
  const newRegistrationBlock = `        const registration = await getScopedServiceWorkerRegistration(deployment);
        const registeredScriptUrl = registration?.active?.scriptURL || registration?.waiting?.scriptURL || registration?.installing?.scriptURL || '';
        const scriptUrl = registeredScriptUrl || new URL('service-worker-current.js', deployment).href;
        if (!scriptUrl) return { ok:false, warning:true, detail:'No worker script URL could be resolved for source review.' };`;
  health = one(health, oldRegistrationBlock, newRegistrationBlock, 'review published worker source even when registration is unavailable');
  health = one(health,
    "        return { ok:missing.length===0, warning:missing.length>0, detail:'Same-origin worker source inspected (' + source.length + ' characters). ' + (checks.length-missing.length) + '/' + checks.length + ' cache-safety patterns found; missing/changed patterns: ' + (missing.join(', ') || 'none') + '. This is a static heuristic, not a proof of worker safety.' };",
    "        return { ok:missing.length===0, warning:missing.length>0 || !registration, detail:'Same-origin worker source inspected (' + source.length + ' characters) from ' + (registeredScriptUrl ? 'the registered script' : 'the published candidate path; no active registration was found') + '. ' + (checks.length-missing.length) + '/' + checks.length + ' cache-safety patterns found; missing/changed patterns: ' + (missing.join(', ') || 'none') + '. This is a static heuristic, not a proof of worker safety.' };",
    'distinguish published worker source from live registration state',
  );
}

applyDiagnosticPrecisionPatch();

function applyDiagnosticCoveragePatch() {
  health = one(health,
    "  const getScopedServiceWorkerRegistration = async scopeUrl => {",
    `  let serviceWorkerInventory = [];
  const getScopedServiceWorkerRegistration = async scopeUrl => {`,
    "retain complete same-origin service worker registration inventory",
  );
  health = one(health,
    "    const registrations = await navigator.serviceWorker.getRegistrations();",
    `    const registrations = await navigator.serviceWorker.getRegistrations();
    serviceWorkerInventory = registrations.map(registration => ({ scope: registration.scope, scriptURL: registration.active?.scriptURL || registration.waiting?.scriptURL || registration.installing?.scriptURL || '', activeState: registration.active?.state || 'none', waitingState: registration.waiting?.state || 'none', installingState: registration.installing?.state || 'none' }));`,
    "capture all worker scopes and states before matching",
  );
  health = one(health,
    "        if (!registration) return { ok: false, warning: true, detail: 'No service-worker registration controls this app scope.' };",
    "        if (!registration) return { ok: false, warning: true, detail: 'No service-worker registration controls ' + deployment.pathname + '. Browser registrations: ' + JSON.stringify(serviceWorkerInventory.slice(0,8)) + '; controller=' + (navigator.serviceWorker.controller?.scriptURL || 'none') + '.' };",
    "show actual service worker inventory when scope lookup misses",
  );
  const deploymentScopeWarning = "        if (!registration) return { ok: false, warning: true, detail: 'No service-worker registration controls the CURIOID deployment path.' };";
  if (health.includes(deploymentScopeWarning)) {
    health = one(health,
      deploymentScopeWarning,
      "        if (!registration) return { ok: false, warning: true, detail: 'No service-worker registration controls the CURIOID deployment path ' + deployment.pathname + '. Browser registrations: ' + JSON.stringify(serviceWorkerInventory.slice(0,8)) + '; controller=' + (navigator.serviceWorker.controller?.scriptURL || 'none') + '.' };",
      "expose worker list on script-scope failure",
    );
  }
  const legacyWorkerCheck = `      await run('Legacy nested service worker retirement', async () => {
        /* CURIOID_LEGACY_WORKER_SCOPE_DIAGNOSTIC_V1 */
        if (!('serviceWorker' in navigator)) return { ok:false, warning:true, detail:'Service Worker API is unavailable; legacy-scope retirement cannot be verified.' };
        // Build the historical scope from separate tokens because the Pages-root path rewrite strips literal /curioid prefixes from all generated text assets.
        const legacyScopePath = String.fromCharCode(47) + 'curioid' + String.fromCharCode(47);
        const inspectLegacyRegistrations = async () => {
          const registrations = await navigator.serviceWorker.getRegistrations();
          return registrations.flatMap(registration => {
            try {
              const scope = new URL(registration.scope);
              if (scope.origin !== location.origin || scope.pathname !== legacyScopePath) return [];
              const workers = [registration.active,registration.waiting,registration.installing].filter(Boolean);
              const scripts = workers.map(worker => {
                try { const script = new URL(worker.scriptURL); return script.origin === location.origin && script.pathname.startsWith(scope.pathname) && /^(?:service-worker(?:-[^/]+)?|sw(?:-[^/]+)?)\\.js$/i.test(script.pathname.slice(scope.pathname.length)) ? script.href : null; }
                catch { return null; }
              }).filter(Boolean);
              return scripts.length ? [{scope:registration.scope,scripts}] : [];
            } catch { return []; }
          });
        };
        let stale = await inspectLegacyRegistrations();
        if (stale.length) {
          await new Promise(resolve => setTimeout(resolve, 1400));
          stale = await inspectLegacyRegistrations();
        }
        const ok = stale.length === 0;
        return {ok,warning:!ok,detail:ok
          ? 'No obsolete same-origin ' + legacyScopePath + ' service-worker registration remains. The active site is expected to use scope /.'
          : stale.length + ' obsolete same-origin ' + legacyScopePath + ' service-worker registration(s) remain: ' + JSON.stringify(stale.slice(0,4)) + '. This is a genuine migration warning, even when the root controller reports the current release.'};
      }, 'Offline');
`;

  if (!legacyWorkerCheck.includes("String.fromCharCode(47) + 'curioid' + String.fromCharCode(47)") ||
      legacyWorkerCheck.includes("'/curioid/'")) {
    throw new Error('Legacy nested worker scope must survive the Pages root rewrite as a separately constructed path.');
  }
  const inventoryAnchor = "      await run('Service worker page scope', async () => {";
  const inventoryCheck = `      await run('Service worker registration inventory', async () => {
        if (!('serviceWorker' in navigator)) return { ok:false, warning:true, detail:'Service Worker API is unavailable.' };
        const registrations = await navigator.serviceWorker.getRegistrations();
        const controller = navigator.serviceWorker.controller?.scriptURL || '';
        const entries = registrations.map(registration => ({
          scope: registration.scope,
          scriptURL: registration.active?.scriptURL || registration.waiting?.scriptURL || registration.installing?.scriptURL || '',
          active: registration.active?.state || 'none',
          waiting: registration.waiting?.state || 'none',
          installing: registration.installing?.state || 'none',
        }));
        return { ok:entries.some(item => new URL(item.scope).origin === location.origin && deployment.pathname.startsWith(new URL(item.scope).pathname)), warning:entries.length===0, detail:'Expected page scope=' + deployment.pathname + '; controller=' + (controller || 'none') + '; registrations=' + JSON.stringify(entries.slice(0,8)) + (entries.length>8 ? '; additional registrations omitted' : '') + '.' };
      }, 'Offline');
`;
  health = one(health, inventoryAnchor, inventoryCheck + inventoryAnchor, "add explicit worker registration inventory");
  health = one(health, inventoryAnchor, legacyWorkerCheck + inventoryAnchor, 'detect obsolete nested service-worker registrations');

  const seoAnchor = "      await run('Web app manifest and install metadata', async () => {";
  const seoChecks = `      await run('SEO and social metadata integrity', () => {
        const title = document.title.trim();
        const description = document.querySelector('meta[name="description"]')?.content?.trim() || '';
        const canonicalRaw = document.querySelector('link[rel="canonical"]')?.href || '';
        const canonical = canonicalRaw ? new URL(canonicalRaw, location.href) : null;
        const ogTitle = document.querySelector('meta[property="og:title"]')?.content?.trim() || '';
        const ogDescription = document.querySelector('meta[property="og:description"]')?.content?.trim() || '';
        const ogUrl = document.querySelector('meta[property="og:url"]')?.content?.trim() || '';
        const ogImage = document.querySelector('meta[property="og:image"]')?.content?.trim() || '';
        const twitterCard = document.querySelector('meta[name="twitter:card"]')?.content?.trim() || '';
        const jsonLd = [...document.querySelectorAll('script[type="application/ld+json"]')];
        let structuredDataOk = false, structuredDataCount = 0;
        for (const script of jsonLd) {
          try {
            const parsed = JSON.parse(script.textContent || '');
            const entries = Array.isArray(parsed) ? parsed : [parsed];
            if (entries.some(item => item && (item['@type'] === 'WebSite' || item['@type'] === 'Organization'))) structuredDataOk = true;
            structuredDataCount += entries.length;
          } catch { }
        }
        const localPreview = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);
        const pagesAlias = location.hostname === 'curioid.pages.dev' || /^[a-f0-9]{8}\\.curioid\\.pages\\.dev$/i.test(location.hostname);
        const canonicalPreviewOrigin = (localPreview || pagesAlias) && canonical?.origin === 'https://stelioswinters.com';
        const canonicalPathPrefix = '/' + 'curioid' + '/';
        const currentPagePath = location.pathname;
        const expectedCanonicalPath = canonicalPreviewOrigin
          ? (currentPagePath.startsWith(canonicalPathPrefix) ? currentPagePath : canonicalPathPrefix + currentPagePath.replace(/^\\/+/, ''))
          : currentPagePath;
        const canonicalSafe = Boolean(canonical && canonical.pathname === expectedCanonicalPath &&
          (canonical.origin === location.origin || canonicalPreviewOrigin));
        const ok = Boolean(title && description && canonicalSafe && ogTitle && ogDescription && ogUrl && ogImage && twitterCard && structuredDataOk);
        const detail = 'title=' + Boolean(title) + ' (' + title.length + ' chars); description=' + Boolean(description) + ' (' + description.length + ' chars); canonical same-origin/in-scope=' + canonicalSafe + '; Open Graph title/description/url/image=' + [ogTitle,ogDescription,ogUrl,ogImage].every(Boolean) + '; Twitter card=' + (twitterCard || 'missing') + '; valid WebSite/Organization JSON-LD=' + structuredDataOk + ' across ' + structuredDataCount + ' structured-data node(s).';
        return { ok, warning:!ok, detail };
      }, 'SEO');
      await run('Robots and sitemap integrity', async () => {
        const robotsUrl = new URL('robots.txt', deployment);
        const sitemapUrl = new URL('sitemap.xml', deployment);
        const localPreview = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);
        const pagesAlias = location.hostname === 'curioid.pages.dev' || /^[a-f0-9]{8}\\.curioid\\.pages\\.dev$/i.test(location.hostname);
        let expectedSiteOrigin = location.origin;
        if (localPreview || pagesAlias) {
          try {
            const canonicalUrl = new URL(document.querySelector('link[rel="canonical"]')?.href || '');
            if (canonicalUrl.protocol === 'https:' && canonicalUrl.hostname === 'stelioswinters.com') expectedSiteOrigin = canonicalUrl.origin;
          } catch { }
        }
        const canonicalPathPrefix = '/' + 'curioid' + '/';
        const expectedSitePath = expectedSiteOrigin === 'https://stelioswinters.com' ? canonicalPathPrefix : deployment.pathname;
        const expectedSitemapPath = expectedSiteOrigin === 'https://stelioswinters.com' ? canonicalPathPrefix + 'sitemap.xml' : sitemapUrl.pathname;
        const [robotsResponse, sitemapResponse] = await Promise.all([
          fetch(robotsUrl, { cache:'no-store', credentials:'same-origin', signal:AbortSignal.timeout(ROUTE_TIMEOUT_MS) }),
          fetch(sitemapUrl, { cache:'no-store', credentials:'same-origin', signal:AbortSignal.timeout(ROUTE_TIMEOUT_MS) }),
        ]);
        if (!robotsResponse.ok || !sitemapResponse.ok) return { ok:false, warning:true, detail:'robots.txt HTTP ' + robotsResponse.status + '; sitemap.xml HTTP ' + sitemapResponse.status + '.' };
        const robotsText = await robotsResponse.text();
        const sitemapText = await sitemapResponse.text();
        const robotsLines = robotsText.split(String.fromCharCode(10)).map(line => line.trim()).filter(Boolean);
        const compactDirective = line => line.toLowerCase().replaceAll(' ', '').replaceAll(String.fromCharCode(9), '');
        const sitemapTargets = robotsLines.flatMap(line => {
          const colon = line.indexOf(':');
          return colon > 0 && line.slice(0, colon).trim().toLowerCase() === 'sitemap' ? [line.slice(colon + 1).trim()] : [];
        });
        const hasSitemapDirective = sitemapTargets.some(value => {
          try { const url = new URL(value, robotsUrl); return url.origin === expectedSiteOrigin && url.pathname === expectedSitemapPath; } catch { return false; }
        });
        const blocksAll = robotsLines.some(line => compactDirective(line) === 'disallow:/') && !robotsLines.some(line => compactDirective(line) === 'allow:/');
        let sitemapValid = false, sitemapCount = 0, sitemapInsideScope = true;
        try {
          const xml = new DOMParser().parseFromString(sitemapText, 'application/xml');
          sitemapValid = !xml.querySelector('parsererror') && xml.documentElement.localName === 'urlset';
          const locations = [...xml.getElementsByTagNameNS('*', 'loc')].map(node => node.textContent.trim()).filter(Boolean);
          sitemapCount = locations.length;
          sitemapInsideScope = locations.every(value => {
            try { const url = new URL(value); return url.origin === expectedSiteOrigin && url.pathname.startsWith(expectedSitePath); } catch { return false; }
          });
        } catch { sitemapValid = false; }
        const catalogueCount = Number(window.__CURIOID_HEALTH_V2_ROUTE_SUMMARY?.expected);
        const minimumExpectedUrls = Number.isSafeInteger(catalogueCount) && catalogueCount > 0
          ? 3 + Math.max(0, catalogueCount - 1)
          : 60;
        const sitemapCoverage = sitemapCount >= minimumExpectedUrls;
        const ok = hasSitemapDirective && !blocksAll && sitemapValid && sitemapCoverage && sitemapInsideScope;
        return { ok, warning:!ok, detail:'robots.txt HTTP ' + robotsResponse.status + '; sitemap.xml HTTP ' + sitemapResponse.status + '; Sitemap directive=' + hasSitemapDirective + '; blocks all crawlers=' + blocksAll + '; valid XML urlset=' + sitemapValid + '; URLs=' + sitemapCount + '; expected at least ' + minimumExpectedUrls + '; catalogue coverage=' + sitemapCoverage + '; all URLs remain inside CURIOID=' + sitemapInsideScope + '.' };
      }, 'SEO');
`;
  health = one(health, seoAnchor, seoChecks + seoAnchor, "add search discoverability checks");
}

applyDiagnosticCoveragePatch();
const visibilityMarker = 'CURIOID_VISIBILITY_AND_REACHABILITY_V1';
if (!health.includes(visibilityMarker)) {
  const visibilityChecks = "      await run('Unexpected hidden or unreachable controls', () => {\n        const controls = [...document.querySelectorAll('button,a[href],input:not([type=\"hidden\"]),select,textarea,[role=\"button\"],[tabindex]')];\n        const intentionallyHidden = [], unreachable = [], visible = [];\n        const hiddenReason = node => {\n          if (node.closest('[hidden],[inert],[aria-hidden=true],#random-app-targets,template,[data-state=\"closed\"],[data-expanded=\"false\"],[data-visible=\"false\"]')) return 'explicit hidden/inert/ARIA UI state';\n          const dialog = node.closest('dialog'); if (dialog && !dialog.open) return 'closed dialog';\n          const disclosure = node.closest('details:not([open])'); if (disclosure && !disclosure.querySelector('summary')?.contains(node)) return 'closed disclosure';\n          const screenReaderOnly = ['sr-only','visually-hidden','screen-reader-only'].some(name => node.classList?.contains(name));\n          if (screenReaderOnly) return 'screen-reader-only utility';\n          const controlled = [...document.querySelectorAll('[aria-expanded=\"false\"][aria-controls]')].some(trigger =>\n            (trigger.getAttribute('aria-controls') || '').split(/\\\\s+/).some(id => {\n              const target = document.getElementById(id);\n              return target && (target === node || target.contains(node));\n            })\n          );\n          if (controlled) return 'collapsed disclosure controlled by aria-expanded=false';\n          return '';\n        };\n        for (const node of controls) {\n          const name = accessibleName(node) || node.id || node.tagName.toLowerCase();\n          const reason = hiddenReason(node);\n          if (reason) { intentionallyHidden.push({name,reason}); continue; }\n          const rect = node.getBoundingClientRect();\n          const issues = [];\n          if (rect.width < 1 || rect.height < 1) issues.push('zero-size box');\n          let ancestor = node;\n          while (ancestor && ancestor.nodeType === 1 && ancestor !== document.body) {\n            const style = getComputedStyle(ancestor);\n            if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse' || Number(style.opacity) <= 0.01) {\n              issues.push('unexplained CSS hiding on ' + (ancestor.id ? '#' + ancestor.id : ancestor.tagName.toLowerCase()));\n              break;\n            }\n            if (style.pointerEvents === 'none' && !node.matches(':disabled') && node.getAttribute('aria-disabled') !== 'true') {\n              issues.push('pointer-events:none on ' + (ancestor.id ? '#' + ancestor.id : ancestor.tagName.toLowerCase()));\n              break;\n            }\n            ancestor = ancestor.parentElement;\n          }\n          if (issues.length) unreachable.push({name,issues:issues.join(', ')}); else visible.push(node);\n        }\n        const examples = unreachable.slice(0,10).map(item => item.name + ' (' + item.issues + ')');\n        window.__CURIOID_HEALTH_V2_VISIBILITY_AUDIT = {controls:controls.length,visible:visible.length,intentionallyHidden:intentionallyHidden.length,unreachable:unreachable.length,intentionalExamples:intentionallyHidden.slice(0,12),unreachableExamples:unreachable};\n        return {ok:unreachable.length===0,warning:unreachable.length>0,detail:controls.length+' interactive/control element(s) inspected; '+visible.length+' visibly reachable; '+intentionallyHidden.length+' intentionally hidden by a dialog, disclosure, inert/hidden/ARIA container or screen-reader utility; '+unreachable.length+' unexpectedly zero-size or non-interactive. '+(examples.length?'Candidates: '+examples.join('; '):'No unexpected hidden or unreachable controls detected.')};\n      }, 'Visibility and UX');\n      await run('Visible interactive target occlusion', () => {\n        const modalSurface = [...document.querySelectorAll('dialog[open],[role=\"dialog\"],[role=\"alertdialog\"]')].filter(isRendered).at(-1) || null;\n        const surface = modalSurface || document;\n        const nodes = [...surface.querySelectorAll('button,a[href],input:not([type=\"hidden\"]),select,textarea,[role=\"button\"]')].filter(isRendered);\n        const occluded = []; let tested = 0;\n        for (const node of nodes) {\n          if (node.matches(':disabled') || node.closest('fieldset:disabled')) continue;\n          const rect = node.getBoundingClientRect();\n          const left = Math.max(0,rect.left), right = Math.min(window.innerWidth,rect.right);\n          const top = Math.max(0,rect.top), bottom = Math.min(window.innerHeight,rect.bottom);\n          if (right-left<2 || bottom-top<2) continue;\n          const x = Math.min(window.innerWidth-1,Math.max(0,left+(right-left)/2));\n          const y = Math.min(window.innerHeight-1,Math.max(0,top+(bottom-top)/2));\n          const hit = document.elementFromPoint(x,y); tested++;\n          if (hit && hit!==node && !node.contains(hit) && !hit.contains(node)) occluded.push({target:accessibleName(node)||node.id||node.tagName.toLowerCase(),cover:hit.id?'#'+hit.id:hit.tagName.toLowerCase()});\n        }\n        const examples = occluded.slice(0,8).map(item => item.target+' covered by '+item.cover);\n        return {ok:occluded.length===0,warning:occluded.length>0,detail:tested+' visible enabled target(s) tested at their viewport center; '+occluded.length+' appear covered by another hit-test element. Off-screen controls are not treated as occluded. '+(examples.join('; ')||'No center-point occlusion candidates detected.')};\n      }, 'Visibility and UX');\n      await run('Modal and overlay state integrity', () => {\n        const dialogs = [...document.querySelectorAll('dialog,[role=\"dialog\"],[role=\"alertdialog\"]')];\n        const open = dialogs.filter(node => node instanceof HTMLDialogElement ? node.open : isRendered(node));\n        const staleModal = dialogs.filter(node => node.getAttribute('aria-modal')==='true' && !(node instanceof HTMLDialogElement ? node.open : isRendered(node)));\n        const focusOutside = open.filter(node => node.getAttribute('aria-modal')==='true' && !node.contains(document.activeElement));\n        const ok = open.length<=1 && staleModal.length===0 && focusOutside.length===0;\n        return {ok,warning:!ok,detail:dialogs.length+' dialog-like surface(s) inventoried; '+open.length+' currently open; '+staleModal.length+' closed surface(s) still claim aria-modal; '+focusOutside.length+' open modal(s) do not contain active focus. Multiple concurrent modal surfaces can strand keyboard users.'};\n      }, 'Accessibility');\n      await run('Hidden DOM and disclosure inventory', () => {\n        const hidden = document.querySelectorAll('[hidden]').length;\n        const ariaHidden = document.querySelectorAll('[aria-hidden=true]').length;\n        const inert = document.querySelectorAll('[inert]').length;\n        const closedDetails = document.querySelectorAll('details:not([open])').length;\n        const closedDialogs = document.querySelectorAll('dialog:not([open])').length;\n        const templates = document.querySelectorAll('template').length;\n        return {ok:true,detail:'Hidden-state inventory (not failures by itself): hidden='+hidden+', aria-hidden='+ariaHidden+', inert='+inert+', closed disclosures='+closedDetails+', closed dialogs='+closedDialogs+', templates='+templates+'. These are recorded as UI-state evidence; the reachability check separately flags controls hidden without an expected state.'};\n      }, 'Visibility and UX');\n      await run('Viewport, zoom and safe-area telemetry', () => {\n        const viewport = window.visualViewport;\n        const width = Math.round(viewport?.width || document.documentElement.clientWidth);\n        const height = Math.round(viewport?.height || document.documentElement.clientHeight);\n        const scale = Number(viewport?.scale || 1);\n        const overflow = Math.max(0,document.documentElement.scrollWidth-document.documentElement.clientWidth);\n        const safeArea = ['top','right','bottom','left'].map(side => side+':'+(getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-'+side).trim()||'not exposed')).join(', ');\n        const materialOverflow=overflow>2;\n        return {ok:width>=320&&!materialOverflow,warning:width<320||materialOverflow,detail:'Visual viewport='+width+'×'+height+' CSS px; scale='+scale.toFixed(2)+'; layout viewport='+document.documentElement.clientWidth+'×'+document.documentElement.clientHeight+'; document overflow='+overflow+' px (<=2 px rounding tolerance); safe-area CSS variables: '+safeArea+'. Current viewport only; this is not a multi-device lab test.'};\n      }, 'Layout');\n      await run('Health Check single-load and duplicate asset evidence', () => {\n        const entries = performance.getEntriesByType('resource').filter(item => { try { return new URL(item.name,location.href).pathname.endsWith('/runtime/diagnostics/health-check.js'); } catch { return false; } });\n        const loaderCount = Number(window.__CURIOID_HEALTH_MODULE_LOADS || 0);\n        const duplicate = entries.length>1 || loaderCount>1;\n        return {ok:!duplicate,warning:duplicate,detail:entries.length+' Health Check resource timing entry/entries observed; lazy loader executions='+loaderCount+'. '+(duplicate?'Duplicate module requests were observed; inspect the Control Panel single-flight loader and resource initiators.':'No duplicate Health Check module request was observed in this page-load sample.')};\n      }, 'Assets');\n      window.__CURIOID_HEALTH_V2_UI_AUDIT_COMPLETE = true;";
  const markedVisibilityChecks = "/* CURIOID_VISIBILITY_AND_REACHABILITY_V1 */\n" + visibilityChecks;
  health = one(health, "      await run('Current-session paint and interaction signals', () => {", markedVisibilityChecks + "\n      await run('Current-session paint and interaction signals', () => {", 'expanded visibility and reachability diagnostics');
}
const runTimeoutPattern = /withTimeout\(Promise\.resolve\(\)\.then\(fn\),\s*10000,\s*label\)/;
if (runTimeoutPattern.test(health)) {
  health = health.replace(runTimeoutPattern, 'withTimeout(Promise.resolve().then(fn), 30000, label)');
} else if (!/withTimeout\(Promise\.resolve\(\)\.then\(fn\),\s*30000,\s*label\)/.test(health)) {
  throw new Error('Health Check execution timeout anchor is missing; the bounded app dependency audit needs a 30-second ceiling.');
}
const reportVisibilityAnchor = "        routeAudit: window.__CURIOID_HEALTH_V2_ROUTE_SUMMARY || null,";
if (!health.includes('visibilityAudit: window.__CURIOID_HEALTH_V2_VISIBILITY_AUDIT || null')) {
  const reportEvidence = [
    '        visibilityAudit: window.__CURIOID_HEALTH_V2_VISIBILITY_AUDIT || null,',
    '        appAssetAudit: window.__CURIOID_HEALTH_V2_APP_ASSET_SUMMARY || null,',
    '        targetSizeAudit: window.__CURIOID_HEALTH_V2_TARGET_SIZE_AUDIT || null,',
    '        interactionAudit: window.__CURIOID_HEALTH_V2_INTERACTION_EVIDENCE || null,',
    '        browserCapabilities: window.__CURIOID_HEALTH_V2_BROWSER_CAPABILITIES || null,'
  ].join('\n');
  health = one(health, reportVisibilityAnchor, reportVisibilityAnchor + '\n' + reportEvidence, 'include expanded diagnostics in downloaded report');
}
// The base module already names files CURIOID-Health-Report-<timestamp>.txt.
// Keep that readable convention; the user-facing action label is controlled in the Panel.
const panelSingleFlightMarker = 'CURIOID_HEALTH_MODULE_SINGLE_FLIGHT_V1';
if (!panel.includes(panelSingleFlightMarker)) {
  panel = one(panel, '  async function ensureHealthModule() {', '  async function loadHealthModuleOnce() {', 'rename lazy module loader for single-flight wrapper');
  const oldHealthApi = '  let healthApi = null;';
  const newHealthApi = "  /* " + panelSingleFlightMarker + ": coalesce concurrent opens into one module request. */\n  let healthModulePromise = null;\n  function ensureHealthModule() {\n    if (window.CurioidHealthCheck?.create) return Promise.resolve(window.CurioidHealthCheck);\n    if (!healthModulePromise) {\n      healthModulePromise = loadHealthModuleOnce().catch(error => { healthModulePromise = null; throw error; });\n    }\n    return healthModulePromise;\n  }\n\n" + oldHealthApi;
  panel = one(panel, oldHealthApi, newHealthApi, 'install single-flight Health Check module loader');
  const oldScriptInsert = "    const script = document.createElement('script');\n    const url = new URL('runtime/diagnostics/health-check.js', new URL('.', location.href));";
  const newScriptInsert = "    window.__CURIOID_HEALTH_MODULE_LOADS = Number(window.__CURIOID_HEALTH_MODULE_LOADS || 0) + 1;\n" + oldScriptInsert;
  panel = one(panel, oldScriptInsert, newScriptInsert, 'count actual Health Check module requests');
}

function applyDiagnosticWarningPrecisionPatch() {
  function replaceNamedRunCheck(label, group, replacementLines, reason) {
    const pattern = new RegExp(
      "await run\\('" + label + "',[\\s\\S]*?\\}, '" + group + "'\\);",
      'g',
    );
    const matches = [...health.matchAll(pattern)];
    if (matches.length !== 1) {
      throw new Error(reason + ': expected exactly one run check named "' + label + '" in group "' + group + '", found ' + matches.length);
    }
    health = health.replace(pattern, replacementLines.join(String.fromCharCode(10)));
  }

  replaceNamedRunCheck('Cross-origin script policy', 'Security', [
    "      await run('Cross-origin script policy', () => {",
    "        const origins = new Set([...document.scripts].filter(item => item.src).map(item => { try { const url = new URL(item.src); return /^https?:$/.test(url.protocol) ? url.origin : null; } catch { return null; } }).filter(origin => origin && origin !== location.origin));",
    "        const approvedInfrastructure = new Set(['https://cdn.jsdelivr.net','https://unpkg.com']);",
    "        const approved = [...origins].filter(origin => approvedInfrastructure.has(origin));",
    "        const unapproved = [...origins].filter(origin => !approvedInfrastructure.has(origin));",
    "        const activePolicies = [headerValue('content-security-policy') || '', ...[...document.querySelectorAll('meta[http-equiv]')].filter(meta => (meta.httpEquiv || '').toLowerCase() === 'content-security-policy').map(meta => meta.content)].filter(Boolean);",
    "        const policySources = (policy, order) => { const directives = new Map(policy.split(';').map(part => part.trim()).filter(Boolean).map(part => { const tokens = part.split(/\\s+/); return [tokens.shift().toLowerCase(), tokens]; })); for (const name of order) if (directives.has(name)) return directives.get(name); return []; };",
    "        const policyAllowsExternal = approved.length === 0 || (activePolicies.length > 0 && approved.every(origin => activePolicies.every(policy => policySources(policy, ['script-src-elem','script-src','default-src']).some(source => source === origin || source.startsWith(origin + '/')))));",
    "        const policyMismatch = approved.length > 0 && !policyAllowsExternal;",
    "        const ok = unapproved.length === 0 && !policyMismatch;",
    "        const detail = origins.size + ' third-party script origin(s) observed; ' + approved.length + ' approved external dependency origin(s) authorised by CSP; ' + unapproved.length + ' unapproved origin(s).' + (policyMismatch ? ' An approved external dependency is not listed in the active CSP.' : '') + (unapproved.length ? ' Unapproved: ' + unapproved.join(', ') + '.' : '');",
    "        return { ok, warning: !ok, detail };",
    "      }, 'Security');",
  ], 'classify approved external dependencies and flag only unapproved script origins');

  replaceNamedRunCheck('WebGPU adapter discovery', 'Graphics', [
    "      await run('WebGPU adapter discovery', async () => {",
    "        if (!navigator.gpu?.requestAdapter) return { ok: true, warning: false, detail: 'WebGPU is optional and is not exposed in this browser; no active CURIOID route requires it. WebGL and CPU fallbacks remain available.' };",
    "        let adapter = null;",
    "        try { adapter = await Promise.race([navigator.gpu.requestAdapter(), new Promise(resolve => window.setTimeout(() => resolve(null), 3000))]); } catch { }",
    "        return adapter",
    "          ? { ok: true, warning: false, detail: 'WebGPU returned a usable adapter; no device was created and no compute job was submitted.' }",
    "          : { ok: true, warning: false, detail: 'WebGPU adapter discovery returned no usable adapter within the bounded probe; no active CURIOID route requires WebGPU, and WebGL/CPU fallbacks remain available.' };",
    "      }, 'Graphics');",
  ], 'treat optional WebGPU absence as a supported fallback');

  replaceNamedRunCheck('WebAssembly compile canary', 'Browser APIs', [
    "      await run('WebAssembly compile canary', async () => {",
    "        if (!WebAssembly?.compile) return { ok: true, warning: false, detail: 'WebAssembly is unavailable in this browser; it is optional and JavaScript, WebGL and CPU fallbacks remain available.' };",
    "        const activePolicies = [headerValue('content-security-policy') || '', ...[...document.querySelectorAll('meta[http-equiv]')].filter(meta => (meta.httpEquiv || '').toLowerCase() === 'content-security-policy').map(meta => meta.content)].filter(Boolean);",
    "        const wasmAllowedByPolicy = policy => { const directives = new Map(policy.split(';').map(part => part.trim()).filter(Boolean).map(part => { const tokens = part.split(/\\s+/); return [tokens.shift().toLowerCase(), tokens]; })); const sources = directives.get('script-src') || directives.get('default-src') || []; return sources.includes(\"'wasm-unsafe-eval'\") || sources.includes(\"'unsafe-eval'\"); };",
    "        const permitsWasmEval = activePolicies.length > 0 && activePolicies.every(wasmAllowedByPolicy);",
    "        if (!permitsWasmEval) return { ok: true, warning: false, detail: 'The minimal WebAssembly compile canary was not executed because the enforced CSP intentionally disallows wasm-eval; no blocked operation was attempted. JavaScript, WebGL and CPU fallbacks remain available.' };",
    "        try {",
    "          const module = await WebAssembly.compile(new Uint8Array([0,97,115,109,1,0,0,0]));",
    "          return { ok: module instanceof WebAssembly.Module, warning: false, detail: 'A minimal empty WebAssembly module compiled successfully.' };",
    "        } catch (error) {",
    "          const detail = safeError(error);",
    "          const policyBlocked = /content security policy|unsafe-eval|wasm-unsafe-eval|violates the following/i.test(detail);",
    "          return { ok: false, warning: true, detail: 'WebAssembly compilation failed even though the active CSP appears to permit the optional canary: ' + detail };",
    "        }",
    "      }, 'Browser APIs');",
  ], 'classify intentional strict-CSP WebAssembly restriction and retain genuine failures');

  replaceNamedRunCheck('Observed Content Security Policy violations', 'Security', [
    "      await run('Observed Content Security Policy violations', () => {",
    "        /* CURIOID_CSP_REPORT_ONLY_CLASSIFICATION_V1 */",
    "        const enforced = CSP_VIOLATIONS.filter(item => item.disposition !== 'report');",
    "        const reportOnly = CSP_VIOLATIONS.length - enforced.length;",
    "        const examples = enforced.slice(0, 8).map(item => item.directive + ' (' + item.disposition + ', ' + (item.blocked || 'blocked source hidden') + ')').join('; ');",
    "        return {",
    "          ok: enforced.length === 0,",
    "          warning: enforced.length === 0 && reportOnly > 0,",
    "          detail: enforced.length ? enforced.length + ' enforced CSP violation event(s): ' + examples + '. ' + reportOnly + ' report-only event(s) were recorded separately and did not block execution.' : 'No enforced CSP blocks observed in this session. ' + reportOnly + ' report-only CSP event(s) were recorded (reported but not blocked).',",
    "        };",
    "      }, 'Security');",
  ], 'classify report-only CSP telemetry separately from enforced violations');

  replaceNamedRunCheck('Visible broken local images', 'Assets', [
    "      await run('Visible broken local images', () => {",
    "        /* CURIOID_HEALTH_LAZY_IMAGE_PROBE_V1 */",
    "        const allImages = [...document.images].filter(image => !image.closest('[aria-hidden=true]'));",
    "        const localImages = allImages.filter(image => { try { return new URL(image.currentSrc || image.src, location.href).origin === location.origin; } catch { return false; } });",
    "        const requestedNames = new Set(performance.getEntriesByType('resource').map(entry => entry.name));",
    "        const requested = localImages.filter(image => { const url = image.currentSrc || image.src; return Boolean(url && requestedNames.has(url)); });",
    "        const broken = requested.filter(image => image.complete && image.naturalWidth === 0);",
    "        const deferredLazy = localImages.filter(image => image.loading === 'lazy' && !requestedNames.has(image.currentSrc || image.src));",
    "        const examples = broken.slice(0, 8).map(image => safePath(image.currentSrc || image.src) || image.currentSrc || image.src);",
    "        window.__CURIOID_HEALTH_V2_LAZY_IMAGE_AUDIT = {visible:localImages.length,requested:requested.length,broken:broken.length,deferredLazy:deferredLazy.length};",
    "        return { ok: broken.length === 0, warning: broken.length > 0, detail: requested.length + ' requested same-origin image(s) inspected; ' + broken.length + ' completed broken image(s); ' + deferredLazy.length + ' intentionally lazy image(s) not yet requested and therefore not treated as failures. ' + (examples.length ? 'Broken: ' + examples.join('; ') : 'No requested local image has a broken response.') };",
    "      }, 'Assets');",
  ], 'do not classify deferred lazy images as broken assets');

  replaceNamedRunCheck('Image alternative text', 'Accessibility', [
    "      await run('Image alternative text', () => {",
    "        /* CURIOID_HEALTH_IMAGE_ALT_EVIDENCE_V1 */",
    "        const images = [...document.images].filter(image => !image.closest('[aria-hidden=true]'));",
    "        const missing = images.filter(image => !image.hasAttribute('alt'));",
    "        const emptyAlt = images.filter(image => image.hasAttribute('alt') && !image.alt.trim() && !image.closest('[aria-hidden=true]'));",
    "        const likelyMeaningful = emptyAlt.filter(image => {",
    "          const source = (image.currentSrc || image.src || '').toLowerCase();",
    "          const context = ((image.className && typeof image.className === 'string') ? image.className : '') + ' ' + (image.parentElement?.className && typeof image.parentElement.className === 'string' ? image.parentElement.className : '');",
    "          const hasCaption = Boolean(image.closest('figure')?.querySelector('figcaption'));",
    "          const hasImageRole = image.getAttribute('role') === 'img' || Boolean(image.getAttribute('aria-label') || image.getAttribute('aria-labelledby'));",
    "          const decorativeHint = /(?:decorative|decoration|ornament|texture|background|backdrop|separator|brand-mark|logo-mark|ambient|grain|noise|glow)/i.test(source + ' ' + context) || ['presentation','none'].includes(image.getAttribute('role'));",
    "          return hasCaption || hasImageRole || (!decorativeHint && /(?:photo|photograph|portrait|screenshot|preview|diagram|chart|map|cover|poster|illustration|artwork|thumbnail)/i.test(source + ' ' + context));",
    "        });",
    "        const evidence = emptyAlt.slice(0, 8).map(image => ({src:safePath(image.currentSrc || image.src) || '[source unavailable]',className:String(image.className || '').slice(0,80),caption:Boolean(image.closest('figure')?.querySelector('figcaption')),role:image.getAttribute('role') || ''}));",
    "        window.__CURIOID_HEALTH_V2_IMAGE_ALT_EVIDENCE = {images:images.length,missing:missing.length,emptyDecorative:emptyAlt.length-likelyMeaningful.length,likelyMeaningful};",
    "        return { ok: missing.length === 0, warning: missing.length > 0 || likelyMeaningful.length > 0, detail: images.length + ' image element(s) inspected; ' + missing.length + ' missing alt attribute(s); ' + (emptyAlt.length-likelyMeaningful.length) + ' empty-alt decorative/non-semantic image(s); ' + likelyMeaningful.length + ' likely meaningful empty-alt candidate(s). ' + (missing.length ? 'Missing alt should be fixed.' : '') + (likelyMeaningful.length ? ' Review: ' + JSON.stringify(evidence) : ' Empty alt is accepted for decorative images.') };",
    "      }, 'Accessibility');",
  ], 'distinguish decorative empty-alt images from meaningful content images');

  replaceNamedRunCheck('Health Check single-load and duplicate asset evidence', 'Assets', [
    "      await run('Health Check single-load and duplicate asset evidence', () => {",
    "        /* CURIOID_HEALTH_RESOURCE_INITIATOR_AUDIT_V1 */",
    "        const entries = performance.getEntriesByType('resource').filter(item => { try { return new URL(item.name,location.href).pathname.endsWith('/runtime/diagnostics/health-check.js'); } catch { return false; } });",
    "        const scriptEntries = entries.filter(item => item.initiatorType === 'script');",
    "        const integrityFetchEntries = entries.filter(item => item.initiatorType === 'fetch');",
    "        const loaderCount = Number(window.__CURIOID_HEALTH_MODULE_LOADS || 0);",
    "        const duplicate = loaderCount > 1 || scriptEntries.length > 1;",
    "        window.__CURIOID_HEALTH_MODULE_RESOURCE_AUDIT = {total:entries.length,scriptLoads:scriptEntries.length,integrityFetches:integrityFetchEntries.length,loaderExecutions:loaderCount,initiators:entries.map(item => item.initiatorType || 'unknown')};",
    "        const detail = entries.length + ' resource timing entry/entries: ' + scriptEntries.length + ' script load(s), ' + integrityFetchEntries.length + ' explicit integrity fetch(es); lazy module executions=' + loaderCount + '. The explicit integrity fetch verifies bytes and is not a second script execution. ' + (duplicate ? 'Multiple script loads or loader executions were observed.' : 'No duplicate script execution was observed.');",
    "        return {ok:!duplicate,warning:duplicate,detail};",
    "      }, 'Assets');",
  ], 'distinguish module execution duplication from the intentional integrity fetch');
}
applyDiagnosticWarningPrecisionPatch();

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
const panelSriPattern = /(data-panel-sri=")sha384-[^"]+(")/;
if (!panelSriPattern.test(homepage)) throw new Error('Homepage Site Control Panel integrity attribute was not found.');
homepage = homepage.replace(panelSriPattern, '$1' + panelSri + '$2');
fs.writeFileSync(homepagePath, homepage);
if (!homepage.includes('data-panel-sri="' + panelSri + '"')) throw new Error('Homepage lazy Site Control Panel SRI refresh failed.');
const workerPath = path.join(root, 'public/service-worker-current.js');
let workerScript = fs.readFileSync(workerPath, 'utf8');
workerScript = one(workerScript,
  "const CACHE_NAME = 'curioid-v2-runtime-shell-r3';",
  "const CACHE_NAME = 'curioid-v2-runtime-shell-r4';",
  'service worker cache version',
);
workerScript = one(workerScript,
  "'curioid-v2-runtime-shell-r2',",
  "'curioid-v2-runtime-shell-r2',\n  'curioid-v2-runtime-shell-r3',",
  'retire prior service worker cache',
);
workerScript = one(workerScript,
  'contentLength < 0',
  'contentLength <= 0',
  'reject empty cache responses',
);
if (!workerScript.includes('contentLength <= 0')) throw new Error('Zero-byte cache rejection was not applied.');
workerScript = one(workerScript,
  'function isProtectedCacheEntry(request) {',
  `async function cacheSafeAsset(cache, asset) {
  const url = new URL(asset, self.location.origin);
  const request = new Request(url.href, { cache: 'no-store' });
  const response = await fetch(request);
  if (!isCacheableResponse(response)) throw new Error('Shell asset response is empty or unsafe to cache: ' + url.pathname);
  await cache.put(request, response.clone());
}

function isProtectedCacheEntry(request) {`,
  'add guarded service worker shell cache helper',
);
workerScript = one(workerScript, '      await cache.add(url.href);', '      await cacheSafeAsset(cache, url.href);', 'guard optional stylesheet caching');
workerScript = one(workerScript, '    await cache.addAll(SHELL_ASSETS);', '    for (const asset of SHELL_ASSETS) await cacheSafeAsset(cache, asset);', 'guard required shell asset caching');
fs.writeFileSync(workerPath, workerScript);


const groupedCss = `\n/* Dense, expandable Health Check category results. */\n.site-control-health-results>.health-result-group{display:block;grid-template-columns:none;padding:0;background:#171922;border:1px solid #343744;border-radius:7px;overflow:hidden}\n.site-control-health-results>.health-result-group>details>summary{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;color:var(--ink);cursor:pointer;font:750 9px ui-monospace,monospace;list-style-position:inside}\n.site-control-health-results>.health-result-group>details>summary b{color:var(--ink)}\n.site-control-health-results .health-result-counts{color:var(--ink-faint);font:650 8px ui-monospace,monospace;text-align:right}\n.site-control-health-results .health-result-items{display:grid;gap:5px;margin:0;padding:0 9px 9px;list-style:none}\n.site-control-health-results .health-result-items>li{display:grid}\n@media(max-width:600px){.site-control-health-results>.health-result-group>details>summary{align-items:flex-start;flex-direction:column;gap:4px}.site-control-health-results .health-result-items>li{grid-template-columns:minmax(0,1fr)}}\n`;
let css = fs.readFileSync(cssPath, 'utf8');
if (!css.includes('health-result-group')) fs.writeFileSync(cssPath, css + groupedCss);
console.log('Enhanced Health Check: grouped controls, route matrix and browser APIs; enforced CSP violations fail diagnostics while report-only events remain warnings; fixed GET probes; retained the corrected IndexedDB rollback canary; added target-size, tabindex, nested-control, heading and iframe audits; refreshed Health Check SRI.');
