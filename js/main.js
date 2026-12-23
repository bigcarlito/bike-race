// Loop, camera, input, effects, HUD and menus.
(function () {
  'use strict';
  const { RIDERS, TRACKS, WEAPONS, DT, clamp, lerp } = Sim;
  const { LANE_H, BACK, BAND, THEMES } = Scene;
  const { line, blob, poly, INK } = Riders;
  const $ = (id) => document.getElementById(id);
  const TAU = Math.PI * 2, rand = (a, b) => a + Math.random() * (b - a), pick = (a) => a[(Math.random() * a.length) | 0];
  const FONT = 'Bangers, Impact, sans-serif';
  const cv = $('game'), c = cv.getContext('2d', { alpha: false });
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = matchMedia('(pointer: coarse)').matches;
  document.documentElement.classList.toggle('touch', isTouch);

  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem('farce.' + k)); return v === null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem('farce.' + k, JSON.stringify(v)); } catch (e) { /* fine */ } };

  let race, mode = 'menu', time = 0, acc = 0, last = 0, slowmo = 0, shake = 0, endT = 0, hint = '';
  let sel = clamp(load('rider', 0) | 0, 0, 7), trackSel = clamp(load('track', 0) | 0, 0, 2);
  let parts = [], texts = [], say = { t: 0, text: '' }, mark = null, markT = 0, newbie = load('races', 0) < 2;
  const learnt = Object.assign({ dive: 0, tuck: 0 }, load('learnt', {}));
  const cam = {
    x: 0, y: 0, z: 1, W: 1, H: 1, bob: 0, ax: 0.26, ay: 0.55,
    sx(x) { return (x - this.x) * this.z + this.W * this.ax; },
    sy(y, lane) { return (this.y - y) * this.z + this.H * this.ay + lane * LANE_H * this.z; },
    wx(s) { return (s - this.W * this.ax) / this.z + this.x; },
  };

  let dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cam.W = innerWidth; cam.H = innerHeight;
    cam.ay = isTouch && cam.H > cam.W ? 0.38 : 0.55;
    cv.width = Math.round(cam.W * dpr); cv.height = Math.round(cam.H * dpr);
  }
  addEventListener('resize', resize); resize();

  // ---------------------------------------------------------------- input
  const held = {}, pressed = {};
  const KEYS = { ArrowRight: 'pedal', KeyD: 'pedal', ArrowLeft: 'brake', KeyA: 'brake', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'jump', KeyX: 'attack', KeyJ: 'attack', ControlRight: 'attack' };
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyM' && !e.repeat) muteBtn();
    if (mode !== 'race') {
      if (e.code === 'Escape' && mode === 'paused') pause(false);
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') return pause(true);
    if (e.code === 'KeyR' && !e.repeat && !e.metaKey && !e.ctrlKey) return begin();
    const k = KEYS[e.code];
    if (!k) return;
    e.preventDefault();
    if (!e.repeat) { held[k] = true; pressed[k] = true; }
  });
  addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) held[k] = false; });
  const releaseAll = () => { for (const k in held) held[k] = false; for (const k in pressed) pressed[k] = false; fingers.clear(); padState(); };
  addEventListener('blur', () => { releaseAll(); if (mode === 'race') pause(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'race') pause(true); });

  // Thumbs may slide from one pad to another without lifting.
  const fingers = new Map(), pads = [...document.querySelectorAll('.pad')];
  function padAt(x, y) {
    let best = null, bd = 1e9;
    for (const p of pads) { const r = p.getBoundingClientRect(), d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2); if (d < r.width * 0.72 && d < bd) { bd = d; best = p; } }
    return best;
  }
  function padState() { const on = new Set(fingers.values()); for (const p of pads) { const k = p.dataset.k; if (p.classList.toggle('on', on.has(p)) || p.was) held[k] = on.has(p); p.was = on.has(p); } }
  const touch = (e) => { const p = padAt(e.clientX, e.clientY); if (p && fingers.get(e.pointerId) !== p) pressed[p.dataset.k] = true; fingers.set(e.pointerId, p); padState(); e.preventDefault(); };
  $('pads').addEventListener('pointerdown', touch);
  addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) touch(e); }, { passive: false });
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, (e) => { if (fingers.delete(e.pointerId)) padState(); });
  addEventListener('contextmenu', (e) => { if (mode === 'race') e.preventDefault(); });

  // -------------------------------------------------------------- effects
  const kinds = {
    dust: (x, y, o) => ({ life: rand(0.35, 0.8), vx: rand(-90, 60), vy: rand(20, 130), g: -40, r: rand(5, 13), grow: 22, ...o }),
    spark: (x, y, o) => ({ life: rand(0.3, 0.6), vx: rand(-420, 420), vy: rand(80, 560), g: 1300, r: rand(3, 6), grow: 0, ...o }),
    bit: (x, y, o) => ({ life: rand(0.7, 1.4), vx: rand(-260, 420), vy: rand(200, 700), g: 1300, r: rand(3, 8), grow: 0, rot: 0, vr: rand(-14, 14), ...o }),
    feather: (x, y, o) => ({ life: rand(1, 2), vx: rand(-160, 260), vy: rand(60, 320), g: 130, r: rand(5, 8), grow: 0, rot: rand(0, 6), vr: rand(-6, 6), ...o }),
  };
  function puff(kind, n, x, y, lane, o = {}) { for (let i = 0; i < n && parts.length < 420; i++) { const p = kinds[kind](x, y, o); p.kind = kind; p.x = x + rand(-10, 10); p.y = y + rand(0, 8); p.lane = lane; p.max = p.life; parts.push(p); } }
  function shout(text, r, o = {}) { texts.push({ text, r, x: r.x, y: r.y + 120, lane: r.lane, t: 0, dur: 1, size: 34, col: '#fff', burst: false, ...o }); if (texts.length > 14) texts.shift(); }
  function announce(text, t = 2.6) { say = { text, t }; }

  const HIT = { fist: ['BONK!', 'BIFF!', 'POW!'], baguette: ['CRUST!', 'PAIN!', 'STALE!'], trout: ['SLAP!', 'WET!', 'FISHED!'], lance: ['EN GARDE!', 'JOUSTED!'], cabbage: ['CABBAGED!', 'COLESLAW!'] };
  const LINES = {
    stomp: ['{r} has parked on {o}.', '{o} is now a trampoline.', 'That is not a designated seat, {r}.', '{o} will need a new helmet. And neck.'],
    cow: ['{r} has met the cow. The cow is unimpressed.', 'Right of way: cow.', '{r}, that was a whole cow.'],
    banana: ['The oldest trick in the peloton.', '{r} slipped on a fruit in the year of our lord.'],
    uphill: ['{r} has attempted to land inside a hill.', 'Wrong side of the hill, {r}.', 'Gravity 1, {r} 0.'],
    trout: ['{o} has been slapped with a licensed trout.', 'The judges confirm: that was a trout.'],
    baguette: ['{o} receives a balanced breakfast.', 'Bread violence from {r}.'],
    lance: ['{o} has been jousted. It is 2 p.m. on a Tuesday.', 'Four lanes, one lance.'],
    cabbage: ['{o} has now had one of their five a day.'],
    airhorn: ['{r} has chosen noise.'],
    fist: ['{r} disagrees with {o}, manually.'],
    barge: ['{r} did not check their mirrors.'],
    rearend: ['{r} was following too closely.'],
    air: ['{r} is now regulated airspace.', '{r} has requested a window seat.', 'Bird watchers are taking notes on {r}.'],
    last: ['A brave tactical last place.', 'You are winning the race from behind.'],
  };
  const fill = (s, r, o) => { // keep second-person grammar out of trouble by using names
    const n = (q) => (q ? q.def.name : ''); return s.replace('{r}', n(r)).replace('{o}', n(o));
  };
  const onScreen = (r) => { const s = cam.sx(r.x); return s > -60 && s < cam.W + 60; };

  function handle(e) {
    const p = race.player, r = e.r, me = r && r.isPlayer, inRace = mode === 'race' || mode === 'finish';
    const vis = r && onScreen(r), S = inRace ? Sound.sfx : {}, dust = THEMES[race.track.def.id].dust;
    const snd = (k, ...a) => { if (S[k] && (vis || me)) S[k](...a); };
    const story = (k, a, b) => { if (inRace && LINES[k] && (me || (e.o && e.o.isPlayer) || (e.by && e.by.isPlayer) || (vis && say.t <= 0))) announce(fill(pick(LINES[k]), a, b)); };
    switch (e.type) {
      case 'count': if (inRace) Sound.sfx.count(); break;
      case 'go': if (inRace) Sound.sfx.go(); break;
      case 'jump': snd('jump'); puff('dust', 4, r.x, r.y, r.lane, { col: dust }); break;
      case 'slam': if (me) snd('slam'); break;
      case 'land':
        if (vis) puff('dust', e.grade === 'perfect' ? 14 : 7, r.x, r.y, r.lane, { col: dust });
        if (me) {
          if (e.grade === 'perfect') { shout(r.combo > 1 ? `Smooth x${r.combo}` : 'Smooth!', r, { col: '#ffd21f', size: 36 + r.combo * 5 }); snd('perfect', r.combo); }
          else { snd('thud'); if (e.grade === 'bad') { shout(pick(['Ow, uphill', 'Thud', 'My wheels!', 'Oof']), r, { col: '#ff8a7a', size: 30 }); shake = Math.max(shake, 6); } }
          if (e.air > 1.7 && Math.random() < 0.5) announce(fill(pick(LINES.air), r));
        } break;
      case 'crash':
        if (vis) { puff('bit', 9, r.x, r.y + 30, r.lane, { col: Riders.LOOKS[r.def.id].frame }); puff('dust', 12, r.x, r.y, r.lane, { col: dust }); if (r.def.id === 'clucky') puff('feather', 22, r.x, r.y + 50, r.lane, { col: '#fff' }); shout(e.yell, r, { bubble: true, dur: 1.4, size: 25 }); }
        snd('crash'); if (me) { shake = 16; slowmo = 0.3; }
        if (e.by && e.by.isPlayer && e.by !== r) slowmo = Math.max(slowmo, 0.22);
        if (e.why === 'cow' || e.why === 'uphill' || e.why === 'banana') story(e.why, r); else story(e.why, e.by || r, r);
        break;
      case 'stomp': shout('SQUISH!', e.o, { burst: true, size: 44 }); snd('boing'); break;
      case 'hit': if (vis) { shout(pick(HIT[e.key]), e.o, { burst: true, size: 36, dur: 0.6 }); puff('spark', 9, e.o.x, e.o.y + 60, e.o.lane, { col: e.key === 'cabbage' ? '#7cc653' : e.key === 'baguette' ? '#e2b06a' : '#ffd21f' }); if (e.o.def.id === 'clucky') puff('feather', 5, e.o.x, e.o.y + 50, e.o.lane, { col: '#fff' }); } snd(e.key === 'trout' ? 'slap' : 'punch'); if (e.o.isPlayer) shake = Math.max(shake, 8); break;
      case 'barge': if (vis) shout('OI!', e.o, { size: 30 }); snd('thud'); break;
      case 'bump': if (vis && e.diff > 150) { shout('BUMP', e.o, { size: 26 }); snd('thud'); } break;
      case 'moo': if (vis) shout('MOOO!', { x: e.x, y: race.track.base(e.x) - 30, lane: e.lane }, { bubble: true, size: 28 }); snd('moo'); snd('boing'); break;
      case 'pickup': if (me) { snd('pickup'); if (r.weapon) shout(WEAPONS[r.weapon].name + '!', r, { size: 32, col: '#ffe9a0' }); } break;
      case 'boost': if (me) { snd('boost'); shout('Espresso!', r, { col: '#ffd21f' }); } break;
      case 'blast': if (vis) { shout('HOOOONK!', r, { burst: true, size: 50 }); shake = Math.max(shake, 8); } snd('horn'); story('airhorn', r); break;
      case 'lance': if (vis) shout('CHAAARGE!', r, { bubble: true, size: 26 }); snd('bell'); break;
      case 'throw': case 'swing': if (me) snd('jump'); break;
      case 'mud': if (vis) puff('dust', 2, r.x - 20, r.y, r.lane, { col: '#5a3820', vy: rand(80, 260), g: 700, r: 5 }); if (me && Math.random() < 0.3) snd('squelch'); break;
      case 'bounce': if (vis) { puff('dust', 5, e.x, race.track.base(e.x), r.lane, { col: dust }); snd('thud'); } break;
      case 'remount': if (me) snd('bell'); break;
      case 'finish': if (me && mode === 'race') { mode = 'finish'; endT = 2.2; Sound.music(false); r.place <= 3 ? Sound.sfx.win() : Sound.sfx.lose(); puff('bit', 60, r.x + 200, r.y + 260, 1, {}); parts.slice(-60).forEach((q) => { q.col = pick(['#ffd21f', '#e0342c', '#4fd6ff', '#7ee04f', '#ff7ac8']); q.vx += 700; q.life = q.max = rand(1, 2.4); q.g = 500; }); announce(p.place === 1 ? 'Against all evidence, first place.' : `Finished ${ord(p.place)}. The crowd goes mild.`, 4); } break;
    }
  }
  const ord = (n) => n + (['th', 'st', 'nd', 'rd'][n] || 'th');

  // ------------------------------------------------------------- update
  function star() { return race.player || race.riders.reduce((a, b) => (a.crash ? b : b.x > a.x && !b.done ? b : a)); }
  let focus = null, focusT = 0;
  function moveCam(dt, snap) {
    if (!race.player) { focusT -= dt; if (!focus || focusT <= 0 || focus.done) { focus = star(); focusT = 7; } } else focus = race.player;
    const r = focus, W = cam.W, H = cam.H, trk = race.track;
    const v = r.crash > 0 ? 500 : race.speedOf(r), h = Math.max(0, r.y - trk.base(r.x));
    const z0 = clamp(Math.min(W / 1080, H / 560), 0.5, 2.4);
    const want = z0 / (1 + 0.26 * clamp((v - 500) / 1300, 0, 1) + Math.min(0.85, h * 0.0013));
    const k = snap ? 1 : 1 - Math.exp(-2.6 * dt);
    cam.z += (want - cam.z) * k;
    cam.x = snap ? r.x : cam.x + (r.x - cam.x) * (1 - Math.exp(-16 * dt));
    const ahead = lerp(trk.base(r.x + 60), trk.base(r.x + 250 + v * 0.45), 0.5);
    const ty = Math.max(ahead + Math.min(h, 900) * 0.3, r.y - (H * cam.ay * 0.62) / cam.z);
    const oy = cam.y; cam.y += (ty - cam.y) * (snap ? 1 : 1 - Math.exp(-7 * dt));
    cam.bob = snap ? 0 : cam.bob * Math.exp(-1.5 * dt) + (cam.y - oy) * 0.12;
  }

  function update(dt) {
    time += dt;
    if (slowmo > 0) { slowmo -= dt; acc += dt * 0.3; } else acc += dt;
    if (mode === 'race' || mode === 'finish' || mode === 'menu') {
      let firstStep = true;
      while (acc >= DT) {
        acc -= DT;
        race.step({ pedal: held.pedal, brake: held.brake, jump: held.jump || (firstStep && pressed.jump), up: firstStep && pressed.up, duck: held.down || (firstStep && pressed.down), attack: firstStep && pressed.attack });
        if (firstStep) for (const k in pressed) pressed[k] = false;
        firstStep = false;
      }
      for (const e of race.events.splice(0)) handle(e);
    } else acc = 0;
    const p = race.player;
    moveCam(dt);
    // Continuous dirt from wheels.
    for (const r of race.riders) if (r.ground && r.s > 300 && Math.random() < dt * (r.boost > 0 ? 70 : r.s / 45) && onScreen(r)) puff('dust', 1, r.x - 34, r.y, r.lane, { col: r.boost > 0 ? '#ffb21f' : THEMES[race.track.def.id].dust });
    for (const q of parts) { q.life -= dt; q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.r += q.grow * dt; if (q.vr) q.rot += q.vr * dt; }
    parts = parts.filter((q) => q.life > 0);
    for (const t of texts) t.t += dt;
    texts = texts.filter((t) => t.t < t.dur);
    say.t -= dt; shake *= Math.exp(-7 * dt);
    if (p) {
      markT -= dt;
      if (!p.ground && p.crash <= 0 && !p.done) { if (markT <= 0 || !mark) { mark = race.predict(p, { slam: p.slam }); markT = 0.03; } } else mark = null;
      if (mode === 'race') {
        Sound.ambience(race.speedOf(p) * (1 + 0.45 * p.tuck), !p.ground, p.ground && !p.pedalling && p.s > 200);
        coach(p);
        if (p.place === 8 && race.t > 15 && say.t < -14) announce(pick(LINES.last));
      }
    }
    if (mode === 'finish' && (endT -= dt) <= 0) results();
  }

  function coach(p) {
    const K = (k, t) => (isTouch ? t : k);
    hint = '';
    // Diving and tucking are taught until they have been used a few times.
    const diving = p.slam && held.down;
    if (diving && !p.wasDiving && learnt.dive < 4) { learnt.dive++; save('learnt', learnt); }
    if (p.tuck > 0.9 && !p.wasTucked && learnt.tuck < 4) { learnt.tuck++; save('learnt', learnt); }
    p.wasDiving = diving; p.wasTucked = p.tuck > 0.9;
    if (race.started && p.crash <= 0) {
      if (!p.ground && learnt.dive < 4 && p.air > 0.15 && mark && mark.q > 0.35) { hint = `Landing uphill! Hold ${K('↓', 'the down arrow')} to dive sooner`; return; }
      if (p.ground && p.tuck < 0.3 && learnt.tuck < 4 && race.track.slope(p.x, p.lane) < -0.15) { hint = `Downhill! Hold ${K('↓', 'the down arrow')} to tuck`; return; }
    }
    if (!newbie) return;
    if (!race.started) hint = K('Hold → to pedal', 'Hold the green button to pedal');
    else if (race.t < 30) {
      if (p.crash > 0) return;
      if (!p.pedalling && p.ground) hint = K('Hold → to pedal', 'Hold the green button to pedal');
      else if (p.ground && race.track.slope(p.x, p.lane) > 0.12) hint = `Tap ${K('Space', 'Jump')} near the crest`;
      else if (p.weapon) hint = `${K('X', 'Bonk')} uses your ${WEAPONS[p.weapon].name.toLowerCase()}`;
      else if (race.t > 6) hint = `${K('Tap ↑ ↓ to', 'Tap the arrows to')} change lane. Grab the ? boxes`;
    }
  }

  // ------------------------------------------------------------- drawing
  function drawShadow(r, x, y) {
    const g = race.track.ground(x, r.lane), h = Math.max(0, y - g), s = 1 / (1 + h / 260);
    c.save(); c.translate(cam.sx(x), cam.sy(g, r.lf) + 3 * cam.z); c.rotate(-Math.atan(race.track.slope(x, r.lane)));
    c.globalAlpha = 0.42 * Math.max(0.35, s); c.fillStyle = INK; c.beginPath(); c.ellipse(0, 0, 50 * cam.z * Math.max(0.45, s), 8 * cam.z, 0, 0, TAU); c.fill(); c.restore();
  }
  function pose(r) {
    return { t: time + r.i * 3.1, wheel: r.wheel, crank: r.crank, air: r.ground ? 0 : r.air + 0.01, slam: r.slam, tuck: r.tuck, fast: race.speedOf(r) > r.def.top * 1.15, scared: r.crash > 0 || r.wob > 0 || (!r.ground && r.air > 0.75 && !r.slam), atk: r.atk > 0 ? r.atk / 0.3 : 0, weapon: r.atk > 0 ? r.atkWeapon : r.weapon, lance: r.lance > 0, wob: r.wob * 2 };
  }
  function drawRider(r) {
    if (cam.sx(r.x) < -250 || cam.sx(r.x) > cam.W + 250) return;
    const s = cam.z * (0.94 + r.lf * 0.035), p = pose(r), id = r.def.id;
    if (r.crash > 0) {
      drawShadow(r, r.body.x, r.body.y); drawShadow(r, r.bike.x, r.bike.y);
      c.save(); c.translate(cam.sx(r.bike.x), cam.sy(r.bike.y, r.lf)); c.rotate(-r.bike.rot); c.scale(s, s); c.translate(0, 25); Riders.bike(c, id, p); c.restore();
      c.save(); c.translate(cam.sx(r.body.x), cam.sy(r.body.y, r.lf)); c.rotate(r.body.rot); c.scale(s, s); Riders.person(c, id, p, false); c.restore();
      return;
    }
    if (r.inv > 0 && ((time * 14) | 0) % 2) c.globalAlpha = 0.45;
    const y = r.y + r.yOff;
    c.save(); c.translate(cam.sx(r.x), cam.sy(y, r.lf)); c.rotate(-r.ang + Math.sin(time * 34) * 0.09 * Math.min(1, r.wob * 2));
    c.scale(s, s);
    if (r.slam) { c.scale(0.94, 1.08); c.globalAlpha *= 0.8; for (const x of [-30, 0, 30]) line(c, [[x, -120], [x - 8, -165]], 4, '#fff', 0); c.globalAlpha = 1; }
    Riders.rider(c, id, p); drawWind(r); c.restore(); c.globalAlpha = 1;
  }

  // Air splitting over a tucked rider, in the rider's own space (facing right).
  // Each ribbon slides front to back along a path that humps over helmet and back.
  const gust = (r) => r.tuck * clamp((race.speedOf(r) - 550) / 650, 0, 1);
  function ribbon(c, at, from, len, w, alpha, curl) {
    // One filled sliver, so overlapping strokes never show as dots.
    const N = 14, pts = [], side = [];
    for (let i = 0; i <= N; i++) pts.push(at(from + (len * i) / N));
    for (let i = 0; i <= N; i++) {
      const p = pts[Math.max(0, i - 1)], q = pts[Math.min(N, i + 1)], d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const h = 0.4 + (w / 2) * Math.sin(Math.PI * Math.min(1, (i / N) * 0.85 + (curl > 0 ? 0 : 0.15)));
      side.push([(-(q[1] - p[1]) / d) * h, ((q[0] - p[0]) / d) * h]);
    }
    c.beginPath();
    for (let i = 0; i <= N; i++) c.lineTo(pts[i][0] + side[i][0], pts[i][1] + side[i][1]);
    for (let i = N; i >= 0; i--) c.lineTo(pts[i][0] - side[i][0], pts[i][1] - side[i][1]);
    c.closePath(); c.globalAlpha = alpha; c.fillStyle = '#fff'; c.fill();
    c.strokeStyle = '#fff'; c.lineCap = 'round'; const prev = pts[N];
    if (curl > 0) { c.lineWidth = w * 0.6; c.beginPath(); c.arc(prev[0], prev[1] - curl, curl, Math.PI / 2, Math.PI * 1.9); c.stroke(); }
    c.globalAlpha = 1;
  }
  function drawWind(r) {
    const g = gust(r) * (r.isPlayer ? 1 : 0.5); if (g < 0.05) return;
    const top = -Riders.LOOKS[r.def.id].bike.hip[1] + 26, t = calm ? 0.4 : time;
    for (let i = 0; i < 7; i++) {
      const ph = (t * (1.7 + (i % 3) * 0.35) + i * 0.37) % 1, lift = i * 9;
      const at = (u) => { const x = 105 - u * 270, hump = Math.exp(-(((x - 12) / 62) ** 2)); return [x, -(top * 0.42 + lift * 0.7) - hump * (top * 0.6) - Math.sin(u * 9 + t * 11 + i) * 3 * u]; };
      ribbon(c, at, ph * 0.75, 0.4, 5, g * 0.95 * Math.sin(Math.PI * ph), i % 3 === 0 && ph > 0.45 ? 7 : 0);
    }
    // bow wave in front of the nose
    c.strokeStyle = '#fff'; c.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const k = (t * 3 + i / 3) % 1; c.globalAlpha = g * 0.6 * (1 - k); c.lineWidth = 3; c.beginPath(); c.arc(18 - k * 16, -top * 0.62, 50 + k * 16, -0.75, 0.55); c.stroke(); }
    c.globalAlpha = 1;
  }
  // Big gusts sweeping back across the view, parallel to the hill.
  function drawGusts(p) {
    const g = gust(p); if (g < 0.1 || calm) return;
    const m = race.track.slope(p.x, p.lane), W = cam.W, x0 = cam.sx(p.x), y0 = cam.sy(p.y, p.lf);
    for (let i = 0; i < 7; i++) {
      const T = time * (1.25 + (i % 4) * 0.22) + i * 0.41, ph = T % 1, n = Math.floor(T) * 7 + i, off = -220 + (((n * 97) % 100) / 100) * 330;
      const at = (u) => { const x = W * 1.15 - u * W * 1.4; return [x, y0 - (x - x0) * m * 0.8 + off * cam.z + Math.sin(u * 7 + n) * 11]; };
      ribbon(c, at, ph * 0.85, 0.26, 6 * cam.z, g * 0.45 * Math.sin(Math.PI * ph), ph > 0.3 && n % 2 ? 13 * cam.z : 0);
    }
  }

  function outlined(text, x, y, size, col, align = 'center', ink = 6) {
    c.font = `${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = ink; c.strokeStyle = INK; c.strokeText(text, x, y); c.fillStyle = col; c.fillText(text, x, y);
  }
  function drawText(t) {
    const live = t.r.lf !== undefined && !t.burst, r = t.r;
    const x = cam.sx(live ? r.x : t.x), k = Math.min(1, t.t * 9), pop = k * (1.25 - 0.25 * Math.min(1, t.t * 6)), ui = clamp(cam.z, 0.7, 1.3);
    const y = cam.sy(live ? r.y + 140 : t.y, t.lane) - t.t * (t.bubble ? 8 : 46) * ui;
    c.save(); c.globalAlpha = Math.min(1, (t.dur - t.t) * 5); c.translate(clamp(x, 70, cam.W - 70), Math.max(y, 74)); c.scale(pop * ui, pop * ui);
    c.font = `${t.size}px ${FONT}`; const w = c.measureText(t.text).width;
    if (t.burst) {
      c.rotate(-0.1); const pts = []; const n = 13; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU, q = i % 2 ? 0.72 : 1.12 + ((i * 7) % 5) * 0.05; pts.push([Math.cos(a) * (w * 0.62 + 24) * q, Math.sin(a) * (t.size * 0.95 + 8) * q]); }
      poly(c, pts, '#ffd21f', 4); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#e0342c'; c.lineWidth = 5; c.strokeStyle = INK; c.strokeText(t.text, 0, 2); c.fillText(t.text, 0, 2);
    } else if (t.bubble) {
      const h = t.size * 0.85; c.beginPath(); c.roundRect(-w / 2 - 14, -h, w + 28, h * 2, 14); c.moveTo(-8, h); c.lineTo(-16, h + 18); c.lineTo(10, h); c.fillStyle = '#fff'; c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); c.fill();
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText(t.text, 0, 1);
    } else outlined(t.text, 0, 0, t.size, t.col);
    c.restore();
  }

  function drawParts(lane) {
    for (const q of parts) {
      if (q.lane !== lane) continue;
      const x = cam.sx(q.x), y = cam.sy(q.y, q.lane), a = q.life / q.max;
      c.globalAlpha = q.kind === 'dust' ? a * 0.55 : Math.min(1, a * 3); c.fillStyle = q.col || '#fff';
      if (q.kind === 'dust' || q.kind === 'spark') { c.beginPath(); c.arc(x, y, q.r * cam.z, 0, TAU); c.fill(); }
      else { c.save(); c.translate(x, y); c.rotate(q.rot); c.beginPath(); if (q.kind === 'feather') c.ellipse(0, 0, q.r * 1.7 * cam.z, q.r * 0.6 * cam.z, 0, 0, TAU); else c.rect(-q.r * cam.z, -q.r * 0.5 * cam.z, q.r * 2 * cam.z, q.r * cam.z); c.fill(); c.lineWidth = 1.5; c.strokeStyle = INK; c.stroke(); c.restore(); }
    }
    c.globalAlpha = 1;
  }

  function draw() {
    const W = cam.W, H = cam.H, trk = race.track, id = trk.def.id;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    Scene.backdrop(c, id, cam, W, H);
    c.save();
    if (shake > 0.4 && !calm) c.translate(rand(-shake, shake) * 0.6, rand(-shake, shake) * 0.6);
    Scene.road(c, race, cam, W, H);
    Scene.banner(c, race, cam, 420, 'START', false); Scene.banner(c, race, cam, trk.finish, 'FINISH', false);
    for (const r of race.riders) if (r.crash <= 0) drawShadow(r, r.x, r.y);
    if (mark) { // where you will come down: green good, red bad
      const good = mark.slope < -0.1 && mark.q < 0.3, x = cam.sx(mark.x), y = cam.sy(trk.ground(mark.x, race.player.lane), race.player.lane), z = cam.z;
      c.save(); c.translate(clamp(x, 20, W - 40), Math.min(y, H - 90)); c.rotate(-Math.atan(mark.slope)); c.globalAlpha = 0.95;
      const col = good ? '#7ee04f' : mark.q < 0.5 ? '#ffd21f' : '#ff4a3d', b = 5 * Math.sin(time * 14);
      c.lineWidth = 9 * z; c.strokeStyle = INK; c.beginPath(); c.ellipse(0, 0, 46 * z, 11 * z, 0, 0, TAU); c.stroke(); c.lineWidth = 5 * z; c.strokeStyle = col; c.stroke();
      poly(c, [[-15 * z, (-40 + b) * z], [15 * z, (-40 + b) * z], [0, (-16 + b) * z]], col, 4 * z); c.restore();
    }
    const items = trk.items.filter((i) => !i.gone);
    const flat = (i) => i.type === 'mud' || i.type === 'boost' || i.type === 'ramp';
    for (let l = 0; l < 4; l++) for (const i of items) if (i.lane === l && flat(i)) Scene.item(c, i, race, cam, time);
    for (let l = 0; l < 4; l++) {
      for (const i of items) if (i.lane === l && !flat(i)) Scene.item(c, i, race, cam, time);
      drawParts(l);
      for (const r of race.riders) if (Math.round(r.lf) === l) drawRider(r);
      for (const s of race.shots) if (s.lane === l) Riders.cabbage(c, cam.sx(s.x), cam.sy(s.y, l), 14 * cam.z, s.rot);
    }
    Scene.banner(c, race, cam, 420, 'START', true); Scene.banner(c, race, cam, trk.finish, 'FINISH', true);
    Scene.foreground(c, race, cam, W);
    const p = race.player;
    const v = p ? race.speedOf(p) : 0;
    if (!calm && p && v > 1050) { // speed lines
      c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.lineCap = 'round'; const n = Math.min(22, (v - 1000) / 45);
      c.globalAlpha = 0.45; c.beginPath(); for (let i = 0; i < n; i++) { const y = rand(0, H * 0.9), x = rand(0, W), l = rand(60, 220); c.moveTo(x, y); c.lineTo(x + l, y); } c.stroke(); c.globalAlpha = 1;
    }
    if (p) drawGusts(p);
    for (const t of texts) if (mode !== 'menu' || !t.r.isPlayer) drawText(t);
    if (p && mode !== 'menu') { if (p.crash <= 0) { const x = cam.sx(p.x), y = cam.sy(p.y, p.lf) - (138 + Math.sin(time * 6) * 4) * cam.z; if (y > 8 && !texts.some((t) => t.r === p)) poly(c, [[x - 11, y - 14], [x + 11, y - 14], [x, y]], '#ffd21f', 4); else if (y <= 8) poly(c, [[x - 12, 24], [x + 12, 24], [x, 8]], '#ffd21f', 4); } }
    c.restore();
    if (p && mode !== 'menu') hud(p, v);
  }

  function hud(p, v) {
    const W = cam.W, H = cam.H, u = clamp(Math.min(W / 900, H / 460), 0.72, 1.25);
    // progress
    const tall = isTouch && H > W; // portrait phones: keep the HUD clear of the thumb pads
    const x0 = Math.max(150, W * 0.5 - Math.min(W * 0.27, 280)), x1 = Math.min(W - 108, W * 0.5 + Math.min(W * 0.27, 280)), y = 30;
    line(c, [[x0, y], [x1, y]], 7, '#fff6df', 6);
    for (const r of [...race.riders].sort((a, b) => a.isPlayer - b.isPlayer || a.x - b.x)) { const x = lerp(x0, x1, clamp(r.x / race.track.finish, 0, 1)), L = Riders.LOOKS[r.def.id]; blob(c, x, y, r.isPlayer ? 11 : 7, r.isPlayer ? 11 : 7, r.isPlayer ? '#ffd21f' : L.frame, 0, 3); }
    c.strokeStyle = INK; for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#fff' : INK; c.fillRect(x1 + 14 + (i % 2) * 7, y - 7 + (i >> 1) * 7, 7, 7); }
    // place
    const px = 78 + (W > 700 ? 6 : 0);
    outlined(ord(p.place), px, 38, 44 * u, p.place === 1 ? '#ffd21f' : '#fff', 'left', 8);
    // bottom cluster
    const bx = W / 2, by = H - (tall ? 160 + W * 0.38 : (isTouch ? 26 : 34) * u), kmh = Math.round(v / 11);
    outlined(String(kmh), bx - 74 * u, by, 50 * u, v > p.def.top * 1.12 ? '#ffd21f' : '#fff', 'right', 8);
    outlined('km/h', bx - 68 * u, by + 9 * u, 20 * u, '#fff', 'left', 5);
    const w = 110 * u, bl = bx - 8 * u;
    outlined('Balance', bl, by - 15 * u, 17 * u, '#fff', 'left', 5);
    line(c, [[bl, by + 6 * u], [bl + w, by + 6 * u]], 10 * u, '#4a3a34', 5);
    if (p.balance > 1 && p.crash <= 0) line(c, [[bl, by + 6 * u], [bl + w * clamp(p.balance / 100, 0.02, 1), by + 6 * u]], 10 * u, p.balance > 45 ? '#7ee04f' : '#ff4a3d', 0);
    if (p.weapon || p.lance > 0) {
      const wx = W > 640 ? bl + w + 30 * u : tall ? 20 : bx - 60 * u, wy = W > 640 ? by - 4 * u : tall ? by + 64 * u : by - 56 * u;
      blob(c, wx + 18 * u, wy, 27 * u, 27 * u, '#fff6df', 0, 4);
      c.save(); c.beginPath(); c.arc(wx + 18 * u, wy, 24 * u, 0, TAU); c.clip(); const key = p.lance > 0 ? 'lance' : p.weapon, small = { cabbage: [-8, 4], banana: [-8, 0], airhorn: [-12, 2] }[key];
      c.translate(wx + 18 * u, wy); c.scale((small ? 1.15 : 0.62) * u, (small ? 1.15 : 0.62) * u); if (!small) c.rotate(-0.55); Riders.weapon(c, key, small || [-22, 0], 0); c.restore();
      outlined(p.lance > 0 ? p.lance.toFixed(1) : '×' + p.uses, wx + 50 * u, wy, 24 * u, '#fff', 'left', 5);
    }
    // countdown, hints, commentary
    if (!race.started) { const n = Math.ceil(race.countdown), k = 1 + (race.countdown % 1) * 0.5; outlined(String(n), W / 2, H * 0.36, 130 * u * k, '#ffd21f', 'center', 16); }
    else if (race.t < 0.9) outlined('PEDAL!', W / 2, H * 0.36, 120 * u, '#7ee04f', 'center', 16);
    const msg = (text, yy, size, bg, fg) => {
      c.font = `900 ${size}px Nunito, system-ui, sans-serif`; let s = size, tw = c.measureText(text).width; const mx = W - 40; if (tw > mx) { s *= mx / tw; c.font = `900 ${s}px Nunito, system-ui, sans-serif`; tw = mx; }
      c.beginPath(); c.roundRect(W / 2 - tw / 2 - 14, yy - s, tw + 28, s * 2, 10); c.fillStyle = bg; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = fg; c.fillText(text, W / 2, yy + 1);
    };
    if (say.t > 0) msg(say.text, 66, 16 * Math.max(0.9, u), '#fff6df', INK);
    if (hint && mode === 'race') msg(hint, tall ? by - 44 : H * 0.79, 19 * u, '#1a1210', '#ffd21f');
  }

  // --------------------------------------------------------------- flow
  function setup(player) {
    race = Sim.createRace({ track: trackSel, player, seed: (Math.random() * 1e9) | 0 });
    parts = []; texts = []; say = { t: 0, text: '' }; mark = null; focus = null; acc = 0; slowmo = 0; shake = 0;
    moveCam(0, true);
  }
  function show(id) { for (const s of ['menu', 'paused', 'results']) $(s).hidden = s !== id; $('corner').hidden = !!id; $('pads').hidden = !!id || !isTouch; }
  function begin() { releaseAll(); Sound.start(); Sound.suspend(false); Sound.music(true); setup(sel); mode = 'race'; show(null); if (document.activeElement) document.activeElement.blur(); }
  function menu() { Sound.music(false); Sound.ambience(0); mode = 'menu'; setup(-1); race.countdown = 0.01; show('menu'); refresh(); }
  function pause(on) { if (on && mode === 'race') { mode = 'paused'; releaseAll(); Sound.suspend(true); show('paused'); $('resume').focus(); } else if (!on && mode === 'paused') { mode = 'race'; Sound.suspend(false); show(null); $('resume').blur(); } }
  function muteBtn() { $('mute').textContent = Sound.toggle() ? 'Unmute sound' : 'Mute sound'; }
  const clock = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;

  function results() {
    mode = 'results'; Sound.ambience(0);
    const p = race.player, tid = race.track.def.id, best = load('best', {});
    const pb = !best[tid] || p.time < best[tid]; if (pb) { best[tid] = p.time; save('best', best); }
    save('races', load('races', 0) + 1); newbie = load('races', 0) < 2;
    $('rtitle').textContent = p.place === 1 ? 'You won, somehow' : p.place <= 3 ? `${ord(p.place)} place, well fallen` : p.place === 8 ? 'Last, with dignity' : `${ord(p.place)} place`;
    $('rline').textContent = `${clock(p.time)} on ${race.track.def.name}. ${pb ? 'Your best yet.' : 'Your best is ' + clock(best[tid]) + '.'}`;
    $('rlist').replaceChildren(...[...race.riders].sort((a, b) => a.place - b.place).map((r) => {
      const li = document.createElement('li'); if (r.isPlayer) li.className = 'me';
      for (const s of [r.place, r.def.name, r.done ? clock(r.time) : 'still out there']) { const e = document.createElement('span'); e.textContent = s; li.append(e); }
      return li;
    }));
    const st = p.stats, rows = [['Time spent not touching the ground', st.air.toFixed(1) + ' s'], ['Longest flight', st.best.toFixed(2) + ' s'], ['Smooth landings', st.perfect], ['Top speed', Math.round(st.top / 11) + ' km/h'], ['People bonked', st.bonks], ['Times you ate dirt', st.falls]];
    $('awards').replaceChildren(...rows.flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; }));
    show('results'); $('again').focus({ preventScroll: true }); $('results').scrollTop = 0;
  }

  // Menu contents
  const thumbs = RIDERS.map((r, i) => { const b = document.createElement('button'); b.id = 'rider-' + r.id; b.setAttribute('aria-label', r.name); const k = document.createElement('canvas'); b.append(k); b.onclick = () => { sel = i; save('rider', i); refresh(); }; $('riders').append(b); return { b, k }; });
  const tbtn = TRACKS.map((t, i) => { const b = document.createElement('button'), s = document.createElement('small'); b.id = 'track-' + t.id; b.append(t.name); s.textContent = t.tag; b.append(s); b.onclick = () => { trackSel = i; save('track', i); menu(); }; $('tracks').append(b); return b; });
  const STATS = [['Top speed', 'top', 820, 1030], ['Oomph', 'accel', 350, 1300], ['Hop', 'jump', 420, 630], ['Sturdiness', 'tough', 0.4, 1.7]];
  function fit(k) { const w = k.clientWidth, h = k.clientHeight, g = k.getContext('2d'); if (k.width !== Math.round(w * dpr) || k.height !== Math.round(h * dpr)) { k.width = Math.round(w * dpr); k.height = Math.round(h * dpr); } g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]; }
  function refresh() {
    const r = RIDERS[sel];
    $('rname').textContent = r.name; $('rtag').textContent = r.tag;
    thumbs.forEach((t, i) => {
      t.b.setAttribute('aria-pressed', i === sel); const [g, w, h] = fit(t.k), id = RIDERS[i].id, L = Riders.LOOKS[id]; if (!w) return;
      const s = Math.min(h / 74, w / 90); g.translate(w * 0.42, h * 0.62); g.scale(s, s); g.translate(-L.bike.hip[0] - 12, -L.bike.hip[1] + 46);
      Riders.rider(g, id, { t: 1, wheel: 0, crank: 0.6, air: 0, wob: 0, atk: 0 });
    });
    tbtn.forEach((b, i) => b.setAttribute('aria-pressed', i === trackSel));
    $('stats').innerHTML = STATS.map(([n, k, a, b]) => `<dt>${n}</dt><dd><i style="width:${Math.round(clamp((r[k] - a) / (b - a), 0.05, 1) * 100)}%"></i></dd>`).join('');
  }
  function portrait() {
    const [g, w, h] = fit($('portrait')), s = Math.min(h / 175, w / 170), hop = Math.max(0, Math.sin(time * 2.2)) * 16;
    g.translate(w / 2, h - 14); g.fillStyle = 'rgba(26,18,16,.25)'; g.beginPath(); g.ellipse(0, 4, (62 - hop) * s, 7 * s, 0, 0, TAU); g.fill();
    g.translate(0, -hop * s); g.rotate(-hop * 0.007); g.scale(s, s);
    Riders.rider(g, RIDERS[sel].id, { t: time, wheel: time * 400, crank: time * 9, air: hop > 2 ? 0.1 : 0, wob: 0, atk: 0, fast: true });
  }

  $('go').onclick = $('again').onclick = $('restart').onclick = begin;
  $('pause').onclick = () => pause(true); $('resume').onclick = () => pause(false);
  $('quit').onclick = $('tomenu').onclick = menu; $('mute').onclick = muteBtn;
  if (Sound.muted) $('mute').textContent = 'Unmute sound';
  addEventListener('resize', () => { if (mode === 'menu') refresh(); });

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (mode !== 'paused') update(dt);
    draw();
    if (mode === 'menu') portrait();
    requestAnimationFrame(frame);
  }
  menu();
  requestAnimationFrame(frame);
  window.Farce = { get race() { return race; }, get mode() { return mode; }, held, pressed, cam, begin, menu }; // for tests and tinkering
})();
