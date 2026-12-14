# Reference workbook

`timeliner-planner-template.xlsx` is a ready-to-use workbook for the Deliverables Gantt
Planner. It carries the five tabs the tool reads, a filled-in sample programme, and a
`README` tab repeating this page inside the file.

## Getting started

1. **Google Sheets** — *File → Import → Upload*, then choose *Replace spreadsheet*.
   **Excel** — just open it.
2. Replace the sample rows with your own. Nothing needs renaming or moving.
3. Share the sheet with the account running the planner: *Editor* to drag bars and have
   the change written back, *Viewer* for read-only.
4. Paste the sheet URL into the planner's **Connect** dialog.

The `README` tab is ignored by the planner and can be deleted.

## Tabs

The tool matches tab names in lowercase and finds them under no other spelling.

| Tab | Header row? | Content |
|---|---|---|
| `plan` | yes, row 1 | One deliverable per row, from row 2. The only mandatory tab. |
| `stages` | **no** | Column A from **row 1**: stage names, in top-to-bottom chart order. |
| `gates-system` | yes, row 1 | `A` = gate name, `B` = date. Red dashed line. |
| `gates-hc` | yes, row 1 | Same shape. Purple dashed line, H/C badge. |
| `mg-hc` | yes, row 1 | Same shape. Orange dotted line, H/C badge. |
| `tracks` | written by the tool | **Optional.** `A` = line id, `B` = label, `C` = order, `D` = stage. |
| `capacity` | yes, row 1 | **Optional.** `A` = unit, `B` = from, `C` = to, `D` = hours (under 50: FTE), `E` = booked, `F` = booked on. |
| `baseline` | written by the tool | **Optional.** Filled in by “Capture baseline”. Matched by Ref. |

`stages` is the one tab with no header: row 1 is already data. A stage with no deliverable
is simply not drawn. Extra tabs of your own are safe — only these five are read.

## Columns of `plan`

| Col | Header | Meaning |
|---|---|---|
| A | **Ref** | Your own reference, and what identifies the deliverable. It is also the name of the chart row it gets, unless `C` says otherwise. |
| B | Title | Shown on the bar. Square brackets are stripped. |
| C | Line | **Hidden, and written by the planner.** Leave it empty. See below. |
| D | Stage | Which band the row sits in. Fill on the row's first deliverable; the rest inherit. |
| E | Amount | A number: man-hours, or money when `K` says `EUR`. |
| F | Start | A real date, or `N/A` to park the row. |
| G | End | A real date, inclusive. |
| H | Comment | Free text; appears in the tooltip and after the title. |
| I | Owner | Free column, **ignored** by the planner. |
| J | Status | Free column, **ignored** by the planner. |
| K | Currency | `EUR` (or `euro`, `€`) marks a monetary item. Anything else, blank included, means man-hours. |
| L | Unit | Department or team. Drives the filter chips and colours. Blank becomes `Unassigned`. |
| M | Consumed | Hours actually booked, **cumulative** since the deliverable started. Fills the bar against the plan. Read **only under this header** (or Spent, Booked, Consommé): without it booking is off, rather than written into a column of yours. |
| N | Predecessor | **Optional.** The ref of the deliverable this one follows — several separated by commas when it waits for more than one. Drawn as a dashed line from the end of that one to the start of this one; when that one slips in the planner, this one is pushed to the next working day after it ends, and so on down the chain. Read only under this header (or After, Après, Prédécesseur); linking from the planner adds the column when it is missing. |

Columns are found by their header, so they can be moved — the planner recognises
`Title/Titre`, `Line/Track/Lane`, `Stage/Phase`, `Amount/Montant`, `Start/Début/Date de début`,
`End/Fin/Date de fin`, `Currency/Devise`, `Unit/Département`, `Consumed/Consommé` among
others. Three rules keep this safe:

- the **first** column with a recognised header wins, so a later column of yours never
  takes a field over;
- a column whose header is not recognised is read at its usual position **only if** no
  recognised column sits there — otherwise the field counts as missing, and a missing
  Start or End stops the load with a message rather than reading the wrong column;
- headers that could name a column of your own are not recognised at all: `Nom`, `Name`,
  `Code`, `Item`, `Done`, `Actual`, `Réalisé`. Call your own columns what you like.

The planner's **Data check** (⚠ in the toolbar) lists the column each field was read from.

## The four rules that matter

**A deliverable gets a chart row of its own, named after its `Ref`.** Column `C` is
hidden and you are not meant to type in it. Leave it empty and the deliverable is alone
on a row called after column `A`; if `A` is empty too, the row falls back to the sheet
position (`Track_1`, `Track_2`…), which works but tells you nothing. A value in `C`
always wins, and the planner is what puts one there: drag a bar onto another
deliverable's row and the row's name is written into `C` for you.

**A row can hold several deliverables.** Any that share a value in column `C` stack on
the same line — the usual case being a sequence of stages on one thread of work. Two
that overlap in time are flagged as a **collision** (red, pulsing): it means the same
thread is booked twice. To pull one back out, drop it on the seam between two rows and
it gets a row of its own again, named after its `Ref`.

**A row belongs to exactly one stage.** The stage is taken from the first deliverable on
that row that declares one, and applied to the rest. Leave `D` blank on the follow-up
rows — that is the intended use. Do not spread one row across several stages; give the
later work a row of its own instead.

**A row is only plotted when both dates are readable.** `N/A` or blank parks it; the count
of skipped rows is reported when the sheet loads. Type real dates — `dd/mm/yyyy` and
`yyyy-mm-dd` text are also understood, but real dates remove any ambiguity.

**Effort is spread evenly over a deliverable's days.** That is how the monthly FTE curve and
the per-year summary are built. The conversion is **1580 h/year = 1 FTE** (131.7 h/month),
fixed in the code — not a cell you can change.

## Links between deliverables

A link is a ref in the `Predecessor` column, not a formula: it survives inserted rows
and moved dates, and the planner keeps it. A linked deliverable never starts before the
one it follows has ended. Moving or extending a deliverable in the planner pushes
whatever follows it and would now start too early to the next working day after it
ends — Monday when it ends on a Friday — keeping its length, all the way down the chain,
while anything with room to spare stays where it is; one Ctrl+Z puts everything back.
A date changed directly in the sheet pushes nothing: the link is drawn in red, the data
check lists it, and its panel pushes what follows in one click. The data check also
reports a ref that is not in the plan, a ref used by several rows, a deliverable said to
follow itself, a loop, and a link to a deliverable with no dates.

## What the sample shows

A fictitious product-development programme, Jan 2026 → Dec 2027: 26 rows over 5 stages,
19 chart rows and 7 units, 12 gates across the three gate tabs. It deliberately includes a
follow-up row inheriting its stage (`TRK-01`), four `EUR` items, two zero-effort
deliverables (hidden until the *0-Mh* toggle is on), and one parked `N/A` row. It contains
no collision, so a clean import shows no red. Twelve deliverables follow another one
(`Predecessor`, column N), along their lines and across them; `D-020` waits for two.

Colour coding on the `plan` tab is conditional formatting, purely for your benefit in the
spreadsheet — the planner does not read it:

- amber — parked row, no usable dates
- red — the end date precedes the start date
- green — monetary item

The `README` tab also carries a live cross-check block (totals, FTE-years, horizon, hours
booked) recomputed with formulas, so you can confirm the numbers the planner displays.

The `capacity` sample allocates hours phase by phase, with one row in FTE (Software's
second, `1`). Every unit is comfortable except Software in summer 2026, deliberately
short, so the Capacity view shows four months over. Its `Booked` figures, read on
30 Nov 2026, give the tracking bar something to say: Electronics just over its
allocation, Software heading over at its pace, Systems well under, the rest on track.

## The optional tabs

**`tracks`** holds the top-to-bottom order of the chart rows, one entry per row,
numbered in tens. The planner writes it: drop a bar on the seam between two rows and the
row moves there, and the whole tab is rewritten to match. You never have to type in it.
`Label`, if you do fill one in, is shown instead of the id. `Stage` is used only for a row
none of whose deliverables states a stage — the plan tab always decides. (It used to win,
and since moving a row rewrites this tab, a stage changed afterwards went back on reload.)
A row listed here but used by nobody is simply not drawn. Delete the tab and the order falls back to the order deliverables appear in the
plan — a row the tab says nothing about keeps its place in that order, so a half-filled
tab moves exactly the rows it names and nothing else.

**`capacity`** declares the hours allocated to each unit, as periods rather than a
month grid — a ramp-up is one row, not twelve. `Hours` is the number of hours for
the whole period, `From` to `To`. **A figure under 50 is read as FTE** and turned into
hours over the period: 1 FTE is 1580 h a year, so `1` from October to July (ten months)
is 1317 h — which is how a tab written for the first version, in FTE, keeps working.
Write `40 h` to mean forty hours, `2 FTE` (or `2 ETP`) to be explicit the other way.
Rows for the same unit **add up**, so a baseline team plus a contractor is two rows.
The planner compares this with the effort the plan demands and flags the months
where a unit is short; the Capacity view shows it in FTE or in hours.

`Booked` holds the hours **really** booked so far for that allocation, from your
timesheet — a cumulative total, not this week's — and `Booked on` the date of that
figure. Both are optional, and the planner's ✎ Hours dialog fills them in (adding the
two columns, in the first free columns, to a tab that does not have them). They feed
the **hours tracking** bar above the plan: allocated hours, the theoretical hours due
by today (a line), the hours booked against deliverables (`Consumed`) and the real
hours, with a verdict — over the estimate, heading over at the current pace, within
it, or below the theoretical. Real hours are compared at the date they were read. A
unit with no allocation is measured against the effort its deliverables plan, and
anything left empty is simply not drawn.

A shortfall is judged **per unit and never netted across units**: an idle person in
Purchasing does not cover a missing engineer in Software, so the deficits are summed
rather than cancelled. A month is over capacity when at least one unit is short, even
if the programme balances once every unit is added together. For the same reason the
monthly curve shows demand only — a single capacity line would imply an
interchangeability that does not exist.

Only man-hour deliverables create demand: a line in EUR buys an outcome, it does not
occupy anyone. Delete the tab and the feature switches off.

**`baseline`** is written by the tool, not by hand. Pressing *Capture baseline* in the
Drift view freezes today's dates and amounts here. From then on each bar shows a
hollow ghost where it used to sit, and the Drift view lists what slipped, by how many
days, and how much effort was added or removed. Each entry is matched to its
deliverable by **Ref** (column `H`); `Plan row` only records where it sat at capture
time. A baseline captured before the Ref column existed is matched by title instead.

## Inserting and deleting rows by hand

You can insert a row anywhere in `plan`, or delete one, directly in Google Sheets —
before or after capturing a baseline, with or without the planner open.

- **The baseline follows its deliverables.** Every entry is found again by its Ref, so
  nothing shifts onto the row below. A new row is not part of the baseline until you
  add it (*Add to baseline* in the editor). A row you delete shows up in the Drift view
  as “no longer on the chart”.
- **An open planner does not write onto the wrong row.** Each write says which
  deliverable it is for, by Ref, and the sheet finds it wherever it now sits; the view
  then reloads itself. A deliverable that can no longer be found — its row was deleted
  — is refused with nothing written.
- **Give every deliverable its own Ref.** That is what makes the above exact. Rows
  without a Ref are matched by title, which works as long as titles are unique; two
  ref-less rows with the same title cannot be told apart by anything. The planner
  gives a Ref to every deliverable it creates.

## Editing from the chart

The planner writes back to the `plan` tab:

- drag a bar sideways to reschedule it, or **onto another row** to put it on that line —
  the target track's stage wins, since a track lives under exactly one stage;
- double-click an empty spot on a track to create a deliverable there, on that day;
- the editor changes title, track, stage, dates, **amount, currency and unit**;
- select several bars (click, then Ctrl/Cmd-click or Shift-click) and drag any of them
  to move the whole block by the same number of days, in one batched write;
- book the effort actually spent, per deliverable or all at once through **⏱ Book**;
  the bar fills in proportion to the plan;
- add a single deliverable to the baseline from the editor, which freezes it at today's
  dates and leaves every earlier commitment untouched — re-capturing the whole plan
  would quietly adopt every slip since;
- *Remove from chart* blanks the two date cells only, and leaves a note on the start
  cell with the dates it had. The row, its title and its amount stay in the sheet, and
  setting dates again brings it straight back — nothing is deleted and no row number
  shifts under anyone else's open session;
- a cell holding a **formula** is never overwritten: the planner writes the other cells
  and says which one it kept. A date computed by a formula follows what it is computed
  from, so it cannot be dragged on its own;
- when deliverables overlap on a track, the collision badge proposes a forward-only
  cascade that clears every overlap while keeping each duration, previewed before it
  is applied and undone in one step.

## The data check

When the planner loads, it looks for what makes the chart wrong without anything
looking broken, and shows a ⚠ badge with the rows to look at. It never changes the
sheet for you. It reports, among others: a ref used by several rows (a copied row), a
deliverable without a ref, refs stored as numbers, a stage spelt differently from the
`stages` tab or missing, one unit spelt two ways, work in a unit absent from
`capacity`, a capacity figure between 10 and 49 (read as FTE: probably hours typed
without “h”), a capacity cell it cannot read, a currency it does not recognise, a large amount
with no currency, a negative amount, an ambiguous amount or date typed as text, a date
it cannot read, a year outside 2000–2100, a header row that is missing, a tab read under
a near name, and a Line still named after a ref that was renamed in the sheet.

## Rebuilding

`build_template.py` regenerates the workbook from scratch:

```sh
pip install openpyxl
python3 build_template.py
```

Edit that script rather than the binary when the schema changes, so the template stays
reviewable in git.
