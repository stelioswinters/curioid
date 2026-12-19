/* DUO Speed engine. Host-authoritative, simultaneous 90 ms action windows. */
(function (global) {
  'use strict';

  const WINDOW_MS = 90;
  const RANKS = Object.freeze(['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']);
  const SUITS = Object.freeze(['♠', '♥', '♦', '♣']);
  const RED = new Set([1, 2]);
  const clone = value => JSON.parse(JSON.stringify(value));
  const cardId = card => `${card.suit}-${card.rank}`;
  function validCard(card) {
    return !!card && typeof card === 'object' && !Array.isArray(card) &&
      Object.keys(card).sort().join(',') === 'id,rank,suit' &&
      Number.isInteger(card.suit) && card.suit >= 0 && card.suit < 4 &&
      Number.isInteger(card.rank) && card.rank >= 1 && card.rank <= 13 &&
      card.id === cardId(card);
  }
  function makeDeck() {
    const deck = [];
    for (let suit = 0; suit < 4; suit++) for (let rank = 1; rank <= 13; rank++) deck.push({ id: `${suit}-${rank}`, suit, rank });
    return deck;
  }
  function nextRandom(state) {
    let x = state >>> 0;
    x = (x + 0x6D2B79F5) >>> 0;
    let t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return { state: x, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
  }
  function shuffle(items, seed) {
    const out = items.map(card => ({ ...card }));
    let state = seed >>> 0 || 1;
    for (let i = out.length - 1; i > 0; i--) {
      const sample = nextRandom(state); state = sample.state;
      const j = Math.floor(sample.value * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return { cards: out, state };
  }
  function makeInitialState(seed = 1, firstPlayer = 1) {
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff || ![1, 2].includes(firstPlayer)) return null;
    const shuffled = shuffle(makeDeck(), seed || 1), deck = shuffled.cards;
    const hands = [deck.splice(0, 5), deck.splice(0, 5)];
    const stocks = [deck.splice(0, 15), deck.splice(0, 15)];
    const reserves = [deck.splice(0, 5), deck.splice(0, 5)];
    const centers = [deck.shift(), deck.shift()];
    return {
      version: 1, seed: seed >>> 0, rngState: shuffled.state, hands, stocks, reserves, centers,
      played: [], ply: 0, round: 0, prioritySide: firstPlayer, over: false, winner: null, drawReason: null,
      lastBatch: [], recycleCount: 0, staleFlips: 0
    };
  }
  function wrapsAdjacent(a, b) {
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || a > 13 || b < 1 || b > 13) return false;
    return (a % 13) + 1 === b || (b % 13) + 1 === a;
  }
  function isLegalPlay(state, side, card, pile) {
    if (!state || state.over || ![1, 2].includes(side) || !Number.isInteger(pile) || pile < 0 || pile > 1 || !validCard(card)) return false;
    const hand = state.hands?.[side - 1];
    if (!Array.isArray(hand) || !hand.some(item => item.id === card.id)) return false;
    const top = state.centers?.[pile];
    return validCard(top) && wrapsAdjacent(card.rank, top.rank);
  }
  function legalPlays(state, side) {
    const hand = state?.hands?.[side - 1];
    if (!Array.isArray(hand)) return [];
    const out = [];
    for (const card of hand) for (let pile = 0; pile < 2; pile++) if (isLegalPlay(state, side, card, pile)) out.push({ type: 'play', cardId: card.id, pile });
    return out;
  }
  function exactAction(action) {
    return !!action && typeof action === 'object' && !Array.isArray(action) &&
      Object.keys(action).sort().join(',') === 'cardId,pile,type' && action.type === 'play' &&
      typeof action.cardId === 'string' && /^([0-3])-(1[0-3]|[1-9])$/.test(action.cardId) &&
      Number.isInteger(action.pile) && action.pile >= 0 && action.pile <= 1;
  }
  function refillHand(state, side) {
    const hand = state.hands[side - 1], stock = state.stocks[side - 1];
    while (hand.length < 5 && stock.length) hand.push(stock.pop());
  }
  function finish(state, winner) { state.over = true; state.winner = winner; state.drawReason = winner === 0 ? 'no-recyclable-cards' : null; state.ply++; }
  function playNow(state, action, side) {
    if (!exactAction(action) || !isLegalPlay(state, side, state.hands[side - 1].find(card => card.id === action.cardId), action.pile)) return false;
    const hand = state.hands[side - 1], index = hand.findIndex(card => card.id === action.cardId);
    const playedCard = hand.splice(index, 1)[0];
    state.played.push(state.centers[action.pile]);
    state.centers[action.pile] = playedCard;
    refillHand(state, side);
    state.ply++;
    if (hand.length === 0 && state.stocks[side - 1].length === 0) finish(state, side);
    return true;
  }
  function recycleReserves(state) {
    const pool = [...state.reserves[0], ...state.reserves[1], ...state.played];
    state.played = [];
    if (pool.length < 2) return false;
    const mixed = shuffle(pool, state.rngState);
    state.rngState = mixed.state;
    const split = Math.ceil(mixed.cards.length / 2);
    state.reserves = [mixed.cards.slice(0, split), mixed.cards.slice(split)];
    state.recycleCount++;
    return state.reserves.every(pile => pile.length > 0);
  }
  function flipReserves(state) {
    if (!validFullState(state) || state.over) return { flipped: false, draw: false, invalid: true };
    if (state.reserves.some(pile => !pile.length) && !recycleReserves(state)) {
      return { flipped: false, draw: false, invalid: true };
    }
    for (let pile = 0; pile < 2; pile++) {
      state.played.push(state.centers[pile]);
      state.centers[pile] = state.reserves[pile].pop();
    }
    state.round++;
    state.ply++;
    state.staleFlips++;
    return { flipped: true, draw: false };
  }
  function validFullState(state) {
    try {
      if (!state || typeof state !== 'object' || Array.isArray(state) || state.version !== 1 ||
        !Number.isSafeInteger(state.seed) || state.seed < 0 || state.seed > 0xffffffff ||
        !Number.isSafeInteger(state.rngState) || state.rngState < 0 || state.rngState > 0xffffffff ||
        !Array.isArray(state.hands) || state.hands.length !== 2 || state.hands.some(x => !Array.isArray(x) || x.length > 5) ||
        !Array.isArray(state.stocks) || state.stocks.length !== 2 || state.stocks.some(x => !Array.isArray(x) || x.length > 15) ||
        !Array.isArray(state.reserves) || state.reserves.length !== 2 || state.reserves.some(x => !Array.isArray(x) || x.length > 26) ||
        !Array.isArray(state.centers) || state.centers.length !== 2 || !state.centers.every(validCard) ||
        !Array.isArray(state.played) || state.played.length > 48 || !state.played.every(validCard) ||
        !Number.isSafeInteger(state.ply) || state.ply < 0 || state.ply > 1000000 ||
        !Number.isSafeInteger(state.round) || state.round < 0 || state.round > 10000 ||
        ![1, 2].includes(state.prioritySide) || typeof state.over !== 'boolean' ||
        (state.winner !== null && ![0, 1, 2].includes(state.winner)) || state.over !== (state.winner !== null) ||
        (state.drawReason !== null && state.drawReason !== 'no-recyclable-cards') || (!state.over && state.drawReason !== null) || state.over && state.winner === 0 && (state.drawReason !== 'no-recyclable-cards' || state.reserves[0].length + state.reserves[1].length > 1 || state.reserves.every(pile => pile.length > 0)) || state.over && state.winner !== 0 && state.drawReason !== null ||
        !Number.isSafeInteger(state.recycleCount) || state.recycleCount < 0 || state.recycleCount > 10000 ||
        !Number.isSafeInteger(state.staleFlips) || state.staleFlips < 0 || state.staleFlips > 10000 ||
        !Array.isArray(state.lastBatch) || state.lastBatch.length > 2) return false;
      const cards = [...state.hands[0], ...state.hands[1], ...state.stocks[0], ...state.stocks[1], ...state.reserves[0], ...state.reserves[1], ...state.centers, ...state.played];
      if (cards.some(card => !validCard(card))) return false;
      const ids = cards.map(card => card.id);
      if (ids.length !== 52 || new Set(ids).size !== 52) return false;
      if (state.over && state.winner !== 0 && !(state.hands[state.winner - 1].length === 0 && state.stocks[state.winner - 1].length === 0)) return false;
      return true;
    } catch { return false; }
  }
  function projectState(state, role) {
    if (!validFullState(state) || ![1, 2].includes(role)) return null;
    const own = role - 1, other = 1 - own;
    return {
      version: 1, role, seed: state.seed, ply: state.ply, round: state.round,
      hand: state.hands[own].map(card => ({ ...card })), opponentHandCount: state.hands[other].length,
      opponentHand: state.over ? state.hands[other].map(card => ({ ...card })) : null,
      stockCounts: state.stocks.map(stock => stock.length), reserveCounts: state.reserves.map(pile => pile.length),
      centers: state.centers.map(card => ({ ...card })), playedCount: state.played.length,
      prioritySide: state.prioritySide, recycleCount: state.recycleCount, staleFlips: state.staleFlips,
      over: state.over, winner: state.winner, lastBatch: state.lastBatch.map(row => ({ ...row }))
    };
  }
  function validProjection(view, role) {
    try {
      if (!view || typeof view !== 'object' || Array.isArray(view) || Object.keys(view).sort().join(',') !==
        'centers,hand,lastBatch,opponentHand,opponentHandCount,over,playedCount,ply,prioritySide,recycleCount,reserveCounts,role,round,seed,staleFlips,stockCounts,version,winner' ||
        view.version !== 1 || view.role !== role || ![1, 2].includes(role) ||
        !Number.isSafeInteger(view.seed) || view.seed < 0 || view.seed > 0xffffffff ||
        !Number.isSafeInteger(view.ply) || view.ply < 0 || view.ply > 1000000 ||
        !Number.isSafeInteger(view.round) || view.round < 0 || view.round > 10000 ||
        !Array.isArray(view.hand) || view.hand.length > 5 || !view.hand.every(validCard) ||
        !Number.isInteger(view.opponentHandCount) || view.opponentHandCount < 0 || view.opponentHandCount > 5 ||
        (view.opponentHand !== null && (!Array.isArray(view.opponentHand) || view.opponentHand.length !== view.opponentHandCount || !view.opponentHand.every(validCard))) ||
        !Array.isArray(view.stockCounts) || view.stockCounts.length !== 2 || view.stockCounts.some(n => !Number.isInteger(n) || n < 0 || n > 15) ||
        !Array.isArray(view.reserveCounts) || view.reserveCounts.length !== 2 || view.reserveCounts.some(n => !Number.isInteger(n) || n < 0 || n > 52) ||
        !Array.isArray(view.centers) || view.centers.length !== 2 || !view.centers.every(validCard) ||
        !Number.isInteger(view.playedCount) || view.playedCount < 0 || view.playedCount > 48 ||
        ![1, 2].includes(view.prioritySide) || !Number.isSafeInteger(view.recycleCount) || view.recycleCount < 0 ||
        !Number.isSafeInteger(view.staleFlips) || view.staleFlips < 0 || typeof view.over !== 'boolean' ||
        (view.winner !== null && ![0, 1, 2].includes(view.winner)) || view.over !== (view.winner !== null) ||
        !Array.isArray(view.lastBatch) || view.lastBatch.length > 2 || view.lastBatch.some(row => !row || ![1, 2].includes(row.side) || typeof row.accepted !== 'boolean' || (row.seq !== null && (!Number.isSafeInteger(row.seq) || row.seq < 1)))
      ) return false;
      const visible = [...view.hand, ...view.centers, ...(view.opponentHand || [])];
      if (visible.some(card => !validCard(card))) return false;
      if (new Set(visible.map(card => card.id)).size !== visible.length) return false;
      const ownCount = view.stockCounts[role - 1], otherCount = view.stockCounts[2 - role];
      if (view.hand.length + ownCount > 20 || view.opponentHandCount + otherCount > 20) return false;
      const opponentCount = view.opponentHand === null ? view.opponentHandCount : view.opponentHand.length;
      const represented = view.hand.length + opponentCount + view.stockCounts[0] + view.stockCounts[1] + view.reserveCounts[0] + view.reserveCounts[1] + view.centers.length + view.playedCount;
      if (represented !== 52) return false;
      if (!view.over && view.opponentHand !== null) return false;
      if (view.over && view.winner !== 0 && view.opponentHand === null) return false;
      if (view.over && view.winner === 0 && view.opponentHand !== null && view.opponentHand.length !== view.opponentHandCount) return false;
      return true;
    } catch { return false; }
  }
  function makeGuestView(seed, role) {
    return { version: 1, role, seed, ply: 0, round: 0, hand: [], opponentHandCount: 5, opponentHand: null,
      stockCounts: [15, 15], reserveCounts: [5, 5], centers: [], playedCount: 0, prioritySide: 1,
      recycleCount: 0, staleFlips: 0, over: false, winner: null, lastBatch: [] };
  }
  function actionForCard(state, side, cardIdValue) {
    for (let pile = 0; pile < 2; pile++) if (isLegalPlay(state, side, state.hands[side - 1].find(card => card.id === cardIdValue), pile)) return { type: 'play', cardId: cardIdValue, pile };
    return null;
  }
  function cardLabel(card) { return `${RANKS[card.rank]}${SUITS[card.suit]}`; }

  function mount(root, api) {
    const onlineGuest = api.isOnline && api.role === 2;
    let state = onlineGuest ? null : makeInitialState(api.seed >>> 0, api.firstPlayer || 1);
    let view = onlineGuest ? makeGuestView(api.seed >>> 0, 2) : null;
    let selected = null, selectedSide = 1, pendingCard = null, pendingSeqs = new Set(), pending = [], flushTimer = null, botTimer = null, destroyed = false;
    let projection = onlineGuest ? clone(view) : null;
    const title = el('div', 'speed-header');
    const titleText = el('div');
    const heading = el('strong', 'speed-title', 'SPEED');
    const subtitle = el('div', 'speed-subtitle', 'SIMULTANEOUS CARD RACE');
    titleText.append(heading, subtitle); title.append(titleText);
    const summary = el('div', 'speed-summary', 'Play one rank higher or lower on either centre pile. There are no turns.');
    const stats = el('div', 'speed-stats');
    const table = el('section', 'speed-table');
    const reserves = el('div', 'speed-reserves');
    const center = el('div', 'speed-center');
    const handPanels = el('div'); handPanels.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:10px';
    const footer = el('div', 'speed-footer');
    const help = el('p', 'speed-help', `Both players act within ${WINDOW_MS} ms windows. If actions overlap, priority alternates between players. Aces connect King and 2.`);
    table.append(reserves, center);
    root.append(title, summary, stats, table, handPanels, footer, help);

    const role = api.isOnline ? api.role : 1;
    const ownSide = role || 1;
    const currentView = () => onlineGuest ? view : projectState(state, ownSide);
    const canSeeBothHands = !api.isOnline;
    function makeStat(side, handCount, stockCount, reserveCount, active) {
      const row = el('div', 'speed-player-stat' + (active ? ' active' : ''));
      row.append(el('span', 'speed-player-label', `Player ${side}`), el('span', 'speed-player-count', `${handCount} in hand · ${stockCount} stock · ${reserveCount} reserve`));
      return row;
    }
    function addCard(parent, card, options = {}) {
      const label = options.back ? '◆' : cardLabel(card);
      const klass = 'speed-card' + (options.back ? ' back' : '') + (options.red ? ' red' : '') + (options.selected ? ' selected' : '') + (options.playable ? ' playable' : '') + (options.pending ? ' pending' : '');
      const button = btn(label, klass, options.onClick || (() => {}));
      button.disabled = !!options.disabled;
      button.setAttribute('aria-label', options.back ? 'Hidden card' : `${RANKS[card.rank]} of ${['spades','hearts','diamonds','clubs'][card.suit]}${options.playable ? ', playable' : ''}`);
      parent.append(button); return button;
    }
    function render() {
      const v = currentView(); if (!v || destroyed) return;
      const hands = onlineGuest ? [v.role === 1 ? v.hand : null, v.role === 2 ? v.hand : null] : state.hands;
      const handCounts = onlineGuest ? (v.role === 1 ? [v.hand.length, v.opponentHandCount] : [v.opponentHandCount, v.hand.length]) : state.hands.map(h => h.length);
      const stocks = v.stockCounts, reserveCounts = v.reserveCounts;
      stats.replaceChildren(makeStat(1, handCounts[0], stocks[0], reserveCounts[0], (onlineGuest ? v.prioritySide : state.prioritySide) === 1), makeStat(2, handCounts[1], stocks[1], reserveCounts[1], (onlineGuest ? v.prioritySide : state.prioritySide) === 2));
      reserves.replaceChildren();
      for (let side = 1; side <= 2; side++) {
        const box = el('div', 'speed-reserve'); box.append(el('span', 'speed-pile-label', `P${side} RESERVE`), el('strong', 'speed-pile-count', String(reserveCounts[side - 1]))); reserves.append(box);
      }
      center.replaceChildren();
      (v.centers || []).forEach((card, pile) => {
        const b = btn(card ? cardLabel(card) : 'Loading…', 'speed-center-pile' + (card && RED.has(card.suit) ? ' red' : '') + (selected ? ' target-ready' : ''), () => {
          if (!selected || onlineGuest && pendingCard) return;
          submit({ type: 'play', cardId: selected, pile }, api.isLocal ? selectedSide : ownSide);
        });
        b.disabled = !card || !selected || (onlineGuest && !!pendingCard);
        b.setAttribute('aria-label', `Centre pile ${pile + 1}${card ? `, ${cardLabel(card)}` : ''}. Play selected card here.`);
        center.append(b);
      });
      handPanels.replaceChildren();
      for (let side = 1; side <= 2; side++) {
        if (api.isOnline && side !== ownSide) {
          const panel = el('section', 'speed-hand-panel player-' + side);
          panel.append(el('div', 'speed-hand-label', `PLAYER ${side} · HIDDEN HAND`));
          const cards = el('div', 'speed-hand');
          for (let i = 0; i < handCounts[side - 1]; i++) addCard(cards, null, { back: true, disabled: true });
          panel.append(cards, el('div', 'speed-legal-count', 'Cards stay private until played.'));
          handPanels.append(panel); continue;
        }
        const hand = onlineGuest ? v.hand : state.hands[side - 1];
        const panel = el('section', 'speed-hand-panel player-' + side + (side === ownSide ? ' own' : ''));
        panel.append(el('div', 'speed-hand-label', `${side === ownSide ? 'YOUR HAND' : `PLAYER ${side} HAND`}`));
        const cards = el('div', 'speed-hand');
        for (const card of hand || []) {
          let playable = false;
          if (!onlineGuest) playable = [0,1].some(pile => isLegalPlay(state, side, card, pile));
          else if (projection && projection.centers?.length === 2) playable = projection.centers.some(top => wrapsAdjacent(card.rank, top.rank));
          const isPending = pendingCard === card.id;
          const controllable = api.isLocal || side === ownSide;
          addCard(cards, card, { red: RED.has(card.suit), selected: selected === card.id && selectedSide === side, playable, pending: isPending, disabled: !controllable || (onlineGuest && !!pendingCard), onClick: () => { if (!controllable || onlineGuest && pendingCard) return; selected = selected === card.id && selectedSide === side ? null : card.id; selectedSide = side; render(); } });
        }
        panel.append(cards);
        const actionRow = el('div', 'speed-hand-actions');
        actionRow.append(el('span', 'speed-legal-count', `${hand?.length || 0} cards · ${hand?.filter(card => !onlineGuest && legalPlays(state, side).some(a => a.cardId === card.id)).length || (onlineGuest ? ' ' : 0)} playable`));
        const clear = btn('Clear selection', 'ghost-btn speed-clear', () => { selected = null; render(); }); clear.disabled = !selected || (!api.isLocal && side !== ownSide); actionRow.append(clear); panel.append(actionRow); handPanels.append(panel);
      }
      footer.replaceChildren();
      const played = onlineGuest ? v.playedCount : state.played.length;
      footer.append(el('span', '', `Played cards: ${played} · Reserve rebuilds: ${v.recycleCount}`), el('span', '', api.isOnline ? 'Host-authoritative online race' : api.isBot ? 'Human vs bot' : 'Two-player shared screen'));
      if (onlineGuest) {
        summary.textContent = pendingCard ? 'Your card is submitted. The host is resolving the simultaneous action window.' : `Your hand: ${v.hand.length} · Opponent: ${v.opponentHandCount} · No turns; play when ready.`;
        setStatus(v.over ? (v.winner === 0 ? 'Speed ended in a draw.' : `Player ${v.winner} wins!`) : pendingCard ? 'Waiting for the host to resolve the action window.' : 'Select a card, then choose either centre pile.');
      } else {
        summary.textContent = state.over ? (state.winner === 0 ? 'Stalemate. The match is a draw.' : `Player ${state.winner} emptied their hand and stock.`) : `Playable: P1 ${legalPlays(state,1).length} · P2 ${legalPlays(state,2).length}. ${pending.length ? 'Resolving simultaneous inputs…' : 'Both players may act now.'}`;
        setStatus(state.over ? 'Speed complete.' : `${pending.length ? 'Input window open' : 'Both players ready'} · ${WINDOW_MS} ms deterministic resolution.`);
      }
    }
    function syncGuestProjection() {
      if (!api.isOnline || api.role !== 1) return false;
      return api.syncNetworkState ? api.syncNetworkState() : false;
    }
    function scheduleFlush() {
      if (flushTimer !== null) return;
      flushTimer = api.timer(() => { flushTimer = null; flush(); }, WINDOW_MS);
    }
    function queueIntent(action, side, seq = 0) {
      if (destroyed || !state || state.over || !exactAction(action) || ![1,2].includes(side) ||
        pending.some(item => item.side === side) || !isLegalPlay(state, side, state.hands[side - 1].find(card => card.id === action.cardId), action.pile)) return false;
      pending.push({ action: { ...action }, side, seq: seq || null });
      render(); scheduleFlush(); return true;
    }
    function flush() {
      if (destroyed || !state || state.over) return;
      const batch = pending.splice(0);
      if (!batch.length) { maybeFlip(); return; }
      const ordered = batch.slice().sort((a,b) => a.side === b.side ? 0 : a.side === state.prioritySide ? -1 : 1);
      state.prioritySide = 3 - state.prioritySide;
      const results = [];
      for (const item of ordered) {
        const accepted = !state.over && playNow(state, item.action, item.side);
        results.push({ side: item.side, accepted, seq: item.seq });
        if (state.over) break;
      }
      if (state.over) {
        for (const item of batch) if (!results.some(result => result.seq === item.seq && result.side === item.side)) results.push({ side: item.side, accepted: false, seq: item.seq });
      } else maybeFlip();
      state.lastBatch = results.map(row => ({ side: row.side, accepted: row.accepted, seq: row.seq }));
      for (const result of results) if (result.seq) api.ackRaceIntent?.(result.seq, result.accepted);
      selected = null;
      if (state.over) api.finish(state.winner);
      render(); syncGuestProjection();
      if (!state.over && api.isBot) scheduleBot();
      if (!state.over && !legalPlays(state,1).length && !legalPlays(state,2).length) scheduleNoMoveCheck();
    }
    function maybeFlip() {
      if (state.over || legalPlays(state,1).length || legalPlays(state,2).length) return false;
      const result = flipReserves(state);
      if (result.draw) { api.finish(0); render(); syncGuestProjection(); return true; }
      state.lastBatch = [];
      render(); syncGuestProjection();
      return true;
    }
    function scheduleNoMoveCheck() {
      if (destroyed || state.over) return;
      api.timer(() => { if (!destroyed && !pending.length && !state.over && !legalPlays(state,1).length && !legalPlays(state,2).length) { maybeFlip(); scheduleBot(); if (!state.over && !legalPlays(state,1).length && !legalPlays(state,2).length) scheduleNoMoveCheck(); } }, 250);
    }
    function submit(action, side) {
      if (onlineGuest) {
        if (pendingCard) return false;
        const result = api.dispatchRace(action, side);
        if (!result || typeof result !== 'object' || !Number.isSafeInteger(result.seq)) return false;
        pendingCard = action.cardId; pendingSeqs.add(result.seq); selected = null; render(); return true;
      }
      return api.dispatchRace(action, side) === true;
    }
    function handleRaceAck(seq, accepted) {
      if (!Number.isSafeInteger(seq) || !pendingSeqs.has(seq)) return;
      pendingSeqs.delete(seq); pendingCard = null;
      summary.textContent = accepted ? 'Action accepted. Waiting for the shared board update.' : 'That card was no longer legal. Choose another card.';
      render();
    }
    function applyProjection(snapshot, recipient) {
      if (recipient !== 2 || !validProjection(snapshot, 2)) return false;
      if (snapshot.seed !== api.seed || (projection && snapshot.ply < projection.ply)) return false;
      view = clone(snapshot); projection = clone(snapshot); pendingCard = null; pendingSeqs.clear(); selected = null; render();
      if (snapshot.over) api.finish(snapshot.winner);
      return true;
    }
    function fullSnapshot() { return clone(state); }
    function applyFullSnapshot(snapshot) {
      if (onlineGuest || !validFullState(snapshot)) return false;
      state = clone(snapshot); pending = []; selected = null; render(); if (state.over) api.finish(state.winner); return true;
    }
    function scoreBotMove() {
      const moves = legalPlays(state, 2);
      if (!moves.length) return null;
      moves.sort((a,b) => {
        const ca = state.hands[1].find(c => c.id === a.cardId), cb = state.hands[1].find(c => c.id === b.cardId);
        const diversity = card => {
          const remaining = state.hands[1].filter(c => c.id !== card.id);
          return remaining.reduce((sum,c) => sum + (wrapsAdjacent(c.rank, card.rank) ? 1 : 0), 0);
        };
        return diversity(cb) - diversity(ca) || (a.pile - b.pile);
      });
      return moves[0];
    }
    function scheduleBot() {
      if (!api.isBot || state?.over || destroyed) return;
      if (botTimer !== null) return;
      botTimer = api.timer(() => {
        botTimer = null;
        if (destroyed || state.over || !api.isBot) return;
        const move = scoreBotMove();
        if (move) submit(move, 2);
        else if (!legalPlays(state,1).length && !legalPlays(state,2).length && !pending.length) { maybeFlip(); scheduleBot(); }
        else scheduleBot();
      }, 155);
    }
    if (!onlineGuest) {
      api.onRaceInput((action, side, seq) => {
        if (api.isOnline && side === 2 && (!Number.isSafeInteger(seq) || seq < 1 || seq > 1000000)) return false;
        return queueIntent(action, side, seq);
      });
      api.setSnapshot(fullSnapshot, applyFullSnapshot);
    } else {
      api.setSnapshot(() => clone(view), snapshot => applyProjection(snapshot, 2));
    }
    api.setNetworkState(recipient => onlineGuest ? (recipient === 2 ? clone(view) : null) : projectState(state, recipient), applyProjection);
    api.setNetworkActions((action, actor, recipient) => recipient === 1 && exactAction(action) ? clone(action) : null, () => false);
    api.onRaceAck(handleRaceAck);
    render();
    if (!onlineGuest && api.isBot) scheduleBot();
    if (!onlineGuest && !api.isBot) scheduleNoMoveCheck();
    return () => { destroyed = true; pending.length = 0; pendingSeqs.clear(); selected = null; selectedSide = 1; };
  }

  global.DUO_SPEED_GAMES = Object.freeze({ speed: Object.freeze({ mount }) });
  global.DUO_SPEED_RULES = Object.freeze({ WINDOW_MS, RANKS, SUITS, makeDeck, makeInitialState, wrapsAdjacent, validCard, exactAction, isLegalPlay, legalPlays, playNow, recycleReserves, flipReserves, validFullState, projectState, validProjection, makeGuestView, cardLabel });
})(window);
