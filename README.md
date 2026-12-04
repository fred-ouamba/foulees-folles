# Foulées Folles

Une course de dés déjantée à jouer entre amis, dans le navigateur. 2 à 6 joueurs, 4 courses, 24 athlètes aux pouvoirs farfelus.

**Jouer : https://fred-ouamba.github.io/foulees-folles/**

## Comment on joue

1. **Recrutement.** Chaque joueur monte une équipe de 4 athlètes, en draft en serpent ou au hasard.
2. **Avant chaque course**, tout le monde choisit en secret l’athlète qu’il envoie. Chacun ne court qu’une fois.
3. **À ton tour**, lance le dé et avance. Les pouvoirs se déclenchent tout seuls ; ceux marqués ⚡ s’utilisent une fois par course.
4. **La course s’arrête** dès que 2 athlètes franchissent l’arrivée (case 30) : 4 points au premier, 2 au deuxième. Après 4 courses, le plus gros total gagne.

Courses 1 et 3 sur piste tranquille, courses 2 et 4 sur piste piégée (tremplins +2 et flaques).

## Jouer en ligne avec des amis

1. Ouvre le site, choisis un pseudo et clique **Créer une partie en ligne**.
2. Copie le lien d’invitation (il finit par un code de 4 lettres, par exemple `#KZPR`) et envoie-le.
3. Tes amis ouvrent le lien, choisissent un pseudo et rejoignent. Ajoute des bots si vous êtes peu nombreux.

Il n’y a pas de serveur de jeu : les navigateurs se connectent directement à celui de l’hôte (WebRTC, via [PeerJS](https://peerjs.com) et son service public de mise en relation). **L’hôte doit garder son onglet ouvert** jusqu’à la fin. S’il recharge la page, le bouton « Reprendre ta partie » la rouvre et les autres se reconnectent tout seuls. Un joueur qui décroche peut être remplacé par un bot.

Le mode **Jouer sur cet écran** permet aussi de jouer à plusieurs sur un seul appareil.

## Développement

Aucune dépendance à installer : c’est un site statique.

```
python3 -m http.server 8000   # puis http://localhost:8000
node tests/simulate.mjs       # simule des centaines de parties
```

- `js/engine.js` : règles du jeu (fonctions pures, testées)
- `js/app.js` : interface et réseau
- `css/style.css` : styles
- `vendor/peerjs.min.js` : PeerJS 1.5.4 (licence MIT, voir `vendor/peerjs-LICENSE`)

Chaque push sur `main` lance les tests puis déploie le site sur GitHub Pages (`.github/workflows/pages.yml`).
