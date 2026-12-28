#!/usr/bin/env node
/* Vérificateur de niveaux — simule des milliers de tirs par niveau avec le
 * même moteur que le jeu et rapporte : soluble ? éclats tous collectables ?
 * difficulté (fraction des tirs gagnants) ?
 *
 *   node tools/verify.js                 # tous les secteurs
 *   node tools/verify.js s3              # un secteur
 *   node tools/verify.js s3 2            # un niveau (index 0-based)
 *   node tools/verify.js s3 2 --suggest  # propose des positions d'éclats
 *   options : --fine (balayage plus dense)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('../js/physics.js');

const dir = path.join(__dirname, '..', 'js', 'levels');
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort()) require(path.join(dir, f));
const sectors = (globalThis.PERI_SECTORS || []).slice().sort((a, b) => a.order - b.order);

const args = process.argv.slice(2);
const flags = new Set(args.filter(a => a.startsWith('--')));
const pos = args.filter(a => !a.startsWith('--'));
const onlySector = pos[0];
const onlyLevel = pos[1] != null ? +pos[1] : null;
const fine = flags.has('--fine');
const suggest = flags.has('--suggest');

function sanity(lv) {
  const issues = [];
  const inWorld = (x, y, m = 0) => x >= m && x <= P.W - m && y >= m && y <= P.H - m;
  if (!inWorld(lv.start.x, lv.start.y, 10)) issues.push('départ hors écran');
  if (!inWorld(lv.target.x, lv.target.y, 10)) issues.push('balise hors écran');
  const bp = [0, 0];
  for (const [i, b] of lv.bodies.entries()) {
    P.bodyPos(b, 0, bp);
    const ds = Math.hypot(bp[0] - lv.start.x, bp[1] - lv.start.y);
    if (ds < b.r + 30) issues.push(`corps ${i} trop près du départ`);
    if (!b.orbit) {
      const dt = Math.hypot(bp[0] - lv.target.x, bp[1] - lv.target.y);
      if (dt < b.r + lv.target.r + 4) issues.push(`corps ${i} chevauche la balise`);
      for (const [k, s] of lv.shards.entries())
        if (Math.hypot(bp[0] - s.x, bp[1] - s.y) < b.r + P.SHARD_R) issues.push(`éclat ${k} dans le corps ${i}`);
    }
  }
  for (const [k, s] of lv.shards.entries()) if (!inWorld(s.x, s.y, 10)) issues.push(`éclat ${k} hors écran`);
  if (lv.shards.length > 3) issues.push('plus de 3 éclats');
  if (!lv.name) issues.push('pas de nom');
  return issues;
}

let failures = 0;
const t0 = Date.now();
for (const sec of sectors) {
  if (onlySector && sec.id !== onlySector) continue;
  console.log(`\n== ${sec.id} · ${sec.name} (${sec.levels.length} niveaux)`);
  sec.levels.forEach((lv, i) => {
    if (onlyLevel != null && i !== onlyLevel) return;
    P.prepare(lv);
    const t1 = Date.now();
    const r = P.search(lv, { angles: fine ? 1440 : 720, powers: fine ? 40 : 24, collect: suggest });
    const iss = sanity(lv);
    const ok = r.wins > 0 && (lv.shards.length === 0 || r.full > 0) && iss.length === 0;
    if (!ok) failures++;
    const pct = (100 * r.ratio).toFixed(2);
    const fpct = (100 * r.full / r.total).toFixed(3);
    const tag = ok ? 'OK ' : 'ERR';
    const deg = s => s ? `${(s.angle * 180 / Math.PI).toFixed(1)}°/${s.power.toFixed(0)}` : '-';
    console.log(`${tag} [${i}] ${lv.name.padEnd(28)} gagnants ${pct.padStart(6)}%  tous-éclats ${fpct.padStart(7)}%  ex:${deg(r.best)} full:${deg(r.bestFull)}  (${Date.now() - t1}ms)`);
    for (const s of iss) console.log('      ! ' + s);
    if (r.wins === 0) console.log('      ! aucune solution trouvée');
    else if (lv.shards.length && !r.full) console.log('      ! éclats impossibles à tous collecter en un vol');
    if (suggest && r.winList && r.winList.length) {
      // Prend quelques solutions variées et propose des points le long de leur trajectoire.
      const picks = [r.winList[0], r.winList[Math.floor(r.winList.length / 2)], r.winList[r.winList.length - 1]];
      for (const w of picks) {
        const sim = P.simulate(lv, w.angle, w.power, { record: 12 });
        const pts = [];
        const n = sim.path.length / 2;
        for (const f of [0.3, 0.55, 0.8]) {
          const k = Math.floor(f * (n - 1));
          pts.push(`{ x: ${Math.round(sim.path[2 * k])}, y: ${Math.round(sim.path[2 * k + 1])} }`);
        }
        console.log(`      ~ tir ${deg(w)} t=${w.t.toFixed(1)}s → éclats possibles : ${pts.join(', ')}`);
      }
    }
  });
}
console.log(`\n${failures ? failures + ' niveau(x) en erreur' : 'Tous les niveaux sont solubles.'}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
process.exit(failures ? 1 : 0);
