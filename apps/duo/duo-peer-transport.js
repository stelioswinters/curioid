(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CurioidDuoPeerTransport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULTS = Object.freeze({
    highWaterBytes: 220000,
    maxPacketBytes: 80000,
    maxQueuedBytes: 512000,
    maxQueuedPackets: 128,
    maxQueueAgeMs: 15000,
    retryDelayMs: 80
  });

  function utf8ByteLength(value) {
    const text = String(value);
    if (typeof TextEncoder === 'function') return new TextEncoder().encode(text).byteLength;
    try { return unescape(encodeURIComponent(text)).length; }
    catch { return Infinity; }
  }

  function create(options = {}) {
    const limits = { ...DEFAULTS, ...options };
    const now = typeof options.now === 'function' ? options.now : Date.now;
    const schedule = typeof options.setTimeout === 'function' ? options.setTimeout : setTimeout;
    const cancel = typeof options.clearTimeout === 'function' ? options.clearTimeout : clearTimeout;
    const onFailure = typeof options.onFailure === 'function' ? options.onFailure : () => {};
    let connection = null;
    let generation = 0;
    let queue = [];
    let queuedBytes = 0;
    let timer = null;
    let stopped = false;

    function clearTimer() {
      if (timer !== null) cancel(timer);
      timer = null;
    }

    function clearQueue() {
      queue = [];
      queuedBytes = 0;
    }

    function bind(nextConnection) {
      clearTimer();
      clearQueue();
      connection = nextConnection || null;
      generation += 1;
      stopped = false;
      return generation;
    }

    function unbind(expectedConnection) {
      if (expectedConnection && connection !== expectedConnection) return false;
      clearTimer();
      clearQueue();
      connection = null;
      generation += 1;
      stopped = false;
      return true;
    }

    function fail(reason, error) {
      if (stopped) return;
      stopped = true;
      clearTimer();
      const failedConnection = connection;
      const failedGeneration = generation;
      const packetCount = queue.length;
      const byteCount = queuedBytes;
      clearQueue();
      try {
        onFailure({
          reason,
          error: error ? String(error.message || error) : '',
          connection: failedConnection,
          generation: failedGeneration,
          droppedPackets: packetCount,
          droppedBytes: byteCount
        });
      } catch (_) {}
    }

    function scheduleDrain() {
      if (timer !== null || stopped || !queue.length) return;
      const scheduledGeneration = generation;
      timer = schedule(() => {
        timer = null;
        if (scheduledGeneration !== generation) return;
        flush();
      }, limits.retryDelayMs);
    }

    function sendNow(target, packet) {
      target.send(packet);
    }

    function enqueue(target, serialized, bytes, error) {
      if (queue.length >= limits.maxQueuedPackets || queuedBytes + bytes > limits.maxQueuedBytes) {
        fail('queue-limit', error || new Error('The peer send queue reached its safety limit.'));
        return false;
      }
      // Store immutable serialized bytes, not a caller-owned object. A fresh
      // object is parsed for every send attempt so even a transport adapter
      // that mutates its argument before throwing cannot alter a queued retry.
      queue.push({ connection: target, generation, serialized, bytes, createdAt: now(), error: error || null });
      queuedBytes += bytes;
      scheduleDrain();
      return true;
    }

    function send(target, packet) {
      if (!target || target !== connection || !target.open || stopped) return false;
      let serialized;
      try { serialized = JSON.stringify(packet); }
      catch { return false; }
      if (typeof serialized !== 'string') return false;
      const bytes = utf8ByteLength(serialized);
      if (!Number.isFinite(bytes) || bytes > limits.maxPacketBytes) return false;

      // JSON serialization defines the actual wire value. Parse it back to
      // detach nested references from the caller before immediate delivery.
      // Queued deliveries retain the serialized string and parse a fresh value
      // for each retry, so the sent payload always matches the checked bytes.
      let snapshot;
      try { snapshot = JSON.parse(serialized); }
      catch { return false; }

      // Once a message is queued, all newer messages wait behind it. This keeps
      // game sequence numbers and snapshots in the same FIFO order.
      if (queue.length) return enqueue(target, serialized, bytes);
      const buffered = Number(target.dataChannel?.bufferedAmount || 0);
      if (Number.isFinite(buffered) && buffered > limits.highWaterBytes) {
        return enqueue(target, serialized, bytes);
      }
      try {
        sendNow(target, snapshot);
        return true;
      } catch (error) {
        // A transient send failure is retried in order while the connection is
        // still the same generation. It is never re-targeted at a new peer.
        return enqueue(target, serialized, bytes, error);
      }
    }

    function flush() {
      if (stopped || !connection || !queue.length) return false;
      const target = connection;
      const currentGeneration = generation;
      if (!target.open) {
        if (now() - queue[0].createdAt >= limits.maxQueueAgeMs) {
          fail('queue-timeout', new Error('The peer connection stayed unavailable while messages were queued.'));
        } else scheduleDrain();
        return false;
      }
      if (now() - queue[0].createdAt >= limits.maxQueueAgeMs) {
        fail('queue-timeout', new Error('Peer data-channel backpressure did not clear before the retry deadline.'));
        return false;
      }
      let buffered = Number(target.dataChannel?.bufferedAmount || 0);
      if (Number.isFinite(buffered) && buffered > limits.highWaterBytes) {
        scheduleDrain();
        return false;
      }
      while (queue.length && target === connection && currentGeneration === generation && target.open) {
        const item = queue[0];
        if (item.connection !== target || item.generation !== currentGeneration) {
          fail('stale-queue', new Error('A queued message belonged to a replaced peer connection.'));
          return false;
        }
        try {
          sendNow(target, JSON.parse(item.serialized));
          queue.shift();
          queuedBytes = Math.max(0, queuedBytes - item.bytes);
        } catch (error) {
          item.error = error;
          if (now() - item.createdAt >= limits.maxQueueAgeMs) {
            fail('send-timeout', error);
            return false;
          }
          scheduleDrain();
          return false;
        }
        buffered = Number(target.dataChannel?.bufferedAmount || 0);
        if (Number.isFinite(buffered) && buffered > limits.highWaterBytes) break;
      }
      if (queue.length) scheduleDrain();
      else clearTimer();
      return queue.length === 0;
    }

    function stats() {
      return Object.freeze({
        bound: !!connection,
        stopped,
        queuedPackets: queue.length,
        queuedBytes,
        generation
      });
    }

    return Object.freeze({ bind, unbind, send, flush, stats });
  }

  return Object.freeze({ create, utf8ByteLength, DEFAULTS });
});
