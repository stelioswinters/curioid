'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const transport = require('../../duo-peer-transport.js');

function harness(options = {}) {
  let time = 1000;
  const timers = [];
  const failures = [];
  const sender = transport.create({
    now: () => time,
    setTimeout: (fn, delay) => { const item = { fn, at: time + delay, cleared: false }; timers.push(item); return item; },
    clearTimeout: item => { if (item) item.cleared = true; },
    onFailure: info => failures.push(info),
    ...options
  });
  return {
    sender, failures,
    advance(ms) {
      time += ms;
      let guard = 0;
      while (guard++ < 100) {
        const due = timers.find(item => !item.cleared && item.at <= time);
        if (!due) break;
        due.cleared = true;
        due.fn();
      }
    },
    now: () => time
  };
}

function connection({ bufferedAmount = 0, throwCount = 0 } = {}) {
  return {
    open: true,
    dataChannel: { bufferedAmount },
    sent: [],
    throwCount,
    send(packet) {
      if (this.throwCount > 0) { this.throwCount--; throw new Error('temporary send failure'); }
      this.sent.push(packet);
      this.dataChannel.bufferedAmount = Math.max(0, this.dataChannel.bufferdAmount - 160000);
    }
  };
}

test('UTF-8 byte limit counts multibyte and surrogate-pair characters accurately', () => {
  assert.equal(transport.utf8ByteLength('abc'), 3);
  assert.equal(transport.utf8ByteLength('é'), 2);
  assert.equal(transport.utf8ByteLength('😀 '), 4);
});

test('backpressure queues packets and flushes them in strict FIFO order', () => {
  const h = harness();
  const conn = connection({ bufferedAmount: 400000 });
  h.sender.bind(conn);
  assert.equal(h.sender.send(conn, { seq: 1 }), true);
  assert.equal(h.sender.send(conn, { seq: 2 }), true);
  assert.deepEqual(conn.sent, []);
  assert.equal(h.sender.stats().queuedPackets, 2);
  conn.dataChannel.bufferedAmount = 0;
  h.sender.flush();
  assert.deepEqual(conn.sent, [{ seq: 1 }, { seq: 2 }]);
  assert.equal(h.sender.stats().queuedPackets, 0);
});

test('a transient send exception is queued and retried without losing order', () => {
  const h = harness();
  const conn = connection({ throwCount: 1 });
  h.sender.bind(conn);
  assert.equal(h.sender.send(conn, { seq: 1 }), true);
  assert.equal(h.sender.send(conn, { seq: 2 }), true);
  assert.deepEqual(conn.sent, []);
  h.advance(80);
  assert.deepEqual(conn.sent, [{ seq: 1 }, { seq: 2 }]);
});

test('queued payload is detached from caller mutations and stays within the measured byte cap', () => {
  const h = harness({ maxQueuedBytes: 512000 });
  const conn = connection({ bufferedAmount: 400000 });
  h.sender.bind(conn);
  const payload = { seq: 1, nested: { text: 'safe' }, items: [1, 2, 3] };
  const acceptedBytes = transport.utf8ByteLength(JSON.stringify(payload));

  assert.equal(h.sender.send(conn, payload), true);
  assert.equal(h.sender.stats().queuedBytes, acceptedBytes);

  // Mutate every level that a shallow copy would leave shared, and grow the
  // object well beyond the packet and queue limits after acceptance.
  payload.seq = 999;
  payload.nested.text = 'x'.repeat(100000);
  payload.items.push('x'.repeat(100000));

  assert.equal(h.sender.stats().queuedBytes, acceptedBytes);
  conn.dataChannel.bufferedAmount = 0;
  h.sender.flush();
  assert.deepEqual(conn.sent, [{ seq: 1, nested: { text: 'safe' }, items: [1, 2, 3] }]);
  assert.ok(transport.utf8ByteLength(JSON.stringify(conn.sent[0])) <= transport.DEFAULTS.maxPacketBytes);
  assert.equal(h.sender.stats().queuedBytes, 0);
});

test('immediate delivery uses a detached JSON snapshot too', () => {
  const h = harness();
  const conn = connection();
  h.sender.bind(conn);
  const payload = { nested: { value: 'before' } };

  assert.equal(h.sender.send(conn, payload), true);
  payload.nested.value = 'after';
  assert.deepEqual(conn.sent, [{ nested: { value: 'before' } }]);
});

test('a mutating send adapter cannot corrupt the immutable queued retry payload', () => {
  const h = harness();
  const conn = connection({ throwCount: 1 });
  const attempts = [];
  conn.send = function (packet) {
    attempts.push(packet);
    if (this.throwCount > 0) {
      this.throwCount--;
      packet.nested.value = 'adapter-mutated';
      throw new Error('temporary send failure after mutation');
    }
    this.sent.push(packet);
  };
  h.sender.bind(conn);
  const original = { nested: { value: 'original' } };

  assert.equal(h.sender.send(conn, original), true);
  assert.equal(original.nested.value, 'original');
  assert.equal(h.sender.stats().queuedPackets, 1);
  h.advance(80);

  assert.equal(attempts.length, 2);
  assert.notEqual(attempts[0], attempts[1]);
  assert.deepEqual(conn.sent, [{ nested: { value: 'original' } }]);
  assert.equal(h.sender.stats().queuedPackets, 0);
});

test('queued packets are discarded when a connection is replaced and never sent to the replacement', () => {
  const h = harness();
  const oldConn = connection({ bufferedAmount: 400000 });
  const newConn = connection();
  h.sender.bind(oldConn);
  assert.equal(h.sender.send(oldConn, { secret: 'old-match' }), true);
  h.sender.bind(newConn);
  h.sender.flush();
  assert.deepEqual(oldConn.sent, []);
  assert.deepEqual(newConn.sent, []);
  assert.equal(h.sender.send(oldConn, { stale: true }), false);
  assert.equal(h.sender.stats().queuedPackets, 0);
});

test('queue packet and byte caps fail closed with one explicit failure signal', () => {
  const h = harness({ maxQueuedPackets: 2, maxQueuedBytes: 100 });
  const conn = connection({ bufferedAmount: 400000 });
  h.sender.bind(conn);
  assert.equal(h.sender.send(conn, { n: 1 }), true);
  assert.equal(h.sender.send(conn, { n: 2 }), true);
  assert.equal(h.sender.send(conn, { n: 3 }), false);
  assert.equal(h.failures.length, 1);
  assert.equal(h.failures[0].reason, 'queue-limit');
  assert.equal(h.sender.send(conn, { n: 4 }), false);
});

test('a queue that remains blocked past its deadline fails explicitly', () => {
  const h = harness({ maxQueueAgeMs: 500 });
  const conn = connection({ bufferedAmount: 400000 });
  h.sender.bind(conn);
  assert.equal(h.sender.send(conn, { seq: 7 }), true);
  h.advance(560);
  assert.equal(h.failures.length, 1);
  assert.equal(h.failures[0].reason, 'queue-timeout');
  assert.equal(h.sender.stats().queuedPackets, 0);
});

test('unbinding the exact connection clears pending messages; stale unbind cannot clear a newer peer', () => {
  const h = harness();
  const first = connection({ bufferedAmount: 400000 });
  const second = connection();
  h.sender.bind(first);
  h.sender.send(first, { seq: 1 });
  h.sender.bind(second);
  assert.equal(h.sender.unbind(first), false);
  assert.equal(h.sender.stats().bound, true);
  assert.equal(h.sender.stats().queuedPackets, 0);
  assert.equal(h.sender.unbind(second), true);
  assert.equal(h.sender.stats().bound, false);
});
