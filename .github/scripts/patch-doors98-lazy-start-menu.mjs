#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const siteRoot=path.resolve(process.argv[2]||'website/v2');
const runtimePath=path.join(siteRoot,'src','experiences','doors98.ts');
if(!fs.existsSync(runtimePath))throw new Error('Doors98 runtime source is missing: '+runtimePath);
let source=fs.readFileSync(runtimePath,'utf8');
const marker='CURIOID_DOORS98_START_MENU_FRAGMENT_V1';

if(source.includes(marker)){
  for(const required of [
    'const startMenuContentFragment = document.createDocumentFragment();',
    'restoreStartMenuContent();',
    'parkStartMenuContent();',
    'const showStartMenu = (): void => {'
  ]){
    if(!source.includes(required))throw new Error('Partial or inconsistent Start Menu fragment patch: missing '+required);
  }
  console.log('Doors98 Start Menu fragment patch already applied and verified.');
  process.exit(0);
}

const helperAnchor='      const parkNativeProgramViews = (): void => {';
if(source.split(helperAnchor).length!==2)throw new Error('Expected exactly one native-view park helper insertion point.');
const helpers=[
  '      // '+marker,
  '      // Preserve the original Start Menu nodes, listeners, search/filter state and',
  '      // launch references, but keep the closed catalogue out of the initial DOM.',
  '      // It is restored once, before the menu is revealed or its search field focused.',
  '      const startMenuElement = startMenu;',
  '      const startButtonElement = startButton;',
  "      if (!startMenuElement || !startButtonElement) throw new Error('Doors98 Start Menu controls are missing.');",
  '      const startMenuContentFragment = document.createDocumentFragment();',
  "      const startMenuHeader = [...startMenuElement.children].find(child => child.tagName === 'HEADER') ?? null;",
  "      const startMenuCatalogue = startMenuElement.querySelector<HTMLElement>('.d98-program-catalogue');",
  '      let startMenuContentParked = false;',
  "      startMenuElement.dataset.lazyMount = 'true';",
  '      const restoreStartMenuContent = (): void => {',
  '        if (!startMenuContentParked) return;',
  '        startMenuElement.append(startMenuContentFragment);',
  '        startMenuContentParked = false;',
  '        if (!startMenuCatalogue || !startMenuElement.contains(startMenuCatalogue) ||',
  '            programItems.length !== doors98ProgramsData.programs.length ||',
  '            programItems.some(item => !startMenuElement.contains(item))) {',
  "          throw new Error('Doors98 Start Menu content did not restore its original catalogue nodes.');",
  '        }',
  '      };',
  '      const parkStartMenuContent = (): void => {',
  '        if (startMenuContentParked || !startMenuElement.hidden) return;',
  '        if (!startMenuHeader || startMenuHeader.parentElement !== startMenuElement ||',
  '            !startMenuCatalogue || !startMenuElement.contains(startMenuCatalogue) ||',
  '            programItems.length !== doors98ProgramsData.programs.length ||',
  '            programItems.length !== 186 ||',
  '            programItems.some(item => !startMenuElement.contains(item))) {',
  "          throw new Error('Doors98 Start Menu inventory is incomplete; refusing to park a partial catalogue.');",
  '        }',
  '        for (const child of [...startMenuElement.childNodes]) {',
  '          if (child !== startMenuHeader) startMenuContentFragment.append(child);',
  '        }',
  '        startMenuContentParked = true;',
  '        if (startMenuElement.contains(startMenuCatalogue) || programItems.some(item => item.isConnected)) {',
  "          throw new Error('Doors98 Start Menu fragment still contains connected catalogue nodes after parking.');",
  '        }',
  '      };',
  '      const showStartMenu = (): void => {',
  '        restoreStartMenuContent();',
  '        startMenuElement.hidden = false;',
  "        startButtonElement.setAttribute('aria-expanded', 'true');",
  '      };',
  ''
].join('\n');

source=source.replace(helperAnchor,helpers+helperAnchor);

const browseAnchor=[
  '        startMenu.hidden = false;',
  "        startButton.setAttribute('aria-expanded', 'true');",
  '        programSearch.value = \'\';'
].join('\n');
if(source.split(browseAnchor).length!==2)throw new Error('Expected exactly one Room-to-Start-Menu opening path.');
source=source.replace(browseAnchor,[
  '        showStartMenu();',
  '        programSearch.value = \'\';'
].join('\n'));

const toggleAnchor=[
  "          case 'start':",
  '            startMenu.hidden = !startMenu.hidden;',
  "            startButton.setAttribute('aria-expanded', String(!startMenu.hidden));",
  '            break;'
].join('\n');
if(source.split(toggleAnchor).length!==2)throw new Error('Expected exactly one taskbar Start Menu toggle handler.');
source=source.replace(toggleAnchor,[
  "          case 'start':",
  '            if (startMenu.hidden) showStartMenu();',
  '            else {',
  '              startMenu.hidden = true;',
  "              startButton.setAttribute('aria-expanded', 'false');",
  '            }',
  '            break;'
].join('\n'));

const parkAnchor=[
  '      parkNativeProgramViews();',
  '      return {'
].join('\n');
if(source.split(parkAnchor).length!==2)throw new Error('Expected exactly one final post-bootstrap native-view park call.');
source=source.replace(parkAnchor,[
  '      parkNativeProgramViews();',
  '      parkStartMenuContent();',
  '      return {'
].join('\n'));

for(const [needle,label] of [
  [marker,'unique Start Menu marker'],
  ['const startMenuContentFragment = document.createDocumentFragment();','fragment storage'],
  ['const restoreStartMenuContent = (): void => {','restore helper'],
  ['const parkStartMenuContent = (): void => {','park helper'],
  ['const showStartMenu = (): void => {','shared open helper']
]){
  if(source.split(needle).length!==2)throw new Error('Expected one '+label+'.');
}
if((source.match(/showStartMenu\(\);/g)||[]).length!==2)throw new Error('Both Start Menu open paths must call the shared restore helper.');
if((source.match(/parkStartMenuContent\(\);/g)||[]).length!==1)throw new Error('Expected one post-bootstrap Start Menu park call.');
if(!source.includes('startMenuContentFragment.append(child)'))throw new Error('Original Start Menu child nodes are not parked in the fragment.');
if(!source.includes('programItems.length !== 186'))throw new Error('The original 186-entry directory safety guard is missing.');

fs.writeFileSync(runtimePath,source,'utf8');
console.log('Doors98 Start Menu lazy mount applied: all 186 original program entries and cached controls remain intact; closed menu content is parked after bootstrap and restored before both menu-opening paths.');
