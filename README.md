# LightNovel Tracker

Application web de suivi de light novels. Ajoutez vos titres et leurs **volumes nommés**, indiquez pour chaque volume le nombre de chapitres lus, et l'application calcule automatiquement la progression par volume et pour le roman entier.

Les données sont stockées localement dans le navigateur (localStorage) : aucun compte, aucun serveur, aucune donnée envoyée nulle part.

## Fonctionnalités

- Ajout, modification et suppression de light novels
- **Volumes nommés** : chaque roman possède une liste de volumes, chacun avec un nom (ex. « Volume 1 — L'Apprenti »), un total de chapitres et le nombre lus
- Calcul automatique du pourcentage d'avancement par volume et pour le roman entier (barres de progression)
- Mise à jour rapide (+/−) du nombre de chapitres lus par volume
- Recherche par titre et tri (récents, alphabétique, progression)
- Statistiques de bibliothèque (titres suivis, chapitres lus, progression moyenne)
- Mode clair / sombre (avec détection du thème système)
- Export / import de la liste en JSON pour sauvegarder ou transférer vos données
- Synchronisation entre onglets ouverts
- 100% responsive
- Migration automatique des données de l'ancienne version (les romans existants sont convertis en volumes)

## Hébergement sur GitHub Pages

1. Créez un dépôt sur GitHub (par exemple `lightnovel-tracker`).
2. Ajoutez les fichiers `index.html`, `styles.css`, `script.js` et ce `README.md` à la racine.
3. Dans le dépôt : **Settings → Pages**.
4. Section **Build and deployment**, **Source** : choisissez `Deploy from a branch`.
5. **Branch** : `main` / dossier `/root`, puis **Save**.
6. Patientez une minute : votre site sera disponible à
   `https://<votre-utilisateur>.github.io/lightnovel-tracker/`.

Aucune build n'est nécessaire : ce sont des fichiers statiques.

## Données et vie privée

Toutes vos données restent dans le localStorage de votre navigateur. Pensez à
utiliser le bouton **Exporter** de temps en temps pour garder une sauvegarde de
votre liste (par exemple avant de changer de navigateur ou de vider les
données de navigation).

## Licence

Libre d'utilisation et de modification.
