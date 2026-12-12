import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {archiveRecordCount,parseArchiveLegacyState,STRANGE_ARCHIVE_MANIFESTS} from '../src/experiences/strange-archives.ts';
assert.equal(archiveRecordCount('atlas'),32);assert.equal(archiveRecordCount('minutes'),24);assert.equal(archiveRecordCount('doors'),18);assert.equal(archiveRecordCount('tomorrow'),54);
assert.deepEqual(parseArchiveLegacyState('atlas','[0,4,4,31]').recordIds,['atlas-place-001','atlas-place-005','atlas-place-032']);
assert.deepEqual(parseArchiveLegacyState('minutes','[1,5,24]').recordIds,['missing-minute-001','missing-minute-005','missing-minute-024']);
assert.deepEqual(parseArchiveLegacyState('doors','[0,3,17]').recordIds,['unreturned-door-001','unreturned-door-004','unreturned-door-018']);
for(const kind of ['atlas','minutes','doors','tomorrow']){const m=STRANGE_ARCHIVE_MANIFESTS[kind];assert.equal(m.category,'stories');assert.equal(m.id,m.storage.owner);assert.ok(m.storage.namespace.includes(m.id));assert.ok(m.routeAliases.length>=2);}
for(const [kind,value] of [['atlas','[32]'],['minutes','[0]'],['doors','[18]'],['atlas','bad']])assert.equal(parseArchiveLegacyState(kind,value).valid,false);
assert.equal(parseArchiveLegacyState('atlas',null).valid,true);
const stories=JSON.parse(await readFile(new URL('../src/data/experiences/stories.json',import.meta.url),'utf8'));
for(const [id,path] of [['atlas-unclaimed','apps/atlas-unclaimed/'],['missing-minutes','apps/missing-minutes/'],['unreturned-doors','apps/unreturned-doors/'],['unbuilt-tomorrow','apps/unbuilt-tomorrow/']])assert.equal(stories.find(x=>x.id===id)?.v2Path,path);
const readers=await readFile(new URL('../src/lib/storage/legacy-readers.ts',import.meta.url),'utf8');
for(const key of ['curioid-atlas-claims-v1','curioid-missing-minutes','curioid-unreturned-doors'])assert.ok(readers.includes(key));
console.log('Story archive contracts passed: 128 original records, four separate routes and owners, validated read-only legacy migration.');
