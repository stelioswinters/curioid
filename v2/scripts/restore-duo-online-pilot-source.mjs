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
const waitBlock = [
  '  private waitForAuthenticated(timeoutMs: number): Promise<string | null> {',
  "    if (this.status === 'connected' && this.handshake?.isAuthenticated()) return Promise.resolve(null);",
  '    return new Promise(resolve => {',
  '      let timer: ReturnType<typeof setTimeout> | null = null;',
  '      let settled = false;',
  '      let unsubscribe = () => {};',
  '      const finish = (message?: string) => {',
  '        if (settled) return;',
  '        settled = true;',
  '        if (timer) clearTimeout(timer);',
  '        unsubscribe();',
  '        resolve(message || null);',
  '      };',
  '      queueMicrotask(() => {',
  '        if (settled) return;',
  '        unsubscribe = this.subscribe(state => {',
  "          if (state.status === 'connected' && state.authenticated) finish();",
  "          else if (state.status === 'error' || state.status === 'disconnected' || state.status === 'closed') finish(state.message);",
  '        });',
  '        if (settled) { unsubscribe(); return; }',
  "        timer = setTimeout(() => finish('Secure peer authentication did not complete before the timeout.'), timeoutMs);",
  '      });',
  '    });',
  '  }',
].join('\n');
bundle.files[sessionSourcePath] = sessionSource.slice(0, waitStart) + waitBlock + sessionSource.slice(waitEnd);

let tracedSessionSource = bundle.files[sessionSourcePath];
const receiveHelloGuard =
  "        if (this.connection !== connection || generation !== this.connectionGeneration || !this.handshake) return;";
const receiveHelloPrepared =
  "        if (this.connection !== connection || generation !== this.connectionGeneration || !this.handshake) return;\n" +
  "        const handshake = this.handshake;\n" +
  "        await handshake.createHello();\n" +
  "        if (this.connection !== connection || generation !== this.connectionGeneration || this.handshake !== handshake) return;";
if (tracedSessionSource.includes("await handshake.createHello();")) {
  // The checked restore output already contains this protection.
} else {
  if (!tracedSessionSource.includes(receiveHelloGuard)) {
    throw new Error('The DUO incoming handshake queue could not be located for local-hello ordering.');
  }
  tracedSessionSource = tracedSessionSource.replace(receiveHelloGuard, receiveHelloPrepared);
}
const liveHelloCall = "const ack = await this.handshake.receiveHello(packet);";
const safeHelloCall = "const ack = await handshake.receiveHello(packet);";
const liveAckCall = "await this.handshake.receiveHelloAck(packet);";
const safeAckCall = "await handshake.receiveHelloAck(packet);";
if (tracedSessionSource.includes(liveHelloCall)) tracedSessionSource = tracedSessionSource.replace(liveHelloCall, safeHelloCall);
if (tracedSessionSource.includes(liveAckCall)) tracedSessionSource = tracedSessionSource.replace(liveAckCall, safeAckCall);
const oldHandshakeCatch =
  "      }).catch(error => this.failAuthentication(error instanceof Error ? error.message : 'The invite code could not be verified.'));";
const safeHandshakeCatch =
  "      }).catch(error => {\n" +
  "        const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'\n" +
  "          ? error.message\n" +
  "          : error instanceof Error ? error.message : 'The invite code could not be verified.';\n" +
  "        this.failAuthentication(message);\n" +
  "      });";
if (tracedSessionSource.includes(oldHandshakeCatch)) {
  tracedSessionSource = tracedSessionSource.replace(oldHandshakeCatch, safeHandshakeCatch);
}
if (!tracedSessionSource.includes("await handshake.createHello();") ||
    !tracedSessionSource.includes("await handshake.receiveHello(packet);") ||
    !tracedSessionSource.includes("await handshake.receiveHelloAck(packet);") ||
    tracedSessionSource.includes(oldHandshakeCatch)) {
  throw new Error('The DUO handshake ordering and cross-realm error propagation patch is incomplete.');
}

const pendingFieldMarker = '  private handshakeStartedGeneration = 0;';
const pendingFields = [
  '  private pendingApplicationPackets: Array<{',
  '    packet: Record<string, unknown>;',
  '    connection: DuoPeerConnection;',
  '    generation: number;',
  '    size: number;',
  '  }> = [];',
  '  private pendingApplicationBytes = 0;',
].join('\n') + '\n';
if (!tracedSessionSource.includes(pendingFieldMarker)) {
  throw new Error('The DUO session connection-generation fields could not be located for the bounded pre-authentication packet queue.');
}
if (!tracedSessionSource.includes('private pendingApplicationPackets:')) {
  tracedSessionSource = tracedSessionSource.replace(pendingFieldMarker, pendingFields + pendingFieldMarker);
}

const receiveApplicationTail =
  "    if (!this.handshake?.isAuthenticated()) return;\n" +
  "    if (packet.ch === 'sys') void this.handleSystemPacket(packet);\n" +
  "    else if (packet.ch === 'game') this.handleGamePacket(packet);";
const queueApplicationTail =
  "    if (!this.handshake?.isAuthenticated()) {\n" +
  "      if (this.connection !== connection || generation !== this.connectionGeneration) return;\n" +
  "      const encoded = JSON.stringify(packet);\n" +
  "      const size = encoded ? encoded.length : 0;\n" +
  "      if (!size || size > 65_536 || this.pendingApplicationPackets.length >= 32 || this.pendingApplicationBytes + size > 262_144) {\n" +
  "        this.failAuthentication('The peer sent too much data before secure authentication completed.');\n" +
  "        return;\n" +
  "      }\n" +
  "      this.pendingApplicationPackets.push({ packet, connection, generation, size });\n" +
  "      this.pendingApplicationBytes += size;\n" +
  "      return;\n" +
  "    }\n" +
  "    if (packet.ch === 'sys') void this.handleSystemPacket(packet);\n" +
  "    else if (packet.ch === 'game') this.handleGamePacket(packet);";
if (tracedSessionSource.includes(receiveApplicationTail)) {
  tracedSessionSource = tracedSessionSource.replace(receiveApplicationTail, queueApplicationTail);
} else if (!tracedSessionSource.includes('this.pendingApplicationPackets.push({ packet, connection, generation, size });')) {
  throw new Error('The DUO unauthenticated application-packet path could not be located.');
}

const finishAuthRequest = "    if (this.role === 2 && this.activeMatch) this.requestSnapshot();";
const finishAuthReplay = [
  '    const pendingPackets = this.pendingApplicationPackets.splice(0);',
  '    this.pendingApplicationBytes = 0;',
  '    for (const pending of pendingPackets) {',
  '      if (this.connection !== connection || this.connectionGeneration !== generation || pending.connection !== connection || pending.generation !== generation || !this.handshake?.isAuthenticated()) continue;',
  "      if (pending.packet.ch === 'sys') void this.handleSystemPacket(pending.packet);",
  "      else if (pending.packet.ch === 'game') this.handleGamePacket(pending.packet);",
  '    }',
  finishAuthRequest,
].join('\n');
if (tracedSessionSource.includes(finishAuthRequest)) {
  tracedSessionSource = tracedSessionSource.replace(finishAuthRequest, finishAuthReplay);
} else if (!tracedSessionSource.includes('const pendingPackets = this.pendingApplicationPackets.splice(0);')) {
  throw new Error('The DUO post-authentication packet replay point could not be located.');
}

const closeQueueMarker =
  "    this.handshakeQueue = Promise.resolve();\n" +
  "    this.handshakeStartedGeneration = 0;";
const closeQueueReset =
  "    this.handshakeQueue = Promise.resolve();\n" +
  "    this.pendingApplicationPackets.length = 0;\n" +
  "    this.pendingApplicationBytes = 0;\n" +
  "    this.handshakeStartedGeneration = 0;";
if (tracedSessionSource.includes(closeQueueMarker)) {
  tracedSessionSource = tracedSessionSource.replace(closeQueueMarker, closeQueueReset);
} else if (!tracedSessionSource.includes('this.pendingApplicationPackets.length = 0;')) {
  throw new Error('The DUO disconnect cleanup point could not be located for pending application packets.');
}
if (!tracedSessionSource.includes('this.pendingApplicationBytes + size > 262_144') ||
    !tracedSessionSource.includes('this.pendingApplicationPackets.splice(0)') ||
    !tracedSessionSource.includes('pending.generation !== generation')) {
  throw new Error('The DUO bounded application packet queue and connection-generation replay guard were not fully installed.');
}

bundle.files[sessionSourcePath] = tracedSessionSource;
const outgoingWaitOrder =
  "    this.openOutgoingConnection();\n" +
  "    await this.waitForAuthenticated(20_000);";
const safeOutgoingWaitOrder =
  "    this.openOutgoingConnection();\n" +
  "    const authenticationError = await this.waitForAuthenticated(20_000);\n" +
  "    if (authenticationError) throw new Error(authenticationError);";
const outgoingWaitMatches = bundle.files[sessionSourcePath].split(outgoingWaitOrder).length - 1;
if (outgoingWaitMatches !== 1) throw new Error(`Expected one initial DUO authentication call-order site, found ${outgoingWaitMatches}.`);
bundle.files[sessionSourcePath] = bundle.files[sessionSourcePath].replace(outgoingWaitOrder, safeOutgoingWaitOrder);
const reconnectWaitOrder =
  "      this.openOutgoingConnection();\n" +
  "      await this.waitForAuthenticated(20_000);";
const safeReconnectWaitOrder =
  "      this.openOutgoingConnection();\n" +
  "      const authenticationError = await this.waitForAuthenticated(20_000);\n" +
  "      if (authenticationError) throw new Error(authenticationError);";
const reconnectWaitMatches = bundle.files[sessionSourcePath].split(reconnectWaitOrder).length - 1;
if (reconnectWaitMatches !== 1) throw new Error(`Expected one DUO reconnect authentication call-order site, found ${reconnectWaitMatches}.`);
bundle.files[sessionSourcePath] = bundle.files[sessionSourcePath].replace(reconnectWaitOrder, safeReconnectWaitOrder);
if (bundle.files[sessionSourcePath].split('const authenticationError = await this.waitForAuthenticated(20_000);').length - 1 !== 2) {
  throw new Error('The DUO initial invitation and reconnect paths must propagate waiter errors to their public callers.');
}const finalWaitStart = bundle.files[sessionSourcePath].indexOf('private waitForAuthenticated(');
const finalWaitEnd = bundle.files[sessionSourcePath].indexOf('\n  private withTimeout', finalWaitStart);
const finalWaitBlock = bundle.files[sessionSourcePath].slice(finalWaitStart, finalWaitEnd);
if (!finalWaitBlock.includes('Promise<string | null>') || !finalWaitBlock.includes('resolve(message || null)') || finalWaitBlock.includes('reject(')) {
  throw new Error('The DUO authentication waiter must resolve an optional error instead of rejecting from an event callback.');
}
if (bundle.files[sessionSourcePath].split('const authenticationError = await this.waitForAuthenticated(20_000);').length - 1 !== 2) {
  throw new Error('The DUO invitation and reconnect paths must propagate authentication errors to their public async callers.');
}
const browserTestPath = 'v2/scripts/verify-duo-online-pilot-browser.mjs';
let browserTestSource = bundle.files?.[browserTestPath];
if (typeof browserTestSource !== 'string') throw new Error('The DUO browser test source is missing.');
const outdatedPreviewLauncher =
  "const server = spawn(process.execPath, [path.join(projectRoot, 'node_modules/astro/astro.js'), 'preview', '--host', '127.0.0.1', '--port', '4337'], {\n" +
  "  cwd: projectRoot,\n" +
  "  detached: process.platform !== 'win32',\n" +
  "  stdio: ['ignore', 'pipe', 'pipe'],\n" +
  "});";
const supportedPreviewLauncher =
  "const astroBin = process.platform === 'win32' ? 'node_modules/.bin/astro.cmd' : 'node_modules/.bin/astro';\n" +
  "const server = spawn(astroBin, ['preview', '--host', '127.0.0.1', '--port', '4337'], {\n" +
  "  cwd: projectRoot,\n" +
  "  detached: process.platform !== 'win32',\n" +
  "  shell: process.platform === 'win32',\n" +
  "  stdio: ['ignore', 'pipe', 'pipe'],\n" +
  "});";
if (browserTestSource.includes(outdatedPreviewLauncher)) {
  browserTestSource = browserTestSource.replace(outdatedPreviewLauncher, supportedPreviewLauncher);
}
if (!browserTestSource.includes("node_modules/.bin/astro") ||
    browserTestSource.includes("node_modules/astro/astro.js") ||
    !browserTestSource.includes("spawn(astroBin, ['preview'")) {
  throw new Error('The DUO browser preview launcher must use the installed Astro executable.');
}
browserTestSource = browserTestSource.replace("import path from 'node:path';\n", '');
bundle.files[browserTestPath] = browserTestSource;

const sessionTestPath = 'v2/scripts/verify-duo-session.mjs';
let sessionTestSource = bundle.files?.[sessionTestPath];
if (typeof sessionTestSource !== 'string') {
  throw new Error('The DUO session test source is missing from the source bundle.');
}

const sessionTestSetup = "const authSource = await readFile(new URL('../../apps/duo/duo-peer-auth.js', import.meta.url), 'utf8');\n";
if (!sessionTestSource.includes(sessionTestSetup)) {
  throw new Error('The DUO session test setup could not be located for the lifecycle assertion.');
}
sessionTestSource = sessionTestSource.replace(
  sessionTestSetup,
  sessionTestSetup +
    "const sessionSource = await readFile(new URL('../src/lib/duo-peer-session.ts', import.meta.url), 'utf8');\n" +
    "assert.ok(sessionSource.includes('Promise<string | null>') && sessionSource.includes('resolve(message || null)'), 'The restored DUO session waiter must resolve failures as values before public methods propagate them.');\n" +
    "assert.ok(sessionSource.includes('await handshake.createHello();') && sessionSource.includes('await handshake.receiveHello(packet);'), 'Incoming peer challenges must wait for the local HMAC hello to finish before verification.');\n" +
    "assert.ok(sessionSource.includes('pendingApplicationPackets.push({ packet, connection, generation, size })') && sessionSource.includes('pendingApplicationPackets.splice(0)') && sessionSource.includes('pendingApplicationBytes + size > 262_144'), 'Authenticated peers must replay bounded application packets received while the local handshake is still finishing.');\n",
);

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
if (!sessionTestSource.includes(asynchronousFakeClose)) {
  if (!sessionTestSource.includes(previousFakeClose)) {
    throw new Error('The DUO fake peer close fixture could not be located for asynchronous event delivery.');
  }
  sessionTestSource = sessionTestSource.replace(previousFakeClose, asynchronousFakeClose);
}

const previousNegativeInviteAssertion =
  "  await assert.rejects(() => guest.connectTo('zoe', wrongInvite), /invite|identity|verify|disconnected|timed out/i);\n" +
  "  assert.equal(owner.state.authenticated, false);\n";
const stableNegativeInviteAssertion =
  "  // Attach the rejection observer before the fake peer can deliver its first\n" +
  "  // identity packet. Both close events are asynchronous, matching a browser peer channel.\n" +
  "  const connectionAttempt = guest.connectTo('zoe', wrongInvite);\n" +
  "  const connectionFailure = connectionAttempt.then(\n" +
  "    () => null,\n" +
  "    error => error instanceof Error ? error : new Error(String(error)),\n" +
  "  );\n" +
  "  const failure = await connectionFailure;\n" +
  "  assert.ok(failure, 'A mismatched invite code must never establish a session.');\n" +
  "  assert.match(failure.message, /invite|identity|verify|disconnected|timed out/i);\n" +
  "  assert.equal(owner.state.authenticated, false);\n";
if (sessionTestSource.includes(previousNegativeInviteAssertion)) {
  sessionTestSource = sessionTestSource.replace(previousNegativeInviteAssertion, stableNegativeInviteAssertion);
}

const previousHarness = "const checks = [];\nasync function test(name, fn) { await fn(); checks.push(name); }\n";
const diagnosticHarness =
  "const checks = [];\n" +
  "let activeTest = 'setup';\n" +
  "const pendingUnhandled = new Map();\n" +
  "process.on('unhandledRejection', (reason, promise) => pendingUnhandled.set(promise, { test: activeTest, reason }));\n" +
  "process.on('rejectionHandled', promise => pendingUnhandled.delete(promise));\n" +
  "async function test(name, fn) {\n" +
  "  activeTest = name;\n" +
  "  try { await fn(); checks.push(name); }\n" +
  "  finally { activeTest = ''; }\n" +
  "}\n";
if (!sessionTestSource.includes(diagnosticHarness)) {
  if (!sessionTestSource.includes(previousHarness)) {
    throw new Error('The DUO session test helper could not be located for rejection diagnostics.');
  }
  sessionTestSource = sessionTestSource.replace(previousHarness, diagnosticHarness);
}

const reportMarker = "console.log('CURIOID DUO 2.0 session integration checks passed:', JSON.stringify({ passed: checks.length, total: checks.length, checks }));";
const diagnosticReport =
  "await new Promise(resolve => setImmediate(resolve));\n" +
  "await new Promise(resolve => setImmediate(resolve));\n" +
  "if (pendingUnhandled.size) {\n" +
  "  const details = [...pendingUnhandled.values()].map(item => ({ test: item.test, reason: String(item.reason?.stack || item.reason) }));\n" +
  "  throw new AggregateError(details.map(item => new Error(item.test + ': ' + item.reason)), 'The DUO session suite left unhandled asynchronous rejections.');\n" +
  "}\n";
if (sessionTestSource.includes(reportMarker) && !sessionTestSource.includes(diagnosticReport)) {
  sessionTestSource = sessionTestSource.replace(reportMarker, diagnosticReport + reportMarker);
}


bundle.files[sessionTestPath] = sessionTestSource;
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
