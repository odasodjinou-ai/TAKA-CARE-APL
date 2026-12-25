# Terra Vida

Jeu de vie en monde ouvert **multijoueur**, jouable dans le navigateur (ordinateur et mobile) :
voyage dans **197 pays** via leurs aéroports, exerce un **métier**, conduis ou pilote **64 véhicules** (voitures, motos, hélicoptères, avions),
personnalise ton **skin**, fonde ta **famille** et deviens **⭐ Premium** ou **👑 VIP**.

## Lancer le jeu

```bash
npm install
npm start          # http://localhost:3000
npm test           # tests du serveur (économie, paiements, anti-triche, vols, familles)
PAYMENTS_SANDBOX=1 SMS_DEV=1 npm start   # paiements simulés + code SMS affiché à l'écran (développement)
```

Copie `.env.example` en `.env` (ou en variables d'environnement de ton hébergeur) pour la production.

Ouvre plusieurs onglets ou appareils sur la même adresse pour jouer à plusieurs.
Variables : `PORT` (défaut 3000), `DATA_FILE` (défaut `data/db.json`).

## Fonctionnalités

| Domaine | Contenu |
|---|---|
| Monde | Une ville + un aéroport générés pour chaque pays, 6 climats (tempéré, méditerranéen, désert, savane, tropical, neige), relief, mer, végétation, circulation, cycle jour/nuit partagé (1 jour = 24 min) |
| Graphismes | Three.js : ciel physique, ombres douces, tone mapping ACES, reflets, façades éclairées la nuit, lampadaires |
| Voyages | Comptoir de l'aéroport → billet (400 🐚 régional, 1 100 🐚 international) → décollage → **vol en cabine** : place côté hublot, on tourne la tête dans l'avion, l'hôtesse sert un repas, nuages, relief et monuments naturels survolés (Kilimandjaro, Alpes, Himalaya, Grand Canyon, Andes, Uluru, Sahara…), écran de bord avec la carte du vol ; atterrissage anticipé possible |
| Monuments | Deux grandes places par ville avec les monuments emblématiques du pays : Tour Eiffel et Arc de Triomphe (France), Statue de l'Amazone et Porte du Non-Retour (Bénin), Statue de la Liberté, pyramides, Big Ben, Colisée, pagode et torii, Christ Rédempteur, Monument de la Renaissance, basilique, minaret, mausolée de marbre, gratte-ciel record… et, ailleurs, les lieux typiques de la région (place de l'Indépendance, grand marché, cathédrale, grande mosquée) |
| Métiers | Livreur, Chauffeur de taxi (voiture obligatoire), Ambulancier, Policier — missions enchaînées, payées par le serveur |
| Skins | Silhouette homme/femme, barbe, teint, cheveux, haut, pantalon, chapeau (couleurs libres) ; boutique de vêtements (casquette, cowboy, boubou, costume, couronne…) |
| Véhicules | 64 modèles de 11 marques fictives (Japon, Corée, Allemagne, France, Italie, R.-U., USA, Chine, Suède, Bénin, Norvège) : citadines, berlines, breaks, familiales, SUV, tout-terrain (jeeps), pick-up, sportives, supercars, minibus (gbaka), camion, bus, motos (zémidjan), **hélicoptères et avions privés pilotables**. Supercars, hélicoptères et avions se paient en Vida, tout le reste en Cauris. Volant et pédales à l'écran. Carrosserie profilée, vitrage, optiques, jantes à rayons, phares la nuit, boîte auto, frein à main/dérapage, roulis, son moteur synthétisé, compteur |
| Maisons familiales | Quartier résidentiel dans chaque pays (avenue à l'ouest de la ville) : 14 terrains — Maison 15 000 🐚, Villa avec garage 40 000 🐚, Villa de luxe avec piscine 120 000 🐚. Achat par le chef avec la **cagnotte familiale** (alimentée par tous les membres), 2 maisons max par famille, revente à 60 %. Plaque au nom de la famille, couleurs des murs et du toit au choix, apparition à la maison et bouton « 🏠 Rentrer » |
| Maison connectée | **Garage** selon la taille (abri 1 place, villa 2, luxe 3) : garer, sortir, emprunter le véhicule d'un membre (retour automatique en descendant). **Caméras de surveillance** (2 / 4 / 6) en direct sur le **téléphone** (touche T) avec journal des passages. **Appareils** : lumières, porte du garage motorisée, alarme (sirène + alerte de la famille en cas d'intrusion), musique, éclairage de piscine — pilotables à distance par le téléphone ou sur place par les **interrupteurs physiques** (touche E) |
| Monnaies | **Cauris 🐚** (argent du jeu, gagné par les métiers) et **Vida Ʋ** (monnaie de l'application, achetée en argent réel) |
| Paiements | MTN MoMo, Moov Money, Celtiis Cash, Wave, Orange Money, PayPal/carte ; reçu numéroté imprimable pour chaque paiement, historique |
| Premium ⭐ | 3 mois : 1 000 FCFA (100 Ʋ) la 1re fois, 1 600 FCFA (160 Ʋ) ensuite ; badge doré, +50 % de salaire, −30 % sur les vols, véhicules exclusifs |
| Pass VIP 👑 | 30 jours : 1 500 FCFA (150 Ʋ) ; −25 % sur tous les véhicules payés en Cauris, badge 👑 |
| Passants | Des habitants aux tenues variées marchent sur les trottoirs |
| Police | Agents en gilet haute visibilité qui règlent la circulation aux carrefours ou patrouillent à pied, voitures de patrouille avec gyrophares rouge/bleu |
| Nuit | Lampadaires qui éclairent vraiment la rue autour du joueur, halos lumineux, fenêtres des immeubles largement allumées, nuit plus lisible |
| Familles | Création, invitations, chat familial, virements entre membres, transmission du rôle de chef |
| Serveurs | 5 salons indépendants (40 joueurs max), chat, joueurs visibles seulement dans le même pays |

Commandes : ZQSD/WASD/flèches, souris pour la caméra, Maj courir, Espace sauter (frein à main en voiture),
**E** interagir, **V** véhicule, **B** klaxon, **M** son, **P** Vida/Premium, **C** garde-robe, **G** famille,
**T** téléphone, **H** aide, Entrée chat. Sur mobile : joystick + boutons.

## Mettre le jeu en ligne

Un seul serveur Node sert tout : le **site** (`/`), le **jeu** (`/jouer/`), le **multijoueur**
(WebSocket `/ws`), les paiements et les reçus. `/api/status` donne le nombre de joueurs en ligne.

### Render (le plus simple)
1. Fusionner la pull request dans `main` (Render lit `render.yaml` sur la branche par défaut).
2. Sur [render.com](https://render.com) : *New* → *Blueprint* → choisir ce dépôt GitHub → *Apply*.
   Ou ouvrir directement : `https://render.com/deploy?repo=https://github.com/odasodjinou-ai/TAKA-CARE-APL`
3. Après quelques minutes, le jeu est en ligne sur `https://terra-vida-xxxx.onrender.com`.

`render.yaml` démarre en **mode démonstration** (paiements simulés, code SMS affiché à l'écran),
annoncé aux joueurs sur le site et dans le jeu. L'offre gratuite se met en veille sans visite
(premier chargement lent) et **efface les données à chaque redémarrage** : pour garder les comptes,
passer à une offre payante avec un disque (voir les commentaires de `render.yaml`).

### Autres hébergeurs (Railway, Fly.io, VPS…)
Le `Dockerfile` fournit une image prête : montez un volume persistant sur `/data`, exposez le port
`PORT` (3000 par défaut) et définissez `PUBLIC_URL` (adresse publique en HTTPS) et `TRUST_PROXY=1`
derrière un proxy. L'image démarre en `NODE_ENV=production` : le mode démo y est désactivé.

## Connexion par téléphone (code SMS)

- **Nouveau joueur** : numéro → code à 6 chiffres reçu par SMS → pseudo + pays.
- **Joueur existant** : le même numéro ouvre le même compte sur n'importe quel appareil (5 appareils max,
  bouton « Déconnecter mes autres appareils »).
- **Mode invité** toujours possible ; l'invité peut lier son numéro plus tard depuis *Mon compte*
  (clic sur le cadre en haut à gauche) sans rien perdre. **Le numéro est obligatoire pour acheter des Vida.**
- Sécurité : code tiré aléatoirement (générateur cryptographique), seule une empreinte HMAC est gardée,
  expiration 5 min, 5 essais max, 60 s entre deux envois, 5 SMS/heure par numéro et 15/heure par IP
  (protège aussi ta facture SMS). Le numéro n'est jamais montré aux autres joueurs (affiché masqué).

### Fournisseur SMS — coûts constatés pour le Bénin (nov. 2026)
| Fournisseur | Prix indicatif par SMS | Remarque |
|---|---|---|
| Opérateurs locaux / agrégateurs (MTN, Moov, Celtiis) | ~10 à 15 FCFA | le moins cher, mais contrat local à négocier |
| Africa's Talking | sur devis | branché ici, présent en Afrique de l'Ouest |
| Plivo | ~0,22 à 0,27 $ | |
| Twilio | ~0,30 $ | branché ici, le plus simple à démarrer, le plus cher |

Pour réduire les coûts à grande échelle, un agrégateur local s'ajoute facilement dans
`server/auth/sms.js` (une fonction `send(numéro, message)`).

## Modération du chat

- **Filtre d'insultes** côté serveur (impossible à contourner depuis le navigateur), français et anglais :
  résiste aux accents, chiffres (`c0nn4rd`), lettres répétées (`connnnard`) ou séparées (`c o n n a r d`),
  sans toucher aux mots innocents (`conduire`, `en retard`, `violon`, `Mongolie`…). Les mots fautifs sont
  remplacés par `***`, les phrases haineuses entièrement masquées.
- **Sanctions automatiques** : 3 points d'avertissement en 30 min → silence de **5 min**, puis **30 min**, puis
  **24 h** pour les récidivistes. Racisme, homophobie et menaces comptent double.
- **🚩 Signaler** un message (le texte original est conservé dans `data/db.json` → `reports` pour une revue
  humaine) ; 3 joueurs différents qui signalent la même personne déclenchent un avertissement.
- **🚫 Bloquer** un joueur : ses messages disparaissent pour toi (liste gérable dans *Mon compte*).
- **Pseudos et noms de famille** injurieux refusés.

### Écran d'administration 🛡️
Réservé aux numéros listés dans `ADMIN_PHONES` (l'administrateur se connecte avec son numéro et le code
SMS ; aucun mot de passe supplémentaire, droits revérifiés par le serveur à chaque action).
- **À traiter** : signalements regroupés par joueur, triés par nombre de joueurs différents qui l'ont signalé ;
  pastille sur le bouton et alerte en direct à chaque nouveau signalement.
- **Dossier joueur** : messages signalés et récents, historique des sanctions, numéro masqué.
- **Actions** (motif obligatoire, montré au joueur) : avertir, silence 1 h / 24 h / 7 j / 30 j, bannir 24 h /
  7 j / 30 j / définitivement (expulsion immédiate, reconnexion refusée), classer sans suite, lever
  silence ou bannissement. Un administrateur ne peut pas sanctionner un autre administrateur.
- **Joueurs** : recherche par pseudo pour agir sans signalement. **Journal** : qui a fait quoi, quand, pourquoi.

Les listes de mots sont dans `server/moderation.js` (catégories gravité 1 et 2, plus une liste
d'exceptions). Tu peux y ajouter des insultes en fon, yoruba, dendi… : ajoute-les, relance `npm test`
(la suite vérifie l'absence de faux positifs sur des phrases courantes).

## Paiements (Vida)

### Comment ça marche
1. Le joueur choisit un pack et un moyen de paiement dans **💎 Vida**.
2. Le serveur crée une commande et redirige vers la page sécurisée du prestataire.
3. Au retour (et via le webhook du prestataire), le serveur **revérifie le statut auprès de l'API du
   prestataire** avec sa clé secrète, contrôle que le montant correspond au pack, puis crédite les Vida
   **une seule fois** (protection contre les doubles crédits et les montants falsifiés).
4. Un **reçu numéroté** (`TV-2026-000001`) est généré, imprimable/PDF, consultable dans l'onglet *Reçus*.

Webhooks à déclarer chez chaque prestataire : `PUBLIC_URL/pay/webhook/fedapay`, `/pay/webhook/wave`,
`/pay/webhook/cinetpay`, `/pay/webhook/paypal`.

### Quel prestataire pour quel moyen ? (meilleurs tarifs constatés, nov. 2026)
Le serveur choisit automatiquement le prestataire actif **le moins cher** pour chaque moyen (`ROUTING`
dans `server/payments/providers.js`).

| Moyen | Prestataire recommandé | Commission publique | Remarque |
|---|---|---|---|
| MTN MoMo, Moov Money, Celtiis Cash (Bénin) | **FedaPay** | ~1,8 %, sans abonnement | seul à couvrir clairement Celtiis Cash |
| Wave | **Wave Checkout** (direct) | ~1 % | moins cher que via un agrégateur (~2,5 %) ; Sénégal/Côte d'Ivoire |
| Orange Money (+ secours MTN/Moov/Wave) | **CinetPay** | ~1,5 à 3,5 % selon pays | multi-pays d'Afrique de l'Ouest et centrale |
| PayPal / carte | **PayPal** | ~3,4 à 5,4 % + frais fixe | ⚠️ un compte PayPal **béninois** ne peut en principe pas recevoir de paiements : il faut une entité dans un pays éligible |

Ces taux viennent des grilles publiques et de comparatifs ; ils changent souvent et se négocient selon le
volume. **Demande un devis écrit** à chaque prestataire avant de fixer les prix. KKiaPay (Bénin) est une
alternative à FedaPay (1 à 1,5 % annoncés) mais son intégration se fait par widget ; elle n'est pas
branchée ici.

### À faire avant d'encaisser de l'argent réel
- Créer les comptes marchands (KYC : pièce d'identité, RCCM/IFU pour une entreprise au Bénin).
- Tester chaque prestataire en mode *sandbox*, puis passer en `live`.
- Publier des **CGV** (prix TTC, livraison immédiate des Vida, politique de remboursement), des mentions
  légales et une politique de confidentialité ; renseigner `MERCHANT_*` pour les reçus.
- **Mineurs** : prévoir l'accord parental pour les achats.
- Fiscalité : vérifier TVA et déclaration des ventes de biens numériques avec un comptable.
- Héberger en **HTTPS** (obligatoire pour les retours de paiement).

## Architecture

```
server/   index.js (HTTP + WebSocket + routes /pay et /receipt) · game.js (règles) · store.js (persistance)
server/moderation.js   filtre d'insultes, sanctions · admin.js (écran de modération)
server/auth/   otp.js (codes à usage unique) · sms.js (Africa's Talking, Twilio, mode dev)
server/payments/   providers.js (FedaPay, Wave, CinetPay, PayPal, simulation) · service.js (commandes) · pages.js (reçus)
shared/   countries.js · layout.js (carte déterministe) · houses.js (terrains et maisons) · catalog.js (économie) · vehicles.js (catalogue)
public/   index.html · css/ · js/ (main, world, character, vehicles, driving, audio, ui, net)
```

- **Le serveur fait autorité** sur l'argent, les achats, les missions, les vols et les familles ;
  le client ne fait que demander. Validations : distance au lieu, durée minimale de mission,
  vitesse maximale (anti-téléportation), objets possédés, limitation de débit, textes nettoyés.
- `shared/layout.js` est exécuté **à l'identique** côté client et serveur : même carte sans transfert de données.
- Comptes sans mot de passe : un jeton aléatoire stocké dans le navigateur (haché côté serveur).
- Marques de véhicules **fictives** : utiliser de vraies marques (noms, logos, formes) exige une licence.

## Limites actuelles / suite

- Persistance en fichier JSON → passer à PostgreSQL/Redis au-delà de quelques centaines de joueurs.
- Un seul processus Node : pour beaucoup de joueurs, un processus par salon derrière un répartiteur.
- Véhicules et personnages procéduraux : pour un rendu photo-réaliste, importer des modèles glTF
  (achetés ou sous licence CC0) — le code de conduite et le catalogue restent les mêmes.
- Pistes : maisons à acheter, banque/salaire, PNJ piétons, voix, comptes avec mot de passe/OAuth, modération du chat.
