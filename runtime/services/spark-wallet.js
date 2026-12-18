/* CURIOID site Sparks wallet. Spark Palace uses a separate House Chips ledger below.
   Local-first reward ledger. Web Locks serialize writes across same-origin tabs.
   Both are convenience/game economies, not financial or anti-cheat systems. */
(() => {
  'use strict';
  const KEY = 'curioid-spark-wallet-v1';
  const PROFILE_KEY = 'curioid-spark-palace-profile-v1';
  const PALACE_WALLET_KEY = 'curioid-spark-palace-bankroll-v1';
  const PALACE_WALLET_LOCK = 'curioid:spark-palace-wallet:v1';
  const PALACE_STARTING_CHIPS = 1000;
  const PALACE_REFILL_CHIPS = 1000;
  const PALACE_REFILL_THRESHOLD = 50;
  const PALACE_RUN_KEY = 'curioid-spark-palace-run-v1';
  const PALACE_RUN_LOCK = 'curioid:spark-palace-run:v1';
  const LOCK = 'curioid:spark-wallet:v1';
  const MAX_BALANCE = 9000000000000000;
  const MAX_RECORDS = 2000;
  const ACTIVITY_DAILY_CAP = 80;
  const DAILY_SPARK_REWARD = 60;
  const MAX_GAME_MULTIPLIER = 4000;
  const VALID_CATEGORIES = new Set(['operating-systems','strange-archives','web-experiments','tiny-games','digital-art','sound-motion','creative-tools']);
  const VALID_PROJECTS = new Set(['duo','spark-palace','chroma-loom','vanta-deck','dark-looper','devtoys','gravity-garden','pattern-engine','impossible-objects','pixel-weather','dream-index','umbra-os','chromatic-fossils','organic-errors','afterimage-studio','faultline-portrait','velvet-weather','curioids','pocket-universe','one-button-ritual','last-corridor','borrowed-gravity','room-remembers','echonoise-os','frequency-garden','motion-residue','listening-room','orbit-choir','museum-almost','dead-interface','unbuilt-tomorrow','missing-minutes','unreturned-doors','color-alchemist','type-foundry','idea-tumbler','texture-press','sprite-sheet-studio','vector-mark-studio','layout-composer','palette-extractor','gradient-atlas','contact-sheet','pixel-sort-lab','shape-composer','icon-set-studio','pendulum-choir','strata-loom','negative-space','unreliable-lift','moth-census','tide-signal','atlas-unclaimed','print-room','poster-press','food-alchemy','aether-os','oddity-lab','aura-synthesis','kineta-hyperion','hypnograft']);
  const MILESTONE_REWARDS = Object.freeze({
    actions: {10:2,25:3,50:5,100:8,250:12},
    creates: {1:4,3:5,5:7,10:10,25:15},
    exports: {1:3,3:5,8:8}, imports: {1:2,3:4}, forms: {1:2,3:4},
    canvas: {1:2,3:4}, searches: {5:2,20:4}
  });
  const subscribers = new Set();
  const PROFILE_DEFAULTS = Object.freeze({
    soundOn: false, soundPreferenceSet: false, perfMode: 'high', motionOn: true, bet: 1,
    stats: { wagered: 0, returned: 0, wagers: 0 }
  });
  const clone = value => JSON.parse(JSON.stringify(value));
  function validRewardRecord(id, amount, type) {
    if (type === 'project') return amount === 3 && id.startsWith('project:') && VALID_PROJECTS.has(id.slice(8));
    if (type === 'category') return amount === 4 && id.startsWith('category:') && VALID_CATEGORIES.has(id.slice(9));
    if (type === 'daily-spark') return amount === DAILY_SPARK_REWARD && /^daily-spark:\d{4}-\d{2}-\d{2}$/.test(id);
    if (type === 'milestone') {
      const match = /^milestone:([a-z]+):(\d+)$/.exec(id);
      if (!match) return false;
      return MILESTONE_REWARDS[match[1]]?.[Number(match[2])] === amount;
    }
    return false;
  }
  const dateKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  const empty = () => ({
    version: 1, balance: 0, earned: 0, spent: 0, gameReturned: 0,
    daily: { date: dateKey(), activityEarned: 0, dailySparkEarned: 0 },
    claims: [], queued: [], gameOps: []
  });
  function normalize(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || value.version !== 1) return null;
    const integer = number => Number.isSafeInteger(number) && number >= 0;
    if (![value.balance, value.earned, value.spent, value.gameReturned].every(integer) || value.balance > MAX_BALANCE) return null;
    if (!value.daily || typeof value.daily !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(value.daily.date) || !integer(value.daily.activityEarned) || value.daily.activityEarned > ACTIVITY_DAILY_CAP || !integer(value.daily.dailySparkEarned) || value.daily.dailySparkEarned > DAILY_SPARK_REWARD) return null;
    if (!Array.isArray(value.claims) || value.claims.length > MAX_RECORDS || !Array.isArray(value.queued) || value.queued.length > MAX_RECORDS || !Array.isArray(value.gameOps) || value.gameOps.length > MAX_RECORDS) return null;
    const claims = [];
    const seenClaims = new Set();
    for (const item of value.claims) {
      if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !/^[a-z0-9:_-]{1,120}$/i.test(item.id) || !integer(item.amount) || typeof item.type !== 'string' || !/^(project|category|milestone|daily-spark)$/.test(item.type)) return null;
      if (!validRewardRecord(item.id, item.amount, item.type)) return null;
      if (seenClaims.has(item.id)) return null;
      seenClaims.add(item.id); claims.push({ id: item.id, amount: item.amount, type: item.type, at: Number.isSafeInteger(item.at) ? item.at : 0 });
    }
    const queued = [];
    const seenQueued = new Set();
    for (const item of value.queued) {
      if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !/^[a-z0-9:_-]{1,120}$/i.test(item.id) || !integer(item.amount) || item.amount < 1 || item.amount > 100 || !/^(project|category|milestone)$/.test(item.type) || !validRewardRecord(item.id, item.amount, item.type)) return null;
      if (seenQueued.has(item.id) || seenClaims.has(item.id)) return null;
      seenQueued.add(item.id); queued.push({ id: item.id, amount: item.amount, type: item.type });
    }
    const gameOps = [];
    const seenOps = new Set();
    for (const item of value.gameOps) {
      if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !/^[A-Za-z0-9:_-]{8,100}$/.test(item.id) || !Number.isSafeInteger(item.delta) || item.delta === 0 || typeof item.ok !== 'boolean') return null;
      if (seenOps.has(item.id)) return null;
      seenOps.add(item.id); gameOps.push({ id: item.id, delta: item.delta, ok: item.ok });
    }
    return {
      version: 1, balance: value.balance, earned: value.earned, spent: value.spent, gameReturned: value.gameReturned,
      daily: { date: value.daily.date, activityEarned: value.daily.activityEarned, dailySparkEarned: value.daily.dailySparkEarned },
      claims, queued, gameOps
    };
  }
  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw === null) return { ok: true, state: empty(), fresh: true };
      if (typeof raw !== 'string' || raw.length > 262144) return { ok: false, reason: 'oversized' };
      const parsed = normalize(JSON.parse(raw));
      return parsed ? { ok: true, state: parsed, fresh: false } : { ok: false, reason: 'corrupt' };
    } catch (_) { return { ok: false, reason: 'unavailable' }; }
  }
  function today(state) {
    const key = dateKey();
    if (state.daily.date !== key) { state.daily = { date: key, activityEarned: 0, dailySparkEarned: 0 }; return true; }
    return false;
  }
  function drainQueued(state) {
    let changed = false;
    while (state.queued.length && state.claims.length < MAX_RECORDS) {
      const item = state.queued[0];
      if (state.daily.activityEarned + item.amount > ACTIVITY_DAILY_CAP || state.balance + item.amount > MAX_BALANCE) break;
      state.queued.shift();
      state.balance += item.amount;
      state.earned = Math.min(Number.MAX_SAFE_INTEGER, state.earned + item.amount);
      state.daily.activityEarned += item.amount;
      state.claims.push({ id: item.id, amount: item.amount, type: item.type, at: Date.now() });
      changed = true;
    }
    return changed;
  }
  function serialize(state) {
    const raw = JSON.stringify(state);
    if (raw.length > 262144) throw new Error('The Sparks ledger reached its storage limit.');
    localStorage.setItem(KEY, raw);
    if (localStorage.getItem(KEY) !== raw) throw new Error('The Sparks ledger could not be verified after saving.');
  }
  async function withLock(action) {
    const locks = navigator?.locks;
    if (!locks || typeof locks.request !== 'function') return { ok: false, reason: 'Web Locks are unavailable; wallet changes are paused to avoid cross-tab reward duplication.' };
    try {
      return await locks.request(LOCK, { mode: 'exclusive' }, async () => {
        const loaded = read();
        if (!loaded.ok) return { ok: false, reason: 'The existing Sparks ledger is unreadable. It was left untouched.' };
        const state = loaded.state;
        const rolled = today(state);
        const drained = drainQueued(state);
        const result = await action(state);
        if (!result?.write && !rolled && !drained) return result || { ok: false, reason: 'No wallet change was made.' };
        try { serialize(state); }
        catch (error) {
          const observed = read();
          if (!observed.ok || JSON.stringify(observed.state) !== JSON.stringify(state)) return { ok: false, reason: String(error?.message || error).slice(0, 180) };
        }
        return { ...(result || {}), ok: result?.ok !== false, balance: state.balance, snapshot: snapshotFrom(state) };
      });
    } catch (_) { return { ok: false, reason: 'The wallet could not coordinate a safe save. Please retry.' }; }
  }
  function snapshotFrom(state) {
    const currentDate = dateKey();
    const daily = state.daily.date === currentDate ? state.daily : { date: currentDate, activityEarned: 0, dailySparkEarned: 0 };
    return Object.freeze({
      balance: state.balance, earned: state.earned, spent: state.spent, gameReturned: state.gameReturned,
      activityEarnedToday: daily.activityEarned, dailySparkEarnedToday: daily.dailySparkEarned,
      pendingRewards: state.queued.length,
      activityDailyCap: ACTIVITY_DAILY_CAP, dailySparkReward: DAILY_SPARK_REWARD
    });
  }
  function snapshot() {
    const loaded = read();
    if (!loaded.ok) return Object.freeze({ balance: 0, available: false, reason: 'The Sparks ledger is unreadable.' });
    return Object.freeze({ ...snapshotFrom(loaded.state), available: true });
  }
  async function awardOnce(id, amount, type = 'milestone') {
    if (typeof id !== 'string' || !/^[a-z0-9:_-]{1,120}$/i.test(id) || !Number.isSafeInteger(amount) || amount < 1 || amount > 100 || !/^(project|category|milestone|daily-spark)$/.test(type) || (type !== 'daily-spark' && amount > ACTIVITY_DAILY_CAP) || !validRewardRecord(id, amount, type) || (type === 'daily-spark' && id !== `daily-spark:${dateKey()}`)) return { ok: false, reason: 'Invalid reward request.' };
    const result = await withLock(async state => {
      if (state.claims.some(item => item.id === id)) return { ok: true, duplicate: true, granted: 0, balance: state.balance, snapshot: snapshotFrom(state), write: false };
      if (state.claims.length + state.queued.length >= MAX_RECORDS) return { ok: false, reason: 'The reward history is full. Existing records were preserved.' };
      const dailySpark = type === 'daily-spark';
      const remaining = dailySpark ? amount : Math.max(0, ACTIVITY_DAILY_CAP - state.daily.activityEarned);
      if (!dailySpark && (remaining <= 0 || amount > remaining)) {
        if (state.queued.some(item => item.id === id)) return { ok: true, queued: true, granted: 0, write: false };
        state.queued.push({ id, amount, type });
        return { write: true, queued: true, granted: 0 };
      }
      const granted = Math.min(amount, MAX_BALANCE - state.balance);
      if (granted <= 0) return { ok: false, capped: true, reason: 'The wallet is at its balance limit.' };
      state.balance += granted;
      state.earned = Math.min(Number.MAX_SAFE_INTEGER, state.earned + granted);
      if (dailySpark) state.daily.dailySparkEarned += granted;
      else state.daily.activityEarned += granted;
      state.claims.push({ id, amount: granted, type, at: Date.now() });
      return { write: true, granted, capped: granted < amount };
    });
    if (result?.ok || Number.isSafeInteger(result?.balance)) render();
    return result;
  }
  async function applyGameDelta(delta, eventId) {
    if (!Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > MAX_BALANCE || typeof eventId !== 'string' || !/^[A-Za-z0-9:_-]{8,100}$/.test(eventId)) return { ok: false, reason: 'Invalid game wallet request.' };
    const result = await withLock(async state => {
      const previous = state.gameOps.find(item => item.id === eventId);
      if (previous) return { ok: previous.ok, duplicate: true, granted: previous.ok ? previous.delta : 0, balance: state.balance, snapshot: snapshotFrom(state), write: false };
      // Request IDs are unique per game action. Keep a rolling idempotency window
      // instead of permanently disabling play after a fixed lifetime transaction count.
      if (state.gameOps.length >= MAX_RECORDS) state.gameOps.splice(0, state.gameOps.length - MAX_RECORDS + 1);
      let applied = 0;
      let ok = true;
      if (delta < 0) {
        const spend = Math.abs(delta);
        if (state.balance < spend) ok = false;
        else { state.balance -= spend; state.spent = Math.min(Number.MAX_SAFE_INTEGER, state.spent + spend); applied = -spend; }
      } else {
        // Game returns are limited by the total stake history and the highest
        // published game multiplier. This discourages arbitrary free credits,
        // but client-side games are not a tamper-proof source of outcomes.
        const theoreticalReturnCeiling = Math.min(MAX_BALANCE, state.spent * MAX_GAME_MULTIPLIER);
        const remainingReturn = Math.max(0, theoreticalReturnCeiling - state.gameReturned);
        applied = Math.min(delta, remainingReturn, MAX_BALANCE - state.balance);
        if (applied <= 0) ok = false;
        else { state.balance += applied; state.gameReturned = Math.min(Number.MAX_SAFE_INTEGER, state.gameReturned + applied); }
      }
      state.gameOps.push({ id: eventId, delta: applied || delta, ok });
      return { write: true, ok, granted: applied, reason: ok ? '' : delta < 0 ? 'Insufficient Sparks.' : 'This return exceeds the local game payout limit.' };
    });
    if (result?.ok || Number.isSafeInteger(result?.balance)) render();
    return result;
  }
  function normalizeProfile(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    if (Object.keys(value).some(key => !['soundOn','soundPreferenceSet','perfMode','motionOn','bet','stats'].includes(key))) return null;
    const stats = value.stats && typeof value.stats === 'object' && !Array.isArray(value.stats) ? value.stats : {};
    const bounded = (input, max) => Number.isSafeInteger(input) && input >= 0 ? Math.min(input, max) : 0;
    return {
      soundOn: value.soundPreferenceSet === true && value.soundOn === true,
      soundPreferenceSet: value.soundPreferenceSet === true,
      perfMode: value.perfMode === 'low' ? 'low' : 'high',
      motionOn: typeof value.motionOn === 'boolean' ? value.motionOn : true,
      bet: Number.isSafeInteger(value.bet) ? Math.max(1, Math.min(10000000, value.bet)) : 1,
      stats: { wagered: bounded(stats.wagered, 1000000000000000), returned: bounded(stats.returned, 1000000000000000), wagers: bounded(stats.wagers, 1000000000) }
    };
  }
  function getGameProfile() {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      if (!raw) return clone(PROFILE_DEFAULTS);
      if (raw.length > 12000) return clone(PROFILE_DEFAULTS);
      const parsed = normalizeProfile(JSON.parse(raw));
      return parsed || clone(PROFILE_DEFAULTS);
    } catch (_) { return clone(PROFILE_DEFAULTS); }
  }
  async function saveGameProfile(profile) {
    const safe = normalizeProfile(profile);
    if (!safe) return { ok: false, reason: 'Invalid Spark Palace preferences.' };
    const locks = navigator?.locks;
    if (!locks?.request) return { ok: false, reason: 'Safe cross-tab storage is unavailable.' };
    try {
      return await locks.request('curioid:spark-palace-profile:v1', { mode: 'exclusive' }, () => {
        const serialized = JSON.stringify(safe);
        localStorage.setItem(PROFILE_KEY, serialized);
        if (localStorage.getItem(PROFILE_KEY) !== serialized) throw new Error('Profile save could not be verified.');
        return { ok: true };
      });
    } catch (_) { return { ok: false, reason: 'Spark Palace preferences could not be saved.' }; }
  }
  const PALACE_RUN_STEPS = new Set(['route','blackjack','archive','mines','repair','boss','receipt']);
  const PALACE_RUN_STATUSES = new Set(['active','completed','failed','abandoned']);
  const PALACE_RUN_CONTRACTS = new Set(['recover-record','map-unbuilt-floor','return-house-key']);
  const PALACE_RUN_RELICS = new Set(['unfinished-map','soft-landing','clerks-pencil','quiet-bell','two-column-ledger','carbon-copy','mirror-token']);
  const PALACE_RUN_EVIDENCE = new Set(['receipt:00-59','case:missing-minute','floor-plan:58','boss:house-key']);
  const PALACE_RUN_ACTION_LIMIT = 64;
  const PALACE_RUN_ACTION_RULES = new Map([
    ['run-route', { step:'route', values:['archive','cabinet','unlisted'] }],
    ['run-draw', { step:'blackjack', values:[''] }], ['run-stand', { step:'blackjack', values:[''] }],
    ['run-archive-branch', { step:'archive', values:['clerk','chance','cabinets'] }],
    ['run-dice-open', { step:'archive', values:[''] }], ['run-tower-open', { step:'archive', values:[''] }],
    ['run-dice-target', { step:'archive', values:['low','seven','high'] }],
    ['run-parcel-drop', { step:'archive', values:[''] }], ['run-fortune-wheel', { step:'archive', values:[''] }],
    ['run-limbo-band', { step:'archive', values:['wide','balanced','narrow'] }],
    ['run-lift-choose', { step:'archive', values:['short','long'] }],
    ['run-lane-dash-open', { step:'archive', values:[''] }], ['run-lane-dash-advance', { step:'archive', values:[''] }], ['run-lane-dash-bank', { step:'archive', values:[''] }], ['run-plinko-drop', { step:'archive', values:[''] }], ['run-coin-toss', { step:'archive', values:['heads','tails'] }],
    ['run-sequence-clerk-open', { step:'archive', values:[''] }], ['run-sequence-clerk-guess', { step:'archive', values:['high','low'] }], ['run-sequence-clerk-bank', { step:'archive', values:[''] }],
    ['run-craps-open', { step:'archive', values:[''] }], ['run-craps-play', { step:'archive', values:[''] }],
    ['run-bingo-open', { step:'archive', values:[''] }], ['run-bingo-call', { step:'archive', values:[''] }],
    ['run-tower-door', { step:'archive', values:['0','1','2'] }],
    ['run-tower-bank', { step:'archive', values:[''] }],
    ['run-archive', { step:'archive', values:['update-map','remove-receipt'] }],
    ['run-mine', { step:'mines', values:Array.from({length:9},(_,i)=>String(i)) }],
    ['run-repair', { step:'repair', values:['stability','chits'] }],
    ['run-relic', { step:'repair', values:['unfinished-map','soft-landing','quiet-bell','clerks-pencil','two-column-ledger','carbon-copy','mirror-token'] }],
    ['run-boss-door', { step:'boss', values:['left','centre','right'] }],
    ['run-boss-bankroll-claim', { step:'boss', values:Array.from({length:10},(_,index)=>String(index)) }],
    ['run-boss-bankroll-open', { step:'boss', values:Array.from({length:10},(_,index)=>String(index)) }],
    ['run-boss-bankroll-counter', { step:'boss', values:[''] }], ['run-boss-bankroll-no-deal', { step:'boss', values:[''] }],
    ['run-boss-bankroll-deal', { step:'boss', values:[''] }], ['run-boss-bankroll-keep', { step:'boss', values:[''] }],
    ['run-boss-bankroll-swap', { step:'boss', values:[''] }],
    ['run-boss-hit', { step:'boss', values:[''] }], ['run-boss-stand', { step:'boss', values:[''] }],
    ['run-boss-tile', { step:'boss', values:['0','1','2','3'] }]
  ]);
  const PALACE_RUN_HISTORY = new Set([
    'route-archive','route-cabinet','route-unlisted',
    ...Array.from({ length: 37 }, (_, pocket) => `route-pocket-${pocket}`),
    'route-wheel-gold','route-wheel-black','route-wheel-white-zero',
    'route-wheel-clerk-favour','route-wheel-archive-stamp','route-wheel-quiet-corridor','route-wheel-loose-ticket','route-wheel-misfiled-signal','route-wheel-blank-reading','dealer-memory-win','dealer-memory-tie','dealer-memory-partial','dealer-memory-bust',
    'archive-correct','archive-misdirection','mines-safe','mines-mine','repair-stability','repair-chits',
    'relic-soft-landing','relic-unfinished-map','relic-clerks-pencil','relic-quiet-bell','relic-two-column-ledger','relic-carbon-copy','relic-mirror-token',
    'relic-clerks-pencil-used','relic-carbon-copy-used','relic-mirror-token-used','route-wheel-clerks-pencil-reroll',
    'echo-dice-hit','echo-dice-miss','parcel-drop-completed','fortune-wheel-free-hazard-used',
    ...['blank-reading','misfiled-signal','archive-stamp','clerk-favour','loose-ticket','quiet-corridor'].map(id => `fortune-wheel-result-${id}`),
    ...['wide','balanced','narrow'].map(id => `limbo-band-${id}`),
    ...Array.from({ length: 9 }, (_, index) => `limbo-signal-${index + 1}`),
    'limbo-hit','limbo-miss',
    'act2-branch-clerk','act2-branch-chance','act2-branch-cabinets','act2-open-dice','act2-open-tower','act2-open-lane-dash',
    'lane-dash-result-summit',
    ...Array.from({ length: 6 }, (_, index) => [`lane-dash-result-hazard-${index + 1}`, `lane-dash-lane-${index + 1}-safe`, `lane-dash-lane-${index + 1}-hazard`]).flat(),
    ...Array.from({ length: 5 }, (_, index) => `lane-dash-result-bank-${index + 1}`),
    ...Array.from({ length: 6 }, (_, index) => [`plinko-peg-${index + 1}-left`, `plinko-peg-${index + 1}-right`]).flat(),
    ...Array.from({ length: 7 }, (_, index) => `plinko-result-slot-${index}`),
    'coin-toss-call-heads','coin-toss-call-tails','coin-toss-result-heads','coin-toss-result-tails',
    'sequence-clerk-open','sequence-clerk-banked','sequence-clerk-summit','sequence-clerk-busted',
    'act2-open-bingo','bingo-result-win','bingo-result-miss',
    'act2-open-craps','craps-result-natural-win','craps-result-craps-loss','craps-result-point-win','craps-result-seven-out','craps-result-cap-push',
    ...Array.from({length:20},(_,index)=>Array.from({length:6},(_,first)=>Array.from({length:6},(_,second)=>`craps-roll-${index+1}-${first+1}-${second+1}`)).flat()).flat(),
    ...[4,5,6,8,9,10].map(point=>`craps-point-${point}`),
    ...['2','3','4','5','6','7','8','9','10','J','Q','K','A'].flatMap(rank=>['clubs','diamonds','hearts','spades'].map(suit=>`sequence-clerk-card-${rank}-${suit}`)),
    ...Array.from({length:5},(_,index)=>[`sequence-clerk-hit-${index+1}`,`sequence-clerk-miss-${index+1}`]).flat(),
    'lift-target-short','lift-target-long','lift-safe-short','lift-hazard-short','lift-floor-1-safe','lift-floor-1-hazard','lift-floor-2-safe','lift-floor-2-hazard',
    'lift-result-short-safe','lift-result-short-hazard','lift-result-long-safe','lift-result-long-hazard',
    ...Array.from({ length: 6 }, (_, floor) => [0,1,2].flatMap(door => [`tower-floor-${floor}-safe-${door}`, `tower-floor-${floor}-trap-${door}`, `tower-floor-${floor}-pick-${door}`])).flat(),
    'tower-result-hazard','tower-result-summit', ...Array.from({length:5},(_,index)=>`tower-result-bank-${index+1}`),
    ...['low','seven','high'].map(id => `echo-dice-target-${id}`),
    ...Array.from({ length: 11 }, (_, index) => `echo-dice-sum-${index + 2}`),
    ...Array.from({ length: 32 }, (_, index) => `parcel-path-${index.toString(2).padStart(5, '0')}`),
    ...Array.from({ length: 6 }, (_, index) => `parcel-bucket-${index}`),
    'dealer-memory-carbon-copy','boss-hand-carbon-copy',
    'boss-door-left','boss-door-centre','boss-door-right','boss-hand-win','boss-hand-tie','boss-hand-loss','boss-hand-bust','boss-hand-resolved','boss-key-found','boss-key-missed',
    ...Array.from({length:10},(_,index)=>[`boss-bankroll-claim-${index}`,`boss-bankroll-open-${index}`]).flat(),
    ...Array.from({length:3},(_,index)=>`boss-bankroll-no-deal-${index+1}`),
    'boss-bankroll-counter-success','boss-bankroll-counter-failed','boss-bankroll-wild-vault-credit','boss-bankroll-wild-offer-boost','boss-bankroll-wild-scrip-tax','boss-bankroll-wild-audit-mark',
    'boss-bankroll-resolved-deal','boss-bankroll-resolved-keep','boss-bankroll-resolved-swap','relic-soft-landing-used',
    'run-completed','run-failed','run-abandoned'
  ]);
  function isPalaceRunHistoryKey(value) {
    return typeof value === 'string' && (PALACE_RUN_HISTORY.has(value) || /^bingo-card-(?:[0-9a-z]{2}){24}$/.test(value) || /^bingo-calls-(?:[0-9a-z]{2}){1,35}$/.test(value));
  }
  function decodeBingoCompact(value, minimum, maximum) {
    if (typeof value !== 'string' || value.length % 2 || value.length / 2 < minimum || value.length / 2 > maximum) return null;
    const result=[];
    for (let index=0; index<value.length; index+=2) {
      const number=parseInt(value.slice(index,index+2),36);
      if (!Number.isInteger(number) || number<1 || number>75 || number.toString(36).padStart(2,'0')!==value.slice(index,index+2)) return null;
      result.push(number);
    }
    return result;
  }
  function normalizePalaceRun(value) {
    const plain = item => !!item && typeof item === 'object' && !Array.isArray(item) && Object.getPrototypeOf(item) === Object.prototype;
    const int = (number, min, max) => Number.isSafeInteger(number) && number >= min && number <= max;
    const uniqueArray = (items, max, allowed) => Array.isArray(items) && items.length <= max && new Set(items).size === items.length && items.every(item => typeof item === 'string' && allowed.has(item));
    if (!plain(value) || value.schemaVersion !== 1 || typeof value.runId !== 'string' || !/^[a-z0-9-]{8,64}$/i.test(value.runId)) return null;
    if (value.mode !== 'practice' || !PALACE_RUN_STATUSES.has(value.status) || !PALACE_RUN_STEPS.has(value.step) || !PALACE_RUN_CONTRACTS.has(value.contractId) || !PALACE_RUN_RELICS.has(value.keepsakeId)) return null;
    if (!int(value.seed, 1, 0xffffffff) || !int(value.revision, 1, 1000) || !int(value.createdAt, 0, Date.now()+86400000) || !int(value.updatedAt, 0, Date.now()+86400000)) return null;
    if (!int(value.actIndex, 0, 3) || !int(value.stepIndex, 0, 12) || !int(value.runChits, 0, 500) || !int(value.stability, 0, 3) || value.maxStability !== 3) return null;
    if (!uniqueArray(value.relicIds, 4, PALACE_RUN_RELICS) || !uniqueArray(value.evidenceIds, 8, PALACE_RUN_EVIDENCE) || !uniqueArray(value.route, 8, new Set(['archive','cabinet','unlisted','repair','boss']))) return null;
    if (!Array.isArray(value.history) || value.history.length > 56 || new Set(value.history).size !== value.history.length || !value.history.every(isPalaceRunHistoryKey)) return null;
    const initialSeed = value.initialSeed === undefined ? null : value.initialSeed;
    if (initialSeed !== null && !int(initialSeed, 1, 0xffffffff)) return null;
    const routeGraphVersion = value.routeGraphVersion === undefined ? 1 : value.routeGraphVersion;
    if (!int(routeGraphVersion, 1, 8) || (initialSeed === null && routeGraphVersion !== 1)) return null;
    const towerFloorIndexes = value.history.filter(item => /^tower-floor-\d+-pick-[012]$/.test(item)).map(item => Number(item.match(/^tower-floor-(\d+)-pick-/)[1]));
    const towerSafeIndexes = value.history.filter(item => /^tower-floor-\d+-safe-[012]$/.test(item)).map(item => Number(item.match(/^tower-floor-(\d+)-safe-/)[1]));
    const towerTrapIndexes = value.history.filter(item => /^tower-floor-\d+-trap-[012]$/.test(item)).map(item => Number(item.match(/^tower-floor-(\d+)-trap-/)[1]));
    const towerV6 = routeGraphVersion >= 6;
    const towerRecordIndexes = towerV6 ? towerTrapIndexes : towerSafeIndexes;
    const towerOppositeIndexes = towerV6 ? towerSafeIndexes : towerTrapIndexes;
    const towerResultEntries = value.history.filter(item => item === 'tower-result-hazard' || item === 'tower-result-summit' || /^tower-result-bank-[1-5]$/.test(item));
    const towerResultCount = towerResultEntries.length;
    const act2Branches = value.history.filter(item => ['act2-branch-clerk','act2-branch-chance','act2-branch-cabinets'].includes(item));
    const towerOpened = value.history.includes('act2-open-tower');
    const towerHasRecords = towerFloorIndexes.length > 0 || towerResultCount > 0 || towerRecordIndexes.length > 0 || towerOppositeIndexes.length > 0;
    if ((routeGraphVersion === 1 && towerFloorIndexes.some(floor => floor > 1)) || towerFloorIndexes.some(floor => floor > 5) ||
      towerResultCount > 1 || (routeGraphVersion === 1 && towerResultCount > 0) ||
      towerRecordIndexes.length !== towerFloorIndexes.length || towerOppositeIndexes.length > 0 || act2Branches.length > 1 ||
      (towerOpened && !value.history.includes('act2-branch-cabinets')) ||
      (towerHasRecords && (!towerOpened || !value.history.includes('act2-branch-cabinets')))) return null;
    if (routeGraphVersion >= 2) {
      const records = Array.from({ length: 6 }, (_, floor) => {
        const hazard = value.history.filter(item => item.startsWith(`tower-floor-${floor}-${towerV6 ? 'trap' : 'safe'}-`));
        const picked = value.history.filter(item => item.startsWith(`tower-floor-${floor}-pick-`));
        const hazardDoor = hazard.length === 1 ? Number(hazard[0].split('-').at(-1)) : null;
        const pickedDoor = picked.length === 1 ? Number(picked[0].split('-').at(-1)) : null;
        const safe = hazard.length === 1 && picked.length === 1 && (towerV6 ? hazardDoor !== pickedDoor : hazardDoor === pickedDoor);
        return { floor, safe, count: hazard.length + picked.length };
      });
      if (records.some(item => item.count !== 0 && item.count !== 2)) return null;
      const recordedFloors = records.filter(item => item.count === 2);
      if (recordedFloors.some((item, index) => item.floor !== index)) return null;
      const result = towerResultEntries[0] || null;
      if (!result) {
        if (recordedFloors.length > 5 || recordedFloors.some(item => !item.safe)) return null;
      } else if (result === 'tower-result-summit') {
        if (recordedFloors.length !== 6 || recordedFloors.some(item => !item.safe)) return null;
      } else if (result === 'tower-result-hazard') {
        if (!recordedFloors.length || recordedFloors.length > 6 ||
          recordedFloors.slice(0, -1).some(item => !item.safe) || recordedFloors.at(-1).safe) return null;
      } else {
        const bankedFloors = Number(result.slice('tower-result-bank-'.length));
        if (bankedFloors !== recordedFloors.length || bankedFloors < 1 || bankedFloors > 5 ||
          recordedFloors.some(item => !item.safe)) return null;
      }
    }
    const laneDashOpened = value.history.includes('act2-open-lane-dash');
    const laneDashRecords = value.history.filter(item => /^lane-dash-lane-[1-6]-(safe|hazard)$/.test(item));
    const laneDashResults = value.history.filter(item => item === 'lane-dash-result-summit' || /^lane-dash-result-hazard-[1-6]$/.test(item) || /^lane-dash-result-bank-[1-5]$/.test(item));
    const laneDashRecordFloors = Array.from({ length: 6 }, (_, index) => {
      const entries = laneDashRecords.filter(item => item.startsWith(`lane-dash-lane-${index + 1}-`));
      return { lane:index + 1, outcome:entries.length === 1 ? entries[0].split('-').at(-1) : null, count:entries.length };
    });
    const laneDashCompleted = laneDashRecordFloors.filter(item => item.count === 1);
    if (laneDashRecords.length && (!laneDashOpened || routeGraphVersion < 2 || !value.history.includes('act2-branch-cabinets')) ||
      laneDashResults.length > 1 || (routeGraphVersion === 1 && (laneDashOpened || laneDashRecords.length || laneDashResults.length)) ||
      laneDashRecordFloors.some(item => item.count > 1) || laneDashCompleted.some((item, index) => item.lane !== index + 1)) return null;
    if (laneDashOpened && (routeGraphVersion < 2 || !value.history.includes('act2-branch-cabinets'))) return null;
    if (!laneDashResults.length) {
      if (laneDashCompleted.length > 5 || laneDashCompleted.some(item => item.outcome !== 'safe')) return null;
    } else {
      const result = laneDashResults[0];
      if (result === 'lane-dash-result-summit') {
        if (laneDashCompleted.length !== 6 || laneDashCompleted.some(item => item.outcome !== 'safe')) return null;
      } else if (result.startsWith('lane-dash-result-hazard-')) {
        const hazardLane = Number(result.slice('lane-dash-result-hazard-'.length));
        if (laneDashCompleted.length !== hazardLane || laneDashCompleted.at(-1)?.outcome !== 'hazard' || laneDashCompleted.slice(0, -1).some(item => item.outcome !== 'safe')) return null;
      } else {
        const bankedLane = Number(result.slice('lane-dash-result-bank-'.length));
        if (bankedLane !== laneDashCompleted.length || bankedLane < 1 || bankedLane > 5 || laneDashCompleted.some(item => item.outcome !== 'safe')) return null;
      }
    }
    if (laneDashOpened && (towerOpened || towerHasRecords || value.history.some(item => item.startsWith('lift-result-')))) return null;
    if ((laneDashRecords.length || laneDashResults.length) && !laneDashOpened) return null;
    const plinkoPegRecords = value.history.filter(item => /^plinko-peg-[1-6]-(left|right)$/.test(item));
    const plinkoResults = value.history.filter(item => /^plinko-result-slot-[0-6]$/.test(item));
    const plinkoPegCounts = Array.from({ length: 6 }, (_, index) => plinkoPegRecords.filter(item => item.startsWith(`plinko-peg-${index + 1}-`)).length);
    const plinkoSlot = plinkoResults.length === 1 ? Number(plinkoResults[0].slice('plinko-result-slot-'.length)) : null;
    const plinkoShapeValid = plinkoPegRecords.length === 0 && plinkoResults.length === 0 ||
      (plinkoPegRecords.length === 6 && plinkoResults.length === 1 && plinkoPegCounts.every(count => count === 1) &&
       plinkoSlot === plinkoPegRecords.filter(item => item.endsWith('-right')).length);
    const hasLiftResult = value.history.some(item => item.startsWith('lift-result-'));
    if (!plinkoShapeValid || ((plinkoPegRecords.length || plinkoResults.length) &&
      (routeGraphVersion < 2 || value.step === 'archive' || !value.history.includes('act2-branch-cabinets') || towerOpened || towerHasRecords || laneDashOpened || laneDashRecords.length || laneDashResults.length || hasLiftResult))) return null;
    const actionLog = value.actionLog === undefined ? [] : value.actionLog;
    if (!Array.isArray(actionLog) || actionLog.length > PALACE_RUN_ACTION_LIMIT || (initialSeed === null && actionLog.length > 0) || actionLog.some(entry => !plain(entry) || typeof entry.action !== 'string' || typeof entry.step !== 'string' || typeof entry.value !== 'string')) return null;
    if (plinkoPegRecords.length || plinkoResults.length || actionLog.some(entry => entry.action === 'run-plinko-drop')) {
      if (!actionLog.length || !plinkoPegRecords.length || !plinkoResults.length) return null;
      const plinkoActions = actionLog.map((entry, index) => ({ entry, index })).filter(item => item.entry.action === 'run-plinko-drop');
      const cabinetActionNames = ['run-tower-open','run-tower-door','run-tower-bank','run-lift-choose','run-lane-dash-open','run-lane-dash-advance','run-lane-dash-bank'];
      const conflictingCabinetActions = actionLog.filter(item => cabinetActionNames.includes(item.action));
      const branchIndex = actionLog.findIndex(item => item.action === 'run-archive-branch' && item.value === 'cabinets');
      if (plinkoActions.length !== 1 || plinkoActions[0].entry.value !== '' || plinkoActions[0].entry.step !== 'archive' ||
        branchIndex < 0 || plinkoActions[0].index <= branchIndex || conflictingCabinetActions.length) return null;
    }
    const coinTossCalls = value.history.filter(item => item === 'coin-toss-call-heads' || item === 'coin-toss-call-tails');
    const coinTossResults = value.history.filter(item => item === 'coin-toss-result-heads' || item === 'coin-toss-result-tails');
    const coinTossActions = actionLog.map((entry, index) => ({ entry, index })).filter(item => item.entry.action === 'run-coin-toss');
    const coinTossCall = coinTossCalls[0]?.slice('coin-toss-call-'.length) || null;
    const coinTossResult = coinTossResults[0]?.slice('coin-toss-result-'.length) || null;
    if (coinTossCalls.length > 1 || coinTossResults.length > 1 ||
      ((coinTossCalls.length || coinTossResults.length || coinTossActions.length) &&
       (routeGraphVersion < 2 || value.step === 'archive' || !value.history.includes('act2-branch-cabinets') ||
        coinTossCalls.length !== 1 || coinTossResults.length !== 1 || coinTossActions.length !== 1 ||
        coinTossActions[0].entry.value !== coinTossCall || coinTossActions[0].entry.step !== 'archive' ||
        coinTossCall == null || coinTossResult == null ||
        value.history.includes('act2-open-tower') || laneDashOpened || laneDashRecords.length || laneDashResults.length ||
        towerOpened || towerHasRecords || plinkoPegRecords.length || plinkoResults.length || hasLiftResult ||
        actionLog.some(item => ['run-tower-open','run-tower-door','run-tower-bank','run-lift-choose','run-lane-dash-open','run-lane-dash-advance','run-lane-dash-bank','run-plinko-drop'].includes(item.action)) ||
        actionLog.findIndex(item => item.action === 'run-archive-branch' && item.value === 'cabinets') >= coinTossActions[0].index)) ||
      (!coinTossCalls.length && !coinTossResults.length && coinTossActions.length)) return null;
    for (const entry of actionLog) {
      if (!plain(entry) || Object.keys(entry).length !== 3 || !['step','action','value'].every(key => Object.prototype.hasOwnProperty.call(entry,key))) return null;
      if (typeof entry.step !== 'string' || typeof entry.action !== 'string' || typeof entry.value !== 'string' || entry.value.length > 32) return null;
      const rule = PALACE_RUN_ACTION_RULES.get(entry.action);
      if (entry.action === 'run-abandon') {
        if (!PALACE_RUN_STEPS.has(entry.step) || entry.step === 'receipt' || entry.value !== '') return null;
      } else if (!rule || entry.step !== rule.step || !rule.values.includes(entry.value)) return null;
    }
    const sequenceCardRecords = value.history.filter(item => /^sequence-clerk-card-(?:[2-9]|10|J|Q|K|A)-(?:clubs|diamonds|hearts|spades)$/.test(item));
    const sequenceOpen = value.history.includes('sequence-clerk-open');
    const sequenceHitRecords = value.history.filter(item => /^sequence-clerk-hit-[1-5]$/.test(item));
    const sequenceMissRecords = value.history.filter(item => /^sequence-clerk-miss-[1-5]$/.test(item));
    const sequenceBanked = value.history.includes('sequence-clerk-banked');
    const sequenceSummit = value.history.includes('sequence-clerk-summit');
    const sequenceBusted = value.history.includes('sequence-clerk-busted');
    const sequenceActions = actionLog.map((entry,index)=>({entry,index})).filter(item=>item.entry.action.startsWith('run-sequence-clerk-'));
    const sequenceOpens = sequenceActions.filter(item=>item.entry.action==='run-sequence-clerk-open');
    const sequenceGuesses = sequenceActions.filter(item=>item.entry.action==='run-sequence-clerk-guess');
    const sequenceBanks = sequenceActions.filter(item=>item.entry.action==='run-sequence-clerk-bank');
    const sequenceOpenIndex = sequenceOpens[0]?.index ?? -1;
    const sequenceBranchActions = actionLog.map((entry,index)=>({entry,index})).filter(item=>item.entry.action==='run-archive-branch' && item.entry.value==='cabinets');
    const sequenceOutcomeCount = Number(sequenceBanked)+Number(sequenceSummit)+Number(sequenceBusted);
    const sequenceBranchIndex = actionLog.findIndex(item => item.action === 'run-archive-branch' && item.value === 'cabinets');
    const sequenceConflictingActions = actionLog.filter(item => ['run-tower-open','run-tower-door','run-tower-bank','run-lift-choose','run-lane-dash-open','run-lane-dash-advance','run-lane-dash-bank','run-plinko-drop','run-coin-toss'].includes(item.action));
    if (new Set(sequenceCardRecords).size !== sequenceCardRecords.length ||
      sequenceHitRecords.length > 5 || sequenceMissRecords.length > 1 || sequenceOutcomeCount > 1 ||
      (sequenceOpen !== (sequenceOpens.length === 1)) ||
      (sequenceActions.length && (!sequenceOpen || routeGraphVersion < 3 || !value.history.includes('act2-branch-cabinets'))) ||
      (sequenceOpen && (routeGraphVersion < 3 || !value.history.includes('act2-branch-cabinets'))) ||
      (sequenceActions.length && (sequenceBranchIndex < 0 || sequenceBranchActions.length !== 1 || sequenceBranchActions[0].entry.step !== 'archive' || sequenceOpens[0].entry.step !== 'archive' || sequenceOpens[0].entry.value !== '' || sequenceOpenIndex <= sequenceBranchIndex || sequenceConflictingActions.length)) ||
      sequenceGuesses.length > 5 || sequenceGuesses.some(item=>item.index <= sequenceOpenIndex) || sequenceBanks.some(item=>item.index <= sequenceOpenIndex) ||
      sequenceCardRecords.length !== (sequenceOpen ? 1 + sequenceGuesses.length : 0) ||
      sequenceHitRecords.length > sequenceGuesses.length ||
      sequenceMissRecords.length !== (sequenceBusted ? 1 : 0) ||
      sequenceGuesses.length !== sequenceHitRecords.length + sequenceMissRecords.length + (sequenceOpen && !sequenceOutcomeCount ? 0 : 0) ||
      sequenceOpens.length > 1 || sequenceBanks.length !== (sequenceBanked ? 1 : 0) ||
      sequenceBanks.some(item=>item.entry.value!=='' || item.entry.step!=='archive' || item.index <= sequenceGuesses.at(-1)?.index) ||
      sequenceGuesses.some((item,index)=>item.entry.step!=='archive' || !['high','low'].includes(item.entry.value) || (index>0 && item.index<=sequenceGuesses[index-1].index)) ||
      sequenceHitRecords.some((item,index)=>item!==`sequence-clerk-hit-${index+1}`) ||
      sequenceMissRecords.some(item=>item!==`sequence-clerk-miss-${sequenceHitRecords.length+1}`) ||
      (sequenceBanked && (sequenceHitRecords.length < 1 || sequenceHitRecords.length >= 5 || sequenceMissRecords.length || sequenceSummit || value.step==='archive')) ||
      (sequenceSummit && (sequenceHitRecords.length !== 5 || sequenceGuesses.length !== 5 || sequenceMissRecords.length || sequenceBanked || value.step==='archive')) ||
      (sequenceBusted && (sequenceMissRecords.length !== 1 || sequenceGuesses.length !== sequenceHitRecords.length+1 || sequenceBanked || sequenceSummit || value.step==='archive')) ||
      (!sequenceOutcomeCount && sequenceOpen && (sequenceMissRecords.length || sequenceHitRecords.length!==sequenceGuesses.length || value.step!=='archive')) ||
      (sequenceOpen && (towerOpened || towerHasRecords || laneDashOpened || laneDashRecords.length || laneDashResults.length || plinkoPegRecords.length || plinkoResults.length || coinTossCalls.length || hasLiftResult || value.history.includes('act2-open-craps')))) return null;

    const crapsOpened = value.history.includes('act2-open-craps');
    const crapsRollKeys = value.history.filter(item => /^craps-roll-(?:[1-9]|1\d|20)-[1-6]-[1-6]$/.test(item));
    const crapsPointKeys = value.history.filter(item => /^craps-point-(4|5|6|8|9|10)$/.test(item));
    const crapsResults = value.history.filter(item => ['craps-result-natural-win','craps-result-craps-loss','craps-result-point-win','craps-result-seven-out','craps-result-cap-push'].includes(item));
    const crapsActions = actionLog.map((entry,index)=>({entry,index})).filter(item => item.entry.action === 'run-craps-open' || item.entry.action === 'run-craps-play');
    const crapsOpenActions = crapsActions.filter(item=>item.entry.action==='run-craps-open');
    const crapsPlayActions = crapsActions.filter(item=>item.entry.action==='run-craps-play');
    const crapsBranchIndex = actionLog.findIndex(item=>item.action==='run-archive-branch'&&item.value==='chance');
    const crapsRollValues = crapsRollKeys.map(item=>{
      const match=item.match(/^craps-roll-(\d{1,2})-([1-6])-([1-6])$/);
      return match?{roll:Number(match[1]),first:Number(match[2]),second:Number(match[3]),sum:Number(match[2])+Number(match[3])}:null;
    });
    const crapsOutcome = crapsResults[0]?.slice('craps-result-'.length)||null;
    const crapsPoint = crapsPointKeys.length===1?Number(crapsPointKeys[0].slice('craps-point-'.length)):null;
    const crapsConflictingHistory = value.history.some(item => item==='act2-open-dice' || item==='parcel-drop-completed' || item.startsWith('fortune-wheel-result-') || item.startsWith('limbo-band-') || item.startsWith('echo-dice-target-'));
    const crapsConflictingActions = actionLog.some(item => ['run-dice-open','run-dice-target','run-parcel-drop','run-fortune-wheel','run-limbo-band'].includes(item.action));
    const crapsShapeValid = crapsResults.length<=1 && crapsPointKeys.length<=1 &&
      (crapsOpened?crapsOpenActions.length===1&&crapsOpenActions[0].entry.step==='archive'&&crapsOpenActions[0].entry.value===''&&crapsOpenActions[0].index>crapsBranchIndex:crapsOpenActions.length===0) &&
      (crapsPlayActions.length===0 || (crapsPlayActions.length===1&&crapsOpened&&crapsPlayActions[0].entry.step==='archive'&&crapsPlayActions[0].entry.value===''&&crapsPlayActions[0].index===crapsOpenActions[0].index+1)) &&
      (crapsRollValues.length===0?!crapsResults.length&&!crapsPointKeys.length&&crapsPlayActions.length===0:
        crapsRollValues.length===crapsRollKeys.length&&crapsRollValues.length<=20&&crapsRollValues.every((item,index)=>item.roll===index+1)) &&
      (crapsResults.length===0?crapsPlayActions.length===0&&crapsRollValues.length===0:
        crapsOpened&&crapsPlayActions.length===1&&crapsRollValues.length>=1&&(()=>{
          const sums=crapsRollValues.map(item=>item.sum),first=sums[0];
          if(crapsOutcome==='natural-win')return sums.length===1&&(first===7||first===11)&&crapsPointKeys.length===0&&value.history.indexOf(crapsResults[0])===value.history.indexOf(crapsRollKeys[0])+1;
          if(crapsOutcome==='craps-loss')return sums.length===1&&[2,3,12].includes(first)&&crapsPointKeys.length===0&&value.history.indexOf(crapsResults[0])===value.history.indexOf(crapsRollKeys[0])+1;
          if(![4,5,6,8,9,10].includes(first)||crapsPointKeys.length!==1||crapsPoint!==first)return false;
          const firstRollIndex=value.history.indexOf(crapsRollKeys[0]);
          const pointIndex=value.history.indexOf(crapsPointKeys[0]);
          const lastRollIndex=value.history.indexOf(crapsRollKeys.at(-1));
          if(pointIndex!==firstRollIndex+1||value.history.indexOf(crapsResults[0])!==lastRollIndex+1)return false;
          if(crapsOutcome==='point-win')return sums.length>=2&&sums.at(-1)===first&&!sums.slice(1,-1).some(sum=>sum===7||sum===first);
          if(crapsOutcome==='seven-out')return sums.length>=2&&sums.at(-1)===7&&!sums.slice(1,-1).some(sum=>sum===7||sum===first);
          if(crapsOutcome==='cap-push')return sums.length===20&&!sums.slice(1).some(sum=>sum===7||sum===first)&&value.history.indexOf(crapsResults[0])===lastRollIndex+1;
          return false;
        })());
    if ((crapsOpened||crapsRollKeys.length||crapsPointKeys.length||crapsResults.length||crapsActions.length) &&
      (routeGraphVersion<4 || !value.history.includes('act2-branch-chance') || crapsBranchIndex<0 || crapsConflictingHistory || crapsConflictingActions || !crapsShapeValid || value.step==='archive'&&crapsPlayActions.length)) return null;
    if (!crapsOpened&&(crapsRollKeys.length||crapsPointKeys.length||crapsResults.length||crapsActions.length)) return null;
    const bingoOpened=value.history.includes('act2-open-bingo');
    const bingoCardKeys=value.history.filter(item=>item.startsWith('bingo-card-'));
    const bingoCallKeys=value.history.filter(item=>item.startsWith('bingo-calls-'));
    const bingoResults=value.history.filter(item=>item==='bingo-result-win'||item==='bingo-result-miss');
    const bingoActions=actionLog.map((entry,index)=>({entry,index})).filter(item=>item.entry.action==='run-bingo-open'||item.entry.action==='run-bingo-call');
    const bingoOpenActions=bingoActions.filter(item=>item.entry.action==='run-bingo-open');
    const bingoCallActions=bingoActions.filter(item=>item.entry.action==='run-bingo-call');
    const bingoCardNumbers=bingoCardKeys.length===1?decodeBingoCompact(bingoCardKeys[0].slice('bingo-card-'.length),24,24):null;
    const bingoCalls=bingoCallKeys.length===1?decodeBingoCompact(bingoCallKeys[0].slice('bingo-calls-'.length),1,35):[];
    const bingoUniqueCalls=Array.isArray(bingoCalls)&&new Set(bingoCalls).size===bingoCalls.length;
    const bingoCardValid=Array.isArray(bingoCardNumbers)&&new Set(bingoCardNumbers).size===24&&bingoCardNumbers.every((number,index)=>{
      const cell=index>=12?index+1:index, column=cell%5, ranges=[[1,15],[16,30],[31,45],[46,60],[61,75]];
      return number>=ranges[column][0]&&number<=ranges[column][1];
    });
    const bingoCard=Array.isArray(bingoCardNumbers)?(()=>{const card=Array.from({length:5},()=>Array(5).fill(null));let index=0;for(let row=0;row<5;row+=1)for(let column=0;column<5;column+=1)card[row][column]=row===2&&column===2?'★':bingoCardNumbers[index++];return card;})():null;
    const bingoHasLine=(()=>{
      if(!bingoCard||!Array.isArray(bingoCalls))return false;
      const called=new Set(bingoCalls), marked=(row,column)=>row===2&&column===2||called.has(bingoCard[row][column]);
      for(let row=0;row<5;row+=1)if([0,1,2,3,4].every(column=>marked(row,column)))return true;
      for(let column=0;column<5;column+=1)if([0,1,2,3,4].every(row=>marked(row,column)))return true;
      return [0,1,2,3,4].every(index=>marked(index,index))||[0,1,2,3,4].every(index=>marked(index,4-index));
    })();
    const bingoBranchIndex=actionLog.findIndex(item=>item.action==='run-archive-branch'&&item.value==='chance');
    const bingoShapeValid=bingoResults.length<=1&&bingoCardKeys.length===(bingoOpened?1:0)&&bingoCallKeys.length<=(bingoOpened&&Array.isArray(bingoCalls)&&bingoCalls.length?1:0)&&
      bingoOpenActions.length===(bingoOpened?1:0)&&bingoCallActions.length===(bingoOpened&&Array.isArray(bingoCalls)?bingoCalls.length:0)&&
      (!bingoOpened ? !bingoCallKeys.length&&!bingoResults.length : routeGraphVersion>=5&&value.history.includes('act2-branch-chance')&&bingoBranchIndex>=0&&
        bingoCardValid&&bingoUniqueCalls&&bingoCalls.length<=35&&bingoOpenActions[0].entry.step==='archive'&&bingoOpenActions[0].entry.value===''&&bingoOpenActions[0].index>bingoBranchIndex&&
        bingoCallActions.every((item,index)=>item.entry.step==='archive'&&item.entry.value===''&&item.index>bingoOpenActions[0].index&&(index===0||item.index>bingoCallActions[index-1].index))&&
        (bingoResults[0]==='bingo-result-win'?bingoCalls.length>=1&&bingoHasLine&&value.step!=='archive':bingoResults[0]==='bingo-result-miss'?bingoCalls.length===35&&!bingoHasLine&&value.step!=='archive':value.step==='archive'&&bingoCalls.length<35&&!bingoHasLine))&&
      (!bingoOpened ? bingoActions.length===0 : true);
    const bingoConflicts=value.history.some(item=>item==='act2-open-dice'||item==='act2-open-craps'||item==='parcel-drop-completed'||item.startsWith('fortune-wheel-result-')||item.startsWith('limbo-band-')||item.startsWith('echo-dice-target-'))||
      actionLog.some(item=>['run-dice-open','run-dice-target','run-parcel-drop','run-fortune-wheel','run-limbo-band','run-craps-open','run-craps-play'].includes(item.action));
    if ((bingoOpened||bingoCardKeys.length||bingoCallKeys.length||bingoResults.length||bingoActions.length)&&(!bingoShapeValid||bingoConflicts)) return null;
    if (actionLog.length) {
      const laneDashActionIndexes = actionLog.map((entry, index) => ({ entry, index }))
        .filter(item => ['run-lane-dash-open','run-lane-dash-advance','run-lane-dash-bank'].includes(item.entry.action));
      const laneDashOpens = laneDashActionIndexes.filter(item => item.entry.action === 'run-lane-dash-open');
      const laneDashAdvances = laneDashActionIndexes.filter(item => item.entry.action === 'run-lane-dash-advance');
      const laneDashBanks = laneDashActionIndexes.filter(item => item.entry.action === 'run-lane-dash-bank');
      const laneDashBankResult = laneDashResults.find(item => item.startsWith('lane-dash-result-bank-')) || null;
      const laneDashOpenIndex = laneDashOpens[0]?.index ?? -1;
      if ((laneDashOpened ? laneDashOpens.length !== 1 : laneDashOpens.length !== 0) ||
        laneDashAdvances.length !== laneDashRecords.length || laneDashBanks.length !== (laneDashBankResult ? 1 : 0) ||
        laneDashActionIndexes.some(item => item.entry.value !== '') ||
        (laneDashActionIndexes.length && !laneDashOpened) ||
        laneDashAdvances.some(item => item.index <= laneDashOpenIndex) || laneDashBanks.some(item => item.index <= (laneDashAdvances.at(-1)?.index ?? laneDashOpenIndex)) ||
        (laneDashActionIndexes.length && actionLog.some(item => ['run-tower-open','run-tower-door','run-tower-bank','run-lift-choose'].includes(item.action)))) return null;
      const towerActionIndexes = actionLog.map((entry, index) => ({ entry, index }))
        .filter(item => ['run-tower-open','run-tower-door','run-tower-bank'].includes(item.entry.action));
      const openedInHistory = value.history.includes('act2-open-tower');
      const opens = towerActionIndexes.filter(item => item.entry.action === 'run-tower-open');
      const doors = towerActionIndexes.filter(item => item.entry.action === 'run-tower-door');
      const banks = towerActionIndexes.filter(item => item.entry.action === 'run-tower-bank');
      const bankResult = towerResultEntries.find(item => item.startsWith('tower-result-bank-')) || null;
      const orderedPickValues = value.history.filter(item => /^tower-floor-\d+-pick-[012]$/.test(item))
        .map(item => ({ floor:Number(item.match(/^tower-floor-(\d+)-pick-/)[1]), door:item.split('-').at(-1) }))
        .sort((left, right) => left.floor - right.floor).map(item => item.door);
      const openIndex = opens[0]?.index ?? -1;
      if ((openedInHistory ? opens.length !== 1 : opens.length !== 0) ||
        doors.length !== towerFloorIndexes.length || banks.length !== (bankResult ? 1 : 0) ||
        doors.some((item, index) => item.entry.value !== orderedPickValues[index]) ||
        (towerActionIndexes.length && !openedInHistory) ||
        (doors.some(item => item.index <= openIndex) || banks.some(item => item.index <= openIndex)) ||
        (banks.length && banks[0].index <= (doors.at(-1)?.index ?? openIndex))) return null;
    }
    const fortuneResults = value.history.filter(item => item.startsWith('fortune-wheel-result-'));
    if (fortuneResults.length > 1) return null;
    if (value.history.includes('fortune-wheel-free-hazard-used') &&
      (fortuneResults[0] !== 'fortune-wheel-result-loose-ticket' || !value.history.includes('mines-mine'))) return null;
    const limboBands = value.history.filter(item => item.startsWith('limbo-band-'));
    const limboSignals = value.history.filter(item => item.startsWith('limbo-signal-'));
    const limboOutcomes = value.history.filter(item => item === 'limbo-hit' || item === 'limbo-miss');
    if (limboBands.length > 1 || (limboBands.length === 0 && (limboSignals.length > 0 || limboOutcomes.length > 0)) ||
      (limboBands.length === 1 && (limboSignals.length !== 1 || limboOutcomes.length !== 1))) return null;
    if (fortuneResults.length === 1 && !value.history.includes('act2-branch-chance')) return null;
    if (limboBands.length === 1) {
      const ranges = { 'limbo-band-wide':[1,6], 'limbo-band-balanced':[3,7], 'limbo-band-narrow':[4,6] };
      const range = ranges[limboBands[0]];
      const signal = Number(limboSignals[0].slice('limbo-signal-'.length));
      if (!range || !Number.isInteger(signal) || signal < 1 || signal > 9 || limboOutcomes[0] !== (signal >= range[0] && signal <= range[1] ? 'limbo-hit' : 'limbo-miss')) return null;
    }
    if (!Array.isArray(value.cards) || value.cards.length > 5 || !value.cards.every(item => int(item, 2, 11))) return null;
    const dealerCards = value.dealerCards === undefined ? [] : value.dealerCards;
    if (!Array.isArray(dealerCards) || dealerCards.length > 5 || !dealerCards.every(item => int(item, 2, 11))) return null;
    if (!Array.isArray(value.mineTiles) || value.mineTiles.length !== 2 || new Set(value.mineTiles).size !== 2 || !value.mineTiles.every(item => int(item, 0, 8))) return null;
    if (!Array.isArray(value.revealedTiles) || value.revealedTiles.length > 9 || new Set(value.revealedTiles).size !== value.revealedTiles.length || !value.revealedTiles.every(item => int(item, 0, 8))) return null;
    if (!['', 'left', 'centre', 'right'].includes(value.bossDoor) || !['', 'left', 'centre', 'right'].includes(value.bossCorrectDoor)) return null;
    if (typeof value.bossSafeTile !== 'number' || !int(value.bossSafeTile, 0, 3) || typeof value.bossKeyFound !== 'boolean') return null;
    if (value.completedAt !== null && !int(value.completedAt, 0, Date.now()+86400000)) return null;
    if (Object.keys(value).some(key => !['schemaVersion','runId','mode','status','step','contractId','keepsakeId','seed','initialSeed','routeGraphVersion','actionLog','revision','createdAt','updatedAt','actIndex','stepIndex','runChits','stability','maxStability','relicIds','evidenceIds','route','history','cards','dealerCards','mineTiles','revealedTiles','bossDoor','bossCorrectDoor','bossSafeTile','bossKeyFound','completedAt'].includes(key))) return null;
    return {
      schemaVersion: 1, runId: value.runId, mode: 'practice', status: value.status, step: value.step,
      contractId: value.contractId, keepsakeId: value.keepsakeId, seed: value.seed, initialSeed, routeGraphVersion, actionLog: actionLog.map(entry => ({step:entry.step,action:entry.action,value:entry.value})), revision: value.revision,
      createdAt: value.createdAt, updatedAt: value.updatedAt, actIndex: value.actIndex, stepIndex: value.stepIndex,
      runChits: value.runChits, stability: value.stability, maxStability: 3,
      relicIds: [...value.relicIds], evidenceIds: [...value.evidenceIds], route: [...value.route], history: [...value.history],
      cards: [...value.cards], dealerCards: [...dealerCards], mineTiles: [...value.mineTiles], revealedTiles: [...value.revealedTiles],
      bossDoor: value.bossDoor, bossCorrectDoor: value.bossCorrectDoor, bossSafeTile: value.bossSafeTile,
      bossKeyFound: value.bossKeyFound, completedAt: value.completedAt
    };
  }
  function getPalaceRun() {
    try {
      const raw = localStorage.getItem(PALACE_RUN_KEY);
      if (raw === null) return null;
      if (typeof raw !== 'string' || raw.length > 24000) return null;
      return normalizePalaceRun(JSON.parse(raw));
    } catch (_) { return null; }
  }
  async function savePalaceRun(value) {
    const incoming = normalizePalaceRun(value);
    if (!incoming) return { ok:false, saved:false, reason:'The expedition save failed validation. The previous run was left unchanged.' };
    const locks = typeof navigator !== 'undefined' ? navigator.locks : null;
    if (!locks || typeof locks.request !== 'function') return { ok:false, saved:false, reason:'Safe cross-tab storage is unavailable. The expedition cannot continue until the save can be coordinated.' };
    try {
      return await locks.request(PALACE_RUN_LOCK, { mode:'exclusive' }, () => {
        let previous = null;
        try {
          const raw = localStorage.getItem(PALACE_RUN_KEY);
          if (raw !== null) {
            if (typeof raw !== 'string' || raw.length > 24000) throw new Error('The saved expedition is too large to read.');
            previous = normalizePalaceRun(JSON.parse(raw));
            if (!previous) throw new Error('The existing expedition is malformed. It was left untouched.');
          }
        } catch (error) { return { ok:false, saved:false, reason:String(error?.message||error).slice(0,200) }; }
        if (!previous) {
          if (incoming.revision !== 1) return { ok:false, saved:false, reason:'The expedition revision is out of date. Reload the Palace before continuing.' };
        } else if (previous.runId === incoming.runId) {
          if (incoming.revision !== previous.revision + 1) return { ok:false, saved:false, reason:'Another save changed this expedition. The older state was not written.' };
        } else {
          if (previous.status === 'active' || incoming.revision !== 1) return { ok:false, saved:false, reason:'An unfinished expedition already exists. Resume or abandon it before starting another.' };
        }
        const serialized = JSON.stringify(incoming);
        if (serialized.length > 24000) return { ok:false, saved:false, reason:'The expedition save exceeds its size limit.' };
        try {
          localStorage.setItem(PALACE_RUN_KEY, serialized);
          if (localStorage.getItem(PALACE_RUN_KEY) !== serialized) throw new Error('The expedition save could not be verified.');
        } catch (_) { return { ok:false, saved:false, reason:'The expedition could not be saved because browser storage failed or is full. No further choice was accepted.' }; }
        return { ok:true, saved:true, run:incoming };
      });
    } catch (_) { return { ok:false, saved:false, reason:'The expedition save could not acquire its storage lock. Please retry.' }; }
  }
  async function clearPalaceRun() {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : null;
    if (!locks || typeof locks.request !== 'function') return { ok:false, reason:'Safe cross-tab storage is unavailable.' };
    try { return await locks.request(PALACE_RUN_LOCK, {mode:'exclusive'}, () => { localStorage.removeItem(PALACE_RUN_KEY); return {ok:true}; }); }
    catch (_) { return {ok:false, reason:'The saved expedition could not be cleared.'}; }
  }


  // Spark Palace has its own local arcade ledger. It is intentionally not an
  // adapter over CURIOID Sparks: balances, awards and claims never cross over.
  const palaceSubscribers = new Set();
  const palaceToday = () => dateKey();
  const newPalaceWallet = () => ({version:1,balance:PALACE_STARTING_CHIPS,earned:0,spent:0,lastPracticeRefill:'',transactions:[]});
  function normalizePalaceWallet(value) {
    if(!value||typeof value!=='object'||Array.isArray(value)||value.version!==1)return null;
    const safe=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX_BALANCE;
    if(!safe(value.balance)||!safe(value.earned)||!safe(value.spent)||typeof value.lastPracticeRefill!=='string'||(value.lastPracticeRefill&&!/^\d{4}-\d{2}-\d{2}$/.test(value.lastPracticeRefill))||!Array.isArray(value.transactions)||value.transactions.length>512)return null;
    const seen=new Set(),transactions=[];
    for(const item of value.transactions){
      if(!item||typeof item.id!=='string'||!/^[A-Za-z0-9:_-]{8,100}$/.test(item.id)||!Number.isSafeInteger(item.delta)||item.delta===0||Math.abs(item.delta)>MAX_BALANCE||typeof item.at!=='number'||!Number.isFinite(item.at)||seen.has(item.id))return null;
      seen.add(item.id);transactions.push({id:item.id,delta:item.delta,at:item.at});
    }
    return {version:1,balance:value.balance,earned:value.earned,spent:value.spent,lastPracticeRefill:value.lastPracticeRefill,transactions};
  }
  function readPalaceWallet() {
    try {
      const raw=localStorage.getItem(PALACE_WALLET_KEY);
      if(raw===null)return {ok:true,state:newPalaceWallet(),fresh:true};
      if(typeof raw!=='string'||raw.length>180000)return {ok:false,reason:'The House Chips ledger is too large to read.'};
      const parsed=normalizePalaceWallet(JSON.parse(raw));
      return parsed?{ok:true,state:parsed,fresh:false}:{ok:false,reason:'The House Chips ledger is unreadable. Its original data was left untouched.'};
    } catch (_) { return {ok:false,reason:'Browser storage is unavailable for House Chips.'}; }
  }
  function writePalaceWallet(state) {
    const serialized=JSON.stringify(state);
    if(serialized.length>180000)throw new Error('The House Chips ledger reached its safety limit.');
    localStorage.setItem(PALACE_WALLET_KEY,serialized);
    if(localStorage.getItem(PALACE_WALLET_KEY)!==serialized)throw new Error('The House Chips ledger could not be verified.');
  }
  function palaceSnapshotFrom(state) {
    const today=palaceToday();
    return Object.freeze({available:true,balance:state.balance,earned:state.earned,spent:state.spent,
      practiceRefillAvailable:state.balance<=PALACE_REFILL_THRESHOLD&&state.lastPracticeRefill!==today,
      practiceRefillAmount:PALACE_REFILL_CHIPS});
  }
  async function snapshotPalaceWallet() {
    const locks=typeof navigator!=='undefined'?navigator.locks:null;
    if(!locks?.request)return Object.freeze({available:false,balance:0,reason:'Safe browser storage locking is unavailable.'});
    try {
      const result=await locks.request(PALACE_WALLET_LOCK,{mode:'exclusive'},()=>{
        const loaded=readPalaceWallet();
        if(!loaded.ok)return {ok:false,reason:loaded.reason};
        if(loaded.fresh)writePalaceWallet(loaded.state);
        return {ok:true,state:loaded.state};
      });
      return result?.ok?palaceSnapshotFrom(result.state):Object.freeze({available:false,balance:0,reason:result?.reason||'The House Chips ledger is unavailable.'});
    } catch (_) { return Object.freeze({available:false,balance:0,reason:'The House Chips balance could not be read safely.'}); }
  }
  function notifyPalaceWallet() {
    const state=readPalaceWallet();
    const snapshot=state.ok?palaceSnapshotFrom(state.state):Object.freeze({available:false,balance:0,reason:state.reason});
    for(const listener of [...palaceSubscribers]){try{listener(snapshot);}catch(_){}}
    return snapshot;
  }
  function subscribePalaceWallet(listener) {
    if(typeof listener!=='function')return()=>{};
    palaceSubscribers.add(listener);
    return()=>palaceSubscribers.delete(listener);
  }
  async function applyPalaceGameDelta(delta,eventId) {
    if(!Number.isSafeInteger(delta)||delta===0||Math.abs(delta)>MAX_BALANCE||typeof eventId!=='string'||!/^[A-Za-z0-9:_-]{8,100}$/.test(eventId))return {ok:false,reason:'The House Chips transaction was invalid.'};
    const locks=typeof navigator!=='undefined'?navigator.locks:null;
    if(!locks?.request)return {ok:false,reason:'Safe browser storage locking is unavailable.'};
    try {
      const result=await locks.request(PALACE_WALLET_LOCK,{mode:'exclusive'},()=>{
        const loaded=readPalaceWallet();if(!loaded.ok)return {ok:false,balance:0,reason:loaded.reason};
        const state=loaded.state;
        if(state.transactions.some(item=>item.id===eventId))return {ok:true,duplicate:true,balance:state.balance};
        if(delta<0&&state.balance<Math.abs(delta))return {ok:false,balance:state.balance,reason:'Not enough House Chips.'};
        if(delta>0&&state.balance>MAX_BALANCE-delta)return {ok:false,balance:state.balance,reason:'The House Chips balance reached its safe limit.'};
        const before=state.balance;
        state.balance+=delta;
        if(delta<0)state.spent=Math.min(MAX_BALANCE,state.spent+Math.abs(delta));
        else state.earned=Math.min(MAX_BALANCE,state.earned+delta);
        state.transactions.push({id:eventId,delta,at:Date.now()});
        if(state.transactions.length>512)state.transactions.splice(0,state.transactions.length-512);
        try{writePalaceWallet(state);}catch(error){return {ok:false,balance:before,reason:String(error?.message||error).slice(0,180)};}
        return {ok:true,balance:state.balance};
      });
      if(result?.ok)notifyPalaceWallet();
      return result||{ok:false,reason:'The House Chips transaction could not be confirmed.'};
    } catch (_) { return {ok:false,reason:'The House Chips transaction could not be saved safely.'}; }
  }
  async function palacePracticeRefill() {
    const locks=typeof navigator!=='undefined'?navigator.locks:null;
    if(!locks?.request)return {ok:false,reason:'Safe browser storage locking is unavailable.'};
    try {
      const result=await locks.request(PALACE_WALLET_LOCK,{mode:'exclusive'},()=>{
        const loaded=readPalaceWallet();if(!loaded.ok)return {ok:false,reason:loaded.reason};
        const state=loaded.state,today=palaceToday();
        if(state.balance>PALACE_REFILL_THRESHOLD)return {ok:false,balance:state.balance,reason:'A practice refill is available when your balance is low.'};
        if(state.lastPracticeRefill===today)return {ok:false,balance:state.balance,reason:'Your free practice refill has already been used today.'};
        state.balance=PALACE_REFILL_CHIPS;state.earned=Math.min(MAX_BALANCE,state.earned+PALACE_REFILL_CHIPS);state.lastPracticeRefill=today;
        writePalaceWallet(state);
        return {ok:true,balance:state.balance};
      });
      if(result?.ok)notifyPalaceWallet();
      return result;
    } catch (_) { return {ok:false,reason:'The practice refill could not be saved safely.'}; }
  }

  function hasClaim(id) {
    const loaded = read();
    return !!(loaded.ok && loaded.state.claims.some(item => item.id === id));
  }
  function render() {
    const balanceNode = document.getElementById('curioidSparkBalance');
    const statusNode = document.getElementById('curioidSparkStatus');
    const summaryNode = document.getElementById('curioidSparkSummaryState');
    const state = snapshot();
    if (balanceNode) balanceNode.textContent = state.available ? state.balance.toLocaleString() : '-';
    if (summaryNode) summaryNode.textContent = !state.available ? 'UNAVAILABLE' : state.balance > 0 ? `${state.balance.toLocaleString()} SPARKS` : 'LOCAL';
    if (statusNode) {
      statusNode.textContent = !state.available ? state.reason : `${state.activityEarnedToday}/${ACTIVITY_DAILY_CAP} activity Sparks today · Daily Idea: optional${state.pendingRewards ? ` · ${state.pendingRewards} reward(s) queued` : ''}`;
    }
    document.documentElement.dataset.sparkWallet = state.available ? 'ready' : 'unavailable';
    for (const listener of [...subscribers]) { try { listener(state); } catch (_) {} }
  }
  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    subscribers.add(listener);
    return () => subscribers.delete(listener);
  }
  function rewardToast(amount, label) {
    if (amount <= 0) return;
    const node = document.getElementById('toast');
    if (!node) return;
    node.textContent = `+${amount} Sparks · ${label}`;
    node.classList.add('show');
    clearTimeout(rewardToast.timer);
    rewardToast.timer = setTimeout(() => node.classList.remove('show'), 2600);
  }
  function init() {
    document.querySelectorAll('[data-spark-palace-launch]').forEach(button => button.addEventListener('click', () => {
      if (typeof window.CurioidNavigateToProject === 'function') window.CurioidNavigateToProject('spark-palace');
    }));
    window.addEventListener('storage', event => { if (!event.key || event.key === KEY) render(); });
    render();
  }
  window.CurioidSparks = Object.freeze({
    snapshot, awardOnce, applyGameDelta, hasClaim, subscribe,
    constants: Object.freeze({ activityDailyCap: ACTIVITY_DAILY_CAP, dailySparkReward: DAILY_SPARK_REWARD }),
    refresh: render, notify: rewardToast
  });
  window.CurioidPalaceWallet = Object.freeze({
    snapshot: snapshotPalaceWallet, subscribe: subscribePalaceWallet, applyGameDelta: applyPalaceGameDelta,
    practiceRefill: palacePracticeRefill, getGameProfile, saveGameProfile, getPalaceRun, savePalaceRun, clearPalaceRun
  });
  window.addEventListener('storage',event=>{if(!event.key||event.key===PALACE_WALLET_KEY)notifyPalaceWallet();});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
