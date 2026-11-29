const ALLOWED_ORIGINS = new Set([
  'https://stelioswinters.com',
  'https://www.stelioswinters.com'
]);
const RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_TICKETS_PER_SESSION = 5;
const MIN_SUBMISSION_GAP_MS = 20000;
const MAX_SUBJECT = 80;
const MAX_MESSAGE = 3000;
const MAX_REPLY = 2000;
const MAX_REPLIES = 40;

const json = (data, status = 200, origin = '') => {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Vary': 'Origin'
  };
  if (ALLOWED_ORIGINS.has(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return new Response(JSON.stringify(data), { status, headers });
};
const error = (message, status, origin) => json({ error: message }, status, origin);
const clean = (value, limit) => Array.from(String(value || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').normalize('NFC').trim()).slice(0, limit).join('');
const base64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const randomCode = () => {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64url(bytes);
};
const digest = async value => base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
const bearer = request => {
  const match = /^Bearer\s+(.+)$/i.exec(request.headers.get('Authorization') || '');
  return match?.[1] || '';
};
const constantTimeEqual = (left, right) => {
  const a = new TextEncoder().encode(String(left));
  const b = new TextEncoder().encode(String(right));
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) diff |= (a[i] || 0) ^ (b[i] || 0);
  return diff === 0;
};
const publicTicket = ticket => ({
  id: ticket.id,
  type: ticket.type,
  subject: ticket.subject,
  message: ticket.message,
  status: ticket.status,
  createdAt: ticket.createdAt,
  updatedAt: ticket.updatedAt,
  replies: Array.isArray(ticket.replies) ? ticket.replies.map(reply => ({ body: reply.body, createdAt: reply.createdAt })) : []
});
const adminTicket = ticket => ({ ...publicTicket(ticket), tokenHash: undefined });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    if (url.pathname === '/health' && request.method === 'GET') {
      return json({ ok: true, service: 'curioid-visitor-inbox', retentionDays: 90 }, 200, origin);
    }
    if (request.method === 'OPTIONS') {
      if (!ALLOWED_ORIGINS.has(origin)) return new Response(null, { status: 403, headers: { 'Cache-Control': 'no-store' } });
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Max-Age': '600',
          'Vary': 'Origin',
          'Cache-Control': 'no-store'
        }
      });
    }
    if (!ALLOWED_ORIGINS.has(origin)) return error('This website origin is not allowed.', 403, origin);
    if (!['GET', 'POST'].includes(request.method)) return error('Method not allowed.', 405, origin);
    if (!url.pathname.startsWith('/api/')) return error('Not found.', 404, origin);

    const id = env.VISITOR_INBOX.idFromName('curioid-visitor-inbox-v1');
    const stub = env.VISITOR_INBOX.get(id);
    const headers = new Headers({ 'Origin': origin });
    const auth = request.headers.get('Authorization');
    if (auth) headers.set('Authorization', auth);
    if (request.headers.has('Content-Type')) headers.set('Content-Type', request.headers.get('Content-Type'));
    let body;
    if (request.method === 'POST') {
      const length = Number(request.headers.get('Content-Length') || 0);
      if (length > 5000) return error('The request is too large.', 413, origin);
      body = await request.text();
      if (body.length > 5000) return error('The request is too large.', 413, origin);
    }
    const internal = new Request('https://inbox.internal' + url.pathname + url.search, {
      method: request.method,
      headers,
      body: body || undefined
    });
    try {
      const response = await stub.fetch(internal);
      const responseHeaders = new Headers(response.headers);
      responseHeaders.set('Access-Control-Allow-Origin', origin);
      responseHeaders.set('Vary', 'Origin');
      responseHeaders.set('Cache-Control', 'no-store');
      return new Response(response.body, { status: response.status, headers: responseHeaders });
    } catch (_) {
      return error('The inbox could not complete that request. Please try again.', 500, origin);
    }
  }
};

export class VisitorInbox {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    const origin = request.headers.get('Origin') || '';
    if (!ALLOWED_ORIGINS.has(origin)) return error('This website origin is not allowed.', 403, origin);
    if (path === '/api/tickets' && request.method === 'POST') return this.createTicket(request, origin);
    if (path === '/api/admin/tickets' && request.method === 'GET') return this.listTickets(request, origin, url);
    const ticketMatch = /^\/api\/tickets\/([a-f0-9-]{36})$/i.exec(path);
    if (ticketMatch && request.method === 'GET') return this.getTicket(request, origin, ticketMatch[1]);
    const replyMatch = /^\/api\/admin\/tickets\/([a-f0-9-]{36})\/reply$/i.exec(path);
    if (replyMatch && request.method === 'POST') return this.addReply(request, origin, replyMatch[1]);
    const statusMatch = /^\/api\/admin\/tickets\/([a-f0-9-]{36})\/status$/i.exec(path);
    if (statusMatch && request.method === 'POST') return this.setTicketStatus(request, origin, statusMatch[1]);
    return error('Not found.', 404, origin);
  }

  async createTicket(request, origin) {
    let data;
    try { data = await request.json(); } catch (_) { return error('A valid JSON message is required.', 400, origin); }
    const type = ['support', 'feedback', 'bug', 'idea'].includes(data.type) ? data.type : '';
    const subject = clean(data.subject, MAX_SUBJECT);
    const message = clean(data.message, MAX_MESSAGE);
    const clientId = String(data.clientId || '');
    if (!type) return error('Choose support, feedback, bug report or idea.', 400, origin);
    if (subject.length < 2) return error('The subject must contain at least 2 characters.', 400, origin);
    if (message.length < 10) return error('The message must contain at least 10 characters.', 400, origin);
    if (!/^[a-f0-9-]{16,64}$/i.test(clientId)) return error('The temporary browser session is invalid. Refresh and try again.', 400, origin);

    const now = Date.now();
    // Complete all asynchronous hashing before the rate-limit read. The
    // SQLite-backed Durable Object exposes synchronous KV methods at
    // ctx.storage.kv; this makes the read/check/ticket-write/counter-write
    // sequence non-interleaving and transactionally grouped.
    const clientHash = await digest(clientId);
    const id = crypto.randomUUID();
    const recoveryCode = randomCode();
    const tokenHash = await digest(recoveryCode);
    const storage = this.ctx.storage.kv;
    if (!storage || typeof storage.get !== 'function' || typeof storage.put !== 'function') {
      return error('The inbox storage service is temporarily unavailable. Your message was not submitted.', 503, origin);
    }
    const limitKey = 'limit:' + clientHash;
    const current = storage.get(limitKey) || { windowStart: now, count: 0, lastAt: 0 };
    if (now - Number(current.windowStart || 0) >= 24 * 60 * 60 * 1000) {
      current.windowStart = now;
      current.count = 0;
    }
    if (now - Number(current.lastAt || 0) < MIN_SUBMISSION_GAP_MS || Number(current.count || 0) >= MAX_TICKETS_PER_SESSION) {
      return error('Please wait before sending another message. This browser session has a small daily submission limit.', 429, origin);
    }

    const ticket = {
      id,
      tokenHash,
      type,
      subject,
      message,
      status: 'open',
      createdAt: now,
      updatedAt: now,
      replies: []
    };
    current.count = Number(current.count || 0) + 1;
    current.lastAt = now;
    // Both synchronous writes are made with no await between them. The
    // SQLite-backed Durable Object storage batches this into an atomic write.
    storage.put('ticket:' + id, ticket);
    storage.put(limitKey, current);
    try {
      await this.ctx.storage.setAlarm(now + 24 * 60 * 60 * 1000);
    } catch (alarmError) {
      // The ticket already exists and can be retrieved, so do not tell the
      // visitor it failed or invite an accidental duplicate submission.
      console.error('Visitor inbox ticket was saved but its retention alarm could not be refreshed.', alarmError);
    }
    return json({ ticketId: id, recoveryCode, status: ticket.status, createdAt: now, updatedAt: now }, 201, origin);
  }

  async getTicket(request, origin, id) {
    const token = bearer(request);
    if (token.length < 32 || token.length > 160) return error('A valid recovery code is required.', 401, origin);
    const ticket = await this.ctx.storage.get('ticket:' + id);
    if (!ticket || Date.now() - Number(ticket.createdAt || 0) > RETENTION_MS) return error('Ticket not found or expired.', 404, origin);
    const tokenHash = await digest(token);
    if (!constantTimeEqual(tokenHash, ticket.tokenHash)) return error('Ticket not found or recovery code is incorrect.', 404, origin);
    return json({ ticket: publicTicket(ticket) }, 200, origin);
  }

  authorizeAdmin(request) {
    const configured = String(this.env.INBOX_ADMIN_TOKEN || '');
    const supplied = bearer(request);
    return configured.length >= 32 && supplied.length >= 32 && constantTimeEqual(configured, supplied);
  }

  async listTickets(request, origin, url) {
    if (!this.authorizeAdmin(request)) return error('Admin authorization required.', 401, origin);
    const wanted = ['open', 'answered', 'closed', 'all'].includes(url.searchParams.get('status')) ? url.searchParams.get('status') : 'open';
    const stored = await this.ctx.storage.list({ prefix: 'ticket:', limit: 500 });
    const tickets = [...stored.values()]
      .filter(ticket => ticket && Date.now() - Number(ticket.createdAt || 0) <= RETENTION_MS)
      .filter(ticket => wanted === 'all' || ticket.status === wanted)
      .sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt))
      .slice(0, 100)
      .map(adminTicket);
    return json({ tickets }, 200, origin);
  }

  async addReply(request, origin, id) {
    if (!this.authorizeAdmin(request)) return error('Admin authorization required.', 401, origin);
    let data;
    try { data = await request.json(); } catch (_) { return error('A valid JSON reply is required.', 400, origin); }
    const body = clean(data.body, MAX_REPLY);
    if (body.length < 2) return error('The reply is too short.', 400, origin);
    const key = 'ticket:' + id;
    const ticket = await this.ctx.storage.get(key);
    if (!ticket || Date.now() - Number(ticket.createdAt || 0) > RETENTION_MS) return error('Ticket not found or expired.', 404, origin);
    ticket.replies = Array.isArray(ticket.replies) ? ticket.replies : [];
    ticket.replies.push({ body, createdAt: Date.now() });
    ticket.replies = ticket.replies.slice(-MAX_REPLIES);
    ticket.status = 'answered';
    ticket.updatedAt = Date.now();
    await this.ctx.storage.put(key, ticket);
    return json({ ticket: publicTicket(ticket) }, 200, origin);
  }

  async setTicketStatus(request, origin, id) {
    if (!this.authorizeAdmin(request)) return error('Admin authorization required.', 401, origin);
    let data;
    try { data = await request.json(); } catch (_) { return error('A valid ticket status is required.', 400, origin); }
    if (!['open', 'closed'].includes(data.status)) return error('Ticket status must be open or closed.', 400, origin);
    const key = 'ticket:' + id;
    const ticket = await this.ctx.storage.get(key);
    if (!ticket || Date.now() - Number(ticket.createdAt || 0) > RETENTION_MS) return error('Ticket not found or expired.', 404, origin);
    ticket.status = data.status;
    ticket.updatedAt = Date.now();
    await this.ctx.storage.put(key, ticket);
    return json({ ticket: publicTicket(ticket) }, 200, origin);
  }

  async alarm() {
    const now = Date.now();
    let moreToClean = false;
    for (const [prefix, timestampField, ttl] of [
      ['ticket:', 'createdAt', RETENTION_MS],
      ['limit:', 'windowStart', 24 * 60 * 60 * 1000]
    ]) {
      let cursor;
      for (let page = 0; page < 20; page++) {
        const options = { prefix, limit: 500 };
        if (cursor) options.startAfter = cursor;
        const records = await this.ctx.storage.list(options);
        if (!records.size) break;
        const keys = [...records.keys()];
        cursor = keys[keys.length - 1];
        for (const [key, value] of records) {
          if (!value || now - Number(value[timestampField] || 0) > ttl) await this.ctx.storage.delete(key);
        }
        if (records.size < 500) break;
        if (page === 19) moreToClean = true;
      }
    }
    if (moreToClean) {
      await this.ctx.storage.setAlarm(now + 60 * 60 * 1000);
      return;
    }
    const [tickets, limits] = await Promise.all([
      this.ctx.storage.list({ prefix: 'ticket:', limit: 1 }),
      this.ctx.storage.list({ prefix: 'limit:', limit: 1 })
    ]);
    if (tickets.size || limits.size) await this.ctx.storage.setAlarm(now + 24 * 60 * 60 * 1000);
    else await this.ctx.storage.deleteAlarm();
  }
}
