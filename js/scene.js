// Backdrops, the road and everything standing on it.
(function () {
  'use strict';
  const { rng, lerp, clamp } = Sim;
  const { line, blob, poly, INK } = Riders;
  const TAU = Math.PI * 2;
  const LANE_H = 37, BACK = 40, FRONT = 40; // band: BACK above lane 0, FRONT below lane 3
  const BAND = BACK + LANE_H * 3 + FRONT;

  const THEMES = {
    desert: { sky: ['#5fb6dc', '#a9dbe6', '#f3ead2'], cloud: '#f7f2e6', cloudDark: '#9fb0bb', far: '#8c7f9c', plain: ['#b98d86', '#c98a52', '#cf7f3c'], mid: ['#c9693a', '#8a3a20', '#e59a5e'], dirt: '#cf5f2c', light: '#ea8a4c', dark: '#93371a', lip: '#e79a58', front: '#1b0f0c', bush: ['#5d6b2b', '#2f3a1a'], rock: ['#d0713f', '#7d3319'], dust: '#d98a55' },
    alps: { sky: ['#3f8fd6', '#9ad0f0', '#eef7fb'], cloud: '#ffffff', cloudDark: '#b5cfe2', far: '#8fb0cf', plain: ['#a8c7a0', '#7fb06a', '#5f9a52'], mid: ['#dfeaf2', '#7f9bb5', '#ffffff'], dirt: '#79b04a', light: '#a5d468', dark: '#4a7f33', lip: '#d8f0a0', front: '#12241a', bush: ['#2f7044', '#174227'], rock: ['#c9d3da', '#76858f'], dust: '#cde8a0' },
    suburb: { sky: ['#1b1748', '#54307c', '#e2718a'], cloud: '#7a4a92', cloudDark: '#3a2866', far: '#3a2a63', plain: ['#47326f', '#3a2a5e', '#2e2350'], mid: ['#352a5a', '#1d1638', '#6a4f96'], dirt: '#565273', light: '#7b769b', dark: '#36324f', lip: '#f3d36a', front: '#0b0818', bush: ['#2f5a4a', '#173329'], rock: ['#d9d3e6', '#7a7396'], dust: '#a49cc4' },
  };

  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

  // Dabs of paint: cheap, soft, brushy texture.
  function dabs(c, r, n, x, y, w, h, col, a, lenR) {
    c.strokeStyle = col; c.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      c.globalAlpha = a * (0.3 + r() * 0.7); c.lineWidth = 1 + r() * 5;
      const px = x + r() * w, py = y + r() * h, l = lenR * (0.3 + r());
      c.beginPath(); c.moveTo(px, py); c.lineTo(px + l, py + (r() - 0.5) * 6); c.stroke();
    }
    c.globalAlpha = 1;
  }

  function paintSky(id, W, H) {
    const th = THEMES[id], cv = canvas(W, H), c = cv.getContext('2d'), r = rng(5);
    const g = c.createLinearGradient(0, 0, 0, H * 0.72);
    th.sky.forEach((s, i) => g.addColorStop(i / 2, s));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (id === 'suburb') {
      for (let i = 0; i < 90; i++) { c.globalAlpha = 0.3 + r() * 0.7; c.fillStyle = '#fff'; c.fillRect(r() * W, r() * H * 0.4, 2, 2); }
      c.globalAlpha = 1;
      blob(c, W * 0.72, H * 0.2, H * 0.09, H * 0.09, '#fff3cf', 0, 0);
      c.globalAlpha = 0.25; for (const [x, y, q] of [[-0.03, -0.02, 0.02], [0.03, 0.02, 0.028], [0, 0.05, 0.014]]) blob(c, W * 0.72 + x * H, H * 0.2 + y * H, q * H, q * H, '#c9a86a', 0, 0);
      c.globalAlpha = 1;
    }
    for (let k = 0; k < 9; k++) { // clouds
      const x = r() * W, y = H * (0.03 + r() * 0.32), s = H * (0.05 + r() * 0.09);
      for (let i = 0; i < 26; i++) {
        const dx = (r() - 0.5) * s * 6, up = 1 - Math.abs(dx) / (s * 3.2);
        c.globalAlpha = 0.16 + r() * 0.25; c.fillStyle = i % 3 ? th.cloud : th.cloudDark;
        c.beginPath(); c.ellipse(x + dx, y + (i % 3 ? -r() * s * up : s * 0.35), s * (0.5 + r() * 0.7), s * (0.18 + r() * 0.3) * (0.4 + up), 0, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
    dabs(c, r, 160, 0, 0, W, H * 0.4, th.cloud, 0.22, W * 0.05);
    return cv;
  }

  // Tileable far layer: horizon features plus a hazy plain below them.
  function paintFar(id) {
    const th = THEMES[id], W = 2000, H = 620, HZ = 170, cv = canvas(W, H), c = cv.getContext('2d'), r = rng(9);
    const wrap = (x, w, f) => { for (const o of [0, -W]) if (x + o + w > 0 && x + o < W) { c.save(); c.translate(x + o, 0); f(); c.restore(); } };
    if (id === 'desert') {
      for (const [x, w, h] of [[80, 170, 58], [330, 44, 74], [470, 150, 50], [800, 60, 70], [905, 95, 48], [1150, 240, 66], [1500, 50, 82], [1640, 200, 55]]) wrap(x, w, () => {
        poly(c, [[-w * 0.25, HZ], [0, HZ - h * 0.35], [w * 0.02, HZ - h], [w * 0.4, HZ - h * 1.04], [w * 0.98, HZ - h * 0.96], [w, HZ - h * 0.35], [w * 1.25, HZ]], th.far, 0);
        c.globalAlpha = 0.35; poly(c, [[w * 0.62, HZ - h * 0.98], [w * 0.98, HZ - h * 0.96], [w, HZ - h * 0.35], [w * 1.25, HZ], [w * 0.7, HZ]], '#54405f', 0); c.globalAlpha = 1;
      });
    } else if (id === 'alps') {
      for (const [x, w, h] of [[-60, 420, 130], [260, 380, 165], [560, 480, 120], [930, 430, 160], [1270, 420, 135], [1590, 450, 150]]) wrap(x, w, () => {
        poly(c, [[0, HZ], [w * 0.3, HZ - h * 0.62], [w * 0.47, HZ - h], [w * 0.7, HZ - h * 0.55], [w, HZ]], th.far, 0);
        poly(c, [[w * 0.3, HZ - h * 0.62], [w * 0.47, HZ - h], [w * 0.6, HZ - h * 0.74], [w * 0.52, HZ - h * 0.64], [w * 0.45, HZ - h * 0.74], [w * 0.37, HZ - h * 0.56]], '#f6fbff', 0);
      });
    } else {
      for (let x = 0; x < W; x += 70 + r() * 60) { const w = 50 + r() * 60, h = 30 + r() * 95; wrap(x, w, () => {
        c.fillStyle = th.far; c.fillRect(0, HZ - h, w, h + 2);
        for (let a = 8; a < w - 10; a += 14) for (let b = 10; b < h - 8; b += 16) if (r() < 0.35) { c.fillStyle = '#ffd77a'; c.fillRect(a, HZ - h + b, 6, 8); }
      }); }
    }
    const g = c.createLinearGradient(0, HZ, 0, H);
    th.plain.forEach((s, i) => g.addColorStop(i / 2, s));
    c.fillStyle = g; c.fillRect(0, HZ, W, H - HZ);
    dabs(c, r, 420, 0, HZ + 6, W, 190, th.mid[1], 0.3, 60);
    dabs(c, r, 260, 0, HZ + 6, W, 190, th.mid[2], 0.3, 70);
    for (let i = 0; i < 60; i++) { const x = r() * W, y = HZ + 25 + r() * 200, s = 4 + (y - HZ) / 22; blob(c, x, y, s * 1.8, s, th.bush[i % 2], 0, 0); }
    return { cv, HZ, W, H };
  }

  // Tileable middle layer with transparent gaps.
  function paintMid(id) {
    const th = THEMES[id], W = 2600, H = 700, cv = canvas(W, H), c = cv.getContext('2d'), r = rng(21), F = 420;
    if (id === 'desert') {
      const spire = (x, w, h) => {
        const pts = [[x - w * 0.55, H], [x - w * 0.5, F], [x - w * 0.2, F - h * 0.3]];
        const n = 5; for (let i = 0; i <= n; i++) { const q = x - w * 0.18 + (w * 0.5 * i) / n; pts.push([q, F - h * (0.8 + 0.2 * r())], [q + w * 0.07, F - h * (0.75 + 0.25 * r())]); }
        pts.push([x + w * 0.45, F - h * 0.25], [x + w * 0.75, F], [x + w * 0.8, H]);
        poly(c, pts, th.mid[0], 4);
        for (let i = 1; i < n; i++) { const q = x - w * 0.18 + (w * 0.5 * i) / n; poly(c, [[q, F - h * 0.72], [q + w * 0.05, F - h * 0.8], [q + w * 0.09, F - h * 0.2], [q + w * 0.02, F - h * 0.12]], i % 2 ? th.mid[1] : '#3a1510', 0); }
        c.save(); c.beginPath(); pts.forEach((p) => c.lineTo(p[0], p[1])); c.clip();
        dabs(c, r, 90, x - w * 0.5, F - h * 0.2, w * 1.3, h * 0.6, th.mid[2], 0.6, 50); c.restore();
      };
      spire(380, 520, 330); spire(1750, 640, 390);
      poly(c, [[980, H], [1000, F + 30], [1080, F - 40], [1190, F - 100], [1260, F - 70], [1330, F + 20], [1360, H]], th.mid[0], 4);
      poly(c, [[1170, F + 60], [1200, F - 60], [1260, F - 68], [1328, F + 20], [1340, F + 90]], '#1f0c09', 0);
    } else if (id === 'alps') {
      for (const [x, h] of [[200, 90], [900, 60], [1500, 110], [2150, 80]]) { // chalets
        poly(c, [[x - 90, F + 150], [x - 90, F - h * 0.2], [x + 90, F - h * 0.2], [x + 90, F + 150]], '#9a6236', 4);
        poly(c, [[x - 125, F], [x, F - h - 50], [x + 125, F], [x + 105, F + 6], [x, F - h - 20], [x - 105, F + 6]], '#5b3420', 4);
        for (const q of [-45, 25]) { poly(c, [[x + q, F + 20], [x + q + 26, F + 20], [x + q + 26, F + 50], [x + q, F + 50]], '#ffe9a0', 3); line(c, [[x + q - 3, F + 54], [x + q + 29, F + 54]], 6, '#e0342c', 2); }
      }
      for (let i = 0; i < 46; i++) { const x = 60 + r() * (W - 120), s = 60 + r() * 80, y = F + 80 + r() * 60; for (let k = 0; k < 3; k++) poly(c, [[x - s * (0.42 - k * 0.09), y - s * k * 0.42], [x, y - s * (0.8 + k * 0.42)], [x + s * (0.42 - k * 0.09), y - s * k * 0.42]], th.bush[(i + k) % 2], 2.5); }
    } else {
      for (let i = 0; i < 7; i++) {
        const x = 190 + i * 370, w = 130, h = 110 + r() * 60, col = ['#6a4f96', '#7d4a78', '#3f5a92'][i % 3];
        poly(c, [[x - w, F + 170], [x - w, F - h * 0.4], [x + w, F - h * 0.4], [x + w, F + 170]], col, 4);
        poly(c, [[x - w - 20, F - h * 0.38], [x - w * 0.4, F - h - 40], [x + w * 0.5, F - h - 40], [x + w + 20, F - h * 0.38]], '#241a45', 4);
        for (const q of [-90, 40]) { const on = r() < 0.7; poly(c, [[x + q, F - 5], [x + q + 50, F - 5], [x + q + 50, F + 45], [x + q, F + 45]], on ? '#ffd77a' : '#2a2050', 3);
          if (on) blob(c, x + q + 25, F + 32, 10, 13, '#241a45', 0, 0); line(c, [[x + q + 25, F - 5], [x + q + 25, F + 45]], 2, INK, 0); }
        line(c, [[x + 180, F + 150], [x + 180, F - 120], [x + 215, F - 128]], 6, '#241a45', 0); blob(c, x + 217, F - 120, 11, 7, '#fff3b0', 0, 0);
        c.globalAlpha = 0.12; blob(c, x + 217, F - 110, 60, 60, '#fff3b0', 0, 0); c.globalAlpha = 1;
      }
    }
    return { cv, F, W, H };
  }

  function sprites(id) {
    const th = THEMES[id], out = { bush: [], rock: [] };
    for (let k = 0; k < 4; k++) {
      const r = rng(70 + k);
      let cv = canvas(150, 96), c = cv.getContext('2d');
      for (const [col, dy, q] of [[INK, 3, 1.16], [th.bush[1], 2, 1], [th.bush[0], -6, 0.72]]) {
        const rr = rng(70 + k);
        for (let i = 0; i < 16; i++) blob(c, 75 + (rr() - 0.5) * 100, 66 - rr() * 34 + dy, (9 + rr() * 10) * q, (8 + rr() * 7) * q, col, 0, 0);
      }
      dabs(c, r, 24, 34, 28, 80, 24, '#b9b45a', id === 'suburb' ? 0.15 : 0.5, 5);
      out.bush.push(cv);
      cv = canvas(110, 70); c = cv.getContext('2d');
      const w = 24 + r() * 20, h = 18 + r() * 18;
      poly(c, [[55 - w, 58], [55 - w * 0.8, 58 - h * 0.7], [55 - w * 0.2, 58 - h], [55 + w * 0.5, 58 - h * 0.8], [55 + w, 58]], th.rock[0], 3);
      poly(c, [[55, 57], [55 + w * 0.15, 58 - h * 0.6], [55 + w * 0.5, 58 - h * 0.8], [55 + w, 57]], th.rock[1], 0);
      out.rock.push(cv);
    }
    return out;
  }

  const cache = {};
  function theme(id) {
    return (cache[id] = cache[id] || { far: paintFar(id), mid: paintMid(id), spr: sprites(id), sky: null });
  }

  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  function backdrop(c, id, cam, W, H) {
    const t = theme(id), sw = Math.max(320, Math.round(W / 1.5)), sh = Math.max(200, Math.round(H / 1.5));
    if (!t.sky || t.sky.width !== sw || t.sky.height !== sh) t.sky = paintSky(id, sw, sh);
    c.drawImage(t.sky, 0, 0, W, H);
    const tile = (L, par, k, y) => {
      const w = L.W * k; let x = -((cam.x * par) % w); if (x > 0) x -= w;
      for (; x < W; x += w) c.drawImage(L.cv, Math.round(x), Math.round(y), Math.ceil(w) + 1, L.H * k);
    };
    const k = Math.max(0.55, H / 720), bob = clamp(cam.bob, -120, 120);
    const far = H * 0.36 + bob * 0.1;
    tile(t.far, 0.035, k, far - t.far.HZ * k);
    c.fillStyle = THEMES[id].plain[2]; c.fillRect(0, far + (t.far.H - t.far.HZ) * k - 2, W, H);
    tile(t.mid, 0.16, k, H * 0.5 + bob * 0.4 - t.mid.F * k);
  }

  function road(c, race, cam, W, H) {
    const id = race.track.def.id, th = THEMES[id], t = theme(id), z = cam.z, trk = race.track;
    const wx0 = cam.wx(0), wx1 = cam.wx(W), N = Math.ceil(W / 9), dx = (wx1 - wx0) / N;
    const xs = new Float32Array(N + 1), ys = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) { xs[i] = (i * W) / N; ys[i] = cam.sy(trk.base(wx0 + i * dx), 0); }
    const trace = (off) => { for (let i = 0; i <= N; i++) i ? c.lineTo(xs[i], ys[i] + off * z) : c.moveTo(xs[i], ys[i] + off * z); };
    const strip = (a, b, col) => {
      c.beginPath(); trace(a); for (let i = N; i >= 0; i--) c.lineTo(xs[i], ys[i] + b * z); c.closePath(); c.fillStyle = col; c.fill();
    };
    // Verge scenery behind the road.
    const deco = (gap, off, seed, f) => { for (let n = Math.floor((wx0 - 150) / gap); n * gap < wx1 + 150; n++) { const h = hash(n + seed), x = (n + h) * gap; f(cam.sx(x), cam.sy(trk.base(x), 0) + off * z, h, n); } };
    const put = (cv, x, y, s) => c.drawImage(cv, x - (cv.width * s) / 2, y - cv.height * s * 0.8, cv.width * s, cv.height * s);
    deco(95, -BACK + 3, 1, (x, y, h, n) => { const b = hash(n * 3.3) < 0.55; put((b ? t.spr.bush : t.spr.rock)[(h * 4) | 0], x, y, z * (0.45 + hash(n * 7.7) * 0.6)); });
    c.lineJoin = 'round';
    strip(-BACK, BAND - BACK, th.dirt);
    c.globalAlpha = 0.5; strip(-BACK, -BACK + 26, th.light); c.globalAlpha = 0.35; strip(BAND - BACK - 38, BAND - BACK, th.dark); c.globalAlpha = 1;
    // Flowing brush streaks along the surface.
    c.lineCap = 'round';
    for (let k = 0; k < 17; k++) {
      const len = 260 + hash(k) * 420, off0 = -BACK + 10 + (k / 17) * (BAND - 20);
      for (let n = Math.floor(wx0 / len); n * len < wx1; n++) {
        const h = hash(n * 17 + k * 5.3); if (h < 0.25) continue;
        const a = (n + hash(n + k)) * len - len * 0.4, b = a + len * (0.4 + h * 0.6), o = off0 + (h - 0.5) * 12;
        c.beginPath();
        for (let i = 0; i <= 7; i++) { const x = lerp(a, b, i / 7), y = cam.sy(trk.base(x), 0) + (o + Math.sin(i) * 1.5) * z; i ? c.lineTo(cam.sx(x), y) : c.moveTo(cam.sx(x), y); }
        c.globalAlpha = 0.18 + h * 0.3; c.strokeStyle = h > 0.6 ? th.light : th.dark; c.lineWidth = (1.5 + hash(n + k * 9) * 7) * z; c.stroke();
      }
    }
    c.globalAlpha = 1;
    // Dashed lane guides.
    c.strokeStyle = '#fff0cf'; c.globalAlpha = 0.6; c.lineWidth = 3 * z;
    c.beginPath();
    for (let l = 0; l < 3; l++) for (let n = Math.floor(wx0 / 120); n * 120 < wx1; n++) { const o = (l + 0.5) * LANE_H * z, a = n * 120, b = a + 46; c.moveTo(cam.sx(a), cam.sy(trk.base(a), 0) + o); c.lineTo(cam.sx(b), cam.sy(trk.base(b), 0) + o); }
    c.stroke(); c.globalAlpha = 1;
    c.beginPath(); trace(-BACK); c.lineWidth = 6 * z; c.strokeStyle = INK; c.stroke(); c.beginPath(); trace(-BACK + 3); c.lineWidth = 3.5 * z; c.strokeStyle = th.lip; c.stroke();
    // Dark foreground drop.
    c.beginPath(); trace(BAND - BACK); c.lineTo(W, Math.max(H, ys[N] + BAND * z) + 20); c.lineTo(0, Math.max(H, ys[0] + BAND * z) + 20); c.closePath(); c.fillStyle = th.front; c.fill();
    c.beginPath(); trace(BAND - BACK); c.lineWidth = 7 * z; c.strokeStyle = th.dark; c.stroke(); c.beginPath(); trace(BAND - BACK - 3); c.lineWidth = 2.5 * z; c.strokeStyle = th.lip; c.stroke();
    deco(70, BAND - BACK + 4, 40, (x, y, h, n) => { if (hash(n * 5.1) < 0.45) put(t.spr.rock[(h * 4) | 0], x, y, z * 0.4); });
  }

  function foreground(c, race, cam, W) { // bushes in front of everything, moving a touch faster
    const id = race.track.def.id, t = theme(id), z = cam.z;
    for (let n = Math.floor(cam.wx(-300) / 520); n * 520 < cam.wx(W + 300); n++) {
      const x = (n + hash(n + 77)) * 520, cv = t.spr.bush[n & 3], s = z * (1.3 + hash(n * 2.2));
      c.drawImage(cv, cam.sx(x) - 75 * s, cam.sy(race.track.base(x), 0) + (BAND - BACK + 52) * z - 60 * s, cv.width * s, cv.height * s);
    }
  }

  function banner(c, race, cam, x, text, front) {
    const g = race.track.base(x), z = cam.z, X = cam.sx(x), top = cam.sy(g, 0) - BACK * z, bot = top + BAND * z, h = 210 * z;
    if (X < -400 || X > cam.W + 400) return;
    if (!front) {
      const n = 12, q = (BAND / n) * z, w = 13 * z; // chequered line
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { c.fillStyle = (i + k) % 2 ? '#fff' : INK; c.fillRect(X + (k - 1.5) * w, top + i * q, w + 0.5, q + 0.5); }
      line(c, [[X, top], [X, top - h]], 9 * z, '#e8e0d0', 5 * z);
    } else {
      line(c, [[X, bot], [X, bot - h * 1.25]], 11 * z, '#e8e0d0', 5 * z);
      const a = top - h, b = bot - h * 1.25;
      poly(c, [[X - 8 * z, a - 24 * z], [X + 8 * z, b - 30 * z], [X + 8 * z, b + 26 * z], [X - 8 * z, a + 24 * z]], '#e0342c', 3 * z);
      c.save(); c.translate(X, a - 22 * z);
      poly(c, [[-135 * z, -30 * z], [135 * z, -36 * z], [130 * z, 26 * z], [-130 * z, 30 * z]], '#ffd21f', 5 * z);
      c.fillStyle = INK; c.font = `${46 * z}px Bangers, Impact, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, 0); c.restore();
    }
  }

  function item(c, it, race, cam, t) {
    const z = cam.z, trk = race.track;
    const X = cam.sx(it.x); if (X < -260 * z || X > cam.W + 260 * z) return;
    const Y = cam.sy(trk.base(it.x), it.lane), th = THEMES[trk.def.id];
    c.save(); c.translate(X, Y); c.scale(z, z);
    const tilt = -Math.atan(trk.baseSlope(it.x));
    if (it.type === 'ramp') {
      const pt = (d, o, h) => [d, trk.base(it.x) - trk.base(it.x + d) + o - h];
      const top = [], H = (d) => it.h * (d / it.len) ** 2;
      for (let i = 0; i <= 8; i++) { const d = (it.len * i) / 8; top.push(pt(d, 0, H(d))); }
      const s = 15;
      poly(c, [...top.map((p) => [p[0], p[1] - s]), ...top.slice().reverse().map((p) => [p[0], p[1] + s])], '#e2b06a', 3);
      poly(c, [...top.map((p) => [p[0], p[1] + s]), pt(it.len, s, 0)], '#8a5a2c', 3);
      poly(c, [[top[8][0], top[8][1] - s], [top[8][0], top[8][1] + s], pt(it.len, s, 0), pt(it.len, -s, 0)], '#5b3a1c', 3);
      for (const i of [3, 5]) line(c, [[top[i][0], top[i][1] - 9], [top[i][0] + 12, top[i][1] - 2], [top[i][0], top[i][1] + 9]], 5, '#e0342c', 0);
    } else if (it.type === 'mud') {
      c.beginPath();
      for (let i = 0; i <= 10; i++) { const d = (it.len * i) / 10; c.lineTo(d, trk.base(it.x) - trk.base(it.x + d) - 13 * Math.sin((Math.PI * i) / 10) ** 0.5); }
      for (let i = 10; i >= 0; i--) { const d = (it.len * i) / 10; c.lineTo(d, trk.base(it.x) - trk.base(it.x + d) + 13 * Math.sin((Math.PI * i) / 10) ** 0.5); }
      c.closePath(); c.fillStyle = '#4a2c18'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
      c.rotate(tilt); blob(c, it.len * 0.4, -5, 26, 3, '#8a6240', 0, 0); blob(c, it.len * 0.7, 3, 12, 3, '#8a6240', 0, 0);
    } else if (it.type === 'boost') {
      c.rotate(tilt);
      const k = (t * 3) % 1;
      poly(c, [[-22, -13], [66, -13], [60, 13], [-28, 13]], '#2f1a12', 3);
      for (let i = 0; i < 3; i++) { c.globalAlpha = 0.45 + 0.55 * (((i / 3 - k) % 1 + 1) % 1); line(c, [[-10 + i * 24, -8], [3 + i * 24, 0], [-14 + i * 24, 8]], 6, '#ffd21f', 0); }
      c.globalAlpha = 1;
    } else if (it.type === 'crate') {
      if (it.off > 0) { c.restore(); return; }
      c.translate(0, -26 + Math.sin(t * 5 + it.x) * 4); c.rotate(Math.sin(t * 3 + it.x) * 0.09);
      poly(c, [[-18, -18], [18, -18], [18, 18], [-18, 18]], '#ffb21f', 4);
      poly(c, [[-18, -18], [18, -18], [18, -12], [-18, -12]], '#fff0b0', 0);
      c.fillStyle = INK; c.font = '34px Bangers, Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 0, 3);
    } else if (it.type === 'banana') {
      c.rotate(tilt); Riders.weapon(c, 'banana', [-8, -2], 0);
    } else if (it.type === 'cow') {
      c.rotate(tilt); if (it.flip) c.scale(-1, 1);
      const sq = it.hit > 0 ? 0.7 + 0.3 * Math.cos(it.hit * 22) : 1 + Math.sin(t * 2.5 + it.x) * 0.025; c.scale(1 / Math.sqrt(sq), sq);
      c.globalAlpha = 0.3; blob(c, 0, 4, 52, 9, INK, 0, 0); c.globalAlpha = 1;
      for (const x of [-24, 14]) line(c, [[x, -8], [x + 14, 1]], 8, '#fff');
      blob(c, -2, -21, 44, 21, '#fff', 0, 3.5);
      c.save(); c.beginPath(); c.ellipse(-2, -21, 42, 19, 0, 0, TAU); c.clip(); for (const [x, y, a, b] of [[-26, -30, 15, 12], [8, -16, 12, 10], [22, -36, 12, 9], [-8, -3, 10, 7]]) blob(c, x, y, a, b, '#2a2024', 0.4, 0); c.restore();
      blob(c, -14, -4, 9, 5, '#ff9ec0', 0, 2);
      line(c, [[-44, -26], [-54, -18], [-52, -6 + Math.sin(t * 4) * 3]], 3, '#fff', 3);
      blob(c, 34, -39, 7, 4, '#2a2024', -0.5, 2); blob(c, 58, -39, 7, 4, '#2a2024', 0.5, 2);
      blob(c, 46, -32, 13, 14, '#fff', 0, 3); blob(c, 49, -22, 12, 8, '#ffb3c8', 0, 3);
      blob(c, 45, -22, 1.6, 2, INK, 0, 0); blob(c, 53, -22, 1.6, 2, INK, 0, 0);
      if (it.hit > 0) { blob(c, 41, -35, 4.5, 5.5, '#fff', 0, 2); blob(c, 51, -35, 4.5, 5.5, '#fff', 0, 2); blob(c, 41, -35, 1.4, 1.4, INK, 0, 0); blob(c, 51, -35, 1.4, 1.4, INK, 0, 0); }
      else { line(c, [[37, -35], [43, -34]], 2.2, INK, 0); line(c, [[48, -34], [54, -35]], 2.2, INK, 0); }
      if (it.hit <= 0) { if (it.flip) c.scale(-1, 1); const s = it.flip ? -1 : 1; for (let i = 0; i < 3; i++) { const k = (t * 0.6 + i / 3) % 1; c.globalAlpha = 1 - k; c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 3; c.font = `${11 + k * 14}px Bangers, Impact, sans-serif`; c.strokeText('Z', s * (62 + k * 26), -46 - k * 42); c.fillText('Z', s * (62 + k * 26), -46 - k * 42); } }
    }
    c.restore();
  }

  window.Scene = { THEMES, LANE_H, BACK, BAND, backdrop, road, foreground, banner, item };
})();
