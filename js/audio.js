// Everything you hear is synthesised on the spot, which is its excuse.
(function () {
  'use strict';
  let ac = null, out = null, noise = null, wind = null, windF = null, muted = false, beat = 0, nextAt = 0, playing = false, tick = 0;
  try { muted = localStorage.getItem('farce.mute') === '1'; } catch (e) { /* storage unavailable */ }

  function start() {
    if (ac) { ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    out = ac.createGain(); out.gain.value = muted ? 0 : 0.5;
    const comp = ac.createDynamicsCompressor(); out.connect(comp); comp.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
    windF = ac.createBiquadFilter(); windF.type = 'bandpass'; windF.Q.value = 0.7; windF.frequency.value = 400;
    wind = ac.createGain(); wind.gain.value = 0; src.connect(windF); windF.connect(wind); wind.connect(out); src.start();
    setInterval(schedule, 60);
  }
  function tone(f0, f1, dur, vol = 0.2, type = 'square', at = 0) {
    if (!ac) return;
    const t = Math.max(ac.currentTime, at || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  function hiss(dur, vol, freq, type = 'lowpass', at = 0) {
    if (!ac) return;
    const t = Math.max(ac.currentTime, at || 0), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5, dur);
  }
  const sfx = {
    jump: () => tone(220, 620, 0.16, 0.13, 'triangle'),
    slam: () => tone(700, 140, 0.25, 0.09, 'sawtooth'),
    perfect: (n = 1) => { [0, 4, 7].forEach((s, i) => tone(520 * 2 ** ((s + n * 2) / 12), 520 * 2 ** ((s + n * 2) / 12), 0.14, 0.13, 'triangle', ac && ac.currentTime + i * 0.05)); },
    thud: () => { hiss(0.16, 0.35, 320); tone(120, 50, 0.14, 0.25, 'sine'); },
    punch: () => { hiss(0.09, 0.5, 1400); tone(240, 70, 0.1, 0.3, 'square'); },
    slap: () => { hiss(0.06, 0.6, 2600, 'highpass'); tone(500, 200, 0.08, 0.2, 'triangle'); },
    crash: () => { hiss(0.45, 0.5, 1000); for (let i = 0; i < 6; i++) tone(500 + Math.random() * 1500, 300, 0.12, 0.07, 'square', ac && ac.currentTime + 0.05 + i * 0.07 + Math.random() * 0.04); tone(500, 120, 0.7, 0.1, 'sawtooth'); },
    boing: () => { for (let i = 0; i < 4; i++) tone(180 + i * 60, 420 - i * 40, 0.1, 0.2 - i * 0.04, 'sine', ac && ac.currentTime + i * 0.08); },
    moo: () => { tone(170, 120, 0.7, 0.2, 'sawtooth'); tone(172, 118, 0.7, 0.14, 'square'); },
    horn: () => { for (const f of [440, 466, 554]) tone(f, f * 0.98, 0.7, 0.18, 'sawtooth'); },
    bell: () => { tone(1900, 1880, 0.35, 0.14, 'sine'); tone(2850, 2830, 0.25, 0.08, 'sine', ac && ac.currentTime + 0.09); },
    pickup: () => { tone(660, 660, 0.07, 0.12); tone(990, 990, 0.12, 0.12, 'square', ac && ac.currentTime + 0.07); },
    boost: () => { hiss(0.5, 0.25, 900, 'bandpass'); tone(200, 900, 0.4, 0.12, 'sawtooth'); },
    squelch: () => hiss(0.1, 0.12, 500, 'bandpass'),
    count: () => tone(440, 440, 0.18, 0.2), go: () => tone(880, 880, 0.5, 0.2),
    win: () => [0, 4, 7, 12, 7, 12].forEach((s, i) => tone(392 * 2 ** (s / 12), 392 * 2 ** (s / 12), 0.2, 0.18, 'square', ac && ac.currentTime + i * 0.12)),
    lose: () => [7, 6, 5, 4].forEach((s, i) => tone(196 * 2 ** (s / 12), 180 * 2 ** (s / 12), i === 3 ? 0.9 : 0.28, 0.16, 'sawtooth', ac && ac.currentTime + i * 0.3)),
  };

  // Frantic oom-pah. I IV I V, with a tune that is mostly running late.
  const CH = [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]];
  const TUNE = [12, 16, 19, 16, 12, 16, 19, null, 17, 21, 24, 21, 17, null, 21, null, 24, 19, 16, 19, 12, 16, 14, 12, 11, 14, 19, 23, 26, 23, 19, null];
  const hz = (s) => 130.8 * 2 ** (s / 12);
  function schedule() {
    if (!ac || !playing) return;
    if (nextAt < ac.currentTime) nextAt = ac.currentTime + 0.05;
    while (nextAt < ac.currentTime + 0.18) {
      const ch = CH[(beat >> 3) & 3], h = beat & 7, up = (beat >> 5) % 4 === 3 ? 2 : 0;
      if (h % 4 === 0) tone(hz(ch[h ? 2 : 0] - 12 + up), hz(ch[h ? 2 : 0] - 12 + up) * 0.97, 0.17, 0.2, 'triangle', nextAt);
      if (h % 4 === 2) { for (const n of ch) tone(hz(n + 12 + up), hz(n + 12 + up), 0.07, 0.035, 'square', nextAt); hiss(0.04, 0.09, 5000, 'highpass', nextAt); }
      const n = TUNE[beat & 31]; if (n !== null && (beat >> 5) % 2 === 0 | (beat & 1) === 0) tone(hz(n + 12 + up), hz(n + 12 + up), 0.11, 0.05, 'square', nextAt);
      nextAt += 60 / 172 / 2; beat++;
    }
  }
  function ambience(speed, air, coasting) {
    if (!ac) return;
    const v = Math.min(1.6, speed / 1100);
    wind.gain.setTargetAtTime(v * v * (air ? 0.16 : 0.08), ac.currentTime, 0.08);
    windF.frequency.setTargetAtTime(250 + v * 900 + (air ? 300 : 0), ac.currentTime, 0.1);
    if (coasting && ++tick % 4 === 0) hiss(0.015, 0.07, 4500, 'highpass');
  }
  window.Sound = {
    start, sfx, ambience, music: (on) => { playing = on; },
    get muted() { return muted; },
    toggle() { muted = !muted; if (out) out.gain.value = muted ? 0 : 0.5; try { localStorage.setItem('farce.mute', muted ? '1' : '0'); } catch (e) { /* fine */ } return muted; },
    suspend: (on) => { if (ac) on ? ac.suspend() : ac.resume(); },
  };
})();
