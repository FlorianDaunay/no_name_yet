# Périhélie — guide de conception de niveaux

Le jeu : on lance une sonde (fronde : cliquer-glisser puis relâcher) depuis un point
de départ ; elle subit la gravité des corps célestes et doit atteindre la **balise**.
Chaque niveau contient 0 à 3 **éclats d'étoile** : les prendre *tous dans le même vol
gagnant* donne une étoile bonus. Étoiles : ★ balise atteinte, ★ tous les éclats dans
le vol gagnant, ★ gagné en 3 lancers ou moins.

Le joueur ne voit qu'un **aperçu court** de la trajectoire (~0,7 s de vol), puis
il doit anticiper. Clavier : ←/→ angle ±0,5° (Maj : ±0,1°), ↑/↓ puissance ±5 (Maj : ±1).

## Monde

- Repère : 1600 × 900, origine en haut à gauche, **y vers le bas**. Angle 0 = vers la
  droite, 90° = vers le bas.
- Bande du haut `y < 90` réservée à l'interface : n'y mettez ni départ, ni balise, ni éclat.
- Sortir de plus de 450 px hors écran = perdu. Vol de plus de 25 s = perdu.
- `G = 1000`, accélération `a = G·m / (d² + 100)`. Puissance de lancer en px/s
  (par défaut 60..620, `maxPower` modifiable par niveau).

## Format (un fichier `js/levels/sN.js` par secteur, UTF-8)

```js
(globalThis.PERI_SECTORS = globalThis.PERI_SECTORS || []).push({
  id: 's2', order: 2, name: 'Nom du secteur', subtitle: 'Accroche courte', hue: 30,
  levels: [
    {
      name: 'Nom court (≤ 26 car.)',
      hint: 'Une phrase qui introduit la mécanique ou donne une piste, sans la solution.',
      start:  { x: 200, y: 450 },
      target: { x: 1400, y: 450, r: 26 },          // r facultatif
      maxPower: 620,                                // facultatif
      bodies: [
        // planète fixe : style = rock | ice | gas | lava | ocean | moon | sun
        { x: 800, y: 450, r: 60, m: 15000, style: 'gas' },
        // corps en orbite (position = centre + R·(cos,sin) de phase·2π + dir·2π·t/period)
        { r: 22, m: 4000, style: 'moon', orbit: { cx: 800, cy: 450, R: 160, period: 6, phase: 0.25, dir: 1 } },
        // répulseur (repousse au lieu d'attirer ; m est rendu négatif automatiquement)
        { type: 'repulsor', x: 600, y: 300, r: 30, m: 12000 },
        // trou noir : r = horizon (petit), masse énorme
        { type: 'blackhole', x: 1000, y: 500, r: 18, m: 60000 },
      ],
      walls: [
        // ceinture d'astéroïdes (destruction au contact), demi-épaisseur 9
        { x1: 500, y1: 200, x2: 500, y2: 700 },
        // rebondisseur (restitution 0.92 par défaut, ou un nombre)
        { x1: 900, y1: 100, x2: 1100, y2: 300, bounce: true },
        // mur tournant autour de son centre (spin = période en s), compatible bounce
        { x1: 700, y1: 450, x2: 900, y2: 450, spin: 4 },
      ],
      portals: [ { ax: 300, ay: 700, bx: 1300, by: 200, r: 26 } ],   // bidirectionnel, vitesse conservée
      currents: [ { x: 600, y: 100, w: 300, h: 700, fx: 0, fy: -120 } ], // accélération uniforme (px/s²) dans le rectangle
      shards: [ { x: 820, y: 300 } ],               // 0 à 3
    },
  ],
});
```

## Ordres de grandeur utiles

- Planète r 40–80, m 8 000–30 000. Lune r 15–28, m 2 000–6 000. Trou noir m 40 000–90 000.
- Courant : |f| 60–200 px/s².
- Orbite circulaire autour d'une masse m à la distance d : v ≈ √(G·m/d).
- Période d'un corps en orbite : 4–12 s (assez lent pour qu'on puisse viser le timing,
  le temps démarre au lancer : même tir ⇒ même résultat, toujours).

## Vérification (obligatoire)

```
node tools/verify.js s2           # tout le secteur
node tools/verify.js s2 3         # niveau 3 (index 0-based)
node tools/verify.js s2 3 --suggest   # propose des positions d'éclats le long de tirs gagnants
node tools/verify.js s2 3 --fine      # balayage plus dense (robustesse)
```

Le rapport donne le % de tirs gagnants sur un balayage 720 angles × 24 puissances,
et le % de tirs gagnants qui prennent **tous** les éclats.

Critères :
- Chaque niveau `OK` (soluble, tous les éclats prenables ensemble, pas d'alerte).
- Courbe de difficulté dans le secteur : niveau 0 accessible (gagnants ≳ 0,5 %),
  dernier niveau exigeant (gagnants ~0,05–0,3 %, tous-éclats ≥ 0,01 %).
- Éviter le « tir droit trivial » sauf au niveau 0 : un obstacle doit forcer
  à utiliser la mécanique du secteur.
- Lisibilité : objets bien répartis, pas de chevauchements visuels, composition
  agréable dans tout l'écran.
