/* DUO Word Games: private Wheel-style word puzzle, crossword tile duel, and grid word hunt.
   Uses the shared lazy CURIOID dictionary; no duplicate word list is bundled here. */
(function (global) {
  'use strict';

  const LEXICON_SRI = 'sha384-ohMjaKyYZ6yM6IcwPEzTYnCnD12rRxoZkHhqAQ1ZYT7oa5jGgNL32N0l2jrhPR5o';
  const clone = value => JSON.parse(JSON.stringify(value));
  const exactKeys = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).sort().join(',') === keys.slice().sort().join(',');
  const normalize = value => String(value ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
  const VOWELS = 'aeiou';
  const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
  let lexiconPromise = null;
  function nextStateRandom(state) {
    let x = state.rngState >>> 0;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    state.rngState = x >>> 0;
    return state.rngState / 0x100000000;
  }

  function loadLexicon() {
    if (global.CURIOID_WORD_INTELLIGENCE) return Promise.resolve(global.CURIOID_WORD_INTELLIGENCE.prepareIndex());
    if (!lexiconPromise) lexiconPromise = new Promise((resolve, reject) => {
      const finish = () => {
        const ready = global.CURIOID_WORD_DATA_READY;
        if (!ready || typeof ready.then !== 'function') { reject(new Error('The shared English dictionary did not initialize.')); return; }
        ready.then(() => {
          const tools = global.CURIOID_WORD_INTELLIGENCE;
          if (!tools || typeof tools.prepareIndex !== 'function') throw new Error('The shared English word index is unavailable.');
          return tools.prepareIndex();
        }).then(resolve, error => { lexiconPromise = null; reject(error); });
      };
      if (global.CURIOID_WORD_DATA_READY) { finish(); return; }
      const script = global.document.createElement('script');
      script.src = new URL('apps/audio/vocal-lexicon.js', global.document.baseURI).href;
      script.integrity = LEXICON_SRI;
      script.crossOrigin = 'anonymous';
      script.onload = finish;
      script.onerror = () => { lexiconPromise = null; script.remove(); reject(new Error('Could not load the offline English dictionary. Check the local site files and try again.')); };
      global.document.head.append(script);
    });
    return lexiconPromise;
  }

  function make(tag, className = '', text = '') {
    const node = global.document.createElement(tag);
    if (className) node.className = className;
    if (text !== null && text !== undefined) node.textContent = String(text);
    return node;
  }
  function button(label, className, action, disabled = false) {
    const node = make('button', className || '', label);
    node.type = 'button'; node.disabled = !!disabled;
    node.addEventListener('click', action);
    return node;
  }
  function addStyle(root, id, css) {
    const style = make('style'); style.dataset.duoWordStyle = id; style.textContent = css; root.append(style);
  }
  function actorFor(api, turn) { return api.isLocal ? turn : api.isBot ? (turn === 1 ? 1 : 2) : api.isOnline ? api.role : turn; }
  function delayed(api, callback, extra = 0) { api.timer(callback, Math.max(220, ({ easy: 880, normal: 650, hard: 460, expert: 320 }[api.botLevel] || 500) + extra)); }
  function freezePublic(value) { return Object.freeze(value); }

  /* ----------------------------------------------------------------------- */
  /* WORD FORTUNE - three-round wheel-and-phrase showdown.                   */
  /* ----------------------------------------------------------------------- */
  const PHRASES = Object.freeze([
    ['Everyday', 'piece of cake'], ['Everyday', 'open secret'], ['Everyday', 'paper trail'],
    ['Everyday', 'crash course'], ['Everyday', 'time machine'], ['Everyday', 'light bulb'],
    ['Everyday', 'sweet tooth'], ['Everyday', 'second chance'], ['Everyday', 'wild guess'],
    ['Everyday', 'silver lining'], ['Everyday', 'fresh start'], ['Everyday', 'hidden talent'],
    ['Nature', 'blue moon'], ['Nature', 'quiet forest'], ['Nature', 'wild river'],
    ['Nature', 'summer storm'], ['Nature', 'golden hour'], ['Nature', 'deep ocean'],
    ['Nature', 'bright star'], ['Nature', 'frozen lake'], ['Nature', 'autumn leaves'],
    ['Nature', 'mountain trail'], ['Nature', 'night sky'], ['Nature', 'desert island'],
    ['Food', 'french toast'], ['Food', 'chocolate cake'], ['Food', 'spicy noodles'],
    ['Food', 'fresh berries'], ['Food', 'lemon pie'], ['Food', 'garlic bread'],
    ['Food', 'Sunday roast'], ['Food', 'golden apple'], ['Food', 'toasted cheese'],
    ['Ideas', 'brain wave'], ['Ideas', 'creative spark'], ['Ideas', 'big picture'],
    ['Ideas', 'eureka moment'], ['Ideas', 'happy accident'], ['Ideas', 'curious mind'],
    ['Ideas', 'secret passage'], ['Ideas', 'parallel world'], ['Ideas', 'magic trick'],
    ['Adventure', 'hidden treasure'], ['Adventure', 'lost city'], ['Adventure', 'great escape'],
    ['Adventure', 'storm chaser'], ['Adventure', 'secret tunnel'], ['Adventure', 'final frontier'],
    ['Adventure', 'mystery island'], ['Adventure', 'ancient map'], ['Adventure', 'midnight train']
  ]);
  const WHEEL = Object.freeze([100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 900, 'BANKRUPT', 'LOSE A TURN']);
  const WHEEL_TOTAL_ROUNDS = 3;
  const WHEEL_VOWEL_COST = 250;

  function choosePhrase(index, rng, used = []) {
    const valid = PHRASES.filter(([category, phrase]) => phrase.split(' ').every(word => index.has(word)) && !used.includes(phrase));
    if (!valid.length) return null;
    return valid[Math.min(valid.length - 1, Math.floor(Math.max(0, Math.min(.999999999, rng())) * valid.length))];
  }
  function makeFortuneState(index, rng, firstPlayer = 1) {
    if (!index || typeof index.has !== 'function' || typeof rng !== 'function' || ![1, 2].includes(firstPlayer)) return null;
    const chosen = choosePhrase(index, rng);
    if (!chosen) return null;
    return { schema: 1, phrase: chosen[1], category: chosen[0], guessed: [], scores: [0, 0], bank: 0, rngState: (Math.floor(rng() * 0x100000000) >>> 0) || 0x6d2b79f5,
      turn: firstPlayer, phase: 'spin', spin: null, round: 1, usedPhrases: [chosen[1]], lastSpin: null,
      lastResult: null, over: false, winner: null, ply: 0 };
  }
  function phrasePattern(phrase, guessed) {
    const used = new Set(guessed);
    return [...phrase].map(char => /[a-z]/.test(char) ? (used.has(char) ? char.toUpperCase() : '_') : char).join(' ');
  }
  function fortuneSolved(state) { return [...state.phrase].every(char => !/[a-z]/.test(char) || state.guessed.includes(char)); }
  function fortuneView(state, role) {
    if (!validFortuneState(state) || ![1, 2].includes(role)) return null;
    return { schema: 1, role, category: state.category, pattern: state.over ? phrasePattern(state.phrase, [...state.guessed, ...LETTERS]) : phrasePattern(state.phrase, state.guessed), guessed: state.guessed.slice(),
      scores: state.scores.slice(), bank: state.bank, turn: state.turn, phase: state.phase, spin: state.spin,
      lastSpin: state.lastSpin, round: state.round, lastResult: state.lastResult, over: state.over, winner: state.winner, ply: state.ply };
  }
  function validFortuneProjection(view, role = 2) {
    return exactKeys(view, ['schema','role','category','pattern','guessed','scores','bank','turn','phase','spin','lastSpin','round','lastResult','over','winner','ply']) &&
      view.schema === 1 && view.role === role && [1, 2].includes(role) && typeof view.category === 'string' && view.category.length <= 24 &&
      typeof view.pattern === 'string' && view.pattern.length >= 3 && view.pattern.length <= 80 && /^[A-Z_ ]+$/.test(view.pattern) &&
      Array.isArray(view.guessed) && view.guessed.length <= 26 && new Set(view.guessed).size === view.guessed.length && view.guessed.every(letter => /^[a-z]$/.test(letter)) &&
      Array.isArray(view.scores) && view.scores.length === 2 && view.scores.every(n => Number.isSafeInteger(n) && n >= 0 && n <= 100000) &&
      Number.isSafeInteger(view.bank) && view.bank >= 0 && view.bank <= 100000 && [1,2].includes(view.turn) && ['spin','guess'].includes(view.phase) &&
      (view.spin === null || (Number.isSafeInteger(view.spin) && view.spin >= 100 && view.spin <= 900)) &&
      (view.lastSpin === null || WHEEL.includes(view.lastSpin)) && Number.isInteger(view.round) && view.round >= 1 && view.round <= 4 &&
      (view.lastResult === null || (typeof view.lastResult === 'string' && view.lastResult.length <= 100)) && typeof view.over === 'boolean' &&
      (view.winner === null || [0,1,2].includes(view.winner)) && Number.isSafeInteger(view.ply) && view.ply >= 0 && view.ply <= 10000 &&
      (!view.over || view.phase === 'spin');
  }
  function validFortuneState(state) {
    return exactKeys(state, ['schema','phrase','category','guessed','scores','bank','rngState','turn','phase','spin','round','usedPhrases','lastSpin','lastResult','over','winner','ply']) &&
      state.schema === 1 && Number.isInteger(state.rngState) && state.rngState >= 0 && state.rngState <= 0xffffffff && PHRASES.some(row => row[0] === state.category && row[1] === state.phrase) &&
      Array.isArray(state.guessed) && state.guessed.length <= 26 && new Set(state.guessed).size === state.guessed.length && state.guessed.every(letter => /^[a-z]$/.test(letter)) &&
      Array.isArray(state.scores) && state.scores.length === 2 && state.scores.every(n => Number.isSafeInteger(n) && n >= 0 && n <= 100000) &&
      Number.isSafeInteger(state.bank) && state.bank >= 0 && state.bank <= 100000 && [1,2].includes(state.turn) && ['spin','guess'].includes(state.phase) &&
      (state.spin === null || (Number.isSafeInteger(state.spin) && state.spin >= 100 && state.spin <= 900)) &&
      Number.isInteger(state.round) && state.round >= 1 && state.round <= 4 && Array.isArray(state.usedPhrases) && state.usedPhrases.length === Math.min(state.round, WHEEL_TOTAL_ROUNDS) &&
      new Set(state.usedPhrases).size === state.usedPhrases.length && state.usedPhrases.every(p => PHRASES.some(row => row[1] === p)) && state.usedPhrases.includes(state.phrase) &&
      (state.lastSpin === null || WHEEL.includes(state.lastSpin)) && (state.lastResult === null || (typeof state.lastResult === 'string' && state.lastResult.length <= 100)) &&
      typeof state.over === 'boolean' && (state.winner === null || [0,1,2].includes(state.winner)) && Number.isSafeInteger(state.ply) && state.ply >= 0 && state.ply <= 10000 &&
      (state.phase === 'guess' ? Number.isSafeInteger(state.spin) : state.spin === null) && (!state.over || (state.round === 4 && state.winner !== null));
  }
  function fortuneActionLegal(state, action, actor) {
    if (!validFortuneState(state) || state.over || actor !== state.turn) return false;
    if (!action || typeof action !== 'object' || Array.isArray(action)) return false;
    if (action.type === 'spin') return exactKeys(action, ['type']) && state.phase === 'spin';
    if (action.type === 'letter') return exactKeys(action, ['type','letter']) && state.phase === 'guess' && typeof action.letter === 'string' && /^[a-z]$/.test(action.letter) && !VOWELS.includes(action.letter) && !state.guessed.includes(action.letter);
    if (action.type === 'buy-vowel') return exactKeys(action, ['type','letter']) && state.phase === 'spin' && typeof action.letter === 'string' && VOWELS.includes(action.letter) && !state.guessed.includes(action.letter) && state.bank >= WHEEL_VOWEL_COST;
    if (action.type === 'solve') return exactKeys(action, ['type','answer']) && typeof action.answer === 'string' && action.answer.length >= 1 && action.answer.length <= 100 && state.phase === 'spin';
    return false;
  }
  function nextFortuneRound(state, index, rng, winner, result) {
    state.scores[winner - 1] += state.bank;
    state.lastResult = result;
    state.bank = 0; state.spin = null; state.phase = 'spin'; state.lastSpin = null;
    if (state.round >= WHEEL_TOTAL_ROUNDS) {
      state.round = 4; state.over = true;
      state.winner = state.scores[0] === state.scores[1] ? 0 : state.scores[0] > state.scores[1] ? 1 : 2;
      return true;
    }
    const next = choosePhrase(index, rng, state.usedPhrases);
    if (!next) return false;
    state.round += 1; state.phrase = next[1]; state.category = next[0]; state.usedPhrases.push(next[1]); state.guessed = [];
    state.turn = 3 - winner;
    return true;
  }
  function applyFortuneAction(state, action, actor, index, rng) {
    if (!fortuneActionLegal(state, action, actor) || !index || typeof index.has !== 'function' || typeof rng !== 'function') return false;
    const draft = clone(state);
    if (action.type === 'spin') {
      const result = WHEEL[Math.min(WHEEL.length - 1, Math.floor(nextStateRandom(draft) * WHEEL.length))];
      draft.lastSpin = result;
      if (result === 'BANKRUPT') { draft.bank = 0; draft.spin = null; draft.phase = 'spin'; draft.turn = 3 - actor; draft.lastResult = 'Bankrupt - the round bank was lost.'; }
      else if (result === 'LOSE A TURN') { draft.spin = null; draft.phase = 'spin'; draft.turn = 3 - actor; draft.lastResult = 'Turn lost.'; }
      else { draft.spin = result; draft.phase = 'guess'; draft.lastResult = `Spin: ${result}`; }
    } else if (action.type === 'letter') {
      const letter = action.letter; draft.guessed.push(letter);
      const count = [...draft.phrase].filter(char => char === letter).length;
      if (count) {
        draft.bank = Math.min(100000, draft.bank + count * draft.spin);
        draft.lastResult = `${letter.toUpperCase()} appears ${count} time${count === 1 ? '' : 's'}.`;
        draft.spin = null; draft.phase = 'spin';
        if (fortuneSolved(draft)) nextFortuneRound(draft, index, () => nextStateRandom(draft), actor, 'Phrase completed by letter guesses.');
      } else {
        draft.lastResult = `${letter.toUpperCase()} is not in the phrase.`; draft.spin = null; draft.phase = 'spin'; draft.turn = 3 - actor;
      }
    } else if (action.type === 'buy-vowel') {
      const letter = action.letter; draft.guessed.push(letter); draft.bank -= WHEEL_VOWEL_COST;
      const count = [...draft.phrase].filter(char => char === letter).length;
      draft.lastResult = count ? `${letter.toUpperCase()} appears ${count} time${count === 1 ? '' : 's'}.` : `${letter.toUpperCase()} is not in the phrase.`;
      if (!count) draft.turn = 3 - actor;
      if (fortuneSolved(draft)) nextFortuneRound(draft, index, () => nextStateRandom(draft), actor, 'Phrase completed by letter guesses.');
    } else if (action.type === 'solve') {
      if (normalize(action.answer) === normalize(draft.phrase)) {
        draft.bank = Math.min(100000, draft.bank + 500);
        nextFortuneRound(draft, index, () => nextStateRandom(draft), actor, 'Correct solve: +500 bonus.');
      } else {
        draft.lastResult = 'Not the phrase. Your turn passes.'; draft.turn = 3 - actor;
      }
    }
    draft.ply += 1;
    if (!validFortuneState(draft)) return false;
    Object.assign(state, draft); return true;
  }
  function fortuneActionForView(view, action, actor) {
    if (!validFortuneProjection(view, 2) || view.over || actor !== view.turn || !action || typeof action !== 'object' || Array.isArray(action)) return false;
    if (action.type === 'spin') return exactKeys(action, ['type']) && view.phase === 'spin';
    if (action.type === 'letter') return exactKeys(action, ['type','letter']) && view.phase === 'guess' && /^[a-z]$/.test(action.letter) && !VOWELS.includes(action.letter) && !view.guessed.includes(action.letter);
    if (action.type === 'buy-vowel') return exactKeys(action, ['type','letter']) && view.phase === 'spin' && VOWELS.includes(action.letter) && !view.guessed.includes(action.letter) && view.bank >= WHEEL_VOWEL_COST;
    if (action.type === 'solve') return exactKeys(action, ['type','answer']) && typeof action.answer === 'string' && action.answer.length <= 100 && view.phase === 'spin';
    return false;
  }
  function bestPhraseGuess(candidates, guessed, alphabet) {
    const used = new Set(Array.isArray(guessed) ? guessed : []);
    const pool = Array.isArray(candidates) ? candidates : [];
    let best = null, bestScore = -Infinity;
    for (const letter of alphabet) {
      if (used.has(letter)) continue;
      let yes = 0, occurrences = 0;
      for (const candidate of pool) {
        const phrase = Array.isArray(candidate) ? candidate[1] : candidate;
        const normalized = String(phrase || '').toLowerCase().replace(/[^a-z]/g, '');
        const count = [...normalized].filter(value => value === letter).length;
        if (count) yes++;
        occurrences += count;
      }
      // A letter that splits the remaining phrase set is more valuable than
      // a globally common letter that appears in nearly every candidate.
      const split = pool.length ? yes * (pool.length - yes) : 0;
      const score = split * 100 + occurrences * 2 + ('etaoinshrdlcumwfgypbvkjxqz'.length - 'etaoinshrdlcumwfgypbvkjxqz'.indexOf(letter)) * .001;
      if (score > bestScore) { bestScore = score; best = letter; }
    }
    return best;
  }
  function fortuneBotAction(state, index) {
    if (!validFortuneState(state) || state.turn !== 2 || state.over) return null;
    const viewPattern = phrasePattern(state.phrase, state.guessed).replace(/ /g, '');
    const candidates = PHRASES.filter(([category, phrase]) => category === state.category && phrase.replace(/[^a-z]/g, '').length === viewPattern.length &&
      [...phrase.replace(/[^a-z]/g, '')].every((letter, i) => viewPattern[i] === '_' || viewPattern[i] === letter));
    if (candidates.length === 1 && state.guessed.length >= 3) return { type: 'solve', answer: candidates[0][1] };
    if (state.phase === 'guess') {
      const letter = bestPhraseGuess(candidates.length ? candidates : PHRASES, state.guessed, 'bcdfghjklmnpqrstvwxyz');
      if (letter) return { type: 'letter', letter };
      return { type: 'solve', answer: state.phrase };
    }
    if (state.bank >= WHEEL_VOWEL_COST && state.guessed.length >= 4) {
      const letter = bestPhraseGuess(candidates.length ? candidates : PHRASES, state.guessed, 'aeiou');
      if (letter) return { type: 'buy-vowel', letter };
    }
    return { type: 'spin' };
  }
  function mountFortune(root, api) {
    return loadLexicon().then(index => {
      let state = null, view = null, destroyed = false, botBusy = false;
      const rng = api.isOnline ? api.privateRandom.bind(api) : api.random.bind(api);
      const style = `.wf-wrap{display:grid;gap:14px;width:min(100%,820px);margin:0 auto}.wf-score{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.wf-score>div{padding:10px;border:1px solid rgba(163,188,220,.2);border-radius:13px;background:rgba(25,39,62,.72);text-align:center}.wf-score strong{display:block;font-size:1.35rem}.wf-board{padding:18px 12px;border:1px solid rgba(98,230,237,.25);border-radius:16px;background:linear-gradient(145deg,#132441,#0b172b);text-align:center}.wf-pattern{font-size:clamp(1.3rem,4vw,2.4rem);font-weight:950;letter-spacing:.11em;line-height:1.8;overflow-wrap:anywhere}.wf-wheel{width:128px;height:128px;margin:auto;border-radius:50%;display:grid;place-items:center;background:conic-gradient(#f7c96f 0 24deg,#18294a 24deg 48deg,#62e6ed 48deg 72deg,#263a5e 72deg 96deg,#ff7299 96deg 120deg,#263a5e 120deg 144deg,#a78bfa 144deg 168deg,#263a5e 168deg 192deg,#f7c96f 192deg 216deg,#18294a 216deg 240deg,#62e6ed 240deg 264deg,#263a5e 264deg 288deg,#ff7299 288deg 312deg,#263a5e 312deg 336deg,#a78bfa 336deg 360deg);box-shadow:0 10px 24px rgba(0,0,0,.26),inset 0 0 0 7px rgba(7,14,27,.82)}.wf-wheel span{width:82px;height:82px;border-radius:50%;display:grid;place-items:center;background:#101b30;border:1px solid rgba(255,255,255,.13);font-size:1.25rem;font-weight:950}.wf-letters{display:flex;flex-wrap:wrap;justify-content:center;gap:5px}.wf-letters button{min-width:34px;padding:8px 7px}.wf-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}.wf-mini{font-size:.77rem;color:#aab8cf;text-align:center;line-height:1.5}.wf-input{max-width:380px;margin:0 auto}.wf-input input{text-transform:uppercase;text-align:center;letter-spacing:.06em}`;
      addStyle(root, 'fortune', style);
      const wrap = make('div', 'wf-wrap'); root.append(wrap);
      const score = make('div', 'wf-score'); wrap.append(score);
      const board = make('div', 'wf-board'); wrap.append(board);
      const wheel = make('div', 'wf-wheel'); wheel.append(make('span', '', '-')); wrap.append(wheel);
      const note = make('div', 'wf-mini'); wrap.append(note);
      const letters = make('div', 'wf-letters'); wrap.append(letters);
      const actions = make('div', 'wf-actions'); wrap.append(actions);
      const solveBox = make('div', 'wf-input'); const solveInput = make('input'); solveInput.maxLength = 100; solveInput.placeholder = 'Solve the phrase…'; solveBox.append(solveInput); wrap.append(solveBox);
      function display() { return api.isOnline && api.role === 2 ? view : state; }
      function ownTurn(d) { return !d.over && (api.isOnline ? api.role === d.turn : api.isBot ? d.turn === 1 : true); }
      function render() {
        const d = display();
        score.replaceChildren();
        if (!d) { board.textContent = 'Waiting for the host to deal the first puzzle…'; note.textContent = 'The phrase is private until it is revealed.'; return; }
        ['Player 1','Player 2'].forEach((label,i)=>{const box=make('div');box.append(make('span','wf-mini',label),make('strong','',String(d.scores[i])));score.append(box)});
        board.replaceChildren(make('div','wf-mini',`ROUND ${d.round} OF 3 · ${d.category.toUpperCase()}`),make('div','wf-pattern',d.pattern));
        const wheelFace = d.lastSpin === null ? (d.spin === null ? 'SPIN' : String(d.spin)) : String(d.lastSpin);
        wheel.firstChild.textContent = wheelFace;
        note.textContent = d.over ? `Final score: ${d.scores[0]}-${d.scores[1]}. ${d.winner === 0 ? 'It is a tie!' : `Player ${d.winner} wins!`}` :
          `Player ${d.turn} · ${d.phase === 'guess' ? `Guess a consonant for ${d.spin} per hit.` : `Round bank: ${d.bank} · Buy a vowel for ${WHEEL_VOWEL_COST}.`}${d.lastResult ? ` ${d.lastResult}` : ''}`;
        letters.replaceChildren();
        for (const letter of LETTERS) {
          const guessed = d.guessed.includes(letter);
          const b = button(letter.toUpperCase(), VOWELS.includes(letter) ? 'gold-btn' : 'ghost-btn', () => api.dispatch({type:'letter',letter},actorFor(api,d.turn)), guessed || !ownTurn(d) || d.phase !== 'guess' || VOWELS.includes(letter));
          letters.append(b);
        }
        actions.replaceChildren();
        actions.append(button('SPIN THE WHEEL','primary',()=>api.dispatch({type:'spin'},actorFor(api,d.turn)),!ownTurn(d)||d.phase!=='spin'));
        for (const letter of 'aeiou') actions.append(button(`Buy ${letter.toUpperCase()} · ${WHEEL_VOWEL_COST}`, 'ghost-btn',()=>api.dispatch({type:'buy-vowel',letter},actorFor(api,d.turn)),!ownTurn(d)||d.phase!=='spin'||d.guessed.includes(letter)||d.bank<WHEEL_VOWEL_COST));
        const canSolve=ownTurn(d)&&d.phase==='spin'&&!d.over;
        solveInput.disabled=!canSolve; solveInput.value='';
        actions.append(button('Solve phrase','coop-btn',()=>api.dispatch({type:'solve',answer:solveInput.value},actorFor(api,d.turn)),!canSolve));
        solveInput.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)actions.querySelector('.coop-btn')?.click()};
      }
      function botStep() { if (!api.isBot || !state || state.over || state.turn!==2 || botBusy) return; botBusy=true; delayed(api,()=>{botBusy=false;if(destroyed||!state||state.over||state.turn!==2)return;const action=fortuneBotAction(state,index);if(action)api.botMove(action);}); }
      function installFull(snapshot) { if(!validFortuneState(snapshot))return false;state=clone(snapshot);view=null;render();if(state.over)api.finish(state.winner);else botStep();return true; }
      function installView(snapshot,role) { if(role!==2||!validFortuneProjection(snapshot,2))return false;view=clone(snapshot);render();if(view.over)api.finish(view.winner);return true; }
      if(api.isOnline&&api.role===2){api.onAction(()=>false);api.setSnapshot(()=>view?clone(view):null,s=>installView(s,2));}
      else {
        state=makeFortuneState(index,rng,api.firstPlayer); if(!state)throw new Error('No safe phrase could be created from the shared dictionary.');
        api.onAction((action,actor)=>{if(!applyFortuneAction(state,action,actor,index,rng))return false;render();if(state.over)api.finish(state.winner);else botStep();return true;});
        api.setSnapshot(()=>clone(state),installFull);
      }
      api.setNetworkState(role=>api.isOnline&&api.role===2?(view?clone(view):null):fortuneView(state,role),(snapshot,role)=>installView(snapshot,role));
      api.setNetworkActions((action,actor,recipient)=>{
        if(recipient===1)return api.isOnline&&api.role===2&&fortuneActionForView(view,action,actor)?clone(action):null;
        if(recipient!==2||!state)return null;
        const next=clone(state);if(!applyFortuneAction(next,action,actor,index,()=>rng()))return null;
        const projected=fortuneView(next,2);return projected?{type:'word-fortune-state',actor,basePly:state.ply,state:projected}:null;
      },(packet,actor,recipient)=>recipient===2&&!!packet&&exactKeys(packet,['type','actor','basePly','state'])&&packet.type==='word-fortune-state'&&packet.actor===actor&&packet.basePly===view?.ply&&packet.state?.ply===view.ply+1&&installView(packet.state,2));
      render();botStep();return ()=>{destroyed=true};
    });
  }

  /* ----------------------------------------------------------------------- */
  /* LEXICON TILES - original Scrabble-inspired crossword tile duel.          */
  /* ----------------------------------------------------------------------- */
  const BOARD_SIZE = 15, CENTER = 7 * BOARD_SIZE + 7, RACK_SIZE = 7;
  const TILE_DISTRIBUTION = Object.freeze({a:9,b:2,c:2,d:4,e:12,f:2,g:3,h:2,i:9,j:1,k:1,l:4,m:2,n:6,o:8,p:2,q:1,r:6,s:4,t:6,u:4,v:2,w:2,x:1,y:2,z:1,'?':2});
  const LETTER_VALUES = Object.freeze({a:1,b:3,c:3,d:2,e:1,f:4,g:2,h:4,i:1,j:8,k:5,l:1,m:3,n:1,o:1,p:3,q:10,r:1,s:1,t:1,u:1,v:4,w:4,x:8,y:4,z:10,'?':0});
  const PREMIUM = new Map();
  function addPremium(code, points) { const [row,col]=String(code).split(',').map(Number); const i=row*BOARD_SIZE+col; PREMIUM.set(i,{code,points}); }
  const TW = [[0,0],[0,7],[0,14],[7,0],[7,14],[14,0],[14,7],[14,14]];
  const DW = [[1,1],[2,2],[3,3],[4,4],[7,7],[10,10],[11,11],[12,12],[13,13],[1,13],[2,12],[3,11],[4,10],[10,4],[11,3],[12,2],[13,1]];
  const TL = [[1,5],[1,9],[5,1],[5,5],[5,9],[5,13],[9,1],[9,5],[9,9],[9,13],[13,5],[13,9]];
  const DL = [[0,3],[0,11],[2,6],[2,8],[3,0],[3,7],[3,14],[6,2],[6,6],[6,8],[6,12],[7,3],[7,11],[8,2],[8,6],[8,8],[8,12],[11,0],[11,7],[11,14],[12,6],[12,8],[14,3],[14,11]];
  TW.forEach(([r,c])=>addPremium(`${r},${c}`,'TW')); DW.forEach(([r,c])=>addPremium(`${r},${c}`,'DW')); TL.forEach(([r,c])=>addPremium(`${r},${c}`,'TL')); DL.forEach(([r,c])=>addPremium(`${r},${c}`,'DL'));
  function tileFaceById() { const out=[]; let id=0; for(const [face,count] of Object.entries(TILE_DISTRIBUTION))for(let i=0;i<count;i++)out.push({id:id++,face}); return out; }
  const ALL_TILES = Object.freeze(tileFaceById().map(tile=>Object.freeze(tile)));
  function shuffleInPlace(items,rng) { for(let i=items.length-1;i>0;i--){const j=Math.floor(Math.max(0,Math.min(.999999999,rng()))*(i+1));[items[i],items[j]]=[items[j],items[i]];}return items; }
  function makeTilesState(rng,firstPlayer=1) {
    if(typeof rng!=='function'||![1,2].includes(firstPlayer))return null;
    const bag=shuffleInPlace(ALL_TILES.map(tile=>({...tile})),rng),racks=[bag.splice(0,RACK_SIZE),bag.splice(0,RACK_SIZE)];
    return {schema:1,board:Array(BOARD_SIZE*BOARD_SIZE).fill(null),racks,bag,scores:[0,0],turn:firstPlayer,passes:0,ply:0,rngState:(Math.floor(rng()*0x100000000)>>>0)||0x6d2b79f5,over:false,winner:null,lastWords:[],lastScore:0};
  }
  function tilePoints(tile) { return tile ? (tile.face==='?'?0:(LETTER_VALUES[tile.face]||0)) : 0; }
  function tileAt(state,index,placements) { const placed=placements?.find(item=>item.index===index);return placed?placed.tile:state.board[index]; }
  function lineWord(state,firstIndex,dr,dc,placements=[]) {
    let row=Math.floor(firstIndex/BOARD_SIZE),col=firstIndex%BOARD_SIZE;
    while(row-dr>=0&&row-dr<BOARD_SIZE&&col-dc>=0&&col-dc<BOARD_SIZE){const idx=(row-dr)*BOARD_SIZE+(col-dc);if(!tileAt(state,idx,placements))break;row-=dr;col-=dc;}
    const cells=[],letters=[];
    while(row>=0&&row<BOARD_SIZE&&col>=0&&col<BOARD_SIZE){const idx=row*BOARD_SIZE+col,tile=tileAt(state,idx,placements);if(!tile)break;cells.push(idx);letters.push(tile.letter);row+=dr;col+=dc;}
    return {word:letters.join(''),cells};
  }
  function tileFromRack(rack,letter,used) {
    const normal=rack.find(tile=>!used.has(tile.id)&&tile.face===letter);
    if(normal)return normal;
    return rack.find(tile=>!used.has(tile.id)&&tile.face==='?')||null;
  }
  function createPlacements(state,actor,action) {
    if(!exactKeys(action,['type','word','row','col','dir'])||action.type!=='place'||typeof action.word!=='string'||!Number.isInteger(action.row)||!Number.isInteger(action.col)||!['h','v'].includes(action.dir))return null;
    const word=normalize(action.word);
    if(word.length<2||word.length>15||word!==action.word.toLowerCase()||action.row<0||action.row>=BOARD_SIZE||action.col<0||action.col>=BOARD_SIZE)return null;
    const dr=action.dir==='v'?1:0,dc=action.dir==='h'?1:0,rack=state.racks[actor-1],used=new Set(),placements=[];
    for(let i=0;i<word.length;i++){
      const row=action.row+dr*i,col=action.col+dc*i;if(row>=BOARD_SIZE||col>=BOARD_SIZE)return null;
      const index=row*BOARD_SIZE+col,existing=state.board[index],letter=word[i];
      if(existing){if(existing.letter!==letter)return null;continue;}
      const tile=tileFromRack(rack,letter,used);if(!tile)return null;
      used.add(tile.id);placements.push({index,row,col,tile:{id:tile.id,face:tile.face,letter,owner:actor}});
    }
    return placements.length?placements:null;
  }
  function formedWords(state,placements,dir) {
    const main= lineWord(state,placements[0].index,dir==='h'?0:1,dir==='h'?1:0,placements);
    if(main.cells.length<2)return null;
    const words=[main];
    for(const placed of placements){const cross=lineWord(state,placed.index,dir==='h'?1:0,dir==='h'?0:1,placements);if(cross.cells.length>1)words.push(cross);}
    return words;
  }
  function scoreFormedWords(state,placements,words) {
    const placedByIndex=new Map(placements.map(item=>[item.index,item.tile]));let total=0;
    for(const formed of words){let sum=0,multiplier=1;for(const index of formed.cells){const tile=tileAt(state,index,placements);const base=tilePoints(tile);if(placedByIndex.has(index)){const premium=PREMIUM.get(index)?.points;if(premium==='DL')sum+=base*2;else if(premium==='TL')sum+=base*3;else{sum+=base;if(premium==='DW')multiplier*=2;if(premium==='TW')multiplier*=3;}}else sum+=base;}total+=sum*multiplier;}
    if(placements.length===RACK_SIZE)total+=50;
    return total;
  }
  function validTileState(state) {
    if(!exactKeys(state,['schema','board','racks','bag','scores','turn','passes','ply','rngState','over','winner','lastWords','lastScore'])||state.schema!==1||!Number.isInteger(state.rngState)||state.rngState<0||state.rngState>0xffffffff||!Array.isArray(state.board)||state.board.length!==BOARD_SIZE*BOARD_SIZE||!Array.isArray(state.racks)||state.racks.length!==2||!state.racks.every(r=>Array.isArray(r)&&r.length<=RACK_SIZE)||!Array.isArray(state.bag)||state.bag.length>100||!Array.isArray(state.scores)||state.scores.length!==2||!state.scores.every(n=>Number.isSafeInteger(n)&&n>=-10000&&n<=100000)||![1,2].includes(state.turn)||!Number.isInteger(state.passes)||state.passes<0||state.passes>4||!Number.isSafeInteger(state.ply)||state.ply<0||state.ply>10000||typeof state.over!=='boolean'||(state.winner!==null&&![0,1,2].includes(state.winner))||!Array.isArray(state.lastWords)||state.lastWords.length>8||!state.lastWords.every(w=>typeof w==='string'&&w.length<=15)||!Number.isSafeInteger(state.lastScore)||state.lastScore<0||state.lastScore>5000)return false;
    const known=new Map(ALL_TILES.map(tile=>[tile.id,tile.face])),seen=new Set();
    const checkTile=(tile,placed=false)=>{if(!tile||typeof tile!=='object'||Array.isArray(tile)||!Number.isInteger(tile.id)||!known.has(tile.id)||known.get(tile.id)!==tile.face||seen.has(tile.id))return false;seen.add(tile.id);if(placed)return /^[a-z]$/.test(tile.letter)&&[1,2].includes(tile.owner)&&(tile.face==='?'||tile.face===tile.letter);return Object.keys(tile).sort().join(',')==='face,id';};
    if(!state.board.every((tile)=>tile===null||checkTile(tile,true)))return false;
    if(!state.racks.every(r=>r.every(tile=>checkTile(tile,false)))||!state.bag.every(tile=>checkTile(tile,false)))return false;
    if(seen.size!==100)return false;
    const occupied=state.board.filter(Boolean).length;
    if(state.ply===0&&occupied!==0)return false;
    if(state.ply>0&&occupied===0)return false;
    if(state.over){if(state.winner===null&&state.scores[0]!==state.scores[1])return false;if(state.winner===1&&state.scores[0]<=state.scores[1])return false;if(state.winner===2&&state.scores[1]<=state.scores[0])return false;}
    else if(state.winner!==null)return false;
    return true;
  }
  function validTileProjection(view,role=2) {
    if(!exactKeys(view,['schema','role','board','rack','opponentRackCount','bagCount','scores','turn','passes','ply','over','winner','lastWords','lastScore'])||view.schema!==1||view.role!==role||!Array.isArray(view.board)||view.board.length!==225||!Array.isArray(view.rack)||view.rack.length>7||!Number.isInteger(view.opponentRackCount)||view.opponentRackCount<0||view.opponentRackCount>7||!Number.isInteger(view.bagCount)||view.bagCount<0||view.bagCount>100||!Array.isArray(view.scores)||view.scores.length!==2||!view.scores.every(Number.isSafeInteger)||![1,2].includes(view.turn)||!Number.isInteger(view.passes)||view.passes<0||view.passes>4||!Number.isSafeInteger(view.ply)||view.ply<0||typeof view.over!=='boolean'||(view.winner!==null&&![0,1,2].includes(view.winner))||!Array.isArray(view.lastWords)||!view.lastWords.every(w=>typeof w==='string'&&w.length<=15)||!Number.isSafeInteger(view.lastScore)||view.lastScore<0)return false;
    const known=new Map(ALL_TILES.map(tile=>[tile.id,tile.face])),seen=new Set();
    for(const tile of [...view.board.filter(Boolean),...view.rack]){if(!tile||!known.has(tile.id)||known.get(tile.id)!==tile.face||seen.has(tile.id))return false;seen.add(tile.id);if(view.board.includes(tile)){if(!/^[a-z]$/.test(tile.letter)||![1,2].includes(tile.owner)||(tile.face!=='?'&&tile.face!==tile.letter))return false}else if(Object.keys(tile).sort().join(',')!=='face,id')return false;}
    return true;
  }
  function tileView(state,role) {
    if(!validTileState(state)||![1,2].includes(role))return null;
    return {schema:1,role,board:clone(state.board),rack:clone(state.racks[role-1]),opponentRackCount:state.racks[2-role].length,bagCount:state.bag.length,scores:state.scores.slice(),turn:state.turn,passes:state.passes,ply:state.ply,over:state.over,winner:state.winner,lastWords:state.lastWords.slice(),lastScore:state.lastScore};
  }
  function tileActionLegal(state,action,actor,index) {
    if(!validTileState(state)||state.over||actor!==state.turn||!action||typeof action!=='object'||Array.isArray(action))return false;
    if(action.type==='pass')return exactKeys(action,['type']);
    if(action.type==='exchange')return exactKeys(action,['type','tileIds'])&&Array.isArray(action.tileIds)&&action.tileIds.length>0&&action.tileIds.length<=state.racks[actor-1].length&&state.bag.length>=action.tileIds.length&&new Set(action.tileIds).size===action.tileIds.length&&action.tileIds.every(id=>state.racks[actor-1].some(tile=>tile.id===id));
    if(action.type!=='place'||!index||typeof index.has!=='function')return false;
    const placements=createPlacements(state,actor,action);if(!placements)return false;
    const direction=action.dir,words=formedWords(state,placements,direction);if(!words||words.some(row=>!index.has(row.word)))return false;
    if(state.ply===0){if(!placements.some(item=>item.index===CENTER))return false;}
    else {
      const occupied=new Set(state.board.map((tile,i)=>tile?i:-1).filter(i=>i>=0));let connected=false;
      for(const item of placements){const r=item.row,c=item.col;for(const [dr,dc] of [[1,0],[-1,0],[0,1],[0,-1]]){const rr=r+dr,cc=c+dc;if(rr>=0&&rr<15&&cc>=0&&cc<15&&occupied.has(rr*15+cc))connected=true;}}
      if(!connected)return false;
    }
    // Any new tile may form at most one perpendicular cross word plus the main word.
    return true;
  }
  function cloneTileDraft(state){return clone(state)}
  function drawTiles(state,player,rng,count) { const rack=state.racks[player-1];while(rack.length<RACK_SIZE&&state.bag.length&&count>0){const tile=state.bag.shift();rack.push(tile);count--;}}
  function rackValue(rack){return rack.reduce((sum,tile)=>sum+tilePoints(tile),0)}
  function finishTiles(state,emptyPlayer=null) {
    const left=[rackValue(state.racks[0]),rackValue(state.racks[1])];
    state.scores[0]-=left[0];state.scores[1]-=left[1];
    if(emptyPlayer===1)state.scores[0]+=left[1];if(emptyPlayer===2)state.scores[1]+=left[0];
    state.over=true;state.winner=state.scores[0]===state.scores[1]?0:state.scores[0]>state.scores[1]?1:2;
  }
  function applyTileAction(state,action,actor,index,rng) {
    if(!tileActionLegal(state,action,actor,index)||typeof rng!=='function')return false;
    const draft=cloneTileDraft(state),rack=draft.racks[actor-1];
    if(action.type==='place'){
      const placements=createPlacements(draft,actor,action),words=formedWords(draft,placements,action.dir),points=scoreFormedWords(draft,placements,words);
      for(const item of placements){const i=rack.findIndex(tile=>tile.id===item.tile.id);if(i<0)return false;rack.splice(i,1);draft.board[item.index]=item.tile;}
      draft.scores[actor-1]+=points;draft.lastWords=words.map(row=>row.word);draft.lastScore=points;draft.passes=0;drawTiles(draft,actor,()=>nextStateRandom(draft),placements.length);
      if(!draft.bag.length&&draft.racks[actor-1].length===0)finishTiles(draft,actor);
    }else if(action.type==='exchange'){
      const selected=action.tileIds.map(id=>rack.find(tile=>tile.id===id));if(selected.some(tile=>!tile))return false;
      const ids=new Set(action.tileIds);draft.racks[actor-1]=rack.filter(tile=>!ids.has(tile.id));draft.bag.push(...selected.map(tile=>({id:tile.id,face:tile.face})));shuffleInPlace(draft.bag,()=>nextStateRandom(draft));drawTiles(draft,actor,()=>nextStateRandom(draft),selected.length);draft.passes=0;draft.lastWords=['Tiles exchanged'];draft.lastScore=0;
    }else{
      draft.passes++;draft.lastWords=['Pass'];draft.lastScore=0;
      if(draft.passes>=4)finishTiles(draft,null);
    }
    if(!draft.over)draft.turn=3-actor;
    draft.ply++;
    if(!validTileState(draft))return false;
    Object.assign(state,draft);return true;
  }
  function validateTileViewAction(view,action,actor,index) {
    if(!validTileProjection(view,2)||view.over||actor!==view.role||actor!==view.turn||!action||typeof action!=='object'||Array.isArray(action))return false;
    if(action.type==='pass')return exactKeys(action,['type']);
    if(action.type==='exchange')return exactKeys(action,['type','tileIds'])&&Array.isArray(action.tileIds)&&action.tileIds.length>0&&action.tileIds.length<=view.rack.length&&view.bagCount>=action.tileIds.length&&new Set(action.tileIds).size===action.tileIds.length&&action.tileIds.every(id=>view.rack.some(tile=>tile.id===id));
    if(action.type!=='place'||!index)return false;
    const pseudo={schema:1,board:view.board,racks:[],scores:view.scores,turn:view.turn,passes:view.passes,ply:view.ply,over:view.over,winner:view.winner,lastWords:view.lastWords,lastScore:view.lastScore};pseudo.racks[actor-1]=view.rack;pseudo.racks[2-actor]=[];pseudo.bag=Array(view.bagCount).fill({id:0,face:'a'});
    // Only the acting rack and public board matter for move construction and word validation.
    if(!createPlacements(pseudo,actor,action))return false;
    const placements=createPlacements(pseudo,actor,action),words=formedWords(pseudo,placements,action.dir);if(!words||words.some(row=>!index.has(row.word)))return false;
    if(view.ply===0)return placements.some(item=>item.index===CENTER);
    const occupied=new Set(view.board.map((tile,i)=>tile?i:-1).filter(i=>i>=0));return placements.some(item=>[[1,0],[-1,0],[0,1],[0,-1]].some(([dr,dc])=>{const r=item.row+dr,c=item.col+dc;return r>=0&&r<15&&c>=0&&c<15&&occupied.has(r*15+c)}));
  }
  function simulateTileAction(state,action,actor,index,rng){const next=clone(state);return applyTileAction(next,action,actor,index,rng)?next:null;}
  function tileBotCandidateWords(index, limit=260) {
    if(!index||typeof index.wordsOfLength!=='function'||typeof index.has!=='function')return [];
    const maximum=Math.max(80,Math.min(420,Number.isSafeInteger(limit)?limit:260));
    const words=[],seen=new Set();
    const add=word=>{const value=typeof word==='string'?word.toLowerCase():'';if(value.length>=2&&value.length<=15&&!seen.has(value)&&index.has(value)&&words.length<maximum){seen.add(value);words.push(value);}};
    const preferred=['quiz','jazz','quartz','zoo','box','vex','fox','fuzzy','quick','extra','tax','wax','mix','jinx','vixen','maze','joke','zinc','zero','oxide','pixel','quest','vital','prize','craze'];
    for(const word of preferred)add(word);
    const lengths=Array.from({length:14},(_,i)=>i+2);
    const remaining=maximum-words.length,perLength=Math.max(1,Math.floor(remaining/lengths.length));
    for(const length of lengths){
      const pool=index.wordsOfLength(length,0)||[];
      if(!pool.length)continue;
      const take=Math.min(pool.length,perLength);
      for(let i=0;i<take&&words.length<maximum;i++){
        const indexAt=take===1?Math.floor((pool.length-1)/2):Math.floor(i*(pool.length-1)/(take-1));
        add(pool[indexAt]);
      }
    }
    return words;
  }
  function tileBotAction(state,index) {
    if(!validTileState(state)||state.over||state.turn!==2||!index)return null;
    const words=tileBotCandidateWords(index,260);
    let best=null,bestScore=-1;
    const maxWords=words.length;
    for(let wi=0;wi<maxWords;wi++){
      const word=words[wi];
      for(const dir of ['h','v']){
        const maxStart=15-word.length;
        for(let row=0;row<= (dir==='v'?maxStart:14);row++)for(let col=0;col<= (dir==='h'?maxStart:14);col++){
          if(state.ply===0){const coversCenter=dir==='h'?row===7&&col<=7&&col+word.length>7:col===7&&row<=7&&row+word.length>7;if(!coversCenter)continue;}
          const action={type:'place',word,row,col,dir};
          if(!tileActionLegal(state,action,2,index))continue;
          const placements=createPlacements(state,2,action),formed=formedWords(state,placements,dir),score=scoreFormedWords(state,placements,formed);
          const rackAfter=state.racks[1].filter(tile=>!placements.some(item=>item.tile.id===tile.id));
          const leaveBonus= rackAfter.filter(tile=>VOWELS.includes(tile.face)).length*1.5 - Math.abs(rackAfter.filter(tile=>!VOWELS.includes(tile.face)&&tile.face!=='?').length-3)*.65;
          const value=score+leaveBonus;
          if(value>bestScore){bestScore=value;best=action;}
        }
      }
    }
    if(best)return best;
    return state.bag.length>=Math.min(3,state.racks[1].length)?{type:'exchange',tileIds:state.racks[1].slice(0,Math.min(3,state.racks[1].length)).map(tile=>tile.id)}:{type:'pass'};
  }
  function mountTiles(root, api) {
    return loadLexicon().then(index => {
      let state=null,view=null,destroyed=false,botBusy=false,selectedCell=CENTER,selectedExchange=new Set();
      const rng=api.isOnline?api.privateRandom.bind(api):api.random.bind(api);
      const styles=`.lt-wrap{width:min(100%,980px);margin:0 auto;display:grid;gap:12px}.lt-score{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.lt-score>div{padding:8px;border-radius:11px;background:rgba(25,39,62,.78);border:1px solid rgba(163,188,220,.2);text-align:center}.lt-score strong{display:block;font-size:1.1rem}.lt-board{display:grid;grid-template-columns:repeat(15,minmax(0,1fr));gap:2px;width:min(100%,690px);margin:auto;padding:6px;border-radius:13px;background:#17283d;border:1px solid rgba(255,255,255,.14)}.lt-cell{min-width:0;aspect-ratio:1;padding:0;border-radius:3px;background:#31516a;border:1px solid rgba(255,255,255,.08);font-size:clamp(.45rem,1.3vw,.78rem);font-weight:900;color:#eaf4f5;display:grid;place-items:center;line-height:1}.lt-cell.empty{background:#23445b;color:#9eb4c2}.lt-cell.selected{outline:2px solid #fff0a6;outline-offset:-2px}.lt-cell.tw{background:#a84960}.lt-cell.dw{background:#b88a49}.lt-cell.tl{background:#356e9d}.lt-cell.dl{background:#438a84}.lt-cell.tile{background:#e8d9b8;color:#273040;border-color:#fff1cf;box-shadow:inset 0 -2px 0 rgba(68,45,24,.24)}.lt-rack{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}.lt-rack button{width:42px;height:48px;padding:3px;background:linear-gradient(145deg,#f4e4c4,#d6bd90);color:#293044;border:1px solid #fff0d3;position:relative;font-size:1.1rem}.lt-rack button small{position:absolute;right:4px;bottom:2px;font-size:.57rem}.lt-rack button.selected{outline:3px solid #62e6ed;transform:translateY(-3px)}.lt-entry{display:grid;grid-template-columns:minmax(0,1fr) 90px;gap:7px}.lt-entry input{text-transform:uppercase;letter-spacing:.12em}.lt-controls{display:flex;justify-content:center;flex-wrap:wrap;gap:7px}.lt-help{text-align:center;color:#aab8cf;font-size:.78rem;line-height:1.5}@media(max-width:620px){.lt-board{gap:1px;padding:3px}.lt-cell{font-size:clamp(.35rem,1.8vw,.58rem);border-radius:2px}.lt-rack button{width:36px;height:43px}.lt-score>div{padding:6px 3px}.lt-entry{grid-template-columns:minmax(0,1fr) 78px}}`;
      addStyle(root,'tiles',styles);
      const wrap=make('div','lt-wrap');root.append(wrap);const score=make('div','lt-score');wrap.append(score);const status=make('div','lt-help');wrap.append(status);const board=make('div','lt-board');board.setAttribute('role','grid');board.setAttribute('aria-label','15 by 15 crossword tile board');wrap.append(board);const rack=make('div','lt-rack');wrap.append(rack);const entry=make('div','lt-entry');const wordInput=make('input');wordInput.maxLength=15;wordInput.placeholder='Type the full word';const dir=make('select');dir.setAttribute('aria-label','Word direction');[['h','Across'],['v','Down']].forEach(([value,label])=>{const opt=make('option','',label);opt.value=value;dir.append(opt)});entry.append(wordInput,dir);wrap.append(entry);const controls=make('div','lt-controls');wrap.append(controls);const help=make('div','lt-help','Tap a starting square, type a word that runs through matching letters, then place it. New words must connect to the crossword.');wrap.append(help);
      const cells=[];
      function display(){return api.isOnline&&api.role===2?view:state}
      function currentRack(d){if(!d)return[];if(api.isOnline)return api.role===2?d.rack:state.racks[0];if(api.isBot)return state.racks[0];return state.racks[d.turn-1]||[]}
      function render(){const d=display();score.replaceChildren();if(!d){status.textContent='Waiting for the host to deal the tiles…';return}
        score.append(...[make('div','','Player 1'),make('div','','Player 2'),make('div','','Bag')]);score.children[0].append(make('strong','',String(d.scores[0])));score.children[1].append(make('strong','',String(d.scores[1])));score.children[2].append(make('strong','',String(api.isOnline&&api.role===2?d.bagCount:state.bag.length)));
        if(!cells.length){for(let i=0;i<225;i++){const b=button('', 'lt-cell',()=>{selectedCell=i;renderBoard(d)});b.setAttribute('role','gridcell');b.setAttribute('aria-label',`Row ${Math.floor(i/15)+1}, column ${i%15+1}`);cells.push(b);board.append(b)}}
        renderBoard(d);rack.replaceChildren();const myRack=currentRack(d);myRack.forEach(tile=>{const b=button(tile.face==='?'?'☆':tile.face.toUpperCase(),'lt-rack-tile',()=>{},false);b.setAttribute('aria-label',`${tile.face==='?'?'Blank':tile.face.toUpperCase()} tile, ${tilePoints(tile)} points`);b.append(make('small','',String(tilePoints(tile))));if(selectedExchange.has(tile.id))b.classList.add('selected');b.onclick=()=>{if(api.isOnline||api.isBot)return;selectedExchange.has(tile.id)?selectedExchange.delete(tile.id):selectedExchange.add(tile.id);render()};rack.append(b)});
        const turn=d.turn;status.textContent=d.over?`Match complete · ${d.winner===0?'Tie game':`Player ${d.winner} wins`} · ${d.scores[0]}-${d.scores[1]}.`:`Player ${turn} to play · ${d.turn===1?'P1':'P2'} rack shown · ${d.bagCount} tiles in the bag · Last: ${d.lastWords.join(', ')||'-'} (+${d.lastScore})`;
        controls.replaceChildren();const canAct=!d.over&&(api.isOnline?api.role===turn:api.isBot?turn===1:true);
        controls.append(button('Place word','primary',()=>submitWord(d),!canAct));controls.append(button('Exchange selected','ghost-btn',()=>{const ids=[...selectedExchange];api.dispatch({type:'exchange',tileIds:ids},actorFor(api,turn));selectedExchange.clear();},!canAct||!selectedExchange.size||d.bagCount<selectedExchange.size));controls.append(button('Pass','ghost-btn',()=>api.dispatch({type:'pass'},actorFor(api,turn)),!canAct));
        wordInput.disabled=!canAct;dir.disabled=!canAct;
      }
      function renderBoard(d){if(!d)return;for(let i=0;i<225;i++){const b=cells[i],tile=d.board[i],premium=PREMIUM.get(i);b.classList.remove('empty','selected','tw','dw','tl','dl','tile');if(tile){b.textContent=tile.letter.toUpperCase();b.classList.add('tile');b.title=`${tile.letter.toUpperCase()} · ${tilePoints({face:tile.face})} points · Player ${tile.owner}`;}else{b.textContent=premium?.code||'·';b.classList.add('empty');if(premium)b.classList.add(premium.points.toLowerCase());b.title=`Row ${Math.floor(i/15)+1}, column ${i%15+1}${premium?` · ${premium.points}`:''}`;}if(i===selectedCell)b.classList.add('selected');b.disabled=d.over||(api.isOnline&&api.role!==d.turn)||(api.isBot&&d.turn===2);}}
      function submitWord(d){const text=normalize(wordInput.value);if(!text){status.textContent='Type a word first.';return}const row=Math.floor(selectedCell/15),col=selectedCell%15;const action={type:'place',word:text,row,col,dir:dir.value};api.dispatch(action,actorFor(api,d.turn));wordInput.value='';}
      function installFull(s){if(!validTileState(s))return false;state=clone(s);view=null;render();if(state.over)api.finish(state.winner);else botStep();return true}
      function installView(s,role){if(role!==2||!validTileProjection(s,2))return false;view=clone(s);render();if(view.over)api.finish(view.winner);return true}
      if(api.isOnline&&api.role===2){api.onAction(()=>false);api.setSnapshot(()=>view?clone(view):null,s=>installView(s,2));}
      else {state=makeTilesState(rng,api.firstPlayer);api.onAction((action,actor)=>{if(!applyTileAction(state,action,actor,index,rng))return false;selectedExchange.clear();render();if(state.over)api.finish(state.winner);else botStep();return true});api.setSnapshot(()=>clone(state),installFull)}
      api.setNetworkState(role=>api.isOnline&&api.role===2?(view?clone(view):null):tileView(state,role),(snapshot,role)=>installView(snapshot,role));
      api.setNetworkActions((action,actor,recipient)=>{
        if(recipient===1)return api.isOnline&&api.role===2&&validateTileViewAction(view,action,actor,index)?clone(action):null;
        if(recipient!==2||!state)return null;
        const next=simulateTileAction(state,action,actor,index,()=>rng());if(!next)return null;const projected=tileView(next,2);return projected?{type:'lexicon-tiles-state',actor,basePly:state.ply,state:projected}:null;
      },(packet,actor,recipient)=>recipient===2&&!!packet&&exactKeys(packet,['type','actor','basePly','state'])&&packet.type==='lexicon-tiles-state'&&packet.actor===actor&&packet.basePly===view?.ply&&packet.state?.ply===view.ply+1&&installView(packet.state,2));
      function botStep(){if(!api.isBot||!state||state.over||state.turn!==2||botBusy)return;botBusy=true;delayed(api,()=>{botBusy=false;if(destroyed||!state||state.over||state.turn!==2)return;const action=tileBotAction(state,index);if(action)api.botMove(action);});}
      render();botStep();return()=>{destroyed=true};
    });
  }

  /* ----------------------------------------------------------------------- */
  /* WORD HUNT - Boggle-style shared grid, alternating timed-feel turns.     */
  /* ----------------------------------------------------------------------- */
  const HUNT_TURNS_PER_PLAYER=6;
  const HUNT_COOP_TURN_LIMIT=18,HUNT_COOP_TARGET=45,HUNT_COOP_PASS_LIMIT=3;
  const LETTER_BAG='eeeeeeeeaaaaaaaaiiiiiiiooooooonnnnnnrrrrrrttttttsssslllluuuuddddgggbbccmmppffhhvvwwyykjxqz';
  function makeHuntState(rng,firstPlayer=1){if(typeof rng!=='function'||![1,2].includes(firstPlayer))return null;const letters=[];for(let i=0;i<16;i++){const face=LETTER_BAG[Math.floor(Math.max(0,Math.min(.999999999,rng()))*LETTER_BAG.length)];letters.push(face);}return{schema:1,letters,turn:firstPlayer,scores:[0,0],turns:[0,0],used:[],passStreak:0,ply:0,over:false,winner:null,lastWord:null,lastPath:[]};}
  function makeHuntCoopState(rng,firstPlayer=1){if(typeof rng!=='function'||![1,2].includes(firstPlayer))return null;const letters=[];for(let i=0;i<16;i++){const face=LETTER_BAG[Math.floor(Math.max(0,Math.min(.999999999,rng()))*LETTER_BAG.length)];letters.push(face);}return{schema:1,mode:'coop',letters,turn:firstPlayer,score:0,turns:0,used:[],passStreak:0,ply:0,over:false,winner:null,lastWord:null,lastPath:[]};}
  function huntWordForPath(letters,path){if(!Array.isArray(letters)||letters.length!==16||!Array.isArray(path)||path.length<3||path.length>9)return null;const seen=new Set();for(let i=0;i<path.length;i++){const index=path[i];if(!Number.isInteger(index)||index<0||index>=16||seen.has(index)||!/^[a-z]$/.test(letters[index]))return null;if(i){const before=path[i-1],dr=Math.abs(Math.floor(index/4)-Math.floor(before/4)),dc=Math.abs(index%4-before%4);if(Math.max(dr,dc)!==1)return null;}seen.add(index);}return path.map(index=>letters[index]).join('');}
  function huntPath(letters,word){const target=normalize(word);if(target.length<3||target.length>9||target!==word.toLowerCase())return null;const neighbors=[];for(let i=0;i<16;i++){const row=Math.floor(i/4),col=i%4,list=[];for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){if(!dr&&!dc)continue;const r=row+dr,c=col+dc;if(r>=0&&r<4&&c>=0&&c<4)list.push(r*4+c);}neighbors.push(list);}const visit=(pos,offset,mask,path)=>{if(letters[pos]!==target[offset])return null;if(offset===target.length-1)return path.concat(pos);const nextMask=mask|(1<<pos);for(const n of neighbors[pos])if(!(nextMask&(1<<n))){const found=visit(n,offset+1,nextMask,path.concat(pos));if(found)return found;}return null;};for(let i=0;i<16;i++){const found=visit(i,0,0,[]);if(found)return found;}return null;}
  function huntPoints(word){return word.length<=3?1:word.length===4?2:word.length===5?4:word.length===6?6:word.length===7?9:12;}
  function validHuntState(state){if(!exactKeys(state,['schema','letters','turn','scores','turns','used','passStreak','ply','over','winner','lastWord','lastPath'])||state.schema!==1||!Array.isArray(state.letters)||state.letters.length!==16||!state.letters.every(letter=>/^[a-z]$/.test(letter))||![1,2].includes(state.turn)||!Array.isArray(state.scores)||state.scores.length!==2||!state.scores.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=10000)||!Array.isArray(state.turns)||state.turns.length!==2||!state.turns.every(n=>Number.isInteger(n)&&n>=0&&n<=HUNT_TURNS_PER_PLAYER)||!Array.isArray(state.used)||state.used.length>12||new Set(state.used).size!==state.used.length||!state.used.every(word=>/^[a-z]{3,9}$/.test(word))||!Number.isInteger(state.passStreak)||state.passStreak<0||state.passStreak>2||!Number.isSafeInteger(state.ply)||state.ply<0||state.ply>12||typeof state.over!=='boolean'||(state.winner!==null&&![0,1,2].includes(state.winner))||(state.lastWord!==null&&!/^[a-z]{3,9}$/.test(state.lastWord))||!Array.isArray(state.lastPath)||state.lastPath.length>9||!state.lastPath.every(i=>Number.isInteger(i)&&i>=0&&i<16))return false;const totalTurns=state.turns[0]+state.turns[1],endedByTurns=state.turns.every(n=>n===HUNT_TURNS_PER_PLAYER),endedByPasses=state.passStreak===2;if(state.ply!==totalTurns||state.used.length>state.ply||state.over!==(endedByTurns||endedByPasses))return false;if(state.passStreak>state.turns-state.used.length)return false;if(state.lastWord===null){if(state.lastPath.length)return false;}else if(state.passStreak!==0||state.lastPath.length!==state.lastWord.length||!state.used.includes(state.lastWord)||huntWordForPath(state.letters,state.lastPath)!==state.lastWord)return false;const expectedWinner=state.scores[0]===state.scores[1]?0:state.scores[0]>state.scores[1]?1:2;return state.over?state.winner===expectedWinner:state.winner===null;}
  function applyHuntAction(state,action,actor,index){if(!validHuntState(state)||state.over||actor!==state.turn||!action||typeof action!=='object'||Array.isArray(action))return false;const draft=clone(state);if(action.type==='word'){if(!exactKeys(action,['type','word'])||typeof action.word!=='string')return false;const word=normalize(action.word);if(word!==action.word.toLowerCase()||word.length<3||word.length>9||draft.used.includes(word)||!index.has(word))return false;const path=huntPath(draft.letters,word);if(!path)return false;draft.used.push(word);draft.scores[actor-1]+=huntPoints(word);draft.lastWord=word;draft.lastPath=path;draft.passStreak=0;}
    else if(action.type==='pass'){if(!exactKeys(action,['type']))return false;draft.lastWord=null;draft.lastPath=[];draft.passStreak++;}
    else return false;
    draft.turns[actor-1]++;draft.ply++;if(draft.passStreak>=2||draft.turns.every(n=>n>=HUNT_TURNS_PER_PLAYER)){draft.over=true;draft.winner=draft.scores[0]===draft.scores[1]?0:draft.scores[0]>draft.scores[1]?1:2;}else draft.turn=3-actor;
    if(!validHuntState(draft))return false;Object.assign(state,draft);return true;}
  function validHuntCoopState(state){if(!exactKeys(state,['schema','mode','letters','turn','score','turns','used','passStreak','ply','over','winner','lastWord','lastPath'])||state.schema!==1||state.mode!=='coop'||!Array.isArray(state.letters)||state.letters.length!==16||!state.letters.every(letter=>/^[a-z]$/.test(letter))||![1,2].includes(state.turn)||!Number.isSafeInteger(state.score)||state.score<0||state.score>HUNT_COOP_TURN_LIMIT*12||!Number.isInteger(state.turns)||state.turns<0||state.turns>HUNT_COOP_TURN_LIMIT||!Array.isArray(state.used)||state.used.length>HUNT_COOP_TURN_LIMIT||state.used.length>state.turns||new Set(state.used).size!==state.used.length||!state.used.every(word=>/^[a-z]{3,9}$/.test(word))||!Number.isInteger(state.passStreak)||state.passStreak<0||state.passStreak>HUNT_COOP_PASS_LIMIT||!Number.isSafeInteger(state.ply)||state.ply!==state.turns||typeof state.over!=='boolean'||(state.winner!==null&&![0,2].includes(state.winner))||(state.lastWord!==null&&!/^[a-z]{3,9}$/.test(state.lastWord))||!Array.isArray(state.lastPath)||state.lastPath.length>9||!state.lastPath.every(i=>Number.isInteger(i)&&i>=0&&i<16))return false;const ended=state.score>=HUNT_COOP_TARGET||state.turns===HUNT_COOP_TURN_LIMIT||state.passStreak===HUNT_COOP_PASS_LIMIT;if(state.over!==ended)return false;if(state.passStreak>state.turns-state.used.length)return false;if(state.lastWord===null){if(state.lastPath.length)return false;}else if(state.passStreak!==0||state.lastPath.length!==state.lastWord.length||!state.used.includes(state.lastWord)||huntWordForPath(state.letters,state.lastPath)!==state.lastWord)return false;const expectedWinner=state.score>=HUNT_COOP_TARGET?0:2;return state.over?state.winner===expectedWinner:state.winner===null;}
  function applyHuntCoopAction(state,action,actor,index){if(!validHuntCoopState(state)||state.over||actor!==state.turn||!action||typeof action!=='object'||Array.isArray(action))return false;const draft=clone(state);if(action.type==='word'){if(!exactKeys(action,['type','word'])||typeof action.word!=='string')return false;const word=normalize(action.word);if(word!==action.word.toLowerCase()||word.length<3||word.length>9||draft.used.includes(word)||!index.has(word))return false;const path=huntPath(draft.letters,word);if(!path)return false;draft.used.push(word);draft.score+=huntPoints(word);draft.lastWord=word;draft.lastPath=path;draft.passStreak=0;}else if(action.type==='pass'){if(!exactKeys(action,['type']))return false;draft.lastWord=null;draft.lastPath=[];draft.passStreak++;}else return false;draft.turns++;draft.ply++;draft.turn=3-actor;if(draft.score>=HUNT_COOP_TARGET||draft.turns>=HUNT_COOP_TURN_LIMIT||draft.passStreak>=HUNT_COOP_PASS_LIMIT){draft.over=true;draft.winner=draft.score>=HUNT_COOP_TARGET?0:2;}if(!validHuntCoopState(draft))return false;Object.assign(state,draft);return true;}
  function bestHuntWord(letters,usedWords,index,tools){let best=null,bestPoints=0;const used=new Set(usedWords);function dfs(pos,prefix,mask){if(!used.has(prefix)&&prefix.length>=3&&index.has(prefix)){const points=huntPoints(prefix);if(points>bestPoints){best=prefix;bestPoints=points;}}if(prefix.length>=9)return;const suggestion=tools.suggest(prefix,1);if(!suggestion.length)return;const row=Math.floor(pos/4),col=pos%4;for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){if(!dr&&!dc)continue;const r=row+dr,c=col+dc;if(r<0||r>=4||c<0||c>=4)continue;const next=r*4+c;if(mask&(1<<next))continue;dfs(next,prefix+letters[next],mask|(1<<next));}}for(let i=0;i<16;i++)dfs(i,letters[i],1<<i);return best;}
  function huntBotAction(state,index,tools){if(!validHuntState(state)||state.over||state.turn!==2)return null;const best=bestHuntWord(state.letters,state.used,index,tools);return best?{type:'word',word:best}:{type:'pass'};}
  function huntCoopBotAction(state,index,tools){if(!validHuntCoopState(state)||state.over||state.turn!==2)return null;const best=bestHuntWord(state.letters,state.used,index,tools);return best?{type:'word',word:best}:{type:'pass'};}
  function mountHunt(root,api,cooperative=false){return loadLexicon().then(async index=>{
      let state=null,destroyed=false,botBusy=false;const tools=global.CURIOID_WORD_INTELLIGENCE;
      const styles=`.wh-wrap{width:min(100%,650px);margin:auto;display:grid;gap:12px}.wh-score{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.wh-score>div{padding:8px;border:1px solid rgba(163,188,220,.2);border-radius:11px;background:rgba(25,39,62,.78);text-align:center}.wh-score strong{display:block;font-size:1.25rem}.wh-board{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;width:min(100%,430px);margin:auto;padding:12px;border:1px solid rgba(98,230,237,.25);border-radius:18px;background:linear-gradient(145deg,#142c40,#0c1729);box-shadow:0 12px 30px rgba(0,0,0,.22)}.wh-cell{aspect-ratio:1;display:grid;place-items:center;padding:0;border-radius:12px;background:linear-gradient(145deg,#f2e7cb,#cab68f);color:#243244;border:2px solid #fff0d2;font-size:clamp(1.5rem,5vw,2.2rem);font-weight:950;box-shadow:inset 0 -4px 0 rgba(85,57,28,.15)}.wh-cell.used{outline:3px solid #62e6ed;outline-offset:1px}.wh-cell.selected{background:linear-gradient(145deg,#8ff0e6,#62b8c8);border-color:#fff;color:#10243a;transform:translateY(-2px)}.wh-cell:disabled{opacity:.62;cursor:not-allowed}.wh-input{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px}.wh-input input{text-transform:uppercase;letter-spacing:.1em}.wh-help{text-align:center;color:#aab8cf;font-size:.78rem;line-height:1.5}@media(max-width:420px){.wh-board{gap:5px;padding:8px}.wh-cell{border-radius:8px}}`;
      addStyle(root,'hunt',styles);const wrap=make('div','wh-wrap');root.append(wrap);const score=make('div','wh-score');wrap.append(score);const status=make('div','wh-help');wrap.append(status);const board=make('div','wh-board');board.setAttribute('role','grid');board.setAttribute('aria-label','Four by four word hunt grid');wrap.append(board);const cells=[],selectedPath=[];const pathLabel=make('div','wh-help','Tap neighboring letters to build a word.');wrap.append(pathLabel);const inputRow=make('div','wh-input');const input=make('input');input.placeholder='Or type a word to check';input.maxLength=9;const updatePath=()=>{for(let i=0;i<16;i++){cells[i].classList.toggle('selected',selectedPath.includes(i));cells[i].setAttribute('aria-pressed',selectedPath.includes(i)?'true':'false');}const word=huntWordForPath(state?.letters,selectedPath);pathLabel.textContent=word?`Your path: ${word.toUpperCase()} · ${selectedPath.length} letters`:'Tap neighboring letters to build a word. You cannot reuse a tile.';};
      for(let i=0;i<16;i++){const b=make('button','wh-cell');b.type='button';b.setAttribute('role','gridcell');b.setAttribute('aria-label',`Row ${Math.floor(i/4)+1}, column ${i%4+1}`);b.addEventListener('click',()=>{if(!state||state.over||!(api.isOnline?api.role===state.turn:api.isBot?state.turn===1:true))return;if(selectedPath[selectedPath.length-1]===i)selectedPath.pop();else if(selectedPath.includes(i))return;else if(selectedPath.length>=9)return;else if(selectedPath.length){const prev=selectedPath[selectedPath.length-1],dr=Math.abs(Math.floor(i/4)-Math.floor(prev/4)),dc=Math.abs(i%4-prev%4);if(Math.max(dr,dc)!==1){pathLabel.textContent='That tile is not next to the previous one. Choose a neighboring tile.';return;}selectedPath.push(i);}else selectedPath.push(i);const word=huntWordForPath(state.letters,selectedPath);if(word)input.value=word;else input.value='';updatePath();});cells.push(b);board.append(b)}
      const submit=button('Claim word','primary',()=>{if(!state)return;const word=normalize(input.value);if(!word){pathLabel.textContent='Build a path or type a word first.';return;}api.dispatch({type:'word',word},actorFor(api,state.turn));input.value='';selectedPath.length=0;updatePath();});inputRow.append(input,submit);wrap.append(inputRow);input.addEventListener('input',()=>{selectedPath.length=0;updatePath();});const controls=make('div','wf-actions');wrap.append(controls);const history=make('div','wh-help');wrap.append(history);
      function render(){if(!state)return;score.replaceChildren();if(cooperative){score.append(...[make('div','','Team score'),make('div','','Goal'),make('div','','Turns left')]);score.children[0].append(make('strong','',String(state.score)));score.children[1].append(make('strong','',String(HUNT_COOP_TARGET)));score.children[2].append(make('strong','',String(HUNT_COOP_TURN_LIMIT-state.turns)));}else{score.append(...[make('div','','Player 1'),make('div','','Player 2'),make('div','','Turns')]);score.children[0].append(make('strong','',String(state.scores[0])));score.children[1].append(make('strong','',String(state.scores[1])));score.children[2].append(make('strong','',`${state.turns[0]}-${state.turns[1]}`));}for(let i=0;i<16;i++){cells[i].textContent=state.letters[i].toUpperCase();cells[i].classList.toggle('used',state.lastPath.includes(i));cells[i].disabled=state.over||(api.isOnline?api.role!==state.turn:api.isBot?state.turn!==1:false);}const ownTurn=!state.over&&(api.isOnline?api.role===state.turn:api.isBot?state.turn===1:true);status.textContent=cooperative?(state.over?(state.winner===0?`Team goal reached: ${state.score} points in ${state.turns} turns.`:`Challenge ended: ${state.score}/${HUNT_COOP_TARGET} points after ${state.turns} turns.`):`Player ${state.turn} · Shared team score ${state.score}/${HUNT_COOP_TARGET} · ${HUNT_COOP_TURN_LIMIT-state.turns} turns remain. Find a connected word of 3-9 letters.`):(state.over?`Final score ${state.scores[0]}-${state.scores[1]} · ${state.winner===0?'Tie game':`Player ${state.winner} wins`}.`:`Player ${state.turn} · ${state.turns[state.turn-1]} of ${HUNT_TURNS_PER_PLAYER} turns used · Find a connected word of 3-9 letters.`);input.disabled=!ownTurn;submit.disabled=!ownTurn;controls.replaceChildren(button('Undo tile','ghost-btn',()=>{selectedPath.pop();input.value=huntWordForPath(state.letters,selectedPath)||'';updatePath()},!ownTurn||!selectedPath.length),button('Clear path','ghost-btn',()=>{selectedPath.length=0;input.value='';updatePath()},!ownTurn||!selectedPath.length),button('Pass','ghost-btn',()=>api.dispatch({type:'pass'},actorFor(api,state.turn)),!ownTurn));history.textContent=`Used: ${state.used.join(' · ')||'none yet'}${state.lastWord?` · Last: ${state.lastWord.toUpperCase()} (+${huntPoints(state.lastWord)})`:''}`;updatePath();}
      function botStep(){if(!api.isBot||!state||state.over||state.turn!==2||botBusy)return;botBusy=true;delayed(api,()=>{botBusy=false;if(destroyed||!state||state.over||state.turn!==2)return;const action=cooperative?huntCoopBotAction(state,index,tools):huntBotAction(state,index,tools);if(action)api.botMove(action)});}
      state=cooperative?makeHuntCoopState(api.random.bind(api),api.firstPlayer):makeHuntState(api.random.bind(api),api.firstPlayer);api.onAction((action,actor)=>{const accepted=cooperative?applyHuntCoopAction(state,action,actor,index):applyHuntAction(state,action,actor,index);if(!accepted)return false;render();if(state.over)api.finish(state.winner);else botStep();return true});api.setSnapshot(()=>clone(state),snapshot=>{const valid=cooperative?validHuntCoopState(snapshot):validHuntState(snapshot);if(!valid)return false;state=clone(snapshot);render();if(state.over)api.finish(state.winner);else botStep();return true});render();botStep();return()=>{destroyed=true};
    });}

  global.DUO_WORD_GAMES = freezePublic({
    'word-fortune': freezePublic({ mount: mountFortune }),
    'lexicon-tiles': freezePublic({ mount: mountTiles }),
    'word-hunt': freezePublic({ mount: mountHunt, modeMounts: freezePublic({coop:(root,api)=>mountHunt(root,api,true)}) })
  });
  global.DUO_WORD_RULES = freezePublic({
    PHRASES, WHEEL, WHEEL_TOTAL_ROUNDS, WHEEL_VOWEL_COST, bestPhraseGuess, tileBotCandidateWords,
    choosePhrase, makeFortuneState, phrasePattern, fortuneView, validFortuneProjection, validFortuneState, fortuneActionLegal, applyFortuneAction, fortuneActionForView, fortuneBotAction,
    BOARD_SIZE, CENTER, RACK_SIZE, TILE_DISTRIBUTION, LETTER_VALUES, ALL_TILES, makeTilesState, createPlacements, formedWords, scoreFormedWords, validTileState, validTileProjection, tileView, tileActionLegal, applyTileAction, validateTileViewAction, simulateTileAction, tileBotAction,
    HUNT_TURNS_PER_PLAYER, HUNT_COOP_TURN_LIMIT, HUNT_COOP_TARGET, HUNT_COOP_PASS_LIMIT, PREMIUM, makeHuntState, makeHuntCoopState, huntPath, huntWordForPath, huntPoints, validHuntState, validHuntCoopState, applyHuntAction, applyHuntCoopAction, huntBotAction, huntCoopBotAction
  });
})(window);
