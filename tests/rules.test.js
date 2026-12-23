'use strict';
const test = require('node:test'), assert = require('node:assert');
const { Sim, stage } = require('./helpers.js');
const run = (race, n, inp = {}) => { for (let i = 0; i < n; i++) race.step(typeof inp === 'function' ? inp(i) : inp); };
// Put a rival beside the player on the flat start straight.
function rival(race, dx, lane = race.player.lane) {
  const p = race.player, o = race.riders.find((r) => !r.isPlayer);
  p.x = 300; p.y = race.track.ground(p.x, p.lane); p.ground = true; p.s = 400;
  Object.assign(o, { x: p.x + dx, lane, lf: lane, ground: true, s: 400, inv: 0, crash: 0, balance: 100 });
  o.y = race.track.ground(o.x, lane);
  return o;
}

test('pedalling accelerates to a per-rider top speed', () => {
  const reach = (player) => {
    const race = stage({ player }), p = race.player; p.x = -3500; p.s = 0;
    race.riders.forEach((r) => { if (!r.isPlayer) r.x = -9000; });
    run(race, 60, { pedal: true }); const early = p.s;
    run(race, 300, { pedal: true }); return { early, late: p.s };
  };
  const granny = reach(0), reg = reach(2);
  assert.ok(granny.early > reg.early * 1.3, 'Gran Turismo gets going faster');
  assert.ok(reg.late > granny.late, 'Sir Reginald is faster in the end');
  assert.ok(granny.early > Sim.RIDERS[0].top * 0.5, 'half of top speed within half a second');
});

test('lanes stay within the four available', () => {
  const race = stage(), p = race.player;
  for (let i = 0; i < 6; i++) run(race, 1, { up: true });
  assert.equal(p.lane, 0);
  for (let i = 0; i < 6; i++) run(race, 1, { down: true });
  assert.equal(p.lane, 3);
});

test('landing on a rider knocks them off and bounces the attacker', () => {
  const race = stage(), o = rival(race, 10), p = race.player;
  Object.assign(p, { ground: false, y: o.y + 130, vx: 400, vy: -300, air: 0.5 });
  run(race, 40);
  assert.ok(o.crash > 0 && o.stats.falls === 1);
  assert.equal(p.crash, 0);
  assert.equal(p.stats.bonks, 1);
});

test('riding past at the same height is not a stomp', () => {
  const race = stage(), o = rival(race, 40);
  run(race, 10, { pedal: true });
  assert.equal(o.crash, 0);
});

test('punches wear a rider down; tougher riders last longer', () => {
  const punches = (id) => {
    const race = stage(), o = rival(race, 40, 1);
    race.player.lane = race.player.lf = 1; o.def = Sim.RIDERS.find((r) => r.id === id);
    let n = 0;
    while (o.crash <= 0 && n < 12) {
      n++; run(race, 60, (i) => { o.x = race.player.x + 40; o.lane = o.lf = 1; o.s = race.player.s = 100; o.inv = 0; race.player.x = 300; race.player.inv = 1; o.ai.input = {}; o.ai.t = 9; return { attack: i === 0 }; });
    }
    return n;
  };
  const chicken = punches('clucky'), tiny = punches('tiny');
  assert.ok(chicken < tiny && tiny < 12, `clucky ${chicken}, tiny ${tiny}`);
});

test('every weapon can take somebody out, then runs out', () => {
  for (const key of ['baguette', 'trout', 'lance', 'cabbage', 'airhorn', 'banana']) {
    const race = stage(), o = rival(race, key === 'banana' ? -160 : 70), p = race.player;
    p.weapon = key; p.uses = 1; o.balance = 5;
    if (key === 'banana') { p.s = 300; o.s = 700; }
    run(race, 70, (i) => { o.ai.input = { pedal: true }; o.ai.t = 9; return { attack: i === 0, pedal: true }; });
    assert.equal(o.stats.falls, 1, key + ' knocked them off');
    assert.equal(p.weapon, null, key + ' was used up');
  }
});

test('crashed riders get back on with momentum', () => {
  const race = stage(), p = race.player;
  race.crash(p, null, 'test');
  run(race, 200, { pedal: true });
  assert.equal(p.crash, 0);
  assert.ok(p.s > p.def.top * 0.5 || !p.ground);
});

const slopeAt = (race, ok) => { for (let x = 1500; ; x += 20) if (ok(race.track.slope(x, 1))) return x; };
const put = (race, x, extra) => Object.assign(race.player, { x, y: race.track.ground(x, 1), lane: 1, lf: 1, ground: true, s: 900, ...extra });

test('holding down in the air dives and does not change lane', () => {
  const fall = (inp) => {
    const race = stage(), p = put(race, 400); Object.assign(p, { y: p.y + 500, ground: false, vx: 900, vy: 0 });
    let n = 0; while (!p.ground && n++ < 1000) race.step(inp);
    return { n, lane: p.lane };
  };
  const dive = fall({ duck: true }), drop = fall({});
  assert.ok(dive.n < drop.n * 0.7, `dive ${dive.n} steps vs ${drop.n}`);
  assert.equal(dive.lane, 1);
});

test('tucking downhill is faster than pedalling', () => {
  for (const s of [500, 1200]) {
    const go = (inp) => { const race = stage(); let climbed = false;
      const top = slopeAt(race, (m) => { climbed = climbed || m > 0.2; return climbed && m < -0.2; }); // top of a full descent
      const p = put(race, top, { s }); run(race, 20, inp); return p; };
    const tuck = go({ pedal: true, duck: true }), pedal = go({ pedal: true });
    assert.ok(tuck.tuck > 0.8 && tuck.lane === 1 && !tuck.pedalling);
    assert.ok(Math.hypot(tuck.vx, tuck.vy) > Math.hypot(pedal.vx, pedal.vy) + 20);
  }
});

test('down changes lane at once on the climb and on a tap going downhill', () => {
  const up = stage(); put(up, slopeAt(up, (m) => m > 0.2)); run(up, 1, { duck: true });
  assert.equal(up.player.lane, 2);
  run(up, 60, { duck: true }); run(up, 5);
  assert.equal(up.player.lane, 2, 'only once per press');
  const down = stage(); put(down, slopeAt(down, (m) => m < -0.3)); run(down, 6, { duck: true }); run(down, 2);
  assert.equal(down.player.lane, 2);
});
