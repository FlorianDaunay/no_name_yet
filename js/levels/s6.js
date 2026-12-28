/* Secteur 6 — Horizon : trous noirs et grand final. */
(globalThis.PERI_SECTORS = globalThis.PERI_SECTORS || []).push({
  id: 's6', order: 6,
  name: 'Horizon',
  subtitle: 'Au bord du gouffre',
  hue: 330,
  levels: [
    {
      name: 'Le gouffre',
      hint: 'Un trou noir tord tout ce qui passe près de lui. Frôlez-le sans franchir l\'horizon.',
      start: { x: 200, y: 450 },
      target: { x: 1400, y: 450 },
      bodies: [
        { type: 'blackhole', x: 800, y: 450, r: 18, m: 40000 },
      ],
      shards: [{ x: 848, y: 271 }],
    },
    {
      name: 'Rasoir',
      hint: 'La ceinture barre la route : passez par-dessus le trou noir et laissez-le vous renvoyer.',
      start: { x: 220, y: 700 },
      target: { x: 1400, y: 700 },
      bodies: [
        { type: 'blackhole', x: 800, y: 420, r: 18, m: 45000 },
        { x: 1200, y: 250, r: 50, m: 12000, style: 'ice' },
      ],
      walls: [{ x1: 800, y1: 560, x2: 800, y2: 900 }],
      shards: [{ x: 1000, y: 330 }],
    },
    {
      name: 'Danse à trois',
      hint: 'La lune passe et repasse : le bon moment compte autant que le bon angle.',
      start: { x: 200, y: 200 },
      target: { x: 1420, y: 720 },
      bodies: [
        { type: 'blackhole', x: 760, y: 470, r: 18, m: 45000 },
        { r: 22, m: 4000, style: 'moon', orbit: { cx: 760, cy: 470, R: 230, period: 8, phase: 0.1, dir: 1 } },
        { type: 'repulsor', x: 1150, y: 300, r: 30, m: 12000 },
      ],
      walls: [{ x1: 1000, y1: 560, x2: 1250, y2: 560, bounce: true }],
      shards: [{ x: 760, y: 700 }],
    },
    {
      name: 'Passages',
      hint: 'Les trous de ver déplacent la sonde sans toucher à sa vitesse. Le courant fait le reste.',
      start: { x: 180, y: 780 },
      target: { x: 1420, y: 160 },
      bodies: [
        { type: 'blackhole', x: 1000, y: 450, r: 18, m: 50000 },
        { x: 500, y: 450, r: 55, m: 14000, style: 'lava' },
      ],
      walls: [{ x1: 670, y1: -100, x2: 670, y2: 1000 }],
      portals: [{ ax: 320, ay: 300, bx: 1250, by: 700, r: 26 }],
      currents: [{ x: 1150, y: 90, w: 450, h: 250, fx: 0, fy: -100 }],
      shards: [{ x: 1292, y: 667 }, { x: 1384, y: 405 }],
    },
    {
      name: 'Horizon des événements',
      hint: 'Tout est là : planète, lune, répulseur, courant, trou de ver, trou noir. Chaque pièce a son rôle.',
      start: { x: 140, y: 450 },
      target: { x: 1450, y: 450 },
      bodies: [
        { type: 'blackhole', x: 900, y: 450, r: 18, m: 55000 },
        { x: 480, y: 250, r: 50, m: 13000, style: 'ocean' },
        { r: 20, m: 3500, style: 'moon', orbit: { cx: 900, cy: 450, R: 210, period: 7, phase: 0.6, dir: -1 } },
        { type: 'repulsor', x: 480, y: 680, r: 30, m: 12000 },
      ],
      walls: [
        { x1: 1200, y1: 300, x2: 1200, y2: 600, spin: 6 },
        { x1: 650, y1: 450, x2: 650, y2: 560, bounce: true },
        { x1: 1340, y1: -800, x2: 1340, y2: 370 },
        { x1: 1340, y1: 530, x2: 1340, y2: 1700 },
      ],
      portals: [{ ax: 300, ay: 120, bx: 1100, by: 800, r: 26 }],
      currents: [{ x: 1000, y: 650, w: 500, h: 220, fx: 0, fy: -120 }],
      shards: [{ x: 818, y: 246 }, { x: 1162, y: 290 }],
    },
  ],
});
