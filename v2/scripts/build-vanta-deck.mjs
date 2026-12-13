import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const root = resolve(process.cwd(), '..');
const sourcePath = resolve(root, 'apps/creative/vanta-deck-app.js');
const publicPath = resolve(process.cwd(), 'public/vanta-deck-app.js');
let source = await readFile(sourcePath, 'utf8');
source = source.replaceAll('—', '-');
const stateAnchor = `        pcScanRunning: false,
        disposed: false`;
if (!source.includes(stateAnchor)) throw new Error('VANTA DECK source state contract changed.');
source = source.replace(stateAnchor, `        pcScanRunning: false,
        disposed: false,
        listenerController: new AbortController()`);
const delegatedListenerEnd = '      });\\n\\n      const onGlobalKeydown';
if (!source.includes(delegatedListenerEnd)) throw new Error('VANTA DECK delegated click listener contract changed.');
source = source.replace(delegatedListenerEnd, '      }, { signal: state.listenerController.signal });\\n\\n      const onGlobalKeydown');
const keyListener = "window.addEventListener('keydown', onGlobalKeydown);";
if (!source.includes(keyListener)) throw new Error('VANTA DECK key listener contract changed.');
source = source.replace(keyListener, "window.addEventListener('keydown', onGlobalKeydown, { signal: state.listenerController.signal });");
const disposeAnchor = `        state.disposed = true,
        window.removeEventListener('keydown', onGlobalKeydown);`;
const actualDisposeAnchor = "        state.disposed = true;\\n        window.removeEventListener('keydown', onGlobalKeydown);";
if (!source.includes(actualDisposeAnchor)) throw new Error('VANTA DECK dispose contract changed.');
source = source.replace(actualDisposeAnchor, "        state.disposed = true;\\n        state.listenerController.abort();\\n        window.removeEventListener('keydown', onGlobalKeydown);");
if (source.includes('—') || !source.includes('state.listenerController.abort()')) {
  throw new Error('Standalone VANTA DECK lifecycle output failed its final source checks.');
}
await mkdir(resolve(process.cwd(), 'public'), { recursive: true });
await writeFile(publicPath, source, 'utf8');
const digest = createHash('sha256').update(source).digest('hex');
console.log('VANTA DECK standalone engine prepared: ' + source.length + ' bytes, SHA-256 ' + digest);
