import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {
 FIELD_NOTES_EVENT_REGISTRY,FIELD_NOTES_LEGACY_KEY,parseLegacyFieldNotes,
} from '../src/lib/field-notes-service.ts';
import {FIELD_NOTES_MANIFEST} from '../src/experiences/field-notes.ts';

const now=Date.now();
const receipt={
 eventId:'registry:unclaimed-receipt:001',
 sourceProjectId:'spark-palace',
 status:'read',
 discoveredAt:now-1200,
 updatedAt:now-500,
};
const legacyState={version:1,mode:'curious',notes:[receipt],updatedAt:now};
const parsed=parseLegacyFieldNotes(JSON.stringify(legacyState));
assert.equal(FIELD_NOTES_LEGACY_KEY,'curioid-anomaly-state-v1');
assert.equal(parsed.valid,true);
assert.equal(parsed.found,true);
assert.equal(parsed.state.mode,'curious');
assert.deepEqual(parsed.state.notes,[receipt]);
assert.equal(parseLegacyFieldNotes(null).valid,true);
assert.equal(parseLegacyFieldNotes(null).found,false);
assert.equal(parseLegacyFieldNotes('{bad').valid,false);
assert.equal(parseLegacyFieldNotes('x'.repeat(32769)).valid,false);

const room=FIELD_NOTES_EVENT_REGISTRY['registry:room-00-59:001'];
assert.equal(room.sourceProjectId,'missing-minutes');
assert.equal(room.modeMin,'curious');
assert.equal(room.trigger,'archive-opened');
assert.deepEqual(room.prerequisites,['registry:unclaimed-receipt:001']);
assert.equal(room.destinationProjectId,'duo');
const sideRoom=FIELD_NOTES_EVENT_REGISTRY['duo:side-room-sign:001'];
assert.deepEqual(sideRoom.prerequisites,['registry:room-00-59:001']);
assert.equal(sideRoom.sourceProjectId,'duo');
assert.equal(Object.keys(FIELD_NOTES_EVENT_REGISTRY).length,5);

const corruptFixtures=[
 {...legacyState,mode:'expert'},
 {...legacyState,notes:[{...receipt,sourceProjectId:'wrong-owner'}]},
 {...legacyState,notes:[receipt,receipt]},
 {...legacyState,notes:[{...receipt,eventId:'unreviewed:event'}]},
 {...legacyState,notes:[{...receipt,discoveredAt:-1}]},
];
for(const value of corruptFixtures)assert.equal(parseLegacyFieldNotes(JSON.stringify(value)).valid,false);

const manifest=FIELD_NOTES_MANIFEST;
assert.equal(manifest.id,'field-notes');
assert.equal(manifest.version,'2.1.0');
assert.equal(manifest.storage.owner,'field-notes');
assert.equal(manifest.storage.namespace,'field-notes/notes');
assert.ok(manifest.storage.legacySources.some(source=>source.name===FIELD_NOTES_LEGACY_KEY&&source.access==='read-only'));
assert.match(manifest.storage.legacySources.find(source=>source.name===FIELD_NOTES_LEGACY_KEY).notes,/explicit owner approval/);
const serviceSource=await readFile(new URL('../src/lib/field-notes-service.ts',import.meta.url),'utf8');
assert.ok(serviceSource.includes('previewOwnerMigration')&&serviceSource.includes('executeOwnerMigration'),
 'Field Notes must use an explicit owner-approved import transaction.');
assert.ok(serviceSource.includes('persistMigrationSafetySnapshot'),
 'Field Notes import must persist and read back a same-owner rollback snapshot.');
assert.ok(serviceSource.includes('migrationPending')&&serviceSource.includes('startFresh'),
 'A fresh notebook must remain an explicit owner choice.');
assert.ok(!serviceSource.includes('mergeLegacyAdditions')&&!serviceSource.includes("addEventListener('storage',this.handleStorage)"),
 'Field Notes must not automatically merge or copy changes from the legacy source.');
assert.ok(!serviceSource.includes("compareAndPut('state',null,payloadFor(this.state)"),
 'Field Notes must not write a legacy notebook during first-use initialization.');

assert.equal(manifest.presentationRole,'sandbox-module');
assert.equal(manifest.parentId,'sandbox-os');
assert.deepEqual(manifest.presentations,['doors98-hosted']);
const readers=await readFile(new URL('../src/lib/storage/legacy-readers.ts',import.meta.url),'utf8');
assert.ok(readers.includes("'"+FIELD_NOTES_LEGACY_KEY+"'"));
const archive=await readFile(new URL('../src/experiences/strange-archives.ts',import.meta.url),'utf8');
assert.ok(archive.includes("registry:room-00-59:001"));
assert.ok(archive.includes("trigger:'archive-opened'"));
assert.ok(archive.includes("mode==='curious'")||archive.includes("'deep-explorer'"));
const route=await stat(new URL('../src/pages/apps/field-notes/index.astro',import.meta.url));
assert.ok(route.isFile());
const compatibilityPage=await readFile(new URL('../src/components/FieldNotesPage.astro',import.meta.url),'utf8');
assert.ok(compatibilityPage.includes('/curioid/apps/doors98/?module=field-notes'));
assert.ok(compatibilityPage.includes('window.location.replace'));
const modulePanel=await readFile(new URL('../src/components/SandboxFieldNotes.astro',import.meta.url),'utf8');
for(const selector of ['data-field-notes-list','data-field-notes-mode','data-field-notes-status','data-field-notes-count','data-field-notes-export','data-field-notes-clear']) assert.ok(modulePanel.includes(selector));
for(const selector of ['data-field-notes-migration','data-field-notes-migration-message','data-field-notes-migration-import','data-field-notes-migration-fresh']) assert.ok(modulePanel.includes(selector));
const home=await readFile(new URL('../src/pages/index.astro',import.meta.url),'utf8');
assert.ok(home.includes('/curioid/apps/field-notes/'),'Field Notes must be reachable from the homepage personal tools.');
console.log('Field Notes contracts passed: five reviewed clues, Room 00-59 prerequisite/mode, explicit owner-approved legacy import, same-owner recovery, read-only source preservation and stable 2.1 ownership.');
