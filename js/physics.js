/* Périhélie — moteur physique déterministe.
 * Partagé entre le navigateur (window) et Node (tools/verify.js).
 * Même code => l'aperçu de trajectoire, le vol réel et le vérificateur
 * donnent exactement les mêmes résultats.
 */
(function (root) {
  'use strict';

  const P = {
    W: 1600,          // largeur du monde (unités logiques)
    H: 900,           // hauteur du monde
    G: 1000,          // constante de gravitation (a = G*m/d²)
    DT: 1 / 240,      // pas fixe
    MAX_T: 25,        // durée max d'un vol (s) avant "perdu dans le vide"
    PROBE_R: 5,       // rayon de la sonde
    SOFT: 100,        // adoucissement gravitationnel (évite les singularités)
    SHARD_R: 16,      // rayon de collecte d'un éclat
    WALL_T: 9,        // demi-épaisseur des murs/ceintures
    MARGIN: 450,      // marge hors écran avant d'être "perdu"
    MAX_POWER: 620,   // puissance max par défaut (px/s)
    MIN_POWER: 60,
  };

  const TAU = Math.PI * 2;

  /** Position d'un corps à l'instant t (corps fixes ou en orbite). */
  P.bodyPos = function (b, t, out) {
    out = out || [0, 0];
    if (b.orbit) {
      const o = b.orbit;
      const dir = o.dir === -1 ? -1 : 1;
      const a = (o.phase || 0) * TAU + dir * TAU * (t / o.period);
      out[0] = o.cx + o.R * Math.cos(a);
      out[1] = o.cy + o.R * Math.sin(a);
    } else {
      out[0] = b.x;
      out[1] = b.y;
    }
    return out;
  };

  /** Position d'une extrémité de mur, éventuellement en rotation autour de son centre. */
  P.wallPts = function (w, t, out) {
    out = out || [0, 0, 0, 0];
    if (w.spin) {
      const cx = (w.x1 + w.x2) / 2, cy = (w.y1 + w.y2) / 2;
      const hx = (w.x2 - w.x1) / 2, hy = (w.y2 - w.y1) / 2;
      const a = TAU * t / w.spin;
      const c = Math.cos(a), s = Math.sin(a);
      const rx = hx * c - hy * s, ry = hx * s + hy * c;
      out[0] = cx - rx; out[1] = cy - ry; out[2] = cx + rx; out[3] = cy + ry;
    } else {
      out[0] = w.x1; out[1] = w.y1; out[2] = w.x2; out[3] = w.y2;
    }
    return out;
  };

  /** Normalise un niveau (valeurs par défaut) — idempotent. */
  P.prepare = function (lv) {
    if (lv._prepared) return lv;
    lv.bodies = lv.bodies || [];
    lv.walls = lv.walls || [];
    lv.portals = lv.portals || [];
    lv.currents = lv.currents || [];
    lv.shards = lv.shards || [];
    lv.maxPower = lv.maxPower || P.MAX_POWER;
    lv.target.r = lv.target.r || 26;
    for (const b of lv.bodies) {
      b.type = b.type || 'planet';
      if (b.r == null) b.r = b.type === 'blackhole' ? 18 : 40;
      if (b.m == null) b.m = b.type === 'blackhole' ? 60000 : 10000;
      if (b.type === 'repulsor') b.m = -Math.abs(b.m);
    }
    for (const p of lv.portals) p.r = p.r || 26;
    lv._prepared = true;
    return lv;
  };

  /** Crée l'état initial d'une sonde lancée avec (angle, puissance). */
  P.launch = function (lv, angle, power) {
    return {
      x: lv.start.x, y: lv.start.y,
      vx: Math.cos(angle) * power, vy: Math.sin(angle) * power,
      t: 0,
      state: 'flying',       // flying | crashed | lost | timeout | won
      hit: null,             // ce qui a causé la fin (pour le rendu)
      shards: 0,             // bitmask des éclats collectés
      portalLock: -1,        // portail ignoré jusqu'à ce qu'on en sorte
      events: null,          // événements du dernier pas (rendu / audio)
    };
  };

  const _bp = [0, 0];
  const _wp = [0, 0, 0, 0];

  function segDist2(px, py, x1, y1, x2, y2, outN) {
    const dx = x2 - x1, dy = y2 - y1;
    const L2 = dx * dx + dy * dy || 1;
    let u = ((px - x1) * dx + (py - y1) * dy) / L2;
    if (u < 0) u = 0; else if (u > 1) u = 1;
    const cx = x1 + u * dx, cy = y1 + u * dy;
    const ex = px - cx, ey = py - cy;
    if (outN) { outN[0] = ex; outN[1] = ey; }
    return ex * ex + ey * ey;
  }
  const _n = [0, 0];

  /** Accélération gravitationnelle (+ courants) au point (x,y) à l'instant t. */
  P.accel = function (lv, x, y, t, out) {
    out = out || [0, 0];
    let ax = 0, ay = 0;
    const bodies = lv.bodies;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      P.bodyPos(b, t, _bp);
      const dx = _bp[0] - x, dy = _bp[1] - y;
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2) || 1e-6;
      const f = P.G * b.m / (d2 + P.SOFT) / d;
      ax += dx * f; ay += dy * f;
    }
    const cs = lv.currents;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) { ax += c.fx; ay += c.fy; }
    }
    out[0] = ax; out[1] = ay;
    return out;
  };

  const _a = [0, 0];

  /** Avance la sonde d'un pas fixe. Remplit s.events si collectEvents. */
  P.step = function (lv, s, collectEvents) {
    if (s.state !== 'flying') return s;
    const dt = P.DT;
    if (collectEvents) s.events = null;

    // Intégration semi-implicite (symplectique) : stable pour les orbites.
    P.accel(lv, s.x, s.y, s.t, _a);
    s.vx += _a[0] * dt; s.vy += _a[1] * dt;
    s.x += s.vx * dt; s.y += s.vy * dt;
    s.t += dt;
    const t = s.t, x = s.x, y = s.y, pr = P.PROBE_R;

    // Collisions avec les corps
    const bodies = lv.bodies;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      P.bodyPos(b, t, _bp);
      const dx = _bp[0] - x, dy = _bp[1] - y;
      const rr = b.r + pr;
      if (dx * dx + dy * dy < rr * rr) {
        s.state = 'crashed'; s.hit = { kind: 'body', i, type: b.type };
        return s;
      }
    }

    // Murs (ceintures d'astéroïdes) et rebondisseurs
    const walls = lv.walls;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      P.wallPts(w, t, _wp);
      const lim = P.WALL_T + pr;
      const d2 = segDist2(x, y, _wp[0], _wp[1], _wp[2], _wp[3], _n);
      if (d2 < lim * lim) {
        if (w.bounce) {
          const d = Math.sqrt(d2) || 1e-6;
          const nx = _n[0] / d, ny = _n[1] / d;
          const vn = s.vx * nx + s.vy * ny;
          if (vn < 0) {
            const e = w.bounce === true ? 0.92 : w.bounce;
            s.vx -= (1 + e) * vn * nx; s.vy -= (1 + e) * vn * ny;
          }
          s.x += nx * (lim - d + 0.5); s.y += ny * (lim - d + 0.5);
          if (collectEvents) (s.events = s.events || []).push({ type: 'bounce', i });
        } else {
          s.state = 'crashed'; s.hit = { kind: 'wall', i };
          return s;
        }
      }
    }

    // Trous de ver (bidirectionnels, vitesse conservée)
    const ps = lv.portals;
    if (s.portalLock >= 0) {
      const p = ps[s.portalLock >> 1];
      const ex = (s.portalLock & 1) ? p.ax : p.bx, ey = (s.portalLock & 1) ? p.ay : p.by;
      const dx = s.x - ex, dy = s.y - ey;
      if (dx * dx + dy * dy > (p.r + pr + 2) * (p.r + pr + 2)) s.portalLock = -1;
    }
    if (s.portalLock < 0) {
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        const rr = (p.r * 0.6 + pr);
        let dx = s.x - p.ax, dy = s.y - p.ay;
        if (dx * dx + dy * dy < rr * rr) {
          s.x = p.bx + dx; s.y = p.by + dy; s.portalLock = i * 2; // sorti en B
          if (collectEvents) (s.events = s.events || []).push({ type: 'portal', i, from: 'a' });
          break;
        }
        dx = s.x - p.bx; dy = s.y - p.by;
        if (dx * dx + dy * dy < rr * rr) {
          s.x = p.ax + dx; s.y = p.ay + dy; s.portalLock = i * 2 + 1; // sorti en A
          if (collectEvents) (s.events = s.events || []).push({ type: 'portal', i, from: 'b' });
          break;
        }
      }
    }

    // Éclats d'étoile
    const sh = lv.shards;
    for (let i = 0; i < sh.length; i++) {
      if (s.shards & (1 << i)) continue;
      const dx = sh[i].x - s.x, dy = sh[i].y - s.y;
      const rr = P.SHARD_R + pr;
      if (dx * dx + dy * dy < rr * rr) {
        s.shards |= (1 << i);
        if (collectEvents) (s.events = s.events || []).push({ type: 'shard', i });
      }
    }

    // Balise
    {
      const dx = lv.target.x - s.x, dy = lv.target.y - s.y;
      const rr = lv.target.r + pr;
      if (dx * dx + dy * dy < rr * rr) { s.state = 'won'; return s; }
    }

    // Hors limites / temps écoulé
    const M = P.MARGIN;
    if (s.x < -M || s.x > P.W + M || s.y < -M || s.y > P.H + M) { s.state = 'lost'; return s; }
    if (s.t >= P.MAX_T) { s.state = 'timeout'; return s; }
    return s;
  };

  /**
   * Simule un vol complet.
   * opts.record : enregistre un point tous les `record` pas (0 = non)
   * opts.maxSteps : limite de pas
   */
  P.simulate = function (lv, angle, power, opts) {
    opts = opts || {};
    P.prepare(lv);
    const s = P.launch(lv, angle, power);
    const rec = opts.record || 0;
    const path = rec ? [s.x, s.y] : null;
    const maxSteps = opts.maxSteps || Math.ceil(P.MAX_T / P.DT) + 1;
    let n = 0;
    while (s.state === 'flying' && n < maxSteps) {
      P.step(lv, s, false);
      n++;
      if (rec && n % rec === 0) path.push(s.x, s.y);
    }
    if (rec) path.push(s.x, s.y);
    return { state: s.state, shards: s.shards, t: s.t, steps: n, path, hit: s.hit, x: s.x, y: s.y };
  };

  P.allShardsMask = function (lv) { return (1 << (lv.shards ? lv.shards.length : 0)) - 1; };

  /**
   * Recherche de solutions par balayage (angle × puissance).
   * Retourne { wins, total, full, best, bestFull, ratio }.
   */
  P.search = function (lv, opts) {
    opts = opts || {};
    P.prepare(lv);
    const nA = opts.angles || 720, nP = opts.powers || 24;
    const pmin = opts.pmin || P.MIN_POWER, pmax = lv.maxPower;
    const full = P.allShardsMask(lv);
    let wins = 0, fulls = 0, total = 0, best = null, bestFull = null;
    const winList = opts.collect ? [] : null;
    for (let i = 0; i < nA; i++) {
      const a = (i / nA) * TAU;
      for (let j = 0; j < nP; j++) {
        const p = pmin + (pmax - pmin) * (nP === 1 ? 1 : j / (nP - 1));
        const r = P.simulate(lv, a, p);
        total++;
        if (r.state === 'won') {
          wins++;
          if (!best) best = { angle: a, power: p, t: r.t };
          if (winList) winList.push({ angle: a, power: p, shards: r.shards, t: r.t });
          if (r.shards === full) { fulls++; if (!bestFull) bestFull = { angle: a, power: p, t: r.t }; }
        }
        if (opts.stopAt && wins >= opts.stopAt) return { wins, total, full: fulls, best, bestFull, ratio: wins / total, winList };
      }
    }
    return { wins, total, full: fulls, best, bestFull, ratio: wins / total, winList };
  };

  root.PERI = root.PERI || {};
  root.PERI.Physics = P;
  if (typeof module !== 'undefined' && module.exports) module.exports = P;
})(typeof globalThis !== 'undefined' ? globalThis : this);
