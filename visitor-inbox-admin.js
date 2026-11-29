(() => {
  'use strict';
  const API = 'https://chat.stelioswinters.com';
  const byId = id => document.getElementById(id);
  const status = byId('admin-status');
  const tokenInput = byId('admin-token');
  const inbox = byId('admin-inbox');
  const auth = () => tokenInput.value.trim();
  const el = (tag, cls, value) => {
    const item = document.createElement(tag);
    if (cls) item.className = cls;
    if (value !== undefined) item.textContent = value;
    return item;
  };
  const setStatus = (message, kind = '') => { status.textContent = message; status.dataset.kind = kind; };
  const request = async (path, method = 'GET', body) => {
    const token = auth();
    if (token.length < 32) throw new Error('Enter the Cloudflare inbox admin token.');
    const response = await fetch(API + path, {
      method,
      mode: 'cors',
      cache: 'no-store',
      credentials: 'omit',
      headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000)
    });
    let data = {};
    try { data = await response.json(); } catch (_) {}
    if (!response.ok) throw new Error(data.error || 'Inbox request failed (' + response.status + ').');
    return data;
  };
  const date = value => {
    const parsed = new Date(Number(value));
    return Number.isFinite(parsed.getTime()) ? parsed.toLocaleString() : 'Date unavailable';
  };
  const render = items => {
    inbox.replaceChildren();
    if (!items.length) { inbox.append(el('p', 'admin-empty', 'No tickets in this view.')); return; }
    for (const ticket of items) {
      const card = el('article', 'admin-ticket');
      const meta = el('div', 'admin-meta');
      meta.append(el('span', 'admin-type', ticket.type), el('time', '', date(ticket.createdAt)), el('span', 'admin-state', ticket.status));
      card.append(meta, el('h2', '', ticket.subject), el('p', 'admin-message', ticket.message), el('p', 'admin-id', 'Ticket ' + ticket.id));
      const history = el('div', 'admin-history');
      for (const reply of ticket.replies || []) {
        const block = el('div', 'admin-reply');
        block.append(el('strong', '', 'Reply · ' + date(reply.createdAt)), el('p', '', reply.body));
        history.append(block);
      }
      if ((ticket.replies || []).length) card.append(history);
      const statusAction = el('button', 'admin-button admin-status-toggle', ticket.status === 'closed' ? 'Reopen ticket' : 'Close ticket');
      statusAction.type = 'button';
      statusAction.dataset.ticketId = ticket.id;
      statusAction.dataset.nextStatus = ticket.status === 'closed' ? 'open' : 'closed';
      card.append(statusAction);
      const form = el('form', 'admin-reply-form');
      form.dataset.ticketId = ticket.id;
      const field = el('textarea', 'admin-reply-input');
      field.required = true; field.minLength = 2; field.maxLength = 2000; field.rows = 3;
      field.placeholder = 'Write a reply…'; field.setAttribute('aria-label', 'Reply to ' + ticket.subject);
      const submit = el('button', 'admin-button', 'Send reply'); submit.type = 'submit';
      form.append(field, submit);
      card.append(form);
      inbox.append(card);
    }
  };
  async function load() {
    setStatus('Loading inbox…');
    try {
      const filter = byId('admin-filter').value;
      const data = await request('/api/admin/tickets?status=' + encodeURIComponent(filter));
      render(Array.isArray(data.tickets) ? data.tickets : []);
      setStatus((data.tickets || []).length + ' ticket(s) loaded.', 'success');
    } catch (error) { setStatus(error.message || 'Could not load inbox.', 'error'); }
  }
  byId('admin-load').addEventListener('click', load);
  byId('admin-filter').addEventListener('change', load);
  inbox.addEventListener('click', async event => {
    const action = event.target.closest('.admin-status-toggle');
    if (!action || !inbox.contains(action)) return;
    action.disabled = true;
    try {
      await request('/api/admin/tickets/' + encodeURIComponent(action.dataset.ticketId) + '/status', 'POST', { status: action.dataset.nextStatus });
      setStatus(action.dataset.nextStatus === 'closed' ? 'Ticket closed.' : 'Ticket reopened.', 'success');
      await load();
    } catch (error) { setStatus(error.message || 'Ticket status could not be changed.', 'error'); }
    finally { action.disabled = false; }
  });
  inbox.addEventListener('submit', async event => {
    const form = event.target.closest('.admin-reply-form');
    if (!form) return;
    event.preventDefault();
    const button = form.querySelector('button');
    const body = form.querySelector('textarea').value.trim();
    if (body.length < 2) return;
    button.disabled = true;
    try {
      await request('/api/admin/tickets/' + encodeURIComponent(form.dataset.ticketId) + '/reply', 'POST', { body });
      setStatus('Reply sent. The visitor can retrieve it with their recovery code.', 'success');
      await load();
    } catch (error) { setStatus(error.message || 'Reply could not be sent.', 'error'); }
    finally { button.disabled = false; }
  });
})();
