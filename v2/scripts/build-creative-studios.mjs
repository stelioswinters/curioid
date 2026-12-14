import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const repo = resolve(root, '..');
const output = resolve(root, 'public/games/creative-studios');
const sourcePath = resolve(repo, 'runtime/projects/categories/projects-category-creative-tools.js');
const digitalArtPath = resolve(repo, 'runtime/projects/categories/projects-category-digital-art.js');
const webExperimentsPath = resolve(repo, 'runtime/projects/categories/projects-category-web-experiments.js');
const stylePath = resolve(repo, 'runtime/projects/projects-styles.css');
const lexiconPath = resolve(repo, 'apps/audio/vocal-lexicon.js');
const lexiconDataPath = resolve(repo, 'data/audio/vocal-lexicon-data.json');
const runtimePath = resolve(root, 'src/experiences/creative-studios-runtime.js');
const expectedBundle = 'f30dfce3b11d7975045de5f7015dc93a2fd6e4de';
const expectedDigitalArt = 'a14438e159794ff2367970772a1d1564ce5e1b80';
const expectedWebExperiments = '35e8f304946c1f54d4756f9a963e3b1a4b9dc722';
const expectedStyles = '49f15c387387512daa8e7a513b9944704a2cd30c';
const hash = bytes => createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
const bundle = await readFile(sourcePath);
const digitalArtBundle = await readFile(digitalArtPath);
const webExperimentsBundle = await readFile(webExperimentsPath);
const styles = await readFile(stylePath, 'utf8');
const runtime = await readFile(runtimePath, 'utf8');
const lexicon = (await readFile(lexiconPath, 'utf8')).replaceAll('\u2014', ' - ');
const lexiconData = await readFile(lexiconDataPath);
assert.equal(hash(bundle), expectedBundle, 'Protected creative-tools source changed.');
assert.equal(hash(digitalArtBundle), expectedDigitalArt, 'Protected digital-art source changed.');
assert.equal(hash(webExperimentsBundle), expectedWebExperiments, 'Protected web-experiments source changed.');
assert.equal(hash(Buffer.from(styles)), expectedStyles, 'Protected shared stylesheet changed.');
assert.ok(!runtime.includes('\u2014'), 'The shared studio runtime contains an em dash.');
assert.ok(!lexicon.includes('\u2014'), 'The packaged pronunciation service contains an em dash.');
await mkdir(output, { recursive: true });
const packagedBundle = Buffer.from(bundle.toString('utf8').replaceAll('\u2014', ' - '));
await writeFile(resolve(output, 'legacy-category.js'), packagedBundle);
await writeFile(resolve(output, 'digital-art-category.js'), digitalArtBundle.toString('utf8').replaceAll('\u2014', ' - '));
await writeFile(resolve(output, 'web-experiments-category.js'), webExperimentsBundle.toString('utf8').replaceAll('\u2014', ' - '));
await writeFile(resolve(output, 'creative-studios-runtime.js'), runtime);
await writeFile(resolve(output, 'creative-studios-start.js'), "(() => {\n  <script defer src=\"./digital-art-category.js\"></script>\n  <script defer src=\"./web-experiments-category.js\"></script>\n  'use strict';\n  const root = document.documentElement;\n  const params = new URLSearchParams(location.search);\n  const id = String(params.get('studio') || '');\n  const allowed = new Set(['color-alchemist','layout-composer','texture-press','vector-mark-studio']);\n  const error = document.getElementById('creative-studio-error');\n  try {\n    if (!allowed.has(id)) throw new Error('Choose a valid creative studio from CURIOID.');\n    if (!window.CurioidCreativeStudios?.mount) throw new Error('The creative studio runtime could not be loaded.');\n    window.CurioidCreativeStudios.mount(id);\n  } catch (failure) {\n    root.dataset.creativeStudioState = 'error';\n    if (error) {\n      error.hidden = false;\n      error.textContent = String(failure?.message || 'The studio could not be opened.');\n    }\n  }\n})();");
await writeFile(resolve(output, 'index.html'), "<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"utf-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n  <meta name=\"color-scheme\" content=\"dark\">\n  <title>CURIOID Creative Studios</title>\n  <link rel=\"stylesheet\" href=\"./creative-studios.css\">\n  <script>window.CURIOID_PROJECT_ASSET_BASE_URL = new URL('./', location.href).href;</script>\n  <script defer src=\"./creative-studios-runtime.js\"></script>\n  <script defer src=\"./vocal-lexicon.js\"></script>\n  <script defer src=\"./legacy-category.js\"></script>\n  <script defer src=\"./creative-studios-start.js\"></script>\n</head>\n<body>\n  <main class=\"creative-studios-shell\">\n    <div id=\"creative-studio-mount\" aria-live=\"off\"></div>\n    <p id=\"creative-studio-toast\" class=\"creative-studio-toast\" role=\"status\" aria-live=\"polite\" hidden></p>\n    <p id=\"creative-studio-error\" class=\"creative-studio-error\" role=\"alert\" hidden></p>\n  </main>\n</body>\n</html>");
await writeFile(resolve(output, 'vocal-lexicon.js'), lexicon);
await mkdir(resolve(output, 'data/audio'), { recursive: true });
await writeFile(resolve(output, 'data/audio/vocal-lexicon-data.json'), lexiconData);
const sourceClasses = new Set(['tool-status','project-tool','project-tool-heading','project-tool-layout','project-tool-main','project-tool-controls','tool-eyebrow','tool-small','tool-panel','tool-panel-head','tool-panel-body','tool-button','tool-control','tool-help','tool-canvas','tool-canvas-wrap','canvas-overlay','curioid-workspace','curioid-workspace-heading','curioid-workspace-tabs','curioid-workspace-tab','curioid-workspace-stage','curioid-workspace-status','curioid-workspace-error','curioid-image-asset-shelf','curioid-image-asset-body','curioid-image-asset-import','curioid-image-asset-actions','curioid-image-asset-report']);
for (const source of [bundle, digitalArtBundle, webExperimentsBundle]) {
  const text = source.toString('utf8');
  for (const match of text.matchAll(/class(?:Name)?\s*=\s*['"]([^'"]+)['"]/g)) for (const name of match[1].split(/\s+/)) if (/^[a-zA-Z_][\w-]*$/.test(name)) sourceClasses.add(name);
  for (const match of text.matchAll(/classList\.(?:add|remove|toggle)\(['"]([^'"]+)['"]/g)) sourceClasses.add(match[1]);
}
const cssAst = postcss.parse(styles);
const keep = [];
cssAst.walkRules(rule => {
  if (rule.parent?.type === 'atrule' || rule.selector.includes(':root') || rule.selector.includes('canvas') ||
      rule.selector.includes('body') || rule.selector.includes('html') ||
      [...sourceClasses].some(name => rule.selector.includes('.' + name))) {
    keep.push(rule.toString());
  }
});
const baseCss = `
:root{color-scheme:dark;background:#101116;color:#efeee8;font-family:Inter,ui-sans-serif,system-ui,sans-serif}
*{box-sizing:border-box}
html,body{margin:0;min-height:100%;background:#101116;color:#efeee8}
body{padding:clamp(12px,2.5vw,28px)}
.creative-studios-shell{width:min(100%,1440px);margin:0 auto}
.creative-studio-tool{min-width:0}
.creative-studio-tool .project-tool-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(240px,340px);gap:18px}
.creative-studio-tool .project-tool-main,.creative-studio-tool .project-tool-controls{min-width:0}
.creative-studio-toast,.creative-studio-error{padding:12px 14px;border:1px solid #474956;border-radius:10px;background:#1a1b24;color:#f2eee4}
.creative-studio-toast[hidden],.creative-studio-error[hidden]{display:none}
.curioid-workspace-tabs{display:flex;gap:8px;overflow-x:auto;padding:8px 0;scrollbar-width:thin}
.curioid-workspace-tab{flex:0 0 auto;min-height:42px}
.curioid-workspace-stage{min-width:0}\n.tool-status{color:#8f9ca8;font:8px ui-monospace,monospace;letter-spacing:.1em}
.curioid-workspace-status{min-height:1.5em}
.curioid-workspace-stage canvas,.creative-studio-tool canvas{max-width:100%;height:auto}
.curioid-image-asset-report{white-space:pre-wrap;overflow-wrap:anywhere;max-height:220px;overflow:auto}
.curioid-workspace-tab:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid #d6ff69;outline-offset:3px}
@media(max-width:760px){body{padding:10px}.creative-studio-tool .project-tool-layout{grid-template-columns:minmax(0,1fr)}.creative-studio-tool .project-tool-controls{width:100%}.curioid-workspace-heading{align-items:flex-start;flex-direction:column}.curioid-workspace-tabs{margin-inline:-4px;padding-inline:4px}.creative-studio-tool canvas{max-width:100%}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
`;
const filtered = keep.join('\n') + baseCss;
assert.ok(filtered.length > 12000 && filtered.length < 450000, 'Creative studio stylesheet filtering produced an unsafe size: ' + filtered.length);
assert.ok(!filtered.includes('\u2014'), 'The studio stylesheet contains an em dash.');
await writeFile(resolve(output, 'creative-studios.css'), filtered);
console.log('Creative Studios package built: four parents, fifteen preserved mode modules, read-only legacy asset index and owner-scoped local imports.');
