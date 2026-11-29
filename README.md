# Tapir Tamieux 🦛💪

Appli de suivi sportif : points, médailles du jour, trophées de la semaine. PWA en HTML/CSS/JS sans étape de build, hors ligne, sauvegarde sur Google Drive.

## Organisation

| Fichier | Rôle |
|---|---|
| `index.html`, `css/style.css` | page et styles |
| `js/engine.js` | calcul des points, médailles, trophées (fonctions pures, testées) |
| `js/app.js` | interface (écrans, fiches, réglages) |
| `js/db.js` | stockage IndexedDB + copies locales quotidiennes (30 jours) |
| `js/drive.js`, `js/drive-core.js` | sauvegarde Google Drive |
| `js/messages.js` | **phrases du tapir, à compléter librement** |
| `js/tapir.js` | poses du tapir (`assets/tapir/`) |
| `js/config.js` | identifiant Google, version |
| `sw.js` | service worker (hors ligne, Background Sync) |
| `tests/engine.test.js` | tests du barème |

## Tester sur l’ordinateur

```bash
node tools/serve.js
```
Puis ouvrir http://localhost:8765. Tests du barème :
```bash
npm test
```

## Pictos dessinés

Un élément de routine ou une activité peut utiliser un picto SVG de `assets/icons/` au lieu d’un emoji : valeur `icon:fichier` (ex. `icon:souplesse-grand-ecart.png`, PNG fond transparent ; sans extension = `.svg`). Penser à l’ajouter dans la liste `PRECACHE` de `sw.js`.

## Ajouter une pose du tapir

Déposer un PNG fond transparent dans `assets/tapir/` : `tapir-course.png`, `tapir-natation.png`, `tapir-jjt.png`, `tapir-dodo.png` (semaine vide), `tapir-trophee.png` (trophées or et multicolore). Tant qu’une pose manque, l’appli utilise `tapir-flex.png`.

## Publier une nouvelle version

1. Modifier le code.
2. Changer `CACHE_VERSION` dans `sw.js` (ex. `tapir-v1.0.1`) et `APP_VERSION` dans `js/config.js`.
3. Envoyer sur GitHub : l’appli affichera « Nouvelle version disponible ».

## Mise en place (une seule fois)

### 1. GitHub Pages
1. Créer un dépôt GitHub (par ex. `tapir-tamieux`) et y envoyer ce dossier.
2. Dans le dépôt : **Settings → Pages → Source : Deploy from a branch → `main` / `(root)`**.
3. L’adresse sera du type `https://<ton-pseudo>.github.io/tapir-tamieux/`.

### 2. Google Drive (identifiant OAuth)
1. https://console.cloud.google.com → créer un projet « Tapir Tamieux » (gratuit).
2. **API et services → Bibliothèque** → activer **Google Drive API**.
3. **Écran de consentement OAuth** : type *Externe*, nom « Tapir Tamieux », ton adresse en contact ; scope `.../auth/drive.file` ; ajouter ton compte Google dans *Utilisateurs test*. (En mode « Test », Google peut redemander l’autorisation tous les 7 jours ; on peut ensuite passer en « Production » sans validation car `drive.file` n’est pas un scope sensible.)
4. **Identifiants → Créer → ID client OAuth → Application Web**. *Origines JavaScript autorisées* : `https://<ton-pseudo>.github.io` (et `http://localhost:8765` pour les essais).
5. Copier l’ID client dans `js/config.js` (`GOOGLE_CLIENT_ID`), changer `CACHE_VERSION`, publier.

### 3. Sur le téléphone Android
Ouvrir l’adresse dans Chrome → bouton « Installer l’appli » (ou menu ⋮ → *Installer l’application*). Tester : saisie en mode avion, connexion Google depuis l’appli installée, sauvegarde, restauration, vibrations, icône et nom.

## Sauvegardes

- Chaque saisie est enregistrée tout de suite sur le téléphone (IndexedDB), avec une copie locale par jour.
- Quelques secondes après, envoi sur Drive dans le dossier **Tapir Tamieux** : `tapir-tamieux-backup.json` (remplacé à chaque fois) + `Copies datées/tapir-tamieux-AAAA-MM-JJ.json` (une par jour, toutes conservées).
- Hors ligne ou connexion expirée : « Sauvegarde en attente », relance au retour du réseau (Background Sync) ou à l’ouverture.
- L’appli refuse d’écraser une sauvegarde Drive plus récente, ou une sauvegarde pleine avec un téléphone vide, sans te demander.
- Secours : export / import JSON dans les réglages.

Licences : polices Lilita One et Bangers (SIL OFL, `fonts/OFL-*.txt`), canvas-confetti (ISC, `vendor/canvas-confetti-LICENSE.txt`).
