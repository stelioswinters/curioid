/* DUO Schnapsen engine: standard two-player 20-card soft Schnapsen, private talon and hands. */
(function (global) {
  'use strict';

  const SUITS = Object.freeze(['♠', '♥', '♦', '♣']);
  const SUIT_NAMES = Object.freeze(['spades', 'hearts', 'diamonds', 'clubs']);
  const RANKS = Object.freeze(['', 'A', '', '', '', '', '', '', '', '', '10', 'J', 'Q', 'K']);
  const CARD_POINTS = Object.freeze({ 1: 11, 10: 10, 13: 4, 12: 3, 11: 2 });
  const STRENGTH = Object.freeze({ 1: 5, 10: 4, 13: 3, 12: 2, 11: 1 });
  const clone = value => JSON.parse(JSON.stringify(value));
  const exactKeys = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).sort().join(',') === keys.slice().sort().join(',');
  const cardId = card => `${card.suit}-${card.rank}`;
  function validCard(card) {
    return !!card && typeof card === 'object' && !Array.isArray(card) && exactKeys(card, ['id', 'rank', 'suit']) &&
      Number.isInteger(card.suit) && card.suit >= 0 && card.suit < 4 && Object.hasOwn(CARD_POINTS, card.rank) && card.id === cardId(card);
  }
  function makeDeck() {
    const deck = [];
    for (let suit = 0; suit < 4; suit++) for (const rank of [1, 10, 13, 12, 11]) deck.push({ id: `${suit}-${rank}`, suit, rank });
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
  function makeInitialState(seed = 1, dealer = 2, gamePoints = [7, 7], handNo = 1, history = []) {
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff || ![1, 2].includes(dealer) ||
      !Array.isArray(gamePoints) || gamePoints.length !== 2 || gamePoints.some(x => !Number.isInteger(x) || x < 0 || x > 7) ||
      !Number.isSafeInteger(handNo) || handNo < 1 || handNo > 100000) return null;
    const shuffled = shuffleDeck(seed), deck = shuffled.deck;
    const hands = [deck.splice(0, 5), deck.splice(0, 5)];
    const trumpCard = deck.shift();
    return {
      version: 1, seed: seed >>> 0, rngState: shuffled.rngState, dealer, handNo,
      gamePoints: gamePoints.slice(), hands, talon: deck, trumpCard, trumpSuit: trumpCard.suit,
      cardPoints: [0, 0], tricksWon: [0, 0], wonCards: [[], []], marriages: [[], []],
      leader: 3 - dealer, turn: 3 - dealer, trick: [], closed: false, closeSnapshot: null,
      lastTrick: null, phase: 'play', over: false, winner: null, award: 0,
      matchOver: false, matchWinner: null, result: null, history: history.slice(-40), ply: 0
    };
  }
  function cardPoints(card) { return validCard(card) ? CARD_POINTS[card.rank] : 0; }
  function rankStrength(card) { return validCard(card) ? STRENGTH[card.rank] : 0; }
  function cardLabel(card) { return validCard(card) ? `${RANKS[card.rank]}${SUITS[card.suit]}` : '-'; }
  function marriageTotal(state, side) { return state.tricksWon[side - 1] > 0 ? state.marriages[side - 1].reduce((sum, item) => sum + item.points, 0) : 0; }
  function effectivePoints(state, side) { return state.cardPoints[side - 1] + marriageTotal(state, side); }
  function allScoredPoints(state, side) { return state.cardPoints[side - 1] + state.marriages[side - 1].reduce((sum, item) => sum + item.points, 0); }
  function gamePointsForLoss(points, tricks) { return tricks === 0 ? 3 : points < 33 ? 2 : 1; }
  function legalResponseCards(hand, lead, trumpSuit) {
    if (!Array.isArray(hand) || !validCard(lead) || !Number.isInteger(trumpSuit) || trumpSuit < 0 || trumpSuit > 3) return [];
    const sameSuit = hand.filter(card => card.suit === lead.suit);
    if (sameSuit.length) {
      const higher = sameSuit.filter(card => rankStrength(card) > rankStrength(lead));
      return (higher.length ? higher : sameSuit).map(card => card.id);
    }
    const trumps = hand.filter(card => card.suit === trumpSuit);
    return (trumps.length ? trumps : hand).map(card => card.id);
  }
  function winningSide(trick, trumpSuit) {
    if (!Array.isArray(trick) || trick.length !== 2) return null;
    const [lead, reply] = trick;
    if (!lead || !reply || !validCard(lead.card) || !validCard(reply.card) || ![1, 2].includes(lead.side) || reply.side !== 3 - lead.side) return null;
    if (reply.card.suit === lead.card.suit) return rankStrength(reply.card) > rankStrength(lead.card) ? reply.side : lead.side;
    if (reply.card.suit === trumpSuit && lead.card.suit !== trumpSuit) return reply.side;
    return lead.side;
  }
  function validMarriage(state, side, cardIdValue) {
    if (!state || ![1, 2].includes(side) || state.turn !== side || state.trick.length !== 0 || typeof cardIdValue !== 'string') return null;
    const hand = state.hands[side - 1], card = hand.find(item => item.id === cardIdValue);
    if (!card || ![12, 13].includes(card.rank)) return null;
    const mateRank = card.rank === 13 ? 12 : 13;
    const mate = hand.find(item => item.suit === card.suit && item.rank === mateRank);
    if (!mate || state.marriages[side - 1].some(item => item.suit === card.suit)) return null;
    return { card, mate, points: card.suit === state.trumpSuit ? 40 : 20 };
  }
  function validActionShape(action) {
    if (!action || typeof action !== 'object' || Array.isArray(action) || typeof action.type !== 'string') return false;
    if (action.type === 'play') return exactKeys(action, ['type', 'cardId']) && typeof action.cardId === 'string';
    if (action.type === 'marriage') return exactKeys(action, ['type', 'cardId']) && typeof action.cardId === 'string';
    if (['exchange', 'close', 'next-deal'].includes(action.type)) return exactKeys(action, ['type']);
    return false;
  }
  function actionIsLegal(state, action, actor) {
    if (!validState(state) || state.over && action?.type !== 'next-deal' || ![1, 2].includes(actor) || !validActionShape(action)) return false;
    if (action.type === 'next-deal') return state.over && !state.matchOver;
    if (state.over || state.phase !== 'play' || actor !== state.turn) return false;
    if (state.trick.length === 0) {
      if (actor !== state.leader) return false;
      if (action.type === 'exchange') return !state.closed && state.talon.length > 0 && !!state.trumpCard && state.hands[actor - 1].some(card => card.suit === state.trumpSuit && card.rank === 11);
      if (action.type === 'close') return !state.closed && state.handNo >= 1 && (state.talon.length > 0 || !!state.trumpCard) && state.tricksWon.some(count => count > 0) && state.hands.every(hand => hand.length === 5);
      if (action.type === 'marriage') return !!validMarriage(state, actor, action.cardId);
      if (action.type === 'play') return state.hands[actor - 1].some(card => card.id === action.cardId);
      return false;
    }
    if (state.trick.length !== 1 || actor !== 3 - state.leader || !['play', 'marriage'].includes(action.type)) return false;
    if (action.type === 'marriage') return false;
    const card = state.hands[actor - 1].find(item => item.id === action.cardId);
    if (!card) return false;
    if (!state.closed && (state.talon.length > 0 || state.trumpCard)) return true;
    return legalResponseCards(state.hands[actor - 1], state.trick[0].card, state.trumpSuit).includes(card.id);
  }
  function snapshotClose(state, closer) {
    const opponent = 3 - closer;
    return {
      closer, cardPoints: state.cardPoints.slice(), tricksWon: state.tricksWon.slice(),
      effectivePoints: [effectivePoints(state, 1), effectivePoints(state, 2)],
      opponentCardPoints: state.cardPoints[opponent - 1], opponentTricks: state.tricksWon[opponent - 1],
      opponentEffectivePoints: effectivePoints(state, opponent)
    };
  }
  function finishDeal(state, winner, award, reason, scoringSnapshot = null) {
    if (![1, 2].includes(winner) || !Number.isInteger(award) || award < 1 || award > 3) return false;
    const loser = 3 - winner;
    state.gamePoints[winner - 1] = Math.max(0, state.gamePoints[winner - 1] - award);
    state.over = true; state.phase = 'complete'; state.winner = winner; state.award = award;
    state.matchOver = state.gamePoints[winner - 1] === 0; state.matchWinner = state.matchOver ? winner : null;
    state.result = { winner, loser, award, reason: String(reason || 'hand complete').slice(0, 120),
      scoringSnapshot: scoringSnapshot ? clone(scoringSnapshot) : null };
    return true;
  }
  function claimAfterTrick(state, trickWinner) {
    const closer = state.closeSnapshot?.closer;
    if (state.closed && closer) {
      const closerScore = effectivePoints(state, closer), other = 3 - closer;
      if (closerScore >= 66) {
        const snap = state.closeSnapshot;
        const award = gamePointsForLoss(snap.opponentEffectivePoints, snap.opponentTricks);
        return finishDeal(state, closer, award, 'closed talon reached 66', snap);
      }
      if (effectivePoints(state, other) >= 66) {
        const snap = state.closeSnapshot;
        const award = snap.opponentTricks === 0 ? 3 : 2;
        return finishDeal(state, other, award, 'opponent reached 66 after the talon was closed', snap);
      }
    } else if (effectivePoints(state, trickWinner) >= 66) {
      const loser = 3 - trickWinner;
      const award = gamePointsForLoss(effectivePoints(state, loser), state.tricksWon[loser - 1]);
      return finishDeal(state, trickWinner, award, 'reached 66');
    }
    return false;
  }
  function settleTrick(state) {
    const winner = winningSide(state.trick, state.trumpSuit);
    if (!winner) return false;
    const taken = state.trick.map(row => ({ ...row.card }));
    const points = taken.reduce((sum, card) => sum + cardPoints(card), 0);
    state.cardPoints[winner - 1] += points; state.tricksWon[winner - 1]++;
    state.wonCards[winner - 1].push(...taken);
    state.lastTrick = { winner, cards: state.trick.map(row => ({ side: row.side, card: { ...row.card } })), points };
    state.leader = winner; state.turn = winner; state.trick = [];
    if (claimAfterTrick(state, winner)) return true;
    if (!state.closed && state.talon.length > 0) {
      const winnerCard = state.talon.pop();
      if (winnerCard) state.hands[winner - 1].push(winnerCard);
      if (state.talon.length > 0) {
        const loserCard = state.talon.pop(); if (loserCard) state.hands[3 - winner - 1].push(loserCard);
      } else if (state.trumpCard) {
        state.hands[3 - winner - 1].push(state.trumpCard); state.trumpCard = null;
      }
    } else if (!state.closed && state.trumpCard && state.talon.length === 0) {
      // Defensive recovery for a legacy snapshot at the final face-up card.
      state.hands[winner - 1].push(state.trumpCard); state.trumpCard = null;
    }
    if (state.hands.every(hand => hand.length === 0)) {
      if (state.closed && state.closeSnapshot) {
        const closer = state.closeSnapshot.closer, other = 3 - closer;
        const snap = state.closeSnapshot, award = snap.opponentTricks === 0 ? 3 : 2;
        return finishDeal(state, other, award, 'closer failed to reach 66', snap);
      }
      return finishDeal(state, winner, 1, 'last trick');
    }
    return true;
  }
  function applyActionMutable(state, action, actor) {
    if (!actionIsLegal(state, action, actor)) return false;
    if (action.type === 'next-deal') {
      const history = state.history.concat(state.result ? [{ handNo: state.handNo, ...clone(state.result), gamePoints: state.gamePoints.slice() }] : []).slice(-40);
      const nextSeed = nextRandom(state.rngState).state;
      const next = makeInitialState(nextSeed, 3 - state.dealer, state.gamePoints, state.handNo + 1, history);
      if (!next) return false; Object.assign(state, next); return validState(state);
    }
    if (action.type === 'exchange') {
      const hand = state.hands[actor - 1], index = hand.findIndex(card => card.suit === state.trumpSuit && card.rank === 11);
      if (index < 0 || !state.trumpCard) return false;
      const jack = hand[index]; hand[index] = state.trumpCard; state.trumpCard = jack;
      state.ply++; return validState(state);
    }
    if (action.type === 'close') {
      state.closed = true; state.closeSnapshot = snapshotClose(state, actor); state.ply++; return validState(state);
    }
    let card, marriage = null;
    if (action.type === 'marriage') {
      marriage = validMarriage(state, actor, action.cardId); if (!marriage) return false;
      card = marriage.card;
      state.marriages[actor - 1].push({ suit: card.suit, points: marriage.points, cardId: card.id, mateId: marriage.mate.id });
    } else {
      card = state.hands[actor - 1].find(item => item.id === action.cardId);
    }
    if (!card) return false;
    const index = state.hands[actor - 1].findIndex(item => item.id === card.id);
    state.hands[actor - 1].splice(index, 1);
    state.trick.push({ side: actor, card: { ...card }, marriage: !!marriage });
    state.turn = 3 - actor;
    state.ply++;
    if (marriage && state.tricksWon[actor - 1] > 0 && effectivePoints(state, actor) >= 66) {
      const loser = 3 - actor;
      const award = state.closed && state.closeSnapshot
        ? (actor === state.closeSnapshot.closer
          ? gamePointsForLoss(state.closeSnapshot.opponentEffectivePoints, state.closeSnapshot.opponentTricks)
          : (state.closeSnapshot.opponentTricks === 0 ? 3 : 2))
        : gamePointsForLoss(effectivePoints(state, loser), state.tricksWon[loser - 1]);
      return finishDeal(state, actor, award, 'marriage brought score to 66', state.closeSnapshot);
    }
    if (state.trick.length === 1) { state.turn = 3 - actor; return validState(state); }
    if (state.trick.length !== 2) return false;
    const result = settleTrick(state);
    return result && validState(state);
  }
  function applyAction(state, action, actor) {
    if (!validState(state)) return false;
    const draft = clone(state);
    if (!applyActionMutable(draft, action, actor) || !validState(draft)) return false;
    Object.assign(state, draft); return true;
  }
  function collectCards(state) {
    return [...state.hands[0], ...state.hands[1], ...state.talon, ...(state.trumpCard ? [state.trumpCard] : []),
      ...state.wonCards[0], ...state.wonCards[1], ...state.trick.map(row => row.card)];
  }
  function validCloseSnapshot(snapshot) {
    return snapshot === null || (!!snapshot && exactKeys(snapshot, ['closer', 'cardPoints', 'tricksWon', 'effectivePoints', 'opponentCardPoints', 'opponentTricks', 'opponentEffectivePoints']) &&
      [1, 2].includes(snapshot.closer) && ['cardPoints', 'tricksWon', 'effectivePoints'].every(key => Array.isArray(snapshot[key]) && snapshot[key].length === 2 && snapshot[key].every(x => Number.isInteger(x) && x >= 0 && x <= 120)) &&
      Number.isInteger(snapshot.opponentCardPoints) && snapshot.opponentCardPoints >= 0 && snapshot.opponentCardPoints <= 120 &&
      Number.isInteger(snapshot.opponentTricks) && snapshot.opponentTricks >= 0 && snapshot.opponentTricks <= 10 &&
      Number.isInteger(snapshot.opponentEffectivePoints) && snapshot.opponentEffectivePoints >= 0 && snapshot.opponentEffectivePoints <= 200 &&
      snapshot.opponentCardPoints === snapshot.cardPoints[2-snapshot.closer] && snapshot.opponentTricks === snapshot.tricksWon[2-snapshot.closer] && snapshot.opponentEffectivePoints === snapshot.effectivePoints[2-snapshot.closer]);
  }
  function validState(state) {
    try {
      if (!state || typeof state !== 'object' || Array.isArray(state) || !exactKeys(state, [
        'version','seed','rngState','dealer','handNo','gamePoints','hands','talon','trumpCard','trumpSuit','cardPoints','tricksWon','wonCards','marriages',
        'leader','turn','trick','closed','closeSnapshot','lastTrick','phase','over','winner','award','matchOver','matchWinner','result','history','ply'
      ]) || state.version !== 1 || !Number.isSafeInteger(state.seed) || state.seed < 0 || state.seed > 0xffffffff ||
        !Number.isSafeInteger(state.rngState) || state.rngState < 0 || state.rngState > 0xffffffff || ![1,2].includes(state.dealer) ||
        !Number.isSafeInteger(state.handNo) || state.handNo < 1 || state.handNo > 100000 || !Array.isArray(state.gamePoints) || state.gamePoints.length !== 2 || state.gamePoints.some(x => !Number.isInteger(x) || x < 0 || x > 7) ||
        !Array.isArray(state.hands) || state.hands.length !== 2 || state.hands.some(hand => !Array.isArray(hand) || hand.length > 5 || !hand.every(validCard)) ||
        !Array.isArray(state.talon) || state.talon.length > 9 || !state.talon.every(validCard) || (state.trumpCard !== null && !validCard(state.trumpCard)) ||
        !Number.isInteger(state.trumpSuit) || state.trumpSuit < 0 || state.trumpSuit > 3 || (state.trumpCard && state.trumpCard.suit !== state.trumpSuit) ||
        !Array.isArray(state.cardPoints) || state.cardPoints.length !== 2 || state.cardPoints.some(x => !Number.isInteger(x) || x < 0 || x > 120) ||
        !Array.isArray(state.tricksWon) || state.tricksWon.length !== 2 || state.tricksWon.some(x => !Number.isInteger(x) || x < 0 || x > 10) ||
        !Array.isArray(state.wonCards) || state.wonCards.length !== 2 || state.wonCards.some(cards => !Array.isArray(cards) || cards.length > 20 || !cards.every(validCard)) ||
        !Array.isArray(state.marriages) || state.marriages.length !== 2 || state.marriages.some(list => !Array.isArray(list) || list.length > 4 || list.some(item => !item || !exactKeys(item, ['suit','points','cardId','mateId']) || !Number.isInteger(item.suit) || item.suit < 0 || item.suit > 3 || item.points !== (item.suit === state.trumpSuit ? 40 : 20) || typeof item.cardId !== 'string' || typeof item.mateId !== 'string' || item.cardId === item.mateId)) ||
        ![1,2].includes(state.leader) || ![1,2].includes(state.turn) || !Array.isArray(state.trick) || state.trick.length > 1 || state.trick.some(row => !row || !exactKeys(row, ['side','card','marriage']) || ![1,2].includes(row.side) || !validCard(row.card) || typeof row.marriage !== 'boolean') ||
        typeof state.closed !== 'boolean' || !validCloseSnapshot(state.closeSnapshot) ||
        (state.lastTrick !== null && (!state.lastTrick || !exactKeys(state.lastTrick, ['winner','cards','points']) || ![1,2].includes(state.lastTrick.winner) || !Array.isArray(state.lastTrick.cards) || state.lastTrick.cards.length !== 2 || !Number.isInteger(state.lastTrick.points) || state.lastTrick.points < 0 || state.lastTrick.points > 22)) ||
        state.phase !== (state.over ? 'complete' : 'play') || typeof state.over !== 'boolean' || (state.winner !== null && ![1,2].includes(state.winner)) || state.over !== (state.winner !== null) ||
        !Number.isInteger(state.award) || state.award < 0 || state.award > 3 || typeof state.matchOver !== 'boolean' || (state.matchWinner !== null && ![1,2].includes(state.matchWinner)) || state.matchOver !== (state.matchWinner !== null) ||
        (state.result !== null && (!state.result || !exactKeys(state.result, ['winner','loser','award','reason','scoringSnapshot']) || ![1,2].includes(state.result.winner) || ![1,2].includes(state.result.loser) || state.result.loser !== 3-state.result.winner || ![1,2,3].includes(state.result.award) || typeof state.result.reason !== 'string' || !validCloseSnapshot(state.result.scoringSnapshot))) ||
        !Array.isArray(state.history) || state.history.length > 40 || !Number.isSafeInteger(state.ply) || state.ply < 0 || state.ply > 1000000) return false;
      if (state.closed !== (state.closeSnapshot !== null)) return false;
      if (state.turn !== (state.trick.length ? 3 - state.leader : state.leader)) return false;
      if (state.trick.length && (state.trick[0].side !== state.leader || state.trick[0].marriage && !state.marriages[state.leader - 1].some(item => item.cardId === state.trick[0].card.id))) return false;
      if (state.cardPoints.some((points, index) => points !== state.wonCards[index].reduce((sum, card) => sum + cardPoints(card), 0))) return false;
      if (state.tricksWon.reduce((a,b) => a+b,0) !== state.wonCards.reduce((sum,cards)=>sum+cards.length,0)/2) return false;
      if (state.marriages.some(list => new Set(list.map(item => item.suit)).size !== list.length)) return false;
      const cards = collectCards(state);
      if (cards.length !== 20 || cards.some(card => !validCard(card)) || new Set(cards.map(card => card.id)).size !== 20) return false;
      const allIds = new Set(cards.map(card => card.id));
      if (state.marriages.some(list => list.some(item => {
        if (!allIds.has(item.cardId) || !allIds.has(item.mateId)) return true;
        const a = item.cardId.split('-').map(Number), b = item.mateId.split('-').map(Number);
        return a[0] !== item.suit || b[0] !== item.suit || !([a[1],b[1]].includes(12) && [a[1],b[1]].includes(13));
      }))) return false;
      if (state.over && (!state.result || state.result.winner !== state.winner || state.result.award !== state.award || state.matchOver !== (state.gamePoints[state.winner-1]===0))) return false;
      if (!state.over && (state.result !== null || state.award !== 0 || state.matchOver || state.matchWinner !== null)) return false;
      if (state.closed && state.trumpCard === null && state.talon.length !== 0) return false;
      if (!state.closed && state.trumpCard === null && state.talon.length !== 0) return false;
      return true;
    } catch { return false; }
  }
  function projectState(state, role) {
    if (!validState(state) || ![1,2].includes(role)) return null;
    const over = state.over;
    return {
      version: 1, role, handNo: state.handNo, dealer: state.dealer, gamePoints: state.gamePoints.slice(),
      hand: state.hands[role - 1].map(card => ({ ...card })), opponentHandCount: state.hands[2 - role].length,
      opponentHand: over ? state.hands[2 - role].map(card => ({ ...card })) : null,
      talonCount: state.talon.length + (state.trumpCard ? 1 : 0), talon: over ? state.talon.map(card => ({ ...card })) : null,
      trumpSuit: state.trumpSuit, trumpCard: over || !state.closed ? (state.trumpCard ? { ...state.trumpCard } : null) : null,
      trumpHidden: !!(state.closed && state.trumpCard && !over), cardPoints: state.cardPoints.slice(), tricksWon: state.tricksWon.slice(),
      wonCards: state.wonCards.map(cards=>cards.map(card=>({...card}))), marriages: clone(state.marriages), leader: state.leader, turn: state.turn, trick: state.trick.map(row => ({ ...row, card: { ...row.card } })),
      closed: state.closed, closeSnapshot: state.closeSnapshot ? clone(state.closeSnapshot) : null,
      lastTrick: state.lastTrick ? clone(state.lastTrick) : null, over, winner: state.winner, award: state.award,
      matchOver: state.matchOver, matchWinner: state.matchWinner, result: state.result ? clone(state.result) : null,
      history: over ? clone(state.history) : [], ply: state.ply
    };
  }
  function validProjection(view, role) {
    try {
      const keys = ['version','role','handNo','dealer','gamePoints','hand','opponentHandCount','opponentHand','talonCount','talon','trumpSuit','trumpCard','trumpHidden','cardPoints','tricksWon','wonCards','marriages','leader','turn','trick','closed','closeSnapshot','lastTrick','over','winner','award','matchOver','matchWinner','result','history','ply'];
      if (!exactKeys(view, keys) || view.version !== 1 || view.role !== role || ![1,2].includes(role) ||
        !Number.isSafeInteger(view.handNo) || view.handNo < 1 || ![1,2].includes(view.dealer) || !Array.isArray(view.gamePoints) || view.gamePoints.length !== 2 || view.gamePoints.some(x => !Number.isInteger(x) || x < 0 || x > 7) ||
        !Array.isArray(view.hand) || view.hand.length > 5 || !view.hand.every(validCard) || !Number.isInteger(view.opponentHandCount) || view.opponentHandCount < 0 || view.opponentHandCount > 5 ||
        (view.opponentHand !== null && (!Array.isArray(view.opponentHand) || view.opponentHand.length !== view.opponentHandCount || !view.opponentHand.every(validCard))) ||
        !Number.isInteger(view.talonCount) || view.talonCount < 0 || view.talonCount > 10 || (view.talon !== null && (!Array.isArray(view.talon) || view.talon.length > 9 || !view.talon.every(validCard))) ||
        !Number.isInteger(view.trumpSuit) || view.trumpSuit < 0 || view.trumpSuit > 3 || (view.trumpCard !== null && (!validCard(view.trumpCard) || view.trumpCard.suit !== view.trumpSuit)) || typeof view.trumpHidden !== 'boolean' ||
        !Array.isArray(view.cardPoints) || view.cardPoints.length !== 2 || view.cardPoints.some(x => !Number.isInteger(x) || x < 0 || x > 120) || !Array.isArray(view.tricksWon) || view.tricksWon.length !== 2 || view.tricksWon.some(x => !Number.isInteger(x) || x < 0 || x > 10) ||
        !Array.isArray(view.wonCards) || view.wonCards.length !== 2 || view.wonCards.some(cards=>!Array.isArray(cards)||cards.length>20||!cards.every(validCard)) ||
        !Array.isArray(view.marriages) || view.marriages.length !== 2 || view.marriages.some(list => !Array.isArray(list) || list.length > 4 || list.some(item => !item || !exactKeys(item,['suit','points','cardId','mateId']) || !Number.isInteger(item.suit) || item.suit < 0 || item.suit > 3 || item.points !== (item.suit === view.trumpSuit ? 40 : 20) || typeof item.cardId !== 'string' || typeof item.mateId !== 'string')) ||
        ![1,2].includes(view.leader) || ![1,2].includes(view.turn) || !Array.isArray(view.trick) || view.trick.length > 1 || view.trick.some(row => !row || !exactKeys(row,['side','card','marriage']) || ![1,2].includes(row.side) || !validCard(row.card) || typeof row.marriage !== 'boolean') ||
        typeof view.closed !== 'boolean' || !validCloseSnapshot(view.closeSnapshot) || (view.lastTrick !== null && (!view.lastTrick || !exactKeys(view.lastTrick,['winner','cards','points']) || ![1,2].includes(view.lastTrick.winner) || !Array.isArray(view.lastTrick.cards) || view.lastTrick.cards.length!==2 || !Number.isInteger(view.lastTrick.points))) ||
        typeof view.over !== 'boolean' || (view.winner !== null && ![1,2].includes(view.winner)) || view.over !== (view.winner !== null) || !Number.isInteger(view.award) || view.award < 0 || view.award > 3 ||
        typeof view.matchOver !== 'boolean' || (view.matchWinner !== null && ![1,2].includes(view.matchWinner)) || view.matchOver !== (view.matchWinner !== null) || !Number.isSafeInteger(view.ply) || view.ply < 0 || !Array.isArray(view.history) || view.history.length > 40) return false;
      if (view.closed !== (view.closeSnapshot !== null) || view.turn !== (view.trick.length ? 3-view.leader : view.leader)) return false;
      if ((view.over ? view.opponentHand === null || view.talon === null : view.opponentHand !== null || view.talon !== null) || view.trumpHidden !== (view.closed && !view.over && view.talonCount > 0) || (view.closed && view.trumpCard !== null && !view.over)) return false;
      // Last-trick cards are a historical display copy, not a second set of cards.
      if (view.over) {
        if (view.opponentHand.length !== view.opponentHandCount || view.talonCount !== view.talon.length + (view.trumpCard ? 1 : 0)) return false;
        const all = [...view.hand, ...view.opponentHand, ...view.talon, ...(view.trumpCard ? [view.trumpCard] : []), ...view.wonCards.flat(), ...view.trick.map(row => row.card)];
        if (all.length !== 20 || new Set(all.map(card => card.id)).size !== 20) return false;
      } else {
        const visible = [...view.hand, ...(view.trumpCard ? [view.trumpCard] : []), ...view.wonCards.flat(), ...view.trick.map(row => row.card)];
        if (new Set(visible.map(card => card.id)).size !== visible.length) return false;
        const hiddenStock = view.talonCount - (view.trumpCard ? 1 : 0);
        if (hiddenStock < 0 || visible.length + view.opponentHandCount + hiddenStock !== 20) return false;
      }
      if (view.wonCards.some((cards,index)=>view.cardPoints[index]!==cards.reduce((sum,card)=>sum+cardPoints(card),0)) || view.wonCards.reduce((sum,cards)=>sum+cards.length,0)!==(view.tricksWon[0]+view.tricksWon[1])*2) return false;
      return true;
    } catch { return false; }
  }
  function actionLegalForProjection(view, action, actor) {
    if (!validProjection(view, view?.role) || view.over || actor !== view.role || view.turn !== actor || !validActionShape(action)) return false;
    const hand = view.hand;
    if (!Array.isArray(hand)) return false;
    const isLeader = view.trick.length === 0 && actor === view.leader;
    if (isLeader) {
      if (action.type === 'play') return hand.some(card => card.id === action.cardId);
      if (action.type === 'exchange') return !view.closed && view.talonCount > 0 && !!view.trumpCard && hand.some(card => card.suit === view.trumpSuit && card.rank === 11);
      if (action.type === 'close') return !view.closed && view.tricksWon.some(count => count > 0) && hand.length === 5 && view.opponentHandCount === 5 && view.talonCount > 0;
      if (action.type === 'marriage') {
        const card = hand.find(item => item.id === action.cardId);
        if (!card || ![12, 13].includes(card.rank) || view.marriages[actor - 1].some(item => item.suit === card.suit)) return false;
        const mateRank = card.rank === 13 ? 12 : 13;
        return hand.some(item => item.suit === card.suit && item.rank === mateRank);
      }
      return false;
    }
    if (view.trick.length !== 1 || actor !== 3 - view.leader || action.type !== 'play') return false;
    const card = hand.find(item => item.id === action.cardId);
    if (!card) return false;
    if (!view.closed && view.talonCount > 0) return true;
    return legalResponseCards(hand, view.trick[0].card, view.trumpSuit).includes(card.id);
  }

  function simulateAction(state, action, actor) { const draft = clone(state); return applyAction(draft, action, actor) ? draft : null; }
  function schnapsenBotChoice(state, side = 2) {
    if (!validState(state) || state.over || state.turn !== side) return null;
    const hand = state.hands[side - 1];
    if (!state.trick.length) {
      const marriages = hand.filter(card => [12,13].includes(card.rank)).map(card => validMarriage(state, side, card.id)).filter(Boolean);
      const readyMarriage = marriages.sort((a,b) => b.points-a.points || rankStrength(a.card)-rankStrength(b.card))[0];
      if (readyMarriage && (effectivePoints(state, side) + (state.tricksWon[side - 1] > 0 ? readyMarriage.points : 0) >= 66 || readyMarriage.points === 40)) return { type: 'marriage', cardId: readyMarriage.card.id };
      if (!state.closed && state.talon.length > 0 && state.trumpCard && hand.some(card => card.suit === state.trumpSuit && card.rank === 11)) return { type: 'exchange' };
      if (!state.closed && state.talon.length > 0 && state.tricksWon[side - 1] >= 2 && effectivePoints(state, side) >= 42 && hand.filter(card => card.suit === state.trumpSuit && [1,10].includes(card.rank)).length >= 1) return { type: 'close' };
      const candidates = hand.map(card => ({ type:'play', cardId:card.id }));
      candidates.sort((a,b) => leadUtility(state, b.cardId, side) - leadUtility(state, a.cardId, side) || a.cardId.localeCompare(b.cardId));
      return candidates[0] || null;
    }
    const legal = state.closed || (!state.talon.length && !state.trumpCard) ? legalResponseCards(hand, state.trick[0].card, state.trumpSuit) : hand.map(card => card.id);
    const candidates = legal.map(cardIdValue => ({ type:'play', cardId:cardIdValue }));
    candidates.sort((a,b) => responseUtility(state,b.cardId,side)-responseUtility(state,a.cardId,side) || a.cardId.localeCompare(b.cardId));
    return candidates[0] || null;
  }
  function leadUtility(state, id, side) {
    const card = state.hands[side-1].find(item=>item.id===id); if (!card) return -Infinity;
    const sameSuitHigher = state.hands[side-1].filter(item=>item.suit===card.suit&&rankStrength(item)>rankStrength(card)).length;
    const isTrump = card.suit===state.trumpSuit;
    const isMarriageMate = [12,13].includes(card.rank)&&state.hands[side-1].some(item=>item.suit===card.suit&&item.rank===(card.rank===12?13:12));
    return -cardPoints(card)*0.45 - (isTrump?5:0) + (isMarriageMate?2:0) - sameSuitHigher*0.4 + (card.rank===11?2:0);
  }
  function responseUtility(state,id,side) {
    const card=state.hands[side-1].find(item=>item.id===id); if(!card)return -Infinity;
    const trick=[...state.trick,{side,card}], win=winningSide(trick,state.trumpSuit)===side;
    const prize=trick.reduce((sum,row)=>sum+cardPoints(row.card),0);
    return (win?prize*3+9:-prize*0.8) - cardPoints(card)*0.65 + (card.suit===state.trumpSuit? -4:0) + (card.rank===11?1:0);
  }
  function installFullState(state, snapshot) { if (!validState(snapshot)) return false; Object.assign(state, clone(snapshot)); return true; }

  function mount(root, api) {
    const initialLeader = [1,2].includes(api.firstPlayer) ? api.firstPlayer : 1;
    // The match seed is shared with the peer protocol. Never reuse it for a
    // hidden shuffle: a guest could otherwise reconstruct both starting hands.
    const privateSample = api.isOnline && typeof api.privateRandom === 'function' ? api.privateRandom() : (typeof api.random === 'function' ? api.random() : Math.random());
    const privateSeed = Math.floor(Math.max(0, Math.min(0.999999999, privateSample)) * 0x100000000) >>> 0;
    let state = makeInitialState(privateSeed, 3 - initialLeader), destroyed = false, botTimer = null;
    let view = null;
    const make = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
    const actionActor = () => api.isLocal ? state.turn : api.role || 1;
    const suitName = suit => `${SUITS[suit]} ${SUIT_NAMES[suit]}`;
    function cardButton(card, selected, callback, disabled = false) {
      const b = make('button', `pill card-face schnapsen-card${card.suit===1||card.suit===2?' red':''}${selected?' selected':''}`, cardLabel(card));
      b.type='button'; b.disabled=disabled; b.setAttribute('aria-label', `${RANKS[card.rank]} of ${SUIT_NAMES[card.suit]}`); b.addEventListener('click',callback); return b;
    }
    const shell = make('section','schnapsen-table');
    const header = make('div','schnapsen-header');
    const score = make('div','schnapsen-score');
    const opponent = make('div','schnapsen-opponent');
    const table = make('div','schnapsen-trick');
    const stock = make('div','schnapsen-stock');
    const controls = make('div','schnapsen-controls');
    const hand = make('div','schnapsen-hand');
    const status = make('p','schnapsen-status'); status.setAttribute('role','status'); status.setAttribute('aria-live','polite');
    shell.append(header,score,opponent,table,stock,controls,hand,status); root.append(shell);
    function publicState(){return projectState(state,2)}
    function render() {
      const display = api.isOnline && api.role===2 && view ? view : state;
      header.textContent = `SCHNAPSEN · Hand ${display.handNo} · Trump ${suitName(display.trumpSuit)}`;
      score.replaceChildren();
      for(let side=1;side<=2;side++){
        const row=make('div','schnapsen-score-side');
        const label=make('strong','',`Player ${side}${api.isBot&&side===2?' · Bot':''}${side===display.dealer?' · Dealer':''}`);
        const cardScore=display.cardPoints[side-1]+(display.tricksWon[side-1]>0?display.marriages[side-1].reduce((sum,m)=>sum+m.points,0):0);
        row.append(label,make('span','',`${cardScore}/66 card points`),make('span','',`${display.tricksWon[side-1]} tricks · ${display.gamePoints[side-1]} game points left`));score.append(row);
      }
      opponent.replaceChildren();
      const displayedRole=api.isOnline?api.role:(api.isLocal?state.turn:1);
      const oppCount=api.isOnline&&api.role===2?display.opponentHandCount:state.hands[2-displayedRole].length;
      const opp=make('div','schnapsen-opponent-cards');
      for(let i=0;i<oppCount;i++)opp.append(make('span','schnapsen-card-back','◆'));
      opponent.append(make('span','tiny muted',`Opponent's hand · ${oppCount} cards`),opp);
      table.replaceChildren();
      const trick=display.trick||[];
      for(const row of trick){table.append(make('div','schnapsen-played-card',`P${row.side} · ${cardLabel(row.card)}`))}
      if(!trick.length)table.append(make('span','tiny muted','The next trick begins here'));
      stock.replaceChildren();
      const talonCount=api.isOnline&&api.role===2?display.talonCount:state.talon.length+(state.trumpCard?1:0);
      stock.append(make('span','tiny muted',`${talonCount} cards in talon`));
      if(display.trumpCard)stock.append(make('span','schnapsen-trump',`Trump card ${cardLabel(display.trumpCard)}`));
      else if(display.trumpHidden)stock.append(make('span','tiny muted','Trump card is face down'));
      stock.append(make('span','tiny muted',display.closed?'Talon closed · strict play':'Open talon · free play'));
      controls.replaceChildren();
      const isOwnTurn=api.isOnline?(api.role===display.turn):(api.isBot?display.turn===1:true);
      const leader=display.trick.length===0 && display.turn===display.leader;
      const ownHandForTurn=api.isOnline&&api.role===2?display.hand:state.hands[display.turn-1];
      if(leader && display.trumpCard && !display.closed && ownHandForTurn?.some(c=>c.rank===11&&c.suit===display.trumpSuit)) controls.append(makeActionButton('Exchange trump Jack',{type:'exchange'},isOwnTurn));
      if(leader && !display.closed && !display.over && display.tricksWon.some(n=>n>0) && ownHandForTurn?.length===5 && oppCount===5 && (display.talonCount??(state.talon.length+(state.trumpCard?1:0)))>0) controls.append(makeActionButton('Close talon',{type:'close'},isOwnTurn));
      if(display.over && !display.matchOver) controls.append(makeActionButton('Next deal',{type:'next-deal'},!api.isOnline || api.role===1));
      const ownHand=api.isOnline&&api.role===2?display.hand:state.hands[(api.isLocal?display.turn:api.isBot?0:(api.role?api.role-1:0))];
      hand.replaceChildren();
      (ownHand||[]).forEach(card=>hand.append(cardButton(card,false,()=>{if(isOwnTurn)dispatch({type:'play',cardId:card.id})},!isOwnTurn||display.over)));
      if(leader && ownHand) {
        const pairs=new Map();
        ownHand.filter(card=>[12,13].includes(card.rank)).forEach(card=>{const mate=ownHand.find(item=>item.suit===card.suit&&item.rank===(card.rank===12?13:12));if(mate&&!pairs.has(card.suit))pairs.set(card.suit,{card,mate,points:card.suit===display.trumpSuit?40:20})});
        for(const [suit,pair] of pairs)controls.append(makeActionButton(`Announce ${pair.points} · ${SUITS[suit]} · lead ${cardLabel(pair.card)}`,{type:'marriage',cardId:pair.card.id},isOwnTurn));
      }
      status.textContent=display.over?`${display.matchOver?'Match complete. ':'Hand complete. '}Player ${display.winner} wins this deal for ${display.award} game point${display.award===1?'':'s'}. ${display.matchOver?'':'Start the next deal when ready.'}`:
        `${display.turn===1?'Player 1':'Player 2'} to ${display.trick.length?'answer':'lead'}. ${display.closed?'Follow suit and beat if possible.':`${talonCount} cards remain in the talon.`}`;
    }
    function makeActionButton(text,action,enabled){const b=make('button','ghost-btn',text);b.type='button';b.disabled=!enabled;b.addEventListener('click',()=>dispatch(action));return b}
    function dispatch(action){const actor=actionActor();if(api.isOnline&&api.role===2){api.dispatch(action,2);return}if(api.isLocal){api.dispatch(action,state.turn);return}if(api.isBot){if(state.turn===1)api.dispatch(action,1);return}api.dispatch(action,actor)}
    function botStep(){if(!api.isBot||destroyed||state.over||state.turn!==2||botTimer)return;botTimer=setTimeout(()=>{botTimer=null;if(destroyed||state.over||state.turn!==2)return;const action=schnapsenBotChoice(state,2);if(action)api.botMove(action)},420)}
    function installFull(snapshot){if(!validState(snapshot))return false;state=clone(snapshot);view=null;render();if(state.over)api.finish(state.winner);else botStep();return true}
    function installProjection(snapshot,role){if(role!==2||!validProjection(snapshot,2))return false;view=clone(snapshot);render();if(view.over)api.finish(view.winner);return true}
    if(api.isOnline&&api.role===2){api.onAction(()=>false);api.setSnapshot(()=>view?clone(view):null,snapshot=>installProjection(snapshot,2));}
    else {api.onAction((action,actor)=>{if(!applyAction(state,action,actor))return false;render();if(state.over)api.finish(state.winner);else botStep();return true});api.setSnapshot(()=>clone(state),installFull)}
    api.setNetworkState(role=>api.isOnline&&api.role===2?(view?clone(view):null):projectState(state,role),(snapshot,role)=>installProjection(snapshot,role));
    api.setNetworkActions((action,actor,recipient)=>{
      if(recipient===1){const valid=api.isOnline&&api.role===2?actionLegalForProjection(view,action,actor):actionIsLegal(state,action,actor);return valid?clone(action):null}
      if(recipient!==2)return null;
      const next=simulateAction(state,action,actor);if(!next)return null;const projected=projectState(next,2);
      return projected?{type:'schnapsen-state',actor,basePly:state.ply,reset:action.type==='next-deal',state:projected}:null;
    },(packet,actor,recipient)=>recipient===2&&!!packet&&exactKeys(packet,['type','actor','basePly','reset','state'])&&packet.type==='schnapsen-state'&&packet.actor===actor&&packet.basePly===view?.ply&&typeof packet.reset==='boolean'&&validProjection(packet.state,2)&&packet.state.ply===(packet.reset?0:view.ply+1)&&(!packet.reset||view.over&&!view.matchOver)&&installProjection(packet.state,2));
    render();botStep();
    return ()=>{destroyed=true;if(botTimer!==null)clearTimeout(botTimer);botTimer=null;};
  }

  global.DUO_SCHNAPSEN_GAMES=Object.freeze({schnapsen:Object.freeze({mount})});
  global.DUO_SCHNAPSEN_RULES=Object.freeze({SUITS,SUIT_NAMES,RANKS,CARD_POINTS,STRENGTH,makeDeck,shuffleDeck,makeInitialState,validCard,cardPoints,rankStrength,cardLabel,marriageTotal,effectivePoints,allScoredPoints,gamePointsForLoss,legalResponseCards,winningSide,validMarriage,validActionShape,actionIsLegal,applyAction,validState,projectState,validProjection,actionLegalForProjection,simulateAction,schnapsenBotChoice,leadUtility,responseUtility});
})(window);
