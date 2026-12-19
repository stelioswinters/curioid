/* DUO Cribbage engine. Standard two-player 121-point match, private crib/hand projections. */
(function (global) {
  'use strict';

  const RANKS = Object.freeze(['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']);
  const SUITS = Object.freeze(['♠', '♥', '♦', '♣']);
  const RED = new Set([1, 2]);
  const TARGET = 121;
  const clone = value => JSON.parse(JSON.stringify(value));
  const cardId = card => `${card.suit}-${card.rank}`;
  function validCard(card) {
    return !!card && typeof card === 'object' && !Array.isArray(card) &&
      Object.keys(card).sort().join(',') === 'id,rank,suit' &&
      Number.isInteger(card.suit) && card.suit >= 0 && card.suit < 4 &&
      Number.isInteger(card.rank) && card.rank >= 1 && card.rank <= 13 && card.id === cardId(card);
  }
  function makeDeck() {
    const deck = [];
    for (let suit = 0; suit < 4; suit++) for (let rank = 1; rank <= 13; rank++) deck.push({ id: `${suit}-${rank}`, suit, rank });
    return deck;
  }
  function cardValue(card) { return card.rank === 1 ? 1 : Math.min(10, card.rank); }
  function nextRandom(state) {
    let x = (state + 0x6D2B79F5) >>> 0, t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return { state: x, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
  }
  function shuffled(items, seed) {
    const out = items.map(card => ({ ...card })); let state = seed >>> 0 || 1;
    for (let i = out.length - 1; i > 0; i--) { const sample = nextRandom(state); state = sample.state; const j = Math.floor(sample.value * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return { cards: out, state };
  }
  function makeDeal(seed, dealer, handNo = 1, scores = [0, 0], history = []) {
    const mix = shuffled(makeDeck(), seed), deck = mix.cards;
    const hands = [deck.splice(0, 6), deck.splice(0, 6)];
    return { version: 1, seed: seed >>> 0, rngState: mix.state, handNo, dealer, hands, crib: [], deck,
      starter: null, played: [[], []], sequence: [], count: 0, passed: [], lastPlayer: null,
      turn: 3 - dealer, phase: 'discard-pone', scores: scores.slice(), over: false, winner: null,
      ply: 0, heels: 0, lastHandResult: null, handHistory: history.slice(-40) };
  }
  function makeInitialState(seed = 1, dealer = 2) {
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff || ![1, 2].includes(dealer)) return null;
    return makeDeal(seed, dealer);
  }
  function combinations(items, size) {
    const out = [];
    function walk(start, picked) {
      if (picked.length === size) { out.push(picked.slice()); return; }
      for (let i = start; i <= items.length - (size - picked.length); i++) { picked.push(items[i]); walk(i + 1, picked); picked.pop(); }
    }
    walk(0, []); return out;
  }
  function scoreHand(hand, starter, isCrib = false) {
    if (!Array.isArray(hand) || hand.length !== 4 || !hand.every(validCard) || !validCard(starter)) return null;
    const cards = [...hand, starter];
    if (new Set(cards.map(card => card.id)).size !== 5) return null;
    let fifteens = 0;
    for (let size = 1; size <= 5; size++) for (const subset of combinations(cards, size)) if (subset.reduce((sum, card) => sum + cardValue(card), 0) === 15) fifteens += 2;
    const rankCounts = new Map();
    for (const card of cards) rankCounts.set(card.rank, (rankCounts.get(card.rank) || 0) + 1);
    let pairs = 0;
    for (const count of rankCounts.values()) pairs += (count * (count - 1) / 2) * 2;
    const present = [...rankCounts.keys()].sort((a,b) => a-b);
    let runs = 0;
    for (let i = 0; i < present.length;) {
      let j = i + 1;
      while (j < present.length && present[j] === present[j - 1] + 1) j++;
      const length = j - i;
      if (length >= 3) {
        let multiplicity = 1;
        for (let k = i; k < j; k++) multiplicity *= rankCounts.get(present[k]);
        runs += length * multiplicity;
      }
      i = j;
    }
    const suit = hand[0].suit;
    const handFlush = hand.every(card => card.suit === suit);
    const flush = handFlush ? (starter.suit === suit ? 5 : isCrib ? 0 : 4) : 0;
    const nobs = hand.some(card => card.rank === 11 && card.suit === starter.suit) ? 1 : 0;
    const total = fifteens + pairs + runs + flush + nobs;
    return { fifteens, pairs, runs, flush, nobs, total };
  }
  function scorePegging(sequence) {
    if (!Array.isArray(sequence) || !sequence.length || sequence.length > 8 || sequence.some(row => !row || !validCard(row.card) || ![1, 2].includes(row.side))) return null;
    const count = sequence.reduce((sum, row) => sum + cardValue(row.card), 0);
    let points = 0; const reasons = [];
    if (count === 15) { points += 2; reasons.push('15 for 2'); }
    if (count === 31) { points += 2; reasons.push('31 for 2'); }
    let sameRank = 1;
    for (let i = sequence.length - 2; i >= 0 && sequence[i].card.rank === sequence.at(-1).card.rank; i--) sameRank++;
    if (sameRank >= 2) { const score = sameRank * (sameRank - 1); points += score; reasons.push(`${sameRank} of a kind for ${score}`); }
    for (let size = Math.min(7, sequence.length); size >= 3; size--) {
      const suffix = sequence.slice(-size).map(row => row.card.rank);
      if (new Set(suffix).size === size && Math.max(...suffix) - Math.min(...suffix) + 1 === size) { points += size; reasons.push(`Run of ${size}`); break; }
    }
    return { count, points, reasons };
  }

  function estimateCribScore(discardPair, pool, seed = 1, samples = 32) {
    if (!Array.isArray(discardPair) || discardPair.length !== 2 || !discardPair.every(validCard) || !Array.isArray(pool) || pool.length < 3) return 0;
    let randomState = (seed >>> 0) || 1, total = 0, used = 0;
    for (let sample = 0; sample < samples; sample++) {
      const pick = () => { const result = nextRandom(randomState); randomState = result.state; return Math.floor(result.value * pool.length); };
      const a = pick(); let b = pick(); while (b === a) b = pick();
      let c = pick(); while (c === a || c === b) c = pick();
      const score = scoreHand([discardPair[0], discardPair[1], pool[a], pool[b]], pool[c], true);
      if (score) { total += score.total; used++; }
    }
    return used ? total / used : 0;
  }
  function cribbageChooseDiscard(state, side = 2) {
    if (!state || !Array.isArray(state.hands) || state.hands.length !== 2 || ![1, 2].includes(side) || ![1, 2].includes(state.dealer) || !Array.isArray(state.crib)) return null;
    const hand = state.hands[side - 1];
    if (!Array.isArray(hand) || hand.length !== 6 || new Set(hand.map(card => card?.id)).size !== hand.length || !hand.every(validCard)) return null;
    const excluded = new Set([...state.hands[0], ...state.hands[1], ...state.crib].filter(validCard).map(card => card.id));
    const pool = makeDeck().filter(card => !excluded.has(card.id));
    if (pool.length < 3) return null;
    const starters = pool;
    let best = null, bestValue = -Infinity;
    for (const pair of combinations(hand, 2)) {
      const kept = hand.filter(card => !pair.some(discarded => discarded.id === card.id));
      let handTotal = 0, handSamples = 0;
      for (const starter of starters) {
        const score = scoreHand(kept, starter, false);
        if (score) { handTotal += score.total; handSamples++; }
      }
      if (!handSamples) continue;
      const handExpected = handTotal / handSamples;
      const cribExpected = estimateCribScore(pair, pool, state.seed || 1, 32);
      const cribWeight = side === state.dealer ? 0.9 : -0.7;
      const value = handExpected + cribExpected * cribWeight;
      const pairKey = pair.map(card => card.id).sort().join('|');
      if (value > bestValue + 1e-9 || (Math.abs(value - bestValue) <= 1e-9 && (!best || pairKey < best.key))) {
        bestValue = value; best = { cards: pair.map(card => ({ ...card })), key: pairKey, handExpected, cribExpected, value };
      }
    }
    return best ? { cardIds: best.cards.map(card => card.id), handExpected: best.handExpected, cribExpected: best.cribExpected, value: best.value } : null;
  }
  function cribbageChoosePegging(state, side = 2) {
    if (!state || !Array.isArray(state.hands) || state.hands.length !== 2 || ![1, 2].includes(side) || !Array.isArray(state.sequence) || !Array.isArray(state.played) || !validCard(state.starter)) return null;
    const hand = state.hands[side - 1];
    if (!Array.isArray(hand) || !hand.every(validCard)) return null;
    const legal = hand.filter(card => state.count + cardValue(card) <= 31);
    if (!legal.length) return null;
    // Opponent cards are hidden even though the host-side engine holds them.
    // Build the unknown pool from our hand and public plays only, then sample
    // plausible opponent racks. Evaluate their best reply in each sample rather
    // than averaging one imaginary card from the remaining stock.
    const ownAndPublic = new Set([...hand, ...state.played.flat(), state.starter].filter(validCard).map(card => card.id));
    const unseen = makeDeck().filter(card => !ownAndPublic.has(card.id));
    const opponentCount = Math.max(0, Math.min(4, Array.isArray(state.hands[2 - side]) ? state.hands[2 - side].length : 4));
    let randomState = ((Number(state.seed) || 1) ^ Math.imul((Number(state.ply) || 0) + 1, 0x9E3779B9) ^ (side << 16)) >>> 0;
    const opponentSamples = [];
    const currentSequence = state.sequence;
    if (currentSequence.length < 8 && unseen.length && opponentCount) {
      const sampleCount = 48;
      for (let sample = 0; sample < sampleCount; sample++) {
        const pool = unseen.slice(), selected = [];
        for (let i = 0; i < Math.min(opponentCount, pool.length); i++) {
          const draw = nextRandom(randomState); randomState = draw.state;
          const j = i + Math.floor(draw.value * (pool.length - i));
          [pool[i], pool[j]] = [pool[j], pool[i]];
          selected.push(pool[i]);
        }
        opponentSamples.push(selected);
      }
    }
    let best = null, bestScore = -Infinity;
    for (const card of legal) {
      const sequence = [...state.sequence, { card, side }];
      const immediate = scorePegging(sequence)?.points || 0;
      const count = state.count + cardValue(card);
      let replyRisk = 0;
      if (sequence.length < 8 && opponentSamples.length) {
        for (const sample of opponentSamples) {
          let bestReply = 0;
          for (const reply of sample) {
            if (count + cardValue(reply) > 31) continue;
            const points = scorePegging([...sequence, { card: reply, side: 3 - side }])?.points || 0;
            if (points > bestReply) bestReply = points;
          }
          replyRisk += bestReply;
        }
        replyRisk /= opponentSamples.length;
      }
      const leadFiveRisk = state.sequence.length === 0 && cardValue(card) === 5 ? 2.6 : 0;
      const leaveFiveRisk = count === 5 ? 1.2 : 0;
      const leaveTenRisk = count === 10 ? 0.55 : 0;
      const retainCost = cardValue(card) * 0.035;
      const score = immediate * 100 - replyRisk * 3.2 - leadFiveRisk - leaveFiveRisk - leaveTenRisk - retainCost;
      if (score > bestScore + 1e-9 || (Math.abs(score - bestScore) <= 1e-9 && (!best || card.id < best.id))) { bestScore = score; best = card; }
    }
    return best ? { cardId: best.id, immediate: scorePegging([...state.sequence, { card: best, side }])?.points || 0, score: bestScore } : null;
  }
  function validDiscardAction(action) {
    return !!action && typeof action === 'object' && !Array.isArray(action) &&
      Object.keys(action).sort().join(',') === 'cardIds,type' && action.type === 'discard' &&
      Array.isArray(action.cardIds) && action.cardIds.length === 2 && action.cardIds.every(id => typeof id === 'string') && new Set(action.cardIds).size === 2;
  }
  function validPlayAction(action) {
    return !!action && typeof action === 'object' && !Array.isArray(action) &&
      Object.keys(action).sort().join(',') === 'cardId,type' && action.type === 'play' && typeof action.cardId === 'string' && /^([0-3])-(1[0-3]|[1-9])$/.test(action.cardId);
  }
  function validGoAction(action) { return !!action && typeof action === 'object' && !Array.isArray(action) && Object.keys(action).join(',') === 'type' && action.type === 'go'; }
  function actionIsLegal(state, action, actor) {
    if (!state || state.over || ![1, 2].includes(actor) || actor !== state.turn || !action || typeof action !== 'object' || Array.isArray(action)) return false;
    if (state.phase === 'discard-pone' || state.phase === 'discard-dealer') {
      if (!validDiscardAction(action)) return false;
      const expected = state.phase === 'discard-pone' ? 3 - state.dealer : state.dealer;
      return actor === expected && action.cardIds.every(id => state.hands[actor - 1].some(card => card.id === id));
    }
    if (state.phase !== 'pegging') return false;
    if (validPlayAction(action)) {
      const card = state.hands[actor - 1].find(item => item.id === action.cardId);
      return !!card && !state.passed.includes(actor) && state.count + cardValue(card) <= 31;
    }
    if (validGoAction(action)) return !state.passed.includes(actor) && !state.hands[actor - 1].some(card => state.count + cardValue(card) <= 31);
    return false;
  }
  function scorePoints(state, side, points, label) {
    if (!points) return false;
    state.scores[side - 1] += points;
    state.lastHandResult = state.lastHandResult || { handNo: state.handNo, dealer: state.dealer, events: [] };
    if (!Array.isArray(state.lastHandResult.events)) state.lastHandResult.events = [];
    state.lastHandResult.events.push({ side, points, label });
    if (state.scores[side - 1] >= TARGET) { state.over = true; state.winner = side; state.phase = 'complete'; state.count = 0; state.sequence = []; state.passed = []; state.lastPlayer = null; return true; }
    return false;
  }
  function resetPeggingSegment(state) { state.sequence = []; state.count = 0; state.passed = []; state.lastPlayer = null; }
  function canPlayAny(state, side) { return state.hands[side - 1].some(card => state.count + cardValue(card) <= 31); }
  function closePeggingSegment(state) {
    if (state.count > 0 && state.lastPlayer && scorePoints(state, state.lastPlayer, 1, 'Last card for 1')) return true;
    const lastPlayer = state.lastPlayer;
    resetPeggingSegment(state);
    const available = [1, 2].filter(side => state.hands[side - 1].length > 0);
    if (!available.length) { completeHand(state); return true; }
    const next = lastPlayer && available.includes(lastPlayer) ? lastPlayer : available[0];
    state.turn = next;
    state.ply++;
    return true;
  }
  function completeHand(state) {
    const pone = 3 - state.dealer, dealer = state.dealer;
    const result = { handNo: state.handNo, dealer, pone, pegging: state.lastHandResult?.events?.slice() || [], counts: [], events: [] };
    for (const [side, kind] of [[pone, 'hand'], [dealer, 'hand'], [dealer, 'crib']]) {
      const cards = kind === 'crib' ? state.crib : state.played[side - 1];
      const score = scoreHand(cards, state.starter, kind === 'crib');
      if (!score) { state.over = true; state.winner = 0; state.phase = 'complete'; return; }
      const detail = { side, kind, ...score };
      result.counts.push(detail);
      state.lastHandResult = result;
      if (score.total && scorePoints(state, side, score.total, `${kind === 'crib' ? 'Crib' : 'Hand'} count: ${score.total}`)) return;
    }
    state.lastHandResult = result;
    state.handHistory.push(result); state.handHistory = state.handHistory.slice(-40);
    const nextDealer = 3 - state.dealer;
    const newSeed = nextRandom(state.rngState).state;
    const completedPly = state.ply;
    const next = makeDeal(newSeed, nextDealer, state.handNo + 1, state.scores, state.handHistory);
    if (!next) { state.over = true; state.winner = 0; state.phase = 'complete'; return; }
    next.seed = state.seed; // Keep the match identity stable across per-hand reshuffles.
    Object.assign(state, next);
    state.ply = completedPly + 1;
    state.lastHandResult = result;
  }
  function applyAction(state, action, actor) {
    if (!actionIsLegal(state, action, actor)) return false;
    if (state.phase === 'discard-pone' || state.phase === 'discard-dealer') {
      const hand = state.hands[actor - 1];
      for (const id of action.cardIds) {
        const index = hand.findIndex(card => card.id === id);
        if (index < 0) return false;
        state.crib.push(hand.splice(index, 1)[0]);
      }
      state.lastHandResult = null;
      state.ply++;
      if (state.phase === 'discard-pone') { state.phase = 'discard-dealer'; state.turn = state.dealer; return true; }
      state.starter = state.deck.pop();
      if (!validCard(state.starter)) return false;
      state.phase = 'pegging'; state.turn = 3 - state.dealer; state.heels = state.starter.rank === 11 ? 2 : 0;
      if (state.heels && scorePoints(state, state.dealer, 2, 'His heels: starter is a Jack')) return true;
      return true;
    }
    if (state.phase !== 'pegging') return false;
    if (validPlayAction(action)) {
      const hand = state.hands[actor - 1], index = hand.findIndex(card => card.id === action.cardId);
      const card = hand.splice(index, 1)[0];
      state.played[actor - 1].push(card); state.sequence.push({ card: { ...card }, side: actor });
      const score = scorePegging(state.sequence);
      if (!score) return false;
      state.count = score.count; state.lastPlayer = actor; state.ply++;
      if (score.points && scorePoints(state, actor, score.points, `Pegging: ${score.reasons.join(', ')}`)) return true;
      if (state.count === 31) {
        resetPeggingSegment(state);
        const nextSide = state.hands[3 - actor - 1].length ? 3 - actor : actor;
        state.turn = nextSide;
        if (!state.hands[0].length && !state.hands[1].length) completeHand(state);
        return true;
      }
      if (!state.hands[actor - 1].length) state.passed = [...new Set([...state.passed, actor])];
      if (!state.hands[0].length && !state.hands[1].length) { closePeggingSegment(state); return true; }
      const other = 3 - actor;
      if (!state.hands[other - 1].length) { state.passed = [...new Set([...state.passed, other])]; closePeggingSegment(state); return true; }
      if (state.passed.includes(other)) state.turn = actor;
      else state.turn = other;
      return true;
    }
    if (validGoAction(action)) {
      state.passed = [...new Set([...state.passed, actor])]; state.ply++;
      const other = 3 - actor;
      if (state.passed.includes(other) || !state.hands[other - 1].length || !canPlayAny(state, other)) {
        if (!state.passed.includes(other) && state.hands[other - 1].length && !canPlayAny(state, other)) state.passed.push(other);
        closePeggingSegment(state);
      } else state.turn = other;
      return true;
    }
    return false;
  }
  function validState(state) {
    try {
      if (!state || typeof state !== 'object' || Array.isArray(state) || state.version !== 1 ||
        !Number.isSafeInteger(state.seed) || state.seed < 0 || state.seed > 0xffffffff ||
        !Number.isSafeInteger(state.rngState) || state.rngState < 0 || state.rngState > 0xffffffff ||
        !Number.isSafeInteger(state.handNo) || state.handNo < 1 || state.handNo > 100000 || ![1,2].includes(state.dealer) ||
        !Array.isArray(state.hands) || state.hands.length !== 2 || state.hands.some(hand => !Array.isArray(hand) || hand.length > 6 || !hand.every(validCard)) ||
        !Array.isArray(state.crib) || state.crib.length > 4 || !state.crib.every(validCard) ||
        !Array.isArray(state.deck) || state.deck.length > 40 || !state.deck.every(validCard) ||
        (state.starter !== null && !validCard(state.starter)) ||
        !Array.isArray(state.played) || state.played.length !== 2 || state.played.some(hand => !Array.isArray(hand) || hand.length > 4 || !hand.every(validCard)) ||
        !Array.isArray(state.sequence) || state.sequence.length > 8 || state.sequence.some(row => !row || !validCard(row.card) || ![1,2].includes(row.side)) ||
        !Number.isInteger(state.count) || state.count < 0 || state.count > 31 ||
        !Array.isArray(state.passed) || state.passed.length > 2 || state.passed.some(x => ![1,2].includes(x)) || new Set(state.passed).size !== state.passed.length ||
        (state.lastPlayer !== null && ![1,2].includes(state.lastPlayer)) || ![1,2].includes(state.turn) ||
        !['discard-pone','discard-dealer','pegging','complete'].includes(state.phase) ||
        !Array.isArray(state.scores) || state.scores.length !== 2 || state.scores.some(x => !Number.isInteger(x) || x < 0 || x > 200) ||
        typeof state.over !== 'boolean' || (state.winner !== null && ![0,1,2].includes(state.winner)) || state.over !== (state.winner !== null) ||
        !Number.isSafeInteger(state.ply) || state.ply < 0 || state.ply > 1000000 || ![0,2].includes(state.heels) ||
        (state.lastHandResult !== null && (!state.lastHandResult || typeof state.lastHandResult !== 'object' || Array.isArray(state.lastHandResult))) ||
        !Array.isArray(state.handHistory) || state.handHistory.length > 40) return false;
      const cards = [...state.hands[0], ...state.hands[1], ...state.crib, ...state.deck, ...(state.starter ? [state.starter] : []), ...state.played[0], ...state.played[1]];
      if (cards.some(card => !validCard(card)) || cards.length !== 52 || new Set(cards.map(card => card.id)).size !== 52) return false;
      const sequenceIds = state.sequence.map(row => row.card.id);
      const playedIds = [...state.played[0], ...state.played[1]].map(card => card.id);
      if (sequenceIds.some(id => !playedIds.includes(id)) || new Set(sequenceIds).size !== sequenceIds.length) return false;
      const sequenceCount = state.sequence.reduce((sum, row) => sum + cardValue(row.card), 0);
      if (state.phase === 'pegging' && (state.count !== sequenceCount || state.sequence.some(row => !playedIds.includes(row.card.id)))) return false;
      if (state.phase !== 'pegging' && (state.count !== 0 || state.sequence.length !== 0 || state.passed.length !== 0)) return false;
      if (state.phase === 'discard-pone' && (state.crib.length !== 0 || state.starter !== null || state.hands.some(hand => hand.length !== 6) || state.turn !== 3 - state.dealer)) return false;
      if (state.phase === 'discard-dealer' && (state.crib.length !== 2 || state.starter !== null || state.hands[0].length !== 6 && state.hands[0].length !== 4 || state.hands[1].length !== 6 && state.hands[1].length !== 4 || state.hands[2 - state.dealer].length !== 4 || state.turn !== state.dealer)) return false;
      if (state.phase === 'pegging' && (state.crib.length !== 4 || !state.starter || state.hands.some(hand => hand.length > 4) || state.turn === 0)) return false;
      if ((state.phase === 'complete') !== state.over || state.over && (state.winner === null || state.count !== 0 || state.sequence.length !== 0 || state.passed.length !== 0 || state.lastPlayer !== null)) return false;
      return true;
    } catch { return false; }
  }
  function projectState(state, role) {
    if (!validState(state) || ![1,2].includes(role)) return null;
    const own = role - 1, isDealer = role === state.dealer;
    const hand = state.hands[own].map(card => ({ ...card }));
    return {
      version: 1, role, seed: state.seed, handNo: state.handNo, dealer: state.dealer,
      phase: state.phase, turn: state.turn, scores: state.scores.slice(), hand,
      opponentHandCount: state.hands[1 - own].length,
      opponentHand: state.over ? state.hands[1 - own].map(card => ({ ...card })) : null,
      cribCount: state.crib.length, crib: state.over ? state.crib.map(card => ({ ...card })) : null,
      starter: state.starter ? { ...state.starter } : null,
      played: state.played.map(cards => cards.map(card => ({ ...card }))),
      sequence: state.sequence.map(row => ({ card: { ...row.card }, side: row.side })),
      count: state.count, passed: state.passed.slice(), lastPlayer: state.lastPlayer,
      heels: state.heels, over: state.over, winner: state.winner, ply: state.ply,
      lastHandResult: state.lastHandResult ? clone(state.lastHandResult) : null,
      deckCount: state.deck.length, handHistory: state.over ? clone(state.handHistory) : []
    };
  }
  function validProjection(view, role) {
    try {
      if (!view || typeof view !== 'object' || Array.isArray(view) || Object.keys(view).sort().join(',') !==
        'count,crib,cribCount,dealer,deckCount,hand,handHistory,handNo,heels,lastHandResult,lastPlayer,opponentHand,opponentHandCount,over,passed,phase,played,ply,role,scores,seed,sequence,starter,turn,version,winner' ||
        view.version !== 1 || view.role !== role || ![1,2].includes(role) || !Number.isSafeInteger(view.seed) || view.seed < 0 || view.seed > 0xffffffff ||
        !Number.isSafeInteger(view.handNo) || view.handNo < 1 || ![1,2].includes(view.dealer) || !['discard-pone','discard-dealer','pegging','complete'].includes(view.phase) ||
        ![1,2].includes(view.turn) || !Array.isArray(view.scores) || view.scores.length !== 2 || view.scores.some(x => !Number.isInteger(x) || x < 0 || x > 200) ||
        !Array.isArray(view.hand) || view.hand.length > 6 || !view.hand.every(validCard) || !Number.isInteger(view.opponentHandCount) || view.opponentHandCount < 0 || view.opponentHandCount > 6 ||
        (view.opponentHand !== null && (!Array.isArray(view.opponentHand) || view.opponentHand.length !== view.opponentHandCount || !view.opponentHand.every(validCard))) ||
        !Number.isInteger(view.cribCount) || view.cribCount < 0 || view.cribCount > 4 ||
        (view.crib !== null && (!Array.isArray(view.crib) || view.crib.length !== view.cribCount || !view.crib.every(validCard))) ||
        (view.starter !== null && !validCard(view.starter)) || !Array.isArray(view.played) || view.played.length !== 2 || view.played.some(cards => !Array.isArray(cards) || !cards.every(validCard)) ||
        !Array.isArray(view.sequence) || view.sequence.length > 8 || view.sequence.some(row => !row || !validCard(row.card) || ![1,2].includes(row.side)) ||
        !Number.isInteger(view.count) || view.count < 0 || view.count > 31 || !Array.isArray(view.passed) || view.passed.length > 2 || view.passed.some(x => ![1,2].includes(x)) ||
        (view.lastPlayer !== null && ![1,2].includes(view.lastPlayer)) || ![0,2].includes(view.heels) || typeof view.over !== 'boolean' ||
        (view.winner !== null && ![0,1,2].includes(view.winner)) || view.over !== (view.winner !== null) || !Number.isSafeInteger(view.ply) || view.ply < 0 ||
        !Number.isSafeInteger(view.deckCount) || view.deckCount < 0 || view.deckCount > 40 || !Array.isArray(view.handHistory) ||
        (view.over ? view.opponentHand === null || view.crib === null : view.opponentHand !== null)) return false;
      const visible = [...view.hand, ...(view.opponentHand || []), ...(view.crib || []), ...(view.starter ? [view.starter] : []), ...view.played.flat()];
      if (new Set(visible.map(card => card.id)).size !== visible.length) return false;
      if (view.sequence.some(row => !view.played[row.side - 1].some(card => card.id === row.card.id))) return false;
      if (view.phase === 'pegging' && view.count !== view.sequence.reduce((sum,row) => sum + cardValue(row.card),0)) return false;
      if (!view.over && view.crib !== null) return false;
      const knownCards = visible.length;
      const hiddenOpponent = view.opponentHand === null ? view.opponentHandCount : 0;
      const hiddenCrib = view.crib === null ? view.cribCount : 0;
      const represented = knownCards + hiddenOpponent + hiddenCrib + view.deckCount;
      const isInitialPlaceholder = view.ply === 0 && view.hand.length === 0 && view.opponentHandCount === 6 && view.cribCount === 0 && view.deckCount === 40 && view.phase === 'discard-pone' && view.played.every(cards => cards.length === 0) && view.starter === null;
      if (represented !== 52 && !isInitialPlaceholder) return false;
      return true;
    } catch { return false; }
  }
  function makeGuestView(seed, role, firstPlayer = 1) {
    const starter = [1,2].includes(firstPlayer) ? firstPlayer : 1;
    return { version:1,role,seed,handNo:1,dealer:3-starter,phase:'discard-pone',turn:starter,scores:[0,0],hand:[],opponentHandCount:6,opponentHand:null,cribCount:0,crib:null,starter:null,played:[[],[]],sequence:[],count:0,passed:[],lastPlayer:null,heels:0,over:false,winner:null,ply:0,lastHandResult:null,deckCount:40,handHistory:[] };
  }
  function applyProjection(view, state, role) {
    const valid = validProjection(view, role); if (!valid || view.seed !== state.seed || view.ply < state.ply) return false;
    return true;
  }

  function mount(root, api) {
    const onlineGuest = api.isOnline && api.role === 2;
    const dealer = 3 - (api.firstPlayer || 1);
    let state = onlineGuest ? null : makeInitialState(api.seed >>> 0, dealer);
    let view = onlineGuest ? makeGuestView(api.seed >>> 0, 2, api.firstPlayer || 1) : null;
    let selected = new Set(), projection = onlineGuest ? clone(view) : null, destroyed = false;
    const scores = el('div', 'crib-scoreline');
    const phaseLine = el('div', 'crib-message', 'Discard two cards to the crib.');
    const summary = el('div', 'crib-detail-line', 'First to 121 points wins.');
    const track = el('div', 'crib-scoreline crib-scoreline-track');
    const pegPanels = el('div', 'crib-detail-line');
    const board = el('section', 'crib-board');
    const handArea = el('div', 'crib-hands');
    const actionArea = el('div', 'crib-actions');
    const log = el('div', 'crib-last-score');
    root.append(scores, phaseLine, summary, track, pegPanels, board, handArea, actionArea, log);
    function liveState() { return onlineGuest ? view : state; }
    function sideCanAct(side) { const s = liveState(); return !s.over && s.turn === side && (api.isLocal || side === (api.isOnline ? api.role : 1)); }
    function scoreCard(label, value, side = null) { const box = el('div', 'crib-score' + (side && sideCanAct(side) ? ' is-active' : '')); box.append(el('span','crib-score-label',label),el('strong','crib-score-value',String(value))); return box; }
    function cardButton(parent, card, side, disabled) {
      const button = btn(`${RANKS[card.rank]}${SUITS[card.suit]}`, 'crib-card' + (RED.has(card.suit) ? ' is-red' : '') + (selected.has(card.id) ? ' is-selected' : ''), () => {
        if (disabled) return;
        if (liveState().phase === 'discard-pone' || liveState().phase === 'discard-dealer') {
          if (selected.has(card.id)) selected.delete(card.id); else if (selected.size < 2) selected.add(card.id);
          render();
        } else if (liveState().phase === 'pegging') submit({ type:'play', cardId:card.id }, side);
      });
      button.disabled = !!disabled;
      button.setAttribute('aria-label', `${RANKS[card.rank]} of ${['spades','hearts','diamonds','clubs'][card.suit]}`);
      parent.append(button); return button;
    }
    function submit(action, actor) {
      selected.clear();
      return api.dispatch(action, actor);
    }
    function scoreText(entry) {
      return `${entry.kind === 'crib' ? 'Crib' : `Player ${entry.side} hand`}: ${entry.total} (${[
        entry.fifteens ? `${entry.fifteens} fifteens` : '', entry.pairs ? `${entry.pairs} pairs` : '', entry.runs ? `${entry.runs} runs` : '', entry.flush ? `${entry.flush} flush` : '', entry.nobs ? 'nobs' : ''
      ].filter(Boolean).join(', ') || 'no points'})`;
    }
    function render() {
      const s = liveState(); if (!s || destroyed) return;
      scores.replaceChildren(scoreCard('PLAYER 1', s.scores[0], 1), scoreCard('PLAYER 2', s.scores[1], 2), scoreCard('TO WIN', Math.max(0,TARGET-Math.max(...s.scores))));
      phaseLine.textContent = s.over ? `Player ${s.winner} wins the match.` : s.phase === 'discard-pone' ? `Hand ${s.handNo} · Player ${3-s.dealer} discards two to the crib first.` : s.phase === 'discard-dealer' ? `Hand ${s.handNo} · Dealer (Player ${s.dealer}) discards two.` : `Pegging · Player ${s.turn} to play · Count ${s.count}/31`;
      summary.textContent = s.lastHandResult ? `Last hand · Player ${s.lastHandResult.counts?.[0]?.side ?? 0} counted first. ${s.lastHandResult.counts?.map(scoreText).join(' · ') || ''}` : 'Build fifteens, pairs and runs. Aces are low; face cards count ten.';
      track.replaceChildren();
      for (let side=1;side<=2;side++) {
        const lane=el('div','crib-score');lane.append(el('span','',`P${side}`));
        const bar=el('div','crib-score-progress');const fill=el('div','crib-score-progress-fill');fill.style.width=`${Math.min(100,s.scores[side-1]/TARGET*100)}%`;fill.setAttribute('aria-label',`Player ${side}: ${s.scores[side-1]} of 121`);bar.append(fill);lane.append(bar,el('strong','',`${s.scores[side-1]}/121`));track.append(lane);
      }
      pegPanels.replaceChildren();
      for (let side=1;side<=2;side++) {
        const handCount = onlineGuest ? (side === s.role ? s.hand.length : s.opponentHandCount) : s.hands?.[side-1]?.length ?? s.opponentHandCount;
        const panel = el('div','crib-detail-line');panel.append(el('span','',`PLAYER ${side}`),el('strong','',`${side===s.turn&&!s.over?'● ':' '}${handCount} cards`));pegPanels.append(panel);
      }
      board.replaceChildren();
      const crib = s.over ? s.crib : null;
      const cribPanel=el('div','crib-reveal');cribPanel.append(el('span','crib-subtitle',`DEALER'S CRIB · ${s.cribCount} cards`));
      const cribCards=el('div','crib-reveal-cards');
      if (crib) crib.forEach(card=>cribCards.append(el('span','crib-sequence-card'+(RED.has(card.suit)?' is-red':''),`${RANKS[card.rank]}${SUITS[card.suit]}`)));
      else for(let i=0;i<s.cribCount;i++)cribCards.append(el('span','crib-card crib-card-back','◆'));
      cribPanel.append(cribCards);board.append(cribPanel);
      const starter=el('div','crib-reveal');starter.append(el('span','crib-subtitle','STARTER'));
      starter.append(s.starter?el('span','crib-starter-card'+(RED.has(s.starter.suit)?' is-red':''),`${RANKS[s.starter.rank]}${SUITS[s.starter.suit]}`):el('span','crib-starter-card','Awaiting cut'));
      if (s.heels) starter.append(el('small','',`Dealer scored ${s.heels} for heels.`));board.append(starter);
      const pegging=el('div','crib-countline');pegging.append(el('span','crib-subtitle',`PEGGING · ${s.count}/31`));
      const sequence=el('div','crib-reveal-cards');s.sequence.forEach(row=>sequence.append(el('span','crib-sequence-card'+(RED.has(row.card.suit)?' is-red':''),`${RANKS[row.card.rank]}${SUITS[row.card.suit]}`)));pegging.append(sequence);board.append(pegging);
      handArea.replaceChildren();
      for(let side=1;side<=2;side++) {
        if(!api.isLocal && side !== (api.isOnline ? api.role : 1)) {
          const panel=el('section','crib-hand-panel');panel.append(el('span','crib-subtitle',`PLAYER ${side} · HIDDEN HAND`));const cards=el('div','crib-hand-cards');for(let i=0;i<s.opponentHandCount;i++)cards.append(el('span','crib-card crib-card-back','◆'));panel.append(cards);handArea.append(panel);continue;
        }
        const hand=onlineGuest?s.hand:s.hands[side-1];const panel=el('section','crib-hand-panel');panel.append(el('span','crib-subtitle',`${api.isOnline && side === api.role ? 'YOUR' : 'PLAYER ' + side} HAND · ${hand.length} CARDS`));const cards=el('div','crib-hand-cards');
        const isDiscardPhase=s.phase==='discard-pone'||s.phase==='discard-dealer';
        hand.forEach(card=>cardButton(cards,card,side,!sideCanAct(side)||(isDiscardPhase?false:false)));
        panel.append(cards);handArea.append(panel);
      }
      actionArea.replaceChildren();
      if (s.phase==='discard-pone'||s.phase==='discard-dealer') {
        const actor=s.turn;
        const submitDiscard=btn(`Put ${selected.size} of 2 cards in the crib`,'primary',()=>{if(selected.size!==2)return;submit({type:'discard',cardIds:[...selected]},actor)});
        submitDiscard.disabled=!sideCanAct(actor)||selected.size!==2;actionArea.append(submitDiscard);
        const clear=btn('Clear selection','ghost-btn',()=>{selected.clear();render()});clear.disabled=!selected.size;actionArea.append(clear);
        const help=el('span','crib-detail-line',`Select exactly two cards. Player ${actor} is discarding.`);actionArea.append(help);
      } else if (s.phase==='pegging') {
        const canPlay=(hand)=>hand.some(card=>s.count+cardValue(card)<=31);
        const go=btn('Go','ghost-btn',()=>submit({type:'go'},s.turn));go.disabled=!sideCanAct(s.turn)||canPlay(onlineGuest?s.hand:s.hands[s.turn-1]);actionArea.append(go);
        actionArea.append(el('span','crib-detail-line',`Play a card without taking the count above 31. ${s.turn===s.dealer?'Dealer':'Pone'} to move.`));
      }
      if(s.lastHandResult)log.textContent=s.lastHandResult.counts?.map(scoreText).join(' · ')||'Last hand counted.';
      setStatus(s.over?`Player ${s.winner} wins Cribbage.`:s.phase==='pegging'?`Pegging count ${s.count}. Player ${s.turn} to act.`:`Player ${s.turn} to discard.`);
    }
    function installFull(snapshot) { if(onlineGuest || !validState(snapshot)) return false; state=clone(snapshot); selected.clear();render();if(state.over)api.finish(state.winner);return true; }
    function installProjection(snapshot, recipient) {
      if(recipient!==2 || !validProjection(snapshot,2) || snapshot.seed!==api.seed || (projection && snapshot.ply<projection.ply)) return false;
      view=clone(snapshot);projection=clone(snapshot);selected.clear();render();if(view.over)api.finish(view.winner);return true;
    }
    function simulate(action, actor) { const next=clone(state);return applyAction(next,action,actor)?next:null; }
    if(!onlineGuest) {
      api.onAction((action, actor) => {
        if(!applyAction(state,action,actor))return false;
        selected.clear();render();if(state.over)api.finish(state.winner);else maybeBot();return true;
      });
      api.setSnapshot(()=>clone(state),installFull);
    } else {
      api.onAction(()=>false);
      api.setSnapshot(()=>clone(view),snapshot=>installProjection(snapshot,2));
    }
    api.setNetworkState(role=>onlineGuest?(role===2?clone(view):null):projectState(state,role),installProjection);
    api.setNetworkActions((action,actor,recipient)=>{
      if(recipient===1)return actionIsLegal(state,action,actor)?clone(action):null;
      if(recipient!==2)return null;
      const next=simulate(action,actor);if(!next)return null;
      const safe=projectState(next,2);return safe?{type:'cribbage-state',actor,basePly:state.ply,state:safe}:null;
    },(packet,actor,recipient)=>{
      if(recipient!==2||!packet||Object.keys(packet).sort().join(',')!=='actor,basePly,state,type'||packet.type!=='cribbage-state'||packet.actor!==actor||packet.basePly!==view.ply||!validProjection(packet.state,2)||packet.state.ply<=view.ply||packet.state.ply>view.ply+3)return false;
      return installProjection(packet.state,2);
    });
    function maybeBot() {
      if(!api.isBot||onlineGuest||destroyed||state.over||state.turn!==2)return;
      botDelay(api,()=>{
        if(destroyed||state.over||state.turn!==2)return;
        if(state.phase==='discard-pone'||state.phase==='discard-dealer') {
          const choice=cribbageChooseDiscard(state,2);
          if(choice)api.botMove({type:'discard',cardIds:choice.cardIds});
        } else if(state.phase==='pegging') {
          const choice=cribbageChoosePegging(state,2);
          if(!choice)api.botMove({type:'go'});
          else api.botMove({type:'play',cardId:choice.cardId});
        }
      },90);
    }
    render();maybeBot();
    return()=>{destroyed=true;selected.clear()};
  }

  global.DUO_CRIBBAGE_GAMES = Object.freeze({ cribbage: Object.freeze({ mount }) });
  global.DUO_CRIBBAGE_RULES = Object.freeze({ TARGET, RANKS, SUITS, makeDeck, cardValue, makeInitialState, makeDeal, combinations, scoreHand, scorePegging, validCard, validDiscardAction, validPlayAction, actionIsLegal, applyAction, validState, projectState, validProjection, makeGuestView, estimateCribScore, cribbageChooseDiscard, cribbageChoosePegging });
})(window);
