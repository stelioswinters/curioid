/* DUO two-player Liar's Dice engine. Dice stay on each player's device until Dudo. */
(function (global) {
  'use strict';

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function mulberry32(seed) {
    let x = seed >>> 0;
    return function () {
      x = (x + 0x6D2B79F5) >>> 0;
      let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function nextSeed(seed) {
    let x = (seed + 0x9E3779B9) >>> 0;
    x ^= x >>> 16; x = Math.imul(x, 0x7FEB352D); x ^= x >>> 15; x = Math.imul(x, 0x846CA68B); x ^= x >>> 16;
    return x >>> 0;
  }
  function roll(count, seed) {
    const rng = mulberry32(seed), out = [];
    for (let i = 0; i < count; i++) out.push(1 + Math.floor(rng() * 6));
    return out;
  }
  function validDice(dice, count) { return Array.isArray(dice) && dice.length === count && dice.every(n => Number.isInteger(n) && n >= 1 && n <= 6); }
  function validBidShape(bid) { return !!bid && typeof bid === 'object' && !Array.isArray(bid) && Object.keys(bid).sort().join(',') === 'bidder,face,quantity' && [1, 2].includes(bid.bidder) && Number.isInteger(bid.quantity) && bid.quantity >= 1 && bid.quantity <= 30 && Number.isInteger(bid.face) && bid.face >= 1 && bid.face <= 6; }
  function totalDice(s) { return s.remaining[0] + s.remaining[1]; }
  function countBid(dice, face) {
    if (!Array.isArray(dice) || !Number.isInteger(face) || face < 1 || face > 6) return 0;
    return dice.flat().filter(value => face === 1 ? value === 1 : value === face || value === 1).length;
  }
  function isLegalBid(previous, next) {
    if (!next || !Number.isInteger(next.quantity) || next.quantity < 1 || next.quantity > 30 || !Number.isInteger(next.face) || next.face < 1 || next.face > 6) return false;
    if (!previous) return next.face !== 1;
    if (previous.face === 1) {
      if (next.face === 1) return next.quantity > previous.quantity;
      return next.quantity >= previous.quantity * 2 + 1;
    }
    if (next.face === 1) return next.quantity >= Math.ceil(previous.quantity / 2);
    return next.quantity > previous.quantity || (next.quantity === previous.quantity && next.face > previous.face);
  }
  function validState(s) {
    if (!s || typeof s !== 'object' || Array.isArray(s) || s.version !== 1 || !Array.isArray(s.dice) || s.dice.length !== 2 ||
      !Array.isArray(s.remaining) || s.remaining.length !== 2 || s.remaining.some(n => !Number.isInteger(n) || n < 0 || n > 5) ||
      s.dice.some((d, i) => !validDice(d, s.over ? (s.remaining[i] + (s.lastReveal && s.lastReveal.loser === i + 1 ? 1 : 0)) : s.remaining[i])) || ![1, 2].includes(s.turn) || ![1, 2].includes(s.opener) ||
      !(s.bid === null || (s.bid && typeof s.bid === 'object' && !Array.isArray(s.bid) && validBidShape(s.bid))) ||
      !Number.isSafeInteger(s.round) || s.round < 1 || s.round > 10000 || !Number.isSafeInteger(s.ply) || s.ply < 0 || s.ply > 100000 ||
      !Number.isSafeInteger(s.secretSeed) || s.secretSeed < 0 || s.secretSeed > 0xffffffff || typeof s.over !== 'boolean' ||
      !(s.winner === null || [1, 2].includes(s.winner)) ||
      !(s.lastReveal === null || (s.lastReveal && typeof s.lastReveal === 'object' && !Array.isArray(s.lastReveal)))) return false;
    if (s.over && (!validReveal(s.lastReveal) || s.dice.some((d, i) => d.length !== s.lastReveal.dice[i].length) || s.remaining.some((n, i) => n !== s.lastReveal.dice[i].length - (s.lastReveal.loser === i + 1 ? 1 : 0)))) return false;
    return s.over === (s.winner !== null) && totalDice(s) > 0;
  }
  function validReveal(reveal) {
    if (reveal === null) return true;
    return !!reveal && typeof reveal === 'object' && !Array.isArray(reveal) &&
      Object.keys(reveal).sort().join(',') === 'bid,challenger,count,dice,loser' &&
      validBidShape(reveal.bid) &&
      [1, 2].includes(reveal.challenger) && [1, 2].includes(reveal.loser) && Number.isInteger(reveal.count) && reveal.count >= 0 && reveal.count <= 30 &&
      Array.isArray(reveal.dice) && reveal.dice.length === 2 && reveal.dice.every(d => Array.isArray(d) && validDice(d, d.length));
  }
  function validProjection(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p) || p.version !== 1 || !validDice(p.ownDice, p.remaining?.[1] + (p.over && p.lastReveal?.loser === 2 ? 1 : 0)) ||
      !Array.isArray(p.remaining) || p.remaining.length !== 2 || p.remaining.some(n => !Number.isInteger(n) || n < 0 || n > 5) ||
      !Number.isInteger(p.opponentCount) || p.opponentCount !== p.remaining[0] || ![1, 2].includes(p.turn) || ![1, 2].includes(p.opener) ||
      !(p.bid === null || (p.bid && typeof p.bid === 'object' && !Array.isArray(p.bid) && validBidShape(p.bid))) ||
      !Number.isSafeInteger(p.round) || p.round < 1 || !Number.isSafeInteger(p.ply) || p.ply < 0 || typeof p.over !== 'boolean' ||
      !(p.winner === null || [1, 2].includes(p.winner)) || !validReveal(p.lastReveal) ||
      !(p.opponentDice === null || (Array.isArray(p.opponentDice) && validDice(p.opponentDice, p.opponentCount + (p.lastReveal?.loser === 1 ? 1 : 0))))) return false;
    if (p.over && (!validReveal(p.lastReveal) || p.ownDice.length !== p.lastReveal.dice[1].length || p.opponentDice.length !== p.lastReveal.dice[0].length || p.remaining.some((n, i) => n !== p.lastReveal.dice[i].length - (p.lastReveal.loser === i + 1 ? 1 : 0)))) return false;
    return p.over === (p.winner !== null) && (p.over ? p.opponentDice !== null : p.opponentDice === null);
  }
  function validGuestState(s) {
    return !!s && s.version === 1 && Array.isArray(s.dice) && s.dice.length === 2 &&
      s.dice[0].every(v => v === null) && s.dice[1].every(v => Number.isInteger(v) && v >= 1 && v <= 6) &&
      Array.isArray(s.remaining) && s.remaining.length === 2 && s.remaining[0] === s.dice[0].length && s.remaining[1] === s.dice[1].length &&
      [1, 2].includes(s.turn) && [1, 2].includes(s.opener) && Array.isArray(s.remaining);
  }
  function makeInitialState(seed, firstPlayer) {
    const secretSeed = seed >>> 0;
    return { version: 1, dice: [roll(5, secretSeed), roll(5, nextSeed(secretSeed))], remaining: [5, 5], turn: firstPlayer, opener: firstPlayer, bid: null, round: 1, lastReveal: null, secretSeed: nextSeed(nextSeed(secretSeed)), ply: 0, over: false, winner: null };
  }
  function legalAction(s, action, actor) {
    const full = validState(s), guest = actor === 2 && validGuestState(s);
    if ((!full && !guest) || s.over || actor !== s.turn || ![1, 2].includes(actor) || !action || typeof action !== 'object' || Array.isArray(action)) return false;
    if (action.type === 'dudo') return Object.keys(action).length === 1 && !!s.bid && actor !== s.bid.bidder;
    if (action.type === 'bid') return Object.keys(action).sort().join(',') === 'face,quantity,type' && isLegalBid(s.bid, { quantity: action.quantity, face: action.face });
    return false;
  }
  function startRound(s, opener, seed) {
    const dice = [roll(s.remaining[0], seed), roll(s.remaining[1], nextSeed(seed))];
    s.dice = dice; s.secretSeed = nextSeed(nextSeed(seed)); s.opener = opener; s.turn = opener; s.bid = null; s.round++;
  }
  function applyAction(s, action, actor) {
    if (!legalAction(s, action, actor)) return false;
    if (action.type === 'bid') {
      s.bid = { quantity: action.quantity, face: action.face, bidder: actor };
      s.turn = 3 - actor; s.ply++;
      return true;
    }
    const revealDice = s.dice.map(d => d.slice()), bid = { ...s.bid };
    const count = countBid(revealDice, bid.face), challenger = actor, loser = count >= bid.quantity ? challenger : bid.bidder;
    s.remaining[loser - 1]--;
    s.lastReveal = { bid, challenger, loser, count, dice: revealDice };
    s.ply++;
    if (s.remaining[loser - 1] <= 0) {
      s.over = true; s.winner = 3 - loser; s.turn = s.winner; s.dice = revealDice;
      return true;
    }
    const seed = s.secretSeed;
    startRound(s, loser, seed);
    return true;
  }
  function projection(s, role) {
    if (role !== 2) return null;
    return { version: 1, ownDice: s.dice[1].slice(), opponentCount: s.remaining[0], opponentDice: s.over ? s.dice[0].slice() : null,
      remaining: s.remaining.slice(), turn: s.turn, opener: s.opener, bid: s.bid ? { ...s.bid } : null, round: s.round,
      lastReveal: s.lastReveal ? clone(s.lastReveal) : null, ply: s.ply, over: s.over, winner: s.winner };
  }
  function binomialTailAtLeast(n, p, need) {
    if (need <= 0) return 1;
    if (need > n) return 0;
    let probability = 0;
    for (let k = need; k <= n; k++) {
      let choose = 1;
      for (let i = 1; i <= k; i++) choose = choose * (n - i + 1) / i;
      probability += choose * Math.pow(p, k) * Math.pow(1 - p, n - k);
    }
    return Math.max(0, Math.min(1, probability));
  }
  function bidConfidence(ownDice, otherDice, bid) {
    if (!Array.isArray(ownDice) || !validDice(ownDice, ownDice.length) || !Number.isInteger(otherDice) || otherDice < 0 || otherDice > 5 || !bid || !Number.isInteger(bid.quantity) || ![1, 2, 3, 4, 5, 6].includes(bid.face)) return 0;
    const ownMatches = ownDice.filter(value => bid.face === 1 ? value === 1 : value === 1 || value === bid.face).length;
    const matchChance = bid.face === 1 ? 1 / 6 : 1 / 3;
    return binomialTailAtLeast(otherDice, matchChance, bid.quantity - ownMatches);
  }
  function botChallengeThreshold(s, actor) {
    const ownDice = s.remaining[actor - 1], opponentDice = s.remaining[2 - actor];
    // A correct challenge is especially valuable when it removes the opponent's
    // final die; a wrong challenge is especially costly when it removes ours.
    if (opponentDice === 1 && ownDice > 1) return 0.68;
    if (ownDice === 1 && opponentDice > 1) return 0.32;
    if (ownDice > opponentDice + 1) return 0.46;
    if (opponentDice > ownDice + 1) return 0.54;
    return 0.5;
  }
  function botDecision(s, actor) {
    if (!s || !Array.isArray(s.dice) || s.dice.length !== 2 || !Array.isArray(s.remaining) || s.remaining.length !== 2 || ![1, 2].includes(actor) || !validDice(s.dice[actor - 1], s.remaining[actor - 1])) return null;
    const own = s.dice[actor - 1], otherDice = s.remaining[2 - actor];
    if (s.bid) {
      const confidence = bidConfidence(own, otherDice, s.bid);
      if (confidence < botChallengeThreshold(s, actor)) return { type: 'dudo' };
    }
    const candidates = [];
    const total = totalDice(s);
    for (let quantity = 1; quantity <= Math.min(30, total); quantity++) {
      for (let face = 1; face <= 6; face++) {
        if (!isLegalBid(s.bid, { quantity, face })) continue;
        const bid = { quantity, face };
        candidates.push({ type: 'bid', ...bid, confidence: bidConfidence(own, otherDice, bid) });
      }
    }
    if (!candidates.length) return s.bid ? { type: 'dudo' } : { type: 'bid', quantity: 1, face: 2 };
    // Raise to the most ambitious bid whose truth is still more likely than not.
    // When none clears the confidence floor, make the best-supported legal raise.
    const credible = candidates.filter(candidate => candidate.confidence >= 0.52);
    const pool = credible.length ? credible : candidates;
    pool.sort((a, b) => b.quantity - a.quantity || b.confidence - a.confidence || b.face - a.face);
    const choice = pool[0];
    return { type: 'bid', quantity: choice.quantity, face: choice.face };
  }

  const rules = Object.freeze({ roll, countBid, isLegalBid, validBidShape, validState, validProjection, validGuestState, makeInitialState, legalAction, applyAction, projection, binomialTailAtLeast, bidConfidence, botChallengeThreshold, botDecision });
  global.DUO_LIARS_DICE_RULES = rules;

  function mount(root, api) {
    const seed = ((api.privateRandom ? api.privateRandom() : api.random()) * 0x100000000) >>> 0;
    let state = makeInitialState(seed, api.firstPlayer);
    const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = String(text); return n; };
    const button = (text, cls, fn) => { const b = node('button', cls || 'ghost-btn', text); b.type = 'button'; b.addEventListener('click', fn); return b; };
    let quantity = 1, face = 2;
    const canAct = () => !state.over && !(api.isBot && state.turn === 2) && !(api.isOnline && state.turn !== api.role);
    function render() {
      root.replaceChildren();
      const viewer = api.isLocal ? state.turn : api.isBot ? 1 : api.role;
      const opponent = 3 - viewer;
      const stat = (label, value) => {
        const box = node('div', 'ld-stat');
        box.append(node('span', 'ld-muted', label), node('strong', 'ld-stat-value', value));
        return box;
      };
      const score = node('div', 'ld-scoreline');
      score.append(stat('Player 1 dice', state.remaining[0]), stat('Player 2 dice', state.remaining[1]), stat('Round', state.round));
      root.append(score);

      const cups = node('div', 'ld-cup-layout');
      for (const player of [viewer, opponent]) {
        const zone = node('section', 'ld-player-zone');
        zone.append(node('div', 'ld-player-label', player === viewer ? `PLAYER ${player} · YOUR CUP` : `PLAYER ${player} · OPPONENT`));
        const diceRow = node('div', 'ld-dice-row');
        let values = null;
        if (state.over) values = state.dice[player - 1];
        else if (player === viewer) values = state.dice[player - 1];
        const count = state.remaining[player - 1] + (state.over && state.lastReveal?.loser === player ? 1 : 0);
        if (values) {
          values.forEach((value, i) => diceRow.append(node('span', 'ld-die', value)));
        } else {
          for (let i = 0; i < count; i++) diceRow.append(node('span', 'ld-die hidden', '◆'));
        }
        zone.append(diceRow, node('span', 'ld-small', `${state.remaining[player - 1]} dice remaining${player === viewer ? '' : ' · concealed'}`));
        cups.append(zone);
      }
      root.append(cups);

      const bidPanel = node('section', 'ld-bid-panel');
      bidPanel.append(node('div', 'ld-panel-kicker', 'CURRENT BID'));
      bidPanel.append(node('strong', 'ld-current-bid', state.bid ? `${state.bid.quantity} × ${state.bid.face === 1 ? 'aces' : state.bid.face + 's'} · Player ${state.bid.bidder}` : 'Open the round'));
      bidPanel.append(node('p', 'ld-explainer', state.bid ? 'Raise the quantity, raise the face at the same quantity, switch to aces, or call Dudo.' : 'Make the first bid with a quantity and a face from 2 to 6. Ones are wild after the first bid.'));
      root.append(bidPanel);

      if (state.lastReveal) {
        const history = node('section', 'ld-history-panel');
        history.append(node('strong', 'ld-round-result', `LAST DUDO · ${state.lastReveal.count} matching dice`));
        history.append(node('span', 'ld-result-note', `Bid: ${state.lastReveal.bid.quantity} × ${state.lastReveal.bid.face === 1 ? 'aces' : state.lastReveal.bid.face + 's'}. Player ${state.lastReveal.loser} lost a die.`));
        const revealed = node('p', 'ld-small');
        revealed.textContent = `P1: ${state.lastReveal.dice[0].join(' · ')}     P2: ${state.lastReveal.dice[1].join(' · ')}`;
        history.append(revealed);
        root.append(history);
      }

      const controls = node('div', 'ld-raise-controls');
      const quantityLabel = node('label', 'ld-select-label', 'Quantity');
      const quantitySelect = node('select', '', '');
      quantitySelect.setAttribute('aria-label', 'Bid quantity');
      for (let q = 1; q <= 30; q++) {
        const option = node('option', '', q);
        option.value = String(q);
        quantitySelect.append(option);
      }
      const faceLabel = node('label', 'ld-select-label', 'Face');
      const faceSelect = node('select', '', '');
      faceSelect.setAttribute('aria-label', 'Bid face');
      for (let f = 1; f <= 6; f++) {
        const option = node('option', '', f === 1 ? 'Aces (1s)' : `${f}s`);
        option.value = String(f);
        faceSelect.append(option);
      }
      const nextLegalBid = () => {
        for (let q = 1; q <= 30; q++) for (let f = 1; f <= 6; f++) {
          if (isLegalBid(state.bid, { quantity: q, face: f })) return { quantity: q, face: f };
        }
        return { quantity: 1, face: 2 };
      };
      const preferred = isLegalBid(state.bid, { quantity, face }) ? { quantity, face } : nextLegalBid();
      quantity = preferred.quantity;
      face = preferred.face;
      quantitySelect.value = String(quantity);
      faceSelect.value = String(face);
      quantityLabel.append(quantitySelect);
      faceLabel.append(faceSelect);
      quantitySelect.addEventListener('change', () => {
        quantity = Number(quantitySelect.value);
        if (!isLegalBid(state.bid, { quantity, face })) {
          const option = Array.from({ length: 6 }, (_, i) => ({ quantity, face: i + 1 })).find(b => isLegalBid(state.bid, b));
          if (option) { face = option.face; faceSelect.value = String(face); }
        }
        updateBidButton();
      });
      faceSelect.addEventListener('change', () => { face = Number(faceSelect.value); updateBidButton(); });
      const bidButton = button('Make bid', 'ld-primary', () => send({ type: 'bid', quantity: Number(quantitySelect.value), face: Number(faceSelect.value) }));
      const dudoButton = button('Call Dudo', 'ld-danger', () => send({ type: 'dudo' }));
      controls.append(quantityLabel, faceLabel, bidButton, dudoButton);
      root.append(controls);
      function updateBidButton() {
        bidButton.disabled = !canAct() || !isLegalBid(state.bid, { quantity: Number(quantitySelect.value), face: Number(faceSelect.value) });
      }
      updateBidButton();
      dudoButton.disabled = !canAct() || !state.bid || state.bid.bidder === state.turn;
      quantitySelect.disabled = !canAct();
      faceSelect.disabled = !canAct();

      const note = node('p', 'ld-small', state.over
        ? `Player ${state.winner} wins the last cup.`
        : `Player ${state.turn} to act. ${state.bid ? 'Raise the bid or challenge it with Dudo.' : 'The round is waiting for its opening bid.'}`);
      root.append(note);
      if (state.over) root.append(node('div', 'ld-result-note', `Player ${state.winner} wins Liar’s Dice!`));
      setStatus(state.over ? `Liar’s Dice complete. Player ${state.winner} wins.` : `Player ${state.turn} to bid or call Dudo.`);
    }
    function send(action) { if (!canAct()) return false; return api.dispatch(action, state.turn); }
    function maybeBot() { if (api.isBot && state.turn === 2 && !state.over) botDelay(api, botTurn); }
    function botTurn() { if (api.isBot && state.turn === 2 && !state.over) api.botMove(botDecision(state, 2)); }
    function installFull(s) { if (!validState(s)) return false; state = clone(s); render(); if (state.over) api.finish(state.winner); else maybeBot(); return true; }
    function installProjection(p, role) {
      if (role !== 2 || !validProjection(p)) return false;
      state = { version: 1, dice: [Array(p.opponentCount).fill(null), p.ownDice.slice()], remaining: p.remaining.slice(), turn: p.turn, opener: p.opener,
        bid: p.bid ? { ...p.bid } : null, round: p.round, lastReveal: p.lastReveal ? clone(p.lastReveal) : null, secretSeed: 0, ply: p.ply, over: p.over, winner: p.winner };
      if (p.over && p.opponentDice) state.dice[0] = p.opponentDice.slice();
      render(); if (state.over) api.finish(state.winner); return true;
    }
    function simulate(action, actor) { const next = clone(state); return applyAction(next, action, actor) ? next : null; }
    api.onAction((action, actor) => {
      if (!applyAction(state, action, actor)) return false;
      render(); if (state.over) api.finish(state.winner); else maybeBot(); return true;
    });
    api.setSnapshot(() => api.isOnline && api.role === 2 ? projection(state, 2) : clone(state), snapshot => {
      if (validState(snapshot)) return installFull(snapshot);
      return installProjection(snapshot, 2);
    });
    api.setNetworkState(role => projection(state, role), (snapshot, role) => installProjection(snapshot, role));
    api.setNetworkActions((action, actor, recipient) => {
      if (recipient === 1) return legalAction(state, action, actor) ? clone(action) : null;
      if (recipient !== 2) return null;
      const next = simulate(action, actor); if (!next) return null;
      const view = projection(next, 2);
      return view ? { type: 'liars-dice-state', actor, basePly: state.ply, state: view } : null;
    }, (packet, actor, recipient) => {
      if (recipient !== 2 || !packet || Object.keys(packet).sort().join(',') !== 'actor,basePly,state,type' || packet.type !== 'liars-dice-state' || packet.actor !== actor || packet.basePly !== state.ply || !validProjection(packet.state) || packet.state.ply !== state.ply + 1) return false;
      return installProjection(packet.state, 2);
    });
    render(); maybeBot();
    return () => {};
  }
  global.DUO_LIARS_DICE_GAMES = Object.freeze({ 'liars-dice': Object.freeze({ mount }) });
})(window);
