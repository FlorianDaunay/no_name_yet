# Périhélie

Un jeu de puzzle à fronde gravitationnelle, jouable dans le navigateur.
On lance une sonde depuis un point de départ, et la gravité des planètes, lunes,
répulseurs, vents solaires, trous de ver et trous noirs courbe sa trajectoire
jusqu'à la balise. Avec un peu de chance.

**Aucune dépendance, aucune installation, aucun build.** Ouvrez `index.html` dans un navigateur.

## Contenu

- **30 niveaux** répartis en 6 secteurs, chacun centré sur une mécanique :
  Premiers pas (gravité), Ceintures (murs, rebonds, murs tournants), Lunes
  (corps en orbite), Vents solaires (répulseurs, courants), Trous de ver, Horizon
  (trous noirs et grand final).
- **3 étoiles par niveau** : atteindre la balise, prendre tous les éclats d'étoile
  dans le même vol gagnant, réussir en 3 lancers ou moins.
- **Mode Dérive** : des systèmes générés à l'infini, de plus en plus denses.
  Chacun est garanti soluble, car le générateur simule des milliers de tirs avant
  de vous le proposer. Il y a aussi une graine du jour, la même pour tout le monde.
- **Atelier** : un éditeur de niveaux (planètes, soleils, lunes, répulseurs, trous
  noirs, ceintures, rebondisseurs, trous de ver, vents, éclats). Le bouton
  « Vérifier » simule le niveau et trace une solution, et le partage se fait par
  un lien qui contient le niveau entier.
- **Aide** : après 6 lancers, le jeu propose de révéler le début d'une trajectoire gagnante.
- Son **entièrement synthétisé** (WebAudio) : nappe générative, éclats accordés
  sur une gamme pentatonique, effets.
- Graphismes **100 % procéduraux** (Canvas 2D) : planètes texturées à la volée,
  disques d'accrétion, grille d'espace-temps déformée par les masses.

## Commandes

| Action | Souris / tactile | Clavier |
|---|---|---|
| Viser et doser la puissance | cliquer-glisser n'importe où (fronde) | ← → angle ±0,5°, ↑ ↓ puissance (Maj : précis) |
| Lancer | relâcher | Espace / Entrée |
| Couper le vol / rembobiner | clic pendant le vol, bouton ↺ | R |
| Accéléré ×3 | bouton » | maintenir F |
| Indice / aide | boutons ? et ✧ | H / G |
| Son | bouton ♪ | M |
| Menu | bouton ☰ | Échap |

Ajoutez `?all` à l'URL pour débloquer tous les niveaux.

## Architecture

```
index.html            page unique, scripts classiques (fonctionne en file://)
css/style.css         interface (HUD, menus, atelier)
js/physics.js         moteur déterministe à pas fixe (1/240 s), partagé navigateur + Node
js/levels/s1..s6.js   les 30 niveaux (données)
js/render.js          rendu Canvas procédural, particules
js/audio.js           synthèse sonore WebAudio
js/gen.js             générateur procédural du mode Dérive
js/editor.js          atelier + encodage des niveaux en lien
js/game.js            boucle, entrées, écrans, progression (localStorage)
tools/verify.js       vérificateur de niveaux (Node)
tools/LEVEL_DESIGN.md guide de conception de niveaux
```

Le moteur est **strictement déterministe** : l'aperçu de visée, le vol réel, le
générateur et le vérificateur utilisent le même code. Un tir donné produit donc
toujours exactement la même trajectoire, dans le navigateur comme dans Node.

### Vérifier les niveaux

```
node tools/verify.js              # tous les secteurs
node tools/verify.js s3 2         # un niveau
node tools/verify.js s3 2 --suggest   # propose des positions d'éclats sur des tirs gagnants
```

Le vérificateur balaie 720 angles × 24 puissances par niveau. Il signale tout
niveau insoluble, ou dont les éclats ne peuvent pas être pris dans un même vol,
et donne une mesure de difficulté (la part des tirs gagnants).
