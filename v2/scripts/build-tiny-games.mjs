import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';

const here = dirname(fileURLToPath(import.meta.url));
const v2Root = resolve(here, '..');
const repositoryRoot = resolve(v2Root, '..');
const targetRoot = resolve(v2Root, 'public/games/tiny-games');
const sourceBundle = resolve(repositoryRoot, 'runtime/projects/categories/projects-category-tiny-games.js');
const sourceStyles = resolve(repositoryRoot, 'runtime/projects/projects-styles.css');
const bundle = await readFile(sourceBundle);
const styles = await readFile(sourceStyles, 'utf8');

function assertGitBlob(bytes, expected, label) {
  const actual = createHash('sha1')
    .update(Buffer.from('blob ' + bytes.length + '\0'))
    .update(bytes)
    .digest('hex');
  assert.equal(actual, expected, label + ' no longer matches the protected source.');
}
assertGitBlob(bundle, '901943d8a543277f09b93a8ca5ac561934cf1461', 'Games category bundle');
assertGitBlob(Buffer.from(styles), '49f15c387387512daa8e7a513b9944704a2cd30c', 'Shared project stylesheet');

const helperClasses = [
  'project-tool','tool-intro','tool-eyebrow','tool-status','tool-layout','tool-main',
  'tool-footnote','tool-controls','tool-controls-disclosure','tool-controls-summary','tool-controls-stack',
  'tool-panel','tool-panel-head','tool-panel-body','tool-control','tool-help','tool-button',
  'primary','tool-button-row','tool-small','tool-readout','tool-canvas-wrap','game-wrap',
  'tool-canvas','game-hud','game-start','show','pocket-canvas','data-placeholder',
];
const targetFunctions = [
  ['pocketMarkup','ritualMarkup'],
  ['corridorMarkup','borrowedGravityMarkup'],
  ['unreliableLiftMarkup','mothCensusMarkup'],
];
const selectedClasses = new Set(helperClasses);
for (const [name,nextName] of targetFunctions) {
  const marker = 'function ' + name + '(';
  const start = bundle.toString('utf8').indexOf(marker);
  assert.ok(start >= 0, 'Missing original game template: ' + name);
  const bundleText = bundle.toString('utf8');
  let end = bundleText.indexOf('\\nfunction ' + nextName + '(', start + marker.length);
  if (end < 0) end = bundleText.indexOf('\\nasync function ' + nextName + '(', start + marker.length);
  if (end < 0) end = bundle.length;
  const source = bundleText.slice(start, end);
  for (const match of source.matchAll(/class=["']([^"']+)["']/g)) {
    for (const className of match[1].split(/\s+/)) if (className) selectedClasses.add(className);
  }
  for (const match of source.matchAll(/\.classList\.(?:add|remove|toggle)\(\s*['"]([^'"]+)['"]/g)) {
    for (const className of match[1].split(/\s+/)) if (className) selectedClasses.add(className);
  }
  for (const match of source.matchAll(/\.className\s*=\s*['"]([^'"]+)['"]/g)) {
    for (const className of match[1].split(/\s+/)) if (className) selectedClasses.add(className);
  }
}
const cssRoot = postcss.parse(styles);
function selectorNeeded(selector) {
  const classes = selector.match(/\.([a-zA-Z_][\w-]*)/g) || [];
  if (classes.some(token => selectedClasses.has(token.slice(1)))) return true;
  return /(^|[\s>+~,])(html|body|:root|\*|button|input|select|textarea|label|canvas|summary|details|strong|small|output|b)(?=$|[\s>+~.:#\[])/i.test(selector);
}
function prune(container) {
  for (const node of [...(container.nodes || [])]) {
    if (node.type === 'rule') {
      if (!selectorNeeded(node.selector)) node.remove();
    } else if (node.type === 'atrule') {
      if (['keyframes','-webkit-keyframes','font-face','property'].includes(node.name.toLowerCase())) continue;
      if (node.nodes) {
        prune(node);
        if (!node.nodes.length) node.remove();
      } else {
        node.remove();
      }
    } else if (node.type === 'comment') {
      node.remove();
    }
  }
}
prune(cssRoot);
const outputCss = cssRoot.toString() +
'\n:root{color-scheme:dark}html,body{margin:0;min-height:100%;background:#080b10;color:#e7eff8}#tiny-game-mount{min-width:0;max-width:100%}#tiny-game-error{margin:12px 0;padding:14px;border:1px solid rgba(255,111,133,.4);border-radius:10px;background:#28171e;color:#ffe0e7;font-size:13px}#tiny-game-error[hidden]{display:none}@media(max-width:680px){body{padding:5px}}\n';
assert.ok(outputCss.length > 10000 && outputCss.length < 300000,
  'Filtered Games CSS is unexpectedly large or incomplete: ' + outputCss.length);

const runtime = `(() => {
  'use strict';
  const root = document.getElementById('tiny-game-mount');
  const errorNode = document.getElementById('tiny-game-error');
  const modules = Object.create(null);
  let currentCleanup = null;
  let mountCleanup = [];
  let motionEnabled = (() => {
    try {
      const saved = localStorage.getItem('curioid-motion-enabled');
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch (_) {}
    return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  })();
  const motionListeners = new Set();
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = values => values[Math.floor(Math.random() * values.length)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);

  function notifyMotion() {
    motionListeners.forEach(listener => {
      try { listener(motionEnabled); } catch (error) { console.error('Game motion listener failed:', error); }
    });
  }
  function updateSystemMotion(event) {
    let explicit = false;
    try {
      const stored = localStorage.getItem('curioid-motion-enabled');
      explicit = stored === '1' || stored === '0';
    } catch (_) {}
    if (!explicit) {
      motionEnabled = !event.matches;
      notifyMotion();
    }
  }
  const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  if (motionQuery?.addEventListener) motionQuery.addEventListener('change', updateSystemMotion);
  else motionQuery?.addListener?.(updateSystemMotion);
  window.addEventListener('storage', event => {
    if (event.key !== 'curioid-motion-enabled') return;
    if (event.newValue === '1') motionEnabled = true;
    else if (event.newValue === '0') motionEnabled = false;
    else motionEnabled = !motionQuery?.matches;
    notifyMotion();
  });

  function subscribeMotion(listener) {
    if (typeof listener !== 'function') return () => {};
    motionListeners.add(listener);
    return () => motionListeners.delete(listener);
  }
  function registerMountCleanup(cleanup) {
    if (typeof cleanup === 'function' && mountCleanup) mountCleanup.push(cleanup);
  }
  function observeResize(target, callback) {
    if (!target || typeof callback !== 'function') return () => {};
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => callback());
      observer.observe(target);
      callback();
      return () => observer.disconnect();
    }
    const listener = () => callback();
    window.addEventListener('resize', listener, { passive: true });
    callback();
    return () => window.removeEventListener('resize', listener);
  }
  function watchAnimationActivity(target, callback) {
    let inView = true;
    let lastActive = null;
    let disposed = false;
    const update = () => {
      if (disposed) return;
      const active = Boolean(motionEnabled && !document.hidden && inView);
      if (active === lastActive) return;
      lastActive = active;
      try { callback(active); } catch (error) { console.error('Game activity callback failed:', error); }
    };
    let observer = null;
    if (typeof IntersectionObserver === 'function' && target) {
      observer = new IntersectionObserver(entries => {
        for (const entry of entries) if (entry.target === target) inView = entry.isIntersecting;
        update();
      }, { threshold: 0.01 });
      observer.observe(target);
    }
    const onVisibility = () => update();
    document.addEventListener('visibilitychange', onVisibility);
    const unsubscribe = subscribeMotion(update);
    const cleanup = () => {
      if (disposed) return;
      disposed = true;
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      unsubscribe();
    };
    registerMountCleanup(cleanup);
    update();
    return cleanup;
  }
  function projectFrame(kicker, title, description, stage, controls, foot = '') {
    return '<div class="project-tool" data-project-tool>' +
      '<div class="tool-intro"><div><p class="tool-eyebrow">' + kicker + '</p><h3>' + title + '</h3><p>' + description +
      '</p></div><span class="tool-status">LOCAL / INTERACTIVE</span></div>' +
      '<div class="tool-layout"><section class="tool-main">' + stage +
      (foot ? '<div class="tool-footnote">' + foot + '</div>' : '') +
      '</section><details class="tool-controls tool-controls-disclosure" open><summary class="tool-controls-summary">CONTROLS &amp; OPTIONS</summary><div class="tool-controls-stack">' +
      controls + '</div></details></div></div>';
  }
  function panel(title, body, extra = '') {
    return '<section class="tool-panel"><header class="tool-panel-head"><h4>' + title + '</h4>' + extra +
      '</header><div class="tool-panel-body">' + body + '</div></section>';
  }
  function action(label, name, primary = false) {
    return '<button type="button" class="tool-button' + (primary ? ' primary' : '') +
      '" data-action="' + name + '">' + label + '</button>';
  }
  function select(label, name, options) {
    return '<label class="tool-control"><span>' + label + '</span><select data-select="' + name + '">' +
      options.map(option => '<option value="' + esc(option[0]) + '">' + esc(option[1]) + '</option>').join('') +
      '</select></label>';
  }
  function range(label, name, min, max, value, unit = '') {
    return '<label class="tool-control"><span>' + label + '<output data-out="' + name + '">' + value + unit +
      '</output></span><input type="range" data-range="' + name + '" data-unit="' + esc(unit) + '" min="' +
      min + '" max="' + max + '" value="' + value + '"><small class="tool-help">Adjust the ' +
      label.toLowerCase() + '.</small></label>';
  }

  Object.assign(window, {
    $, $$, clamp, rand, pick, esc, observeResize, watchAnimationActivity,
    subscribeMotion, registerMountCleanup, projectFrame, panel, action, select, range,
  });
  Object.defineProperty(window, 'siteMotionEnabled', { configurable: true, get: () => motionEnabled });
  window.CurioidProjects = {
    registerCategory(category, entries) {
      if (category !== 'tiny-games' || !entries || typeof entries !== 'object') {
        throw new Error('The standalone Games adapter received an unexpected category.');
      }
      const categoryIds = ['borrowed-gravity','curioids','duo','last-corridor','moth-census','one-button-ritual','pocket-universe','room-remembers','spark-palace','unreliable-lift'];
      const expected = ['pocket-universe', 'last-corridor', 'unreliable-lift'];
      const received = Object.keys(entries).sort();
      if (received.length !== categoryIds.length || received.some((id,index) => id !== categoryIds[index])) {
        throw new Error('The protected Games source must register its complete ten-game catalogue.');
      }
      for (const id of categoryIds) {
        const pair = entries[id];
        if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'function' || typeof pair[1] !== 'function') {
          throw new Error('The original Games source is missing ' + id + '.');
        }
        if (expected.includes(id)) modules[id] = pair;
      }
      window.dispatchEvent(new CustomEvent('curioid:tiny-games-ready', { detail: { ids: expected.slice() } }));
      return true;
    },
  };

  function cleanup() {
    if (typeof currentCleanup === 'function') {
      try { currentCleanup(); } catch (error) { console.error('Game cleanup failed:', error); }
    }
    currentCleanup = null;
    for (let index = mountCleanup.length - 1; index >= 0; index -= 1) {
      try { mountCleanup[index](); } catch (error) { console.error('Game resource cleanup failed:', error); }
    }
    mountCleanup = [];
    root?.replaceChildren();
  }
  function mount(id) {
    cleanup();
    const pair = modules[id];
    if (!pair) throw new Error('This standalone game is not registered: ' + id);
    root.innerHTML = pair[0]();
    mountCleanup = [];
    try {
      const dispose = pair[1](root);
      currentCleanup = typeof dispose === 'function' ? dispose : null;
      document.documentElement.dataset.tinyGameReady = id;
      document.documentElement.dataset.tinyGameState = 'ready';
      errorNode.hidden = true;
      return true;
    } catch (error) {
      cleanup();
      document.documentElement.dataset.tinyGameState = 'error';
      errorNode.hidden = false;
      errorNode.textContent = 'This game could not start safely. Reload the page to try again.';
      console.error('Standalone game mount failed:', id, error);
      throw error;
    }
  }
  window.CurioidTinyGames = Object.freeze({ mount, cleanup, ids: Object.freeze(['pocket-universe', 'last-corridor', 'unreliable-lift']) });
  window.addEventListener('pagehide', cleanup, { once: true });
})();
`;
const start = `(() => {
  'use strict';
  const id = new URLSearchParams(location.search).get('game') || '';
  if (!window.CurioidTinyGames?.ids.includes(id)) {
    const error = document.getElementById('tiny-game-error');
    error.hidden = false;
    error.textContent = 'This game route is not recognized.';
    document.documentElement.dataset.tinyGameState = 'error';
    return;
  }
  try {
    window.CurioidTinyGames.mount(id);
  } catch (_) {
    // The runtime has already rendered a safe user-facing failure state.
  }
})();
`;
const shell = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#080b10">
  <meta name="referrer" content="strict-origin">
  <meta name="robots" content="noindex,nofollow">
  <title>CURIOID / Games</title>
  <link rel="stylesheet" href="./tiny-games.css">
  <script defer src="./tiny-games-runtime.js"></script>
  <script defer src="./legacy-category.js"></script>
  <script defer src="./tiny-games-start.js"></script>
  <style>
    html,body{margin:0;min-height:100%;background:#080b10;color:#e7eff8}
    body{padding:10px;box-sizing:border-box;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
    #tiny-game-error{margin:12px 0;padding:14px;border:1px solid rgba(255,111,133,.4);border-radius:10px;background:#28171e;color:#ffe0e7;font-size:13px}
    #tiny-game-error[hidden]{display:none}
    #tiny-game-mount{min-width:0;max-width:100%}
    @media(max-width:680px){body{padding:5px}}
  </style>
</head>
<body>
  <main id="tiny-game-mount" aria-live="off"></main>
  <p id="tiny-game-error" role="alert" hidden></p>
</body>
</html>
`;
await mkdir(targetRoot, { recursive: true });
await copyFile(sourceBundle, resolve(targetRoot, 'legacy-category.js'));
await writeFile(resolve(targetRoot, 'tiny-games.css'), outputCss);
await writeFile(resolve(targetRoot, 'tiny-games-runtime.js'), runtime);
await writeFile(resolve(targetRoot, 'tiny-games-start.js'), start);
await writeFile(resolve(targetRoot, 'index.html'), shell);
const packaged = await readFile(resolve(targetRoot, 'legacy-category.js'));
assert.ok(bundle.equals(packaged), 'The protected Games bundle changed while packaging.');
for (const name of ['tiny-games.css','tiny-games-runtime.js','tiny-games-start.js','index.html']) {
  const stat = await readFile(resolve(targetRoot, name));
  assert.ok(stat.length > 100, 'Generated Games asset is unexpectedly empty: ' + name);
}
console.log('Standalone Games package ready: 3 original games, original ' + bundle.length +
  '-byte game engine, ' + outputCss.length + '-byte selected stylesheet, and no shared studio core.');
