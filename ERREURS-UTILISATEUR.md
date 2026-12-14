# Erreurs d'utilisation : ce qui casse, et ce que l'outil fait désormais

Inventaire des erreurs qu'une personne peut faire avec l'outil — qu'on vienne de le
recevoir ou qu'on ait commencé son plan de dev avec la première version — et de ce
qu'elles provoquent réellement.

**Comment cette liste a été établie.** Chaque erreur des sections 1 à 3 et 5 a été
**reproduite** contre le code : le vrai `code.gs` sur une feuille simulée, et, pour ce
qui se passe à l'écran, la vraie page `index.html` branchée sur ce même backend. La
section 4 (installation, environnement) ne peut pas être testée hors d'un vrai compte
Google : elle décrit des mécanismes connus d'Apps Script, et c'est indiqué.

**Où on en est.** Les correctifs de la section 6 sont appliqués et vérifiés, plus deux
qui manquaient à la première liste (3.7 et 1.7). Chaque point porte son statut :

- ✅ **Corrigé** : l'outil empêche le problème.
- 🔎 **Signalé** : on ne peut pas deviner à la place de la personne, mais le **contrôle
  des données** (badge ⚠ dans la barre d'outils) le détecte au chargement et donne les
  lignes à corriger.
- ⚪ **Hors de portée** : installation, ou discipline que rien ne peut vérifier.

Gravité d'origine : 🔴 corrompait des données · 🟠 chiffres faux sans message ·
🟡 mauvais rangement · ⚪ installation et discipline.

Les **règles à donner à quelqu'un qui reçoit l'outil** sont dans le [README](README.md).

---

## 1. 🔴 Ce qui corrompait des données

### 1.1 Une formule dans l'onglet `plan` — ✅

| Ce qu'on fait | Avant | Maintenant |
|---|---|---|
| End calculé par `=F2+25`, puis on déplace la barre | La formule était remplacée par une date fixe. | La formule est **gardée** ; le début est écrit, la fin suit sa formule, et un message le dit. |
| Amount calculé par une formule, puis on modifie seulement le titre et le début | La formule d'Amount, jamais modifiée, était **effacée** : elle se trouvait entre deux colonnes modifiées. | Seules les cellules modifiées sont écrites : la formule reste. |
| Dates des lignes 3 à 9 en formules, puis un lot déplace les lignes 2 et 10 | Les **7 formules** des lignes 3 à 9 étaient remplacées par leurs valeurs. | Seules les lignes 2 et 10 sont écrites. |
| « Shift all dates » avec des dates en formules | Toutes les formules de dates étaient remplacées. | Les dates en valeurs se décalent ; les formules restent et suivent. |
| « Remove from chart » sur un livrable dont les dates sont calculées | — | Refusé en entier, avec un message, plutôt qu'à moitié. |

### 1.2 Une colonne dont l'en-tête ressemblait à l'un des nôtres — ✅

| Colonne ajoutée | Avant | Maintenant |
|---|---|---|
| « Nom » (le responsable) | Les barres affichaient le nom ; modifier le titre **effaçait le nom du responsable**. | « Nom » n'est plus reconnu ; le titre reste en colonne B. |
| « Code » (code budgétaire) | Le code devenait la Ref. | « Code » n'est plus reconnu. |
| « Done » (case à cocher) | Lue comme heures consommées ; une saisie **écrasait la case**. | « Done » n'est plus reconnu. |
| « Actual » (dates réelles) | Consommé lu : 220 260 000 000 000 h. | « Actual » n'est plus reconnu. |

Et la règle a changé : c'est désormais la **première** colonne reconnue qui l'emporte,
plus la dernière. Une colonne ajoutée à droite ne peut donc plus prendre la place d'une
des nôtres, quel que soit son nom.

### 1.3 Une colonne insérée ou supprimée — ✅ (et 🔎 pour la ligne d'en-tête)

| Ce qu'on fait | Avant | Maintenant |
|---|---|---|
| Colonne « WBS » insérée en A, dates nommées « Date de début » / « Date de fin » | Début lu dans Amount : barre de 1900 à 2026 ; un déplacement écrivait la date **dans Amount**. | « Date de début » / « Date de fin » sont reconnus : tout est lu et écrit au bon endroit. |
| Mêmes colonnes, dates nommées autrement (« Kick-off ») | Idem. | Une position par défaut n'est jamais prise si une autre colonne reconnue l'occupe : le chargement **s'arrête avec un message** au lieu de lire la mauvaise colonne. |
| Colonne cachée C (« Line ») supprimée | Stage lu comme ligne ; regrouper écrivait **dans Stage**. | Chaque livrable a sa ligne ; regrouper est refusé avec « ajoutez une colonne Line ». |
| Ligne d'en-tête supprimée | Le premier livrable disparaissait sans un mot. | 🔎 Signalé : « Row 1 holds a deliverable, not the column headers ». |

Le contrôle des données liste aussi **la colonne d'où chaque champ est lu**, avec son
en-tête, et marque celles qui ne sont trouvées que par leur position.

### 1.4 La colonne M déjà utilisée — ✅

Avant : sans en-tête reconnu, Consumed était cherché en M — une colonne « Budget k€ »
était lue comme heures consommées, puis **écrasée** par la saisie des temps.
Maintenant : Consumed n'est lu que sous son en-tête (`Consumed`, `Spent`, `Booked`,
`Consommé`, `Temps passé`…). Sans elle, la saisie des temps est désactivée avec une
explication, et rien n'est écrit.

### 1.5 Re-capture ou Clear de la baseline — ✅

Avant : un clic, sans confirmation ni annulation, et l'engagement d'origine était perdu.
Maintenant : **confirmation**, copie de la baseline remplacée dans un onglet caché
`baseline-previous`, et bouton **Restore previous** dans la vue Drift. La restauration
est un échange : elle peut elle-même être défaite.

### 1.6 Un stage modifié qui revenait en arrière — ✅

Avant : après un déplacement de ligne, l'onglet `tracks` figeait le stage de chaque
ligne et l'emportait sur le plan ; un stage changé ensuite repassait à l'ancien au
rechargement. Maintenant : **le plan décide** (l'onglet `tracks` ne complète qu'une
ligne sans stage), un déplacement n'écrit plus de stage, et un stage changé dans
l'éditeur s'applique à **toute la ligne** — puisqu'une ligne n'a qu'un stage.

### 1.7 « Remove from chart » — ✅

Les dates passent toujours à `N/A` (c'est ce qui retire le livrable du graphique), mais
une **note sur la cellule** garde maintenant les dates d'avant : « Removed from the chart
on 2026-12-01. Its dates were 2026-01-05 → 2026-01-30. »

---

## 2. 🟠 Ce qui affichait des chiffres faux, sans message

| # | Ce qu'on fait | Ce qui se passe | Statut |
|---|---|---|---|
| 2.1 | 48 000 € saisis avec Currency vide | Comptés comme 48 000 heures = 30,4 FTE-années. | 🔎 tout montant ≥ 5 000 h sans devise |
| 2.2 | Currency `k€`, `€ HT`, `KEUR`, `USD`, `$`, `CHF` | Comptés en heures. Seuls `EUR`, `€`, `euro`, `euros` marquent de l'argent ; `Mh`, `h`, `heures` sont acceptés comme heures. | 🔎 |
| 2.3 | Montant en **texte** `1.200`, `1,200` ou `2k` | Lu 1,2 h ou 2 h. (`1 200` est bien lu 1 200.) | 🔎 avec la valeur lue |
| 2.4 | Montant négatif | Soustrait des totaux. | 🔎 |
| 2.5 | Date en texte `03/04/2026` | Lue jour d'abord : 3 avril. | 🔎 avec la date lue |
| 2.6 | Date en texte avec le mois en toutes lettres | Avant : seuls janvier, mars, septembre, octobre, novembre étaient compris. | ✅ tous les mois français et leurs abréviations (`5 avril 2026`, `1er janv. 2027`) ; 🔎 une date illisible (`TBD`, `Q2 2026`) est citée telle quelle |
| 2.7 | Année 2206 au lieu de 2026 | La frise s'étend sur 180 ans. | 🔎 dates hors 2000–2100 |
| 2.8 | Unité écrite `software` ici et `Software` là | Deux unités ; la mal orthographiée échappe aux alertes de surcharge. | 🔎 orthographes multiples, et travail dans une unité absente de `capacity` |
| 2.9 | Capacity : moins de 50 heures saisies sans unité (`40` pour 40 h) | Depuis que `capacity` est en heures, un chiffre sous 50 est lu comme des FTE : 40 FTE. (Avant, c'était l'inverse : 1580 saisi pour 1 FTE rendait l'unité inépuisable — c'est désormais la bonne façon d'écrire.) | ✅ `40 h` est lu en heures, `2 FTE` / `2 ETP` en FTE ; 🔎 tout chiffre de 10 à 49, avec sa conversion |
| 2.10 | Deux lignes de capacity qui se chevauchent | Leurs heures s'additionnent. | 🔎 (information : c'est voulu, mais c'est dit) |
| 2.11 | Onglet « Gates System » au lieu de `gates-system` | Aucune gate, aucune erreur. | ✅ les onglets sont trouvés malgré la casse, les espaces et les tirets |
| 2.12 | Portfolio : le même plan enregistré deux fois | Effort doublé. | ✅ compté une fois, signalé en tête de page et dans la fenêtre Plans (même sous forme de lien et d'ID) |
| 2.13 | Portfolio : une personne écrite de deux façons | Deux personnes. | ✅ si seules la casse ou les espaces diffèrent ; ⚪ « Mike Okafor » / « M. Okafor » |
| 2.14 | Portfolio : unité du registre ≠ unité du plan, avec « seulement l'unité de chaque personne » | Le plan disparaissait sans un mot. | ✅ comparaison sans casse ; un plan vidé est expliqué, avec les unités qu'il utilise |
| 2.15 | Consumed saisi chaque semaine au lieu du cumul | Le total est remplacé chaque semaine. | ⚪ |
| 2.16 | Amount saisi en jours au lieu d'heures | Effort sous-estimé d'un facteur 7 à 8. | ⚪ |
| 2.17 | Heures réellement pointées (Booked) saisies à la semaine au lieu du cumul | La barre de suivi compare une semaine à des mois d'heures allouées. | ⚪ (comme Consumed : c'est un total depuis le début) |
| 2.18 | « Booked on » oublié, ou chiffre réel jamais remis à jour | Sans date, le chiffre est comparé à la théorie du jour même : un relevé ancien paraît en retard. | ✅ la fenêtre ✎ Hours date d'office un nouveau chiffre ; avec une date, la comparaison se fait à cette date, et une date de plus de 7 jours s'affiche en orange |
| 2.19 | Booked ou une date de `capacity` en texte (`tbd`, `bientôt`) | Le chiffre est ignoré. | 🔎 « cannot read », avec la ligne de `capacity` |
| 2.20 | Heures réelles saisies pour une unité, pas pour l'autre | Comparer ces heures à l'allocation de toutes les unités ferait croire à un grand retard. | ✅ le verdict ne porte que sur les unités qui ont un chiffre réel, et le dit |
| 2.21 | Allocation sans From ni To | Les heures ne peuvent pas être réparties dans le temps. | 🔎 la ligne est signalée et laissée de côté ; la fenêtre ✎ Hours refuse de l'enregistrer |

---

## 3. 🟡 Ce qui se rangeait ou se regroupait mal

| # | Ce qu'on fait | Ce qui se passe | Statut |
|---|---|---|---|
| 3.1 | Copier-coller une ligne sans changer la Ref | Même ligne, collision. | 🔎 « Ref … is used by N rows » |
| 3.2 | Refs `1.1` et `1.10` | Sheets peut stocker les deux comme 1,1. | 🔎 refs stockées comme nombres |
| 3.3 | Ref laissée vide | Lignes `Track_1`, `Track_2`… renommées à chaque insertion. | 🔎 |
| 3.4 | Stage en minuscules (`s1` pour `S1`) | Rangé sous « Others ». | 🔎 avec l'orthographe attendue |
| 3.5 | Stage laissé vide sur les lignes suivantes | Rangé sous « Others » : l'héritage ne vaut que sur une ligne partagée. | 🔎 |
| 3.6 | Cellules Stage fusionnées | Seule la première garde le stage. | 🔎 |
| 3.7 | Renommer la Ref d'un livrable dont la ligne porte le nom | La paire se séparait, ou la ligne partait en bas. | ✅ dans l'éditeur, la ligne est renommée sur place et les autres suivent ; 🔎 renommée dans la feuille, une Line qui porte encore l'ancienne Ref est signalée |
| 3.8 | Déplacer une ligne par erreur, puis Ctrl+Z | Rien ne revenait. | ✅ |
| 3.9 | Ordre de l'onglet `tracks` tapé en texte | Lu 0 : la ligne passait en premier. | 🔎 |
| 3.10 | Onglet `stages` avec un en-tête « Stages » | Un stage « Stages » apparaît. | 🔎 |
| 3.11 | Onglet nommé `plan ` (espace à la fin) | « Sheet "plan" not found ». | ✅ trouvé malgré l'espace |
| 3.12 | Faute de frappe dans Predecessor (`D-01` pour `D-001`) | Le lien est ignoré : rien n'est poussé. | ✅ l'éditeur refuse une Ref inconnue ; 🔎 dans la feuille, « link to a ref that is not in the plan », avec la ligne |
| 3.13 | Ref renommée dans la feuille alors qu'un autre livrable la suit | Le lien pointe vers une Ref qui n'existe plus. | ✅ renommée dans l'éditeur, elle est renommée partout où elle est suivie ; 🔎 renommée dans la feuille, le lien est signalé |
| 3.14 | Deux livrables qui se suivent l'un l'autre (boucle) | Aucun ne pourrait jamais commencer. | ✅ l'éditeur refuse ; 🔎 dans la feuille, la boucle est signalée et rien n'est poussé autour |
| 3.15 | Date changée directement dans la feuille, avant la fin de ce qu'il suit | La suite n'est pas poussée : la feuille n'appelle pas l'outil. | 🔎 le lien est dessiné en rouge, signalé, et le panneau ⚠ pousse la suite en un clic |
| 3.16 | Enchaînement fait par une formule de date (`=G5+3`) | La formule est gardée, donc la date ne se déplace pas à la souris. | ⚪ préférez la colonne Predecessor : l'outil tient alors le lien lui-même |

---

## 4. ⚪ Installation et environnement *(non testable ici, inchangé)*

| # | Ce qu'on fait | Ce qui se passe |
|---|---|---|
| 4.1 | Déposer le modèle `.xlsx` dans Drive sans le convertir | Le script ne peut ouvrir que des Google Sheets. |
| 4.2 | Déployer en « Exécuter en tant que : moi » | Une personne en lecture seule peut modifier la feuille via le Gantt, avec vos droits. |
| 4.3 | Mettre à jour le code sans publier de nouvelle version | L'URL `/exec` sert l'ancien code. |
| 4.4 | Fuseau du projet Apps Script ≠ fuseau de la feuille | Dates décalées d'un jour entre le Gantt et la feuille. |
| 4.5 | Réseau qui bloque `cdn.tailwindcss.com` ou Google Fonts | Page sans mise en forme ; le Gantt reste utilisable. (Observé ici.) |
| 4.6 | Feuille non partagée avec la personne | « Could not open » ; le mode de secours exige un partage par lien et est en lecture seule. |
| 4.7 | Portfolio ouvert à tous | Toute personne qui ouvre l'application peut modifier le registre et les jeux de plans. |
| 4.8 | Deux personnes sur le même livrable en même temps | La dernière écriture gagne ; un Ctrl+Z peut écraser une modification plus récente. |
| 4.9 | Beaucoup d'onglets en rafraîchissement automatique à 5 s | Chaque rafraîchissement est une exécution Apps Script, soumise aux quotas. |
| 4.10 | Première ouverture du planner | Lecture seule activée par défaut. |

---

## 5. Plans commencés avec la première version

| # | Ce qui les concerne | Statut |
|---|---|---|
| 5.1 | Les déplacements faits avec la première version, en France, ont enregistré **la veille** (défaut de fuseau de cette version). Ces dates sont dans la feuille et rien ne les distingue : vérifier les livrables déplacés à l'époque. | ⚪ |
| 5.2 | En-têtes désormais lus par leur nom. Les en-têtes français classiques en A–H fonctionnent ; les noms ambigus ne sont plus reconnus, la première colonne reconnue l'emporte, et le contrôle des données liste les colonnes lues par position. | ✅ |
| 5.3 | Colonne M plus jamais lue ni écrite comme Consumed sans en-tête. | ✅ |
| 5.4 | Base FTE : 1 560 h → 1 580 h, chiffres en FTE − 1,3 %. | ⚪ |
| 5.5 | Refs souvent absentes. | 🔎 |
| 5.6 | Onglet `capacity` en FTE (1, 2.5…) : ces chiffres, sous 50, restent lus comme des FTE et sont convertis en heures. | ✅ |
| 5.7 | Onglet `capacity` sans colonnes Booked, avec la note du modèle à droite : la première saisie d'heures réelles crée les deux colonnes dans les premières colonnes vides, sans toucher à la note. | ✅ |

---

## 6. Correctifs appliqués

| # | Correctif | Règle | Vérification |
|---|---|---|---|
| 1 | N'écrire que les cellules modifiées, par blocs de cellules contiguës, jamais un bloc relu puis réécrit | 1.1 | 7 contrôles backend, 2 de bout en bout |
| 2 | Le plan décide du stage ; un déplacement de ligne n'écrit plus de stage ; un stage changé s'applique à toute la ligne, annulation comprise | 1.6 | backend + bout en bout avec rechargement |
| 3 | Colonnes : la première reconnue l'emporte, une position n'est reprise que si elle est libre, Consumed seulement par en-tête, noms ambigus retirés, en-têtes de dates français ajoutés, refus clair si Start ou End manque, colonnes lues affichées | 1.2, 1.3, 1.4, 5.2, 5.3 | 7 contrôles backend |
| 4 | Confirmation, copie cachée et restauration de la baseline | 1.5 | 8 contrôles backend, 5 de bout en bout |
| 5 | Ne jamais écraser une formule ; dire laquelle a été gardée | 1.1 | backend + bout en bout |
| 6 | Contrôle des données au chargement (badge ⚠ et panneau), mois français compris | sections 2, 3 | 25 contrôles, plus « le modèle ne lève aucun avertissement » |
| 7 | Annuler (Ctrl+Z) un déplacement de ligne | 3.8 | bout en bout, écran et onglet `tracks` |
| 8 | Portfolio : plan en double compté une fois, unités comparées sans casse, plan vidé expliqué, noms unifiés | 2.12, 2.13, 2.14 | 6 contrôles dans la page |
| + | Ref renommée : la ligne est renommée sur place ; dans la feuille, une ligne orpheline est signalée | 3.7 | bout en bout avec rechargement |
| + | « Remove from chart » garde les dates dans une note | 1.7 | backend + bout en bout |

En corrigeant, un défaut ancien de l'éditeur est aussi apparu : il gardait l'identifiant
de ligne même quand la liste affichait « sa propre ligne », ce qui figeait la ligne sur
l'ancienne Ref. C'est corrigé.
