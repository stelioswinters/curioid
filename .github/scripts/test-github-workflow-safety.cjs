'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile, readdir } = require('node:fs/promises');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const workflowsDir = path.join(root, '.github/workflows');

async function source(file) {
  return readFile(path.join(workflowsDir, file), 'utf8');
}

test('Actions cleanup workflow is manual-only and has no scheduled trigger', async () => {
  const yaml = await source('cleanup-workflow-runs.yml');
  assert.match(yaml, /^on:\s*\n\s+workflow_dispatch:/m);
  assert.doesNotMatch(yaml, /^\s+schedule:/m);
  assert.doesNotMatch(yaml, /cron:/i);
});

test('bulk cleanup requires the exact deliberate confirmation phrase', async () => {
  const yaml = await source('cleanup-workflow-runs.yml');
  const phrase = 'DELETE COMPLETED RUNS OLDER THAN 30 DAYS';
  assert.ok(yaml.includes(phrase), 'confirmation phrase is present');
  assert.match(yaml, /required:\s*true/);
  assert.match(yaml, /if:\s*inputs\.confirmation\s*==\s*'DELETE COMPLETED RUNS OLDER THAN 30 DAYS'/);
});

test('cleanup selects only completed workflow runs older than 30 days', async () => {
  const yaml = await source('cleanup-workflow-runs.yml');
  assert.match(yaml, /select\(\.status\s*==\s*"completed"/);
  assert.match(yaml, /\.created_at\s*\|\s*fromdateiso8601/);
  assert.match(yaml, /now\s*-\s*30\s*\*\s*86400/);
  assert.doesNotMatch(yaml, /select\(\.status\s*==\s*"completed"\s*\)/);
});

test('cleanup validates run IDs and fails visibly when deletions fail', async () => {
  const yaml = await source('cleanup-workflow-runs.yml');
  assert.match(yaml, /\[\[\s*"\$run_id"\s*=~\s*\^\[0-9\]\+\$\s*\]\]/);
  assert.match(yaml, /failures=\$\(\(failures\s*\+\s*1\)\)/);
  assert.match(yaml, /if \[ "\$failures" -gt 0 \]; then[\s\S]*?exit 1/);
  assert.doesNotMatch(yaml, /\|\|\s*true/);
});

test('cleanup deletes only the selected run by its numeric ID', async () => {
  const yaml = await source('cleanup-workflow-runs.yml');
  const deletions = [...yaml.matchAll(/gh api --method DELETE\s+"([^"]+)"/g)];
  assert.equal(deletions.length, 1);
  assert.equal(deletions[0][1], 'repos/${REPOSITORY}/actions/runs/${run_id}');
  assert.doesNotMatch(yaml, /actions\/runs\?per_page[^\n]*DELETE/i);
});

test('release verification workflow has read-only repository permission', async () => {
  const yaml = await source('verify-curioid-release.yml');
  assert.match(yaml, /^permissions:\s*\n\s+contents:\s*read/m);
  assert.doesNotMatch(yaml, /^\s+actions:\s*write/m);
  assert.match(yaml, /persist-credentials:\s*false/);
});

test('release verification pins the Playwright runner to supported Ubuntu 24.04 LTS', async () => {
  const yaml = await source('verify-curioid-release.yml');
  assert.match(yaml, /^\s*runs-on:\s*ubuntu-24\.04\s*$/m);
  assert.doesNotMatch(yaml, /^\s*runs-on:\s*ubuntu-latest\s*$/m);
  assert.match(yaml, /npx playwright install chromium/);
  assert.doesNotMatch(yaml, /playwright install --with-deps/);
});

test('release workflow runs the static integrity verifier before packaging and browser acceptance', async () => {
  const yaml = await source('verify-curioid-release.yml');
  const verifier = yaml.indexOf('node .github/scripts/verify-curioid-release.mjs');
  const sourceSnapshot = yaml.indexOf('Preserve complete source snapshot');
  const browserAcceptance = yaml.indexOf('Run real-browser catalogue and offline acceptance');
  assert.ok(verifier >= 0, 'static release verifier is required in CI');
  assert.ok(sourceSnapshot > verifier, 'static verifier runs before source snapshot packaging');
  assert.ok(browserAcceptance > verifier, 'static verifier runs before browser acceptance');
});

test('release and backup workflows use immutable action commit references', async () => {
  for (const file of ['verify-curioid-release.yml', 'backup-source.yml']) {
    const yaml = await source(file);
    const uses = [...yaml.matchAll(/^\s*uses:\s*([^\s]+)\s*$/gm)].map(match => match[1]);
    assert.ok(uses.length > 0, `${file} declares third-party actions`);
    for (const ref of uses) {
      assert.match(ref, /^[^@]+@[a-f0-9]{40}$/i, `${file} action is not pinned to a full commit SHA: ${ref}`);
    }
  }
});

test('no other workflow reintroduces scheduled all-run deletion', async () => {
  const names = (await readdir(workflowsDir)).filter(name => name.endsWith('.yml') || name.endsWith('.yaml'));
  for (const name of names) {
    const yaml = await source(name);
    if (!/gh api --method DELETE[\s\S]*actions\/runs/.test(yaml)) continue;
    assert.equal(name, 'cleanup-workflow-runs.yml', `${name} unexpectedly deletes Actions runs`);
    assert.match(yaml, /now\s*-\s*30\s*\*\s*86400/);
    assert.doesNotMatch(yaml, /^\s+schedule:/m);
  }
});
