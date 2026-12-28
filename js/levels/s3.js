/* Secteur 3 — Lunes : corps en orbite, fenêtres de tir. */
(globalThis.PERI_SECTORS = globalThis.PERI_SECTORS || []).push({
  id: 's3', order: 3,
  name: 'Lunes',
  subtitle: 'Tout tourne, tout est une question de timing',
  hue: 270,
  levels: [
    {
      name: 'La lune qui passe',
      hint: 'Cette lune tourne autour de sa planète. Elle ne sera pas au même endroit quand vous arriverez.',
      start: { x: 200, y: 450 },
      target: { x: 1400, y: 450 },
      bodies: [
        { x: 800, y: 450, r: 55, m: 14000, style: 'ocean' },
        { r: 20, m: 4000, style: 'moon', orbit: { cx: 800, cy: 450, R: 200, period: 8, phase: 0.75, dir: 1 } },
      ],
      shards: [{ x: 800, y: 200 }],
    },
    {
      name: 'Assistance lunaire',
      hint: 'Une lune qui file dans votre sens peut vous donner un coup de fouet.',
      start: { x: 200, y: 700 },
      target: { x: 1420, y: 220 },
      bodies: [
        { x: 750, y: 450, r: 60, m: 16000, style: 'rock' },
        { r: 24, m: 5000, style: 'moon', orbit: { cx: 750, cy: 450, R: 220, period: 7, phase: 0.5, dir: -1 } },
      ],
      walls: [{ x1: 1000, y1: 560, x2: 1250, y2: 560 }],
      shards: [{ x: 1282, y: 352 }],
    },
    {
      name: 'Porte battante',
      hint: 'Deux lunes gardent le passage. Attendez que la porte s\'ouvre, c\'est-à-dire tirez au bon moment du vol.',
      start: { x: 180, y: 450 },
      target: { x: 1440, y: 450 },
      bodies: [
        { x: 800, y: 450, r: 50, m: 12000, style: 'ice' },
        { r: 22, m: 4500, style: 'moon', orbit: { cx: 800, cy: 450, R: 180, period: 6, phase: 0, dir: 1 } },
        { r: 22, m: 4500, style: 'moon', orbit: { cx: 800, cy: 450, R: 180, period: 6, phase: 0.5, dir: 1 } },
      ],
      walls: [{ x1: 800, y1: 100, x2: 800, y2: 230 }, { x1: 800, y1: 670, x2: 800, y2: 800 }],
      shards: [{ x: 1159, y: 494 }],
    },
    {
      name: 'Système double',
      hint: 'Une planète tourne autour du soleil, une lune autour d\'elle. Suivez le mouvement du plus petit.',
      start: { x: 200, y: 780 },
      target: { x: 1400, y: 160 },
      bodies: [
        { x: 700, y: 450, r: 70, m: 22000, style: 'sun' },
        { r: 36, m: 8000, style: 'lava', orbit: { cx: 700, cy: 450, R: 260, period: 10, phase: 0.1, dir: 1 } },
        { r: 16, m: 3000, style: 'moon', orbit: { cx: 1200, cy: 600, R: 120, period: 5, phase: 0.6, dir: -1 } },
        { x: 1200, y: 600, r: 40, m: 10000, style: 'gas' },
      ],
      walls: [{ x1: 1000, y1: 300, x2: 1150, y2: 300 }],
      shards: [{ x: 562, y: 780 }, { x: 1191, y: 362 }],
    },
    {
      name: 'Valse des géantes',
      hint: 'Rien n\'est immobile. Lisez le rythme de chaque orbite avant de tirer.',
      start: { x: 160, y: 760 },
      target: { x: 1440, y: 150, r: 18 },
      bodies: [
        { x: 600, y: 400, r: 55, m: 15000, style: 'gas' },
        { r: 20, m: 4500, style: 'moon', orbit: { cx: 600, cy: 400, R: 170, period: 6, phase: 0.3, dir: 1 } },
        { x: 1100, y: 560, r: 60, m: 18000, style: 'lava' },
        { r: 22, m: 5000, style: 'ice', orbit: { cx: 1100, cy: 560, R: 165, period: 8, phase: 0.8, dir: -1 } },
        { r: 18, m: 4000, style: 'moon', orbit: { cx: 1100, cy: 560, R: 120, period: 5, phase: 0.2, dir: 1 } },
      ],
      walls: [{ x1: 820, y1: 100, x2: 820, y2: 330 }, { x1: 350, y1: 640, x2: 800, y2: 640 }, { x1: 1250, y1: 100, x2: 1250, y2: 250 }, { x1: 1060, y1: 330, x2: 1250, y2: 330 }],
      shards: [{ x: 550, y: 766 }, { x: 1289, y: 444 }],
    },
  ],
});
