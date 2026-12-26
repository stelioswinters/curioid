import assert from 'node:assert/strict';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const projectRoot = path.resolve(process.argv[2] || 'website/v2');
const indexPath = path.join(projectRoot, 'src/pages/index.astro');
const responsivePath = path.join(projectRoot, 'src/styles/tokens-responsive.css');
const baseStylesPath = path.join(projectRoot, 'src/styles/tokens-base.css');

async function replaceOnce(filePath, before, after, description) {
  const original = await readFile(filePath, 'utf8');
  const count = original.split(before).length - 1;
  assert.equal(count, 1, `${description}: expected exactly one match, found ${count}`);
  await writeFile(filePath, original.replace(before, after), 'utf8');
}

const oldGear = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.25a3.75 3.75 0 1 0 0 7.5 3.75 3.75 0 0 0 0-7.5Z"/><path d="M10.1 2.75h3.8l.48 2.02c.53.18 1.02.46 1.47.8l1.98-.66 1.9 3.3-1.5 1.34c.09.55.09 1.1 0 1.65l1.5 1.34-1.9 3.3-1.98-.66c-.45.34-.94.62-1.47.8l-.48 2.02h-3.8l-.48-2.02a6.1 6.1 0 0 1-1.47-.8l-1.98.66-1.9-3.3 1.5-1.34a5.2 5.2 0 0 1 0-1.65l-1.5-1.34 1.9-3.3 1.98.66c.45-.34.94-.62 1.47-.8Z"/></svg>';
const newGear = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 8.25a3.75 3.75 0 1 0 0 7.5 3.75 3.75 0 0 0 0-7.5Z"/><path d="m9.35 2.9-.48 1.78a7.85 7.85 0 0 0-1.55.9l-1.78-.55-1.8 3.12 1.3 1.33a8.15 8.15 0 0 0 0 1.8l-1.3 1.33 1.8 3.12 1.78-.55c.47.37.99.67 1.55.9l.48 1.78h5.3l.48-1.78c.56-.23 1.08-.53 1.55-.9l1.78.55 1.8-3.12-1.3-1.33a8.15 8.15 0 0 0 0-1.8l1.3-1.33-1.8-3.12-1.78.55a7.85 7.85 0 0 0-1.55-.9l-.48-1.78h-5.3Z"/></svg>';

await replaceOnce(indexPath,
  '<summary class="settings-cog" aria-label="Settings" title="Settings" aria-controls="homepage-settings-panel">\n            ' + oldGear,
  '<summary class="settings-cog" aria-label="Open settings" title="Settings" aria-controls="homepage-settings-panel">\n            ' + newGear,
  'clean settings gear icon');

const copy = [
  ['Choose how much detail you want to see. Your preference is saved on this device.', 'Choose how much detail you see. This setting is saved in this browser.'],
  ['aria-label="Experience level">\n              <span>EXPERIENCE</span>', 'aria-label="Display mode">\n              <span>MODE</span>'],
  ['Limit animated movement across CURIOID.', 'Reduce animation and movement across CURIOID.'],
  ['Reduce strong colour and hover effects.', 'Tone down bright colours and hover effects.'],
  ['Show the quick guide</button>', 'Open the quick guide</button>'],
  ["Your projects are saved in this browser, not in a cloud backup. Use an app's Export or Backup option before clearing site data or moving to another device. Some device-connected files may need reconnecting.", 'Your work is saved in this browser, not in the cloud. Export important projects before clearing site data or moving to another device. Files stored on external devices may need to be reconnected.'],
  ['How to export, back up and move your work', 'Back up or move your work'],
  ['Open Browser Vault 2.1 / Local file library', 'Open Browser Vault / local file library'],
  ['Settings contains the full Expert catalogue.', 'Switch to Expert mode in Settings to browse the full catalogue.'],
  ['Your personal claims and saved items stay in this browser.', 'Your saved notes and items stay in this browser.'],
  ['NO EXPERIENCE NEEDED', 'NO EXPERIENCE REQUIRED'],
];
for (const [before, after] of copy) {
  await replaceOnce(indexPath, before, after, `homepage copy: ${before.slice(0, 52)}`);
}

// Keep app-card descriptions consistent: every sentence ends with punctuation.
const experienceDataDirectory = path.join(projectRoot, 'src/data/experiences');
for (const filename of (await readdir(experienceDataDirectory)).filter((name) => name.endsWith('.json'))) {
  const filePath = path.join(experienceDataDirectory, filename);
  const records = JSON.parse(await readFile(filePath, 'utf8'));
  let changed = false;
  for (const record of records) {
    if (typeof record.description !== 'string') continue;
    const description = record.description.trim();
    if (description && !/[.!?…]$/u.test(description)) {
      record.description = description + '.';
      changed = true;
    }
  }
  if (changed) await writeFile(filePath, JSON.stringify(records, null, 2) + '\\n', 'utf8');
}

const responsive = await readFile(responsivePath, 'utf8');
assert.ok(responsive.includes('  .main-column { margin-left: 0; }'), 'mobile main-column reset must exist before strengthening it');
await writeFile(responsivePath, responsive.replace(
  '  .main-column { margin-left: 0; }',
  '  .main-column { width: 100%; margin-left: 0 !important; margin-inline-start: 0 !important; }',
), 'utf8');

const oldBaseLayout = '.main-column { min-width: 0; margin-left: var(--sidebar-width); }';
const newBaseLayout = '.main-column { min-width: 0; }' + String.fromCharCode(10) + '@media (min-width: 851px) { .main-column { margin-left: var(--sidebar-width); } }';
await replaceOnce(baseStylesPath, oldBaseLayout, newBaseLayout, 'move sidebar offset to desktop-only layout');

const baseStyles = await readFile(baseStylesPath, 'utf8');
const oldIconStyles = '.settings-menu > summary svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.45; stroke-linecap: round; stroke-linejoin: round; transition: transform .2s ease; }';
assert.equal(baseStyles.split(oldIconStyles).length - 1, 1, 'settings icon CSS should have one canonical rule');
const newIconStyles = '.settings-menu > summary svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.65; stroke-linecap: round; stroke-linejoin: round; transition: transform .2s ease; }';
await writeFile(baseStylesPath, baseStyles
  .replace(oldIconStyles, newIconStyles)
  .replace('.settings-menu > summary:hover svg, .settings-menu[open] > summary svg { transform: rotate(22deg); }', '.settings-menu > summary:hover svg, .settings-menu[open] > summary svg { transform: rotate(12deg); }'), 'utf8');

const workbenchPath = path.join(projectRoot, 'src/pages/workbench.astro');
await replaceOnce(workbenchPath,
  "const imageFor = (experience: (typeof workspaceExperiences)[number]) => experience.cardDetails.subgroup === 'Creative Studios' ? '✳' : experience.cardDetails.subgroup === 'Production Workflows' ? '◫' : experience.cardDetails.subgroup === 'Personal Workspaces' ? '⌂' : '⌘';",
  "const thumbnailFor = (experience: (typeof workspaceExperiences)[number]) => base + 'app-thumbnails/' + experience.id + '.webp';",
  'use real app thumbnails in Workbench');

await replaceOnce(workbenchPath,
  '<div class="workbench-app-symbol" aria-hidden="true">{imageFor(experience)}</div>',
  '<div class="workbench-app-preview" aria-hidden="true"><img src={thumbnailFor(experience)} alt="" loading="lazy" decoding="async" width="480" height="270"/></div>',
  'replace Workbench category glyph with app screenshot');

await replaceOnce(workbenchPath,
  '.workbench-app-card{display:grid;grid-template-columns:42px minmax(0,1fr) auto;align-items:start;gap:12px;min-width:0;padding:14px;border:1px solid #30383b;border-radius:10px;background:#141a1d}',
  '.workbench-app-card{display:grid;grid-template-columns:104px minmax(0,1fr) auto;align-items:start;gap:12px;min-width:0;padding:14px;border:1px solid #30383b;border-radius:10px;background:#141a1d}',
  'size Workbench cards for screenshot previews');

await replaceOnce(workbenchPath,
  '.workbench-app-symbol{display:grid;place-items:center;width:42px;height:42px;border:1px solid #48533e;border-radius:9px;background:#1b241c;color:#d8ff64;font-size:21px}',
  '.workbench-app-preview{width:104px;aspect-ratio:16/10;overflow:hidden;border:1px solid #384340;border-radius:8px;background:#0d1212}.workbench-app-preview img{display:block;width:100%;height:100%;object-fit:cover;object-position:top center}',
  'style real Workbench screenshot previews');

await replaceOnce(workbenchPath,
  '.workbench-app-card{grid-template-columns:38px minmax(0,1fr)}.workbench-app-symbol{width:38px;height:38px}.workbench-open{grid-column:2;justify-self:start}',
  '.workbench-app-card{grid-template-columns:88px minmax(0,1fr)}.workbench-app-preview{width:88px}.workbench-open{grid-column:2;justify-self:start}',
  'make Workbench screenshot cards responsive');

const homepageJsPath = path.join(projectRoot, 'public/homepage.js');
const homepageJs = await readFile(homepageJsPath, 'utf8');
assert.ok(!homepageJs.includes('syncMainColumnForViewport'), 'mobile layout runtime should not already be installed');
const mobileLayoutRuntime = `
/* Keep the compact navigation stack aligned with the viewport on mobile. */
(() => {
  /** @type {HTMLElement | null} */
  const main = document.querySelector('.main-column');
  if (!main || typeof window.matchMedia !== 'function') return;
  const mobile = window.matchMedia('(max-width: 850px)');
  const syncMainColumnForViewport = () => {
    if (mobile.matches) {
      main.style.setProperty('margin-left', '0px', 'important');
      main.style.setProperty('margin-inline-start', '0px', 'important');
      main.style.setProperty('width', '100%', 'important');
      main.style.setProperty('max-width', '100%', 'important');
    } else {
      for (const property of ['margin-left', 'margin-inline-start', 'width', 'max-width']) {
        main.style.removeProperty(property);
      }
    }
  };
  syncMainColumnForViewport();
  mobile.addEventListener?.('change', syncMainColumnForViewport);
  window.addEventListener('resize', syncMainColumnForViewport, { passive: true });
})();
`;
await writeFile(homepageJsPath, homepageJs.trimEnd() + '\n\n' + mobileLayoutRuntime.trim() + '\n', 'utf8');

console.log('Applied settings copy, cleaner gear icon, and mobile main-column layout fix.');
