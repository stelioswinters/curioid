#!/usr/bin/env node
import path from 'node:path';
import https from 'node:https';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(process.env.PLAYWRIGHT_PACKAGE_JSON || path.resolve('package.json'));
const { chromium } = require('playwright');
const baseUrl = new URL((process.argv[2] || 'https://curioid.pages.dev/').replace(/\/?$/, '/'));
// An explicitly empty CURIOID_EXPECTED_COMMIT means audit the currently published
// production release (used by diagnostics-only pushes). Workflow-run and
// manual-dispatch events pin the exact release commit.
const expectedCommit = Object.prototype.hasOwnProperty.call(process.env, 'CURIOID_EXPECTED_COMMIT')
  ? process.env.CURIOID_EXPECTED_COMMIT
  : process.env.GITHUB_SHA || '';
const reportDir = path.resolve(process.env.CURIOID_REPORT_DIR || 'production-session-report');
const waitBudgetMs = Number(process.env.CURIOID_RELEASE_WAIT_MS || 1200000);
const startedAt = new Date().toISOString();
let productionHttpRateLimit = null;
await mkdir(reportDir, { recursive: true });

function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
function round(value) { return Number.isFinite(value) ? Math.round(value * 10) / 10 : null; }
function cleanError(value) { return String(value || '').replace(/\s+/g, ' ').slice(0, 500); }

const ordinaryBrowserUserAgent = 'CURIOID-Production-Session-Audit/1.0 (+https://curioid.pages.dev/)';

function curlGetText(target, options = {}) {
  if (productionHttpRateLimit) {
    const blocked = new Error('Production origin previously returned HTTP 429; no further production requests are sent in this audit.');
    blocked.code = 'CURIOID_AUDIT_RATE_LIMITED';
    blocked.details = productionHttpRateLimit;
    throw blocked;
  }
  const requested = new URL(target);
  if (requested.protocol !== 'https:') throw new Error('Public production probes require HTTPS.');
  const args = [
    '--location', '--silent', '--show-error',
    '--connect-timeout', '10', '--max-time', '25',
    '--max-filesize', String(options.maxBytes || 1048576),
    '--proto', '=https', '--proto-redir', '=https',
    '--user-agent', ordinaryBrowserUserAgent,
    '--header', 'Accept: ' + (options.accept || '*/*'),
    '--header', 'Accept-Language: en-US,en;q=0.9',
    '--header', 'Upgrade-Insecure-Requests: 1',
  ];
  if (options.range) args.push('--header', 'Range: bytes=0-0');
  args.push('--write-out',
    '\\n__CURIOID_HTTP__%{http_code}\\t%{url_effective}\\t%header{retry-after}\\t%header{cf-ray}\\t%header{server}\\t%header{cf-cache-status}',
    requested.href);
  const output = execFileSync('curl', args, {
    encoding: 'utf8',
    timeout: 35000,
    maxBuffer: 2 * 1024 * 1024,
  });
  const marker = output.match(/\n__CURIOID_HTTP__(\d{3})\t([^\r\n]+)$/);
  if (!marker) throw new Error('curl returned no HTTP status or final URL marker.');
  const fields = marker[0].slice('\n__CURIOID_HTTP__'.length).split('\t');
  const status = Number(fields[0]);
  const finalUrl = new URL(fields[1]);
  if (finalUrl.origin !== requested.origin) throw new Error('Production probe redirected outside its selected origin.');
  const response = {
    status, finalUrl: finalUrl.href,
    retryAfter: fields[2] || null, cfRay: fields[3] || null,
    server: fields[4] || null, cfCacheStatus: fields[5] || null,
    body: output.slice(0, marker.index),
  };
  if (status === 429) {
    productionHttpRateLimit = {
      status: 429, url: finalUrl.href, retryAfter: response.retryAfter,
      cfRay: response.cfRay, server: response.server,
      cfCacheStatus: response.cfCacheStatus, bodyPreview: cleanError(response.body),
    };
    const error = new Error('CURIOID production audit blocked by HTTP 429; stopping immediately to avoid amplifying the rate limit. ' +
      JSON.stringify(productionHttpRateLimit));
    error.code = 'CURIOID_AUDIT_RATE_LIMITED';
    error.details = productionHttpRateLimit;
    throw error;
  }
  return response;
}
function detailText(value) {
  if (typeof value === 'string') return cleanError(value);
  try { return cleanError(JSON.stringify(value)); } catch { return cleanError(value); }
}

const securityHeaderNames = [
  'strict-transport-security',
  'x-frame-options',
  'referrer-policy',
  'permissions-policy',
  'content-security-policy',
  'x-content-type-options',
];
const edgeMetadataHeaderNames = [
  'x-curioid-edge-policy',
  'x-curioid-edge-policy-revision',
  'x-curioid-edge-policy-fingerprint',
  'x-curioid-edge-policy-mode',
  'x-curioid-edge-failure',
  'x-curioid-csp-nonce-mode',
  'speculation-rules',
];

const stillwaterStyleHashes = [
  "'sha256-KvYH/VodB6ayGDmCQrwMMEpqZJnbZMkpxbn1nJAtLMQ='",
  "'sha256-hSAkS972ubaRwtEpBEPMgN5cJKBdC67q8RZrPRQX0fo='",
  "'sha256-LdMsu9tk+yDOKYcyX412RG3lRHN7NNKeDrnqAdiWfGc='"
];

function effectiveStyleDirective(policy) {
  const match = policy.match(/(?:^|;)\s*style-src-elem\s+([^;]*)/i)
    || policy.match(/(?:^|;)\s*style-src\s+([^;]*)/i);
  if (!match) return null;
  const directive = match[0].replace(/^;/, '').trim().split(/\s+/)[0].toLowerCase();
  return { directive, sources: match[1].trim().split(/\s+/).filter(Boolean) };
}

function effectiveScriptDirective(policy) {
  const match = policy.match(/(?:^|;)\s*script-src-elem\s+([^;]*)/i)
    || policy.match(/(?:^|;)\s*script-src\s+([^;]*)/i)
    || policy.match(/(?:^|;)\s*default-src\s+([^;]*)/i);
  if (!match) return null;
  const directive = match[0].replace(/^;/, '').trim().split(/\s+/)[0].toLowerCase();
  return { directive, sources: match[1].trim().split(/\s+/).filter(Boolean) };
}

async function verifyStillwaterCsp(page, response, loadType) {
  const errors = [];
  const responsePolicy = response?.headers()?.['content-security-policy'] || '';
  const responseStyle = effectiveStyleDirective(responsePolicy);
  const inlineScripts = await page.locator('script:not([src])').evaluateAll(nodes =>
    nodes.filter(node => {
      const type = (node.getAttribute('type') || '').trim().toLowerCase().split(';', 1)[0].trim();
      const hashable = !type || type === 'module' || type === 'importmap' ||
        type === 'speculationrules' || /(?:java|ecma)script/i.test(type);
      return hashable && Boolean((node.textContent || '').trim());
    }).map(node => ({
      type:node.getAttribute('type') || 'classic',
      content:node.textContent || '',
      nonce:node.nonce || node.getAttribute('nonce') || '',
      cloudflareInjected:/window\.__CF\$cv\$params|\/cdn-cgi\/challenge-platform\//i.test(node.textContent || ''),
    })),
  );
  const cloudflareNonceScripts = inlineScripts.filter(script => script.cloudflareInjected);
  const firstPartyInlineScripts = inlineScripts.filter(script => !script.cloudflareInjected);
  const inlineScriptHashes = [...new Set(firstPartyInlineScripts.map(script =>
    "'sha256-" + createHash('sha256').update(script.content, 'utf8').digest('base64') + "'",
  ))];
  const responseScript = effectiveScriptDirective(responsePolicy);
  if (!responsePolicy) {
    errors.push('The Stillwater response has no Content-Security-Policy header.');
  } else if (!responseStyle) {
    errors.push('The Stillwater response CSP has no effective style-src-elem or style-src directive.');
  } else {
    if (responseStyle.sources.includes("'unsafe-inline'")) {
      errors.push('The Stillwater response CSP allows unsafe-inline for ' + responseStyle.directive + '.');
    }
    for (const hash of stillwaterStyleHashes) {
      if (!responseStyle.sources.includes(hash)) {
        errors.push('The Stillwater response CSP is missing exact hash ' + hash + '.');
      }
    }
  }

  if (!responsePolicy) {
    // The style branch above records the missing response policy once.
  } else if (!responseScript) {
    errors.push('The Stillwater response CSP has no effective script-src-elem, script-src or default-src directive.');
  } else {
    if (responseScript.sources.includes("'unsafe-inline'") || responseScript.sources.includes("'unsafe-eval'")) {
      errors.push('The Stillwater response CSP contains an unsafe inline/eval script allowance.');
    }
    for (const hash of inlineScriptHashes) {
      if (!responseScript.sources.includes(hash)) {
        errors.push('The Stillwater response CSP is missing exact inline script hash ' + hash + '.');
      }
    }
    for (const script of cloudflareNonceScripts) {
      const nonceToken = script.nonce ? "'nonce-" + script.nonce + "'" : "";
      if (!nonceToken || !responseScript.sources.includes(nonceToken)) {
        errors.push('The Cloudflare JavaScript Detection inline script is missing a nonce authorized by the response CSP.');
      }
    }
  }

  const metaPolicies = await page.locator('meta[http-equiv]').evaluateAll(nodes =>
    nodes.filter(node =>
      (node.getAttribute('http-equiv') || '').trim().toLowerCase() === 'content-security-policy',
    ).map(node => node.getAttribute('content') || ''),
  );
  if (!metaPolicies.length) {
    errors.push('No enforced Stillwater CSP meta policy was found.');
  }
  const metaResults = metaPolicies.map((policy, index) => {
    const style = effectiveStyleDirective(policy);
    const script = effectiveScriptDirective(policy);
    const metaErrors = [];
    if (!script) {
      metaErrors.push('No effective script-src-elem, script-src or default-src directive.');
    } else {
      if (script.sources.includes("'unsafe-inline'") || script.sources.includes("'unsafe-eval'")) {
        metaErrors.push('unsafe-inline/unsafe-eval is present in ' + script.directive + '.');
      }
      for (const hash of inlineScriptHashes) {
        if (!script.sources.includes(hash)) metaErrors.push('Missing exact inline script hash ' + hash + '.');
      }
      for (const inline of cloudflareNonceScripts) {
        const nonceToken = inline.nonce ? "'nonce-" + inline.nonce + "'" : "";
        if (!nonceToken || !script.sources.includes(nonceToken)) {
          metaErrors.push('Cloudflare JavaScript Detection nonce is missing from this enforced meta policy.');
        }
      }
    }
    if (!style) {
      metaErrors.push('No effective style-src-elem or style-src directive.');
    } else {
      if (style.sources.includes("'unsafe-inline'")) {
        metaErrors.push('unsafe-inline is present in ' + style.directive + '.');
      }
      for (const hash of stillwaterStyleHashes) {
        if (!style.sources.includes(hash)) metaErrors.push('Missing exact hash ' + hash + '.');
      }
    }
    for (const error of metaErrors) errors.push('Meta policy ' + (index + 1) + ': ' + error);
    return { index: index + 1, directive: style?.directive || null, errors: metaErrors };
  });

  return {
    loadType,
    status: response?.status() ?? null,
    responseDirective: responseStyle?.directive || null,
    responseHashesPresent: responseStyle
      ? stillwaterStyleHashes.filter(hash => responseStyle.sources.includes(hash)).length
      : 0,
    inlineScriptCount: firstPartyInlineScripts.length,
    cloudflareNonceScriptCount: cloudflareNonceScripts.length,
    responseScriptDirective: responseScript?.directive || null,
    responseScriptHashesPresent: responseScript
      ? inlineScriptHashes.filter(hash => responseScript.sources.includes(hash)).length
      : 0,
    metaPolicyCount: metaPolicies.length,
    metaPolicies: metaResults,
    ok: errors.length === 0,
    errors,
  };
}

async function installSecurityPolicyObserver(page) {
  await page.addInitScript(() => {
    const events = [];
    Object.defineProperty(window, '__CURIOID_CSP_VIOLATIONS__', {
      value: events,
      configurable: true,
    });
    document.addEventListener('securitypolicyviolation', event => {
      events.push({
        blockedURI: event.blockedURI || '',
        effectiveDirective: event.effectiveDirective || '',
        violatedDirective: event.violatedDirective || '',
        disposition: event.disposition || '',
        sourceFile: event.sourceFile || '',
        lineNumber: event.lineNumber || 0,
        columnNumber: event.columnNumber || 0,
        sample: event.sample || '',
      });
    }, true);
  });
}

async function collectSecurityPolicyViolations(page, label, loadType) {
  const events = await page.evaluate(() => {
    const queue = window.__CURIOID_CSP_VIOLATIONS__ || [];
    return queue.splice(0);
  });
  for (const event of events) {
    diagnostics.cspViolations.push({ page: label, loadType, ...event });
  }
  return events;
}

async function probeResponseHeaders(label, target, useRange = true) {
  const requested = new URL(target);
  try {
    const response = curlGetText(requested.href, {
      accept: 'text/html,application/json,text/plain,*/*',
      range: useRange,
      maxBytes: 1048576,
    });
    const headers = Object.fromEntries(securityHeaderNames.map(name => [name, null]));
    const headerOutput = execFileSync('curl', [
      '--silent', '--show-error', '--connect-timeout', '10', '--max-time', '25',
      '--proto', '=https', '--proto-redir', '=https',
      '--user-agent', ordinaryBrowserUserAgent,
      '--header', 'Accept: text/html,application/json,text/plain,*/*',
      '--header', 'Accept-Language: en-US,en;q=0.9',
      '--header', 'Upgrade-Insecure-Requests: 1',
      ...(useRange ? ['--header', 'Range: bytes=0-0'] : []),
      '--dump-header', '-', '--output', '/dev/null', requested.href,
    ], { encoding: 'utf8', timeout: 35000, maxBuffer: 256 * 1024 });
    const headerBlocks = headerOutput.replaceAll(String.fromCharCode(13), '').split(String.fromCharCode(10) + String.fromCharCode(10)).filter(Boolean);
    const finalBlock = headerBlocks.filter(block => block.trimStart().startsWith('HTTP/')).slice(-1)[0] || '';
    const headerLines = finalBlock.split(String.fromCharCode(10));
    const statusLine = headerLines[0] || '';
    const statusParts = statusLine.trim().split(' ').filter(Boolean);
    const statusCandidate = Number(statusParts[1]);
    const status = statusLine.startsWith('HTTP/') && statusParts[1]?.length === 3 && Number.isInteger(statusCandidate)
      ? statusCandidate
      : response.status;
    const headerMap = new Map(headerLines.slice(1).map(line => {
      const index = line.indexOf(':');
      return index < 0 ? ['', ''] : [line.slice(0, index).trim().toLowerCase(), line.slice(index + 1).trim()];
    }).filter(([name]) => name));
    const responseEdge = Object.fromEntries([
      'retry-after', 'cf-ray', 'server', 'cf-cache-status', 'cf-mitigated',
    ].map(name => [name, headerMap.get(name) || null]));
    if (status === 429) {
      productionHttpRateLimit = {
        status: 429, url: requested.href,
        retryAfter: responseEdge['retry-after'], cfRay: responseEdge['cf-ray'],
        server: responseEdge.server, cfCacheStatus: responseEdge['cf-cache-status'],
      };
      const blocked = new Error('Production response-header probe stopped on HTTP 429: ' + JSON.stringify(productionHttpRateLimit));
      blocked.code = 'CURIOID_AUDIT_RATE_LIMITED';
      throw blocked;
    }
    for (const name of securityHeaderNames) headers[name] = headerMap.get(name.toLowerCase()) || null;
    const missing = securityHeaderNames.filter(name => !headers[name]);
    const edge = Object.fromEntries([
      'server', 'cf-ray', 'cf-cache-status', 'cf-mitigated',
      ...edgeMetadataHeaderNames,
    ].map(name => [name, headerMap.get(name) || null]));
    return {
      label,
      requestType: useRange ? 'GET with one-byte Range' : 'ordinary GET',
      requestedUrl: requested.origin + requested.pathname,
      finalUrl: new URL(response.finalUrl).origin + new URL(response.finalUrl).pathname,
      status,
      ok: status === 200 || status === 206,
      edge: { ...edge, ...responseEdge },
      headers,
      missing,
      allPresent: missing.length === 0,
    };
  } catch (error) {
    if (error?.code === 'CURIOID_AUDIT_RATE_LIMITED') throw error;
    return {
      label,
      requestType: useRange ? 'GET with one-byte Range' : 'ordinary GET',
      requestedUrl: requested.origin + requested.pathname,
      status: null,
      ok: false,
      edge: {},
      headers: {},
      missing: securityHeaderNames,
      allPresent: false,
      error: cleanError(error.message || error),
    };
  }
}


function isCompressibleTextContentType(value) {
  return /^(?:text\/|application\/(?:javascript|x-javascript|ecmascript|json|[^;]+\+json|xml|[^;]+\+xml)|image\/svg\+xml)/i.test(value || '');
}

function rawHttpsGet(target, acceptEncoding, bypassCache = false) {
  return new Promise(resolve => {
    let request;
    try {
      const headers = {
        'accept-encoding': acceptEncoding,
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        accept: 'text/html,application/json,text/plain,*/*',
        'accept-language': 'en-US,en;q=0.9',
        'upgrade-insecure-requests': '1',
      };
      if (bypassCache) {
        headers['cache-control'] = 'no-cache';
        headers.pragma = 'no-cache';
      }
      request = https.request(new URL(target), {
        method: 'GET',
        headers,
      }, response => {
        const chunks = [];
        response.on('data', chunk => chunks.push(Buffer.from(chunk)));
        response.on('end', () => {
          const body = Buffer.concat(chunks);
          const contentEncoding = String(response.headers['content-encoding'] || 'identity').trim().toLowerCase();
          const responseHeaders = {
            cacheControl: response.headers['cache-control'] || null,
            cacheStatus: response.headers['cf-cache-status'] || null,
            server: response.headers.server || null,
            cfRay: response.headers['cf-ray'] || null,
            age: response.headers.age || null,
            vary: response.headers.vary || null,
            etag: response.headers.etag || null,
            lastModified: response.headers['last-modified'] || null,
          };
          let decodedBytes = null;
          let decodedHash = null;
          let decodeError = null;
          try {
            let decoded = body;
            if (contentEncoding === 'br') decoded = brotliDecompressSync(body);
            else if (contentEncoding === 'gzip') decoded = gunzipSync(body);
            else if (contentEncoding === 'deflate') decoded = inflateSync(body);
            else if (contentEncoding !== 'identity' && contentEncoding !== '') {
              throw new Error('Unsupported content-encoding: ' + contentEncoding);
            }
            decodedBytes = decoded.length;
            decodedHash = createHash('sha256').update(decoded).digest('hex');
          } catch (error) {
            decodeError = cleanError(error.message || error);
          }
          resolve({
            status: response.statusCode || null,
            contentType: response.headers['content-type'] || null,
            contentEncoding,
            responseHeaders,
            declaredBytes: Number.parseInt(response.headers['content-length'] || '', 10) || null,
            bytes: body.length,
            decodedBytes,
            decodedHash,
            decodeError,
          });
        });
      });
      request.setTimeout(20000, () => request.destroy(new Error('Request timed out after 20 seconds')));
      request.on('error', error => resolve({
        status: null, contentType: null, contentEncoding: null, responseHeaders: {},
        declaredBytes: null, bytes: 0, decodedBytes: null, decodedHash: null,
        decodeError: cleanError(error.message || error),
      }));
      request.end();
    } catch (error) {
      resolve({
        status: null, contentType: null, contentEncoding: null, responseHeaders: {},
        declaredBytes: null, bytes: 0, decodedBytes: null, decodedHash: null,
        decodeError: cleanError(error.message || error),
      });
    }
  });
}

function classifyDecodedBodyEquivalence(contentType, pathName, compressed, identity) {
  if (!compressed?.decodedHash || !identity?.decodedHash) return 'unverified';
  if (compressed.decodedHash === identity.decodedHash) return 'identical';
  const type=String(contentType||compressed.contentType||identity.contentType||'').toLowerCase();
  const lengthsEqual=compressed.decodedBytes!=null&&compressed.decodedBytes===identity.decodedBytes;
  if (type.includes('html')&&lengthsEqual&&compressed.status===200&&identity.status===200) {
    return 'request-variant-html';
  }
  const headers=[compressed.responseHeaders?.cacheControl||'',identity.responseHeaders?.cacheControl||''].join(' ');
  const immutable=/\bimmutable\b/i.test(headers)||
    /(?:^|\/)[^/]*\.[a-f0-9]{6,}\.(?:css|js|mjs|json|svg|woff2?)$/i.test(pathName||'');
  if (immutable) return 'immutable-asset-body-mismatch';
  return 'non-identical-response-body';
}

async function probeTextAssetCompression() {
  const candidates = [...textAssetCandidates.values()];
  if (!candidates.some(item => new URL(item.url).pathname === baseUrl.pathname)) {
    candidates.push({
      url: baseUrl.href,
      path: baseUrl.pathname,
      contentType: 'text/html',
      observedLength: 0,
      status: null,
    });
  }
  const groups = [
    { test: type => type.includes('html'), limit: 1 },
    { test: type => type.includes('css'), limit: 2 },
    { test: type => type.includes('javascript') || type.includes('ecmascript'), limit: 3 },
    { test: type => type.includes('json'), limit: 1 },
    { test: () => true, limit: 1 },
  ];
  const selected = [];
  const selectedUrls = new Set();
  for (const group of groups) {
    const matches = candidates
      .filter(item => group.test(item.contentType || ''))
      .sort((a, b) => (b.observedLength || 0) - (a.observedLength || 0));
    for (const item of matches.slice(0, group.limit)) {
      if (selectedUrls.has(item.url)) continue;
      selectedUrls.add(item.url);
      selected.push(item);
    }
  }
  for (const item of candidates.sort((a, b) => (b.observedLength || 0) - (a.observedLength || 0))) {
    if (selected.length >= 8) break;
    if (!selectedUrls.has(item.url)) {
      selectedUrls.add(item.url);
      selected.push(item);
    }
  }

  const results = await Promise.all(selected.map(async item => {
    const target = new URL(item.url);
    const [compressed, identity, bypassCompressed, bypassIdentity] = await Promise.all([
      rawHttpsGet(target.href, 'br, gzip'),
      rawHttpsGet(target.href, 'identity'),
      rawHttpsGet(target.href, 'br, gzip', true),
      rawHttpsGet(target.href, 'identity', true),
    ]);
    const comparable = compressed.status === 200 && identity.status === 200 &&
      compressed.bytes > 0 && identity.bytes > 0;
    const savedBytes = comparable ? identity.bytes - compressed.bytes : null;
    const bypassComparable = bypassCompressed.status === 200 && bypassIdentity.status === 200 &&
      bypassCompressed.bytes > 0 && bypassIdentity.bytes > 0;
    const bypassSavedBytes = bypassComparable ? bypassIdentity.bytes - bypassCompressed.bytes : null;
    return {
      path: item.path,
      observedContentType: item.contentType,
      observedLength: item.observedLength || null,
      compressed,
      identity,
      comparable,
      savedBytes,
      savingsPercent: comparable ? round((savedBytes / identity.bytes) * 100) : null,
      decodedBodiesMatch: compressed.decodedHash && identity.decodedHash
        ? compressed.decodedHash === identity.decodedHash
        : null,
      decodedBodyClassification: classifyDecodedBodyEquivalence(compressed.contentType||identity.contentType,item.path,compressed,identity),
      compressionDecodeSucceeded: compressed.status===200&&Boolean(compressed.decodedHash)&&!compressed.decodeError&&
        ['br','gzip','deflate'].includes(compressed.contentEncoding),
      cacheBypass: {
        compressed: bypassCompressed,
        identity: bypassIdentity,
        comparable: bypassComparable,
        savedBytes: bypassSavedBytes,
        savingsPercent: bypassComparable ? round((bypassSavedBytes / bypassIdentity.bytes) * 100) : null,
        decodedBodiesMatch: bypassCompressed.decodedHash && bypassIdentity.decodedHash
          ? bypassCompressed.decodedHash === bypassIdentity.decodedHash
          : null,
        decodedBodyClassification: classifyDecodedBodyEquivalence(bypassCompressed.contentType||bypassIdentity.contentType,item.path,bypassCompressed,bypassIdentity),
        compressionDecodeSucceeded: bypassCompressed.status===200&&Boolean(bypassCompressed.decodedHash)&&!bypassCompressed.decodeError&&
          ['br','gzip','deflate'].includes(bypassCompressed.contentEncoding),
      },
    };
  }));
  const contentEquivalence = {
    identical: results.filter(item=>item.decodedBodyClassification==='identical').length,
    requestVariantHtml: results.filter(item=>item.decodedBodyClassification==='request-variant-html').length,
    immutableAssetMismatches: results.filter(item=>item.decodedBodyClassification==='immutable-asset-body-mismatch').length,
    otherNonIdenticalResponses: results.filter(item=>item.decodedBodyClassification==='non-identical-response-body').length,
    unverified: results.filter(item=>item.decodedBodyClassification==='unverified').length,
  };
  const comparableRows = results.filter(item => item.comparable);
  const identityBytes = comparableRows.reduce((sum, item) => sum + item.identity.bytes, 0);
  const compressedBytes = comparableRows.reduce((sum, item) => sum + item.compressed.bytes, 0);
  const bypassRows = results.filter(item => item.cacheBypass.comparable);
  const bypassIdentityBytes = bypassRows.reduce((sum, item) => sum + item.cacheBypass.identity.bytes, 0);
  const bypassCompressedBytes = bypassRows.reduce((sum, item) => sum + item.cacheBypass.compressed.bytes, 0);
  return {
    method: 'Raw Node HTTPS response bodies. No automatic decompression. Normal requests and Cache-Control: no-cache requests compare the same exact asset URLs without adding query parameters.',
    sampleCount: results.length,
    comparableCount: comparableRows.length,
    compressedResponseCount: comparableRows.filter(item => item.compressed.contentEncoding !== 'identity').length,
    totalIdentityBytes: identityBytes,
    totalCompressedBytes: compressedBytes,
    totalSavedBytes: comparableRows.length ? identityBytes - compressedBytes : null,
    overallSavingsPercent: identityBytes ? round(((identityBytes - compressedBytes) / identityBytes) * 100) : null,
    cacheBypassComparableCount: bypassRows.length,
    cacheBypassCompressedResponseCount: bypassRows.filter(item => item.cacheBypass.compressed.contentEncoding !== 'identity').length,
    cacheBypassSavingsPercent: bypassIdentityBytes ? round(((bypassIdentityBytes - bypassCompressedBytes) / bypassIdentityBytes) * 100) : null,
    decodedBodiesMatch: comparableRows.filter(item => item.decodedBodiesMatch === true).length,
    contentEquivalence,
    results,
  };
}

async function fetchEdgePolicy(target) {
  const url = new URL(target);
  try {
    const response = curlGetText(url.href, {
      accept: 'application/json,text/plain,*/*',
      maxBytes: 1048576,
    });
    let policy = null;
    try { policy = JSON.parse(response.body); } catch {}
    return {
      status: response.status,
      ok: response.status === 200,
      finalUrl: response.finalUrl,
      policy,
      textPreview: policy ? null : cleanError(response.body),
    };
  } catch (error) {
    return { status: null, ok: false, error: cleanError(error.message || error) };
  }
}

async function waitForExpectedRelease() {
  const started = Date.now();
  let last = null;
  let attempts = 0;
  let delayMs = 5000;
  const markerPaths = ['.well-known/curioid-release.json', 'curioid-release.json'];

  while (Date.now() - started < waitBudgetMs) {
    attempts += 1;
    let retryExpectedCommit = false;
    for (const [index, markerPath] of markerPaths.entries()) {
      let response;
      try {
        response = curlGetText(new URL(markerPath, baseUrl).href, {
          accept: 'application/json,text/plain,*/*',
          maxBytes: 65536,
        });
      } catch (error) {
        if (error?.code === 'CURIOID_AUDIT_RATE_LIMITED') throw error;
        last = { path: markerPath, error: cleanError(error.message || error) };
        if (expectedCommit) { retryExpectedCommit = true; break; }
        throw new Error('Production release marker request failed for an unpinned audit; no polling retry is made. ' +
          JSON.stringify(last));
      }
      last = {
        path: markerPath, status: response.status, retryAfter: response.retryAfter,
        cfRay: response.cfRay, server: response.server, cfCacheStatus: response.cfCacheStatus,
        bodyPreview: response.status === 200 ? null : cleanError(response.body),
      };
      if (response.status === 429) {
        const error = new Error('CURIOID production audit blocked by HTTP 429. The release gate stopped immediately; ' +
          'no dependent app tests will run. Response evidence: ' + JSON.stringify(last));
        error.code = 'CURIOID_AUDIT_RATE_LIMITED';
        error.details = last;
        throw error;
      }
      if (response.status === 404 && index === 0) continue;
      if (response.status === 200) {
        let record;
        try {
          record = JSON.parse(response.body);
        } catch (parseError) {
          last.parseError = cleanError(parseError.message || parseError);
          if (expectedCommit) { retryExpectedCommit = true; break; }
          throw new Error('Production release marker returned invalid JSON: ' + JSON.stringify(last));
        }
        const matchesCommit = !expectedCommit || record.commit === expectedCommit;
        const isProduction = record.branch === 'main' && record.environment === 'production';
        if (matchesCommit && isProduction) {
          return { record, path: markerPath, attempts, waitMs: Date.now() - started };
        }
        last.record = {
          version: record.version || null, branch: record.branch || null,
          commit: record.commit || null, environment: record.environment || null,
        };
        if (expectedCommit) { retryExpectedCommit = true; break; }
        throw new Error('Production release marker does not identify a valid main/production release: ' +
          JSON.stringify(last));
      }
      if (response.status >= 500 && expectedCommit) { retryExpectedCommit = true; break; }
      if (response.status === 404 && index === markerPaths.length - 1 && expectedCommit) {
        retryExpectedCommit = true; break;
      }
      throw new Error('Production release marker returned an unexpected HTTP status: ' + JSON.stringify(last));
    }
    if (!expectedCommit || !retryExpectedCommit) {
      throw new Error('Production release marker is unavailable for this unpinned audit. Last response: ' +
        JSON.stringify(last));
    }
    const remaining = waitBudgetMs - (Date.now() - started);
    if (remaining <= 0) break;
    const wait = Math.round(Math.min(delayMs, remaining) * (0.8 + Math.random() * 0.4));
    console.warn('Production release has not reached commit ' + expectedCommit +
      '; retrying after ' + wait + 'ms. HTTP 429 is never retried.');
    await sleep(wait);
    delayMs = Math.min(60000, delayMs * 2);
  }
  throw new Error('The live production marker did not reach expected commit ' +
    (expectedCommit || '(no expected commit)') + '. Last response: ' + JSON.stringify(last));
}

let release;
try {
  release = await waitForExpectedRelease();
} catch (error) {
  const details = {
    status: error?.code === 'CURIOID_AUDIT_RATE_LIMITED' ? 'BLOCKED_RATE_LIMITED' : 'BLOCKED_RELEASE_GATE',
    classification: error?.code || 'CURIOID_RELEASE_GATE_UNAVAILABLE',
    site: baseUrl.href, expectedCommit: expectedCommit || null,
    checkedAt: new Date().toISOString(),
    message: cleanError(error?.message || error),
    response: error?.details || productionHttpRateLimit || null,
  };
  await writeFile(path.join(reportDir, 'production-release-gate.json'), JSON.stringify(details, null, 2) + '\n');
  await writeFile(path.join(reportDir, 'production-session-summary.md'), [
    '# CURIOID production session audit', '',
    '- Status: **' + details.status + '**',
    '- Canonical origin: **' + baseUrl.href + '**',
    '- Expected commit: **' + (expectedCommit || 'current live production release') + '**',
    '- Apps evaluated: **0** (release gate did not pass)',
    '- Classification: ' + details.classification,
    '- Detail: ' + details.message.replace(/\|/g, ' '),
  ].join('\n') + '\n');
  console.error('CURIOID AUDIT BLOCKED: ' + JSON.stringify(details));
  throw error;
}

const browser = await chromium.launch({ headless: true });
const chromiumVersion = String(browser.version() || '131.0.0.0').match(/\d+(?:\.\d+){1,3}/)?.[0] || '131.0.0.0';
const browserRequestProfile = {
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + chromiumVersion + ' Safari/537.36',
  locale: 'en-US',
};
const diagnostics = {
  consoleErrors: [],
  expectedSandboxScriptBlocks: [],
  pendingSandboxScriptBlocks: [],
  blankFrameContextEvidence: [],
  frameLifecycleEvents: [],
  pageErrors: [],
  failedRequests: [],
  httpErrors: [],
  cspViolations: [],
  cloudflareChallenges: [],
};
const cloudflareChallengePages = new Set();
let latestEdgePolicyAlignment = null;
const samples = [];
const textAssetCandidates = new Map();
const stillwaterCspAudits = [];

async function captureResponseDiagnostics(response) {
  if (!response) return { status: null, reason: 'no response object' };
  const headers = await response.allHeaders().catch(() => response.headers());
  const selectedHeaders = {};
  for (const name of [
    'server', 'cf-ray', 'cf-mitigated', 'cf-error-code', 'cf-cache-status',
    'cf-chl-out', 'cf-chl-bypass', 'cf-waf-action', 'content-type',
    'retry-after', 'location', 'cache-control',
  ]) {
    if (headers[name]) selectedHeaders[name] = headers[name];
  }
  let body = null;
  if (response.status() >= 400) {
    try { body = (await response.text()).slice(0, 2400); }
    catch (error) { body = '[response body unavailable: ' + cleanError(error.message || error) + ']'; }
  }
  return {
    status: response.status(),
    statusText: response.statusText(),
    url: response.url(),
    headers: selectedHeaders,
    body,
  };
}

function watchPage(page, label, monitoredOrigin = baseUrl.origin) {
  page.on('console', async message => {
    if (message.type() !== 'error') return;
    const messageText = message.text();
    const location = message.location();
    const challengeNoise = cloudflareChallengePages.has(label) &&
      /failed to load resource: the server responded with a status of 403|cloudflare.*challenge/i.test(messageText);
    const exactSandboxDenial = label === 'doors98-desktop' &&
      /^Blocked script execution in 'about:blank' because the document's frame is sandboxed and the 'allow-scripts' permission is not set\.$/i.test(messageText) &&
      location?.url === 'about:blank';
    if (!challengeNoise && exactSandboxDenial) {
      // Defer classification until the page has settled and frame-owner events
      // have been captured. A message is expected only when the number of
      // blocked about:blank executions exactly matches the distinct known
      // Doors98 preview frames with sandbox="" (no allow-scripts permission).
      diagnostics.pendingSandboxScriptBlocks.push({
        page: label,
        message: cleanError(messageText),
        location,
      });
      return;
    }
    if (!challengeNoise) diagnostics.consoleErrors.push({
      page: label,
      message: cleanError(messageText),
      location: location || null,
    });
  });
  if (label === 'doors98-desktop') {
    const captureFrame = async (frame, event) => {
      try {
        const parent = frame.parentFrame();
        let owner = null;
        if (parent) {
          const handle = await frame.frameElement();
          try {
            owner = await handle.evaluate(element => ({
              tag: element.tagName.toLowerCase(),
              id: element.id || null,
              className: String(element.className || '').slice(0, 180) || null,
              src: element.getAttribute('src'),
              srcdocPresent: element.hasAttribute('srcdoc'),
              sandboxPresent: element.hasAttribute('sandbox'),
              sandboxAttribute: element instanceof HTMLIFrameElement ? element.getAttribute('sandbox') : null,
              sandboxTokens: element instanceof HTMLIFrameElement ? [...element.sandbox] : [],
              allowScripts: element instanceof HTMLIFrameElement ? element.sandbox.contains('allow-scripts') : null,
              outerHTML: element.outerHTML.slice(0, 1200),
            }));
          } finally {
            await handle.dispose().catch(() => {});
          }
        }
        diagnostics.frameLifecycleEvents.push({
          page: label,
          event,
          frameUrl: frame.url(),
          frameName: frame.name(),
          parentUrl: parent?.url() || null,
          isMainFrame: frame === page.mainFrame(),
          owner,
        });
      } catch (error) {
        diagnostics.frameLifecycleEvents.push({
          page: label, event, frameUrl: frame.url(),
          evidenceError: cleanError(error.message || error),
        });
      }
    };
    page.on('frameattached', frame => { void captureFrame(frame, 'attached'); });
    page.on('framenavigated', frame => { void captureFrame(frame, 'navigated'); });
  }
  page.on('pageerror', error => diagnostics.pageErrors.push({ page: label, message: cleanError(error.message || error) }));
  page.on('requestfailed', request => {
    const failure = request.failure()?.errorText || 'request failed';
    let url;
    try { url = new URL(request.url()); } catch { return; }
    if (url.origin !== monitoredOrigin || failure.includes('ERR_ABORTED')) return;
    diagnostics.failedRequests.push({
      page: label, path: url.pathname, method: request.method(),
      resourceType: request.resourceType(), error: cleanError(failure),
    });
  });
  page.on('response', response => {
    let url;
    try { url = new URL(response.url()); } catch { return; }
    if (url.origin !== monitoredOrigin) return;
    const headers = response.headers();
    if (response.status() === 429 && !productionHttpRateLimit) {
      productionHttpRateLimit = {
        status: 429, url: response.url(), retryAfter: headers['retry-after'] || null,
        cfRay: headers['cf-ray'] || null, server: headers.server || null,
        cfCacheStatus: headers['cf-cache-status'] || null,
      };
    }
    const navigationChallenge = response.status() === 403 &&
      headers['cf-mitigated'] === 'challenge' && response.request().isNavigationRequest();
    if (navigationChallenge) {
      cloudflareChallengePages.add(label);
      diagnostics.cloudflareChallenges.push({
        page: label, path: url.pathname, url: response.url(), status: response.status(),
        cfRay: headers['cf-ray'] || null, phase: 'navigation-response',
      });
    } else if (response.status() >= 400) {
      diagnostics.httpErrors.push({ page: label, path: url.pathname, status: response.status() });
    }
    const contentType = String(headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (response.status() === 200 && isCompressibleTextContentType(contentType)) {
      const key = url.origin + url.pathname + url.search;
      const observedLength = Number.parseInt(headers['content-length'] || '', 10) || 0;
      const previous = textAssetCandidates.get(key);
      if (!previous || observedLength > previous.observedLength) {
        textAssetCandidates.set(key, {
          url: url.href,
          path: url.pathname,
          contentType,
          observedLength,
          observedContentEncoding: headers['content-encoding'] || 'identity',
          status: response.status(),
        });
      }
    }
  });
}

async function installPerformanceObservers(page) {
  await page.addInitScript(() => {
    const state = { lcp: null, cls: 0, longTasks: [], events: [] };
    Object.defineProperty(window, '__CURIOID_PRODUCTION_PERF__', {
      value: state, configurable: true,
    });
    try {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          let path = null;
          try {
            const source = entry.url || entry.element?.currentSrc || '';
            path = source ? new URL(source, location.href).pathname : null;
          } catch {}
          state.lcp = {
            ms: entry.startTime, size: entry.size,
            tag: entry.element?.tagName || null,
            id: entry.element?.id || null, path,
          };
        }
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {}
    try {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) state.cls += entry.value;
      }).observe({ type: 'layout-shift', buffered: true });
    } catch {}
    try {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) state.longTasks.push({ start: entry.startTime, duration: entry.duration });
      }).observe({ type: 'longtask', buffered: true });
    } catch {}
    try {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) state.events.push({
          name: entry.name, start: entry.startTime,
          duration: entry.duration, interactionId: entry.interactionId || 0,
        });
      }).observe({ type: 'event', buffered: true, durationThreshold: 16 });
    } catch {}
  });
}

async function collectMetrics(page, response, label, route, viewport, loadType) {
  const metrics = await page.evaluate((auditRoute) => {
    const nav = performance.getEntriesByType('navigation')[0];
    const roundMetric = value => Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
    const paints = Object.fromEntries(performance.getEntriesByType('paint').map(entry => [
      entry.name, Math.round(entry.startTime),
    ]));
    const resources = performance.getEntriesByType('resource').map(entry => {
      let url;
      try { url = new URL(entry.name); } catch { return null; }
      return {
        path: url.origin === location.origin ? url.pathname : url.hostname + url.pathname,
        sameOrigin: url.origin === location.origin,
        type: entry.initiatorType,
        duration: entry.duration,
        transfer: entry.transferSize,
        encoded: entry.encodedBodySize,
        decoded: entry.decodedBodySize,
      };
    }).filter(Boolean);
    const sameOrigin = resources.filter(item => item.sameOrigin);
    const imageList = [...document.images];
    const perf = window.__CURIOID_PRODUCTION_PERF__ || {};
    const eventRows = perf.events || [];
    const sortedEvents = eventRows.map(item => item.duration).filter(Number.isFinite).sort((a, b) => a - b);
    const eventP75 = sortedEvents.length
      ? sortedEvents[Math.min(sortedEvents.length - 1, Math.ceil(sortedEvents.length * 0.75) - 1)]
      : null;
    return {
      navigation: nav ? {
        requestStartMs: nav.requestStart,
        responseStartMs: nav.responseStart,
        ttfbMs: roundMetric(nav.responseStart - nav.requestStart),
        responseMs: nav.responseEnd - nav.responseStart,
        domContentLoadedMs: nav.domContentLoadedEventEnd,
        loadEventMs: nav.loadEventEnd,
        transferBytes: nav.transferSize,
        encodedBytes: nav.encodedBodySize,
      } : null,
      paint: paints,
      lcp: perf.lcp ? { ...perf.lcp, ms: Math.round(perf.lcp.ms) } : null,
      cls: roundMetric(perf.cls || 0),
      longTaskCount: (perf.longTasks || []).length,
      longTaskTotalMs: roundMetric((perf.longTasks || []).reduce((sum, item) => sum + item.duration, 0)),
      longestLongTaskMs: roundMetric(Math.max(0, ...(perf.longTasks || []).map(item => item.duration))),
      observedEventCount: eventRows.length,
      observedEventP75Ms: roundMetric(eventP75),
      observedEventMaxMs: roundMetric(Math.max(0, ...sortedEvents)),
      resourceCount: resources.length,
      sameOriginResourceCount: sameOrigin.length,
      sameOriginTransferBytes: sameOrigin.reduce((sum, item) => sum + (item.transfer || 0), 0),
      cacheZeroTransferCount: sameOrigin.filter(item => item.transfer === 0).length,
      externalResourceCount: resources.length - sameOrigin.length,
      slowestSameOriginResources: sameOrigin.sort((a, b) => b.duration - a.duration).slice(0, 8).map(item => ({
        path: item.path, type: item.type, durationMs: Math.round(item.duration),
        transferBytes: item.transfer, encodedBytes: item.encoded,
      })),
      imageCount: imageList.length,
      loadedImageCount: imageList.filter(image => image.complete && image.naturalWidth > 0).length,
      brokenLocalImages: imageList.filter(image => {
        try {
          const url = new URL(image.currentSrc || image.src, location.href);
          return url.origin === location.origin && image.complete && image.naturalWidth === 0;
        } catch { return false; }
      }).map(image => {
        try { return new URL(image.currentSrc || image.src, location.href).pathname; }
        catch { return 'unknown'; }
      }).slice(0, 12),
      domNodes: document.getElementsByTagName('*').length,
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: document.documentElement.clientWidth,
      homepageLayout: auditRoute === '/' ? (() => {
        const featuredTrack = document.getElementById('featured-track');
        const featuredSection = featuredTrack?.closest('section') || null;
        const intentSection = document.querySelector('.main-intent-section');
        const featuredBottom = featuredSection ? featuredSection.getBoundingClientRect().bottom + scrollY : null;
        const intentTop = intentSection ? intentSection.getBoundingClientRect().top + scrollY : null;
        const brand = document.querySelector('.topbar-identity');
        const brandRect = brand?.getBoundingClientRect();
        const brandStyle = brand ? getComputedStyle(brand) : null;
        const intentCards = document.querySelectorAll('.main-intent-grid [data-main-intent="true"]').length;
        const mobile = document.documentElement.clientWidth <= 850;
        const mobileBrandVisible = !mobile || Boolean(
          brand && brandRect && brandStyle &&
          brandStyle.display !== 'none' &&
          brandStyle.visibility !== 'hidden' &&
          Number.parseFloat(brandStyle.opacity || '1') > 0 &&
          brandRect.width >= 48 && brandRect.height >= 20
        );
        return {
          featuredTrackFound: Boolean(featuredTrack),
          featuredSectionFound: Boolean(featuredSection),
          intentSectionFound: Boolean(intentSection),
          intentAfterFeatured: Number.isFinite(featuredBottom) && Number.isFinite(intentTop) && intentTop >= featuredBottom - 2,
          intentCardCount: intentCards,
          horizontalOverflowPx: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
          mobileBrandVisible,
          mobileBrandRect: mobile && brandRect ? { width: Math.round(brandRect.width), height: Math.round(brandRect.height) } : null,
        };
      })() : null,
    };
  }, route);
  const inlineScriptEvidence = await page.locator('script:not([src])').evaluateAll(nodes =>
    nodes.map((node, index) => {
      const type = (node.getAttribute('type') || '').trim().toLowerCase().split(';', 1)[0].trim();
      const executable = !type || type === 'module' || type === 'importmap' ||
        type === 'speculationrules' || /(?:java|ecma)script/i.test(type);
      const source = executable ? (node.textContent || '') : '';
      return {
        index: index + 1,
        type: type || 'classic',
        executable,
        id: node.id || null,
        characters: (node.textContent || '').length,
        source: source.slice(0, 360),
        sourceEnd: source.length > 360 ? source.slice(-120) : null,
        parent: node.parentElement?.tagName?.toLowerCase() || null,
        attributes: [...node.attributes].map(attribute => [attribute.name, attribute.value]),
      };
    })
  );
  metrics.inlineScriptEvidence = inlineScriptEvidence.map(item => {
    const { source, sourceEnd, ...details } = item;
    return {
      ...details,
      hash: item.executable
        ? 'sha256-' + createHash('sha256').update(source || '', 'utf8').digest('base64')
        : null,
      source,
      sourceEnd,
    };
  });
  return {
    label, route, viewport, loadType,
    status: response?.status() ?? null,
    title: await page.title(),
    url: page.url(),
    metrics,
  };
}

function finalizeExpectedSandboxScriptBlocks(label) {
  const pending = diagnostics.pendingSandboxScriptBlocks.filter(item => item.page === label);
  if (!pending.length) return;
  diagnostics.pendingSandboxScriptBlocks = diagnostics.pendingSandboxScriptBlocks.filter(item => item.page !== label);

  const expectedClasses = new Set(['d98-html-preview', 'd98-pdf-frame', 'sandbox-preview']);
  const candidates = new Map();
  for (const event of diagnostics.frameLifecycleEvents) {
    if (event.page !== label || event.frameUrl !== 'about:blank' ||
        event.parentUrl !== baseUrl.origin + '/apps/doors98/' ||
        event.isMainFrame !== false || !event.owner) continue;
    const owner = event.owner;
    const classNames = String(owner.className || '').split(/\s+/).filter(Boolean);
    const matchesKnownPreview = classNames.some(name => expectedClasses.has(name));
    const sandboxIsExplicitAndScriptless = owner.tag === 'iframe' &&
      owner.sandboxPresent === true &&
      owner.sandboxAttribute === '' &&
      Array.isArray(owner.sandboxTokens) && owner.sandboxTokens.length === 0 &&
      owner.allowScripts === false &&
      owner.srcdocPresent === false &&
      (owner.src === null || owner.src === '' || owner.src === 'about:blank');
    if (!matchesKnownPreview || !sandboxIsExplicitAndScriptless) continue;
    const signature = [
      owner.id || '',
      classNames.sort().join('.'),
      owner.src || '',
      owner.title || '',
      owner.sandboxAttribute,
      owner.width || 0,
      owner.height || 0,
    ].join('|');
    if (!candidates.has(signature)) candidates.set(signature, owner);
  }

  const verifiedFrames = [...candidates.values()];
  if (verifiedFrames.length === pending.length && verifiedFrames.length === 3) {
    diagnostics.expectedSandboxScriptBlocks.push(...pending.map(item => ({
      ...item,
      verifiedFrames,
      note: 'The three blocked about:blank script executions exactly match the three rendered Doors98 preview iframes (HTML, PDF, and sandbox preview). Each actual owner has an explicit empty sandbox="" attribute and no allow-scripts token. The browser correctly enforces this isolation; no same-origin or script permission is granted.',
    })));
  } else {
    diagnostics.consoleErrors.push(...pending.map(item => ({
      page: item.page,
      message: item.message,
      location: item.location,
      unclassifiedSandboxEvidence: {
        verifiedPreviewFrameCount: verifiedFrames.length,
        blockedScriptMessageCount: pending.length,
        knownPreviewFrameClasses: [...expectedClasses],
      },
    })));
  }
}

async function measureRoute(route, viewport, label) {
  const context = await browser.newContext({
    ...browserRequestProfile,
    viewport,
    serviceWorkers: 'allow',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  watchPage(page, label);
  await installSecurityPolicyObserver(page);
  await installPerformanceObservers(page);
  const target = new URL(route.replace(/^\//, ''), baseUrl);
  const firstResponse = await page.goto(target.href, { waitUntil: 'domcontentloaded', timeout: 90000 });
  if (!firstResponse?.ok()) {
    const responseEvidence = await captureResponseDiagnostics(firstResponse);
    if (responseEvidence.status === 403 && responseEvidence.headers?.['cf-mitigated'] === 'challenge') {
      const challenge = diagnostics.cloudflareChallenges.find(item => item.page === label && item.url === responseEvidence.url);
      if (challenge) Object.assign(challenge, { phase: 'cold-navigation', response: responseEvidence });
      samples.push({
        label, route, viewport, loadType: 'cold', status: responseEvidence.status,
        challenge: true, responseDiagnostics: responseEvidence,
      });
      await context.close();
      return;
    }
    throw new Error(label + ' cold navigation failed: ' + JSON.stringify(responseEvidence));
  }
  await page.waitForLoadState('load', { timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(2200);
  finalizeExpectedSandboxScriptBlocks(label);
  const coldViolations = await collectSecurityPolicyViolations(page, label, 'cold');
  const coldSample = await collectMetrics(page, firstResponse, label, route, viewport, 'cold');
  const coldHeaders = firstResponse.headers();
  coldSample.edgeResponse = {
    policy: coldHeaders['x-curioid-edge-policy'] || null,
    policyMode: coldHeaders['x-curioid-edge-policy-mode'] || null,
    policyFailure: coldHeaders['x-curioid-edge-failure'] || null,
    policyRevision: coldHeaders['x-curioid-edge-policy-revision'] || null,
    policyFingerprint: coldHeaders['x-curioid-edge-policy-fingerprint'] || null,
    cspNonceMode: coldHeaders['x-curioid-csp-nonce-mode'] || null,
    cacheControl: coldHeaders['cache-control'] || null,
    cspHasNonce: /'nonce-[^']+'/.test(coldHeaders['content-security-policy'] || ''),
  };
  coldSample.securityPolicyViolations = coldViolations;
  latestEdgePolicyAlignment = {
    expectedRevision: release.record.commit,
    expectedFingerprint: release.record.edgePolicyFingerprint || null,
    actualRevision: coldSample.edgeResponse.policyRevision,
    actualFingerprint: coldSample.edgeResponse.policyFingerprint,
    actualPolicyVersion: coldSample.edgeResponse.policy,
    ok: Boolean(
      coldSample.edgeResponse.policy === 'v1' &&
      release.record.edgePolicyFingerprint &&
      coldSample.edgeResponse.policyRevision === release.record.commit &&
      coldSample.edgeResponse.policyFingerprint === release.record.edgePolicyFingerprint,
    ),
  };
  if (route === '/apps/stillwater/') {
    const csp = await verifyStillwaterCsp(page, firstResponse, 'cold');
    stillwaterCspAudits.push(csp);
    coldSample.stillwaterCsp = csp;
  }
  samples.push(coldSample);
  const warmResponse = await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
  if (!warmResponse?.ok()) {
    const responseEvidence = await captureResponseDiagnostics(warmResponse);
    if (responseEvidence.status === 403 && responseEvidence.headers?.['cf-mitigated'] === 'challenge') {
      const challenge = diagnostics.cloudflareChallenges.find(item => item.page === label && item.url === responseEvidence.url);
      if (challenge) Object.assign(challenge, { phase: 'warm-navigation', response: responseEvidence });
      samples.push({
        label, route, viewport, loadType: 'warm', status: responseEvidence.status,
        challenge: true, responseDiagnostics: responseEvidence,
      });
      await context.close();
      return;
    }
    throw new Error(label + ' warm navigation failed: ' + JSON.stringify(responseEvidence));
  }
  await page.waitForLoadState('load', { timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(1400);
  finalizeExpectedSandboxScriptBlocks(label);
  const warmViolations = await collectSecurityPolicyViolations(page, label, 'warm');
  const warmSample = await collectMetrics(page, warmResponse, label, route, viewport, 'warm');
  const warmHeaders = warmResponse.headers();
  warmSample.edgeResponse = {
    policy: warmHeaders['x-curioid-edge-policy'] || null,
    policyMode: warmHeaders['x-curioid-edge-policy-mode'] || null,
    policyFailure: warmHeaders['x-curioid-edge-failure'] || null,
    policyRevision: warmHeaders['x-curioid-edge-policy-revision'] || null,
    policyFingerprint: warmHeaders['x-curioid-edge-policy-fingerprint'] || null,
    cspNonceMode: warmHeaders['x-curioid-csp-nonce-mode'] || null,
    cacheControl: warmHeaders['cache-control'] || null,
    cspHasNonce: /'nonce-[^']+'/.test(warmHeaders['content-security-policy'] || ''),
  };
  warmSample.securityPolicyViolations = warmViolations;
  if (route === '/apps/stillwater/') {
    const csp = await verifyStillwaterCsp(page, warmResponse, 'warm');
    stillwaterCspAudits.push(csp);
    warmSample.stillwaterCsp = csp;
  }
  samples.push(warmSample);
  await context.close();
}

let lastInteractionStimulusEvidence = null;

async function runHealthCheck(targetBaseUrl = baseUrl) {
  const context = await browser.newContext({
    ...browserRequestProfile,
    viewport: { width: 1365, height: 900 },
    serviceWorkers: 'allow',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  watchPage(page, 'health-check', targetBaseUrl.origin);
  await installSecurityPolicyObserver(page);
  await installPerformanceObservers(page);
  await page.addInitScript(() => {
    const traces = new WeakMap();
    Object.defineProperty(window, '__CURIOID_IFRAME_CREATOR_TRACE__', {
      value: traces, configurable: true,
    });
    const nativeCreateElement = Document.prototype.createElement;
    Document.prototype.createElement = function(localName, options) {
      const element = Reflect.apply(nativeCreateElement, this, [localName, options]);
      if (String(localName).toLowerCase() === 'iframe') {
        traces.set(element, {
          creationMethod: 'Document.createElement',
          createdAtMs: performance.now(),
          creationStack: String(new Error().stack || '').slice(0, 2400),
          appendStack: null,
        });
      }
      return element;
    };
    const nativeAppendChild = Node.prototype.appendChild;
    Node.prototype.appendChild = function(node) {
      if (node instanceof HTMLIFrameElement) {
        const trace = traces.get(node) || {
          creationMethod: 'iframe reached appendChild without createElement trace',
          createdAtMs: performance.now(),
          creationStack: null,
          appendStack: null,
        };
        if (!trace.appendStack) trace.appendStack = String(new Error().stack || '').slice(0, 1800);
        traces.set(node, trace);
      }
      return Reflect.apply(nativeAppendChild, this, [node]);
    };
    const nativeInsertBefore = Node.prototype.insertBefore;
    Node.prototype.insertBefore = function(node, referenceNode) {
      if (node instanceof HTMLIFrameElement) {
        const trace = traces.get(node) || {
          creationMethod: 'iframe reached insertBefore without createElement trace',
          createdAtMs: performance.now(),
          creationStack: null,
          appendStack: null,
        };
        if (!trace.appendStack) trace.appendStack = String(new Error().stack || '').slice(0, 1800);
        traces.set(node, trace);
      }
      return Reflect.apply(nativeInsertBefore, this, [node, referenceNode]);
    };
    try {
      const observer = new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          const frames = node.matches('iframe') ? [node] : [...node.querySelectorAll('iframe')];
          for (const frame of frames) {
            if (!traces.has(frame)) traces.set(frame, {
              creationMethod: 'iframe introduced by HTML parsing or DOM insertion',
              createdAtMs: performance.now(),
              creationStack: null,
              appendStack: null,
            });
          }
        }
      });
      observer.observe(document, { childList: true, subtree: true });
    } catch {}
  });
  const response = await page.goto(targetBaseUrl.href, { waitUntil: 'domcontentloaded', timeout: 90000 });
  if (!response?.ok()) {
    const responseEvidence = await captureResponseDiagnostics(response);
    if (responseEvidence.status === 403 && responseEvidence.headers?.['cf-mitigated'] === 'challenge') {
      const challenge = diagnostics.cloudflareChallenges.find(item =>
        item.page === 'health-check' && item.url === responseEvidence.url
      );
      if (challenge) Object.assign(challenge, { phase: 'health-check-navigation', response: responseEvidence });
      else diagnostics.cloudflareChallenges.push({
        page: 'health-check',
        phase: 'health-check-navigation',
        response: responseEvidence,
        note: 'The canonical Pages origin returned a managed challenge; no alternate hostname or nested copy was contacted.'
      });
      await context.close();
      return {
        state: 'SKIPPED - canonical Pages origin returned a managed Cloudflare challenge',
        summary: { total: 0, passed: 0, warnings: 1, failures: 0 },
        checks: [],
        warnings: [{
          label: 'Interactive Health Check skipped',
          warning: true,
          detail: 'The canonical Pages origin returned a managed Cloudflare challenge. No fallback host or nested copy was contacted.'
        }],
        failures: [],
        performanceEvidence: [],
        routeSummary: null,
        browserCapabilities: [],
        timestamp: new Date().toISOString(),
        reportVisible: false,
        moduleHttpStatus: null,
        browserOrigin: targetBaseUrl.origin,
        skipped: true
      };
    }
    await context.close();
    throw new Error('Canonical production homepage navigation failed: ' + JSON.stringify(responseEvidence));
  }
  const interactionStimulus = {
    attempted: [],
    categoryButtonsFound: 0,
    searchControlFound: false,
    categoryFlow: { status:'not-run', transitions:[], backRestored:null, reason:null },
    searchFlow: { status:'not-run', resultCount:null, cleared:false, reason:null },
    coverageGaps: [],
    urlBefore: page.url(),
    timing: null,
  };
  const categoryButtons = page.locator('.sidebar-categories .sidebar-category-button[data-collection-category]:visible');
  interactionStimulus.categoryButtonsFound = await categoryButtons.count();
  if (interactionStimulus.categoryButtonsFound < 2) {
    interactionStimulus.categoryFlow.status = 'inconclusive';
    interactionStimulus.categoryFlow.reason = 'Fewer than two current sidebar collection controls were found; category behavior was not exercised.';
    interactionStimulus.coverageGaps.push({area:'homepage-discovery',severity:'coverage-gap',detail:interactionStimulus.categoryFlow.reason});
  } else {
    interactionStimulus.categoryFlow.status = 'passed';
    for (let index=0; index<2; index++) {
      const button = categoryButtons.nth(index);
      const category = await button.getAttribute('data-collection-category');
      const label = (await button.locator('.sidebar-category-label').textContent().catch(()=>''))?.trim() || category;
      try {
        await button.click({ timeout: 5000 });
        interactionStimulus.attempted.push('select sidebar collection '+label);
      } catch (error) {
        interactionStimulus.categoryFlow.status = 'inconclusive';
        interactionStimulus.categoryFlow.reason = 'Playwright could not dispatch the category interaction: '+cleanError(error?.message||error);
        break;
      }
      const updated = await page.waitForFunction(expected => {
        const nav=document.querySelector('.sidebar-categories');
        const buttons=[...(nav?.querySelectorAll('.sidebar-category-button[data-collection-category]')||[])];
        const selected=buttons.filter(item=>item.getAttribute('aria-pressed')==='true');
        const results=document.querySelector('#intent-search-results');
        const grid=results?.querySelector('.intent-results-grid');
        const cards=grid?.querySelectorAll('.intent-search-card').length||0;
        return Boolean(nav&&nav.getClientRects().length&&results&&!results.hidden&&
          selected.length===1&&selected[0].dataset.collectionCategory===expected&&cards>0);
      }, category, {timeout:5000}).then(()=>true).catch(()=>false);
      interactionStimulus.categoryFlow.transitions.push({category,label,updated});
      if(!updated){
        interactionStimulus.categoryFlow.status='failed';
        interactionStimulus.categoryFlow.reason='The category click was dispatched, but the selected state, visible results, sidebar persistence or matching cards did not update for '+label+'.';
        break;
      }
      await page.waitForTimeout(80);
    }
    if(interactionStimulus.categoryFlow.status==='passed'){
      const back=page.locator('#intent-search-results .intent-results-back:visible');
      if(await back.count()!==1){
        interactionStimulus.categoryFlow.status='failed';
        interactionStimulus.categoryFlow.reason='The shared results view did not expose exactly one Back control after category selection.';
      }else{
        try{
          await back.first().click({timeout:5000});
          interactionStimulus.attempted.push('return to Browse Collections');
        }catch(error){
          interactionStimulus.categoryFlow.status='inconclusive';
          interactionStimulus.categoryFlow.reason='The Back control could not be activated by the browser test: '+cleanError(error?.message||error);
        }
        if(interactionStimulus.categoryFlow.status==='passed'){
          const restored=await page.waitForFunction(()=>{
            const nav=document.querySelector('.sidebar-categories');
            const buttons=[...(nav?.querySelectorAll('.sidebar-category-button[data-collection-category]')||[])];
            const selected=buttons.filter(item=>item.getAttribute('aria-pressed')==='true');
            const results=document.querySelector('#intent-search-results');
            return Boolean(nav&&nav.getClientRects().length&&results?.hidden&&selected.length===0);
          },null,{timeout:5000}).then(()=>true).catch(()=>false);
          interactionStimulus.categoryFlow.backRestored=restored;
          if(!restored){
            interactionStimulus.categoryFlow.status='failed';
            interactionStimulus.categoryFlow.reason='The Back action did not restore the Browse Collections state and clear the active category.';
          }
        }
      }
    }
    if(interactionStimulus.categoryFlow.status==='inconclusive'){
      interactionStimulus.coverageGaps.push({area:'homepage-discovery',severity:'coverage-gap',detail:interactionStimulus.categoryFlow.reason});
    }
  }

  const searchControl = page.locator(
    '#intent-app-search:visible, #sidebar-search:visible, #catalogue-search:visible, input[type="search"]:visible, input[aria-label*="search" i]:visible'
  ).first();
  interactionStimulus.searchControlFound = await searchControl.count() > 0;
  if(!interactionStimulus.searchControlFound){
    interactionStimulus.searchFlow.status='inconclusive';
    interactionStimulus.searchFlow.reason='No visible discovery search input was available for an interaction probe.';
    interactionStimulus.coverageGaps.push({area:'homepage-search',severity:'coverage-gap',detail:interactionStimulus.searchFlow.reason});
  }else{
    try{
      await searchControl.fill('music',{timeout:5000});
      interactionStimulus.attempted.push('filter discovery using a real search input');
      const searched=await page.waitForFunction(()=>{
        const input=document.querySelector('#intent-app-search, #sidebar-search, #catalogue-search');
        const results=document.querySelector('#intent-search-results');
        const grid=results?.querySelector('.intent-results-grid');
        return Boolean(input&&input.value.toLowerCase()==='music'&&results&&!results.hidden&&grid&&grid.children.length>0);
      },null,{timeout:5000}).then(()=>true).catch(()=>false);
      interactionStimulus.searchFlow.resultCount=await page.locator('#intent-search-results .intent-search-card').count().catch(()=>0);
      if(!searched){
        interactionStimulus.searchFlow.status='failed';
        interactionStimulus.searchFlow.reason='The search input accepted a query, but the shared results surface did not update.';
      }else{
        await searchControl.fill('',{timeout:5000});
        interactionStimulus.attempted.push('clear discovery search');
        const cleared=await page.waitForFunction(()=>{
          const input=document.querySelector('#intent-app-search, #sidebar-search, #catalogue-search');
          const results=document.querySelector('#intent-search-results');
          const nav=document.querySelector('.sidebar-categories');
          return Boolean(input&&input.value===''&&results?.hidden&&nav&&nav.getClientRects().length);
        },null,{timeout:5000}).then(()=>true).catch(()=>false);
        interactionStimulus.searchFlow.cleared=cleared;
        interactionStimulus.searchFlow.status=cleared?'passed':'failed';
        if(!cleared)interactionStimulus.searchFlow.reason='Clearing the search did not restore the collection list.';
      }
    }catch(error){
      interactionStimulus.searchFlow.status='inconclusive';
      interactionStimulus.searchFlow.reason='The browser test could not complete the search interaction: '+cleanError(error?.message||error);
      interactionStimulus.coverageGaps.push({area:'homepage-search',severity:'coverage-gap',detail:interactionStimulus.searchFlow.reason});
    }
  }
  interactionStimulus.urlAfter = page.url();
  await page.waitForTimeout(320);
  interactionStimulus.timing = await page.evaluate(() => {
    const observed = window.__CURIOID_PRODUCTION_PERF__?.events || [];
    const entries = observed.filter(entry => Number(entry.interactionId) > 0 && Number.isFinite(entry.duration));
    const durations = entries.map(entry => entry.duration).sort((a,b) => a-b);
    const interactionIds = [...new Set(entries.map(entry => entry.interactionId))];
    return {
      eventEntries: entries.length,
      interactions: interactionIds.length,
      eventP75Ms: durations.length ? Math.round(durations[Math.min(durations.length - 1, Math.ceil(durations.length * .75) - 1)]) : null,
      measurement: 'PerformanceObserver Event Timing from deliberate browser interactions; not field INP',
    };
  });
  lastInteractionStimulusEvidence = interactionStimulus;
  await page.locator('#homepage-settings > summary').click({ timeout: 15000 });
  const modeToggle = page.locator('#homepage-settings-mode-toggle');
  if (await modeToggle.getAttribute('aria-checked') !== 'true') {
    await modeToggle.click({ timeout: 15000 });
  }
  await page.waitForFunction(() =>
    document.querySelector('#homepage-settings-mode-toggle')?.getAttribute('aria-checked') === 'true' &&
    document.querySelector('#open-site-control')?.hidden === false, null, { timeout: 10000 });

  // Loading is triggered by the actual Control Panel button interaction. Do not
  // wait for its lazy module before clicking: that reverses the production UX.
  const panelResponsePromise = page.waitForResponse(response => {
    try {
      const url = new URL(response.url());
      return url.origin === targetBaseUrl.origin && url.pathname.endsWith('/site-control-panel.js');
    } catch { return false; }
  }, { timeout: 20000 }).then(async response => {
    const bytes = await response.body().catch(() => Buffer.alloc(0));
    const headers = response.headers();
    const script = await page.locator('script[data-curioid-panel-module]').first().evaluate(node => ({
      src: node.src, integrity: node.integrity, ready: node.dataset.curioidPanelReady === 'true',
    })).catch(() => null);
    return {
      url: response.url(),
      status: response.status(),
      contentType: headers['content-type'] || '',
      bytes: bytes.length,
      computedSri: 'sha384-' + createHash('sha384').update(bytes).digest('base64'),
      script,
    };
  }).catch(error => ({ error: cleanError(error.message || error) }));

  await page.locator('#open-site-control').click({ timeout: 15000 });
  await page.waitForFunction(() => {
    const script = document.querySelector('script[data-curioid-panel-module]');
    const error = document.querySelector('[data-control-panel-load-error]');
    return script?.dataset.curioidPanelReady === 'true' || Boolean(error);
  }, null, { timeout: 30000 });

  const panelLoadEvidence = await panelResponsePromise;
  const panelModuleState = await page.evaluate(() => {
    const metadata = document.querySelector('script[data-curioid-panel-bootstrap]');
    const script = document.querySelector('script[data-curioid-panel-module]');
    const notice = document.querySelector('[data-control-panel-load-error]');
    return {
      metadataSource: metadata?.getAttribute('src') || null,
      declaredSri: metadata?.dataset.panelSri || null,
      moduleSource: script?.src || null,
      moduleIntegrity: script?.integrity || null,
      moduleReady: script?.dataset.curioidPanelReady === 'true',
      loadError: notice?.textContent || null,
      expertMode: document.querySelector('#homepage-settings-mode-toggle')?.getAttribute('aria-checked') || null,
      buttonVisible: document.querySelector('#open-site-control')?.hidden === false,
    };
  });
  if (!panelModuleState.moduleReady) {
    throw new Error('Site Control Panel lazy module failed its click-triggered load: ' +
      JSON.stringify({state:panelModuleState,response:panelLoadEvidence}));
  }
  const dialog = page.locator('#siteControlCenter[open]');
  await dialog.waitFor({ state: 'visible', timeout: 10000 }).catch(async error => {
    const state = await page.evaluate(() => ({
      dialogExists: Boolean(document.querySelector('#siteControlCenter')),
      dialogOpen: Boolean(document.querySelector('#siteControlCenter')?.open),
      buttonError: document.querySelector('[data-control-panel-load-error]')?.textContent || null,
    }));
    throw new Error('Site Control Panel module loaded, but the dialog did not open: ' +
      JSON.stringify({state,response:panelLoadEvidence,cause:cleanError(error.message || error)}));
  });
  await dialog.locator('[data-control-jump="site-control-diagnostics"]').click({ timeout: 15000 });
  const runButton = dialog.locator('[data-health-run]');
  await runButton.waitFor({ state: 'visible', timeout: 10000 });
  const healthResponsePromise = page.waitForResponse(result =>
    new URL(result.url()).pathname.endsWith('/runtime/diagnostics/health-check.js'),
  { timeout: 30000 }).catch(() => null);
  await runButton.click({ timeout: 15000 });
  const healthResponse = await healthResponsePromise;
  await page.waitForFunction(() => {
    const report = window.__CURIOID_HEALTH_V2_LAST_REPORT;
    const state = document.querySelector('[data-health-state]')?.textContent || '';
    const button = document.querySelector('[data-health-run]');
    return Boolean(report) && Boolean(button) && !button.disabled && !/RUNNING|LOADING|SCANNING/i.test(state);
  }, null, { timeout: 180000 });
  const health = await page.evaluate(() => {
    const report = window.__CURIOID_HEALTH_V2_LAST_REPORT || {};
    const checks = report.checks || [];
    return {
      state: document.querySelector('[data-health-state]')?.textContent || '',
      summary: report.summary || null,
      checks,
      warnings: checks.filter(item => !item.ok && item.warning),
      failures: checks.filter(item => !item.ok && !item.warning),
      performanceEvidence: checks.filter(item =>
        /Current-session paint and interaction signals|Resource transfer and duplicate-load budget|Image decode and layout stability|Long animation frame|Performance/i.test(item.label || ''),
      ),
      routeSummary: window.__CURIOID_HEALTH_V2_ROUTE_SUMMARY || null,
      browserCapabilities: report.browserCapabilities || [],
      timestamp: new Date().toISOString(),
      reportVisible: Boolean(document.querySelector('[data-health-download]') && !document.querySelector('[data-health-download]').hidden),
    };
  });
  health.interactionStimulus = interactionStimulus;
  health.interactionCoverage = {
    exercisedControls: interactionStimulus.attempted,
    eventEntries: interactionStimulus.timing?.eventEntries || 0,
    interactions: interactionStimulus.timing?.interactions || 0,
    eventP75Ms: interactionStimulus.timing?.eventP75Ms ?? null,
    enoughSamplesForP75: (interactionStimulus.timing?.interactions || 0) >= 5,
  };
  health.iframeInventory = await page.locator('iframe').evaluateAll(frames => frames.map((frame,index) => {
    const rect = frame.getBoundingClientRect();
    const raw = frame.getAttribute('src') || (frame.hasAttribute('srcdoc') ? 'srcdoc' : 'about:blank');
    let source = raw, sourceOrigin = null, sameOrigin = null, cloudflareOwned = false;
    try {
      const parsed = new URL(raw === 'srcdoc' ? location.href : raw, location.href);
      source = parsed.protocol === 'data:' ? 'data:[omitted]' : parsed.origin + parsed.pathname;
      sourceOrigin = parsed.origin;
      sameOrigin = parsed.origin === location.origin;
      cloudflareOwned = parsed.hostname === 'cloudflare.com' ||
        parsed.hostname.endsWith('.cloudflare.com') || parsed.pathname.startsWith('/cdn-cgi/');
    } catch {}
    const parent = frame.parentElement;
    const style = getComputedStyle(frame);
    return {
      index:index+1,
      id:frame.id || null,
      name:frame.name || null,
      title:frame.title || null,
      source,
      sourceOrigin,
      sameOrigin,
      cloudflareOwned,
      srcdoc:frame.hasAttribute('srcdoc'),
      sandboxPresent:frame.hasAttribute('sandbox'),
      sandboxTokens:frame.hasAttribute('sandbox') ? [...frame.sandbox] : null,
      visible:rect.width>2 && rect.height>2 && style.display!=='none' &&
        style.visibility!=='hidden' && Number(style.opacity||1)>.01,
      width:Math.round(rect.width),
      height:Math.round(rect.height),
      loading:frame.loading || null,
      referrerPolicy:frame.referrerPolicy || null,
      parentTag:parent?.tagName?.toLowerCase() || null,
      parentId:parent?.id || null,
      parentClass:String(parent?.className || '').slice(0,160) || null,
      outerHTML:frame.outerHTML.slice(0,900),
      creatorTrace:window.__CURIOID_IFRAME_CREATOR_TRACE__?.get(frame) || null,
    };
  }));
  health.moduleHttpStatus = healthResponse?.status() ?? null;
  health.browserOrigin = targetBaseUrl.origin;
  health.usedExactReleaseMirror = targetBaseUrl.origin !== baseUrl.origin;
  health.securityPolicyViolations = await collectSecurityPolicyViolations(page, 'health-check', 'health-check');
  await context.close();
  return health;
}

let report;
let wireCompression = null;
try {
  const performanceRoutes = [
    { route: '/', viewport: { width: 1365, height: 900 }, label: 'homepage-desktop' },
    { route: '/', viewport: { width: 390, height: 844 }, label: 'homepage-mobile' },
    { route: '/workbench/', viewport: { width: 1365, height: 900 }, label: 'workbench-desktop' },
    { route: '/apps/doors98/', viewport: { width: 1365, height: 900 }, label: 'doors98-desktop' },
    { route: '/apps/stillwater/', viewport: { width: 1365, height: 900 }, label: 'stillwater-desktop' },
  ];
  for (const item of performanceRoutes) {
    if (productionHttpRateLimit) {
      throw new Error('Production audit stopped after HTTP 429; no remaining route probes were sent. ' +
        JSON.stringify(productionHttpRateLimit));
    }
    await measureRoute(item.route, item.viewport, item.label);
  }
  // The Cloudflare Pages hostname root is the canonical production origin.
  // Its release marker and immutable policy must be checked on this exact host.
  const pagesOrigin = baseUrl;
  const securityHeaderProbes = await Promise.all([
    probeResponseHeaders('Primary Pages root, Range GET', baseUrl.href, true),
    probeResponseHeaders('Primary Pages root, ordinary GET', baseUrl.href, false),
    probeResponseHeaders('Primary Pages edge-health endpoint', new URL('.well-known/curioid-edge-health', baseUrl).href, false),
    ...(release.record?.deploymentUrl
      ? [probeResponseHeaders('Recorded Pages deployment alias (informational)', release.record.deploymentUrl, true)]
      : []),
  ]);
  const edgePolicy = await fetchEdgePolicy(new URL('edge-security-policy.json', baseUrl));
  const primaryPolicyFingerprint = release.record.edgePolicyFingerprint || null;
  const primaryPolicyUrl = primaryPolicyFingerprint
    ? new URL(
        'edge-security-policy-' + release.record.commit + '-' + primaryPolicyFingerprint + '.json',
        baseUrl,
      )
    : null;
  const immutableEdgePolicy = primaryPolicyUrl
    ? await fetchEdgePolicy(primaryPolicyUrl)
    : { status: null, ok: false, error: 'The live release marker has no immutable edge-policy fingerprint.' };
  const edgeHealthProbe = securityHeaderProbes.find(item => item.label === 'Primary Pages edge-health endpoint');
  let edgePolicyHealth;
  try {
    const healthResponse = curlGetText(new URL('.well-known/curioid-edge-health', baseUrl).href, {
      accept: 'application/json',
      maxBytes: 20000,
    });
    const healthBody = JSON.parse(healthResponse.body);
    edgePolicyHealth = {
      status: healthResponse.status,
      ok: healthResponse.status === 200 &&
        healthBody?.ok === true &&
        healthBody?.revision === release.record.commit?.toLowerCase() &&
        healthBody?.fingerprint === primaryPolicyFingerprint?.toLowerCase() &&
        edgeHealthProbe?.edge?.['x-curioid-edge-policy'] === 'v1' &&
        edgeHealthProbe?.edge?.['x-curioid-edge-policy-revision'] === release.record.commit?.toLowerCase() &&
        edgeHealthProbe?.edge?.['x-curioid-edge-policy-fingerprint'] === primaryPolicyFingerprint?.toLowerCase(),
      revision: healthBody?.revision || null,
      fingerprint: healthBody?.fingerprint || null,
      ruleCount: Number(healthBody?.rules) || 0,
      workerFailure: edgeHealthProbe?.edge?.['x-curioid-edge-failure'] || null,
      error: typeof healthBody?.code === 'string' ? healthBody.code : null,
    };
  } catch (error) {
    edgePolicyHealth = {
      status: edgeHealthProbe?.status ?? null,
      ok: false,
      revision: null,
      fingerprint: null,
      ruleCount: 0,
      workerFailure: edgeHealthProbe?.edge?.['x-curioid-edge-failure'] || null,
      error: cleanError(error.message || error),
    };
  }
  const primaryEdgePolicy = immutableEdgePolicy;
  const primaryDomainProbe = securityHeaderProbes.find(item => item.label === 'Primary Pages root, Range GET');
  const immutablePrimaryFingerprint = primaryEdgePolicy.policy?.fingerprint || null;
  const actualEdgeFingerprint = primaryDomainProbe?.edge?.['x-curioid-edge-policy-fingerprint'] || null;
  const edgePolicyAlignment = {
    expectedRevision: release.record.commit,
    expectedFingerprint: primaryPolicyFingerprint,
    primaryPolicyUrl: primaryPolicyUrl?.href || null,
    primaryPolicyStatus: primaryEdgePolicy.status,
    immutablePrimaryFingerprint,
    actualRevision: primaryDomainProbe?.edge?.['x-curioid-edge-policy-revision'] || null,
    actualFingerprint: actualEdgeFingerprint,
    actualPolicyVersion: primaryDomainProbe?.edge?.['x-curioid-edge-policy'] || null,
    ok: Boolean(
      primaryEdgePolicy.ok &&
      primaryEdgePolicy.policy?.version === 1 &&
      immutablePrimaryFingerprint &&
      immutablePrimaryFingerprint === primaryPolicyFingerprint &&
      primaryDomainProbe?.edge?.['x-curioid-edge-policy'] === 'v1' &&
      primaryPolicyFingerprint &&
      primaryDomainProbe.edge['x-curioid-edge-policy-revision'] === release.record.commit &&
      actualEdgeFingerprint === primaryPolicyFingerprint &&
      edgePolicyHealth.ok,
    ),
  };
  latestEdgePolicyAlignment = edgePolicyAlignment;

  // The Pages root is the only production target. A failed navigation or
  // missing release evidence fails this audit; no second hostname can mask it.
  const health = await runHealthCheck();
  wireCompression = await probeTextAssetCompression();
  report = {
    generatedAt: new Date().toISOString(),
    startedAt,
    baseUrl: baseUrl.href,
    expectedCommit: expectedCommit || null,
    release: release.record,
    releaseWait: { attempts: release.attempts, milliseconds: release.waitMs },
    browser: { name: 'Chromium', version: browser.version() },
    sampleCount: samples.length,
    samples,
    securityHeaderProbes,
    edgePolicy,
    immutableEdgePolicy,
    primaryEdgePolicy,
    edgePolicyAlignment,
    edgePolicyHealth,
    health,
    interactionStimulus: lastInteractionStimulusEvidence,
    wireCompression,
    stillwaterCsp: {
      expectedHashes: stillwaterStyleHashes,
      auditCount: stillwaterCspAudits.length,
      passed: stillwaterCspAudits.length >= 1 && stillwaterCspAudits.every(item => item.ok),
      audits: stillwaterCspAudits,
    },
    diagnostics,
  };
} catch (error) {
  report = {
    generatedAt: new Date().toISOString(),
    startedAt,
    baseUrl: baseUrl.href,
    expectedCommit: expectedCommit || null,
    release: release.record,
    releaseWait: { attempts: release.attempts, milliseconds: release.waitMs },
    samples,
    edgePolicyAlignment: latestEdgePolicyAlignment,
    wireCompression,
    stillwaterCsp: {
      expectedHashes: stillwaterStyleHashes,
      auditCount: stillwaterCspAudits.length,
      passed: false,
      audits: stillwaterCspAudits,
    },
    diagnostics,
    interactionStimulus: lastInteractionStimulusEvidence,
    fatalError: cleanError(error.stack || error.message || error),
  };
} finally {
  await browser.close().catch(() => {});
}

const jsonPath = path.join(reportDir, 'production-session-report.json');
const markdownPath = path.join(reportDir, 'production-session-summary.md');
await writeFile(jsonPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

const metricRows = report.samples.map(sample => {
  const m = sample.metrics || {};
  return '| ' + sample.label + ' | ' + sample.loadType + ' | ' +
    (m.navigation?.ttfbMs ?? 'n/a') + ' | ' + (m.paint?.['first-contentful-paint'] ?? 'n/a') + ' | ' +
    (m.lcp?.ms ?? 'n/a') + ' | ' + (m.cls ?? 'n/a') + ' | ' +
    (m.sameOriginTransferBytes ?? 'n/a') + ' | ' + (m.longTaskCount ?? 'n/a') + ' |';
});
const health = report.health;
const reportOnlyCspViolations = diagnostics.cspViolations.filter(item =>
  item.disposition === 'report',
);
const unexpectedCspViolations = diagnostics.cspViolations.filter(item =>
  item.disposition !== 'report',
);
const warningRows = health?.summary
  ? health.warnings.map(item =>
    '- **' + item.label + '**: ' + detailText(item.detail || item.message || 'Warning') + '.'
  )
  : ['- Not evaluated because the Health Check did not complete.'];
const failureRows = health?.summary
  ? health.failures.map(item =>
    '- **' + item.label + '**: ' + detailText(item.detail || item.message || 'Failure') + '.'
  )
  : ['- Not evaluated because the Health Check did not complete.'];
const performanceRows = health?.summary
  ? health.performanceEvidence.map(item =>
    '- **' + item.label + '** (' + (item.ok ? 'pass' : item.warning ? 'warning' : 'issue') + '): ' +
    detailText(item.detail || 'No detail returned') + '.'
  )
  : ['- Not collected because the Health Check did not complete.'];
const routeDelivery = health?.routeSummary || null;
const routeExpected = Math.max(0, Number(routeDelivery?.expected) || 0);
const deliveryGate = {
  ok: Boolean(routeDelivery) && routeExpected > 0 &&
    Number(routeDelivery.routeResponsesOk || 0) === routeExpected &&
    Number(routeDelivery.htmlResponsesOk || 0) === routeExpected &&
    Number(routeDelivery.titlesOk || 0) === routeExpected &&
    Number(routeDelivery.thumbnailResponsesOk || 0) === routeExpected &&
    Number(routeDelivery.routeInconclusive || 0) === 0 &&
    Number(routeDelivery.thumbnailInconclusive || 0) === 0 &&
    Number(routeDelivery.routeFailures || 0) === 0 &&
    Number(routeDelivery.thumbnailFailures || 0) === 0 &&
    Array.isArray(routeDelivery.failures) && routeDelivery.failures.length === 0 &&
    Array.isArray(routeDelivery.inconclusive) && routeDelivery.inconclusive.length === 0,
  expected: routeExpected,
  routes: Number(routeDelivery?.routeResponsesOk || 0),
  html: Number(routeDelivery?.htmlResponsesOk || 0),
  titles: Number(routeDelivery?.titlesOk || 0),
  thumbnails: Number(routeDelivery?.thumbnailResponsesOk || 0),
  routeInconclusive: Number(routeDelivery?.routeInconclusive || 0),
  thumbnailInconclusive: Number(routeDelivery?.thumbnailInconclusive || 0),
  routeFailures: Number(routeDelivery?.routeFailures || 0),
  thumbnailFailures: Number(routeDelivery?.thumbnailFailures || 0),
};
const lines = [
  '# CURIOID production session report',
  '',
  '- Generated: ' + report.generatedAt,
  '- Live origin: ' + baseUrl.origin,
  '- Deployed commit: ' + (report.release?.commit || 'unknown'),
  '- Release version: ' + (report.release?.version || 'unknown'),
  '- Release marker branch: ' + (report.release?.branch || 'unknown'),
  '- Browser: Chromium ' + (report.browser?.version || 'unknown'),
  '- Samples: ' + report.samples.length,
  '',
  'These are synthetic browser sessions against the live production hostname. They are not field-user percentiles or a substitute for aggregated real-user monitoring.',
  '',
  '## Production navigation measurements',
  '',
  '| Route/session | Load | TTFB ms | FCP ms | LCP ms | CLS | Same-origin transfer bytes | Long tasks |',
  '|---|---|---:|---:|---:|---:|---:|---:|',
  ...metricRows,
  '',
  '## Homepage layout verification',
  '',
  ...report.samples.filter(sample => sample.label.startsWith('homepage-')).flatMap(sample => {
    const layout = sample.metrics?.homepageLayout;
    if (!layout) return ['- **' + sample.label + '**: homepage layout evidence unavailable.'];
    return [
      '- **' + sample.label + '**: FEATURED before INTENT=' + (layout.intentAfterFeatured ? 'yes' : 'no') +
        '; intent cards=' + layout.intentCardCount + '/6; horizontal overflow=' + layout.horizontalOverflowPx + 'px; mobile brand visible=' + (layout.mobileBrandVisible ? 'yes' : 'no') + '.',
    ];
  }),
  '',
  '## Homepage discovery interaction coverage',
  '',
  '- Category controls found: ' + (report.interactionStimulus?.categoryButtonsFound ?? 0),
  '- Category flow: ' + (report.interactionStimulus?.categoryFlow?.status || 'not observed') +
    (report.interactionStimulus?.categoryFlow?.reason ? ' (' + report.interactionStimulus.categoryFlow.reason + ')' : ''),
  '- Tested transitions: ' + ((report.interactionStimulus?.categoryFlow?.transitions || []).filter(item=>item.updated).length) + ' passed',
  '- Back restored collection list: ' + (report.interactionStimulus?.categoryFlow?.backRestored === null ? 'not tested' : report.interactionStimulus.categoryFlow.backRestored ? 'yes' : 'no'),
  '- Search flow: ' + (report.interactionStimulus?.searchFlow?.status || 'not observed') +
    (report.interactionStimulus?.searchFlow?.reason ? ' (' + report.interactionStimulus.searchFlow.reason + ')' : ''),
  ...((report.interactionStimulus?.coverageGaps || []).map(item=>'- Coverage gap (not a site failure): ' + item.detail)),
  '',
  '## Stillwater CSP verification',
  '',
  '- Result: ' + (report.stillwaterCsp?.passed ? 'PASS' : 'FAIL'),
  '- Cold/warm route audits: ' + (report.stillwaterCsp?.auditCount ?? 0) + '/2',
  '',
  '## Exact edge policy alignment',
  '',
  '- Result: ' + (report.edgePolicyAlignment?.ok ? 'PASS' : 'FAIL'),
  '- Expected revision: ' + (report.edgePolicyAlignment?.expectedRevision || 'not available'),
  '- Actual revision: ' + (report.edgePolicyAlignment?.actualRevision || 'missing'),
  '- Expected fingerprint: ' + (report.edgePolicyAlignment?.expectedFingerprint || 'not available'),
  '- Immutable primary policy fingerprint: ' + (report.edgePolicyAlignment?.immutablePrimaryFingerprint || 'not verified') +
    ' (HTTP ' + (report.edgePolicyAlignment?.primaryPolicyStatus ?? 'no response') + ')',
  '- Primary policy artifact: ' + (report.edgePolicyAlignment?.primaryPolicyUrl || 'not available'),
  '- Actual fingerprint: ' + (report.edgePolicyAlignment?.actualFingerprint || 'missing'),
  '- Policy version header: ' + (report.edgePolicyAlignment?.actualPolicyVersion || 'missing'),
  '- Speculation-Rules response header: ' + ((report.securityHeaderProbes || []).find(item => item.label === 'Primary Pages root, Range GET')?.edge?.['speculation-rules'] || 'missing'),
  '- Edge failure code: ' + ((report.securityHeaderProbes || []).find(item => item.label === 'Primary Pages root, Range GET')?.edge?.['x-curioid-edge-failure'] || 'none reported'),
  '- Pages edge-worker runtime: ' + (report.edgePolicyHealth?.ok ? 'PASS' : 'FAIL') + '; HTTP ' + (report.edgePolicyHealth?.status ?? 'no response') + '; rules=' + (report.edgePolicyHealth?.ruleCount ?? 0),
  '- Worker-reported release/fingerprint: ' + (report.edgePolicyHealth?.revision || 'missing') + ' / ' + (report.edgePolicyHealth?.fingerprint || 'missing'),
  '- Worker failure code: ' + (report.edgePolicyHealth?.workerFailure || report.edgePolicyHealth?.error || 'none reported'),
  '- Edge policy mode: ' + ((report.securityHeaderProbes || []).find(item => item.label === 'Primary Pages root, Range GET')?.edge?.['x-curioid-edge-policy-mode'] || 'missing'),
  '- CSP nonce mode: ' + ((report.securityHeaderProbes || []).find(item => item.label === 'Primary Pages root, Range GET')?.edge?.['x-curioid-csp-nonce-mode'] || 'missing'),
  '- Exact approved style hashes: ' + stillwaterStyleHashes.length,
  ...((report.stillwaterCsp?.audits || []).flatMap(item => [
    '- **' + item.loadType + '**: ' + (item.ok ? 'pass' : 'fail') +
      '; response hashes present ' + item.responseHashesPresent + '/' + stillwaterStyleHashes.length +
      '; meta policies ' + item.metaPolicyCount,
    ...item.errors.map(error => '  - ' + error),
  ])),
  '',
  '## Cloudflare bot-protection challenges',
  '',
  '- Navigation challenge responses: ' + diagnostics.cloudflareChallenges.length,
  ...diagnostics.cloudflareChallenges.map(item =>
    '- **' + item.page + '** (' + (item.phase || 'navigation') + '): HTTP ' +
    (item.status ?? 'unknown') + '; cf-ray=' + (item.cfRay || item.response?.headers?.['cf-ray'] || 'not returned') +
    '; ' + (item.url || item.response?.url || 'URL unavailable'),
  ),
  '- Challenge responses are classified separately from application HTTP failures. Bot Fight Mode remains enabled.',
  '- Health Check browser origin: ' + (report.health?.browserOrigin || 'not completed') +
    (report.health?.usedExactReleaseMirror ? ' (exact-release Pages mirror; commit and CSP fingerprint matched)' : ''),
  '',
  '## Direct production response-header probe',
  '',
  ...(report.securityHeaderProbes || []).flatMap(item => [
    '- **' + item.label + '**: HTTP ' + (item.status ?? 'no response') +
    '; ' + (item.allPresent ? 'all six required headers present' : 'missing: ' + (item.missing || []).join(', ')) +
    (item.error ? '; ' + item.error : ''),
    ...Object.entries(item.headers || {}).map(([name,value]) => '  - ' + name + ': ' + (value || 'not returned')),
  ]),
  '',
  '## Wire-level text asset compression probe',
  '',
  '- Method: raw HTTPS response-body byte counts, comparing normal browser-style requests and Cache-Control: no-cache requests on the same exact asset URLs. The Node HTTPS client does not automatically decompress the response.',
  '- Samples: ' + (report.wireCompression?.sampleCount ?? 0) +
    '; normal compressed responses: ' + (report.wireCompression?.compressedResponseCount ?? 0) +
    '; normal savings: ' + (report.wireCompression?.overallSavingsPercent ?? 'n/a') + '%' +
    '; cache-bypass compressed responses: ' + (report.wireCompression?.cacheBypassCompressedResponseCount ?? 0) +
    '; cache-bypass savings: ' + (report.wireCompression?.cacheBypassSavingsPercent ?? 'n/a') + '%',
  ...((report.wireCompression?.results || []).map(item =>
    '- **' + item.path + '** (' + item.observedContentType + '): normal compressed response ' +
    (item.compressed.contentEncoding || 'unknown encoding') + ', ' + item.compressed.bytes + ' bytes; identity ' +
    item.identity.bytes + ' bytes; saved ' + (item.savingsPercent ?? 'n/a') + '%; response Cache-Control=' +
    (item.compressed.responseHeaders?.cacheControl || '(none)') + '; Vary=' +
    (item.compressed.responseHeaders?.vary || '(none)') + '; cache-bypass encoding=' +
    (item.cacheBypass.compressed.contentEncoding || 'unknown encoding') + ', saved ' +
    (item.cacheBypass.savingsPercent ?? 'n/a') + '%; cache-bypass Cache-Control=' +
    (item.cacheBypass.compressed.responseHeaders?.cacheControl || '(none)') +
    '; decoded bodies match: ' +
    (item.decodedBodyClassification === 'request-variant-html'
      ? 'request-variant HTML (not treated as a compression defect)'
      : item.decodedBodyClassification === 'immutable-asset-body-mismatch'
        ? 'non-identical immutable asset body (review required)'
        : item.decodedBodyClassification === 'non-identical-response-body'
          ? 'non-identical response body (review evidence)'
          : item.decodedBodyClassification === 'identical' ? 'identical' : 'unverified') +
    (item.compressed.decodeError ? '; compressed decode: ' + item.compressed.decodeError : '') +
    (item.identity.decodeError ? '; identity decode: ' + item.identity.decodeError : '')
  )),
  '',
  '## Wire-level decoded-body equivalence',
  '',
  '- Identical decoded response bodies: ' + (report.wireCompression?.contentEquivalence?.identical ?? 0),
  '- Request-variant HTML bodies (not treated as compression failures): ' + (report.wireCompression?.contentEquivalence?.requestVariantHtml ?? 0),
  '- Non-identical immutable asset bodies requiring review: ' + (report.wireCompression?.contentEquivalence?.immutableAssetMismatches ?? 0),
  '- Other non-identical response bodies requiring review: ' + (report.wireCompression?.contentEquivalence?.otherNonIdenticalResponses ?? 0),
  '- Unverified body comparisons: ' + (report.wireCompression?.contentEquivalence?.unverified ?? 0),
  '',
  '## Production delivery verification gate',
  '',
  '- Result: ' + (deliveryGate.ok ? 'PASS' : 'FAIL - production availability is not fully verified'),
  '- App routes: ' + deliveryGate.routes + '/' + deliveryGate.expected,
  '- HTML shells: ' + deliveryGate.html + '/' + deliveryGate.expected,
  '- Page titles: ' + deliveryGate.titles + '/' + deliveryGate.expected,
  '- Valid thumbnails: ' + deliveryGate.thumbnails + '/' + deliveryGate.expected,
  '- Inconclusive routes/thumbnails: ' + deliveryGate.routeInconclusive + '/' + deliveryGate.thumbnailInconclusive,
  '- Confirmed route/thumbnail failures: ' + deliveryGate.routeFailures + '/' + deliveryGate.thumbnailFailures,
  '',
  '## Health Check result',
  '',
  health?.summary ? (
    '- State: ' + (health.state || 'unknown') +
    '\n- Total checks: ' + health.summary.total +
    '\n- Passed: ' + health.summary.passed +
    '\n- Warnings: ' + health.summary.warnings +
    '\n- Failures: ' + health.summary.failures +
    '\n- Health Check script response: HTTP ' + (health.moduleHttpStatus ?? 'unknown')
  ) : '- The Health Check report was not completed.',
  '',
  '## Performance-related Health Check evidence',
  '',
  ...(performanceRows.length ? performanceRows : ['- No performance evidence returned.']),
  '',
  '## Remaining warnings',
  '',
  ...(warningRows.length ? warningRows : ['- No Health Check warnings were reported.']),
  '',
  '## Confirmed failures',
  '',
  ...(failureRows.length ? failureRows : ['- No Health Check failures were reported.']),
  '',
  '## Browser errors and failed requests',
  '',
  '- Console errors: ' + diagnostics.consoleErrors.length,
  '- Stillwater CSP violation events: ' + diagnostics.cspViolations.filter(item => item.page === 'stillwater-desktop').length,
  '- Enforced CSP violations: ' + unexpectedCspViolations.length,
  '- Report-only CSP events (reported, not enforced): ' + reportOnlyCspViolations.length,
  '- Unexpected enforced CSP violations: ' + unexpectedCspViolations.length,
  '- All CSP events: ' + diagnostics.cspViolations.length,
  ...diagnostics.cspViolations.map(item =>
    '  - ' + item.page + ' (' + item.loadType + '): ' + item.effectiveDirective +
    '; blocked=' + item.blockedURI + (item.sourceFile ? '; source=' + item.sourceFile : ''),
  ),
  '- Page errors: ' + diagnostics.pageErrors.length,
  '- Failed same-origin requests: ' + diagnostics.failedRequests.length,
  '- Same-origin HTTP errors: ' + diagnostics.httpErrors.length,
  '',
  ...(report.fatalError ? ['## Runner error', '', report.fatalError] : []),
  '',
];
await writeFile(markdownPath, lines.join('\n'), 'utf8');
console.log(lines.join('\n'));
const stillwaterCspViolationCount = diagnostics.cspViolations.filter(item => item.page === 'stillwater-desktop' && item.disposition !== 'report').length;
if (report.fatalError || !health?.summary || health.summary.failures > 0 ||
    !deliveryGate.ok || !report.stillwaterCsp?.passed || !report.edgePolicyAlignment?.ok ||
    stillwaterCspViolationCount > 0 || unexpectedCspViolations.length > 0 ||
    diagnostics.pageErrors.length || diagnostics.failedRequests.length || diagnostics.httpErrors.length ||
    report.interactionStimulus?.categoryFlow?.status === 'failed' ||
    report.interactionStimulus?.searchFlow?.status === 'failed') {
  process.exitCode = 1;
}
console.log('Saved production diagnostics to ' + jsonPath + ' and ' + markdownPath + '.');
