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
const sessionSourcePath = 'v2/src/lib/duo-peer-session.ts';
const sessionSource = bundle.files?.[sessionSourcePath];
if (typeof sessionSource !== 'string') {
  throw new Error('The DUO session source is missing from the verified source bundle.');
}
const waitStart = sessionSource.indexOf('  private waitForAuthenticated(timeoutMs: number): Promise<void> {');
const waitEnd = sessionSource.indexOf('\n  private withTimeout<T>(', waitStart);
if (waitStart < 0 || waitEnd < 0) {
  throw new Error('The DUO authentication wait could not be located for lifecycle hardening.');
}
let waitBlock = sessionSource.slice(waitStart, waitEnd);
if (!waitBlock.includes('void pending.catch(() => undefined)')) {
  const opening = '    return new Promise((resolve, reject) => {';
  if (!waitBlock.includes(opening)) {
    throw new Error('The DUO authentication wait has an unexpected promise shape.');
  }
  waitBlock = waitBlock.replace(opening, '    const pending = new Promise((resolve, reject) => {');
  const closing = /\n  \}\s*$/;
  if (!closing.test(waitBlock)) {
    throw new Error('The DUO authentication wait closing boundary changed unexpectedly.');
  }
  waitBlock = waitBlock.replace(closing, '\n    void pending.catch(() => undefined);\n    return pending;\n  }');
}
bundle.files[sessionSourcePath] = sessionSource.slice(0, waitStart) + waitBlock + sessionSource.slice(waitEnd);
if (!bundle.files[sessionSourcePath].includes('void pending.catch(() => undefined)')) {
  throw new Error('The DUO authentication wait cleanup guard was not restored.');
}
const sessionTestPath = 'v2/scripts/verify-duo-session.mjs';
let sessionTestSource = bundle.files?.[sessionTestPath];
const sessionTestSetup = "const authSource = await readFile(new URL('../../apps/duo/duo-peer-auth.js', import.meta.url), 'utf8');\n";
if (typeof sessionTestSource !== 'string' || !sessionTestSource.includes(sessionTestSetup)) {
  throw new Error('The DUO session test setup could not be located for the lifecycle assertion.');
}
sessionTestSource = sessionTestSource.replace(
  sessionTestSetup,
  sessionTestSetup +
    "const sessionSource = await readFile(new URL('../src/lib/duo-peer-session.ts', import.meta.url), 'utf8');\n" +
    "assert.ok(sessionSource.includes('void pending.catch(() => undefined)'), 'The restored DUO session must observe its internal authentication waiter rejection.');\n",
);
bundle.files[sessionTestPath] = sessionTestSource;
const previousFakeClose =
  "    this.open = false;\n" +
  "    this.emit('close');\n" +
  "    if (other && !other.closed) {\n" +
  "      other.closed = true;\n" +
  "      other.open = false;\n" +
  "      other.emit('close');\n" +
  "    }\n";
const asynchronousFakeClose =
  "    this.open = false;\n" +
  "    queueMicrotask(() => this.emit('close'));\n" +
  "    if (other && !other.closed) {\n" +
  "      other.closed = true;\n" +
  "      other.open = false;\n" +
  "      queueMicrotask(() => other.emit('close'));\n" +
  "    }\n";
if (!bundle.files[sessionTestPath].includes(previousFakeClose)) {
  throw new Error('The DUO fake peer close fixture could not be located for asynchronous event delivery.');
}
bundle.files[sessionTestPath] = bundle.files[sessionTestPath].replace(previousFakeClose, asynchronousFakeClose);
const testHarnessStart = "const completed = [];\nasync function test(name, run) {\n  await run();\n  completed.push(name);\n}\n";
const diagnosticHarness = "const completed = [];\nlet activeTest = 'setup';\nconst pendingUnhandled = new Map();\nprocess.on('unhandledRejection', (reason, promise) => pendingUnhandled.set(promise, { test: activeTest, reason }));\nprocess.on('rejectionHandled', promise => pendingUnhandled.delete(promise));\nasync function test(name, run) {\n  activeTest = name;\n  try {\n    await run();\n    completed.push(name);\n  } finally {\n    activeTest = '';\n  }\n}\n";
if (!bundle.files[sessionTestPath].includes(testHarnessStart)) {
  throw new Error('The DUO session test harness could not be located for asynchronous failure diagnostics.');
}
bundle.files[sessionTestPath] = bundle.files[sessionTestPath].replace(testHarnessStart, diagnosticHarness);
const reportMarker = "console.log('CURIOID DUO session checks passed:', JSON.stringify({";
const diagnosticReport = "await new Promise(resolve => setImmediate(resolve));\n" +
  "await new Promise(resolve => setImmediate(resolve));\n" +
  "if (pendingUnhandled.size) {\n" +
  "  const details = [...pendingUnhandled.values()].map(item => ({ test: item.test, reason: String(item.reason?.stack || item.reason) }));\n" +
  "  throw new AggregateError(details.map(item => new Error(item.test + ': ' + item.reason)), 'The DUO session suite left unhandled asynchronous rejections.');\n" +
  "}\n";
if (!bundle.files[sessionTestPath].includes(reportMarker)) {
  throw new Error('The DUO session test report marker could not be located.');
}
bundle.files[sessionTestPath] = bundle.files[sessionTestPath].replace(reportMarker, diagnosticReport + reportMarker);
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
