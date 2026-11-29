'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');

const read = file => fs.readFileSync(file, 'utf8');
const sha384 = file => 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(file)).digest('base64');

const chat = read('community-chat.js');
const css = read('community-chat.css');
const worker = read('cloudflare/community-chat/src/index.mjs');
const edge = read('cloudflare/edge-headers/src/index.mjs');
const chatConfig = read('cloudflare/community-chat/wrangler.jsonc');
const edgeConfig = read('cloudflare/edge-headers/wrangler.jsonc');
const serviceWorker = read('service-worker-current.js');
const pages = ['index.html','curioids.html','chroma-loom.html','applications-tools-apps.html','music-audio-apps.html'];

assert.match(chat, /wss:\/\/chat\.stelioswinters\.com\/ws/);
assert.match(chat, /window\.top !== window\.self/, 'Chat must not duplicate inside project iframes.');
assert.match(chat, /"browsing"/, 'Visitors must be distinguished from chat participants.');
assert.match(chat, /"chatting"/);
assert.match(chat, /"away"/);
assert.match(chat, /textContent/, 'Guest names and messages must render as text.');
assert.doesNotMatch(chat, /\.innerHTML\s*=|insertAdjacentHTML|document\.write|eval\s*\(/);
assert.match(chat, /maxLength/);
assert.match(chat, /kept for up to 7 days/i, 'Chat retention must be clear before people post.');
assert.match(chat, /async function ensureBackend/, 'The UI must check service readiness before opening a WebSocket.');
assert.match(chat, /No visitor count or messages are being invented/, 'Offline state must not imply fabricated presence.');
assert.match(worker, /Access-Control-Allow-Origin/, 'The health endpoint must allow only the approved website origins.');
assert.match(worker, /Vary": "Origin"/, 'The health endpoint must vary its CORS response by origin.');
assert.match(css, /prefers-reduced-motion/);
assert.match(css, /max-width:520px/);
assert.match(css, /focus-visible/);
assert.match(worker, /new WebSocketPair\(\)/);
assert.match(worker, /acceptWebSocket/);
assert.match(worker, /getWebSockets/);
assert.match(worker, /MAX_CONNECTIONS = 250/);
assert.match(worker, /MAX_MESSAGE_CODEPOINTS = 400/);
assert.match(worker, /HISTORY_LIMIT = 100/);
assert.match(worker, /HISTORY_TTL_MS = 7 \* 24/);
assert.match(worker, /messageCount\s*\|\|\s*0\)\s*>= 8/);
assert.match(worker, /Origin/);
assert.doesNotMatch(worker, /CF-Connecting-IP|X-Forwarded-For|request\.cf\.colo/);
assert.match(worker, /safeSend/);
assert.match(chatConfig, /new_sqlite_classes/);
assert.match(chatConfig, /custom_domain/);
assert.match(edge, /X-Content-Type-Options/);
assert.match(edge, /Referrer-Policy/);
assert.match(edge, /frame-ancestors 'self'/);
assert.match(edge, /Strict-Transport-Security/);
assert.match(edgeConfig, /stelioswinters\.com\/curioid\/\*/);
assert.match(serviceWorker, /community-chat\.js/);
assert.match(serviceWorker, /community-chat\.css/);
assert.match(read('_config.yml'), /cloudflare\//);
for (const page of pages) {
  const html = read(page);
  assert.match(html, /community-chat\.css/, page + ' must load community styles.');
  const scriptTag = html.match(/<script\b[^>]*src="community-chat\.js[^"]*"[^>]*>/i)?.[0] || '';
  assert.ok(scriptTag, page + ' must load the community client.');
  assert.match(scriptTag, /integrity="sha384-[^"]+"/, page + ' community client must use SRI.');
  assert.equal(scriptTag.match(/integrity="([^"]+)"/)?.[1], sha384('community-chat.js'), page + ' community client SRI must match.');
}
const cssLink = read('index.html').match(/<link\b[^>]*href="community-chat\.css[^"]*"[^>]*>/i)?.[0] || '';
assert.match(cssLink, /integrity="sha384-[^"]+"/);
assert.equal(cssLink.match(/integrity="([^"]+)"/)?.[1], sha384('community-chat.css'));

console.log('Community chat and edge-hardening contracts passed.');