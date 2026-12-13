import assert from 'node:assert/strict';
import {
  DEFAULT_SPRITE_SETTINGS, SPRITE_PALETTES, SPRITE_SHEET_STUDIO_MANIFEST,
  normalizeSpriteSettings, spriteCssSnippet, spriteFrameLabel,
} from '../src/experiences/sprite-sheet-studio.ts';

assert.equal(SPRITE_SHEET_STUDIO_MANIFEST.id, 'sprite-sheet-studio');
assert.equal(SPRITE_SHEET_STUDIO_MANIFEST.storage.owner, 'sprite-sheet-studio');
assert.equal(SPRITE_SHEET_STUDIO_MANIFEST.storage.legacySources?.length ?? 0, 0);
assert.deepEqual(normalizeSpriteSettings(), DEFAULT_SPRITE_SETTINGS);
assert.equal(Object.keys(SPRITE_PALETTES).length, 14);

const bounded = normalizeSpriteSettings({
  body: 'missing' as never, motion: 'invalid' as never, palette: 'unknown' as never,
  frames: 99, speed: -4, detail: 200,
});
assert.equal(bounded.body, 'orb');
assert.equal(bounded.motion, 'walk');
assert.equal(bounded.palette, 'mineral');
assert.equal(bounded.frames, 12);
assert.equal(bounded.speed, 2);
assert.equal(bounded.detail, 100);

const safe = normalizeSpriteSettings({ frames: Number.NaN, speed: Number.POSITIVE_INFINITY, detail: -10 });
assert.equal(safe.frames, 8);
assert.equal(safe.speed, 8);
assert.equal(safe.detail, 0);

for (const [index, palette] of Object.keys(SPRITE_PALETTES).entries()) {
  const values = SPRITE_PALETTES[palette as keyof typeof SPRITE_PALETTES];
  assert.equal(values.length, 4, 'Each palette must have four colors.');
  assert.ok(values.every(value => /^#[0-9a-f]{6}$/i.test(value)), 'Palette ' + palette + ' must contain valid hex colors.');
  assert.ok(index >= 0);
}
assert.equal(spriteFrameLabel(0, 8), 'FRAME 01 / 08');
assert.equal(spriteFrameLabel(7, 8), 'FRAME 08 / 08');
assert.equal(spriteFrameLabel(50, 4), 'FRAME 04 / 04');
assert.equal(spriteFrameLabel(-10, 4), 'FRAME 01 / 04');

const css = spriteCssSnippet({ frames: 12, speed: 6 });
assert.match(css, /background-size: 1200% 100%/);
assert.match(css, /animation: sprite-loop 2\.00s steps\(12\) infinite/);
assert.match(css, /@keyframes sprite-loop/);
assert.match(spriteCssSnippet({ frames: 4, speed: 18 }), /0\.22s steps\(4\)/);

console.log('Sprite Sheet Studio contracts passed: stable app identity, no storage migration, palette integrity, settings bounds, frame labels and CSS export.');
