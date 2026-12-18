import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {FIELD_NOTES_EVENT_REGISTRY} from '../src/lib/field-notes-service.ts';
import {DUO_SIDE_ROOM_MANIFEST} from '../src/experiences/duo-side-room.ts';
import {FIELD_NOTES_MANIFEST} from '../src/experiences/field-notes.ts';

const sign=FIELD_NOTES_EVENT_REGISTRY['duo:side-room-sign:001'];
assert.equal(sign.sourceProjectId,'duo');
assert.equal(sign.trigger,'inspect-duo-bulletin');
assert.equal(sign.modeMin,'curious');
assert.deepEqual(sign.prerequisites,['registry:room-00-59:001']);
assert.equal(sign.destinationProjectId,'hypnograft');
assert.equal(DUO_SIDE_ROOM_MANIFEST.id,'duo-side-room');
assert.equal(DUO_SIDE_ROOM_MANIFEST.storage.owner,'duo-side-room');
assert.deepEqual(DUO_SIDE_ROOM_MANIFEST.capabilities,[]);
assert.equal(FIELD_NOTES_MANIFEST.storage.owner,'field-notes');

const experience=await readFile(new URL('../src/experiences/duo-side-room.ts',import.meta.url),'utf8');
assert.ok(experience.includes("fieldNotes.apiObject.file(SIDE_EVENT"));
assert.ok(experience.includes('snapshot.migrationPending')&&experience.includes('data-side-room-migration-import')&&experience.includes('data-side-room-migration-fresh'),
  'The Side Room must present Field Notes import/start-fresh choices when its dependent owner has a pending migration.');

assert.ok(experience.includes("sourceProjectId:'duo',trigger:'inspect-duo-bulletin'"));
assert.ok(experience.includes("registry:room-00-59:001"));
assert.ok(experience.includes("if(!hasSign&&rank[snapshot.mode]<rank.curious)"),'An already-filed discovery remains visible if the visitor later lowers the discovery level.');
const page=await readFile(new URL('../src/pages/apps/duo-side-room/index.astro',import.meta.url),'utf8');
assert.ok(page.includes('src="/curioid/generated/duo-side-room.js"'),'The route must load the bundled ES module, not an inline classic script.');
const pageEntry=await readFile(new URL('../src/scripts/duo-side-room-page.ts',import.meta.url),'utf8');
assert.ok(pageEntry.includes('FieldNotesService'));
assert.ok(pageEntry.includes('createDuoSideRoomModule'));
assert.ok(page.includes('/curioid/duo.html'),'Original DUO games remain reachable from the 2.0 story board.');
assert.match(page,/<h1 id="duo-side-room-title" tabindex="-1">/);
assert.match(page,/<a class="duo-side-room-skip" href="#duo-side-room-title">/);
const route=await stat(new URL('../src/pages/apps/duo-side-room/index.astro',import.meta.url));
assert.ok(route.isFile());
const pageEntryFile=await stat(new URL('../src/scripts/duo-side-room-page.ts',import.meta.url));
assert.ok(pageEntryFile.isFile());
const builder=await readFile(new URL('../scripts/build-strange-archives.mjs',import.meta.url),'utf8');
assert.ok(builder.includes("'duo-side-room':sideRoomEntry"));
assert.ok(builder.includes("'duo-side-room.js'"));
const fieldNotesExperience=await readFile(new URL('../src/experiences/field-notes.ts',import.meta.url),'utf8');
assert.ok(fieldNotesExperience.includes("if(projectId==='duo')return '/curioid/apps/duo-side-room/';"));
console.log('DUO Side Room contracts passed: original clue trigger and prerequisite, Curious mode, Field Notes-only owner, dedicated route, accessible skip target and original DUO game return path.');
