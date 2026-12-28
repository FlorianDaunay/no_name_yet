/* Secteur 2 — Ceintures : murs, rebondisseurs, murs tournants. */
(globalThis.PERI_SECTORS = globalThis.PERI_SECTORS || []).push({
  id: 's2', order: 2,
  name: 'Ceintures',
  subtitle: 'Ce qui rebondit, ce qui tue',
  hue: 30,
  levels: [
    {
      name: 'Ricochet',
      hint: 'Les ceintures d\'astéroïdes détruisent la sonde. Les parois lumineuses, elles, la renvoient.',
      start: { x: 220, y: 720 },
      target: { x: 1380, y: 720 },
      walls: [
        { x1: 800, y1: 470, x2: 800, y2: 900 },
        { x1: 450, y1: 140, x2: 1150, y2: 140, bounce: true },
      ],
      shards: [{ x: 565, y: 369 }, { x: 1050, y: 410 }],
    },
    {
      name: 'Rebond obligé',
      hint: 'Le passage direct est fermé. Une paroi bien placée peut changer la donne.',
      start: { x: 200, y: 200 },
      target: { x: 1400, y: 200 },
      bodies: [{ x: 800, y: 520, r: 60, m: 14000, style: 'rock' }],
      walls: [
        { x1: 800, y1: 90, x2: 800, y2: 360 },
        { x1: 500, y1: 800, x2: 1100, y2: 800, bounce: true },
      ],
      shards: [{ x: 800, y: 440 }],
    },
    {
      name: 'Billard',
      hint: 'La balise est à l\'abri derrière une ceinture. Une paroi au fond pourrait vous ouvrir la porte.',
      start: { x: 200, y: 450 },
      target: { x: 1370, y: 450 },
      bodies: [{ x: 780, y: 450, r: 50, m: 14000, style: 'ice' }],
      walls: [
        { x1: 1230, y1: 290, x2: 1230, y2: 610 },
        { x1: 1490, y1: 230, x2: 1490, y2: 670, bounce: true },
      ],
      shards: [{ x: 997, y: 202 }, { x: 1343, y: 323 }],
    },
    {
      name: 'La herse',
      hint: 'Ce mur tourne sans cesse. Le temps de vol compte autant que la direction.',
      start: { x: 200, y: 450 },
      target: { x: 1420, y: 450 },
      bodies: [{ x: 620, y: 450, r: 50, m: 14000, style: 'lava' }],
      walls: [
        { x1: 1000, y1: 90, x2: 1000, y2: 290 },
        { x1: 1000, y1: 610, x2: 1000, y2: 900 },
        { x1: 1000, y1: 330, x2: 1000, y2: 570, spin: 5 },
      ],
      shards: [{ x: 863, y: 546 }, { x: 1170, y: 491 }],
    },
    {
      name: 'Le grand manège',
      hint: 'Tout bouge, tout rebondit. Laissez la gravité faire une partie du travail.',
      start: { x: 180, y: 780 },
      target: { x: 1420, y: 170 },
      bodies: [
        { x: 1000, y: 620, r: 55, m: 16000, style: 'ocean' },
      ],
      walls: [
        { x1: 600, y1: 420, x2: 600, y2: 900 },
        { x1: 980, y1: 260, x2: 1120, y2: 260, spin: 6, bounce: true },
        { x1: 1260, y1: 380, x2: 1260, y2: 900 },
        { x1: 1500, y1: 250, x2: 1500, y2: 700, bounce: true },
      ],
      shards: [{ x: 748, y: 304 }, { x: 1330, y: 168 }],
    },
  ],
});
