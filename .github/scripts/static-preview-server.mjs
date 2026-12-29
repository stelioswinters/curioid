#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'website/v2/dist');
const port = Number(process.argv[3] || 4321);
const requestedBasePath = process.argv[4] || '/curioid';
const rootBase = requestedBasePath === '/' || requestedBasePath === '';
const basePath = rootBase ? '' : (requestedBasePath.endsWith('/') ? requestedBasePath.slice(0, -1) : requestedBasePath);
const contentTypes = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.webmanifest', 'application/manifest+json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
  ['.avif', 'image/avif'],
  ['.ico', 'image/x-icon'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
  ['.wasm', 'application/wasm'],
  ['.xml', 'application/xml; charset=utf-8'],
  ['.txt', 'text/plain; charset=utf-8'],
]);

if (!fs.existsSync(path.join(root, 'index.html'))) {
  throw new Error('Production dist folder has no index.html: ' + root);
}

function parseDeploymentHeaderRules(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const rules = [];
  let active = null;
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    if (!/^\s/.test(rawLine)) {
      active = { pattern: rawLine.trim(), headers: [], removals: [] };
      rules.push(active);
      continue;
    }
    if (!active) continue;
    const line = rawLine.trim();
    if (line.startsWith('!')) { active.removals.push(line.slice(1).trim()); continue; }
    const colon = line.indexOf(':');
    if (colon > 0) active.headers.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
  }
  return rules;
}
function routePatternMatches(pattern, pathname) {
  const parts = pattern.split('*');
  if (parts.length === 1) return pathname === pattern;
  let offset = 0;
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index];
    if (!part) continue;
    const found = pathname.indexOf(part, offset);
    if (found < 0) return false;
    if (index === 0 && !pattern.startsWith('*') && found !== 0) return false;
    offset = found + part.length;
  }
  return pattern.endsWith('*') || offset === pathname.length;
}
const deploymentHeaderRules = parseDeploymentHeaderRules(path.join(root, '_headers'));
const repositoryRoot = path.resolve(root, '../../..');
const appStyleAllowlistPath = path.join(repositoryRoot, '.github/scripts/live-app-style-csp-allowlist.json');
if (!fs.existsSync(appStyleAllowlistPath)) throw new Error('Production app style CSP allowlist is missing: ' + appStyleAllowlistPath);
const appStyleAllowlist = JSON.parse(fs.readFileSync(appStyleAllowlistPath, 'utf8'));
if (appStyleAllowlist.schemaVersion !== 1 || !Array.isArray(appStyleAllowlist.rules) || appStyleAllowlist.rules.length < 25) {
  throw new Error('Production app style CSP allowlist has an unsupported schema or route count.');
}
function extendStyleDirective(policyText, directiveName, hashes, requireUnsafeHashes = false) {
  const directives = policyText.split(';').map(value => value.trim()).filter(Boolean);
  const matches = directives.map((value, index) => ({ value, index }))
    .filter(item => item.value.split(/\s+/, 1)[0].toLowerCase() === directiveName);
  if (matches.length !== 1) throw new Error('Expected exactly one ' + directiveName + ' CSP directive, found ' + matches.length + '.');
  const match = matches[0];
  const sources = match.value.split(/\s+/).slice(1);
  if (sources.includes("'unsafe-inline'")) throw new Error(directiveName + ' already contains unsafe-inline.');
  if (requireUnsafeHashes && !sources.includes("'unsafe-hashes'")) sources.unshift("'unsafe-hashes'");
  for (const hash of hashes || []) {
    if (!/^[A-Za-z0-9+/]{43}=$/.test(hash)) throw new Error('Malformed CSP SHA-256 hash: ' + hash);
    const token = "'sha256-" + hash + "'";
    if (!sources.includes(token)) sources.push(token);
  }
  directives[match.index] = [directiveName, ...sources].join(' ');
  return directives.join('; ');
}
function applyAppStyleCsp(response, pathname) {
  let responseCsp = response.getHeader('Content-Security-Policy');
  if (typeof responseCsp !== 'string' || !responseCsp) return;
  const appStylePathname = pathname === '/curioid'
    ? '/'
    : pathname.startsWith('/curioid/')
      ? pathname.slice('/curioid'.length)
      : pathname;
  for (const appRule of appStyleAllowlist.rules) {
    if (!routePatternMatches(appRule.path, appStylePathname)) continue;
    if (appRule.styleElementHashes?.length) {
      responseCsp = extendStyleDirective(responseCsp, 'style-src-elem', appRule.styleElementHashes, false);
    }
    if (appRule.styleAttributeHashes?.length) {
      responseCsp = extendStyleDirective(responseCsp, 'style-src-attr', appRule.styleAttributeHashes, true);
    }
  }
  if (/style-src(?:-elem|-attr)?[^;]*'unsafe-inline'/i.test(responseCsp)) {
    throw new Error('Preview CSP must not use unsafe-inline for styles on ' + pathname);
  }
  response.setHeader('Content-Security-Policy', responseCsp);
}
function applyDeploymentHeaders(response, pathname) {
  for (const rule of deploymentHeaderRules) {
    if (!routePatternMatches(rule.pattern, pathname)) continue;
    for (const name of rule.removals) response.removeHeader(name);
    for (const [name, rawValue] of rule.headers) {
      // The local preview deliberately runs on HTTP. All other CSP directives
      // remain identical to production, including the restrictive script policy.
      const value = name.toLowerCase() === 'content-security-policy'
        ? rawValue.split(';').filter(directive => directive.trim().toLowerCase() !== 'upgrade-insecure-requests').join(';')
        : rawValue;
      response.setHeader(name, value);
    }
  }
}

const server = http.createServer((request, response) => {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
  response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-CURIOID-Edge-Policy', 'preview');

  if (request.method === 'OPTIONS') {
    response.writeHead(204).end();
    return;
  }
  if (!['GET', 'HEAD'].includes(request.method || '')) {
    response.writeHead(405, { Allow: 'GET, HEAD, OPTIONS' }).end();
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url || '/', 'http://127.0.0.1').pathname);
  } catch {
    response.writeHead(400).end('Bad Request');
    return;
  }
  if (pathname !== basePath && !pathname.startsWith(basePath + '/')) {
    response.writeHead(404).end('Not Found');
    return;
  }
  let relative = pathname.slice(basePath.length).replace(/^\/+/, '');
  if (!relative || pathname.endsWith('/')) relative = path.join(relative, 'index.html');
  const target = path.resolve(root, relative);
  const rel = path.relative(root, target);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    response.writeHead(403).end('Forbidden');
    return;
  }

  fs.stat(target, (statError, stats) => {
    if (statError || !stats.isFile()) {
      response.writeHead(404).end('Not Found');
      return;
    }
    const headers = {
      'Content-Type': contentTypes.get(path.extname(target).toLowerCase()) || 'application/octet-stream',
      'Content-Length': stats.size,
    };
    if (path.basename(target) === 'service-worker-current.js') {
      headers['Service-Worker-Allowed'] = rootBase ? '/' : basePath + '/';
    }
    // Enforce the production _headers policy during local browser acceptance.
    // Drop the mount prefix so /curioid/apps/x/ resolves the /apps/x/* rule.
    const policyPathname = pathname.slice(basePath.length) || '/';
    applyDeploymentHeaders(response, policyPathname);
    applyAppStyleCsp(response, policyPathname);
    response.writeHead(200, headers);
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    const stream = fs.createReadStream(target);
    stream.on('error', () => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
    stream.pipe(response);
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log('Serving ' + root + ' at http://127.0.0.1:' + port + (rootBase ? '/' : basePath + '/') + ' with permissive static CORS for sandbox-origin testing.');
});
