/* Secteur 4 — Vents solaires : répulseurs et courants. */
(globalThis.PERI_SECTORS = globalThis.PERI_SECTORS || []).push({
  id: 's4', order: 4,
  name: 'Vents solaires',
  subtitle: 'Ce qui repousse, ce qui emporte',
  hue: 50,
  levels: [
    {
      name: 'Garde répulsive',
      hint: 'Les répulseurs repoussent au lieu d\'attirer. Laissez-le dévier votre trajectoire.',
      start: { x: 220, y: 450 },
      target: { x: 1380, y: 640 },
      bodies: [
        { type: 'repulsor', x: 1000, y: 400, r: 30, m: 4000 },
      ],
      shards: [{ x: 889, y: 452 }],
    },
    {
      name: 'Le fleuve',
      hint: 'Un courant pousse tout ce qui le traverse. Laissez-vous porter.',
      start: { x: 200, y: 740 },
      target: { x: 1400, y: 200 },
      bodies: [
        { x: 800, y: 450, r: 50, m: 14000, style: 'rock' },
      ],
      currents: [{ x: 500, y: 150, w: 600, h: 300, fx: 140, fy: -60 }],
      shards: [{ x: 800, y: 300 }],
    },
    {
      name: 'Traversée oblique',
      hint: 'Un courant dévie la sonde de côté : visez à côté de la cible.',
      start: { x: 200, y: 200 },
      target: { x: 1400, y: 700 },
      bodies: [
        { type: 'repulsor', x: 1150, y: 450, r: 28, m: 3500 },
      ],
      walls: [{ x1: 700, y1: 90, x2: 700, y2: 350 }],
      currents: [{ x: 750, y: 350, w: 300, h: 450, fx: 0, fy: -150 }],
      shards: [{ x: 900, y: 430 }],
    },
    {
      name: 'La lentille',
      hint: 'Un astre qui attire, un autre qui repousse : entre les deux, la trajectoire s\'infléchit.',
      start: { x: 200, y: 450 },
      target: { x: 1400, y: 700 },
      bodies: [
        { x: 650, y: 330, r: 55, m: 18000, style: 'ice' },
        { type: 'repulsor', x: 850, y: 600, r: 30, m: 5000 },
        { type: 'repulsor', x: 1250, y: 450, r: 26, m: 3500 },
      ],
      shards: [{ x: 961, y: 376 }],
    },
    {
      name: 'Tempête solaire',
      hint: 'Tout bouge, tout pousse. Prenez le vent dans le bon sens.',
      start: { x: 200, y: 750 },
      target: { x: 1400, y: 180 },
      bodies: [
        { x: 600, y: 450, r: 60, m: 20000, style: 'lava' },
        { type: 'repulsor', x: 1100, y: 330, r: 30, m: 5000 },
        { r: 20, m: 3500, style: 'moon', orbit: { cx: 600, cy: 450, R: 170, period: 7, phase: 0.1, dir: 1 } },
      ],
      currents: [
        { x: 800, y: 620, w: 500, h: 220, fx: 100, fy: 0 },
        { x: 1200, y: 90, w: 300, h: 500, fx: 0, fy: -120 },
      ],
      shards: [{ x: 1260, y: 400 }],
    },
  ],
});
