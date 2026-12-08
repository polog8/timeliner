"""Builds the reference workbook for the Deliverables Gantt Planner.

Tab names, column positions and the N/A convention are dictated by
Code/code.gs (SHEET_NAMES, PLAN_DEFAULT_COLS, COLUMN_ALIASES, parseDateVal).
"""
import datetime as dt
from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

OUT = "timeliner-planner-template.xlsx"   # written next to this script
LAST = 120                      # rows reserved for data on the plan tab
FONT = "Arial"

INK        = "1F2937"
MUTED      = "6B7280"
HEADER_BG  = "1E3A8A"
HEADER_FG  = "FFFFFF"
INPUT_BG   = "FFF9DB"           # cells the user fills in
EUR_BG     = "ECFDF5"
SKIP_BG    = "FEF3C7"
ERR_BG     = "FEE2E2"
RULE       = "CBD5E1"

thin = Side(style="thin", color=RULE)
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)

STAGES = [
    "Stage 1 - Concept & Requirements",
    "Stage 2 - Design & Architecture",
    "Stage 3 - Industrialisation",
    "Stage 4 - Validation & Qualification",
    "Stage 5 - Ramp-up & Closure",
]

UNITS = ["Program", "Systems", "Mechanical", "Electronics", "Software", "Quality", "Purchasing"]

D = dt.date
# Ref, Title, Line, Stage, Amount, Start, End, Comment, Owner, Status, Currency, Unit
#
# The Line column is deliberately almost empty, and hidden in the sheet. A row
# that leaves it blank gets a chart line of its own, named after its Ref - so
# filling the plan in means filling in a ref and a title, never a track name.
# The only rows that carry a value are the ones deliberately sharing a line
# with an earlier deliverable, and even those were written by the planner when
# somebody dragged a bar onto another row.
PLAN = [
    ("D-001", "Market & customer requirements",      "", STAGES[0],    320, D(2026,1,5),  D(2026,2,27),  "Voice-of-customer workshops",              "A. Martin", "Done",        "",    "Program",    320),
    ("D-002", "System requirements specification",   "D-001", "",           480, D(2026,3,2),  D(2026,4,30),  "Stage left blank: inherited from D-001",   "A. Martin", "In progress", "",    "Systems",    290),
    ("D-003", "Feasibility & concept trade-off",     "", STAGES[0],    260, D(2026,1,12), D(2026,3,13),  "Three concepts compared",                  "L. Dubois", "Done",        "",    "Systems",    275),
    ("D-004", "Regulatory & homologation study",     "", STAGES[0],  18000, D(2026,2,2),  D(2026,3,31),  "External consultancy, fixed price",        "C. Nguyen", "Done",        "EUR", "Quality",      0),
    ("D-005", "Mechanical architecture & CAD",       "", STAGES[1],    960, D(2026,4,6),  D(2026,7,31),  "",                                         "P. Roy",    "In progress", "",    "Mechanical", 540),
    ("D-006", "Detailed mechanical drawings",        "D-005", "",           640, D(2026,8,3),  D(2026,10,30), "Dragged onto D-005's line",          "P. Roy",    "Not started", "",    "Mechanical", 0),
    ("D-007", "Electronics board design",            "", STAGES[1],    720, D(2026,4,6),  D(2026,8,28),  "Two board revisions planned",              "S. Keller", "In progress", "",    "Electronics",430),
    ("D-008", "Prototype PCB manufacturing",         "D-007", "",         45000, D(2026,9,1),  D(2026,10,16), "Supplier quote Q-2291",                    "S. Keller", "Not started", "EUR", "Purchasing", 0),
    ("D-009", "Embedded firmware v1",                "", STAGES[1],    880, D(2026,5,4),  D(2026,9,30),  "",                                         "M. Okafor", "In progress", "",    "Software",   610),
    ("D-010", "Diagnostics & test software",         "", STAGES[1],    400, D(2026,6,1),  D(2026,9,30),  "",                                         "M. Okafor", "Not started", "",    "Software", 0),
    ("D-011", "Design review documentation pack",    "", STAGES[1],      0, D(2026,7,1),  D(2026,7,31),  "Zero effort: hidden until the 0-Mh toggle","C. Nguyen", "Not started", "",    "Quality", 0),
    ("D-012", "Tooling specification",               "", STAGES[2],    300, D(2026,10,1), D(2026,12,18), "",                                         "P. Roy",    "Not started", "",    "Mechanical", 0),
    ("D-013", "Injection tooling purchase",          "D-012", "",        128000, D(2027,1,4),  D(2027,4,30),  "Long-lead item",                           "J. Silva",  "Not started", "EUR", "Purchasing", 0),
    ("D-014", "Assembly line concept",               "", STAGES[2],    540, D(2026,11,2), D(2027,2,26),  "",                                         "J. Silva",  "Not started", "",    "Mechanical", 0),
    ("D-015", "Supplier qualification",              "", STAGES[2],    380, D(2026,11,2), D(2027,3,31),  "Six suppliers in scope",                   "J. Silva",  "Not started", "",    "Purchasing", 0),
    ("D-016", "Firmware v2 - production intent",     "", STAGES[2],    520, D(2026,11,2), D(2027,3,31),  "",                                         "M. Okafor", "Not started", "",    "Software", 0),
    ("D-017", "Environmental & EMC test campaign",   "", STAGES[3],    620, D(2027,3,1),  D(2027,6,30),  "",                                         "C. Nguyen", "Not started", "",    "Quality", 0),
    ("D-018", "External EMC laboratory",             "", STAGES[3],  34000, D(2027,4,1),  D(2027,5,31),  "Accredited lab, fixed price",              "C. Nguyen", "Not started", "EUR", "Quality", 0),
    ("D-019", "Durability & life testing",           "D-017", "",           480, D(2027,7,1),  D(2027,9,30),  "Dragged onto D-017's line",          "C. Nguyen", "Not started", "",    "Quality", 0),
    ("D-020", "Software validation & release",       "", STAGES[3],    460, D(2027,4,1),  D(2027,7,30),  "",                                         "M. Okafor", "Not started", "",    "Software", 0),
    ("D-021", "Safety case & certification file",    "", STAGES[3],    340, D(2027,5,3),  D(2027,8,31),  "",                                         "L. Dubois", "Not started", "",    "Systems", 0),
    ("D-022", "Pilot run & process capability",      "", STAGES[4],    700, D(2027,9,1),  D(2027,11,30), "200 units built",                          "J. Silva",  "Not started", "",    "Mechanical", 0),
    ("D-023", "Production ramp-up support",          "", STAGES[4],    520, D(2027,10,1), D(2027,12,31), "",                                         "J. Silva",  "Not started", "",    "Program", 0),
    ("D-024", "Project closure & lessons learned",   "D-022", "",           120, D(2027,12,1), D(2027,12,23), "Dragged onto D-022's line",          "A. Martin", "Not started", "",    "Program", 0),
    ("D-025", "Spare parts catalogue",               "", STAGES[4],      0, D(2027,11,1), D(2027,12,15), "Zero-effort deliverable",                  "J. Silva",  "Not started", "",    "Purchasing", 0),
    ("D-026", "Post-launch marketing kit",           "", STAGES[4],    150, "N/A",        "N/A",         "Dates not fixed: ignored until both are set","A. Martin","Not started", "",    "Program", 0),
]

# Unit, from, to, hours, booked, booked on. One row per allocation: the hours a
# unit has for the period. Rows for one unit add up, so a reinforcement is one
# more row rather than a rewrite. A figure under 50 is read as FTE and turned
# into hours over the period (1 FTE = 1580 h a year) - Software's second row
# shows it.
CAPACITY = [
    # Sized phase by phase on the sample plan's own demand, with some margin:
    # every unit is comfortable except Software in summer 2026, deliberately
    # short (1250 h for a peak that needs about 1280), so the Capacity view
    # means something the first time it is opened.
    #
    # Booked is what the timesheet said on 30 Nov 2026, so the tracking bar has
    # something to show: Electronics a little over its allocation, Software
    # heading over at its pace, Systems well under, the rest on track.
    ("Program",     D(2026,1,1),  D(2026,2,28),  340,  335,  D(2026,11,30)),
    ("Program",     D(2027,10,1), D(2027,12,31), 900,  None, None),
    ("Systems",     D(2026,1,1),  D(2026,4,30),  1200, 700,  D(2026,11,30)),
    ("Systems",     D(2027,5,1),  D(2027,8,31),  360,  None, None),
    ("Mechanical",  D(2026,4,1),  D(2026,12,31), 3050, 2450, D(2026,11,30)),
    ("Mechanical",  D(2027,1,1),  D(2027,2,28),  300,  None, None),
    ("Mechanical",  D(2027,9,1),  D(2027,11,30), 720,  None, None),
    ("Electronics", D(2026,4,1),  D(2026,8,31),  800,  830,  D(2026,11,30)),
    ("Software",    D(2026,5,1),  D(2026,9,30),  1250, 1240, D(2026,11,30)),
    ("Software",    D(2026,10,1), D(2027,7,31),  1,    380,  D(2026,11,30)),   # 1 FTE = 1316.7 h over 10 months
    ("Quality",     D(2027,3,1),  D(2027,9,30),  1150, None, None),
    ("Purchasing",  D(2026,11,1), D(2027,3,31),  400,  None, None),
]

GATES = {
    "gates-system": [("SR1 - Concept freeze", D(2026,4,15)), ("SR2 - Design freeze", D(2026,10,15)),
                     ("SR3 - Industrialisation gate", D(2027,3,15)), ("SR4 - Production release", D(2027,10,15))],
    "gates-hc":     [("HC-R1 - Requirements review", D(2026,3,16)), ("HC-R2 - Preliminary design review", D(2026,7,15)),
                     ("HC-R3 - Critical design review", D(2026,11,16)), ("HC-R4 - Test readiness review", D(2027,5,14))],
    "mg-hc":        [("MG1 - Maturity level 1", D(2026,6,15)), ("MG2 - Maturity level 2", D(2026,12,15)),
                     ("MG3 - Maturity level 3", D(2027,6,15)), ("MG4 - Maturity level 4", D(2027,11,15))],
}

wb = Workbook()


def style_header(ws, row, ncols):
    for c in range(1, ncols + 1):
        cell = ws.cell(row=row, column=c)
        cell.font = Font(name=FONT, bold=True, color=HEADER_FG, size=10)
        cell.fill = PatternFill("solid", fgColor=HEADER_BG)
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = BOX


# ---------------------------------------------------------------- README ---
readme = wb.active
readme.title = "README"
readme.sheet_view.showGridLines = False
readme.column_dimensions["A"].width = 3
readme.column_dimensions["B"].width = 26
readme.column_dimensions["C"].width = 15
readme.column_dimensions["D"].width = 86
for col in "EF":
    readme.column_dimensions[col].width = 16

def put(ref, value, *, bold=False, size=10, color=INK, fill=None, italic=False, wrap=False, fmt=None):
    cell = readme[ref]
    cell.value = value
    cell.font = Font(name=FONT, bold=bold, size=size, color=color, italic=italic)
    if fill:
        cell.fill = PatternFill("solid", fgColor=fill)
    cell.alignment = Alignment(vertical="top", wrap_text=wrap)
    if fmt:
        cell.number_format = fmt
    return cell

put("B2", "Deliverables Gantt Planner - reference workbook", bold=True, size=16)
put("B3", "Import this file into Google Sheets (File > Import > Upload), then paste the sheet URL into the planner's \"Connect\" dialog.",
    color=MUTED)

put("B5", "How to use this file", bold=True, size=12)
rows_intro = [
    ("1.", "Keep the tab names exactly as they are: plan, stages, gates-system, gates-hc, mg-hc. They are matched in lowercase and the planner will not find them under any other name."),
    ("2.", "Replace the sample rows with your own. Nothing else has to be renamed or moved."),
    ("3.", "Yellow cells are the ones you fill in. This README tab is ignored by the planner - you may delete it once you are comfortable with the format."),
    ("4.", "Share the Google Sheet with the account running the planner (Editor if you want to drag bars and have the change written back; Viewer is enough for read-only)."),
]
r = 6
for num, text in rows_intro:
    put(f"B{r}", num, bold=True)
    put(f"C{r}", text, wrap=True)
    readme.merge_cells(f"C{r}:F{r}")
    readme.row_dimensions[r].height = 30
    r += 1

# --- tab reference table
r += 1
tab_head = r
put(f"B{r}", "Tab")
put(f"C{r}", "Header row?")
put(f"D{r}", "What the planner reads")
style_header(readme, r, 4)
readme.merge_cells(start_row=r, start_column=4, end_row=r, end_column=6)
r += 1
tabs = [
    ("plan", "Yes, row 1", "One row per deliverable, from row 2 down. This is the only mandatory tab."),
    ("stages", "NO", "Column A, from row 1: the stage names in the order they should appear top-to-bottom in the chart. Duplicates are ignored."),
    ("gates-system", "Yes, row 1", "A = gate name, B = date, from row 2. Drawn as a red dashed line."),
    ("gates-hc", "Yes, row 1", "Same shape. Drawn as a purple dashed line with an H/C badge."),
    ("mg-hc", "Yes, row 1", "Same shape. Drawn as an orange dotted line with an H/C badge."),
    ("tracks", "Written by the tool", "OPTIONAL. A = line id, B = label, C = order, D = stage. Holds the top-to-bottom order of the chart rows. Rewritten whenever you drag a row to a new position; you never have to type in it."),
    ("capacity", "Yes, row 1", "OPTIONAL. A = unit, B = from, C = to, D = hours allocated over the period (a figure under 50 is read as FTE: 1 FTE = 1580 h a year), E = hours really booked, F = date of that figure. Rows for one unit add up. Drives the Capacity view and the hours tracking bar."),
    ("baseline", "Written by the tool", "OPTIONAL. Filled in when you press \u201cCapture baseline\u201d. Freezes the plan so the Drift view can show what moved since. Matched by Ref, so rows can be inserted in the plan afterwards. A Re-capture or Clear keeps the previous one in a hidden \u201cbaseline-previous\u201d tab, restorable from the Drift view."),
]
for name, hdr, desc in tabs:
    put(f"B{r}", name, bold=True)
    put(f"C{r}", hdr, color="B45309" if hdr == "NO" else MUTED)
    put(f"D{r}", desc, wrap=True)
    readme.merge_cells(start_row=r, start_column=4, end_row=r, end_column=6)
    for c in range(2, 7):
        readme.cell(row=r, column=c).border = BOX
    readme.row_dimensions[r].height = 28
    r += 1

# --- column reference table
r += 1
put(f"B{r}", "Columns of the \"plan\" tab", bold=True, size=12)
r += 1
col_head = r
put(f"B{r}", "Column")
put(f"C{r}", "Header")
put(f"D{r}", "Meaning")
style_header(readme, r, 4)
readme.merge_cells(start_row=r, start_column=4, end_row=r, end_column=6)
r += 1
cols = [
    ("A", "Ref", "Your own reference. Used as the track ID only when column C is empty; otherwise free text."),
    ("B", "Title", "Shown on the bar. Square brackets are stripped out."),
    ("C", "Line", "HIDDEN, AND FILLED IN FOR YOU. Leave it empty and the deliverable gets a chart row of its own, named after its Ref. The planner writes a value here only when you drag a bar onto another deliverable's row, which is how two share a line; two that then overlap in time are flagged as a collision."),
    ("D", "Stage", "Which band the track belongs to. Fill it on the track's first row only - the other rows inherit it. A track belongs to exactly one stage, so do not spread one track across several stages."),
    ("E", "Amount", "A number. Man-hours when column K is empty, a monetary amount when column K says EUR."),
    ("F", "Start", "A real date. Type N/A (or leave blank) to park a deliverable: the row is then skipped."),
    ("G", "End", "A real date, inclusive. If it is earlier than the start the planner swaps the two."),
    ("H", "Comment", "Free text, shown in the tooltip and in brackets after the title."),
    ("I", "Owner", "Free column, IGNORED by the planner. Yours to use."),
    ("J", "Status", "Free column, IGNORED by the planner. Yours to use."),
    ("K", "Currency", "EUR (or euro / the euro sign) marks a monetary item, drawn in green and totalled separately. Anything else, including blank, means man-hours."),
    ("L", "Unit", "Department or team. Drives the filter chips and the per-unit colour. Blank becomes \"Unassigned\"."),
    ("M", "Consumed", "Hours actually booked against the deliverable since it started, cumulative - not this week's hours. Fills the bar in proportion to the plan. Read only under this header (or Spent / Booked / Consommé): without it, booking is off rather than written into somebody else's column."),
]
for letter, hdr, desc in cols:
    put(f"B{r}", letter, bold=True)
    put(f"C{r}", hdr, bold=True, color="1D4ED8" if letter not in "IJ" else MUTED)
    put(f"D{r}", desc, wrap=True)
    readme.merge_cells(start_row=r, start_column=4, end_row=r, end_column=6)
    for c in range(2, 7):
        readme.cell(row=r, column=c).border = BOX
    readme.row_dimensions[r].height = 26
    r += 1

# --- rules
r += 1
put(f"B{r}", "Rules worth knowing", bold=True, size=12)
r += 1
notes = [
    "Dates: type them as real dates. The planner also reads dd/mm/yyyy and yyyy-mm-dd text, but real dates avoid any ambiguity.",
    "A row is only plotted when BOTH dates are readable. Everything else is skipped and reported in the status bar.",
    "Effort is spread evenly over the days of a deliverable, which is how the monthly FTE curve and the yearly summary are built.",
    "Conversion used by the tool: 1580 h/year = 1 FTE (131.7 h/month). This is a fixed convention in the code, not a cell you can change here. In the capacity tab a figure under 50 is a number of FTE, from 50 up a number of hours; write \u201c40 h\u201d to mean forty hours.",
    "Hours tracking: the bar above the plan compares, unit by unit, the hours allocated (capacity tab), what should have been booked by today if they were spent evenly (the theoretical line), the hours booked against deliverables (Consumed) and the hours really booked (capacity tab, Booked). A measure left empty is simply not drawn; the View menu chooses which ones to show.",
    "To fill this in you need a Ref, a Title, a Stage, an Amount and two dates. Everything else is optional, and column C is written by the planner, not by you.",
    "Columns are found by their header, so they can be moved: the planner recognises, among others, Title/Titre, Line/Track/Lane, Stage/Phase, Amount/Montant, Start/Début/Date de début, End/Fin/Date de fin, Currency/Devise, Unit/Département, Consumed/Consommé. The FIRST column with a recognised header wins. A column whose header is not recognised is read at its usual position only if no recognised column sits there. The planner's Data check lists the column each field was read from.",
    "Formulas are safe: the planner never overwrites a cell that holds one. A date computed by a formula cannot be dragged - change what it is computed from.",
    "Adding extra tabs is safe - only the named tabs are read.",
    "The planner can edit the plan tab back: drag a bar sideways to reschedule it, drag it onto another track to move it there, double-click an empty spot on a track to create a deliverable, and use the editor to change the title, track, stage, dates, amount, currency, unit and comment.",
    "Removing a deliverable from the chart only blanks its two date cells (they become N/A), and a note on the start cell keeps the dates it had. The row, its title and its amount stay in the sheet, and setting dates again brings it straight back.",
    "When the planner opens, its Data check lists what is probably wrong in the sheet - a ref used twice, a stage spelt differently, money without a currency, a date stored as text - with the rows to look at. Nothing is changed for you.",
]
for text in notes:
    put(f"B{r}", "-", bold=True)
    put(f"C{r}", text, wrap=True)
    readme.merge_cells(start_row=r, start_column=3, end_row=r, end_column=6)
    readme.row_dimensions[r].height = 26
    r += 1

# --- live cross-check
r += 1
put(f"B{r}", "Cross-check (recomputed from the plan tab)", bold=True, size=12)
r += 1
put(f"B{r}", "These cells mirror what the planner should display. If a figure looks wrong, the data is wrong.", italic=True, color=MUTED, wrap=True)
readme.merge_cells(start_row=r, start_column=2, end_row=r, end_column=6)
r += 2

# Plain SUMIFS/COUNTIFS wherever possible: dates are numbers, so ">=1" selects a
# readable date and rejects "N/A", which is exactly the planner's skipping rule.
checks = [
    ("Deliverables listed",     f'=COUNTA(plan!$B$2:$B${LAST})', "0"),
    # Both dates readable is exactly the planner's rule for drawing a row.
    ("Deliverables plotted",    f'=COUNTIFS(plan!$F$2:$F${LAST},">=1",plan!$G$2:$G${LAST},">=1")', "0"),
    ("Rows skipped (no dates)", None, "0"),
    ("Distinct lines plotted", None, "0"),
    ("Total effort (Mh)",       f'=SUMIFS(plan!$E$2:$E${LAST},plan!$K$2:$K${LAST},"<>EUR",plan!$F$2:$F${LAST},">=1",plan!$G$2:$G${LAST},">=1")', "#,##0"),
    ("Equivalent FTE-years",    None, "0.00"),
    ("Total budget (EUR)",      f'=SUMIFS(plan!$E$2:$E${LAST},plan!$K$2:$K${LAST},"EUR",plan!$F$2:$F${LAST},">=1",plan!$G$2:$G${LAST},">=1")', "#,##0"),
    ("Earliest start",          f'=MIN(plan!$F$2:$F${LAST})', "yyyy-mm-dd"),
    ("Latest end",              f'=MAX(plan!$G$2:$G${LAST})', "yyyy-mm-dd"),
    ("Hours on deliverables",   f'=SUM(plan!$M$2:$M${LAST})', "#,##0"),
    ("Hours really booked",     '=SUM(capacity!$E$2:$E$60)', "#,##0"),
]

# Distinct plotted tracks. PLOTTED is 1 for a row the planner draws and 0 otherwise;
# adding (1 - PLOTTED) to the denominator keeps it >= 1, so a parked or empty row
# contributes 0/1 instead of 0/0.
# A row's line is column C when it has one and column A otherwise, which is the
# planner's own rule, so the count has to use the same fallback. COUNTIF cannot
# count distinct values of something it has to compute first, so the comparison
# is done as a matrix: MMULT counts, for each row, how many plotted rows share
# its line, and summing 1/that over the plotted rows gives the distinct count.
# Adding (1 - PLOTTED) to the denominator keeps it >= 1, so a parked or empty
# row contributes 0/1 instead of 0/0.
LINE = f'IF(plan!$C$2:$C${LAST}<>"",plan!$C$2:$C${LAST},plan!$A$2:$A${LAST})'
PLOTTED = (f'(({LINE})<>"")*ISNUMBER(plan!$F$2:$F${LAST})*ISNUMBER(plan!$G$2:$G${LAST})')
SHARED = (
    f'MMULT((({LINE})=TRANSPOSE({LINE}))*TRANSPOSE({PLOTTED}),'
    f'0*ROW(plan!$A$2:$A${LAST})+1)'
)
DISTINCT = f'=SUMPRODUCT({PLOTTED}/({SHARED}+1-{PLOTTED}))' 

check_first = r
for label, formula, fmt in checks:
    put(f"B{r}", label)
    readme.merge_cells(start_row=r, start_column=2, end_row=r, end_column=3)
    cell = readme[f"D{r}"]
    if label == "Rows skipped (no dates)":
        cell.value = f"=D{check_first}-D{check_first + 1}"
    elif label == "Distinct lines plotted":
        cell.value = DISTINCT
    elif label == "Equivalent FTE-years":
        cell.value = f"=D{check_first + 4}/1580"
    else:
        cell.value = formula
    cell.font = Font(name=FONT, bold=True, size=10, color="1D4ED8")
    cell.number_format = fmt
    cell.alignment = Alignment(horizontal="left")
    for c in (2, 3, 4):
        readme.cell(row=r, column=c).border = BOX
    r += 1

r += 1
put(f"B{r}", "Sample data is illustrative only - a fictitious product-development programme. Replace it entirely.",
    italic=True, color=MUTED)
readme.merge_cells(start_row=r, start_column=2, end_row=r, end_column=6)


# ------------------------------------------------------------------ plan ---
plan = wb.create_sheet("plan")
headers = ["Ref", "Title", "Line", "Stage", "Amount", "Start", "End", "Comment", "Owner", "Status", "Currency", "Unit", "Consumed"]
widths  = [10, 40, 11, 34, 11, 12, 12, 42, 12, 13, 11, 14, 12]
for i, (h, w) in enumerate(zip(headers, widths), start=1):
    plan.cell(row=1, column=i, value=h)
    plan.column_dimensions[get_column_letter(i)].width = w
style_header(plan, 1, len(headers))
plan.row_dimensions[1].height = 24
plan.freeze_panes = "C2"
# The planner writes this column; nobody types in it, so it stays out of sight.
plan.column_dimensions["C"].hidden = True

for ri, row in enumerate(PLAN, start=2):
    for ci, value in enumerate(row, start=1):
        cell = plan.cell(row=ri, column=ci, value=value if value != "" else None)
        cell.font = Font(name=FONT, size=10, color=INK)
        cell.border = BOX
        cell.alignment = Alignment(vertical="center",
                                   horizontal="right" if ci == 5 else ("center" if ci in (3, 6, 7, 10, 11) else "left"))
        if ci == 5:
            cell.number_format = "#,##0"
        if ci in (6, 7) and isinstance(value, dt.date):
            cell.number_format = "yyyy-mm-dd"

# Blank rows stay ready to type into.
for ri in range(2 + len(PLAN), LAST + 1):
    for ci in range(1, len(headers) + 1):
        cell = plan.cell(row=ri, column=ci)
        cell.font = Font(name=FONT, size=10, color=INK)
        cell.border = BOX
        if ci == 5:
            cell.number_format = "#,##0"
        if ci in (6, 7):
            cell.number_format = "yyyy-mm-dd"

dv_currency = DataValidation(type="list", formula1='"EUR,MH"', allow_blank=True, showErrorMessage=False)
dv_currency.prompt = "EUR = monetary item. Blank or MH = man-hours."
dv_currency.promptTitle = "Currency"
plan.add_data_validation(dv_currency)
dv_currency.add(f"K2:K{LAST}")

dv_unit = DataValidation(type="list", formula1='"' + ",".join(UNITS) + '"', allow_blank=True, showErrorMessage=False)
dv_unit.prompt = "Department or team. Blank becomes Unassigned."
dv_unit.promptTitle = "Unit"
plan.add_data_validation(dv_unit)
dv_unit.add(f"L2:L{LAST}")

dv_stage = DataValidation(type="list", formula1=f"=stages!$A$1:$A${len(STAGES) + 10}",
                          allow_blank=True, showErrorMessage=False)
dv_stage.prompt = "Pick a stage from the stages tab. Leave blank to inherit the track's stage."
dv_stage.promptTitle = "Stage"
plan.add_data_validation(dv_stage)
dv_stage.add(f"D2:D{LAST}")

body = f"A2:L{LAST}"
# Monetary rows in green, parked rows in amber, an end before its start in red.
plan.conditional_formatting.add(body, FormulaRule(
    formula=[f'AND($B2<>"",OR($F2="",$G2="",UPPER($F2&"")="N/A",UPPER($G2&"")="N/A"))'],
    fill=PatternFill("solid", fgColor=SKIP_BG), stopIfTrue=False))
plan.conditional_formatting.add(body, FormulaRule(
    formula=[f'AND(ISNUMBER($F2),ISNUMBER($G2),$G2<$F2)'],
    fill=PatternFill("solid", fgColor=ERR_BG), stopIfTrue=False))
plan.conditional_formatting.add(body, FormulaRule(
    formula=[f'UPPER($K2&"")="EUR"'],
    fill=PatternFill("solid", fgColor=EUR_BG), stopIfTrue=False))

plan["B1"].comment = Comment(
    "One row per deliverable, from row 2 down.\n"
    "Amber = parked (no usable dates, skipped by the planner).\n"
    "Red = the end date precedes the start date.\n"
    "Green = monetary item (column K = EUR).", "Template", height=120, width=300)
plan["C1"].comment = Comment(
    "Deliverables sharing a track are drawn on the same chart row.\n"
    "Two that overlap in time are flagged as a collision.", "Template", height=90, width=280)


# ---------------------------------------------------------------- stages ---
stages = wb.create_sheet("stages")
stages.column_dimensions["A"].width = 40
stages.column_dimensions["C"].width = 60
for i, name in enumerate(STAGES, start=1):
    cell = stages.cell(row=i, column=1, value=name)
    cell.font = Font(name=FONT, size=10, color=INK)
    cell.fill = PatternFill("solid", fgColor=INPUT_BG)
    cell.border = BOX
for i in range(len(STAGES) + 1, len(STAGES) + 11):
    cell = stages.cell(row=i, column=1)
    cell.fill = PatternFill("solid", fgColor=INPUT_BG)
    cell.border = BOX
note = stages.cell(row=1, column=3,
                   value="NO HEADER ROW on this tab: row 1 is already the first stage. "
                         "The order here is the top-to-bottom order of the bands in the chart. "
                         "A stage with no deliverable is simply not drawn.")
note.font = Font(name=FONT, size=10, italic=True, color=MUTED)
note.alignment = Alignment(vertical="top", wrap_text=True)
stages.merge_cells("C1:C4")
stages["A1"].comment = Comment("Row 1 is data, not a header. Do not insert a title row above it.",
                               "Template", height=70, width=260)


# ----------------------------------------------------------------- gates ---
GATE_NOTE = {
    "gates-system": "System review gates - red dashed line.",
    "gates-hc": "H/C review gates - purple dashed line with an H/C badge.",
    "mg-hc": "H/C maturity gates - orange dotted line with an H/C badge.",
}
for tab, entries in GATES.items():
    ws = wb.create_sheet(tab)
    ws.column_dimensions["A"].width = 36
    ws.column_dimensions["B"].width = 14
    ws.column_dimensions["D"].width = 58
    ws.cell(row=1, column=1, value="Gate")
    ws.cell(row=1, column=2, value="Date")
    style_header(ws, 1, 2)
    ws.freeze_panes = "A2"
    for i, (name, date) in enumerate(entries, start=2):
        c1 = ws.cell(row=i, column=1, value=name)
        c2 = ws.cell(row=i, column=2, value=date)
        c2.number_format = "yyyy-mm-dd"
        for c in (c1, c2):
            c.font = Font(name=FONT, size=10, color=INK)
            c.border = BOX
        c2.alignment = Alignment(horizontal="center")
    for i in range(2 + len(entries), 2 + len(entries) + 10):
        for col in (1, 2):
            cell = ws.cell(row=i, column=col)
            cell.border = BOX
            cell.font = Font(name=FONT, size=10)
            if col == 2:
                cell.number_format = "yyyy-mm-dd"
    n = ws.cell(row=2, column=4,
                value=GATE_NOTE[tab] + " Header row in row 1, one gate per row from row 2. "
                      "A gate without a name or without a readable date is ignored. "
                      "Drag a gate tag in the planner (read-only off) and the date is written back here.")
    n.font = Font(name=FONT, size=10, italic=True, color=MUTED)
    n.alignment = Alignment(vertical="top", wrap_text=True)
    ws.merge_cells(start_row=2, start_column=4, end_row=5, end_column=4)

# ------------------------------------------------------------------ tracks ---
# Declared in the order they should appear, spaced by ten so a track can be
# inserted between two without renumbering anything.
tracks_ws = wb.create_sheet("tracks")
for i, (h, w) in enumerate(zip(["Track", "Label", "Order", "Stage"], [12, 34, 9, 34]), start=1):
    tracks_ws.cell(row=1, column=i, value=h)
    tracks_ws.column_dimensions[get_column_letter(i)].width = w
tracks_ws.column_dimensions["F"].width = 70
style_header(tracks_ws, 1, 4)
tracks_ws.freeze_panes = "A2"

# Same rule the backend uses: the Line column when it has a value, the Ref
# otherwise. Undated rows are not drawn, so they get no line.
_track_order = []
for row in PLAN:
    if row[5] == "N/A" or row[6] == "N/A":
        continue
    tid = row[2] or row[0]
    if tid and tid not in _track_order:
        _track_order.append(tid)
for ri, tid in enumerate(_track_order, start=2):
    for ci, value in enumerate((tid, "", (ri - 1) * 10, ""), start=1):
        cell = tracks_ws.cell(row=ri, column=ci, value=value)
        cell.font = Font(name=FONT, size=10, color=INK)
        cell.border = BOX
        cell.fill = PatternFill("solid", fgColor=INPUT_BG)
        if ci == 3:
            cell.alignment = Alignment(horizontal="right")
for ri in range(2 + len(_track_order), 2 + len(_track_order) + 10):
    for ci in range(1, 5):
        cell = tracks_ws.cell(row=ri, column=ci)
        cell.border = BOX
        cell.fill = PatternFill("solid", fgColor=INPUT_BG)
        cell.font = Font(name=FONT, size=10)
tracks_note = tracks_ws.cell(row=2, column=6,
    value="WRITTEN BY THE PLANNER. One row per chart line, in the order the chart draws them. Drop a bar on "
          "the seam between two rows and the line moves there; this tab is rewritten to match, numbered in tens. "
          "You never have to type in it. LABEL, if you fill one in, is shown instead of the id. STAGE is used "
          "only for a line none of whose deliverables states a stage: the plan tab always decides. A line listed "
          "here but used by no deliverable is simply not drawn. Delete the tab and the chart falls back to the "
          "order the deliverables appear in the plan.")
tracks_note.font = Font(name=FONT, size=10, italic=True, color=MUTED)
tracks_note.alignment = Alignment(vertical="top", wrap_text=True)
tracks_ws.merge_cells(start_row=2, start_column=6, end_row=10, end_column=6)

# ---------------------------------------------------------------- capacity ---
cap = wb.create_sheet("capacity")
cap_headers = ["Unit", "From", "To", "Hours", "Booked", "Booked on"]
for i, (h, w) in enumerate(zip(cap_headers, [16, 12, 12, 10, 10, 12]), start=1):
    cap.cell(row=1, column=i, value=h)
    cap.column_dimensions[get_column_letter(i)].width = w
cap.column_dimensions["G"].width = 3
cap.column_dimensions["H"].width = 76
style_header(cap, 1, len(cap_headers))
cap.freeze_panes = "A2"
DATE_COLS = (2, 3, 6)
for ri, values in enumerate(CAPACITY, start=2):
    for ci, value in enumerate(values, start=1):
        cell = cap.cell(row=ri, column=ci, value=value)
        cell.font = Font(name=FONT, size=10, color=INK)
        cell.border = BOX
        cell.fill = PatternFill("solid", fgColor=INPUT_BG)
        if ci in DATE_COLS:
            cell.number_format = "yyyy-mm-dd"
            cell.alignment = Alignment(horizontal="center")
        if ci in (4, 5):
            cell.number_format = "#,##0.##"
            cell.alignment = Alignment(horizontal="right")
for ri in range(2 + len(CAPACITY), 2 + len(CAPACITY) + 12):
    for ci in range(1, len(cap_headers) + 1):
        cell = cap.cell(row=ri, column=ci)
        cell.border = BOX
        cell.fill = PatternFill("solid", fgColor=INPUT_BG)
        cell.font = Font(name=FONT, size=10)
        if ci in DATE_COLS:
            cell.number_format = "yyyy-mm-dd"
cap_fte = cap.cell(row=2 + [r[0] for r in CAPACITY].index("Software") + 1, column=4)
cap_fte.comment = Comment("Under 50, so read as FTE: 1 person for Oct 2026 - Jul 2027, i.e. 1580 / 12 x 10 = 1317 hours.", "Planner")
cap_note = cap.cell(row=2, column=8,
    value="OPTIONAL TAB. The hours allocated to each unit, as periods rather than a month grid: one row per "
          "allocation. HOURS is the number of hours for the whole period, From to To. A figure under 50 is read "
          "as FTE and turned into hours (1 FTE = 1580 h a year) - see Software's second row, one person from "
          "October; write \u201c40 h\u201d to mean forty hours. Rows for the same unit ADD UP. "
          "BOOKED is the total really booked so far, from your timesheet, and BOOKED ON the date of that figure; "
          "both are optional, and the planner's \u270e Hours dialog fills them in for you. "
          "The planner compares all this with the effort the plan demands, month by month (Capacity view), and "
          "with the hours booked, in the tracking bar above the plan. Leave a cell empty and that figure is simply "
          "not shown; delete the tab and both features switch off. Only man-hour deliverables create demand: a "
          "line in EUR buys an outcome, it does not occupy anyone.")
cap_note.font = Font(name=FONT, size=10, italic=True, color=MUTED)
cap_note.alignment = Alignment(vertical="top", wrap_text=True)
cap.merge_cells(start_row=2, start_column=8, end_row=13, end_column=8)

# ---------------------------------------------------------------- baseline ---
base = wb.create_sheet("baseline")
# Ref comes last so that a baseline captured before it existed reads the same.
base_headers = ["Plan row", "Track", "Title", "Start", "End", "Amount", "Captured at", "Ref"]
for i, (h, w) in enumerate(zip(base_headers, [10, 12, 40, 12, 12, 12, 13, 10]), start=1):
    base.cell(row=1, column=i, value=h)
    base.column_dimensions[get_column_letter(i)].width = w
base.column_dimensions["I"].width = 70
style_header(base, 1, len(base_headers))
base.freeze_panes = "A2"
base_note = base.cell(row=2, column=9,
    value="OPTIONAL TAB, WRITTEN BY THE TOOL - do not fill it in by hand. Press \u201cCapture baseline\u201d in "
          "the planner's Drift view and today's dates and amounts are frozen here. From then on every bar "
          "shows a hollow ghost where it used to sit, and the Drift view lists what slipped, by how many "
          "days, and how much effort was added or removed. Re-capturing overwrites it; clearing empties it. "
          "Each entry is matched to its deliverable by REF, so you can insert or delete rows in the plan tab "
          "afterwards: \u201cPlan row\u201d is only where it sat at capture time. "
          "Leave the tab out entirely and the planner just creates it when you first capture.")
base_note.font = Font(name=FONT, size=10, italic=True, color=MUTED)
base_note.alignment = Alignment(vertical="top", wrap_text=True)
base.merge_cells(start_row=2, start_column=9, end_row=9, end_column=9)

wb.save(OUT)
print("written:", OUT)
