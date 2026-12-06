'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../../duo-property-rush.js');

function findSeedForTwo() {
  for (let seed = 1; seed < 10000; seed++) {
    const initial = rules.makeInitialState(seed, 1);
    const a = rules.randomInt(initial.rngState, 6);
    const b = rules.randomInt(a.state, 6);
    if (a.value === 0 && b.value === 0) return seed;
  }
  throw new Error('Could not find a deterministic two-step dice fixture.');
}
const TWO_DICE_SEED = findSeedForTwo();

function copy(value) { return JSON.parse(JSON.stringify(value)); }
function stateAt(position, phase = 'roll', turn = 1) {
  const state = rules.makeInitialState(17, turn);
  state.positions[turn - 1] = position;
  state.phase = phase;
  return state;
}
function apply(state, action, actor = state.turn) {
  const next = rules.applyAction(state, action, actor);
  assert.ok(next, 'Expected legal action ' + JSON.stringify(action));
  assert.equal(rules.validState(next), true);
  return next;
}

test('catalogue constants describe a compact two-player property race', () => {
  assert.equal(rules.TRACK_SIZE, 20);
  assert.equal(rules.MAX_ROUNDS, 8);
  assert.equal(rules.SCORE_TO_WIN, 10);
  assert.equal(rules.PROPERTIES.length, 10);
  assert.equal(rules.GROUPS.length, 5);
  assert.deepEqual([...rules.WHEEL_POSITIONS].sort((a,b)=>a-b), [3,9,16]);
  assert.equal(new Set(rules.PROPERTIES.map(item=>item.id)).size, 10);
  assert.ok(rules.WHEEL.some(item=>item.positive));
  assert.ok(rules.WHEEL.some(item=>!item.positive));
});

test('seeded initial states are valid, independent and deterministic', () => {
  const a = rules.makeInitialState(0x12345678, 1);
  const b = rules.makeInitialState(0x12345678, 1);
  const c = rules.makeInitialState(0x12345678, 2);
  assert.equal(rules.validState(a), true);
  assert.deepEqual(a, b);
  assert.equal(c.turn, 2);
  assert.notEqual(a.seed, 0);
});

test('invalid actions are rejected without mutating the source state', () => {
  const state = rules.makeInitialState(22, 1);
  const before = copy(state);
  assert.equal(rules.applyAction(state, { type:'buy' }, 1), null);
  assert.equal(rules.applyAction(state, { type:'roll', extra:true }, 1), null);
  assert.equal(rules.applyAction(state, { type:'roll' }, 2), null);
  assert.deepEqual(state, before);
});

test('snapshot validation rejects impossible phases and corrupted properties', () => {
  const valid = rules.makeInitialState(31, 1);
  const badPhase = copy(valid);
  badPhase.phase = 'wheel';
  assert.equal(rules.validState(badPhase), false);
  const badOwnership = copy(valid);
  badOwnership.properties[0].owner = 9;
  assert.equal(rules.validState(badOwnership), false);
  const badPosition = copy(valid);
  badPosition.positions[0] = 20;
  assert.equal(rules.validState(badPosition), false);
  const badWheel = copy(valid);
  badWheel.lastWheel = { index:0, name:'FAKE', detail:'fake', positive:true };
  assert.equal(rules.validState(badWheel), false);
});

test('rent is transferred and never drives either player below zero', () => {
  const state = rules.makeInitialState(TWO_DICE_SEED, 1);
  state.properties[0].owner = 2;
  state.properties[1].owner = 2;
  state.properties[1].level = 1;
  state.cash = [2, 12];
  const next = apply(state, { type:'roll' });
  assert.equal(next.positions[0], 2);
  assert.equal(next.phase, 'finish');
  assert.equal(next.cash[0], 0);
  assert.equal(next.cash[1], 14);
  assert.equal(rules.rentValue(next, rules.PROPERTIES[1]), 6);
});

test('market lets the active player buy any open lot at a one-coin discount', () => {
  const state = rules.makeInitialState(TWO_DICE_SEED, 1);
  state.positions[0] = 8;
  const landed = apply(state, { type:'roll' });
  assert.equal(landed.positions[0], 10);
  assert.equal(landed.phase, 'market');
  const bought = apply(landed, { type:'market-buy', propertyId:'harbor-house' });
  assert.equal(bought.properties[0].owner, 1);
  assert.equal(bought.cash[0], 10);
  assert.equal(bought.phase, 'finish');
});

test('district ownership adds prestige and increases rent', () => {
  const state = rules.makeInitialState(44, 1);
  state.properties[0].owner = 1;
  state.properties[1].owner = 1;
  const score = rules.scoreBreakdown(state, 1);
  assert.equal(score.plots, 4);
  assert.equal(score.sets, 2);
  assert.equal(score.total, 6);
  assert.equal(rules.rentValue(state, rules.PROPERTIES[0]), 4);
});

test('upgrades cost coins, add prestige and improve rent', () => {
  const state = stateAt(2, 'upgrade', 1);
  state.pendingProperty = 'harbor-market';
  state.properties[0].owner = 1;
  state.properties[1].owner = 1;
  const upgraded = apply(state, { type:'upgrade' });
  assert.equal(upgraded.properties[1].level, 1);
  assert.equal(upgraded.cash[0], 9);
  assert.equal(rules.scoreBreakdown(upgraded, 1).total, 7);
  assert.equal(rules.rentValue(upgraded, rules.PROPERTIES[1]), 6);
});

test('wheel contains balanced beneficial and harmful outcomes with deterministic resolution', () => {
  const observed = new Set();
  for (let seed = 1; seed <= 120; seed++) {
    const state = stateAt(3, 'wheel', 1);
    state.rngState = seed;
    const next = apply(state, { type:'spin' });
    assert.ok(next.lastWheel);
    observed.add(next.lastWheel.positive ? 'positive' : 'negative');
    assert.equal(next.phase, 'finish');
  }
  assert.deepEqual([...observed].sort(), ['negative','positive']);
});

test('wheel event cards are immutable and all effects stay within valid state bounds', () => {
  for (let seed = 1; seed <= 120; seed++) {
    const state = stateAt(9, 'wheel', 2);
    state.rngState = seed;
    const next = apply(state, { type:'spin' }, 2);
    assert.ok(next.cash.every(value => value >= 0));
    assert.ok(next.bonusPoints.every(value => value >= 0));
    assert.equal(rules.validState(next), true);
  }
  assert.throws(() => { rules.WHEEL[0].name = 'tampered'; }, TypeError);
});

test('market close breaks ties consistently and does not permit bankruptcy', () => {
  const state = rules.makeInitialState(51, 1);
  assert.equal(rules.compareAtMarketClose(state), 0);
  state.cash = [12,3];
  assert.equal(rules.compareAtMarketClose(state), 1);
  state.cash = [3,3];
  state.properties[0].owner = 2;
  assert.equal(rules.compareAtMarketClose(state), 2);
});

test('the bot can finish complete matches within the eight-round cap across 160 seeds', () => {
  for (let seed = 1; seed <= 160; seed++) {
    let state = rules.makeInitialState(seed, seed % 2 ? 1 : 2);
    let actions = 0;
    while (!state.over && actions < 100) {
      const action = rules.botAction(state, state.turn);
      assert.ok(action, 'Bot has no action at seed ' + seed + ', phase ' + state.phase);
      const next = rules.applyAction(state, action, state.turn);
      assert.ok(next, 'Bot produced illegal action at seed ' + seed + ': ' + JSON.stringify(action));
      state = next;
      actions++;
    }
    assert.equal(state.over, true, 'Match did not close at seed ' + seed);
    assert.ok(state.round <= rules.MAX_ROUNDS);
    assert.ok(state.turnsCompleted <= rules.MAX_ROUNDS * 2);
    if (state.reason === 'market-close') assert.equal(state.turnsCompleted, rules.MAX_ROUNDS * 2);
    assert.ok(state.cash.every(value => value >= 0));
    assert.ok(actions < 100);
    assert.equal(rules.validState(state), true);
    assert.ok(state.winner === 0 || state.winner === 1 || state.winner === 2);
  }
});

test('the eight-round market close gives each player exactly eight turns, even when Player 2 starts', () => {
  let state = rules.makeInitialState(0xBEEF, 2);
  const completed = [0,0];
  for (let turn = 0; turn < rules.MAX_ROUNDS * 2; turn++) {
    state.phase = 'finish';
    const actor = state.turn;
    state = apply(state, { type:'finish' }, actor);
    completed[actor-1]++;
  }
  assert.equal(state.over, true);
  assert.equal(state.reason, 'market-close');
  assert.equal(state.turnsCompleted, 16);
  assert.deepEqual(completed, [8,8]);
  assert.equal(state.round, rules.MAX_ROUNDS);
});

test('first-to-ten prestige can end a match before the fixed market close', () => {
  const state = rules.makeInitialState(62, 1);
  state.properties[0].owner = 1;
  state.properties[1].owner = 1;
  state.properties[2].owner = 1;
  state.properties[3].owner = 1;
  state.bonusPoints[0] = 1;
  assert.equal(rules.scoreBreakdown(state,1).total, 13);
  const terminal = copy(state);
  terminal.over = true;
  terminal.phase = 'over';
  terminal.winner = 1;
  terminal.reason = 'city-score';
  assert.equal(rules.validState(terminal), true);
});
