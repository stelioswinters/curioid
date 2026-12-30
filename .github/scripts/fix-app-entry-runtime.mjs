#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const distRoot = path.resolve(process.argv[2] || 'dist');

function sha256Token(source) {
  return "'sha256-" + crypto.createHash('sha256').update(source, 'utf8').digest('base64') + "'";
}

function addScriptHash(pagePath, hashToken, label) {
  const source = fs.readFileSync(pagePath, 'utf8');
  const metaPattern = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"[^>]*>/i;
  const meta = source.match(metaPattern);
  if (!meta) throw new Error(label + ': Content-Security-Policy meta tag was not found.');

  const policy = meta[1];
  const scriptStart = policy.indexOf("script-src 'self'");
  if (scriptStart < 0) throw new Error(label + ': script-src self directive was not found.');
  const scriptEnd = policy.indexOf(';', scriptStart);
  if (scriptEnd < 0) throw new Error(label + ': script-src directive terminator was not found.');

  const scriptDirective = policy.slice(scriptStart, scriptEnd);
  if (scriptDirective.includes(hashToken)) return false;

  const updatedDirective = scriptDirective.replace("script-src 'self'", "script-src 'self' " + hashToken);
  const updatedPolicy = policy.slice(0, scriptStart) + updatedDirective + policy.slice(scriptEnd);
  const updatedMeta = meta[0].replace(meta[1], updatedPolicy);
  fs.writeFileSync(pagePath, source.replace(meta[0], updatedMeta));
  return true;
}

function addStyleBlobSource(pagePath, label) {
  const source = fs.readFileSync(pagePath, 'utf8');
  const metaPattern = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"[^>]*>/i;
  const meta = source.match(metaPattern);
  if (!meta) throw new Error(label + ': Content-Security-Policy meta tag was not found.');
  const policy = meta[1];
  const directivePattern = /style-src-elem\s+([^;]+)/;
  const directive = policy.match(directivePattern);
  if (!directive) throw new Error(label + ': style-src-elem directive was not found.');
  if (/\bblob:/.test(directive[1])) return false;
  const updatedDirective = 'style-src-elem ' + directive[1] + ' blob:';
  const updatedPolicy = policy.replace(directive[0], updatedDirective);
  const updatedMeta = meta[0].replace(meta[1], updatedPolicy);
  fs.writeFileSync(pagePath, source.replace(meta[0], updatedMeta));
  return true;
}

function patchHypnograft() {
  const pagePath = path.join(distRoot, 'apps', 'hypnograft', 'index.html');
  if (!fs.existsSync(pagePath)) throw new Error('Hypnograft wrapper is missing: ' + pagePath);
  let page = fs.readFileSync(pagePath, 'utf8');
  const scriptPattern = /<script>([\s\S]*?)<\/script>/gi;
  const scripts = [...page.matchAll(scriptPattern)].filter(match =>
    match[1].includes('waitForCurrentRootWorker') && match[1].includes('startWorkspace')
  );
  if (scripts.length !== 1) {
    throw new Error('Expected one Hypnograft worker-gated wrapper script; found ' + scripts.length + '.');
  }

  const oldBlock = /window\.addEventListener\('load', async \(\) => \{\s*const ready = await waitForCurrentRootWorker\(\);[\s\S]*?if \(!ready\) setFallbackStatus\(\);\s*\}, \{ once: true \}\);/;
  const newBlock = [
    "window.addEventListener('load', () => {",
    "  frame.addEventListener('load', () => {",
    "    if (hasCurrentController()) setReadyStatus();",
    "    else setFallbackStatus();",
    "  }, { once: true });",
    "  startWorkspace();",
    "  waitForCurrentRootWorker().then(ready => {",
    "    if (ready) setReadyStatus();",
    "    else setFallbackStatus();",
    "  }).catch(setFallbackStatus);",
    "}, { once: true });"
  ].join('\n');

  const script = scripts[0];
  const updatedBody = script[1].replace(oldBlock, newBlock);
  if (updatedBody === script[1]) {
    if (script[1].includes('waitForCurrentRootWorker().then(ready =>')) {
      console.log('Hypnograft iframe already starts independently of service-worker readiness.');
      return;
    }
    throw new Error('Hypnograft wrapper event block did not match the expected worker gate.');
  }

  const updatedScript = '<script>' + updatedBody + '</script>';
  page = page.slice(0, script.index) + updatedScript + page.slice(script.index + script[0].length);
  fs.writeFileSync(pagePath, page);
  const hash = sha256Token(updatedBody);
  addScriptHash(pagePath, hash, 'Hypnograft');
  const verified = fs.readFileSync(pagePath, 'utf8');
  if (!verified.includes(hash)) throw new Error('Hypnograft updated inline-script hash was not added to CSP.');
  console.log('Hypnograft now starts its workspace immediately and checks offline readiness independently.');
}

function patchSandboxPreviewCsp() {
  const chunkDir = path.join(distRoot, 'generated', 'chunks');
  if (!fs.existsSync(chunkDir)) throw new Error('Generated chunk directory is missing: ' + chunkDir);
  const chunks = fs.readdirSync(chunkDir).filter(name => /^sandbox-preview-sanitizer-.*\.js$/.test(name));
  if (chunks.length !== 1) {
    throw new Error('Expected one sandbox preview sanitizer chunk; found ' + chunks.length + '.');
  }
  const chunkPath = path.join(chunkDir, chunks[0]);
  const chunk = fs.readFileSync(chunkPath, 'utf8');
  const runtimePattern = /var SANDBOX_PREVIEW_RUNTIME = String\.raw\x60([\s\S]*?)\x60;/;
  const runtimeMatches = [...chunk.matchAll(new RegExp(runtimePattern.source, 'g'))];
  if (runtimeMatches.length !== 1) {
    throw new Error('Expected one compiled Sandbox preview runtime; found ' + runtimeMatches.length + '.');
  }
  const hash = sha256Token(runtimeMatches[0][1]);
  const pagePath = path.join(distRoot, 'apps', 'doors98', 'index.html');
  if (!fs.existsSync(pagePath)) throw new Error('Doors98 host page is missing: ' + pagePath);
  const changed = addScriptHash(pagePath, hash, 'Doors98 Sandbox preview');
  const styleChanged = addStyleBlobSource(pagePath, 'Doors98 Sandbox preview');
  console.log(changed
    ? 'Doors98 CSP now authorizes only the SHA-256-pinned isolated Sandbox preview runtime.'
    : 'Doors98 CSP already authorizes the exact SHA-256-pinned Sandbox preview runtime.');
  console.log(styleChanged
    ? 'Doors98 CSP now permits blob: stylesheets only in style-src-elem for the isolated preview.'
    : 'Doors98 CSP already permits blob: stylesheets in style-src-elem.');
}

function patchEchoNoiseMobile() {
  const pagePath = path.join(distRoot, 'apps', 'echonoise', 'index.html');
  if (!fs.existsSync(pagePath)) throw new Error('Echonoise page is missing: ' + pagePath);
  const html = fs.readFileSync(pagePath, 'utf8');
  const stylesheetHrefs = [...html.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"/g)].map(match => match[1]);
  const cssFiles = stylesheetHrefs
    .filter(href => href.startsWith('/curioid/_astro/'))
    .map(href => path.join(distRoot, href.replace(/^\/curioid\//, '')));
  const matchingFiles = cssFiles.filter(file => fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes('.echo-live-indicator{'));
  if (matchingFiles.length !== 1) {
    throw new Error('Expected one Echonoise stylesheet with its live indicator; found ' + matchingFiles.length + '.');
  }
  const cssPath = matchingFiles[0];
  const css = fs.readFileSync(cssPath, 'utf8');
  const rule = '@media (max-width:680px){.echo-intro{flex-direction:column;align-items:flex-start}.echo-live-indicator{max-width:100%;white-space:normal;align-self:flex-start}}';
  if (css.includes(rule)) {
    console.log('Echonoise mobile intro already stacks its status badge without overflow.');
    return;
  }
  fs.writeFileSync(cssPath, css + '\n' + rule + '\n');
  console.log('Echonoise mobile intro now stacks its status badge below the heading.');
}

patchSandboxPreviewCsp();
patchHypnograft();


function disableInvalidCrossDocumentViewTransitions() {
  const astroDirectory = path.join(distRoot, '_astro');
  if (!fs.existsSync(astroDirectory)) throw new Error('Astro asset directory is missing: ' + astroDirectory);
  const cssFiles = fs.readdirSync(astroDirectory)
    .filter(name => name.endsWith('.css'))
    .map(name => path.join(astroDirectory, name));
  const optInPattern = /@view-transition\s*\{\s*navigation\s*:\s*auto\s*;?\s*\}/g;
  let replaced = 0;
  let filesChanged = 0;
  for (const cssPath of cssFiles) {
    const css = fs.readFileSync(cssPath, 'utf8');
    const count = (css.match(optInPattern) || []).length;
    if (!count) continue;
    const updated = css.replace(optInPattern, '@view-transition{navigation:none}');
    fs.writeFileSync(cssPath, updated, 'utf8');
    replaced += count;
    filesChanged++;
  }
  if (!replaced) {
    const alreadyDisabled = cssFiles.some(cssPath => /@view-transition\s*\{\s*navigation\s*:\s*none\s*;?\s*\}/.test(fs.readFileSync(cssPath, 'utf8')));
    if (!alreadyDisabled) throw new Error('Expected the unsupported cross-document View Transition opt-in in the shared Astro CSS.');
  }
  console.log('Disabled ' + (replaced || 'already-disabled') + ' cross-document View Transition opt-in(s) across ' + filesChanged + ' shared stylesheet(s); in-page animations remain unchanged.');
}

function patchThresholdAccessibleGroup() {
  const pagePath = path.join(distRoot, 'apps', 'threshold', 'index.html');
  if (!fs.existsSync(pagePath)) throw new Error('Threshold page is missing: ' + pagePath);
  let html = fs.readFileSync(pagePath, 'utf8');
  const pattern = /<div\b(?=[^>]*\bclass=["'][^"']*\bthreshold-engine\b[^"']*["'])(?=[^>]*\baria-label=["']Threshold game["'])[^>]*>/gi;
  const matches = [...html.matchAll(pattern)];
  if (matches.length !== 1) throw new Error('Expected exactly one labelled Threshold game container; found ' + matches.length + '.');
  const opening = matches[0][0];
  const role = opening.match(/\brole=["']([^"']+)["']/i)?.[1] || '';
  if (role && role !== 'group') throw new Error('Threshold game container has an unexpected role: ' + role);
  if (!role) {
    const updated = opening.replace(/>$/, ' role="group">');
    html = html.slice(0, matches[0].index) + updated + html.slice(matches[0].index + opening.length);
    fs.writeFileSync(pagePath, html, 'utf8');
  }
  const verified = fs.readFileSync(pagePath, 'utf8');
  const valid = /<div\b(?=[^>]*\bclass=["'][^"']*\bthreshold-engine\b[^"']*["'])(?=[^>]*\baria-label=["']Threshold game["'])(?=[^>]*\brole=["']group["'])[^>]*>/i.test(verified);
  if (!valid) throw new Error('Threshold game container did not retain its accessible group role.');
  console.log('Threshold game container now exposes its accessible name on role=group.');
}
patchEchoNoiseMobile();
disableInvalidCrossDocumentViewTransitions();
patchThresholdAccessibleGroup();
