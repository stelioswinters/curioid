#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'website/v2/dist');
const port = Number(process.argv[3] || 4321);
const basePath = '/curioid';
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
function escapeRegExp(value) { return value.replace(/[|\\{}()[\\]^$+?.]/g, '\\const server = http.createServer((request, response) => {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
  response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');'); }
function routePatternMatches(pattern, pathname) {
  const expression = '^' + pattern.split('*').map(escapeRegExp).join('.*') + '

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
    for (const [name, value] of Object.entries(headers)) response.setHeader(name, value);
    if (path.basename(target) === 'service-worker-current.js') response.setHeader('Service-Worker-Allowed', basePath + '/');
    applyDeploymentHeaders(response, pathname);
    response.writeHead(200);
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
  console.log('Serving ' + root + ' at http://127.0.0.1:' + port + basePath + '/ with permissive static CORS for sandbox-origin testing.');
});
;
  return new RegExp(expression).test(pathname);
}
const deploymentHeaderRules = parseDeploymentHeaderRules(path.join(root, '_headers'));
function applyDeploymentHeaders(response, pathname) {
  for (const rule of deploymentHeaderRules) {
    if (!routePatternMatches(rule.pattern, pathname)) continue;
    for (const name of rule.removals) response.removeHeader(name);
    for (const [name, rawValue] of rule.headers) {
      // The local preview deliberately runs on HTTP. All other CSP directives
      // remain identical to production, including the restrictive script policy.
      const value = name.toLowerCase() === 'content-security-policy'
        ? rawValue.replace(/;\\s*upgrade-insecure-requests\\s*;?/i, '')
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
      headers['Service-Worker-Allowed'] = basePath + '/';
    }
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
  console.log('Serving ' + root + ' at http://127.0.0.1:' + port + basePath + '/ with permissive static CORS for sandbox-origin testing.');
});
