'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const core = fs.readFileSync('projects-core.js', 'utf8');
const health = fs.readFileSync('health-check.js', 'utf8');
const worker = fs.readFileSync('service-worker-current.js', 'utf8');

const has = (pattern, message) => assert.match(core, pattern, message);
has(/const OS_BACKUP_FORMAT = 'curioid-local-system-backup'/, 'A full-system backup format must be declared.');
has(/const OS_BACKUP_VERSION = 2/, 'The current backup format must be explicitly versioned.');
has(/snapshotConsistency: 'consistent-per-indexeddb-database; not-atomic-across-browser-profile'/,
  'Backup consistency claims must distinguish per-database snapshots from a browser-wide atomic snapshot.');
has(/async function osVerifyBackupChunkDigests\(/, 'Chunk-level SHA-256 verification must be available.');
has(/async function osSaveVerifiedSystemSafetyBackupSnapshot\(/, 'Restore must create a durable safety backup.');
has(/curioidVault\.save\(blob,name,\{source:'CURIOID automatic full-system safety backup'\}\)/, 'Safety backups must be tagged for recovery.');
has(/function osBuildRestoreRollbackPlan\(/, 'Restore must prepare a rollback plan.');
has(/function osWriteSystemRestoreJournal\(/, 'Restore must keep a durable recovery journal.');
has(/async function osVerifyRestoredBackupDatabase\(/, 'Restored database contents must be independently read back.');
has(/async function osValidateCompleteSystemBackupData\(/, 'The imported system backup must be fully validated before commit.');
has(/if\(criticalNotes\.length\)throw new Error\([\s\S]{0,250}Restore was stopped before changing any data\./,
  'Incomplete snapshots must be rejected before restore changes live data.');
has(/osWriteSystemRestoreJournal\(restoreJournal\);[\s\S]{0,650}backupCancelButton\.disabled=true/,
  'The durable restore journal must be written before the protected commit phase.');
has(/await osRestoreBackupDatabase\(database\);\s*await osVerifyRestoredBackupDatabase\(database,options\)/,
  'Each restored IndexedDB snapshot must be read back and verified.');
has(/for\(const item of \[\.\.\.rollbackDatabases\]\.reverse\(\)\)/,
  'Rollback must restore databases in reverse commit order.');
has(/restoreJournal\.phase='rollback-failed'/, 'A failed rollback must be recorded for recovery.');
has(/restoreJournal\.phase='rollback-verified'/, 'A verified rollback must be recorded.');
has(/OS_BACKUP_RESTORE_JOURNAL_KEY = 'curioid-system-restore-journal-v1'/,
  'The restore journal must live outside imported backup keys.');

assert.match(health, /full-system backup/i, 'Health Check must describe the full-system backup verification state.');
assert.match(health, /OS_BACKUP_RESTORE_JOURNAL_KEY|curioid-system-restore-journal-v1/,
  'Health Check must detect an interrupted restore journal.');
assert.match(core, /curioid-browser-vault-v1/, 'The system backup must include the Browser Vault database.');

console.log('Full-system backup, durable safety copy, restore journal, read-back and rollback contracts passed.');
