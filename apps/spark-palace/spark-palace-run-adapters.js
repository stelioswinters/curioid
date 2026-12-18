/* CURIOID Spark Palace run-cabinet adapters.
 * Pure, bounded local game rules. No wallet access, DOM injection, network access or audio.
 * The host owns rendering, persistence and the run lifecycle.
 */
(() => {
  'use strict';

  const API_VERSION = 2;
  const ROUTE_SEGMENTS = Object.freeze([
    Object.freeze({ id: 'clerk-favour', title: "The Clerk's Favour", effect: '+2 Run Chits' }),
    Object.freeze({ id: 'archive-stamp', title: 'Archive Stamp', effect: 'Add one floor-plan clue and +1 Chit' }),
    Object.freeze({ id: 'quiet-corridor', title: 'Quiet Corridor', effect: 'Restore 1 Stability, up to 3' }),
    Object.freeze({ id: 'loose-ticket', title: 'Loose Ticket', effect: '+4 Run Chits' }),
    Object.freeze({ id: 'misfiled-signal', title: 'Misfiled Signal', effect: '+5 Chits, lose 1 Stability' }),
    Object.freeze({ id: 'blank-reading', title: 'Blank Reading', effect: 'No change' })
  ]);
  // Preserve the original classic Fortune Wheel's 20-sector frequency:
  // 8×0, 4×0.5, 4×1, 2×2, 1×4 and 1×5. In the expedition these weights
  // select reviewed room modifiers instead of Spark multipliers or payouts.
  const FORTUNE_WHEEL_SEGMENTS = Object.freeze([
    Object.freeze({ id: 'blank-reading', title: 'Blank Reading', effect: 'The Floor Plan keeps its standard two-safe-room goal and one-Stability hazard cost.', safeGoal: 2, safeHint: false, forgiveFirstHazard: false, hazardStabilityCost: 1, weight: 8, probability: '8 / 20 · 40%' }),
    Object.freeze({ id: 'misfiled-signal', title: 'Misfiled Signal', effect: 'A misfiled warning makes each Floor Plan hazard cost 2 Stability.', safeGoal: 2, safeHint: false, forgiveFirstHazard: false, hazardStabilityCost: 2, weight: 4, probability: '4 / 20 · 20%' }),
    Object.freeze({ id: 'archive-stamp', title: 'Archive Stamp', effect: 'One safe Floor Plan tile is marked before you choose.', safeGoal: 2, safeHint: true, forgiveFirstHazard: false, hazardStabilityCost: 1, weight: 4, probability: '4 / 20 · 20%' }),
    Object.freeze({ id: 'clerk-favour', title: "The Clerk's Favour", effect: 'The Clerk accepts one safe room instead of the usual two.', safeGoal: 1, safeHint: false, forgiveFirstHazard: false, hazardStabilityCost: 1, weight: 2, probability: '2 / 20 · 10%' }),
    Object.freeze({ id: 'loose-ticket', title: 'Loose Ticket', effect: 'The first Floor Plan hazard is forgiven without losing Stability.', safeGoal: 2, safeHint: false, forgiveFirstHazard: true, hazardStabilityCost: 1, weight: 1, probability: '1 / 20 · 5%' }),
    Object.freeze({ id: 'quiet-corridor', title: 'Quiet Corridor', effect: 'Floor Plan hazards do not reduce Stability.', safeGoal: 2, safeHint: false, forgiveFirstHazard: false, hazardStabilityCost: 0, weight: 1, probability: '1 / 20 · 5%' })
  ]);
  const FORTUNE_WHEEL_BY_ID = new Map(FORTUNE_WHEEL_SEGMENTS.map(segment => [segment.id, segment]));
  const DEFAULT_MINE_MODIFIER = Object.freeze({ id:'standard', title:'Standard Floor Plan', effect:'Find two safe rooms; each hazard costs 1 Stability.', probability:null,
    safeGoal:2, safeHint:false, forgiveFirstHazard:false, hazardStabilityCost:1, freeHazardUsed:false });
  const FORTUNE_WHEEL_DRAW = Object.freeze(FORTUNE_WHEEL_SEGMENTS.flatMap(segment => Array.from({ length: segment.weight }, () => segment.id)));
  // Threshold Calibration uses a uniform 1–9 signal. Wider bands are safer;
  // the narrower band pays more temporary Chits when correctly predicted.
  const LIMBO_BANDS = Object.freeze([
    Object.freeze({ id: 'wide', title: 'Wide Band', min: 1, max: 6, chits: 2, probability: '6 / 9 · 66.67%' }),
    Object.freeze({ id: 'balanced', title: 'Balanced Band', min: 3, max: 7, chits: 4, probability: '5 / 9 · 55.56%' }),
    Object.freeze({ id: 'narrow', title: 'Narrow Band', min: 4, max: 6, chits: 8, probability: '3 / 9 · 33.33%' })
  ]);
  const LIMBO_BY_ID = new Map(LIMBO_BANDS.map(band => [band.id, band]));
  // Shared European single-zero wheel data: the classic roulette cabinet and
  // the expedition route adapter use the same pocket order and colour rules.
  const ROULETTE_ORDER = Object.freeze([0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]);
  const ROULETTE_GOLD = Object.freeze([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  const GOLD_POCKETS = new Set(ROULETTE_GOLD);
  const ROUTE_WHEEL_RULES = Object.freeze([
    Object.freeze({ id: 'gold', title: 'Gold pocket', effect: '+2 Run Chits', pockets: 18, probability: '18 / 37 · 48.65%' }),
    Object.freeze({ id: 'black', title: 'Black pocket', effect: '+1 Run Chit and one floor-plan clue', pockets: 18, probability: '18 / 37 · 48.65%' }),
    Object.freeze({ id: 'white-zero', title: 'White Zero', effect: '+5 Run Chits, lose 1 Stability', pockets: 1, probability: '1 / 37 · 2.70%' })
  ]);
  const ROUTE_WHEEL_BY_ID = new Map(ROUTE_WHEEL_RULES.map(rule => [rule.id, rule]));
  const ROUTE_POCKET_HISTORY = new Map(ROULETTE_ORDER.map(pocket => [`route-pocket-${pocket}`, routeOutcome(pocket)]));
  const LEGACY_ROUTE_HISTORY = new Map(ROUTE_SEGMENTS.map(segment => [`route-wheel-${segment.id}`, segment]));
  const ROUTE_WHEEL_HISTORY = new Map([...LEGACY_ROUTE_HISTORY, ...ROUTE_POCKET_HISTORY]);
  const ROUTE_WHEEL_HISTORY_KEYS = new Set([...ROUTE_WHEEL_HISTORY.keys(), ...ROUTE_WHEEL_RULES.map(rule => `route-wheel-${rule.id}`)]);
  const ALLOWED_ROUTE = new Set(['archive', 'cabinet', 'unlisted']);
  const ALLOWED_DOORS = new Set(['left', 'centre', 'right']);
  const ALLOWED_RELICS = new Set(['unfinished-map', 'soft-landing', 'quiet-bell', 'clerks-pencil', 'two-column-ledger', 'carbon-copy', 'mirror-token']);
  const ALLOWED_EVIDENCE = new Set(['floor-plan:58', 'receipt:00-59', 'case:missing-minute', 'boss:house-key']);
  const SEQUENCE_CLERK_STAKE = 3;
  const SEQUENCE_CLERK_MAX_GUESSES = 5;
  const SEQUENCE_CLERK_MAX_PAYOUT = 60;
  const SEQUENCE_RANKS = Object.freeze(['2','3','4','5','6','7','8','9','10','J','Q','K','A']);
  const SEQUENCE_SUITS = Object.freeze(['clubs','diamonds','hearts','spades']);
  const SEQUENCE_RANK_VALUE = new Map(SEQUENCE_RANKS.map((rank,index)=>[rank,index+2]));
  const SEQUENCE_CARD_IDS = Object.freeze(SEQUENCE_RANKS.flatMap(rank=>SEQUENCE_SUITS.map(suit=>`sequence-clerk-card-${rank}-${suit}`)));
  const SEQUENCE_HIT_IDS = Object.freeze(Array.from({length:SEQUENCE_CLERK_MAX_GUESSES},(_,index)=>`sequence-clerk-hit-${index+1}`));
  const SEQUENCE_MISS_IDS = Object.freeze(Array.from({length:SEQUENCE_CLERK_MAX_GUESSES},(_,index)=>`sequence-clerk-miss-${index+1}`));
  const ALLOWED_RUN_HISTORY = new Set([
    'route-archive', 'route-cabinet', 'route-unlisted', 'archive-correct', 'archive-misdirection',
    'repair-stability', 'repair-chits', 'dealer-memory-win', 'dealer-memory-tie', 'dealer-memory-partial',
    'dealer-memory-bust', 'dealer-memory-carbon-copy', 'boss-hand-carbon-copy', 'mines-mine', 'mines-safe', 'boss-door-left', 'boss-door-centre',
    'boss-door-right', 'boss-hand-win', 'boss-hand-tie', 'boss-hand-loss', 'boss-hand-bust',
    'boss-hand-resolved', 'boss-key-found', 'boss-key-missed', 'run-failed', 'run-completed', 'run-abandoned',
    ...[...ROUTE_WHEEL_HISTORY_KEYS],
    ...[...ALLOWED_RELICS].map(id => `relic-${id}`),
    'relic-clerks-pencil-used', 'relic-carbon-copy-used', 'relic-mirror-token-used',
    'tower-result-hazard', 'tower-result-summit',
    ...Array.from({ length: 5 }, (_, index) => `tower-result-bank-${index + 1}`),
    'act2-open-lane-dash', 'lane-dash-result-summit', 'plinko-result-slot-0', 'plinko-result-slot-1', 'plinko-result-slot-2', 'plinko-result-slot-3', 'plinko-result-slot-4', 'plinko-result-slot-5', 'plinko-result-slot-6',
    'coin-toss-call-heads','coin-toss-call-tails','coin-toss-result-heads','coin-toss-result-tails',
    'sequence-clerk-open','sequence-clerk-banked','sequence-clerk-summit','sequence-clerk-busted',
    'act2-open-craps','act2-open-bingo','bingo-result-win','bingo-result-miss','craps-result-natural-win','craps-result-craps-loss','craps-result-point-win','craps-result-seven-out','craps-result-cap-push',
    ...SEQUENCE_CARD_IDS, ...SEQUENCE_HIT_IDS, ...SEQUENCE_MISS_IDS,
    ...Array.from({ length: 6 }, (_, index) => `lane-dash-result-hazard-${index + 1}`),
    ...Array.from({ length: 5 }, (_, index) => `lane-dash-result-bank-${index + 1}`),
    ...Array.from({ length: 6 }, (_, index) => [`lane-dash-lane-${index + 1}-safe`, `lane-dash-lane-${index + 1}-hazard`]).flat(),
    ...Array.from({ length: 6 }, (_, index) => [`plinko-peg-${index + 1}-left`, `plinko-peg-${index + 1}-right`]).flat(),
    'route-wheel-clerks-pencil-reroll', 'echo-dice-hit', 'echo-dice-miss', 'parcel-drop-completed',
    'act2-branch-clerk', 'act2-branch-chance', 'act2-branch-cabinets', 'act2-open-dice', 'act2-open-tower',
    'lift-target-short', 'lift-target-long', 'lift-safe-short', 'lift-hazard-short', 'lift-floor-1-safe', 'lift-floor-1-hazard', 'lift-floor-2-safe', 'lift-floor-2-hazard',
    'lift-result-short-safe', 'lift-result-short-hazard', 'lift-result-long-safe', 'lift-result-long-hazard',
    'limbo-hit', 'limbo-miss', 'fortune-wheel-free-hazard-used',
    ...FORTUNE_WHEEL_SEGMENTS.map(segment => `fortune-wheel-result-${segment.id}`),
    ...LIMBO_BANDS.map(band => `limbo-band-${band.id}`),
    ...Array.from({ length: 9 }, (_, index) => `limbo-signal-${index + 1}`),
    ...['low','seven','high'].map(id => `echo-dice-target-${id}`),
    ...Array.from({ length: 11 }, (_, index) => `echo-dice-sum-${index + 2}`),
    ...Array.from({ length: 32 }, (_, index) => `parcel-path-${index.toString(2).padStart(5, '0')}`),
    ...Array.from({ length: 6 }, (_, index) => `parcel-bucket-${index}`),
    ...Array.from({ length: 6 }, (_, floor) => [0,1,2].flatMap(door => [`tower-floor-${floor}-safe-${door}`, `tower-floor-${floor}-trap-${door}`, `tower-floor-${floor}-pick-${door}`])).flat(),
    ...Array.from({ length: 10 }, (_, index) => [`boss-bankroll-claim-${index}`, `boss-bankroll-open-${index}`]).flat(),
    ...Array.from({ length: 3 }, (_, index) => `boss-bankroll-no-deal-${index + 1}`),
    'boss-bankroll-counter-success','boss-bankroll-counter-failed',
    'boss-bankroll-wild-vault-credit','boss-bankroll-wild-offer-boost','boss-bankroll-wild-scrip-tax','boss-bankroll-wild-audit-mark',
    'boss-bankroll-resolved-deal','boss-bankroll-resolved-keep','boss-bankroll-resolved-swap','relic-soft-landing-used'
  ]);
  for (let pocket = 0; pocket <= 36; pocket += 1) ALLOWED_RUN_HISTORY.add(`route-pocket-${pocket}`);
  for (let roll = 1; roll <= 20; roll += 1) for (let first = 1; first <= 6; first += 1) for (let second = 1; second <= 6; second += 1) ALLOWED_RUN_HISTORY.add(`craps-roll-${roll}-${first}-${second}`);
  for (const point of [4,5,6,8,9,10]) ALLOWED_RUN_HISTORY.add(`craps-point-${point}`);
  const GRAPH_ROUTE_OPTIONS = Object.freeze(['archive', 'cabinet', 'unlisted']);
  const GRAPH_BRANCH_OPTIONS = Object.freeze(['clerk', 'chance', 'cabinets']);
  const GRAPH_CHANCE_OPTIONS = Object.freeze(['dice', 'parcel', 'fortune', 'limbo']);
  const GRAPH_CHANCE_OPTIONS_V4 = Object.freeze([...GRAPH_CHANCE_OPTIONS, 'craps']);
  const GRAPH_CHANCE_OPTIONS_V5 = Object.freeze([...GRAPH_CHANCE_OPTIONS_V4, 'bingo']);
  const GRAPH_RELIC_OPTIONS = Object.freeze([...ALLOWED_RELICS]);
  // v1-v6 offers are frozen for deterministic replay. v7 excludes keepsakes
  // whose only relevant encounters have already passed before the Service Desk.
  const GRAPH_RELIC_OPTIONS_V7 = Object.freeze(GRAPH_RELIC_OPTIONS.filter(id => !['soft-landing', 'clerks-pencil'].includes(id)));
  const GRAPH_RELIC_SYNERGY_PARTNERS = Object.freeze({
    'unfinished-map':'quiet-bell', 'quiet-bell':'unfinished-map',
    'two-column-ledger':'carbon-copy', 'carbon-copy':'two-column-ledger',
    'soft-landing':'mirror-token', 'mirror-token':'soft-landing'
  });
  // In v7, Double Cushion is intentionally one-way: Soft Landing can be
  // selected before the Mine encounter and Mirror Token at the desk. The
  // reverse offer is too late to protect the Mine encounter.
  const GRAPH_RELIC_SYNERGY_PARTNERS_V7 = Object.freeze({
    'unfinished-map':'quiet-bell', 'quiet-bell':'unfinished-map',
    'two-column-ledger':'carbon-copy', 'carbon-copy':'two-column-ledger',
    'soft-landing':'mirror-token'
  });

  function createSeededPicker(seed, salt) {
    let state = ((seed >>> 0) ^ (salt >>> 0)) >>> 0;
    if (!state) state = 0x9e3779b9;
    return max => {
      if (!integer(max, 1, 0x100000000)) throw new RangeError('Graph random range is invalid.');
      const limit = Math.floor(0x100000000 / max) * max;
      while (true) {
        let x = state;
        x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
        state = (x >>> 0) || 0x9e3779b9;
        if (state < limit) return state % max;
      }
    };
  }
  function shuffled(source, pick) {
    const result = [...source];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const other = pick(index + 1);
      [result[index], result[other]] = [result[other], result[index]];
    }
    return result;
  }
  function buildExpeditionGraph(seed, keepsakeId, version) {
    if (!integer(seed, 1, 0xffffffff) || !ALLOWED_RELICS.has(keepsakeId) || ![1, 2, 3, 4, 5, 6, 7, 8].includes(version)) return null;
    const pickOrder = createSeededPicker(seed, 0x6d2b79f5);
    const pickOptions = createSeededPicker(seed, 0x1b873593);
    const routeOrder = shuffled(GRAPH_ROUTE_OPTIONS, pickOrder);
    const branchOrder = shuffled(GRAPH_BRANCH_OPTIONS, pickOrder);
    // v1 is kept for already-saved/exported v1.522 expeditions. New runs use
    // v2, which varies the actual available corridor and act-branch topology.
    // The Unlisted Door is always present because one authored contract
    // explicitly asks the player to take it; the other corridors stay seeded.
    const routeOptions = version === 1
      ? routeOrder
      : shuffled(['unlisted', ...shuffled(GRAPH_ROUTE_OPTIONS.filter(id => id !== 'unlisted'), pickOrder).slice(0, 1 + pickOrder(2))], pickOrder);
    // The Clerk's Counter is always available because one authored contract
    // requires recovering its missing-minute case clue. The other branch
    // families remain seed-selected, so the route still has meaningful variety.
    const branchOptions = version === 1
      ? branchOrder
      : shuffled(['clerk', ...shuffled(GRAPH_BRANCH_OPTIONS.filter(id => id !== 'clerk'), pickOrder).slice(0, 1 + pickOrder(2))], pickOrder);
    const chancePool = version >= 5 ? GRAPH_CHANCE_OPTIONS_V5 : version >= 4 ? GRAPH_CHANCE_OPTIONS_V4 : GRAPH_CHANCE_OPTIONS;
    const chanceOptions = shuffled(chancePool, pickOptions).slice(0, 3);
    // If the starting keepsake belongs to an authored synergy, always make
    // its counterpart available at the Service Desk. The other offers remain
    // seeded choices, so the guaranteed opportunity never becomes a forced pick.
    const serviceRelicPool = version >= 7 ? GRAPH_RELIC_OPTIONS_V7 : GRAPH_RELIC_OPTIONS;
    const synergyPartners = version >= 7 ? GRAPH_RELIC_SYNERGY_PARTNERS_V7 : GRAPH_RELIC_SYNERGY_PARTNERS;
    const synergyPartner = synergyPartners[keepsakeId] || null;
    const otherRelics = shuffled(serviceRelicPool.filter(id => id !== keepsakeId && id !== synergyPartner), pickOptions)
      .slice(0, synergyPartner ? 2 : 3);
    const relicOptions = shuffled([...(synergyPartner ? [synergyPartner] : []), ...otherRelics], pickOptions);
    const nodes = [
      { id: 'entry', family: 'entry', act: 0, title: 'Reception' },
      ...routeOptions.map(id => ({ id: `route-${id}`, family: 'route', act: 0, title: id === 'craps' ? 'Point Clerk' : id })),
      { id: 'dealer-memory', family: 'cabinet', act: 0, title: 'Dealer’s Memory' },
      { id: 'department', family: 'branch', act: 1, title: 'Department of Outcomes' },
      ...branchOptions.map(id => ({ id: `branch-${id}`, family: 'branch', act: 1, title: id === 'craps' ? 'Point Clerk' : id })),
      ...(branchOptions.includes('clerk') ? [
        { id: 'clerk-update-map', family: 'archive', act: 1, title: 'Update the floor plan' },
        { id: 'clerk-remove-receipt', family: 'archive', act: 1, title: 'Remove the receipt entry' }
      ] : []),
      ...(branchOptions.includes('chance') ? chanceOptions.map(id => ({ id: `chance-${id}`, family: id === 'fortune' ? 'anomaly' : 'risk', act: 1, title: id === 'craps' ? 'Point Clerk' : id === 'bingo' ? 'Registry Bingo' : id === 'bingo' ? 'Registry Bingo' : id })) : []),
      ...(branchOptions.includes('cabinets') ? [
        { id: 'cabinet-lift', family: 'cabinet', act: 1, title: 'Ascending Lift' },
        { id: 'cabinet-vaults', family: 'cabinet', act: 1, title: version === 1 ? 'Three Vaults' : 'Spark Tower' },
        ...(version >= 2 ? [{ id: 'cabinet-lane-dash', family: 'cabinet', act: 1, title: 'Lane Dash' }, { id: 'cabinet-plinko', family: 'cabinet', act: 1, title: 'Plinko' }, { id: 'cabinet-coin-toss', family: 'cabinet', act: 1, title: 'Palace Coin Toss' }] : []),
        ...(version >= 3 ? [{ id: 'cabinet-sequence-clerk', family: 'cabinet', act: 1, title: 'Sequence Clerk' }] : [])
      ] : []),
      { id: 'unmarked-floor', family: 'risk', act: 1, title: 'Unmarked Floor Plan' },
      { id: 'service-desk', family: 'repair', act: 2, title: 'Service Desk' },
      { id: 'service-stability', family: 'repair', act: 2, title: 'Restore Stability' },
      { id: 'service-chits', family: 'repair', act: 2, title: 'Take Run Chits' },
      ...relicOptions.map(id => ({ id: `service-relic-${id}`, family: 'relic', act: 2, title: id === 'craps' ? 'Point Clerk' : id })),
      { id: 'missing-room', family: 'boss', act: 2, title: 'The Missing Room' },
      { id: 'receipt', family: 'archive', act: 2, title: 'Registry Receipt' }
    ];
    const edges = [];
    const connect = (from, to) => edges.push([from, to]);
    routeOptions.forEach(id => connect('entry', `route-${id}`));
    routeOptions.forEach(id => connect(`route-${id}`, 'dealer-memory'));
    connect('dealer-memory', 'department');
    branchOptions.forEach(id => connect('department', `branch-${id}`));
    if (branchOptions.includes('clerk')) ['clerk-update-map', 'clerk-remove-receipt'].forEach(id => connect('branch-clerk', id));
    if (branchOptions.includes('chance')) chanceOptions.forEach(id => connect('branch-chance', `chance-${id}`));
    if (branchOptions.includes('cabinets')) ['cabinet-lift', 'cabinet-vaults', ...(version >= 2 ? ['cabinet-lane-dash', 'cabinet-plinko', 'cabinet-coin-toss'] : []), ...(version >= 3 ? ['cabinet-sequence-clerk'] : [])].forEach(id => connect('branch-cabinets', id));
    const actTwoChoices = [
      ...(branchOptions.includes('clerk') ? ['clerk-update-map', 'clerk-remove-receipt'] : []),
      ...(branchOptions.includes('chance') ? chanceOptions.map(id => `chance-${id}`) : []),
      ...(branchOptions.includes('cabinets') ? ['cabinet-lift', 'cabinet-vaults', ...(version >= 2 ? ['cabinet-lane-dash', 'cabinet-plinko', 'cabinet-coin-toss'] : []), ...(version >= 3 ? ['cabinet-sequence-clerk'] : [])] : [])
    ];
    actTwoChoices.forEach(id => connect(id, 'unmarked-floor'));
    connect('unmarked-floor', 'service-desk');
    ['service-stability', 'service-chits', ...relicOptions.map(id => `service-relic-${id}`)].forEach(id => {
      connect('service-desk', id); connect(id, 'missing-room');
    });
    connect('missing-room', 'receipt');
    const graph = {
      version, seed, keepsakeId, nodes, edges,
      routeOptions, branchOptions, chanceOptions, relicOptions
    };
    return validateExpeditionGraph(graph) ? graph : null;
  }
  function generateExpeditionGraph(seed, keepsakeId = 'unfinished-map', version = 2) {
    return buildExpeditionGraph(seed, keepsakeId, version);
  }
  function validateExpeditionGraph(graph) {
    if (!plain(graph) || ![1, 2, 3, 4, 5, 6, 7, 8].includes(graph.version) || !integer(graph.seed, 1, 0xffffffff) || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) return false;
    const version = graph.version;
    const validChoices = (items, allowed, minimum, maximum) => Array.isArray(items) && items.length >= minimum && items.length <= maximum && new Set(items).size === items.length && items.every(id => allowed.includes(id));
    const routeMax = version === 1 ? 3 : 3;
    const branchMax = version === 1 ? 3 : 3;
    if (!validChoices(graph.routeOptions, GRAPH_ROUTE_OPTIONS, version === 1 ? 3 : 2, routeMax)) return false;
    if (!validChoices(graph.branchOptions, GRAPH_BRANCH_OPTIONS, version === 1 ? 3 : 2, branchMax)) return false;
    if (version >= 2 && (!graph.routeOptions.includes('unlisted') || !graph.branchOptions.includes('clerk'))) return false;
    if (!validChoices(graph.chanceOptions, version >= 5 ? GRAPH_CHANCE_OPTIONS_V5 : version >= 4 ? GRAPH_CHANCE_OPTIONS_V4 : GRAPH_CHANCE_OPTIONS, 3, 3)) return false;
    const serviceRelicPool = version >= 7 ? GRAPH_RELIC_OPTIONS_V7 : GRAPH_RELIC_OPTIONS;
    const synergyPartners = version >= 7 ? GRAPH_RELIC_SYNERGY_PARTNERS_V7 : GRAPH_RELIC_SYNERGY_PARTNERS;
    if (!ALLOWED_RELICS.has(graph.keepsakeId) || !validChoices(graph.relicOptions, serviceRelicPool.filter(id => id !== graph.keepsakeId), 3, 3)) return false;
    const requiredSynergyPartner = synergyPartners[graph.keepsakeId];
    if (requiredSynergyPartner && !graph.relicOptions.includes(requiredSynergyPartner)) return false;

    const expectedNodes = [
      { id: 'entry', family: 'entry', act: 0, title: 'Reception' },
      ...graph.routeOptions.map(id => ({ id: `route-${id}`, family: 'route', act: 0, title: id === 'craps' ? 'Point Clerk' : id })),
      { id: 'dealer-memory', family: 'cabinet', act: 0, title: 'Dealer’s Memory' },
      { id: 'department', family: 'branch', act: 1, title: 'Department of Outcomes' },
      ...graph.branchOptions.map(id => ({ id: `branch-${id}`, family: 'branch', act: 1, title: id === 'craps' ? 'Point Clerk' : id })),
      ...(graph.branchOptions.includes('clerk') ? [
        { id: 'clerk-update-map', family: 'archive', act: 1, title: 'Update the floor plan' },
        { id: 'clerk-remove-receipt', family: 'archive', act: 1, title: 'Remove the receipt entry' }
      ] : []),
      ...(graph.branchOptions.includes('chance') ? graph.chanceOptions.map(id => ({ id: `chance-${id}`, family: id === 'fortune' ? 'anomaly' : 'risk', act: 1, title: id === 'craps' ? 'Point Clerk' : id === 'bingo' ? 'Registry Bingo' : id === 'bingo' ? 'Registry Bingo' : id })) : []),
      ...(graph.branchOptions.includes('cabinets') ? [
        { id: 'cabinet-lift', family: 'cabinet', act: 1, title: 'Ascending Lift' },
        { id: 'cabinet-vaults', family: 'cabinet', act: 1, title: version === 1 ? 'Three Vaults' : 'Spark Tower' },
        ...(version >= 2 ? [{ id: 'cabinet-lane-dash', family: 'cabinet', act: 1, title: 'Lane Dash' }, { id: 'cabinet-plinko', family: 'cabinet', act: 1, title: 'Plinko' }, { id: 'cabinet-coin-toss', family: 'cabinet', act: 1, title: 'Palace Coin Toss' }] : []),
        ...(version >= 3 ? [{ id: 'cabinet-sequence-clerk', family: 'cabinet', act: 1, title: 'Sequence Clerk' }] : [])
      ] : []),
      { id: 'unmarked-floor', family: 'risk', act: 1, title: 'Unmarked Floor Plan' },
      { id: 'service-desk', family: 'repair', act: 2, title: 'Service Desk' },
      { id: 'service-stability', family: 'repair', act: 2, title: 'Restore Stability' },
      { id: 'service-chits', family: 'repair', act: 2, title: 'Take Run Chits' },
      ...graph.relicOptions.map(id => ({ id: `service-relic-${id}`, family: 'relic', act: 2, title: id === 'craps' ? 'Point Clerk' : id })),
      { id: 'missing-room', family: 'boss', act: 2, title: 'The Missing Room' },
      { id: 'receipt', family: 'archive', act: 2, title: 'Registry Receipt' }
    ];
    if (JSON.stringify(graph.nodes) !== JSON.stringify(expectedNodes)) return false;

    const expectedEdges = [];
    const connect = (from, to) => expectedEdges.push([from, to]);
    graph.routeOptions.forEach(id => connect('entry', `route-${id}`));
    graph.routeOptions.forEach(id => connect(`route-${id}`, 'dealer-memory'));
    connect('dealer-memory', 'department');
    graph.branchOptions.forEach(id => connect('department', `branch-${id}`));
    if (graph.branchOptions.includes('clerk')) ['clerk-update-map', 'clerk-remove-receipt'].forEach(id => connect('branch-clerk', id));
    if (graph.branchOptions.includes('chance')) graph.chanceOptions.forEach(id => connect('branch-chance', `chance-${id}`));
    if (graph.branchOptions.includes('cabinets')) ['cabinet-lift', 'cabinet-vaults', ...(version >= 2 ? ['cabinet-lane-dash', 'cabinet-plinko', 'cabinet-coin-toss'] : []), ...(version >= 3 ? ['cabinet-sequence-clerk'] : [])].forEach(id => connect('branch-cabinets', id));
    const actTwoChoices = [
      ...(graph.branchOptions.includes('clerk') ? ['clerk-update-map', 'clerk-remove-receipt'] : []),
      ...(graph.branchOptions.includes('chance') ? graph.chanceOptions.map(id => `chance-${id}`) : []),
      ...(graph.branchOptions.includes('cabinets') ? ['cabinet-lift', 'cabinet-vaults', ...(version >= 2 ? ['cabinet-lane-dash', 'cabinet-plinko', 'cabinet-coin-toss'] : []), ...(version >= 3 ? ['cabinet-sequence-clerk'] : [])] : [])
    ];
    actTwoChoices.forEach(id => connect(id, 'unmarked-floor'));
    connect('unmarked-floor', 'service-desk');
    ['service-stability', 'service-chits', ...graph.relicOptions.map(id => `service-relic-${id}`)].forEach(id => {
      connect('service-desk', id); connect(id, 'missing-room');
    });
    connect('missing-room', 'receipt');
    if (JSON.stringify(graph.edges) !== JSON.stringify(expectedEdges)) return false;

    const ids = graph.nodes.map(node => node?.id);
    if (ids.length !== expectedNodes.length || new Set(ids).size !== ids.length || !ids.includes('entry') || !ids.includes('receipt')) return false;
    const idSet = new Set(ids), adjacency = new Map(ids.map(id => [id, []])), indegree = new Map(ids.map(id => [id, 0]));
    const edgeKeys = new Set();
    for (const edge of graph.edges) {
      if (!Array.isArray(edge) || edge.length !== 2 || !idSet.has(edge[0]) || !idSet.has(edge[1]) || edge[0] === edge[1]) return false;
      const key = `${edge[0]}\u0000${edge[1]}`;
      if (edgeKeys.has(key)) return false;
      edgeKeys.add(key); adjacency.get(edge[0]).push(edge[1]); indegree.set(edge[1], indegree.get(edge[1]) + 1);
    }
    const queue = ids.filter(id => indegree.get(id) === 0), ordered = [];
    while (queue.length) {
      const id = queue.shift(); ordered.push(id);
      for (const next of adjacency.get(id)) {
        indegree.set(next, indegree.get(next) - 1);
        if (indegree.get(next) === 0) queue.push(next);
      }
    }
    if (ordered.length !== ids.length) return false;
    const reachable = start => {
      const seen = new Set([start]), pending = [start];
      while (pending.length) for (const next of adjacency.get(pending.pop()) || []) if (!seen.has(next)) { seen.add(next); pending.push(next); }
      return seen;
    };
    const fromEntry = reachable('entry');
    if (fromEntry.size !== ids.length) return false;
    for (const id of ids) if (!reachable(id).has('receipt')) return false;
    return true;
  }
  function getRunExpeditionGraph(run) {
    if (!plain(run) || !integer(run.initialSeed, 1, 0xffffffff)) return null;
    const version = run.routeGraphVersion === undefined ? 1 : run.routeGraphVersion;
    return generateExpeditionGraph(run.initialSeed, run.keepsakeId, version);
  }


  const STEP_CONTEXT = Object.freeze({
    'roulette-route': Object.freeze({ step: 'route', stepIndex: 0, actIndex: 0 }),
    'archive-cabinets': Object.freeze({ step: 'archive', stepIndex: 2, actIndex: 1 }),
    blackjack: Object.freeze({ step: 'blackjack', stepIndex: 1, actIndex: 1 }),
    mines: Object.freeze({ step: 'mines', stepIndex: 3, actIndex: 2 }),
    'composite-boss': Object.freeze({ step: 'boss', stepIndex: 5, actIndex: 3 })
  });

  function plain(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  }
  function integer(value, min, max) {
    return Number.isSafeInteger(value) && value >= min && value <= max;
  }
  function rouletteColor(pocket) {
    if (!integer(pocket, 0, 36)) return null;
    if (pocket === 0) return 'white-zero';
    return GOLD_POCKETS.has(pocket) ? 'gold' : 'black';
  }
  function routeOutcome(pocket) {
    const color = rouletteColor(pocket);
    const rule = ROUTE_WHEEL_BY_ID.get(color);
    return color && rule ? Object.freeze({ id: color, pocket, color, title: rule.title, effect: rule.effect, probability: rule.probability }) : null;
  }
  const LANE_DASH_STAKE = 3;
  const LANE_DASH_LANES = 6;
  const PLINKO_STAKE = 3;
  const PLINKO_MULTIPLIERS = Object.freeze([3, 1.5, 1, 0.35, 1, 1.5, 3]);
  const PLINKO_PATH_COUNTS = Object.freeze([1, 6, 15, 20, 15, 6, 1]);
  const PLINKO_PAYOUTS = Object.freeze(PLINKO_MULTIPLIERS.map(multiplier => Math.round(PLINKO_STAKE * multiplier)));
  const COIN_TOSS_STAKE = 10;
  const COIN_TOSS_PAYOUT = 19;
  const CRAPS_STAKE = 4;
  const CRAPS_MAX_ROLLS = 20;
  const BINGO_STAKE = 4;
  const BINGO_MAX_CALLS = 35;
  const BINGO_PAYOUT = 14;
  const CRAPS_RESULTS = Object.freeze(['craps-result-natural-win','craps-result-craps-loss','craps-result-point-win','craps-result-seven-out','craps-result-cap-push']);

  function createSequenceDeck() {
    return SEQUENCE_RANKS.flatMap(rank => SEQUENCE_SUITS.map(suit => ({ rank, suit })));
  }
  function sequenceClerkCardsFromHistory(history) {
    return (Array.isArray(history) ? history : []).filter(key => key.startsWith('sequence-clerk-card-')).map(key => {
      const parts = key.slice('sequence-clerk-card-'.length).split('-');
      return { rank: parts[0], suit: parts[1] };
    });
  }
  function sequenceCardsCanBeGuessed(history) {
    const cards = sequenceClerkCardsFromHistory(history);
    if (!cards.length || cards.length > SEQUENCE_CLERK_MAX_GUESSES + 1) return false;
    const ids = cards.map(card => `${card.rank}-${card.suit}`);
    return ids.every((id,index) => index === ids.indexOf(id)) && cards.every(card => SEQUENCE_RANK_VALUE.has(card.rank) && SEQUENCE_SUITS.includes(card.suit));
  }
  function sequenceClerkOdds(cards, direction) {
    if (!Array.isArray(cards) || !cards.length || !['high','low'].includes(direction)) return { count:0, total:0, probability:0 };
    const used = new Set(cards.map(card => `${card.rank}-${card.suit}`));
    const remaining = createSequenceDeck().filter(card => !used.has(`${card.rank}-${card.suit}`));
    const rank = SEQUENCE_RANK_VALUE.get(cards.at(-1).rank);
    const count = remaining.filter(card => direction === 'high' ? SEQUENCE_RANK_VALUE.get(card.rank) > rank : SEQUENCE_RANK_VALUE.get(card.rank) < rank).length;
    return { count, total:remaining.length, probability:remaining.length ? count / remaining.length : 0 };
  }
  function sequenceClerkMultiplier(cards, guesses) {
    if (!Array.isArray(cards) || !Array.isArray(guesses) || cards.length < 1) return 1;
    let multiplier = 1;
    for (let index = 0; index < guesses.length && index + 1 < cards.length; index += 1) {
      const before = cards[index];
      const used = new Set(cards.slice(0, index + 1).map(card => `${card.rank}-${card.suit}`));
      const remaining = createSequenceDeck().filter(card => !used.has(`${card.rank}-${card.suit}`));
      const rank = SEQUENCE_RANK_VALUE.get(before.rank);
      const count = remaining.filter(card => guesses[index] === 'high' ? SEQUENCE_RANK_VALUE.get(card.rank) > rank : SEQUENCE_RANK_VALUE.get(card.rank) < rank).length;
      if (!count || !remaining.length) break;
      multiplier *= 0.95 / (count / remaining.length);
    }
    return Number.isFinite(multiplier) ? multiplier : 1;
  }
  function sequenceCardHistoryKey(card) { return `sequence-clerk-card-${card.rank}-${card.suit}`; }

  const BINGO_COLUMN_RANGES = Object.freeze([[1,15],[16,30],[31,45],[46,60],[61,75]]);
  function encodeBingoValues(values) { return values.map(value => Number(value).toString(36).padStart(2,'0')).join(''); }
  function decodeBingoValues(encoded, minimum, maximum) {
    if (typeof encoded !== 'string' || encoded.length % 2 !== 0 || encoded.length / 2 > maximum || encoded.length / 2 < minimum) return null;
    const values=[];
    for (let index=0; index<encoded.length; index+=2) {
      const value=parseInt(encoded.slice(index,index+2),36);
      if (!Number.isInteger(value) || value<1 || value>75 || value.toString(36).padStart(2,'0')!==encoded.slice(index,index+2)) return null;
      values.push(value);
    }
    return values;
  }
  function bingoCardHistoryKey(card) { return `bingo-card-${encodeBingoValues(card.flat().filter((_,index)=>index!==12))}`; }
  function bingoCallsHistoryKey(calls) { return `bingo-calls-${encodeBingoValues(calls)}`; }
  function bingoCardFromHistory(history) {
    const key=(Array.isArray(history)?history:[]).find(item=>item.startsWith('bingo-card-'));
    if (!key) return null;
    const values=decodeBingoValues(key.slice('bingo-card-'.length),24,24);
    if (!values || new Set(values).size!==24) return null;
    const card=Array.from({length:5},()=>Array(5).fill(null));
    let index=0;
    for (let row=0;row<5;row+=1) for (let column=0;column<5;column+=1) {
      if (row===2&&column===2) card[row][column]='★';
      else {
        const value=values[index++], range=BINGO_COLUMN_RANGES[column];
        if (value<range[0]||value>range[1]) return null;
        card[row][column]=value;
      }
    }
    return card;
  }
  function bingoCallsFromHistory(history) {
    const key=(Array.isArray(history)?history:[]).find(item=>item.startsWith('bingo-calls-'));
    if (!key) return [];
    const calls=decodeBingoValues(key.slice('bingo-calls-'.length),1,BINGO_MAX_CALLS);
    return calls && new Set(calls).size===calls.length ? calls : null;
  }
  function bingoHasLine(card,calls) {
    if (!Array.isArray(card)||card.length!==5||!Array.isArray(calls)) return false;
    const called=new Set(calls);
    const marked=(row,column)=>row===2&&column===2 || called.has(card[row]?.[column]);
    for (let row=0;row<5;row+=1) if ([0,1,2,3,4].every(column=>marked(row,column))) return true;
    for (let column=0;column<5;column+=1) if ([0,1,2,3,4].every(row=>marked(row,column))) return true;
    return [0,1,2,3,4].every(index=>marked(index,index)) || [0,1,2,3,4].every(index=>marked(index,4-index));
  }
  function generateBingoCard(run) {
    const columns=BINGO_COLUMN_RANGES.map(([minimum,maximum])=>{
      const pool=Array.from({length:maximum-minimum+1},(_,index)=>minimum+index);
      const selected=[];
      for(let index=0;index<5;index+=1) selected.push(pool.splice(random(run,pool.length),1)[0]);
      return selected;
    });
    return Array.from({length:5},(_,row)=>Array.from({length:5},(_,column)=>row===2&&column===2?'★':columns[column][row]));
  }
  function replaceHistoryPrefix(run,prefix,key) {
    if (!Array.isArray(run.history)) run.history=[];
    run.history=run.history.filter(item=>!item.startsWith(prefix));
    pushHistory(run,key);
  }
  function allowedRunHistoryKey(key) {
    return typeof key === 'string' && (ALLOWED_RUN_HISTORY.has(key) || /^bingo-card-(?:[0-9a-z]{2}){24}$/.test(key) || /^bingo-calls-(?:[0-9a-z]{2}){1,35}$/.test(key));
  }
  function validRunHistory(value) {
    return Array.isArray(value) && value.length <= 56 && new Set(value).size === value.length && value.every(allowedRunHistoryKey);
  }
  function laneDashMultiplier(lane) { return Number(((0.96 / 0.72) ** lane).toFixed(2)); }
  function laneDashPayout(lane) { return Math.round(LANE_DASH_STAKE * laneDashMultiplier(lane)); }
  function random(run, max) {
    if (!integer(max, 1, 128)) throw new RangeError('Random range is outside the adapter contract.');
    const limit = Math.floor(0x100000000 / max) * max;
    // Xorshift32 is deterministic for replay; rejection avoids modulo bias.
    // The generator has a non-zero full-period cycle, so a valid sample exists.
    while (true) {
      let x = run.seed >>> 0;
      x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
      run.seed = (x >>> 0) || 0x9e3779b9;
      const value = run.seed;
      if (value < limit) return value % max;
    }
  }
  function pushHistory(run, key) {
    if (!Array.isArray(run.history)) run.history = [];
    if (run.history.length < 56 && typeof key === 'string' && !run.history.includes(key)) run.history.push(key);
  }
  function addEvidence(run, id) {
    if (!Array.isArray(run.evidenceIds)) run.evidenceIds = [];
    if (!run.evidenceIds.includes(id) && run.evidenceIds.length < 8) run.evidenceIds.push(id);
  }
  function enterStep(run, step, index) {
    run.step = step;
    run.stepIndex = index;
    run.actIndex = step === 'route' ? 0 : step === 'blackjack' || step === 'archive' ? 1 : step === 'mines' || step === 'repair' ? 2 : 3;
  }
  function finish(run, status, key) {
    run.status = status;
    run.step = 'receipt';
    run.stepIndex = 6;
    run.actIndex = 3;
    run.completedAt = Date.now();
    if (key) pushHistory(run, key);
  }
  function cardValue(card) {
    if (integer(card, 2, 11)) return card;
    const rank = plain(card) ? card.r : card;
    if (rank === 'A') return 11;
    if (rank === 'K' || rank === 'Q' || rank === 'J') return 10;
    const parsed = typeof rank === 'string' && /^([2-9]|10)$/.test(rank) ? Number(rank) : NaN;
    return integer(parsed, 2, 10) ? parsed : null;
  }
  function cardTotal(cards) {
    if (!Array.isArray(cards)) return 0;
    let total = 0;
    let softAces = 0;
    for (const card of cards) {
      const value = cardValue(card);
      if (value === null) return 0;
      total += value;
      if (value === 11) softAces += 1;
    }
    while (total > 21 && softAces > 0) {
      total -= 10;
      softAces -= 1;
    }
    return total;
  }
  // The Broker's Vault adapts the uploaded BANKROLL RUSH case-and-banker loop
  // into a temporary-Chit mini-boss. The ten-value board and four WILD seals
  // are regenerated from the original expedition seed, so rendering, saving,
  // and replay never consume a fresh random draw.
  const BANKROLL_PRIZES = Object.freeze([0,1,2,3,4,6,8,10,12,16]);
  const BANKROLL_OFFER_FACTORS = Object.freeze([0,0.36,0.49,0.63,0.76]);
  const BANKROLL_WILD_EFFECTS = Object.freeze(['vault-credit','offer-boost','scrip-tax','audit-mark']);
  function generateBankrollCases(run) {
    const seed = run?.initialSeed ?? run?.seed;
    if (!integer(seed, 1, 0xffffffff)) return [];
    const valuePick = createSeededPicker(seed, 0x42524b52);
    const wildPick = createSeededPicker(seed, 0x57494c44);
    const values = shuffled([...BANKROLL_PRIZES], valuePick);
    const wildIds = shuffled(Array.from({length:10},(_,index)=>index), wildPick).slice(0, BANKROLL_WILD_EFFECTS.length);
    const wildEffects = shuffled([...BANKROLL_WILD_EFFECTS], wildPick);
    const wildById = new Map(wildIds.map((id,index)=>[id,wildEffects[index]]));
    return values.map((value,id)=>({ id, value, wild:wildById.get(id)||null }));
  }
  function getBankrollState(run) {
    if (!plain(run) || (run.routeGraphVersion ?? 1) < 8 || !run.bossDoor) return null;
    const history = Array.isArray(run.history) ? run.history : [];
    const claimKey = history.find(key => /^boss-bankroll-claim-[0-9]$/.test(key));
    const ownCaseId = claimKey ? Number(claimKey.slice('boss-bankroll-claim-'.length)) : null;
    const openedIds = history.filter(key => /^boss-bankroll-open-[0-9]$/.test(key)).map(key=>Number(key.slice('boss-bankroll-open-'.length)));
    const noDeals = history.filter(key => /^boss-bankroll-no-deal-[1-3]$/.test(key)).length;
    const counterResult = history.includes('boss-bankroll-counter-success') ? 'success' : history.includes('boss-bankroll-counter-failed') ? 'failed' : null;
    const resolvedKey = history.find(key => ['boss-bankroll-resolved-deal','boss-bankroll-resolved-keep','boss-bankroll-resolved-swap'].includes(key)) || null;
    const cases = generateBankrollCases(run).map(item => ownCaseId === item.id ? {...item,wild:null} : item);
    const opened = new Set(openedIds);
    const remaining = cases.filter(item => !opened.has(item.id));
    const round = Math.floor(openedIds.length / 2);
    const offerPending = ownCaseId !== null && openedIds.length > 0 && openedIds.length % 2 === 0 && noDeals === round - 1 && !resolvedKey;
    const expectedValue = remaining.length ? remaining.reduce((sum,item)=>sum+item.value,0)/remaining.length : 0;
    const multiplier = BANKROLL_OFFER_FACTORS[Math.min(4,round)] || 0;
    const offerBoost = history.includes('boss-bankroll-wild-offer-boost') ? 2 : 0;
    const counterDelta = counterResult === 'success' ? 1 : counterResult === 'failed' ? -1 : 0;
    const offer = Math.max(1,Math.min(16,Math.floor(expectedValue*multiplier + offerBoost + counterDelta)));
    const finalCase = ownCaseId === null ? null : remaining.find(item=>item.id!==ownCaseId) || null;
    const ownCase = ownCaseId === null ? null : cases.find(item=>item.id===ownCaseId) || null;
    const stage = ownCaseId === null ? 'claim' : resolvedKey ? 'resolved' : offerPending && openedIds.length === 8 ? 'final' : offerPending ? 'offer' : 'open';
    const resolution = resolvedKey ? resolvedKey.slice('boss-bankroll-resolved-'.length) : null;
    const payout = resolution === 'deal' ? offer : resolution === 'keep' ? ownCase?.value ?? null : resolution === 'swap' ? finalCase?.value ?? null : null;
    // Exact pair enumeration explains the next banker offer without pretending
    // to know where a sealed case's prize sits. WILD effects on unopened cases
    // are intentionally excluded from this forecast and explained in the UI.
    const nextOffers=[];
    if (offerPending && openedIds.length < 8) {
      const candidates=remaining.filter(item=>item.id!==ownCaseId);
      const nextRound=Math.min(4,round+1);
      const nextMultiplier=BANKROLL_OFFER_FACTORS[nextRound]||0;
      const currentSum=remaining.reduce((sum,item)=>sum+item.value,0);
      for(let left=0;left<candidates.length;left+=1){
        for(let right=left+1;right<candidates.length;right+=1){
          const nextEV=(currentSum-candidates[left].value-candidates[right].value)/(remaining.length-2);
          nextOffers.push(Math.max(1,Math.min(16,Math.floor(nextEV*nextMultiplier+offerBoost+counterDelta))));
        }
      }
    }
    const nextOfferAnalysis=nextOffers.length?{
      min:Math.min(...nextOffers),max:Math.max(...nextOffers),
      average:Number((nextOffers.reduce((sum,value)=>sum+value,0)/nextOffers.length).toFixed(2)),
      rises:nextOffers.filter(value=>value>offer).length,total:nextOffers.length,
      riseProbability:Number((nextOffers.filter(value=>value>offer).length/nextOffers.length).toFixed(4))
    }:null;
    return {
      stage, cases, ownCaseId, ownCase, finalCase, openedIds, noDeals,
      counterUsed: counterResult !== null, counterResult, offerPending, resolved:!!resolvedKey,
      resolution, payout,
      round, expectedValue:Number(expectedValue.toFixed(2)), multiplier, offer, nextOfferAnalysis,
      remainingValues:remaining.map(item=>item.value).sort((a,b)=>a-b),
      wildEffects:history.filter(key=>key.startsWith('boss-bankroll-wild-')).map(key=>key.slice('boss-bankroll-wild-'.length))
    };
  }
  function applyBankrollWild(run, caseItem) {
    if (!caseItem?.wild) return null;
    const effect = caseItem.wild;
    if (effect === 'vault-credit') run.runChits = Math.min(500,run.runChits+3);
    else if (effect === 'offer-boost') { /* The +2 offer modifier is derived from its audit record. */ }
    else if (effect === 'scrip-tax') run.runChits = Math.max(0,run.runChits-2);
    else if (effect === 'audit-mark') {
      if (run.relicIds.includes('soft-landing')) {
        run.relicIds = run.relicIds.filter(id=>id!=='soft-landing');
        pushHistory(run,'relic-soft-landing-used');
      } else if (run.stability > 1) run.stability -= 1;
      else run.runChits = Math.max(0,run.runChits-2);
    }
    pushHistory(run,`boss-bankroll-wild-${effect}`);
    if (run.stability <= 0) finish(run,'failed','run-failed');
    return effect;
  }

  function minesSafeProbability(mineCount, safeRevealed, boardSize = 25) {
    if (!integer(boardSize, 2, 100) || !integer(mineCount, 1, boardSize - 1) || !integer(safeRevealed, 0, boardSize - mineCount)) return 0;
    let probability = 1;
    for (let index = 0; index < safeRevealed; index += 1) {
      probability *= (boardSize - mineCount - index) / (boardSize - index);
    }
    return probability;
  }
  function randomUniqueIndices(total, count, randomIndex) {
    if (!integer(total, 1, 100) || !integer(count, 0, total) || typeof randomIndex !== 'function') throw new TypeError('Invalid unique-index sampling arguments.');
    // Floyd's sampling algorithm consumes exactly `count` draws and cannot
    // loop forever if the supplied deterministic source repeats a value.
    const chosen = new Set();
    for (let upper = total - count; upper < total; upper += 1) {
      const candidate = randomIndex(upper + 1);
      if (!integer(candidate, 0, upper)) throw new RangeError('Random index is outside the requested range.');
      chosen.add(chosen.has(candidate) ? upper : candidate);
    }
    return [...chosen].sort((a, b) => a - b);
  }
  function drawDealer(run) {
    if (!Array.isArray(run.dealerCards)) run.dealerCards = [];
    while (run.dealerCards.length < 5 && cardTotal(run.dealerCards) < 17) {
      run.dealerCards.push(2 + random(run, 10));
    }
  }
  function ensureDealer(run) {
    if (!Array.isArray(run.dealerCards)) run.dealerCards = [];
    while (run.dealerCards.length < 2) run.dealerCards.push(2 + random(run, 10));
  }
  function markBossHandResolved(run, outcome) {
    pushHistory(run, `boss-hand-${outcome}`);
    pushHistory(run, 'boss-hand-resolved');
  }
  function getRouteWheelOutcome(run) {
    if (!plain(run) || !Array.isArray(run.history)) return null;
    const key = run.history.slice().reverse().find(item => ROUTE_WHEEL_HISTORY.has(item));
    if (key && ROUTE_WHEEL_HISTORY.has(key)) return ROUTE_WHEEL_HISTORY.get(key);
    const legacyKey = run.history.slice().reverse().find(item => LEGACY_ROUTE_HISTORY.has(item));
    return legacyKey ? LEGACY_ROUTE_HISTORY.get(legacyKey) : null;
  }
  function latestHistory(run, prefix) {
    return Array.isArray(run?.history) ? run.history.slice().reverse().find(item => typeof item === 'string' && item.startsWith(prefix)) || null : null;
  }
  function getMineModifier(run) {
    const key = latestHistory(run, 'fortune-wheel-result-');
    if (!key) return DEFAULT_MINE_MODIFIER;
    const id = key.slice('fortune-wheel-result-'.length);
    const segment = FORTUNE_WHEEL_BY_ID.get(id);
    if (!segment) return DEFAULT_MINE_MODIFIER;
    return Object.freeze({
      id: segment.id, title: segment.title, effect: segment.effect,
      probability: segment.probability, safeGoal: segment.safeGoal,
      safeHint: segment.safeHint, forgiveFirstHazard: segment.forgiveFirstHazard,
      hazardStabilityCost: segment.hazardStabilityCost,
      freeHazardUsed: Array.isArray(run?.history) && run.history.includes('fortune-wheel-free-hazard-used')
    });
  }
  function minesNextSafeProbability(mineTiles, revealedTiles) {
    if (!Array.isArray(mineTiles) || mineTiles.length !== 2 || !Array.isArray(revealedTiles) || revealedTiles.length > 9) return 0;
    const revealed = new Set(revealedTiles);
    if (revealed.size !== revealedTiles.length || revealedTiles.some(tile => !integer(tile, 0, 8))) return 0;
    const safeFound = revealedTiles.filter(tile => !mineTiles.includes(tile)).length;
    const unopened = 9 - revealed.size;
    return unopened > 0 ? (7 - safeFound) / unopened : 0;
  }
  function awardCarbonCopy(run, outcome) {
    if (outcome !== 'win' || !run.relicIds?.includes('carbon-copy') || run.history?.includes('relic-carbon-copy-used')) return 0;
    const bonus = run.relicIds.includes('two-column-ledger') ? 4 : 2;
    run.runChits = Math.min(500, run.runChits + bonus);
    pushHistory(run, 'relic-carbon-copy-used');
    return bonus;
  }
  function getRelicSynergies(relicIds) {
    const owned = new Set(Array.isArray(relicIds) ? relicIds.filter(id => ALLOWED_RELICS.has(id)) : []);
    const definitions = [
      { id: 'charted-passage', relics: ['unfinished-map', 'quiet-bell'], title: 'Charted Passage', effect: 'The map marks the safe house-key drawer; Quiet Bell absorbs one incorrect boss choice.' },
      { id: 'double-entry', relics: ['two-column-ledger', 'carbon-copy'], title: 'Double Entry', effect: 'The Ledger reveals the dealer’s starting second card. A winning hand earns a one-time +4 Chits copy instead of +2.' },
      { id: 'double-cushion', relics: ['soft-landing', 'mirror-token'], title: 'Double Cushion', effect: 'Soft Landing protects against one floor-plan hazard; Mirror Token protects against one empty boss drawer.' }
    ];
    return definitions.filter(item => item.relics.every(id => owned.has(id))).map(item => Object.freeze({ ...item, relics: Object.freeze([...item.relics]) }));
  }
  const RUN_ACTION_STEPS = new Set(['route','blackjack','archive','mines','repair','boss']);
  const RUN_ACTION_RULES = new Map([
    ['run-route', { step:'route', values:['archive','cabinet','unlisted'] }],
    ['run-draw', { step:'blackjack', values:[''] }], ['run-stand', { step:'blackjack', values:[''] }],
    ['run-archive-branch', { step:'archive', values:['clerk','chance','cabinets'] }],
    ['run-dice-open', { step:'archive', values:[''] }], ['run-tower-open', { step:'archive', values:[''] }],
    ['run-dice-target', { step:'archive', values:['low','seven','high'] }],
    ['run-parcel-drop', { step:'archive', values:[''] }], ['run-fortune-wheel', { step:'archive', values:[''] }],
    ['run-limbo-band', { step:'archive', values:['wide','balanced','narrow'] }], ['run-lift-choose', { step:'archive', values:['short','long'] }],
    ['run-lane-dash-open', { step:'archive', values:[''] }], ['run-lane-dash-advance', { step:'archive', values:[''] }], ['run-lane-dash-bank', { step:'archive', values:[''] }],
    ['run-plinko-drop', { step:'archive', values:[''] }], ['run-coin-toss', { step:'archive', values:['heads','tails'] }],
    ['run-sequence-clerk-open', { step:'archive', values:[''] }], ['run-sequence-clerk-guess', { step:'archive', values:['high','low'] }], ['run-sequence-clerk-bank', { step:'archive', values:[''] }],
    ['run-craps-open', { step:'archive', values:[''] }], ['run-craps-play', { step:'archive', values:[''] }],
    ['run-bingo-open', { step:'archive', values:[''] }], ['run-bingo-call', { step:'archive', values:[''] }],
    ['run-tower-door', { step:'archive', values:['0','1','2'] }], ['run-tower-bank', { step:'archive', values:[''] }],
    ['run-archive', { step:'archive', values:['update-map','remove-receipt'] }],
    ['run-mine', { step:'mines', values:Array.from({length:9},(_,index)=>String(index)) }],
    ['run-repair', { step:'repair', values:['stability','chits'] }],
    ['run-relic', { step:'repair', values:['unfinished-map','soft-landing','quiet-bell','clerks-pencil','two-column-ledger','carbon-copy','mirror-token'] }],
    ['run-boss-door', { step:'boss', values:['left','centre','right'] }],
    ['run-boss-bankroll-claim', { step:'boss', values:Array.from({length:10},(_,index)=>String(index)) }],
    ['run-boss-bankroll-open', { step:'boss', values:Array.from({length:10},(_,index)=>String(index)) }],
    ['run-boss-bankroll-counter', { step:'boss', values:[''] }], ['run-boss-bankroll-no-deal', { step:'boss', values:[''] }],
    ['run-boss-bankroll-deal', { step:'boss', values:[''] }], ['run-boss-bankroll-keep', { step:'boss', values:[''] }],
    ['run-boss-bankroll-swap', { step:'boss', values:[''] }],
    ['run-boss-hit', { step:'boss', values:[''] }], ['run-boss-stand', { step:'boss', values:[''] }],
    ['run-boss-tile', { step:'boss', values:['0','1','2','3'] }],
    ['run-abandon', { step:null, values:[''] }]
  ]);
  function validRunActionLog(value) {
    return Array.isArray(value) && value.length <= 64 && value.every(entry => {
      if (!plain(entry) || Object.keys(entry).length !== 3 ||
        !['step','action','value'].every(key => Object.prototype.hasOwnProperty.call(entry, key)) ||
        !RUN_ACTION_STEPS.has(entry.step) || typeof entry.action !== 'string' || typeof entry.value !== 'string' || entry.value.length > 32) return false;
      const rule = RUN_ACTION_RULES.get(entry.action);
      return !!rule && (rule.step === null || rule.step === entry.step) && rule.values.includes(entry.value);
    });
  }
  function runSnapshotMeta(run) {
    return {
      status: run.status, step: run.step, stepIndex: run.stepIndex, actIndex: run.actIndex,
      seed: run.seed, runChits: run.runChits, stability: run.stability,
      relicIds: [...(run.relicIds || [])], evidenceIds: [...(run.evidenceIds || [])],
      history: [...(run.history || [])],
      // The action log is part of the encounter's recoverable state. Archive
      // adapters use it to validate ordered actions (not just display history).
      actionLog: Array.isArray(run.actionLog) ? run.actionLog.map(entry => ({ step:entry.step, action:entry.action, value:entry.value })) : []
    };
  }
  function restoreSnapshotMeta(snapshot, candidate, adapterId) {
    const expected = STEP_CONTEXT[adapterId];
    if (!expected || snapshot.status !== 'active' || snapshot.step !== expected.step || snapshot.stepIndex !== expected.stepIndex || snapshot.actIndex !== expected.actIndex) return false;
    if (!integer(snapshot.seed, 1, 0xffffffff) || !integer(snapshot.runChits, 0, 500) || !integer(snapshot.stability, 0, 3)) return false;
    if (!Array.isArray(snapshot.relicIds) || snapshot.relicIds.length > 4 || new Set(snapshot.relicIds).size !== snapshot.relicIds.length || !snapshot.relicIds.every(id => ALLOWED_RELICS.has(id))) return false;
    if (!Array.isArray(snapshot.evidenceIds) || snapshot.evidenceIds.length > 8 || new Set(snapshot.evidenceIds).size !== snapshot.evidenceIds.length || !snapshot.evidenceIds.every(id => ALLOWED_EVIDENCE.has(id))) return false;
    if (!validRunHistory(snapshot.history)) return false;
    // Older in-memory snapshots did not carry actionLog. Their enclosing run
    // record still does, so retain that copy for backwards compatibility.
    const actionLog = snapshot.actionLog === undefined ? candidate.actionLog : snapshot.actionLog;
    if (!validRunActionLog(actionLog)) return false;
    candidate.status = snapshot.status; candidate.step = snapshot.step; candidate.stepIndex = snapshot.stepIndex; candidate.actIndex = snapshot.actIndex;
    candidate.seed = snapshot.seed; candidate.runChits = snapshot.runChits; candidate.stability = snapshot.stability;
    candidate.relicIds = [...snapshot.relicIds]; candidate.evidenceIds = [...snapshot.evidenceIds]; candidate.history = [...snapshot.history];
    candidate.actionLog = actionLog.map(entry => ({ step:entry.step, action:entry.action, value:entry.value }));
    return true;
  }

  function validateBankrollActionSequence(run) {
    if (!plain(run) || (run.routeGraphVersion ?? 1) < 8) {
      return !run?.history?.some(key => typeof key === 'string' && key.startsWith('boss-bankroll-')) &&
        !run?.actionLog?.some(entry => entry?.action?.startsWith('run-boss-bankroll-'));
    }
    const history=Array.isArray(run.history)?run.history:[];
    const actionLog=Array.isArray(run.actionLog)?run.actionLog:[];
    const bankActions=actionLog.filter(entry=>entry.step==='boss'&&entry.action.startsWith('run-boss-bankroll-'));
    const bankHistory=history.filter(key=>key.startsWith('boss-bankroll-'));
    if (!bankActions.length && !bankHistory.length) return true;
    const doorIndex=actionLog.findIndex(entry=>entry.action==='run-boss-door');
    if (doorIndex<0 || bankActions.some(entry=>actionLog.indexOf(entry)<=doorIndex)) return false;
    let claimed=null, opened=[], noDeals=0, counterUsed=false, resolved=null, offerPending=false;
    for (const entry of bankActions) {
      const id=Number(entry.value);
      if (resolved) return false;
      if (entry.action==='run-boss-bankroll-claim') {
        if (claimed!==null || opened.length || !integer(id,0,9)) return false;
        claimed=id;
      } else if (entry.action==='run-boss-bankroll-open') {
        if (claimed===null || offerPending || opened.length>=8 || !integer(id,0,9) || id===claimed || opened.includes(id)) return false;
        opened.push(id);
        if (opened.length%2===0) offerPending=true;
      } else if (entry.action==='run-boss-bankroll-no-deal') {
        if (!offerPending || opened.length>=8 || noDeals>=3) return false;
        noDeals+=1; offerPending=false;
      } else if (entry.action==='run-boss-bankroll-counter') {
        if (!offerPending || counterUsed) return false;
        counterUsed=true;
      } else if (entry.action==='run-boss-bankroll-deal') {
        if (!offerPending) return false;
        resolved='deal'; offerPending=false;
      } else if (entry.action==='run-boss-bankroll-keep' || entry.action==='run-boss-bankroll-swap') {
        if (!offerPending || opened.length!==8 || noDeals!==3) return false;
        resolved=entry.action.endsWith('keep')?'keep':'swap'; offerPending=false;
      } else return false;
    }
    const claimHistory=bankHistory.filter(key=>/^boss-bankroll-claim-[0-9]$/.test(key));
    const openHistory=bankHistory.filter(key=>/^boss-bankroll-open-[0-9]$/.test(key));
    const noDealHistory=bankHistory.filter(key=>/^boss-bankroll-no-deal-[1-3]$/.test(key));
    const counterHistory=bankHistory.filter(key=>key==='boss-bankroll-counter-success'||key==='boss-bankroll-counter-failed');
    const resolutionHistory=bankHistory.filter(key=>/^boss-bankroll-resolved-(deal|keep|swap)$/.test(key));
    if (claimHistory.length!==(claimed===null?0:1) || (claimed!==null && Number(claimHistory[0].slice(-1))!==claimed) ||
      openHistory.length!==opened.length || openHistory.some((key,index)=>Number(key.slice(-1))!==opened[index]) ||
      noDealHistory.length!==noDeals || noDealHistory.some((key,index)=>key!==`boss-bankroll-no-deal-${index+1}`) ||
      counterHistory.length!==Number(counterUsed) || resolutionHistory.length!==Number(!!resolved) ||
      (resolved && !resolutionHistory.includes(`boss-bankroll-resolved-${resolved}`))) return false;
    if (counterUsed && bankActions.filter(entry=>entry.action==='run-boss-bankroll-counter').length!==1) return false;
    if (!counterUsed && bankActions.some(entry=>entry.action==='run-boss-bankroll-counter')) return false;
    const deck=generateBankrollCases(run);
    if (claimed!==null) deck[claimed]={...deck[claimed],wild:null};
    const expectedWilds=opened.map(id=>deck[id]?.wild).filter(Boolean);
    if (resolved==='swap') {
      const openedSet=new Set(opened);
      const finalCase=deck.find(item=>item.id!==claimed&&!openedSet.has(item.id));
      if (!finalCase) return false;
      if (finalCase.wild) expectedWilds.push(finalCase.wild);
    }
    const recordedWilds=bankHistory.filter(key=>key.startsWith('boss-bankroll-wild-')).map(key=>key.slice('boss-bankroll-wild-'.length));
    if (JSON.stringify(recordedWilds)!==JSON.stringify(expectedWilds)) return false;
    return true;
  }

  const definitions = {
    'roulette-route': {
      getState(run) { return { ...runSnapshotMeta(run), route: Array.isArray(run.route) ? [...run.route] : [], playerCards: [...(run.cards || [])], dealerCards: [...(run.dealerCards || [])] }; },
      validateAction(run, action, value) { const graph = getRunExpeditionGraph(run); return !!run && run.status === 'active' && run.step === 'route' && action === 'run-route' && ALLOWED_ROUTE.has(value) && (!graph || graph.routeOptions.includes(value)); },
      applyAction(run, action, value) {
        run.route = [value];
        pushHistory(run, `route-${value}`);
        if (value === 'archive') { run.runChits += 3; addEvidence(run, 'floor-plan:58'); }
        else if (value === 'cabinet') run.runChits += 4;
        else { run.runChits += 6; run.stability = Math.max(0, run.stability - 1); }

        let pocket = ROULETTE_ORDER[random(run, ROULETTE_ORDER.length)];
        let segment = routeOutcome(pocket);
        pushHistory(run, `route-pocket-${pocket}`);
        pushHistory(run, `route-wheel-${segment.id}`);
        if (segment.id === 'white-zero' && run.relicIds.includes('clerks-pencil')) {
          run.relicIds = run.relicIds.filter(id => id !== 'clerks-pencil');
          pushHistory(run, 'relic-clerks-pencil-used');
          pushHistory(run, 'route-wheel-clerks-pencil-reroll');
          pocket = ROULETTE_ORDER[random(run, ROULETTE_ORDER.length)];
          segment = routeOutcome(pocket);
          pushHistory(run, `route-pocket-${pocket}`);
          pushHistory(run, `route-wheel-${segment.id}`);
        }
        if (segment.id === 'gold') run.runChits += 2;
        else if (segment.id === 'black') { run.runChits += 1; addEvidence(run, 'floor-plan:58'); }
        else { run.runChits += 5; run.stability = Math.max(0, run.stability - 1); }
        run.cards = [2 + random(run, 10), 2 + random(run, 10)];
        run.dealerCards = [2 + random(run, 10), 2 + random(run, 10)];
        if (run.stability <= 0) finish(run, 'failed', 'run-failed');
        else enterStep(run, 'blackjack', 1);
        return { accepted: true, outcome: segment };
      },
      getOutcome(run) { return getRouteWheelOutcome(run); },
      summary(run) {
        const outcome = getRouteWheelOutcome(run);
        return `Route ${run.route?.[0] || 'not selected'}. ${outcome ? `${outcome.title} (${outcome.pocket}): ${outcome.effect}.` : 'The European single-zero wheel has not been spun.'}${run.history?.includes('route-wheel-clerks-pencil-reroll') ? ' The Clerk’s Pencil re-filed the original White Zero once.' : ''}`;
      }
    },
    blackjack: {
      getState(run) { const ledger = run.relicIds?.includes('two-column-ledger'); return { ...runSnapshotMeta(run), playerCards: [...(run.cards || [])], dealerCards: [...(run.dealerCards || [])], playerTotal: cardTotal(run.cards), dealerVisible: ledger ? [...(run.dealerCards || [])] : run.dealerCards?.[0] ?? null, ledgerRevealed: !!ledger, synergies: getRelicSynergies(run.relicIds).map(item => item.id) }; },
      validateAction(run, action) {
        if (!run || run.status !== 'active' || run.step !== 'blackjack') return false;
        if (action === 'run-draw') return (run.cards || []).length < 5 && cardTotal(run.cards) < 21;
        return action === 'run-stand';
      },
      applyAction(run, action) {
        ensureDealer(run);
        if (action === 'run-draw') {
          if (!Array.isArray(run.cards)) run.cards = [];
          if (run.cards.length >= 5 || cardTotal(run.cards) >= 21) return { accepted: false };
          run.cards.push(2 + random(run, 10));
          if (cardTotal(run.cards) > 21) {
            run.stability = Math.max(0, run.stability - 1);
            run.runChits = Math.max(0, run.runChits - 1);
            pushHistory(run, 'dealer-memory-bust');
            enterStep(run, 'archive', 2);
            return { accepted: true, outcome: 'bust' };
          }
          return { accepted: true, outcome: 'draw' };
        }
        drawDealer(run);
        const player = cardTotal(run.cards);
        const dealer = cardTotal(run.dealerCards);
        let outcome;
        if (player > 21) outcome = 'bust';
        else if (dealer > 21 || player > dealer) outcome = 'win';
        else if (player === dealer) outcome = 'tie';
        else outcome = 'loss';
        if (outcome === 'win') {
          run.runChits += 5;
          const copied = awardCarbonCopy(run, outcome);
          addEvidence(run, 'receipt:00-59');
          pushHistory(run, 'dealer-memory-win');
          if (copied) pushHistory(run, 'dealer-memory-carbon-copy');
        } else if (outcome === 'tie') {
          run.runChits += 3;
          pushHistory(run, 'dealer-memory-tie');
        } else {
          run.runChits += 1;
          pushHistory(run, 'dealer-memory-partial');
        }
        enterStep(run, 'archive', 2);
        return { accepted: true, outcome, playerTotal: player, dealerTotal: dealer };
      },
      getOutcome(run) {
        const history = run.history || [];
        const key = history.slice().reverse().find(item => ['dealer-memory-win', 'dealer-memory-tie', 'dealer-memory-partial', 'dealer-memory-bust'].includes(item));
        return key ? key.replace('dealer-memory-', '') : null;
      },
      summary(run) { const shown = run.relicIds?.includes('two-column-ledger') ? `Starting dealer hand: ${(run.dealerCards || []).join(' and ') || 'not dealt'}` : `Dealer visible card: ${run.dealerCards?.[0] ?? 'not dealt'}`; return `Your total is ${cardTotal(run.cards)}. ${shown}. Dealer stands on 17.${run.relicIds?.includes('carbon-copy') ? ' Carbon Copy can add a one-time bonus on a win.' : ''}`; }
    },
    mines: {
      getState(run) {
        const mineTiles = [...(run.mineTiles || [])];
        const revealedTiles = [...(run.revealedTiles || [])];
        const safeFound = revealedTiles.filter(tile => !mineTiles.includes(tile)).length;
        const minesFound = revealedTiles.filter(tile => mineTiles.includes(tile)).length;
        return { ...runSnapshotMeta(run), mineTiles, revealedTiles, safeFound, minesFound,
          modifier: getMineModifier(run), nextSafeProbability: minesNextSafeProbability(mineTiles, revealedTiles) };
      },
      validateAction(run, action, value) {
        const tile = Number(value);
        return !!run && run.status === 'active' && run.step === 'mines' && action === 'run-mine' && integer(tile, 0, 8) && !run.revealedTiles.includes(tile);
      },
      applyAction(run, action, value) {
        const tile = Number(value);
        run.revealedTiles.push(tile);
        const mine = run.mineTiles.includes(tile);
        let hazardEffect = 'stability-cost';
        if (mine) {
          pushHistory(run, 'mines-mine');
          const modifier = getMineModifier(run);
          if (modifier.hazardStabilityCost === 0) {
            hazardEffect = 'quiet-corridor';
          } else if (run.relicIds.includes('soft-landing')) {
            run.relicIds = run.relicIds.filter(id => id !== 'soft-landing');
            hazardEffect = 'soft-landing';
          } else if (modifier.forgiveFirstHazard && !modifier.freeHazardUsed) {
            pushHistory(run, 'fortune-wheel-free-hazard-used');
            hazardEffect = 'loose-ticket';
          } else {
            run.stability = Math.max(0, run.stability - modifier.hazardStabilityCost);
            hazardEffect = modifier.hazardStabilityCost > 1 ? 'misfiled-signal' : 'stability-cost';
          }
        } else {
          run.runChits += 2;
          addEvidence(run, 'floor-plan:58');
          pushHistory(run, 'mines-safe');
        }
        const safeCount = run.revealedTiles.filter(index => !run.mineTiles.includes(index)).length;
        if (run.stability <= 0) finish(run, 'failed', 'run-failed');
        const modifier = getMineModifier(run);
        if (run.stability <= 0) finish(run, 'failed', 'run-failed');
        else if (safeCount >= modifier.safeGoal) {
          run.revealedTiles = [];
          enterStep(run, 'repair', 4);
        }
        return { accepted: true, outcome: mine ? 'hazard' : 'safe', safeCount, safeGoal: modifier.safeGoal, hazardEffect };
      },
      getOutcome(run) { return this.getState(run); },
      summary(run) {
        const state = this.getState(run);
        const percent = Math.round(state.nextSafeProbability * 1000) / 10;
        return `${state.safeFound} of ${state.modifier.safeGoal} safe rooms found. ${state.modifier.title}: ${state.modifier.effect} Chance the next unopened room is safe: ${percent}%.`;
      }
    },
    'archive-cabinets': {
      getState(run) {
        const history = Array.isArray(run.history) ? run.history : [];
        const diceTarget = latestHistory(run, 'echo-dice-target-');
        const diceSum = latestHistory(run, 'echo-dice-sum-');
        const parcelPath = latestHistory(run, 'parcel-path-');
        const parcelBucket = latestHistory(run, 'parcel-bucket-');
        const fortuneWheel = latestHistory(run, 'fortune-wheel-result-')?.replace('fortune-wheel-result-', '') || null;
        const limboBand = latestHistory(run, 'limbo-band-')?.replace('limbo-band-', '') || null;
        const limboSignal = latestHistory(run, 'limbo-signal-') ? Number(latestHistory(run, 'limbo-signal-').split('-').at(-1)) : null;
        const branch = ['clerk','chance','cabinets'].find(id => history.includes(`act2-branch-${id}`)) || null;
        const towerFloor = history.filter(key => /^tower-floor-[0-5]-pick-[012]$/.test(key)).length;
        const graphVersion = getRunExpeditionGraph(run)?.version ?? 1;
        const towerMaxFloors = graphVersion === 1 ? 2 : 6;
        const towerOpen = history.includes('act2-open-tower');
        const laneDashFloor = history.filter(key => /^lane-dash-lane-[1-6]-(safe|hazard)$/.test(key)).length;
        const laneDashOpen = history.includes('act2-open-lane-dash');
        const laneDashResult = latestHistory(run, 'lane-dash-result-')?.replace('lane-dash-result-', '') || null;
        const plinkoPath = Array.from({ length: 6 }, (_, index) => history.find(key => key.startsWith(`plinko-peg-${index + 1}-`))?.replace(`plinko-peg-${index + 1}-`, '') || null);
        const plinkoResult = latestHistory(run, 'plinko-result-slot-') ? Number(latestHistory(run, 'plinko-result-slot-').slice('plinko-result-slot-'.length)) : null;
        const coinTossCall = latestHistory(run, 'coin-toss-call-')?.replace('coin-toss-call-', '') || null;
        const coinTossResult = latestHistory(run, 'coin-toss-result-')?.replace('coin-toss-result-', '') || null;
        const diceOpen = history.includes('act2-open-dice');
        const sequenceCards = history.filter(key => key.startsWith('sequence-clerk-card-')).map(key => {
          const parts = key.slice('sequence-clerk-card-'.length).split('-');
          return { rank: parts[0], suit: parts[1] };
        });
        const sequenceHits = history.filter(key => /^sequence-clerk-hit-[1-5]$/.test(key)).length;
        const sequenceMiss = history.some(key => /^sequence-clerk-miss-[1-5]$/.test(key));
        const sequenceOpen = history.includes('sequence-clerk-open');
        const sequenceOutcome = history.includes('sequence-clerk-summit') ? 'summit' : history.includes('sequence-clerk-banked') ? 'banked' : sequenceMiss ? 'bust' : null;
        const sequenceMultiplier = sequenceClerkMultiplier(sequenceCards, (run.actionLog || []).filter(entry => entry.action === 'run-sequence-clerk-guess').slice(0, sequenceHits).map(entry => entry.value));
        const sequencePayout = Math.min(SEQUENCE_CLERK_MAX_PAYOUT, Math.round(SEQUENCE_CLERK_STAKE * sequenceMultiplier));
        const currentRank = sequenceCards.length ? SEQUENCE_RANK_VALUE.get(sequenceCards.at(-1).rank) : null;
        const seenCardIds = new Set(sequenceCards.map(card => `${card.rank}-${card.suit}`));
        const remainingCards = createSequenceDeck().filter(card => !seenCardIds.has(`${card.rank}-${card.suit}`));
        const sequenceHighCount = currentRank === null ? 0 : remainingCards.filter(card => SEQUENCE_RANK_VALUE.get(card.rank) > currentRank).length;
        const sequenceLowCount = currentRank === null ? 0 : remainingCards.filter(card => SEQUENCE_RANK_VALUE.get(card.rank) < currentRank).length;
        const sequenceTotal = remainingCards.length;
        const sequenceHighOdds = sequenceClerkOdds(sequenceCards, 'high');
        const sequenceLowOdds = sequenceClerkOdds(sequenceCards, 'low');
        const crapsOpen = history.includes('act2-open-craps');
        const crapsRolls = history.filter(key => /^craps-roll-\d{1,2}-[1-6]-[1-6]$/.test(key)).map(key => {
          const [, roll, first, second] = key.match(/^craps-roll-(\d{1,2})-([1-6])-([1-6])$/);
          return { roll:Number(roll), dice:[Number(first), Number(second)], sum:Number(first)+Number(second) };
        }).sort((a,b)=>a.roll-b.roll);
        const crapsPoint = history.find(key => /^craps-point-(4|5|6|8|9|10)$/.test(key))?.slice('craps-point-'.length) || null;
        const crapsResult = CRAPS_RESULTS.find(key=>history.includes(key))?.slice('craps-result-'.length) || null;
        const bingoOpen = history.includes('act2-open-bingo');
        const bingoCard = bingoCardFromHistory(history);
        const bingoCalls = bingoCallsFromHistory(history);
        const bingoResult = history.includes('bingo-result-win') ? 'win' : history.includes('bingo-result-miss') ? 'miss' : null;
        return { ...runSnapshotMeta(run), branch, diceOpen, towerOpen, towerFloor, towerMaxFloors, laneDashOpen, laneDashFloor, laneDashMaxLanes: LANE_DASH_LANES, laneDashResult, plinkoPath, plinkoResult, coinTossCall, coinTossResult, sequenceOpen, sequenceCards, sequenceHits, sequenceOutcome, sequenceStreak: sequenceHits, sequenceMultiplier, sequencePayout, sequenceHighCount, sequenceLowCount, sequenceHighProbability:sequenceHighOdds.probability, sequenceLowProbability:sequenceLowOdds.probability, sequenceRemaining: sequenceTotal, sequenceCurrent: sequenceCards.at(-1) || null, diceTarget: diceTarget?.replace('echo-dice-target-', '') || null, diceSum: diceSum ? Number(diceSum.split('-').at(-1)) : null, parcelPath: parcelPath?.replace('parcel-path-', '') || null, parcelBucket: parcelBucket ? Number(parcelBucket.split('-').at(-1)) : null, fortuneWheel, limboBand, limboSignal, crapsOpen, crapsRolls, crapsPoint:crapsPoint===null?null:Number(crapsPoint), crapsResult, bingoOpen, bingoCard, bingoCalls, bingoResult, bingoHasLine:!!bingoCard&&!!bingoCalls&&bingoHasLine(bingoCard,bingoCalls), bingoNextCall:bingoCalls?.length||0 };
      },
      validateAction(run, action, value) {
        if (!run || run.status !== 'active' || run.step !== 'archive') return false;
        const history = Array.isArray(run.history) ? run.history : [];
        const branch = ['clerk','chance','cabinets'].find(id => history.includes(`act2-branch-${id}`)) || null;
        const towerFloor = history.filter(key => /^tower-floor-[0-5]-pick-[012]$/.test(key)).length;
        const bingoOpen = history.includes('act2-open-bingo');
        const bingoResults = history.filter(key => key === 'bingo-result-win' || key === 'bingo-result-miss');
        const bingoCard = bingoCardFromHistory(history);
        const bingoCalls = bingoCallsFromHistory(history);
        const bingoCallActions = (run.actionLog || []).filter(entry => entry?.action === 'run-bingo-call');
        const bingoOpenActions = (run.actionLog || []).filter(entry => entry?.action === 'run-bingo-open');
        const chanceResolved = history.some(key => key === 'parcel-drop-completed' || key.startsWith('fortune-wheel-result-') || key.startsWith('limbo-band-') || key.startsWith('echo-dice-target-') || key.startsWith('craps-result-')) || bingoOpen;
        const crapsOpen = history.includes('act2-open-craps');
        const crapsResolved = history.some(key => key.startsWith('craps-result-'));
        const chanceAllowed = branch === 'chance' || !branch;
        const graph = getRunExpeditionGraph(run);
        const graphChanceAllows = instrument => !graph || (graph.branchOptions.includes('chance') && graph.chanceOptions.includes(instrument));
        const legacyBranchless = !graph || graph.version === 1;
        if (action === 'run-archive-branch') return GRAPH_BRANCH_OPTIONS.includes(value) && (!graph || graph.branchOptions.includes(value)) && !branch;
        if (action === 'run-bingo-open') return value === '' && run.runChits >= BINGO_STAKE && graph?.version >= 5 && branch === 'chance' && graphChanceAllows('bingo') && !bingoOpen && !bingoResults.length && !chanceResolved && !crapsOpen && !history.includes('act2-open-dice') && !(run.actionLog || []).some(entry => ['run-dice-open','run-dice-target','run-parcel-drop','run-fortune-wheel','run-limbo-band','run-craps-open','run-craps-play'].includes(entry?.action));
        if (action === 'run-bingo-call') return value === '' && graph?.version >= 5 && branch === 'chance' && graphChanceAllows('bingo') && bingoOpen && !bingoResults.length && !!bingoCard && !!bingoCalls && bingoCalls.length < BINGO_MAX_CALLS && bingoCallActions.length === bingoCalls.length && bingoOpenActions.length === 1 && (run.actionLog || []).at(-1)?.action === (bingoCalls.length ? 'run-bingo-call' : 'run-bingo-open');
        if (action === 'run-dice-open') return branch === 'chance' && graphChanceAllows('dice') && !history.includes('act2-open-dice') && !crapsOpen && !chanceResolved;
        if (action === 'run-craps-open') return value === '' && run.runChits >= CRAPS_STAKE && graph?.version >= 4 && branch === 'chance' && graphChanceAllows('craps') && !crapsOpen && !bingoOpen && !history.includes('act2-open-dice') && !chanceResolved && !(run.actionLog || []).some(entry => ['run-bingo-open','run-bingo-call','run-parcel-drop','run-fortune-wheel','run-limbo-band','run-dice-target','run-dice-open'].includes(entry?.action));
        if (action === 'run-craps-play') return value === '' && run.runChits >= CRAPS_STAKE && graph?.version >= 4 && branch === 'chance' && graphChanceAllows('craps') && crapsOpen && !crapsResolved && (run.actionLog || []).at(-1)?.action === 'run-craps-open' && !(run.actionLog || []).some(entry => entry?.action === 'run-craps-play');
        if (action === 'run-tower-open') return branch === 'cabinets' && !history.includes('act2-open-tower') && !history.includes('act2-open-lane-dash') && !history.includes('sequence-clerk-open') && !history.some(key => key.startsWith('tower-floor-')) && !history.some(key => key.startsWith('lift-result-')) && !(run.actionLog || []).some(entry => ['run-plinko-drop','run-coin-toss','run-lane-dash-open','run-sequence-clerk-open','run-lift-choose'].includes(entry?.action));
        const laneDashFloor = history.filter(key => /^lane-dash-lane-[1-6]-(safe|hazard)$/.test(key)).length;
        const laneDashOpen = history.includes('act2-open-lane-dash');
        const laneDashResolved = history.some(key => key.startsWith('lane-dash-result-'));
        if (action === 'run-lane-dash-open') return graph && graph.version >= 2 && graph.branchOptions.includes('cabinets') && branch === 'cabinets' && run.runChits >= LANE_DASH_STAKE && !laneDashOpen && !history.includes('act2-open-tower') && !history.includes('sequence-clerk-open') && !history.some(key => key.startsWith('lift-result-')) && !history.some(key => key.startsWith('tower-floor-')) && !(run.actionLog || []).some(entry => ['run-plinko-drop','run-coin-toss','run-sequence-clerk-open','run-lift-choose'].includes(entry?.action));
        if (action === 'run-lane-dash-advance') return value === '' && graph?.version >= 2 && branch === 'cabinets' && laneDashOpen && !laneDashResolved && laneDashFloor < LANE_DASH_LANES && !history.includes('act2-open-tower') && !history.some(key => key.startsWith('lift-result-'));
        if (action === 'run-lane-dash-bank') return value === '' && graph?.version >= 2 && branch === 'cabinets' && laneDashOpen && laneDashFloor > 0 && laneDashFloor < LANE_DASH_LANES && !laneDashResolved && !history.includes('act2-open-tower') && !history.some(key => key.startsWith('lift-result-'));
        const plinkoResolved = history.some(key => key.startsWith('plinko-result-slot-'));
        const plinkoStarted = history.some(key => key.startsWith('plinko-peg-'));
        if (action === 'run-plinko-drop') return value === '' && graph && graph.version >= 2 && graph.branchOptions.includes('cabinets') && branch === 'cabinets' && run.runChits >= PLINKO_STAKE && !plinkoResolved && !plinkoStarted && !history.includes('sequence-clerk-open') && !(run.actionLog || []).some(entry => ['run-plinko-drop','run-coin-toss','run-sequence-clerk-open','run-lift-choose'].includes(entry?.action)) && !history.includes('act2-open-tower') && !laneDashOpen && !history.some(key => key.startsWith('lift-result-')) && !history.some(key => key.startsWith('tower-floor-'));
        const coinTossStarted = history.some(key => key.startsWith('coin-toss-call-') || key.startsWith('coin-toss-result-'));
        const sequenceOpen = history.includes('sequence-clerk-open');
        const sequenceOutcome = history.some(key => ['sequence-clerk-banked','sequence-clerk-summit','sequence-clerk-busted'].includes(key));
        const sequenceHits = history.filter(key => /^sequence-clerk-hit-[1-5]$/.test(key)).length;
        const sequenceMissed = history.some(key => /^sequence-clerk-miss-[1-5]$/.test(key));
        const sequenceGuessCount = (run.actionLog || []).filter(entry => entry?.action === 'run-sequence-clerk-guess').length;
        const otherCabinetActions = ['run-tower-open','run-tower-door','run-tower-bank','run-lane-dash-open','run-lane-dash-advance','run-lane-dash-bank','run-plinko-drop','run-coin-toss','run-lift-choose'];
        if (action === 'run-sequence-clerk-open') return graph?.version >= 3 && graph.branchOptions.includes('cabinets') && branch === 'cabinets' && run.runChits >= SEQUENCE_CLERK_STAKE && !sequenceOpen && !history.includes('act2-open-tower') && !laneDashOpen && !plinkoResolved && !plinkoStarted && !coinTossStarted && !history.some(key => key.startsWith('lift-result-')) && !history.some(key => key.startsWith('tower-floor-')) && !(run.actionLog || []).some(entry => otherCabinetActions.includes(entry?.action));
        if (action === 'run-sequence-clerk-guess') { const cards=sequenceClerkCardsFromHistory(history); const odds=sequenceClerkOdds(cards,value); return ['high','low'].includes(value) && graph?.version >= 3 && branch === 'cabinets' && sequenceOpen && !sequenceOutcome && !sequenceMissed && sequenceGuessCount < SEQUENCE_CLERK_MAX_GUESSES && sequenceCardsCanBeGuessed(history) && odds.count>0; }
        if (action === 'run-sequence-clerk-bank') return value === '' && graph?.version >= 3 && branch === 'cabinets' && sequenceOpen && !sequenceOutcome && !sequenceMissed && sequenceHits >= 1 && sequenceGuessCount === sequenceHits;
        if (action === 'run-coin-toss') return ['heads','tails'].includes(value) && graph && graph.version >= 2 && graph.branchOptions.includes('cabinets') && branch === 'cabinets' && run.runChits >= COIN_TOSS_STAKE && !coinTossStarted && !(run.actionLog || []).some(entry => entry?.action === 'run-coin-toss') && !history.includes('act2-open-tower') && !laneDashOpen && !plinkoResolved && !plinkoStarted && !history.some(key => key.startsWith('lift-result-')) && !history.some(key => key.startsWith('tower-floor-')) && !(run.actionLog || []).some(entry => ['run-tower-open','run-tower-door','run-tower-bank','run-lane-dash-open','run-lane-dash-advance','run-lane-dash-bank','run-plinko-drop','run-sequence-clerk-open','run-sequence-clerk-guess','run-sequence-clerk-bank','run-lift-choose'].includes(entry?.action));
        if (action === 'run-dice-target') return ['low','seven','high'].includes(value) && graphChanceAllows('dice') && (branch === 'chance' ? history.includes('act2-open-dice') : legacyBranchless && !branch) && !chanceResolved;
        if (action === 'run-parcel-drop') return value === '' && chanceAllowed && (branch === 'chance' || legacyBranchless && !branch) && graphChanceAllows('parcel') && !history.includes('act2-open-dice') && !crapsOpen && !chanceResolved;
        if (action === 'run-fortune-wheel') return value === '' && branch === 'chance' && graphChanceAllows('fortune') && !history.includes('act2-open-dice') && !crapsOpen && !chanceResolved;
        if (action === 'run-limbo-band') return LIMBO_BY_ID.has(value) && chanceAllowed && (branch === 'chance' || legacyBranchless && !branch) && graphChanceAllows('limbo') && !history.includes('act2-open-dice') && !crapsOpen && !chanceResolved;
        if (action === 'run-lift-choose') return ['short','long'].includes(value) && (branch === 'cabinets' || legacyBranchless && !branch) && (!graph || graph.branchOptions.includes('cabinets')) && !history.includes('act2-open-tower') && !history.includes('act2-open-lane-dash') && !history.some(key => key.startsWith('lift-result-'));
        const graphVersion = graph?.version ?? 1;
        const towerMaxFloors = graphVersion === 1 ? 2 : 6;
        if (action === 'run-tower-door') return ['0','1','2'].includes(String(value)) && branch === 'cabinets' && !history.includes('act2-open-lane-dash') && history.includes('act2-open-tower') && !history.some(key => key.startsWith('lift-result-')) && towerFloor < towerMaxFloors && !history.some(key => key.startsWith('tower-result-'));
        if (action === 'run-tower-bank') return value === '' && graphVersion >= 2 && branch === 'cabinets' && !history.includes('act2-open-lane-dash') && history.includes('act2-open-tower') && towerFloor > 0 && towerFloor < towerMaxFloors && !history.some(key => key.startsWith('tower-result-')) && !history.some(key => key.startsWith('lift-result-'));
        if (action === 'run-archive') return ['update-map','remove-receipt'].includes(value) && (branch === 'clerk' || legacyBranchless && !branch) && (!graph || graph.branchOptions.includes('clerk'));
        return false;
      },
      applyAction(run, action, value) {
        if (action === 'run-archive-branch') {
          pushHistory(run, `act2-branch-${value}`);
          return { accepted: true, outcome: `branch-${value}` };
        }
        if (action === 'run-dice-open') {
          pushHistory(run, 'act2-open-dice');
          return { accepted: true, outcome: 'dice-opened' };
        }
        if (action === 'run-lane-dash-open') {
          run.runChits -= LANE_DASH_STAKE;
          pushHistory(run, 'act2-open-lane-dash');
          return { accepted: true, outcome: 'lane-dash-opened', stake: LANE_DASH_STAKE };
        }
        if (action === 'run-lane-dash-advance') {
          const lane = (run.history || []).filter(key => /^lane-dash-lane-[1-6]-(safe|hazard)$/.test(key)).length + 1;
          const hazard = random(run, 100) < 28;
          pushHistory(run, `lane-dash-lane-${lane}-${hazard ? 'hazard' : 'safe'}`);
          if (hazard) {
            pushHistory(run, `lane-dash-result-hazard-${lane}`);
            enterStep(run, 'mines', 3);
            return { accepted: true, outcome: 'lane-dash-hazard', lane, stakeLost: LANE_DASH_STAKE };
          }
          if (lane === LANE_DASH_LANES) {
            const payout = laneDashPayout(lane);
            run.runChits = Math.min(500, run.runChits + payout);
            pushHistory(run, 'lane-dash-result-summit');
            enterStep(run, 'mines', 3);
            return { accepted: true, outcome: 'lane-dash-summit', lane, payout };
          }
          return { accepted: true, outcome: 'lane-dash-safe', lane, payoutIfBanked: laneDashPayout(lane) };
        }
        if (action === 'run-lane-dash-bank') {
          const lane = (run.history || []).filter(key => /^lane-dash-lane-[1-6]-safe$/.test(key)).length;
          const payout = laneDashPayout(lane);
          run.runChits = Math.min(500, run.runChits + payout);
          pushHistory(run, `lane-dash-result-bank-${lane}`);
          enterStep(run, 'mines', 3);
          return { accepted: true, outcome: 'lane-dash-banked', lane, payout };
        }
        if (action === 'run-plinko-drop') {
          run.runChits -= PLINKO_STAKE;
          let slot = 0;
          const path = [];
          for (let peg = 1; peg <= 6; peg += 1) {
            const direction = random(run, 2) === 1 ? 'right' : 'left';
            if (direction === 'right') slot += 1;
            path.push(direction);
            pushHistory(run, `plinko-peg-${peg}-${direction}`);
          }
          const multiplier = PLINKO_MULTIPLIERS[slot];
          const payout = PLINKO_PAYOUTS[slot];
          run.runChits = Math.min(500, run.runChits + payout);
          pushHistory(run, `plinko-result-slot-${slot}`);
          enterStep(run, 'mines', 3);
          return { accepted: true, outcome: 'plinko-landed', path, slot, multiplier, payout, stake: PLINKO_STAKE };
        }
        if (action === 'run-sequence-clerk-open') {
          run.runChits -= SEQUENCE_CLERK_STAKE;
          pushHistory(run, 'sequence-clerk-open');
          const deck = createSequenceDeck();
          const card = deck.splice(random(run, deck.length), 1)[0];
          pushHistory(run, sequenceCardHistoryKey(card));
          return { accepted: true, outcome: 'sequence-clerk-opened', stake: SEQUENCE_CLERK_STAKE, card };
        }
        if (action === 'run-sequence-clerk-guess') {
          const cards = sequenceClerkCardsFromHistory(run.history);
          const used = new Set(cards.map(card => `${card.rank}-${card.suit}`));
          const current = cards.at(-1);
          if (!current) return { accepted:false };
          const remaining = createSequenceDeck().filter(card => !used.has(`${card.rank}-${card.suit}`));
          const currentRank = SEQUENCE_RANK_VALUE.get(current.rank);
          const favourable = remaining.filter(card => value === 'high' ? SEQUENCE_RANK_VALUE.get(card.rank) > currentRank : SEQUENCE_RANK_VALUE.get(card.rank) < currentRank);
          if (!favourable.length || !remaining.length) return { accepted:false };
          const beforeMultiplier = sequenceClerkMultiplier(cards, (run.actionLog || []).filter(entry => entry.action === 'run-sequence-clerk-guess').map(entry => entry.value));
          const stepMultiplier = 0.95 / (favourable.length / remaining.length);
          const next = remaining[random(run, remaining.length)];
          const correct = value === 'high' ? SEQUENCE_RANK_VALUE.get(next.rank) > currentRank : SEQUENCE_RANK_VALUE.get(next.rank) < currentRank;
          pushHistory(run, sequenceCardHistoryKey(next));
          const guessNumber = cards.length;
          if (correct) {
            pushHistory(run, `sequence-clerk-hit-${guessNumber}`);
            const streak = guessNumber;
            const multiplier = beforeMultiplier * stepMultiplier;
            const payout = Math.min(SEQUENCE_CLERK_MAX_PAYOUT, Math.round(SEQUENCE_CLERK_STAKE * multiplier));
            if (streak >= SEQUENCE_CLERK_MAX_GUESSES) {
              run.runChits = Math.min(500, run.runChits + payout);
              pushHistory(run, 'sequence-clerk-summit');
              enterStep(run, 'mines', 3);
            }
            return { accepted:true, outcome:streak >= SEQUENCE_CLERK_MAX_GUESSES ? 'sequence-clerk-summit' : 'sequence-clerk-hit', guess:streak, card:next, multiplier, payout, stepMultiplier };
          }
          pushHistory(run, `sequence-clerk-miss-${guessNumber}`);
          pushHistory(run, 'sequence-clerk-busted');
          run.runChits = Math.min(500, run.runChits + 1);
          run.stability = Math.max(0, run.stability - 1);
          if (run.stability <= 0) finish(run, 'failed', 'run-failed');
          else enterStep(run, 'mines', 3);
          return { accepted:true, outcome:'sequence-clerk-miss', guess:guessNumber, card:next, consolation:1, stabilityCost:1 };
        }
        if (action === 'run-sequence-clerk-bank') {
          const cards = sequenceClerkCardsFromHistory(run.history);
          const guesses = (run.actionLog || []).filter(entry => entry.action === 'run-sequence-clerk-guess').map(entry => entry.value);
          const multiplier = sequenceClerkMultiplier(cards, guesses);
          const payout = Math.min(SEQUENCE_CLERK_MAX_PAYOUT, Math.round(SEQUENCE_CLERK_STAKE * multiplier));
          run.runChits = Math.min(500, run.runChits + payout);
          pushHistory(run, 'sequence-clerk-banked');
          enterStep(run, 'mines', 3);
          return { accepted:true, outcome:'sequence-clerk-banked', streak:guesses.length, multiplier, payout };
        }
        if (action === 'run-coin-toss') {
          run.runChits -= COIN_TOSS_STAKE;
          const result = random(run, 2) === 0 ? 'heads' : 'tails';
          const won = value === result;
          if (won) run.runChits = Math.min(500, run.runChits + COIN_TOSS_PAYOUT);
          pushHistory(run, `coin-toss-call-${value}`);
          pushHistory(run, `coin-toss-result-${result}`);
          enterStep(run, 'mines', 3);
          return { accepted: true, outcome: won ? 'coin-toss-win' : 'coin-toss-loss', call: value, result, stake: COIN_TOSS_STAKE, payout: won ? COIN_TOSS_PAYOUT : 0, returnRate: '95%' };
        }
        if (action === 'run-tower-open') {
          pushHistory(run, 'act2-open-tower');
          return { accepted: true, outcome: 'tower-opened' };
        }
        if (action === 'run-fortune-wheel') {
          const segment = FORTUNE_WHEEL_BY_ID.get(FORTUNE_WHEEL_DRAW[random(run, FORTUNE_WHEEL_DRAW.length)]);
          pushHistory(run, `fortune-wheel-result-${segment.id}`);
          // The Department Wheel modifies the next Floor Plan. It never pays
          // Run Chits, Stability or Evidence directly, and never touches Sparks.
          run.revealedTiles = [];
          enterStep(run, 'mines', 3);
          return { accepted: true, outcome: 'fortune-wheel', segment: segment.id, title: segment.title, effect: segment.effect,
            modifier: getMineModifier(run), probability: segment.probability };
        }
        if (action === 'run-limbo-band') {
          const band = LIMBO_BY_ID.get(value);
          const signal = 1 + random(run, 9);
          const hit = signal >= band.min && signal <= band.max;
          pushHistory(run, `limbo-band-${band.id}`);
          pushHistory(run, `limbo-signal-${signal}`);
          pushHistory(run, hit ? 'limbo-hit' : 'limbo-miss');
          if (hit) {
            run.runChits = Math.min(500, run.runChits + band.chits);
            addEvidence(run, 'case:missing-minute');
          } else {
            run.runChits = Math.min(500, run.runChits + 1);
            run.stability = Math.max(0, run.stability - 1);
          }
          if (run.stability <= 0) finish(run, 'failed', 'run-failed');
          else { run.revealedTiles = []; enterStep(run, 'mines', 3); }
          return { accepted: true, outcome: hit ? 'calibration-hit' : 'calibration-miss', band: band.id, signal, min: band.min, max: band.max };
        }
        if (action === 'run-archive') {
          if (value === 'update-map') { run.runChits += 4; addEvidence(run, 'case:missing-minute'); pushHistory(run, 'archive-correct'); }
          else { run.runChits += 1; pushHistory(run, 'archive-misdirection'); }
          run.revealedTiles = [];
          enterStep(run, 'mines', 3);
          return { accepted: true, outcome: value };
        }
        if (action === 'run-bingo-open') {
          run.runChits -= BINGO_STAKE;
          const card = generateBingoCard(run);
          pushHistory(run, 'act2-open-bingo');
          pushHistory(run, bingoCardHistoryKey(card));
          return { accepted:true, outcome:'bingo-opened', stake:BINGO_STAKE, card, maxCalls:BINGO_MAX_CALLS, payout:BINGO_PAYOUT };
        }
        if (action === 'run-bingo-call') {
          const card = bingoCardFromHistory(run.history);
          const calls = bingoCallsFromHistory(run.history);
          if (!card || !calls || calls.length >= BINGO_MAX_CALLS) return { accepted:false };
          const called = new Set(calls);
          const pool = Array.from({length:75},(_,index)=>index+1).filter(number=>!called.has(number));
          const ball = pool[random(run,pool.length)];
          const nextCalls=[...calls,ball];
          replaceHistoryPrefix(run,'bingo-calls-',bingoCallsHistoryKey(nextCalls));
          const line = bingoHasLine(card,nextCalls);
          if (line) {
            run.runChits = Math.min(500,run.runChits+BINGO_PAYOUT);
            pushHistory(run,'bingo-result-win');
            enterStep(run,'mines',3);
          } else if (nextCalls.length >= BINGO_MAX_CALLS) {
            pushHistory(run,'bingo-result-miss');
            enterStep(run,'mines',3);
          }
          return { accepted:true, outcome:line?'bingo-win':nextCalls.length>=BINGO_MAX_CALLS?'bingo-miss':'bingo-call', ball, callNumber:nextCalls.length, calls:nextCalls, card, line, payout:line?BINGO_PAYOUT:0, maxCalls:BINGO_MAX_CALLS };
        }
        if (action === 'run-craps-open') {
          pushHistory(run, 'act2-open-craps');
          return { accepted:true, outcome:'craps-opened', stake:CRAPS_STAKE };
        }
        if (action === 'run-craps-play') {
          run.runChits -= CRAPS_STAKE;
          const rolls = [];
          let point = null, result = null, payout = 0;
          for (let index = 1; index <= CRAPS_MAX_ROLLS; index += 1) {
            const first = 1 + random(run, 6), second = 1 + random(run, 6), sum = first + second;
            const roll = { roll:index, dice:[first,second], sum };
            rolls.push(roll);
            pushHistory(run, `craps-roll-${index}-${first}-${second}`);
            if (index === 1) {
              if (sum === 7 || sum === 11) { result = 'natural-win'; payout = CRAPS_STAKE * 2; }
              else if (sum === 2 || sum === 3 || sum === 12) { result = 'craps-loss'; payout = 1; }
              else { point = sum; pushHistory(run, `craps-point-${point}`); }
            } else if (sum === point) { result = 'point-win'; payout = CRAPS_STAKE * 2; }
            else if (sum === 7) { result = 'seven-out'; payout = 1; }
            if (result) break;
          }
          if (!result) { result = 'cap-push'; payout = CRAPS_STAKE; }
          const historyResult = `craps-result-${result}`;
          pushHistory(run, historyResult);
          run.runChits = Math.min(500, run.runChits + payout);
          if (result === 'natural-win' || result === 'point-win') addEvidence(run, 'case:missing-minute');
          if (result === 'craps-loss' || result === 'seven-out') run.stability = Math.max(0, run.stability - 1);
          if (run.stability <= 0) finish(run, 'failed', 'run-failed');
          else enterStep(run, 'mines', 3);
          return { accepted:true, outcome:result, stake:CRAPS_STAKE, payout, point, rolls };
        }
        if (action === 'run-dice-target') {
          const first = 1 + random(run, 6), second = 1 + random(run, 6), sum = first + second;
          const hit = value === 'low' ? sum <= 6 : value === 'seven' ? sum === 7 : sum >= 8;
          pushHistory(run, `echo-dice-target-${value}`);
          pushHistory(run, `echo-dice-sum-${sum}`);
          pushHistory(run, hit ? 'echo-dice-hit' : 'echo-dice-miss');
          if (hit) {
            run.runChits += value === 'seven' ? 8 : 5;
            addEvidence(run, 'case:missing-minute');
          } else {
            run.runChits += 1;
            run.stability = Math.max(0, run.stability - 1);
          }
          if (run.stability <= 0) finish(run, 'failed', 'run-failed');
          else enterStep(run, 'mines', 3);
          return { accepted: true, outcome: hit ? 'hit' : 'miss', dice: [first, second], sum };
        }
        if (action === 'run-parcel-drop') {
          const bounces = Array.from({ length: 5 }, () => random(run, 2));
          const bucket = bounces.reduce((sum, direction) => sum + direction, 0);
          const path = bounces.join('');
          pushHistory(run, `parcel-path-${path}`);
          pushHistory(run, `parcel-bucket-${bucket}`);
          pushHistory(run, 'parcel-drop-completed');
          if (bucket === 2 || bucket === 3) {
            run.runChits += 5;
            addEvidence(run, 'floor-plan:58');
          } else if (bucket === 1 || bucket === 4) run.runChits += 3;
          else {
            run.runChits += 1;
            run.stability = Math.max(0, run.stability - 1);
          }
          if (run.stability <= 0) finish(run, 'failed', 'run-failed');
          else enterStep(run, 'mines', 3);
          return { accepted: true, outcome: bucket === 2 || bucket === 3 ? 'central-parcel' : bucket === 1 || bucket === 4 ? 'side-parcel' : 'edge-parcel', bounces, bucket };
        }
        if (action === 'run-lift-choose') {
          const floors = value === 'long' ? 2 : 1;
          const hazards = Array.from({ length: floors }, (_, index) => random(run, 6) === 0);
          pushHistory(run, `lift-target-${value}`);
          hazards.forEach((hazard, index) => pushHistory(run, `lift-floor-${index + 1}-${hazard ? 'hazard' : 'safe'}`));
          const hazard = hazards.some(Boolean);
          pushHistory(run, `lift-result-${value}-${hazard ? 'hazard' : 'safe'}`);
          if (hazard) {
            run.runChits += 1;
            run.stability = Math.max(0, run.stability - 1);
          } else {
            run.runChits += value === 'long' ? 8 : 4;
            addEvidence(run, 'floor-plan:58');
          }
          if (run.stability <= 0) finish(run, 'failed', 'run-failed');
          else enterStep(run, 'mines', 3);
          return { accepted: true, outcome: hazard ? 'lift-hazard' : 'lift-safe', floors, hazards };
        }
        if (action === 'run-tower-door') {
          const picked = Number(value);
          const floor = (run.history || []).filter(key => /^tower-floor-[0-5]-pick-[012]$/.test(key)).length;
          const graphVersion = getRunExpeditionGraph(run)?.version ?? 1;
          const maxFloors = graphVersion === 1 ? 2 : 6;
          const trapDoor = graphVersion >= 6 ? random(run, 3) : null;
          const safeDoor = graphVersion >= 6 ? null : random(run, 3);
          if (graphVersion >= 6) pushHistory(run, `tower-floor-${floor}-trap-${trapDoor}`);
          else pushHistory(run, `tower-floor-${floor}-safe-${safeDoor}`);
          pushHistory(run, `tower-floor-${floor}-pick-${picked}`);
          const safe = graphVersion >= 6 ? picked !== trapDoor : picked === safeDoor;
          if (graphVersion === 1) {
            // v1.522 saved runs keep the original two-floor rules unchanged.
            if (safe) { run.runChits += floor === 0 ? 3 : 5; addEvidence(run, 'floor-plan:58'); }
            else { run.runChits += 1; run.stability = Math.max(0, run.stability - 1); }
            if (run.stability <= 0) finish(run, 'failed', 'run-failed');
            else if (floor === 1) enterStep(run, 'mines', 3);
            return { accepted: true, outcome: safe ? 'vault-opened' : 'vault-hazard', floor: floor + 1, picked, safeDoor, complete: floor === 1 };
          }
          if (safe) {
            const reward = (floor + 1) * 2;
            run.runChits = Math.min(500, run.runChits + reward);
            addEvidence(run, 'floor-plan:58');
            if (floor + 1 === maxFloors) {
              run.runChits = Math.min(500, run.runChits + 8);
              pushHistory(run, 'tower-result-summit');
              enterStep(run, 'mines', 3);
            }
            return { accepted: true, outcome: floor + 1 === maxFloors ? 'tower-summit' : 'tower-floor-cleared', floor: floor + 1, picked, safeDoor, trapDoor, reward, complete: floor + 1 === maxFloors };
          }
          run.runChits = Math.min(500, run.runChits + 1);
          run.stability = Math.max(0, run.stability - 1);
          pushHistory(run, 'tower-result-hazard');
          if (run.stability <= 0) finish(run, 'failed', 'run-failed');
          else enterStep(run, 'mines', 3);
          return { accepted: true, outcome: 'tower-hazard', floor: floor + 1, picked, safeDoor, trapDoor, complete: true };
        }
        if (action === 'run-tower-bank') {
          const floor = (run.history || []).filter(key => /^tower-floor-[0-5]-pick-[012]$/.test(key)).length;
          pushHistory(run, `tower-result-bank-${floor}`);
          enterStep(run, 'mines', 3);
          return { accepted: true, outcome: 'tower-banked', floors: floor };
        }
        return { accepted: false };
      },
      getOutcome(run) { return this.getState(run); },
      summary(run) {
        const state = this.getState(run);
        if (state.sequenceOpen) {
          const current=state.sequenceCurrent;
          const label=current?`${current.rank} of ${current.suit}`:'no card drawn';
          const high=(state.sequenceHighProbability*100).toFixed(1), low=(state.sequenceLowProbability*100).toFixed(1);
          if (state.sequenceOutcome==='summit') return `Sequence Clerk cleared all five calls. The five-card streak paid ${state.sequencePayout} temporary Run Chits.`;
          if (state.sequenceOutcome==='banked') return `Sequence Clerk banked after ${state.sequenceStreak} correct calls and paid ${state.sequencePayout} temporary Run Chits.`;
          if (state.sequenceOutcome==='bust') return `Sequence Clerk ended on a wrong call or tie after ${state.sequenceStreak} correct calls. One Stability was lost; one consolation Chit was returned.`;
          return `Sequence Clerk: current card ${label}. ${state.sequenceStreak} of ${SEQUENCE_CLERK_MAX_GUESSES} calls correct. Higher ${high}% (${state.sequenceHighCount}/${state.sequenceRemaining}); Lower ${low}% (${state.sequenceLowCount}/${state.sequenceRemaining}). Current bank value ${state.sequencePayout} Chits.`;
        }
        if (state.fortuneWheel) {
          const result = FORTUNE_WHEEL_BY_ID.get(state.fortuneWheel);
          return result ? `The Department Wheel selected ${result.title}: the next Floor Plan changes. ${result.effect} (${result.probability} on the original 20-sector layout).` : 'The Department Wheel has not been spun.';
        }
        if (state.limboBand) {
          const band = LIMBO_BY_ID.get(state.limboBand);
          return band ? `Threshold Calibration selected ${band.title}, then read signal ${state.limboSignal}. ${run.history.includes('limbo-hit') ? 'The signal landed inside the band.' : 'The signal fell outside the band.'}` : 'Threshold Calibration has not been attempted.';
        }
        if (state.crapsOpen) {
          const detail = state.crapsRolls.map(item=>`${item.dice[0]}+${item.dice[1]}=${item.sum}`).join(' · ');
          const names = { 'natural-win':'natural win', 'craps-loss':'come-out loss', 'point-win':'point hit', 'seven-out':'seven-out loss', 'cap-push':'safety-limit push' };
          return state.crapsResult ? `Point Clerk: ${names[state.crapsResult] || state.crapsResult}. ${detail || 'No roll recorded'}. ${state.crapsResult.endsWith('win') ? 'The Pass Line paid 8 Chits.' : state.crapsResult === 'cap-push' ? 'The 4-Chit stake was returned.' : 'One consolation Chit was returned and one Stability was lost.'}` : 'Point Clerk is ready. Opened with a 4-Chit temporary Run stake; play the Pass Line to resolve the round.';
        }
        if (state.diceTarget) return `The Echoing Dice Table recorded ${state.diceSum}. ${run.history.includes('echo-dice-hit') ? 'The prediction matched.' : 'The prediction missed.'}`;
        if (state.parcelPath) return `The parcel followed ${state.parcelPath.split('').map(bit => bit === '1' ? 'R' : 'L').join(' → ')} and landed in bucket ${state.parcelBucket}.`;
        const lift = latestHistory(run, 'lift-result-');
        if (lift) return `The Ascending Lift resolved as ${lift.endsWith('safe') ? 'a safe ride' : 'a hazard'}. The chosen lift length and each floor outcome are recorded.`;
        const towerPick = latestHistory(run, 'tower-floor-');
        const towerResult = latestHistory(run, 'tower-result-');
        if (state.laneDashResult?.startsWith('hazard-')) return `Lane Dash hit a hazard on lane ${Number(state.laneDashResult.slice('hazard-'.length))}. The 3-Chit stake was lost; no persistent Sparks were involved.`;
        if (state.laneDashResult?.startsWith('bank-')) return `Lane Dash banked after lane ${Number(state.laneDashResult.slice('bank-'.length))}. The 3-Chit Run stake paid out ${laneDashPayout(Number(state.laneDashResult.slice('bank-'.length)))} temporary Chits.`;
        if (state.laneDashResult === 'summit') return `Lane Dash cleared all six lanes and paid ${laneDashPayout(6)} temporary Run Chits from its 3-Chit stake.`;
        if (state.laneDashOpen) return `Lane Dash: ${state.laneDashFloor} of 6 lanes cleared. Each next lane has a 72% safe chance and a 28% hazard chance. Bank after a safe lane or continue; the original 3-Chit Run stake is lost on a hazard.`;
        if (state.plinkoResult !== null) return `Plinko landed in bin ${state.plinkoResult + 1} of 7 after ${state.plinkoPath.filter(item => item === 'right').length} right turns. The 3-Chit Run stake paid ${PLINKO_PAYOUTS[state.plinkoResult]} temporary Chits at ${PLINKO_MULTIPLIERS[state.plinkoResult]}×.`;
        if (state.coinTossResult) return `Palace Coin Toss called ${state.coinTossCall}. The coin landed ${state.coinTossResult}. ${state.coinTossCall === state.coinTossResult ? `The 10-Chit stake paid ${COIN_TOSS_PAYOUT} temporary Chits at 1.90×.` : 'The 10-Chit Run stake was lost.'} The original 50/50 odds have a 95% theoretical return.`;
        if (state.coinTossResult) return `Palace Coin Toss called ${state.coinTossCall}. The coin landed ${state.coinTossResult}. ${state.coinTossCall === state.coinTossResult ? `The 10-Chit stake paid ${COIN_TOSS_PAYOUT} temporary Chits at 1.90×.` : 'The 10-Chit Run stake was lost.'} The original 50/50 odds have a 95% theoretical return.`;
        if (towerResult === 'tower-result-hazard') return `Spark Tower trap on floor ${state.towerFloor}. The climb ended, one Stability was lost and one Run Chit was granted.`;
        if (towerResult === 'tower-result-summit') return 'Spark Tower summit reached. All six floors were cleared and the +8 Run Chit summit bonus was recorded.';
        if (towerResult?.startsWith('tower-result-bank-')) return `Spark Tower banked after ${Number(towerResult.slice('tower-result-bank-'.length))} safe floors. The temporary Run Chits remain in this expedition.`;
        if (towerPick && (getRunExpeditionGraph(run)?.version ?? 1) === 1) return `The Three Vaults recorded ${state.towerFloor} of 2 floor choices. Each floor has one safe vault out of three.`;
        if (towerPick) return `Spark Tower: ${state.towerFloor} of 6 floors cleared. Each floor has two safe doors out of three. A safe floor grants its listed temporary Run Chits; a wrong door grants one Chit, costs one Stability and ends the climb. You may bank after any safe floor or continue.`;
        if (state.branch === 'clerk') return 'The Clerk’s counter compares the printed receipt with the official floor plan.';
        if (state.branch === 'chance') {
          if (state.diceOpen) return 'Choose Low, Seven or High for two fair six-sided dice. The exact probabilities are shown.';
          const generated = getRunExpeditionGraph(run);
          const instruments = generated?.chanceOptions || GRAPH_CHANCE_OPTIONS;
          const titles = { dice:'Echoing Dice', parcel:'Lost Parcel', fortune:'Department Wheel', limbo:'Threshold Calibration', craps:'Point Clerk' };
          return `Choose one of the ${instruments.length} instruments generated for this seed: ${instruments.map(id => titles[id]).join(', ')}. Each has a disclosed outcome distribution.`;
        }
        if (state.branch === 'cabinets') {
          if (!state.towerOpen && !state.laneDashOpen && state.plinkoResult === null && !state.sequenceOpen) return getRunExpeditionGraph(run)?.version >= 3 ? 'Choose the Ascending Lift, Spark Tower, Lane Dash, Plinko, Palace Coin Toss or Sequence Clerk.' : 'Choose the Ascending Lift, Spark Tower, Lane Dash or Plinko.';
          if (state.towerMaxFloors === 2) return `The Three Vaults: floor ${Math.min(2, state.towerFloor + 1)} of 2. One of three doors is safe.`;
          return `Spark Tower expedition: floor ${Math.min(6, state.towerFloor + 1)} of 6. Two of three doors are safe. Safe floors grant temporary Run Chits; a wrong door grants one Chit, costs one Stability and ends the climb. Bank after a cleared floor or continue climbing. This does not stake or pay persistent Sparks.`;
        }
        const generated = getRunExpeditionGraph(run);
        const availableBranches = generated?.branchOptions || GRAPH_BRANCH_OPTIONS;
        const branchTitles = { clerk:'the Clerk’s counter', chance:'the Chance Instruments', cabinets:'the Mechanical Cabinets' };
        return `Choose one of ${availableBranches.length} available Act II branches: ${availableBranches.map(id => branchTitles[id]).join(', ')}.`;
      }
    },
    'composite-boss': {
      getState(run) {
        const handResolved = (run.history || []).includes('boss-hand-resolved');
        const ledger = run.relicIds?.includes('two-column-ledger');
        const bankroll = getBankrollState(run);
        const phase = !run.bossDoor ? 'door' : bankroll && !bankroll.resolved ? 'bankroll' : handResolved ? 'key-cabinet' : 'dealer-hand';
        return {
          ...runSnapshotMeta(run), phase, door: run.bossDoor || '',
          playerCards: [...(run.cards || [])], dealerCards: [...(run.dealerCards || [])],
          playerTotal: cardTotal(run.cards), dealerVisible: ledger ? [...(run.dealerCards || [])] : run.dealerCards?.[0] ?? null,
          ledgerRevealed: !!ledger, bankroll, revealedTiles: [...(run.revealedTiles || [])],
          safeTile: run.bossSafeTile, keyFound: !!run.bossKeyFound,
          synergies: getRelicSynergies(run.relicIds).map(item => item.id)
        };
      },
      validateAction(run, action, value) {
        if (!run || run.status !== 'active' || run.step !== 'boss') return false;
        if (!run.bossDoor) return action === 'run-boss-door' && ALLOWED_DOORS.has(value);
        const bankroll = getBankrollState(run);
        if (bankroll && !bankroll.resolved) {
          if (action === 'run-boss-bankroll-claim') return bankroll.stage === 'claim' && integer(Number(value), 0, 9);
          if (action === 'run-boss-bankroll-open') {
            const id = Number(value);
            return bankroll.stage === 'open' && integer(id, 0, 9) && id !== bankroll.ownCaseId && !bankroll.openedIds.includes(id) && bankroll.openedIds.length < 8;
          }
          if (action === 'run-boss-bankroll-counter') return bankroll.offerPending && !bankroll.counterUsed;
          if (action === 'run-boss-bankroll-no-deal') return bankroll.offerPending && bankroll.openedIds.length < 8 && bankroll.noDeals < 3;
          if (action === 'run-boss-bankroll-deal') return bankroll.offerPending;
          if (action === 'run-boss-bankroll-keep') return bankroll.stage === 'final' && !!bankroll.ownCase;
          if (action === 'run-boss-bankroll-swap') return bankroll.stage === 'final' && !!bankroll.finalCase;
          return false;
        }
        const resolved = (run.history || []).includes('boss-hand-resolved');
        if (!resolved && action === 'run-boss-hit') return (run.cards || []).length < 5 && cardTotal(run.cards) < 21;
        if (!resolved && action === 'run-boss-stand') return true;
        if (resolved && action === 'run-boss-tile') {
          const tile = Number(value);
          return integer(tile, 0, 3) && !(run.revealedTiles || []).includes(tile);
        }
        return false;
      },
      applyAction(run, action, value) {
        if (action === 'run-boss-door') {
          run.bossDoor = value;
          pushHistory(run, `boss-door-${value}`);
          if (value === 'left') { run.runChits = Math.min(500,run.runChits+3); addEvidence(run, 'receipt:00-59'); }
          else if (run.relicIds.includes('quiet-bell')) run.relicIds = run.relicIds.filter(id => id !== 'quiet-bell');
          else run.stability = Math.max(0, run.stability - 1);
          run.cards = [2 + random(run, 10), 2 + random(run, 10)];
          run.dealerCards = [2 + random(run, 10), 2 + random(run, 10)];
          run.revealedTiles = [];
          if (run.stability <= 0) finish(run, 'failed', 'run-failed');
          return { accepted: true, outcome: 'door-selected' };
        }
        if (action === 'run-boss-bankroll-claim') {
          const id = Number(value);
          pushHistory(run, `boss-bankroll-claim-${id}`);
          return { accepted: true, outcome: 'case-claimed', caseId: id };
        }
        if (action === 'run-boss-bankroll-open') {
          const state = getBankrollState(run);
          const item = state?.cases.find(entry=>entry.id===Number(value));
          if (!item) return { accepted: false };
          pushHistory(run, `boss-bankroll-open-${item.id}`);
          const wild = applyBankrollWild(run,item);
          return { accepted: true, outcome: 'case-opened', value: item.value, wild, stability:run.stability };
        }
        if (action === 'run-boss-bankroll-counter') {
          const hasPencil = run.relicIds.includes('clerks-pencil');
          const success = random(run,100) < (hasPencil ? 70 : 60);
          if (hasPencil) {
            run.relicIds = run.relicIds.filter(id=>id!=='clerks-pencil');
            pushHistory(run,'relic-clerks-pencil-used');
          }
          pushHistory(run,success?'boss-bankroll-counter-success':'boss-bankroll-counter-failed');
          return { accepted:true, outcome:success?'counter-success':'counter-failed', offerDelta:success?1:-1 };
        }
        if (action === 'run-boss-bankroll-no-deal') {
          const state = getBankrollState(run);
          pushHistory(run,`boss-bankroll-no-deal-${state.noDeals+1}`);
          return { accepted:true, outcome:'no-deal', nextRound:state.round+1 };
        }
        if (action === 'run-boss-bankroll-deal') {
          const state = getBankrollState(run);
          run.runChits = Math.min(500,run.runChits+state.offer);
          pushHistory(run,'boss-bankroll-resolved-deal');
          return { accepted:true, outcome:'banked-offer', chits:state.offer };
        }
        if (action === 'run-boss-bankroll-keep' || action === 'run-boss-bankroll-swap') {
          const state = getBankrollState(run);
          const item = action === 'run-boss-bankroll-keep' ? state.ownCase : state.finalCase;
          if (!item) return { accepted:false };
          run.runChits = Math.min(500,run.runChits+item.value);
          const wild = action === 'run-boss-bankroll-swap' ? applyBankrollWild(run,item) : null;
          pushHistory(run,action === 'run-boss-bankroll-keep'?'boss-bankroll-resolved-keep':'boss-bankroll-resolved-swap');
          return { accepted:true, outcome:action === 'run-boss-bankroll-keep'?'kept-case':'swapped-case', chits:item.value, wild };
        }
        if (action === 'run-boss-hit') {
          if (run.cards.length >= 5 || cardTotal(run.cards) >= 21) return { accepted: false };
          run.cards.push(2 + random(run, 10));
          if (cardTotal(run.cards) > 21) {
            run.stability = Math.max(0, run.stability - 1);
            markBossHandResolved(run, 'bust');
            if (run.stability <= 0) finish(run, 'failed', 'run-failed');
            return { accepted: true, outcome: 'bust' };
          }
          return { accepted: true, outcome: 'draw' };
        }
        if (action === 'run-boss-stand') {
          ensureDealer(run);
          drawDealer(run);
          const player = cardTotal(run.cards);
          const dealer = cardTotal(run.dealerCards);
          if (player > 21) {
            run.stability = Math.max(0, run.stability - 1);
            markBossHandResolved(run, 'bust');
            if (run.stability <= 0) finish(run, 'failed', 'run-failed');
            return { accepted: true, outcome: 'bust', playerTotal: player, dealerTotal: dealer };
          }
          if (dealer > 21 || player > dealer) {
            run.runChits = Math.min(500,run.runChits+4);
            if (awardCarbonCopy(run, 'win')) pushHistory(run, 'boss-hand-carbon-copy');
            pushHistory(run, 'boss-hand-win');
            pushHistory(run, 'boss-hand-resolved');
            return { accepted: true, outcome: 'win', playerTotal: player, dealerTotal: dealer };
          }
          if (player === dealer) {
            run.runChits = Math.min(500,run.runChits+2);
            pushHistory(run, 'boss-hand-tie');
            pushHistory(run, 'boss-hand-resolved');
            return { accepted: true, outcome: 'tie', playerTotal: player, dealerTotal: dealer };
          }
          run.stability = Math.max(0, run.stability - 1);
          markBossHandResolved(run, 'loss');
          if (run.stability <= 0) finish(run, 'failed', 'run-failed');
          return { accepted: true, outcome: 'loss', playerTotal: player, dealerTotal: dealer };
        }
        if (action === 'run-boss-tile') {
          const tile = Number(value);
          run.revealedTiles.push(tile);
          if (tile === run.bossSafeTile) {
            run.bossKeyFound = true;
            run.runChits = Math.min(500,run.runChits+6);
            addEvidence(run, 'boss:house-key');
            pushHistory(run, 'boss-key-found');
            finish(run, 'completed', 'run-completed');
          } else {
            pushHistory(run, 'boss-key-missed');
            if (run.relicIds.includes('mirror-token')) {
              run.relicIds = run.relicIds.filter(id => id !== 'mirror-token');
              pushHistory(run, 'relic-mirror-token-used');
            } else if (run.relicIds.includes('quiet-bell')) run.relicIds = run.relicIds.filter(id => id !== 'quiet-bell');
            else run.stability = Math.max(0, run.stability - 1);
            if (run.stability <= 0) finish(run, 'failed', 'run-failed');
          }
          return { accepted: true, outcome: tile === run.bossSafeTile ? 'key' : 'empty' };
        }
        return { accepted: false };
      },
      getOutcome(run) { return this.getState(run); },
      summary(run) {
        const state = this.getState(run);
        if (state.phase === 'door') return 'Choose a door. The wrong corridor costs one Stability unless Quiet Bell is held.';
        if (state.phase === 'bankroll') return 'The Broker’s Vault: choose a sealed case, reveal two at a time, then take or reject the banker’s offer. WILD effects change temporary Run Chits or Stability.';
        if (state.phase === 'dealer-hand') return `Boss dealer challenge. Your total is ${state.playerTotal}. Dealer stands on 17.`;
        return 'The house-key cabinet has one key among four drawers.';
      }
    }
  };

  function mount(adapterId, container, context) {
    const definition = definitions[adapterId];
    if (!definition) throw new TypeError('Unknown Spark Palace run adapter.');
    let active = true;
    const currentRun = context && context.run;
    const ensureActive = () => active;
    const api = {
      adapterId,
      contractVersion: API_VERSION,
      start(run) { const expected = STEP_CONTEXT[adapterId]; return ensureActive() && plain(run) && !!expected && run.status === 'active' && run.step === expected.step; },
      getState(run = currentRun) { return ensureActive() && plain(run) ? definition.getState(run) : null; },
      validateAction(run, action, value) { return ensureActive() && plain(run) && definition.validateAction(run, action, value); },
      applyAction(run, action, value) {
        if (!ensureActive() || !plain(run) || !definition.validateAction(run, action, value)) return { accepted: false, outcome: 'invalid-action' };
        return definition.applyAction(run, action, value);
      },
      getOutcome(run = currentRun) { return ensureActive() && plain(run) ? definition.getOutcome(run) : null; },
      serialize(run = currentRun) {
        if (!this.start(run)) return null;
        return JSON.parse(JSON.stringify(definition.getState(run)));
      },
      restore(snapshot, run = currentRun) {
        if (!ensureActive() || !plain(snapshot) || !plain(run)) return false;
        const candidate = JSON.parse(JSON.stringify(run));
        const boundedCards = value => Array.isArray(value) && value.length <= 5 && value.every(v => integer(v, 2, 11));
        const context = STEP_CONTEXT[adapterId];
        if (!context || !restoreSnapshotMeta(snapshot, candidate, adapterId)) return false;
        if (adapterId === 'roulette-route') {
          if (!Array.isArray(snapshot.route) || snapshot.route.length > 8 || !snapshot.route.every(v => ['archive', 'cabinet', 'unlisted', 'repair', 'boss'].includes(v)) || !boundedCards(snapshot.playerCards) || !boundedCards(snapshot.dealerCards)) return false;
          candidate.route = [...snapshot.route]; candidate.cards = [...snapshot.playerCards]; candidate.dealerCards = [...snapshot.dealerCards];
        } else if (adapterId === 'blackjack') {
          if (!boundedCards(snapshot.playerCards) || !boundedCards(snapshot.dealerCards)) return false;
          candidate.cards = [...snapshot.playerCards]; candidate.dealerCards = [...snapshot.dealerCards];
        } else if (adapterId === 'mines') {
          if (!Array.isArray(snapshot.mineTiles) || snapshot.mineTiles.length !== 2 || new Set(snapshot.mineTiles).size !== 2 || !snapshot.mineTiles.every(v => integer(v, 0, 8)) || !Array.isArray(snapshot.revealedTiles) || snapshot.revealedTiles.length > 9 || new Set(snapshot.revealedTiles).size !== snapshot.revealedTiles.length || !snapshot.revealedTiles.every(v => integer(v, 0, 8))) return false;
          const safeFound = snapshot.revealedTiles.filter(tile => !snapshot.mineTiles.includes(tile)).length;
          const minesFound = snapshot.revealedTiles.length - safeFound;
          const historySafe = snapshot.history.includes('mines-safe');
          const historyMines = snapshot.history.includes('mines-mine');
          const wheelResults = snapshot.history.filter(key => key.startsWith('fortune-wheel-result-'));
          const freeHazardUsed = snapshot.history.includes('fortune-wheel-free-hazard-used');
          if (snapshot.safeFound !== safeFound || snapshot.minesFound !== minesFound || historySafe !== (safeFound > 0) || historyMines !== (minesFound > 0) ||
            wheelResults.length > 1 || (wheelResults.length === 1 && !snapshot.history.includes('act2-branch-chance')) ||
            (freeHazardUsed && (wheelResults[0] !== 'fortune-wheel-result-loose-ticket' || minesFound < 1))) return false;
          candidate.mineTiles = [...snapshot.mineTiles]; candidate.revealedTiles = [...snapshot.revealedTiles];
          const expectedModifier = getMineModifier(candidate);
          const expectedProbability = minesNextSafeProbability(candidate.mineTiles, candidate.revealedTiles);
          if (candidate.stability <= 0 || safeFound >= expectedModifier.safeGoal || !plain(snapshot.modifier) ||
            snapshot.modifier.id !== expectedModifier.id || snapshot.modifier.title !== expectedModifier.title ||
            snapshot.modifier.effect !== expectedModifier.effect || snapshot.modifier.probability !== expectedModifier.probability ||
            snapshot.modifier.safeGoal !== expectedModifier.safeGoal || snapshot.modifier.safeHint !== expectedModifier.safeHint ||
            snapshot.modifier.forgiveFirstHazard !== expectedModifier.forgiveFirstHazard ||
            snapshot.modifier.hazardStabilityCost !== expectedModifier.hazardStabilityCost || snapshot.modifier.freeHazardUsed !== expectedModifier.freeHazardUsed ||
            snapshot.nextSafeProbability !== expectedProbability) return false;
        } else if (adapterId === 'archive-cabinets') {
          const branchKeys = snapshot.history.filter(key => ['act2-branch-clerk','act2-branch-chance','act2-branch-cabinets'].includes(key));
          const graphForTower = getRunExpeditionGraph(candidate);
          const towerMaxFloors = graphForTower?.version >= 2 ? 6 : 2;
          const towerSafe = snapshot.history.filter(key => /^tower-floor-[0-5]-safe-[012]$/.test(key));
          const towerTrap = snapshot.history.filter(key => /^tower-floor-[0-5]-trap-[012]$/.test(key));
          const towerPick = snapshot.history.filter(key => /^tower-floor-[0-5]-pick-[012]$/.test(key));
          const towerV6 = (graphForTower?.version ?? 1) >= 6;
          const hazardRecords = towerV6 ? towerTrap : towerSafe;
          const oppositeRecords = towerV6 ? towerSafe : towerTrap;
          const floorRecords = Array.from({length:towerMaxFloors}, (_, floor) => {
            const hazard = hazardRecords.filter(key => key.startsWith(`tower-floor-${floor}-${towerV6 ? 'trap' : 'safe'}-`));
            const pick = towerPick.filter(key => key.startsWith(`tower-floor-${floor}-pick-`));
            const hazardDoor = hazard.length === 1 ? Number(hazard[0].split('-').at(-1)) : null;
            const pickedDoor = pick.length === 1 ? Number(pick[0].split('-').at(-1)) : null;
            return { floor, count:hazard.length + pick.length, hazardDoor, pickedDoor, safe:hazard.length === 1 && pick.length === 1 && (towerV6 ? hazardDoor !== pickedDoor : hazardDoor === pickedDoor) };
          });
          const floorRecordsValid = oppositeRecords.length === 0 && floorRecords.every(item => item.count === 0 || item.count === 2) &&
            floorRecords.filter(item => item.count === 2).every((item,index) => item.floor === index) &&
            towerPick.every((key, index) => Number(key.match(/^tower-floor-(\d+)-pick-/)[1]) === index);
          const towerResults = snapshot.history.filter(key => key === 'tower-result-hazard' || key === 'tower-result-summit' || /^tower-result-bank-[1-5]$/.test(key));
          const completedTowerFloors = floorRecords.filter(item => item.count === 2);
          const towerResult = towerResults[0] || null;
          const towerOutcomeValid = (graphForTower?.version ?? 1) === 1 ? true : !towerResult
            ? completedTowerFloors.length <= 5 && completedTowerFloors.every(item => item.safe)
            : towerResult === 'tower-result-summit'
              ? completedTowerFloors.length === 6 && completedTowerFloors.every(item => item.safe)
              : towerResult === 'tower-result-hazard'
                ? completedTowerFloors.length >= 1 && completedTowerFloors.at(-1)?.safe === false && completedTowerFloors.slice(0,-1).every(item => item.safe)
                : (() => { const banked = Number(towerResult.slice('tower-result-bank-'.length)); return banked === completedTowerFloors.length && banked >= 1 && banked <= 5 && completedTowerFloors.every(item => item.safe); })();
          const towerBranch = branchKeys.includes('act2-branch-cabinets');
          const chanceBranch = branchKeys.includes('act2-branch-chance');
          const clerkBranch = branchKeys.includes('act2-branch-clerk');
          const generatedGraph = getRunExpeditionGraph(candidate);
          const crapsOpened = snapshot.history.includes('act2-open-craps');
          const crapsRollKeys = snapshot.history.filter(key => /^craps-roll-(?:[1-9]|1\d|20)-[1-6]-[1-6]$/.test(key));
          const crapsPointKeys = snapshot.history.filter(key => /^craps-point-(4|5|6|8|9|10)$/.test(key));
          const crapsResults = snapshot.history.filter(key => CRAPS_RESULTS.includes(key));
          const crapsOpenActions = candidate.actionLog.filter(item => item.action === 'run-craps-open');
          const crapsPlayActions = candidate.actionLog.filter(item => item.action === 'run-craps-play');
          const crapsRollValues = crapsRollKeys.map(key => {
            const match = key.match(/^craps-roll-(\d{1,2})-([1-6])-([1-6])$/);
            return match ? { roll:Number(match[1]), sum:Number(match[2])+Number(match[3]) } : null;
          }).sort((a,b)=>a.roll-b.roll);
          const crapsResultName = crapsResults[0]?.slice('craps-result-'.length) || null;
          const crapsPointValue = crapsPointKeys.length ? Number(crapsPointKeys[0].slice('craps-point-'.length)) : null;
          const bingoOpened = snapshot.history.includes('act2-open-bingo');
          const bingoCardKeys = snapshot.history.filter(key => /^bingo-card-(?:[0-9a-z]{2}){24}$/.test(key));
          const bingoCallKeys = snapshot.history.filter(key => /^bingo-calls-(?:[0-9a-z]{2}){1,35}$/.test(key));
          const bingoResults = snapshot.history.filter(key => key === 'bingo-result-win' || key === 'bingo-result-miss');
          const bingoOpenActions = candidate.actionLog.map((entry,index)=>({entry,index})).filter(item => item.entry.action === 'run-bingo-open');
          const bingoCallActions = candidate.actionLog.map((entry,index)=>({entry,index})).filter(item => item.entry.action === 'run-bingo-call');
          const bingoCard = bingoCardFromHistory(snapshot.history);
          const bingoCalls = bingoCallsFromHistory(snapshot.history);
          const bingoShapeValid = bingoResults.length === 0 && (bingoOpened ?
            bingoCardKeys.length === 1 && bingoCallKeys.length <= 1 && !!bingoCard && !!bingoCalls && bingoCalls.length === bingoCallActions.length &&
            bingoCalls.length < BINGO_MAX_CALLS && !bingoHasLine(bingoCard,bingoCalls) && bingoOpenActions.length === 1 &&
            bingoOpenActions[0].entry?.step === 'archive' && bingoOpenActions[0].entry?.value === '' && bingoOpenActions[0].index > candidate.actionLog.findIndex(item => item.action === 'run-archive-branch' && item.value === 'chance') &&
            bingoCallActions.every(item => item.entry?.step === 'archive' && item.entry?.value === '' && item.index > bingoOpenActions[0].index) &&
            bingoCallActions.every((item,index) => index === 0 || item.index > bingoCallActions[index-1].index) &&
            (graphForTower?.version >= 5 && generatedGraph?.chanceOptions.includes('bingo')) :
            bingoCardKeys.length === 0 && bingoCallKeys.length === 0 && bingoOpenActions.length === 0 && bingoCallActions.length === 0);
          const crapsShapeValid = crapsResults.length <= 1 && crapsPointKeys.length <= 1 &&
            (crapsOpened ? crapsOpenActions.length === 1 && crapsOpenActions[0].value === '' : crapsOpenActions.length === 0) &&
            (crapsPlayActions.length === 0 || (crapsPlayActions.length === 1 && crapsPlayActions[0].value === '' && crapsOpened)) &&
            (crapsRollValues.length === 0 ? !crapsResults.length && !crapsPointKeys.length && crapsPlayActions.length === 0 :
              crapsRollValues.length === crapsRollKeys.length && crapsRollValues.length <= CRAPS_MAX_ROLLS && crapsRollValues.every((item,index)=>item.roll===index+1)) &&
            (crapsResults.length === 0 ? crapsPlayActions.length === 0 && crapsRollValues.length === 0 :
              crapsPlayActions.length === 1 && crapsOpened && (() => {
                const sums = crapsRollValues.map(item=>item.sum);
                const first = sums[0];
                const pointSet = [4,5,6,8,9,10].includes(first);
                if (crapsResultName === 'natural-win') return sums.length === 1 && (first===7 || first===11) && crapsPointKeys.length===0;
                if (crapsResultName === 'craps-loss') return sums.length === 1 && [2,3,12].includes(first) && crapsPointKeys.length===0;
                if (!pointSet || crapsPointKeys.length!==1 || crapsPointValue!==first) return false;
                const terminal = sums.slice(1).some(sum=>sum===first || sum===7);
                if (crapsResultName === 'point-win') return sums.length>=2 && sums.at(-1)===first && !sums.slice(1,-1).some(sum=>sum===7 || sum===first);
                if (crapsResultName === 'seven-out') return sums.length>=2 && sums.at(-1)===7 && !sums.slice(1,-1).some(sum=>sum===7 || sum===first);
                if (crapsResultName === 'cap-push') return sums.length===CRAPS_MAX_ROLLS && !terminal;
                return false;
              })());
          const hasLift = snapshot.history.some(key => key.startsWith('lift-result-'));
          const liftTargets = snapshot.history.filter(key => /^lift-target-(short|long)$/.test(key));
          const liftFloors = snapshot.history.filter(key => /^lift-floor-[12]-(safe|hazard)$/.test(key));
          const liftResults = snapshot.history.filter(key => /^lift-result-(short|long)-(safe|hazard)$/.test(key));
          const liftShapeValid = liftTargets.length === (hasLift ? 1 : 0) && liftResults.length === (hasLift ? 1 : 0) &&
            (hasLift ? (() => {
              const target = liftTargets[0].endsWith('long') ? 'long' : 'short';
              const expectedFloors = target === 'long' ? 2 : 1;
              const floorRecords = [1,2].filter(floor => liftFloors.some(key => key.startsWith(`lift-floor-${floor}-`)));
              const anyHazard = liftFloors.some(key => key.endsWith('-hazard'));
              return floorRecords.length === expectedFloors && liftFloors.length === expectedFloors &&
                liftResults[0] === `lift-result-${target}-${anyHazard ? 'hazard' : 'safe'}` &&
                liftFloors.every((key, index) => Number(key.match(/^lift-floor-([12])-/)[1]) === index + 1);
            })() : liftFloors.length === 0);
          const towerOpened = snapshot.history.includes('act2-open-tower');
          const laneDashOpened = snapshot.history.includes('act2-open-lane-dash');
          const laneDashRecords = snapshot.history.filter(key => /^lane-dash-lane-[1-6]-(safe|hazard)$/.test(key));
          const laneDashResults = snapshot.history.filter(key => key === 'lane-dash-result-summit' || /^lane-dash-result-hazard-[1-6]$/.test(key) || /^lane-dash-result-bank-[1-5]$/.test(key));
          const laneDashFloors = Array.from({length:6}, (_, index) => {
            const entries = laneDashRecords.filter(key => key.startsWith(`lane-dash-lane-${index + 1}-`));
            return { lane:index + 1, outcome:entries.length === 1 ? entries[0].split('-').at(-1) : null, count:entries.length };
          });
          const laneDashCompleted = laneDashFloors.filter(item => item.count === 1);
          const laneDashShapeValid = laneDashFloors.every(item => item.count <= 1) &&
            laneDashCompleted.every((item, index) => item.lane === index + 1) &&
            (laneDashResults.length === 0 ? laneDashCompleted.length <= 5 && laneDashCompleted.every(item => item.outcome === 'safe') :
              laneDashResults.length === 1 && (laneDashResults[0] === 'lane-dash-result-summit' ? laneDashCompleted.length === 6 && laneDashCompleted.every(item => item.outcome === 'safe') :
                laneDashResults[0].startsWith('lane-dash-result-hazard-') ? (() => { const lane = Number(laneDashResults[0].slice('lane-dash-result-hazard-'.length)); return laneDashCompleted.length === lane && laneDashCompleted.at(-1)?.outcome === 'hazard' && laneDashCompleted.slice(0,-1).every(item => item.outcome === 'safe'); })() :
                  (() => { const lane = Number(laneDashResults[0].slice('lane-dash-result-bank-'.length)); return laneDashCompleted.length === lane && lane >= 1 && lane <= 5 && laneDashCompleted.every(item => item.outcome === 'safe'); })()));
          const diceOpened = snapshot.history.includes('act2-open-dice');
          const towerRecordsExist = towerSafe.length > 0 || towerTrap.length > 0 || towerPick.length > 0 || towerResults.length > 0;
          const laneDashRecordsExist = laneDashRecords.length > 0 || laneDashResults.length > 0;
          const plinkoPegRecords = snapshot.history.filter(key => /^plinko-peg-[1-6]-(left|right)$/.test(key));
          const plinkoResults = snapshot.history.filter(key => /^plinko-result-slot-[0-6]$/.test(key));
          const plinkoShapeValid = plinkoPegRecords.length === 0 && plinkoResults.length === 0 ||
            (plinkoPegRecords.length === 6 && plinkoResults.length === 1 &&
              Array.from({ length: 6 }, (_, index) => plinkoPegRecords.filter(key => key.startsWith(`plinko-peg-${index + 1}-`)).length).every(count => count === 1) &&
              Number(plinkoResults[0].slice('plinko-result-slot-'.length)) === plinkoPegRecords.filter(key => key.endsWith('-right')).length);
          const coinTossCalls = snapshot.history.filter(key => key === 'coin-toss-call-heads' || key === 'coin-toss-call-tails');
          const coinTossResults = snapshot.history.filter(key => key === 'coin-toss-result-heads' || key === 'coin-toss-result-tails');
          const coinTossShapeValid = coinTossCalls.length === 0 && coinTossResults.length === 0 ||
            (coinTossCalls.length === 1 && coinTossResults.length === 1);
          const coinTossCall = coinTossCalls[0]?.slice('coin-toss-call-'.length) || null;
          const coinTossResult = coinTossResults[0]?.slice('coin-toss-result-'.length) || null;
          if ((laneDashOpened || laneDashRecordsExist) && ((graphForTower?.version ?? 1) < 2 || !towerBranch || !laneDashShapeValid || towerOpened || towerRecordsExist || hasLift) ||
            (laneDashRecordsExist && !laneDashOpened) || (laneDashOpened && !laneDashShapeValid) ||
            (plinkoPegRecords.length || plinkoResults.length) && (snapshot.step === 'archive' || (graphForTower?.version ?? 1) < 2 || !towerBranch || !plinkoShapeValid || snapshot.history.includes('act2-open-tower') || laneDashOpened || laneDashRecordsExist || hasLift) ||
            (plinkoPegRecords.length === 0) !== (plinkoResults.length === 0) ||
            !coinTossShapeValid || ((coinTossCalls.length || coinTossResults.length) && (snapshot.step === 'archive' || (graphForTower?.version ?? 1) < 2 || !towerBranch || coinTossCall == null || coinTossResult == null || snapshot.history.includes('act2-open-tower') || laneDashOpened || laneDashRecordsExist || hasLift || plinkoPegRecords.length || plinkoResults.length))) return false;
          const hasParcel = snapshot.history.includes('parcel-drop-completed');
          const fortuneResults = snapshot.history.filter(key => /^fortune-wheel-result-(clerk-favour|archive-stamp|quiet-corridor|loose-ticket|misfiled-signal|blank-reading)$/.test(key));
          const limboBands = snapshot.history.filter(key => /^limbo-band-(wide|balanced|narrow)$/.test(key));
          const limboSignals = snapshot.history.filter(key => /^limbo-signal-[1-9]$/.test(key));
          const limboOutcomes = snapshot.history.filter(key => key === 'limbo-hit' || key === 'limbo-miss');
          const limboShapeValid = limboBands.length <= 1 &&
            (limboBands.length === 1 ? limboSignals.length === 1 && limboOutcomes.length === 1 : limboSignals.length === 0 && limboOutcomes.length === 0) &&
            (limboBands.length === 1 ? (() => {
              const band = LIMBO_BY_ID.get(limboBands[0].replace('limbo-band-', ''));
              const signal = Number(limboSignals[0]?.split('-').at(-1));
              const hit = signal >= band.min && signal <= band.max;
              return limboOutcomes[0] === (hit ? 'limbo-hit' : 'limbo-miss');
            })() : true);
          const chanceSelections = Number(diceOpened) + Number(hasParcel) + fortuneResults.length + limboBands.length + Number(crapsOpened) + Number(bingoOpened);
          const diceTargets = snapshot.history.filter(key => /^echo-dice-target-(low|seven|high)$/.test(key));
          const diceSums = snapshot.history.filter(key => /^echo-dice-sum-(?:[2-9]|1[0-2])$/.test(key));
          const diceResolved = snapshot.history.includes('echo-dice-hit') || snapshot.history.includes('echo-dice-miss');
          // Every resolved chance instrument immediately advances to the Floor Plan.
          // A snapshot still claiming the archive step may only contain an unopened
          // instrument or the explicitly opened-but-unresolved dice table.
          const chanceResolvedInArchive = hasParcel || fortuneResults.length > 0 || limboBands.length > 0 || diceResolved || crapsResults.length > 0 || bingoResults.length > 0;
          const diceShapeValid = diceTargets.length <= 1 && diceSums.length <= 1 &&
            (diceResolved ? diceTargets.length === 1 && diceSums.length === 1 : diceSums.length === 0 && !snapshot.history.includes('echo-dice-hit') && !snapshot.history.includes('echo-dice-miss')) &&
            (!diceTargets.length || (diceOpened || !chanceBranch) && !hasParcel);
          const sequenceCards=snapshot.history.filter(key=>/^sequence-clerk-card-(?:[2-9]|10|J|Q|K|A)-(?:clubs|diamonds|hearts|spades)$/.test(key));
          const sequenceHits=snapshot.history.filter(key=>/^sequence-clerk-hit-[1-5]$/.test(key));
          const sequenceMisses=snapshot.history.filter(key=>/^sequence-clerk-miss-[1-5]$/.test(key));
          const sequenceResults=snapshot.history.filter(key=>['sequence-clerk-banked','sequence-clerk-summit','sequence-clerk-busted'].includes(key));
          const sequenceOpened=snapshot.history.includes('sequence-clerk-open');
          const sequenceValid=sequenceCards.length===new Set(sequenceCards).size && sequenceResults.length<=1 && sequenceHits.length<=5 && sequenceMisses.length<=1 &&
            (sequenceOpened ? sequenceCards.length===1+candidate.actionLog.filter(item=>item.action==='run-sequence-clerk-guess').length : sequenceCards.length===0) &&
            (!sequenceOpened || (snapshot.sequenceOpen===true && snapshot.branch==='cabinets' && graphForTower?.version>=3)) &&
            (sequenceOpened || (snapshot.sequenceOpen===false && sequenceHits.length===0 && sequenceMisses.length===0 && sequenceResults.length===0));
          if (branchKeys.length > 1 || (generatedGraph && branchKeys.some(key => !generatedGraph.branchOptions.includes(key.replace('act2-branch-','')))) ||
            (generatedGraph && snapshot.route?.length && !generatedGraph.routeOptions.includes(snapshot.route[0])) ||
            (generatedGraph && (hasParcel || fortuneResults.length || limboBands.length || diceOpened || crapsOpened) && !generatedGraph.branchOptions.includes('chance')) ||
            (crapsOpened && ((generatedGraph?.version ?? 1) < 4 || !generatedGraph.chanceOptions.includes('craps') || !crapsShapeValid)) ||
            (bingoOpened && (!chanceBranch || (generatedGraph?.version ?? 1) < 5 || !generatedGraph.chanceOptions.includes('bingo') || !bingoShapeValid)) ||
            (!bingoOpened && !bingoShapeValid) ||
            (!crapsOpened && (crapsRollKeys.length || crapsPointKeys.length || crapsResults.length || crapsOpenActions.length || crapsPlayActions.length)) ||
            (generatedGraph && (towerOpened || towerRecordsExist || hasLift || laneDashOpened || laneDashRecordsExist || plinkoPegRecords.length || plinkoResults.length) && !generatedGraph.branchOptions.includes('cabinets')) ||
            (generatedGraph && (snapshot.history.includes('archive-correct') || snapshot.history.includes('archive-misdirection')) && !generatedGraph.branchOptions.includes('clerk')) ||
            hazardRecords.length !== towerPick.length || towerPick.length > towerMaxFloors || !floorRecordsValid ||
            (towerPick.some(key => Number(key.match(/^tower-floor-(\d+)-pick-/)[1]) > 0) && !towerPick.some(key => key.startsWith('tower-floor-0-')) ) ||
            (towerResults.length > 0 && (snapshot.step === 'archive' || towerResults.length > 1 || !towerOutcomeValid)) ||
            (towerResults.length === 0 && !towerOutcomeValid) ||
            (towerResults.some(key => key === 'tower-result-hazard' || key === 'tower-result-summit') && towerResults.some(key => key.startsWith('tower-result-bank-'))) ||
            (towerRecordsExist && (!towerOpened || !towerBranch || hasLift || laneDashOpened || laneDashRecordsExist)) || (towerOpened && !towerBranch) ||
            (towerOpened && hasLift) || (laneDashOpened && (towerOpened || hasLift || plinkoPegRecords.length || plinkoResults.length)) ||
            (plinkoResults.length && (towerOpened || towerRecordsExist || hasLift || laneDashOpened || laneDashRecordsExist)) || (snapshot.history.includes('act2-open-dice') && !chanceBranch) ||
            (hasLift && (!towerBranch || !liftShapeValid || towerOpened)) || (!hasLift && !liftShapeValid) ||
            (diceOpened && !chanceBranch) || (chanceSelections > 1) || chanceResolvedInArchive ||
            (chanceSelections > 0 && branchKeys.length > 0 && !chanceBranch) ||
            (fortuneResults.length > 1) || !limboShapeValid ||
            !diceShapeValid || !sequenceValid || !crapsShapeValid || !bingoShapeValid) return false;
          const state = definition.getState(candidate);
          if (snapshot.branch !== state.branch || snapshot.towerFloor !== state.towerFloor || snapshot.towerMaxFloors !== state.towerMaxFloors || snapshot.towerOpen !== state.towerOpen || (snapshot.laneDashFloor ?? 0) !== state.laneDashFloor || (snapshot.laneDashOpen ?? false) !== state.laneDashOpen || (snapshot.laneDashResult ?? null) !== state.laneDashResult || JSON.stringify(snapshot.plinkoPath ?? [null,null,null,null,null,null]) !== JSON.stringify(state.plinkoPath) || (snapshot.plinkoResult ?? null) !== state.plinkoResult || (snapshot.coinTossCall ?? null) !== state.coinTossCall || (snapshot.coinTossResult ?? null) !== state.coinTossResult || (snapshot.crapsOpen ?? false) !== state.crapsOpen || JSON.stringify(snapshot.crapsRolls ?? []) !== JSON.stringify(state.crapsRolls) || (snapshot.crapsPoint ?? null) !== state.crapsPoint || (snapshot.crapsResult ?? null) !== state.crapsResult || (snapshot.bingoOpen ?? false) !== state.bingoOpen || JSON.stringify(snapshot.bingoCard ?? null) !== JSON.stringify(state.bingoCard) || JSON.stringify(snapshot.bingoCalls ?? []) !== JSON.stringify(state.bingoCalls) || (snapshot.bingoResult ?? null) !== state.bingoResult || (snapshot.sequenceOpen ?? false) !== state.sequenceOpen || JSON.stringify(snapshot.sequenceCards ?? []) !== JSON.stringify(state.sequenceCards) || (snapshot.sequenceHits ?? 0) !== state.sequenceHits || (snapshot.sequenceOutcome ?? null) !== state.sequenceOutcome || snapshot.diceOpen !== state.diceOpen || snapshot.fortuneWheel !== state.fortuneWheel || snapshot.limboBand !== state.limboBand || snapshot.limboSignal !== state.limboSignal) return false;
        } else if (adapterId === 'composite-boss') {
          if (!['', 'left', 'centre', 'right'].includes(snapshot.door) || !['door', 'bankroll', 'dealer-hand', 'key-cabinet'].includes(snapshot.phase) || (snapshot.phase === 'door') !== (snapshot.door === '') || !Array.isArray(snapshot.revealedTiles) || snapshot.revealedTiles.length > 4 || new Set(snapshot.revealedTiles).size !== snapshot.revealedTiles.length || !snapshot.revealedTiles.every(v => integer(v, 0, 3)) || !boundedCards(snapshot.playerCards) || !boundedCards(snapshot.dealerCards) || !integer(snapshot.safeTile, 0, 3) || typeof snapshot.keyFound !== 'boolean') return false;
          candidate.bossDoor = snapshot.door; candidate.revealedTiles = [...snapshot.revealedTiles];
          candidate.cards = [...snapshot.playerCards]; candidate.dealerCards = [...snapshot.dealerCards];
          candidate.bossSafeTile = snapshot.safeTile; candidate.bossKeyFound = snapshot.keyFound;
          const expected = definition.getState(candidate);
          if (!validateBankrollActionSequence(candidate) || snapshot.phase !== expected.phase || JSON.stringify(snapshot.bankroll ?? null) !== JSON.stringify(expected.bankroll ?? null)) return false;
        }
        Object.assign(run, candidate);
        return true;
      },
      getAccessibilitySummary(run = currentRun) { return ensureActive() && plain(run) ? definition.summary(run) : 'This encounter is inactive.'; },
      teardown() { active = false; }
    };
    return api;
  }

  function isContractObjectiveComplete(run) {
    if (!plain(run) || !['recover-record','map-unbuilt-floor','return-house-key'].includes(run.contractId)) return false;
    const evidence = Array.isArray(run.evidenceIds) ? run.evidenceIds : [];
    const route = Array.isArray(run.route) ? run.route : [];
    if (run.contractId === 'recover-record') return evidence.includes('case:missing-minute');
    if (run.contractId === 'map-unbuilt-floor') return route.includes('unlisted') && evidence.includes('floor-plan:58');
    return run.status === 'completed' && evidence.includes('boss:house-key');
  }

  function replayExpeditionRecord(record) {
    const fail = reason => ({ ok: false, matchesFinalState: false, reason, run: null });
    if (!plain(record) || record.format !== 'curioid-spark-palace-run-record' || record.formatVersion !== 1) return fail('This is not a supported Spark Palace run record.');
    if (![1, API_VERSION].includes(record.rulesetVersion)) return fail('This record was created with a different Palace ruleset version.');
    if (!plain(record.replay) || record.replay.available !== true) return fail('This older run does not contain replay data.');
    const replayRecord = record.replay;
    if (!integer(replayRecord.initialSeed, 1, 0xffffffff) || !['recover-record','map-unbuilt-floor','return-house-key'].includes(replayRecord.contractId) || !ALLOWED_RELICS.has(replayRecord.keepsakeId)) return fail('The replay header is invalid.');
    if (!Array.isArray(replayRecord.actions) || replayRecord.actions.length > 64 || !plain(record.finalState)) return fail('The action list or final receipt is invalid.');
    const graphVersion = replayRecord.routeGraphVersion === undefined
      ? (replayRecord.generatedGraph?.version ?? 1)
      : replayRecord.routeGraphVersion;
    if (![1, 2, 3, 4, 5, 6, 7, 8].includes(graphVersion) || (graphVersion >= 3 && record.rulesetVersion < 2)) return fail('This record uses an unsupported route graph version.');
    const expectedGraph = generateExpeditionGraph(replayRecord.initialSeed, replayRecord.keepsakeId, graphVersion);
    if (!expectedGraph || !plain(replayRecord.generatedGraph) || JSON.stringify(expectedGraph) !== JSON.stringify(replayRecord.generatedGraph)) return fail('The generated route graph does not match the recorded seed.');

    const run = {
      schemaVersion: 1, runId: `replay-${replayRecord.initialSeed}`, mode: 'practice', status: 'active', step: 'route',
      contractId: replayRecord.contractId, keepsakeId: replayRecord.keepsakeId,
      seed: replayRecord.initialSeed, initialSeed: replayRecord.initialSeed, routeGraphVersion: graphVersion, actionLog: [],
      revision: 1, createdAt: 1, updatedAt: 1, actIndex: 0, stepIndex: 0,
      runChits: 12, stability: 3, maxStability: 3,
      relicIds: [replayRecord.keepsakeId], evidenceIds: [], route: [], history: [],
      cards: [], dealerCards: [], mineTiles: [], revealedTiles: [], bossDoor: '',
      bossCorrectDoor: 'left', bossSafeTile: 0, bossKeyFound: false, completedAt: null
    };
    try {
      run.mineTiles = randomUniqueIndices(9, 2, max => random(run, max));
      run.bossSafeTile = random(run, 4);
      for (let index = 0; index < replayRecord.actions.length; index += 1) {
        const entry = replayRecord.actions[index];
        if (!plain(entry) || Object.keys(entry).some(key => !['step','action','value'].includes(key)) || Object.keys(entry).length !== 3 || entry.step !== run.step || typeof entry.action !== 'string' || entry.action.length > 40 || typeof entry.value !== 'string' || entry.value.length > 32 || run.status !== 'active') return fail(`Choice ${index + 1} is malformed or out of sequence.`);
        const { action, value } = entry;
        if (action === 'run-abandon') {
          if (value !== '') return fail(`Choice ${index + 1} has an invalid abandon value.`);
          run.status = 'abandoned'; run.step = 'receipt'; run.stepIndex = 6; run.completedAt = 1;
          pushHistory(run, 'run-abandoned');
        } else if (run.step === 'repair') {
          if (action === 'run-repair' && ['stability','chits'].includes(value)) {
            if (value === 'stability') run.stability = Math.min(3, run.stability + 1);
            else run.runChits += 5;
            pushHistory(run, `repair-${value}`);
          } else if (action === 'run-relic' && ALLOWED_RELICS.has(value) && !run.relicIds.includes(value) && run.relicIds.length < 4 && expectedGraph.relicOptions.includes(value)) {
            run.relicIds.push(value);
            pushHistory(run, `relic-${value}`);
          } else return fail(`Choice ${index + 1} is not available at the Service Desk.`);
          run.revealedTiles = [];
          run.bossDoor = '';
          run.bossKeyFound = false;
          enterStep(run, 'boss', 5);
        } else {
          const adapterId = run.step === 'route' ? 'roulette-route' : run.step === 'blackjack' ? 'blackjack' : run.step === 'archive' ? 'archive-cabinets' : run.step === 'mines' ? 'mines' : run.step === 'boss' ? 'composite-boss' : null;
          if (!adapterId) return fail(`Choice ${index + 1} refers to an unsupported encounter.`);
          const adapter = mount(adapterId, null, { run });
          try {
            if (!adapter.validateAction(run, action, value)) return fail(`Choice ${index + 1} is not legal in the recorded encounter.`);
            const result = adapter.applyAction(run, action, value);
            if (!result?.accepted) return fail(`Choice ${index + 1} was not accepted by its encounter.`);
          } finally { try { adapter.teardown(); } catch (_) {} }
        }
        run.actionLog.push({ step: entry.step, action, value });
        run.revision += 1;
        run.updatedAt = run.revision;
      }
    } catch (_) {
      return fail('The replay could not be reconstructed safely.');
    }

    const keys = ['contractId','keepsakeId','status','step','stepIndex','actIndex','seed','initialSeed','runChits','stability','relicIds','evidenceIds','route','history','cards','dealerCards','mineTiles','revealedTiles','bossDoor','bossCorrectDoor','bossSafeTile','bossKeyFound','revision','actionLog'];
    if (Object.prototype.hasOwnProperty.call(record.finalState, 'routeGraphVersion')) keys.push('routeGraphVersion');
    const expectedState = Object.fromEntries(keys.map(key => [key, record.finalState[key]]));
    const replayedState = Object.fromEntries(keys.map(key => [key, run[key]]));
    const matchesFinalState = keys.every(key => JSON.stringify(expectedState[key]) === JSON.stringify(replayedState[key]));
    return {
      ok: true, matchesFinalState,
      reason: matchesFinalState ? 'The recorded seed and choices reproduce the final receipt exactly.' : 'The choices replay, but the reproduced state does not match the exported final receipt.',
      run
    };
  }

  const api = Object.freeze({
    version: API_VERSION,
    generateExpeditionGraph,
    validateExpeditionGraph,
    getBankrollState,
    bankrollPrizes: BANKROLL_PRIZES,
    isContractObjectiveComplete,
    isAllowedRunHistoryKey: allowedRunHistoryKey,
    isValidRunHistory: validRunHistory,
    isValidRunActionLog: validRunActionLog,
    replayExpeditionRecord,
    adapterIds: Object.freeze(Object.keys(definitions)),
    relicSynergies: getRelicSynergies,
    relicDefinitions: Object.freeze([
      Object.freeze({ id:'unfinished-map', title:'Unfinished Map' }), Object.freeze({ id:'soft-landing', title:'Soft Landing' }),
      Object.freeze({ id:'quiet-bell', title:'Quiet Bell' }), Object.freeze({ id:'clerks-pencil', title:"The Clerk's Pencil" }),
      Object.freeze({ id:'two-column-ledger', title:'Two-Column Ledger' }), Object.freeze({ id:'carbon-copy', title:'Carbon Copy' }), Object.freeze({ id:'mirror-token', title:'Mirror Token' })
    ]),
    diceOdds: Object.freeze({ low:'15 / 36 · 41.67%', seven:'6 / 36 · 16.67%', high:'15 / 36 · 41.67%' }),
    parcelBucketOdds: Object.freeze(['1 / 32','5 / 32','10 / 32','10 / 32','5 / 32','1 / 32']),
    liftOdds: Object.freeze({ short: '5 / 6 · 83.33% safe', long: '25 / 36 · 69.44% safe' }),
    vaultOdds: Object.freeze({ each: '1 / 3 · 33.33%', both: '1 / 9 · 11.11%' }),
    towerOdds: Object.freeze({ eachFloor: '2 / 3 · 66.67%', summit: '64 / 729 · 8.78%', floorRewards: Object.freeze([2,4,6,8,10,12]), summitBonus: 8 }),
    towerLegacyOdds: Object.freeze({ eachFloor: '1 / 3 · 33.33%', summit: '1 / 729 · 0.1372%' }),
    towerLegacyOdds: Object.freeze({ eachFloor: '1 / 3 · 33.33%', summit: '1 / 729 · 0.1372%' }),
    laneDashOdds: Object.freeze({ stake: LANE_DASH_STAKE, lanes: LANE_DASH_LANES, safeEachLane: '72 / 100 · 72%', hazardEachLane: '28 / 100 · 28%', summit: '13.9314%', multipliers: Object.freeze(Array.from({ length: 6 }, (_, index) => laneDashMultiplier(index + 1))), payouts: Object.freeze(Array.from({ length: 6 }, (_, index) => laneDashPayout(index + 1))) }),
    plinkoOdds: Object.freeze({ stake: PLINKO_STAKE, rows: 6, pathCount: 64, multipliers: PLINKO_MULTIPLIERS, pathCounts: PLINKO_PATH_COUNTS, probabilities: Object.freeze(['1.5625%', '9.375%', '23.4375%', '31.25%', '23.4375%', '9.375%', '1.5625%']), payouts: PLINKO_PAYOUTS, expectedPayout: 2.9375, expectedReturn: '97.92%', houseEdge: '2.08%' }),
    coinTossOdds: Object.freeze({ stake: COIN_TOSS_STAKE, payout: COIN_TOSS_PAYOUT, chance: '1 / 2 · 50%', expectedReturn: '95%', multiplier: '1.90×' }),
    bingoRules: Object.freeze({ stake:BINGO_STAKE, maxCalls:BINGO_MAX_CALLS, payout:BINGO_PAYOUT, multiplier:'3.50×', winProbability:0.27192783277238025, winChance:'27.1928%', theoreticalReturn:'95.1747% before rounding' }),
    crapsRules: Object.freeze({ stake:CRAPS_STAKE, maxRolls:CRAPS_MAX_ROLLS, comeOutNatural:'7 or 11 · wins', comeOutLoss:'2, 3 or 12 · loses', pointNumbers:Object.freeze([4,5,6,8,9,10]), pointBeforeSeven:Object.freeze({4:'1 / 3',5:'2 / 5',6:'5 / 11',8:'5 / 11',9:'2 / 5',10:'1 / 3'}), winPayout:CRAPS_STAKE*2, consolation:1, stabilityCost:1, standardPassLineReturn:'98.59% standard Pass Line return before the cap', chitExpectedReturn:'111.28% Chit-only expected return before Stability costs and rounding', theoreticalReturn:'111.28% Chit-only expected return before Stability costs and rounding' }),
    sequenceClerkRules: Object.freeze({ stake: SEQUENCE_CLERK_STAKE, maxGuesses: SEQUENCE_CLERK_MAX_GUESSES, maxPayout: SEQUENCE_CLERK_MAX_PAYOUT, correctCallTargetReturn: '95%', ranks: SEQUENCE_RANKS, suits: SEQUENCE_SUITS, odds: sequenceClerkOdds }),
    fortuneWheelSegments: FORTUNE_WHEEL_SEGMENTS,
    fortuneWheelSectorCount: FORTUNE_WHEEL_DRAW.length,
    limboBands: LIMBO_BANDS,
    mount,
    cardTotal,
    roulettePocketOrder: ROULETTE_ORDER,
    rouletteGoldPockets: ROULETTE_GOLD,
    classifyRoulettePocket: rouletteColor,
    minesSafeProbability,
    minesNextSafeProbability,
    getMineModifier,
    randomUniqueIndices,
    randomInt(run, max) { if (!plain(run) || !integer(run.seed, 1, 0xffffffff)) throw new TypeError('Run seed is invalid.'); return random(run, max); },
    getRouteWheelOutcome,
    routeWheelRules: ROUTE_WHEEL_RULES,
    routeWheelSegments: ROUTE_SEGMENTS
  });

  if (typeof window !== 'undefined') window.CurioidPalaceRunAdapters = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
