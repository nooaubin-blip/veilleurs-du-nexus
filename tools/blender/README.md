# Outils Blender — Les Veilleurs du Nexus

Ce dossier contient les scripts Blender qui génèrent des **modèles low-poly
originaux** pour le jeu, exportés au format `.glb`.

> Les fichiers `.glb` sont **optionnels**. Le client affiche un **rendu
> procédural Three.js** de secours, donc le jeu reste **entièrement jouable
> sans eux**. Blender n'est donc **pas** requis pour lancer le jeu.

## Prérequis

- [Blender](https://www.blender.org/download/) 3.6 ou 4.x installé et
  accessible en ligne de commande (`blender`).

## Lancer la génération

Depuis la racine du dépôt `nexus-game/` :

```bash
blender --background --python tools/blender/generate_models.py
```

Le script :

1. vide la scène Blender par défaut ;
2. crée un personnage via la fonction réutilisable
   `create_character(name, color, parts)` (cônes, cubes, cylindres,
   icosaèdres) ;
3. applique des modifications **low-poly** (biseau léger, décimation
   optionnelle) ;
4. exporte chaque modèle en glTF binaire (`export_format='GLB'`).

## Où sont écrits les fichiers

```
client/public/assets/models/{unitId}.glb
```

Exemples : `client/public/assets/models/gardien.glb`,
`client/public/assets/models/duelliste.glb`,
`client/public/assets/models/arcaniste.glb`.

Le script calcule le chemin de sortie relativement à sa propre position,
il peut donc être lancé depuis n'importe quel répertoire.

## Robustesse

Le script ne s'exécute que **dans Blender**. Si on le lance avec un Python
normal, il affiche un message explicite et se termine proprement sans lever
d'exception.

## Unités générées

| unitId       | silhouette |
| ------------ | ---------- |
| `gardien`    | gardien trapu avec écu |
| `duelliste`  | combattant à deux lames |
| `arcaniste`  | mage conique à orbe |
| `rempart`, `colosse` | variantes de gardien |
| `braise`, `lame-aube` | variantes de duelliste |
| `etincelle`, `chantelune` | variantes d'arcaniste |
