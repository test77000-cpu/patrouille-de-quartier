# Patrouille de quartier

Simulation 3D à la troisième ou à la première personne, dans le navigateur. L'utilisateur est un gendarme accompagné de deux collègues ; il contrôle deux habitants d'un quartier, puis le conducteur et le passager d'une voiture (identités fictives). L'utilisateur choisit ses réponses : motif du contrôle, carte vitale acceptée ou non. Demander sa carte d'identité au passager lors d'un contrôle routier déclenche une erreur. La partie commence en voiture : la patrouille roule jusqu'à la place, puis descend (Entrée ou « Passer le trajet » pour commencer tout de suite).

À l'accueil (ou dans le menu de pause), l'utilisateur choisit la patrouille complète (les contrôles, l'intervention pour violences intrafamiliales ou VIF, puis le cambriolage, à la suite, avec un seul bilan à la fin), ou l'une des deux interventions seule. Le bouton TPV / FPV (touche V) change de vue à tout moment.

Au début, un appel radio du CORG envoie la patrouille contrôler la place de la Cité Soleil. Dès que la personne au couteau est dans la voiture, l'appui s'assied à côté d'elle et toute la patrouille l'emmène à la brigade : la voiture quitte la place et roule jusqu'à la brigade, puis revient s'il reste des contrôles. Une fois les contrôles terminés, la patrouille reçoit un second appel du CORG : violences intrafamiliales au 15 rue de la Paix. L'utilisateur dirige l'équipe dans l'immeuble, monte au premier étage et sonne à la porte en surbrillance (E). Personne ne se tient face à la porte : celui qui sonne est sur le côté droit. L'homme refuse de les laisser entrer et demande ce qui les y autorise. Le chef choisit entre trois réponses : flagrant délit (la bonne, article 53 du code de procédure pénale), décision du chef de patrouille, assentiment express de l'occupant. La patrouille entre ensuite dans l'appartement. Le chef trouve une femme blessée dans la chambre, puis donne à l'appui l'ordre d'interpeller l'homme (E) ; en appui, c'est l'utilisateur qui l'interpelle. L'appui descend ensuite l'homme menotté jusqu'à la voiture, l'y fait monter, puis s'assied à l'arrière à côté de lui : celui qui a passé les menottes tient la personne jusqu'à l'entrée dans la brigade et ne conduit jamais. En chef ou en couverture, l'utilisateur prend le volant ; en appui, la couverture conduit. Personne ne descend de la voiture avant la brigade. Dans `js/mission.js`, la réponse du chef est la constante `LOI` et les explications des mauvaises réponses sont dans `REFUS`.

La voiture à contrôler attend à l'entrée de la cité. Dès que le contrôle précédent est terminé, elle arrive et se gare dans le cadre peint au sol ; la flèche et l'étiquette n'apparaissent sur elle qu'une fois garée. Entre le conducteur et le passager, aucun gendarme ne change de place : si l'utilisateur quitte la sienne, c'est une erreur.

Troisième scène : un cambriolage au 8 rue des Lilas. La victime attend devant chez elle, le voisin est sur le pas de sa porte, et une caméra est fixée sur un poteau de l'autre côté de la rue. Les témoins ne répondent qu'aux questions posées ; le bilan indique celles qui ont été oubliées. En appui ou en couverture, l'utilisateur clique dans l'image sur ce qui lui paraît utile à l'enquête (la victime, le voisin, la caméra), puis le propose au chef : aller interroger la personne, ou demander les images de vidéosurveillance. Une fois le signalement diffusé, la patrouille parcourt le lotissement, à pied ou en voiture. Elle y croise trois hommes, dont un seul correspond à la description. Pour le contrôler, le chef se place en face, l'appui derrière lui et la couverture de l'autre côté, tournée vers l'extérieur. L'homme refuse de montrer sa pièce d'identité : le chef choisit alors le motif du contrôle (la bonne réponse est le signalement, article 78-2 du code de procédure pénale). Il présente alors sa carte d'identité, puis ouvre son sac à dos à la demande du chef : les bijoux volés sont dedans. Le chef ordonne à l'appui de l'interpeller (E) ; en appui, c'est l'utilisateur qui le menotte. Dans `js/cambriolage.js`, les questions et les réponses sont dans `TEMOINS`, les passants dans `PASSANTS` et les motifs dans `MOTIFS`. L'appui conduit ensuite l'homme menotté à la voiture, s'assied à côté de lui, et la patrouille le ramène à la brigade comme à la scène précédente.

## Lancer la simulation

La simulation utilise des modules JavaScript : il faut un petit serveur local, ouvrir `index.html` directement ne suffit pas.

```
python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000

## Modes

- **Mode facile** : les autres gendarmes se placent automatiquement.
- **Mode difficile** : l'utilisateur place les trois gendarmes, chef de patrouille compris. À moins de 10 m d'une personne, la simulation affiche une carte vue du haut : chaque gendarme est sélectionné à son tour, un clic sur la carte le pose (près de la personne, la carte s'agrandit quelques secondes : un autre clic l'ajuste, sinon rien à faire). Le chef et l'appui font face d'office à la personne ; le champ de surveillance de la couverture (120°, 15 m) se tourne en le faisant glisser. Le chef se place à moins de 5 m de la personne.
- « Placement conseillé » montre sur la carte une bonne disposition, et l'écart avec celle de l'utilisateur.

## Personnages

À l'accueil, on choisit son personnage (l'un des trois gendarmes), puis son rôle, puis la scène (et le mode pour les contrôles). Chaque choix reste affiché en vignette ; on clique dessus pour le changer. N'importe quel personnage peut tenir n'importe quel rôle :

- **Chef de patrouille** : il mène la patrouille et pose les questions.
- **Gendarme en appui** : il surveille la personne contrôlée et passe les menottes.
- **Gendarme en couverture** : il surveille les alentours, la porte ou l'avant de la voiture.

Dans les deux derniers rôles, l'utilisateur ouvre la marche et les deux autres gendarmes le suivent. Près d'une personne à contrôler, ils attendent : l'utilisateur s'arrête à sa place et clique sur « Appui en place » ou « Couverture en place ». Les deux autres se placent alors autour de lui, et le chef, dirigé par l'ordinateur, mène le contrôle. En mode facile, un anneau jaune montre la place conseillée.

## Commandes

| Action | Touche |
|---|---|
| Se déplacer | Z Q S D |
| Regarder | Souris ou ← → |
| Changer de vue (3e ou 1re personne) | V |
| Armement (PA SIG PRO 2022, Taser, aucune arme) | F, puis 1 à 3 |
| Tirer au Taser | T ou clic |
| Face au couteau : sortir le Taser, interpeller, faire monter dans la voiture (en appui) ; en donner l'ordre à l'appui (chef) ; automatique en couverture | E |
| Monter dans la voiture pour la conduire, en descendre (à côté de la voiture) | C |
| Conduire : avancer, freiner ou reculer, tourner | Z, S, Q et D |
| Parler, passer une réplique, rendre le document | E |
| Répondre | 1 à 4 ou clic |
| Aller directement à un contrôle (liste en haut à gauche) | 1 à 4 ou clic |
| Replacer les gendarmes (mode difficile) | R |
| Couper le son | M |
| Menu de la partie : reprendre, recommencer, incarner un autre des trois gendarmes sans quitter la scène, réglages, retour à l'accueil | P ou Échap |
| Passer le tutoriel | Entrée |

Sur téléphone : pouce gauche pour marcher, pouce droit pour regarder (ou l'inverse, dans les réglages). En voiture, le pouce qui fait marcher sert à conduire.

Les réglages (vue, son, vitesse de la caméra, taille des textes, côté du pouce) sont conservés d'une partie à l'autre. Une fois tous les contrôles faits, un bilan récapitule les contrôles et les erreurs.

## Fichiers

- `js/modeles.js` : création de tous les objets 3D (modèles Blender, ou versions simples si les fichiers manquent)
- `js/blender.js` : chargement des modèles et pilotage des squelettes
- `js/monde.js` : le quartier, les obstacles, les portes et les habitants
- `js/simulation.js` : déplacements, collègues, caméra et contrôle d'identité
- `js/lieux.js` : la brigade, la rue de la Paix, l'immeuble et le lotissement
- `js/mission.js` : les interventions (VIF, cambriolage), leurs dialogues et leurs caméras
- `js/cambriolage.js` : les témoins, la caméra de rue et le bilan du cambriolage
- `js/sac.js` : le sac à dos et les bijoux volés
- `js/vehicule.js` : la voiture de gendarmerie et ses trajets
- `js/volant.js` : la conduite par l'utilisateur
- `modeles/` : personnages, décor (`.glb`) et textures exportés de Blender
- `blender/` : scripts qui fabriquent ces modèles
- `lib/` : Three.js 0.170.0 (licence MIT)

## Refaire les modèles dans Blender

Il faut Blender 5.2 (module Python `bpy`, plus `numpy` et `pillow`), l'extension [MPFB](https://github.com/makehumancommunity/mpfb2) 2.0.18 et les données de MakeHuman 1.1 (paquet Ubuntu `makehuman-data`).

```
export MPFB_EXTENSIONS=...   # dossier contenant user_default/mpfb (le dossier src/mpfb de MPFB)
export MAKEHUMAN_DATA=...    # dossier data de MakeHuman
python blender/preparer.py "$MAKEHUMAN_DATA"
python blender/meshy_1_texture.py modele.glb chef   # ou collegue_d, collegue_g : modèles créés avec Meshy (fichiers d'origine dans la Release « modeles-meshy »)
python blender/meshy_2_squelette.py chef
python blender/meshy_voiture_1.py voiture.glb        # voiture de gendarmerie, créée avec Meshy (même Release)
python blender/meshy_voiture_2.py
python blender/personnages.py immeuble   # ou place, conducteur, passager, victime, voisin, suspect, promeneur, jeune
python blender/decor.py
python blender/armes.py
python blender/marche.py 07_12.bvh > js/marche.js   # cycle de marche, capture de mouvement CMU (mocap.cs.cmu.edu)
```

Les résultats arrivent dans `blender/sortie/` : copier les `.glb` dans `modeles/` et les `.webp` dans `modeles/textures/`. L'apparence des personnages (âge, carrure, visage, coiffure, tenue) se règle dans `SPECS`, à la fin de `personnages.py` ; l’uniforme des deux collègues est dans `uniforme.py`.

## Crédits

Les trois gendarmes et leur voiture : modèles 3D créés avec [Meshy](https://www.meshy.ai), puis adaptés pour cette simulation. Les autres personnages (corps, visages, cheveux, vêtements et chaussures) : MakeHuman, créés avec l'extension MPFB ; les personnages exportés sont sous licence CC0. Uniforme de gendarme, véhicules, immeubles et végétation : modélisés pour cette simulation.
