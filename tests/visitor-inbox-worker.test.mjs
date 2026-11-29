import test from 'node:test';
import assert from 'node:assert/strict';
import Worker, { VisitorInbox } from '../cloudflare/visitor-inbox/src/index.mjs';

const ORIGIN = 'https://stelioswinters.com';
const ADMIN = 'curioid-inbox-test-admin-token-0123456789-abcdefgh';
const makeRequest = (path, method = 'GET', body, headers = {}) => new Request('https://chat.stelioswinters.com' + path, {
  method,
  headers: { Origin: ORIGIN, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
  body: body ? JSON.stringify(body) : undefined
});
function makeEnv() {
  const data = new Map();
  const alarms = [];
  const storage = {
    async get(key) { return data.get(key); },
    async put(key, value) { data.set(key, structuredClone(value)); },
    async delete(key) { return data.delete(key); },
    async list(options = {}) {
      const keys = [...data.keys()].filter(key => key.startsWith(options.prefix || ''))
        .filter(key => !options.startAfter || key > options.startAfter).sort();
      return new Map(keys.slice(0, options.limit || 1000).map(key => [key, structuredClone(data.get(key))]));
    },
    async setAlarm(value) { alarms.push(value); },
    async deleteAlarm() { alarms.push(null); },
    // Mirrors the synchronous KV API exposed by SQLite-backed Durable Objects.
    kv: {
      get(key) { const value = data.get(key); return value === undefined ? undefined : structuredClone(value); },
      put(key, value) { data.set(key, structuredClone(value)); },
      delete(key) { return data.delete(key); },
      list(options = {}) {
        const keys = [...data.keys()].filter(key => key.startsWith(options.prefix || ''))
          .filter(key => !options.startAfter || key > options.startAfter).sort();
        return new Map(keys.slice(0, options.limit || 1000).map(key => [key, structuredClone(data.get(key))]));
      }
    }
  };
  const ctx = { storage };
  const durable = new VisitorInbox(ctx, { INBOX_ADMIN_TOKEN: ADMIN });
  return {
    data,
    storage,
    alarms,
    INBOX_ADMIN_TOKEN: ADMIN,
    VISITOR_INBOX: { idFromName: () => 'test-inbox', get: () => ({ fetch: request => durable.fetch(request) }) }
  };
}
const parse = async response => ({ status: response.status, data: await response.json() });

test('health endpoint identifies the asynchronous inbox', async () => {
  const response = await Worker.fetch(makeRequest('/health'), makeEnv());
  const value = await parse(response);
  assert.equal(value.status, 200);
  assert.equal(value.data.service, 'curioid-visitor-inbox');
  assert.equal(response.headers.get('access-control-allow-origin'), ORIGIN);
});

test('rejects unapproved origins', async () => {
  const response = await Worker.fetch(new Request('https://chat.stelioswinters.com/api/tickets', {
    method: 'POST', headers: { Origin: 'https://example.invalid', 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'bug', subject: 'Test', message: 'A sufficiently long test message', clientId: '0123456789abcdef' })
  }), makeEnv());
  assert.equal(response.status, 403);
});

test('submits a private ticket, protects it with a recovery code and returns admin replies', async () => {
  const env = makeEnv();
  const created = await Worker.fetch(makeRequest('/api/tickets', 'POST', {
    type: 'bug', subject: 'Button issue', message: 'The save button does not respond when clicked.', clientId: '0123456789abcdef0123456789abcdef'
  }), env);
  const createdValue = await parse(created);
  assert.equal(createdValue.status, 201);
  const id = createdValue.data.ticketId;
  const token = createdValue.data.recoveryCode;
  assert.match(id, /^[a-f0-9-]{36}$/i);
  assert.ok(token.length >= 40);

  const wrong = await Worker.fetch(makeRequest('/api/tickets/' + id, 'GET', null, { Authorization: 'Bearer ' + 'x'.repeat(48) }), env);
  assert.equal(wrong.status, 404);

  const beforeReply = await Worker.fetch(makeRequest('/api/tickets/' + id, 'GET', null, { Authorization: 'Bearer ' + token }), env);
  const beforeValue = await parse(beforeReply);
  assert.equal(beforeValue.status, 200);
  assert.equal(beforeValue.data.ticket.subject, 'Button issue');
  assert.deepEqual(beforeValue.data.ticket.replies, []);

  const unauthorized = await Worker.fetch(makeRequest('/api/admin/tickets?status=open'), env);
  assert.equal(unauthorized.status, 401);

  const list = await Worker.fetch(makeRequest('/api/admin/tickets?status=open', 'GET', null, { Authorization: 'Bearer ' + ADMIN }), env);
  const listValue = await parse(list);
  assert.equal(listValue.status, 200);
  assert.equal(listValue.data.tickets.length, 1);
  assert.equal(Object.hasOwn(listValue.data.tickets[0], 'tokenHash'), false);

  const reply = await Worker.fetch(makeRequest('/api/admin/tickets/' + id + '/reply', 'POST', { body: 'Thanks for reporting this. I have it on the fix list.' }, { Authorization: 'Bearer ' + ADMIN }), env);
  const replyValue = await parse(reply);
  assert.equal(replyValue.status, 200);
  assert.equal(replyValue.data.ticket.status, 'answered');

  const afterReply = await Worker.fetch(makeRequest('/api/tickets/' + id, 'GET', null, { Authorization: 'Bearer ' + token }), env);
  const afterValue = await parse(afterReply);
  assert.equal(afterValue.data.ticket.replies.length, 1);
  assert.match(afterValue.data.ticket.replies[0].body, /fix list/);
});

test('validates input and applies anonymous session rate limits', async () => {
  const env = makeEnv();
  const tooShort = await Worker.fetch(makeRequest('/api/tickets', 'POST', {
    type: 'bug', subject: 'x', message: 'short', clientId: '0123456789abcdef'
  }), env);
  assert.equal(tooShort.status, 400);
  const body = { type: 'feedback', subject: 'A suggestion', message: 'This is a sufficiently long feedback message.', clientId: '0123456789abcdef0123456789abcdef' };
  const first = await Worker.fetch(makeRequest('/api/tickets', 'POST', body), env);
  assert.equal(first.status, 201);
  const second = await Worker.fetch(makeRequest('/api/tickets', 'POST', body), env);
  assert.equal(second.status, 429);
});

test('simultaneous ticket submissions cannot race the same session counter', async () => {
  const env = makeEnv();
  const body = {
    type: 'feedback',
    subject: 'Concurrent test',
    message: 'Two requests arrive together using the same temporary session identifier.',
    clientId: '0123456789abcdef0123456789abcdef'
  };
  const [first, second] = await Promise.all([
    Worker.fetch(makeRequest('/api/tickets', 'POST', body), env),
    Worker.fetch(makeRequest('/api/tickets', 'POST', body), env)
  ]);
  const statuses = [first.status, second.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [201, 429]);
  assert.equal([...env.data.keys()].filter(key => key.startsWith('ticket:')).length, 1);
  const limit = [...env.data.entries()].find(([key]) => key.startsWith('limit:'))?.[1];
  assert.equal(limit?.count, 1);
  assert.ok(limit?.lastAt > 0);
});

test('fails closed when the synchronous storage capability is unavailable', async () => {
  const env = makeEnv();
  delete env.storage.kv;
  const response = await Worker.fetch(makeRequest('/api/tickets', 'POST', {
    type: 'support',
    subject: 'Storage failure',
    message: 'This request must not be stored in an unavailable environment.',
    clientId: '0123456789abcdef0123456789abcdef'
  }), env);
  assert.equal(response.status, 503);
  assert.match((await parse(response)).data.error, /not submitted/i);
  assert.equal([...env.data.keys()].filter(key => key.startsWith('ticket:')).length, 0);
});

test('answers the CORS preflight without allowing unknown origins', async () => {
  const env = makeEnv();
  const response = await Worker.fetch(new Request('https://chat.stelioswinters.com/api/tickets', {
    method: 'OPTIONS', headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' }
  }), env);
  assert.equal(response.status, 204);
  assert.match(response.headers.get('access-control-allow-headers'), /authorization/i);
});


test('admin can close and reopen tickets without exposing recovery hashes', async () => {
  const env = makeEnv();
  const created = await Worker.fetch(makeRequest('/api/tickets', 'POST', {
    type: 'support', subject: 'Status workflow', message: 'Please help me understand the saved ticket status.', clientId: '0123456789abcdef0123456789abcdef'
  }), env);
  const value = await parse(created);
  const id = value.data.ticketId;
  const token = value.data.recoveryCode;

  const unauthorized = await Worker.fetch(makeRequest('/api/admin/tickets/' + id + '/status', 'POST', { status: 'closed' }), env);
  assert.equal(unauthorized.status, 401);

  const closed = await Worker.fetch(makeRequest('/api/admin/tickets/' + id + '/status', 'POST', { status: 'closed' }, { Authorization: 'Bearer ' + ADMIN }), env);
  const closedValue = await parse(closed);
  assert.equal(closedValue.status, 200);
  assert.equal(closedValue.data.ticket.status, 'closed');
  assert.equal(Object.hasOwn(closedValue.data.ticket, 'tokenHash'), false);

  const visitorClosed = await Worker.fetch(makeRequest('/api/tickets/' + id, 'GET', null, { Authorization: 'Bearer ' + token }), env);
  assert.equal((await parse(visitorClosed)).data.ticket.status, 'closed');

  const invalid = await Worker.fetch(makeRequest('/api/admin/tickets/' + id + '/status', 'POST', { status: 'deleted' }, { Authorization: 'Bearer ' + ADMIN }), env);
  assert.equal(invalid.status, 400);

  const reopened = await Worker.fetch(makeRequest('/api/admin/tickets/' + id + '/status', 'POST', { status: 'open' }, { Authorization: 'Bearer ' + ADMIN }), env);
  assert.equal((await parse(reopened)).data.ticket.status, 'open');
});
