# Le Grand Flambeur

Casino 3D entre amis, dans le navigateur, avec de l'**argent fictif**. Jusqu'à **10 joueurs** en même temps.
Fait pour être joué sur ordinateur (clavier + souris).

Adresse du jeu une fois en ligne : **https://shuucroute.github.io/grand-flambeur/**

---

## Comment jouer

1. Ouvre l'adresse du jeu.
2. Choisis un **pseudo** et un **code secret** de 4 à 8 chiffres.
   - Nouveau pseudo : ton compte est créé avec ce code.
   - Pseudo déjà utilisé : il faut le **même code** pour retrouver ta sauvegarde. Note-le bien, personne ne peut le retrouver pour toi.
3. Tu arrives dans la rue avec quelques billets.

| Touche | Action |
|---|---|
| Z Q S D (clavier français) ou W A S D, flèches haut/bas | Se déplacer (Maj enfoncée : courir) |
| Flèches gauche/droite | Tourner |
| Clic dans le jeu puis souris | Tourner la caméra (Échap pour libérer la souris) |
| E | Parler / utiliser (guichet, tables, machines, petits boulots…) |
| Entrée | Écrire dans la discussion |
| Tab | Voir le classement |
| Clic gauche en tenant un caca | Le lancer sur quelqu'un |

- **Dehors**, fais des petits boulots (ramasser les déchets, chasser les pigeons, faire la statue…) pour gagner des billets.
- Au **guichet** du casino, échange tes billets contre des jetons.
- Joue avec tes jetons. Plus tu joues, plus tu gagnes d'**expérience** : chaque niveau débloque de nouveaux jeux, des tenues, le salon VIP…
- La **roulette**, le **blackjack** et le **poker** se jouent à plusieurs, avec un croupier qui n'est pas un joueur.
- Ta partie est **sauvegardée toute seule**.

> Si le jeu affiche « Mode hors ligne », le multijoueur n'est pas encore branché (voir plus bas). Tu peux quand même jouer seul : la sauvegarde reste dans ton navigateur.

---

## Mettre le jeu en ligne (une seule fois, environ 15 minutes, gratuit)

Il faut deux choses gratuites :
- **GitHub Pages** : héberge les fichiers du jeu (la page web).
- **Firebase Realtime Database** (formule gratuite « Spark ») : fait passer les positions des joueurs, la discussion, les tables partagées, les sauvegardes et le classement.

Aucune carte bancaire n'est demandée pour la formule Spark. Jouer ne consomme aucun crédit Claude.

### Étape 1 — Créer le projet Firebase

1. Va sur **https://console.firebase.google.com** et connecte-toi avec un compte Google.
2. Clique sur **Créer un projet** (en anglais : *Create a project*, ou *Get started with a Firebase project*).
3. Nom du projet : par exemple `grand-flambeur`. Clique sur **Continuer**.
4. Si on te propose **Google Analytics** ou **Gemini**, tu peux les **désactiver** (inutiles ici). Clique sur **Créer le projet**, attends, puis **Continuer**.

### Étape 2 — Créer la base de données

1. Dans le menu de gauche, ouvre **Bases de données et stockage** (en anglais : *Databases & Storage*), puis **Realtime Database**.
   (Sur d'anciennes versions de la console, c'est dans **Créer** / *Build* > **Realtime Database**.)
   Attention : ne choisis **pas** « Firestore », c'est un autre produit.
2. Clique sur **Créer une base de données** (*Create database*).
3. Emplacement (*location*) : choisis **Belgique (europe-west1)**. Clique sur **Suivant**.
4. Règles de sécurité : choisis **Commencer en mode verrouillé** (*Start in locked mode*). Clique sur **Activer** (*Enable* / *Done*).
5. En haut de la page de la base, une adresse s'affiche, du genre
   `https://grand-flambeur-default-rtdb.europe-west1.firebasedatabase.app/` — c'est normal, garde la page ouverte.

### Étape 3 — Coller les règles

Les règles disent ce que les joueurs ont le droit de lire et d'écrire (elles empêchent par exemple d'écraser la sauvegarde de quelqu'un d'autre).

1. Toujours dans **Realtime Database**, clique sur l'onglet **Règles** (*Rules*).
2. Efface tout le texte de l'éditeur.
3. Ouvre le fichier **`database.rules.json`** de ce dossier, copie **tout** son contenu et colle-le dans l'éditeur.
4. Clique sur **Publier** (*Publish*).

### Étape 4 — Récupérer la configuration et la coller dans le jeu

1. En haut à gauche, clique sur la **roue dentée** à côté de « Vue d'ensemble du projet » (*Project Overview*), puis **Paramètres du projet** (*Project settings*).
2. Onglet **Général**, descends jusqu'à **Vos applications** (*Your apps*) et clique sur l'icône **`</>`** (Web).
3. Surnom de l'application : `grand-flambeur`. Ne coche **pas** « Firebase Hosting ». Clique sur **Enregistrer l'application** (*Register app*).
4. Firebase affiche un bout de code avec `const firebaseConfig = { ... };`. Copie **seulement ce qui est entre les accolades** `{ ... }`, accolades comprises.
5. Ouvre le fichier **`js/config.js`** du jeu et remplace la ligne
   ```js
   export const FIREBASE = null;
   ```
   par (avec TES valeurs) :
   ```js
   export const FIREBASE = {
     apiKey: "AIza...",
     authDomain: "grand-flambeur.firebaseapp.com",
     databaseURL: "https://grand-flambeur-default-rtdb.europe-west1.firebasedatabase.app",
     projectId: "grand-flambeur",
     storageBucket: "grand-flambeur.appspot.com",
     messagingSenderId: "123456789",
     appId: "1:123456789:web:abc123"
   };
   ```
6. Vérifie qu'il y a bien une ligne **`databaseURL`**. Si elle manque (ça arrive si l'application a été enregistrée avant la création de la base), ajoute-la à la main avec l'adresse vue à l'étape 2.5.

Ces valeurs ne sont pas des mots de passe : il est normal qu'elles soient visibles dans un dépôt public. C'est le fichier de règles qui protège la base.

### Étape 5 — Mettre le jeu sur GitHub

1. Crée le dépôt **public** `grand-flambeur` sur ton compte GitHub **Shuucroute** (bouton **New** sur https://github.com).
2. Envoie tous les fichiers de ce dossier dans le dépôt, sur la branche **main** (y compris le dossier caché `.github` et le fichier `.nojekyll`).
3. Dans le dépôt : **Settings** > **Pages** (colonne de gauche, rubrique *Code and automation*).
4. Dans **Build and deployment**, à **Source**, choisis **GitHub Actions**.
5. Va dans l'onglet **Actions** : le travail « Publier sur GitHub Pages » se lance à chaque envoi sur `main`. Quand il est vert, le jeu est en ligne à l'adresse
   **https://shuucroute.github.io/grand-flambeur/** (la première fois, ça peut prendre 2 à 3 minutes).
   S'il ne s'est pas lancé, clique sur « Publier sur GitHub Pages » puis **Run workflow**.

### Vérifier que tout marche

- Ouvre le jeu : sous le bouton de connexion, il doit être écrit **« En ligne · 10 joueurs maximum »**.
- « Serveur injoignable : mode hors ligne » : la configuration de `js/config.js` est fausse (vérifie surtout `databaseURL`).
- « Accès refusé par Firebase » : les règles de l'étape 3 ne sont pas publiées.
- Ouvre le jeu dans deux navigateurs (ou sur deux ordinateurs) avec deux pseudos : vous devez vous voir bouger.

---

## Limites de la formule gratuite (Spark)

- 100 connexions simultanées (le jeu en accepte 10), 1 Go stocké, 10 Go téléchargés par mois.
- Le jeu est réglé pour consommer peu : la position n'est envoyée que quand on bouge (6 fois par seconde au plus), les vieux messages sont effacés au bout d'une minute.
- Pour suivre la consommation : **Realtime Database** > onglet **Utilisation** (*Usage*). Si la limite est atteinte, la base s'arrête jusqu'au mois suivant : rien n'est facturé.

## À savoir

- C'est un jeu **entre amis**, sans vrai compte : quelqu'un de très motivé et bricoleur peut tricher (se donner des jetons, voir les cartes). Ne mets jamais d'argent réel en jeu.
- Le code secret est court : n'utilise pas un code qui te sert ailleurs (carte bancaire, téléphone…).
- Pour tout remettre à zéro : **Realtime Database** > onglet **Données**, survole la racine, clique sur la corbeille.

## Tester sur son ordinateur (facultatif, pour les curieux)

Sans Firebase (`FIREBASE = null`), le jeu fonctionne hors ligne. Plusieurs onglets du **même navigateur** jouent alors ensemble, ce qui permet de tester le multijoueur :

```
npx http-server . -p 8099
```
puis ouvrir http://127.0.0.1:8099/ dans plusieurs onglets. (Ouvrir directement `index.html` en double-cliquant ne marche pas.)

Les tests automatiques sont dans le dossier `tests/` (voir l'en-tête de `tests/multijoueur.js`).
