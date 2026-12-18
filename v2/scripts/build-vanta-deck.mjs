import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const root = resolve(process.cwd(), '..');
const sourcePath = resolve(root, 'apps/creative/vanta-deck-app.js');
const publicPath = resolve(process.cwd(), 'public/vanta-deck-app.js');
let source = (await readFile(sourcePath, 'utf8')).replaceAll('—', '-');
const stateAnchor = `        pcScanRunning: false,
        disposed: false`;
if (!source.includes(stateAnchor)) throw new Error('VANTA DECK source state contract changed.');
source = source.replace(stateAnchor, `        pcScanRunning: false,
        disposed: false,
        listenerController: new AbortController()`);

const clickStart = source.indexOf("app.addEventListener('click'");
const keyboardStart = source.indexOf('      const onGlobalKeydown', clickStart);
const clickEnd = source.lastIndexOf('      });', keyboardStart);
if (clickStart < 0 || keyboardStart < 0 || clickEnd < clickStart) {
  throw new Error('VANTA DECK delegated click listener contract changed.');
}
source = source.slice(0, clickEnd)
  + '      }, { signal: state.listenerController.signal });'
  + source.slice(clickEnd + '      });'.length);

const keyListener = "window.addEventListener('keydown', onGlobalKeydown);";
if (!source.includes(keyListener)) throw new Error('VANTA DECK key listener contract changed.');
source = source.replace(keyListener, "window.addEventListener('keydown', onGlobalKeydown, { signal: state.listenerController.signal });");
const disposeAnchor = '        state.disposed = true;';
const disposeIndex = source.lastIndexOf(disposeAnchor);
if (disposeIndex < 0) throw new Error('VANTA DECK dispose contract changed.');
source = source.slice(0, disposeIndex)
  + disposeAnchor + '\n        state.listenerController.abort();'
  + source.slice(disposeIndex + disposeAnchor.length);

if (source.includes('—') || !source.includes('state.listenerController.abort()')
    || !source.includes('{ signal: state.listenerController.signal }')) {
  throw new Error('Standalone VANTA DECK lifecycle output failed its final source checks.');
}
await mkdir(resolve(process.cwd(), 'public'), { recursive: true });
await writeFile(publicPath, source, 'utf8');
const digest = createHash('sha256').update(source).digest('hex');
console.log('VANTA DECK standalone engine prepared: ' + source.length + ' bytes, SHA-256 ' + digest);
