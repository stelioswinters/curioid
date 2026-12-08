'use strict';

const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { webcrypto } = require('node:crypto');
const vm = require('node:vm');
const { test } = require('node:test');
const path = require('node:path');

const sourcePath = path.resolve(__dirname, '../../duo-peer-auth.js');
const duoPath = path.resolve(__dirname, '../../duo.html');
const sourcePromise = readFile(sourcePath, 'utf8');
const duoSourcePromise = readFile(duoPath, 'utf8');

function createAuthContext() {
  const values = new Map();
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
  const context = { crypto: webcrypto, TextEncoder, sessionStorage: storage };
  context.globalThis = context;
  vm.createContext(context);
  return sourcePromise.then(source => {
    vm.runInContext(source, context, { filename: 'duo-peer-auth.js' });
    return { api: context.CurioidDuoPeerAuth, storage, values };
  });
}

function helloPacket(message) { return { type: 'hello', ...message }; }
function ackPacket(message) { return { type: 'helloAck', ...message }; }

async function completeMutualHandshake(secret = 'a'.repeat(64)) {
  const aContext = await createAuthContext();
  const bContext = await createAuthContext();
  const a = aContext.api.createHandshake({ secret, localName: 'alpha', remoteName: 'bravo' });
  const b = bContext.api.createHandshake({ secret, localName: 'bravo', remoteName: 'alpha' });
  const [helloA, helloB] = await Promise.all([a.createHello(), b.createHello()]);
  const [ackA, ackB] = await Promise.all([
    a.receiveHello(helloPacket(helloB)),
    b.receiveHello(helloPacket(helloA))
  ]);
  const [aReady, bReady] = await Promise.all([
    a.receiveHelloAck(ackPacket(ackB)),
    b.receiveHelloAck(ackPacket(ackA))
  ]);
  return { a, b, helloA, helloB, ackA, ackB, aReady, bReady };
}

test('creates a cryptographically random 256-bit invite secret', async () => {
  const { api } = await createAuthContext();
  const first = api.createInviteSecret();
  const second = api.createInviteSecret();
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.match(second, /^[a-f0-9]{64}$/);
  assert.notEqual(first, second);
});

test('scopes an invite secret to the username and browser-tab session', async () => {
  const { api, storage } = await createAuthContext();
  const first = api.ensureInviteSecret('Player-One', storage);
  assert.equal(first, api.ensureInviteSecret('player-one', storage));
  const otherName = api.ensureInviteSecret('player-two', storage);
  assert.notEqual(first, otherName);
  assert.equal(storage.getItem('curioid-duo-invite-v1:player-one'), first);
  assert.equal(storage.getItem('curioid-duo-invite-v1:player-two'), otherName);
});

test('falls back to tab-memory storage without weakening randomness', async () => {
  const { api } = await createAuthContext();
  const secret = api.ensureInviteSecret('player-one', null);
  assert.match(secret, /^[a-f0-9]{64}$/);
  assert.equal(api.ensureInviteSecret('player-one', null), secret);
});

test('completes mutual HMAC proof and safely handles exact retries after secret release', async () => {
  const result = await completeMutualHandshake();
  assert.equal(result.aReady, true);
  assert.equal(result.bReady, true);
  assert.equal(result.a.isAuthenticated(), true);
  assert.equal(result.b.isAuthenticated(), true);
  assert.deepEqual(await result.a.receiveHello(helloPacket(result.helloB)), result.ackA);
  assert.equal(await result.a.receiveHelloAck(ackPacket(result.ackB)), true);
  await assert.rejects(
    () => result.a.receiveHello(helloPacket({ ...result.helloB, proof: '0'.repeat(64) })),
    /different identity challenge/i
  );
  await assert.rejects(
    () => result.a.receiveHelloAck(ackPacket({ ...result.ackB, proof: '0'.repeat(64) })),
    /different acknowledgement/i
  );
});

test('transmits only nonces and HMAC proofs, never the invite secret', async () => {
  const secret = 'b'.repeat(64);
  const result = await completeMutualHandshake(secret);
  for (const packet of [result.helloA, result.helloB, result.ackA, result.ackB]) {
    assert.equal(JSON.stringify(packet).includes(secret), false);
    assert.match(packet.proof, /^[a-f0-9]{64}$/);
    assert.equal(packet.protocol, 13);
  }
  assert.ok(result.helloA.nonce);
  assert.ok(result.ackA.echo);
});

test('rejects a username squatter that does not know the invite secret', async () => {
  const honestSecret = 'c'.repeat(64);
  const attackerSecret = 'd'.repeat(64);
  const honest = await createAuthContext();
  const attacker = await createAuthContext();
  const caller = honest.api.createHandshake({ secret: honestSecret, localName: 'alice', remoteName: 'bob' });
  const squatter = attacker.api.createHandshake({ secret: attackerSecret, localName: 'bob', remoteName: 'alice' });
  await caller.createHello();
  const hello = await squatter.createHello();
  await assert.rejects(() => caller.receiveHello(helloPacket(hello)), /invite code/i);
  assert.equal(caller.isAuthenticated(), false);
  assert.equal(squatter.isAuthenticated(), false);
});

test('rejects replayed acknowledgements from a previous connection', async () => {
  const secret = 'e'.repeat(64);
  const oldLocalContext = await createAuthContext();
  const oldPeerContext = await createAuthContext();
  const oldLocal = oldLocalContext.api.createHandshake({ secret, localName: 'alpha', remoteName: 'bravo' });
  const oldPeer = oldPeerContext.api.createHandshake({ secret, localName: 'bravo', remoteName: 'alpha' });
  const [oldLocalHello, oldPeerHello] = await Promise.all([oldLocal.createHello(), oldPeer.createHello()]);
  const [, replayableOldAck] = await Promise.all([
    oldLocal.receiveHello(helloPacket(oldPeerHello)),
    oldPeer.receiveHello(helloPacket(oldLocalHello))
  ]);

  const newLocalContext = await createAuthContext();
  const newPeerContext = await createAuthContext();
  const newLocal = newLocalContext.api.createHandshake({ secret, localName: 'alpha', remoteName: 'bravo' });
  const newPeer = newPeerContext.api.createHandshake({ secret, localName: 'bravo', remoteName: 'alpha' });
  const [newLocalHello, newPeerHello] = await Promise.all([newLocal.createHello(), newPeer.createHello()]);
  await Promise.all([
    newLocal.receiveHello(helloPacket(newPeerHello)),
    newPeer.receiveHello(helloPacket(newLocalHello))
  ]);

  await assert.rejects(
    () => newLocal.receiveHelloAck(ackPacket(replayableOldAck)),
    /does not match this connection/i
  );
  assert.equal(newLocal.isAuthenticated(), false);
});
test('rejects messages from a different username or target', async () => {
  const { api } = await createAuthContext();
  const handshake = api.createHandshake({ secret: 'f'.repeat(64), localName: 'alpha', remoteName: 'bravo' });
  await handshake.createHello();
  await assert.rejects(() => handshake.receiveHello({
    type: 'hello', protocol: 13, name: 'mallory', nonce: '1'.repeat(32), proof: '0'.repeat(64)
  }), /malformed|incompatible/i);
});

test('rejects malformed or outdated protocol messages', async () => {
  const { api } = await createAuthContext();
  const handshake = api.createHandshake({ secret: '1'.repeat(64), localName: 'alpha', remoteName: 'bravo' });
  await handshake.createHello();
  await assert.rejects(() => handshake.receiveHello({
    type: 'hello', protocol: 12, name: 'bravo', nonce: '1'.repeat(32), proof: '0'.repeat(64)
  }), /malformed|incompatible/i);
  await assert.rejects(() => handshake.receiveHello({
    type: 'hello', protocol: 13, name: 'bravo', nonce: 'bad', proof: '0'.repeat(64)
  }), /malformed|incompatible/i);
});

test('does not authenticate until both the peer challenge and acknowledgement verify', async () => {
  const { api } = await createAuthContext();
  const handshake = api.createHandshake({ secret: '2'.repeat(64), localName: 'alpha', remoteName: 'bravo' });
  await handshake.createHello();
  assert.equal(handshake.isAuthenticated(), false);
  await assert.rejects(() => handshake.receiveHelloAck({
    type: 'helloAck', protocol: 13, name: 'bravo', echo: '0'.repeat(32), nonce: '1'.repeat(32), proof: '0'.repeat(64)
  }), /before its identity challenge/i);
  assert.equal(handshake.isAuthenticated(), false);
});

test('rejects an incorrect acknowledgement proof', async () => {
  const { api } = await createAuthContext();
  const secret = '3'.repeat(64);
  const local = api.createHandshake({ secret, localName: 'alpha', remoteName: 'bravo' });
  const remote = api.createHandshake({ secret, localName: 'bravo', remoteName: 'alpha' });
  const [helloLocal, helloRemote] = await Promise.all([local.createHello(), remote.createHello()]);
  const [, ackRemote] = await Promise.all([
    local.receiveHello(helloPacket(helloRemote)),
    remote.receiveHello(helloPacket(helloLocal))
  ]);
  await assert.rejects(() => local.receiveHelloAck({
    ...ackPacket(ackRemote),
    proof: '0'.repeat(64)
  }), /could not prove|does not match/i);
  assert.equal(local.isAuthenticated(), false);
});

test('rejects system state-control packets until peer identity has authenticated', async () => {
  const duoSource = await duoSourcePromise;
  const handlerStart = duoSource.indexOf('function handlePacket(p)');
  assert.ok(handlerStart >= 0, 'DUO packet handler is present.');
  const handlerEnd = duoSource.indexOf('\nfunction ', handlerStart + 20);
  const handler = duoSource.slice(handlerStart, handlerEnd > handlerStart ? handlerEnd : undefined);
  const authGate = handler.indexOf("if(!net.hello&&!['hello','helloAck','incompatible'].includes(p.type))return;");
  const matchFinish = handler.indexOf("if(p.type==='matchFinish')");
  const launch = handler.indexOf("if(p.type==='launch')");
  assert.ok(authGate >= 0 && matchFinish > authGate && launch > authGate,
    'The peer authentication gate must precede matchFinish and launch handling.');
  const sendStart = duoSource.indexOf('function sendPacket(packet)');
  const sendEnd = duoSource.indexOf('\nfunction ', sendStart + 20);
  const sendHandler = duoSource.slice(sendStart, sendEnd > sendStart ? sendEnd : undefined);
  assert.ok(sendHandler.includes("if(!isHandshake&&!net.hello)"),
    'Outgoing game/system packets must be blocked before mutual authentication.');
});
