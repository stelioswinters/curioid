#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = file => readFile(file, 'utf8');
const [core, os, styles, duo] = await Promise.all([
  read('projects-core.js'), read('projects-category-operating-systems.js'),
  read('projects-styles.css'), read('duo.html')
]);
assert.ok(core.includes("shellSetStartOpen(false);\n    shellStartButton?.addEventListener('click'"), 'Sandbox OS Start must initialize closed and have a direct click handler.');
assert.ok(core.includes("shellStart.style.setProperty('display',next?'block':'none','important')"), 'Sandbox OS Start display state is not explicit.');
assert.ok(!core.includes("if(button.matches('[data-cos-shell-start]'))"), 'Duplicate delegated Sandbox OS Start toggle remains.');
assert.ok(os.includes("setRetroStartMenuOpen(false);let win="), 'Doors98 Start menu must initialize closed.');
assert.ok(os.includes("};closeRetroOverflow();"), 'Doors98 taskbar popup must initialize closed.');
assert.ok(os.includes("retroOverflowMenu.setAttribute('aria-hidden',String(!retroOverflowOpen))"), 'Doors98 popup ARIA state is not synchronized.');
assert.ok(styles.includes(".retro-desktop .retro-taskbar .retro-tray{\n  position:relative!important;"), 'Doors98 tray layer override missing.');
assert.ok(styles.includes("overflow:visible!important;\n}\n.retro-desktop .retro-taskbar .retro-tray .retro-tray-overflow"), 'Doors98 popup clipping override missing.');
assert.ok(styles.includes("min-width:min-content!important;"), 'Readable text minimum width guard missing.');
assert.ok(duo.includes("let activeCat='all';"), 'DUO must open on All games.');
assert.ok(duo.includes("mount.classList.add('duo-icon-library')"), 'DUO icon library class missing.');
assert.ok(duo.includes("const gameSymbol=el('button','game-icon game-symbol'"), 'DUO game icons must be buttons.');
assert.ok(duo.includes("gameSymbol.addEventListener('click',()=>openGame(g.id,true,null,false,false,modeSelect?.value||g.mode))"), 'DUO game icon launch handler missing.');
assert.ok(duo.includes("#catalog.duo-icon-library .game-grid{grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:9px}"), 'DUO compact icon-grid styles missing.');
console.log('CURIOID v0.1.593 UI repair contracts: PASS');
