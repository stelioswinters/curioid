import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

const projectRoot = process.cwd();
const partPaths = Array.from({ length: 6 }, (_, index) =>
  path.join(projectRoot, 'source', `duo-online-pilot-source.part${String(index + 1).padStart(2, '0')}`),
);
const expectedSha256 = '2011fb38f5e17098099fe7d4a813785dd363c881dc56c8e5833c584119ec3ac4';
const encoded = (await Promise.all(partPaths.map(file => readFile(file, 'utf8')))).join('').replace(/\s+/g, '');
const compressed = Buffer.from(encoded, 'base64');
const actualSha256 = createHash('sha256').update(compressed).digest('hex');
if (actualSha256 !== expectedSha256) {
  throw new Error('The DUO Online Pilot source bundle failed its SHA-256 integrity check.');
}

const bundle = JSON.parse(gunzipSync(compressed).toString('utf8'));
const sessionTestPath = 'v2/scripts/verify-duo-session.mjs';
const sessionTestSource = bundle.files?.[sessionTestPath];
const previousNegativeInviteAssertion =
  "  await assert.rejects(() => guest.connectTo('zoe', wrongInvite), /invite|identity|verify|disconnected|timed out/i);\n" +
  "  assert.equal(owner.state.authenticated, false);\n";
const stableNegativeInviteAssertion =
  "  // Attach the rejection observer before the fake peer can deliver its first\n" +
  "  // identity packet. The two close events can race, and the connecting side may\n" +
  "  // report either the specific HMAC failure or the peer-close reason.\n" +
  "  const connectionAttempt = guest.connectTo('zoe', wrongInvite);\n" +
  "  const connectionFailure = connectionAttempt.then(\n" +
  "    () => null,\n" +
  "    error => error instanceof Error ? error : new Error(String(error)),\n" +
  "  );\n" +
  "  const failure = await connectionFailure;\n" +
  "  assert.ok(failure, 'A mismatched invite code must never establish a session.');\n" +
  "  assert.match(failure.message, /invite|identity|verify|disconnected|timed out/i);\n" +
  "  assert.equal(owner.state.authenticated, false);\n";
if (typeof sessionTestSource !== 'string' || !sessionTestSource.includes(previousNegativeInviteAssertion)) {
  throw new Error('The DUO session source bundle did not contain the expected negative-invite assertion.');
}
bundle.files[sessionTestPath] = sessionTestSource.replace(previousNegativeInviteAssertion, stableNegativeInviteAssertion);
if (bundle.files[sessionTestPath].includes(previousNegativeInviteAssertion)) {
  throw new Error('The DUO negative-invite test stabilization did not apply.');
}
if (bundle.format !== 'curioid-duo-online-pilot-source' || bundle.version !== 1 ||
    !bundle.files || typeof bundle.files !== 'object' || Array.isArray(bundle.files)) {
  throw new Error('The DUO Online Pilot source bundle has an unsupported manifest.');
}

let restored = 0;
for (const [sourcePath, contents] of Object.entries(bundle.files)) {
  if (!sourcePath.startsWith('v2/') || sourcePath.includes('..') || typeof contents !== 'string') {
    throw new Error(`The DUO Online Pilot source bundle contains an unsafe entry: ${sourcePath}`);
  }
  const relativePath = sourcePath.slice(3);
  const destination = path.resolve(projectRoot, relativePath);
  if (!destination.startsWith(`${projectRoot}${path.sep}`)) {
    throw new Error(`The DUO Online Pilot source entry escaped the project root: ${sourcePath}`);
  }
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, contents, 'utf8');
  restored += 1;
}

if (restored !== 9) throw new Error(`Expected 9 DUO Online Pilot source files, restored ${restored}.`);
console.log(`Restored ${restored} DUO Online Pilot source files from the verified source bundle.`);
