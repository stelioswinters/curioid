'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = file => fs.readFileSync(file, 'utf8');

const core = read('projects-core.js');
const runtime = read('site-runtime-current.js');
const appPage = read('applications-tools-apps.html');
const appBootstrap = read('applications-tools-bootstrap.js');
const darkLooper = read('dark-looper-app.js');
const vantaDeck = read('vanta-deck-app.js');

const bindEmbedded = core.match(/function bindEmbeddedApp\([\s\S]*?return cleanup;\}/)?.[0] || '';
assert.ok(bindEmbedded, 'The shared embedded-app lifecycle helper must exist.');
assert.match(bindEmbedded, /let disposed\s*=\s*false/);
assert.match(bindEmbedded, /if\(disposed\|\|event\.source!==frame\.contentWindow\|\|event\.origin!=='null'\|\|event\.data\?\.type!=='CURIOID_APP_HEIGHT'\)return/,
  'Disposed frames, foreign sources and unexpected origins must not resize the embedded room.');
assert.match(bindEmbedded, /disposed=true;window\.removeEventListener\('message',onMessage\)/);
assert.match(bindEmbedded, /postMessage\(\{type:'CURIOID_APP_DISPOSE'\},'\*'\)/,
  'The parent must notify the child before unloading it.');
assert.match(bindEmbedded, /frame\.src='about:blank'/, 'Disposal must sever the child document.');

assert.match(runtime, /if \(disposed \|\| event\.source !== frame\.contentWindow \|\| event\.origin !== "null" \|\| event\.data\?\.type !== "CURIOID_APP_HEIGHT"\) return/);
assert.match(runtime, /if \(disposed \|\| !frame\.isConnected \|\| !room\.classList\.contains\("open"\)\) return/,
  'Late frame loads must not finish a room that has been closed or detached.');
assert.match(runtime, /disposed = true;[\s\S]{0,180}removeEventListener\("message", onFrameMessage\)[\s\S]{0,220}frame\.src = "about:blank"/,
  'The regular project-frame cleanup must disable callbacks and unload the frame.');

assert.match(appPage, /const suspendObservers = \(\) =>/);
assert.match(appPage, /resizeObserver\?\.disconnect\(\)/);
assert.match(appPage, /mutationObserver\?\.disconnect\(\)/);
assert.match(appPage, /window\.__curioidAppDisposed = true/);
assert.match(appPage, /if \(stopped \|\| event\.source !== window\.parent \|\| event\.origin !== parentOrigin \|\| event\.data\?\.type !== 'CURIOID_APP_DISPOSE'\) return/,
  'The child must accept disposal only from its verified parent window and origin.');
assert.match(appPage, /window\.dispatchEvent\(new Event\('curioid-app-dispose'\)\)/);
assert.match(appBootstrap, /if\(window\.__curioidAppDisposed\)return/,
  'A late bootstrap must not revive an application after the host has disposed it.');
assert.match(darkLooper, /window\.addEventListener\('curioid-app-dispose'/);
assert.match(darkLooper, /appDisposed = true/);
assert.match(darkLooper, /mediaStreamDestination\?\.stream\?\.getTracks\?\.\(\)\.forEach/);
assert.match(vantaDeck, /window\.addEventListener\('curioid-app-dispose'/);
assert.match(vantaDeck, /state\.disposed = true/);
assert.match(vantaDeck, /state\.cpuBenchWorker\?\.terminate\(\)/);

console.log('Embedded-app disposal, late-load, origin and timer/worker cleanup contracts passed.');
