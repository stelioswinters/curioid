/* DUO German Whist: two-player, two-stage trick-taking with a hidden stock. */
(function (global) {
  'use strict';

  const SUITS = Object.freeze(['♠', '♥', '♦', '♣']);
  const SUIT_NAMES = Object.freeze(['spades', 'hearts', 'diamonds', 'clubs']);
  const RANKS = Object.freeze({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' });
  const clone = value => JSON.parse(JSON.stringify(value));
  const exactKeys = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).sort().join(',') === keys.slice().sort().join(',');
  const cardId = card => `${card.suit}-${card.rank}`;

  function validCard(card) {
    return !!card && typeof card === 'object' && !Array.isArray(card) &&
      exactKeys(card, ['id', 'rank', 'suit']) && Number.isInteger(card.suit) && card.suit >= 0 && card.suit < 4 &&
      Number.isInteger(card.rank) && card.rank >= 2 && card.rank <= 14 && card.id === cardId(card);
  }

  function makeDeck() {
    const deck = [];
    for (let suit = 0; suit < 4; suit++) {
      for (let rank = 2; rank <= 14; rank++) deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
    return deck;
  }

  function nextRandom(state) {
    let x = (state + 0x6D2B79F5) >>> 0, t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return { state: x, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
  }

  function shuffleDeck(seed) {
    const deck = makeDeck();
    let state = (seed >>> 0) || 1;
    for (let i = deck.length - 1; i > 0; i--) {
      const sample = nextRandom(state);
      state = sample.state;
      const j = Math.floor(sample.value * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return { deck, rngState: state };
  }

  function makeInitialState(seed = 1, dealer = 2) {
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff || ![1, 2].includes(dealer)) return null;
    const shuffled = shuffleDeck(seed);
    const deck = shuffled.deck;
    const hands = [deck.splice(0, 13), deck.splice(0, 13)];
    const stock = deck;
    const faceUpCard = stock.shift();
    return {
      version: 1, seed: seed >>> 0, rngState: shuffled.rngState, dealer,
      hands, faceDownStock: stock, faceUpCard, trumpSuit: faceUpCard.suit,
      phase: 'build', leader: 3 - dealer, turn: 3 - dealer, trick: [],
      stageOneHistory: [], scoredTricks: [], tricksWon: [0, 0],
      over: false, winner: null, result: null, ply: 0
    };
  }

  function rankName(rank) { return RANKS[rank] || String(rank); }
  function cardLabel(card) { return validCard(card) ? `${rankName(card.rank)}${SUITS[card.suit]}` : '-'; }
  function cardLongName(card) { return validCard(card) ? `${rankName(card.rank)} of ${SUIT_NAMES[card.suit]}` : 'Unknown card'; }
  function cardStrength(card) { return validCard(card) ? card.rank : 0; }
  function winningSide(trick, trumpSuit) {
    if (!Array.isArray(trick) || trick.length !== 2 || !trick.every(row => row && validCard(row.card) && [1, 2].includes(row.side)) ||
      trick[0].side === trick[1].side || !Number.isInteger(trumpSuit) || trumpSuit < 0 || trumpSuit > 3) return null;
    const [lead, reply] = trick;
    if (reply.card.suit === lead.card.suit) return reply.card.rank > lead.card.rank ? reply.side : lead.side;
    if (reply.card.suit === trumpSuit && lead.card.suit !== trumpSuit) return reply.side;
    return lead.side;
  }

  function legalResponseCards(hand, lead, trumpSuit) {
    if (!Array.isArray(hand) || !validCard(lead) || !Number.isInteger(trumpSuit) || trumpSuit < 0 || trumpSuit > 3) return [];
    const following = hand.filter(card => validCard(card) && card.suit === lead.suit);
    return (following.length ? following : hand.filter(validCard)).map(card => card.id);
  }

  function validActionShape(action) {
    return !!action && typeof action === 'object' && !Array.isArray(action) && exactKeys(action, ['type', 'cardId']) &&
      action.type === 'play' && typeof action.cardId === 'string' && action.cardId.length <= 8;
  }

  function actionIsLegal(state, action, actor) {
    if (!validState(state) || state.over || ![1, 2].includes(actor) || actor !== state.turn || !validActionShape(action)) return false;
    const hand = state.hands[actor - 1];
    if (!hand.some(card => card.id === action.cardId)) return false;
    if (!state.trick.length) return actor === state.leader;
    if (state.trick.length !== 1 || actor !== 3 - state.leader) return false;
    return legalResponseCards(hand, state.trick[0].card, state.trumpSuit).includes(action.cardId);
  }

  function sortHand(hand) {
    hand.sort((a, b) => a.suit - b.suit || a.rank - b.rank);
  }

  function appendTrick(history, trick, winner) {
    history.push({ winner, cards: trick.map(row => ({ side: row.side, card: { ...row.card } })) });
  }

  function settleStageOne(state, winner) {
    const loser = 3 - winner;
    appendTrick(state.stageOneHistory, state.trick, winner);
    const visiblePrize = state.faceUpCard;
    const hiddenDraw = state.faceDownStock.shift();
    if (!visiblePrize || !hiddenDraw) return false;
    state.hands[winner - 1].push(visiblePrize);
    state.hands[loser - 1].push(hiddenDraw);
    state.faceUpCard = state.faceDownStock.length ? state.faceDownStock.shift() : null;
    sortHand(state.hands[0]);
    sortHand(state.hands[1]);
    state.trick = [];
    state.leader = winner;
    state.turn = winner;
    if (state.stageOneHistory.length === 13) {
      if (state.faceDownStock.length !== 0 || state.faceUpCard !== null) return false;
      state.phase = 'score';
    }
    return true;
  }

  function settleStageTwo(state, winner) {
    appendTrick(state.scoredTricks, state.trick, winner);
    state.tricksWon[winner - 1]++;
    state.trick = [];
    state.leader = winner;
    state.turn = winner;
    if (state.scoredTricks.length === 13) {
      const matchWinner = state.tricksWon[0] > state.tricksWon[1] ? 1 : 2;
      state.over = true;
      state.phase = 'complete';
      state.winner = matchWinner;
      state.result = {
        winner: matchWinner,
        tricks: state.tricksWon.slice(),
        margin: Math.abs(state.tricksWon[0] - state.tricksWon[1]),
        reason: 'Most tricks in the final thirteen'
      };
    }
    return true;
  }

  function applyActionMutable(state, action, actor) {
    if (!actionIsLegal(state, action, actor)) return false;
    const hand = state.hands[actor - 1];
    const index = hand.findIndex(card => card.id === action.cardId);
    const [card] = hand.splice(index, 1);
    state.trick.push({ side: actor, card: { ...card } });
    state.ply++;
    if (state.trick.length === 1) {
      state.turn = 3 - actor;
      return validState(state);
    }
    if (state.trick.length !== 2) return false;
    const winner = winningSide(state.trick, state.trumpSuit);
    if (!winner) return false;
    return (state.phase === 'build' ? settleStageOne(state, winner) : settleStageTwo(state, winner)) && validState(state);
  }

  function applyAction(state, action, actor) {
    if (!validState(state)) return false;
    const draft = clone(state);
    if (!applyActionMutable(draft, action, actor) || !validState(draft)) return false;
    Object.assign(state, draft);
    return true;
  }

  function allHistoryCards(history) {
    return history.flatMap(row => row.cards.map(item => item.card));
  }

  function collectCards(state) {
    return [
      ...state.hands[0], ...state.hands[1], ...state.faceDownStock,
      ...(state.faceUpCard ? [state.faceUpCard] : []),
      ...allHistoryCards(state.stageOneHistory), ...allHistoryCards(state.scoredTricks),
      ...state.trick.map(row => row.card)
    ];
  }

  function validTrickRecord(record, trumpSuit) {
    return !!record && exactKeys(record, ['winner', 'cards']) && [1, 2].includes(record.winner) &&
      Array.isArray(record.cards) && record.cards.length === 2 &&
      record.cards.every(row => row && exactKeys(row, ['side', 'card']) && [1, 2].includes(row.side) && validCard(row.card)) &&
      record.cards[0].side !== record.cards[1].side && winningSide(record.cards, trumpSuit) === record.winner;
  }

  function validResult(result, tricksWon) {
    return !!result && exactKeys(result, ['winner', 'tricks', 'margin', 'reason']) && [1, 2].includes(result.winner) &&
      Array.isArray(result.tricks) && result.tricks.length === 2 && result.tricks.every(Number.isInteger) &&
      result.tricks[0] + result.tricks[1] === 13 && result.tricks[0] !== result.tricks[1] &&
      result.tricks[0] === tricksWon[0] && result.tricks[1] === tricksWon[1] &&
      result.winner === (result.tricks[0] > result.tricks[1] ? 1 : 2) &&
      result.margin === Math.abs(result.tricks[0] - result.tricks[1]) &&
      result.reason === 'Most tricks in the final thirteen';
  }

  function validState(state) {
    try {
      if (!state || typeof state !== 'object' || Array.isArray(state) || !exactKeys(state, [
        'version', 'seed', 'rngState', 'dealer', 'hands', 'faceDownStock', 'faceUpCard', 'trumpSuit',
        'phase', 'leader', 'turn', 'trick', 'stageOneHistory', 'scoredTricks', 'tricksWon',
        'over', 'winner', 'result', 'ply'
      ]) || state.version !== 1 || !Number.isSafeInteger(state.seed) || state.seed < 0 || state.seed > 0xffffffff ||
        !Number.isSafeInteger(state.rngState) || state.rngState < 0 || state.rngState > 0xffffffff || ![1, 2].includes(state.dealer) ||
        !Array.isArray(state.hands) || state.hands.length !== 2 || state.hands.some(hand => !Array.isArray(hand) || hand.length > 13 || !hand.every(validCard)) ||
        !Array.isArray(state.faceDownStock) || state.faceDownStock.length > 25 || !state.faceDownStock.every(validCard) ||
        (state.faceUpCard !== null && !validCard(state.faceUpCard)) || !Number.isInteger(state.trumpSuit) || state.trumpSuit < 0 || state.trumpSuit > 3 ||
        !['build', 'score', 'complete'].includes(state.phase) ||
        ![1, 2].includes(state.leader) || ![1, 2].includes(state.turn) || !Array.isArray(state.trick) || state.trick.length > 1 ||
        state.trick.some(row => !row || !exactKeys(row, ['side', 'card']) || ![1, 2].includes(row.side) || !validCard(row.card)) ||
        !Array.isArray(state.stageOneHistory) || state.stageOneHistory.length > 13 || !state.stageOneHistory.every(row => validTrickRecord(row, state.trumpSuit)) ||
        !Array.isArray(state.scoredTricks) || state.scoredTricks.length > 13 || !state.scoredTricks.every(row => validTrickRecord(row, state.trumpSuit)) ||
        !Array.isArray(state.tricksWon) || state.tricksWon.length !== 2 || state.tricksWon.some(x => !Number.isInteger(x) || x < 0 || x > 13) ||
        typeof state.over !== 'boolean' || (state.winner !== null && ![1, 2].includes(state.winner)) || state.over !== (state.winner !== null) ||
        (state.result !== null && !validResult(state.result, state.tricksWon)) || !Number.isSafeInteger(state.ply) || state.ply < 0 || state.ply > 52) return false;

      const stageOneCount = state.stageOneHistory.length;
      const stageTwoCount = state.scoredTricks.length;
      if (state.phase === 'build') {
        if (state.over || stageOneCount >= 13 || stageTwoCount !== 0 || state.faceDownStock.length !== 25 - 2 * stageOneCount || !state.faceUpCard) return false;
      } else if (state.phase === 'score') {
        if (state.over || stageOneCount !== 13 || state.faceDownStock.length !== 0 || state.faceUpCard !== null || stageTwoCount >= 13) return false;
      } else if (!state.over || stageOneCount !== 13 || state.faceDownStock.length !== 0 || state.faceUpCard !== null || stageTwoCount !== 13) return false;

      if (state.turn !== (state.trick.length ? 3 - state.leader : state.leader)) return false;
      if (state.trick.length && (state.trick[0].side !== state.leader || state.trick[0].side === state.turn)) return false;
      if (state.tricksWon[0] !== state.scoredTricks.filter(row => row.winner === 1).length ||
          state.tricksWon[1] !== state.scoredTricks.filter(row => row.winner === 2).length) return false;
      if (state.over !== (state.result !== null) || (state.over && !validResult(state.result, state.tricksWon))) return false;
      if (!state.over && (state.winner !== null || state.result !== null)) return false;
      if (state.over && state.hands.some(hand => hand.length !== 0)) return false;
      const expectedHandSize = state.phase === 'build' ? 13 : state.phase === 'score' ? 13 - stageTwoCount : 0;
      if (state.hands.some((hand, index) => hand.length !== expectedHandSize - (state.trick.some(row => row.side === index + 1) ? 1 : 0))) return false;

      const cards = collectCards(state);
      if (cards.length !== 52 || cards.some(card => !validCard(card)) || new Set(cards.map(card => card.id)).size !== 52) return false;
      if (state.ply !== stageOneCount * 2 + stageTwoCount * 2 + state.trick.length) return false;
      return true;
    } catch { return false; }
  }

  function projectState(state, role) {
    if (!validState(state) || ![1, 2].includes(role)) return null;
    return {
      version: 1, role, phase: state.phase, dealer: state.dealer,
      hand: state.hands[role - 1].map(card => ({ ...card })), opponentHandCount: state.hands[2 - role].length,
      faceDownCount: state.faceDownStock.length, faceUpCard: state.faceUpCard ? { ...state.faceUpCard } : null,
      trumpSuit: state.trumpSuit, leader: state.leader, turn: state.turn,
      trick: state.trick.map(row => ({ side: row.side, card: { ...row.card } })),
      stageOneHistory: clone(state.stageOneHistory), scoredTricks: clone(state.scoredTricks),
      tricksWon: state.tricksWon.slice(), over: state.over, winner: state.winner,
      result: state.result ? clone(state.result) : null, ply: state.ply
    };
  }

  function validProjection(view, role) {
    try {
      if (!exactKeys(view, [
        'version', 'role', 'phase', 'dealer', 'hand', 'opponentHandCount', 'faceDownCount', 'faceUpCard',
        'trumpSuit', 'leader', 'turn', 'trick', 'stageOneHistory', 'scoredTricks', 'tricksWon',
        'over', 'winner', 'result', 'ply'
      ]) || view.version !== 1 || view.role !== role || ![1, 2].includes(role) || !['build', 'score', 'complete'].includes(view.phase) ||
        ![1, 2].includes(view.dealer) || !Array.isArray(view.hand) || view.hand.length > 13 || !view.hand.every(validCard) ||
        !Number.isInteger(view.opponentHandCount) || view.opponentHandCount < 0 || view.opponentHandCount > 13 ||
        !Number.isInteger(view.faceDownCount) || view.faceDownCount < 0 || view.faceDownCount > 25 ||
        (view.faceUpCard !== null && !validCard(view.faceUpCard)) || !Number.isInteger(view.trumpSuit) || view.trumpSuit < 0 || view.trumpSuit > 3 ||
        ![1, 2].includes(view.leader) || ![1, 2].includes(view.turn) ||
        !Array.isArray(view.trick) || view.trick.length > 1 || view.trick.some(row => !row || !exactKeys(row, ['side', 'card']) || ![1, 2].includes(row.side) || !validCard(row.card)) ||
        !Array.isArray(view.stageOneHistory) || view.stageOneHistory.length > 13 || !view.stageOneHistory.every(row => validTrickRecord(row, view.trumpSuit)) ||
        !Array.isArray(view.scoredTricks) || view.scoredTricks.length > 13 || !view.scoredTricks.every(row => validTrickRecord(row, view.trumpSuit)) ||
        !Array.isArray(view.tricksWon) || view.tricksWon.length !== 2 || view.tricksWon.some(x => !Number.isInteger(x) || x < 0 || x > 13) ||
        typeof view.over !== 'boolean' || (view.winner !== null && ![1, 2].includes(view.winner)) || view.over !== (view.winner !== null) ||
        (view.result !== null && !validResult(view.result, view.tricksWon)) || !Number.isSafeInteger(view.ply) || view.ply < 0 || view.ply > 52) return false;

      const firstCount = view.stageOneHistory.length;
      const secondCount = view.scoredTricks.length;
      if (view.phase === 'build') {
        if (view.over || firstCount >= 13 || secondCount !== 0 || view.faceDownCount !== 25 - 2 * firstCount || !view.faceUpCard) return false;
      } else if (view.phase === 'score') {
        if (view.over || firstCount !== 13 || view.faceDownCount !== 0 || view.faceUpCard !== null || secondCount >= 13) return false;
      } else if (!view.over || firstCount !== 13 || view.faceDownCount !== 0 || view.faceUpCard !== null || secondCount !== 13) return false;
      if (view.turn !== (view.trick.length ? 3 - view.leader : view.leader)) return false;
      if (view.trick.length && (view.trick[0].side !== view.leader || view.trick[0].side === view.turn)) return false;
      if (view.tricksWon[0] !== view.scoredTricks.filter(row => row.winner === 1).length || view.tricksWon[1] !== view.scoredTricks.filter(row => row.winner === 2).length) return false;
      if (view.over !== (view.result !== null) || (view.over && !validResult(view.result, view.tricksWon))) return false;
      const visible = [
        ...view.hand, ...(view.faceUpCard ? [view.faceUpCard] : []), ...view.trick.map(row => row.card),
        ...allHistoryCards(view.stageOneHistory), ...allHistoryCards(view.scoredTricks)
      ];
      if (new Set(visible.map(card => card.id)).size !== visible.length) return false;
      if (visible.length + view.opponentHandCount + view.faceDownCount !== 52) return false;
      if (view.phase !== 'build' && view.faceDownCount !== 0) return false;
      if (view.over && (view.hand.length !== 0 || view.opponentHandCount !== 0)) return false;
      const expectedHandSize = view.phase === 'build' ? 13 : view.phase === 'score' ? 13 - secondCount : 0;
      const ownPlayed = view.trick.some(row => row.side === role) ? 1 : 0;
      const opponentPlayed = view.trick.some(row => row.side === 3 - role) ? 1 : 0;
      if (view.hand.length !== expectedHandSize - ownPlayed || view.opponentHandCount !== expectedHandSize - opponentPlayed) return false;
      if (view.ply !== firstCount * 2 + secondCount * 2 + view.trick.length) return false;
      return true;
    } catch { return false; }
  }

  function simulateAction(state, action, actor) {
    const draft = clone(state);
    return applyAction(draft, action, actor) ? draft : null;
  }

  function actionLegalForProjection(projection, action, actor) {
    if (!validProjection(projection, projection?.role) || projection.over || actor !== projection.role || projection.turn !== actor || !validActionShape(action)) return false;
    if (!projection.hand.some(card => card.id === action.cardId)) return false;
    if (!projection.trick.length) return projection.leader === actor;
    return projection.trick.length === 1 && projection.trick[0].side === projection.leader &&
      legalResponseCards(projection.hand, projection.trick[0].card, projection.trumpSuit).includes(action.cardId);
  }

  function inferredOpponentHand(state, side) {
    if (!validState(state) || state.phase === 'build' || ![1, 2].includes(side)) return [];
    const known = new Set([
      ...state.hands[side - 1].map(card => card.id),
      ...allHistoryCards(state.stageOneHistory).map(card => card.id),
      ...allHistoryCards(state.scoredTricks).map(card => card.id),
      ...state.trick.map(row => row.card.id)
    ]);
    return makeDeck().filter(card => !known.has(card.id));
  }

  function cheapestCard(cards, preferLow = true) {
    return cards.slice().sort((a, b) => (preferLow ? a.rank - b.rank : b.rank - a.rank) || a.suit - b.suit)[0] || null;
  }

  function germanWhistBotChoice(state, side = 2) {
    if (!validState(state) || state.over || state.turn !== side) return null;
    const hand = state.hands[side - 1];
    if (!state.trick.length) {
      if (state.phase === 'build') {
        const candidate = hand.slice().sort((a, b) => {
          const costA = a.rank + (a.suit === state.trumpSuit ? 4 : 0);
          const costB = b.rank + (b.suit === state.trumpSuit ? 4 : 0);
          return costA - costB || a.suit - b.suit;
        })[0];
        return candidate ? { type: 'play', cardId: candidate.id } : null;
      }
      const opponent = inferredOpponentHand(state, side);
      if (opponent.length !== state.hands[2 - side].length) return null;
      const candidates = hand.map(card => {
        const responses = legalResponseCards(opponent, card, state.trumpSuit).map(id => opponent.find(item => item.id === id));
        const winningResponses = responses.filter(reply => winningSide([{ side, card }, { side: 3 - side, card: reply }], state.trumpSuit) === 3 - side);
        const minWinning = cheapestCard(winningResponses);
        return { card, safe: winningResponses.length === 0, pressure: minWinning?.rank || 0 };
      });
      candidates.sort((a, b) => {
        if (a.safe !== b.safe) return a.safe ? -1 : 1;
        if (a.safe) return a.card.rank - b.card.rank || a.card.suit - b.card.suit;
        return b.pressure - a.pressure || a.card.rank - b.card.rank || a.card.suit - b.card.suit;
      });
      return candidates[0] ? { type: 'play', cardId: candidates[0].card.id } : null;
    }
    const legalIds = legalResponseCards(hand, state.trick[0].card, state.trumpSuit);
    const legal = legalIds.map(id => hand.find(card => card.id === id));
    const winning = legal.filter(card => winningSide([...state.trick, { side, card }], state.trumpSuit) === side);
    if (state.phase === 'build' && winning.length) {
      const losing = legal.filter(card => !winning.includes(card));
      const prize = state.faceUpCard;
      const prizeValue = prize ? prize.rank + (prize.suit === state.trumpSuit ? 3 : 0) : 0;
      const chosen = losing.length && prizeValue < 11 ? cheapestCard(losing) : cheapestCard(winning);
      return chosen ? { type: 'play', cardId: chosen.id } : null;
    }
    const choice = cheapestCard(winning.length ? winning : legal);
    return choice ? { type: 'play', cardId: choice.id } : null;
  }

  function mount(root, api) {
    const initialLeader = [1, 2].includes(api.firstPlayer) ? api.firstPlayer : 1;
    // The global match seed is transmitted to peers. Use an independent secret
    // shuffle seed so neither player can reconstruct the hidden stock order.
    const privateSample = api.isOnline && typeof api.privateRandom === 'function' ? api.privateRandom() : (typeof api.random === 'function' ? api.random() : Math.random());
    const privateSeed = Math.floor(Math.max(0, Math.min(0.999999999, privateSample)) * 0x100000000) >>> 0;
    let state = makeInitialState(privateSeed, 3 - initialLeader);
    let view = null, destroyed = false, botTimer = null;

    const make = (tag, cls, text) => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const suitLabel = suit => `${SUITS[suit]} ${SUIT_NAMES[suit]}`;
    const shell = make('section', 'gwhist-table');
    const header = make('div', 'gwhist-header');
    const score = make('div', 'gwhist-score');
    const opponent = make('div', 'gwhist-opponent');
    const trick = make('div', 'gwhist-trick');
    const stock = make('div', 'gwhist-stock');
    const hand = make('div', 'gwhist-hand');
    const status = make('p', 'gwhist-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    shell.append(header, score, opponent, trick, stock, hand, status);
    root.append(shell);

    function currentDisplay() {
      return api.isOnline && api.role === 2 && view ? view : state;
    }

    function visibleOwnHand(display) {
      if (api.isOnline && api.role === 2) return display.hand || [];
      const side = api.isLocal ? display.turn : api.isBot ? 1 : (api.role || 1);
      return state.hands[side - 1] || [];
    }

    function dispatch(action) {
      if (api.isOnline && api.role === 2) { api.dispatch(action, 2); return; }
      if (api.isLocal) { api.dispatch(action, state.turn); return; }
      if (api.isBot) { if (state.turn === 1) api.dispatch(action, 1); return; }
      api.dispatch(action, api.role || 1);
    }

    function cardButton(card, disabled) {
      const button = make('button', `gwhist-card${card.suit === 1 || card.suit === 2 ? ' red' : ''}`, cardLabel(card));
      button.type = 'button';
      button.disabled = disabled;
      button.setAttribute('aria-label', cardLongName(card));
      button.addEventListener('click', () => dispatch({ type: 'play', cardId: card.id }));
      return button;
    }

    function botStep() {
      if (!api.isBot || destroyed || state.over || state.turn !== 2 || botTimer) return;
      botTimer = setTimeout(() => {
        botTimer = null;
        if (destroyed || state.over || state.turn !== 2) return;
        const action = germanWhistBotChoice(state, 2);
        if (action) api.botMove(action);
      }, 360);
    }

    function render() {
      const display = currentDisplay();
      const isGuestView = api.isOnline && api.role === 2;
      const stageOneCount = display.stageOneHistory.length;
      const stageTwoCount = display.scoredTricks.length;
      const phaseLabel = display.phase === 'build' ? `Stock stage · ${stageOneCount}/13 tricks` :
        display.phase === 'score' ? `Final stage · ${stageTwoCount}/13 tricks` : 'Final result';
      header.textContent = `GERMAN WHIST · ${phaseLabel} · Trump ${suitLabel(display.trumpSuit)}`;

      score.replaceChildren();
      for (let side = 1; side <= 2; side++) {
        const row = make('div', 'gwhist-score-side');
        row.append(make('strong', '', `Player ${side}${api.isBot && side === 2 ? ' · Bot' : ''}${side === display.dealer ? ' · Dealer' : ''}`));
        row.append(make('span', '', `${display.tricksWon[side - 1]} final tricks`));
        if (display.phase === 'build') row.append(make('span', 'muted', 'Building hand'));
        score.append(row);
      }

      opponent.replaceChildren();
      const ownSide = isGuestView ? 2 : (api.isLocal ? display.turn : api.isBot ? 1 : (api.role || 1));
      const opponentCount = isGuestView ? display.opponentHandCount : state.hands[2 - ownSide].length;
      const backs = make('div', 'gwhist-card-backs');
      for (let i = 0; i < opponentCount; i++) backs.append(make('span', 'gwhist-card-back', '◆'));
      opponent.append(make('span', 'gwhist-small', `Opponent · ${opponentCount} cards`), backs);

      trick.replaceChildren();
      if (display.trick.length) {
        for (const row of display.trick) trick.append(make('div', 'gwhist-played-card', `P${row.side} · ${cardLabel(row.card)}`));
      } else {
        trick.append(make('span', 'gwhist-small', display.phase === 'build' ? 'Play to compete for the exposed stock card' : 'Lead the next scoring trick'));
      }

      stock.replaceChildren();
      const faceDownCount = isGuestView ? display.faceDownCount : state.faceDownStock.length;
      const faceUp = display.faceUpCard;
      stock.append(make('span', 'gwhist-small', display.phase === 'build' ? `Hidden stock · ${faceDownCount}` : 'Stock exhausted'));
      if (faceUp) stock.append(make('span', `gwhist-stock-card${faceUp.suit === 1 || faceUp.suit === 2 ? ' red' : ''}`, cardLabel(faceUp)));
      stock.append(make('span', 'gwhist-small', display.phase === 'build' ? 'The winner takes this card; the loser draws unseen' : 'Only the final thirteen tricks score'));

      hand.replaceChildren();
      const isOwnTurn = api.isOnline ? api.role === display.turn : api.isBot ? display.turn === 1 : true;
      const own = visibleOwnHand(display).slice().sort((a, b) => a.suit - b.suit || a.rank - b.rank);
      for (const card of own) hand.append(cardButton(card, !isOwnTurn || display.over));

      if (display.over) status.textContent = `Player ${display.winner} wins ${display.result.tricks[display.winner - 1]}-${display.result.tricks[2 - display.winner]} in the final thirteen tricks.`;
      else if (!isOwnTurn) status.textContent = display.turn === 2 && api.isBot ? 'The bot is choosing a card…' : `Player ${display.turn} to play.`;
      else if (display.trick.length) status.textContent = `Follow ${suitLabel(display.trick[0].card.suit)} if you can. You do not have to beat the lead.`;
      else status.textContent = display.phase === 'build' ? 'Build your hand: win useful exposed cards, but do not waste your strongest cards.' : 'Final thirteen: win at least seven tricks. The played cards make the remaining hand trackable.';
    }

    function installFull(snapshot) {
      if (!validState(snapshot)) return false;
      state = clone(snapshot);
      view = null;
      render();
      if (state.over) api.finish(state.winner);
      else botStep();
      return true;
    }

    function installProjection(snapshot, role) {
      if (role !== 2 || !validProjection(snapshot, 2)) return false;
      view = clone(snapshot);
      render();
      if (view.over) api.finish(view.winner);
      return true;
    }

    if (api.isOnline && api.role === 2) {
      // The host owns the authoritative full deck. The guest only renders its
      // redacted view and submits actions; it never simulates a second shuffle.
      api.onAction(() => false);
      api.setSnapshot(() => view ? clone(view) : null, snapshot => installProjection(snapshot, 2));
    } else {
      api.onAction((action, actor) => {
        if (!applyAction(state, action, actor)) return false;
        render();
        if (state.over) api.finish(state.winner);
        else botStep();
        return true;
      });
      api.setSnapshot(() => clone(state), installFull);
    }
    api.setNetworkState(
      role => api.isOnline && api.role === 2 ? (view ? clone(view) : null) : projectState(state, role),
      (snapshot, role) => installProjection(snapshot, role)
    );
    api.setNetworkActions((action, actor, recipient) => {
      if (recipient === 1) {
        const valid = api.isOnline && api.role === 2 ? actionLegalForProjection(view, action, actor) : actionIsLegal(state, action, actor);
        return valid ? clone(action) : null;
      }
      if (recipient !== 2) return null;
      const next = simulateAction(state, action, actor);
      if (!next) return null;
      const projected = projectState(next, 2);
      return projected ? { type: 'german-whist-state', actor, basePly: state.ply, state: projected } : null;
    }, (packet, actor, recipient) => recipient === 2 && !!packet &&
      exactKeys(packet, ['type', 'actor', 'basePly', 'state']) && packet.type === 'german-whist-state' &&
      packet.actor === actor && packet.basePly === view?.ply && validProjection(packet.state, 2) &&
      packet.state.ply === view.ply + 1 && installProjection(packet.state, 2));

    render();
    botStep();
    return () => {
      destroyed = true;
      if (botTimer !== null) clearTimeout(botTimer);
      botTimer = null;
    };
  }

  global.DUO_GERMAN_WHIST_GAMES = Object.freeze({ 'german-whist': Object.freeze({ mount }) });
  global.DUO_GERMAN_WHIST_RULES = Object.freeze({
    SUITS, SUIT_NAMES, RANKS, makeDeck, shuffleDeck, makeInitialState, validCard, cardLabel, cardLongName,
    cardStrength, winningSide, legalResponseCards, validActionShape, actionIsLegal, applyAction, validState,
    projectState, validProjection, actionLegalForProjection, simulateAction, inferredOpponentHand, germanWhistBotChoice
  });
})(window);
