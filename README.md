# Bun & Bloom — Coffee House

Site responsive de café avec menu filtrable, panier interactif et formulaire de commande connecté à PHP.

## Lancer le site

PHP 8+ est requis. Depuis le dossier du projet, démarrez le serveur local :

```bash
php -S localhost:8000
```

Ouvrez ensuite [http://localhost:8000](http://localhost:8000). Les commandes sont enregistrées au format JSON Lines dans `bun-bloom-private/orders.jsonl`, un dossier créé à côté du projet et non dans le dossier du site.

## Fonctionnalités

- Menu filtrable et panier conservé pendant la session du navigateur.
- Validation côté navigateur et côté PHP, quantités et prix vérifiés à partir du catalogue serveur.
- Frais de livraison de 5 DT, offerts dès 45 DT.
- Enregistrement des commandes avec verrouillage de fichier pour éviter les écritures concurrentes.

Les images et les polices sont chargées depuis Unsplash et Google Fonts, une connexion Internet est donc nécessaire pour les afficher.
