# timeliner

Deliverables Gantt planner and scheduler, driven by a Google Sheet.

| Path | What it is |
|---|---|
| `Code/code.gs` | Google Apps Script backend: reads the sheet, writes date changes back. |
| `Code/index.html` | The planner web app served by `doGet`. |
| `Code/portfolio.html` | Read-only portfolio across several plans, served at `?page=portfolio`. |
| `Template/` | A ready-to-use reference workbook (`.xlsx`) plus the schema documentation. |
| `CHANGELOG.md` | Everything fixed and added since the first version (in French). |
| `ERREURS-UTILISATEUR.md` | The mistakes a user can make and what each one actually does, with the fixes to come (in French). |

## Setup

1. Create an Apps Script project containing `code.gs` and two HTML files, `index` and `portfolio`.
2. Deploy it as a web app. Choose **Execute as: the user accessing the web app** so
   Google enforces each person's real rights on the sheet — the in-app Read-Only
   switch is a convenience, not an access control.
3. Build your data sheet from `Template/timeliner-planner-template.xlsx` — see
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
