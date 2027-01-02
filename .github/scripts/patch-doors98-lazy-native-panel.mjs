#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const siteRoot=path.resolve(process.argv[2]||'website/v2');
const runtimePath=path.join(siteRoot,'src','experiences','doors98.ts');
if(!fs.existsSync(runtimePath))throw new Error('Doors98 runtime source is missing: '+runtimePath);
let source=fs.readFileSync(runtimePath,'utf8');
const marker='CURIOID_DOORS98_NATIVE_VIEW_FRAGMENT_V1';

if(source.includes(marker)){
  for(const required of ['const nativeProgramViewsFragment = document.createDocumentFragment();','restoreNativeProgramViews();','parkNativeProgramViews();']){
    if(!source.includes(required))throw new Error('Partial or inconsistent native-view fragment patch: missing '+required);
  }
  console.log('Doors98 native-view fragment patch already applied and verified.');
  process.exit(0);
}

const viewAnchor=`const nativeProgramViews = [...root.querySelectorAll<HTMLElement>('[data-native-program-view]')];`;
if(source.split(viewAnchor).length!==2)throw new Error('Expected exactly one nativeProgramViews cache declaration.');
const fragmentBlock=`${viewAnchor}
      // ${marker}
      // Keep the original program nodes and their event listeners intact, but
      // remove their hidden markup from the initial document tree. Restore the
      // same nodes before the first native program opens; keep them mounted
      // afterwards so saved inputs and module state are never re-created.
      const nativeProgramViewsFragment = document.createDocumentFragment();
      let nativeProgramViewsParked = false;
      const restoreNativeProgramViews = (): void => {
        if (!nativeProgramViewsParked) return;
        nativeProgramPanel.append(nativeProgramViewsFragment);
        nativeProgramViewsParked = false;
        if (nativeProgramViews.some(view => view.parentElement !== nativeProgramPanel)) {
          throw new Error('Doors98 native program views did not restore to their original panel.');
        }
      };
      const parkNativeProgramViews = (): void => {
        if (nativeProgramViewsParked || !nativeProgramPanel.hidden) return;
        if (nativeProgramViews.length < 100 || nativeProgramViews.some(view => view.parentElement !== nativeProgramPanel)) {
          throw new Error('Doors98 native program view inventory is incomplete; refusing to park a partial panel.');
        }
        for (const view of nativeProgramViews) nativeProgramViewsFragment.append(view);
        nativeProgramViewsParked = true;
        if (nativeProgramViews.some(view => view.isConnected)) {
          throw new Error('Doors98 native program fragment still contains connected view nodes after parking.');
        }
      };`;
source=source.replace(viewAnchor,fragmentBlock);

const openAnchor='        nativeProgramPanel.hidden = false;\n';
if(source.split(openAnchor).length!==2)throw new Error('Expected exactly one native panel open point.');
source=source.replace(openAnchor,'        restoreNativeProgramViews();\n'+openAnchor);

const readyAnchor=`      else setStatus('DESKTOP READY / OPEN SANDBOX FROM START OR THE DESKTOP SHORTCUT.');\n\n      return {\n`;
if(source.split(readyAnchor).length!==2)throw new Error('Expected exactly one completed-bootstrap return point.');
source=source.replace(readyAnchor,`      else setStatus('DESKTOP READY / OPEN SANDBOX FROM START OR THE DESKTOP SHORTCUT.');\n\n      parkNativeProgramViews();\n      return {\n`);

if((source.match(new RegExp(marker,'g'))||[]).length!==1)throw new Error('Native-view patch marker count is invalid.');
if((source.match(/restoreNativeProgramViews\(\);/g)||[]).length!==1)throw new Error('Expected one native-view restore call.');
if((source.match(/parkNativeProgramViews\(\);/g)||[]).length!==1)throw new Error('Expected one native-view park call.');
if(!source.includes('nativeProgramViewsFragment.append(view)'))throw new Error('Original view nodes are not moved into the fragment.');
fs.writeFileSync(runtimePath,source,'utf8');
console.log('Doors98 native-view lazy mount applied: '+(source.match(/data-native-program-view/g)||[]).length+' source references retained; original nodes, direct listeners and input state are preserved; fragment parks only after bootstrap and restores before first native launch.');
