'use strict';
const Sim = require('../js/sim.js');
const OPEN = 3 / Sim.DT + 5; // steps until the countdown is over

// Skip the countdown and clear the road so a single interaction can be staged.
function stage(opts = {}) {
  const race = Sim.createRace({ track: 0, player: 1, seed: 3, ...opts });
  race.track.items.length = 0;
  for (let i = 0; i < OPEN; i++) race.step({});
  race.riders.forEach((r, i) => { if (!r.isPlayer) { r.x = -3000 - i * 200; r.s = 0; } });
  race.events.length = 0;
  return race;
}

// Finish a race with the player steered by the AI brain. Skill 0 only holds pedal.
function drive(track, seed, skill) {
  const race = Sim.createRace({ track, player: seed % 8, seed }), p = race.player;
  let inp = { pedal: true };
  for (let n = 0; !p.done && n < 120 * 200; n++) {
    if (n % 7 === 0) { p.ai.skill = skill; race.think(p); inp = p.ai.input; if (!skill) inp.jump = false; }
    race.step(inp);
    inp.up = inp.down = inp.attack = false;
    race.events.length = 0;
    for (const r of race.riders) if (!Number.isFinite(r.x + r.y + r.s + r.vx)) throw new Error('rider state went non-finite');
  }
  return p;
}

// Races for one track; each track is its own file so node --test runs them side by side.
function trackSuite(track) {
  const test = require('node:test'), assert = require('node:assert');
  const mean = (skill, f) => { let s = 0; for (let i = 1; i <= 8; i++) s += f(drive(track, i, skill)) / 8; return s; };
  test(`${Sim.TRACKS[track].name}: airtime and slope landings beat just pedalling`, () => {
    let done = true;
    const slow = mean(0, (p) => { done = done && p.done; return p.time; });
    let air = 0, speed = 0;
    const fast = mean(1, (p) => { done = done && p.done; air += p.stats.air / p.time / 8; speed += Sim.TRACKS[track].length / p.time / 8; return p.time; });
    assert.ok(done, 'every race finishes');
    assert.ok(fast < slow * 0.93, `skilled ${fast.toFixed(1)}s vs pedal-only ${slow.toFixed(1)}s`);
    assert.ok(air > 0.3, `airborne ${(air * 100).toFixed(0)}% of the race`);
    assert.ok(speed > 1000, `average speed ${speed.toFixed(0)}`);
  });
}
module.exports = { Sim, stage, drive, trackSuite };
