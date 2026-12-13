import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const root = resolve(process.cwd(), '..');
const sourcePath = resolve(root, 'apps/audio/dark-looper-app.js');
const publicPath = resolve(process.cwd(), 'public/dark-looper-app.js');
let source = (await readFile(sourcePath, 'utf8')).replaceAll(String.fromCodePoint(0x2014), '-');
const singleElementQuery = "$('.sound-item-row', soundListContainer).forEach";
if (!source.includes(singleElementQuery)) throw new Error('D4RK L00P3R sound-list selection contract changed.');
source = source.replace(singleElementQuery, () => "$$('.sound-item-row', soundListContainer).forEach");
const brokenSingleElementQuery = /(^|[^$])\$\('\.sound-item-row',\s*soundListContainer\)\.forEach/;
if (brokenSingleElementQuery.test(source)) throw new Error('D4RK L00P3R sound list still uses a single-element query as an array.');

const listenerPattern = /([A-Za-z_$][\w$]*)(\?)?\.addEventListener\(/g;
let lifecycleBoundListenerCount = 0;
source = source.replace(listenerPattern, (_match, target) => {
  lifecycleBoundListenerCount++;
  return `listen(${target}, `;
});
if (lifecycleBoundListenerCount < 18 || lifecycleBoundListenerCount > 21) {
  throw new Error('D4RK L00P3R listener inventory changed unexpectedly: ' + lifecycleBoundListenerCount);
}

const appDisposedAnchor = '  let appDisposed = false;';
if (!source.includes(appDisposedAnchor)) throw new Error('D4RK L00P3R disposal contract changed.');
source = source.replace(appDisposedAnchor, `  let appDisposed = false;
  const appListenerController = new AbortController();
  const listen = (target, type, listener, options) => {
    if (!target) return;
    const normalized = typeof options === 'boolean' ? { capture: options } : { ...(options || {}) };
    normalized.signal = appListenerController.signal;
    target.addEventListener(type, listener, normalized);
  };`);

const audioContextAnchor = '      audioContext = new AudioContextClass();';
if (!source.includes(audioContextAnchor)) throw new Error('D4RK L00P3R audio engine initialization contract changed.');
source = source.replace(audioContextAnchor, `      audioContext = new AudioContextClass();
      window.__curioidDarkLooperAudio = audioContext;`);
const disposeEnd = '    try { audioContext?.close?.(); } catch (_) {}\n  }, { once: true });';
if (!source.includes(disposeEnd)) throw new Error('D4RK L00P3R audio cleanup contract changed.');
source = source.replace(disposeEnd, `    try { audioContext?.close?.(); } catch (_) {}
    delete window.__curioidDarkLooperAudio;
    appListenerController.abort();
  }, { once: true });`);

source = source.replace('    window.setTimeout(() => {\n      padEl.classList.add(\'hit\');\n      window.setTimeout(() => padEl.classList.remove(\'hit\'), 120);',
`    window.setTimeout(() => {
      if (appDisposed) return;
      padEl.classList.add('hit');
      window.setTimeout(() => { if (!appDisposed) padEl.classList.remove('hit'); }, 120);`);
const remainingSingleElementQuery = /(^|[^$])\$\('\.sound-item-row',\s*soundListContainer\)\.forEach/;
if (source.includes(String.fromCodePoint(0x2014))
    || !source.includes('appListenerController.abort()')
    || !source.includes("$$('.sound-item-row', soundListContainer).forEach")
    || remainingSingleElementQuery.test(source)
    || source.includes('EventTarget.prototype.addEventListener')) {
  throw new Error('D4RK L00P3R standalone engine failed its final source checks.');
}
await mkdir(resolve(process.cwd(), 'public'), { recursive: true });
await writeFile(publicPath, source, 'utf8');
console.log('D4RK L00P3R standalone engine prepared: ' + source.length + ' bytes, SHA-256 ' + createHash('sha256').update(source).digest('hex'));
