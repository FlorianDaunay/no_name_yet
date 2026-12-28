/* Périhélie — boucle de jeu, entrées, écrans, progression. */
(function () {
  'use strict';
  const P = PERI.Physics, R = PERI.Render, A = PERI.Audio, Gen = PERI.Gen;
  const TAU = Math.PI * 2;
  const $ = s => document.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  const PREVIEW_STEPS = 170;   // ~0,7 s d'aperçu
  const HELP_AFTER = 6;        // lancers avant de proposer l'aide
  const DRAG_FULL = 260;       // px écran de glisser pour 100 % de puissance

  // ---------- données ----------
  const SECTORS = (window.PERI_SECTORS || []).slice().sort((a, b) => a.order - b.order);
  const ALL = [];
  SECTORS.forEach(sec => sec.levels.forEach((lv, i) => { P.prepare(lv); ALL.push({ sec, i, lv, key: `${sec.id}:${i}` }); }));
  const UNLOCK_ALL = /[?&]all\b/.test(location.search);

  const store = {
    load() { try { return JSON.parse(localStorage.getItem('peri.progress') || '{}'); } catch (e) { return {}; } },
    save(p) { localStorage.setItem('peri.progress', JSON.stringify(p)); },
  };
  let progress = store.load();
  const starsOf = key => { const b = (progress[key] || {}).stars || 0; return (b & 1) + ((b >> 1) & 1) + ((b >> 2) & 1); };
  const isDone = key => ((progress[key] || {}).stars || 0) & 1;
  const isUnlocked = idx => UNLOCK_ALL || idx === 0 || isDone(ALL[idx - 1].key) || isDone(ALL[idx].key);
  const totalStars = () => ALL.reduce((s, e) => s + starsOf(e.key), 0);

  // ---------- état ----------
  const S = {
    screen: 'title',      // title | select | play
    mode: 'campaign',     // campaign | endless | demo
    idx: 0,               // index dans ALL (campagne)
    lv: null,
    phase: 'aim',         // aim | fly | end | rewind
    aim: { angle: 0, power: 300 },
    probe: null,
    simT: 0,
    acc: 0,
    trail: [],
    ghost: [],
    ghosts: [],
    preview: null,
    previewDirty: true,
    attempts: 0,
    endTimer: 0,
    rewindFrom: 0,
    rewindT: 0,
    fast: false,
    fastHold: false,
    time: 0,
    won: false,
    endless: null,        // { seed, depth, stars, attempts }
    demoTimer: 0,
    hintShown: false,
  };

  // ---------- canvas ----------
  const canvas = $('#game');
  R.init(canvas);
  window.addEventListener('resize', () => R.resize());

  // ---------- écran titre (mode démo) ----------
  const DEMO = P.prepare({
    name: 'demo',
    start: { x: 150, y: 800 },
    target: { x: -999, y: -999, r: 1 },
    bodies: [
      { x: 1250, y: 720, r: 70, m: 26000, style: 'sun' },
      { r: 24, m: 5000, style: 'ocean', orbit: { cx: 1250, cy: 720, R: 210, period: 14, phase: 0.55 } },
      { r: 16, m: 3000, style: 'ice', orbit: { cx: 1250, cy: 720, R: 330, period: 22, phase: 0.62, dir: -1 } },
      { x: 1400, y: 170, r: 45, m: 12000, style: 'gas' },
      { type: 'blackhole', x: 230, y: 190, r: 12, m: 30000 },
      { x: 420, y: 620, r: 30, m: 7000, style: 'lava' },
    ],
    shards: [],
  });

  function startDemoShot() {
    S.lv = DEMO;
    S.aim = { angle: -0.2 - Math.random() * 1.0, power: 260 + Math.random() * 300 };
    launch(true);
  }

  // ---------- chargement d'un niveau ----------
  function loadLevel(lv, hue) {
    S.lv = lv;
    S.helpPath = null;
    R.setLevel(lv, hue);
    S.phase = 'aim';
    S.probe = null;
    S.simT = 0;
    S.trail = [];
    S.ghosts = [];
    S.attempts = 0;
    S.won = false;
    const dx = lv.target.x - lv.start.x, dy = lv.target.y - lv.start.y;
    S.aim = { angle: Math.atan2(dy, dx), power: lv.maxPower * 0.5 };
    S.previewDirty = true;
    updateHud();
    showHint(lv.hint);
  }

  function playCampaign(idx) {
    S.mode = 'campaign';
    S.idx = idx;
    const e = ALL[idx];
    go('play');
    loadLevel(e.lv, e.sec.hue);
    $('#hud-sector').textContent = `${e.sec.name} · ${e.i + 1}/${e.sec.levels.length}`;
    $('#hud-level').textContent = e.lv.name;
  }

  /** Joue un niveau personnalisé (atelier ou lien partagé). */
  function playCustom(raw, fromEditor) {
    S.mode = 'custom';
    S.customRaw = raw;
    S.fromEditor = !!fromEditor;
    const lv = P.prepare(JSON.parse(JSON.stringify(raw)));
    go('play');
    loadLevel(lv, raw.hue != null ? raw.hue : 250);
    $('#hud-sector').textContent = fromEditor ? 'Atelier · test' : 'Niveau partagé';
    $('#hud-level').textContent = lv.name || 'Sans titre';
  }

  function playEndless(depth) {
    S.mode = 'endless';
    go('play');
    const E = S.endless;
    $('#loading').classList.add('show');
    setTimeout(() => {
      const lv = Gen.generate(E.seed, depth);
      $('#loading').classList.remove('show');
      E.depth = depth;
      loadLevel(P.prepare(lv), 175 + (E.seed * 37 + depth * 47) % 165);
      $('#hud-sector').textContent = `Dérive #${E.seed} · profondeur ${depth + 1}`;
      $('#hud-level').textContent = lv.name;
      if (depth === 0) showHint('Mode Dérive : des systèmes générés à l\'infini, chacun garanti soluble. Jusqu\'où irez-vous ?');
    }, 40);
  }

  // ---------- tir ----------
  function launch(demo) {
    const lv = S.lv;
    S.probe = P.launch(lv, S.aim.angle, S.aim.power);
    S.phase = 'fly';
    S.simT = 0; S.acc = 0;
    S.trail = [lv.start.x, lv.start.y];
    S.ghost = [lv.start.x, lv.start.y];
    S.preview = null;
    if (!demo) {
      S.attempts++;
      A.resetShardChain();
      A.launch(S.aim.power / lv.maxPower);
      R.burst(lv.start.x, lv.start.y, '160,210,255', 26, 220, 0.6, 2.5);
      hideHint();
      updateHud();
    }
  }

  function endFlight() {
    const s = S.probe, lv = S.lv;
    const demo = S.mode === 'demo' && S.screen === 'title';
    S.ghost.push(s.x, s.y);
    S.ghosts.push(S.ghost);
    if (S.ghosts.length > 3) S.ghosts.shift();
    if (s.state === 'won') return winLevel();
    S.phase = 'end';
    S.endTimer = 0;
    if (s.state === 'crashed') {
      const bh = s.hit && s.hit.type === 'blackhole';
      if (bh) {
        R.burst(s.x, s.y, '255,170,90', 40, 120, 1.2, 2);
        if (!demo) A.swallow();
      } else {
        R.burst(s.x, s.y, '255,190,120', 60, 380, 1.0, 3);
        R.burst(s.x, s.y, '255,255,255', 20, 200, 0.5, 2);
        R.shake(14);
        if (!demo) A.crash();
      }
    } else if (!demo) A.lost();
    if (!demo) setStatus(s.state === 'crashed' ? (s.hit && s.hit.type === 'blackhole' ? 'Avalée par l\'horizon' : 'Collision') : s.state === 'timeout' ? 'Perdue en orbite' : 'Perdue dans le vide');
  }

  function winLevel() {
    const lv = S.lv, s = S.probe;
    S.phase = 'end'; S.won = true;
    const allShards = s.shards === P.allShardsMask(lv);
    const fast = S.attempts <= 3;
    const bits = 1 | (allShards ? 2 : 0) | (fast ? 4 : 0);
    const nStars = 1 + (allShards ? 1 : 0) + (fast ? 1 : 0);
    R.burst(lv.target.x, lv.target.y, '120,255,200', 90, 420, 1.4, 3);
    R.burst(lv.target.x, lv.target.y, '255,255,255', 30, 250, 0.8, 2);
    R.flash(0.6, '120,255,200');
    A.win(nStars);
    let isNewBest = false;
    if (S.mode === 'campaign') {
      const key = ALL[S.idx].key;
      const prev = progress[key] || { stars: 0 };
      isNewBest = (prev.stars | bits) !== prev.stars;
      progress[key] = { stars: prev.stars | bits, best: Math.min(prev.best || 999, S.attempts) };
      store.save(progress);
    } else if (S.mode === 'endless') {
      S.endless.stars += nStars;
      S.endless.attempts += S.attempts;
      const best = +(localStorage.getItem('peri.endlessBest') || 0);
      if (S.endless.depth + 1 > best) { localStorage.setItem('peri.endlessBest', S.endless.depth + 1); isNewBest = true; }
    }
    setTimeout(() => showResult(bits, allShards, fast, isNewBest), 750);
  }

  // ---------- boucle ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    S.time += dt;
    update(dt);
    R.update(dt);
    const lv = S.lv;
    R.draw({
      lv,
      time: S.time,
      simT: S.simT,
      probe: S.probe,
      trail: S.phase === 'fly' || S.phase === 'end' ? S.trail : null,
      ghosts: S.mode === 'demo' ? null : S.ghosts,
      aim: S.phase === 'aim' && S.screen === 'play' ? S.aim : null,
      preview: S.phase === 'aim' && S.screen === 'play' ? S.preview : null,
      shardMask: S.probe && (S.phase === 'fly' || S.phase === 'end') ? S.probe.shards : 0,
      won: S.won,
      help: S.screen === 'play' ? S.helpPath : null,
    });
    if (S.screen === 'editor' && PERI.Editor) R.withWorld(PERI.Editor.overlay);
    requestAnimationFrame(frame);
  }

  function update(dt) {
    if (!S.lv) return;
    const lv = S.lv;
    if (S.screen === 'title') {
      if (S.phase !== 'fly') {
        S.demoTimer -= dt;
        if (S.demoTimer <= 0) { startDemoShot(); S.demoTimer = 2.5; }
      }
    }
    if (S.phase === 'aim' && S.previewDirty && S.screen === 'play') {
      const r = P.simulate(lv, S.aim.angle, S.aim.power, { record: 4, maxSteps: PREVIEW_STEPS });
      S.preview = r.path;
      S.previewDirty = false;
      updateAimReadout();
    }
    if (S.phase === 'fly') {
      const speed = (S.fast || S.fastHold) ? 3 : 1;
      S.acc += dt * speed / P.DT;
      const s = S.probe;
      let n = 0;
      while (S.acc >= 1 && s.state === 'flying') {
        S.acc -= 1;
        P.step(lv, s, true);
        n++;
        if (n % 2 === 0) S.trail.push(s.x, s.y);
        if (n % 4 === 0) S.ghost.push(s.x, s.y);
        if (s.events) handleEvents(s.events);
      }
      if (S.trail.length > 3000) S.trail.splice(0, S.trail.length - 3000);
      S.simT = s.t;
      // traînée de particules
      if (Math.random() < 0.6) R.emit(s.x, s.y, -s.vx * 0.05 + (Math.random() - 0.5) * 20, -s.vy * 0.05 + (Math.random() - 0.5) * 20, '120,190,255', 0.5, 2);
      if (s.state !== 'flying') endFlight();
    } else if (S.phase === 'end') {
      S.endTimer += dt;
      if (!S.won && S.endTimer > (S.screen === 'title' ? 0.4 : 1.0)) beginRewind();
    } else if (S.phase === 'rewind') {
      S.rewindT += dt / 0.55;
      const f = Math.min(1, S.rewindT);
      const e = 1 - Math.pow(1 - f, 3);
      S.simT = S.rewindFrom * (1 - e);
      if (f >= 1) { S.simT = 0; S.phase = 'aim'; S.probe = null; S.previewDirty = true; setStatus(''); }
    }
  }

  function beginRewind() {
    if (S.phase === 'rewind' || S.phase === 'aim') return;
    S.phase = 'rewind';
    S.rewindFrom = S.simT;
    S.rewindT = 0;
    S.trail = [];
    if (S.rewindFrom < 0.01) { S.phase = 'aim'; S.probe = null; S.previewDirty = true; }
  }

  function handleEvents(evs) {
    const demo = S.screen === 'title';
    for (const e of evs) {
      if (e.type === 'shard') {
        const sh = S.lv.shards[e.i];
        R.burst(sh.x, sh.y, '255,220,120', 40, 260, 0.9, 2.5);
        if (!demo) { A.shard(); updateHud(); }
      } else if (e.type === 'bounce') {
        R.wallHit(e.i);
        R.burst(S.probe.x, S.probe.y, '140,235,255', 14, 160, 0.4, 2);
        if (!demo) A.bounce();
      } else if (e.type === 'portal') {
        const p = S.lv.portals[e.i];
        R.burst(p.ax, p.ay, '120,255,210', 24, 180, 0.6, 2);
        R.burst(p.bx, p.by, '120,255,210', 24, 180, 0.6, 2);
        S.trail.push(NaN, NaN); // coupure (gérée par la distance)
        S.trail.length -= 2;
        if (!demo) A.portal();
      }
    }
  }

  // ---------- entrées ----------
  let drag = null;
  canvas.addEventListener('pointerdown', ev => {
    A.init();
    if (S.screen !== 'play' || S.won || $('#result').classList.contains('show')) return;
    if (S.phase === 'fly') { // couper le vol
      S.probe.state = 'lost';
      endFlight();
      return;
    }
    if (S.phase === 'end' || S.phase === 'rewind') { S.simT = 0; S.phase = 'aim'; S.probe = null; S.trail = []; S.previewDirty = true; setStatus(''); }
    canvas.setPointerCapture(ev.pointerId);
    drag = { x: ev.clientX, y: ev.clientY, moved: false, angle0: S.aim.angle, power0: S.aim.power };
  });
  canvas.addEventListener('pointermove', ev => {
    if (!drag) return;
    const dx = drag.x - ev.clientX, dy = drag.y - ev.clientY;
    const L = Math.hypot(dx, dy);
    if (L < 6 && !drag.moved) return;
    drag.moved = true;
    S.aim.angle = Math.atan2(dy, dx);
    S.aim.power = Math.max(P.MIN_POWER, Math.min(S.lv.maxPower, L / DRAG_FULL * S.lv.maxPower));
    S.previewDirty = true;
    A.aimTick(S.aim.power / S.lv.maxPower);
  });
  const endDrag = ev => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.moved && S.phase === 'aim') {
      if (ev.type === 'pointercancel') { S.aim.angle = d.angle0; S.aim.power = d.power0; S.previewDirty = true; return; }
      launch(false);
    }
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('contextmenu', ev => ev.preventDefault());

  window.addEventListener('keydown', ev => {
    A.init();
    const k = ev.key;
    if (S.screen !== 'play') {
      if (S.screen === 'title' && (k === 'Enter' || k === ' ')) { ev.preventDefault(); go('select'); }
      else if (S.screen === 'select' && k === 'Escape') go('title');
      else if (S.screen === 'editor' && PERI.Editor) PERI.Editor.key(ev);
      return;
    }
    if ($('#result').classList.contains('show')) {
      if (k === 'Enter' || k === ' ') { ev.preventDefault(); $('#res-next').click(); }
      else if (k === 'r' || k === 'R') $('#res-retry').click();
      else if (k === 'Escape') $('#res-menu').click();
      return;
    }
    if (S.won) return;
    const fine = ev.shiftKey;
    const lv = S.lv;
    const nudge = () => {
      if (S.phase === 'end' || S.phase === 'rewind') { S.simT = 0; S.phase = 'aim'; S.probe = null; S.trail = []; setStatus(''); }
      S.previewDirty = true;
    };
    switch (k) {
      case 'ArrowLeft': if (S.phase !== 'fly') { S.aim.angle -= (fine ? 0.1 : 0.5) * Math.PI / 180; nudge(); } ev.preventDefault(); break;
      case 'ArrowRight': if (S.phase !== 'fly') { S.aim.angle += (fine ? 0.1 : 0.5) * Math.PI / 180; nudge(); } ev.preventDefault(); break;
      case 'ArrowUp': if (S.phase !== 'fly') { S.aim.power = Math.min(lv.maxPower, S.aim.power + (fine ? 1 : 5)); nudge(); A.aimTick(S.aim.power / lv.maxPower); } ev.preventDefault(); break;
      case 'ArrowDown': if (S.phase !== 'fly') { S.aim.power = Math.max(P.MIN_POWER, S.aim.power - (fine ? 1 : 5)); nudge(); A.aimTick(S.aim.power / lv.maxPower); } ev.preventDefault(); break;
      case ' ': case 'Enter':
        ev.preventDefault();
        if (S.phase === 'fly') { S.probe.state = 'lost'; endFlight(); }
        else { if (S.phase !== 'aim') nudge(); launch(false); }
        break;
      case 'r': case 'R':
        if (S.phase === 'fly') { S.probe.state = 'lost'; endFlight(); }
        beginRewind();
        break;
      case 'f': case 'F': S.fastHold = true; break;
      case 'g': case 'G': if (S.attempts >= HELP_AFTER) revealHelp(); break;
      case 'm': case 'M': toggleMute(); break;
      case 'h': case 'H': case '?': toggleHint(); break;
      case 'Escape': backToMenu(); break;
    }
  });
  window.addEventListener('keyup', ev => { if (ev.key === 'f' || ev.key === 'F') S.fastHold = false; });

  // ---------- interface ----------
  function go(screen) {
    S.screen = screen;
    document.body.dataset.screen = screen;
    if (screen === 'editor') R.setInsets(70, 296, 10, 30); else R.setInsets(0, 0, 0, 0);
    $('#result').classList.remove('show');
    if (screen === 'title') {
      S.mode = 'demo';
      R.setLevel(DEMO, 215);
      S.lv = DEMO; S.phase = 'aim'; S.won = false; S.ghosts = []; S.demoTimer = 0.5;
      hideHint();
    }
    if (screen === 'editor') { hideHint(); S.mode = 'editor'; S.phase = 'aim'; S.probe = null; S.won = false; S.ghosts = []; S.simT = 0; PERI.Editor.enter(); }
    if (screen === 'select') {
      buildSelect();
      if (S.mode !== 'demo') { S.mode = 'demo'; R.setLevel(DEMO, 215); S.lv = DEMO; S.phase = 'aim'; S.won = false; S.ghosts = []; }
      hideHint();
    }
  }

  function updateHud() {
    const lv = S.lv;
    if (!lv || S.screen !== 'play') return;
    $('#hud-attempts').textContent = S.attempts;
    const box = $('#hud-shards');
    box.innerHTML = '';
    const mask = S.probe ? S.probe.shards : 0;
    lv.shards.forEach((s, i) => box.appendChild(el('span', 'shard' + (mask & (1 << i) ? ' got' : ''), '✦')));
    if (!lv.shards.length) box.appendChild(el('span', 'shard none', '—'));
    $('#btn-help').style.display = S.attempts >= HELP_AFTER && !S.helpPath ? '' : 'none';
  }

  function updateAimReadout() {
    let deg = (S.aim.angle * 180 / Math.PI) % 360; if (deg < 0) deg += 360;
    $('#aim-readout').textContent = `${deg.toFixed(1)}°  ·  ${Math.round(S.aim.power / S.lv.maxPower * 100)} %`;
  }

  let statusTimer = 0;
  function setStatus(t) {
    const e = $('#status');
    e.textContent = t;
    e.classList.toggle('show', !!t);
    clearTimeout(statusTimer);
    if (t) statusTimer = setTimeout(() => e.classList.remove('show'), 1600);
  }

  function showHint(t) {
    const h = $('#hint');
    if (!t) { h.classList.remove('show'); return; }
    h.textContent = t;
    h.classList.add('show');
  }
  function hideHint() { $('#hint').classList.remove('show'); }
  function toggleHint() {
    const h = $('#hint');
    if (h.classList.contains('show')) hideHint(); else showHint(S.lv && S.lv.hint ? S.lv.hint : 'Aucun indice pour ce système — fiez-vous à l\'aperçu.');
  }

  function toggleMute() {
    A.init(); A.toggleMute();
    $('#btn-sound').classList.toggle('off', A.isMuted());
  }

  function showResult(bits, allShards, fast, isNewBest) {
    const r = $('#result');
    const starsBox = $('#res-stars');
    starsBox.innerHTML = '';
    const labels = ['Balise atteinte', S.lv.shards.length ? 'Tous les éclats en un vol' : 'Aucun éclat ici', 'En 3 lancers ou moins'];
    const got = [true, allShards, fast];
    labels.forEach((lab, i) => {
      const s = el('div', 'res-star' + (got[i] ? ' got' : ''), `<span class="big">★</span><span class="lab">${lab}</span>`);
      starsBox.appendChild(s);
      if (got[i]) setTimeout(() => { s.classList.add('pop'); A.star(i); }, 250 + i * 260);
    });
    $('#res-title').textContent = S.mode === 'endless' ? `Profondeur ${S.endless.depth + 1} franchie` : 'Balise atteinte';
    let sub = `${S.attempts} lancer${S.attempts > 1 ? 's' : ''}`;
    if (S.mode === 'endless') sub += ` · ${S.endless.stars} ★ au total · record : ${localStorage.getItem('peri.endlessBest') || 0}`;
    if (isNewBest) sub += S.mode === 'endless' ? ' · nouveau record !' : ' · nouvelle étoile !';
    $('#res-sub').textContent = sub;
    const hasNext = S.mode === 'endless' || (S.mode === 'campaign' && S.idx < ALL.length - 1);
    $('#res-menu').textContent = S.mode === 'custom' && S.fromEditor ? 'Atelier' : 'Niveaux';
    $('#res-next').style.display = hasNext ? '' : 'none';
    if (S.mode === 'campaign' && S.idx === ALL.length - 1) $('#res-sub').textContent += ' · Vous avez traversé l\'Horizon. Merci d\'avoir joué !';
    r.classList.add('show');
  }

  $('#res-retry').onclick = () => { A.click(); $('#result').classList.remove('show'); if (S.mode === 'campaign') playCampaign(S.idx); else if (S.mode === 'custom') playCustom(S.customRaw, S.fromEditor); else { const d = S.endless.depth; loadLevel(S.lv, null); S.won = false; } };
  $('#res-next').onclick = () => {
    A.click();
    $('#result').classList.remove('show');
    if (S.mode === 'campaign') playCampaign(Math.min(ALL.length - 1, S.idx + 1));
    else playEndless(S.endless.depth + 1);
  };
  const backToMenu = () => go(S.mode === 'custom' && S.fromEditor ? 'editor' : 'select');
  $('#res-menu').onclick = () => { A.click(); backToMenu(); };

  $('#btn-play').onclick = () => { A.init(); A.click(); go('select'); };
  $('#btn-back').onclick = () => { A.click(); go('title'); };
  $('#btn-menu').onclick = () => { A.click(); backToMenu(); };
  $('#btn-hint').onclick = () => { A.click(); toggleHint(); };
  $('#btn-fast').onclick = () => { A.click(); S.fast = !S.fast; $('#btn-fast').classList.toggle('on', S.fast); };
  $('#btn-sound').onclick = () => toggleMute();
  $('#btn-sound').classList.toggle('off', A.isMuted());
  $('#btn-retry').onclick = () => {
    A.click();
    if (S.phase === 'fly') { S.probe.state = 'lost'; endFlight(); }
    beginRewind();
  };
  $('#hint').onclick = () => hideHint();
  $('#btn-help').onclick = () => { A.click(); revealHelp(); };

  /** Aide : révèle le premier tiers d'une trajectoire gagnante. */
  function revealHelp() {
    if (S.helpPath) return;
    $('#loading p').textContent = 'Recherche d\'une trajectoire…';
    $('#loading').classList.add('show');
    setTimeout(() => {
      const lv = S.lv;
      let sol = lv._solution;
      if (!sol) {
        const r = P.search(lv, { angles: 720, powers: 24, stopAt: 1 });
        sol = r.best;
      }
      $('#loading').classList.remove('show');
      $('#loading p').textContent = 'Calcul d\'une orbite stable…';
      if (!sol) { setStatus('Aucune aide disponible'); return; }
      const sim = P.simulate(lv, sol.angle, sol.power, { record: 4 });
      const keep = Math.max(8, Math.floor(sim.path.length / 2 * 0.35)) * 2;
      S.helpPath = sim.path.slice(0, keep);
      updateHud();
      showHint('Le tracé doré montre le début d\'un tir gagnant. À vous de trouver la suite… et les éclats.');
    }, 40);
  }

  // ---------- sélection des niveaux ----------
  function buildSelect() {
    const root = $('#sectors');
    root.innerHTML = '';
    $('#total-stars').textContent = `${totalStars()} / ${ALL.length * 3} ★`;
    let gi = 0;
    for (const sec of SECTORS) {
      const s = el('section', 'sector');
      s.style.setProperty('--hue', sec.hue);
      const got = sec.levels.reduce((n, _, i) => n + starsOf(`${sec.id}:${i}`), 0);
      s.appendChild(el('header', '', `<h2>${sec.order}. ${sec.name}</h2><p>${sec.subtitle || ''}</p><span class="sec-stars">${got}/${sec.levels.length * 3} ★</span>`));
      const row = el('div', 'levels');
      sec.levels.forEach((lv, i) => {
        const idx = gi++;
        const key = `${sec.id}:${i}`;
        const unlocked = isUnlocked(idx);
        const card = el('button', 'card' + (unlocked ? '' : ' locked') + (isDone(key) ? ' done' : ''));
        const thumb = R.thumbnail(lv, 192, 108);
        thumb.className = 'thumb';
        card.appendChild(thumb);
        const st = starsOf(key);
        card.appendChild(el('div', 'card-name', `<b>${i + 1}</b> ${lv.name}`));
        card.appendChild(el('div', 'card-stars', '★★★'.split('').map((c, k) => `<i class="${k < st ? 'on' : ''}">★</i>`).join('')));
        if (!unlocked) card.appendChild(el('div', 'lock', '🔒'));
        card.disabled = !unlocked;
        card.onclick = () => { A.init(); A.click(); playCampaign(idx); };
        row.appendChild(card);
      });
      s.appendChild(row);
      root.appendChild(s);
    }
    // Dérive
    const best = localStorage.getItem('peri.endlessBest') || 0;
    const s = el('section', 'sector endless');
    s.style.setProperty('--hue', 300);
    s.appendChild(el('header', '', `<h2>∞ Dérive</h2><p>Systèmes procéduraux infinis, chacun vérifié soluble par simulation</p><span class="sec-stars">record : profondeur ${best}</span>`));
    const row = el('div', 'levels');
    const b = el('button', 'card wide', `<div class="card-name"><b>∞</b> Nouvelle dérive</div><div class="card-sub">Graine aléatoire</div>`);
    b.onclick = () => { A.init(); A.click(); S.endless = { seed: (Math.random() * 99999) | 0, depth: 0, stars: 0, attempts: 0 }; playEndless(0); };
    row.appendChild(b);
    const b2 = el('button', 'card wide', `<div class="card-name"><b>#</b> Graine du jour</div><div class="card-sub">La même pour tout le monde aujourd'hui</div>`);
    b2.onclick = () => {
      A.init(); A.click();
      const d = new Date(); const seed = (d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()) % 99999;
      S.endless = { seed, depth: 0, stars: 0, attempts: 0 }; playEndless(0);
    };
    row.appendChild(b2);
    s.appendChild(row);
    root.appendChild(s);
    // Atelier
    const se = el('section', 'sector');
    se.style.setProperty('--hue', 140);
    se.appendChild(el('header', '', `<h2>✎ Atelier</h2><p>Créez vos propres systèmes, vérifiez-les par simulation et partagez-les par lien</p>`));
    const rowE = el('div', 'levels');
    const be = el('button', 'card wide', `<div class="card-name"><b>✎</b> Ouvrir l'atelier</div><div class="card-sub">Votre brouillon est sauvegardé automatiquement</div>`);
    be.onclick = () => { A.init(); A.click(); go('editor'); };
    rowE.appendChild(be);
    se.appendChild(rowE);
    root.appendChild(se);
  }

  // ---------- démarrage ----------
  window.PERI.Game = { go, playCustom, setLevelView: (lv, hue) => { S.lv = lv; R.setLevel(lv, hue); }, S };
  const shared = location.hash.match(/lvl=([^&]+)/);
  let sharedLv = null;
  if (shared) { try { sharedLv = PERI.decodeLevel(shared[1]); } catch (e) { console.warn('lien invalide', e); } }
  if (sharedLv) playCustom(sharedLv, false); else go('title');
  requestAnimationFrame(frame);
  // accès debug depuis la console
  window.PERI.state = S;
})();
