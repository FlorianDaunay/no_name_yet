/* Périhélie — Atelier : éditeur de niveaux avec vérification par simulation
 * et partage par lien (le niveau est encodé dans l'URL).
 */
(function () {
  'use strict';
  const P = PERI.Physics, R = PERI.Render;
  const TAU = Math.PI * 2;
  const $ = s => document.querySelector(s);

  // ---------- encodage pour le partage ----------
  const RUNTIME_KEYS = new Set(['_prepared', '_solution', '_ratio']);
  function clean(lv) {
    return JSON.parse(JSON.stringify(lv, (k, v) => {
      if (RUNTIME_KEYS.has(k)) return undefined;
      if (Array.isArray(v) && v.length === 0) return undefined;
      if (typeof v === 'number') return Math.round(v * 100) / 100;
      return v;
    }));
  }
  function encodeLevel(lv) {
    const bytes = new TextEncoder().encode(JSON.stringify(clean(lv)));
    let bin = '';
    bytes.forEach(b => bin += String.fromCharCode(b));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeLevel(str) {
    const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    const lv = JSON.parse(new TextDecoder().decode(bytes));
    if (!lv.start || !lv.target) throw new Error('niveau incomplet');
    return lv;
  }
  PERI.encodeLevel = encodeLevel;
  PERI.decodeLevel = decodeLevel;

  // ---------- état ----------
  const E = {
    lv: null,
    tool: 'select',
    sel: null,         // { kind, i, part }
    drag: null,
    pending: null,     // trou de ver en cours de pose
    hover: null,
    verify: null,
  };

  function blank() {
    return {
      name: 'Mon système', hint: '', hue: 250,
      start: { x: 200, y: 450 }, target: { x: 1400, y: 450, r: 26 },
      bodies: [{ x: 800, y: 450, r: 60, m: 15000, style: 'gas' }],
      walls: [], portals: [], currents: [], shards: [{ x: 800, y: 300 }],
    };
  }
  function save() { localStorage.setItem('peri.editor', JSON.stringify(clean(E.lv))); }
  function load() {
    try { const s = localStorage.getItem('peri.editor'); if (s) return JSON.parse(s); } catch (e) {}
    return blank();
  }
  function refresh(rebuild) {
    E.lv._prepared = false;
    P.prepare(E.lv);
    if (rebuild) PERI.Game.setLevelView(E.lv, E.lv.hue);
    else PERI.Game.S.lv = E.lv;
    E.verify = null;
    $('#ed-verify-out').textContent = '';
    save();
  }

  const TOOLS = [
    ['select', '⬚', 'Sélection / déplacer (V)'],
    ['planet', '●', 'Planète'],
    ['sun', '☀', 'Soleil'],
    ['moon', '◐', 'Lune en orbite (cliquez près d\'un corps)'],
    ['repulsor', '⬡', 'Répulseur'],
    ['blackhole', '◉', 'Trou noir'],
    ['wall', '⁂', 'Ceinture d\'astéroïdes (glisser)'],
    ['bounce', '▬', 'Rebondisseur (glisser)'],
    ['portal', '⊚', 'Trou de ver (deux clics)'],
    ['current', '⇶', 'Vent solaire (glisser un rectangle)'],
    ['shard', '✦', 'Éclat (3 max)'],
  ];

  // ---------- interface ----------
  function buildUI() {
    const tb = $('#ed-tools');
    tb.innerHTML = '';
    for (const [id, icon, title] of TOOLS) {
      const b = document.createElement('button');
      b.className = 'tool' + (E.tool === id ? ' on' : '');
      b.title = title; b.textContent = icon; b.dataset.tool = id;
      b.onclick = () => setTool(id);
      tb.appendChild(b);
    }
  }
  function setTool(id) {
    E.tool = id; E.pending = null;
    document.querySelectorAll('#ed-tools .tool').forEach(b => b.classList.toggle('on', b.dataset.tool === id));
    const t = TOOLS.find(t => t[0] === id);
    $('#ed-status').textContent = t ? t[2] : '';
  }

  function field(label, value, onChange, opts = {}) {
    const row = document.createElement('label');
    row.className = 'ed-field';
    row.appendChild(document.createTextNode(label));
    let inp;
    if (opts.options) {
      inp = document.createElement('select');
      for (const [v, t] of opts.options) { const o = document.createElement('option'); o.value = v; o.textContent = t; if (v === value) o.selected = true; inp.appendChild(o); }
      inp.onchange = () => onChange(inp.value);
    } else if (opts.check) {
      inp = document.createElement('input'); inp.type = 'checkbox'; inp.checked = !!value;
      inp.onchange = () => onChange(inp.checked);
    } else if (opts.text) {
      inp = document.createElement(opts.area ? 'textarea' : 'input'); inp.value = value || '';
      if (!opts.area) inp.type = 'text';
      inp.oninput = () => onChange(inp.value);
      inp.addEventListener('keydown', e => e.stopPropagation());
    } else {
      inp = document.createElement('input'); inp.type = 'number'; inp.value = value;
      if (opts.step) inp.step = opts.step;
      if (opts.min != null) inp.min = opts.min;
      if (opts.max != null) inp.max = opts.max;
      inp.oninput = () => { const v = parseFloat(inp.value); if (!isNaN(v)) onChange(v); };
      inp.addEventListener('keydown', e => e.stopPropagation());
    }
    row.appendChild(inp);
    return row;
  }

  const STYLES = [['rock', 'Roche'], ['ice', 'Glace'], ['gas', 'Géante gazeuse'], ['lava', 'Lave'], ['ocean', 'Océan'], ['moon', 'Lune'], ['sun', 'Soleil']];

  function buildProps() {
    const box = $('#ed-props');
    box.innerHTML = '';
    const lv = E.lv;
    const sel = E.sel;
    const h = t => { const e = document.createElement('h3'); e.textContent = t; box.appendChild(e); };
    const add = (...a) => box.appendChild(field(...a));
    if (!sel) {
      h('Niveau');
      add('Nom', lv.name, v => { lv.name = v; save(); }, { text: true });
      add('Indice', lv.hint, v => { lv.hint = v; save(); }, { text: true, area: true });
      add('Teinte du ciel', lv.hue, v => { lv.hue = v; refresh(true); }, { min: 0, max: 360, step: 5 });
      add('Puissance max', lv.maxPower || P.MAX_POWER, v => { lv.maxPower = v; refresh(); }, { min: 100, max: 1500, step: 10 });
      const p = document.createElement('p'); p.className = 'ed-help';
      p.innerHTML = 'Choisissez un outil à gauche et cliquez dans l\'espace.<br>Sélection : glissez les objets, molette = rayon, Maj+molette = masse, Suppr = effacer.';
      box.appendChild(p);
      return;
    }
    if (sel.kind === 'body') {
      const b = lv.bodies[sel.i];
      const t = b.type || 'planet';
      h(t === 'blackhole' ? 'Trou noir' : t === 'repulsor' ? 'Répulseur' : b.orbit ? 'Corps en orbite' : 'Planète');
      if (t === 'planet') add('Apparence', b.style || 'rock', v => { b.style = v; refresh(true); }, { options: STYLES });
      add('Rayon', b.r, v => { b.r = Math.max(4, v); refresh(true); }, { min: 4, max: 200 });
      add('Masse', Math.abs(b.m), v => { b.m = t === 'repulsor' ? -Math.abs(v) : Math.abs(v); refresh(); }, { min: 0, step: 500 });
      if (b.orbit) {
        add('Rayon d\'orbite', b.orbit.R, v => { b.orbit.R = Math.max(10, v); refresh(); }, { min: 10 });
        add('Période (s)', b.orbit.period, v => { b.orbit.period = Math.max(0.5, v); refresh(); }, { min: 0.5, step: 0.5 });
        add('Phase (0–1)', b.orbit.phase || 0, v => { b.orbit.phase = v; refresh(); }, { min: 0, max: 1, step: 0.05 });
        add('Sens', String(b.orbit.dir || 1), v => { b.orbit.dir = +v; refresh(); }, { options: [['1', 'Horaire'], ['-1', 'Anti-horaire']] });
      }
    } else if (sel.kind === 'wall') {
      const w = lv.walls[sel.i];
      h(w.bounce ? 'Rebondisseur' : 'Ceinture');
      add('Rebondissant', w.bounce, v => { w.bounce = v || undefined; refresh(true); buildProps(); }, { check: true });
      add('Rotation (période s, 0 = fixe)', w.spin || 0, v => { w.spin = v > 0 ? v : undefined; refresh(); }, { min: 0, step: 0.5 });
    } else if (sel.kind === 'portal') {
      h('Trou de ver');
      add('Rayon', lv.portals[sel.i].r, v => { lv.portals[sel.i].r = Math.max(10, v); refresh(); }, { min: 10, max: 80 });
    } else if (sel.kind === 'current') {
      const c = lv.currents[sel.i];
      h('Vent solaire');
      add('Force X (px/s²)', c.fx, v => { c.fx = v; refresh(); }, { step: 10 });
      add('Force Y (px/s²)', c.fy, v => { c.fy = v; refresh(); }, { step: 10 });
    } else if (sel.kind === 'target') {
      h('Balise');
      add('Rayon', lv.target.r, v => { lv.target.r = Math.max(8, v); refresh(); }, { min: 8, max: 80 });
    } else if (sel.kind === 'start') {
      h('Départ'); const p = document.createElement('p'); p.className = 'ed-help'; p.textContent = 'Glissez pour déplacer le point de lancement.'; box.appendChild(p);
    } else if (sel.kind === 'shard') {
      h('Éclat'); const p = document.createElement('p'); p.className = 'ed-help'; p.textContent = 'Les éclats doivent être pris tous dans le même vol gagnant pour l\'étoile bonus.'; box.appendChild(p);
    }
    if (sel.kind !== 'start' && sel.kind !== 'target') {
      const del = document.createElement('button'); del.className = 'ghost-btn danger'; del.textContent = 'Supprimer';
      del.onclick = () => removeSel();
      box.appendChild(del);
    }
  }

  // ---------- détection ----------
  const bp = [0, 0];
  function hitTest(x, y) {
    const lv = E.lv;
    const d = (ax, ay) => Math.hypot(ax - x, ay - y);
    if (d(lv.start.x, lv.start.y) < 26) return { kind: 'start' };
    if (d(lv.target.x, lv.target.y) < lv.target.r + 8) return { kind: 'target' };
    for (let i = lv.shards.length - 1; i >= 0; i--) if (d(lv.shards[i].x, lv.shards[i].y) < 20) return { kind: 'shard', i };
    for (let i = lv.portals.length - 1; i >= 0; i--) {
      const p = lv.portals[i];
      if (d(p.ax, p.ay) < p.r + 6) return { kind: 'portal', i, part: 'a' };
      if (d(p.bx, p.by) < p.r + 6) return { kind: 'portal', i, part: 'b' };
    }
    for (let i = lv.bodies.length - 1; i >= 0; i--) {
      P.bodyPos(lv.bodies[i], 0, bp);
      if (d(bp[0], bp[1]) < Math.max(lv.bodies[i].r, 12) + 6) return { kind: 'body', i };
    }
    for (let i = lv.walls.length - 1; i >= 0; i--) {
      const w = lv.walls[i];
      if (d(w.x1, w.y1) < 16) return { kind: 'wall', i, part: 1 };
      if (d(w.x2, w.y2) < 16) return { kind: 'wall', i, part: 2 };
      const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((x - w.x1) * dx + (y - w.y1) * dy) / L2));
      if (d(w.x1 + u * dx, w.y1 + u * dy) < 16) return { kind: 'wall', i, part: 0 };
    }
    for (let i = lv.currents.length - 1; i >= 0; i--) {
      const c = lv.currents[i];
      if (d(c.x + c.w, c.y + c.h) < 16) return { kind: 'current', i, part: 'corner' };
      if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) return { kind: 'current', i, part: 0 };
    }
    return null;
  }

  function select(s) { E.sel = s; buildProps(); }
  function removeSel() {
    const s = E.sel, lv = E.lv;
    if (!s) return;
    const arr = { body: lv.bodies, wall: lv.walls, portal: lv.portals, current: lv.currents, shard: lv.shards }[s.kind];
    if (!arr) return;
    arr.splice(s.i, 1);
    E.sel = null;
    refresh(true); buildProps();
  }

  // ---------- pose d'objets ----------
  function place(x, y) {
    const lv = E.lv;
    const T = E.tool;
    x = Math.round(x); y = Math.round(y);
    if (T === 'planet') { lv.bodies.push({ x, y, r: 50, m: 14000, style: ['rock', 'ice', 'gas', 'lava', 'ocean'][(Math.random() * 5) | 0] }); select({ kind: 'body', i: lv.bodies.length - 1 }); }
    else if (T === 'sun') { lv.bodies.push({ x, y, r: 75, m: 28000, style: 'sun' }); select({ kind: 'body', i: lv.bodies.length - 1 }); }
    else if (T === 'repulsor') { lv.bodies.push({ type: 'repulsor', x, y, r: 28, m: -4500 }); select({ kind: 'body', i: lv.bodies.length - 1 }); }
    else if (T === 'blackhole') { lv.bodies.push({ type: 'blackhole', x, y, r: 16, m: 50000 }); select({ kind: 'body', i: lv.bodies.length - 1 }); }
    else if (T === 'moon') {
      // orbite autour du corps fixe le plus proche, sinon autour du point cliqué
      let best = null, bd = 1e9;
      for (const b of lv.bodies) { if (b.orbit) continue; const dd = Math.hypot(b.x - x, b.y - y); if (dd < bd) { bd = dd; best = b; } }
      if (best && bd < 400 && bd > best.r + 20) {
        const phase = ((Math.atan2(y - best.y, x - best.x) / TAU) + 1) % 1;
        lv.bodies.push({ r: 18, m: 3500, style: 'moon', orbit: { cx: best.x, cy: best.y, R: Math.round(bd), period: 7, phase: +phase.toFixed(3), dir: 1 } });
      } else {
        lv.bodies.push({ r: 18, m: 3500, style: 'moon', orbit: { cx: x, cy: y, R: 120, period: 7, phase: 0, dir: 1 } });
      }
      select({ kind: 'body', i: lv.bodies.length - 1 });
    }
    else if (T === 'shard') {
      if (lv.shards.length >= 3) { $('#ed-status').textContent = '3 éclats maximum.'; return; }
      lv.shards.push({ x, y }); select({ kind: 'shard', i: lv.shards.length - 1 });
    }
    else if (T === 'portal') {
      if (!E.pending) { E.pending = { x, y }; $('#ed-status').textContent = 'Cliquez l\'emplacement de la sortie.'; return; }
      lv.portals.push({ ax: E.pending.x, ay: E.pending.y, bx: x, by: y, r: 26 });
      E.pending = null; select({ kind: 'portal', i: lv.portals.length - 1 });
    }
    refresh(true);
  }

  // ---------- souris ----------
  const canvas = $('#game');
  canvas.addEventListener('pointerdown', ev => {
    if (PERI.Game.S.screen !== 'editor') return;
    const [x, y] = R.toWorld(ev.clientX, ev.clientY);
    canvas.setPointerCapture(ev.pointerId);
    const T = E.tool;
    if (T === 'wall' || T === 'bounce' || T === 'current') {
      E.drag = { kind: 'create', x0: Math.round(x), y0: Math.round(y), x: Math.round(x), y: Math.round(y) };
      return;
    }
    if (T !== 'select') {
      const h = hitTest(x, y);
      if (h && T !== 'portal' && T !== 'moon') { setTool('select'); } else { place(x, y); return; }
    }
    const h = hitTest(x, y);
    select(h);
    if (h) E.drag = { kind: 'move', sel: h, lx: x, ly: y };
  });
  canvas.addEventListener('pointermove', ev => {
    if (PERI.Game.S.screen !== 'editor') return;
    const [x, y] = R.toWorld(ev.clientX, ev.clientY);
    E.mouse = [x, y];
    if (!E.drag) { E.hover = E.tool === 'select' ? hitTest(x, y) : null; canvas.style.cursor = E.hover ? 'grab' : 'crosshair'; return; }
    if (E.drag.kind === 'create') { E.drag.x = Math.round(x); E.drag.y = Math.round(y); return; }
    const dx = x - E.drag.lx, dy = y - E.drag.ly;
    E.drag.lx = x; E.drag.ly = y;
    moveSel(E.drag.sel, dx, dy, x, y);
  });
  const up = () => {
    if (PERI.Game.S.screen !== 'editor' || !E.drag) return;
    const d = E.drag; E.drag = null;
    const lv = E.lv;
    if (d.kind === 'create') {
      const L = Math.hypot(d.x - d.x0, d.y - d.y0);
      if (E.tool === 'current') {
        const x = Math.min(d.x0, d.x), y = Math.min(d.y0, d.y), w = Math.abs(d.x - d.x0), h = Math.abs(d.y - d.y0);
        if (w > 30 && h > 30) { lv.currents.push({ x, y, w, h, fx: 0, fy: -120 }); select({ kind: 'current', i: lv.currents.length - 1 }); }
      } else if (L > 20) {
        const w = { x1: d.x0, y1: d.y0, x2: d.x, y2: d.y };
        if (E.tool === 'bounce') w.bounce = true;
        lv.walls.push(w); select({ kind: 'wall', i: lv.walls.length - 1 });
      }
      refresh(true);
    } else {
      // arrondir les coordonnées après le déplacement
      roundAll(); refresh(false);
    }
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', ev => {
    if (PERI.Game.S.screen !== 'editor' || !E.sel) return;
    ev.preventDefault();
    const s = E.sel, lv = E.lv, k = ev.deltaY < 0 ? 1 : -1;
    if (s.kind === 'body') {
      const b = lv.bodies[s.i];
      if (ev.shiftKey) { const sign = b.m < 0 ? -1 : 1; b.m = sign * Math.max(0, Math.abs(b.m) * (1 + 0.08 * k)); b.m = Math.round(b.m / 100) * 100; refresh(false); }
      else { b.r = Math.max(4, Math.min(200, b.r + k * 2)); refresh(true); }
    } else if (s.kind === 'target') { lv.target.r = Math.max(8, Math.min(80, lv.target.r + k)); refresh(false); }
    else if (s.kind === 'portal') { const p = lv.portals[s.i]; p.r = Math.max(10, Math.min(80, p.r + k)); refresh(false); }
    buildProps();
  }, { passive: false });

  function moveSel(s, dx, dy, x, y) {
    const lv = E.lv;
    if (s.kind === 'start') { lv.start.x += dx; lv.start.y += dy; }
    else if (s.kind === 'target') { lv.target.x += dx; lv.target.y += dy; }
    else if (s.kind === 'shard') { lv.shards[s.i].x += dx; lv.shards[s.i].y += dy; }
    else if (s.kind === 'body') {
      const b = lv.bodies[s.i];
      if (b.orbit) { // glisser une lune la fait tourner sur son orbite et change son rayon
        b.orbit.R = Math.max(10, Math.hypot(x - b.orbit.cx, y - b.orbit.cy));
        b.orbit.phase = (((Math.atan2(y - b.orbit.cy, x - b.orbit.cx) / TAU) + 1) % 1);
      } else {
        b.x += dx; b.y += dy;
        // les lunes suivent leur planète
        for (const o of lv.bodies) if (o.orbit && Math.abs(o.orbit.cx - (b.x - dx)) < 0.5 && Math.abs(o.orbit.cy - (b.y - dy)) < 0.5) { o.orbit.cx = b.x; o.orbit.cy = b.y; }
      }
    }
    else if (s.kind === 'wall') {
      const w = lv.walls[s.i];
      if (s.part === 1 || s.part === 0) { w.x1 += dx; w.y1 += dy; }
      if (s.part === 2 || s.part === 0) { w.x2 += dx; w.y2 += dy; }
    }
    else if (s.kind === 'portal') {
      const p = lv.portals[s.i];
      if (s.part === 'a') { p.ax += dx; p.ay += dy; } else { p.bx += dx; p.by += dy; }
    }
    else if (s.kind === 'current') {
      const c = lv.currents[s.i];
      if (s.part === 'corner') { c.w = Math.max(30, c.w + dx); c.h = Math.max(30, c.h + dy); }
      else { c.x += dx; c.y += dy; }
    }
    PERI.Game.S.lv = lv;
  }
  function roundAll() {
    const lv = E.lv;
    const r = o => { for (const k of ['x', 'y', 'x1', 'y1', 'x2', 'y2', 'ax', 'ay', 'bx', 'by', 'w', 'h', 'cx', 'cy', 'R']) if (typeof o[k] === 'number') o[k] = Math.round(o[k]); };
    r(lv.start); r(lv.target); lv.shards.forEach(r); lv.walls.forEach(r); lv.portals.forEach(r); lv.currents.forEach(r);
    lv.bodies.forEach(b => { r(b); if (b.orbit) { r(b.orbit); b.orbit.phase = +b.orbit.phase.toFixed(3); } });
  }

  // ---------- surcouche ----------
  function outline(ctx, s, color, scale) {
    const lv = E.lv;
    ctx.strokeStyle = color; ctx.lineWidth = 2 / scale; ctx.setLineDash([6 / scale, 4 / scale]);
    ctx.beginPath();
    if (s.kind === 'start') ctx.arc(lv.start.x, lv.start.y, 26, 0, TAU);
    else if (s.kind === 'target') ctx.arc(lv.target.x, lv.target.y, lv.target.r + 8, 0, TAU);
    else if (s.kind === 'shard') ctx.arc(lv.shards[s.i].x, lv.shards[s.i].y, 20, 0, TAU);
    else if (s.kind === 'body') { const b = lv.bodies[s.i]; P.bodyPos(b, 0, bp); ctx.arc(bp[0], bp[1], Math.max(b.r, 12) + 8, 0, TAU); }
    else if (s.kind === 'portal') { const p = lv.portals[s.i]; ctx.arc(p.ax, p.ay, p.r + 8, 0, TAU); ctx.moveTo(p.bx + p.r + 8, p.by); ctx.arc(p.bx, p.by, p.r + 8, 0, TAU); }
    else if (s.kind === 'wall') { const w = lv.walls[s.i]; ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(w.x1, w.y1, 7, 0, TAU); ctx.moveTo(w.x2 + 7, w.y2); ctx.arc(w.x2, w.y2, 7, 0, TAU); }
    else if (s.kind === 'current') { const c = lv.currents[s.i]; ctx.rect(c.x - 4, c.y - 4, c.w + 8, c.h + 8); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(c.x + c.w, c.y + c.h, 7, 0, TAU); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  function overlay(ctx, scale) {
    const lv = E.lv;
    if (!lv) return;
    // cadre du monde
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1 / scale;
    ctx.strokeRect(0, 0, P.W, P.H);
    ctx.fillStyle = 'rgba(255,255,255,0.03)'; ctx.fillRect(0, 0, P.W, 90);
    if (E.hover && (!E.sel || JSON.stringify(E.hover) !== JSON.stringify(E.sel))) outline(ctx, E.hover, 'rgba(255,255,255,0.35)', scale);
    if (E.sel) outline(ctx, E.sel, 'rgba(127,224,255,0.95)', scale);
    if (E.drag && E.drag.kind === 'create') {
      const d = E.drag;
      ctx.strokeStyle = 'rgba(127,224,255,0.9)'; ctx.lineWidth = 2 / scale; ctx.setLineDash([6 / scale, 4 / scale]);
      if (E.tool === 'current') ctx.strokeRect(Math.min(d.x0, d.x), Math.min(d.y0, d.y), Math.abs(d.x - d.x0), Math.abs(d.y - d.y0));
      else { ctx.lineWidth = P.WALL_T * 2; ctx.setLineDash([]); ctx.strokeStyle = E.tool === 'bounce' ? 'rgba(120,235,255,0.5)' : 'rgba(180,150,120,0.5)'; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(d.x0, d.y0); ctx.lineTo(d.x, d.y); ctx.stroke(); }
      ctx.setLineDash([]);
    }
    if (E.pending) {
      ctx.strokeStyle = 'rgba(120,255,210,0.9)'; ctx.lineWidth = 2 / scale;
      ctx.beginPath(); ctx.arc(E.pending.x, E.pending.y, 26, 0, TAU); ctx.stroke();
      if (E.mouse) { ctx.setLineDash([4 / scale, 6 / scale]); ctx.beginPath(); ctx.moveTo(E.pending.x, E.pending.y); ctx.lineTo(E.mouse[0], E.mouse[1]); ctx.stroke(); ctx.setLineDash([]); }
    }
    // solution trouvée par la vérification
    if (E.verify && E.verify.path) {
      const pth = E.verify.path;
      ctx.strokeStyle = 'rgba(120,255,200,0.55)'; ctx.lineWidth = 2 / scale; ctx.setLineDash([3 / scale, 5 / scale]);
      ctx.beginPath(); ctx.moveTo(pth[0], pth[1]);
      for (let i = 2; i < pth.length; i += 2) {
        const jump = Math.hypot(pth[i] - pth[i - 2], pth[i + 1] - pth[i - 1]) > 60;
        jump ? ctx.moveTo(pth[i], pth[i + 1]) : ctx.lineTo(pth[i], pth[i + 1]);
      }
      ctx.stroke(); ctx.setLineDash([]);
    }
  }

  // ---------- actions ----------
  function verify() {
    $('#loading').classList.add('show');
    $('#loading p').textContent = 'Simulation de milliers de tirs…';
    setTimeout(() => {
      const lv = P.prepare(JSON.parse(JSON.stringify(clean(E.lv))));
      const r = P.search(lv, { angles: 360, powers: 16 });
      $('#loading').classList.remove('show');
      $('#loading p').textContent = 'Calcul d\'une orbite stable…';
      const out = $('#ed-verify-out');
      if (!r.wins) { out.innerHTML = '<span class="bad">Aucun tir gagnant trouvé.</span> Rapprochez la balise ou réduisez les obstacles.'; E.verify = null; return; }
      const best = r.bestFull || r.best;
      const sim = P.simulate(lv, best.angle, best.power, { record: 4 });
      E.verify = { path: sim.path, best };
      const pct = (100 * r.ratio).toFixed(2);
      const diff = r.ratio > 0.01 ? 'facile' : r.ratio > 0.004 ? 'moyen' : r.ratio > 0.0012 ? 'difficile' : 'redoutable';
      let txt = `<span class="good">Soluble</span> · ${pct} % des tirs gagnent (${diff}).`;
      if (lv.shards.length) txt += r.full ? ` Tous les éclats : ${(100 * r.full / r.total).toFixed(3)} %.` : ' <span class="bad">Impossible de prendre tous les éclats en un vol.</span>';
      txt += ` Exemple tracé : ${(best.angle * 180 / Math.PI).toFixed(1)}° à ${Math.round(best.power / lv.maxPower * 100)} %.`;
      out.innerHTML = txt;
    }, 40);
  }

  function share() {
    const code = encodeLevel(E.lv);
    const url = location.href.split('#')[0] + '#lvl=' + code;
    const done = () => { $('#ed-status').textContent = 'Lien copié ! Toute personne qui l\'ouvre jouera votre niveau.'; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, () => prompt('Copiez ce lien :', url));
    else prompt('Copiez ce lien :', url);
  }

  function importLevel() {
    const s = prompt('Collez un lien ou un code de niveau :');
    if (!s) return;
    const m = s.match(/lvl=([^&\s]+)/);
    try {
      E.lv = decodeLevel(m ? m[1] : s.trim());
      E.sel = null; refresh(true); buildProps();
    } catch (e) { alert('Code invalide.'); }
  }

  // ---------- API ----------
  PERI.Editor = {
    enter() {
      if (!E.lv) E.lv = load();
      P.prepare(E.lv);
      PERI.Game.setLevelView(E.lv, E.lv.hue);
      buildUI(); buildProps(); setTool(E.tool);
    },
    overlay,
    key(ev) {
      if (ev.target && /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
      const k = ev.key;
      if (k === 'Delete' || k === 'Backspace') { ev.preventDefault(); removeSel(); }
      else if (k === 'Escape') { if (E.pending) E.pending = null; else if (E.sel) select(null); else PERI.Game.go('select'); }
      else if (k === 'v' || k === 'V') setTool('select');
      else if (k === 't' || k === 'T') test();
    },
  };
  function test() { PERI.Game.playCustom(clean(E.lv), true); }

  $('#ed-test').onclick = () => { PERI.Audio.init(); test(); };
  $('#ed-verify').onclick = verify;
  $('#ed-share').onclick = share;
  $('#ed-import').onclick = importLevel;
  $('#ed-new').onclick = () => { if (confirm('Repartir d\'un niveau vierge ? Le brouillon actuel sera remplacé.')) { E.lv = blank(); E.sel = null; refresh(true); buildProps(); } };
  $('#ed-back').onclick = () => PERI.Game.go('select');
})();
