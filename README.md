# timeliner

Deliverables Gantt planner and scheduler, driven by a Google Sheet.

| Path | What it is |
|---|---|
| `Code/code.gs` | Google Apps Script backend: reads the sheet, writes date changes back. |
| `Code/index.html` | The planner web app served by `doGet`. |
| `Code/portfolio.html` | Read-only portfolio across several plans, served at `?page=portfolio`. |
| `Template/` | A ready-to-use reference workbook (`.xlsx`) plus the schema documentation. |
| `CHANGELOG.md` | Everything fixed and added since the first version (in French). |
| `ERREURS-UTILISATEUR.md` | The mistakes a user can make, what each one did, and what the tool now does about it (in French). |

## Setup

1. Create an Apps Script project containing `code.gs` and two HTML files, `index` and `portfolio`.
2. Deploy it as a web app. Choose **Execute as: the user accessing the web app** so
   Google enforces each person's real rights on the sheet — the in-app Read-Only
   switch is a convenience, not an access control. After every code update, publish
   a **new version** of the deployment, or the `/exec` URL keeps serving the old code.
3. Build your data sheet from `Template/timeliner-planner-template.xlsx` — upload it to
   Drive and **save it as a Google Sheet** (the script cannot open an `.xlsx`). See
   [`Template/README.md`](Template/README.md) for the schema.
4. Open the web app and paste the sheet URL into the **Connect** dialog.

## How a chart row is decided

Every deliverable gets a row of its own, named after its **Ref** — you never
have to invent or type a track name. Drag a bar onto another deliverable's row
and the two share that row; drop one on the seam between two rows and it gets a
row of its own, placed there. The planner writes those decisions into a hidden
`Line` column and into the `tracks` tab, which is why neither needs filling in
by hand.

## Portfolio page

`?page=portfolio` aggregates several plans read-only. A **set** is a named list
of plans; it is stored by the script, so it follows you between machines, while
*which* set you last opened is remembered by your browser. The **View** menu
holds the tree (subject → person → stage, person → subject → stage, unit first,
and others), the row height, how labels are placed, and what the bar colours
mean. The unit chips narrow the whole page to chosen departments, and
"Only each person's own unit" limits each plan to the deliverables of the unit
its person belongs to.

## Hours tracking

A bar above the plan says, for the units ticked in the filter bar, whether the
hours booked are running over the estimate. It sets four figures side by side:
the **hours allocated** in the `capacity` tab (a figure under 50 there is read
as FTE, 1 FTE = 1580 h a year), the **theoretical** hours due by today if they
were spent evenly (a line), the hours booked **against deliverables** (their
Consumed column) and the hours **really booked**, from the timesheet (the
`capacity` tab's Booked column, filled by hand or with the bar's ✎ Hours
dialog). The verdict reads over the estimate, heading over at the current pace,
within it, or below the theoretical. A unit with no allocation is measured
against the effort its deliverables plan. Anything left empty is simply not
drawn, and the View menu chooses which bars to show. The portfolio puts the same
reckoning, compact, on each subject, person and unit heading.

## Links between deliverables

A deliverable that can only start once another has ended names it in the
`Predecessor` column of the plan tab, by ref — several separated by commas when
it waits for more than one. Because the link is a ref and not a formula or a row
number, it survives inserted rows and moved dates. The planner draws it as a
dashed line from the end of the first to the start of the next, behind the bars
it passes, and red when the next one starts too early.

The rule is that a linked deliverable never starts before the one it follows has
ended. When a deliverable is moved or extended in the planner, whatever follows
it and would now start too early is pushed to the next working day after it
ends, keeping its length, all the way down the chain; anything with room to
spare stays put. One Ctrl+Z puts everything back. A date changed directly in the
sheet pushes nothing: the link turns red, and the ⚠ panel offers to push what
follows in one click. The editor's *Follows (ref)* field sets the link, refuses
an unknown ref or a loop, and adds the column to a sheet that does not have it;
renaming a ref in the editor renames it wherever it is followed. The View menu
hides the lines or switches the pushing off. The portfolio draws the same lines.

## Règles d'utilisation

À donner à toute personne qui reçoit l'outil. Le détail de chaque piège, et de ce que
l'outil fait désormais contre lui, est dans [`ERREURS-UTILISATEUR.md`](ERREURS-UTILISATEUR.md).

**Mise en place**

1. **Convertissez le modèle en Google Sheets** (Fichier → Enregistrer au format Google
   Sheets) : le script n'ouvre pas un `.xlsx`.
2. **Même fuseau horaire** pour le projet Apps Script (Paramètres du projet) et pour la
   feuille (Fichier → Paramètres), sinon les dates diffèrent d'un jour entre les deux.
3. **Déployez en « Exécuter en tant que : l'utilisateur qui accède »**, et publiez une
   nouvelle version après chaque mise à jour du code.

**Dans l'onglet `plan`**

4. **Une Ref unique par livrable, au format texte** (`D-001`, pas `1.1`). Après un
   copier-coller de ligne, **changez la Ref** : c'est elle qui identifie le livrable et
   nomme sa ligne.
5. **Ne supprimez ni la ligne d'en-tête ni la colonne cachée C (« Line »).** Vos propres
   colonnes peuvent aller où vous voulez et s'appeler comme vous voulez.
6. **Montants en heures, en nombres.** Pour de l'argent, mettez `EUR` (ou `€`) dans
   Currency : sinon le montant est compté en heures.
7. **Dates en vraies dates**, année sur 4 chiffres.
8. **Un stage écrit exactement comme dans l'onglet `stages`, sur chaque ligne**, sans
   cellules fusionnées.
9. **Une unité écrite exactement pareil partout** : `plan`, `capacity`, registre du
   portfolio.
10. **Consumed = total cumulé depuis le début**, pas les heures de la semaine. La saisie
    des temps a besoin d'une colonne intitulée « Consumed ».
11. **Les formules sont respectées** : l'outil n'écrase jamais une cellule calculée. Une
    date calculée ne se déplace donc pas à la souris : modifiez ce dont elle dépend.
12. **Enchaînements : la Ref du livrable qui précède dans la colonne Predecessor**
    (plusieurs séparées par des virgules), plutôt qu'une formule de date. Un livrable lié
    ne commence jamais avant la fin de celui qu'il suit : quand celui-ci glisse dans le
    planner, la suite est poussée (Ctrl+Z annule). Une date changée directement dans la
    feuille ne pousse rien : le lien passe en rouge et le panneau ⚠ propose de pousser la
    suite. Renommez une Ref depuis l'éditeur, pas dans la feuille, pour que les liens
    suivent.

**Dans le planner**

13. **Regardez le badge ⚠ (Data check)** après toute modification importante de la
    feuille : il liste ce qui est probablement faux, avec les lignes, et les colonnes lues.
14. **Baseline** : pour un livrable nouveau, *Add to baseline*. *Re-capture* et *Clear*
    demandent confirmation et gardent la précédente, que *Restore previous* rétablit.
15. **Capacity en heures allouées sur la période** (From → To). Un chiffre sous 50 est
    lu comme des FTE (1 FTE = 1580 h par an) ; écrivez « 40 h » pour quarante heures.
    Deux lignes qui se chevauchent pour la même unité s'additionnent.
16. **Heures réellement pointées : le total cumulé**, avec sa date (colonnes Booked et
    Booked on de `capacity`, ou bouton ✎ Hours de la barre de suivi). Rien n'est
    obligatoire : une case vide n'est simplement pas affichée.
17. **À deux sur le même livrable, la dernière écriture gagne** : évitez de modifier la
    même chose en même temps.
