# Journal des modifications

Récapitulatif de tout ce qui a été corrigé et ajouté depuis la version initiale
du dossier `Code` (commit `2f04b22`, `code.gs` 290 lignes + `index.html` 2015 lignes).
État actuel : `code.gs` 2 243 lignes, `index.html` 6 960 lignes, `portfolio.html` 2 401 lignes,
plus un dossier `Template`.

Les fonctions et la logique de fonctionnement d'origine ont été conservées — voir
la section « Ce qui n'a pas changé » en fin de document.

Le document couvre les deux séries de modifications : la reprise initiale, puis les
retours qui ont suivi (débordement des libellés, rafraîchissement automatique,
correction du FTE), puis l'édition complète depuis le Gantt et trois fonctionnalités
d'analyse. Les ajouts de la seconde série sont signalés par **[v2]**, ceux de la
troisième par **[v3]**, ceux de la quatrième par **[v4]**, ceux de la cinquième
par **[v5]** (section 7 : les tracks deviennent automatiques, et le portfolio
gagne ses vues, ses filtres et ses jeux de plans enregistrés), ceux de la sixième par
**[v6]** (section 8 : les correctifs issus de l'audit des erreurs d'utilisation), ceux
de la septième par **[v7]** (section 9 : la capacité en heures et la barre de suivi du
pointage, dans le planner et le portfolio), ceux de la huitième par **[v8]** (section 10 :
l'enchaînement des livrables).

---

## 1. Bugs corrigés

### 1.1 Corruption silencieuse des dates (le plus grave)

- **Décalage d'un jour à chaque écriture dans la feuille.** Les dates étaient
  réécrites via `toISOString()` (11 occurrences), qui convertit minuit *local* en
  UTC. Dans tout fuseau UTC+, chaque tâche ou gate déplacée était enregistrée
  **un jour trop tôt**, sans aucun message d'erreur.
  Reproduit sur le code d'origine : à Paris, déplacer une tâche commençant le
  2026-01-01 écrivait `2025-12-31` dans la feuille.
  → Toute l'arithmétique de dates passe désormais par des numéros de jour UTC, et
  les chaînes ISO sont construites à la main. Vérifié stable en UTC, Europe/Paris,
  America/Los_Angeles et Pacific/Kiritimati.

- **Dates écrites en texte.** `shiftAllDates`, `updateTaskDates`, `updateGateDate`
  et `updateTaskDetails` écrivaient des chaînes `"2026-01-05"` dans des cellules
  date, dégradant leur format.
  → De véritables objets `Date` sont écrits, la cellule conserve son format et se
  relit correctement.

### 1.2 Plantages

- **`fetchDataViaGViz()` n'existait pas.** La fonction était appelée à deux
  endroits (`index.html` lignes 1285 et 1292) en cas d'échec du backend, mais
  **n'était définie nulle part** → `ReferenceError`. Tout incident Apps Script sur
  une feuille connectée cassait l'application au lieu de basculer sur le secours.
  → Réellement implémentée : lecture directe de la feuille via l'endpoint GViz
  (JSONP, donc sans problème CORS), en lecture seule et signalée comme telle.

- **`getPlannerData` plantait sur les feuilles étroites.** `getRange(1, 1, 1, 12)`
  avec `planLastCol = Math.max(12, …)` levait une exception sur toute feuille de
  moins de 12 colonnes.
  → Toutes les lectures sont bornées aux dimensions réelles de l'onglet
  (`readBlock_`). Testé sur une feuille de 8 colonnes.

- **`doGet` chargeait `'Index'`** alors que le fichier du projet s'appelle `index`
  (`createHtmlOutputFromFile` est sensible à la casse).
  → Les trois orthographes sont essayées, avec un message clair si aucune n'existe.

- **Les nombres étaient lus comme des timestamps.** Dans `parseDateVal`, un
  `typeof val === 'number'` faisait `new Date(val)`, interprétant le numéro de
  série Sheets (~46000) comme des millisecondes → toute date numérique devenait
  janvier 1970.
  → Les numéros de série (base 1899-12-30), les objets `Date`, l'ISO, le
  `jj/mm/aaaa` et le `mm/jj/aaaa` sont gérés ; les dates impossibles (31/02) sont
  rejetées au lieu de basculer sur mars.

- **`onError` était défini deux fois** (lignes 1222 et 1300) : la première
  définition était écrasée en silence.
  → Une seule définition.

### 1.3 Sécurité et robustesse

- **Injection HTML.** Titres, unités, commentaires et noms de gates partaient
  directement dans `innerHTML` sans échappement (aucune fonction d'échappement
  dans le fichier d'origine).
  → `escapeHtml` appliqué systématiquement (30 points d'appel). Vérifié : un titre
  `<b>item</b>` s'affiche littéralement et n'est pas interprété.

- **`localStorage` non protégé.** Deux appels directs, zéro `try`/`catch` dans tout
  le fichier : une iframe sandboxée ou une fenêtre privée faisait échouer le
  démarrage.
  → Tous les accès sont encapsulés ; l'application démarre normalement sans
  stockage, seules les préférences ne persistent pas.

- **Écritures non validées.** `updateTaskDates`, `updateGateDate` et
  `updateTaskDetails` écrivaient à l'indice de ligne reçu sans contrôle.
  → Le numéro de ligne est validé et la ligne d'en-tête est refusée.

- **[v4] Le double-clic a cessé d'ouvrir l'éditeur dès que le clic simple est devenu
  sélectionnant.** Repeindre la sélection re-fabriquait toutes les barres, donc
  l'élément disparaissait entre les deux clics d'un double-clic et le second atterrissait
  sur une barre neuve. La sélection se contente maintenant de basculer une classe CSS sur
  place. Trouvé en testant, et c'est aussi ce qui m'a évité de « corriger » un index de
  baseline qui n'avait rien : l'éditeur ne s'ouvrait simplement pas.

- **[v3] Une barre étroite ne pouvait pas être déplacée.** Sous environ 16 px, les
  deux poignées de redimensionnement occupaient toute la largeur : impossible de
  l'attraper pour la déplacer, donc impossible de changer sa track. Les poignées se
  réduisent maintenant avec la barre et disparaissent en dessous de 16 px, la barre
  entière devenant alors une zone de déplacement.
- **[v3] Le double-clic sur une barre ouvrait l'éditeur en mode création.** Le
  `pointer-events: none` posé dès l'appui — nécessaire pour identifier la ligne
  survolée pendant un déplacement — faisait atterrir le second clic sur la ligne au
  lieu de la barre. Un appui ne devient un déplacement qu'au-delà de 4 px, ce qui
  rétablit le double-clic et évite aussi qu'un clic un peu tremblant décale un
  livrable d'une journée.

- **[v3] Un livrable déplacé revenait à sa track d'origine — trois causes
  distinctes, toutes corrigées.**
  1. *Une lecture périmée écrasait la modification.* Avec le rafraîchissement
     automatique, un sondage parti **avant** le déplacement livrait sa réponse
     **après** : elle décrivait la feuille d'avant l'édition, et l'appliquer
     ramenait le livrable à son ancienne track — alors que la feuille, elle,
     contenait bien la nouvelle. Chaque écriture incrémente désormais un compteur ;
     un sondage note sa valeur au départ et jette sa réponse si elle a changé
     entre-temps, puis relance aussitôt une lecture à jour.
  2. *Une écriture refusée laissait l'écran mentir.* Si la feuille refusait
     l'enregistrement — cas courant en « execute as user accessing » avec un
     utilisateur en lecture seule — le graphique continuait d'afficher le
     déplacement, que le rechargement suivant annulait sans explication. Un refus
     annule maintenant la modification à l'écran, retire l'entrée d'annulation
     correspondante et affiche la raison renvoyée par Google.
  3. *Une track explicite pouvait être purement ignorée.* `ref`, `reference` et
     `id` figuraient parmi les synonymes de la colonne *track* : un en-tête
     « Ref » ou « ID » en colonne A détournait la colonne track vers A. Un
     `TRK-1` écrit en colonne C n'était alors jamais lu, et un déplacement
     écrivait la nouvelle track **par-dessus la référence**. Les deux colonnes ont
     désormais des synonymes disjoints, et la résolution ne dépend plus de l'ordre
     des en-têtes.

  La règle est maintenant explicite et vérifiée : **une track écrite dans la
  feuille prime toujours** ; seul un livrable qui n'en a pas s'en voit dériver une,
  depuis sa référence puis, à défaut, depuis sa position de ligne.

- **[v2] Les filtres d'unités se réarmaient tout seuls.** Décocher toutes les
  unités puis rafraîchir les recochait toutes : la sélection vide était
  indistinguable d'une absence de préférence enregistrée. Bug sans conséquence
  tant que le rafraîchissement était manuel, mais il serait devenu visible
  toutes les 5 secondes avec le rafraîchissement automatique.
  → Une sélection vide est désormais respectée ; seule une liste enregistrée ne
  correspondant à aucune unité de la feuille (changement de feuille) retombe sur
  « tout sélectionner ».

### 1.4 Cosmétique

- **Classes Tailwind invalides.** `shadow-xs` (7×) et `rounded-xs` (4×) sont des
  noms Tailwind v4 alors que la page charge le CDN v3 : elles n'avaient aucun effet.
  → Remplacées par `shadow-sm` / `rounded-sm`.

---

### 1.5 Correction de convention

- **[v2] 1 FTE vaut 1580 h/an, et non 1560.** Valeur corrigée dans le calcul de
  la courbe FTE mensuelle, les totaux par stage, les infobulles, le panneau de
  synthèse, la légende, l'export CSV, ainsi que dans le classeur de référence et
  sa documentation. Le mois de référence passe de 130 h à 131,7 h.

---

## 2. Backend (`Code/code.gs`)

- **Colonnes résolues par libellé d'en-tête**, avec les positions actuelles en
  repli (`COLUMN_ALIASES`). Auparavant seules `currency` et `unit` étaient
  détectées ; déplacer une autre colonne faisait lire silencieusement la mauvaise
  cellule. Les libellés français sont reconnus (Titre, Étape, Montant, Début, Fin,
  Devise, Département…).
- **Montants tolérants** : `1 234,50`, `1,234.50`, `€ 1234` sont interprétés
  correctement (`toNumber_`), au lieu d'un `parseFloat` qui renvoyait 0.
- **Dates inversées permutées** au lieu d'être ignorées : une fin antérieure au
  début est une faute de saisie, pas une raison de supprimer la ligne.
- **Lignes ignorées comptées et remontées** (`skippedRows`), affichées au
  chargement — auparavant elles disparaissaient sans trace.
- **Identifiants de tâche stables** : `'task_' + rowNum` au lieu de
  `'task_' + rowNum + '_' + Math.random()`, qui changeait à chaque rechargement et
  rendait impossible tout suivi par identité (c'est ce qui permet l'annulation).
- **Unités triées**, `Unassigned` en dernier.
- **Messages d'erreur explicites** indiquant quoi corriger dans la feuille.

## 3. Interface (`Code/index.html`)

Nouveautés (toutes absentes de la version d'origine) :

- **Annulation / rétablissement** (`Ctrl+Z` / `Ctrl+Maj+Z`) sur toutes les
  modifications de dates, y compris le décalage global.
- **Éditeur de livrable** au double-clic, branché sur `updateTaskDetails` — une
  fonction backend qui existait mais **n'était jamais appelée** depuis l'interface.
  Validation des saisies (titre et track obligatoires, fin ≥ début).
- **Glissement aimanté au jour**, avec les dates affichées en direct pendant le
  déplacement.
- **Recherche** dans les titres, tracks, stages, unités et commentaires.
- **Stages repliables** en cliquant sur leur bandeau.
- **Repère « aujourd'hui »** et raccourci pour s'y rendre.
- **Zoom** : préréglages année/trimestre/mois, ajustement à la fenêtre,
  `Ctrl`+molette, et conservation de la date centrale pendant le zoom.
- **Export CSV** de la matrice de synthèse.
- **Libellés de track** au survol d'une ligne (l'origine n'affichait aucun nom de
  ligne — un `#sidebar` était déclaré en CSS mais masqué et sans contenu).
- **Écran vide explicite** quand aucun livrable ne correspond aux filtres.
- **Préférences persistées** : zoom, filtres d'unités, mode lecture seule,
  affichage des 0-Mh.
- **Rendu groupé par frame** (`requestAnimationFrame`) au lieu d'un rendu
  synchrone à chaque événement.
- **Détection de collisions** en balayage trié plutôt qu'en double boucle
  re-filtrant la liste complète pour chaque track.
- **Repli GViz** en lecture seule si le backend est injoignable, avec message clair
  et écriture désactivée.

Ajouts de la seconde série :

- **[v2] Les libellés trop longs débordent au lieu d'être coupés.** La largeur
  d'une barre code sa durée : elle ne peut donc pas s'élargir pour accueillir son
  texte. Le libellé est mesuré avant l'affichage ; s'il tient dans la barre il y
  reste, sinon il est posé à côté, dans une pastille lisible sur le fond. Le côté
  est choisi en fonction de la place réellement libre : à droite par défaut, à
  gauche quand la droite est occupée par la barre suivante de la même track ou
  qu'elle sortirait du canevas. Un libellé ne recouvre jamais la barre qu'il
  décrit. Sur une track dense où aucun côté ne suffit, survoler la barre fait
  passer son libellé au premier plan.
- **[v2] Rafraîchissement automatique** réglable (2, 5, 10, 30 ou 60 secondes),
  désactivé par défaut. Chaîne de `setTimeout` plutôt qu'un `setInterval` : la
  requête suivante n'est armée qu'au retour de la précédente, donc les appels ne
  s'empilent jamais. Un sondage est reporté pendant un glissement, pendant qu'une
  boîte de dialogue est ouverte, pendant l'écriture d'une modification et quand
  l'onglet est en arrière-plan. Surtout, la feuille reçue est comparée à celle
  affichée avant tout redessin : si rien n'a bougé, rien n'est redessiné — c'est
  ce qui rend une cadence de 5 secondes utilisable sans scintillement. L'historique
  d'annulation survit aux sondages.
- **[v2] Horodatage du dernier rafraîchissement** dans la barre d'état.
- **[v2] Export CSV du plan** : les livrables actuellement affichés, avec durée,
  effort, densité et équivalent FTE.

### Édition complète depuis le Gantt **[v3]**

- **Changement de track au glisser-déposer.** Une barre se déplace désormais aussi
  verticalement : la ligne survolée est mise en évidence, l'indicateur annonce la
  track cible, et la durée est conservée. Le stage de la track d'arrivée s'applique,
  puisqu'une track vit sous un seul stage — le dire explicitement vaut mieux que de
  laisser un stage qui ne correspond plus.
- **Création** par le bouton « ＋ New », par la touche `N`, ou par un double-clic sur
  un emplacement libre d'une track : le livrable est pré-rempli sur cette track et
  au jour cliqué. La ligne est ajoutée en bas de l'onglet `plan`, et c'est la feuille
  qui décide du numéro de ligne, lequel devient l'identité du livrable.
- **Suppression douce.** « Remove from chart » ne vide que les deux cellules de date
  (elles passent à `N/A`). La ligne, son titre et son montant restent dans la
  feuille, rien n'est perdu, et aucun numéro de ligne ne se décale sous les sessions
  ouvertes des autres. Annulable, et réversible en remettant des dates.
- **Montant, devise et unité éditables** dans l'éditeur, en plus du titre, de la
  track, du stage, des dates et du commentaire. Un sélecteur propose les tracks
  existantes pour déplacer sans risque de faute de frappe.
- Côté backend : `updateTaskFields` (écriture d'un jeu de champs quelconque en une
  seule plage), `addTask`, `deleteTask` et `updateTaskDatesBatch`. `updateTaskDetails`
  est conservée et devient une façade sur `updateTaskFields`.

### Gestion des tracks **[v4]**

- Nouvel onglet **`tracks`** : identifiant, libellé, ordre, stage. Une track cesse
  d'être « la chaîne que des lignes du plan ont en commun » pour devenir un objet
  avec sa propre identité et sa propre position.
- **L'ordre des lignes du graphique vient de cet onglet.** Les valeurs sont espacées
  de dix, ce qui permet d'en intercaler une entre deux sans renuméroter quoi que ce
  soit — et c'est précisément ce qui permet à la baseline de continuer à désigner les
  mêmes tracks qu'au moment de sa capture.
- **Insertion au glisser-déposer** : lâcher une barre sur la couture entre deux lignes
  crée une track à cet endroit (ordre = milieu des deux voisines) et y place le
  livrable. Un repère pointillé apparaît pendant le glissement.
- Une track déclarée mais sans livrable n'est pas dessinée ; une track utilisée par le
  plan mais absente de l'onglet est dessinée après les autres. Supprimer l'onglet
  ramène au comportement précédent.

### Déplacement groupé **[v4]**

- **Multi-sélection** : clic pour sélectionner, Ctrl/Cmd+clic pour ajouter ou retirer,
  Maj+clic pour étendre sur une plage, `Ctrl+A` pour tout prendre, `Échap` pour vider.
- Glisser n'importe quelle barre sélectionnée **décale tout le bloc du même nombre de
  jours**, en conservant les écarts internes, en **une seule écriture groupée** et une
  seule annulation. Seule la barre réellement saisie peut changer de track, pour que le
  bloc garde sa forme.

### Charge consommée **[v4]**

- Nouvelle colonne **`Consumed`** dans l'onglet plan : le cumul des heures réellement
  passées sur chaque livrable.
- La barre se **remplit proportionnellement au plan** ; au-delà de 100 % le remplissage
  passe au rouge sombre. L'infobulle chiffre le pourcentage.
- Boîte de **pointage** (bouton ⏱ Book ou touche `B`) : liste les livrables en cours ou
  terminés, signale ceux qui sont finis sans être soldés, et permet de tout confirmer
  d'un coup. Seules les lignes modifiées sont écrites, et un refus de la feuille annule
  la saisie à l'écran.

### Baseline incrémentale **[v4]**

- Un bouton **« Add to baseline »** dans l'éditeur fige **ce seul livrable** à ses dates
  du jour. Les entrées déjà capturées ne bougent pas.
- C'était le point important : recapturer toute la baseline adopterait silencieusement
  tous les glissements survenus depuis, ce qui est l'inverse de ce à quoi sert une
  référence. Un livrable créé en cours de route rejoint donc l'engagement à ses propres
  conditions.
- Le bouton indique « Already in baseline » et se désactive pour un livrable déjà figé.

### Page globale, lecture seule **[v4]**

- Nouvelle page **`portfolio.html`**, servie par le même projet Apps Script sous
  `?page=portfolio`, accessible depuis le menu Affichage du planificateur.
- **Registre de plans** partagé (stocké dans les propriétés du script, donc commun à
  tous ceux qui ouvrent l'application) : une ligne par plan de dev, avec sa feuille, sa
  **personne** et son **sujet**.
- **Arborescence sujet → personne → stages → tracks**, chaque niveau repliable, avec
  ses totaux (heures, FTE-an, budget, pourcentage pointé, nombre de livrables).
  Plusieurs personnes peuvent travailler sous le même sujet.
- **Vue compacte** au choix : les lignes passent de 26 à 14 px et les libellés
  disparaissent, pour tenir plusieurs projets sur un écran.
- Bandeau de synthèse (plans, personnes, livrables, effort, pointé, pic de charge),
  recherche transverse, bande trimestrielle, repère « aujourd'hui », gates.
- **Rien n'y est éditable**, sauf le registre lui-même. Un plan illisible — renommé,
  déplacé, ou simplement pas partagé avec le lecteur — affiche son erreur à sa place
  dans l'arbre au lieu de faire tomber la page.
- Note de méthode : le pic de charge y est sommé **tous plans confondus**, ce qui est
  légitime parce que la page répond à « combien de travail est engagé », pas à « ai-je
  les gens » — cette question reste par unité, dans la vue Capacity de chaque plan.

### Capacité et surcharge **[v3]**

- Nouvel onglet optionnel **`capacity`** : l'effectif réel de chaque unité, exprimé
  en périodes plutôt qu'en grille mensuelle — une montée en charge tient en une ligne
  au lieu de douze. Les lignes d'une même unité s'additionnent.
- Nouvelle vue **Capacity** : matrice unité × mois, chaque cellule affichant la
  demande sur la capacité, colorée selon le taux de charge, avec le déficit chiffré
  en FTE et en Mh.
- Le bandeau mensuel signale en rouge les mois non tenables, et l'infobulle nomme les
  unités en déficit.
- **Le déficit se calcule par unité et ne se compense jamais entre unités.** Une
  personne disponible aux Achats ne remplace pas un ingénieur manquant au Logiciel :
  les déficits se somment au lieu de s'annuler. Un mois est en surcharge dès qu'une
  unité est courte, même si le programme s'équilibre une fois toutes les unités
  additionnées. Pour la même raison, la courbe mensuelle n'affiche que la demande :
  une ligne de plafond globale sous-entendrait une interchangeabilité inexistante.
- Seuls les livrables en Mh créent de la demande ; une ligne en EUR achète un
  résultat, elle n'occupe personne.

### Référence et dérive **[v3]**

- Nouvel onglet **`baseline`**, écrit par l'outil : « Capture baseline » fige les
  dates et les montants du jour.
- Chaque barre ayant bougé affiche ensuite un **fantôme creux** à sa position de
  référence, rouge si elle a glissé, vert si elle a avancé.
- Nouvelle vue **Drift** : nombre de livrables déplacés, restés au plan, plus grand
  glissement, delta d'effort, puis le détail ligne par ligne avec l'écart en jours
  sur le début, la fin, la durée et le montant. Signale aussi les livrables ajoutés
  depuis la référence et ceux qui ont quitté le graphique.

### Résolution des collisions **[v3]**

- Le badge de collisions ouvre un **aperçu** : cascade vers l'avant uniquement, qui
  décale ce qui chevauche en conservant chaque durée. Rien ne recule, donc la
  proposition ne peut pas inventer de la capacité qui n'existait pas.
- L'aperçu liste chaque déplacement avec son ampleur et le report final de chaque
  track, avant toute écriture.
- L'application se fait en **une seule écriture groupée** et s'annule en un seul
  `Ctrl+Z`.

## 4. Template (nouveau dossier `Template/`)

- `timeliner-planner-template.xlsx` : classeur de référence avec les cinq onglets
  lus par l'outil, un programme d'exemple 2026-2027 (26 lignes, 5 stages,
  19 tracks, 7 unités, 12 gates), en-têtes figés, listes déroulantes et mise en
  forme conditionnelle. Un onglet `README` reprend le schéma et un bloc de contrôle
  recalculé par formules.
- `Template/README.md` : documentation du schéma, lisible sur GitHub (le `.xlsx`
  étant binaire).
- `Template/build_template.py` : régénère le classeur, pour que les évolutions du
  format restent relisibles en diff.
- `README.md` racine : structure du dépôt et procédure d'installation.

---

## 5. Ce qui n'a pas changé

Conformément à la demande initiale, toutes les fonctions et la logique de
fonctionnement d'origine sont conservées :

- Les 9 fonctions backend publiques : `doGet`, `getSpreadsheet`, `getPlannerData`,
  `shiftAllDates`, `updateGateDate`, `updateTaskDetails`, `updateTaskDates`,
  `parseDateVal`, `formatDateISO`.
- Les noms d'onglets et la disposition des colonnes.
- Le regroupement par stage, une track par ligne de graphique, le stage d'une track
  défini par son premier livrable. **[v5]** La track est désormais déduite de la `Ref`
  quand la colonne est vide — la règle elle-même n'a pas bougé : une valeur explicite
  l'emporte toujours.
- La règle de collision, la coloration par densité de Mh/jour, les trois types de
  gates et leurs couleurs.
- La répartition uniforme de l'effort sur les jours et la courbe FTE mensuelle
  (seule la valeur du FTE a changé, voir 1.5).
- Les trois modes de la synthèse (par unité, par stage, détaillé) et le tableau des
  postes monétaires.
- La molette temporelle par glissement sur l'en-tête, le mode lecture seule, le
  mode démo.

---

## 6. Vérification

Ce qui a été testé :

- **[v2] Rafraîchissement automatique** : cadence tenue, **zéro redessin quand la
  feuille n'a pas changé**, prise en compte d'un changement réel, report effectif
  du sondage pendant un glissement (souris maintenue enfoncée sur une barre),
  pendant l'ouverture d'une boîte de dialogue et en onglet caché, reprise après
  levée des garde-fous, survie de l'historique d'annulation, et arrêt complet une
  fois désactivé.
- **[v2] Débordement des libellés** : mesures à quatre niveaux de zoom, en lecture
  seule et en mode éditable, vérification qu'aucun libellé interne n'est tronqué,
  qu'aucun libellé ne recouvre la barre qu'il décrit, et que le repli à gauche ne
  s'active que lorsqu'il tient réellement.
- **[v2] Exports CSV** : téléchargements réellement capturés dans le navigateur,
  en-têtes et totaux contrôlés, respect des filtres actifs, et vérification que la
  colonne FTE utilise bien 1580.
- **[v3] 22 tests backend supplémentaires** : écriture de champs multiples en une
  plage, champs omis laissés intacts, montants au format européen, ajout et refus
  d'un ajout sans dates, suppression douce réversible, écriture groupée, lecture de
  la capacité (lignes invalides écartées, intervalles cumulés), capture et relecture
  de la référence, et non-contamination de la référence par les modifications
  ultérieures.
- **[v4] 29 tests backend supplémentaires** : lecture et écriture du consommé (y compris
  les décimales à la française), onglet `tracks` imposant l'ordre, track déclarée mais
  vide, track utilisée mais non déclarée, insertion par ordre intercalé, stage déclaré
  primant sur celui du premier livrable, baseline incrémentale n'adoptant pas les
  glissements, refus d'y ajouter une ligne sans dates, registre de plans, agrégation du
  portefeuille, et plan illisible rapporté sans faire tomber la page.
- **[v4] Tests navigateur** : jauge de consommé, multi-sélection et déplacement groupé en
  une écriture, insertion de track sur la couture avec son ordre intercalé, baseline
  livrable par livrable, boîte de pointage ; et pour la page globale l'arborescence
  complète, les totaux par niveau, le repli, la vue compacte mesurée, la recherche
  transverse et l'édition du registre.
- **[v4]** Mon simulacre faisait encore renvoyer le même classeur à `openById` quel que
  soit l'identifiant : un plan volontairement illisible passait donc pour lisible. Corrigé
  — c'est la deuxième fois qu'une infidélité du simulacre masque un cas d'erreur, et je
  l'ai cherchée parce que le test réussissait alors qu'il aurait dû échouer.
- **[v3] Test bout en bout** : la vraie interface branchée sur le vrai `code.gs`
  au-dessus d'un simulacre de feuille, pour quatre formes de feuille (track
  renseignée, track vide avec référence, track explicite sans en-tête reconnu,
  aucune des deux) — déplacement puis rechargement, la track tient dans les quatre.
  Deux tests dédiés reproduisent la lecture périmée et l'écriture refusée.
  Au passage, ce travail a révélé que mes simulacres précédents partageaient un
  unique gestionnaire de succès là où `google.script.run` en renvoie un neuf à
  chaque appel ; corrigé, c'est ce qui a rendu la course reproductible.
- **[v3] Tests navigateur** : édition du montant/devise/unité, création, validation
  des saisies, suppression douce et son annulation, glissement vertical avec mise en
  évidence de la ligne cible et héritage du stage, non-régression du glissement
  purement horizontal, fantômes de référence tracés uniquement pour ce qui a bougé,
  table de dérive, aperçu puis application de la cascade de collisions en une
  écriture groupée annulable, et arithmétique de capacité vérifiée au FTE près.
- **36 tests unitaires backend** contre un simulacre de l'API Apps Script :
  analyse des dates sous tous les formats, résolution des colonnes, feuille
  étroite, permutation des dates inversées, aller-retour lecture/écriture,
  décalage global réversible, refus d'écriture sur la ligne d'en-tête.
- **Tests navigateur** (Chromium) : glissement, redimensionnement, annulation et
  rétablissement, éditeur et sa validation, échappement HTML, glissement de gate,
  repli de stage, filtres, recherche, zoom, repli GViz de bout en bout.
- **Quatre fuseaux horaires** pour le bug de décalage.
- **Template** : passé dans le vrai `getPlannerData()` (20 contrôles) puis rendu
  dans l'application. Backend, formules du classeur et panneau de synthèse
  concordent : 25 livrables tracés, 1 ignoré, 9 640 Mh (6,18 FTE-an), 225 000 €,
  du 2026-01-05 au 2027-12-31.
- **Formules du classeur** évaluées avec un moteur Python : les 9 sont correctes.

Ce qui n'a **pas** pu être vérifié dans l'environnement de développement :

- **Le code n'a jamais tourné dans un vrai projet Google Apps Script.** Les tests
  backend s'appuient sur un simulacre de `SpreadsheetApp` : le comportement réel de
  l'API Google n'est pas couvert. Un test sur une vraie feuille reste nécessaire.
- **Le rendu visuel des barres d'outils Tailwind** : le CDN était bloqué par le
  proxy. Seul le canevas du Gantt (piloté par la feuille de style du fichier) a été
  vérifié à l'écran. Le vocabulaire de classes d'origine a été conservé, aux deux
  noms invalides près.
- **Les valeurs en cache des formules du classeur** : LibreOffice est inutilisable
  dans cet environnement. Google Sheets et Excel recalculent à l'ouverture, les
  valeurs s'affichent donc normalement, mais un outil lisant uniquement le cache
  verra des cellules vides.

---

## 7. Cinquième série **[v5]**

### 7.1 Les tracks disparaissent du plan

La demande : « j'aimerais oublier cette histoire de tracks dans mon plan, ou que ce
soit automatique ».

- **La colonne `Track` devient `Line`, et elle est masquée** dans le classeur modèle.
  Personne n'y écrit : laissée vide, le livrable obtient une ligne à lui, nommée
  d'après sa **`Ref`**. C'est la `Ref` qui identifie l'élément, dans le graphique
  comme dans la feuille.
- **Plus aucun nom à inventer.** Déposer une barre sur la jointure entre deux lignes
  ne demande plus de nommer quoi que ce soit : si le livrable était seul sur sa ligne,
  seule la position de la ligne change ; s'il partageait une ligne, il en reçoit une à
  lui, nommée d'après sa `Ref`. La cellule masquée n'est écrite que lorsqu'elle est
  nécessaire — un livrable qui quitte une ligne partagée, ou une ligne sans `Ref` sur
  laquelle se rabattre.
- **L'onglet `tracks` est écrit par l'outil**, plus par vous. Il est réécrit en entier
  à chaque déplacement, numéroté de dix en dix, et reflète donc exactement le
  graphique.
- **Éditeur de livrable** : le champ « Track » est remplacé par **Ref**, et le choix de
  la ligne devient une liste « — sa propre ligne — » ou une ligne existante. Un
  livrable créé depuis le Gantt reçoit une `Ref` automatiquement s'il n'en a pas.
- **Modèle** : les 26 lignes d'exemple n'ont plus de nom de track. Six d'entre elles
  partagent une ligne avec le livrable précédent, nommée d'après la `Ref` de celui-ci,
  ce qui montre l'enchaînement sans rien faire inventer.

### 7.2 L'ordre des lignes, corrigé

Le symptôme signalé : « le livrable se retrouve à bouger parfois dans le mauvais
ordre ». Trois causes, toutes dans la même règle.

- **L'ancienne règle plaçait les tracks déclarées d'abord, les autres après.** Déclarer
  **une** track pour la positionner l'envoyait donc en haut du graphique au lieu de la
  laisser là où elle avait été déposée. La règle est maintenant un seul barème
  numérique : l'ordre déclaré s'il existe, sinon dix fois la position dans le plan, et
  on trie. Un onglet vide ne change donc rien du tout, une seule entrée déplace
  exactement une ligne, et un onglet complet décide de tout.
- **Le client utilisait un autre barème que le serveur** (`1000 + position × 10` contre
  `position × 10`), de sorte que le point milieu calculé à l'écran ne correspondait à
  rien côté feuille. Les deux font désormais la même arithmétique.
- **Une seule track était envoyée après un déplacement.** L'ordre complet est maintenant
  poussé d'un bloc, et `saveTrackOrder` réécrit l'onglet entier plutôt que de le
  rapiécer ligne par ligne. Une track présente dans l'onglet mais absente du graphique
  (tous ses livrables sont garés) conserve son libellé et son stage.

### 7.3 Un défaut mis à nu au passage

Un glisser-déposer appelait `updateTaskFields` avec **tout** le livrable, dont les
champs qu'il ne touche pas (`title`, `unit`, `amount`…) à `undefined`. Cela ne faisait
pas de dégât parce que la sérialisation les supprime en chemin — mais s'appuyer sur ce
détail du transport pour ne pas effacer une colonne n'est pas une garantie. Un
déplacement n'envoie plus que les champs qu'il modifie.

### 7.4 Le texte des barres, lisible partout

- **Le remplissage « consommé » passait au-dessus du texte.** Un élément positionné en
  absolu se peint par-dessus le contenu en flux : le libellé était donc lu *à travers*
  un voile blanc, d'où l'impression de texte délavé. Le libellé passe au-dessus, et le
  remplissage n'est plus un voile blanc mais la couleur de la barre décalée **dans le
  sens dont le texte a besoin** — plus clair sous un texte foncé, plus sombre sous un
  texte blanc. La lisibilité ne peut donc que s'améliorer sur la partie consommée.
- **Le seuil de bascule du texte était réglé à l'œil.** `scaled < 1.6` faisait passer
  au blanc à 53 % de la rampe, alors que le blanc ne devient réellement le meilleur
  choix qu'à 91 % (`scaled` 2,73). Mesuré sur 101 pas : **41 étaient sous le seuil AA
  de 4,5:1**, dont 37 où le blanc était choisi alors que le foncé était meilleur. La
  couleur du texte est maintenant mesurée (luminance relative, contraste WCAG), et une
  couleur sur laquelle aucun des deux ne passe est écartée du milieu jusqu'à ce que
  l'un d'eux passe. Nouveau décompte : **0 pas en dessous de 4,5**.
- **Dans le portfolio, le libellé n'était tout simplement pas tracé** sous 42 px de
  large, ni jamais en mode compact. Il est maintenant placé dans la barre quand il
  tient, sinon à côté, du côté où il y a la place et sans recouvrir la barre voisine ;
  et la taille du texte suit la hauteur de ligne au lieu de disparaître.

### 7.5 Portfolio : vues, filtres et jeux de plans

- **Menu « View »** : l'arborescence (sujet → personne → stage, personne → sujet →
  stage, sujet → personne, personne → sujet, personne → stage, unité → personne →
  stage, sujet → stage), la hauteur de ligne (compact / normal / large), le placement
  des libellés, et ce que la couleur des barres veut dire (sujet, personne, unité,
  stage, ou consommé/prévu). Chaque réglage est retenu par le navigateur.
- **Filtre par unité** : une pastille par unité, toutes plans confondus, plus
  « seulement l'unité de chaque personne » qui restreint chaque plan aux livrables de
  l'unité à laquelle sa personne appartient (nouvelle colonne **Unit** dans le
  registre). Les totaux du bandeau suivent le filtre — des totaux qui ne bougeraient
  pas seraient un mensonge.
- **Jeux de plans enregistrés** : un jeu est une liste nommée de plans, stockée par le
  script (elle suit donc la personne d'une machine à l'autre) ; *lequel* a été chargé
  en dernier est retenu par le navigateur, et rouvrir la page y revient. Création,
  chargement, renommage et suppression depuis la fenêtre ⚙️ Plans.
- **Les plans illisibles** sont annoncés une fois, en tête de l'arborescence, au lieu
  de se diluer dans la branche où ils seraient tombés.

### 7.6 Vérification de cette série

- **Backend** : 47 contrôles, dont l'ordre des lignes avec un onglet partiellement
  rempli, la réécriture complète, la survie d'une ligne non dessinée, et les jeux de
  plans (création, remplacement sur le même nom, renommage, suppression, refus net
  quand le stockage de 9 ko serait dépassé).
- **Navigateur, planner** : 13 contrôles sur un plan **sans colonne de track** —
  une ligne par `Ref`, dépôt sur une jointure sans aucune invite, ordre complet écrit
  en dizaines, regroupement puis séparation avec retour au nom d'origine, création
  d'un livrable avec `Ref` automatique, et ordre identique après rechargement.
- **Navigateur, portfolio** : 36 contrôles — les sept arborescences, le filtre par
  unité et son effet sur les totaux, « l'unité de chaque personne », les libellés
  présents dans les trois densités, les cinq modes de couleur, le plan illisible, et
  l'aller-retour complet sur un jeu de plans depuis un second onglet.
- **Contraste** : les 101 pas de la rampe, les barres du planner et du portfolio dans
  tous les modes de couleur, **et** le texte au-dessus du remplissage consommé.
  Minimum mesuré : 4,51 sur la rampe, 4,60 sur les barres, 7,18 au-dessus du
  remplissage.
- **Modèle** : 13 contrôles à travers le vrai backend (19 lignes dessinées, noms issus
  des `Ref`, enchaînements corrects, insertion entre deux) et les **7 formules du
  classeur réévaluées** avec un moteur Python, dont le nouveau décompte des lignes
  distinctes (19), qui concorde avec le backend.

### 7.7 Compatibilité avec les plans existants

- **Un plan construit sur le modèle précédent s'affiche à l'identique.** Vérifié en
  passant le classeur de la version précédente dans l'ancien et le nouveau backend :
  mêmes 25 livrables, mêmes lignes (`TRK-01`…), même ordre, mêmes stages, dates,
  montants, consommé, gates et capacité. Une valeur dans la colonne de track
  l'emporte toujours ; la `Ref` ne sert que quand elle est vide.
- **Seul changement visible possible** : un onglet `tracks` rempli *partiellement* à la
  main. Les lignes qu'il ne cite pas restaient en bas ; elles gardent désormais leur
  place dans l'ordre du plan — c'est la correction du « mauvais ordre ».
- **L'en-tête `Line` n'était pas reconnu par son nom.** Le nouveau modèle fonctionnait
  seulement parce que la colonne était restée en C ; déplacée, c'est la colonne Stage
  qui aurait été lue comme ligne. `line` rejoint les alias, avec un test qui déplace la
  colonne et vérifie `Line`, `Track` et `Ligne`.
- La baseline est indexée par numéro de ligne de la feuille, pas par track : une
  baseline capturée avant reste valable quoi qu'il arrive aux tracks.

### 7.8 Insérer des lignes à la main dans l'onglet `plan`

La question : insérer un élément entre deux lignes directement dans la feuille
gêne-t-il la baseline ? **Oui, c'était le cas, et pas seulement la baseline.**
Reproduit avant de corriger :

- **La baseline glissait d'un cran.** Elle était repérée par numéro de ligne : après
  une insertion, la baseline de « Beta » était comparée à la ligne insérée, celle de
  « Gamma » à Beta, et la nouvelle ligne passait pour déjà engagée.
- **Pire : un planner ouvert écrivait sur le mauvais livrable.** Il garde les numéros
  de ligne de sa dernière lecture ; un glisser-déposer fait avant le rechargement
  écrivait les nouvelles dates de Beta *sur la ligne insérée*. Corruption silencieuse.

La correction fait de la **Ref** l'identité d'un livrable, partout :

- **La baseline stocke la Ref** (nouvelle colonne `H`, ajoutée à la fin pour qu'une
  baseline existante se lise à l'identique) et chaque entrée est retrouvée par elle à
  chaque lecture — par le titre pour une baseline capturée avant. Une entrée dont le
  livrable a été supprimé de la feuille est signalée « no longer on the chart » au lieu
  d'être collée sur la ligne suivante, et deux entrées ne peuvent pas revendiquer la
  même ligne.
- **Chaque écriture dit pour quel livrable elle est** (`{row, ref, title}` au lieu d'un
  simple numéro). La feuille vérifie la ligne ; si elle a bougé, le livrable est
  retrouvé par sa Ref et l'écriture va au bon endroit, puis la vue se recharge
  d'elle-même. Si le livrable est introuvable, rien n'est écrit et la vue se recharge.
  Un lot est vérifié en entier avant la moindre écriture : une ligne perdue arrête tout
  le lot plutôt que la moitié.
- **Une Ref modifiée à la main** est rattrapée par le titre ; **une Ref en double** est
  départagée par le titre ; deux lignes que rien ne distingue sont refusées plutôt que
  devinées.
- **Compatibilité** : un numéro de ligne simple reste accepté comme avant par toutes les
  fonctions d'origine (`updateTaskDates`, `updateTaskDetails`…), signatures inchangées.
  En corrigeant, les tests ont attrapé une régression que j'avais introduite —
  `addToBaseline` levait une erreur pour un numéro hors de la feuille au lieu de
  l'ignorer comme avant — corrigée avant de pousser.

Vérification : 24 scénarios backend (insertion, suppression, baseline ancien format,
Ref modifiée, Ref en double, lots, ajout à la baseline après insertion) et un **test de
bout en bout inédit** : la vraie page `index.html` branchée sur le vrai `code.gs`, avec
une ligne insérée puis une ligne supprimée *pendant que la page est ouverte*. Ce même
test, lancé sur la version précédente, échoue sur 5 points — les dates de Beta
atterrissaient sur la ligne insérée.

Les limites déjà signalées tiennent toujours : le code n'a jamais tourné dans un vrai
projet Apps Script, le CDN Tailwind reste bloqué par le proxy (seul le canevas du
Gantt, qui a sa propre feuille de style, est vérifié à l'écran), et le classeur ne
contient pas de valeurs calculées en cache.

---

## 8. Sixième série **[v6]** — les correctifs de l'audit

L'audit des erreurs d'utilisation (`ERREURS-UTILISATEUR.md`) a reproduit 57 cas. Les
plus graves étaient des défauts du code, pas des erreurs de saisie. Tous les correctifs
proposés sont appliqués, plus deux qui manquaient à la liste.

### 8.1 Les écritures ne touchent plus que leurs cellules

- **Plus de bloc relu puis réécrit.** Pour écrire plusieurs cellules d'un coup, l'outil
  relisait tout le bloc qui les séparait et le réécrivait : chaque formule de ce bloc
  devenait une valeur. Modifier un titre et une date effaçait la formule du montant
  entre les deux ; un lot déplaçant les lignes 2 et 10 aplatissait les formules des
  lignes 3 à 9. Les cellules sont maintenant écrites par groupes de cellules contiguës,
  et seulement celles-là.
- **Une formule n'est jamais écrasée.** La cellule est laissée à sa formule, l'outil dit
  laquelle il a gardée et relit la feuille. Une date calculée suit ce dont elle dépend ;
  « Shift all dates » ne décale que les dates en valeurs. Retirer du graphique un
  livrable aux dates calculées est refusé en entier plutôt qu'à moitié.
- **« Remove from chart »** laisse une note sur la cellule avec les dates d'avant.

### 8.2 Les colonnes ne peuvent plus être détournées

- La **première** colonne reconnue l'emporte, plus la dernière.
- Une position par défaut n'est utilisée que si aucune colonne reconnue ne l'occupe :
  supprimer la colonne cachée Line, ou insérer une colonne devant, ne fait plus lire
  Stage comme ligne ni Amount comme date. Sans Start ou End identifiable, le chargement
  s'arrête avec un message au lieu de tracer une barre de 1900 à 2026.
- **Noms retirés** parce qu'ils désignent souvent une colonne de l'utilisateur : `nom`,
  `name`, `code`, `item`, `no`, `done`, `actual`, `réalisé`, `passé`. **Ajoutés** :
  `date de début`, `date de fin`, `intitulé`, `désignation`, `booked`, `temps passé`.
- **Consumed n'est lu que sous son en-tête** : la colonne M d'une ancienne feuille n'est
  plus lue ni écrasée comme heures consommées. Sans cette colonne, la saisie des temps
  est désactivée avec une explication.
- Une écriture vers une colonne absente est refusée (ou signalée, si le reste a pu être
  écrit) au lieu d'être perdue en silence.
- Les **onglets** sont trouvés malgré la casse, les espaces et les tirets (`plan `,
  `Gates System`).

### 8.3 Ce qui revenait en arrière ne revient plus

- **Le plan décide du stage.** Depuis la v5, un déplacement de ligne écrivait le stage de
  chaque ligne dans l'onglet `tracks`, qui l'emportait ensuite : un stage modifié
  repassait à l'ancien au rechargement. L'onglet ne complète plus qu'une ligne sans
  stage, et un déplacement n'y écrit plus de stage.
- **Un stage changé dans l'éditeur s'applique à toute la ligne** (une ligne n'a qu'un
  stage), en une écriture groupée, annulation comprise.
- **Ctrl+Z annule un déplacement de ligne**, à l'écran comme dans l'onglet `tracks`.
- **Renommer une Ref renomme sa ligne sur place** : les livrables qui la partagent
  suivent, au lieu de rester sur l'ancien nom ; seule, la ligne ne part plus en bas.
  L'éditeur gardait en champ caché l'identifiant de ligne même quand il affichait « sa
  propre ligne », ce qui figeait la ligne sur l'ancienne Ref : corrigé. Une ligne
  « à soi » s'écrit désormais avec une cellule Line vide, qui suit la Ref.

### 8.4 La baseline ne se perd plus d'un clic

*Re-capture* et *Clear* demandent confirmation ; la baseline remplacée est copiée dans un
onglet caché `baseline-previous`, et la vue Drift propose **Restore previous**. La
restauration est un échange, donc elle se défait de la même façon.

### 8.5 Le contrôle des données

Au chargement, un badge ⚠ compte ce qui est probablement faux, et un panneau le détaille
avec les lignes concernées, sans rien modifier :

- Ref utilisée par plusieurs lignes, Ref vide, Ref stockée comme nombre, Line qui porte
  encore une Ref renommée dans la feuille ;
- stage absent de l'onglet `stages` (avec l'orthographe attendue), livrable sans stage,
  en-tête dans l'onglet `stages` ;
- unité écrite de plusieurs façons, travail dans une unité absente de `capacity`,
  capacité tapée en heures, lignes de capacité qui se chevauchent ;
- devise non reconnue, gros montant sans devise, montant négatif, montant ambigu tapé en
  texte (`1.200`, `2k`) avec la valeur lue ;
- date tapée en texte et lue jour d'abord, date illisible citée telle quelle, année hors
  2000–2100, ligne d'en-tête manquante ;
- onglet lu sous un nom voisin, ordre de ligne tapé en texte, cellules calculées par
  formule ;
- et la **colonne d'où chaque champ est lu**, en marquant celles trouvées seulement par
  leur position.

Les **mois en toutes lettres** sont maintenant compris en français (`5 avril 2026`,
`1er janv. 2027`) : avant, seuls ceux qui commencent comme en anglais l'étaient, et les
autres lignes disparaissaient.

### 8.6 Portfolio

- Un plan enregistré deux fois (même sous forme de lien et d'ID) est **compté une fois**,
  signalé en tête de page et sur sa ligne dans la fenêtre Plans.
- « Seulement l'unité de chaque personne » compare les unités **sans tenir compte de la
  casse** ; un plan qu'il vide entièrement est **expliqué**, avec les unités qu'il
  utilise.
- Deux écritures d'un même nom qui ne diffèrent que par la casse ou les espaces comptent
  pour une personne (ou un sujet).

### 8.7 Vérification

Chaque correctif a été vérifié sur le scénario qui reproduisait le problème :

- **backend** : 24 contrôles dédiés ;
- **contrôle des données** : 25 contrôles, et le classeur modèle ne lève aucun
  avertissement ;
- **de bout en bout**, sur la vraie page branchée sur le vrai backend : formules
  gardées, stage d'une ligne partagée qui tient au rechargement, Ctrl+Z d'un
  déplacement de ligne, confirmation / annulation / restauration de la baseline, Ref
  renommée, note de « Remove from chart », badge et panneau du contrôle ;
- **portfolio** : 6 contrôles dans la page ;
- toutes les suites précédentes restent vertes, le modèle passe toujours dans le vrai
  backend et ses 7 formules donnent les mêmes valeurs.

Les limites tiennent toujours : le code n'a jamais tourné dans un vrai projet Apps
Script, et le CDN Tailwind est bloqué ici, donc l'apparence des fenêtres et du badge
n'est pas vérifiée à l'écran (leur contenu l'est).

---

## 9. Septième série **[v7]** — capacité en heures et suivi du pointage

### 9.1 L'onglet `capacity` en heures allouées

- La colonne D porte désormais **les heures allouées sur la période** (From → To), plus
  un nombre de personnes. **Un chiffre sous 50 reste lu comme des FTE** et est converti
  en heures sur la période : 1 FTE pendant un an = 1 580 h, 1 FTE d'octobre à juillet =
  1 317 h. Un onglet rempli en FTE avec la première version donne donc exactement les
  mêmes chiffres (vérifié ligne à ligne sur le modèle de septembre).
- Le texte tranche les cas douteux : `40 h` vaut quarante heures, `2 FTE` (ou `2 ETP`)
  deux personnes.
- Les heures sont réparties mois par mois, un mois partiel au prorata de ses jours : la
  vue Capacity garde ses couleurs, et peut maintenant s'afficher **en FTE ou en heures**.
- Deux colonnes facultatives, **Booked** (heures réellement pointées, cumul) et
  **Booked on** (date du chiffre), lues seulement sous leur en-tête : la note du modèle
  posée à droite d'un ancien onglet n'est jamais lue comme des heures.

### 9.2 La barre de suivi au-dessus du plan

Pour les unités cochées dans la barre de filtres, une barre compare sur une même
échelle :

- les **heures allouées** (l'estimation ; pour une unité sans allocation, l'effort
  prévu par ses livrables) — la fin de la piste ;
- la **progression théorique** à aujourd'hui, si l'allocation était consommée
  régulièrement — une ligne verticale ;
- les heures **pointées dans les livrables** (Consumed) — une barre ;
- les heures **réellement pointées** (Booked) — une barre, avec leur date, en orange si
  elle a plus de 7 jours.

Ce qui dépasse l'estimation est en rouge. Le verdict dit : **au-delà de l'estimation**,
**en route pour la dépasser** au rythme actuel (avec la projection en fin de période,
dès que 10 % de l'allocation est écoulée), **dans l'estimation**, ou **sous la
théorie**. Il se fonde sur les heures réelles quand il y en a — comparées à la théorie
à la date où elles ont été relevées, et seulement pour les unités qui en ont — et sur
les heures des livrables sinon. Il signale aussi l'écart entre les deux pointages et
des livrables qui prévoient plus que l'allocation.

Rien n'est obligatoire : une mesure à zéro ou vide n'est pas dessinée, et sans aucune
mesure la barre disparaît. Le menu **View ▸ Hours tracking** choisit la barre, les
heures réelles, les heures des livrables et la ligne théorique (mémorisé).

### 9.3 Saisir les heures réelles

Le bouton **✎ Hours** de la barre (ou View ▸ *Allocated & real hours…*, ou le lien de la
fenêtre ⏱ Book) ouvre l'onglet `capacity` en tableau : unité, période, heures allouées
(avec leur conversion affichée pendant la saisie), heures réelles et date — que la
fenêtre met à aujourd'hui dès qu'on change le chiffre. On peut ajouter une ligne. Seules
les cellules modifiées sont écrites, une formule n'est jamais écrasée, l'onglet et ses
colonnes Booked sont créés au besoin (dans les premières colonnes entièrement vides, sans
toucher à une note), et une ligne déplacée dans la feuille entre-temps est retrouvée par
son unité et sa période — ou refusée plutôt qu'écrite sur une autre.

### 9.4 Portfolio

Le même calcul, en version compacte, sur chaque en-tête de **sujet**, de **personne** et
d'**unité** (pas sur les stages), et pour l'ensemble affiché dans la barre de synthèse.
Il suit le filtre d'unités et « seulement l'unité de chaque personne » ; sous un en-tête
d'unité, tout ce qui est dessous s'en tient à cette unité. L'infobulle détaille par plan
et par unité. Mêmes options dans le menu View, mémorisées.

### 9.5 Contrôle des données

- L'avertissement « capacité tapée en heures » disparaît : c'est la nouvelle règle.
- Nouveaux : un chiffre de 10 à 49 lu comme des FTE (probablement des heures sans « h »),
  avec sa conversion ; ce que l'onglet `capacity` contient d'illisible (date, heures,
  Booked, unité absente, allocation sans période), ligne par ligne ; une date Booked on
  dans le futur ; et, pour information, les lignes données en FTE avec leur conversion.

### 9.6 Modèle

L'onglet `capacity` du modèle est en heures, par phase, avec une ligne en FTE
(Software, `1` d'octobre à juillet) et des heures réelles relevées le 30 novembre 2026 :
la vue Capacity montre quatre mois de surcharge (Software à l'été 2026, voulu), et la
barre de suivi montre Electronics au-delà, Software en route pour dépasser, Systems sous
la théorie, le reste dans l'estimation. Le bloc de contrôle du README du classeur gagne
« heures pointées dans les livrables » et « heures réellement pointées ».

### 9.7 Vérification

- **backend** : 38 contrôles (lecture heures / FTE / texte, colonnes créées à côté d'une
  note, ligne retrouvée après insertion, formule gardée, onglet créé, contrôle des
  données) ;
- **planner, de bout en bout** sur la vraie page et le vrai backend : 36 contrôles
  (chiffres de la barre recalculés indépendamment, choix des barres mémorisé, filtre
  d'unités, fenêtre ✎ Hours, ancien onglet FTE, plan sans capacité, vue Capacity en
  heures) ;
- **portfolio** : 20 contrôles sur trois classeurs lus par le vrai backend ;
- **modèle** : relu par le vrai backend (aucun avertissement), formules recalculées, et
  ouvert dans la page pour vérifier verdicts et mois de surcharge ;
- **compatibilité** : les deux modèles de septembre donnent les mêmes livrables, et le
  même effectif mois par mois ;
- toutes les suites précédentes restent vertes. Le code de calcul est le même, mot pour
  mot, dans le planner et le portfolio.

Les limites tiennent toujours : jamais exécuté dans un vrai projet Apps Script, et
l'apparence des fenêtres (Tailwind) n'est pas vérifiée à l'écran — la barre de suivi,
elle, a son propre style et l'est.

---

## 10. Huitième série **[v8]** — l'enchaînement des livrables

### 10.1 Un lien par Ref, dans la feuille

- Nouvelle colonne facultative **Predecessor** dans l'onglet `plan` : la Ref du livrable
  que celui-ci suit, ou plusieurs séparées par des virgules. C'est une Ref, pas une
  formule ni un numéro de ligne, donc le lien survit aux lignes insérées et aux dates
  déplacées.
- La colonne n'est lue que sous son en-tête (ou After, Après, Prédécesseur) : une colonne
  « Lien » qui contient des adresses de documents n'est jamais lue ni écrite comme un lien.
  Lier depuis l'outil ajoute la colonne quand elle manque, dans la première colonne
  entièrement vide.

### 10.2 Quand un livrable glisse, la suite suit

- Un livrable lié ne commence jamais avant la fin de celui qu'il suit.
- Déplacer ou rallonger un livrable dans le planner pousse ce qui le suit et commencerait
  trop tôt au premier jour ouvré après sa fin (le lundi s'il finit un vendredi), en
  gardant sa durée, de proche en proche. Ce qui a de la marge ne bouge pas.
- Valable pour un glisser, un redimensionnement, un changement de ligne, une sélection
  multiple, la résolution des chevauchements et l'éditeur. Un livrable glissé avant la fin
  de ce qu'il suit revient juste après, et l'outil dit pourquoi.
- Tout se défait d'un seul Ctrl+Z, et tout est écrit dans la feuille en un seul envoi.
- Une date changée directement dans la feuille ne pousse rien. Le lien passe en rouge, le
  contrôle des données le signale, et son panneau pousse la suite en un clic.
- L'option *Push what follows when one slips* du menu View coupe ce comportement.

### 10.3 Les liens à l'écran

- Une ligne en pointillés va de la fin d'un livrable au début de celui qui le suit, avec
  une flèche. Elle passe derrière les barres, les bandeaux de stage et les étiquettes
  qu'elle croise. Elle est rouge quand le suivant commence trop tôt.
- Au survol d'un livrable, ses liens passent au premier plan et les autres s'estompent ;
  l'infobulle dit ce qu'il suit et ce qui le suit.
- Le portfolio dessine les mêmes liens, à l'intérieur de chaque plan.
- Le menu View permet de les masquer, dans le planner comme dans le portfolio.

### 10.4 L'éditeur

- Champ *Follows (ref)*, avec la liste des Refs. Une Ref inconnue, un livrable qui se
  suivrait lui-même ou une boucle sont refusés, avec la raison.
- Renommer une Ref dans l'éditeur la renomme partout où elle est suivie.
- Un nouveau livrable lié est placé d'emblée après celui qu'il suit.

### 10.5 Contrôle des données

Nouveaux signalements : lien vers une Ref absente du plan, vers une Ref portée par
plusieurs lignes, livrable qui se suit lui-même, boucle, livrable qui commence avant la
fin de celui qu'il suit et, pour information, lien vers un livrable sans dates.

### 10.6 Modèle

Colonne N « Predecessor » avec douze enchaînements d'exemple, le long des lignes et d'une
ligne à l'autre ; `D-020` en attend deux. Aucun ne commence avant la fin de ce qu'il suit,
donc le modèle ne lève toujours aucun avertissement.

### 10.7 Vérification

- **backend** : 18 contrôles (lecture, création de la colonne à côté d'une colonne
  « Lien », listes de Refs, formule gardée, les six signalements) ;
- **planner, de bout en bout** sur la vraie page et le vrai backend : 40 contrôles
  (tracé de la fin au début et derrière les barres, poussée avec week-end, marge
  respectée, annuler et rétablir, livrable glissé trop tôt, éditeur, boucle et Ref
  inconnue refusées, renommage, poussée coupée puis rattrapée en un clic, feuille sans la
  colonne, sélection multiple) ;
- **portfolio** : 11 contrôles ;
- **modèle** : relu par le vrai backend, sans avertissement ;
- toutes les suites précédentes restent vertes, et le code reste sans commentaires.
