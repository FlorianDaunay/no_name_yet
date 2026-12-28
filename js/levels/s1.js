/* Secteur 1 — Premiers pas : la gravité. */
(globalThis.PERI_SECTORS = globalThis.PERI_SECTORS || []).push({
  id: 's1', order: 1,
  name: 'Premiers pas',
  subtitle: 'La gravité courbe tout',
  hue: 195,
  levels: [
    {
      name: 'Premier envol',
      hint: 'Cliquez-glissez n\'importe où puis relâchez : la sonde part à l\'opposé, comme une fronde. Atteignez la balise.',
      start: { x: 220, y: 450 },
      target: { x: 1380, y: 450 },
      shards: [{ x: 800, y: 450 }],
    },
    {
      name: 'Courbure',
      hint: 'Les planètes attirent la sonde. Contournez-la. Les éclats d\'étoile donnent une étoile bonus s\'ils sont tous pris en un seul vol.',
      start: { x: 220, y: 450 },
      target: { x: 1380, y: 450 },
      bodies: [{ x: 800, y: 450, r: 70, m: 16000, style: 'rock' }],
      shards: [{ x: 800, y: 300 }],
    },
    {
      name: 'Fronde',
      hint: 'Utilisez l\'attraction pour faire demi-tour. Les flèches du clavier affinent le tir, Espace pour lancer.',
      start: { x: 260, y: 720 },
      target: { x: 330, y: 200 },
      bodies: [{ x: 900, y: 450, r: 46, m: 22000, style: 'gas' }],
      walls: [{ x1: 100, y1: 460, x2: 600, y2: 460 }],
      shards: [{ x: 965, y: 441 }],
    },
    {
      name: 'Deux mondes',
      hint: 'Deux attractions s\'additionnent. Cherchez le couloir entre elles.',
      start: { x: 180, y: 450 },
      target: { x: 1420, y: 450 },
      bodies: [
        { x: 700, y: 300, r: 55, m: 14000, style: 'ice' },
        { x: 950, y: 620, r: 65, m: 18000, style: 'lava' },
      ],
      shards: [{ x: 820, y: 460 }, { x: 1150, y: 380 }],
    },
    {
      name: 'Périhélie',
      hint: 'Le point le plus proche du soleil : c\'est là qu\'on va le plus vite.',
      start: { x: 800, y: 800 },
      target: { x: 800, y: 120 },
      bodies: [
        { x: 800, y: 460, r: 80, m: 30000, style: 'sun' },
      ],
      walls: [{ x1: 600, y1: 640, x2: 1000, y2: 640 }, { x1: 650, y1: 260, x2: 950, y2: 260 }],
      shards: [{ x: 1158, y: 380 }, { x: 1010, y: 155 }],
    },
  ],
});
