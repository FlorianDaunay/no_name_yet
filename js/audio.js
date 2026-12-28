/* Périhélie — son 100 % synthétisé (WebAudio), aucun fichier audio. */
(function (root) {
  'use strict';

  const A = {};
  let ctx = null, master = null, sfxBus = null, musicBus = null, verb = null;
  let muted = localStorage.getItem('peri.muted') === '1';
  let musicOn = localStorage.getItem('peri.music') !== '0';
  let padNodes = null;
  let noiseBuf = null;

  // Gamme pentatonique (ré mineur pentatonique) pour les éclats et la musique
  const SCALE = [0, 3, 5, 7, 10];
  const BASE = 146.83; // ré3
  const noteHz = (deg, oct = 0) => {
    const n = SCALE.length;
    const o = Math.floor(deg / n) + oct;
    const s = SCALE[((deg % n) + n) % n];
    return BASE * Math.pow(2, o + s / 12);
  };

  function makeReverb(seconds, decay) {
    const rate = ctx.sampleRate, len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    const cv = ctx.createConvolver();
    cv.buffer = buf;
    return cv;
  }

  A.init = function () {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);

    verb = makeReverb(3.2, 2.6);
    const verbGain = ctx.createGain(); verbGain.gain.value = 0.35;
    verb.connect(verbGain); verbGain.connect(master);

    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master); sfxBus.connect(verb);
    musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? 0.5 : 0; musicBus.connect(master); musicBus.connect(verb);

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    startPad();
  };

  A.isMuted = () => muted;
  A.setMuted = function (m) {
    muted = m; localStorage.setItem('peri.muted', m ? '1' : '0');
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.05);
  };
  A.toggleMute = () => A.setMuted(!muted);
  A.isMusic = () => musicOn;
  A.setMusic = function (on) {
    musicOn = on; localStorage.setItem('peri.music', on ? '1' : '0');
    if (musicBus) musicBus.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.3);
  };

  function env(g, t, a, peak, d, sustain = 0.0001) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t + a + d);
  }

  function tone(freq, opts = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + (opts.delay || 0);
    const o = ctx.createOscillator();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + (opts.glide || opts.dur || 0.3));
    if (opts.detune) o.detune.value = opts.detune;
    const g = ctx.createGain();
    env(g, t, opts.attack || 0.005, opts.vol || 0.2, opts.dur || 0.3);
    let node = o;
    if (opts.filter) {
      const f = ctx.createBiquadFilter();
      f.type = opts.filter; f.frequency.value = opts.cutoff || 2000; f.Q.value = opts.q || 1;
      o.connect(f); node = f;
    }
    node.connect(g); g.connect(opts.bus || sfxBus);
    o.start(t); o.stop(t + (opts.attack || 0.005) + (opts.dur || 0.3) + 0.05);
  }

  function noise(opts = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + (opts.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = opts.filter || 'lowpass';
    f.frequency.setValueAtTime(opts.from || 2000, t);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + (opts.dur || 0.5));
    f.Q.value = opts.q || 0.7;
    const g = ctx.createGain();
    env(g, t, opts.attack || 0.005, opts.vol || 0.3, opts.dur || 0.5);
    src.connect(f); f.connect(g); g.connect(sfxBus);
    src.start(t, Math.random() * 1.5); src.stop(t + (opts.attack || 0.005) + (opts.dur || 0.5) + 0.05);
  }

  // ---- effets ----
  A.launch = function (power01) {
    noise({ filter: 'bandpass', from: 400 + 1200 * power01, to: 3500, dur: 0.45, vol: 0.22, q: 1.5, attack: 0.02 });
    tone(220 + 220 * power01, { to: 70, dur: 0.35, vol: 0.18, type: 'triangle' });
  };
  let shardCount = 0;
  A.resetShardChain = () => { shardCount = 0; };
  A.shard = function () {
    const f = noteHz(7 + shardCount * 2, 1);
    shardCount++;
    tone(f, { type: 'sine', dur: 1.2, vol: 0.18 });
    tone(f * 2, { type: 'sine', dur: 0.6, vol: 0.06, delay: 0.01 });
    tone(f * 3.01, { type: 'triangle', dur: 0.25, vol: 0.03 });
  };
  A.bounce = function () {
    tone(660, { to: 990, dur: 0.12, vol: 0.12, type: 'square', filter: 'lowpass', cutoff: 2500 });
  };
  A.portal = function () {
    tone(200, { to: 1600, dur: 0.35, vol: 0.12, type: 'sawtooth', filter: 'bandpass', cutoff: 1200, q: 6 });
    tone(1600, { to: 300, dur: 0.4, vol: 0.08, type: 'sine', delay: 0.15 });
  };
  A.crash = function () {
    noise({ from: 3000, to: 80, dur: 0.9, vol: 0.5 });
    tone(110, { to: 30, dur: 0.6, vol: 0.35, type: 'sine' });
  };
  A.swallow = function () { // trou noir
    tone(400, { to: 25, dur: 1.4, vol: 0.3, type: 'sawtooth', filter: 'lowpass', cutoff: 600 });
    noise({ from: 800, to: 40, dur: 1.4, vol: 0.25 });
  };
  A.lost = function () {
    tone(330, { to: 110, dur: 0.9, vol: 0.12, type: 'triangle' });
  };
  A.win = function (stars) {
    const seq = [0, 2, 4, 5, 7, 9];
    seq.forEach((d, i) => tone(noteHz(d + 5, 0), { type: 'triangle', dur: 0.9, vol: 0.13, delay: i * 0.09 }));
    tone(noteHz(10, 0), { type: 'sine', dur: 2.5, vol: 0.12, delay: 0.55 });
    tone(noteHz(14, 0), { type: 'sine', dur: 2.5, vol: 0.08, delay: 0.55 });
    for (let s = 0; s < stars; s++) tone(noteHz(12 + s * 2, 1), { type: 'sine', dur: 0.8, vol: 0.12, delay: 0.9 + s * 0.22 });
  };
  A.star = function (i) { tone(noteHz(12 + i * 2, 1), { type: 'sine', dur: 0.7, vol: 0.12 }); };
  A.click = function () { tone(1200, { to: 900, dur: 0.05, vol: 0.06, type: 'triangle' }); };
  let lastTick = 0;
  A.aimTick = function (power01) {
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - lastTick < 0.045) return;
    lastTick = now;
    tone(300 + power01 * 900, { dur: 0.03, vol: 0.025, type: 'sine' });
  };

  // ---- nappe d'ambiance générative ----
  function startPad() {
    const out = ctx.createGain(); out.gain.value = 0.0001;
    out.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 6);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 0.5;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05;
    const lfoG = ctx.createGain(); lfoG.gain.value = 350;
    lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();
    lp.connect(out); out.connect(musicBus);
    const voices = [];
    [0, 7, 12, 15].forEach((semi, i) => {
      for (const det of [-6, 6]) {
        const o = ctx.createOscillator();
        o.type = i === 0 ? 'sine' : 'triangle';
        o.frequency.value = BASE / 2 * Math.pow(2, semi / 12);
        o.detune.value = det;
        const g = ctx.createGain(); g.gain.value = i === 0 ? 0.08 : 0.035;
        o.connect(g); g.connect(lp); o.start();
        voices.push(o);
      }
    });
    padNodes = { out, voices };
    // petites notes aléatoires, comme des étoiles qui scintillent
    const sparkle = () => {
      if (!ctx) return;
      if (musicOn && !muted && Math.random() < 0.7) {
        const deg = Math.floor(Math.random() * 10);
        tone(noteHz(deg, 1), { type: 'sine', dur: 2.5 + Math.random() * 2, vol: 0.025 + Math.random() * 0.02, attack: 0.4, bus: musicBus });
      }
      setTimeout(sparkle, 1800 + Math.random() * 4200);
    };
    setTimeout(sparkle, 3000);
    // dérive lente de l'accord
    const chords = [[0, 7, 12, 15], [-2, 5, 10, 14], [-4, 3, 10, 15], [-5, 2, 7, 14]];
    let ci = 0;
    setInterval(() => {
      ci = (ci + 1) % chords.length;
      const ch = chords[ci];
      voices.forEach((o, k) => {
        const semi = ch[Math.floor(k / 2)];
        o.frequency.setTargetAtTime(BASE / 2 * Math.pow(2, semi / 12), ctx.currentTime, 2.5);
      });
    }, 16000);
  }

  root.PERI = root.PERI || {};
  root.PERI.Audio = A;
})(window);
