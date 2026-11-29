(() => {
  "use strict";
  try { if (window.top !== window.self) return; } catch (_) { return; }
  if (document.getElementById("curioid-community-root")) return;

  const ENDPOINT = "wss://chat.stelioswinters.com/ws";
  const NAME_KEY = "curioid.community.nickname.v1";
  const MAX_MESSAGE = 400;
  const HEARTBEAT_MS = 20000;
  const el = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };
  const getSession = key => { try { return sessionStorage.getItem(key); } catch (_) { return null; } };
  const setSession = (key, value) => { try { sessionStorage.setItem(key, value); } catch (_) {} };
  const guestName = () => "Guest-" + String(Math.floor(1000 + Math.random() * 9000));
  const cleanName = value => Array.from(String(value || "").replace(/[\u0000-\u001f\u007f-\u009f<>]/g, " ").replace(/\s+/g, " ").trim()).slice(0, 18).join("");

  let nickname = cleanName(getSession(NAME_KEY)) || guestName();
  setSession(NAME_KEY, nickname);
  let socket = null;
  let retryTimer = 0;
  let retryDelay = 1800;
  let heartbeatTimer = 0;
  let selfId = "";
  let users = [];
  let unreadCount = 0;
  let disposed = false;
  let panelOpen = false;
  let editorOpen = false;
  let renderedMessages = 0;
  let backendAvailable = false;
  let backendProbe = null;

  const root = el("div");
  root.id = "curioid-community-root";
  root.className = "curioid-community-root";

  const launch = el("button", "cc-launch");
  launch.type = "button";
  launch.setAttribute("aria-haspopup", "dialog");
  launch.setAttribute("aria-expanded", "false");
  launch.setAttribute("aria-controls", "curioid-community-panel");
  launch.setAttribute("aria-label", "Open CURIOID Community");
  const glyph = el("span", "cc-launch-glyph", "✧");
  glyph.setAttribute("aria-hidden", "true");
  const launchLabel = el("span", "cc-launch-label", "Community");
  const onlineBadge = el("span", "cc-online-badge", "…");
  const unreadBadge = el("span", "cc-unread-badge", "");
  unreadBadge.hidden = true;
  launch.append(glyph, launchLabel, onlineBadge, unreadBadge);

  const panel = el("section", "cc-panel");
  panel.id = "curioid-community-panel";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false");
  panel.setAttribute("aria-labelledby", "cc-title");

  const header = el("header", "cc-header");
  const headerCopy = el("div", "cc-header-copy");
  const kicker = el("span", "cc-kicker", "CURIOID / COMMUNITY");
  const title = el("h2", "", "The curious are here");
  title.id = "cc-title";
  const connectionStatus = el("span", "cc-connection", "Connecting…");
  connectionStatus.setAttribute("role", "status");
  connectionStatus.setAttribute("aria-live", "polite");
  headerCopy.append(kicker, title, connectionStatus);
  const closeButton = el("button", "cc-icon-button", "×");
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Close community panel");
  header.append(headerCopy, closeButton);

  const roomBar = el("div", "cc-room-bar");
  const roomCopy = el("div", "cc-room-copy");
  roomCopy.append(el("strong", "", "# general"), el("small", "", "One shared public room"));
  const chatCount = el("span", "cc-chat-count", "0 chatting");
  roomBar.append(roomCopy, chatCount);

  const nameTools = el("div", "cc-name-tools");
  const nameLabel = el("span", "cc-name-label", "You are " + nickname);
  const editNameButton = el("button", "cc-text-button", "Change name");
  editNameButton.type = "button";
  editNameButton.setAttribute("aria-expanded", "false");
  editNameButton.setAttribute("aria-controls", "cc-name-editor");
  nameTools.append(nameLabel, editNameButton);

  const nameEditor = el("form", "cc-name-editor");
  nameEditor.id = "cc-name-editor";
  nameEditor.hidden = true;
  const nameInput = el("input", "cc-name-input");
  nameInput.type = "text";
  nameInput.maxLength = 18;
  nameInput.autocomplete = "nickname";
  nameInput.setAttribute("aria-label", "Your temporary guest name");
  nameInput.value = nickname;
  const saveNameButton = el("button", "cc-secondary-button", "Save");
  saveNameButton.type = "submit";
  nameEditor.append(nameInput, saveNameButton);

  const onlineSection = el("section", "cc-online-section");
  const onlineHeading = el("div", "cc-section-heading");
  const onlineSummary = el("strong", "", "People on CURIOID");
  onlineHeading.append(onlineSummary, el("span", "", "live"));
  const userList = el("ul", "cc-user-list");
  userList.setAttribute("aria-label", "People currently browsing CURIOID");
  onlineSection.append(onlineHeading, userList);

  const messages = el("div", "cc-messages");
  messages.setAttribute("role", "log");
  messages.setAttribute("aria-label", "General chat messages");
  messages.setAttribute("aria-live", "polite");
  messages.setAttribute("aria-relevant", "additions");

  const privacyNote = el(
    "p",
    "cc-privacy-note",
    "Your temporary guest name appears while this page is open. Browsing means the page is open; In general chat means the room is open. Messages are public and kept for up to 7 days. Keep personal details private."
  );

  const compose = el("form", "cc-compose");
  const messageInput = el("textarea", "cc-message-input");
  messageInput.rows = 2;
  messageInput.maxLength = MAX_MESSAGE;
  messageInput.placeholder = "Say hello to the curious…";
  messageInput.setAttribute("aria-label", "Write a public message");
  messageInput.setAttribute("enterkeyhint", "send");
  const composeActions = el("div", "cc-compose-actions");
  const messageLimit = el("span", "cc-message-limit", "0 / " + MAX_MESSAGE);
  const sendButton = el("button", "cc-send-button", "Send");
  sendButton.type = "submit";
  composeActions.append(messageLimit, sendButton);
  compose.append(messageInput, composeActions);

  panel.append(header, roomBar, nameTools, nameEditor, onlineSection, messages, privacyNote, compose);
  root.append(launch, panel);
  document.body.appendChild(root);

  function setStatus(message, state) {
    connectionStatus.textContent = message;
    connectionStatus.dataset.state = state || "neutral";
  }

  function showOffline() {
    backendAvailable = false;
    onlineBadge.textContent = "—";
    onlineBadge.setAttribute("aria-label", "Community service is not connected");
    messageInput.disabled = true;
    sendButton.disabled = true;
    messageInput.placeholder = "The live room is not connected yet";
    messages.replaceChildren(el(
      "p",
      "cc-offline-notice",
      "The live community service is not connected yet. No visitor count or messages are being invented. This room will become live automatically when the community server is deployed."
    ));
    renderedMessages = 0;
    setStatus("Community server not connected", "warning");
  }

  async function ensureBackend() {
    if (backendAvailable) return true;
    if (!backendProbe) {
      backendProbe = (async () => {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 3500);
        try {
          const response = await fetch("https://chat.stelioswinters.com/health", {
            method: "GET",
            mode: "cors",
            cache: "no-store",
            credentials: "omit",
            signal: controller.signal
          });
          if (!response.ok) return false;
          const status = await response.json();
          return status?.ok === true &&
            status?.service === "curioid-community-chat" &&
            status?.room === "general";
        } catch (_) {
          return false;
        } finally {
          window.clearTimeout(timeout);
        }
      })();
    }
    const available = await backendProbe;
    backendProbe = null;
    backendAvailable = available;
    if (!available) {
      showOffline();
      return false;
    }
    messageInput.disabled = false;
    sendButton.disabled = false;
    messageInput.placeholder = "Say hello to the curious…";
    onlineBadge.textContent = "0";
    onlineBadge.setAttribute("aria-label", "Community service ready; connecting to visitors");
    setStatus("Server ready · connecting", "neutral");
    messages.replaceChildren(el("p", "cc-offline-notice", "Joining the general room…"));
    renderedMessages = 0;
    return true;
  }

  function send(payload) {
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    try { socket.send(JSON.stringify(payload)); return true; } catch (_) { return false; }
  }

  function presenceState() {
    if (document.visibilityState !== "visible") return "away";
    return panelOpen ? "chatting" : "browsing";
  }

  function sendPresence() {
    send({ type: "presence", state: presenceState() });
  }

  function updateUnread() {
    unreadBadge.hidden = unreadCount === 0;
    unreadBadge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
    unreadBadge.setAttribute("aria-label", unreadCount + " unread general chat messages");
    launch.classList.toggle("cc-has-unread", unreadCount > 0);
  }

  function renderUsers(nextUsers) {
    users = Array.isArray(nextUsers) ? nextUsers.slice(0, 250) : [];
    userList.replaceChildren();
    const chatting = users.filter(user => user.state === "chatting").length;
    onlineBadge.textContent = users.length > 999 ? "999+" : String(users.length);
    onlineBadge.setAttribute("aria-label", users.length + " people currently on CURIOID");
    onlineSummary.textContent = users.length + (users.length === 1 ? " person on CURIOID" : " people on CURIOID");
    chatCount.textContent = chatting + (chatting === 1 ? " chatting" : " chatting");
    if (!users.length) {
      userList.appendChild(el("li", "cc-empty-users", "No one else is connected yet. Be the first."));
      return;
    }
    for (const user of users) {
      const item = el("li", "cc-user");
      const nick = cleanName(user.nick) || "Guest";
      const avatar = el("span", "cc-user-avatar", Array.from(nick)[0].toUpperCase());
      avatar.setAttribute("aria-hidden", "true");
      const copy = el("span", "cc-user-copy");
      const stateLabel = user.state === "chatting" ? "In general chat" : user.state === "away" ? "Away" : "Browsing";
      copy.append(el("strong", "", nick), el("small", "", stateLabel));
      const indicator = el("span", "cc-user-indicator");
      indicator.dataset.state = user.state === "away" ? "away" : user.state === "chatting" ? "chatting" : "browsing";
      indicator.setAttribute("aria-hidden", "true");
      item.append(avatar, copy, indicator);
      userList.appendChild(item);
    }
  }

  function renderMessage(message, historical) {
    if (!message || typeof message.text !== "string") return;
    const row = el("article", "cc-message");
    if (message.senderId && message.senderId === selfId) row.classList.add("cc-message-mine");
    const meta = el("div", "cc-message-meta");
    const author = el("strong", "", cleanName(message.nick) || "Guest");
    const timestamp = Number(message.ts);
    const time = el("time", "", Number.isFinite(timestamp)
      ? new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date(timestamp))
      : "");
    meta.append(author, time);
    row.append(meta, el("p", "cc-message-text", message.text.slice(0, MAX_MESSAGE)));
    messages.appendChild(row);
    renderedMessages++;
    while (renderedMessages > 100 && messages.firstElementChild) {
      messages.removeChild(messages.firstElementChild);
      renderedMessages--;
    }
    if (!historical) {
      messages.scrollTop = messages.scrollHeight;
      if (!panelOpen && message.senderId !== selfId) {
        unreadCount++;
        updateUnread();
      }
    }
  }

  function welcome(data) {
    selfId = String(data.selfId || "");
    nickname = cleanName(data.nick) || nickname;
    setSession(NAME_KEY, nickname);
    nameLabel.textContent = "You are " + nickname;
    nameInput.value = nickname;
    messages.replaceChildren();
    renderedMessages = 0;
    for (const message of (Array.isArray(data.history) ? data.history.slice(-100) : [])) {
      renderMessage(message, true);
    }
    renderUsers(data.users);
    messages.scrollTop = messages.scrollHeight;
    setStatus("Live · connected", "online");
  }

  function handlePayload(data) {
    if (!data || typeof data !== "object") return;
    if (data.type === "welcome") {
      welcome(data);
    } else if (data.type === "presence") {
      renderUsers(data.users);
    } else if (data.type === "message") {
      renderMessage(data, false);
    } else if (data.type === "renamed") {
      nickname = cleanName(data.nick) || nickname;
      setSession(NAME_KEY, nickname);
      nameLabel.textContent = "You are " + nickname;
      nameInput.value = nickname;
      setStatus("Live · connected", "online");
    } else if (data.type === "error") {
      setStatus(String(data.message || "Chat message was not accepted."), "warning");
    } else if (data.type === "pong") {
      setStatus("Live · connected", "online");
    }
  }

  function scheduleReconnect() {
    if (disposed || retryTimer) return;
    setStatus("Reconnecting…", "warning");
    retryTimer = window.setTimeout(() => {
      retryTimer = 0;
      connect();
    }, retryDelay + Math.floor(Math.random() * 900));
    retryDelay = Math.min(30000, Math.round(retryDelay * 1.7));
  }

  function connect() {
    if (!backendAvailable || disposed || (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING))) return;
    setStatus("Connecting…", "neutral");
    let connection;
    try { connection = new WebSocket(ENDPOINT); } catch (_) { scheduleReconnect(); return; }
    socket = connection;
    connection.addEventListener("open", () => {
      if (socket !== connection) return;
      retryDelay = 1800;
      setStatus("Connected · joining…", "neutral");
      send({ type: "hello", nick: nickname, state: presenceState() });
      sendPresence();
      if (!heartbeatTimer) {
        heartbeatTimer = window.setInterval(() => {
          send({ type: "ping", state: presenceState() });
        }, HEARTBEAT_MS);
      }
    });
    connection.addEventListener("message", event => {
      if (socket !== connection || typeof event.data !== "string" || event.data.length > 12000) return;
      try { handlePayload(JSON.parse(event.data)); } catch (_) {}
    });
    connection.addEventListener("close", () => {
      if (socket === connection) {
        socket = null;
        selfId = "";
        renderUsers([]);
      }
      if (!disposed) scheduleReconnect();
    });
    connection.addEventListener("error", () => {
      if (socket === connection) setStatus("Connection interrupted…", "warning");
    });
  }

  function openPanel() {
    panelOpen = true;
    panel.hidden = false;
    launch.setAttribute("aria-expanded", "true");
    launch.setAttribute("aria-label", "Close CURIOID Community");
    launch.classList.add("cc-expanded");
    unreadCount = 0;
    updateUnread();
    ensureBackend().then(available => {
      if (available) {
        connect();
        sendPresence();
        window.requestAnimationFrame(() => messageInput.focus());
      } else {
        window.requestAnimationFrame(() => closeButton.focus());
      }
    });
  }

  function closePanel() {
    panelOpen = false;
    panel.hidden = true;
    launch.setAttribute("aria-expanded", "false");
    launch.setAttribute("aria-label", "Open CURIOID Community");
    launch.classList.remove("cc-expanded");
    sendPresence();
    launch.focus();
  }

  launch.addEventListener("click", () => panelOpen ? closePanel() : openPanel());
  closeButton.addEventListener("click", closePanel);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && panelOpen) closePanel();
  });
  editNameButton.addEventListener("click", () => {
    editorOpen = !editorOpen;
    nameEditor.hidden = !editorOpen;
    editNameButton.setAttribute("aria-expanded", String(editorOpen));
    if (editorOpen) {
      nameInput.value = nickname;
      nameInput.focus();
      nameInput.select();
    }
  });
  nameEditor.addEventListener("submit", event => {
    event.preventDefault();
    const next = cleanName(nameInput.value);
    if (!next) { nameInput.focus(); return; }
    nickname = next;
    setSession(NAME_KEY, nickname);
    nameLabel.textContent = "You are " + nickname;
    nameEditor.hidden = true;
    editorOpen = false;
    editNameButton.setAttribute("aria-expanded", "false");
    send({ type: "rename", nick: nickname });
  });
  messageInput.addEventListener("input", () => {
    messageLimit.textContent = Array.from(messageInput.value).length + " / " + MAX_MESSAGE;
  });
  messageInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      compose.requestSubmit();
    }
  });
  compose.addEventListener("submit", event => {
    event.preventDefault();
    const text = messageInput.value.trim();
    if (!text || Array.from(text).length > MAX_MESSAGE) return;
    if (!send({ type: "chat", text })) {
      setStatus("Not connected · message not sent", "warning");
      return;
    }
    messageInput.value = "";
    messageLimit.textContent = "0 / " + MAX_MESSAGE;
    messageInput.focus();
  });

  document.addEventListener("visibilitychange", sendPresence);
  window.addEventListener("pagehide", () => {
    disposed = true;
    if (retryTimer) window.clearTimeout(retryTimer);
    retryTimer = 0;
    if (heartbeatTimer) window.clearInterval(heartbeatTimer);
    heartbeatTimer = 0;
    const closing = socket;
    socket = null;
    try { if (closing) closing.close(1000, "Page closed"); } catch (_) {}
  });
  window.addEventListener("pageshow", () => {
    disposed = false;
    ensureBackend().then(available => { if (available) connect(); });
  });

  updateUnread();
  ensureBackend().then(available => { if (available && !disposed) connect(); });
})();