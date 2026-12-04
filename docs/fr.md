# Lektrico

Connectez vos bornes de recharge **Lektrico** (1P7K, 3P22K) et vos compteurs d'énergie (EM, 3EM) à
Gladys, par leur API locale : ni cloud, ni compte.

> **Développée sans le matériel : vos retours sont les bienvenus.** L'intégration suit l'API
> locale telle que l'utilisent la bibliothèque officielle `lektricowifi` et l'intégration Home
> Assistant, et elle est testée contre un appareil simulé. Dites-nous sur le forum Gladys comment
> elle se comporte avec le vôtre.

## Ce que vous obtenez

Pour chaque borne :

- état du connecteur et état de la charge (en charge, voiture branchée, en pause…) ;
- voiture branchée, puissance de charge, courant et tension (par phase sur une 3P22K) ;
- énergie de la session en cours et énergie totale de la borne (Gladys calcule la consommation à
  partir de cet index) ;
- limite de courant, verrou, température interne, ce qui limite le courant, erreurs actives ;
- en ligne ou non.

Pour chaque compteur d'énergie : puissance totale, puissance par phase (3EM), courant et tension.
Un compteur placé au raccordement voit l'injection de panneaux solaires comme une puissance
négative.

## Prérequis

- Gladys 5.2.0 ou plus récent.
- Une borne ou un compteur Lektrico sur le même réseau local que Gladys, avec une **adresse IP
  fixe** (une réservation DHCP dans votre box).

## Configuration

1. Installez l'intégration : **Intégrations → Installer depuis GitHub**, adresse
   `https://github.com/guim31/gladys-lektrico`.
2. Dans **Adresses IP des appareils**, saisissez l'adresse de chaque borne et compteur, séparées
   par des virgules.
3. Choisissez l'**intervalle de rafraîchissement** (30 secondes par défaut). Une borne répond à
   quatre requêtes par lecture : ne descendez pas en dessous de ce que votre réseau supporte.
4. N'activez **Autoriser les commandes de charge** que si vous voulez piloter la charge depuis
   Gladys (voir plus bas).
5. Choisissez la **langue des noms de fonctionnalités** : les noms sont figés à l'ajout d'un
   appareil.
6. Ouvrez l'onglet **Découverte** et ajoutez vos appareils.

Le bouton **Tester la connexion** indique, pour chaque adresse, le modèle et le numéro de série qui
répondent.

## Commandes de charge

Elles sont **désactivées par défaut**, car une commande, une scène ou un assistant vocal peut
couper la charge d'une voiture dont vous avez besoin le lendemain matin. Une fois **Autoriser les
commandes de charge** activé :

- l'interrupteur **Charge** démarre (`charge.start`) ou arrête (`charge.stop`) la charge ;
  démarrer autorise aussi une borne qui attend un badge RFID ;
- la **Limite de courant** règle le courant dynamique, 0 (pause) ou de 6 à 32 A ; elle n'est pas
  enregistrée dans la borne et peut être remplacée par l'équilibrage de charge d'un compteur
  Lektrico ;
- **Borne verrouillée** verrouille ou déverrouille la borne.

Tant que les commandes sont désactivées, ces fonctionnalités restent visibles mais chaque commande
est refusée avec un message.

## Scènes

Déclencheurs :

- **Lektrico : voiture branchée** : une voiture vient d'être branchée. Variable : le nom de la
  borne.
- **Lektrico : charge terminée** : la voiture a cessé de consommer d'elle-même (pleine, ou sa
  propre limite). Une pause par l'appli, Gladys ou la programmation ne compte pas. Variables :
  énergie chargée en kWh, nom de la borne.

Action **Commande de charge Lektrico** : démarrer ou arrêter la charge, ou charger tout de suite
malgré la programmation réglée dans l'appli Lektrico. Elle demande **Autoriser les commandes de
charge**. La limite de courant et le verrou se règlent par l'action habituelle « Contrôler un
appareil ».

## Tableau de bord

Le widget **Lektrico** affiche un appareil choisi dans ses réglages :

- pour une borne : puissance, énergie de la session et limite de courant (en direct), état, ce qui
  limite le courant et erreurs, puis les boutons **Démarrer**, **Arrêter**,
  **Verrouiller/Déverrouiller** et **Limite de courant**, seulement quand les commandes sont
  autorisées ; le réglage **Masquer** peut les retirer un à un, ainsi que le bloc d'état ;
- pour un compteur : la puissance, et la puissance par phase sur un 3EM.

## Limites

- Développée sans le matériel : les réponses des appareils viennent de la bibliothèque et des
  tests de Home Assistant. Des détails peuvent différer sur votre firmware.
- Pas de découverte automatique : Gladys tourne dans un bac à sable sans mDNS. Saisissez les
  adresses.
- Non pris en charge : mode d'authentification, luminosité des LED, forçage monophasé d'une
  3P22K, mode d'équilibrage de charge, mise à jour du firmware. Utilisez l'appli Lektrico.
- La 1P7K et l'EM sont monophasés : ils ont un seul courant et une seule tension.
- Lektrico ne documente aucune limite de requêtes ; l'intégration lit chaque appareil une fois par
  intervalle.

## Dépannage

- **Pas de réponse** : vérifiez l'adresse, que l'appareil est sur le réseau, et que rien
  n'empêche Gladys de le joindre (Wi-Fi ou VLAN séparé).
- **Ce n'est pas une borne ou un compteur Lektrico** : un autre appareil répond à cette adresse.
- **Commande refusée** : **Autoriser les commandes de charge** est-il activé ? La borne est-elle en
  ligne, et pas en train de mettre à jour son firmware ?
- Journaux détaillés : réglez le `LOG_LEVEL` de l'intégration sur `debug`.

## Crédits

D'après le travail de Lektrico sur la bibliothèque `lektricowifi` (MIT) et l'intégration Home
Assistant `lektrico` (Apache 2.0). Sans lien avec Lektrico.
