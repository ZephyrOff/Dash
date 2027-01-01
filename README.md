<p align="center"><img src="logo.png" alt="Dash" width="140"></p>

# Dash

Tablettes murales natives pour Home Assistant : une **application Android** et une **intégration** (panneau latéral, appairage, éditeur de dashboards).

- `custom_components/dash/` : l'intégration, installable avec HACS.
- `android/` : l'application (Kotlin, sans bibliothèque autre qu'OkHttp ; Android 11 ou plus).
- `docs/` : la maquette et l'étude de départ.

L'intégration ajoute un panneau pour appairer les tablettes, composer leurs dashboards et régler leurs droits. La tablette ne reçoit jamais de jeton Home Assistant.

## Installer l'application

APK d'essai : `dist/dash-0.9.5-debug.apk` (à publier en release GitHub). Copier sur la tablette et l'ouvrir (autoriser les applications inconnues), ou :

    adb install -r dist/dash-0.9.5-debug.apk

Pour recompiler : `cd android && ./gradlew assembleDebug`.

Au premier démarrage, l'application demande ce qu'elle a le droit de faire (modifiable ensuite par un appui long sur le fond, « Comportement de Dash ») :

- **Écran d'accueil** : Dash peut être choisi comme launcher ;
- **Contrôle par Home Assistant** : la tablette remonte ses capteurs et accepte les commandes (écran, volume, messages, voix) ;
- **Tâche de fond** : un service garde la connexion quand l'écran est éteint.

Tout désactiver donne une simple visionneuse de dashboards.

## Installation avec HACS

1. HACS > menu en haut à droite > **Dépôts personnalisés**.
2. Dépôt : `https://github.com/ZephyrOff/Dash`, type : **Intégration**.
3. Ouvrir **Dash** dans HACS, télécharger, puis redémarrer Home Assistant.
4. Paramètres > Appareils et services > Ajouter une intégration > **Dash**.

Le panneau **Dash** apparaît dans la barre latérale (administrateurs seulement).

## Premiers réglages

Dans le panneau, onglet **Réglages** :

- le code PIN des actions sensibles ;
- facultatif : le certificat **public** de votre autorité, au format PEM (jamais de clé privée). Les tablettes l'épinglent, et le certificat de Home Assistant peut être renouvelé sans les réappairer.

## Appairer une tablette

1. Onglet **Tablettes** > **Générer un code** (valable 5 minutes, une seule fois).
2. Dans l'application, saisir l'adresse de Home Assistant (`https://…`) et le code.
3. Comparer l'empreinte du certificat affichée par la tablette avec celle du panneau.

Puis composer le dashboard dans l'onglet **Dashboards** et « Enregistrer et envoyer ». L'éditeur montre un aperçu aux dimensions de la tablette, avec glisser-déposer.

## Ce que la tablette apporte à Home Assistant

Chaque tablette est un appareil avec : batterie, charge, page affichée, écran, luminosité, volumes, mise en veille, message, annonce vocale, sonnerie et rechargement.

## Version 0.9.5

Demande l'application Dash 0.9.5 : mettre à jour l'intégration et l'application ensemble. Projet renommé (ancien nom : Tabula) : le domaine Home Assistant devient `dash`, il faut donc réinstaller l'intégration et réappairer les tablettes.

## Nouveau en 0.15.0

Installer **l'intégration et l'application**.

- **Bandeau à dégradé avec des membres** : le sélecteur de couleur affiche un point par membre, et chaque point règle la couleur de sa lumière. Sans membre, rien ne change (points Zigbee2MQTT).

## Nouveau en 0.14.1

Installer **l'intégration et l'application**.

- **Images `/local` gardées sur la tablette** : elles ne sont redemandées que si le fichier change dans `www` (vérifié toutes les 30 secondes).
- Cache d'images en mémoire agrandi : les fonds et les icônes ne se rechargent plus d'une page à l'autre.

## Nouveau en 0.14.0

Installer **l'intégration et l'application**.

- **Superposer des cartes** (placement libre) : sélectionner la carte, **Superposable : Oui**, puis la poser sur les autres. **Premier plan** et **Arrière-plan** règlent la profondeur.
- Dans l'aperçu, retoucher la carte sélectionnée choisit celle du dessous.

## Nouveau en 0.13.0

Installer **l'intégration et l'application**.

- **Plusieurs conditions de visibilité**, reliées par **ET** ou **OU** (onglet Visibilité, « Ajouter une condition »). Le ET passe avant le OU.
- L'import YAML reprend les cartes `conditional` à plusieurs conditions.

## Nouveau en 0.12.0

Installer **l'intégration et l'application**.

- **Placement libre dans les cartes groupe.** Les cartes d'un groupe se déplacent et se redimensionnent comme sur une page, sur une grille de 24 cases de la largeur du groupe.
- Un groupe ajouté sur une page libre est libre d'office. Pour un groupe existant : **Disposer librement les cartes**, et **Revenir à la liste** pour annuler.
- Une carte tirée hors du groupe en sort ; une carte tirée sur un groupe y entre. Pour placer des cartes plus bas, agrandir d'abord le groupe.
- Chaque format (horizontale, verticale, téléphone) a sa propre disposition dans le groupe.

## Nouveau en 0.11.9

- **Action « Commande télécommande / IR »** : formulaire pour `remote.send_command` (télécommande, appareil, commande, répétitions, maintien).

## Nouveau en 0.11.8

- **États** : la couleur d'icône d'une règle s'applique aussi aux cartes dont l'icône a sa propre couleur (éditeur de carte ou import YAML).

## Nouveau en 0.11.7

- **Comme sur la tablette** : ce bouton du panneau fait disparaître de l'aperçu les cartes masquées par leur condition.

## Nouveau en 0.11.6

- **Pages plus hautes que l'écran** : dans le panneau, l'aperçu défile à la molette et pendant qu'on tire une carte, et un trait montre le bas de l'écran.
- **Cartes selon un état** : en placement libre, deux cartes qui ont chacune une condition de visibilité peuvent occuper la même place.

## Nouveau en 0.11.5

- **Icônes dans les cartes basses** : sur la tablette, elles ne sont plus coupées ni décalées vers le bas.

## Nouveau en 0.11.4

- **Petites tablettes** (8 pouces) : elles ne sont plus prises pour des téléphones et suivent la disposition choisie dans l'aperçu.

## Nouveau en 0.11.3

- **Pavés tactiles** : le doigt resté posé après un glissement répète la direction ; un doigt immobile envoie un appui long sur OK.
- **Action « Ouvrir le clavier Shield (SRC) »** : n'importe quel bouton peut ouvrir le clavier.
- **Icônes** : les images `/local/…` acceptent aussi le SVG.

## Nouveau en 0.11.0

- **Importer du YAML** (à côté de « Ajouter un widget ») : une carte Lovelace devient des widgets Dash natifs, sans vue web. Pris en charge : button, tile, entity, entities, glance, light, thermostat, sensor, gauge, weather-forecast, history-graph, calendar, clock, heading, media-control, les cartes Mushroom courantes, les piles, grilles et conditions simples. Ce qui n'a pas d'équivalent (dont une partie de `card_mod`) est listé avant l'ajout.

## Nouveau en 0.10.3

- **Téléphone** : c'est tout l'écran de la tablette verticale qui est réduit (cartes, icônes, marges, dock). La taille de la tablette appairée au profil sert de référence.

## Nouveau en 0.10.2

- **Téléphone** : sans disposition propre, la version verticale est réduite d'un bloc (largeurs, hauteurs, textes), et la place en trop reste au-dessus du dock. « Disposer le téléphone à part » crée une disposition séparée.

## Nouveau en 0.10.1

- **Carte Volume** : muet, curseur, boutons − et +, niveau en %, et masquage quand l'appareil est éteint.
- **Icônes image** : dans le choix d'icône, un chemin comme `/local/custom_icon/horizons.png` (PNG, JPG, WebP ou GIF du dossier `www`).
- **Trackpad** sur toute la carte, **duplication** à la même taille, et format **téléphone** : sans réglage propre, il reprend exactement la version verticale.

## Nouveau en 0.10.0

Cartes et actions pour [SRC - Shield Remote Center](https://github.com/ZephyrOff/Shield-Remote-Center), dans la catégorie « Shield (SRC) » :

- **Navigation** : flèches (avec appui long) ou trackpad, et les boutons au choix.
- **Clavier** : ouvre le clavier de la tablette ; le texte s'écrit en direct sur la TV. Peut s'ouvrir tout seul quand un champ de saisie s'affiche.
- **Lecteur** : pochette, titre, application, progression et transport.
- **Actions** : « Action Shield (SRC) » propose les notifications, la saisie de texte et la gestion des applications par un formulaire.

## Nouveau en 0.9.9

- **Popups en placement libre** : les cartes s'y posent et s'y redimensionnent comme sur une page. Les nouveaux popups le sont d'office ; les anciens se convertissent avec « Passer en placement libre ».
- **Fenêtre du popup** : position et taille libres, par format d'écran (à la souris dans l'aperçu ou en pourcentages).
- **Habillage** : couleur, opacité, arrondi, bordure, marge intérieure, assombrissement, image de fond, titre et bouton fermer (taille, couleur, masquage).

## Nouveau en 0.9.8

- **Panneau revu** : pages et popups dans une liste à gauche, réglages de colonnes sous « Mise en page », actions du profil sous « ⋯ Profil », interrupteurs et boutons groupés.
- **Éditeur de carte** (Style › « Composer la carte… ») : icône, texte principal, texte secondaire et boutons réglés un par un.
  - Placement libre des éléments pour Bouton, Source, Application, Raccourci, Scène, Capteur et Prise, avec une apparence quand la carte est active.
- **Source** : le nom de la source n'est plus répété en texte secondaire dans une carte composée.

## Nouveau en 0.9.7

- **Placement libre** : la page est une grille de 24 cases de large. Chaque carte a sa position et sa taille : on la tire pour la déplacer, on tire sa pastille pour la redimensionner (ou les flèches et Maj + flèches).
- **Trois formats** : horizontale, verticale et téléphone ont chacun leur placement. Un format non réglé est calculé à partir de l'horizontale.
- **Pages existantes** : « Passer en placement libre » reprend la disposition affichée. « Revenir aux colonnes » annule. Les pages neuves sont libres.
- Deux cartes ne peuvent pas se chevaucher. Les popups et l'intérieur des groupes restent en colonnes.

### Nouveau en 0.9.6

- **Lecteur média** : affichage « Volume seul » (la jauge, avec le bouton muet en option).
- **Jauges** : plus de trait servant de curseur.
- **Télécommande** : croix, pavé tactile ou aucune navigation, et touches au choix.
- **Source** : l'icône s'affiche, la source se choisit dans la liste de l'appareil.
- **Icônes** : couleur au repos et couleur quand l'appareil est actif, y compris sur les tuiles.
- **Panneau** : enregistrer ou ajouter un changement ne ramène plus en haut ni à la page 1. Une carte se déplace vers le bas en la déposant sous la moitié de la suivante, et la colonne défile près de ses bords. Les cases à cocher des choix multiples sont enfin prises en compte.
- **Tablette** : le défilement des colonnes est conservé quand un nouveau dashboard arrive.

### Nouveau en 0.9.5

- **Images gardées en cache** : sur la tablette (sur disque, 40 Mo au plus, les plus anciennes sont supprimées en premier) et dans le navigateur du panneau. Une image est désignée par l'empreinte de son contenu : tant qu'elle ne change pas, elle n'est plus redemandée au serveur ; une image modifiée reçoit un nouvel identifiant et est donc rechargée.

### Nouveau en 0.9.4

- **Correctif** : le texte secondaire d'un bouton en ligne masqué dans le panneau réapparaissait sur la tablette.

### Nouveau en 0.9.3

- **Défilement plus fluide** : le fond du dashboard est peint une fois en plus petit au lieu de plusieurs dégradés plein écran à chaque image ; les fonds de carte, courbes et images de fond ne recalculent plus leurs tracés à chaque image ; les images et vues de caméra sont décodées hors du fil principal.

### Nouveau en 0.9.2

- **Textes des cartes** : alignement (automatique, à gauche, au centre, à droite) et masquage du texte principal et du texte secondaire, dans Style > Texte. Les boutons en tuile (et raccourcis, applications, sources) ont aussi une position verticale. « Principal » désigne toujours le nom, même quand l'inversion l'affiche en petit.

### Nouveau en 0.9.1

- **Affichage vertical sur téléphone** : les feuilles (lumière, code PIN…) et la roue de couleur s'adaptent à la largeur de l'écran, les popups à plusieurs colonnes les empilent sur un écran étroit.
- **Marge de page** réglable (0 à 60 px, 22 par défaut) dans la barre de la page, utile sur téléphone en une colonne.
- **Image de fond des cartes** (onglet Style > Carte, et thème du dashboard) : remplir, adapter, étirer ou taille réelle, avec zoom, position, opacité et assombrissement.
- **Identifiant de popup** modifiable (les actions qui l'utilisent suivent), et nouvelles actions Home Assistant `dash.open_popup` et `dash.close_popup`.
- **Profils** : champ de renommage dans la barre du haut.
- La colonne de widgets à gauche du panneau est supprimée : tout passe par « + Ajouter un widget ».

### Nouveau en 0.9.0

- **Comportement de l'application** choisi au premier démarrage puis dans le menu : launcher, contrôle par Home Assistant, tâche de fond.
- **Fenêtre d'ajout de widget** : recherche, catégories et aperçu de chaque carte (bouton « + Ajouter un widget »).
- **Actions séparées** : appui, double appui et appui long sur l'**icône**, en plus de ceux de la carte. Sans réglage, l'icône suit la carte.
- **Côté du fond** : l'opacité du fond d'une carte (ou de tout le thème) peut s'appliquer partout, côté gauche seulement ou côté droit seulement.
- **Nouveaux widgets** : Heure, Date, Calendrier du mois, Événements du calendrier, Météo (avec prévisions), Alarme (armement, désarmement avec code, choix d'un mode), Consommation (total, énergie du jour, barres par appareil), Graphique historique (plusieurs courbes).
- **Rafraîchissement réglable** : Météo, Événements, Calendrier, Étiquettes, Clients et Journal Atom choisissent leur fréquence (de 1 minute à 24 h).
- **Cartes alex-card** (ha_card) : Entête de pièce, Serveurs, Interrupteurs, Lignes d'entités par zone, Résumé de capteurs, Multi-graphique, Contrôles (interrupteur, nombre, liste, bouton), Sélecteur d'étiquettes, Scènes de dégradé (Alex Light Studio) et Onglets. Les onglets contiennent des widgets Dash, pas des cartes Home Assistant. Le style « classique » de la météo correspond au choix « Barres ».
- **Cartes Atom** : Statistiques, Cluster, Santé, Pause, Clients, Domaines du haut, Journal, Amonts, Testeur de domaine et Pastilles. Elles lisent les entités de l'intégration Atom ; clients, journal et testeur passent par le serveur Dash.

### Nouveau en 0.7

- **Onglet États** : des règles « si… alors… » par widget (est, n'est pas, inférieur, supérieur), sur son entité ou une autre. La première règle vraie s'applique : icône, couleurs, animation, texte secondaire, curseur, boutons.
- **Bandeaux à dégradé** : une lumière peut être déclarée à dégradé, avec 2 à 9 points. « Plus d'infos » montre les points sur la roue des couleurs.
- **Packs d'icônes** de Home Assistant (`hue:` et autres) dans le choix des icônes.
- **Liste avec recherche** pour les entités, les actions et les sources.
- **Onglet Style** par élément (carte, icône, texte, curseur, boutons), une pastille par couleur.
- **Curseurs de réglage** : l'aperçu suit le geste.
- **Courbes** « avancées » (tous les détails) ou « lissées », au choix pour chaque capteur et prise.
- **Textes inversés** : sur les widgets à deux lignes, le texte secondaire peut passer en principal (par exemple le nom au-dessus de la mesure, ou l'inverse).
- **Dans les États**, on peut aussi cacher la courbe, le curseur d'une lumière ou les boutons d'un volet.
- **Espacement** réglable dans la carte groupe, **marges** au-dessus et en dessous de chaque widget.
- Le widget Bouton accepte les automatisations (activer ou désactiver).

Pour une icône de pack dans une notification, elle doit déjà servir quelque part dans un dashboard enregistré.

### Exemples

Une notification, qui reste jusqu'à ce qu'on la touche (`duration: 0`) :

```yaml
action: dash.notification
data:
  primary: Quelqu'un sonne
  secondary: Porte d'entrée
  icon: mdi:doorbell
  color: [255, 136, 0]
  duration: 0
```

Sans `device_id`, toutes les tablettes la reçoivent.

Texte secondaire d'un bouton, calculé par modèle :

```jinja
{% set members = state_attr('cover.volet_maison', 'entity_id') or [] %}
{% set ns = namespace(open=0) %}
{% for m in members %}
  {% set pos = state_attr(m, 'current_position') %}
  {% if pos is not none and pos >= 13 %}{% set ns.open = ns.open + 1 %}{% endif %}
{% endfor %}
{{ ns.open }}/{{ members | count }} ouverts
```

## Ce que contient Dash

- **54 widgets** : titre, groupe, horloge, bannière, pastille, notification, pièce, raccourci ; lumière, bande à dégradé, toutes les lumières ; bouton, prise, volet, chauffage, ventilateur ; aspirateur, média, télécommande, application, source ; scène, toutes les scènes ; capteur, batteries, caméra ; heure, date, calendrier, événements, météo, alarme, consommation, graphique historique.
- **Actions** : appui, double appui et appui long sur les widgets : basculer, plus d'infos, aller à une page, appeler un service, ne rien faire.
- **Profils** : créer, dupliquer, renommer, supprimer, et en attribuer un à chaque tablette.
- **Mise en page** : orientation horizontale ou verticale, 1 à 6 colonnes de largeurs différentes, fond, image, couleur, opacité, arrondi, taille du contenu, barre de navigation.
- **Dock** : la barre des pages, en bas, en haut, à gauche ou masquée.
- **Courbes** : couleur et opacité au choix.
- **Bannières** : assombrissement de l'image, hauteur, taille, couleur, fond, position et ombre du texte.
- **Boutons** : taille réglable (70 à 160 %) sur volet, radiateur, ventilateur, aspirateur, média et télécommande.
- **Membres d'une lumière** : liste de lumières avec nom, icône et couleur ; un double appui ouvre leur volet.
- **Thème** : fond, couleur et opacité des cartes, texte, bordure et arrondi pour tout le dashboard, ou pour un seul widget.
- **Icônes** : choisies dans une liste avec recherche (Material Design et packs ajoutés à Home Assistant).
- **Volet** : boutons Ouvrir, Stop, Projection et Fermer au choix.
- **Pages** : ordre modifiable (glisser les onglets) et choix des pages présentes dans le dock.
- **Visibilité** : un widget peut ne s'afficher que selon l'état d'une entité.

### Limites

- Notifications et popups : envoyés seulement aux tablettes connectées à ce moment-là, sans file d'attente.
- Ouverture d'un popup par une entité : sur un changement d'état (par exemple `off` vers `on`).

- Cartes Atom : les clients, le journal et le testeur ne marchent que si l'intégration Atom est installée. Atom ne publie pas ces données comme entités : Dash lit son coordinateur interne, et une mise à jour d'Atom peut demander un ajustement.
- Onglets : ils contiennent des widgets Dash, pas des cartes Home Assistant.
- Alarme : un code à lettres n'est pas saisissable (clavier numérique) ; prévisions et événements sont demandés au serveur toutes les 10 à 30 minutes.
- Caméra : image rafraîchie toutes les quelques secondes, pas de vidéo.
- Bandes à dégradé : commande par MQTT (Zigbee2MQTT), sans relecture des couleurs ; non essayée avec un vrai broker.
- Télécommande, application et source : dépendent de l'intégration de l'appareil.
- Orientation : sur une tablette récente, activer la rotation automatique ; sinon Android peut afficher l'application dans un bandeau.

Testée avec Home Assistant 2026.2.3.
