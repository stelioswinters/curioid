/* DUO Cuttle engine: classic two-player 52-card rules with recipient-safe hand projections. */
(function (global) {
  'use strict';

  const SUITS = Object.freeze(['♣', '♦', '♥', '♠']);
  const SUIT_NAMES = Object.freeze(['clubs', 'diamonds', 'hearts', 'spades']);
  const RANKS = Object.freeze(['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']);
  const TARGETS = Object.freeze([21, 14, 10, 7, 5]);
  const EFFECT_FOR_RANK = Object.freeze({
    1: 'wipe-points', 2: 'scrap-permanent', 3: 'retrieve', 4: 'force-discard',
    5: 'draw-two', 6: 'wipe-permanents', 7: 'seven', 9: 'return-permanent'
  });
  const EFFECT_RANK = Object.freeze(Object.fromEntries(Object.entries(EFFECT_FOR_RANK).map(([rank, effect]) => [effect, Number(rank)])));
  const clone = value => JSON.parse(JSON.stringify(value));
  const exactKeys = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).sort().join(',') === keys.slice().sort().join(',');
  const cardId = card => `${card.suit}-${card.rank}`;
  const validCard = card => !!card && typeof card === 'object' && !Array.isArray(card) &&
    exactKeys(card, ['id', 'rank', 'suit']) && Number.isInteger(card.suit) && card.suit >= 0 && card.suit < 4 &&
    Number.isInteger(card.rank) && card.rank >= 1 && card.rank <= 13 && card.id === cardId(card);

  function makeDeck() {
    const deck = [];
    for (let suit = 0; suit < 4; suit++) for (let rank = 1; rank <= 13; rank++) deck.push({ id: `${suit}-${rank}`, rank, suit });
    return deck;
  }
  function nextRandom(state) {
    let x = (state + 0x6D2B79F5) >>> 0, t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return { state: x, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
  }
  function shuffleDeck(seed) {
    const deck = makeDeck(); let state = (seed >>> 0) || 1;
    for (let i = deck.length - 1; i > 0; i--) {
      const sample = nextRandom(state); state = sample.state;
      const j = Math.floor(sample.value * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return { deck, rngState: state };
  }
  function makeInitialState(seed = 1, dealer = 2) {
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff || ![1, 2].includes(dealer)) return null;
    const shuffled = shuffleDeck(seed), deck = shuffled.deck;
    const hands = [[], []];
    hands[dealer - 1] = deck.splice(0, 6);
    hands[2 - dealer] = deck.splice(0, 5);
    return {
      version: 1, seed: seed >>> 0, rngState: shuffled.rngState, dealer, hands, deck,
      scrap: [], points: [], permanents: [], turn: 3 - dealer, phase: 'turn', passes: 0,
      pending: null, over: false, winner: null, ply: 0
    };
  }
  function pointValue(card) { return card && card.rank >= 1 && card.rank <= 10 ? card.rank : 0; }
  function pointController(point) { return point.jacks.length % 2 ? 3 - point.baseOwner : point.baseOwner; }
  function kingCount(state, side) { return state.permanents.filter(item => item.card.rank === 13 && item.owner === side).length; }
  function targetScore(state, side) { return TARGETS[Math.min(4, kingCount(state, side))]; }
  function pointScore(state, side) {
    return state.points.reduce((sum, point) => sum + (pointController(point) === side ? pointValue(point.card) : 0), 0);
  }
  function queenCount(state, side) { return state.permanents.filter(item => item.card.rank === 12 && item.owner === side).length; }
  function hasQueen(state, side) { return queenCount(state, side) > 0; }
  function jackCards(point) { return point.jacks.map(item => item.card); }
  function permanentCount(state) { return state.permanents.length + state.points.reduce((sum, point) => sum + point.jacks.length, 0); }

  function findPoint(state, id) { return state.points.find(point => point.card.id === id) || null; }
  function findPermanent(state, id) {
    for (const item of state.permanents) if (item.card.id === id) return { kind: 'permanent', item };
    for (const point of state.points) {
      const index = point.jacks.findIndex(jack => jack.card.id === id);
      if (index >= 0) return { kind: 'jack', point, index, item: point.jacks[index] };
    }
    return null;
  }
  function permanentController(found) { return found.kind === 'permanent' ? found.item.owner : pointController(found.point); }
  function canTargetPermanent(state, id, actor) {
    const found = findPermanent(state, id);
    if (!found) return false;
    const controller = permanentController(found);
    return controller === actor || !hasQueen(state, controller) || (found.kind === 'permanent' && found.item.card.rank === 12);
  }
  function canTargetPointWithJack(state, point, actor) {
    const controller = pointController(point);
    return controller === actor || !hasQueen(state, controller);
  }
  function scuttleBeats(attack, target) {
    return attack.rank > target.rank || (attack.rank === target.rank && attack.suit > target.suit);
  }
  function scuttleTargets(state, actor, card) {
    if (!validCard(card) || card.rank > 10) return [];
    return state.points.filter(point => pointController(point) !== actor && scuttleBeats(card, point.card));
  }
  function jackTargets(state, actor) {
    return state.points.filter(point => canTargetPointWithJack(state, point, actor));
  }
  function effectTargets(state, actor, effect) {
    if (effect === 'scrap-permanent' || effect === 'return-permanent') {
      const ids = [...state.permanents.map(item => item.card.id), ...state.points.flatMap(point => point.jacks.map(jack => jack.card.id))];
      return ids.filter(id => canTargetPermanent(state, id, actor));
    }
    return [];
  }
  function legalEffects(state, actor, card) {
    if (!validCard(card) || ![1, 2, 3, 4, 5, 6, 7, 9].includes(card.rank)) return [];
    const effect = EFFECT_FOR_RANK[card.rank];
    if (effect === 'wipe-points' && state.points.length) return [effect];
    if (effect === 'scrap-permanent' && effectTargets(state, actor, effect).length) return [effect];
    if (effect === 'retrieve' && state.scrap.length) return [effect];
    if (effect === 'force-discard' && state.hands[2 - actor].length) return [effect];
    if (effect === 'draw-two' && state.deck.length) return [effect];
    if (effect === 'wipe-permanents' && permanentCount(state)) return [effect];
    if (effect === 'seven' && state.deck.length) return [effect];
    if (effect === 'return-permanent' && effectTargets(state, actor, effect).length) return [effect];
    return [];
  }
  function cardHasLegalPlay(state, actor, card) {
    if (!validCard(card)) return false;
    if (card.rank >= 1 && card.rank <= 10) return true; // Every point card can always be laid.
    if ([8, 12, 13].includes(card.rank)) return true;
    if (card.rank === 11) return jackTargets(state, actor).length > 0;
    return legalEffects(state, actor, card).length > 0;
  }

  function removeFromHand(state, side, id) {
    const hand = state.hands[side - 1], index = hand.findIndex(card => card.id === id);
    if (index < 0) return null;
    return hand.splice(index, 1)[0];
  }
  function pushScrap(state, card) { if (validCard(card)) state.scrap.push(card); }
  function scrapPoint(state, pointId) {
    const index = state.points.findIndex(point => point.card.id === pointId);
    if (index < 0) return false;
    const [point] = state.points.splice(index, 1);
    pushScrap(state, point.card);
    for (const jack of point.jacks) pushScrap(state, jack.card);
    return true;
  }
  function removePermanent(state, id, disposition) {
    const found = findPermanent(state, id);
    if (!found) return false;
    if (found.kind === 'permanent') {
      state.permanents.splice(state.permanents.indexOf(found.item), 1);
      if (disposition === 'return') state.hands[found.item.owner - 1].push(found.item.card);
      else pushScrap(state, found.item.card);
    } else {
      const currentController = pointController(found.point);
      const [jack] = found.point.jacks.splice(found.index, 1);
      if (disposition === 'return') state.hands[currentController - 1].push(jack.card);
      else pushScrap(state, jack.card);
    }
    return true;
  }
  function scrapAllPoints(state) {
    for (const point of state.points) {
      pushScrap(state, point.card);
      for (const jack of point.jacks) pushScrap(state, jack.card);
    }
    state.points = [];
  }
  function scrapAllPermanents(state) {
    for (const item of state.permanents) pushScrap(state, item.card);
    state.permanents = [];
    for (const point of state.points) {
      for (const jack of point.jacks) pushScrap(state, jack.card);
      point.jacks = [];
    }
  }
  function finishGame(state, winner) {
    state.over = true; state.winner = winner; state.phase = 'complete'; state.pending = null;
  }
  function checkWinner(state, actor) {
    if (state.over) return true;
    if ([1, 2].includes(actor) && pointScore(state, actor) >= targetScore(state, actor)) { finishGame(state, actor); return true; }
    const other = [1, 2].includes(actor) ? 3 - actor : 0;
    if (other && pointScore(state, other) >= targetScore(state, other)) { finishGame(state, other); return true; }
    return false;
  }
  function finishTurn(state, actor) {
    if (checkWinner(state, actor)) return;
    state.pending = null; state.phase = 'turn'; state.passes = 0; state.turn = 3 - actor;
  }
  function scrapPending(state) {
    const pending = state.pending;
    if (!pending) return;
    if (pending.card) pushScrap(state, pending.card);
    for (const row of pending.counterCards) pushScrap(state, row.card);
    for (const card of pending.completionCards) pushScrap(state, card);
  }
  function finishPending(state, nextTurn) {
    const actor = state.pending?.actor || (nextTurn === 1 ? 2 : 1);
    scrapPending(state);
    state.pending = null; state.phase = 'turn'; state.passes = 0;
    if (!checkWinner(state, actor)) state.turn = nextTurn;
  }
  function canCounter(state, actor) {
    return !hasQueen(state, actor) && state.hands[2 - actor].some(card => card.rank === 2);
  }
  function drawFromDeck(state, side) {
    if (!state.deck.length) return null;
    const card = state.deck.pop(); state.hands[side - 1].push(card); return card;
  }
  function beginEffect(state, actor, card, effect, targetId = null, completionCards = []) {
    state.pending = { actor, card, effect, targetId, counterCards: [], completionCards: completionCards.slice(), forcedCardId: null };
    state.passes = 0;
    if (canCounter(state, actor)) { state.phase = 'counter'; state.turn = 3 - actor; }
    else resolvePending(state);
  }
  function continueSeven(state) {
    const pending = state.pending;
    if (!pending) return false;
    if (pending.card) pending.completionCards.push(pending.card);
    for (const row of pending.counterCards) pushScrap(state, row.card);
    pending.card = null; pending.effect = 'seven-play'; pending.targetId = null; pending.counterCards = [];
    const drawn = drawFromDeck(state, pending.actor);
    if (!drawn) { finishPending(state, 3 - pending.actor); return true; }
    pending.forcedCardId = drawn.id; state.phase = 'seven-play'; state.turn = pending.actor;
    return true;
  }
  function resolvePending(state) {
    const pending = state.pending;
    if (!pending) return false;
    const actor = pending.actor, other = 3 - actor;
    switch (pending.effect) {
      case 'wipe-points':
        scrapAllPoints(state); finishPending(state, other); return true;
      case 'scrap-permanent':
        if (!removePermanent(state, pending.targetId, 'scrap')) return false;
        finishPending(state, other); return true;
      case 'retrieve':
        if (!state.scrap.length) { finishPending(state, other); return true; }
        state.phase = 'retrieve'; state.turn = actor; return true;
      case 'force-discard':
        if (!state.hands[other - 1].length) { finishPending(state, other); return true; }
        state.phase = 'discard'; state.turn = other; return true;
      case 'draw-two':
        drawFromDeck(state, actor); drawFromDeck(state, actor); finishPending(state, other); return true;
      case 'wipe-permanents':
        scrapAllPermanents(state); finishPending(state, other); return true;
      case 'seven':
        continueSeven(state); return true;
      case 'return-permanent':
        if (!removePermanent(state, pending.targetId, 'return')) return false;
        finishPending(state, other); return true;
      default: return false;
    }
  }
  function cancelPending(state) {
    const actor = state.pending.actor;
    scrapPending(state); state.pending = null; state.phase = 'turn'; state.passes = 0;
    if (!checkWinner(state, actor)) state.turn = 3 - actor;
    return true;
  }
  function expectedEffectAction(card, action) {
    return !!card && action && action.effect === EFFECT_FOR_RANK[card.rank];
  }
  function validActionShape(action) {
    if (!action || typeof action !== 'object' || Array.isArray(action) || typeof action.type !== 'string') return false;
    switch (action.type) {
      case 'draw': case 'pass': case 'pass-counter': return exactKeys(action, ['type']);
      case 'counter': case 'point': case 'permanent': case 'discard-drawn':
      case 'retrieve': return exactKeys(action, ['type', 'cardId']) && typeof action.cardId === 'string';
      case 'scuttle': case 'jack': return exactKeys(action, ['type', 'cardId', 'targetId']) && typeof action.cardId === 'string' && typeof action.targetId === 'string';
      case 'effect': {
        const allowed = action.targetId === undefined ? ['type', 'cardId', 'effect'] : ['type', 'cardId', 'effect', 'targetId'];
        return exactKeys(action, allowed) && typeof action.cardId === 'string' && typeof action.effect === 'string' && (action.targetId === undefined || typeof action.targetId === 'string');
      }
      case 'discard': return exactKeys(action, ['type', 'cardIds']) && Array.isArray(action.cardIds) && action.cardIds.length <= 2 && action.cardIds.every(id => typeof id === 'string') && new Set(action.cardIds).size === action.cardIds.length;
      default: return false;
    }
  }
  function cardActionsLegal(state, action, actor, forced) {
    const hand = state.hands[actor - 1], card = hand.find(item => item.id === action.cardId);
    if (!card || (forced && action.cardId !== state.pending?.forcedCardId)) return false;
    switch (action.type) {
      case 'point': return card.rank >= 1 && card.rank <= 10;
      case 'scuttle': return card.rank >= 1 && card.rank <= 10 && !!findPoint(state, action.targetId) && scuttleTargets(state, actor, card).some(point => point.card.id === action.targetId);
      case 'permanent': return [8, 12, 13].includes(card.rank);
      case 'jack': return card.rank === 11 && !!findPoint(state, action.targetId) && jackTargets(state, actor).some(point => point.card.id === action.targetId);
      case 'effect': {
        if (!expectedEffectAction(card, action) || !legalEffects(state, actor, card).includes(action.effect)) return false;
        const targets = effectTargets(state, actor, action.effect);
        if (['scrap-permanent', 'return-permanent'].includes(action.effect)) return typeof action.targetId === 'string' && targets.includes(action.targetId);
        return action.targetId === undefined;
      }
      case 'discard-drawn': return forced && !cardHasLegalPlay(state, actor, card);
      default: return false;
    }
  }
  function actionIsLegal(state, action, actor) {
    if (!state || state.over || ![1, 2].includes(actor) || actor !== state.turn || !validActionShape(action)) return false;
    if (state.phase === 'turn') {
      if (action.type === 'draw') return state.deck.length > 0;
      if (action.type === 'pass') return state.deck.length === 0;
      return ['point', 'scuttle', 'permanent', 'jack', 'effect'].includes(action.type) && cardActionsLegal(state, action, actor, false);
    }
    if (state.phase === 'counter') {
      if (action.type === 'pass-counter') return true;
      if (action.type !== 'counter' || hasQueen(state, state.pending.actor)) return false;
      const card = state.hands[actor - 1].find(item => item.id === action.cardId);
      return !!card && card.rank === 2;
    }
    if (state.phase === 'discard') {
      if (action.type !== 'discard') return false;
      const expected = Math.min(2, state.hands[actor - 1].length);
      return expected > 0 && action.cardIds.length === expected && action.cardIds.every(id => state.hands[actor - 1].some(card => card.id === id));
    }
    if (state.phase === 'retrieve') {
      return action.type === 'retrieve' && state.scrap.some(card => card.id === action.cardId);
    }
    if (state.phase === 'seven-play') {
      if (action.type === 'discard-drawn') return cardActionsLegal(state, action, actor, true);
      return ['point', 'scuttle', 'permanent', 'jack', 'effect'].includes(action.type) && cardActionsLegal(state, action, actor, true);
    }
    return false;
  }
  function performCardAction(state, action, actor, forced = false) {
    const card = removeFromHand(state, actor, action.cardId);
    if (!card) return false;
    const afterSeven = forced ? state.pending.completionCards.slice() : null;
    if (forced && action.type === 'effect') {
      beginEffect(state, actor, card, action.effect, action.targetId || null, afterSeven);
      return true;
    }
    switch (action.type) {
      case 'point':
        state.points.push({ card, baseOwner: actor, jacks: [] });
        if (forced) finishPending(state, 3 - actor); else finishTurn(state, actor);
        return true;
      case 'scuttle':
        scrapPoint(state, action.targetId); pushScrap(state, card);
        if (forced) finishPending(state, 3 - actor); else finishTurn(state, actor);
        return true;
      case 'permanent':
        state.permanents.push({ card, owner: actor });
        if (forced) finishPending(state, 3 - actor); else finishTurn(state, actor);
        return true;
      case 'jack': {
        const point = findPoint(state, action.targetId);
        if (!point) return false;
        point.jacks.push({ card, owner: actor });
        if (forced) finishPending(state, 3 - actor); else finishTurn(state, actor);
        return true;
      }
      case 'discard-drawn':
        pushScrap(state, card); finishPending(state, 3 - actor); return true;
      default: return false;
    }
  }
  function applyActionMutable(state, action, actor) {
    if (!actionIsLegal(state, action, actor)) return false;
    if (state.phase === 'counter') {
      if (action.type === 'counter') {
        const card = removeFromHand(state, actor, action.cardId);
        state.pending.counterCards.push({ card, owner: actor });
        state.turn = 3 - actor;
      } else {
        if (state.pending.counterCards.length % 2 === 0) resolvePending(state);
        else cancelPending(state);
      }
      state.ply++;
      return validState(state);
    }
    if (state.phase === 'discard') {
      for (const id of action.cardIds) pushScrap(state, removeFromHand(state, actor, id));
      finishPending(state, 3 - state.pending.actor);
      state.ply++;
      return validState(state);
    }
    if (state.phase === 'retrieve') {
      const index = state.scrap.findIndex(card => card.id === action.cardId);
      const [card] = state.scrap.splice(index, 1); state.hands[actor - 1].push(card);
      finishPending(state, 3 - state.pending.actor);
      state.ply++;
      return validState(state);
    }
    if (state.phase === 'seven-play') {
      const ok = performCardAction(state, action, actor, true);
      if (!ok) return false;
      state.ply++;
      return validState(state);
    }
    if (action.type === 'draw') {
      if (!drawFromDeck(state, actor)) return false;
      finishTurn(state, actor);
    } else if (action.type === 'pass') {
      state.passes++;
      if (state.passes >= 3) finishGame(state, 0);
      else state.turn = 3 - actor;
    } else {
      const card = state.hands[actor - 1].find(item => item.id === action.cardId);
      if (!card) return false;
      if (action.type === 'effect') {
        const played = removeFromHand(state, actor, action.cardId);
        beginEffect(state, actor, played, action.effect, action.targetId || null, []);
      } else {
        const ok = performCardAction(state, action, actor, false);
        if (!ok) return false;
      }
    }
    state.ply++;
    return validState(state);
  }

  // Apply on a draft and commit only after the complete state passes validation.
  // Rejected actions therefore cannot leave a partially changed live match.
  function applyAction(state, action, actor) {
    if (!validState(state)) return false;
    const draft = clone(state);
    if (!applyActionMutable(draft, action, actor) || !validState(draft)) return false;
    Object.assign(state, draft);
    return true;
  }

  function validPending(pending, phase, hands) {
    if (!pending || typeof pending !== 'object' || Array.isArray(pending) ||
      !exactKeys(pending, ['actor', 'card', 'effect', 'targetId', 'counterCards', 'completionCards', 'forcedCardId']) ||
      ![1, 2].includes(pending.actor) || (pending.card !== null && (!validCard(pending.card) || !Object.values(EFFECT_FOR_RANK).includes(pending.effect) || EFFECT_FOR_RANK[pending.card.rank] !== pending.effect)) ||
      !['wipe-points', 'scrap-permanent', 'retrieve', 'force-discard', 'draw-two', 'wipe-permanents', 'seven', 'return-permanent', 'seven-play'].includes(pending.effect) ||
      (pending.targetId !== null && typeof pending.targetId !== 'string') || !Array.isArray(pending.counterCards) || pending.counterCards.length > 52 ||
      pending.counterCards.some((row, i) => !row || !exactKeys(row, ['card', 'owner']) || !validCard(row.card) || row.card.rank !== 2 || row.owner !== (i % 2 === 0 ? 3 - pending.actor : pending.actor)) ||
      !Array.isArray(pending.completionCards) || pending.completionCards.length > 52 || pending.completionCards.some(card => !validCard(card) || card.rank !== 7) ||
      (pending.forcedCardId !== null && typeof pending.forcedCardId !== 'string')) return false;
    if (phase === 'seven-play') return pending.effect === 'seven-play' && pending.card === null && !!pending.forcedCardId && hands[pending.actor - 1].some(card => card.id === pending.forcedCardId) && pending.targetId === null;
    if (pending.effect === 'seven-play' || pending.forcedCardId !== null || !pending.card) return false;
    const needsTarget = pending.effect === 'scrap-permanent' || pending.effect === 'return-permanent';
    return needsTarget === (typeof pending.targetId === 'string');
  }
  function allStateCards(state) {
    const cards = [...state.hands[0], ...state.hands[1], ...state.deck, ...state.scrap];
    for (const point of state.points) { cards.push(point.card); for (const jack of point.jacks) cards.push(jack.card); }
    for (const item of state.permanents) cards.push(item.card);
    if (state.pending) {
      if (state.pending.card) cards.push(state.pending.card);
      for (const row of state.pending.counterCards) cards.push(row.card);
      cards.push(...state.pending.completionCards);
    }
    return cards;
  }
  function validState(state) {
    try {
      if (!state || typeof state !== 'object' || Array.isArray(state) ||
        !exactKeys(state, ['version', 'seed', 'rngState', 'dealer', 'hands', 'deck', 'scrap', 'points', 'permanents', 'turn', 'phase', 'passes', 'pending', 'over', 'winner', 'ply']) ||
        state.version !== 1 || !Number.isSafeInteger(state.seed) || state.seed < 0 || state.seed > 0xffffffff ||
        !Number.isSafeInteger(state.rngState) || state.rngState < 0 || state.rngState > 0xffffffff || ![1, 2].includes(state.dealer) ||
        !Array.isArray(state.hands) || state.hands.length !== 2 || state.hands.some(hand => !Array.isArray(hand) || hand.length > 52 || !hand.every(validCard)) ||
        !Array.isArray(state.deck) || state.deck.length > 52 || !state.deck.every(validCard) ||
        !Array.isArray(state.scrap) || state.scrap.length > 52 || !state.scrap.every(validCard) ||
        !Array.isArray(state.points) || state.points.length > 52 || state.points.some(point => !point || !exactKeys(point, ['card', 'baseOwner', 'jacks']) || !validCard(point.card) || point.card.rank > 10 || ![1, 2].includes(point.baseOwner) || !Array.isArray(point.jacks) || point.jacks.some(jack => !jack || !exactKeys(jack, ['card', 'owner']) || !validCard(jack.card) || jack.card.rank !== 11 || ![1, 2].includes(jack.owner))) ||
        !Array.isArray(state.permanents) || state.permanents.length > 52 || state.permanents.some(item => !item || !exactKeys(item, ['card', 'owner']) || !validCard(item.card) || ![8, 12, 13].includes(item.card.rank) || ![1, 2].includes(item.owner)) ||
        ![1, 2].includes(state.turn) || !['turn', 'counter', 'discard', 'retrieve', 'seven-play', 'complete'].includes(state.phase) ||
        !Number.isInteger(state.passes) || state.passes < 0 || state.passes > (state.over && state.winner === 0 ? 3 : 2) || (state.deck.length > 0 && state.passes !== 0) ||
        typeof state.over !== 'boolean' || (state.winner !== null && ![0, 1, 2].includes(state.winner)) || state.over !== (state.winner !== null) ||
        !Number.isSafeInteger(state.ply) || state.ply < 0 || state.ply > 1000000) return false;
      if (state.pending !== null && !validPending(state.pending, state.phase, state.hands)) return false;
      if (state.pending && ['scrap-permanent', 'return-permanent'].includes(state.pending.effect)) {
        if (!findPermanent(state, state.pending.targetId) || !canTargetPermanent(state, state.pending.targetId, state.pending.actor)) return false;
      }
      if ((state.phase === 'turn' || state.phase === 'complete') && state.pending !== null) return false;
      if (['counter', 'discard', 'retrieve', 'seven-play'].includes(state.phase) && state.pending === null) return false;
      if (state.phase === 'counter' && (state.turn !== (state.pending.counterCards.length % 2 === 0 ? 3 - state.pending.actor : state.pending.actor) || hasQueen(state, state.pending.actor))) return false;
      if (state.phase === 'discard' && (state.pending.effect !== 'force-discard' || state.turn !== 3 - state.pending.actor || !state.hands[state.turn - 1].length)) return false;
      if (state.phase === 'retrieve' && (state.pending.effect !== 'retrieve' || state.turn !== state.pending.actor || !state.scrap.length)) return false;
      if (state.phase === 'seven-play' && (state.turn !== state.pending.actor || !state.hands[state.turn - 1].some(card => card.id === state.pending.forcedCardId))) return false;
      if ((state.phase === 'complete') !== state.over || (state.over && (state.pending !== null || state.winner === null))) return false;
      if (state.over && state.winner === 0 && state.passes < 3) return false;
      const cards = allStateCards(state);
      if (cards.length !== 52 || cards.some(card => !validCard(card)) || new Set(cards.map(card => card.id)).size !== 52) return false;
      return true;
    } catch { return false; }
  }
  function projectState(state, role) {
    if (!validState(state) || ![1, 2].includes(role)) return null;
    const own = role - 1, opponent = 2 - role;
    const canSeeOpponent = state.over || state.permanents.some(item => item.card.rank === 8 && item.owner === role);
    const ownHandExposed = state.over || state.permanents.some(item => item.card.rank === 8 && item.owner === 3 - role);
    const pending = state.pending ? {
      actor: state.pending.actor,
      card: state.pending.card ? { ...state.pending.card } : null,
      effect: state.pending.effect,
      targetId: state.pending.targetId,
      counterCards: state.pending.counterCards.map(row => ({ card: { ...row.card }, owner: row.owner })),
      completionCards: state.pending.completionCards.map(card => ({ ...card })),
      forcedCardId: (state.pending.actor === role || canSeeOpponent) ? state.pending.forcedCardId : null
    } : null;
    return {
      version: 1, role, dealer: state.dealer, phase: state.phase, turn: state.turn,
      hand: state.hands[own].map(card => ({ ...card })),
      opponentHand: canSeeOpponent ? state.hands[opponent].map(card => ({ ...card })) : null,
      opponentHandCount: state.hands[opponent].length, opponentHandExposed: ownHandExposed,
      points: state.points.map(point => ({ card: { ...point.card }, baseOwner: point.baseOwner, jacks: point.jacks.map(jack => ({ card: { ...jack.card }, owner: jack.owner })) })),
      permanents: state.permanents.map(item => ({ card: { ...item.card }, owner: item.owner })),
      scrap: state.scrap.map(card => ({ ...card })), deckCount: state.deck.length,
      passes: state.passes, pending, over: state.over, winner: state.winner, ply: state.ply
    };
  }
  function validProjection(view, role) {
    try {
      if (!view || typeof view !== 'object' || Array.isArray(view) || !exactKeys(view, [
        'version', 'role', 'dealer', 'phase', 'turn', 'hand', 'opponentHand', 'opponentHandCount', 'opponentHandExposed',
        'points', 'permanents', 'scrap', 'deckCount', 'passes', 'pending', 'over', 'winner', 'ply'
      ]) || view.version !== 1 || view.role !== role || ![1, 2].includes(role) || ![1, 2].includes(view.dealer) ||
        !['turn', 'counter', 'discard', 'retrieve', 'seven-play', 'complete'].includes(view.phase) || ![1, 2].includes(view.turn) ||
        !Array.isArray(view.hand) || view.hand.length > 52 || !view.hand.every(validCard) ||
        (view.opponentHand !== null && (!Array.isArray(view.opponentHand) || view.opponentHand.length !== view.opponentHandCount || !view.opponentHand.every(validCard))) ||
        !Number.isInteger(view.opponentHandCount) || view.opponentHandCount < 0 || view.opponentHandCount > 52 ||
        typeof view.opponentHandExposed !== 'boolean' || !Array.isArray(view.points) || view.points.length > 52 ||
        view.points.some(point => !point || !exactKeys(point, ['card', 'baseOwner', 'jacks']) || !validCard(point.card) || point.card.rank > 10 || ![1, 2].includes(point.baseOwner) || !Array.isArray(point.jacks) || point.jacks.some(jack => !jack || !exactKeys(jack, ['card', 'owner']) || !validCard(jack.card) || jack.card.rank !== 11 || ![1, 2].includes(jack.owner))) ||
        !Array.isArray(view.permanents) || view.permanents.some(item => !item || !exactKeys(item, ['card', 'owner']) || !validCard(item.card) || ![8, 12, 13].includes(item.card.rank) || ![1, 2].includes(item.owner)) ||
        !Array.isArray(view.scrap) || !view.scrap.every(validCard) || !Number.isInteger(view.deckCount) || view.deckCount < 0 || view.deckCount > 41 ||
        !Number.isInteger(view.passes) || view.passes < 0 || view.passes > (view.over && view.winner === 0 ? 3 : 2) || (view.deckCount > 0 && view.passes !== 0) ||
        typeof view.over !== 'boolean' || (view.winner !== null && ![0, 1, 2].includes(view.winner)) || view.over !== (view.winner !== null) ||
        !Number.isSafeInteger(view.ply) || view.ply < 0) return false;
      const canSeeOpponent = view.over || view.permanents.some(item => item.card.rank === 8 && item.owner === role);
      const ownHandExposed = view.over || view.permanents.some(item => item.card.rank === 8 && item.owner === 3 - role);
      if ((view.opponentHand !== null) !== canSeeOpponent || view.opponentHandExposed !== ownHandExposed) return false;
      if (view.pending !== null) {
        // Validate the public pending envelope independently; hidden forced-card ids remain null.
        const pending = view.pending;
        if (!exactKeys(pending, ['actor', 'card', 'effect', 'targetId', 'counterCards', 'completionCards', 'forcedCardId']) || ![1, 2].includes(pending.actor) ||
          (pending.card !== null && (!validCard(pending.card) || EFFECT_FOR_RANK[pending.card.rank] !== pending.effect)) ||
          !['wipe-points', 'scrap-permanent', 'retrieve', 'force-discard', 'draw-two', 'wipe-permanents', 'seven', 'return-permanent', 'seven-play'].includes(pending.effect) ||
          (pending.targetId !== null && typeof pending.targetId !== 'string') || !Array.isArray(pending.counterCards) || pending.counterCards.some((row, i) => !row || !exactKeys(row, ['card', 'owner']) || !validCard(row.card) || row.card.rank !== 2 || row.owner !== (i % 2 === 0 ? 3 - pending.actor : pending.actor)) ||
          !Array.isArray(pending.completionCards) || pending.completionCards.some(card => !validCard(card) || card.rank !== 7) ||
          (pending.forcedCardId !== null && typeof pending.forcedCardId !== 'string')) return false;
        if (view.phase === 'seven-play') {
          if (pending.effect !== 'seven-play' || pending.card !== null || !pending.forcedCardId) return false;
          if (pending.actor === role && !view.hand.some(card => card.id === pending.forcedCardId)) return false;
          if (pending.actor !== role && view.opponentHand && !view.opponentHand.some(card => card.id === pending.forcedCardId)) return false;
          if (pending.actor !== role && !view.opponentHand && pending.forcedCardId !== null) return false;
        } else if (pending.effect === 'seven-play' || pending.forcedCardId !== null || !pending.card) return false;
        if (view.phase === 'counter' && (pending.card === null || pending.effect === 'seven-play' || view.turn !== (pending.counterCards.length % 2 === 0 ? 3 - pending.actor : pending.actor))) return false;
        if (view.phase === 'discard' && (pending.effect !== 'force-discard' || view.turn !== 3 - pending.actor)) return false;
        if (view.phase === 'retrieve' && (pending.effect !== 'retrieve' || view.turn !== pending.actor)) return false;
        if (view.phase === 'seven-play' && view.turn !== pending.actor) return false;
        const needsTarget = pending.effect === 'scrap-permanent' || pending.effect === 'return-permanent';
        if (needsTarget !== (typeof pending.targetId === 'string')) return false;
      } else if (['counter', 'discard', 'retrieve', 'seven-play'].includes(view.phase)) return false;
      if ((view.phase === 'complete') !== view.over || (view.over && view.pending !== null) || (view.over && view.winner === 0 && view.passes < 3)) return false;
      const visible = [...view.hand, ...(view.opponentHand || []), ...view.scrap];
      for (const point of view.points) visible.push(point.card, ...point.jacks.map(row => row.card));
      for (const item of view.permanents) visible.push(item.card);
      if (view.pending) {
        if (view.pending.card) visible.push(view.pending.card);
        for (const row of view.pending.counterCards) visible.push(row.card);
        visible.push(...view.pending.completionCards);
      }
      if (visible.some(card => !validCard(card)) || new Set(visible.map(card => card.id)).size !== visible.length) return false;
      const represented = visible.length + (view.opponentHand === null ? view.opponentHandCount : 0) + view.deckCount;
      if (represented !== 52) return false;
      return true;
    } catch { return false; }
  }

  function cuttleBotPermanentValue(found) {
    if (!found) return 0;
    const card = found.item.card;
    const value = card.rank === 13 ? 12 : card.rank === 12 ? 10 : card.rank === 8 ? 7 : 5;
    return value + (found.kind === 'jack' ? pointValue(found.point.card) : 0);
  }
  function cuttleBotChooseCardAction(state, actor, card, forced = false) {
    if (!state || ![1, 2].includes(actor) || !validCard(card)) return null;
    if (card.rank <= 10) {
      const targets = scuttleTargets(state, actor, card);
      if (targets.length) {
        targets.sort((a, b) => {
          const threatA = pointScore(state, 3 - actor) >= targetScore(state, 3 - actor) - pointValue(a.card) ? 1 : 0;
          const threatB = pointScore(state, 3 - actor) >= targetScore(state, 3 - actor) - pointValue(b.card) ? 1 : 0;
          return (threatB - threatA) || (pointValue(b.card) - pointValue(a.card)) || (a.card.id < b.card.id ? -1 : 1);
        });
        if (pointScore(state, 3 - actor) >= targetScore(state, 3 - actor) - 7 || targets[0].card.rank >= 7) {
          return { type: 'scuttle', cardId: card.id, targetId: targets[0].card.id };
        }
      }
    }
    if (card.rank === 11) {
      const targets = jackTargets(state, actor).map(point => ({
        point,
        controller: pointController(point),
        value: pointValue(point.card)
      }));
      targets.sort((a, b) => {
        const scoreA = (a.controller === 3 - actor ? 12 + a.value * 2 : -12 - a.value * 2);
        const scoreB = (b.controller === 3 - actor ? 12 + b.value * 2 : -12 - b.value * 2);
        return (scoreB - scoreA) || (a.point.card.id < b.point.card.id ? -1 : 1);
      });
      const profitable = targets.find(item => item.controller === 3 - actor);
      if (profitable) return { type: 'jack', cardId: card.id, targetId: profitable.point.card.id };
      // A voluntary Jack that would hand one of our own points to the opponent is a wasted turn.
      // A Seven-forced Jack must still be used when a legal target exists.
      if (forced && targets.length) return { type: 'jack', cardId: card.id, targetId: targets[0].point.card.id };
      if (forced) return { type: 'discard-drawn', cardId: card.id };
      return null;
    }
    if ([8, 12, 13].includes(card.rank)) return { type: 'permanent', cardId: card.id };
    const effects = legalEffects(state, actor, card);
    if (effects.length) {
      const effect = effects[0];
      if (effect === 'scrap-permanent' || effect === 'return-permanent') {
        const targets = effectTargets(state, actor, effect).map(id => ({ id, found: findPermanent(state, id) }));
        targets.sort((a, b) => {
          const ownerA = permanentController(a.found), ownerB = permanentController(b.found);
          const scoreA = ownerA === 3 - actor ? 20 + cuttleBotPermanentValue(a.found) : -20 - cuttleBotPermanentValue(a.found);
          const scoreB = ownerB === 3 - actor ? 20 + cuttleBotPermanentValue(b.found) : -20 - cuttleBotPermanentValue(b.found);
          return (scoreB - scoreA) || (a.id < b.id ? -1 : 1);
        });
        const enemy = targets.find(item => permanentController(item.found) === 3 - actor);
        if (enemy) return { type: 'effect', cardId: card.id, effect, targetId: enemy.id };
        // If a Seven forces an effect with no opposing target, sacrifice the least valuable own asset.
        if (forced && targets.length) {
          targets.sort((a, b) => cuttleBotPermanentValue(a.found) - cuttleBotPermanentValue(b.found));
          return { type: 'effect', cardId: card.id, effect, targetId: targets[0].id };
        }
        if (forced) return { type: 'discard-drawn', cardId: card.id };
      } else {
        return { type: 'effect', cardId: card.id, effect };
      }
    }
    if (card.rank <= 10) return { type: 'point', cardId: card.id };
    return forced ? { type: 'discard-drawn', cardId: card.id } : null;
  }
  function cuttleBotActionScore(state, action, card, actor = 2) {
    if (!state || !action || !card || ![1, 2].includes(actor)) return -Infinity;
    const opponent = 3 - actor;
    const ownScore = pointScore(state, actor), enemyScore = pointScore(state, opponent);
    const ownTarget = targetScore(state, actor), enemyTarget = targetScore(state, opponent);
    if (action.type === 'point') {
      const wins = card.rank >= ownTarget - ownScore;
      return (wins ? 120 : 4 + card.rank * 1.15) + (ownScore < ownTarget && ownScore + card.rank >= ownTarget - 3 ? 5 : 0);
    }
    if (action.type === 'scuttle') {
      const target = findPoint(state, action.targetId);
      if (!target || pointController(target) !== opponent) return -100;
      const value = pointValue(target.card);
      return 14 + value * 2.2 + (enemyScore + value >= enemyTarget - 3 ? 24 : 0);
    }
    if (action.type === 'jack') {
      const target = findPoint(state, action.targetId);
      if (!target) return -100;
      return pointController(target) === opponent ? 15 + pointValue(target.card) * 2.1 : -20 - pointValue(target.card) * 2;
    }
    if (action.type === 'permanent') {
      if (card.rank === 13) return 20 + Math.max(0, 4 - kingCount(state, actor)) * 2;
      if (card.rank === 12) return 17 + Math.max(0, 2 - queenCount(state, actor));
      return 10;
    }
    if (action.type === 'effect') {
      if (action.effect === 'wipe-points') return Math.max(0, (enemyScore - ownScore) * 1.7 + (enemyScore >= enemyTarget - 5 ? 16 : 0));
      if (action.effect === 'wipe-permanents') {
        const assetValue = side => state.permanents.filter(item => item.owner === side).reduce((sum, item) => sum + cuttleBotPermanentValue({ kind: 'permanent', item }), 0) + state.points.reduce((sum, point) => sum + point.jacks.filter(j => pointController(point) === side).reduce((v, j) => v + cuttleBotPermanentValue({ kind: 'jack', point, item: j }), 0), 0);
        return Math.max(0, (assetValue(opponent) - assetValue(actor)) * 1.25);
      }
      if (action.effect === 'scrap-permanent' || action.effect === 'return-permanent') {
        const found = findPermanent(state, action.targetId);
        if (!found) return -100;
        const value = cuttleBotPermanentValue(found);
        return permanentController(found) === opponent ? 13 + value * (action.effect === 'scrap-permanent' ? 1.4 : 1.1) : -18 - value;
      }
      if (action.effect === 'force-discard') return 11 + Math.min(5, state.hands[opponent - 1].length);
      if (action.effect === 'draw-two') return state.deck.length >= 2 ? 11 : 6;
      if (action.effect === 'seven') return 10;
      if (action.effect === 'retrieve') return 9;
    }
    return 0;
  }

  function publicStateText(state) {
    const points = [1, 2].map(side => pointScore(state, side));
    return { points, targets: [targetScore(state, 1), targetScore(state, 2)], kings: [kingCount(state, 1), kingCount(state, 2)] };
  }

  function mount(root, api) {
    const onlineGuest = !!(api.isOnline && api.role === 2);
    const onlineHost = !!(api.isOnline && api.role === 1);
    const dealer = 3 - (api.firstPlayer || 1);
    let state = onlineGuest ? null : makeInitialState(api.seed >>> 0, dealer);
    let view = null, destroyed = false, selectedId = null, discardSelection = new Set(), selectedScrapId = null;
    const head = el('div', 'cuttle-head');
    const scoreline = el('div', 'cuttle-scores');
    const message = el('div', 'cuttle-message', onlineGuest ? 'Waiting for the host to deal the cards.' : 'First to your current target wins.');
    const board = el('section', 'cuttle-board');
    const hands = el('section', 'cuttle-hands');
    const actions = el('section', 'cuttle-actions');
    const scrap = el('section', 'cuttle-scrap');
    root.append(head, scoreline, message, board, hands, actions, scrap);

    function liveState() { return onlineGuest ? view : state; }
    function visibleHand(side, s = liveState()) {
      if (!s) return null;
      if (onlineGuest) return side === 2 ? s.hand : s.opponentHand;
      if (api.isOnline) {
        if (side === 1) return state.hands[0];
        return state.permanents.some(item => item.card.rank === 8 && item.owner === 1) ? state.hands[1] : null;
      }
      if (api.isBot && side === 2) return null;
      return state.hands[side - 1];
    }
    function handCount(side, s = liveState()) {
      if (!s) return 0;
      if (onlineGuest) return side === 2 ? s.hand.length : s.opponentHandCount;
      return state.hands[side - 1].length;
    }
    function canAct(side, s = liveState()) {
      if (!s || s.over || s.turn !== side) return false;
      if (api.isOnline) return side === api.role;
      if (api.isBot) return side === 1;
      return true;
    }
    function cardLabel(card) { return `${RANKS[card.rank]}${SUITS[card.suit]}`; }
    function cardClass(card) { return 'cuttle-card' + ((card.suit === 1 || card.suit === 2) ? ' is-red' : ''); }
    function button(parent, label, cls, handler, disabled = false, aria = '') {
      const node = btn(label, cls, handler); node.disabled = !!disabled;
      if (aria) node.setAttribute('aria-label', aria);
      parent.append(node); return node;
    }
    function scoreFor(s, side) {
      const points = s.points.reduce((sum, point) => sum + ((point.jacks.length % 2 ? 3 - point.baseOwner : point.baseOwner) === side ? point.card.rank : 0), 0);
      const kings = s.permanents.filter(item => item.card.rank === 13 && item.owner === side).length;
      return { points, target: TARGETS[Math.min(4, kings)], kings };
    }
    function uiPointController(point) { return point.jacks.length % 2 ? 3 - point.baseOwner : point.baseOwner; }
    function render() {
      const s = liveState(); if (!s || destroyed) return;
      const first = scoreFor(s, 1), second = scoreFor(s, 2);
      head.replaceChildren(); head.append(el('strong', 'cuttle-title', 'CUTTLE'), el('span', 'cuttle-subtitle', 'TWO-PLAYER CARD COMBAT'));
      scoreline.replaceChildren();
      for (const [side, score] of [[1, first], [2, second]]) {
        const card = el('div', 'cuttle-score' + (s.turn === side && !s.over ? ' is-active' : ''));
        card.append(el('span', 'cuttle-label', `PLAYER ${side}`), el('strong', 'cuttle-value', `${score.points} / ${score.target}`), el('small', 'cuttle-small', `${score.kings} ${score.kings === 1 ? 'king' : 'kings'}`));
        scoreline.append(card);
      }
      if (s.over) message.textContent = s.winner === 0 ? 'The draw pile ran out and three consecutive passes ended in a draw.' : `Player ${s.winner} wins Cuttle.`;
      else if (s.phase === 'counter') message.textContent = `Player ${s.turn}: counter the one-off with a 2, or allow it to resolve.`;
      else if (s.phase === 'discard') message.textContent = `Player ${s.turn}: choose ${Math.min(2, handCount(s.turn, s))} cards to reveal and discard.`;
      else if (s.phase === 'retrieve') message.textContent = `Player ${s.turn}: choose one card from the scrap pile to recover.`;
      else if (s.phase === 'seven-play') message.textContent = `Player ${s.turn}: the 7 revealed a card. You must play it now.`;
      else message.textContent = `Player ${s.turn}'s turn · ${s.deckCount ?? (onlineGuest ? 0 : s.deck.length)} cards remain in the draw pile.`;

      board.replaceChildren();
      for (const side of [1, 2]) {
        const zone = el('div', 'cuttle-zone cuttle-zone-p' + side);
        zone.append(el('div', 'cuttle-zone-title', `PLAYER ${side} · ${scoreFor(s, side).points} POINTS`));
        const rows = el('div', 'cuttle-row');
        const points = s.points.filter(point => uiPointController(point) === side);
        if (!points.length) rows.append(el('span', 'cuttle-empty', 'No point cards yet'));
        for (const point of points) {
          const stack = el('div', 'cuttle-stack');
          stack.append(el('span', cardClass(point.card), cardLabel(point.card)));
          point.jacks.forEach(jack => stack.append(el('span', 'cuttle-jack', `J·${SUITS[jack.card.suit]}`)));
          stack.append(el('small', 'cuttle-stack-owner', `P${side}`)); rows.append(stack);
        }
        zone.append(rows);
        const permRow = el('div', 'cuttle-row cuttle-permanents');
        const perms = s.permanents.filter(item => item.owner === side);
        if (!perms.length && !s.points.some(point => point.jacks.some(jack => jack.owner === side))) permRow.append(el('span', 'cuttle-empty', 'No permanents'));
        for (const item of perms) {
          const label = item.card.rank === 8 ? 'GLASSES' : item.card.rank === 12 ? 'QUEEN' : 'KING';
          permRow.append(el('span', 'cuttle-permanent', `${label} ${cardLabel(item.card)}`));
        }
        const ownedJacks = s.points.flatMap(point => uiPointController(point) === side ? point.jacks.map(jack => cardLabel(jack.card)) : []);
        for (const label of ownedJacks) permRow.append(el('span', 'cuttle-permanent', `JACK ${label}`));
        zone.append(permRow); board.append(zone);
      }
      const deckStrip = el('div', 'cuttle-deck-strip');
      const deckCount = onlineGuest ? s.deckCount : state.deck.length;
      deckStrip.append(el('span', 'cuttle-pile-label', `DRAW PILE · ${deckCount}`));
      const deckBack = el('span', 'cuttle-card-back', deckCount ? '◆' : 'EMPTY'); deckStrip.append(deckBack);
      const scrapCount = s.scrap.length;
      deckStrip.append(el('span', 'cuttle-pile-label', `SCRAP · ${scrapCount}`));
      scrap.replaceChildren(deckStrip);
      const scrapRow = el('div', 'cuttle-scrap-cards');
      if (!s.scrap.length) scrapRow.append(el('span', 'cuttle-empty', 'The scrap pile is empty'));
      for (const card of s.scrap) {
        const selectable = s.phase === 'retrieve' && canAct(s.turn, s);
        const b = button(scrapRow, cardLabel(card), cardClass(card) + (selectedScrapId === card.id ? ' is-selected' : ''), () => {
          selectedScrapId = selectedScrapId === card.id ? null : card.id; render();
        }, !selectable, `Scrap card ${cardLabel(card)}${selectable ? ', select to recover' : ''}`);
        b.classList?.add('cuttle-scrap-card');
      }
      scrap.append(scrapRow);

      hands.replaceChildren();
      for (const side of [1, 2]) {
        const panel = el('div', 'cuttle-hand-panel');
        const own = visibleHand(side, s);
        const label = side === (api.isOnline ? api.role : 1) ? 'YOUR HAND' : `PLAYER ${side} HAND`;
        panel.append(el('div', 'cuttle-zone-title', `${label} · ${handCount(side, s)} CARDS`));
        const row = el('div', 'cuttle-hand-row');
        if (own) {
          for (const card of own) {
            const selected = selectedId === card.id || discardSelection.has(card.id);
            const allowed = canAct(side, s) && (s.phase === 'turn' || s.phase === 'seven-play' || s.phase === 'discard' || (s.phase === 'counter' && card.rank === 2));
            button(row, cardLabel(card), cardClass(card) + (selected ? ' is-selected' : ''), () => {
              if (s.phase === 'discard') {
                if (discardSelection.has(card.id)) discardSelection.delete(card.id); else if (discardSelection.size < Math.min(2, handCount(side, s))) discardSelection.add(card.id);
              } else if (s.phase === 'counter' && card.rank === 2) {
                submit({ type: 'counter', cardId: card.id }, side); return;
              } else selectedId = selectedId === card.id ? null : card.id;
              render();
            }, !allowed, `Player ${side} card ${cardLabel(card)}`);
          }
        } else {
          for (let i = 0; i < handCount(side, s); i++) row.append(el('span', 'cuttle-card-back', '◆'));
          if (!handCount(side, s)) row.append(el('span', 'cuttle-empty', 'No cards'));
        }
        panel.append(row); hands.append(panel);
      }

      actions.replaceChildren();
      const actor = s.turn;
      const actorCanAct = canAct(actor, s);
      if (s.phase === 'turn') {
        if (deckCount > 0) button(actions, 'Draw a card', 'primary', () => submit({ type: 'draw' }, actor), !actorCanAct);
        else button(actions, 'Pass (draw pile empty)', 'ghost-btn', () => submit({ type: 'pass' }, actor), !actorCanAct);
        if (selectedId) {
          const hand = visibleHand(actor, s) || [];
          const card = hand.find(item => item.id === selectedId);
          if (card && actorCanAct) renderCardOptions(actions, stateForRules(s), card, actor, false);
        }
      } else if (s.phase === 'counter') {
        const own = visibleHand(actor, s) || [];
        const twos = own.filter(card => card.rank === 2);
        if (!twos.length) actions.append(el('span', 'cuttle-note', 'No 2 available. Let the effect resolve.'));
        button(actions, 'Allow effect to resolve', 'primary', () => submit({ type: 'pass-counter' }, actor), !actorCanAct);
        twos.forEach(card => button(actions, `Counter with ${cardLabel(card)}`, 'ghost-btn', () => submit({ type: 'counter', cardId: card.id }, actor), !actorCanAct));
      } else if (s.phase === 'discard') {
        const required = Math.min(2, handCount(actor, s));
        button(actions, `Reveal and discard ${discardSelection.size} / ${required}`, 'primary', () => {
          submit({ type: 'discard', cardIds: [...discardSelection] }, actor); discardSelection.clear();
        }, !actorCanAct || discardSelection.size !== required);
        button(actions, 'Clear selection', 'ghost-btn', () => { discardSelection.clear(); render(); }, !discardSelection.size);
      } else if (s.phase === 'retrieve') {
        const chosen = s.scrap.find(card => card.id === selectedScrapId);
        button(actions, chosen ? `Recover ${cardLabel(chosen)}` : 'Choose a scrap card', 'primary', () => {
          if (chosen) { submit({ type: 'retrieve', cardId: chosen.id }, actor); selectedScrapId = null; }
        }, !actorCanAct || !chosen);
      } else if (s.phase === 'seven-play') {
        selectedId = s.pending?.forcedCardId || selectedId;
        const hand = visibleHand(actor, s) || [];
        const card = hand.find(item => item.id === s.pending?.forcedCardId);
        if (card && actorCanAct) renderCardOptions(actions, stateForRules(s), card, actor, true);
      }
      if (api.isOnline && s.phase !== 'complete' && actor !== api.role) actions.append(el('span', 'cuttle-note', `Waiting for Player ${actor} to act. Your browser only receives the cards you're allowed to see.`));
      if (s.phase === 'complete' && s.winner === 0) actions.append(el('span', 'cuttle-note', 'Draw. Start a new match to play again.'));
      setStatus(s.over ? (s.winner === 0 ? 'Cuttle ended in a draw.' : `Player ${s.winner} wins Cuttle.`) : `Cuttle · Player ${s.turn} to act.`);
    }
    function stateForRules(s) {
      if (!onlineGuest) return state;
      // A guest may submit actions, but the host remains authoritative. This small
      // mirror gives the UI only enough information to display recipient-visible choices.
      return {
        ...s,
        hands: s.role === 2 ? [s.opponentHand || Array.from({ length: s.opponentHandCount }, () => ({})), s.hand] : [s.hand, s.opponentHand || Array.from({ length: s.opponentHandCount }, () => ({}))],
        deck: Array(s.deckCount).fill(null),
        seed: 1, rngState: 1
      };
    }
    function renderCardOptions(parent, current, card, actor, forced) {
      let offeredActions = 0;
      const action = (payload, label) => {
        offeredActions++;
        button(parent, label, 'cuttle-action-btn', () => {
          submit(payload, actor); selectedId = null; discardSelection.clear();
        }, false);
      };
      if (card.rank <= 10) action({ type: 'point', cardId: card.id }, `Lay ${cardLabel(card)} for ${card.rank} point${card.rank === 1 ? '' : 's'}`);
      if (card.rank <= 10) {
        for (const target of scuttleTargets(current, actor, card)) {
          action({ type: 'scuttle', cardId: card.id, targetId: target.card.id }, `Scuttle ${cardLabel(target.card)} (Player ${pointController(target)})`);
        }
      }
      if ([8, 12, 13].includes(card.rank)) {
        action({ type: 'permanent', cardId: card.id }, card.rank === 8 ? 'Play as glasses · reveal opponent hand' : card.rank === 12 ? 'Play as a Queen · protect your layout' : 'Play as a King · lower your target');
      }
      if (card.rank === 11) {
        const targets = jackTargets(current, actor);
        for (const target of targets) {
          action({ type: 'jack', cardId: card.id, targetId: target.card.id }, `Play Jack · transfer ${cardLabel(target.card)} to Player ${3 - pointController(target)}`);
        }
      }
      for (const effect of legalEffects(current, actor, card)) {
        if (effect === 'scrap-permanent' || effect === 'return-permanent') {
          for (const id of effectTargets(current, actor, effect)) {
            const found = findPermanent(current, id), targetCard = found.item.card;
            const actionType = effect === 'scrap-permanent' ? 'Scrap' : 'Return';
            action({ type: 'effect', cardId: card.id, effect, targetId: id }, `${actionType} ${cardLabel(targetCard)} with ${cardLabel(card)}`);
          }
        } else {
          const labels = {
            'wipe-points': 'Ace · scrap all point cards', retrieve: '3 · retrieve from scrap',
            'force-discard': '4 · opponent reveals and discards two', 'draw-two': '5 · draw two cards',
            'wipe-permanents': '6 · scrap all permanents', seven: '7 · draw and play immediately'
          };
          action({ type: 'effect', cardId: card.id, effect }, labels[effect] || `Use ${cardLabel(card)}`);
        }
      }
      if (forced && offeredActions === 0) {
        action({ type: 'discard-drawn', cardId: card.id }, `No legal play · discard ${cardLabel(card)}`);
      }
      if (forced) parent.append(el('span', 'cuttle-note', 'A Seven must be followed by a legal play of the revealed card. If no play is legal, that card is discarded.'));
      else button(parent, 'Cancel selection', 'ghost-btn', () => { selectedId = null; render(); }, false);
    }
    function submit(action, actor) {
      const ok = api.dispatch(action, actor);
      if (ok) { selectedId = null; selectedScrapId = null; discardSelection.clear(); }
      return ok;
    }
    function installFull(snapshot) {
      if (onlineGuest || !validState(snapshot)) return false;
      state = clone(snapshot); selectedId = null; discardSelection.clear(); selectedScrapId = null; render();
      if (state.over) api.finish(state.winner); return true;
    }
    function installProjection(snapshot, recipient) {
      if (recipient !== 2 || !validProjection(snapshot, 2) || (view && snapshot.ply < view.ply)) return false;
      view = clone(snapshot); selectedId = null; discardSelection.clear(); selectedScrapId = null; render();
      if (view.over) api.finish(view.winner); return true;
    }
    function simulate(action, actor) { const next = clone(state); return applyAction(next, action, actor) ? next : null; }
    if (!onlineGuest) {
      api.onAction((action, actor) => {
        if (!applyAction(state, action, actor)) return false;
        selectedId = null; selectedScrapId = null; discardSelection.clear(); render();
        if (state.over) api.finish(state.winner); else maybeBot();
        return true;
      });
      api.setSnapshot(() => clone(state), installFull);
    } else {
      api.onAction(() => false);
      api.setSnapshot(() => view ? clone(view) : null, snapshot => installProjection(snapshot, 2));
    }
    api.setNetworkState(role => onlineGuest ? (role === 2 && view ? clone(view) : null) : projectState(state, role), installProjection);
    api.setNetworkActions((action, actor, recipient) => {
      if (recipient === 1) return actionIsLegal(state, action, actor) ? clone(action) : null;
      if (recipient !== 2) return null;
      const next = simulate(action, actor); if (!next) return null;
      const safe = projectState(next, 2);
      return safe ? { type: 'cuttle-state', actor, basePly: state.ply, state: safe } : null;
    }, (packet, actor, recipient) => {
      if (recipient !== 2 || !packet || !exactKeys(packet, ['type', 'actor', 'basePly', 'state']) || packet.type !== 'cuttle-state' || packet.actor !== actor || packet.basePly !== view?.ply || !validProjection(packet.state, 2) || packet.state.ply !== view.ply + 1) return false;
      return installProjection(packet.state, 2);
    });

    function chooseBotAction() {
      if (state.phase === 'counter') {
        const two = state.hands[1].find(card => card.rank === 2);
        const effect = state.pending.effect;
        const threat = ['wipe-points', 'wipe-permanents', 'scrap-permanent', 'return-permanent', 'force-discard'].includes(effect);
        return two && threat && !hasQueen(state, state.pending.actor) ? { type: 'counter', cardId: two.id } : { type: 'pass-counter' };
      }
      if (state.phase === 'discard') {
        const hand = state.hands[1]; const ordered = hand.slice().sort((a, b) => botCardValue(a) - botCardValue(b));
        return { type: 'discard', cardIds: ordered.slice(0, Math.min(2, hand.length)).map(card => card.id) };
      }
      if (state.phase === 'retrieve') {
        const ordered = state.scrap.slice().sort((a, b) => botCardValue(b) - botCardValue(a));
        return { type: 'retrieve', cardId: ordered[0].id };
      }
      const hand = state.hands[1];
      if (state.phase === 'seven-play') {
        const card = hand.find(item => item.id === state.pending.forcedCardId);
        if (!card) return null;
        return cuttleBotChooseCardAction(state, 2, card, true);
      }
      const candidates = [];
      for (const card of hand) {
        const action = cuttleBotChooseCardAction(state, 2, card, false);
        if (action) candidates.push({ action, score: cuttleBotActionScore(state, action, card, 2) });
      }
      candidates.sort((a, b) => b.score - a.score);
      const best = candidates[0];
      if (best && best.score >= 3) return best.action;
      if (state.deck.length) return { type: 'draw' };
      if (best) return best.action;
      return { type: 'pass' };
    }
    function botCardValue(card) {
      if (card.rank === 2) return 8;
      if (card.rank === 7 || card.rank === 9 || card.rank === 3) return 7;
      if (card.rank === 4 || card.rank === 5 || card.rank === 6) return 6;
      if (card.rank === 13) return 8;
      if (card.rank === 12 || card.rank === 8 || card.rank === 11) return 5;
      return card.rank;
    }
    function maybeBot() {
      if (!api.isBot || destroyed || !state || state.over || state.turn !== 2) return;
      botDelay(api, () => {
        if (destroyed || state.over || state.turn !== 2) return;
        const action = chooseBotAction(); if (action) api.botMove(action);
      }, 110);
    }

    render(); maybeBot();
    return () => { destroyed = true; selectedId = null; selectedScrapId = null; discardSelection.clear(); };
  }

  global.DUO_CUTTLE_GAMES = Object.freeze({ cuttle: Object.freeze({ mount }) });
  global.DUO_CUTTLE_RULES = Object.freeze({
    SUITS, SUIT_NAMES, RANKS, TARGETS, EFFECT_FOR_RANK, makeDeck, shuffleDeck, makeInitialState, validCard,
    pointValue, pointController, kingCount, targetScore, pointScore, queenCount, hasQueen, cardHasLegalPlay,
    findPoint, findPermanent, permanentController, canTargetPermanent, canTargetPointWithJack,
    scuttleBeats, scuttleTargets, jackTargets, effectTargets, legalEffects, permanentCount,
    validActionShape, actionIsLegal, applyAction, validState, projectState, validProjection,
    cuttleBotPermanentValue, cuttleBotChooseCardAction, cuttleBotActionScore
  });
})(window);
