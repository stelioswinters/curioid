import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const root = process.cwd();
const repositoryRoot = resolve(root, '..');
const read = path => readFile(resolve(root, path));
const readLegacy = path => readFile(resolve(repositoryRoot, path));

const moduleSpecs = [
  ['duo-cribbage.js', '00653ee9cd30e17d201ae0a0f5e5d9bd2c6a4ce6'],
  ['duo-cuttle.js', '39ac129df2b326c0e89e255fe4dd0097bdfcdd27'],
  ['duo-game-rules.js', '6e3fafeead21dc90bed0679c09fe6bcc35bc49dc'],
  ['duo-game-search-index.js', 'dd07933ea3ed4ef4ef045362983a11ef6bacae40'],
  ['duo-german-whist.js', '6cc800abb2f5cf59e7c5c312d796ace026631cc1'],
  ['duo-gin-rummy.js', '87a487238d89a95b4f7289cf81393ca000108115'],
  ['duo-liars-dice.js', '43905fd826bd5e9965b4c8b1ef2552cfda1dc3a2'],
  ['duo-peer-auth.js', 'eecd0066e32cd93b1f64ec22ffda816818d3b755'],
  ['duo-peer-transport.js', 'd1d24a8da3fe0788d1913cb24b8a8383310d935d'],
  ['duo-property-rush.js', 'af6ede09dae3335573497d9f1b2c9dc1cb39b591'],
  ['duo-schnapsen.js', '1224b52a0cc1819ced76f8e0cef7ed4c014c5930'],
  ['duo-speed.js', 'f67e3618e9b03b105a859ad117a3a14790889cb9'],
  ['duo-wave-a-games.js', '6840764a1c5c87a869ae5a10b8b97bf92b0bae6c'],
  ['duo-word-games.js', '9762b72d27ecf62fc686389c932e1dd8f847d55c'],
];

function gitBlobSha(bytes) {
  return createHash('sha1')
    .update(Buffer.from('blob ' + bytes.length + '\0'))
    .update(bytes)
    .digest('hex');
}
function assertGitBlob(bytes, expected, label) {
  assert.equal(gitBlobSha(bytes), expected, label + ' differs from the protected original source.');
}

const [legacyHtmlBytes, sharedCssBytes, moduleBytes, packageData, gamesData, builder, route, ignored, registryVerifier, workflow] = await Promise.all([
  readLegacy('duo.html'),
  readLegacy('assets/curioid-ui-foundation.css'),
  Promise.all(moduleSpecs.map(([name]) => readLegacy(join('apps/duo', name)))),
  read('package.json').then(JSON.parse),
  read('src/data/experiences/games.json').then(JSON.parse),
  read('scripts/build-duo.mjs'),
  read('src/pages/apps/duo/index.astro'),
  read('.gitignore'),
  read('scripts/verify-registry.mjs'),
  readFile(resolve(repositoryRoot, '.github/workflows/curioid-v2-foundation.yml'), 'utf8'),
]);

assertGitBlob(legacyHtmlBytes, 'ee097595f0461155ba6ab99b667329c54ec83036', 'Original DUO document');
assertGitBlob(sharedCssBytes, '5c12b67c264d1b103349e889899f8a36fbba3a36', 'Shared CURIOID UI foundation stylesheet');
for (let i = 0; i < moduleSpecs.length; i++) {
  assertGitBlob(moduleBytes[i], moduleSpecs[i][1], 'Original DUO module ' + moduleSpecs[i][0]);
}

const wordGamesIndex = moduleSpecs.findIndex(([name]) => name === 'duo-word-games.js');
assert.notEqual(wordGamesIndex, -1, 'The original DUO word-game adapter is missing.');
const legacyDictionaryUrl = "new URL('apps/audio/vocal-lexicon.js', global.document.baseURI).href";
const standaloneDictionaryUrl = "new URL('../../apps/audio/vocal-lexicon.js', global.document.baseURI).href";
const sourceWordGames = moduleBytes[wordGamesIndex].toString('utf8');
assert.equal(sourceWordGames.split(legacyDictionaryUrl).length - 1, 1,
  'The protected word-game source must contain exactly one legacy dictionary URL.');
const oldScriptCreate = "const script = global.document.createElement('script');";
const newScriptCreate = [oldScriptCreate,
  "      global.CURIOID_PROJECT_ASSET_BASE_URL = new URL('../../', global.document.baseURI).href;"
].join("\n");
assert.equal(sourceWordGames.split(oldScriptCreate).length - 1, 1,
  'The protected word-game source must have exactly one lazy lexicon script insertion point.');
const expectedStandaloneWordGames = Buffer.from(
  sourceWordGames
    .replace(legacyDictionaryUrl, standaloneDictionaryUrl)
    .replace(oldScriptCreate, newScriptCreate),
  'utf8'
);
const expectedStandaloneWordGamesSri = 'sha384-' + createHash('sha384').update(expectedStandaloneWordGames).digest('base64');
assert.ok(expectedStandaloneWordGames.toString('utf8').includes(
  "global.CURIOID_PROJECT_ASSET_BASE_URL = new URL('../../', global.document.baseURI).href;"
), 'The standalone DUO route must point lexicon data fetches back to the CURIOID root.');
const lexiconAsset = await readLegacy('apps/audio/vocal-lexicon.js');
const lexiconData = await readLegacy('data/audio/vocal-lexicon-data.json');
assert.ok(lexiconAsset.length > 0, 'The protected offline vocal lexicon script is missing.');
assert.ok(lexiconData.length > 0, 'The protected offline vocal lexicon data file is missing.');
const lexiconSource = lexiconAsset.toString('utf8');
assert.ok(lexiconSource.includes("const DATA_FILE = 'data/audio/vocal-lexicon-data.json';"),
  'The vocal lexicon data path changed; review the explicit standalone base URL before migrating.');
const declaredScriptSri = sourceWordGames.match(/const LEXICON_SRI = '([^']+)'/)?.[1];
const actualScriptSri = 'sha384-' + createHash('sha384').update(lexiconAsset).digest('base64');
assert.equal(declaredScriptSri, actualScriptSri,
  'The protected DUO word-game adapter must pin the exact current vocal-lexicon.js source.');
const declaredDataSha256 = lexiconSource.match(/const DATA_SHA256 = '([a-f0-9]{64})'/)?.[1];
const declaredDataSri = lexiconSource.match(/const DATA_SRI = '(sha256-[^']+)'/)?.[1];
const actualDataSha256 = createHash('sha256').update(lexiconData).digest('hex');
const actualDataSri = 'sha256-' + createHash('sha256').update(lexiconData).digest('base64');
assert.equal(declaredDataSha256, actualDataSha256,
  'The protected vocal-lexicon data SHA-256 must match the shipped JSON asset.');
assert.equal(declaredDataSri, actualDataSri,
  'The protected vocal-lexicon data SRI must match the shipped JSON asset.');
const routeBase = 'https://example.test/curioid/apps/duo/';
const resolvedLexiconData = new URL('data/audio/vocal-lexicon-data.json',
  new URL('../../', routeBase)).href;
assert.equal(resolvedLexiconData, 'https://example.test/curioid/data/audio/vocal-lexicon-data.json',
  'The standalone DUO word games must resolve the shared lexicon data from the CURIOID root.');

const legacyHtml = legacyHtmlBytes.toString('utf8');
const indexSource = moduleBytes[moduleSpecs.findIndex(([name]) => name === 'duo-game-search-index.js')].toString('utf8');
const gamesMatch = indexSource.match(/const games=(\[[\s\S]*?\]);/);
assert.ok(gamesMatch, 'The original DUO catalogue could not be located.');
const games = JSON.parse(gamesMatch[1]);
assert.equal(games.length, 78, 'DUO must retain every original game.');
assert.equal(new Set(games.map(game => game.id)).size, 78, 'All original DUO game IDs must be unique.');
assert.deepEqual(
  Object.fromEntries(['board', 'cards', 'arcade', 'coop', 'words', 'party'].map(category => [
    category, games.filter(game => game.category === category).length,
  ])),
  { board: 24, cards: 16, arcade: 11, coop: 15, words: 8, party: 4 },
  'The six DUO game categories and source counts must remain stable.'
);

const scriptTags = [...legacyHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
const inlineScripts = scriptTags.filter(match => !/\bsrc\s*=/.test(match[1]) && match[2].length > 0);
const externalScripts = scriptTags.filter(match => /\bsrc\s*=/.test(match[1]));
assert.equal(inlineScripts.length, 1, 'The protected DUO document must retain one auditable inline application script.');
assert.equal(externalScripts.length, 3, 'DUO must retain all three original first-party boot modules.');
assert.ok(externalScripts.every(match => /\bsrc=["']apps\/duo\//.test(match[1])), 'Unexpected DUO external script source.');
const oldScriptHash = createHash('sha256').update(inlineScripts[0][2]).digest('base64');
const cspMatch = legacyHtml.match(/<meta\b[^>]*http-equiv=["']Content-Security-Policy["'][^>]*content=["']([^"']*)["'][^>]*>/i);
assert.ok(cspMatch, 'The original DUO Content Security Policy is missing.');
assert.ok(cspMatch[1].includes('sha256-' + oldScriptHash), 'The original DUO inline script does not match its protected CSP hash.');

const originalPathReferences = (legacyHtml.match(/apps\/duo\//g) || []).length;
assert.ok(originalPathReferences >= 12, 'Expected lazy game-module references were not found.');
let expectedHtml = legacyHtml.replaceAll('apps/duo/', '../../apps/duo/');
assert.equal((expectedHtml.match(/\.\.\/\.\.\/apps\/duo\//g) || []).length, originalPathReferences,
  'Every DUO lazy-module reference must resolve from its standalone 2.1 route.');
assert.ok(expectedHtml.includes('href="assets/curioid-ui-foundation.css"'));
expectedHtml = expectedHtml.replaceAll(
  'href="assets/curioid-ui-foundation.css"',
  'href="../../assets/curioid-ui-foundation.css"'
);
assert.equal((expectedHtml.match(/href="\.\.\/\.\.\/assets\/curioid-ui-foundation\.css"/g) || []).length, 1);
assert.ok(expectedHtml.includes('content="duo.html"'));
expectedHtml = expectedHtml.replace('content="duo.html"', 'content="apps/duo/index.html"');

const legacyHistoryPrefilterBefore = "history:Array.isArray(saved.history)?saved.history.filter(x=>x&&typeof x.gameId==='string'&&typeof x.title==='string').map(x=>({...x,gameId:canonicalGameId(x.gameId)})).slice(0,50):[]";
const legacyHistoryPrefilterAfter = "history:Array.isArray(saved.history)?saved.history.filter(x=>x&&typeof x.gameId==='string').map(x=>({...x,gameId:canonicalGameId(x.gameId)})).slice(0,50):[]";
assert.equal(legacyHtml.split(legacyHistoryPrefilterBefore).length - 1, 1,
  'The protected DUO document must retain one title-prefilter insertion point.');
expectedHtml = expectedHtml.replace(legacyHistoryPrefilterBefore, legacyHistoryPrefilterAfter);
assert.ok(expectedHtml.includes(legacyHistoryPrefilterAfter),
  'DUO 2.1 must preserve title-less history rows until strict normalization.');
assert.ok(!expectedHtml.includes(legacyHistoryPrefilterBefore),
  'DUO 2.1 must not pre-discard title-less history rows.');

const failedSavedMatchRestore = "catch(e){console.error('Resume failed',e);clearSavedMatch();toast('This saved match could not be restored.')}";
const preservedSavedMatchRestore = "catch(e){console.error('Resume failed',e);const failedInstance=activeInstance;if(failedInstance)destroyInstance(failedInstance);activeInstance=null;backToHub();profile.savedMatch=savedMatch;await saveStore();updateResumeButton();toast('Saved match preserved for recovery')}";
assert.equal(legacyHtml.split(failedSavedMatchRestore).length - 1, 1,
  'The original duo.html compatibility route must remain byte-for-byte unchanged and retain its legacy resume path.');
expectedHtml = expectedHtml.replace(failedSavedMatchRestore, preservedSavedMatchRestore);
assert.ok(expectedHtml.includes(preservedSavedMatchRestore),
  'Generated DUO 2.1 HTML must preserve a saved match after a rejected game-specific restore.');
assert.ok(!expectedHtml.includes(failedSavedMatchRestore),
  'The generated DUO 2.1 HTML must not delete the saved match on a rejected resume.');
const backupRestoreBefore = "Object.assign(profile,clean);saveStore();$('myName').value=profile.name;$('friendName').value=profile.friend;$('botLevel').value=profile.bot;$('playedCount').textContent=`${profile.played} played`;$('winsCount').textContent=`${profile.wins} won`;$('gameSort').value=profile.sort;sound.setMuted(profile.muted,false);setMotion(profile.animations);sound.setVolume(profile.volume);playMode=profile.mode;renderMode();renderCatalog();renderHistory();updateDailyChallengeUI();updateResumeButton();toast('DUO backup restored')";
const backupRestoreAfter = "Object.assign(profile,clean);$('myName').value=profile.name;$('friendName').value=profile.friend;$('botLevel').value=profile.bot;$('playedCount').textContent=`${profile.played} played`;$('winsCount').textContent=`${profile.wins} won`;$('gameSort').value=profile.sort;sound.setMuted(profile.muted,false);setMotion(profile.animations);sound.setVolume(profile.volume);playMode=profile.mode;renderMode();renderCatalog();renderHistory();updateDailyChallengeUI();updateResumeButton();if(await saveStore()!==true)throw new Error('DUO profile read-back verification failed after backup restore.');toast('DUO backup restored')";
assert.equal(legacyHtml.split(backupRestoreBefore).length - 1, 1,
  'The protected DUO document must retain one exact backup-restore insertion point before 2.1 migration.');
expectedHtml = expectedHtml.replace(backupRestoreBefore, backupRestoreAfter);
assert.ok(expectedHtml.includes(backupRestoreAfter),
  'The 2.1 DUO route must await read-back-verified backup restoration and refresh the bot preference control.');
assert.ok(!expectedHtml.includes(backupRestoreBefore),
  'The 2.1 DUO route must not announce backup restoration before its save is verified.');

// The source validators assumed Player 1 always opened. DUO randomizes the
// opening player; the saved seed reconstructs that same player on resume.
// Validate move-count parity against the seed-derived side instead.
const randomizedOpeningSnapshotFixes = [
  ["const c1=s.b.filter(v=>v===1).length,c2=s.b.filter(v=>v===2).length,w1=winLine(s.b,3,3,3,1),w2=winLine(s.b,3,3,3,2),full=s.b.every(Boolean),expected=s.over?(c1===c2?2:1):(c1===c2?1:2);if(!(c1===c2||c1===c2+1)||w1&&w2||s.turn!==expected||s.over!==!!(w1||w2||full))return;", "const c1=s.b.filter(v=>v===1).length,c2=s.b.filter(v=>v===2).length,w1=winLine(s.b,3,3,3,1),w2=winLine(s.b,3,3,3,2),full=s.b.every(Boolean),total=c1+c2,firstPlayer=api.firstPlayer,expected=s.over?(total%2===0?3-firstPlayer:firstPlayer):(total%2===0?firstPlayer:3-firstPlayer),countsValid=firstPlayer===1?(c1===c2||c1===c2+1):(c2===c1||c2===c1+1);if(!countsValid||w1&&w2||s.turn!==expected||s.over!==!!(w1||w2||full))return;"],
  ["const w1=winLine(snap.b,6,7,4,1),w2=winLine(snap.b,6,7,4,2),full=c1+c2===42,expected=snap.over?(c1===c2?2:1):(c1===c2?1:2);if(!(c1===c2||c1===c2+1)||w1&&w2||snap.turn!==expected||snap.over!==!!(w1||w2||full))return;", "const w1=winLine(snap.b,6,7,4,1),w2=winLine(snap.b,6,7,4,2),full=c1+c2===42,total=c1+c2,firstPlayer=api.firstPlayer,expected=snap.over?(total%2===0?3-firstPlayer:firstPlayer):(total%2===0?firstPlayer:3-firstPlayer),countsValid=firstPlayer===1?(c1===c2||c1===c2+1):(c2===c1||c2===c1+1);if(!countsValid||w1&&w2||snap.turn!==expected||snap.over!==!!(w1||w2||full))return;"],
  ["const flat=s.b.flat(),c1=flat.filter(v=>v===1).length,c2=flat.filter(v=>v===2).length,w1=winLine(s.b,n,n,5,1),w2=winLine(s.b,n,n,5,2),full=flat.every(Boolean),expected=s.over?(c1===c2?2:1):(c1===c2?1:2);if(!(c1===c2||c1===c2+1)||w1&&w2||s.turn!==expected||s.over!==!!(w1||w2||full))return;", "const flat=s.b.flat(),c1=flat.filter(v=>v===1).length,c2=flat.filter(v=>v===2).length,w1=winLine(s.b,n,n,5,1),w2=winLine(s.b,n,n,5,2),full=flat.every(Boolean),total=c1+c2,firstPlayer=api.firstPlayer,expected=s.over?(total%2===0?3-firstPlayer:firstPlayer):(total%2===0?firstPlayer:3-firstPlayer),countsValid=firstPlayer===1?(c1===c2||c1===c2+1):(c2===c1||c2===c1+1);if(!countsValid||w1&&w2||s.turn!==expected||s.over!==!!(w1||w2||full))return;"],
  ["const p1=c1/2,p2=c2/2;if(!(Number.isInteger(p1)&&Number.isInteger(p2)&&(p1===p2||p1===p2+1))||s.turn!==(p1===p2?1:2)||s.over!==(moves(s.b,s.turn).length===0))return;", "const p1=c1/2,p2=c2/2,totalMoves=p1+p2,firstPlayer=api.firstPlayer,countsValid=firstPlayer===1?(p1===p2||p1===p2+1):(p2===p1||p2===p1+1),expectedTurn=totalMoves%2===0?firstPlayer:3-firstPlayer;if(!(Number.isInteger(p1)&&Number.isInteger(p2)&&countsValid)||s.turn!==expectedTurn||s.over!==(moves(s.b,s.turn).length===0))return;"],
  ["const flat=s.board.flat(),c1=flat.filter(v=>v===1).length,c2=flat.filter(v=>v===2).length,w1=hexWin(s.board,1,n),w2=hexWin(s.board,2,n),full=flat.every(Boolean),expected=s.over?(c1===c2?2:1):(c1===c2?1:2);if(!(c1===c2||c1===c2+1)||w1&&w2||s.winner!==(w1?1:w2?2:0)||s.turn!==expected||s.over!==!!(w1||w2||full))return;", "const flat=s.board.flat(),c1=flat.filter(v=>v===1).length,c2=flat.filter(v=>v===2).length,w1=hexWin(s.board,1,n),w2=hexWin(s.board,2,n),full=flat.every(Boolean),totalMoves=c1+c2,firstPlayer=api.firstPlayer,countsValid=firstPlayer===1?(c1===c2||c1===c2+1):(c2===c1||c2===c1+1),expected=totalMoves%2===0?firstPlayer:3-firstPlayer;if(!countsValid||w1&&w2||s.winner!==(w1?1:w2?2:0)||s.turn!==expected||s.over!==!!(w1||w2||full))return;"],
];
for (const [before, after] of randomizedOpeningSnapshotFixes) {
  assert.equal(expectedHtml.split(before).length - 1, 1,
    'The protected Gomoku / Domineering / Hex / Tic-Tac-Toe / Connect Four snapshot validator changed; review the 2.1 migration before patching.');
  expectedHtml = expectedHtml.replace(before, after);
}

const actionSnapshotBefore = 'row.actions=Math.max(0,(api.actionCount||0)-preCount);const replayCandidates=api.actionLog.slice()';
const actionSnapshotAfter = [
  'row.actions=Math.max(0,(api.actionCount||0)-preCount);',
  'if(row.initialSnapshot&&row.actions>0){',
  'const postActionSnapshot=cloneGameSnapshot(api.getSnapshot());',
  'const restored=!!postActionSnapshot&&api.applySnapshot(cloneGameSnapshot(postActionSnapshot))!==false;',
  'row.postActionSnapshotRoundTrip=restored&&JSON.stringify(api.getSnapshot())===JSON.stringify(postActionSnapshot);',
  'if(!row.postActionSnapshotRoundTrip)row.errors.push("Post-action snapshot round-trip failed.");',
  '}',
  'if(row.initialSnapshot&&row.actions>0&&!api.won&&UNDOABLE_GAMES.has(game.id)){',
  'row.postActionSaveEligible=true;',
  'const postActionSave=profile.savedMatch;',
  'const normalizedPostActionSave=cleanImportedSavedMatch(postActionSave);',
  'row.postActionSaveRoundTrip=!!postActionSave&&!!normalizedPostActionSave&&postActionSave.gameId===game.id&&postActionSave.variant===activeGame.mode&&postActionSave.mode===playMode&&postActionSave.seed===(activeSeed>>>0)&&postActionSave.actionCount===Math.max(0,Number(api.actionCount)||0)&&normalizedPostActionSave.gameId===game.id&&normalizedPostActionSave.variant===activeGame.mode&&normalizedPostActionSave.mode===playMode&&normalizedPostActionSave.seed===(activeSeed>>>0)&&normalizedPostActionSave.actionCount===postActionSave.actionCount&&JSON.stringify(postActionSave.snapshot)===JSON.stringify(api.getSnapshot())&&JSON.stringify(normalizedPostActionSave.snapshot)===JSON.stringify(api.getSnapshot());',
  'if(!row.postActionSaveRoundTrip)row.errors.push("Post-action saved match persistence/import round-trip failed.");',
  'if(row.postActionSaveRoundTrip)row.postActionSaveFixture=JSON.parse(JSON.stringify(postActionSave));',
  '}',
  'const replayCandidates=api.actionLog.slice()',
].join('');
assert.equal(expectedHtml.split(actionSnapshotBefore).length - 1, 1,
  'The generated DUO rules audit must expose exactly one post-action snapshot insertion point.');
expectedHtml = expectedHtml.replace(actionSnapshotBefore, actionSnapshotAfter);
const snapshotSummaryBefore = 'report.summary.snapshotRoundTrips=report.games.filter(g=>g.snapshotRoundTrip===true).length;report.summary.malformedInputsRejected=';
const snapshotSummaryAfter = 'report.summary.snapshotRoundTrips=report.games.filter(g=>g.snapshotRoundTrip===true).length;report.summary.postActionSnapshotEligible=report.games.filter(g=>g.postActionSnapshotRoundTrip===true||g.postActionSnapshotRoundTrip===false).length;report.summary.postActionSnapshotRoundTrips=report.games.filter(g=>g.postActionSnapshotRoundTrip===true).length;report.summary.postActionSaveEligible=report.games.filter(g=>g.postActionSaveEligible===true).length;report.summary.postActionSaveRoundTrips=report.games.filter(g=>g.postActionSaveRoundTrip===true).length;report.summary.postActionResumeFixtures=report.games.filter(g=>g.postActionSaveFixture&&g.postActionSaveRoundTrip===true).length;report.summary.malformedInputsRejected=';
assert.equal(expectedHtml.split(snapshotSummaryBefore).length - 1, 1,
  'The generated DUO rules audit must expose exactly one post-action summary insertion point.');
expectedHtml = expectedHtml.replace(snapshotSummaryBefore, snapshotSummaryAfter);

assert.equal(legacyHtml.split("script.integrity='sha384-17L81GlQpJQDQkqulssV6wvrsQq/ypZReIhiRxomrt66lKqJZ818lr+eAl2SRO1v';").length - 1, 1,
  'The protected DUO document must pin the original word-game source exactly once.');
expectedHtml = expectedHtml.replace(
  "script.integrity='sha384-17L81GlQpJQDQkqulssV6wvrsQq/ypZReIhiRxomrt66lKqJZ818lr+eAl2SRO1v';",
  `script.integrity='${expectedStandaloneWordGamesSri}';`
);
assert.ok(expectedHtml.includes(`script.integrity='${expectedStandaloneWordGamesSri}';`),
  'The standalone DUO HTML must pin the exact transformed word-game module bytes.');
assert.ok(!expectedHtml.includes("script.integrity='sha384-17L81GlQpJQDQkqulssV6wvrsQq/ypZReIhiRxomrt66lKqJZ818lr+eAl2SRO1v';"),
  'The generated DUO document must not retain the stale legacy word-game SRI value.');

const styleTags = [...expectedHtml.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)];
assert.equal(styleTags.length, 31, 'The protected original DUO stylesheet count changed.');
const foundationStylesheet = 'href="../../assets/curioid-ui-foundation.css"';
const foundationOffset = expectedHtml.indexOf(foundationStylesheet);
assert.notEqual(foundationOffset, -1, 'The shared foundation stylesheet must remain between DUO base and override CSS.');
const baseStyleTags = styleTags.filter(match => match.index < foundationOffset);
const overrideStyleTags = styleTags.filter(match => match.index > foundationOffset);
assert.equal(baseStyleTags.length, 17, 'Unexpected number of original DUO base stylesheet blocks.');
assert.equal(overrideStyleTags.length, 14, 'Unexpected number of original DUO override stylesheet blocks.');
const expectedBaseCss = baseStyleTags.map(match => match[1]).join('\n\n');
const expectedOverridesCss = overrideStyleTags.map(match => match[1]).join('\n\n');
const expectedBaseSri = 'sha384-' + createHash('sha384').update(expectedBaseCss).digest('base64');
const expectedFoundationSri = 'sha384-' + createHash('sha384').update(sharedCssBytes).digest('base64');
const expectedOverridesSri = 'sha384-' + createHash('sha384').update(expectedOverridesCss).digest('base64');
expectedHtml = expectedHtml.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '');
assert.equal((expectedHtml.match(/<style\b/gi) || []).length, 0, 'Generated DUO route must not depend on inline style blocks.');
const foundationLinkPattern = /<link\b(?=[^>]*\bhref=["']\.\.\/\.\.\/assets\/curioid-ui-foundation\.css["'])[^>]*>/i;
assert.match(expectedHtml, foundationLinkPattern);
expectedHtml = expectedHtml.replace(foundationLinkPattern, '');
assert.equal((expectedHtml.match(/<link\b(?=[^>]*\brel=["']stylesheet["'])[^>]*>/gi) || []).length, 0,
  'Generated DUO source must leave stylesheet elements to the Astro document head.');


const nextInline = [...expectedHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
  .filter(match => !/\bsrc\s*=/.test(match[1]) && match[2].length > 0);
assert.equal(nextInline.length, 1);
const newScriptHash = createHash('sha256').update(nextInline[0][2]).digest('base64');
assert.notEqual(newScriptHash, oldScriptHash);
expectedHtml = expectedHtml.replace('sha256-' + oldScriptHash, 'sha256-' + newScriptHash);

const generated = await readFile(resolve(root, '.generated/duo/index.html'), 'utf8');
assert.equal(generated, expectedHtml, 'Generated DUO HTML must exactly preserve the original document apart from its verified route-relative asset references and CSP hash.');

const pageRoot = resolve(root, 'public/apps/duo');
for (let i = 0; i < moduleSpecs.length; i++) {
  const name = moduleSpecs[i][0];
  const bytes = await readFile(join(pageRoot, name));
  const expected = i === wordGamesIndex ? expectedStandaloneWordGames : moduleBytes[i];
  assert.equal(bytes.toString('utf8'), expected.toString('utf8'),
    'Published DUO module must preserve its protected source and only apply the declared route-specific asset rewrite: ' + name);
  if (i !== wordGamesIndex) {
    assertGitBlob(bytes, moduleSpecs[i][1], 'Published DUO module ' + name);
  }
}
assert.ok(expectedStandaloneWordGames.toString('utf8').includes(standaloneDictionaryUrl),
  'The standalone word-game adapter must load the dictionary from the shared /apps/audio/ path.');
assert.ok(!expectedStandaloneWordGames.toString('utf8').includes(legacyDictionaryUrl),
  'The standalone word-game adapter must not retain its legacy root-relative dictionary URL.');
const publishedCss = await readFile(resolve(root, 'public/assets/curioid-ui-foundation.css'));
assertGitBlob(publishedCss, '5c12b67c264d1b103349e889899f8a36fbba3a36', 'Published CURIOID UI foundation CSS');

const publishedDuoBaseCss = await readFile(resolve(root, 'public/assets/duo-2.1-base.css'), 'utf8');
assert.equal(publishedDuoBaseCss, expectedBaseCss, 'Published DUO base CSS must preserve the exact original style-block contents and order.');
assert.equal('sha384-' + createHash('sha384').update(publishedDuoBaseCss).digest('base64'), expectedBaseSri,
  'Published DUO base CSS must match its SHA-384 integrity declaration.');
const publishedDuoOverridesCss = await readFile(resolve(root, 'public/assets/duo-2.1-overrides.css'), 'utf8');
assert.equal(publishedDuoOverridesCss, expectedOverridesCss, 'Published DUO override CSS must preserve the exact original style-block contents and order.');
assert.equal('sha384-' + createHash('sha384').update(publishedDuoOverridesCss).digest('base64'), expectedOverridesSri,
  'Published DUO override CSS must match its SHA-384 integrity declaration.');
const publishedFoundationSri = 'sha384-' + createHash('sha384').update(publishedCss).digest('base64');
const publishedStyleIntegrity = JSON.parse(await readFile(resolve(root, '.generated/duo/styles.json'), 'utf8'));
assert.deepEqual(publishedStyleIntegrity, {
  base: expectedBaseSri,
  foundation: expectedFoundationSri,
  overrides: expectedOverridesSri,
}, 'Generated Astro stylesheet integrity values must match the exact protected source CSS.');



const duo = gamesData.find(item => item.id === 'duo');
assert.ok(duo, 'The DUO primary experience is missing.');
assert.equal(duo.v2Path, 'apps/duo/');
assert.equal(duo.legacyPath, 'duo.html');
assert.match(duo.description, /\b78-game\b/i);
assert.match(duo.migrationNote || '', /local profile|profile key/i);
assert.equal(gamesData.length, 20, 'DUO migration must not duplicate the primary catalogue entry.');
assert.ok(registryVerifier.includes("assert.equal(duo?.v2Path, 'apps/duo/');"),
  'The canonical registry verifier must require the dedicated DUO route.');
assert.ok(registryVerifier.includes("assert.equal(duo?.legacyPath, 'duo.html');"),
  'The canonical registry verifier must preserve the original DUO compatibility route.');

assert.match(legacyHtml, /const STORE='curioid-duo-profile-v1'/);
assert.match(legacyHtml, /const STORE_LOCK='curioid:duo-profile-storage:v1'/);
assert.match(legacyHtml, /localStorage\.getItem\('duo-ultra-v2'\)/);
assert.match(legacyHtml, /'memory-crew':'memory-duel'/, 'The legacy Memory Crew alias must continue to map to the canonical Memory Match ID.');
for (const transform of [
  'profile.history=cleanImportedHistory(profile.history)',
  'profile.gameStats=cleanImportedStats(profile.gameStats)',
  'profile.savedMatch=cleanImportedSavedMatch(profile.savedMatch)',
  'profile.series=cleanBestOfSeries(profile.series)',
  "profile.arcadeNight=cleanArcadeNight(profile.arcadeNight,id=>registry.has(id)&&registry.get(id).mode==='versus')",
  'profile.challenge=cleanChallengeState(profile.challenge)',
]) {
  assert.ok(legacyHtml.includes(transform), 'DUO must continue to normalize and persist legacy profile sub-schema: ' + transform);
}
assert.match(legacyHtml, /const TURN_SESSION_KEY='duo-turn-servers-v1'/);
const peerAuthIndex = moduleSpecs.findIndex(([name]) => name === 'duo-peer-auth.js');
assert.notEqual(peerAuthIndex, -1, 'DUO peer authentication module is required.');
const peerAuthSource = moduleBytes[peerAuthIndex].toString('utf8');
assert.match(peerAuthSource, /const SECRET_PREFIX = 'curioid-duo-invite-v1:'/);
for (let i = 0; i < moduleSpecs.length; i++) {
  if (i === peerAuthIndex) continue;
  assert.ok(!/\b(?:localStorage|sessionStorage|indexedDB)\b/.test(moduleBytes[i].toString('utf8')),
    'DUO game/transport module must route saved state through the shared profile owner: ' + moduleSpecs[i][0]);
}
assert.match(legacyHtml, /navigator\.locks\.request\(STORE_LOCK/);
assert.match(legacyHtml, /current!==duoStandaloneLastStoredRaw/);
assert.match(legacyHtml, /window\.parent===window/);
assert.match(legacyHtml, /window\.DUO=Object\.freeze\(DUO_API\)/);
assert.match(legacyHtml, /runRulesAudit/);
assert.equal((expectedHtml.match(/<iframe\b/gi) || []).length, 0, 'DUO must remain a top-level local-storage owner.');

assert.ok(route.includes("import source from '../../../../.generated/duo/index.html?raw';"));
assert.ok(route.includes('<Fragment set:html={headContentWithoutStyles} />'));
assert.ok(route.includes('href={`${base}assets/duo-2.1-base.css`}'));
assert.ok(route.includes('href={`${base}assets/curioid-ui-foundation.css`}'));
assert.ok(route.includes('href={`${base}assets/duo-2.1-overrides.css`}'));
assert.ok(route.includes('<body set:html={bodyContent}>'));
assert.ok(!route.includes('SiteLayout'), 'DUO must not be wrapped inside another application shell or iframe.');

assert.equal(packageData.scripts['build:duo'], 'node scripts/build-duo.mjs');
assert.equal(packageData.scripts['check:duo'], 'node scripts/build-duo.mjs && node scripts/verify-duo.mjs');
assert.equal(packageData.scripts['check:duo-browser'], 'node scripts/verify-duo-browser.mjs');
assert.ok(packageData.scripts.build.includes('node scripts/build-duo.mjs'));
assert.ok(packageData.scripts.dev.includes('node scripts/build-duo.mjs'));
assert.ok(packageData.scripts.check.includes('npm run check:duo'));
assert.ok(ignored.toString('utf8').split(/\r?\n/).includes('.generated/'));
assert.ok(builder.includes('Post-action snapshot round-trip failed.'));
assert.ok(builder.includes('Post-action saved match persistence/import round-trip failed.'));
assert.ok(builder.includes('postActionSaveEligible'));
assert.ok(builder.includes('randomizedOpeningSnapshotFixes'));
assert.ok(builder.includes('countsValid=firstPlayer===1'));
assert.ok(builder.includes('postActionSnapshotEligible'));
assert.ok(builder.includes('actionSnapshotBefore'));
assert.ok(builder.includes('legacyHistoryPrefilterBefore'));
assert.ok(builder.includes('title-less legacy results'));
assert.ok(workflow.includes('npm run check:duo-browser'));
assert.match(workflow, /Exercise all 78 DUO games and verify 2\.1 profile continuity/);

const routeInfo = await stat(resolve(root, 'src/pages/apps/duo/index.astro'));
assert.ok(routeInfo.isFile());
console.log('DUO 2.1 source contracts passed: 78 games, 14 pinned first-party modules, original CSS, route-correct CSP, same-origin storage ownership, legacy migration and compatibility URL.');
