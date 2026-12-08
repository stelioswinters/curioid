/* CURIOID DUO peer identity proof. No invite secret is transmitted over PeerJS. */
(function installCurioidDuoPeerAuth(root) {
  'use strict';

  const PROTOCOL = 13;
  const SECRET_BYTES = 32;
  const NONCE_BYTES = 16;
  const SECRET_PREFIX = 'curioid-duo-invite-v1:';
  const encoder = new TextEncoder();
  const memorySecrets = new Map();

  function normalizeName(value) {
    return String(value || '').trim().toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .replace(/^[-_]+|[-_]+$/g, '')
      .slice(0, 20);
  }

  function toHex(bytes) {
    return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  }

  function fromHex(value) {
    if (typeof value !== 'string' || value.length % 2 || !/^[a-f0-9]+$/i.test(value)) {
      throw new TypeError('Invalid hexadecimal data.');
    }
    const bytes = new Uint8Array(value.length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
    return bytes;
  }

  function isInviteSecret(value) {
    return typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value);
  }

  function randomHex(byteCount) {
    const cryptoApi = root.crypto;
    if (!cryptoApi || typeof cryptoApi.getRandomValues !== 'function') {
      throw new Error('This browser does not provide a secure random generator.');
    }
    const bytes = new Uint8Array(byteCount);
    cryptoApi.getRandomValues(bytes);
    return toHex(bytes);
  }

  function ensureInviteSecret(username, storage) {
    if (arguments.length < 2) { try { storage = root.sessionStorage; } catch (_) { storage = null; } }
    const name = normalizeName(username);
    if (!name) throw new TypeError('A valid DUO username is required.');
    const key = SECRET_PREFIX + name;
    let stored = memorySecrets.get(key) || '';
    try {
      const candidate = storage?.getItem(key);
      if (isInviteSecret(candidate)) stored = candidate.toLowerCase();
    } catch (_) {
      // Session storage may be blocked. Keep the key in this tab's memory only.
    }
    if (isInviteSecret(stored)) {
      memorySecrets.set(key, stored);
      return stored;
    }
    const created = randomHex(SECRET_BYTES);
    memorySecrets.set(key, created);
    try { storage?.setItem(key, created); } catch (_) {}
    return created;
  }

  async function importHmacKey(secret) {
    if (!isInviteSecret(secret)) throw new TypeError('The invite code must contain 64 hexadecimal characters.');
    const subtle = root.crypto?.subtle;
    if (!subtle || typeof subtle.importKey !== 'function') {
      throw new Error('Secure peer verification is unavailable in this browser.');
    }
    return subtle.importKey('raw', fromHex(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  }

  function canonicalMessage(kind, sender, receiver, firstNonce, secondNonce = '') {
    return encoder.encode([
      'CURIOID-DUO-PEER-AUTH',
      String(PROTOCOL),
      kind,
      sender,
      receiver,
      firstNonce,
      secondNonce
    ].join('\u0000'));
  }

  async function createMac(secret, message) {
    const key = await importHmacKey(secret);
    const signature = await root.crypto.subtle.sign('HMAC', key, message);
    return toHex(new Uint8Array(signature));
  }

  async function verifyMac(secret, message, proof) {
    if (typeof proof !== 'string' || !/^[a-f0-9]{64}$/i.test(proof)) return false;
    const key = await importHmacKey(secret);
    return root.crypto.subtle.verify('HMAC', key, fromHex(proof), message);
  }

  function createHandshake({ secret, localName, remoteName }) {
    const local = normalizeName(localName);
    const remote = normalizeName(remoteName);
    if (!isInviteSecret(secret)) throw new TypeError('A valid invite code is required.');
    if (!local || !remote || local === remote) throw new TypeError('Two different valid usernames are required.');
    const localNonce = randomHex(NONCE_BYTES);
    let remoteNonce = '';
    let helloCreated = false;
    let helloVerified = false;
    let ackSent = false;
    let ackVerified = false;
    let cachedHello = null;
    let cachedAck = null;
    let remoteHelloProof = '';
    let verifiedAck = null;

    async function createHello() {
      if (cachedHello) return { ...cachedHello };
      const proof = await createMac(secret, canonicalMessage('HELLO', local, remote, localNonce));
      cachedHello = Object.freeze({ protocol: PROTOCOL, name: local, nonce: localNonce, proof });
      helloCreated = true;
      return { ...cachedHello };
    }

    async function receiveHello(packet) {
      if (!helloCreated) throw new Error('The local handshake has not started.');
      if (!packet || packet.type !== 'hello' || packet.protocol !== PROTOCOL ||
          normalizeName(packet.name) !== remote || !/^[a-f0-9]{32}$/i.test(packet.nonce || '')) {
        throw new Error('The peer identity challenge is malformed or incompatible.');
      }
      const nonce = packet.nonce.toLowerCase();
      if (remoteNonce && remoteNonce !== nonce) throw new Error('The peer changed its challenge nonce.');
      if (helloVerified) {
        if (packet.proof !== remoteHelloProof || !cachedAck) throw new Error('The peer repeated a different identity challenge.');
        return { ...cachedAck };
      }
      const valid = await verifyMac(secret, canonicalMessage('HELLO', remote, local, nonce), packet.proof);
      if (!valid) throw new Error('The invite code does not verify this peer identity.');
      remoteNonce = nonce;
      remoteHelloProof = packet.proof;
      helloVerified = true;
      if (cachedAck) return { ...cachedAck };
      const proof = await createMac(secret, canonicalMessage('ACK', local, remote, remoteNonce, localNonce));
      cachedAck = Object.freeze({ protocol: PROTOCOL, name: local, echo: remoteNonce, nonce: localNonce, proof });
      ackSent = true;
      return { ...cachedAck };
    }

    async function receiveHelloAck(packet) {
      if (!helloCreated || !helloVerified || !ackSent || !remoteNonce) {
        throw new Error('The peer acknowledgement arrived before its identity challenge was verified.');
      }
      if (!packet || packet.type !== 'helloAck' || packet.protocol !== PROTOCOL ||
          normalizeName(packet.name) !== remote ||
          String(packet.echo || '').toLowerCase() !== localNonce ||
          String(packet.nonce || '').toLowerCase() !== remoteNonce) {
        throw new Error('The peer acknowledgement does not match this connection.');
      }
      if (ackVerified) {
        if (packet.proof !== verifiedAck) throw new Error('The peer repeated a different acknowledgement.');
        return true;
      }
      const valid = await verifyMac(secret, canonicalMessage('ACK', remote, local, localNonce, remoteNonce), packet.proof);
      if (!valid) throw new Error('The peer could not prove possession of the invite code.');
      ackVerified = true;
      verifiedAck = packet.proof;
      secret = '';
      return true;
    }

    return Object.freeze({
      createHello,
      receiveHello,
      receiveHelloAck,
      isAuthenticated: () => helloVerified && ackSent && ackVerified,
      getState: () => Object.freeze({
        helloCreated,
        helloVerified,
        ackSent,
        ackVerified,
        authenticated: helloVerified && ackSent && ackVerified
      })
    });
  }

  const api = Object.freeze({
    protocol: PROTOCOL,
    normalizeName,
    isInviteSecret,
    createInviteSecret: () => randomHex(SECRET_BYTES),
    ensureInviteSecret,
    createHandshake
  });

  Object.defineProperty(root, 'CurioidDuoPeerAuth', {
    configurable: false,
    enumerable: false,
    writable: false,
    value: api
  });
})(globalThis);
