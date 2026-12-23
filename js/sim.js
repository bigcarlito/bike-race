// Tour de Farce: the race simulation. No DOM in here, so it also runs in Node.
// World units are roughly pixels; y points up; lane 0 is the far lane, 3 the near one.
(function (root) {
  'use strict';

  const G = 1400;
  const DT = 1 / 120;
  const LANES = 4;
  const TUCK_SLOPE = -0.06; // downhill enough to coast
  const STEP = 4; // spacing of the sampled height map

  // top: pedalling speed. accel: how fast they get there. jump: hop velocity.
  // tough: resists being knocked about. Going faster than `top` takes a hill.
  const RIDERS = [
    { id: 'granny', name: 'Gran Turismo', tag: 'Late for bingo', top: 875, accel: 1250, jump: 540, tough: 0.9, yells: ['MY HIP!', 'IN MY DAY!', 'OH, BISCUITS!'] },
    { id: 'bernard', name: 'Baguette Bernard', tag: 'Fuelled by butter', top: 920, accel: 950, jump: 540, tough: 1, yells: ['SACRÉ BLEU!', 'MES GENOUX!', 'ZUT!'] },
    { id: 'reginald', name: 'Sir Reginald', tag: 'Brakes not yet invented', top: 1010, accel: 520, jump: 500, tough: 0.85, yells: ['I SAY!', 'MY MONOCLE!', 'HOW UNCOUTH!'] },
    { id: 'lycra', name: 'Captain Lycra', tag: 'Shaved his legs for this', top: 965, accel: 800, jump: 530, tough: 0.75, yells: ['MY SEGMENT!', 'MY CARBON!', 'NOT THE LYCRA!'] },
    { id: 'brian', name: 'Brian, Accounts', tag: 'This meeting has wheels', top: 895, accel: 1100, jump: 560, tough: 0.95, yells: ['PER MY LAST EMAIL!', 'MY SPREADSHEET!', 'HR!'] },
    { id: 'clucky', name: 'Clucky', tag: 'Technically a bird', top: 860, accel: 1050, jump: 620, tough: 0.65, float: 0.8, yells: ['BUGAWK!', 'CLUCK!', 'B-KAAAW!'] },
    { id: 'tiny', name: 'Big Tiny', tag: 'Borrowed his niece\'s bike', top: 910, accel: 700, jump: 470, tough: 1.6, yells: ['OOF!', 'MY SNACKS!', 'TELL NO ONE!'] },
    { id: 'olaf', name: 'Olaf the Unsteady', tag: 'Pillages the bike lane', top: 935, accel: 820, jump: 510, tough: 1.3, yells: ['VALHALLAAA!', 'MY BEARD!', 'ODIN, WHY?'] },
  ];

  const WEAPONS = {
    fist: { name: 'Fist', kind: 'melee', reach: 78, dmg: 42, uses: Infinity },
    baguette: { name: 'Stale baguette', kind: 'melee', reach: 115, dmg: 75, uses: 3 },
    trout: { name: 'Angry trout', kind: 'melee', reach: 105, dmg: 55, uses: 4, launch: 520 },
    lance: { name: 'Jousting lance', kind: 'lance', reach: 150, dmg: 999, uses: 1, time: 3 },
    banana: { name: 'Bananas', kind: 'drop', uses: 3 },
    cabbage: { name: 'Cabbages', kind: 'throw', dmg: 80, uses: 3 },
    airhorn: { name: 'Air horn', kind: 'blast', reach: 520, dmg: 45, uses: 1 },
  };
  const CRATE_WEAPONS = Object.keys(WEAPONS).filter((k) => k !== 'fist');

  const TRACKS = [
    { id: 'desert', name: 'Dusty Buttes', tag: 'Big sky, sore bottoms', seed: 11, length: 58000, half: [640, 960], steep: [0.36, 0.56], trend: 0.05, skill: 0.42 },
    { id: 'alps', name: 'Fondue Alps', tag: 'Long drops, longer regrets', seed: 27, length: 66000, half: [780, 1180], steep: [0.45, 0.68], trend: 0.08, skill: 0.6 },
    { id: 'suburb', name: 'Midnight Cul-de-Sac', tag: 'Past everyone\'s bedtime', seed: 42, length: 62000, half: [520, 860], steep: [0.36, 0.6], trend: 0.05, skill: 0.75 },
  ];

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------------------------------------------------------------- track
  function makeTrack(def) {
    const rnd = rng(def.seed);
    const range = ([a, b]) => lerp(a, b, rnd());
    const total = def.length + 5000;
    // Alternating crests and troughs joined with cosine ramps.
    const pts = [{ x: -4000, y: 0 }, { x: 900, y: 0 }];
    let up = false;
    while (pts[pts.length - 1].x < def.length - 1200) {
      const p = pts[pts.length - 1];
      const len = range(def.half);
      const m = range(def.steep) + (up ? -def.trend : def.trend);
      pts.push({ x: p.x + len, y: p.y + (up ? 1 : -1) * (len * m * 2) / Math.PI });
      up = !up;
    }
    const last = pts[pts.length - 1];
    pts.push({ x: last.x + 1400, y: last.y - 260 }, { x: total + 6000, y: last.y - 260 });

    const x0 = pts[0].x;
    const n = Math.floor((total + 5000 - x0) / STEP);
    const H = new Float32Array(n + 1);
    const M = new Float32Array(n + 1);
    for (let i = 0, k = 0; i <= n; i++) {
      const x = x0 + i * STEP;
      while (k < pts.length - 2 && x > pts[k + 1].x) k++;
      const a = pts[k], b = pts[k + 1];
      const t = clamp((x - a.x) / (b.x - a.x), 0, 1);
      H[i] = a.y + (b.y - a.y) * (0.5 - 0.5 * Math.cos(Math.PI * t));
      M[i] = ((b.y - a.y) * 0.5 * Math.PI * Math.sin(Math.PI * t)) / (b.x - a.x);
    }
    const sample = (A, x) => {
      const f = clamp((x - x0) / STEP, 0, n - 1.001);
      const i = f | 0;
      return A[i] + (A[i + 1] - A[i]) * (f - i);
    };
    const base = (x) => sample(H, x);
    const baseSlope = (x) => sample(M, x);

    // Things on the road.
    const items = [];
    const ramps = [[], [], [], []];
    const lanesShuffled = () => [0, 1, 2, 3].map((l) => [rnd(), l]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
    let sinceCrate = 0;
    for (let x = 1700; x < def.length - 1500; x += 520 + rnd() * 460) {
      const L = lanesShuffled();
      const r = rnd();
      if (r < 0.26 || sinceCrate > 4) {
        sinceCrate = 0;
        for (const l of L.slice(0, 2 + (rnd() * 2 | 0))) items.push({ type: 'crate', x, lane: l, off: 0 });
      } else {
        sinceCrate++;
        if (r < 0.44) {
          for (const l of L.slice(0, 1 + (rnd() * 2 | 0))) {
            const ramp = { type: 'ramp', x, lane: l, len: 170, h: 52 };
            items.push(ramp);
            ramps[l].push(ramp);
          }
        } else if (r < 0.62) {
          for (const l of L.slice(0, 1 + (rnd() * 2 | 0))) items.push({ type: 'boost', x, lane: l });
        } else if (r < 0.8) {
          for (const l of L.slice(0, 1 + (rnd() * 2 | 0))) items.push({ type: 'mud', x, lane: l, len: 150 });
        } else {
          items.push({ type: 'cow', x, lane: L[0], flip: rnd() < 0.5, hit: 0 });
          if (rnd() < 0.35) items.push({ type: 'cow', x: x + 40, lane: L[1], flip: rnd() < 0.5, hit: 0 });
        }
      }
    }
    const rampAt = (x, lane) => {
      for (const r of ramps[lane]) if (x >= r.x && x <= r.x + r.len) return r;
      return null;
    };
    return {
      def, items, finish: def.length, base, baseSlope,
      ground(x, lane) {
        const r = rampAt(x, lane);
        if (!r) return base(x);
        const t = (x - r.x) / r.len;
        return base(x) + r.h * t * t;
      },
      slope(x, lane) {
        const r = rampAt(x, lane);
        return baseSlope(x) + (r ? (2 * r.h * (x - r.x)) / (r.len * r.len) : 0);
      },
    };
  }

  // ----------------------------------------------------------------- race
  // `playerIndex` of -1 runs the whole field on AI (menu background, tests).
  function createRace({ track = 0, player = 0, seed = 1 } = {}) {
    const trk = makeTrack(TRACKS[track]);
    const rnd = rng(seed * 7919 + 5);
    const events = [];
    const emit = (type, data) => events.push(Object.assign({ type }, data));

    const order = RIDERS.map((_, i) => i);
    if (player >= 0) { order.splice(player, 1); order.splice(5, 0, player); }
    const riders = order.map((ri, slot) => {
      const def = RIDERS[ri];
      const lane = slot % LANES;
      const x = 330 - ((slot / LANES) | 0) * 130 - lane * 14;
      return {
        i: slot, def, isPlayer: ri === player,
        x, y: trk.ground(x, lane), lane, lf: lane, yOff: 0,
        s: 0, vx: 0, vy: 0, ground: true, air: 0, slam: false, floaty: false,
        balance: 100, crash: 0, body: null, bike: null, inv: 0, bumpCd: 0,
        atk: 0, atkCd: 0, atkHit: false, atkWeapon: 'fist', weapon: null, uses: 0, lance: 0,
        combo: 0, boost: 0, wob: 0, tuck: 0, tucked: false, duckT: -1, crank: 0, wheel: 0, ang: 0,
        time: 0, place: slot + 1, done: false, jumpHeld: false, slammable: false,
        stats: { air: 0, best: 0, bonks: 0, falls: 0, perfect: 0, top: 0 },
        ai: { t: rnd() * 0.1, input: {}, laneCd: 1 + rnd() * 2, skill: clamp(TRACKS[track].skill + (rnd() - 0.5) * 0.4, 0.2, 1) },
      };
    });
    const race = {
      track: trk, riders, events, shots: [], t: 0, countdown: 3, started: false,
      player: riders.find((r) => r.isPlayer) || null, finished: 0,
      step, predict, crash, hurt, think,
    };

    const speedOf = (r) => (r.crash > 0 ? 0 : r.ground ? r.s : Math.hypot(r.vx, r.vy));
    race.speedOf = speedOf;
    function addSpeed(r, ds) {
      if (r.ground) r.s = Math.max(0, r.s + ds);
      else r.vx = Math.max(60, r.vx + ds);
    }
    function sync(r) { // velocity components from ground speed
      const m = trk.slope(r.x, r.lane), c = 1 / Math.sqrt(1 + m * m);
      r.vx = r.s * c;
      r.vy = r.s * c * m;
    }

    // Where a rider would come down. Used by the AI and the landing marker.
    function predict(r, { jump = 0, slam = false } = {}) {
      let x = r.x, y = r.y, vx = r.vx, vy = r.vy + jump, t = 0;
      const g = G * (r.def.float || 1) * (slam ? 2.8 : 1), h = 1 / 40;
      while (t < 4) {
        vy -= g * h; x += vx * h; y += vy * h; t += h;
        if (y <= trk.ground(x, r.lane)) break;
      }
      const m = trk.slope(x, r.lane), c = 1 / Math.sqrt(1 + m * m);
      const impact = -(vy - vx * m) * c;
      return { x, t, slope: m, q: impact / Math.hypot(vx, vy), impact };
    }

    function crash(r, by, why) {
      if (r.crash > 0 || r.inv > 0 || r.done) return false;
      const v = Math.max(280, r.ground ? r.s : r.vx);
      r.crash = 1.35;
      r.stats.falls++;
      if (by && by !== r) by.stats.bonks++;
      r.body = { x: r.x, y: r.y + 45, vx: v * 0.85, vy: 480 + rnd() * 220, rot: 0, vr: 9 + rnd() * 7 };
      r.bike = { x: r.x, y: r.y + 15, vx: v * 0.55, vy: 300 + rnd() * 250, rot: r.ang, vr: -5 - rnd() * 8 };
      r.ground = false; r.combo = 0; r.boost = 0; r.lance = 0; r.weapon = null; r.atk = 0; r.slam = false; r.tuck = 0; r.tucked = false;
      emit('crash', { r, by, why, yell: r.def.yells[(rnd() * r.def.yells.length) | 0] });
      return true;
    }

    function hurt(r, dmg, by, why, launch = 0) {
      if (r.crash > 0 || r.inv > 0 || r.done) return false;
      r.balance -= dmg / r.def.tough;
      r.wob = 0.7;
      if (r.balance <= 0) return crash(r, by, why);
      addSpeed(r, -speedOf(r) * 0.16);
      if (launch) hop(r, launch);
      return true;
    }

    function hop(r, v) {
      if (r.ground) { sync(r); r.ground = false; r.air = 0; }
      r.vy = Math.max(r.vy, 0) * 0.6 + v;
      r.slammable = false;
    }

    function moveLane(r, d) {
      const l = clamp(r.lane + d, 0, LANES - 1);
      if (l === r.lane) return;
      if (r.ground) {
        const g = trk.ground(r.x, l);
        if (g < r.y - 6) { sync(r); r.ground = false; r.air = 0; }
        else { r.yOff += r.y - g; r.y = g; }
      }
      r.lane = l;
      r.shove = 0.25;
      emit('lane', { r });
    }

    function attack(r) {
      if (r.atkCd > 0 || r.lance > 0) return;
      const key = r.weapon || 'fist', w = WEAPONS[key];
      r.atkCd = 0.38; r.atkWeapon = key;
      if (w.kind === 'melee') { r.atk = 0.3; r.atkHit = false; emit('swing', { r, key }); }
      if (w.kind === 'lance') { r.lance = w.time; emit('lance', { r }); }
      if (w.kind === 'drop') { trk.items.push({ type: 'banana', x: r.x - 70, lane: r.lane, by: r }); emit('drop', { r }); }
      if (w.kind === 'throw') {
        r.atk = 0.3; r.atkHit = true;
        race.shots.push({ x: r.x + 45, y: r.y + 60, lane: r.lane, vx: (r.ground ? r.s : r.vx) + 750, vy: 120, by: r, life: 2.2, rot: 0 });
        emit('throw', { r });
      }
      if (w.kind === 'blast') {
        emit('blast', { r });
        for (const o of riders) {
          if (o === r || Math.abs(o.x - r.x) > w.reach) continue;
          if (hurt(o, w.dmg, r, 'airhorn', 420)) moveLane(o, rnd() < 0.5 ? -1 : 1);
        }
      }
      if (r.weapon && --r.uses <= 0) r.weapon = null;
    }

    function swingHits(r) {
      const w = WEAPONS[r.atkWeapon];
      let best = null, bd = 1e9;
      for (const o of riders) {
        if (o === r || o.crash > 0 || o.inv > 0 || o.done) continue;
        const dx = o.x - r.x, dl = Math.abs(o.lane - r.lane);
        if (dl > 1 || dx < -w.reach * 0.7 || dx > w.reach || Math.abs(o.y - r.y) > 75) continue;
        const d = Math.abs(dx) + dl * 10;
        if (d < bd) { bd = d; best = o; }
      }
      if (!best) return;
      r.atkHit = true;
      emit('hit', { r, o: best, key: r.atkWeapon });
      hurt(best, w.dmg, r, r.atkWeapon, w.launch);
      addSpeed(r, 60);
    }

    function land(r) {
      const m = trk.slope(r.x, r.lane), c = 1 / Math.sqrt(1 + m * m);
      const v = Math.hypot(r.vx, r.vy);
      const vt = (r.vx + r.vy * m) * c;
      const impact = -(r.vy - r.vx * m) * c;
      const q = impact / v, top = r.def.top;
      r.ground = true; r.y = trk.ground(r.x, r.lane);
      const air = r.air, slam = r.slam;
      r.slam = false; r.air = 0;
      r.s = Math.max(vt, 0);
      if (air > 0.3) {
        r.stats.air += air;
        r.stats.best = Math.max(r.stats.best, air);
        if (m < -0.1 && q < 0.3) {
          // The whole game: long air, then kiss the downhill.
          r.combo = Math.min(r.combo + 1, 5);
          r.s += (60 + 230 * Math.min(air, 2)) * (0.8 + 0.2 * r.combo);
          r.boost = 0.5 + 0.12 * r.combo;
          r.stats.perfect++;
          emit('land', { r, grade: 'perfect', air, impact });
        } else if (q < 0.5 || m < -0.05) {
          r.s = Math.max(r.s, top * 0.6);
          emit('land', { r, grade: 'ok', air, impact });
        } else {
          r.combo = 0;
          if (impact > 1500 * (0.75 + 0.25 * r.def.tough) && !slam) { crash(r, null, 'uphill'); return; }
          r.s = Math.max(r.s * 0.74, top * 0.5);
          r.wob = 0.6;
          emit('land', { r, grade: 'bad', air, impact });
        }
      }
      r.s = Math.min(r.s, top * 2.4);
    }

    function stepCrashed(r, dt) {
      for (const p of [r.body, r.bike]) {
        p.vy -= G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        const g = trk.ground(p.x, r.lane) + (p === r.body ? 14 : 8);
        if (p.y < g) {
          p.y = g;
          if (p === r.body && p.vy < -200) emit('bounce', { r, x: p.x });
          p.vy = Math.abs(p.vy) > 120 ? Math.abs(p.vy) * 0.45 + trk.slope(p.x, r.lane) * p.vx * 0.4 : 0;
          p.vx *= 0.8; p.vr *= 0.75;
        }
      }
      r.x = r.body.x;
      r.y = trk.ground(r.x, r.lane);
      r.crash -= dt;
      if (r.crash <= 0) {
        r.crash = 0; r.body = r.bike = null; r.ground = true; r.air = 0;
        r.s = r.def.top * 0.65; r.balance = 100; r.inv = 1.4; r.wob = 0.4; r.yOff = 0; r.lf = r.lane;
        emit('remount', { r });
      }
    }

    function stepRider(r, inp, dt) {
      for (const k of ['inv', 'bumpCd', 'atkCd', 'boost', 'wob', 'lance', 'shove']) r[k] = Math.max(0, (r[k] || 0) - dt);
      if (r.crash > 0) return stepCrashed(r, dt);
      r.lf += clamp(r.lane - r.lf, -8.5 * dt, 8.5 * dt);
      r.yOff *= Math.exp(-14 * dt);
      r.balance = Math.min(100, r.balance + 11 * dt);
      if (inp.up) moveLane(r, -1);
      // Player's down control: tap for a lane, hold to dive (air) or tuck (downhill).
      // On flat or rising road there is nothing to hold for, so it switches at once.
      if (inp.duck && r.duckT < 0) {
        r.duckT = 0;
        if (r.ground && trk.slope(r.x, r.lane) > TUCK_SLOPE) { moveLane(r, 1); r.duckT = 1; }
      } else if (inp.duck) r.duckT += dt;
      else if (r.duckT >= 0) { if (r.duckT < 0.16) moveLane(r, 1); r.duckT = -1; }
      const low = !!(inp.duck || inp.tuck);
      r.tucked = low && r.ground && trk.slope(r.x, r.lane) < TUCK_SLOPE;
      r.tuck += ((r.tucked ? 1 : 0) - r.tuck) * Math.min(1, dt * (r.tucked ? 12 : 7));
      if (inp.down) moveLane(r, 1);
      if (inp.attack) attack(r);
      if (r.atk > 0) {
        r.atk -= dt;
        if (!r.atkHit && r.atk < 0.22) swingHits(r);
      }

      let top = r.def.top * (r.boost > 0 ? 1.25 : 1) * (r.lance > 0 ? 1.12 : 1);
      let acc = r.def.accel * (r.boost > 0 ? 1.6 : 1);
      if (race.player && !r.isPlayer) top *= 1 + clamp((race.player.x - r.x) / 9000, -0.09, 0.09);

      if (r.ground) {
        const m = trk.slope(r.x, r.lane), c = 1 / Math.sqrt(1 + m * m);
        const gravity = -G * m * c;
        r.s += (gravity > 0 ? gravity * (r.tucked ? 1.55 : 1) : gravity * 0.7) * dt;
        if (inp.pedal && r.s < top) r.s += acc * (1 - 0.7 * Math.pow(r.s / top, 3)) * dt;
        if (r.s > top) r.s -= (r.s - top) * (r.tucked ? 0.03 : 0.14) * dt;
        if (!inp.pedal) r.s -= (50 + r.s * 0.12) * dt;
        if (inp.brake) r.s -= 1500 * dt;
        r.s = clamp(r.s, inp.pedal && !inp.brake && race.started ? 160 : 0, r.def.top * 2.4);
        sync(r);
        if (inp.jump && !r.jumpHeld) {
          r.ground = false; r.air = 0; r.floaty = true; r.slammable = false;
          r.vy += r.def.jump;
          emit('jump', { r });
        } else {
          const vy0 = r.vy;
          r.x += r.vx * dt;
          r.y = trk.ground(r.x, r.lane);
          const m2 = trk.slope(r.x, r.lane);
          // The road is dropping away faster than gravity: take off.
          // Holding down hugs the road over all but the sharpest crests.
          if (r.vx * m2 < vy0 - G * (low ? 2.8 : 1.1) * dt && r.s > 340) {
            r.ground = false; r.air = 0; r.slammable = !inp.jump; r.floaty = false;
          }
        }
      }
      if (!r.ground) {
        if (!inp.jump) { r.slammable = true; r.floaty = false; }
        const slam = low || (!!inp.jump && r.slammable);
        if (slam && !r.slam) emit('slam', { r });
        r.slam = slam;
        const g = G * (r.def.float || 1) * (slam ? 2.8 : r.floaty && r.vy > 0 ? 0.85 : 1);
        r.vy -= g * dt;
        r.x += r.vx * dt; r.y += r.vy * dt;
        r.air += dt;
        if (r.y <= trk.ground(r.x, r.lane)) land(r);
      }
      r.jumpHeld = !!inp.jump;
      const want = r.ground ? Math.atan(trk.slope(r.x, r.lane)) : Math.atan2(r.vy, r.vx) * 0.75 + (r.slam ? -0.28 : 0.06);
      r.ang += (want - r.ang) * Math.min(1, dt * (r.ground ? 22 : 7));
      r.wheel += (r.ground ? r.s : r.vx) * dt;
      if (inp.pedal && !r.tucked) r.crank += (r.ground ? 9 + r.s / 70 : 24) * dt;
      r.pedalling = !!inp.pedal && !r.tucked;
      r.stats.top = Math.max(r.stats.top, speedOf(r));
      if (r.crash <= 0) touchItems(r, dt);
      if (r.done) r.s = Math.min(r.s, 900);
    }

    function touchItems(r, dt) {
      const h = r.y - trk.ground(r.x, r.lane);
      for (const it of race.near) {
        if (it.lane !== r.lane || it.gone) continue;
        const dx = r.x - it.x;
        if (it.type === 'crate') {
          if (it.off <= 0 && Math.abs(dx) < 42 && h < 90) {
            it.off = 3;
            if (!r.weapon) {
              r.weapon = CRATE_WEAPONS[(rnd() * CRATE_WEAPONS.length) | 0];
              r.uses = WEAPONS[r.weapon].uses;
            }
            emit('pickup', { r, x: it.x, lane: it.lane });
          }
        } else if (it.type === 'boost') {
          if (r.ground && dx > -20 && dx < 70 && r.boost < 0.6) {
            r.boost = 1; r.s = Math.max(r.s, r.def.top * 0.9) + 170;
            emit('boost', { r });
          }
        } else if (it.type === 'mud') {
          if (r.ground && dx > 0 && dx < it.len && r.s > 380) {
            r.s -= (r.s - 330) * 4.5 * dt;
            if (rnd() < 0.3) emit('mud', { r });
          }
        } else if (it.type === 'banana') {
          if (r.ground && Math.abs(dx) < 26 && r.inv <= 0) { it.gone = true; crash(r, it.by, 'banana'); return; }
        } else if (it.type === 'cow') {
          if (it.hit <= 0 && Math.abs(dx) < 48) {
            if (h > 26 && r.vy < 0 && h < 72) {
              it.hit = 0.6; r.vy = 680; r.vx += 90; r.slam = false; r.slammable = false; r.air = Math.max(r.air, 0.01);
              emit('moo', { r, x: it.x, lane: it.lane });
            } else if (h <= 26 && r.inv <= 0) {
              it.hit = 0.6;
              emit('moo', { r, x: it.x, lane: it.lane });
              crash(r, null, 'cow');
              return;
            }
          }
        }
      }
    }

    function collide(a, b) {
      if (a.crash > 0 || b.crash > 0 || a.done || b.done) return;
      if (Math.abs(a.lf - b.lf) > 0.55) return;
      const dx = b.x - a.x, dy = b.y - a.y;
      if (Math.abs(dx) > 62) return;
      const [hi, lo] = dy < 0 ? [a, b] : [b, a];
      const gap = Math.abs(dy);
      if (!hi.ground && gap > 26 && gap < 105 && hi.vy < (lo.ground ? lo.s * trk.slope(lo.x, lo.lane) : lo.vy) - 120) {
        if (lo.inv > 0) return;
        const big = hi.slam;
        hi.vy = big ? 620 : 500; hi.vx += 110; hi.slam = false; hi.slammable = false;
        emit('stomp', { r: hi, o: lo });
        crash(lo, hi, 'stomp');
        return;
      }
      if (gap > 40 || a.bumpCd > 0 || b.bumpCd > 0 || a.inv > 0 || b.inv > 0) return;
      a.bumpCd = b.bumpCd = 0.45;
      if (a.shove > 0 || b.shove > 0) { // shoulder barge
        const [p, v] = (a.shove || 0) >= (b.shove || 0) ? [a, b] : [b, a];
        const dir = Math.sign(p.lane - p.lf) || (rnd() < 0.5 ? 1 : -1);
        emit('barge', { r: p, o: v });
        if (hurt(v, 26 * p.def.tough, p, 'barge') && v.crash <= 0) moveLane(v, v.lane + dir < 0 || v.lane + dir > 3 ? -dir : dir);
        return;
      }
      const [back, front] = dx > 0 ? [a, b] : [b, a];
      const diff = speedOf(back) - speedOf(front);
      if (diff <= 0) return;
      addSpeed(front, diff * 0.5);
      addSpeed(back, -diff * 0.45);
      front.wob = 0.35;
      if (diff > 260) hurt(front, diff * 0.06, back, 'rearend');
      emit('bump', { r: back, o: front, diff });
    }

    function lanceCheck(r) {
      if (r.lance <= 0 || r.crash > 0) return;
      for (const o of riders) {
        if (o === r || o.lane !== r.lane || o.crash > 0) continue;
        const dx = o.x - r.x;
        if (dx > 0 && dx < WEAPONS.lance.reach && Math.abs(o.y - r.y) < 80 && crash(o, r, 'lance')) emit('hit', { r, o, key: 'lance' });
      }
    }

    function stepShots(dt) {
      for (const s of race.shots) {
        s.life -= dt; s.vy -= G * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.rot += dt * 14;
        const g = trk.ground(s.x, s.lane) + 14;
        if (s.y < g) { s.y = g; s.vy = 230 + Math.max(0, trk.slope(s.x, s.lane) * s.vx * 0.8); }
        for (const o of riders) {
          if (o === s.by || o.lane !== s.lane || o.crash > 0 || Math.abs(o.x - s.x) > 40 || s.y - o.y > 100 || s.y < o.y - 20) continue;
          if (hurt(o, WEAPONS.cabbage.dmg, s.by, 'cabbage')) { emit('hit', { r: s.by, o, key: 'cabbage' }); s.life = 0; break; }
        }
      }
      race.shots = race.shots.filter((s) => s.life > 0);
    }

    // ------------------------------------------------------------- AI
    function think(r) {
      const a = r.ai, inp = { pedal: true };
      if (r.ground) {
        const m = trk.slope(r.x, r.lane);
        // Hop when it lands us on a downhill, ideally from an upslope.
        if (r.s > 420 && m > -0.15 && rnd() < a.skill * 0.5) {
          const p = predict(r, { jump: r.def.jump });
          if (p.slope < -0.12 && p.q < 0.38 && p.t > 0.5) a.hop = 0.12;
        }
      } else if (r.air > 0.15 && r.vy < 250) {
        const p = predict(r);
        const d = predict(r, { slam: true });
        a.slam = p.q > 0.32 && d.slope < -0.1 && d.q < 0.36 && rnd() < a.skill;
        const under = riders.some((o) => o !== r && o.crash <= 0 && o.lane === r.lane && o.x - r.x > 0 && o.x - r.x < 160 && o.y < r.y - 50);
        if (under && rnd() < 0.3) a.slam = true;
      } else a.slam = false;
      // Decide once per downhill whether to hunch over and coast.
      if (r.ground && trk.slope(r.x, r.lane) < -0.1) { if (a.tuck === undefined) a.tuck = rnd() < a.skill; inp.tuck = a.tuck; }
      else a.tuck = undefined;
      a.hop = Math.max(0, (a.hop || 0) - 0.06);
      inp.jump = r.ground ? a.hop > 0 : a.hop > 0 || a.slam;

      a.laneCd -= 0.06;
      if (a.laneCd <= 0) {
        const v = Math.max(400, speedOf(r));
        let best = r.lane, bs = -1e9;
        for (let l = Math.max(0, r.lane - 1); l <= Math.min(3, r.lane + 1); l++) {
          let s = (l === r.lane ? 6 : 0) + rnd() * 4;
          for (const it of trk.items) {
            const dx = it.x - r.x;
            if (it.lane !== l || it.gone || dx < 40 || dx > v * 0.9) continue;
            if (it.type === 'crate' && !r.weapon && it.off <= 0) s += 14;
            if (it.type === 'boost') s += 12;
            if (it.type === 'ramp') s += 5;
            if (it.type === 'mud') s -= 16 * a.skill;
            if (it.type === 'cow' || it.type === 'banana') s -= 34 * a.skill;
          }
          for (const o of riders) if (o !== r && o.lane === l && o.x > r.x && o.x - r.x < 200 && r.ground) s -= r.lance > 0 ? -20 : 7;
          if (s > bs) { bs = s; best = l; }
        }
        if (best !== r.lane) { inp[best < r.lane ? 'up' : 'down'] = true; a.laneCd = 0.35 + rnd() * 0.5; }
      }

      if (r.atkCd <= 0 && race.t > 3) {
        const w = WEAPONS[r.weapon || 'fist'];
        const near = (f) => riders.some((o) => o !== r && o.crash <= 0 && o.inv <= 0 && !o.done && f(o, o.x - r.x));
        let go = false;
        if (w.kind === 'melee') go = near((o, dx) => Math.abs(o.lane - r.lane) <= 1 && dx > -w.reach * 0.6 && dx < w.reach && Math.abs(o.y - r.y) < 70) && rnd() < 0.09 + 0.06 * a.skill;
        if (w.kind === 'lance') go = near((o, dx) => o.lane === r.lane && dx > 60 && dx < 600);
        if (w.kind === 'throw') go = near((o, dx) => o.lane === r.lane && dx > 80 && dx < 700) && rnd() < 0.15;
        if (w.kind === 'drop') go = near((o, dx) => o.lane === r.lane && dx < -100 && dx > -700) && rnd() < 0.12;
        if (w.kind === 'blast') go = near((o, dx) => Math.abs(dx) < 350) && rnd() < 0.06;
        inp.attack = go;
      }
      a.input = inp;
    }

    function step(input = {}) {
      const dt = DT;
      if (!race.started) {
        const before = Math.ceil(race.countdown);
        race.countdown -= dt;
        if (race.countdown <= 0) { race.started = true; emit('go', {}); }
        else if (Math.ceil(race.countdown) !== before) emit('count', { n: Math.ceil(race.countdown) });
        for (const r of riders) if (r.isPlayer && input.pedal) r.crank += dt * 20;
        return;
      }
      race.t += dt;
      race.near = trk.items.filter((it) => it.near);
      if (((race.t / dt) | 0) % 12 === 0 || !race.near.length) {
        for (const it of trk.items) it.near = !it.gone && riders.some((r) => Math.abs(r.x - it.x) < 520);
      }
      for (const it of trk.items) {
        if (it.off > 0) it.off -= dt;
        if (it.hit > 0) it.hit -= dt;
      }
      for (const r of riders) {
        let inp = input;
        if (!r.isPlayer || r.done) {
          r.ai.t -= dt;
          if (r.ai.t <= 0) { r.ai.t = 0.06; think(r); }
          inp = r.done ? { pedal: false, brake: r.s > 500 } : r.ai.input;
        }
        stepRider(r, inp, dt);
        if (!r.isPlayer) { inp.up = inp.down = inp.attack = false; }
        if (!r.done && r.x >= trk.finish) {
          r.done = true; r.time = race.t; r.place = ++race.finished; r.balance = 100;
          emit('finish', { r });
        }
        lanceCheck(r);
      }
      for (let i = 0; i < riders.length; i++) for (let j = i + 1; j < riders.length; j++) collide(riders[i], riders[j]);
      stepShots(dt);
      const rest = riders.filter((r) => !r.done).sort((a, b) => b.x - a.x);
      rest.forEach((r, i) => { r.place = race.finished + i + 1; });
    }
    race.near = [];
    return race;
  }

  const api = { G, DT, LANES, RIDERS, WEAPONS, TRACKS, makeTrack, createRace, clamp, lerp, rng };
  root.Sim = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
