// Draws bikes and the people who should not be on them.
// Local space: origin on the ground between the wheels, y down, facing right.
(function () {
  'use strict';
  const INK = '#1a1210';
  const TAU = Math.PI * 2;

  // hip / bar / crank are bike-local points; wr and wf are wheel radii.
  const LOOKS = {
    granny: { skin: '#f2c4a0', top: '#b06ac9', legs: '#6b4a8c', frame: '#4fc3c7', fat: 19, bike: { wr: 20, wf: 20, base: 66, hip: [-12, -58], bar: [22, -62], crank: [-3, -21] }, basket: true },
    bernard: { skin: '#eebb93', top: '#f7f3ea', stripes: '#23418c', legs: '#23232e', frame: '#d8342c', fat: 16, bike: { wr: 22, wf: 22, base: 68, hip: [-12, -60], bar: [24, -54], crank: [-3, -22] } },
    reginald: { skin: '#f0c3a4', top: '#3a2a3f', legs: '#8a7a66', frame: '#2b2b2b', fat: 16, bike: { wr: 12, wf: 38, base: 62, hip: [4, -84], bar: [24, -88], crank: [18, -38] } },
    lycra: { skin: '#e9ac82', top: '#ff3d8b', legs: '#2ad1ff', frame: '#f4f4f4', fat: 21, bike: { wr: 22, wf: 22, base: 70, hip: [-14, -62], bar: [28, -48], crank: [-3, -22] } },
    brian: { skin: '#f3cba8', top: '#ffffff', tie: '#d8342c', legs: '#4a5568', frame: '#ff9a1f', fat: 15, bike: { wr: 13, wf: 13, base: 58, hip: [-10, -58], bar: [20, -62], crank: [-3, -17] } },
    clucky: { skin: '#ffffff', top: '#ffffff', legs: '#ff9a1f', frame: '#ffd21f', fat: 25, bird: true, bike: { wr: 17, wf: 17, base: 56, hip: [-8, -46], bar: [20, -48], crank: [-1, -18] } },
    tiny: { skin: '#c98b62', top: '#38a169', legs: '#2c5282', frame: '#ff7ac8', fat: 34, bike: { wr: 11, wf: 13, base: 46, hip: [-10, -38], bar: [18, -42], crank: [4, -14] }, streamers: true },
    olaf: { skin: '#f0bd98', top: '#7b5a3a', legs: '#4b3a2a', frame: '#8b2e2e', fat: 24, bike: { wr: 22, wf: 22, base: 68, hip: [-12, -58], bar: [22, -66], crank: [-3, -22] } },
  };

  function line(c, pts, w, col, ink = 4) {
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    if (ink) { c.lineWidth = w + ink; c.strokeStyle = INK; c.stroke(); }
    c.lineWidth = w; c.strokeStyle = col; c.stroke();
  }
  function blob(c, x, y, rx, ry, col, rot = 0, ink = 2.5) {
    c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU);
    c.fillStyle = col; c.fill();
    if (ink) { c.lineWidth = ink; c.strokeStyle = INK; c.stroke(); }
  }
  function poly(c, pts, col, ink = 2.5) {
    c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath();
    c.fillStyle = col; c.fill();
    if (ink) { c.lineWidth = ink; c.lineJoin = 'round'; c.strokeStyle = INK; c.stroke(); }
  }
  // Two-bone joint; stretches like rubber hose when the target is too far.
  function joint(a, b, l1, l2, bend) {
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    const k = Math.max(1, d / (l1 + l2));
    l1 *= k; l2 *= k;
    const t = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - t * t)) * bend;
    return [a[0] + (dx * t - dy * h) / d, a[1] + (dy * t + dx * h) / d];
  }

  function wheel(c, x, y, r, rot) {
    c.beginPath(); c.arc(x, y, r - 2, 0, TAU);
    c.lineWidth = 6; c.strokeStyle = INK; c.stroke();
    c.lineWidth = 1.6; c.strokeStyle = '#d9d2c4';
    c.beginPath(); c.arc(x, y, r - 5.5, 0, TAU); c.stroke();
    c.lineWidth = 1; c.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = rot + (i * Math.PI) / 5, q = r - 5;
      c.moveTo(x - Math.cos(a) * q, y - Math.sin(a) * q); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    c.stroke();
    blob(c, x, y, 2.6, 2.6, '#d9d2c4', 0, 1.5);
  }

  function bike(c, look, p) {
    const b = look.bike, rear = [-b.base / 2, -b.wr], front = [b.base / 2, -b.wf];
    wheel(c, rear[0], rear[1], b.wr, p.wheel / b.wr);
    wheel(c, front[0], front[1], b.wf, p.wheel / b.wf);
    const seat = [b.hip[0], b.hip[1] + 9], bar = b.bar;
    if (b.wf > 30) { // penny-farthing
      line(c, [front, [front[0] - 9, front[1] - 46], bar], 4, look.frame, 3);
      c.lineCap = 'round';
      for (const [w, col] of [[7, INK], [4, look.frame]]) {
        c.beginPath(); c.moveTo(front[0] - 9, front[1] - 46);
        c.quadraticCurveTo(-26, -76, rear[0], rear[1]); c.lineWidth = w; c.strokeStyle = col; c.stroke();
      }
    } else {
      const head = [bar[0] - 3, Math.min(bar[1] + 14, -b.wf - 14)];
      line(c, [rear, b.crank, head, [seat[0] + 4, seat[1] + 12], b.crank], 4.5, look.frame, 3);
      line(c, [rear, [seat[0] + 4, seat[1] + 12], seat], 3.5, look.frame, 3);
      line(c, [front, head, bar], 4.5, look.frame, 3);
    }
    line(c, [[seat[0] - 7, seat[1]], [seat[0] + 8, seat[1]]], 5, '#2b2120', 3);
    line(c, [[bar[0] - 5, bar[1] - 1], [bar[0] + 5, bar[1]]], 4, '#444', 3);
    blob(c, b.crank[0], b.crank[1], 5.5, 5.5, '#cfc8ba', 0, 2);
    if (look.basket) {
      poly(c, [[bar[0] + 5, bar[1] + 1], [bar[0] + 25, bar[1] + 1], [bar[0] + 21, bar[1] + 17], [bar[0] + 8, bar[1] + 17]], '#c98f4a');
      blob(c, bar[0] + 15, bar[1] - 5, 7, 6, '#8a8f98', 0, 2); // cat
      poly(c, [[bar[0] + 10, bar[1] - 8], [bar[0] + 11, bar[1] - 15], [bar[0] + 15, bar[1] - 10]], '#8a8f98', 1.5);
      poly(c, [[bar[0] + 16, bar[1] - 10], [bar[0] + 20, bar[1] - 15], [bar[0] + 21, bar[1] - 8]], '#8a8f98', 1.5);
      blob(c, bar[0] + 17, bar[1] - 6, 1.4, 1.8, '#d9ff4a', 0, 1);
    }
    if (look.streamers) {
      const f = Math.sin(p.t * 22) * 4;
      line(c, [bar, [bar[0] - 12, bar[1] + 4 + f]], 2, '#ffe14a', 0);
      line(c, [bar, [bar[0] - 11, bar[1] + 9 - f]], 2, '#4fd6ff', 0);
    }
  }

  function face(c, p, x = 5, y = -2) {
    const wild = p.scared;
    const r = wild ? 5.6 : 4.4;
    blob(c, x - 2, y - 2, r * 0.85, r, '#fff', 0, 1.6);
    blob(c, x + 6, y - 2, r * 0.85, r, '#fff', 0, 1.6);
    c.fillStyle = INK;
    const q = wild ? 1.5 : 2;
    c.beginPath(); c.arc(x, y - 1.5, q, 0, TAU); c.arc(x + 7.5, y - 1.5, q, 0, TAU); c.fill();
    if (!wild) { // determined eyebrows
      line(c, [[x - 6, y - 9], [x + 1, y - 6.5]], 2, INK, 0);
      line(c, [[x + 4, y - 6.5], [x + 10, y - 9]], 2, INK, 0);
    }
    if (wild) blob(c, x + 3, y + 9, 4, 5.5, '#7a1f1f', 0, 1.6);
    else line(c, [[x - 1, y + 8], [x + 6, y + 7]], 2, INK, 0);
  }

  // Head drawn around (0,0), radius about 15.
  function head(c, id, look, p) {
    const flap = Math.sin(p.t * 25) * (p.fast ? 5 : 2);
    if (id === 'olaf') {
      poly(c, [[-13, 2], [14, 2], [13, 20], [4, 30 + flap * 0.4], [-6, 24], [-13, 14]], '#d9762b');
      blob(c, 0, 0, 15, 15, look.skin);
      face(c, p, 4, -1);
      poly(c, [[-4, 7], [5, 4], [15, 8], [5, 11]], '#d9762b', 2);
      c.beginPath(); c.arc(0, -4, 16, Math.PI, 0); c.closePath(); c.fillStyle = '#9aa3ad'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
      line(c, [[-16, -5], [16, -5]], 4, '#d8b24a', 3);
      poly(c, [[-13, -11], [-25, -16], [-25, -30], [-18, -22], [-9, -17]], '#fff4da');
      poly(c, [[11, -13], [20, -18], [22, -32], [27, -17], [15, -8]], '#fff4da');
      return;
    }
    if (id === 'clucky') {
      for (const [x, y] of [[-7, -17], [0, -21], [7, -18]]) blob(c, x, y, 5, 7, '#e0342c');
      blob(c, 0, 0, 14, 16, '#fff');
      blob(c, 13, 11, 4, 7, '#e0342c', 0, 2);
      if (p.scared) { poly(c, [[8, -4], [27, -8], [11, 3]], '#ffab1f'); poly(c, [[8, 3], [24, 11], [7, 8]], '#ffab1f'); }
      else poly(c, [[9, -3], [27, 3], [9, 8]], '#ffab1f');
      const r = p.scared ? 6 : 4.5;
      blob(c, 4, -5, r, r, '#fff', 0, 1.8); blob(c, 5.5, -5, 2, 2, INK, 0, 0);
      return;
    }
    if (id === 'granny') blob(c, -12, -13, 9, 9, '#e8e4ee');
    if (id === 'brian') { // the comb-over has its own opinions
      c.beginPath(); c.moveTo(10, -13); c.quadraticCurveTo(-6, -24 - Math.abs(flap), -26 - flap, -15 - flap * 2);
      c.lineWidth = 7; c.strokeStyle = INK; c.lineCap = 'round'; c.stroke(); c.lineWidth = 4; c.strokeStyle = '#7a5230'; c.stroke();
    }
    blob(c, 0, 0, 15, 15, look.skin);
    if (id === 'granny') {
      c.beginPath(); c.arc(0, -1, 15, Math.PI * 0.95, -0.25); c.quadraticCurveTo(0, -9, -14, 3); c.fillStyle = '#e8e4ee'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
    }
    if (id === 'tiny') blob(c, -8, 8, 9, 8, look.skin, 0, 0);
    face(c, p);
    blob(c, 15, 3, 4, 3.4, look.skin, 0, 2);
    if (id === 'granny' || id === 'brian') {
      c.lineWidth = 2; c.strokeStyle = id === 'granny' ? '#d8347a' : INK;
      c.beginPath(); c.arc(3, -4, 7, 0, TAU); c.moveTo(18, -4); c.arc(12, -4, 6, 0, TAU); c.stroke();
    }
    if (id === 'bernard') {
      poly(c, [[-16, -8], [-20, -15], [-4, -23], [16, -17], [15, -9]], '#23418c');
      line(c, [[-3, -22], [-2, -27]], 3, '#23418c', 2);
      line(c, [[2, 7], [9, 5], [16, 7], [21, 2]], 3, '#2a1a10', 0);
      line(c, [[9, 5], [1, 8], [-3, 4]], 3, '#2a1a10', 0);
    }
    if (id === 'reginald') {
      const hop = p.air ? -7 + flap : 0;
      c.save(); c.translate(-2, hop); c.rotate(-0.14);
      poly(c, [[-12, -12], [-13, -36], [12, -36], [11, -12]], '#241a28');
      line(c, [[-12, -17], [11, -17]], 5, '#b03a3a', 0);
      line(c, [[-19, -12], [18, -12]], 4, '#241a28', 3);
      c.restore();
      c.lineWidth = 2; c.strokeStyle = '#d8b24a'; c.beginPath(); c.arc(11, -4, 6.5, 0, TAU); c.stroke();
      line(c, [[-6, 11], [2, 8], [9, 7], [17, 8], [24, 12]], 4, '#e9e2d8', 2);
    }
    if (id === 'lycra') {
      poly(c, [[13, -8], [8, -19], [-8, -20], [-34, -10], [-15, -3]], '#ff3d8b');
      line(c, [[-24, -10], [6, -15]], 3, '#2ad1ff', 0);
      poly(c, [[-3, -9], [19, -9], [18, -1], [0, -1]], '#ffb21f', 2);
    }
    if (id === 'tiny') {
      c.beginPath(); c.arc(0, -5, 15, Math.PI, 0); c.closePath(); c.fillStyle = '#ffd21f'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
      poly(c, [[-4, -20], [4, -20], [8, -5], [-8, -5]], '#e0342c', 2);
      const s = Math.cos(p.t * (p.fast ? 40 : 14)) * 14;
      line(c, [[0, -20], [0, -26]], 2, '#555', 2); line(c, [[-s, -27], [s, -27]], 4, '#4fd6ff', 3);
    }
  }

  function weapon(c, key, at, ang) {
    if (!key || key === 'fist') return;
    c.save(); c.translate(at[0], at[1]); c.rotate(ang);
    if (key === 'baguette') {
      line(c, [[-6, 0], [52, 0]], 11, '#d99a45', 4);
      for (let i = 4; i < 50; i += 11) line(c, [[i, -3], [i + 5, 3]], 2.4, '#8f5a20', 0);
    } else if (key === 'trout') {
      poly(c, [[-4, 0], [-15, -9], [-13, 9]], '#7fa3b5');
      blob(c, 20, 0, 26, 10, '#8fb6c9'); blob(c, 22, 4, 20, 5, '#e8d8c8', 0, 0);
      blob(c, 36, -2, 4, 4, '#fff', 0, 1.6); blob(c, 37, -2, 1.6, 1.6, INK, 0, 0);
    } else if (key === 'lance') {
      line(c, [[-28, 0], [95, 0]], 8, '#f4f0e6', 4);
      for (let i = -20; i < 85; i += 22) line(c, [[i, -3], [i + 9, 3]], 5, '#d8342c', 0);
      poly(c, [[92, -7], [116, 0], [92, 7]], '#c9ced6');
      poly(c, [[6, -13], [16, 0], [6, 13]], '#d8b24a');
    } else if (key === 'banana') {
      c.beginPath(); c.arc(8, -8, 16, 0.2, 2.4); c.lineCap = 'round'; c.lineWidth = 11; c.strokeStyle = INK; c.stroke(); c.lineWidth = 7; c.strokeStyle = '#ffdd33'; c.stroke();
    } else if (key === 'cabbage') cabbage(c, 8, -4, 13, 0);
    else if (key === 'airhorn') {
      poly(c, [[2, -8], [26, -16], [26, 8], [2, 1]], '#e0342c'); line(c, [[-3, -3], [-3, 12]], 10, '#f4f4f4', 4);
    }
    c.restore();
  }
  function cabbage(c, x, y, r, rot) {
    c.save(); c.translate(x, y); c.rotate(rot);
    blob(c, 0, 0, r, r, '#7cc653');
    c.lineWidth = 2; c.strokeStyle = '#3f7d2c';
    c.beginPath(); c.arc(-r * 0.4, 0, r * 0.8, -0.9, 0.9); c.moveTo(r * 0.1, -r * 0.8); c.arc(r * 0.6, 0, r * 0.85, 2.2, 4.1); c.stroke();
    c.restore();
  }

  // p: {t, wheel, crank, pedalling, air, scared, fast, slam, tuck (0..1), atk (0..1), weapon, lance, wob}
  function person(c, id, p, onBike) {
    const look = LOOKS[id], b = look.bike;
    const flail = p.air > 0.55 && !p.slam;
    const hip = onBike ? [b.hip[0], b.hip[1] + (p.air > 0.05 ? -5 : Math.sin(p.crank * 2) * 1.5) + (p.slam ? 7 : 0)] : [0, 14];
    let lean = onBike ? (p.slam ? 0.95 : p.air > 0.3 ? 0.12 : 0.42) : 0;
    if (id === 'lycra' && onBike && !p.air) lean = 0.85;
    const tuck = onBike ? p.tuck || 0 : 0; // hunched over the bars, backside in the breeze
    lean += (1.2 - lean) * tuck; hip[0] -= 7 * tuck; hip[1] += 2 * tuck;
    lean += Math.sin(p.t * 30) * 0.12 * Math.min(1, p.wob || 0);
    const tl = look.fat > 30 ? 36 : 33;
    const sh = [hip[0] + Math.sin(lean) * tl, hip[1] - Math.cos(lean) * tl];
    const foot = (o) => {
      if (!onBike) return [Math.sin(p.t * 17 + o) * 26, 46 + Math.cos(p.t * 13 + o) * 8];
      if (flail) return [hip[0] - 26 + Math.sin(p.t * 19 + o) * 12, hip[1] + 24 + Math.cos(p.t * 19 + o) * 11];
      const a = p.crank + (Math.round(p.crank / Math.PI) * Math.PI - p.crank) * tuck + o; // coasting: pedals level
      return [b.crank[0] + Math.cos(a) * 9, b.crank[1] + Math.sin(a) * 9];
    };
    const leg = (o, shade) => {
      const f = foot(o), k = joint(hip, f, 21, 21, -1);
      line(c, [hip, k, f], look.bird ? 4 : look.fat > 30 ? 13 : 9, look.legs);
      if (shade) line(c, [k, f], look.bird ? 4 : look.fat > 30 ? 13 : 9, 'rgba(0,0,0,.25)', 0);
      line(c, [[f[0] - 3, f[1] + 2], [f[0] + 7, f[1] + 2]], 6, look.bird ? '#ff9a1f' : '#2b2120', 3);
    };
    const bar = b.bar;
    const armW = look.fat > 30 ? 11 : 8;
    const arm = (to, bend = 1) => {
      const e = joint(sh, to, 17, 17, bend);
      line(c, [sh, e, to], armW, look.bird ? '#f0ece4' : id === 'olaf' || id === 'tiny' ? look.skin : look.top);
      blob(c, to[0], to[1], 5.5, 5.5, look.bird ? '#f0ece4' : look.skin, 0, 2);
    };
    leg(Math.PI, true);
    if (!onBike) arm([sh[0] + Math.sin(p.t * 15) * 30, sh[1] - 18]);
    else if (flail && id !== 'reginald') arm([sh[0] - 22, sh[1] - 20 + Math.sin(p.t * 24) * 9], -1);
    else arm([bar[0] + 2, bar[1] - 1]);
    // torso
    if (id === 'olaf') poly(c, [[sh[0] - 6, sh[1] - 4], [sh[0] - 34, sh[1] + 14 + Math.sin(p.t * 20) * 6], [hip[0] - 32, hip[1] + 4 + Math.sin(p.t * 20 + 1) * 7], hip], '#8b2e2e');
    if (look.bird) {
      poly(c, [[hip[0] - 6, hip[1] - 14], [hip[0] - 34, hip[1] - 26], [hip[0] - 30, hip[1] - 12], [hip[0] - 37, hip[1] - 6], [hip[0] - 8, hip[1] + 6]], '#fff');
      blob(c, (hip[0] + sh[0]) / 2, (hip[1] + sh[1]) / 2, 19, 25, '#fff', lean);
    } else line(c, [hip, sh], look.fat, look.top, 5);
    if (look.stripes) for (const k of [0.12, 0.42, 0.72, 1]) {
      const x = hip[0] + (sh[0] - hip[0]) * k, y = hip[1] + (sh[1] - hip[1]) * k, w = look.fat / 2 - 0.5;
      line(c, [[x - Math.cos(lean) * w, y - Math.sin(lean) * w], [x + Math.cos(lean) * w, y + Math.sin(lean) * w]], 4, look.stripes, 0);
    }
    if (look.tie) line(c, [[sh[0] + 6, sh[1]], [sh[0] - 6 - (p.fast ? 14 : 0), sh[1] + 9 + Math.sin(p.t * 24) * 5], [sh[0] - 14 - (p.fast ? 14 : 0), sh[1] + 12 + Math.sin(p.t * 24 + 1) * 7]], 5, look.tie, 3);
    if (id === 'lycra') { c.save(); c.translate((hip[0] * 0.55 + sh[0] * 0.45), hip[1] * 0.55 + sh[1] * 0.45); c.rotate(lean); poly(c, [[-9, -7], [9, -7], [9, 7], [-9, 7]], '#fff', 2); c.fillStyle = INK; c.font = 'bold 12px sans-serif'; c.textAlign = 'center'; c.fillText('13', 0, 4.5); c.restore(); }
    if (id === 'granny') line(c, [[sh[0] - 7, sh[1] + 5], [sh[0] + 7, sh[1] + 5]], 4, '#fff', 3);
    leg(0, false);
    // head
    c.save();
    c.translate(sh[0] + 4 + Math.sin(lean) * 8, sh[1] - 17 - (look.fat > 30 ? 3 : 0));
    c.rotate((onBike ? -lean * 0.15 + 0.2 * tuck : 0) + Math.sin(p.t * 28) * 0.16 * Math.min(1, p.wob || 0));
    c.scale(1.12, 1.12);
    head(c, id, look, p);
    c.restore();
    // near arm, with whatever it is holding
    const key = p.lance ? 'lance' : p.weapon;
    if (!onBike) arm([sh[0] + 26, sh[1] - 14 + Math.sin(p.t * 21) * 16]);
    else if (p.lance) { const h = [sh[0] + 12, sh[1] + 16]; weapon(c, 'lance', h, -0.04); arm(h); }
    else if (p.atk > 0) {
      const k = Math.sin(p.atk * Math.PI);
      const h = [sh[0] + 10 + k * 40, sh[1] + 10 - (1 - p.atk) * 16];
      weapon(c, key, h, -1.9 + (1 - p.atk) * 2.6);
      arm(h);
      if (!key || key === 'fist') blob(c, h[0] + 3, h[1], 11, 10, look.bird ? '#fff' : '#e0342c');
    } else if (key && key !== 'fist') { const h = [sh[0] - 12, sh[1] - 12]; weapon(c, key, h, key === 'baguette' || key === 'trout' ? -1.25 : key === 'lance' ? -0.9 : 0); arm(h, -1); }
    else arm([bar[0], bar[1]]);
  }

  function rider(c, id, p) { bike(c, LOOKS[id], p); person(c, id, p, true); }

  window.Riders = { LOOKS, rider, person, bike: (c, id, p) => bike(c, LOOKS[id], p), weapon, cabbage, line, blob, poly, INK };
})();
