/* DUO District Dash: a purpose-built two-player property race with fast market close and wheel squares. */
(function (global) {
  'use strict';

  const TRACK_SIZE = 20;
  const MAX_ROUNDS = 8;
  const SCORE_TO_WIN = 10;
  const PLAYER_IDS = Object.freeze([1, 2]);
  const GROUPS = Object.freeze([
    Object.freeze({ id:'harbor', name:'Harbor', color:'#56c8dc' }),
    Object.freeze({ id:'neon', name:'Neon Row', color:'#bb8cff' }),
    Object.freeze({ id:'garden', name:'Garden Quarter', color:'#62d7a4' }),
    Object.freeze({ id:'tech', name:'Tech Heights', color:'#f2bd66' }),
    Object.freeze({ id:'old-town', name:'Old Town', color:'#f18baa' })
  ]);
  const PROPERTIES = Object.freeze([
    Object.freeze({ id:'harbor-house', name:'Harbor House', group:'harbor', position:1, price:3, rent:2 }),
    Object.freeze({ id:'harbor-market', name:'Pier Market', group:'harbor', position:2, price:4, rent:2 }),
    Object.freeze({ id:'neon-studio', name:'Neon Studio', group:'neon', position:4, price:4, rent:2 }),
    Object.freeze({ id:'neon-arcade', name:'Pixel Arcade', group:'neon', position:5, price:5, rent:3 }),
    Object.freeze({ id:'garden-loft', name:'Garden Loft', group:'garden', position:7, price:4, rent:2 }),
    Object.freeze({ id:'garden-cafe', name:'Glasshouse Café', group:'garden', position:8, price:5, rent:3 }),
    Object.freeze({ id:'tech-labs', name:'Tech Labs', group:'tech', position:11, price:5, rent:3 }),
    Object.freeze({ id:'tech-tower', name:'Signal Tower', group:'tech', position:12, price:6, rent:3 }),
    Object.freeze({ id:'old-town-bookshop', name:'Bookshop Row', group:'old-town', position:14, price:3, rent:2 }),
    Object.freeze({ id:'old-town-theatre', name:'Lantern Theatre', group:'old-town', position:15, price:4, rent:2 })
  ]);
  const PROPERTY_BY_ID = new Map(PROPERTIES.map(item => [item.id, item]));
  const PROPERTY_BY_POSITION = new Map(PROPERTIES.map(item => [item.position, item]));
  const WHEEL = Object.freeze([
    Object.freeze({ name:'City Grant', detail:'The city pays you 4 coins.', positive:true }),
    Object.freeze({ name:'Market Rally', detail:'Gain 2 coins and 1 prestige.', positive:true }),
    Object.freeze({ name:'Renovation Voucher', detail:'Free upgrade on your best property, or 3 coins.', positive:true }),
    Object.freeze({ name:'Dividend Day', detail:'Collect 3 coins.', positive:true }),
    Object.freeze({ name:'Tax Audit', detail:'Pay 3 coins to the city.', positive:false }),
    Object.freeze({ name:'Repair Bill', detail:'Maintenance costs 2 coins.', positive:false }),
    Object.freeze({ name:'Rival Windfall', detail:'Your rival collects 3 coins.', positive:false }),
    Object.freeze({ name:'Bad Press', detail:'Lose 1 prestige.', positive:false })
  ]);
  const WHEEL_POSITIONS = new Set([3, 9, 16]);
  const COORDINATES = Object.freeze([
    [0,0],[0,1],[0,2],[0,3],[0,4],[0,5],
    [1,5],[2,5],[3,5],[4,5],[5,5],
    [5,4],[5,3],[5,2],[5,1],[5,0],
    [4,0],[3,0],[2,0],[1,0]
  ]);
  const TILE_NAMES = Object.freeze({
    0:'Launchpad', 3:'Wheel', 6:'Metro Link', 9:'Wheel', 10:'Open Market',
    13:'City Hall', 16:'Wheel', 17:'Tax Office', 18:'Street Festival', 19:'Free Parking'
  });
  const clone = value => JSON.parse(JSON.stringify(value));
  const other = player => 3 - player;
  const exactKeys = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).sort().join(',') === keys.slice().sort().join(',');

  function nextRandom(state) {
    let x = (state + 0x6D2B79F5) >>> 0;
    let t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return { state:x, value:((t ^ (t >>> 14)) >>> 0) / 4294967296 };
  }
  function randomInt(state, max) {
    const next = nextRandom(state);
    return { state:next.state, value:Math.floor(next.value * max) };
  }
  function makeInitialState(seed = 1, firstPlayer = 1) {
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff || !PLAYER_IDS.includes(firstPlayer)) return null;
    const safeSeed = (seed >>> 0) || 0xD157D45;
    return {
      version:1, seed:safeSeed, rngState:safeSeed, turn:firstPlayer, round:1, turnsCompleted:0, maxRounds:MAX_ROUNDS,
      positions:[0,0], cash:[12,12],
      properties:PROPERTIES.map(item => ({ id:item.id, owner:0, level:0 })),
      bonusPoints:[0,0], phase:'roll', pendingProperty:null, lastRoll:null, lastWheel:null,
      history:[], over:false, winner:null, reason:null, ply:0
    };
  }
  function propertyState(state, id) { return state.properties.find(item => item.id === id) || null; }
  function groupProperties(group) { return PROPERTIES.filter(item => item.group === group); }
  function ownsGroup(state, player, group) {
    return groupProperties(group).every(item => propertyState(state, item.id)?.owner === player);
  }
  function upgradeCost(property) { return property ? 3 + property.level : Infinity; }
  function rentValue(state, property) {
    const record = propertyState(state, property.id);
    if (!record || !record.owner) return 0;
    return property.rent + record.level * 2 + (ownsGroup(state, record.owner, property.group) ? 2 : 0);
  }
  function scoreBreakdown(state, player) {
    let plots = 0, sets = 0, upgrades = 0;
    for (const property of PROPERTIES) {
      const owned = propertyState(state, property.id);
      if (owned?.owner === player) {
        plots += 2;
        upgrades += owned.level;
      }
    }
    for (const group of GROUPS) if (ownsGroup(state, player, group.id)) sets += 2;
    return { plots, sets, upgrades, bonus:state.bonusPoints[player-1], total:plots+sets+upgrades+state.bonusPoints[player-1] };
  }
  function addHistory(state, message) {
    state.history.push(String(message).slice(0, 130));
    if (state.history.length > 10) state.history.shift();
  }
  function finalize(state, winner, reason) {
    state.over = true; state.winner = winner; state.reason = reason; state.phase = 'over'; state.pendingProperty = null;
  }
  function compareAtMarketClose(state) {
    const a = scoreBreakdown(state, 1), b = scoreBreakdown(state, 2);
    if (a.total !== b.total) return a.total > b.total ? 1 : 2;
    if (state.cash[0] !== state.cash[1]) return state.cash[0] > state.cash[1] ? 1 : 2;
    const propertyCount = player => state.properties.filter(item => item.owner === player).length;
    if (propertyCount(1) !== propertyCount(2)) return propertyCount(1) > propertyCount(2) ? 1 : 2;
    return 0;
  }
  function checkTarget(state) {
    for (const player of PLAYER_IDS) {
      if (scoreBreakdown(state, player).total >= SCORE_TO_WIN) {
        finalize(state, player, 'city-score');
        return true;
      }
    }
    return false;
  }
  function endTurn(state) {
    const player = state.turn;
    addHistory(state, 'Player ' + player + ' ends the turn.');
    state.pendingProperty = null;
    state.turnsCompleted++;
    if (state.turnsCompleted >= MAX_ROUNDS * 2) {
      finalize(state, compareAtMarketClose(state), 'market-close');
      return;
    }
    state.round = Math.min(MAX_ROUNDS, Math.floor(state.turnsCompleted / 2) + 1);
    state.turn = other(player);
    state.phase = 'roll';
  }
  function resolveLanding(state, player) {
    const position = state.positions[player - 1];
    const property = PROPERTY_BY_POSITION.get(position);
    if (property) {
      const record = propertyState(state, property.id);
      state.pendingProperty = property.id;
      if (!record.owner) {
        state.phase = 'buy';
        addHistory(state, 'Player ' + player + ' found ' + property.name + ' on the market.');
      } else if (record.owner === player) {
        state.phase = 'upgrade';
        addHistory(state, 'Player ' + player + ' visits their ' + property.name + '.');
      } else {
        const rent = rentValue(state, property);
        const paid = Math.min(state.cash[player-1], rent);
        state.cash[player-1] -= paid;
        state.cash[record.owner-1] += paid;
        addHistory(state, 'Player ' + player + ' pays ' + paid + ' rent to Player ' + record.owner + '.');
        state.phase = 'finish';
        state.pendingProperty = null;
      }
      return;
    }
    state.pendingProperty = null;
    if (WHEEL_POSITIONS.has(position)) {
      state.lastWheel = null;
      state.phase = 'wheel';
      addHistory(state, 'Player ' + player + ' landed on a chance wheel.');
    } else if (position === 10) {
      state.phase = 'market';
      addHistory(state, 'Player ' + player + ' visits the open market.');
    } else {
      const effects = {
        6: { cash:1, text:'Metro Link pays 1 coin.' },
        13:{ cash:2, text:'City Hall awards 2 coins.' },
        17:{ cash:-2, text:'The city tax costs 2 coins.' },
        18:{ bonus:1, text:'Street Festival adds 1 prestige.' },
        19:{ cash:1, text:'Free Parking finds 1 coin.' }
      };
      const effect = effects[position];
      if (effect) {
        state.cash[player-1] = Math.max(0, state.cash[player-1] + (effect.cash || 0));
        if (effect.bonus) state.bonusPoints[player-1] += effect.bonus;
        addHistory(state, 'Player ' + player + ': ' + effect.text);
      } else if (position === 0) {
        addHistory(state, 'Player ' + player + ' reaches the Launchpad.');
      }
      state.phase = 'finish';
    }
    checkTarget(state);
  }
  function exactAction(action) {
    if (!action || typeof action !== 'object' || Array.isArray(action) || typeof action.type !== 'string') return false;
    if (action.type === 'roll' || action.type === 'spin' || action.type === 'pass' || action.type === 'upgrade' || action.type === 'finish') {
      return exactKeys(action, ['type']);
    }
    if (action.type === 'buy') return exactKeys(action, ['type']) && action.type === 'buy';
    if (action.type === 'market-buy') return exactKeys(action, ['type','propertyId']) && typeof action.propertyId === 'string';
    return false;
  }
  function actionLegal(state, action, actor) {
    if (!validState(state) || state.over || actor !== state.turn || !exactAction(action)) return false;
    if (action.type === 'roll') return state.phase === 'roll';
    if (action.type === 'spin') return state.phase === 'wheel';
    if (action.type === 'pass') return state.phase === 'buy' || state.phase === 'market';
    if (action.type === 'buy') {
      const property = state.pendingProperty && PROPERTY_BY_ID.get(state.pendingProperty);
      return state.phase === 'buy' && !!property && propertyState(state, property.id)?.owner === 0 &&
        state.cash[actor-1] >= property.price;
    }
    if (action.type === 'market-buy') {
      const property = PROPERTY_BY_ID.get(action.propertyId);
      return state.phase === 'market' && !!property && propertyState(state, property.id)?.owner === 0 &&
        state.cash[actor-1] >= Math.max(1, property.price - 1);
    }
    if (action.type === 'upgrade') {
      const property = state.pendingProperty && PROPERTY_BY_ID.get(state.pendingProperty);
      const record = property && propertyState(state, property.id);
      return state.phase === 'upgrade' && !!record && record.owner === actor && record.level < 2 &&
        state.cash[actor-1] >= upgradeCost(record);
    }
    return action.type === 'finish' && (state.phase === 'finish' || state.phase === 'upgrade');
  }
  function applyWheel(state, player) {
    const roll = randomInt(state.rngState, WHEEL.length);
    state.rngState = roll.state;
    const result = WHEEL[roll.value];
    const rival = other(player), own = player - 1, opponent = rival - 1;
    if (roll.value === 0) state.cash[own] += 4;
    else if (roll.value === 1) { state.cash[own] += 2; state.bonusPoints[own] += 1; }
    else if (roll.value === 2) {
      const upgradeable = state.properties.filter(item => item.owner === player && item.level < 2)
        .sort((a,b) => upgradeCost(a)-upgradeCost(b) || a.id.localeCompare(b.id))[0];
      if (upgradeable) upgradeable.level++;
      else state.cash[own] += 3;
    } else if (roll.value === 3) state.cash[own] += 3;
    else if (roll.value === 4) state.cash[own] = Math.max(0, state.cash[own] - 3);
    else if (roll.value === 5) state.cash[own] = Math.max(0, state.cash[own] - 2);
    else if (roll.value === 6) state.cash[opponent] += 3;
    else state.bonusPoints[own] = Math.max(0, state.bonusPoints[own] - 1);
    state.lastWheel = { index:roll.value, name:result.name, detail:result.detail, positive:result.positive };
    addHistory(state, 'Wheel: ' + result.name + ' — ' + result.detail);
    state.phase = 'finish';
    checkTarget(state);
  }
  function applyAction(state, action, actor) {
    if (!actionLegal(state, action, actor)) return null;
    const next = clone(state), player = actor, own = player - 1;
    next.ply++;
    if (action.type === 'roll') {
      const first = randomInt(next.rngState, 6); next.rngState = first.state;
      const second = randomInt(next.rngState, 6); next.rngState = second.state;
      const steps = first.value + second.value + 2;
      const from = next.positions[own], destination = (from + steps) % TRACK_SIZE;
      if (from + steps >= TRACK_SIZE) {
        next.cash[own] += 3;
        addHistory(next, 'Player ' + player + ' collects 3 coins at the Launchpad.');
      }
      next.positions[own] = destination;
      next.lastRoll = { dice:[first.value+1,second.value+1], steps, from, to:destination };
      addHistory(next, 'Player ' + player + ' rolls ' + (first.value+1) + ' + ' + (second.value+1) + '.');
      resolveLanding(next, player);
    } else if (action.type === 'spin') {
      applyWheel(next, player);
    } else if (action.type === 'buy') {
      const property = PROPERTY_BY_ID.get(next.pendingProperty);
      const record = propertyState(next, property.id);
      next.cash[own] -= property.price;
      record.owner = player;
      next.phase = 'finish'; next.pendingProperty = null;
      addHistory(next, 'Player ' + player + ' buys ' + property.name + ' for ' + property.price + ' coins.');
      checkTarget(next);
    } else if (action.type === 'market-buy') {
      const property = PROPERTY_BY_ID.get(action.propertyId);
      const record = propertyState(next, property.id);
      const price = Math.max(1, property.price - 1);
      next.cash[own] -= price;
      record.owner = player;
      next.phase = 'finish'; next.pendingProperty = null;
      addHistory(next, 'Player ' + player + ' buys ' + property.name + ' at the market for ' + price + ' coins.');
      checkTarget(next);
    } else if (action.type === 'pass') {
      next.phase = 'finish'; next.pendingProperty = null;
      addHistory(next, 'Player ' + player + ' leaves the market unclaimed.');
    } else if (action.type === 'upgrade') {
      const property = PROPERTY_BY_ID.get(next.pendingProperty);
      const record = propertyState(next, property.id);
      const cost = upgradeCost(record);
      next.cash[own] -= cost;
      record.level++;
      next.phase = 'finish'; next.pendingProperty = null;
      addHistory(next, 'Player ' + player + ' upgrades ' + property.name + '.');
      checkTarget(next);
    } else if (action.type === 'finish') {
      endTurn(next);
    }
    if (!validState(next)) return null;
    return next;
  }
  function validState(state) {
    if (!exactKeys(state, ['version','seed','rngState','turn','round','turnsCompleted','maxRounds','positions','cash','properties','bonusPoints','phase','pendingProperty','lastRoll','lastWheel','history','over','winner','reason','ply'])) return false;
    if (state.version !== 1 || !Number.isSafeInteger(state.seed) || state.seed < 0 || state.seed > 0xffffffff ||
      !Number.isSafeInteger(state.rngState) || state.rngState < 0 || state.rngState > 0xffffffff ||
      !PLAYER_IDS.includes(state.turn) || !Number.isInteger(state.round) || state.round < 1 || state.round > MAX_ROUNDS ||
      state.maxRounds !== MAX_ROUNDS || !Number.isInteger(state.turnsCompleted) || state.turnsCompleted < 0 || state.turnsCompleted > MAX_ROUNDS * 2 || state.round !== Math.min(MAX_ROUNDS, Math.floor(state.turnsCompleted / 2) + 1) || !Array.isArray(state.positions) || state.positions.length !== 2 ||
      !state.positions.every(value => Number.isInteger(value) && value >= 0 && value < TRACK_SIZE) ||
      !Array.isArray(state.cash) || state.cash.length !== 2 || !state.cash.every(value => Number.isSafeInteger(value) && value >= 0 && value <= 100000) ||
      !Array.isArray(state.properties) || state.properties.length !== PROPERTIES.length ||
      !state.properties.every((item,index) => exactKeys(item,['id','owner','level']) && item.id === PROPERTIES[index].id &&
        [0,1,2].includes(item.owner) && Number.isInteger(item.level) && item.level >= 0 && item.level <= 2 &&
        (item.owner !== 0 || item.level === 0)) ||
      !Array.isArray(state.bonusPoints) || state.bonusPoints.length !== 2 || !state.bonusPoints.every(value => Number.isSafeInteger(value) && value >= 0 && value <= 100000) ||
      !['roll','buy','upgrade','market','wheel','finish','over'].includes(state.phase) ||
      (state.pendingProperty !== null && !PROPERTY_BY_ID.has(state.pendingProperty)) ||
      (state.lastRoll !== null && (!exactKeys(state.lastRoll,['dice','steps','from','to']) ||
        !Array.isArray(state.lastRoll.dice) || state.lastRoll.dice.length !== 2 || !state.lastRoll.dice.every(n => Number.isInteger(n) && n >= 1 && n <= 6) ||
        !Number.isInteger(state.lastRoll.steps) || state.lastRoll.steps < 2 || state.lastRoll.steps > 12 ||
        !Number.isInteger(state.lastRoll.from) || state.lastRoll.from < 0 || state.lastRoll.from >= TRACK_SIZE ||
        !Number.isInteger(state.lastRoll.to) || state.lastRoll.to < 0 || state.lastRoll.to >= TRACK_SIZE)) ||
      (state.lastWheel !== null && (!exactKeys(state.lastWheel,['index','name','detail','positive']) ||
        !Number.isInteger(state.lastWheel.index) || state.lastWheel.index < 0 || state.lastWheel.index >= WHEEL.length ||
        typeof state.lastWheel.name !== 'string' || state.lastWheel.name.length > 40 ||
        typeof state.lastWheel.detail !== 'string' || state.lastWheel.detail.length > 90 || typeof state.lastWheel.positive !== 'boolean')) ||
      !Array.isArray(state.history) || state.history.length > 10 || !state.history.every(item => typeof item === 'string' && item.length <= 130) ||
      typeof state.over !== 'boolean' || (state.winner !== null && ![0,1,2].includes(state.winner)) ||
      (state.reason !== null && !['city-score','market-close'].includes(state.reason)) ||
      !Number.isSafeInteger(state.ply) || state.ply < 0 || state.ply > 10000) return false;
    if (state.lastRoll && (state.lastRoll.steps !== state.lastRoll.dice[0] + state.lastRoll.dice[1] ||
      state.lastRoll.to !== (state.lastRoll.from + state.lastRoll.steps) % TRACK_SIZE)) return false;
    if (state.lastWheel) {
      const expected = WHEEL[state.lastWheel.index];
      if (state.lastWheel.name !== expected.name || state.lastWheel.detail !== expected.detail ||
        state.lastWheel.positive !== expected.positive) return false;
    }
    const pending = state.pendingProperty ? PROPERTY_BY_ID.get(state.pendingProperty) : null;
    if (['buy','upgrade'].includes(state.phase)) {
      if (!pending || state.positions[state.turn-1] !== pending.position) return false;
      const record = propertyState(state,pending.id);
      if (state.phase === 'buy' && record.owner !== 0) return false;
      if (state.phase === 'upgrade' && record.owner !== state.turn) return false;
    } else if (state.pendingProperty !== null) return false;
    if (state.phase === 'wheel' && !WHEEL_POSITIONS.has(state.positions[state.turn-1])) return false;
    if (state.phase === 'market' && state.positions[state.turn-1] !== 10) return false;
    if (state.over) return state.phase === 'over' && state.winner !== null && state.reason !== null && state.pendingProperty === null;
    return state.phase !== 'over' && state.winner === null && state.reason === null;
  }
  function botAction(state, player = state?.turn) {
    if (!validState(state) || state.over || player !== state.turn) return null;
    if (state.phase === 'roll') return { type:'roll' };
    if (state.phase === 'wheel') return { type:'spin' };
    if (state.phase === 'buy') {
      const property = PROPERTY_BY_ID.get(state.pendingProperty);
      const completed = groupProperties(property.group).filter(item => itemState(state, item.id)?.owner === player).length;
      return state.cash[player-1] >= property.price &&
        (state.cash[player-1] >= property.price + 1 || completed > 0)
        ? { type:'buy' } : { type:'pass' };
    }
    if (state.phase === 'market') {
      const candidates = PROPERTIES.filter(item => itemState(state,item.id)?.owner === 0 && state.cash[player-1] >= Math.max(1,item.price-1))
        .sort((a,b) => {
          const aMate = groupProperties(a.group).some(item => item.id !== a.id && itemState(state,item.id)?.owner === player);
          const bMate = groupProperties(b.group).some(item => item.id !== b.id && itemState(state,item.id)?.owner === player);
          return Number(bMate)-Number(aMate) || (b.rent/b.price)-(a.rent/a.price) || a.price-b.price;
        });
      return candidates.length ? { type:'market-buy', propertyId:candidates[0].id } : { type:'pass' };
    }
    if (state.phase === 'upgrade') {
      const property = PROPERTY_BY_ID.get(state.pendingProperty), record = itemState(state,property.id);
      const cost = upgradeCost(record);
      return record.level < 2 && state.cash[player-1] >= cost + 2 &&
        (record.level === 0 || ownsGroup(state,player,property.group))
        ? { type:'upgrade' } : { type:'finish' };
    }
    if (state.phase === 'finish') return { type:'finish' };
    return null;
  }
  function itemState(state,id) { return state.properties.find(item => item.id===id) || null; }

  function mount(root, api) {
    let state = makeInitialState(Number.isSafeInteger(api.seed) ? api.seed >>> 0 : 1, api.firstPlayer || 1);
    if (!state) throw new Error('Could not create District Dash.');
    let destroyed = false, botScheduled = false, spinTimer = null, style = null;
    const ownTurn = () => !state.over &&
      !(api.playMode === 'bot' && state.turn === 2) &&
      !(api.playMode === 'online' && api.role !== state.turn);
    const send = action => {
      if (!ownTurn()) return;
      const actor = global.actorFor(api,state.turn);
      if (action.type === 'spin') {
        if (spinTimer !== null) return;
        const reducedMotion = !!global.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const wheel = root.querySelector('.dd-wheel');
        const spinButton = root.querySelector('[data-district-dash-spin]');
        if (spinButton) spinButton.disabled = true;
        if (!reducedMotion && wheel) {
          wheel.classList.add('spinning');
          wheel.setAttribute('aria-label','Lucky wheel spinning');
        }
        const dispatchSpin = () => {
          const timer = spinTimer;
          spinTimer = null;
          if (Array.isArray(api.timers)) {
            const index = api.timers.indexOf(timer);
            if (index >= 0) api.timers.splice(index,1);
          }
          if (!destroyed) {
            const result = api.dispatch(action,actor);
            if (result === false) {
              const retry = root.querySelector('[data-district-dash-spin]');
              if (retry) retry.disabled = false;
            }
          }
        };
        if (reducedMotion) { dispatchSpin(); return; }
        spinTimer = global.setTimeout(dispatchSpin, 1350);
        if (Array.isArray(api.timers)) api.timers.push(spinTimer);
        return;
      }
      api.dispatch(action,actor);
    };
    function tileInfo(position) {
      const property = PROPERTY_BY_POSITION.get(position);
      if (property) {
        const record = propertyState(state,property.id), group = GROUPS.find(item => item.id===property.group);
        return {kind:'property',title:property.name,subtitle:record.owner ? 'P'+record.owner+' · '+('★'.repeat(record.level)) : property.price+' coins',color:group.color,property,record,icon:'▰'};
      }
      if (WHEEL_POSITIONS.has(position)) return {kind:'wheel',title:'Lucky Wheel',subtitle:'Spin for a twist',color:'#f4c46c',icon:'🎡'};
      const names = {0:['Launchpad','Pass +3 coins','#7ce2ce','⌂'],6:['Metro Link','+1 coin','#7aa8ff','↗'],10:['Open Market','Buy any lot −1','#8bd7a9','⌁'],13:['City Hall','+2 coins','#8bd7a9','🏛'],17:['Tax Office','−2 coins','#f18baa','−'],18:['Street Festival','+1 prestige','#d6a4ff','✦'],19:['Free Parking','+1 coin','#a7b6ce','P']};
      const row = names[position] || ['City Tile','','#a7b6ce','·'];
      return {kind:'event',title:row[0],subtitle:row[1],color:row[2],icon:row[3]};
    }
    function makeTile(position) {
      const info = tileInfo(position), tile = global.el('div','dd-tile dd-'+info.kind);
      tile.style.setProperty('--tile-accent',info.color);
      tile.style.gridRow = String(COORDINATES[position][0]+1);
      tile.style.gridColumn = String(COORDINATES[position][1]+1);
      const name = global.el('strong','dd-tile-name',info.title);
      const sub = global.el('small','dd-tile-sub',info.subtitle);
      const tokens = global.el('div','dd-tokens');
      for (const player of PLAYER_IDS) if (state.positions[player-1]===position) {
        const token = global.el('span','dd-token dd-token-'+player,player===1?'A':'B');
        token.setAttribute('aria-label','Player '+player+' token');
        tokens.append(token);
      }
      tile.append(name,sub,tokens);
      tile.setAttribute('aria-label','Space '+(position+1)+': '+info.title+(info.subtitle?' · '+info.subtitle:''));
      return tile;
    }
    function render() {
      const previousTokenRects = new Map();
      root.querySelectorAll('.dd-token').forEach(token => {
        const player = token.classList.contains('dd-token-1') ? 1 : 2;
        previousTokenRects.set(player, token.getBoundingClientRect());
      });
      root.replaceChildren();
      style = global.el('style');
      style.textContent = '.dd-shell{width:min(100%,900px);min-width:0;margin:0 auto;color:#f5f7ff;display:grid;gap:12px;container-type:inline-size;container-name:district-dash}.dd-scores{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.dd-player{border:1px solid rgba(164,188,225,.2);background:linear-gradient(145deg,rgba(26,41,66,.96),rgba(12,21,38,.96));border-radius:14px;padding:10px;display:grid;gap:4px;position:relative;overflow:hidden}.dd-player.active{border-color:rgba(98,230,237,.85);background:linear-gradient(145deg,rgba(36,67,92,.98),rgba(12,27,42,.98));box-shadow:0 0 0 1px rgba(98,230,237,.2),0 10px 24px rgba(0,0,0,.25),inset 0 1px 0 rgba(255,255,255,.09);transform:translateY(-2px)}.dd-player strong{font-size:1.04rem}.dd-player small{color:#aab8cf;font-size:.73rem}.dd-score{font-size:1.5rem;font-weight:950;letter-spacing:-.04em}.dd-board{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));grid-template-rows:repeat(6,minmax(68px,1fr));gap:6px;width:min(100%,820px);margin:auto;position:relative;aspect-ratio:1.18;padding:8px;border:1px solid rgba(164,196,231,.24);border-radius:20px;background:radial-gradient(ellipse at 50% 45%,rgba(73,121,160,.12),transparent 66%),linear-gradient(145deg,rgba(25,41,63,.98),rgba(7,15,28,.98));box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 14px 34px rgba(0,0,0,.28)}.dd-tile{min-width:0;min-height:0;border:1px solid color-mix(in srgb,var(--tile-accent) 58%,rgba(160,180,220,.2));border-top:5px solid var(--tile-accent);background:linear-gradient(155deg,rgba(34,53,79,.99),rgba(13,22,39,.99));border-radius:11px;padding:7px;display:flex;flex-direction:column;justify-content:space-between;gap:3px;box-shadow:inset 0 1px 0 rgba(255,255,255,.07),0 7px 16px rgba(0,0,0,.2);transition:transform .2s ease,box-shadow .2s ease,border-color .2s ease}.dd-tile-name{min-width:0;max-width:100%;font-size:clamp(.65rem,1.7cqi,.78rem);line-height:1.14;overflow-wrap:normal;word-break:normal;hyphens:auto;text-wrap:pretty}.dd-tile-sub{min-width:0;max-width:100%;font-size:clamp(.58rem,1.3cqi,.68rem);color:#bac7dc;line-height:1.2;overflow-wrap:normal;word-break:normal}.dd-tokens{display:flex;gap:4px;min-height:22px;align-items:center}.dd-token{position:relative;z-index:3;width:23px;height:23px;border-radius:50%;display:grid;place-items:center;font-size:.68rem;font-weight:950;letter-spacing:-.03em;border:2px solid rgba(255,255,255,.72);box-shadow:inset 0 2px 3px rgba(255,255,255,.45),inset 0 -4px 5px rgba(0,0,0,.2),0 3px 7px rgba(0,0,0,.45);will-change:transform}.dd-token-1{background:radial-gradient(circle at 30% 23%,#ffd1dd,#ff7699 48%,#b83c68);color:#24101a}.dd-token-2{background:radial-gradient(circle at 30% 23%,#d1fbff,#63dced 48%,#238ca3);color:#071b23}.dd-center{grid-column:2/6;grid-row:2/6;z-index:2;border:1px solid rgba(125,190,224,.3);border-radius:19px;background:radial-gradient(circle at 50% 0,rgba(87,150,220,.28),transparent 65%),linear-gradient(150deg,rgba(13,29,49,.99),rgba(6,13,25,.99));box-shadow:0 14px 35px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.08);padding:clamp(8px,2.2vw,19px);display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:9px;min-width:0;max-width:100%;overflow-wrap:break-word}.dd-center h3{margin:0;font-size:clamp(.8rem,2vw,1.25rem);letter-spacing:-.04em}.dd-center p{margin:0;color:#aab8cf;font-size:clamp(.54rem,1.2vw,.76rem);line-height:1.35}.dd-dice{font-size:clamp(1rem,3vw,2rem);font-weight:950;letter-spacing:.08em;color:#ffcf74}.dd-status{padding:9px 12px;text-align:center;border-radius:11px;background:rgba(98,230,237,.07);border:1px solid rgba(98,230,237,.17);color:#d9faff;font-size:.82rem;font-weight:750}.dd-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:7px}.dd-actions button{min-width:118px}.dd-center .dd-wheel{width:74px;height:74px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(#62e6ed 0 45deg,#263858 45deg 90deg,#ffce70 90deg 135deg,#263858 135deg 180deg,#ff7299 180deg 225deg,#263858 225deg 270deg,#a78bfa 270deg 315deg,#263858 315deg 360deg);border:5px solid #172742;box-shadow:0 0 0 2px rgba(255,255,255,.14),0 6px 18px rgba(0,0,0,.28);font-size:1.5rem;transition:transform 1.3s cubic-bezier(.15,.7,.15,1)}.dd-center .dd-wheel.spinning{transform:rotate(1080deg)}@media(prefers-reduced-motion:reduce){.dd-center .dd-wheel{transition:none!important}}.dd-history{border:1px solid rgba(164,188,225,.16);background:rgba(10,18,32,.75);border-radius:12px;padding:9px 12px}.dd-history strong{display:block;font-size:.75rem;color:#c9d8f0;margin-bottom:5px}.dd-history p{font-size:.7rem;line-height:1.3;color:#92a4bf;margin:3px 0}.dd-market{display:flex;gap:5px;flex-wrap:wrap;justify-content:center;max-height:90px;overflow:auto}.dd-market button{font-size:.7rem;padding:7px 8px;min-width:0}.dd-rules{font-size:.73rem;line-height:1.45;color:#92a4bf;text-align:center}.dd-history-empty{opacity:.7}@container district-dash (max-width:430px){.dd-board{grid-template-rows:repeat(6,minmax(54px,1fr));gap:3px;aspect-ratio:auto;min-height:324px;min-width:0;overflow:hidden}.dd-tile{min-width:0;padding:4px 3px;border-top-width:3px;border-radius:6px;gap:2px}.dd-tile-name{font-size:clamp(.65rem,2.4cqi,.72rem);line-height:1.12}.dd-tile-sub{font-size:clamp(.58rem,1.85cqi,.62rem);line-height:1.15}.dd-token{width:15px;height:15px;font-size:.55rem}.dd-center{min-width:0;max-width:100%;gap:4px;padding:5px;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}.dd-center h3,.dd-center p,.dd-center .dd-eyebrow,.dd-center .dd-dice{min-width:0;max-width:100%;overflow-wrap:anywhere;word-break:normal}.dd-center p{font-size:.62rem;line-height:1.25}.dd-actions{width:100%;min-width:0;max-width:100%;flex-wrap:wrap}.dd-actions button{min-width:0;max-width:100%;min-height:48px;flex:1 1 100%;padding:8px 9px;font-size:.75rem;line-height:1.16;white-space:normal;overflow-wrap:normal;word-break:normal}}';
      root.append(style);
      const shell = global.el('div','dd-shell');
      root.append(shell);
      const scoreRow = global.el('div','dd-scores');
      for (const player of PLAYER_IDS) {
        const score = scoreBreakdown(state,player);
        const card = global.el('div','dd-player'+(state.turn===player&&!state.over?' active':''));
        card.append(global.el('strong','',player===1?'Player A':'Player B'));
        card.append(global.el('span','dd-score',String(score.total)+' / '+SCORE_TO_WIN));
        card.append(global.el('small','',state.cash[player-1]+' coins · '+state.properties.filter(item=>item.owner===player).length+' lots · '+state.bonusPoints[player-1]+' bonus'));
        scoreRow.append(card);
      }
      shell.append(scoreRow);
      const board = global.el('div','dd-board');
      for (let position=0;position<TRACK_SIZE;position++) board.append(makeTile(position));
      const center = global.el('div','dd-center');
      center.append(global.el('div','dd-eyebrow','TWO-PLAYER PROPERTY RACE'));
      center.append(global.el('h3','','DISTRICT DASH'));
      center.append(global.el('p','','Build matching districts, upgrade rents and race to 10 prestige. The city closes after 8 rounds.'));
      center.append(global.el('div','dd-dice',state.lastRoll?'🎲 '+state.lastRoll.dice.join(' + ')+' = '+state.lastRoll.steps:'🎲 🎲'));
      const phaseLine = global.el('p','', 'Round '+state.round+' / '+MAX_ROUNDS+' · Player '+state.turn+(state.phase==='over'?' · Match complete':' to act'));
      center.append(phaseLine);
      if (state.phase==='wheel') {
        const wheel = global.el('div','dd-wheel'+(state.lastWheel?' spinning':''));
        wheel.textContent = '🎡'; center.append(wheel);
      } else if (state.lastWheel) {
        const wheel = global.el('div','dd-wheel'); wheel.textContent = '🎡'; center.append(wheel);
        center.append(global.el('p','',state.lastWheel.name+' — '+state.lastWheel.detail));
      }
      if (state.phase==='over') {
        const winnerText = state.winner===0?'It is a tie.': 'Player '+state.winner+' wins!';
        center.append(global.el('h3','',winnerText));
        center.append(global.el('p','',state.reason==='city-score'?'The 10-prestige finish line was reached.':'The 8-round market close decides the winner.'));
      }
      const actions = global.el('div','dd-actions');
      if (state.phase==='roll') actions.append(global.btn('Roll the dice','primary',()=>send({type:'roll'})));
      if (state.phase==='buy') {
        const property = PROPERTY_BY_ID.get(state.pendingProperty);
        const buyButton = global.btn('Buy '+property.name+' · '+property.price+' coins','primary',()=>send({type:'buy'}));
        buyButton.disabled = state.cash[state.turn-1] < property.price;
        actions.append(buyButton);
        actions.append(global.btn('Leave it','ghost-btn',()=>send({type:'pass'})));
      }
      if (state.phase==='upgrade') {
        const property = PROPERTY_BY_ID.get(state.pendingProperty), record = propertyState(state,property.id), cost = upgradeCost(record);
        if (record.level<2) actions.append(global.btn('Upgrade · '+cost+' coins','gold-btn',()=>send({type:'upgrade'})));
        actions.append(global.btn('Finish turn','primary',()=>send({type:'finish'})));
      }
      if (state.phase==='market') {
        const options = PROPERTIES.filter(item => propertyState(state,item.id)?.owner===0 && state.cash[state.turn-1]>=Math.max(1,item.price-1))
          .sort((a,b)=>a.price-b.price || a.position-b.position);
        for (const property of options) {
          actions.append(global.btn(property.name+' · '+Math.max(1,property.price-1), 'ghost-btn',()=>send({type:'market-buy',propertyId:property.id})));
        }
        actions.append(global.btn('Skip market','primary',()=>send({type:'pass'})));
      }
      if (state.phase==='wheel') {
        const spinButton = global.btn('SPIN THE WHEEL','gold-btn',()=>send({type:'spin'}));
        spinButton.dataset.districtDashSpin = 'true';
        actions.append(spinButton);
      }
      if (state.phase==='finish') actions.append(global.btn('Continue','primary',()=>send({type:'finish'})));
      center.append(actions);
      board.append(center);
      shell.append(board);
      const status = global.el('div','dd-status');
      status.textContent = state.over ? (state.winner===0?'The city is shared.': 'Player '+state.winner+' takes the city.') :
        state.phase==='roll' ? 'Player '+state.turn+': roll two dice and make your move.' :
        state.phase==='buy' ? 'This lot is open. Buy it now or leave it for your rival.' :
        state.phase==='upgrade' ? 'Your lot. Improve its rent or move on.' :
        state.phase==='market' ? 'Pick any available lot for one coin below its listed price.' :
        state.phase==='wheel' ? 'A random city event is waiting. Spin to reveal it.' : 'Resolve the space, then continue your turn.';
      shell.append(status);
      const history = global.el('div','dd-history');
      history.append(global.el('strong','','CITY FEED'));
      (state.history.length?state.history.slice(-5):['The city is ready for its first investor.']).forEach(item=>history.append(global.el('p','',item)));
      shell.append(history);
      shell.append(global.el('p','dd-rules','Property sets: own both lots in a district for +2 prestige and +2 rent. Each lot is worth 2 prestige; upgrades add 1. First to 10 wins. At 8 rounds, highest prestige wins; cash breaks ties. Rent never bankrupts a player.'));
      for (const button of actions.querySelectorAll('button')) button.disabled = !ownTurn() || button.disabled;
      for (const button of center.querySelectorAll('button')) {
        button.disabled = !ownTurn() || button.disabled;
        button.setAttribute('aria-label',button.textContent);
      }
      for (const button of actions.querySelectorAll('button')) button.type='button';
      if (typeof global.setStatus==='function') global.setStatus(state.over?'District Dash complete.': 'District Dash · Round '+state.round+' · Player '+state.turn+'.');
      const reducedMotion = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reducedMotion && previousTokenRects.size) {
        root.querySelectorAll('.dd-token').forEach(token => {
          const player = token.classList.contains('dd-token-1') ? 1 : 2;
          const previous = previousTokenRects.get(player);
          if (!previous || typeof token.animate !== 'function') return;
          const current = token.getBoundingClientRect();
          const dx = previous.left - current.left, dy = previous.top - current.top;
          if (Math.abs(dx) + Math.abs(dy) < 1) return;
          try {
            token.animate(
              [{ transform: 'translate('+dx+'px,'+dy+'px) scale(.82)' }, { transform: 'translate(0,0) scale(1)' }],
              { duration: 430, easing: 'cubic-bezier(.2,.8,.2,1)' }
            );
          } catch {}
        });
      }
    }
    function scheduleBot() {
      if (destroyed || botScheduled || api.playMode!=='bot' || state.over || state.turn!==2) return;
      botScheduled = true;
      global.botDelay(api,() => {
        botScheduled = false;
        if (destroyed || state.over || api.playMode!=='bot' || state.turn!==2) return;
        const action = botAction(state,2);
        if (action) api.botMove(action);
      },120);
    }
    function act(action,actor) {
      const next = applyAction(state,action,actor);
      if (!next) return false;
      state = next;
      render();
      if (state.over) api.finish(state.winner);
      else scheduleBot();
      return true;
    }
    function installSnapshot(snapshot) {
      if (!validState(snapshot) || (state && snapshot.ply < state.ply)) return false;
      state = clone(snapshot);
      render();
      if (state.over) api.finish(state.winner);
      else scheduleBot();
      return true;
    }
    api.onAction(act);
    api.setSnapshot(() => clone(state),installSnapshot);
    render();
    scheduleBot();
    return () => { destroyed = true; if(spinTimer!==null){global.clearTimeout(spinTimer);if(Array.isArray(api.timers)){const index=api.timers.indexOf(spinTimer);if(index>=0)api.timers.splice(index,1);}spinTimer=null;} };
  }

  global.DUO_PROPERTY_RUSH_GAMES = Object.freeze({ 'district-dash':Object.freeze({ mount }) });
  global.DUO_PROPERTY_RUSH_RULES = Object.freeze({
    TRACK_SIZE, MAX_ROUNDS, SCORE_TO_WIN, GROUPS, PROPERTIES, WHEEL, WHEEL_POSITIONS,
    makeInitialState, nextRandom, randomInt, propertyState, groupProperties, ownsGroup,
    upgradeCost, rentValue, scoreBreakdown, exactAction, actionLegal, applyAction,
    validState, botAction, compareAtMarketClose
  });
  if (typeof module === 'object' && module && module.exports) module.exports = global.DUO_PROPERTY_RUSH_RULES;
})(typeof window !== 'undefined' ? window : globalThis);
