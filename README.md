# Bun & Bloom — Coffee House

Site responsive de café avec menu filtrable, panier interactif, comptes clients et suivi des commandes.

## Lancer le site

PHP 8+ avec l’extension PDO SQLite est requis. Depuis le dossier du projet, démarrez le serveur local :

```bash
php -S localhost:8000
```

Ouvrez ensuite [http://localhost:8000](http://localhost:8000). Les commandes sont enregistrées dans la base SQLite `bun-bloom-private/orders.sqlite`, un dossier créé à côté du projet et non dans le dossier du site. Les tables `orders` et `order_items` sont créées automatiquement à la première commande.

## Comptes et commandes

Les clients peuvent créer un compte avec leur nom, e-mail, téléphone et adresse, puis se connecter pour commander et consulter leurs commandes. Les mots de passe sont stockés sous forme de hash. Chaque commande est liée au compte qui l’a passée et son statut initial est « Reçue ».

La base SQLite crée automatiquement les tables `users`, `orders` et `order_items`. Les commandes enregistrées avant l’ajout des comptes sont conservées ; elles restent indépendantes des nouveaux comptes.

## Fonctionnalités

- Menu filtrable et panier conservé pendant la session du navigateur.
- Inscription et connexion sécurisées, avec validation côté navigateur et côté PHP.
- Validation des commandes côté serveur ; quantités et prix sont vérifiés à partir du catalogue.
- Frais de livraison de 5 DT, offerts dès 45 DT.
- Enregistrement transactionnel des commandes et de leurs articles dans SQLite, associé au compte client.

Les images et les polices sont chargées depuis Unsplash et Google Fonts, une connexion Internet est donc nécessaire pour les afficher.
