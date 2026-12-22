# Cave — V1.0 🍷

Application web progressive (PWA) privée pour Yohann et Maryse. Interface en français, bordeaux (#702C40), crème (#FAF5EB) et doré (#EAD5A6). Une fiche par vin, indépendamment du millésime. Aucun compte supplémentaire ni service payant requis dans les limites actuelles des forfaits gratuits.

## 1. Configuration (avant de publier)

Ouvre **config.js** dans VS Code et remplace les deux valeurs par celles du projet Supabase **Cuisine** déjà existant. Retrouve-les dans Supabase > Cuisine > Connect (ou Project Settings > API Keys).

- URL : `https://xxxxxxxx.supabase.co`
- Clé : **publishable** (`sb_publishable_…`) ou ancienne clé **anon** (JWT de rôle anon).
- Ne mets JAMAIS la clé `sb_secret_…`, `service_role`, le mot de passe de la base, ni les identifiants de Yohann/Maryse dans ce fichier.
- Le client refuse une clé privée. L'URL et la clé publique sont destinées à être visibles dans le navigateur : la protection des données repose sur RLS.

Exemple (valeurs fictives) :

```js
window.CAVE_CONFIG = {
  url: "https://xxxxxxxx.supabase.co",
  key: "sb_publishable_EXEMPLE"
};
```

Référence : https://supabase.com/docs/guides/getting-started/api-keys

## 2. Installation GitHub Pages

1. Décompresse le ZIP. Téléverse **le contenu** du dossier Cave (pas un dossier Cave imbriqué) dans la racine de `Kyanshu/Cave`.
2. Assure-toi que `index.html` et `config.js` se trouvent directement à la racine. Le dossier `icons/` doit rester intact. `.nojekyll` est recommandé (fichier caché, non indispensable à ces fichiers statiques).
3. Commit sur `main`. Dans Settings > Pages, sélectionne « Deploy from a branch », branche `main`, dossier `/(root)`, puis Save.
4. Attends le déploiement dans Actions et ouvre https://kyanshu.github.io/Cave/ . Vérifie que la page affiche le formulaire de connexion, pas la configuration nécessaire.
5. Connecte-toi avec le courriel et le mot de passe Cuisine. Aucun nouveau compte n'est créé, aucun changement de mot de passe n'est effectué.
6. Sur chacun des iPhone, ouvre l'adresse dans Safari, puis Partager > Sur l'écran d'accueil > Ajouter. Lance Cave depuis son icône. Connecte-toi si nécessaire, puis laisse la liste se charger au moins une fois avec Internet.
7. Effectue les tests du fichier TESTS.md avant de considérer la V1.0 officiellement validée.

## 3. Supabase : aucune modification à effectuer

Le script « Cave — Initialisation V1.0 » a déjà été exécuté dans Cuisine. **Ne le réexécute pas.** L'application correspond à cette structure :

- public.cave_allowed_users : user_id, display_name, created_at.
- public.cave_wines : id, name, vintage, wine_type, country, region, price_cents, rating, comments, food_pairing, tasting_date, saq_url, photo_path, created_at, updated_at.
- public.is_cave_allowed_user() : autorisation SQL spécifique à Cave.
- Bucket privé `cave-photos`, limite 1 Mo, politiques RLS réservées aux deux comptes autorisés.
- Publication `supabase_realtime` : `public.cave_wines`.
- Index unique sur le nom normalisé (casse et espaces, indépendant du millésime).

L'application ne contacte aucune table originale de Cuisine. Les données d'authentification proviennent du même projet mais le stockage de session dans le navigateur est propre à Cave (`cave-auth-v1`). Aucun client service_role, aucune migration, aucune nouvelle extension.

La contenance ne possède pas de colonne dans le SQL validé ; elle peut être indiquée dans les commentaires, si utile. Le millésime doit être saisi dans son champ dédié, pas dans le nom.

## 4. Fonctionnement

- Nom et appréciation obligatoires ; les autres champs sont facultatifs. La date est préremplie avec la date locale lors d'un ajout.
- Convention de nom : « Côtes du Rhône Réserve - Famille Perrin ».
- Échelle exacte : À ne pas racheter ; Pas terrible mais pas cher ; Correct ; Bon ; Excellent.
- Prix en dollars canadiens, conversion en cents entiers. Le zéro est admis ; un prix inconnu reste vide.
- Photos photographiées/importées via iOS, converties en JPEG et réduites sur l'appareil (cible maximale 220 000 octets ; limite Supabase 1 Mo). Si un format HEIC ne peut pas être décodé par le navigateur, choisir une image JPEG/PNG.
- Les photos sont téléchargées avec la session utilisateur et mises en cache localement ; aucun lien public permanent n'est créé.
- Recherche par nom, pays, région, plat et commentaire ; filtres de type, appréciation et pays ; tris date, nom, note et prix.
- La détection locale des doublons ignore casse, accents, ponctuation et, pour les mêmes mots, ordre. L'index SQL demeure le garde-fou contre les noms égaux hors casse/espaces. Des orthographes différentes ou des saisies simultanées peuvent échapper à ce dernier.
- Le lien SAQ accepte uniquement HTTPS sur saq.com / www.saq.com. Il est facultatif, saisi manuellement.
- Actualisation Realtime, au retour au premier plan et toutes les 45 secondes pendant l'utilisation ; un bouton Actualiser est également disponible.
- Les fiches et les modifications en attente sont enregistrées dans IndexedDB, par utilisateur. Une première connexion Internet réussie est indispensable. Le service worker met en cache l'interface et le SDK Supabase. Il ne met pas les API privées dans Cache Storage.
- En mode avion, consultation des fiches et photos déjà téléchargées, ajout/modification/suppression en local et mise en file d'attente. Le retour du réseau lance la synchronisation. Une fiche en attente ne peut pas être modifiée une seconde fois avant synchronisation.
- Pour limiter les écrasements, Cave compare la date de modification du serveur à celle de la fiche éditée. Un conflit bloque la modification en attente et offre la possibilité de l'abandonner pour revenir à la version du serveur. Si le serveur a refusé une modification, corriger le problème ou abandonner la modification et recommencer.
- La déconnexion efface les données locales du compte et demande confirmation si des opérations sont en attente. Ne pas effacer les données Safari ni désinstaller l'app avant synchronisation.
- Cache local non chiffré par Cave : protéger l'iPhone avec son code. Les données hors connexion peuvent rester accessibles depuis une session précédemment autorisée tant qu'aucune vérification en ligne de la révocation n'a été possible. iOS peut purger le stockage local ; ne jamais considérer le cache comme une sauvegarde durable.
- Une seule fenêtre Cave par appareil est recommandée en V1.0. Le stockage des files locales n'est pas conçu pour des modifications simultanées dans plusieurs onglets du même navigateur.
- La photo précédente est supprimée après une mise à jour réussie ; un incident réseau après upload peut laisser un fichier orphelin, à nettoyer ponctuellement si nécessaire.

## 5. Budget et dépendances

GitHub Pages, Supabase Free et le SDK open source Supabase JS (version épinglée 2.49.4, CDN jsDelivr) : pas d'abonnement ajouté. Le premier chargement en ligne dépend du CDN ; le service worker tente de le mettre en cache pour les ouvertures ultérieures hors connexion. La disponibilité et les quotas gratuits restent soumis aux fournisseurs, et les deux applications partagent les ressources du projet Cuisine.

À 150 Ko par photo, 1000 photos représentent environ 150 Mo. Contrôle occasionnellement la consommation dans Supabase. Ne souscris aucune option payante pour installer Cave.

## 6. Première bouteille

À créer directement après connexion (ne pas importer des données personnelles dans GitHub) :

- Nom : Côtes du Rhône Réserve - Famille Perrin
- Millésime : 2024
- Type : Rouge
- Pays : France ; région : Vallée du Rhône
- Prix : 16,95 $ CA (à confirmer par toi)
- Appréciation : À ne pas racheter
- Date de dégustation : 21 décembre 2026
- Photo, lien SAQ, plat et commentaire : à renseigner depuis l'iPhone.

## 7. Mise à jour

Conserver une copie locale des fichiers avant modifications. Pour une nouvelle version, modifier le nom de cache `cave-shell-v1.0.0` dans sw.js et le numéro affiché dans index.html. Le service worker ne supprime que les caches dont le nom débute par `cave-shell-`. Aucune modification de Cuisine n'est nécessaire.

## Contenu

index.html, style.css, app.js, config.js, manifest.webmanifest, sw.js, .nojekyll, icons/, README.md, TESTS.md.
