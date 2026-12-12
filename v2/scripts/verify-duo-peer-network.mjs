import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { TextEncoder } from 'node:util';
import vm from 'node:vm';

const authUrl = new URL('../../apps/duo/duo-peer-auth.js', import.meta.url);
const transportUrl = new URL('../../apps/duo/duo-peer-transport.js', import.meta.url);
const htmlUrl = new URL('../../duo.html', import.meta.url);
const [authSource, transportSource, duoHtml] = await Promise.all([
  readFile(authUrl, 'utf8'),
  readFile(transportUrl, 'utf8'),
  readFile(htmlUrl, 'utf8'),
]);

const completed = [];
async function test(name, run) {
  await run();
  completed.push(name);
}

function installBrowserGlobal(source, extra = {}) {
  const sandbox = { crypto: webcrypto, TextEncoder, Uint8Array, setTimeout, clearTimeout, ...extra };
  vm.runInNewContext(source, sandbox, { filename: 'legacy-duo-network-module.js' });
  return sandbox;
}

function createManualScheduler() {
  let nextId = 0;
  const pending = new Map();
  return {
    pending,
    setTimeout(callback, delay) {
      const id = ++nextId;
      pending.set(id, { callback, delay });
      return id;
    },
    clearTimeout(id) {
      pending.delete(id);
    },
  };
}

function sri(source, algorithm) {
  return algorithm + '-' + createHash(algorithm).update(source, 'utf8').digest('base64');
}

await test('legacy auth and transport integrity pins match exact committed bytes', async () => {
  const authTag = duoHtml.match(/<script\b[^>]*src="apps\/duo\/duo-peer-auth\.js"[^>]*>/i)?.[0];
  const transportTag = duoHtml.match(/<script\b[^>]*src="apps\/duo\/duo-peer-transport\.js"[^>]*>/i)?.[0];
  assert.ok(authTag, 'DUO must load its local peer-auth module.');
  assert.ok(transportTag, 'DUO must load its local peer-transport module.');
  assert.equal(authTag.match(/\bintegrity="([^"]+)"/)?.[1], sri(authSource, 'sha384'));
  assert.equal(transportTag.match(/\bintegrity="([^"]+)"/)?.[1], sri(transportSource, 'sha384'));
});

await test('PeerJS remains opt-in and absent from startup script resources', async () => {
  const scriptTags = duoHtml.match(/<script\b[^>]*>/gi) ?? [];
  assert.equal(scriptTags.some(tag => /\bsrc=["'][^"']*peerjs/i.test(tag)), false,
    'The third-party PeerJS library must not be fetched during offline startup.');
  assert.match(duoHtml, /peerjs@1\.5\.5/i);
  assert.match(duoHtml, /connect-src[^>]*https:\/\/0\.peerjs\.com[^>]*wss:\/\/0\.peerjs\.com/i);
  assert.ok(duoHtml.includes("let playMode=profile.mode==='local'?'local':'bot'"));
});

await test('invite secrets are stable per normalized username in session storage', async () => {
  const values = new Map();
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
  };
  const sandbox = installBrowserGlobal(authSource, { sessionStorage: storage });
  const auth = sandbox.CurioidDuoPeerAuth;
  assert.equal(auth.protocol, 13);
  const first = auth.ensureInviteSecret(' Alice ', storage);
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(auth.ensureInviteSecret('alice', storage), first);
  assert.equal(values.get('curioid-duo-invite-v1:alice'), first);
  assert.equal(auth.normalizeName(' A Li ce! '), 'alice');
});

await test('mutual HMAC invite handshake authenticates both peers without transmitting the secret', async () => {
  const auth = installBrowserGlobal(authSource).CurioidDuoPeerAuth;
  const secret = '8a'.repeat(32);
  const alice = auth.createHandshake({ secret, localName: 'alice', remoteName: 'bob' });
  const bob = auth.createHandshake({ secret, localName: 'bob', remoteName: 'alice' });
  const helloAlice = { type: 'hello', ...(await alice.createHello()) };
  const helloBob = { type: 'hello', ...(await bob.createHello()) };
  assert.equal(JSON.stringify(helloAlice).includes(secret), false);
  assert.equal(JSON.stringify(helloBob).includes(secret), false);
  const ackAlice = { type: 'helloAck', ...(await alice.receiveHello(helloBob)) };
  const ackBob = { type: 'helloAck', ...(await bob.receiveHello(helloAlice)) };
  assert.equal(JSON.stringify(ackAlice).includes(secret), false);
  assert.equal(JSON.stringify(ackBob).includes(secret), false);
  assert.equal(await alice.receiveHelloAck(ackBob), true);
  assert.equal(await bob.receiveHelloAck(ackAlice), true);
  assert.equal(alice.isAuthenticated(), true);
  assert.equal(bob.isAuthenticated(), true);
});

await test('wrong invite codes, altered nonces, and malformed identities are rejected', async () => {
  const auth = installBrowserGlobal(authSource).CurioidDuoPeerAuth;
  const alice = auth.createHandshake({ secret: '11'.repeat(32), localName: 'alice', remoteName: 'bob' });
  const wrongBob = auth.createHandshake({ secret: '22'.repeat(32), localName: 'bob', remoteName: 'alice' });
  await alice.createHello();
  const helloBob = { type: 'hello', ...(await wrongBob.createHello()) };
  await assert.rejects(() => alice.receiveHello(helloBob), /invite code does not verify/i);

  const first = auth.createHandshake({ secret: '33'.repeat(32), localName: 'alice', remoteName: 'bob' });
  const peer = auth.createHandshake({ secret: '33'.repeat(32), localName: 'bob', remoteName: 'alice' });
  await first.createHello();
  const peerHello = { type: 'hello', ...(await peer.createHello()) };
  await first.receiveHello(peerHello);
  await assert.rejects(
    () => first.receiveHello({ ...peerHello, nonce: 'ff'.repeat(16) }),
    /changed its challenge nonce/i,
  );
  assert.throws(() => auth.createHandshake({ secret: 'bad', localName: 'alice', remoteName: 'bob' }), /valid invite code/i);
  assert.throws(() => auth.createHandshake({ secret: '44'.repeat(32), localName: 'same', remoteName: 'same' }), /different valid usernames/i);
});

await test('bounded transport queues immutable messages in FIFO order and drains after backpressure clears', async () => {
  const scheduler = createManualScheduler();
  const sandbox = installBrowserGlobal(transportSource, {
    setTimeout: scheduler.setTimeout,
    clearTimeout: scheduler.clearTimeout,
  });
  const transport = sandbox.CurioidDuoPeerTransport.create();
  const sent = [];
  const connection = { open: true, dataChannel: { bufferedAmount: 300000 }, send(packet) { sent.push(packet); } };
  transport.bind(connection);
  const first = { ch: 'game', seq: 1, state: { score: 4 } };
  assert.equal(transport.send(connection, first), true);
  first.state.score = 999;
  assert.equal(transport.send(connection, { ch: 'game', seq: 2 }), true);
  assert.equal(transport.stats().queuedPackets, 2);
  connection.dataChannel.bufferedAmount = 0;
  assert.equal(transport.flush(), true);
  assert.deepEqual(sent.map(packet => packet.seq), [1, 2]);
  assert.equal(sent[0].state.score, 4);
  assert.equal(transport.stats().queuedPackets, 0);
});

await test('transport retries a transient send failure without changing packet content', async () => {
  const scheduler = createManualScheduler();
  const sandbox = installBrowserGlobal(transportSource, {
    setTimeout: scheduler.setTimeout,
    clearTimeout: scheduler.clearTimeout,
  });
  const transport = sandbox.CurioidDuoPeerTransport.create();
  const sent = [];
  let attempts = 0;
  const connection = {
    open: true,
    dataChannel: { bufferedAmount: 0 },
    send(packet) {
      attempts += 1;
      if (attempts === 1) throw new Error('temporary channel backpressure');
      sent.push(packet);
    },
  };
  transport.bind(connection);
  const packet = { ch: 'game', seq: 7, text: 'keep this exact' };
  assert.equal(transport.send(connection, packet), true);
  packet.text = 'mutated after send';
  assert.equal(transport.stats().queuedPackets, 1);
  assert.equal(transport.flush(), true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].text, 'keep this exact');
  assert.equal(transport.stats().queuedPackets, 0);
});

await test('transport rejects oversize and cyclic packets without corrupting the queue', async () => {
  const transport = installBrowserGlobal(transportSource).CurioidDuoPeerTransport.create({ maxPacketBytes: 128 });
  const sent = [];
  const connection = { open: true, dataChannel: { bufferedAmount: 0 }, send(packet) { sent.push(packet); } };
  transport.bind(connection);
  assert.equal(transport.send(connection, { text: 'x'.repeat(256) }), false);
  const cyclic = {};
  cyclic.self = cyclic;
  assert.equal(transport.send(connection, cyclic), false);
  assert.equal(transport.stats().queuedPackets, 0);
  assert.equal(transport.send(connection, { seq: 1 }), true);
  assert.equal(sent.length, 1);
});

await test('transport isolates replaced peer connections and clears stale queues', async () => {
  const scheduler = createManualScheduler();
  const sandbox = installBrowserGlobal(transportSource, {
    setTimeout: scheduler.setTimeout,
    clearTimeout: scheduler.clearTimeout,
  });
  const transport = sandbox.CurioidDuoPeerTransport.create();
  const oldPeer = { open: true, dataChannel: { bufferedAmount: 300000 }, send() {} };
  const newPeer = { open: true, dataChannel: { bufferedAmount: 0 }, send() {} };
  transport.bind(oldPeer);
  assert.equal(transport.send(oldPeer, { seq: 1 }), true);
  assert.equal(transport.stats().queuedPackets, 1);
  transport.bind(newPeer);
  assert.equal(transport.stats().queuedPackets, 0);
  assert.equal(transport.send(oldPeer, { seq: 2 }), false);
  assert.equal(transport.send(newPeer, { seq: 3 }), true);
  assert.equal(transport.unbind(oldPeer), false);
  assert.equal(transport.unbind(newPeer), true);
});

await test('transport queue limits fail closed with a diagnostic', async () => {
  const scheduler = createManualScheduler();
  const failures = [];
  const sandbox = installBrowserGlobal(transportSource, {
    setTimeout: scheduler.setTimeout,
    clearTimeout: scheduler.clearTimeout,
  });
  const transport = sandbox.CurioidDuoPeerTransport.create({
    maxQueuedPackets: 1,
    maxQueuedBytes: 256,
    onFailure: info => failures.push(info),
  });
  const connection = { open: true, dataChannel: { bufferedAmount: 300000 }, send() {} };
  transport.bind(connection);
  assert.equal(transport.send(connection, { seq: 1 }), true);
  assert.equal(transport.send(connection, { seq: 2 }), false);
  assert.equal(transport.stats().stopped, true);
  assert.equal(failures[0]?.reason, 'queue-limit');
  assert.equal(failures[0]?.droppedPackets, 1);
  assert.equal(transport.stats().queuedPackets, 0);
});

await test('transport expires a stuck queue rather than replaying stale game actions', async () => {
  const scheduler = createManualScheduler();
  const failures = [];
  let now = 100;
  const sandbox = installBrowserGlobal(transportSource, {
    setTimeout: scheduler.setTimeout,
    clearTimeout: scheduler.clearTimeout,
  });
  const transport = sandbox.CurioidDuoPeerTransport.create({
    now: () => now,
    maxQueueAgeMs: 500,
    onFailure: info => failures.push(info),
  });
  const connection = { open: true, dataChannel: { bufferedAmount: 300000 }, send() {} };
  transport.bind(connection);
  assert.equal(transport.send(connection, { seq: 1 }), true);
  now = 600;
  assert.equal(transport.flush(), false);
  assert.equal(transport.stats().stopped, true);
  assert.equal(failures[0]?.reason, 'queue-timeout');
  assert.equal(failures[0]?.droppedPackets, 1);
});

await test('transport byte accounting uses UTF-8 rather than JavaScript character count', async () => {
  const transport = installBrowserGlobal(transportSource).CurioidDuoPeerTransport;
  assert.equal(transport.utf8ByteLength('CURIOID'), 7);
  assert.equal(transport.utf8ByteLength('✨'), 3);
  assert.ok(transport.DEFAULTS.maxPacketBytes < transport.DEFAULTS.maxQueuedBytes);
});

console.log('CURIOID DUO peer-network contract checks passed:', JSON.stringify({
  passed: completed.length,
  total: completed.length,
  checks: completed,
}));
