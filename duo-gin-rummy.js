/* DUO Gin Rummy engine. Lazy-loaded on first use; no startup cost for the rest of DUO. */
(function (global) {
  'use strict';

  const RANKS = Object.freeze(['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']);
  const SUITS = Object.freeze(['♠', '♥', '♦', '♣']);
  const RED_SUITS = new Set([1, 2]);
  const LIMIT = 100;

  function cardId(card) { return `${card.suit}-${card.rank}`; }
  function validCard(card) {
    return !!card && typeof card === 'object' && !Array.isArray(card) &&
      Number.isInteger(card.suit) && card.suit >= 0 && card.suit < 4 &&
      Number.isInteger(card.rank) && card.rank >= 1 && card.rank <= 13 &&
      card.id === cardId(card);
  }
  function makeDeck() {
    const out = [];
    for (let suit = 0; suit < 4; suit++) for (let rank = 1; rank <= 13; rank++) out.push({ id: `${suit}-${rank}`, suit, rank });
    return out;
  }
  function cardValue(card) { return card.rank === 1 ? 1 : Math.min(10, card.rank); }
  function mulberry32(seed) {
    let x = seed >>> 0;
    return function () {
      x = (x + 0x6D2B79F5) >>> 0;
      let t = x;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function nextSeed(seed) {
    let x = (seed + 0x9E3779B9) >>> 0;
    x ^= x >>> 16; x = Math.imul(x, 0x7FEB352D);
    x ^= x >>> 15; x = Math.imul(x, 0x846CA68B);
    x ^= x >>> 16;
    return x >>> 0;
  }
  function shuffledDeck(seed) {
    const deck = makeDeck(), random = mulberry32(seed);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }

  function makeMelds(hand) {
    const cards = hand.filter(validCard), out = [], seen = new Set();
    const add = (kind, group) => {
      if (group.length < 3) return;
      const sorted = group.slice().sort((a, b) => a.rank - b.rank || a.suit - b.suit);
      const mask = sorted.reduce((m, c) => m | (1 << cards.findIndex(x => x.id === c.id)), 0);
      const key = `${kind}:${mask}`;
      if (!seen.has(key)) { seen.add(key); out.push({ kind, cards: sorted, mask }); }
    };
    for (let rank = 1; rank <= 13; rank++) {
      const group = cards.filter(c => c.rank === rank);
      if (group.length >= 3) {
        for (let mask = 1; mask < (1 << group.length); mask++) {
          const subset = group.filter((_, i) => mask & (1 << i));
          if (subset.length >= 3) add('set', subset);
        }
      }
    }
    for (let suit = 0; suit < 4; suit++) {
      const group = cards.filter(c => c.suit === suit).sort((a, b) => a.rank - b.rank);
      for (let start = 0; start < group.length; start++) {
        let prior = group[start].rank;
        for (let end = start + 1; end < group.length; end++) {
          const current = group[end].rank;
          if (current !== prior + 1) break;
          prior = current;
          if (end - start + 1 >= 3) add('run', group.slice(start, end + 1));
        }
      }
    }
    return out;
  }
  function bestMelds(hand) {
    if (!Array.isArray(hand) || hand.length > 11 || !hand.every(validCard) || new Set(hand.map(c => c.id)).size !== hand.length) return { deadwood: Infinity, melds: [], deadwoodCards: [] };
    const melds = makeMelds(hand), values = hand.map(cardValue), fullMask = (1 << hand.length) - 1, memo = new Map();
    function solve(mask) {
      if (!mask) return { value: 0, selected: [] };
      if (memo.has(mask)) return memo.get(mask);
      let bit = 0; while (!(mask & (1 << bit))) bit++;
      const without = mask & ~(1 << bit);
      let best = solve(without), bestValue = best.value + values[bit], bestSelected = best.selected;
      for (const meld of melds) {
        if (!(meld.mask & (1 << bit)) || (meld.mask & mask) !== meld.mask) continue;
        const candidate = solve(mask ^ meld.mask);
        if (candidate.value < bestValue) { bestValue = candidate.value; bestSelected = [...candidate.selected, meld]; }
      }
      const result = { value: bestValue, selected: bestSelected };
      memo.set(mask, result);
      return result;
    }
    const result = solve(fullMask), meldIds = new Set(result.selected.flatMap(m => m.cards.map(c => c.id)));
    return {
      deadwood: result.value,
      melds: result.selected.map(m => ({ kind: m.kind, cards: m.cards.map(c => ({ ...c })) })),
      deadwoodCards: hand.filter(c => !meldIds.has(c.id)).map(c => ({ ...c }))
    };
  }
  function canLayoff(card, meld) {
    if (!validCard(card) || !meld || !Array.isArray(meld.cards) || meld.cards.length < 3) return false;
    const cards = meld.cards;
    if (meld.kind === 'set') return cards.length < 4 && cards.every(c => c.rank === cards[0].rank) && card.rank === cards[0].rank && !cards.some(c => c.suit === card.suit);
    if (meld.kind === 'run') {
      return cards.every(c => c.suit === cards[0].suit) && card.suit === cards[0].suit &&
        (card.rank === Math.min(...cards.map(c => c.rank)) - 1 || card.rank === Math.max(...cards.map(c => c.rank)) + 1);
    }
    return false;
  }
  function bestLayoff(deadwoodCards, melds) {
    const start = deadwoodCards.map(c => ({ ...c })), initialMelds = melds.map(m => ({ kind: m.kind, cards: m.cards.map(c => ({ ...c })) }));
    const memo = new Map();
    function visit(cards, currentMelds) {
      const key = cards.map(c => c.id).sort().join(',') + '|' + currentMelds.map(m => `${m.kind}:${m.cards.map(c => c.id).sort().join('.')}`).sort().join('|');
      if (memo.has(key)) return memo.get(key);
      let best = { deadwood: cards.reduce((n, c) => n + cardValue(c), 0), cards: cards.map(c => ({ ...c })), melds: currentMelds };
      for (let i = 0; i < cards.length; i++) {
        for (let j = 0; j < currentMelds.length; j++) {
          if (!canLayoff(cards[i], currentMelds[j])) continue;
          const rest = cards.filter((_, index) => index !== i);
          const changed = currentMelds.map((m, index) => index === j ? { kind: m.kind, cards: [...m.cards, { ...cards[i] }] } : { kind: m.kind, cards: m.cards.map(c => ({ ...c })) });
          const candidate = visit(rest, changed);
          if (candidate.deadwood < best.deadwood) best = candidate;
        }
      }
      memo.set(key, best); return best;
    }
    const result = visit(start, initialMelds);
    return { deadwood: result.deadwood, remaining: result.cards, melds: result.melds };
  }
  function scoreKnock(knockerHand, defenderHand) {
    const knocker = bestMelds(knockerHand), defender = bestMelds(defenderHand);
    if (!Number.isFinite(knocker.deadwood) || !Number.isFinite(defender.deadwood)) return null;
    if (knocker.deadwood === 0) return { type: 'gin', winner: 1, points: 20 + defender.deadwood, knockerDeadwood: 0, defenderDeadwood: defender.deadwood, layoffs: 0 };
    const laid = bestLayoff(defender.deadwoodCards, knocker.melds);
    if (laid.deadwood <= knocker.deadwood) return { type: 'undercut', winner: 2, points: knocker.deadwood - laid.deadwood + 10, knockerDeadwood: knocker.deadwood, defenderDeadwood: laid.deadwood, layoffs: defender.deadwood - laid.deadwood };
    return { type: 'knock', winner: 1, points: laid.deadwood - knocker.deadwood, knockerDeadwood: knocker.deadwood, defenderDeadwood: laid.deadwood, layoffs: defender.deadwood - laid.deadwood };
  }

  function ginHandPotential(hand) {
    const best = bestMelds(hand);
    if (!Number.isFinite(best.deadwood)) return 0;
    let value = 0;
    const loose = best.deadwoodCards;
    for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) {
      const a = loose[i], b = loose[j];
      if (a.rank === b.rank && a.suit !== b.suit) value += 1.05;
      else if (a.suit === b.suit) {
        const gap = Math.abs(a.rank - b.rank);
        if (gap === 1) value += 1.25;
        else if (gap === 2) value += 0.58;
        else if (gap === 3) value += 0.18;
      }
    }
    const flexibility = best.melds.reduce((sum, meld) => sum + Math.max(0, meld.cards.length - 3) * 0.48, 0);
    return Math.min(7, value * 0.62 + flexibility);
  }
  function ginHandQuality(hand) {
    const best = bestMelds(hand);
    return Number.isFinite(best.deadwood) ? best.deadwood - ginHandPotential(hand) : Infinity;
  }
  function ginShouldTakeUpcard(hand, upcard) {
    if (!Array.isArray(hand) || hand.length !== 10 || !hand.every(validCard) || !validCard(upcard) || hand.some(card => card.id === upcard.id)) return false;
    const before = ginHandQuality(hand), after = ginHandQuality([...hand, upcard]);
    const deadwoodBefore = bestMelds(hand).deadwood, deadwoodAfter = bestMelds([...hand, upcard]).deadwood;
    return deadwoodAfter < deadwoodBefore || after <= before - 0.3;
  }
  function ginChooseDiscard(state, side = 2) {
    if (!state || !Array.isArray(state.hands) || state.hands.length !== 2 || ![1, 2].includes(side) || !Array.isArray(state.discard)) return null;
    const hand = state.hands[side - 1];
    if (!Array.isArray(hand) || hand.length !== 11 || !hand.every(validCard)) return null;
    const candidates = hand.filter(card => state.turnSource !== 'discard' || card.id !== state.drawnId);
    if (!candidates.length) return null;
    const upcard = state.discard.at(-1);
    let best = null, bestQuality = Infinity;
    for (const card of candidates) {
      const remaining = hand.filter(item => item.id !== card.id);
      const melded = bestMelds(remaining);
      const connection = ginHandPotential(remaining);
      let discardDanger = 0;
      if (validCard(upcard)) {
        if (card.rank === upcard.rank && card.suit !== upcard.suit) discardDanger += 0.78;
        else if (card.suit === upcard.suit) {
          const gap = Math.abs(card.rank - upcard.rank);
          if (gap === 1) discardDanger += 0.82;
          else if (gap === 2) discardDanger += 0.34;
        }
      }
      const quality = melded.deadwood - connection + discardDanger;
      if (quality < bestQuality - 1e-9 || (Math.abs(quality - bestQuality) <= 1e-9 && (!best || cardValue(card) > cardValue(best) || cardValue(card) === cardValue(best) && card.id < best.id))) {
        bestQuality = quality;
        best = { cardId: card.id, deadwood: melded.deadwood, quality };
      }
    }
    if (!best) return null;
    const knock = best.deadwood === 0 || best.deadwood <= 10 && (best.deadwood <= 7 || (state.deck?.length || 0) >= 12 || (state.scores?.[side - 1] || 0) >= 80);
    return { ...best, knock };
  }

  function validState(s) {
    if (!s || typeof s !== 'object' || Array.isArray(s) || s.version !== 1 || !Array.isArray(s.deck) || s.deck.some(c => !validCard(c)) ||
      !Array.isArray(s.hands) || s.hands.length !== 2 || s.hands.some(h => !Array.isArray(h) || h.length > 11 || h.some(c => !validCard(c))) ||
      !Array.isArray(s.discard) || s.discard.length > 52 || s.discard.some(c => !validCard(c)) ||
      !Array.isArray(s.scores) || s.scores.length !== 2 || s.scores.some(n => !Number.isInteger(n) || n < 0 || n > 10000) ||
      !Array.isArray(s.handWins) || s.handWins.length !== 2 || s.handWins.some(n => !Number.isInteger(n) || n < 0 || n > 10000) ||
      ![1, 2].includes(s.dealer) || ![1, 2].includes(s.turn) || !['opening-nondealer', 'opening-dealer', 'draw', 'discard'].includes(s.phase) ||
      !(s.drawnId === null || (typeof s.drawnId === 'string' && /^\d-\d{1,2}$/.test(s.drawnId))) ||
      !(s.turnSource === null || s.turnSource === 'stock' || s.turnSource === 'discard') ||
      !Number.isSafeInteger(s.handNo) || s.handNo < 1 || s.handNo > 10000 || !Number.isSafeInteger(s.ply) || s.ply < 0 || s.ply > 100000 ||
      !Number.isSafeInteger(s.secretSeed) || s.secretSeed < 0 || s.secretSeed > 0xffffffff || typeof s.over !== 'boolean' ||
      !(s.winner === null || [1, 2].includes(s.winner)) || typeof s.last !== 'string' || s.last.length > 500 ||
      !(s.lastResult === null || (s.lastResult && typeof s.lastResult === 'object' && !Array.isArray(s.lastResult)))) return false;
    const all = [...s.deck, ...s.hands[0], ...s.hands[1], ...s.discard];
    if (all.length !== 52 || new Set(all.map(c => c.id)).size !== 52 || !all.every(validCard)) return false;
    if (s.phase === 'discard' && (s.hands[s.turn - 1].length !== 11 || !s.drawnId || !s.hands[s.turn - 1].some(c => c.id === s.drawnId) || !['stock', 'discard'].includes(s.turnSource))) return false;
    if (s.discard.length === 0 && !(s.phase === 'discard' && s.turnSource === 'discard')) return false;
    if (s.phase !== 'discard' && (s.drawnId !== null || s.turnSource !== null)) return false;
    if (s.over !== (s.winner !== null)) return false;
    return true;
  }
  function projection(s, role) {
    if (role !== 2) return null;
    return {
      version: 1, hand: s.hands[1].map(c => ({ ...c })), opponentCount: s.hands[0].length,
      opponentHand: s.over ? s.hands[0].map(c => ({ ...c })) : null,
      discard: s.discard.map(c => ({ ...c })), stockCount: s.deck.length, scores: s.scores.slice(), handWins: s.handWins.slice(),
      dealer: s.dealer, turn: s.turn, phase: s.phase,
      drawnId: s.turn === 2 && s.phase === 'discard' ? s.drawnId : null,
      turnSource: s.turn === 2 && s.phase === 'discard' ? s.turnSource : null,
      handNo: s.handNo, ply: s.ply, over: s.over, winner: s.winner, last: s.last,
      lastResult: s.lastResult ? { ...s.lastResult } : null
    };
  }
  function validProjection(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p) || p.version !== 1 || !Array.isArray(p.hand) || p.hand.length > 11 || !p.hand.every(validCard) ||
      !Number.isInteger(p.opponentCount) || p.opponentCount < 0 || p.opponentCount > 11 ||
      !(p.opponentHand === null || (Array.isArray(p.opponentHand) && p.opponentHand.length === p.opponentCount && p.opponentHand.every(validCard))) ||
      !Array.isArray(p.discard) || p.discard.length > 52 || !p.discard.every(validCard) ||
      !Number.isInteger(p.stockCount) || p.stockCount < 0 || p.stockCount > 31 ||
      !Array.isArray(p.scores) || p.scores.length !== 2 || p.scores.some(n => !Number.isInteger(n) || n < 0 || n > 10000) ||
      !Array.isArray(p.handWins) || p.handWins.length !== 2 || p.handWins.some(n => !Number.isInteger(n) || n < 0 || n > 10000) ||
      ![1, 2].includes(p.dealer) || ![1, 2].includes(p.turn) || !['opening-nondealer', 'opening-dealer', 'draw', 'discard'].includes(p.phase) ||
      !(p.drawnId === null || (typeof p.drawnId === 'string' && /^\d-\d{1,2}$/.test(p.drawnId))) ||
      !(p.turnSource === null || p.turnSource === 'stock' || p.turnSource === 'discard') ||
      !Number.isSafeInteger(p.handNo) || p.handNo < 1 || !Number.isSafeInteger(p.ply) || p.ply < 0 ||
      typeof p.over !== 'boolean' || !(p.winner === null || [1, 2].includes(p.winner)) || typeof p.last !== 'string' || p.last.length > 500 ||
      !(p.lastResult === null || (p.lastResult && typeof p.lastResult === 'object' && !Array.isArray(p.lastResult)))) return false;
    const known = [...p.hand, ...p.discard, ...(p.over ? p.opponentHand : [])];
    if (new Set(known.map(c => c.id)).size !== known.length || known.length + (p.over ? 0 : p.opponentCount) + p.stockCount !== 52) return false;
    if (p.hand.length + p.opponentCount + p.discard.length + p.stockCount !== 52) return false;
    if (p.phase === 'discard' && p.turn === 2 && (!p.drawnId || !p.hand.some(c => c.id === p.drawnId) || !['stock', 'discard'].includes(p.turnSource))) return false;
    if (p.discard.length === 0 && !(p.phase === 'discard' && p.turnSource === 'discard')) return false;
    if (p.phase !== 'discard' && (p.drawnId !== null || p.turnSource !== null)) return false;
    return p.over === (p.winner !== null) && (p.over ? Array.isArray(p.opponentHand) : p.opponentHand === null);
  }

  function newHand(state, dealer, secretSeed, canceled) {
    const deck = shuffledDeck(secretSeed), nonDealer = 3 - dealer, hands = [[], []];
    for (let i = 0; i < 10; i++) { hands[nonDealer - 1].push(deck.pop()); hands[dealer - 1].push(deck.pop()); }
    const up = deck.pop();
    state.deck = deck; state.hands = hands; state.discard = [up]; state.dealer = dealer; state.turn = nonDealer;
    state.phase = 'opening-nondealer'; state.drawnId = null; state.turnSource = null; state.secretSeed = nextSeed(secretSeed);
    state.handNo += canceled ? 0 : 1; state.ply += 1; state.last = canceled ? 'The stock reached two cards. The hand is canceled and the same dealer deals again.' : `Hand ${state.handNo}: Player ${nonDealer} decides whether to take the upcard.`;
    if (canceled) state.lastResult = { type: 'canceled', winner: null, points: 0 };
  }
  function finishHand(state, result, canceled) {
    if (canceled) {
      const dealer = state.dealer, seed = state.secretSeed;
      newHand(state, dealer, seed, true);
      return;
    }
    const winner = result.winner, loser = 3 - winner;
    state.scores[winner - 1] += result.points;
    state.handWins[winner - 1]++;
    state.lastResult = { ...result, winner, handNo: state.handNo, scores: state.scores.slice() };
    state.last = `${result.type === 'gin' ? 'Gin!' : result.type === 'undercut' ? 'Undercut!' : 'Knock.'} Player ${winner} scores ${result.points} points.`;
    if (state.scores[winner - 1] >= LIMIT) {
      const bonus = 100 + (state.scores[loser - 1] === 0 ? 100 : 0) + state.handWins[winner - 1] * 20;
      state.scores[winner - 1] += bonus;
      state.lastResult.bonus = bonus; state.lastResult.scores = state.scores.slice(); state.over = true; state.winner = winner;
      state.phase = 'draw'; state.turn = winner; state.drawnId = null; state.turnSource = null;
      state.last += ` Player ${winner} wins the match with the ${bonus}-point game bonus.`;
      return;
    }
    const seed = state.secretSeed;
    newHand(state, winner, seed, false);
    state.last = `${result.type === 'gin' ? 'Gin!' : result.type === 'undercut' ? 'Undercut!' : 'Knock.'} Player ${winner} scores ${result.points}. Player ${winner} deals the next hand.`;
    state.lastResult = { ...result, winner, points: result.points, handNo: state.handNo - 1, scores: state.scores.slice() };
  }
  function validGuestState(s) {
    return !!s && s.version === 1 && Array.isArray(s.deck) && s.deck.every(c => c === null) &&
      Array.isArray(s.hands) && s.hands.length === 2 && s.hands[0].every(c => c === null) && s.hands[1].every(validCard) &&
      Array.isArray(s.discard) && s.discard.every(validCard) && Array.isArray(s.scores) && s.scores.length === 2 &&
      Array.isArray(s.handWins) && s.handWins.length === 2 && [1, 2].includes(s.dealer) && [1, 2].includes(s.turn) &&
      ['opening-nondealer', 'opening-dealer', 'draw', 'discard'].includes(s.phase) && Number.isSafeInteger(s.ply) &&
      (s.drawnId === null || typeof s.drawnId === 'string') && (s.turnSource === null || s.turnSource === 'stock' || s.turnSource === 'discard');
  }
  function actionIsLegal(s, action, actor) {
    const full = validState(s), guest = actor === 2 && validGuestState(s);
    if ((!full && !guest) || s.over || actor !== s.turn || ![1, 2].includes(actor) || !action || typeof action !== 'object' || Array.isArray(action) || typeof action.type !== 'string') return false;
    if (s.phase === 'opening-nondealer') return actor === 3 - s.dealer && ['take-upcard', 'pass-upcard'].includes(action.type) && Object.keys(action).length === 1;
    if (s.phase === 'opening-dealer') return actor === s.dealer && ['take-upcard', 'pass-upcard'].includes(action.type) && Object.keys(action).length === 1;
    if (s.phase === 'draw') {
      if (action.type === 'draw-stock') return Object.keys(action).length === 1 && s.deck.length > 2;
      if (action.type === 'draw-discard') return Object.keys(action).length === 1 && s.discard.length > 0;
      return false;
    }
    if (s.phase === 'discard') {
      if (action.type !== 'discard' || Object.keys(action).sort().join(',') !== 'cardId,knock,type' || typeof action.cardId !== 'string' || typeof action.knock !== 'boolean') return false;
      const hand = s.hands[actor - 1], card = hand.find(c => c.id === action.cardId);
      if (!card || (s.turnSource === 'discard' && card.id === s.drawnId)) return false;
      const remaining = hand.filter(c => c.id !== card.id);
      const deadwood = bestMelds(remaining).deadwood;
      return !action.knock || deadwood <= 10;
    }
    return false;
  }
  function applyAction(s, action, actor) {
    if (!actionIsLegal(s, action, actor)) return false;
    if (s.phase === 'opening-nondealer' || s.phase === 'opening-dealer') {
      if (action.type === 'take-upcard') {
        const card = s.discard.pop(); s.hands[actor - 1].push(card); s.drawnId = card.id; s.turnSource = 'discard'; s.phase = 'discard'; s.last = `Player ${actor} takes the face-up ${RANKS[card.rank]}${SUITS[card.suit]}.`;
      } else if (s.phase === 'opening-nondealer') { s.phase = 'opening-dealer'; s.turn = s.dealer; s.last = `Player ${s.dealer} may take the upcard or pass.`; }
      else { s.turn = 3 - s.dealer; s.phase = 'draw'; s.last = `Both players passed. Player ${s.turn} draws from stock.`; }
      s.ply++; return true;
    }
    if (s.phase === 'draw') {
      const card = action.type === 'draw-stock' ? s.deck.pop() : s.discard.pop();
      s.hands[actor - 1].push(card); s.drawnId = card.id; s.turnSource = action.type === 'draw-stock' ? 'stock' : 'discard'; s.phase = 'discard';
      s.last = `Player ${actor} drew ${action.type === 'draw-stock' ? 'from the stock' : 'from the discard pile'}.`; s.ply++; return true;
    }
    if (s.phase === 'discard') {
      const hand = s.hands[actor - 1], index = hand.findIndex(c => c.id === action.cardId), card = hand.splice(index, 1)[0];
      s.discard.push(card); s.drawnId = null; s.turnSource = null; s.ply++;
      if (action.knock) {
        const knocker = bestMelds(s.hands[actor - 1]), defender = bestMelds(s.hands[2 - actor]);
        const scored = knocker.deadwood === 0
          ? { type: 'gin', winner: actor, points: 20 + defender.deadwood, knockerDeadwood: 0, defenderDeadwood: defender.deadwood, layoffs: 0 }
          : (() => {
              const laid = bestLayoff(defender.deadwoodCards, knocker.melds);
              return laid.deadwood <= knocker.deadwood
                ? { type: 'undercut', winner: 3 - actor, points: knocker.deadwood - laid.deadwood + 10, knockerDeadwood: knocker.deadwood, defenderDeadwood: laid.deadwood, layoffs: defender.deadwood - laid.deadwood }
                : { type: 'knock', winner: actor, points: laid.deadwood - knocker.deadwood, knockerDeadwood: knocker.deadwood, defenderDeadwood: laid.deadwood, layoffs: defender.deadwood - laid.deadwood };
            })();
        finishHand(s, { ...scored, knocker: actor }, false);
        return true;
      }
      if (s.deck.length <= 2) {
        finishHand(s, null, true);
        return true;
      }
      s.turn = 3 - actor; s.phase = 'draw'; s.last = `Player ${actor} discarded ${RANKS[card.rank]}${SUITS[card.suit]}. Player ${s.turn} draws.`;
      return true;
    }
    return false;
  }
  function validSnapshot(s) { return validState(s); }

  function makeInitialState(seed, dealer) {
    const secretSeed = seed >>> 0;
    const state = { version: 1, deck: [], hands: [[], []], discard: [], scores: [0, 0], handWins: [0, 0], dealer, turn: 3 - dealer, phase: 'draw', drawnId: null, turnSource: null, handNo: 0, ply: 0, secretSeed, over: false, winner: null, last: '', lastResult: null };
    newHand(state, dealer, secretSeed, false);
    return state;
  }

  const rules = Object.freeze({ RANKS, SUITS, LIMIT, makeDeck, validCard, cardValue, makeMelds, bestMelds, canLayoff, bestLayoff, scoreKnock, ginHandPotential, ginHandQuality, ginShouldTakeUpcard, ginChooseDiscard, validState, validSnapshot, projection, validProjection, validGuestState, actionIsLegal, applyAction, makeInitialState, shuffledDeck });
  global.DUO_GIN_RUMMY_RULES = rules;

  function mount(root, api) {
    let state = makeInitialState(((api.privateRandom ? api.privateRandom() : api.random()) * 0x100000000) >>> 0, 3 - api.firstPlayer);
    let selectedId = null;
    const actorFor = () => state.turn;
    const canAct = () => !state.over && !(api.isBot && state.turn === 2) && !(api.isOnline && state.turn !== api.role);
    const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = String(text); return n; };
    const button = (text, cls, fn) => { const b = node('button', cls || 'ghost-btn', text); b.type = 'button'; b.addEventListener('click', fn); return b; };
    const textCard = c => `${RANKS[c.rank]}${SUITS[c.suit]}`;
    function deadwoodAfter(cardId) { return bestMelds(state.hands[state.turn - 1].filter(c => c.id !== cardId)).deadwood; }
    function render() {
      root.replaceChildren();
      const viewer = api.isLocal ? state.turn : api.isBot ? 1 : api.role;
      const opponent = 3 - viewer;
      const ownHand = state.hands[viewer - 1] || [];
      const rivalCount = (state.hands[opponent - 1] || []).length;
      const stat = (label, value) => {
        const box = node('div', 'gin-stat');
        box.append(node('span', 'gin-stat-label', label), node('strong', 'gin-stat-value', value));
        return box;
      };
      const header = node('div', 'gin-header');
      header.append(node('strong', 'gin-title', 'GIN RUMMY'), node('span', 'gin-subtitle', 'SETS · RUNS · DEADWOOD'));
      root.append(header);
      const stats = node('div', 'gin-scoreline');
      stats.append(stat('Player 1', state.scores[0]), stat('Player 2', state.scores[1]), stat('Hand', state.handNo), stat('Stock', state.deck.length));
      root.append(stats);
      const summary = node('div', 'gin-summary');
      summary.setAttribute('role', 'status');
      summary.setAttribute('aria-live', 'polite');
      summary.textContent = state.last || `Player ${state.turn} to act.`;
      root.append(summary);

      const table = node('section', 'gin-table');
      const piles = node('div', 'gin-piles');
      const stock = button(state.deck.length ? '▤' : '-', 'gin-pile', () => send({ type: 'draw-stock' }));
      stock.disabled = !canAct() || state.phase !== 'draw' || state.deck.length <= 2;
      stock.setAttribute('aria-label', `Draw from stock. ${state.deck.length} cards remain.`);
      stock.append(node('span', 'gin-pile-label', 'STOCK'), node('strong', 'gin-pile-count', state.deck.length), node('span', 'gin-pile-hint', 'Face down'));
      const topDiscard = state.discard[state.discard.length - 1];
      const discard = button(topDiscard ? textCard(topDiscard) : '-', 'gin-pile', () => send({ type: 'draw-discard' }));
      discard.disabled = !canAct() || state.phase !== 'draw' || !topDiscard;
      discard.setAttribute('aria-label', topDiscard ? `Take discard ${textCard(topDiscard)}. ${state.discard.length} cards in pile.` : 'Discard pile is empty.');
      discard.append(node('span', 'gin-pile-label', 'DISCARD'), node('strong', `gin-upcard-card${topDiscard && RED_SUITS.has(topDiscard.suit) ? ' red' : ''}`, topDiscard ? textCard(topDiscard) : 'Empty'), node('span', 'gin-pile-hint', `${state.discard.length} in pile`));
      piles.append(stock, discard);
      const rival = node('div', 'gin-opponent-strip');
      rival.append(node('span', 'gin-opponent-name', `Player ${opponent}`), node('span', 'gin-opponent-count', `${rivalCount} hidden cards`));
      table.append(piles, rival);
      root.append(table);

      const handPanel = node('section', 'gin-hand-panel');
      handPanel.append(node('div', 'gin-hand-label', `PLAYER ${viewer} · YOUR HAND`));
      const handRow = node('div', 'gin-hand');
      for (const c of ownHand.slice().sort((a, b) => a.rank - b.rank || a.suit - b.suit)) {
        const justDrawnCannotDiscard = state.phase === 'discard' && state.turnSource === 'discard' && state.drawnId === c.id;
        const b = button(textCard(c), `gin-card${RED_SUITS.has(c.suit) ? ' red' : ''}${selectedId === c.id ? ' selected' : ''}`, () => {
          if (!canAct() || state.phase !== 'discard' || viewer !== state.turn || justDrawnCannotDiscard) return;
          selectedId = selectedId === c.id ? null : c.id;
          render();
        });
        b.disabled = !canAct() || state.phase !== 'discard' || viewer !== state.turn || justDrawnCannotDiscard;
        b.setAttribute('aria-pressed', selectedId === c.id ? 'true' : 'false');
        b.setAttribute('aria-label', `${RANKS[c.rank]} of ${['spades','hearts','diamonds','clubs'][c.suit]}${justDrawnCannotDiscard ? ', just drawn and cannot be discarded' : ''}`);
        handRow.append(b);
      }
      handPanel.append(handRow);
      root.append(handPanel);

      const controls = node('div', 'gin-controls');
      if (state.phase === 'opening-nondealer' || state.phase === 'opening-dealer') {
        controls.append(button('Take face-up card', 'primary', () => send({ type: 'take-upcard' })));
        controls.append(button('Pass', 'ghost-btn', () => send({ type: 'pass-upcard' })));
      } else if (state.phase === 'draw') {
        controls.append(button('Draw from stock', 'primary', () => send({ type: 'draw-stock' })));
        controls.append(button('Take top discard', 'ghost-btn', () => send({ type: 'draw-discard' })));
      } else if (state.phase === 'discard') {
        const selected = ownHand.find(c => c.id === selectedId);
        const legal = selected && !(state.turnSource === 'discard' && selected.id === state.drawnId);
        const canKnock = legal && bestMelds(ownHand.filter(c => c.id !== selected.id)).deadwood <= 10;
        const discardButton = button(selected ? `Discard ${textCard(selected)}` : 'Select a card to discard', 'primary', () => selected && send({ type: 'discard', cardId: selected.id, knock: false }));
        discardButton.disabled = !canAct() || !legal;
        const knockButton = button('Discard and knock', 'coop-btn', () => selected && send({ type: 'discard', cardId: selected.id, knock: true }));
        knockButton.disabled = !canAct() || !canKnock;
        controls.append(discardButton, knockButton);
      }
      if (controls.children.length) root.append(controls);

      const analysis = node('section', 'gin-melds');
      const previewHand = state.phase === 'discard' && state.turn === viewer
        ? ownHand.filter(c => c.id !== state.drawnId)
        : ownHand;
      const meldInfo = bestMelds(previewHand);
      analysis.append(node('strong', 'gin-deadwood', `Best melds · ${meldInfo.deadwood} deadwood`));
      const groups = node('div', 'gin-meld-groups');
      meldInfo.melds.forEach(m => groups.append(node('span', 'gin-meld-group', m.cards.map(textCard).join(' '))));
      if (groups.children.length) analysis.append(groups);
      analysis.append(node('span', 'gin-deadwood-cards', meldInfo.deadwoodCards.length ? `Unmatched: ${meldInfo.deadwoodCards.map(textCard).join(' · ')}` : 'Every card is in a meld.'));
      root.append(analysis);

      if (state.lastResult) {
        const result = node('section', 'gin-melds');
        const r = state.lastResult;
        result.append(node('strong', 'gin-result-title', r.type === 'canceled' ? 'HAND CANCELED' : `${r.type.toUpperCase()} · PLAYER ${r.winner}`));
        if (r.points) result.append(node('span', 'gin-result-copy', `${r.points} points · Scores ${state.scores[0]}–${state.scores[1]}`));
        root.append(result);
      }
      if (state.over) root.append(node('div', 'gin-summary', `Player ${state.winner} wins the match.`));
      setStatus(state.over ? `Gin Rummy complete. Player ${state.winner} wins.` : state.phase === 'discard' ? `Player ${state.turn}: discard one card or knock.` : `Player ${state.turn} to act.`);
    }
    function send(action) { if (!canAct()) return false; selectedId = null; return api.dispatch(action, actorFor()); }
    function maybeBot() { if (api.isBot && state.turn === 2 && !state.over) botDelay(api, botTurn); }
    function botTurn() {
      if (!api.isBot || state.turn !== 2 || state.over) return;
      const hand = state.hands[1];
      if (state.phase === 'opening-nondealer' || state.phase === 'opening-dealer') {
        const up = state.discard[state.discard.length - 1];
        api.botMove({ type: ginShouldTakeUpcard(hand, up) ? 'take-upcard' : 'pass-upcard' }); return;
      }
      if (state.phase === 'draw') {
        const up = state.discard[state.discard.length - 1];
        api.botMove({ type: ginShouldTakeUpcard(hand, up) ? 'draw-discard' : 'draw-stock' }); return;
      }
      if (state.phase === 'discard') {
        const choice = ginChooseDiscard(state, 2);
        if (choice) api.botMove({ type: 'discard', cardId: choice.cardId, knock: choice.knock });
      }
    }
    function installFull(snapshot) { if (!validState(snapshot)) return false; state = clone(snapshot); selectedId = null; render(); if (state.over) api.finish(state.winner); else maybeBot(); return true; }
    function installProjection(p, role) {
      if (role !== 2 || !validProjection(p)) return false;
      state = {
        version: 1, deck: Array(p.stockCount).fill(null), hands: [Array(p.opponentCount).fill(null), p.hand.map(c => ({ ...c }))],
        discard: p.discard.map(c => ({ ...c })), scores: p.scores.slice(), handWins: p.handWins.slice(), dealer: p.dealer, turn: p.turn, phase: p.phase,
        drawnId: p.drawnId, turnSource: p.turnSource, handNo: p.handNo, ply: p.ply, secretSeed: 0, over: p.over, winner: p.winner, last: p.last, lastResult: p.lastResult ? { ...p.lastResult } : null
      };
      if (p.over && p.opponentHand) state.hands[0] = p.opponentHand.map(c => ({ ...c }));
      render(); if (state.over) api.finish(state.winner); return true;
    }
    function simulate(action, actor) { const next = clone(state); return applyAction(next, action, actor) ? next : null; }
    api.onAction((action, actor) => {
      if (!applyAction(state, action, actor)) return false;
      selectedId = null; render(); if (state.over) api.finish(state.winner); else maybeBot(); return true;
    });
    api.setSnapshot(() => api.isOnline && api.role === 2 ? projection(state, 2) : clone(state), snapshot => {
      if (validState(snapshot)) return installFull(snapshot);
      return installProjection(snapshot, 2);
    });
    api.setNetworkState(role => projection(state, role), (snapshot, role) => installProjection(snapshot, role));
    api.setNetworkActions((action, actor, recipient) => {
      if (recipient === 1) return actionIsLegal(state, action, actor) ? clone(action) : null;
      if (recipient !== 2) return null;
      const next = simulate(action, actor); if (!next) return null;
      const view = projection(next, 2);
      return view ? { type: 'gin-rummy-state', actor, basePly: state.ply, state: view } : null;
    }, (packet, actor, recipient) => {
      if (recipient !== 2 || !packet || Object.keys(packet).sort().join(',') !== 'actor,basePly,state,type' || packet.type !== 'gin-rummy-state' || packet.actor !== actor || packet.basePly !== state.ply || !validProjection(packet.state) || packet.state.ply !== state.ply + 1) return false;
      return installProjection(packet.state, 2);
    });
    render(); maybeBot();
    return () => { selectedId = null; };
  }

  global.DUO_GIN_RUMMY_GAMES = Object.freeze({ 'gin-rummy': Object.freeze({ mount }) });
})(window);
