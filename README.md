# Patrouille de quartier

Jeu 3D à la troisième personne, dans le navigateur. Le joueur est un gendarme accompagné de deux collègues ; il aborde les habitants d'un quartier et leur demande leur carte d'identité (identités fictives).

## Lancer le jeu

Le jeu utilise des modules JavaScript : il faut un petit serveur local, ouvrir `index.html` directement ne suffit pas.

```
python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000

## Commandes

| Action | Touche |
|---|---|
| Se déplacer | Z Q S D |
| Regarder | Souris ou ← → |
| Courir | Maj |
| Sauter | Espace |
| Demander ou rendre la carte | E |

Sur téléphone : pouce gauche pour marcher, pouce droit pour regarder.

## Fichiers

- `js/modeles.js` : tous les modèles 3D, avec les règles à suivre pour les remplacer par des modèles Blender
- `js/monde.js` : le quartier, les obstacles, les portes et les habitants
- `js/jeu.js` : déplacements, collègues, caméra et contrôle d'identité
- `lib/` : Three.js 0.170.0 (licence MIT)
