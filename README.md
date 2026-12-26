# Patrouille de quartier

Jeu 3D à la troisième personne, dans le navigateur. Le joueur est un gendarme accompagné de deux collègues ; il contrôle deux habitants d'un quartier, puis le conducteur et le passager d'une voiture (identités fictives). Le joueur choisit ses réponses : motif du contrôle, carte vitale acceptée ou non. Demander sa carte d'identité au passager lors d'un contrôle routier déclenche une erreur.

## Lancer le jeu

Le jeu utilise des modules JavaScript : il faut un petit serveur local, ouvrir `index.html` directement ne suffit pas.

```
python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000

## Modes

- **Mode facile** : les autres gendarmes se placent automatiquement.
- **Mode difficile** : les autres gendarmes doivent être placés par le chef de patrouille au moment du contrôle. À moins de 10 m d'une personne, le jeu affiche une carte vue du haut : cliquer pour placer un gendarme, glisser pour choisir où il regarde.

## Commandes

| Action | Touche |
|---|---|
| Se déplacer | Z Q S D |
| Regarder | Souris ou ← → |
| Courir | Maj |
| Sauter | Espace |
| Parler, passer une réplique, rendre le document | E |
| Répondre | 1 à 4 ou clic |
| Replacer les gendarmes (mode difficile) | R |
| Couper le son | M |

Sur téléphone : pouce gauche pour marcher, pouce droit pour regarder.

## Fichiers

- `js/modeles.js` : tous les modèles 3D, avec les règles à suivre pour les remplacer par des modèles Blender
- `js/monde.js` : le quartier, les obstacles, les portes et les habitants
- `js/jeu.js` : déplacements, collègues, caméra et contrôle d'identité
- `lib/` : Three.js 0.170.0 (licence MIT)
