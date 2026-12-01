# Erreurs d'utilisation : ce qui casse, et comment l'éviter

Inventaire des erreurs qu'une personne peut faire avec l'outil — qu'on vienne de le
recevoir ou qu'on ait commencé son plan de dev avec la première version — et de ce
qu'elles provoquent réellement.

**Comment cette liste a été établie.** Chaque erreur des sections 1 à 3 et 5 a été
**reproduite** contre le code actuel : le vrai `code.gs` sur une feuille simulée, et,
pour ce qui se passe à l'écran, la vraie page `index.html` branchée sur ce même
backend. Les valeurs citées sont celles observées. La section 4 (installation,
environnement) ne peut pas être testée hors d'un vrai compte Google : elle décrit des
mécanismes connus d'Apps Script, et c'est indiqué.

**Gravité**

- 🔴 **Corrompt des données** : écrit au mauvais endroit ou détruit quelque chose, sans prévenir.
- 🟠 **Chiffres faux** : l'écran affiche un résultat faux, sans message.
- 🟡 **Mauvais rangement** : un livrable mal placé ou mal regroupé, visible à l'écran.
- ⚪ **Installation et discipline** : hors du code, ou indétectable par lui.

---

## Les 12 règles à donner à quelqu'un qui reçoit l'outil

1. **Convertissez le modèle en Google Sheets** (Fichier → Enregistrer au format Google
   Sheets). Un `.xlsx` déposé dans Drive n'est pas lisible par le script.
2. **Une Ref unique par livrable, au format texte** (`D-001`, pas `1.1`). Après un
   copier-coller de ligne, **changez la Ref**.
3. **Ne renommez pas les en-têtes et ne supprimez pas la colonne cachée C.** Vos propres
   colonnes vont à droite, avec un nom qui n'est dans aucune liste de la section 1.2
   (« Nom du responsable » convient, « Nom » non).
4. **Pas de formule** dans les colonnes de l'onglet `plan` : l'outil les remplace par
   des valeurs, parfois dans des colonnes que vous n'avez pas touchées (1.1).
5. **Montants en heures, en nombres.** Un montant en euros doit avoir `EUR` (ou `€`)
   dans Currency — sinon il est compté en heures.
6. **Dates en vraies dates**, année sur 4 chiffres.
7. **Stage écrit exactement comme dans l'onglet `stages`, sur chaque ligne.** Pas de
   cellules fusionnées.
8. **Unité écrite exactement pareil partout** : `plan`, `capacity`, registre du portfolio.
9. **Capacity en FTE** (1 = une personne à plein temps). Deux lignes qui se chevauchent
   pour la même unité **s'additionnent**.
10. **Consumed = total cumulé depuis le début**, pas les heures de la semaine.
11. **Re-capture et Clear de la baseline sont immédiats et sans retour.** Pour un nouveau
    livrable, utilisez *Add to baseline*.
12. **Déploiement** : « Exécuter en tant que : l'utilisateur qui accède », même fuseau
    horaire pour le script et la feuille, et une **nouvelle version** publiée après
    chaque mise à jour du code.

---

## 1. 🔴 Ce qui corrompt des données

### 1.1 Une formule dans l'onglet `plan`

| Ce qu'on fait | Ce qui se passe (observé) |
|---|---|
| End calculé par `=F2+25`, puis on déplace la barre | La formule est remplacée par une date fixe. |
| Amount calculé par une formule, puis on modifie **seulement le titre et le début** | La formule d'Amount — jamais modifiée — est **effacée** : elle se trouvait entre deux colonnes modifiées. |
| Dates des lignes 3 à 9 calculées par formules, puis un lot déplace les lignes **2 et 10** | Les **7 formules** des lignes 3 à 9, qui ne bougeaient pas, sont remplacées par leurs valeurs. |
| « Shift all dates » avec des dates en formules | Toutes les formules de dates sont remplacées. |

Les deux derniers cas sont un **défaut du code** : pour écrire plusieurs cellules en un
seul appel, l'outil relit puis réécrit tout le bloc qui les sépare, y compris des
cellules qu'il ne devait pas toucher. **À corriger en premier.** Le premier cas
(déplacer une date calculée) est inhérent au glisser-déposer, mais l'outil pourrait
prévenir.

*À faire aujourd'hui :* aucune formule dans les colonnes Ref à Consumed. Calculez
ailleurs si besoin (un autre onglet).

### 1.2 Une colonne dont l'en-tête ressemble à l'un des nôtres

Les colonnes sont reconnues **par leur nom**, et si deux colonnes portent un nom
reconnu pour le même rôle, **la plus à droite l'emporte**. La comparaison porte sur le
nom exact, sans tenir compte des majuscules : « Nom » est reconnu, « Nom du
responsable » ne l'est pas.

| Colonne ajoutée | Ce qui se passe (observé) |
|---|---|
| « Nom » (le responsable) | Les barres affichent « Marie Durand » au lieu du titre. Modifier le titre dans l'éditeur écrit dans la colonne Nom : **le nom du responsable est effacé**, le vrai titre n'est pas touché. |
| « Code » (code budgétaire) | Le code devient la Ref : deux livrables avec le même code se retrouvent sur la même ligne. |
| « Done » (case à cocher) | Lue comme des heures consommées ; une saisie de 40 h **écrase la case à cocher** par 40. |
| « Actual » (dates réelles) | Consommé lu : **220 260 000 000 000 h** pour un livrable de 100 h. |

Noms reconnus, à éviter pour vos propres colonnes :

- Ref : `ref`, `reference`, `id`, `item`, `code`, `no`, `n°`
- Titre : `title`, `deliverable`, `titre`, `livrable`, `name`, `nom`
- Ligne : `line`, `track`, `track id`, `trackid`, `lane`, `piste`, `ligne`
- Stage : `stage`, `phase`, `etape`, `étape`, `section`
- Montant : `amount`, `mh`, `effort`, `montant`, `charge`, `quantity`, `qty`
- Dates : `start`, `start date`, `debut`, `début`, `date debut`, `date début`, `end`, `end date`, `fin`, `date fin`, `finish`
- Commentaire : `comment`, `comments`, `commentaire`, `note`, `notes`, `remark`
- Devise : `currency`, `moneda`, `curr`, `devise`, `unite monetaire`
- Unité : `unit`, `unidad`, `unite`, `unité`, `dept`, `department`, `departement`, `département`, `service`, `equipe`, `équipe`, `team`
- Consommé : `consumed`, `spent`, `actual`, `consomme`, `consommé`, `realise`, `réalisé`, `passe`, `passé`, `done`

### 1.3 Une colonne insérée ou supprimée, si bien qu'un en-tête n'est plus reconnu

Quand un nom n'est pas reconnu, l'outil prend la **position par défaut** de la colonne
(Ref en A, Title en B, Line en C, … Consumed en M) — même si cette position est
désormais occupée par autre chose.

| Ce qu'on fait | Ce qui se passe (observé) |
|---|---|
| On insère une colonne « WBS » en A, et les dates s'appellent « Date de début » / « Date de fin » | Le début est lu dans la colonne **Amount** : le livrable s'étale de **1900** à 2026. Un déplacement écrit la date de début **dans la colonne Amount** (les 100 h sont perdues) et la date de fin dans « Date de début ». |
| On supprime la colonne cachée C (« Line ») du nouveau modèle | La colonne Stage est lue comme ligne : 3 livrables tracés sur 2 lignes nommées `S1` et `S2`. Regrouper deux barres écrit l'identifiant de ligne **dans la colonne Stage**. |
| On supprime la ligne d'en-tête | Le premier livrable est pris pour l'en-tête et **disparaît** (1 livrable sur 2 tracé). |

### 1.4 La colonne M était déjà utilisée (plans de la première version surtout)

La colonne Consumed est nouvelle. Sans en-tête reconnu, elle est cherchée en **M**.
Observé : une colonne M « Budget k€ » à 35 est lue comme **35 h consommées**, et une
saisie de 80 h **écrase le budget** par 80.

### 1.5 Re-capture ou Clear de la baseline

Un seul clic, **sans confirmation et sans annulation**. Observé : après un glissement
de deux mois, *Re-capture* remplace la date engagée par la date glissée — l'engagement
d'origine est perdu. Seul l'historique des versions de Google Sheets permet de le
retrouver.

### 1.6 Un stage modifié qui revient en arrière

Reproduit dans la vraie page : on déplace une ligne entre deux autres, puis on change
le stage d'un livrable dans l'éditeur. La feuille reçoit bien le nouveau stage, mais
**au rechargement le livrable repasse sous l'ancien**. Le déplacement de ligne a écrit
le stage de chaque ligne dans l'onglet `tracks`, et cet onglet l'emporte ensuite sur
la colonne Stage. **Défaut introduit en v5, à corriger en premier.**

*À faire aujourd'hui :* après un changement de stage, effacer la colonne D (Stage) de
l'onglet `tracks`.

### 1.7 « Remove from chart »

Les dates de la ligne sont remplacées par `N/A` dans la feuille. Le titre et le montant
restent, mais les dates ne survivent que dans l'historique d'annulation de la page
ouverte : après un rechargement, seul l'historique des versions de Sheets les retrouve
(ou la baseline, si elle avait été capturée).

---

## 2. 🟠 Ce qui affiche des chiffres faux, sans message

| # | Ce qu'on fait | Ce qui se passe (observé) |
|---|---|---|
| 2.1 | 48 000 € saisis avec Currency vide | Comptés comme **48 000 heures = 30,4 FTE-années**. La courbe de charge explose. |
| 2.2 | Currency `k€`, `€ HT`, `KEUR`, `USD`, `$`, `CHF` | Tous comptés en **heures**. Seuls `EUR`, `€`, `euro`, `euros` sont reconnus. |
| 2.3 | Montant en **texte** `1.200` (milliers à la française) ou `1,200` (à l'anglaise) | Lu **1,2 h** au lieu de 1 200 h. `2k` est lu 2 h. (`1 200` est bien lu 1 200.) N'arrive que si la cellule contient du texte : collage depuis un autre outil, colonne au format « texte brut ». |
| 2.4 | Montant négatif | Effort de **−200 h**, soustrait des totaux. |
| 2.5 | Date en texte `03/04/2026` | Lue **3 avril** (jour d'abord) — faux pour qui pensait au 4 mars. |
| 2.6 | Date en texte avec le mois en toutes lettres | Seuls **janvier, mars, septembre, octobre et novembre** sont compris (ils commencent comme en anglais) ; « 5 avril 2026 », « 5 mai 2026 »… sont **ignorés**. Comme `TBD`, `Q2 2026` ou `31/02/2026`, la ligne n'est pas tracée et seul un compteur le signale. |
| 2.7 | Faute de frappe sur l'année : 2206 au lieu de 2026 | La frise s'étend sur **180 ans** ; les barres deviennent des points. |
| 2.8 | Unité écrite `software` ici et `Software` là | Deux unités distinctes. Dans la vue Capacité, la mal orthographiée apparaît « no capacity declared » et **n'entre pas dans les alertes de surcharge** : l'unité réelle paraît moins chargée qu'elle n'est. |
| 2.9 | Capacity saisie en heures (1580 au lieu de 1) | L'unité ne paraît jamais surchargée. |
| 2.10 | Deux lignes de capacity qui se chevauchent pour la même équipe, la seconde pensée comme un remplacement | Elles **s'additionnent** : 2 + 2 = 4 FTE sur la période commune. |
| 2.11 | Onglet de gates renommé (« Gates System » au lieu de `gates-system`) | **Aucune gate** affichée, aucune erreur. |
| 2.12 | Portfolio : le même plan enregistré deux fois | Effort **doublé** (2 000 h au lieu de 1 000). |
| 2.13 | Portfolio : une même personne écrite de deux façons | Comptée comme **deux personnes**. |
| 2.14 | Portfolio : unité du registre ≠ unité du plan (casse comprise), avec « seulement l'unité de chaque personne » | Le plan **disparaît entièrement** (« Plans 0 of 1 »), avec un message générique. |
| 2.15 | Consumed saisi chaque semaine (heures de la semaine) au lieu du cumul | Indétectable : le total est remplacé chaque semaine. |
| 2.16 | Amount saisi en jours au lieu d'heures | Indétectable : effort sous-estimé d'un facteur 7 à 8. |

---

## 3. 🟡 Ce qui se range ou se regroupe mal

| # | Ce qu'on fait | Ce qui se passe (observé) |
|---|---|---|
| 3.1 | **Copier-coller une ligne** pour créer un livrable voisin, sans changer la Ref | Les deux partagent la même ligne ; s'ils se chevauchent, **collision** signalée. C'est probablement l'erreur la plus fréquente. |
| 3.2 | Refs façon WBS : `1.1` et `1.10` | Selon les paramètres régionaux, Sheets enregistre les deux comme le **nombre 1,1** : même Ref, même ligne, collision. |
| 3.3 | Ref laissée vide | Les lignes s'appellent `Track_1`, `Track_2`… d'après leur **position** : insérer une ligne au-dessus les renomme toutes, et l'ordre ou les libellés de l'onglet `tracks` s'appliquent alors à d'autres livrables. |
| 3.4 | Stage en minuscules (`s1` pour `S1`) | Rangé sous **« Others »**. |
| 3.5 | Stage laissé vide sur les lignes suivantes (l'ancienne habitude) | Rangé sous **« Others »** : l'héritage du stage ne marche que pour des livrables qui **partagent** une ligne, or chacun a maintenant la sienne. |
| 3.6 | Cellules Stage **fusionnées** verticalement | Seule la première ligne garde le stage : les autres vont sous « Others » (2 sur 3 observé). |
| 3.7 | Renommer la Ref d'un livrable avec qui un autre partage la ligne | La paire **se sépare** : le second reste sur l'ancien nom de ligne. |
| 3.8 | Déplacer une ligne par erreur, puis Ctrl+Z | **Rien ne revient** : l'ordre des lignes n'est pas dans l'historique d'annulation. |
| 3.9 | Ordre de l'onglet `tracks` tapé en texte (« last ») | Lu 0 : la ligne passe **en premier**. |
| 3.10 | Onglet `stages` avec un en-tête « Stages » | Un stage nommé « Stages » apparaît dans la liste. |
| 3.11 | Onglet nommé `plan ` (espace à la fin) | Message clair « Sheet "plan" not found » — facile à corriger, mais l'espace est invisible. |

---

## 4. ⚪ Installation et environnement *(non testable ici)*

| # | Ce qu'on fait | Ce qui se passe |
|---|---|---|
| 4.1 | Déposer le modèle `.xlsx` dans Drive et l'ouvrir sans le convertir | Le script ne peut ouvrir que des Google Sheets : « could not open the spreadsheet ». |
| 4.2 | Déployer en « Exécuter en tant que : moi » | Une personne en **lecture seule** sur la feuille peut la **modifier** via le Gantt, avec vos droits. |
| 4.3 | Mettre à jour le code sans publier de nouvelle version | L'URL `/exec` sert toujours l'**ancien** code. |
| 4.4 | Fuseau du projet Apps Script ≠ fuseau de la feuille | Le Gantt et la feuille affichent des dates **décalées d'un jour**. À aligner dans Paramètres du projet et Fichier → Paramètres. |
| 4.5 | Réseau d'entreprise qui bloque `cdn.tailwindcss.com` ou Google Fonts | Page **sans mise en forme**. Le Gantt reste utilisable : il a sa propre feuille de style. (Observé dans l'environnement de développement.) |
| 4.6 | Feuille non partagée avec la personne | « Could not open ». Le mode de secours (GViz) exige un partage par lien, et il est en **lecture seule**. |
| 4.7 | Laisser le portfolio ouvert à tous | Toute personne qui ouvre l'application peut **modifier ou supprimer** le registre partagé et les jeux de plans. |
| 4.8 | Deux personnes modifient le même livrable en même temps | La **dernière écriture gagne**. Un Ctrl+Z peut écraser une modification plus récente faite par quelqu'un d'autre. |
| 4.9 | Beaucoup d'onglets ouverts en rafraîchissement automatique à 5 s | Chaque rafraîchissement est une exécution Apps Script, soumise aux quotas Google. En cas d'erreurs « trop d'appels », passer à 10 ou 30 s. |
| 4.10 | Ouvrir le planner pour la première fois | La lecture seule est activée par défaut : « je n'arrive pas à déplacer les barres ». |

---

## 5. Plans commencés avec la première version

| # | Ce qui les concerne |
|---|---|
| 5.1 | **Dates décalées d'un jour.** La première version avait un défaut de fuseau horaire : en France, chaque déplacement de barre enregistrait **la veille** (reproduit lors de la reprise du code : un livrable déplacé au 1er janvier était écrit au 31 décembre). Ces dates sont toujours dans la feuille, et rien ne les distingue d'une date tapée : vérifier celles des livrables déplacés avec l'ancienne version. |
| 5.2 | **En-têtes désormais lus.** La première version lisait les colonnes A à H par position et ignorait leurs en-têtes ; la nouvelle les lit par nom. Des en-têtes français classiques en A–H fonctionnent (vérifié), mais une feuille de la première version est la plus exposée aux pièges 1.2 et 1.3 : ses en-têtes n'ont jamais compté jusqu'ici. |
| 5.3 | **Colonne M** : désormais lue comme Consumed si elle n'a pas d'en-tête reconnu, et écrasée par les saisies de temps (1.4). |
| 5.4 | **Base FTE** : 1 560 h → 1 580 h. Les chiffres en FTE baissent de 1,3 %. |
| 5.5 | **Refs souvent absentes** : lignes `Track_N` renommées à chaque insertion (3.3), et livrables retrouvés par leur titre — deux titres identiques ne se distinguent pas. |

---

## 6. Correctifs proposés, par priorité

| # | Correctif | Règle | Effort |
|---|---|---|---|
| 1 | N'écrire **que** les cellules modifiées, jamais un bloc relu puis réécrit | 1.1 (formules effacées dans des cellules non touchées) | faible |
| 2 | Ne plus écrire le stage dans l'onglet `tracks` lors d'un déplacement de ligne ; un changement de stage dans l'éditeur efface la surcharge | 1.6 | faible |
| 3 | Lecture des colonnes : le premier en-tête reconnu l'emporte ; une position par défaut n'est jamais reprise si un autre en-tête l'occupe ; Consumed seulement par son en-tête ; retirer les noms ambigus (`done`, `actual`, `code`, `name`, `nom`, `item`, `no`) ; afficher les colonnes reconnues à la connexion | 1.2, 1.3, 1.4, 5.2, 5.3 | moyen |
| 4 | Confirmation, et copie de l'ancienne baseline dans un onglet caché, avant Re-capture et Clear | 1.5 | faible |
| 5 | Prévenir avant d'écraser une cellule qui contient une formule | 1.1 (dates calculées) | faible |
| 6 | Un **contrôle des données** au chargement : Refs en double ou vides, stages inconnus, unités absentes de `capacity`, devises non reconnues, montants ou dates en texte, dates hors 2000–2100, gros montants sans devise | sections 2 et 3 | moyen |
| 7 | Annulation (Ctrl+Z) des déplacements de ligne | 3.8 | faible |
| 8 | Portfolio : détecter un plan enregistré deux fois, comparer les unités sans tenir compte de la casse, expliquer un plan vidé par « seulement l'unité de chaque personne » | 2.12, 2.14 | faible |
