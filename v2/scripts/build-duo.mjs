import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const root = process.cwd();
const repositoryRoot = resolve(root, '..');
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

const [legacyHtmlBytes, sharedCssBytes, moduleBytes] = await Promise.all([
  readFile(resolve(repositoryRoot, 'duo.html')),
  readFile(resolve(repositoryRoot, 'assets/curioid-ui-foundation.css')),
  Promise.all(moduleSpecs.map(([name]) => readFile(resolve(repositoryRoot, 'apps/duo', name)))),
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
const wordGamesSource = moduleBytes[wordGamesIndex].toString('utf8');
assert.equal(wordGamesSource.split(legacyDictionaryUrl).length - 1, 1,
  'The protected word-game adapter must have exactly one root-relative dictionary reference.');
const oldScriptCreate = "const script = global.document.createElement('script');";
const newScriptCreate = [oldScriptCreate,
  "      global.CURIOID_PROJECT_ASSET_BASE_URL = new URL('../../', global.document.baseURI).href;"
].join("\n");
assert.equal(wordGamesSource.split(oldScriptCreate).length - 1, 1,
  'The protected word-game adapter must have exactly one lazy lexicon script insertion point.');
const standaloneWordGamesBytes = Buffer.from(
  wordGamesSource
    .replace(legacyDictionaryUrl, standaloneDictionaryUrl)
    .replace(oldScriptCreate, newScriptCreate),
  'utf8'
);
const standaloneWordGamesSri = 'sha384-' + createHash('sha384').update(standaloneWordGamesBytes).digest('base64');
const moduleOutputBytes = moduleBytes.map((bytes, index) =>
  index === wordGamesIndex ? standaloneWordGamesBytes : bytes
);

const legacyHtml = legacyHtmlBytes.toString('utf8');
const gameIndex = moduleBytes[moduleSpecs.findIndex(([name]) => name === 'duo-game-search-index.js')].toString('utf8');
const gamesMatch = gameIndex.match(/const games=(\[[\s\S]*?\]);/);
assert.ok(gamesMatch, 'The original data-only DUO game catalogue could not be located.');
const games = JSON.parse(gamesMatch[1]);
assert.equal(games.length, 78, 'DUO must retain every original game.');
assert.equal(new Set(games.map(game => game.id)).size, 78, 'All 78 DUO game IDs must be unique.');
assert.deepEqual(
  Object.fromEntries(['board', 'cards', 'arcade', 'coop', 'words', 'party'].map(category => [
    category, games.filter(game => game.category === category).length,
  ])),
  { board: 24, cards: 16, arcade: 11, coop: 15, words: 8, party: 4 },
  'The six DUO game categories and their source counts must remain stable.'
);

const scriptTags = [...legacyHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
const inlineScripts = scriptTags.filter(match => !/\bsrc\s*=/.test(match[1]) && match[2].length > 0);
const externalScripts = scriptTags.filter(match => /\bsrc\s*=/.test(match[1]));
assert.equal(inlineScripts.length, 1, 'The original DUO document must retain one auditable inline application script.');
assert.equal(externalScripts.length, 3, 'DUO must retain its three original first-party boot modules.');
assert.ok(externalScripts.every(match => /\bsrc=["']apps\/duo\//.test(match[1])), 'Unexpected external script source in DUO.');
const oldScriptHash = createHash('sha256').update(inlineScripts[0][2]).digest('base64');
const cspMatch = legacyHtml.match(/<meta\b[^>]*http-equiv=["']Content-Security-Policy["'][^>]*content=["']([^"']*)["'][^>]*>/i);
assert.ok(cspMatch, 'The protected DUO Content Security Policy is missing.');
assert.ok(cspMatch[1].includes('sha256-' + oldScriptHash), 'The original DUO inline script no longer matches its CSP hash.');

const originalPathReferences = (legacyHtml.match(/apps\/duo\//g) || []).length;
assert.ok(originalPathReferences >= 12, 'The expected local DUO lazy-module references are missing.');
let migratedHtml = legacyHtml.replaceAll('apps/duo/', '../../apps/duo/');
assert.equal(legacyHtml.split("script.integrity='sha384-17L81GlQpJQDQkqulssV6wvrsQq/ypZReIhiRxomrt66lKqJZ818lr+eAl2SRO1v';").length - 1, 1,
  'The protected DUO document must pin the original word-game source exactly once.');
migratedHtml = migratedHtml.replace(
  "script.integrity='sha384-17L81GlQpJQDQkqulssV6wvrsQq/ypZReIhiRxomrt66lKqJZ818lr+eAl2SRO1v';",
  `script.integrity='${standaloneWordGamesSri}';`
);
assert.ok(migratedHtml.includes(`script.integrity='${standaloneWordGamesSri}';`),
  'The standalone DUO boot module must use the exact transformed word-game SHA-384 integrity.');
assert.ok(!migratedHtml.includes("script.integrity='sha384-17L81GlQpJQDQkqulssV6wvrsQq/ypZReIhiRxomrt66lKqJZ818lr+eAl2SRO1v';"),
  'The stale original word-game SHA-384 integrity must not remain in the standalone route.');
assert.equal(
  (migratedHtml.match(/\.\.\/\.\.\/apps\/duo\//g) || []).length,
  originalPathReferences,
  'Every relative DUO module reference must resolve from /apps/duo/.'
);
assert.ok(migratedHtml.includes('href="assets/curioid-ui-foundation.css"'), 'Original shared CSS reference was not found.');
migratedHtml = migratedHtml.replaceAll(
  'href="assets/curioid-ui-foundation.css"',
  'href="../../assets/curioid-ui-foundation.css"'
);
migratedHtml = migratedHtml.replace(
  'content="duo.html"',
  'content="apps/duo/index.html"'
);

// Older history rows can lack a display title. Keep them until the strict
// registry-backed cleaner restores the canonical title and validates metadata.
const legacyHistoryPrefilterBefore = "history:Array.isArray(saved.history)?saved.history.filter(x=>x&&typeof x.gameId==='string'&&typeof x.title==='string').map(x=>({...x,gameId:canonicalGameId(x.gameId)})).slice(0,50):[]";
const legacyHistoryPrefilterAfter = "history:Array.isArray(saved.history)?saved.history.filter(x=>x&&typeof x.gameId==='string').map(x=>({...x,gameId:canonicalGameId(x.gameId)})).slice(0,50):[]";
assert.equal(legacyHtml.split(legacyHistoryPrefilterBefore).length - 1, 1,
  'The protected DUO document must retain one legacy title-prefilter insertion point.');
migratedHtml = migratedHtml.replace(legacyHistoryPrefilterBefore, legacyHistoryPrefilterAfter);
assert.ok(migratedHtml.includes(legacyHistoryPrefilterAfter),
  'DUO 2.1 must pass title-less legacy results to the strict history cleaner.');
assert.ok(!migratedHtml.includes(legacyHistoryPrefilterBefore),
  'DUO 2.1 must not discard title-less legacy match history before normalization.');

const failedSavedMatchRestore = "catch(e){console.error('Resume failed',e);clearSavedMatch();toast('This saved match could not be restored.')}";
const preservedSavedMatchRestore = "catch(e){console.error('Resume failed',e);const failedInstance=activeInstance;if(failedInstance)destroyInstance(failedInstance);activeInstance=null;backToHub();profile.savedMatch=savedMatch;await saveStore();updateResumeButton();toast('Saved match preserved for recovery')}";
assert.equal(legacyHtml.split(failedSavedMatchRestore).length - 1, 1,
  'The protected DUO document must retain the exact legacy failed-resume handler before the 2.1-only migration.');
migratedHtml = migratedHtml.replace(failedSavedMatchRestore, preservedSavedMatchRestore);
assert.ok(migratedHtml.includes(preservedSavedMatchRestore),
  'The standalone DUO route must preserve saved match data after a rejected game-specific restore.');

const backupRestoreBefore = "Object.assign(profile,clean);saveStore();$('myName').value=profile.name;$('friendName').value=profile.friend;$('botLevel').value=profile.bot;$('playedCount').textContent=`${profile.played} played`;$('winsCount').textContent=`${profile.wins} won`;$('gameSort').value=profile.sort;sound.setMuted(profile.muted,false);setMotion(profile.animations);sound.setVolume(profile.volume);playMode=profile.mode;renderMode();renderCatalog();renderHistory();updateDailyChallengeUI();updateResumeButton();toast('DUO backup restored')";
const backupRestoreAfter = "Object.assign(profile,clean);$('myName').value=profile.name;$('friendName').value=profile.friend;$('botLevel').value=profile.bot;$('playedCount').textContent=`${profile.played} played`;$('winsCount').textContent=`${profile.wins} won`;$('gameSort').value=profile.sort;sound.setMuted(profile.muted,false);setMotion(profile.animations);sound.setVolume(profile.volume);playMode=profile.mode;renderMode();renderCatalog();renderHistory();updateDailyChallengeUI();updateResumeButton();if(await saveStore()!==true)throw new Error('DUO profile read-back verification failed after backup restore.');toast('DUO backup restored')";
assert.equal(legacyHtml.split(backupRestoreBefore).length - 1, 1,
  'The protected DUO document must retain one exact backup-restore insertion point before 2.1 migration.');
migratedHtml = migratedHtml.replace(backupRestoreBefore, backupRestoreAfter);
assert.ok(migratedHtml.includes(backupRestoreAfter),
  'The 2.1 DUO route must await read-back-verified backup restoration and refresh the bot preference control.');
assert.ok(!migratedHtml.includes(backupRestoreBefore),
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
  assert.equal(migratedHtml.split(before).length - 1, 1,
    'The protected Gomoku / Domineering / Hex / Tic-Tac-Toe / Connect Four snapshot validator changed; review the 2.1 migration before patching.');
  migratedHtml = migratedHtml.replace(before, after);
}

// Strengthen only the generated 2.1 audit: after a game has accepted real
// seeded actions, round-trip its live snapshot again. The protected legacy
// DUO document and its original QA harness remain byte-for-byte unchanged.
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
assert.equal(migratedHtml.split(actionSnapshotBefore).length - 1, 1,
  'The generated DUO QA harness must expose exactly one post-action snapshot insertion point.');
migratedHtml = migratedHtml.replace(actionSnapshotBefore, actionSnapshotAfter);

const snapshotSummaryBefore = 'report.summary.snapshotRoundTrips=report.games.filter(g=>g.snapshotRoundTrip===true).length;report.summary.malformedInputsRejected=';
const snapshotSummaryAfter = 'report.summary.snapshotRoundTrips=report.games.filter(g=>g.snapshotRoundTrip===true).length;report.summary.postActionSnapshotEligible=report.games.filter(g=>g.postActionSnapshotRoundTrip===true||g.postActionSnapshotRoundTrip===false).length;report.summary.postActionSnapshotRoundTrips=report.games.filter(g=>g.postActionSnapshotRoundTrip===true).length;report.summary.postActionSaveEligible=report.games.filter(g=>g.postActionSaveEligible===true).length;report.summary.postActionSaveRoundTrips=report.games.filter(g=>g.postActionSaveRoundTrip===true).length;report.summary.postActionResumeFixtures=report.games.filter(g=>g.postActionSaveFixture&&g.postActionSaveRoundTrip===true).length;report.summary.malformedInputsRejected=';
assert.equal(migratedHtml.split(snapshotSummaryBefore).length - 1, 1,
  'The generated DUO QA harness must expose exactly one post-action summary insertion point.');
migratedHtml = migratedHtml.replace(snapshotSummaryBefore, snapshotSummaryAfter);


const styleTags = [...migratedHtml.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)];
assert.equal(styleTags.length, 31, 'The original DUO stylesheet blocks changed; review the migration before packaging them.');
const foundationStylesheet = 'href="../../assets/curioid-ui-foundation.css"';
const foundationOffset = migratedHtml.indexOf(foundationStylesheet);
assert.notEqual(foundationOffset, -1, 'The shared CURIOID stylesheet must remain between DUO base and override styles.');
const baseStyleTags = styleTags.filter(match => match.index < foundationOffset);
const overrideStyleTags = styleTags.filter(match => match.index > foundationOffset);
assert.equal(baseStyleTags.length, 17, 'Unexpected DUO stylesheet order before the shared foundation.');
assert.equal(overrideStyleTags.length, 14, 'Unexpected DUO stylesheet order after the shared foundation.');
const baseCss = baseStyleTags.map(match => match[1]).join('\n\n');
const overrideCss = overrideStyleTags.map(match => match[1]).join('\n\n');
const baseCssSri = 'sha384-' + createHash('sha384').update(baseCss).digest('base64');
const foundationCssSri = 'sha384-' + createHash('sha384').update(sharedCssBytes).digest('base64');
const overrideCssSri = 'sha384-' + createHash('sha384').update(overrideCss).digest('base64');
migratedHtml = migratedHtml.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '');
assert.equal((migratedHtml.match(/<style\b/gi) || []).length, 0, 'DUO route must not rely on inline style blocks.');
const foundationLinkPattern = /<link\b(?=[^>]*\bhref=["']\.\.\/\.\.\/assets\/curioid-ui-foundation\.css["'])[^>]*>/i;
assert.match(migratedHtml, foundationLinkPattern, 'The original shared CURIOID stylesheet link must be externalized into the route head.');
migratedHtml = migratedHtml.replace(foundationLinkPattern, '');
assert.equal((migratedHtml.match(/<link\b(?=[^>]*\brel=["']stylesheet["'])[^>]*>/gi) || []).length, 0,
  'Stylesheet links must be emitted as native Astro head elements, not injected through raw HTML.');



const migratedScriptTags = [...migratedHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
const migratedInlineScripts = migratedScriptTags.filter(match => !/\bsrc\s*=/.test(match[1]) && match[2].length > 0);
assert.equal(migratedInlineScripts.length, 1);
const newScriptHash = createHash('sha256').update(migratedInlineScripts[0][2]).digest('base64');
assert.notEqual(newScriptHash, oldScriptHash, 'The route-relative script rewrite must be reflected in the CSP.');
migratedHtml = migratedHtml.replace('sha256-' + oldScriptHash, 'sha256-' + newScriptHash);
const migratedCsp = migratedHtml.match(/<meta\b[^>]*http-equiv=["']Content-Security-Policy["'][^>]*content=["']([^"']*)["'][^>]*>/i);
assert.ok(migratedCsp?.[1].includes('sha256-' + newScriptHash), 'The migrated document CSP does not authorize its exact inline script.');
assert.ok(!migratedHtml.includes('href="../../assets/curioid-ui-foundation.css"'),
  'The shared foundation sheet is now emitted as a native Astro head link.');
assert.ok(migratedHtml.includes('content="apps/duo/index.html"'));
assert.equal((migratedHtml.match(/<iframe\b/gi) || []).length, 0, 'DUO must stay a top-level document, not an embedded legacy frame.');

const headMatch = migratedHtml.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
const bodyMatch = migratedHtml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
const htmlMatch = migratedHtml.match(/<html\b[^>]*\blang=["']([^"']+)["']/i);
assert.ok(headMatch && bodyMatch && htmlMatch, 'Could not isolate the original DUO document head, body and language.');
const pageTemplate = resolve(root, 'src/pages/apps/duo/index.astro');
const generatedDirectory = resolve(root, '.generated/duo');
const publicModuleDirectory = resolve(root, 'public/apps/duo');
const publicAssetDirectory = resolve(root, 'public/assets');
await Promise.all([
  mkdir(generatedDirectory, { recursive: true }),
  mkdir(publicModuleDirectory, { recursive: true }),
  mkdir(publicAssetDirectory, { recursive: true }),
]);
for (let i = 0; i < moduleSpecs.length; i++) {
  await writeFile(join(publicModuleDirectory, moduleSpecs[i][0]), moduleOutputBytes[i]);
}
await writeFile(join(publicAssetDirectory, 'curioid-ui-foundation.css'), sharedCssBytes);
await writeFile(join(publicAssetDirectory, 'duo-2.1-base.css'), baseCss, 'utf8');
await writeFile(join(publicAssetDirectory, 'duo-2.1-overrides.css'), overrideCss, 'utf8');
const styleIntegrity = {
  base: baseCssSri,
  foundation: foundationCssSri,
  overrides: overrideCssSri,
};
await writeFile(join(generatedDirectory, 'styles.json'), JSON.stringify(styleIntegrity, null, 2) + '\n', 'utf8');
await writeFile(join(generatedDirectory, 'index.html'), migratedHtml, 'utf8');

assert.ok((await readFile(pageTemplate, 'utf8')).includes('.generated/duo/index.html'),
  'The 2.1 Astro route must render the generated source-preserving document.');
console.log(
  'DUO 2.1 package prepared: ' + games.length + ' original games, ' +
  moduleSpecs.length + ' source-pinned modules, top-level local profile owner, route-relative CSP and original duo.html compatibility.'
);
