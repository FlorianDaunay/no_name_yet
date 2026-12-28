/* Périhélie — générateur procédural pour le mode « Dérive » (infini).
 * Chaque niveau généré est garanti soluble : on cherche un tir gagnant avec le
 * moteur, puis on place les éclats le long de cette trajectoire.
 */
(function (root) {
  'use strict';
  const P = root.PERI.Physics;
  const TAU = Math.PI * 2;

  function mulberry(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  const STYLES = ['rock', 'ice', 'gas', 'lava', 'ocean'];
  const NAMES_A = ['Brume', 'Écho', 'Faille', 'Halo', 'Givre', 'Nadir', 'Zénith', 'Ombre', 'Spirale', 'Écume', 'Cendre', 'Lueur', 'Vertige', 'Silence', 'Abîme', 'Aurore'];
  const NAMES_B = ['d\'Orion', 'de Véga', 'du Cygne', 'd\'Altaïr', 'de Lyra', 'd\'Ératos', 'de Thalès', 'd\'Hydre', 'de Céphée', 'du Lynx', 'de Kepler', 'd\'Andromède'];

  function clear(objs, x, y, r) {
    for (const o of objs) if (Math.hypot(o.x - x, o.y - y) < o.r + r) return false;
    return true;
  }

  function candidate(rnd, depth) {
    const lv = { name: '', hint: '', bodies: [], walls: [], portals: [], currents: [], shards: [] };
    const side = rnd() < 0.5;
    lv.start = { x: side ? 150 + rnd() * 120 : 1330 + rnd() * 120, y: 160 + rnd() * 600 };
    lv.target = { x: side ? 1320 + rnd() * 140 : 140 + rnd() * 140, y: 160 + rnd() * 600, r: Math.max(18, 28 - depth * 0.6) };
    const occ = [{ x: lv.start.x, y: lv.start.y, r: 90 }, { x: lv.target.x, y: lv.target.y, r: 80 }];
    const nPlanets = 1 + Math.min(4, Math.floor(rnd() * 2 + depth / 3));
    for (let i = 0; i < nPlanets; i++) {
      for (let k = 0; k < 30; k++) {
        const r = 30 + rnd() * 45, x = 380 + rnd() * 840, y = 140 + rnd() * 640;
        if (!clear(occ, x, y, r + 40)) continue;
        const sun = rnd() < 0.12;
        lv.bodies.push({ x: Math.round(x), y: Math.round(y), r: Math.round(sun ? r + 15 : r), m: Math.round((sun ? 24000 : 8000) + rnd() * 14000), style: sun ? 'sun' : STYLES[(rnd() * STYLES.length) | 0] });
        occ.push({ x, y, r: r + 15 });
        // lune
        if (depth >= 2 && rnd() < 0.35) {
          const R = r + 55 + rnd() * 50;
          if (clear(occ.slice(0, 2), x, y, R + 30)) {
            lv.bodies.push({ r: 14 + Math.round(rnd() * 10), m: 2000 + Math.round(rnd() * 3000), style: 'moon', orbit: { cx: Math.round(x), cy: Math.round(y), R: Math.round(R), period: 5 + Math.round(rnd() * 6), phase: +rnd().toFixed(2), dir: rnd() < 0.5 ? 1 : -1 } });
            occ.push({ x, y, r: R + 20 });
          }
        }
        break;
      }
    }
    // répulseur
    if (depth >= 3 && rnd() < 0.3) {
      for (let k = 0; k < 20; k++) {
        const x = 400 + rnd() * 800, y = 160 + rnd() * 600;
        if (!clear(occ, x, y, 70)) continue;
        lv.bodies.push({ type: 'repulsor', x: Math.round(x), y: Math.round(y), r: 26, m: 3500 + Math.round(rnd() * 2000) });
        occ.push({ x, y, r: 50 }); break;
      }
    }
    // trou noir
    if (depth >= 6 && rnd() < 0.25) {
      for (let k = 0; k < 20; k++) {
        const x = 500 + rnd() * 600, y = 200 + rnd() * 500;
        if (!clear(occ, x, y, 110)) continue;
        lv.bodies.push({ type: 'blackhole', x: Math.round(x), y: Math.round(y), r: 16, m: 40000 + Math.round(rnd() * 30000) });
        occ.push({ x, y, r: 80 }); break;
      }
    }
    // ceintures / rebondisseurs
    const nWalls = depth >= 1 ? Math.floor(rnd() * Math.min(3, 1 + depth / 3)) : 0;
    for (let i = 0; i < nWalls; i++) {
      for (let k = 0; k < 25; k++) {
        const L = 120 + rnd() * 220, a = rnd() * Math.PI;
        const cx = 350 + rnd() * 900, cy = 130 + rnd() * 640;
        const x1 = cx - Math.cos(a) * L / 2, y1 = cy - Math.sin(a) * L / 2, x2 = cx + Math.cos(a) * L / 2, y2 = cy + Math.sin(a) * L / 2;
        let ok = true;
        for (let s = 0; s <= 6 && ok; s++) { const u = s / 6; if (!clear(occ, x1 + (x2 - x1) * u, y1 + (y2 - y1) * u, 20)) ok = false; }
        if (!ok) continue;
        const w = { x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2) };
        if (rnd() < 0.4) w.bounce = true;
        if (depth >= 4 && rnd() < 0.25) w.spin = 4 + Math.round(rnd() * 5);
        lv.walls.push(w);
        for (let s = 0; s <= 4; s++) { const u = s / 4; occ.push({ x: x1 + (x2 - x1) * u, y: y1 + (y2 - y1) * u, r: 25 }); }
        break;
      }
    }
    // courant
    if (depth >= 3 && rnd() < 0.3) {
      const w = 180 + rnd() * 250, h = 180 + rnd() * 350;
      const x = 380 + rnd() * (840 - w), y = 110 + rnd() * (700 - h);
      const a = rnd() * TAU, f = 70 + rnd() * 90;
      lv.currents.push({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), fx: Math.round(Math.cos(a) * f), fy: Math.round(Math.sin(a) * f) });
    }
    // trou de ver
    if (depth >= 5 && rnd() < 0.3) {
      const pts = [];
      for (let k = 0; k < 40 && pts.length < 2; k++) {
        const x = 300 + rnd() * 1000, y = 150 + rnd() * 600;
        if (clear(occ, x, y, 50)) { pts.push([x, y]); occ.push({ x, y, r: 40 }); }
      }
      if (pts.length === 2 && Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) > 400)
        lv.portals.push({ ax: Math.round(pts[0][0]), ay: Math.round(pts[0][1]), bx: Math.round(pts[1][0]), by: Math.round(pts[1][1]), r: 26 });
    }
    return lv;
  }

  /** Teste rapidement si le tir en ligne droite (sans gravité) gagne : on veut l'éviter. */
  function straightBlocked(lv) {
    const dx = lv.target.x - lv.start.x, dy = lv.target.y - lv.start.y;
    const r = P.simulate(lv, Math.atan2(dy, dx), lv.maxPower);
    return r.state !== 'won';
  }

  /**
   * Génère le niveau n° depth de la graine seed. Retourne un niveau prêt
   * (ou null si échec après beaucoup d'essais — très improbable).
   */
  function generate(seed, depth) {
    const rnd = mulberry((seed * 2654435761 + depth * 40503) >>> 0);
    // difficulté visée : fraction de tirs gagnants
    const maxRatio = Math.max(0.0015, 0.012 - depth * 0.0009);
    const minRatio = 0.0004;
    let fallback = null;
    const t0 = Date.now();
    for (let attempt = 0; attempt < 40; attempt++) {
      if (fallback && Date.now() - t0 > 1800) break;
      const lv = candidate(rnd, depth);
      P.prepare(lv);
      if (depth > 0 && !straightBlocked(lv)) continue;
      const res = P.search(lv, { angles: 240, powers: 10, collect: true });
      if (!res.wins) continue;
      if (!fallback || res.ratio < fallback.res.ratio) fallback = { lv, res };
      if (res.ratio > maxRatio || res.ratio < minRatio) continue;
      return finish(lv, res, rnd, depth);
    }
    return fallback ? finish(fallback.lv, fallback.res, rnd, depth) : null;
  }

  function finish(lv, res, rnd, depth) {
    // éclats le long d'un tir gagnant pris au hasard (plusieurs essais)
    let w = null;
    for (let tries = 0; tries < 6; tries++) {
      w = res.winList[(rnd() * res.winList.length) | 0];
      placeShards(lv, w, rnd, depth);
      if (lv.shards.length) break;
    }
    lv.name = `${NAMES_A[(rnd() * NAMES_A.length) | 0]} ${NAMES_B[(rnd() * NAMES_B.length) | 0]}`;
    lv.hint = '';
    lv._solution = { angle: w.angle, power: w.power };
    lv._ratio = res.ratio;
    return lv;
  }

  function placeShards(lv, w, rnd, depth) {
    const sim = P.simulate(lv, w.angle, w.power, { record: 6 });
    const n = sim.path.length / 2;
    const nShards = Math.min(3, 1 + Math.floor(rnd() * 2 + depth / 5));
    const fracs = nShards === 1 ? [0.5] : nShards === 2 ? [0.35, 0.7] : [0.25, 0.5, 0.75];
    lv.shards = [];
    for (const f of fracs) {
      const k = Math.floor((f + (rnd() - 0.5) * 0.1) * (n - 1));
      const x = sim.path[2 * k], y = sim.path[2 * k + 1];
      if (x < 20 || x > P.W - 20 || y < 100 || y > P.H - 20) continue;
      if (Math.hypot(x - lv.start.x, y - lv.start.y) < 80 || Math.hypot(x - lv.target.x, y - lv.target.y) < 70) continue;
      lv.shards.push({ x: Math.round(x), y: Math.round(y) });
    }
    // un arrondi peut faire sortir un éclat de la trajectoire : on vérifie
    const check = P.simulate(lv, w.angle, w.power);
    if (check.shards !== P.allShardsMask(lv)) lv.shards = lv.shards.filter((s, i) => check.shards & (1 << i));
  }

  root.PERI = root.PERI || {};
  root.PERI.Gen = { generate, mulberry };
})(typeof window !== 'undefined' ? window : globalThis);
