'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const read = file => fs.readFileSync(file, 'utf8');
const sri = file => 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(file)).digest('base64');

const app = read('visitor-toolbox.js');
const css = read('visitor-toolbox.css');
const sw = read('service-worker-current.js');
const workflow = read('.github/workflows/browser-quality.yml');
const robots = read('robots.txt');

assert.match(app, /Message desk/);
assert.match(app, /Notepad/);
assert.match(app, /Checklist/);
assert.match(app, /Text lab/);
assert.match(app, /save-text-note/);
assert.match(app, /Text Lab saved to Notepad/);
assert.match(app, /saved on this device/i);
assert.match(app, /SUPPORT_EMAIL = 'info@stelioswinters\.com'/);
assert.ok(app.includes("mailto:' + SUPPORT_EMAIL"));
assert.match(app, /copy-email-draft/);
assert.match(app, /save-email-draft/);
assert.match(app, /load-email-draft/);
assert.match(app, /Previous online tickets/);
assert.match(app, /Replies already saved here remain readable/);
assert.doesNotMatch(app, /fetch\s*\(/, 'The Toolbox must not contact a remote inbox service.');
assert.doesNotMatch(app, /https:\/\/chat\.stelioswinters\.com/);
assert.doesNotMatch(app, /checkService|apiRequest|sendTicket|trackTicket|checkTicket/);
assert.match(app, /recovery code/i, 'Legacy ticket recovery information must remain exportable.');
assert.match(app, /MAX_NOTE_CHARS/);
assert.match(app, /MAX_TASKS/);
assert.match(app, /MAX_BOOKMARKS/);
assert.doesNotMatch(app, /new WebSocket\s*\(|WebSocket\.OPEN|\.innerHTML\s*=|insertAdjacentHTML|document\.write|eval\s*\(/);
assert.match(app, /textContent/);
assert.doesNotMatch(app, /sessionStorage/);
assert.match(css, /prefers-reduced-motion/);
assert.match(css, /max-width:520px/);
assert.match(css, /focus-visible/);
assert.match(app, /CURIOID-TOOLBOX-BACKUP/);
assert.match(app, /schemaVersion: BACKUP_SCHEMA/);
assert.match(app, /MAX_BACKUP_BYTES = 5 \* 1024 \* 1024/);
assert.match(app, /validateToolboxBackup\(payload\)/);
assert.match(app, /persistImportedData\(next\)/);
assert.match(app, /Your previous toolbox data was restored/);
assert.match(app, /A-Za-z0-9_-\]\{40,64\}/);
assert.match(app, /A-Za-z0-9_-\]\{16,120\}/);
assert.match(app, /old ticket recovery codes/);
assert.match(app, /Imports replace the current toolbox data/);
assert.match(app, /clearToolboxData\(\)/);
assert.match(app, /Only HTTP and HTTPS bookmarks can be restored/);
assert.match(app, /localStorage\.removeItem\(key\)/);
assert.match(app, /Export full backup \(\.json\)/);
assert.match(app, /Import backup/);
assert.match(app, /Delete local toolbox data/);
assert.match(app, /curioid\.toolbox\.bookmarks\.v1/);
assert.equal(/cloudflare|INBOX_ADMIN_TOKEN|visitor-inbox-worker/i.test(workflow), false,
  'The standard quality workflow must not depend on optional Cloudflare services.');
assert.match(workflow, /visitor-toolbox-contract\.cjs/);
assert.match(sw, /visitor-toolbox\.js/);
assert.match(sw, /visitor-toolbox\.css/);
assert.equal(/visitor-inbox-admin|chat\.stelioswinters\.com/.test(sw), false);
assert.equal(robots.includes('visitor-inbox-admin'), false);

for (const page of ['index.html','curioids.html','chroma-loom.html','applications-tools-apps.html','music-audio-apps.html']) {
  const html = read(page);
  assert.match(html, /Content-Security-Policy/i, page + ' must retain its document CSP.');
  assert.doesNotMatch(html, /chat\.stelioswinters\.com/i, page + ' must not retain an external inbox origin.');
  if (page === 'index.html') {
    const loader = html.match(/<script\b[^>]*id="curioid-optional-features-loader"[^>]*>([\s\S]*?)<\/script>/i)?.[1] || '';
    assert.ok(loader, 'Homepage optional features must use the delayed loader.');
    const cssSri = loader.match(/stylesheet\.integrity = '(sha384-[^']+)'/)?.[1];
    const jsSri = loader.match(/file: 'visitor-toolbox\.js',[\s\S]{0,260}integrity: '(sha384-[^']+)'/)?.[1];
    assert.equal(cssSri, sri('visitor-toolbox.css'), page + ' toolbox CSS SRI must match.');
    assert.equal(jsSri, sri('visitor-toolbox.js'), page + ' toolbox JS SRI must match.');
  } else {
    const cssTag = html.match(/<link\b[^>]*href="visitor-toolbox\.css[^"]*"[^>]*>/i)?.[0] || '';
    assert.ok(cssTag, page + ' must load toolbox styles.');
    assert.equal(cssTag.match(/integrity="([^"]+)"/)?.[1], sri('visitor-toolbox.css'), page + ' toolbox CSS SRI must match.');
    const script = html.match(/<script\b[^>]*src="visitor-toolbox\.js[^"]*"[^>]*>/i)?.[0] || '';
    assert.ok(script, page + ' must load toolbox script.');
    assert.equal(script.match(/integrity="([^"]+)"/)?.[1], sri('visitor-toolbox.js'), page + ' toolbox JS SRI must match.');
  }
}
console.log('Email-first Message Desk, local Toolbox, legacy ticket preservation and release asset contracts passed.');
