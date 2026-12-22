# Cave V1.0 — Protocole de validation

## Contrôles réalisés à la livraison

- Syntaxe JavaScript : app.js, sw.js et config.js.
- Cohérence statique : identifiants HTML et références JS, liens aux fichiers, manifest PWA et dimensions des PNG.
- Tests unitaires des fonctions pures : normalisation du nom (accents, casse, espaces), validation SAQ, rejet des clés secrètes, comparaison des champs en cas de reprise d'une opération, prix vide et cinq appréciations.
- ZIP vérifié après assemblage.

Le test fonctionnel automatisé via Chromium n'a pas pu démarrer : le binaire navigateur est absent de l'environnement. Aucun test réel de l'interface, du SDK distant, du projet Supabase ou de Safari/iOS n'a donc été validé par l'assistant. Les vérifications suivantes sont à effectuer progressivement sur tes appareils.

## A. Déploiement et accès

- [ ] A1. Page GitHub Pages accessible et icône visible.
- [ ] A2. Ajout à l'écran d'accueil et ouverture plein écran sur ton iPhone.
- [ ] A3. Connexion avec ton compte Cuisine.
- [ ] A4. Connexion avec le compte Maryse, sur son iPhone.
- [ ] A5. Tentative de connexion avec le compte Cuisine Tablette : refus.
- [ ] A6. Navigation privée / sans authentification : aucune fiche visible.
- [ ] A7. Déconnexion : plus de données visibles ; Cuisine reste connecté dans son propre contexte.

## B. Fiches

- [ ] B1. Création d'un vin TEST, avec photo de la photothèque, appréciation et millésime.
- [ ] B2. Ajout d'une photo avec appareil photo, puis remplacement de la photo.
- [ ] B3. Affichage de la photo et des cinq niveaux de note.
- [ ] B4. Modification du prix (ex. 16,95 $), pays, plat, note et commentaire.
- [ ] B5. Lien SAQ HTTPS valide : ouverture ; lien invalide : refus.
- [ ] B6. Essai de doublon (nom identique, majuscules, espaces, millésime différent dans le champ dédié, accents différents) : avertissement et refus de l'ajout.
- [ ] B7. Recherche, tous les filtres et tris.
- [ ] B8. Suppression du vin TEST, avec confirmation.

## C. Synchronisation et droits

- [ ] C1. Sur les deux iPhone, ouvrir Cave. Ajouter un TEST sur le premier ; il apparaît sur le second sans actualisation manuelle (ou à la prochaine actualisation automatique si Realtime est indisponible).
- [ ] C2. Le modifier sur le second et vérifier sur le premier.
- [ ] C3. Supprimer le TEST depuis le premier ; disparition sur le second.
- [ ] C4. Dans Supabase, confirmer que le bucket est toujours privé et que l'image TEST est supprimée.
- [ ] C5. Pour vérifier effectivement RLS, utiliser les sessions des comptes autorisés / compte tablette, pas le SQL Editor administrateur qui contourne RLS. Confirmer que l'accès direct en lecture/écriture au bucket et à cave_wines est refusé au compte tablette (test API distinct de l'interface). Ne pas utiliser de clé service_role.
- [ ] C6. Contrôler la consommation dans Supabase.

## D. Hors connexion et conflits

- [ ] D1. Après connexion en ligne et chargement de la bibliothèque, ouvrir chaque fiche TEST avec photo.
- [ ] D2. Passer en mode avion ; naviguer dans les fiches, rechercher et filtrer.
- [ ] D3. Quitter Cave puis la relancer hors connexion : interface et données disponibles si le cache est complet.
- [ ] D4. Ajouter une fiche TEST hors connexion avec photo et vérifier l'indication « modification à synchroniser ».
- [ ] D5. Fermer et rouvrir Cave hors connexion : la modification locale doit être conservée.
- [ ] D6. Rétablir Internet ; la fiche doit apparaître sur le second iPhone.
- [ ] D7. Modifier une fiche TEST hors connexion sur le premier ; sur le second, modifier la même fiche en ligne. Rétablir le réseau sur le premier : conflit affiché ; aucune écrasement silencieux. Abandonner l'opération locale et reprendre la modification.
- [ ] D8. Supprimer un TEST hors connexion, rétablir le réseau et vérifier la disparition sur les deux iPhone.
- [ ] D9. Refaire un test de doublon après reconnexion.
- [ ] D10. Supprimer toutes les fiches TEST et leurs photos avant la validation finale.

## E. Non-régression Cuisine

- [ ] E1. Menus, listes et recettes sur ton iPhone.
- [ ] E2. Ajout/suppression d'un article TEST.
- [ ] E3. Cuisine Tablette en lecture seule sur iPadosaurus.
- [ ] E4. Connexion Maryse toujours fonctionnelle.
- [ ] E5. Aucun changement des sept tables ou des règles existantes de Cuisine.

**Validation finale** : seulement quand A à E sont passés et les éventuels défauts corrigés. Aucun paiement ni nouvelle configuration SQL n'est requis.
