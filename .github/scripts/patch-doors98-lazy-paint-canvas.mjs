#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const scriptPath = path.join(dist, 'generated', 'doors98.js');
const pagePath = path.join(dist, 'apps', 'doors98', 'index.html');
if (!fs.existsSync(scriptPath) || !fs.existsSync(pagePath)) {
  throw new Error('Doors98 compiled runtime or app page is missing from the production build.');
}

function replaceExactly(source, before, after, label, expected = 1) {
  const count = source.split(before).length - 1;
  if (count !== expected) {
    throw new Error(label + ': expected ' + expected + ' exact anchor(s), found ' + count + '.');
  }
  return source.split(before).join(after);
}

let script = fs.readFileSync(scriptPath, 'utf8');
let page = fs.readFileSync(pagePath, 'utf8');

if (script.includes('CURIOID_DOORS98_LAZY_PAINT_V1') || page.includes('CURIOID_DOORS98_LAZY_PAINT_V1')) {
  throw new Error('Doors98 lazy Paint optimization is already present; refusing to apply it twice.');
}

script = replaceExactly(
  script,
  `\t\tconst nativePaintContext = nativePaintCanvas.getContext("2d", { alpha: false });
\t\tif (!nativePaintContext) throw new Error("Doors98 Paint canvas is unavailable.");`,
  `\t\t// CURIOID_DOORS98_LAZY_PAINT_V1: do not create the 960×540 backing store until Paint is opened.
\t\tlet nativePaintContext = null;
\t\tconst ensureNativePaintContext = () => {
\t\t\tif (nativePaintCanvas.width !== PAINT_CANVAS_WIDTH || nativePaintCanvas.height !== PAINT_CANVAS_HEIGHT) {
\t\t\t\tnativePaintCanvas.width = PAINT_CANVAS_WIDTH;
\t\t\t\tnativePaintCanvas.height = PAINT_CANVAS_HEIGHT;
\t\t\t}
\t\t\tif (!nativePaintContext) {
\t\t\t\tnativePaintContext = nativePaintCanvas.getContext("2d", { alpha: false });
\t\t\t\tif (!nativePaintContext) throw new Error("Doors98 Paint canvas is unavailable.");
\t\t\t}
\t\t\treturn nativePaintContext;
\t\t};
\t\tconst releaseNativePaintSurface = () => {
\t\t\tif (nativePaintCanvas.width !== 1 || nativePaintCanvas.height !== 1) {
\t\t\t\tnativePaintCanvas.width = 1;
\t\t\t\tnativePaintCanvas.height = 1;
\t\t\t}
\t\t\tnativePaintContext = null;
\t\t};`,
  'lazy Paint context initializer'
);

const renderStart = script.indexOf('\t\tconst renderNativePaint = () => {');
const loadStart = script.indexOf('\t\tconst loadNativePaint = async () => {', renderStart);
if (renderStart < 0 || loadStart < 0 || loadStart <= renderStart) {
  throw new Error('Could not locate the complete Paint renderer for safe lazy-context conversion.');
}
const oldRenderer = script.slice(renderStart, loadStart);
if (!oldRenderer.includes('nativePaintContext.fillRect(0, 0, PAINT_CANVAS_WIDTH, PAINT_CANVAS_HEIGHT)') ||
    !oldRenderer.includes('nativePaintContext.stroke()')) {
  throw new Error('Paint renderer no longer matches the reviewed drawing implementation.');
}
const newRenderer = `\t\tconst renderNativePaint = () => {
\t\t\tconst context = ensureNativePaintContext();
\t\t\tcontext.fillStyle = "#f8f6ec";
\t\t\tcontext.fillRect(0, 0, PAINT_CANVAS_WIDTH, PAINT_CANVAS_HEIGHT);
\t\t\tfor (const stroke of paintStrokes) {
\t\t\t\tcontext.beginPath();
\t\t\t\tcontext.strokeStyle = stroke.color;
\t\t\t\tcontext.fillStyle = stroke.color;
\t\t\t\tcontext.lineWidth = stroke.size;
\t\t\t\tcontext.lineCap = "round";
\t\t\t\tcontext.lineJoin = "round";
\t\t\t\tconst firstPoint = stroke.points[0];
\t\t\t\tif (!firstPoint) continue;
\t\t\t\tif (stroke.points.length === 1) {
\t\t\t\t\tcontext.arc(firstPoint.x, firstPoint.y, stroke.size / 2, 0, Math.PI * 2);
\t\t\t\t\tcontext.fill();
\t\t\t\t} else {
\t\t\t\t\tcontext.moveTo(firstPoint.x, firstPoint.y);
\t\t\t\t\tfor (const point of stroke.points.slice(1)) context.lineTo(point.x, point.y);
\t\t\t\t\tcontext.stroke();
\t\t\t\t}
\t\t\t}
\t\t\tupdateNativePaintControls();
\t\t};
`;
script = script.slice(0, renderStart) + newRenderer + script.slice(loadStart);

script = replaceExactly(
  script,
  'else if (programId === "paint") await loadNativePaint();',
  'else if (programId === "paint") {\n\t\t\t\tensureNativePaintContext();\n\t\t\t\tawait loadNativePaint();\n\t\t\t}',
  'Paint open initialization'
);

script = replaceExactly(
  script,
  'if (activeNativeProgram === "paint") await saveNativePaint();',
  'if (activeNativeProgram === "paint") {\n\t\t\t\tconst saved = await saveNativePaint();\n\t\t\t\tif (saved) releaseNativePaintSurface();\n\t\t\t}',
  'Paint close/pause cleanup',
  2
);

script = replaceExactly(
  script,
  'if (activeNativeProgram === "paint") renderNativePaint();',
  'if (activeNativeProgram === "paint") {\n\t\t\t\t\tensureNativePaintContext();\n\t\t\t\t\trenderNativePaint();\n\t\t\t\t}',
  'Paint resume initialization'
);

const disposeStart = script.lastIndexOf('async dispose() {');
if (disposeStart < script.indexOf('const closeNativeProgram = async () => {')) throw new Error('Could not locate the final Doors98 dispose() lifecycle hook.');
const disposeSave = script.indexOf('await saveNativePaint();', disposeStart);
if (disposeSave < 0) throw new Error('Paint save in dispose() is missing.');
script = script.slice(0, disposeSave) +
  'await saveNativePaint();\n\t\t\t\treleaseNativePaintSurface();' +
  script.slice(disposeSave + 'await saveNativePaint();'.length);

page = replaceExactly(
  page,
  '<canvas data-native-paint-canvas width="960" height="540"',
  '<canvas data-native-paint-canvas width="1" height="1"',
  'initial Paint canvas dimensions'
);

if (!script.includes('let nativePaintContext = null;') ||
    !script.includes('const ensureNativePaintContext = () => {') ||
    !script.includes('const releaseNativePaintSurface = () => {') ||
    !script.includes('context.fillRect(0, 0, PAINT_CANVAS_WIDTH, PAINT_CANVAS_HEIGHT)') ||
    !page.includes('data-native-paint-canvas width="1" height="1"')) {
  throw new Error('Lazy Paint final invariant check failed.');
}
if ((script.match(/nativePaintCanvas\.getContext\("2d"/g) || []).length !== 1) {
  throw new Error('Paint must have exactly one guarded getContext call.');
}

fs.writeFileSync(scriptPath, script);
fs.writeFileSync(pagePath, page);
console.log('Doors98 Paint lazy allocation applied: startup canvas 1×1, full 960×540 context on open/resume, successful save then 1×1 release on close/pause/dispose.');
