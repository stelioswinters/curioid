const ALLOWED_ORIGINS = new Set([
  "https://stelioswinters.com",
  "https://www.stelioswinters.com"
]);
const MAX_CONNECTIONS = 250;
const MAX_MESSAGE_CODEPOINTS = 400;
const HISTORY_LIMIT = 100;
const HISTORY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const HEARTBEAT_STALE_MS = 100000;

function safeSend(socket, payload) {
  try {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
  } catch (_) {}
}
function guestName() {
  return "Guest-" + String(Math.floor(1000 + Math.random() * 9000));
}
function cleanNickname(value) {
  const cleaned = String(value || "").replace(/[\u0000-\u001f\u007f-\u009f<>]/g, " ").replace(/\s+/g, " ").trim();
  return Array.from(cleaned).slice(0, 18).join("") || guestName();
}
function cleanMessage(value) {
  if (typeof value !== "string") return "";
  const cleaned = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").normalize("NFC").trim();
  if (!cleaned || Array.from(cleaned).length > MAX_MESSAGE_CODEPOINTS) return "";
  return cleaned;
}
function safeState(value) {
  return value === "chatting" || value === "away" ? value : "browsing";
}
function json(data, status, origin) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Vary": "Origin"
  };
  if (ALLOWED_ORIGINS.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return json(
        { ok: true, service: "curioid-community-chat", room: "general" },
        200,
        request.headers.get("Origin")
      );
    }
    if (url.pathname !== "/ws") return new Response("Not found", { status: 404 });
    if (request.method !== "GET") return new Response("Method not allowed", { status: 405 });
    const origin = request.headers.get("Origin");
    if (!ALLOWED_ORIGINS.has(origin)) return new Response("Forbidden origin", { status: 403 });
    if (String(request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return new Response("WebSocket upgrade required", { status: 426 });
    }
    const roomId = env.COMMUNITY_ROOM.idFromName("general");
    return env.COMMUNITY_ROOM.get(roomId).fetch(request);
  }
};

export class CommunityRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    if (!ALLOWED_ORIGINS.has(request.headers.get("Origin"))) {
      return new Response("Forbidden origin", { status: 403 });
    }
    if (String(request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return new Response("WebSocket upgrade required", { status: 426 });
    }
    if (this.ctx.getWebSockets().length >= MAX_CONNECTIONS) {
      return new Response("The community room is full. Please try again soon.", {
        status: 503,
        headers: { "Retry-After": "30", "Cache-Control": "no-store" }
      });
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    const now = Date.now();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({
      id: crypto.randomUUID(),
      nick: guestName(),
      state: "browsing",
      joinedAt: now,
      lastSeen: now,
      messageWindow: now,
      messageCount: 0,
      lastMessageAt: 0,
      lastRenameAt: 0
    });
    await this.scheduleAlarm();
    return new Response(null, { status: 101, webSocket: client });
  }

  async readHistory() {
    const stored = await this.ctx.storage.get("messages");
    if (!Array.isArray(stored)) return [];
    const cutoff = Date.now() - HISTORY_TTL_MS;
    return stored.filter(item => item && typeof item.text === "string" && Number(item.ts) >= cutoff).slice(-HISTORY_LIMIT);
  }

  async scheduleAlarm() {
    if (this.ctx.getWebSockets().length) {
      await this.ctx.storage.setAlarm(Date.now() + 30000);
      return;
    }
    const history = await this.readHistory();
    if (history.length) await this.ctx.storage.setAlarm(Date.now() + 86400000);
    else await this.ctx.storage.deleteAlarm();
  }

  collectUsers() {
    const users = [];
    for (const socket of this.ctx.getWebSockets()) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      try {
        const attachment = socket.deserializeAttachment();
        if (attachment && attachment.id) {
          users.push({
            id: attachment.id,
            nick: attachment.nick,
            state: safeState(attachment.state),
            joinedAt: attachment.joinedAt
          });
        }
      } catch (_) {}
    }
    users.sort((a, b) => a.joinedAt - b.joinedAt);
    return users;
  }

  broadcast(payload) {
    const encoded = JSON.stringify(payload);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        if (socket.readyState === WebSocket.OPEN) socket.send(encoded);
      } catch (_) {}
    }
  }

  async broadcastPresence() {
    this.broadcast({ type: "presence", users: this.collectUsers() });
  }

  async webSocketMessage(socket, rawMessage) {
    if (typeof rawMessage !== "string" || rawMessage.length > 2048) {
      try { socket.close(1009, "Message too large"); } catch (_) {}
      return;
    }
    let data;
    try { data = JSON.parse(rawMessage); } catch (_) {
      safeSend(socket, { type: "error", message: "That message could not be read." });
      return;
    }
    let attachment;
    try { attachment = socket.deserializeAttachment(); } catch (_) { return; }
    if (!attachment || !attachment.id) return;
    const now = Date.now();
    attachment.lastSeen = now;

    if (data.type === "hello") {
      attachment.nick = cleanNickname(data.nick);
      attachment.state = safeState(data.state);
      socket.serializeAttachment(attachment);
      safeSend(socket, {
        type: "welcome",
        selfId: attachment.id,
        nick: attachment.nick,
        history: await this.readHistory(),
        users: this.collectUsers()
      });
      await this.broadcastPresence();
      return;
    }

    if (data.type === "ping" || data.type === "presence") {
      const previousState = attachment.state;
      attachment.state = safeState(data.state);
      socket.serializeAttachment(attachment);
      if (data.type === "ping") safeSend(socket, { type: "pong", ts: now });
      if (previousState !== attachment.state) await this.broadcastPresence();
      return;
    }

    if (data.type === "rename") {
      if (now - Number(attachment.lastRenameAt || 0) < 3000) {
        socket.serializeAttachment(attachment);
        safeSend(socket, { type: "error", message: "Please wait a moment before changing your name again." });
        return;
      }
      attachment.nick = cleanNickname(data.nick);
      attachment.lastRenameAt = now;
      socket.serializeAttachment(attachment);
      safeSend(socket, { type: "renamed", nick: attachment.nick });
      await this.broadcastPresence();
      return;
    }

    if (data.type !== "chat") return;
    const text = cleanMessage(data.text);
    if (!text) {
      socket.serializeAttachment(attachment);
      safeSend(socket, { type: "error", message: "Messages must contain 1–400 characters." });
      return;
    }
    if (now - Number(attachment.messageWindow || 0) >= 60000) {
      attachment.messageWindow = now;
      attachment.messageCount = 0;
    }
    if (now - Number(attachment.lastMessageAt || 0) < 800 || Number(attachment.messageCount || 0) >= 8) {
      socket.serializeAttachment(attachment);
      safeSend(socket, { type: "error", message: "Slow down a little. The room allows up to 8 messages per minute." });
      return;
    }
    attachment.messageCount = Number(attachment.messageCount || 0) + 1;
    attachment.lastMessageAt = now;
    socket.serializeAttachment(attachment);
    const message = {
      id: crypto.randomUUID(),
      senderId: attachment.id,
      nick: attachment.nick,
      text,
      ts: now
    };
    const history = await this.readHistory();
    history.push(message);
    await this.ctx.storage.put("messages", history.slice(-HISTORY_LIMIT));
    this.broadcast({ type: "message", ...message });
    await this.scheduleAlarm();
  }

  async webSocketClose() {
    await this.broadcastPresence();
    await this.scheduleAlarm();
  }

  async webSocketError() {
    await this.broadcastPresence();
    await this.scheduleAlarm();
  }

  async alarm() {
    const before = this.ctx.getWebSockets().length;
    const now = Date.now();
    for (const socket of this.ctx.getWebSockets()) {
      try {
        const attachment = socket.deserializeAttachment();
        if (!attachment || now - Number(attachment.lastSeen || 0) > HEARTBEAT_STALE_MS) {
          socket.close(1001, "Presence expired");
        }
      } catch (_) {
        try { socket.close(1011, "Presence state unavailable"); } catch (_) {}
      }
    }
    const history = await this.readHistory();
    const stored = await this.ctx.storage.get("messages");
    if (Array.isArray(stored) && stored.length !== history.length) {
      if (history.length) await this.ctx.storage.put("messages", history);
      else await this.ctx.storage.delete("messages");
    }
    if (this.ctx.getWebSockets().length !== before) await this.broadcastPresence();
    await this.scheduleAlarm();
  }
}