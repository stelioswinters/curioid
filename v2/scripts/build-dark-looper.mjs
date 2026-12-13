import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const root = resolve(process.cwd(), '..');
const sourcePath = resolve(root, 'apps/audio/dark-looper-app.js');
const publicPath = resolve(process.cwd(), 'public/dark-looper-app.js');
let source = (await readFile(sourcePath, 'utf8')).replaceAll('—', '-');
const broken = "$('.sound-item-row', soundListContainer).forEach";
if (!source.includes(broken)) throw new Error('D4RK L00P3R sound-list selection contract changed.');
source = source.replace(broken, "$$('.sound-item-row', soundListContainer).forEach");
if (source.includes(broken)) throw new Error('D4RK L00P3R sound list still uses a single-element query as an array.');

const appDisposedAnchor = '  let appDisposed = false;';
if (!source.includes(appDisposedAnchor)) throw new Error('D4RK L00P3R disposal contract changed.');
source = source.replace(appDisposedAnchor, `  let appDisposed = false;
  const appListenerController = new AbortController();
  const nativeAddEventListener = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function(type, listener, options) {
    const normalized = typeof options === 'boolean' ? { capture: options } : { ...(options || {}) };
    normalized.signal = appListenerController.signal;
    return nativeAddEventListener.call(this, type, listener, normalized);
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
  }, { once: true });\n  EventTarget.prototype.addEventListener = nativeAddEventListener;`);

source = source.replace('    window.setTimeout(() => {\n      padEl.classList.add(\'hit\');\n      window.setTimeout(() => padEl.classList.remove(\'hit\'), 120);',
`    window.setTimeout(() => {
      if (appDisposed) return;
      padEl.classList.add('hit');
      window.setTimeout(() => { if (!appDisposed) padEl.classList.remove('hit'); }, 120);`);
if (source.includes('—') || !source.includes('appListenerController.abort()')
    || !source.includes('$$('.sound-item-row', soundListContainer).forEach')) {
  throw new Error('D4RK L00P3R standalone engine failed its final source checks.');
}
await mkdir(resolve(process.cwd(), 'public'), { recursive: true });
await writeFile(publicPath, source, 'utf8');
console.log('D4RK L00P3R standalone engine prepared: ' + source.length + ' bytes, SHA-256 ' + createHash('sha256').update(source).digest('hex'));
