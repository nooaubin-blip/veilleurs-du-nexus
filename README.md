# Les Veilleurs du Nexus

Auto-battler multijoueur en ligne, inspiré des mécaniques du genre *Teamfight Tactics*,
mais **100 % original** (univers, unités, synergies,économie et identité visuelle).
Le joueur recrute des combattants, les place sur un plateau, active des synergies,
puis affronte les autres joueurs lors de combats automatiques tour par tour
jusqu'à ce qu'un seul Nexus reste debout.

> **Architecture serveur-autoritative.** Le client n'émet que des **intentions**
> (`buy`, `place`, `ready`…). Le serveur valide, décide (or, achats, dégâts,
> résultats) et rediffuse l'état. Les combats sont **déterministes** : ils sont
> rejoués à l'identique par tous les clients à partir d'une graine aléatoire (PRNG
> `mulberry32`).

---

## Sommaire

1. [Aperçu des fonctionnalités](#1-aperçu-des-fonctionnalités)
2. [Stack technique](#2-stack-technique)
3. [Arborescence du projet](#3-arborescence-du-projet)
4. [Prérequis](#4-prérequis)
5. [Installation](#5-installation)
6. [Configuration (`.env`)](#6-configuration-env)
7. [Lancer le projet (développement)](#7-lancer-le-projet-développement)
8. [Base de données PostgreSQL (Docker)](#8-base-de-données-postgresql-docker)
9. [Règles du jeu](#9-règles-du-jeu)
10. [Protocole temps réel](#10-protocole-temps-réel)
11. [Tests](#11-tests)
12. [Modèles 3D (Blender)](#12-modèles-3d-blender)
13. [Déploiement](#13-déploiement)
14. [Limites du MVP](#14-limites-du-mvp)
15. [Sécurité](#15-sécurité)

---

## 1. Aperçu des fonctionnalités

- **Comptes joueurs** : inscription, connexion, session par cookie JWT `HttpOnly`.
- **Profil** : pseudo, niveau de compte (dérivé de l'XP cumulée), cosmétiques
  (avatars / skins), inventaire de collection.
- **Matchmaking en ligne** : file d'attente, complétée automatiquement par des
  **bots** si le nombre de joueurs humains est insuffisant.
- **Mode entraînement** : partie solo contre des bots, sans attente.
- **Boucle de jeu complète** : phases *recrutement* → *combat* → *résultat*,
  manches neutres, élimination progressive, fin de partie.
- **Boutique / économie** : or, intérêts, bonus de victoire, reroll, achat d'XP,
  probabilités de rareté qui évoluent avec le niveau.
- **Fusion d'unités** : 3 exemplaires identiques = 1 unité de rang supérieur
  (jusqu'à 3 étoiles).
- **Synergies** : 5 factions + 5 rôles, avec paliers d'activation.
- **Combat déterministe** : déplacements, attaques, compétences, dégâts, soins,
  morts — tous horodatés et rejouables.
- **Rendu 3D Three.js** avec **repli procédural** si les modèles `.glb` sont absents.

---

## 2. Stack technique

| Couche      | Technologies                                                             |
| ----------- | ------------------------------------------------------------------------ |
| Client      | React 18, Vite 5, React Router, Three.js, socket.io-client                |
| Serveur     | Node.js (ESM), Express 4, Socket.IO 4, JSON Web Token, bcryptjs          |
| Données     | PostgreSQL 16 + Prisma (optionnel) — **repli automatique en mémoire**    |
| Partage     | Module `shared/` importé par le client (alias `@shared`) et le serveur    |
| Tests       | Vitest                                                                   |
| Outils 3D   | Blender (script Python de génération des modèles low-poly)              |

---

## 3. Arborescence du projet

```
nexus-game/
├─ docker-compose.yml        # PostgreSQL 16 local
├─ .env.example              # Variables du serveur (exemple)
├─ README.md
├─ shared/                   # Module partagé client <-> serveur
│  └─ src/
│     ├─ types/              # constants.js, events.js (protocole Socket.IO)
│     ├─ game-data/          # units.js (14 combattants), synergies.js
│     └─ index.js
├─ server/                   # Serveur autoritatif (Node + Socket.IO)
│  ├─ prisma/schema.prisma   # Modèles User, PlayerProfile, Match...
│  └─ src/
│     ├─ config.js           # Lecture des variables d'environnement
│     ├─ store.js            # Store Prisma OU mémoire (bascule auto)
│     ├─ controllers/        # auth (register/login/me/profil/cosmétiques)
│     ├─ middleware/         # auth (JWT + cookie), rateLimit
│     ├─ routes/             # routes REST /api/auth/...
│     ├─ game/               # rng, playerState, combat, match, matchmaking
│     ├─ sockets/            # handlers Socket.IO
│     └─ index.js            # point d'entrée (Express + Socket.IO)
└─ client/                   # Application React + Vite
   ├─ netlify.toml           # Config de déploiement du client
   ├─ public/assets/         # SVG (logo, icônes, portraits)
   └─ src/
      ├─ pages/              # Landing, Login, Register, Menu, Game, Collection...
      ├─ components/         # Shop, Board3D, GameHud, Lobby, SynergyPanel...
      ├─ game/               # scene.js, board.js, units.js (Three.js)
      ├─ services/           # api.js (REST), socket.js (Socket.IO)
      └─ styles/main.css
```

---

## 4. Prérequis

- **Node.js ≥ 18** (testé avec Node 26) et **npm**.
- **Docker** (optionnel, uniquement pour PostgreSQL en local).
- **Blender ≥ 3.6** (optionnel, uniquement pour générer les modèles 3D `.glb`).

> Sans Docker ni PostgreSQL, le serveur fonctionne : il utilise un **stockage en
> mémoire** (les comptes sont alors perdus au redémarrage). Idéal pour tester.

---

## 5. Installation

Le projet est un monorepo à trois paquets. Installez les dépendances du
**serveur** et du **client** (le dossier `shared/` est consommé via un alias, il
n'a pas besoin d'être installé séparément) :

```bash
# Depuis nexus-game/
cd server && npm install && cd ..
cd client && npm install && cd ..
```

---

## 6. Configuration (`.env`)

Copiez l'exemple et adaptez-le pour le **serveur** :

```bash
cp .env.example server/.env
```

Variables reconnues (voir [config.js](server/src/config.js)) :

| Variable            | Rôle                                                                    | Défaut             |
| ------------------- | ----------------------------------------------------------------------- | ------------------ |
| `PORT`              | Port d'écoute du serveur                                                | `4000`             |
| `CLIENT_ORIGIN`     | Origine autorisée (CORS + cookies)                                      | `http://localhost:5173` |
| `JWT_SECRET`        | Secret de signature des sessions — **à changer en production**          | valeur de dev      |
| `DATABASE_URL`      | URL PostgreSQL. **Vide = stockage en mémoire**                          | *(vide)*           |
| `NODE_ENV`          | `development` ou `production` (`production` ⇒ cookies `Secure`)         | `development`      |
| `BOT_FILL_DELAY_MS` | Délai avant de compléter un salon avec des bots (ms)                    | `15000`            |

Pour le **client**, créez `client/.env` seulement si vous ciblez un serveur
distant :

```bash
# client/.env
VITE_SERVER_URL=https://mon-serveur.exemple.com
```

> En développement, laissez `VITE_SERVER_URL` **vide** : le proxy Vite relaie
> `/api` et `/socket.io` vers `http://localhost:4000` (voir
> [vite.config.js](client/vite.config.js)).

---

## 7. Lancer le projet (développement)

Deux terminaux :

```bash
# Terminal 1 — serveur (http://localhost:4000)
cd server
npm run dev

# Terminal 2 — client (http://localhost:5173)
cd client
npm run dev
```

Ouvrez ensuite <http://localhost:5173>. Vérifiez la santé du serveur :

```bash
curl http://localhost:4000/api/health
```

---

## 8. Base de données PostgreSQL (Docker)

```bash
# Depuis nexus-game/
docker compose up -d                      # démarre PostgreSQL sur localhost:5432
```

Activez ensuite la persistance en décommentant `DATABASE_URL` dans `server/.env`
(voir `.env.example`), puis créez le schéma :

```bash
cd server
npm run db:push        # ou : npm run db:migrate  (migrations versionnées)
npm run db:generate    # génère le client Prisma
```

Redémarrez le serveur : il utilisera désormais PostgreSQL. Si `DATABASE_URL` est
absente ou invalide, le serveur **retombe automatiquement** en mémoire.

---

## 9. Règles du jeu

- **Plateau** : 4 lignes × 7 colonnes ; les 2 lignes du bas appartiennent au
  joueur, les 2 du haut à l'adversaire.
- **Nexus** : chaque joueur démarre à **100 PV**. Perdre un combat inflige des
  dégâts (dégâts de base + unités survivantes).
- **Économie** : or de départ **2**, revenu de base **5**/manche, **+1 par
  tranche de 10 or** conservée (intérêts, plafonnés à +5), **+1** de bonus de
  victoire. Reroll = **2 or**. Achat d'XP = **4 or** pour **4 XP**.
- **Niveaux** : de **2** (départ) à **9**. Le niveau fixe le nombre d'unités
  déployables et les probabilités de rareté de la boutique (5 emplacements).
- **Fusion** : **3 exemplaires identiques** ⇒ 1 unité de rang supérieur
  (multiplicateur de statistiques ×1.8 par étoile).
- **Synergies** : 5 factions (*Bastion, Sylve, Cendre, Flux, Crépuscule*) et
  5 rôles (*Gardien, Duelliste, Arcaniste, Éclaireur, Médiateur*), activées par
  paliers de doublons.
- **Déroulé d'une manche** : phase de **recrutement** (30 s) → **combat**
  automatique → **résultat** (5 s). Les 2 premières manches sont **neutres**
  (PvE). Les affrontements joueur-contre-joueur débutent à la manche 3.

> Les valeurs exactes sont centralisées dans
> [constants.js](shared/src/types/constants.js).

---

## 10. Protocole temps réel

Le protocole est défini une seule fois dans
[events.js](shared/src/types/events.js) et importé des deux côtés.

- **Client → Serveur (`C2S`)** : intentions uniquement —
  `queue:join`, `queue:leave`, `practice:start`, `game:ready`, `shop:buy`,
  `shop:reroll`, `shop:buy-xp`, `unit:place`, `unit:move`, `unit:bench`,
  `unit:sell`…
- **Serveur → Client (`S2C`)** : état faisant autorité —
  `lobby:update`, `match:start`, `state:update`, `phase`, `combat:start`,
  `combat:end`, `nexus:update`, `player:eliminated`, `match:end`, `error`.

La connexion utilise un cookie `HttpOnly` (`nexus_token`) transmis avec les
requêtes REST **et** le handshake Socket.IO (`withCredentials: true`).

---

## 11. Tests

```bash
cd server
npm test        # Vitest : combat, économie, fusions, actions
```

Couverture actuelle : moteur de combat déterministe, économie/achats, fusions
d'unités et validation des actions joueur.

---

## 12. Modèles 3D (Blender)

Le client embarque un **rendu procédural de secours** : il fonctionne **sans**
fichiers `.glb`. Pour générer les modèles low-poly (optionnel) :

```bash
# Nécessite Blender installé et accessible en ligne de commande.
blender --background --python tools/blender/generate_models.py
```

Exportez ensuite les `.glb` produits vers `client/public/assets/models/`.
Voir [tools/blender/README.md](tools/blender/README.md).

---

## 13. Déploiement

### Client → Netlify (site statique)

Le client est une application statique déployable telle quelle :

```bash
cd client
npm run build
# Déploiement via la CLI Netlify :
npx netlify deploy --prod --dir=dist
```

La configuration [netlify.toml](client/netlify.toml) définit la commande de
build (`npm run build`), le dossier publié (`dist`) et une règle de *redirect*
vers `index.html` (routage SPA).

### Serveur → Render (Blueprint `render.yaml`)

⚠️ **Netlify n'héberge pas de serveur Node/Socket.IO/PostgreSQL** : il ne sert
que des fichiers statiques. Le serveur doit donc être déployé **ailleurs**.

Le fichier [render.yaml](render.yaml) à la racine décrit toute l'infrastructure
(service web Node + base PostgreSQL) : pas besoin de configurer à la main.

1. Créez un compte sur <https://render.com> et connectez votre dépôt GitHub.
2. **New → Blueprint** → sélectionnez le dépôt `veilleurs-du-nexus` → **Apply**.
   Render crée automatiquement le service `nexus-server` **et** la base
   `nexus-db`, puis déploie (build : install + `prisma generate` + `prisma db push`).
3. Une fois en ligne, notez l'URL du service (ex.
   `https://nexus-server.onrender.com`) et vérifiez `…/api/health`.
4. Dans les réglages Netlify du client : **Site configuration → Environment
   variables** → `VITE_SERVER_URL = https://nexus-server.onrender.com`, puis
   relancez un déploiement. Le client cible désormais le serveur en ligne.

> Limites du plan gratuit Render : le service web **s'endort** après ~15 min
> d'inactivité (réveil lent au premier appel) et la base PostgreSQL gratuite
> **expire** après une période limitée. Pour la production, passez sur un plan
> payant.

---

## 14. Limites du MVP

- Stockage **en mémoire** par défaut : comptes/cosmétiques perdus au redémarrage
  tant que PostgreSQL n'est pas branché.
- Les **bots** remplacent les joueurs manquants ; pas encore d'IA avancée.
- Rendu 3D **procédural** tant que les modèles `.glb` Blender n'ont pas été
  exportés.
- Un seul mode de jeu (auto-battler standard) ; pas de classement/ligue.

---

## 15. Sécurité

- Mots de passe **hachés** (bcrypt, coût 12) — jamais stockés en clair.
- Session par **cookie `HttpOnly`** signé (JWT) : inaccessible en JavaScript
  côté client, protège contre le vol par XSS.
- En production : cookies `Secure` + `SameSite=None`, `CLIENT_ORIGIN` restreint,
  `JWT_SECRET` fort et unique.
- **Limiteur de débit** sur les routes d'authentification.
- Validation **côté serveur** de toutes les entrées (pseudo, e-mail, longueur du
  mot de passe) ; les actions de jeu sont validées avant tout changement d'état.
- Ne committez jamais `server/.env` (déjà ignoré par `.gitignore`).
