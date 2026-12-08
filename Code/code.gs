/**
 * Deliverables Gantt Planner — Google Apps Script backend.
 *
 * Data model (Google Sheet tabs):
 *   plan          Row 1 = headers, rows 2+ = deliverables.
 *                 Default layout: A=ref, B=title, C=track id, D=stage,
 *                 E=amount, F=start, G=end, H=comment, K=currency, L=unit.
 *                 Any of those can be relocated by naming the header cell
 *                 (see COLUMN_ALIASES below) — headers win over positions.
 *   stages        Column A = ordered stage names (no header row).
 *   gates-system  Row 1 = headers, A=gate name, B=date.
 *   gates-hc      Same shape as gates-system.
 *   mg-hc         Same shape as gates-system.
 *
 * Every public function accepts an optional trailing `sheetIdOrUrl`, so the
 * web app can drive any spreadsheet the user has access to, not just the
 * container-bound one.
 */

var SHEET_NAMES = {
  PLAN: 'plan',
  STAGES: 'stages',
  GATES_SYSTEM: 'gates-system',
  GATES_HC: 'gates-hc',
  MG_HC: 'mg-hc',
  CAPACITY: 'capacity',
  BASELINE: 'baseline',
  BASELINE_PREVIOUS: 'baseline-previous',
  TRACKS: 'tracks'
};

/**
 * The gap left between two track orders. Wide enough that a track can be
 * dropped between two others on its midpoint, over and over, without anything
 * having to be renumbered - which is what keeps the baseline pointing at the
 * tracks it was captured against.
 */
var TRACK_ORDER_STEP = 10;

/** Script-wide key holding the portfolio registry (see getPortfolioPlans). */
var PORTFOLIO_PROPERTY = 'timeliner.portfolio.plans';

/** Script-wide key holding the named portfolio configurations. */
var PORTFOLIO_CONFIGS_PROPERTY = 'timeliner.portfolio.configs';

/**
 * Script properties hold 9 KB per value. Refusing a save that would not fit
 * is better than a silent truncation that loses somebody's configuration.
 */
var PORTFOLIO_CONFIGS_LIMIT = 8500;

/** Gate tabs, in render order, with the type/flag the UI expects. */
var GATE_SOURCES = [
  { sheet: SHEET_NAMES.GATES_SYSTEM, type: 'sys_review', isHc: false },
  { sheet: SHEET_NAMES.GATES_HC, type: 'hc_review', isHc: true },
  { sheet: SHEET_NAMES.MG_HC, type: 'hc_maturity', isHc: true }
];

/**
 * Zero-based fallback positions in the `plan` sheet, used only when a column's
 * header is not recognised AND nothing recognised sits at that position. They
 * are what the first version read, so a sheet built for it keeps working.
 *
 * Consumed has none on purpose: it came later, so in an older sheet column M
 * belongs to somebody else - a budget, a checkbox - and reading it as booked
 * hours, then writing hours over it, is exactly what must not happen. It is
 * read only when a column is headed for it.
 */
var PLAN_DEFAULT_COLS = {
  ref: 0,
  title: 1,
  trackId: 2,
  stage: 3,
  amount: 4,
  start: 5,
  end: 6,
  comment: 7,
  currency: 10,
  unit: 11
};

/** Every field of a deliverable, in sheet order. */
var PLAN_FIELDS = ['ref', 'title', 'trackId', 'stage', 'amount', 'start', 'end', 'comment', 'currency', 'unit', 'consumed'];

/** Without these the plan cannot be drawn at all. */
var REQUIRED_PLAN_FIELDS = ['start', 'end'];

/** What each field is called when a message has to name it. */
var FIELD_LABELS = {
  ref: 'Ref', title: 'Title', trackId: 'Line', stage: 'Stage', amount: 'Amount',
  start: 'Start', end: 'End', comment: 'Comment', currency: 'Currency', unit: 'Unit', consumed: 'Consumed'
};

/**
 * Header labels (lowercase, compared whole) that relocate a column.
 *
 * `ref` and `trackId` are kept strictly apart. They used to share aliases, so a
 * sheet whose column A was headed "Ref" or "ID" had its TRACK column silently
 * pointed at column A: an explicit track sitting in column C was ignored, and
 * moving a deliverable wrote the new track over the reference. A track the
 * sheet states explicitly must always win.
 *
 * Nothing here may plausibly name somebody's own column. "Nom" is the person
 * in charge as often as the deliverable, "Code" a cost code, "Done" or
 * "Réalisé" a status checkbox, "Actual" a date: each of those once took over a
 * column and then had the planner write into it.
 */
var COLUMN_ALIASES = {
  ref: ['ref', 'reference', 'référence', 'id', 'n°'],
  title: ['title', 'deliverable', 'titre', 'livrable', 'intitulé', 'intitule', 'désignation', 'designation'],
  trackId: ['line', 'track', 'track id', 'trackid', 'lane', 'piste', 'ligne'],
  stage: ['stage', 'phase', 'etape', 'étape', 'section'],
  amount: ['amount', 'mh', 'effort', 'montant', 'charge', 'quantity', 'qty'],
  start: ['start', 'start date', 'debut', 'début', 'date debut', 'date début', 'date de debut', 'date de début'],
  end: ['end', 'end date', 'fin', 'date fin', 'date de fin', 'finish'],
  comment: ['comment', 'comments', 'commentaire', 'note', 'notes', 'remark'],
  currency: ['currency', 'moneda', 'curr', 'devise', 'unite monetaire'],
  unit: ['unit', 'unidad', 'unite', 'unité', 'dept', 'department', 'departement', 'département', 'service', 'equipe', 'équipe', 'team'],
  consumed: ['consumed', 'spent', 'booked', 'consomme', 'consommé', 'temps passe', 'temps passé',
             'heures consommees', 'heures consommées']
};

var MS_PER_DAY = 24 * 60 * 60 * 1000;
/** Sheets store dates as days since 1899-12-30. */
var SHEETS_EPOCH_UTC = Date.UTC(1899, 11, 30);

/* ------------------------------------------------------------------ */
/* Web app entry point                                                 */
/* ------------------------------------------------------------------ */

function doGet(e) {
  var page = (e && e.parameter && e.parameter.page) || '';
  if (String(page).toLowerCase() === 'portfolio') {
    return createPageOutput_(['portfolio', 'Portfolio', 'PORTFOLIO'])
      .setTitle('Development Plans Portfolio')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1.0')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  return createIndexOutput_()
    .setTitle('Deliverables Gantt Planner')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * The HTML file may be named `index`, `Index` or `INDEX` depending on how the
 * project was created; `createHtmlOutputFromFile` is case sensitive, so try
 * each spelling instead of hard-failing on one.
 */
function createIndexOutput_() {
  return createPageOutput_(['index', 'Index', 'INDEX']);
}

/** Tries each spelling, because createHtmlOutputFromFile is case sensitive. */
function createPageOutput_(candidates) {
  var lastErr = null;
  for (var i = 0; i < candidates.length; i++) {
    try {
      return HtmlService.createHtmlOutputFromFile(candidates[i]);
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error('HTML file "' + candidates[0] + '" not found in this Apps Script project. ' +
    (lastErr ? String(lastErr) : ''));
}

/** URL of this web app, so one page can link to the other. */
function getWebAppUrl() {
  try {
    return ScriptApp.getService().getUrl() || '';
  } catch (err) {
    return '';
  }
}

/* ------------------------------------------------------------------ */
/* Spreadsheet access                                                  */
/* ------------------------------------------------------------------ */

function getSpreadsheet(sheetIdOrUrl) {
  var raw = sheetIdOrUrl === null || sheetIdOrUrl === undefined ? '' : String(sheetIdOrUrl).trim();
  if (raw !== '') {
    var id = extractSpreadsheetId_(raw);
    try {
      return SpreadsheetApp.openById(id);
    } catch (err) {
      throw new Error('Could not open the spreadsheet with ID "' + id + '". ' +
        'Check that the ID is correct and that this account has at least view access.');
    }
  }
  var activeSs = SpreadsheetApp.getActiveSpreadsheet();
  if (activeSs) return activeSs;
  throw new Error('No active Google Sheet found. Connect a Sheet URL or ID first.');
}

/** Accepts a full edit URL, a `/d/<id>/` fragment or a bare ID. */
function extractSpreadsheetId_(str) {
  var match = String(str).match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (match) return match[1];
  match = String(str).match(/[?&]id=([a-zA-Z0-9-_]+)/);
  if (match) return match[1];
  return String(str).replace(/^\s+|\s+$/g, '');
}

/**
 * Reads a rectangular block without ever running past the sheet's real
 * bounds — `getRange` throws when asked for columns the sheet does not have.
 */
function readBlock_(sheet, startRow, startCol, numRows, numCols) {
  if (!sheet) return [];
  var maxRows = sheet.getMaxRows();
  var maxCols = sheet.getMaxColumns();
  if (startRow > maxRows || startCol > maxCols) return [];
  var rows = Math.min(numRows, maxRows - startRow + 1);
  var cols = Math.min(numCols, maxCols - startCol + 1);
  if (rows <= 0 || cols <= 0) return [];
  return sheet.getRange(startRow, startCol, rows, cols).getValues();
}

/* ------------------------------------------------------------------ */
/* Column resolution                                                   */
/* ------------------------------------------------------------------ */

/**
 * Resolves the zero-based index of every logical plan column, starting from
 * the default layout and letting recognised header labels override it.
 */
/**
 * Where each field of a deliverable lives in the `plan` tab, and how that was
 * decided. A header wins over a position, the FIRST header recognised for a
 * field wins over any later one, and a fallback position is used only when the
 * column there is not recognised as something else. A field with no column at
 * all gets -1, which reads as empty and is refused on write.
 *
 * Returns {cols, labels, byPosition, missing}: `labels` is the header text
 * each field was read under, `byPosition` the fields found only by position
 * (worth checking), `missing` those not found at all.
 */
function describePlanColumns_(planSheet) {
  var header = readBlock_(planSheet, 1, 1, 1, planSheet.getMaxColumns())[0] || [];
  var cols = {};
  var labels = {};
  var claimed = {};

  header.forEach(function (cell, idx) {
    var label = normalizeLabel_(cell);
    if (label === '') return;
    for (var key in COLUMN_ALIASES) {
      if (!COLUMN_ALIASES.hasOwnProperty(key)) continue;
      if (COLUMN_ALIASES[key].indexOf(label) === -1) continue;
      // A second "Title" column is still somebody's column: it is claimed, so
      // no fallback lands on it, but the first one keeps the field.
      claimed[idx] = true;
      if (cols[key] === undefined) {
        cols[key] = idx;
        labels[key] = cleanString_(cell);
      }
      return;
    }
  });

  var byPosition = [];
  var missing = [];
  PLAN_FIELDS.forEach(function (key) {
    if (cols[key] !== undefined) return;
    var at = PLAN_DEFAULT_COLS[key];
    if (at === undefined || at >= header.length || claimed[at]) {
      cols[key] = -1;
      missing.push(key);
      return;
    }
    cols[key] = at;
    labels[key] = cleanString_(header[at]);
    byPosition.push(key);
  });

  return { cols: cols, labels: labels, byPosition: byPosition, missing: missing };
}

function resolvePlanColumns_(planSheet) {
  return describePlanColumns_(planSheet).cols;
}

/** Refuses to go on without the columns nothing can be drawn without. */
function requirePlanColumns_(cols) {
  var absent = REQUIRED_PLAN_FIELDS.filter(function (key) { return !(cols[key] >= 0); });
  if (!absent.length) return;
  throw new Error('The "plan" tab has no ' + absent.map(function (k) { return FIELD_LABELS[k]; }).join(' / ') +
    ' column that the planner can recognise. Head the date columns "Start" and "End" ' +
    '(or "Début" and "Fin") - a column whose header is not recognised is only read at its usual ' +
    'position, and here that position holds another column.');
}

function normalizeLabel_(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/^\s+|\s+$/g, '')
    .toLowerCase();
}

/* ------------------------------------------------------------------ */
/* Reading                                                             */
/* ------------------------------------------------------------------ */

/**
 * Single round trip that returns everything the planner UI needs: tasks,
 * gates, track order, stage order and the list of units.
 */
function getPlannerData(sheetIdOrUrl) {
  var ss = getSpreadsheet(sheetIdOrUrl);
  var stages = readStages_(ss);
  var planSheet = findSheet_(ss, SHEET_NAMES.PLAN);

  if (!planSheet) {
    throw new Error('Sheet "' + SHEET_NAMES.PLAN + '" not found in "' + ss.getName() +
      '". Rename your deliverables tab to "plan" (all lowercase).');
  }

  var emptyResult = {
    tasks: [],
    gates: readGates_(ss),
    yRows: [],
    stages: stages,
    units: [],
    trackStageMap: {},
    capacity: readCapacity_(ss),
    baseline: resolveBaseline_(readBaseline_(ss), indexPlanRows_([], PLAN_DEFAULT_COLS)),
    tracks: readTracks_(ss),
    skippedRows: 0,
    sheetName: ss.getName(),
    sheetId: ss.getId()
  };

  var planLastRow = planSheet.getLastRow();
  if (planLastRow < 2) return emptyResult;

  var described = describePlanColumns_(planSheet);
  var cols = described.cols;
  requirePlanColumns_(cols);
  var neededCols = 1;
  for (var key in cols) {
    if (cols.hasOwnProperty(key)) neededCols = Math.max(neededCols, cols[key] + 1);
  }

  var planData = readBlock_(planSheet, 2, 1, planLastRow - 1, neededCols);
  var unreadable = [];
  var tasks = [];
  var yRows = [];
  var units = [];
  var trackStageMap = {};
  var skippedRows = 0;

  planData.forEach(function (row, index) {
    var rowNum = index + 2;
    var startVal = pick_(row, cols.start);
    var endVal = pick_(row, cols.end);

    if (isBlankOrNA_(startVal) || isBlankOrNA_(endVal)) {
      if (!isRowEmpty_(row)) skippedRows++;
      return;
    }

    var startDate = parseDateVal(startVal);
    var endDate = parseDateVal(endVal);
    if (!startDate || !endDate) {
      skippedRows++;
      unreadable.push({ row: rowNum, start: startDate ? '' : cleanString_(startVal), end: endDate ? '' : cleanString_(endVal) });
      return;
    }
    // A backwards range is a data-entry slip, not a reason to drop the row.
    if (endDate.getTime() < startDate.getTime()) {
      var swap = startDate;
      startDate = endDate;
      endDate = swap;
    }

    var rawId = pick_(row, cols.trackId) || pick_(row, cols.ref);
    var trackId = String(rawId === null || rawId === undefined || rawId === ''
      ? 'Track_' + (index + 1)
      : rawId).replace(/^\s+|\s+$/g, '');
    if (yRows.indexOf(trackId) === -1) yRows.push(trackId);

    var itemStage = cleanString_(pick_(row, cols.stage));
    // The first row of a track defines the stage for the whole track.
    if (!trackStageMap[trackId] && itemStage !== '') trackStageMap[trackId] = itemStage;

    var unit = cleanString_(pick_(row, cols.unit)) || 'Unassigned';
    if (units.indexOf(unit) === -1) units.push(unit);

    var rawAmount = pick_(row, cols.amount);
    var numAmount = toNumber_(rawAmount);
    var isEuro = isEuroCurrency_(pick_(row, cols.currency));

    tasks.push({
      rowNum: rowNum,
      id: 'task_' + rowNum,
      ref: cleanString_(pick_(row, cols.ref)),
      trackId: trackId,
      stage: itemStage,
      unit: unit,
      title: cleanString_(pick_(row, cols.title)).replace(/[\[\]]/g, ''),
      amount: numAmount,
      currency: isEuro ? 'EUR' : 'MH',
      mh: isEuro ? 0 : numAmount,
      consumed: toNumber_(pick_(row, cols.consumed)),
      start: formatDateISO(startDate),
      end: formatDateISO(endDate),
      comment: cleanString_(pick_(row, cols.comment))
    });
  });

  // The plan decides a line's stage. The tracks tab only fills in for a line
  // none of whose deliverables states one: it used to override the plan, and
  // since moving a line writes the tab, a stage changed afterwards - in the
  // sheet or in the editor - quietly went back on the next reload.
  var declaredTracks = readTracks_(ss);
  declaredTracks.forEach(function (t) {
    if (t.stage !== '' && !trackStageMap[t.trackId]) trackStageMap[t.trackId] = t.stage;
  });

  // Normalise every task of a track onto that track's stage.
  tasks.forEach(function (task) {
    if (trackStageMap[task.trackId]) task.stage = trackStageMap[task.trackId];
  });

  yRows = mergeTrackOrder_(yRows, declaredTracks);

  units.sort(function (a, b) {
    if (a === 'Unassigned') return 1;
    if (b === 'Unassigned') return -1;
    return a.localeCompare(b);
  });

  return {
    tasks: tasks,
    gates: readGates_(ss),
    yRows: yRows,
    stages: stages,
    units: units,
    trackStageMap: trackStageMap,
    capacity: readCapacity_(ss),
    baseline: resolveBaseline_(readBaseline_(ss), indexPlanRows_(planData, cols)),
    tracks: readTracks_(ss),
    skippedRows: skippedRows,
    columns: columnsForDisplay_(described),
    previousBaseline: readPreviousBaseline_(ss),
    checks: checkPlan_({
      ss: ss, planSheet: planSheet, described: described, rows: planData, tasks: tasks,
      stages: stages, unreadable: unreadable
    }),
    sheetName: ss.getName(),
    sheetId: ss.getId()
  };
}

/* ------------------------------------------------------------------ */
/* Data check                                                          */
/* ------------------------------------------------------------------ */

/** Tabs the planner reads, by the name it expects them under. */
var KNOWN_TABS = [SHEET_NAMES.PLAN, SHEET_NAMES.STAGES, SHEET_NAMES.GATES_SYSTEM, SHEET_NAMES.GATES_HC,
                  SHEET_NAMES.MG_HC, SHEET_NAMES.CAPACITY, SHEET_NAMES.TRACKS, SHEET_NAMES.BASELINE];

/** Values a Currency cell may hold for work counted in hours. */
var HOUR_CURRENCIES = ['', 'mh', 'h', 'hours', 'hrs', 'heures', 'man-hours', 'man hours', 'hh'];

/**
 * Looks for the mistakes that make the chart wrong WITHOUT anything looking
 * broken - a ref copied with its row, money counted as hours, a stage written
 * with a capital, a date the sheet stored as text and the planner reads
 * day-first. Each finding names the sheet rows, so it can be found and fixed
 * where it was made.
 *
 * Returns [{level, code, title, detail, rows}]: 'warn' is probably wrong,
 * 'info' is worth knowing.
 */
function checkPlan_(ctx) {
  var out = [];
  var cols = ctx.described.cols;
  var add = function (level, code, title, detail, rows) {
    out.push({ level: level, code: code, title: title, detail: detail || '', rows: (rows || []).slice(0, 60) });
  };
  var rowsOf = function (list) { return list.map(function (x) { return x.row; }); };
  var raw = [];
  (ctx.rows || []).forEach(function (row, i) {
    if (isRowEmpty_(row)) return;
    raw.push({
      row: i + 2,
      ref: pick_(row, cols.ref), title: pick_(row, cols.title), stage: pick_(row, cols.stage),
      amount: pick_(row, cols.amount), start: pick_(row, cols.start), end: pick_(row, cols.end),
      currency: pick_(row, cols.currency), unit: pick_(row, cols.unit)
    });
  });
  var byRow = {};
  (ctx.tasks || []).forEach(function (t) { byRow[t.rowNum] = t; });

  // ---- tabs and columns ----
  KNOWN_TABS.forEach(function (name) {
    if (ctx.ss.getSheetByName(name)) return;
    var loose = findSheet_(ctx.ss, name);
    if (loose) add('info', 'tab-name', 'Tab “' + loose.getName() + '” is read as “' + name + '”',
      'Its name differs only by case, spaces or hyphens.');
  });
  var described = ctx.described;
  var recognised = PLAN_FIELDS.filter(function (k) {
    return cols[k] >= 0 && described.byPosition.indexOf(k) === -1;
  });
  if (!recognised.length && ctx.planSheet.getLastRow() >= 1) {
    var first = readBlock_(ctx.planSheet, 1, 1, 1, Math.max(cols.start, cols.end) + 1)[0] || [];
    if (parseDateVal(pick_(first, cols.start)) && parseDateVal(pick_(first, cols.end))) {
      add('warn', 'header-row', 'Row 1 holds a deliverable, not the column headers',
        'Row 1 is always read as the headers, so this deliverable is not drawn. Insert a header row above it.', [1]);
    }
  }
  var positional = described.byPosition.filter(function (k) {
    return raw.some(function (r) { return cleanString_(r[k]) !== ''; });
  });
  if (positional.length && recognised.length) {
    add('info', 'by-position', 'Some columns are read by their position, not their header',
      positional.map(function (k) {
        return FIELD_LABELS[k] + ' = column ' + columnLetter_(cols[k]) +
          (described.labels[k] ? ' (“' + described.labels[k] + '”)' : ' (no header)');
      }).join(' · ') + '. Rename the header if one of them is not what it says.');
  }
  if (described.missing.indexOf('ref') !== -1) {
    add('warn', 'no-ref-column', 'No Ref column',
      'Lines are then named Track_1, Track_2… after their position, and renamed whenever a row is inserted above.');
  }
  if (described.missing.indexOf('consumed') !== -1) {
    add('info', 'no-consumed-column', 'No Consumed column: booking effort is off',
      'Add a column headed “Consumed” to book the hours spent.');
  }
  if (described.missing.indexOf('trackId') !== -1) {
    add('info', 'no-line-column', 'No Line column: deliverables cannot share a line',
      'Each one gets a line of its own. Add a column headed “Line” to group them.');
  }

  // ---- refs ----
  var refs = {};
  raw.forEach(function (r) {
    var ref = cleanString_(r.ref);
    if (ref) (refs[ref] = refs[ref] || []).push(r.row);
  });
  Object.keys(refs).forEach(function (ref) {
    if (refs[ref].length < 2) return;
    add('warn', 'dup-ref', 'Ref “' + ref + '” is used by ' + refs[ref].length + ' rows',
      'A row copied without changing its ref? Deliverables with one ref share a line and cannot be told apart.', refs[ref]);
  });
  var noRef = raw.filter(function (r) { return byRow[r.row] && cleanString_(r.ref) === ''; });
  if (noRef.length && described.missing.indexOf('ref') === -1) {
    add('warn', 'empty-ref', noRef.length + ' deliverable(s) without a ref',
      'Their lines are named after their position and change when a row is inserted above.', rowsOf(noRef));
  }
  // A Line naming a ref that no row has any more: the ref was renamed in the
  // sheet, and the deliverables that followed it are now on a line of their
  // own. Only names that look like this sheet's refs are considered, so line
  // names of the first version (TRK-01...) are not taken for lost refs.
  var prefixOf = function (v) { return String(v).replace(/\d.*$/, ''); };
  var refPrefixes = {};
  Object.keys(refs).forEach(function (ref) { if (prefixOf(ref)) refPrefixes[prefixOf(ref)] = true; });
  var lost = {};
  (ctx.rows || []).forEach(function (row, i) {
    var line = cleanString_(pick_(row, cols.trackId));
    if (!line || refs[line] || !refPrefixes[prefixOf(line)] || !byRow[i + 2]) return;
    (lost[line] = lost[line] || []).push(i + 2);
  });
  Object.keys(lost).forEach(function (line) {
    add('warn', 'lost-line', 'Line \u201c' + line + '\u201d is named after a ref no row has any more',
      'Was that ref renamed in the sheet? These deliverables no longer share its line. Put the new ref in their Line cell.', lost[line]);
  });
  var numericRef = raw.filter(function (r) { return typeof r.ref === 'number'; });
  if (numericRef.length) {
    add('info', 'numeric-ref', numericRef.length + ' ref(s) stored as numbers',
      'The sheet turns a ref like 1.10 into the number 1.1. Format the Ref column as plain text.', rowsOf(numericRef));
  }

  // ---- stages ----
  var stageSet = {};
  var stageLoose = {};
  (ctx.stages || []).forEach(function (st) { stageSet[st] = true; stageLoose[looseName_(st)] = st; });
  if ((ctx.stages || []).length && ['stage', 'stages', 'phase', 'phases', 'etape', 'etapes', 'étape', 'étapes']
      .indexOf(String(ctx.stages[0]).toLowerCase()) !== -1) {
    add('warn', 'stages-header', 'The stages tab starts with “' + ctx.stages[0] + '”',
      'That tab has no header row: row 1 is already a stage. Delete it if it is a title.');
  }
  var unknownStages = {};
  var noStage = [];
  (ctx.tasks || []).forEach(function (t) {
    if (t.stage === '') { noStage.push(t.rowNum); return; }
    if ((ctx.stages || []).length && !stageSet[t.stage]) (unknownStages[t.stage] = unknownStages[t.stage] || []).push(t.rowNum);
  });
  Object.keys(unknownStages).forEach(function (st) {
    var near = stageLoose[looseName_(st)];
    add('warn', 'unknown-stage', near
      ? 'Stage “' + st + '” is written “' + near + '” in the stages tab'
      : 'Stage “' + st + '” is not in the stages tab',
      'Drawn under “Others”.', unknownStages[st]);
  });
  if (noStage.length) {
    add('warn', 'no-stage', noStage.length + ' deliverable(s) without a stage',
      'Drawn under “Others”. A blank stage is inherited only by deliverables sharing a line; merged cells keep the value in their top row only.', noStage);
  }

  // ---- units and capacity ----
  var unitSpellings = {};
  (ctx.tasks || []).forEach(function (t) {
    var key = looseName_(t.unit);
    unitSpellings[key] = unitSpellings[key] || {};
    unitSpellings[key][t.unit] = true;
  });
  Object.keys(unitSpellings).forEach(function (key) {
    var names = Object.keys(unitSpellings[key]);
    if (names.length > 1) {
      add('warn', 'unit-spelling', 'One unit written ' + names.length + ' ways: ' + names.join(' / '),
        'They count as different units, in the filters and in the capacity check.');
    }
  });
  var capRead = readCapacitySheet_(ctx.ss);
  var capacity = capRead.rows.filter(function (c) { return c.hours > 0; });
  var hoursText = function (h) { return Math.round(h).toLocaleString('en-US').replace(/,/g, ' ') + ' h'; };
  if (capacity.length) {
    var capUnits = {};
    capacity.forEach(function (c) { capUnits[c.unit] = true; });
    var uncovered = {};
    (ctx.tasks || []).forEach(function (t) {
      if (t.mh > 0 && !capUnits[t.unit]) uncovered[t.unit] = true;
    });
    if (Object.keys(uncovered).length) {
      add('warn', 'no-capacity', 'Work in units with no capacity declared: ' + Object.keys(uncovered).join(', '),
        'These units are not checked for overload. Check the spelling against the capacity tab.');
    }
    // Under 50 is read as people. Up to 10 that is surely what was meant;
    // from 10 to 49 it may well be hours typed without a unit.
    var asFte = capacity.filter(function (c) { return c.givenAs === 'fte'; });
    asFte.forEach(function (c) {
      if (c.value >= 10) {
        add('warn', 'capacity-fte-large', 'Capacity of ' + c.value + ' for ' + c.unit + ' read as ' + c.value + ' FTE',
          'That is ' + hoursText(c.hours) + ' over ' + c.from + ' → ' + c.to + ' (capacity tab, row ' + c.rowNum + '). ' +
          'A figure under 50 is a number of people; from 50 up, a number of hours. If you meant ' + c.value +
          ' hours, write “' + c.value + ' h”.');
      }
    });
    if (asFte.length) {
      add('info', 'capacity-fte', asFte.length + ' capacity row(s) given in FTE, turned into hours',
        asFte.map(function (c) {
          return c.unit + ': ' + c.value + ' FTE × ' + (Math.round(c.months * 10) / 10) + ' months = ' + hoursText(c.hours);
        }).join(' · ') + '. 1 FTE for a year is ' + HOURS_PER_FTE_YEAR + ' h. Figures from 50 up are read as hours.');
    }
    capacity.forEach(function (a, i) {
      capacity.forEach(function (b, j) {
        if (j <= i || a.unit !== b.unit) return;
        var from = a.from > b.from ? a.from : b.from;
        var to = a.to < b.to ? a.to : b.to;
        if (from <= to) {
          add('info', 'capacity-overlap', 'Two capacity rows for ' + a.unit + ' overlap from ' + from + ' to ' + to,
            'They add up: ' + hoursText(a.hours) + ' and ' + hoursText(b.hours) +
            ' are both available over that period (rows ' + a.rowNum + ' and ' + b.rowNum + ').');
        }
      });
    });
  }
  if (capRead.problems.length) {
    add('warn', 'capacity-unreadable', capRead.problems.length + ' thing(s) in the capacity tab the planner cannot read',
      capRead.problems.map(function (p) { return 'row ' + p.rowNum + ': ' + p.what; }).join(' · ') +
      '. Those figures are left out of the capacity view and of the hours tracking.');
  }
  var todayIso = formatDateISO(atMidnight_(new Date()));
  var futureBooking = capRead.rows.filter(function (c) { return c.bookedOn && c.bookedOn > todayIso; });
  if (futureBooking.length) {
    add('info', 'booked-in-future', 'Hours booked on a date still to come',
      futureBooking.map(function (c) { return c.unit + ' (row ' + c.rowNum + '): ' + c.bookedOn; }).join(' · ') +
      '. “Booked on” is the date the booked figure was read from the timesheet.');
  }

  // ---- amounts and currency ----
  var badCurrency = {};
  var bigNoCurrency = [];
  var negative = [];
  var ambiguousAmount = [];
  raw.forEach(function (r) {
    var task = byRow[r.row];
    var cur = cleanString_(r.currency);
    if (cur !== '' && !isEuroCurrency_(cur) && HOUR_CURRENCIES.indexOf(cur.toLowerCase()) === -1) {
      (badCurrency[cur] = badCurrency[cur] || []).push(r.row);
    }
    if (task && task.currency !== 'EUR' && cur === '' && task.amount >= 5000) bigNoCurrency.push(r.row);
    if (task && task.amount < 0) negative.push(r.row);
    if (typeof r.amount === 'string' && /^\s*\d{1,3}([.,]\d{3})+\s*$|\d\s*[kK]\b/.test(r.amount)) {
      ambiguousAmount.push({ row: r.row, text: r.amount, read: toNumber_(r.amount) });
    }
  });
  Object.keys(badCurrency).forEach(function (cur) {
    add('warn', 'currency', 'Currency “' + cur + '” is not recognised',
      'Counted as hours. Only EUR, €, euro and euros mark money.', badCurrency[cur]);
  });
  if (bigNoCurrency.length) {
    add('warn', 'big-no-currency', bigNoCurrency.length + ' large amount(s) with no currency',
      'Counted as man-hours - 5,000 h or more on one deliverable. If it is money, put EUR in Currency.', bigNoCurrency);
  }
  if (negative.length) add('warn', 'negative-amount', negative.length + ' negative amount(s)', 'Subtracted from every total.', negative);
  ambiguousAmount.forEach(function (a) {
    add('warn', 'text-amount', 'Amount “' + a.text + '” typed as text is read as ' + a.read,
      'Type it as a number, without thousands separator or letters.', [a.row]);
  });

  // ---- dates ----
  var dayFirst = [];
  var textDates = [];
  var outOfRange = [];
  raw.forEach(function (r) {
    ['start', 'end'].forEach(function (key) {
      var v = r[key];
      if (typeof v !== 'string' || isBlankOrNA_(v)) return;
      var parsed = parseDateVal(v);
      if (!parsed) return;
      var m = v.match(/^\s*(\d{1,2})[\/.\-](\d{1,2})[\/.\-]\d{2,4}/);
      if (m && +m[1] <= 12 && +m[2] <= 12 && +m[1] !== +m[2]) {
        dayFirst.push({ row: r.row, text: v, read: formatDateISO(parsed) });
      } else if (textDates.indexOf(r.row) === -1) {
        textDates.push(r.row);
      }
    });
    var task = byRow[r.row];
    if (task && (task.start < '2000' || task.end > '2100')) outOfRange.push(r.row);
  });
  dayFirst.forEach(function (d) {
    add('warn', 'day-first', 'Date “' + d.text + '” typed as text is read day first: ' + d.read,
      'Type real dates, or day/month/year.', [d.row]);
  });
  if (textDates.length) {
    add('info', 'text-date', textDates.length + ' row(s) with dates typed as text',
      'They are read, but real dates are safer: the sheet can sort, filter and compute with them.', textDates);
  }
  (ctx.unreadable || []).forEach(function (u) {
    add('warn', 'unreadable-date', 'Row ' + u.row + ' is not drawn: date “' + (u.start || u.end) + '” cannot be read',
      'Type a real date, or N/A to park the row on purpose.', [u.row]);
  });
  if (outOfRange.length) {
    add('warn', 'date-range', outOfRange.length + ' deliverable(s) dated before 2000 or after 2100',
      'A typo in the year? It stretches the whole timeline.', outOfRange);
  }

  // ---- formulas ----
  var formulaCells = 0;
  var lastRow = ctx.planSheet.getLastRow();
  if (lastRow >= 2) {
    ['start', 'end', 'amount', 'consumed'].forEach(function (key) {
      if (!(cols[key] >= 0)) return;
      ctx.planSheet.getRange(2, cols[key] + 1, lastRow - 1, 1).getFormulas().forEach(function (f) {
        if (f[0] !== '') formulaCells++;
      });
    });
  }
  if (formulaCells) {
    add('info', 'formulas', formulaCells + ' date or amount cell(s) computed by formulas',
      'The planner never overwrites a formula: a computed date cannot be dragged - change what it is computed from.');
  }

  // ---- tracks tab ----
  var tracksSheet = findSheet_(ctx.ss, SHEET_NAMES.TRACKS);
  if (tracksSheet && tracksSheet.getLastRow() >= 2) {
    var badOrder = [];
    readBlock_(tracksSheet, 2, 1, tracksSheet.getLastRow() - 1, 3).forEach(function (r, i) {
      if (typeof r[2] === 'string' && cleanString_(r[2]) !== '' && !/\d/.test(r[2])) badOrder.push(i + 2);
    });
    if (badOrder.length) {
      add('warn', 'track-order', 'Line order written as text in the tracks tab',
        'Read as 0, so those lines go first. Use numbers.', badOrder);
    }
  }

  return out;
}

/** Column letter of a zero-based index: 0 -> A, 27 -> AB. */
function columnLetter_(idx) {
  var n = idx + 1;
  var out = '';
  while (n > 0) {
    var r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/**
 * The column each field was read from, for the planner to show: a column
 * found by its header is certain, one found only by its position is a guess
 * the person should be able to check.
 */
function columnsForDisplay_(described) {
  var out = {};
  PLAN_FIELDS.forEach(function (key) {
    var idx = described.cols[key];
    out[key] = idx >= 0
      ? { column: columnLetter_(idx), header: described.labels[key] || '',
          byPosition: described.byPosition.indexOf(key) !== -1 }
      : null;
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* Tracks                                                              */
/* ------------------------------------------------------------------ */

/**
 * Decides the order the track rows are drawn in, from the order the plan puts
 * them in and whatever the `tracks` tab declares.
 *
 * Every track gets a number: the one the tab declares, or else ten times its
 * position in the plan. Sorting on that number is the whole rule, and it is
 * the same arithmetic the chart does when it drops a track between two
 * others, so a position chosen on screen survives the round trip.
 *
 * The earlier rule - every declared track first, everything else after - was
 * wrong the moment the tab was only partly filled: declaring ONE track in
 * order to position it sent it to the top of the chart instead of leaving it
 * where it was dropped. Here an empty tab changes nothing at all, one entry
 * moves exactly one row, and a tab listing every track decides everything.
 */
function mergeTrackOrder_(planOrder, declaredTracks) {
  var ids = (planOrder || []).slice();
  if (ids.length < 2) return ids;

  var declared = {};
  (declaredTracks || []).forEach(function (t) {
    if (typeof t.order === 'number' && isFinite(t.order)) declared[t.trackId] = t.order;
  });

  return ids.map(function (id, at) {
    return {
      id: id,
      order: declared.hasOwnProperty(id) ? declared[id] : (at + 1) * TRACK_ORDER_STEP,
      at: at
    };
  }).sort(function (x, y) {
    return x.order === y.order ? x.at - y.at : x.order - y.order;
  }).map(function (d) { return d.id; });
}

/**
 * Reads the optional `tracks` tab, which turns a track from "whatever string
 * the plan rows happen to share" into an object with its own identity, label
 * and position. That is what lets a track be inserted between two others, or
 * renamed, without touching a single deliverable - and what gives the
 * baseline something stable to hang on to.
 *
 * Row 1 is a header; A = track id, B = label, C = order, D = stage.
 */
function readTracks_(ss) {
  var sheet = findSheet_(ss, SHEET_NAMES.TRACKS);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = readBlock_(sheet, 2, 1, sheet.getLastRow() - 1, 4);
  var out = [];
  var seen = {};
  values.forEach(function (row, index) {
    var id = cleanString_(row[0]);
    if (id === '' || seen[id]) return;
    seen[id] = true;
    var rawOrder = row[2];
    out.push({
      rowNum: index + 2,
      trackId: id,
      label: cleanString_(row[1]),
      order: isBlankOrNA_(rawOrder) ? null : toNumber_(rawOrder),
      stage: cleanString_(row[3])
    });
  });
  // Rows without an order keep their sheet position, after the ordered ones.
  var maxOrder = out.reduce(function (acc, t) {
    return t.order === null ? acc : Math.max(acc, t.order);
  }, 0);
  out.forEach(function (t, i) {
    if (t.order === null) t.order = maxOrder + i + 1;
  });
  out.sort(function (a, b) { return a.order - b.order; });
  return out;
}

/**
 * Creates or updates one track. `fields` may carry label, order and stage;
 * anything absent is left as it was. Returns the row it landed on.
 */
function upsertTrack(trackId, fields, sheetIdOrUrl) {
  var id = cleanString_(trackId);
  if (id === '') throw new Error('A track needs an identifier.');
  var ss = getSpreadsheet(sheetIdOrUrl);
  var sheet = findSheet_(ss, SHEET_NAMES.TRACKS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAMES.TRACKS);
    sheet.getRange(1, 1, 1, 4).setValues([['Track', 'Label', 'Order', 'Stage']]);
  }
  if (sheet.getMaxColumns() < 4) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), 4 - sheet.getMaxColumns());
  }

  var patch = fields || {};
  var existing = readTracks_(ss).filter(function (t) { return t.trackId === id; })[0];
  var row;
  if (existing) {
    row = existing.rowNum;
  } else {
    row = Math.max(2, sheet.getLastRow() + 1);
    if (row > sheet.getMaxRows()) {
      sheet.insertRowsAfter(sheet.getMaxRows(), row - sheet.getMaxRows());
    }
    sheet.getRange(row, 1, 1, 4).setValues([[id, '', '', '']]);
  }

  var current = sheet.getRange(row, 1, 1, 4).getValues()[0];
  current[0] = id;
  if (patch.label !== undefined && patch.label !== null) current[1] = patch.label;
  if (patch.order !== undefined && patch.order !== null) current[2] = toNumber_(patch.order);
  if (patch.stage !== undefined && patch.stage !== null) current[3] = patch.stage;
  sheet.getRange(row, 1, 1, 4).setValues([current]);

  SpreadsheetApp.flush();
  return { success: true, rowNum: row, trackId: id };
}

/**
 * Writes a whole ordering at once: the chart's track order becomes the tab's
 * order, renumbered in tens. `entries` is [{trackId, label, stage}] in the
 * order the rows are drawn.
 *
 * The tab is rewritten rather than patched row by row, so it always mirrors
 * the chart exactly. That matters: a half-declared tab is precisely what used
 * to send a repositioned track to the top of the chart. A track already in
 * the tab but missing from `entries` - all its deliverables are parked, so it
 * is not drawn - keeps its label and stage and is appended after, where its
 * position cannot be seen anyway.
 */
function saveTrackOrder(entries, sheetIdOrUrl) {
  var list = (entries || []).filter(function (e) { return e && cleanString_(e.trackId) !== ''; });
  if (!list.length) return { success: true, count: 0 };

  var ss = getSpreadsheet(sheetIdOrUrl);
  var existing = readTracks_(ss);
  var byId = {};
  existing.forEach(function (t) { byId[t.trackId] = t; });

  var rows = [];
  var seen = {};
  var push = function (id, label, stage) {
    if (seen[id]) return;
    seen[id] = true;
    rows.push([id, label, (rows.length + 1) * TRACK_ORDER_STEP, stage]);
  };

  list.forEach(function (entry) {
    var id = cleanString_(entry.trackId);
    var prev = byId[id] || { label: '', stage: '' };
    push(id,
      (entry.label === undefined || entry.label === null) ? prev.label : cleanString_(entry.label),
      (entry.stage === undefined || entry.stage === null) ? prev.stage : cleanString_(entry.stage));
  });
  existing.forEach(function (t) { push(t.trackId, t.label, t.stage); });

  var sheet = findSheet_(ss, SHEET_NAMES.TRACKS);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAMES.TRACKS);
  if (sheet.getMaxColumns() < 4) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), 4 - sheet.getMaxColumns());
  }
  if (sheet.getMaxRows() < rows.length + 1) {
    sheet.insertRowsAfter(sheet.getMaxRows(), rows.length + 1 - sheet.getMaxRows());
  }
  sheet.clear();
  sheet.getRange(1, 1, 1, 4).setValues([['Track', 'Label', 'Order', 'Stage']]);
  if (rows.length) sheet.getRange(2, 1, rows.length, 4).setValues(rows);
  SpreadsheetApp.flush();
  return { success: true, count: rows.length };
}

/* ------------------------------------------------------------------ */
/* Capacity                                                            */
/* ------------------------------------------------------------------ */

/** The planner's fixed convention: one FTE works 1580 hours a year. */
var HOURS_PER_FTE_YEAR = 1580;
var HOURS_PER_FTE_MONTH = HOURS_PER_FTE_YEAR / 12;

/**
 * A capacity figure below this is a number of people (FTE); from it up, a
 * number of hours. Nobody allocates 30 hours to a unit for a whole plan, and
 * no unit brings 60 people to one. Text settles a doubtful case either way:
 * "40 h" is forty hours, "60 FTE" sixty people.
 */
var CAPACITY_FTE_BELOW = 50;

/** Header the planner writes when it has to create the tab. */
var CAPACITY_HEADER = ['Unit', 'From', 'To', 'Hours', 'Booked', 'Booked on'];

var CAPACITY_FIELDS = ['unit', 'from', 'to', 'hours', 'booked', 'bookedOn'];

/**
 * Where the first version kept each column. Booked and Booked on have none:
 * an older tab keeps a note to the right of its four columns, and reading that
 * note as hours - or writing hours over it - is what must not happen. They are
 * read only under a header made for them.
 */
var CAPACITY_DEFAULT_COLS = { unit: 0, from: 1, to: 2, hours: 3 };

var CAPACITY_LABELS = {
  unit: 'Unit', from: 'From', to: 'To', hours: 'Hours', booked: 'Booked', bookedOn: 'Booked on'
};

var CAPACITY_ALIASES = {
  unit: ['unit', 'unite', 'unité', 'dept', 'department', 'departement', 'département', 'service',
         'equipe', 'équipe', 'team', 'person', 'personne'],
  from: ['from', 'start', 'debut', 'début', 'date debut', 'date début', 'date de debut', 'date de début', 'du', 'de'],
  to: ['to', 'end', 'fin', 'date fin', 'date de fin', 'au', 'jusqu\'au', 'until'],
  hours: ['hours', 'heures', 'h', 'allocated', 'allocated hours', 'allocation', 'alloue', 'alloué',
          'allouees', 'allouées', 'heures allouees', 'heures allouées', 'budget', 'capacity',
          'capacite', 'capacité', 'fte', 'etp', 'hours or fte', 'heures ou etp'],
  booked: ['booked', 'booked hours', 'real', 'real hours', 'actual hours', 'reel', 'réel',
           'heures reelles', 'heures réelles', 'pointe', 'pointé', 'pointees', 'pointées',
           'heures pointees', 'heures pointées', 'pointage'],
  bookedOn: ['booked on', 'as of', 'on', 'updated', 'updated on', 'date', 'pointe le', 'pointé le',
             'mis a jour', 'mis à jour', 'mise a jour', 'mise à jour', 'date pointage', 'date du pointage']
};

/**
 * Where each capacity field lives, decided the way the plan's columns are:
 * the first recognised header wins, a position is used only for the four
 * original columns and only when nothing recognised sits there.
 */
function describeCapacityColumns_(sheet) {
  var header = readBlock_(sheet, 1, 1, 1, sheet.getMaxColumns())[0] || [];
  var cols = {};
  var claimed = {};
  header.forEach(function (cell, idx) {
    var label = normalizeLabel_(cell);
    if (label === '') return;
    for (var key in CAPACITY_ALIASES) {
      if (!CAPACITY_ALIASES.hasOwnProperty(key)) continue;
      if (CAPACITY_ALIASES[key].indexOf(label) === -1) continue;
      claimed[idx] = true;
      if (cols[key] === undefined) cols[key] = idx;
      return;
    }
  });
  CAPACITY_FIELDS.forEach(function (key) {
    if (cols[key] !== undefined) return;
    var at = CAPACITY_DEFAULT_COLS[key];
    cols[key] = (at === undefined || claimed[at]) ? -1 : at;
  });
  return cols;
}

/**
 * Months covered by an inclusive period, each month counting for the share
 * of its days that falls inside: a calendar year is exactly 12, so 1 FTE over
 * it is 1580 hours whatever the length of its months.
 */
function monthsCovered_(from, to) {
  if (!from || !to || to.getTime() < from.getTime()) return 0;
  var total = 0;
  var cursor = new Date(from.getFullYear(), from.getMonth(), 1);
  while (cursor.getTime() <= to.getTime()) {
    var monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
    var start = from.getTime() > cursor.getTime() ? from : cursor;
    var end = to.getTime() < monthEnd.getTime() ? to : monthEnd;
    var days = Math.round((Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) -
      Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / MS_PER_DAY) + 1;
    total += days / monthEnd.getDate();
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  }
  return total;
}

/**
 * Reads a capacity figure: {value, givenAs} with givenAs 'fte' or 'hours', or
 * null for an empty cell, or {error} for something that is not a figure.
 */
function parseCapacityAmount_(raw) {
  if (isBlankOrNA_(raw)) return null;
  if (raw instanceof Date) return { error: 'a date, not a number' };
  var givenAs = '';
  if (typeof raw === 'string') {
    var text = raw.replace(/^\s+|\s+$/g, '').toLowerCase();
    if (/(fte|etp)$/.test(text)) givenAs = 'fte';
    else if (/(\d|\s)(h|hr|hrs|hours?|heures?)$/.test(text)) givenAs = 'hours';
    if (!/\d/.test(text)) return { error: '“' + raw + '” is not a number' };
  }
  var value = toNumber_(raw);
  if (!(value > 0)) return { error: 'not a positive number' };
  if (!givenAs) givenAs = value < CAPACITY_FTE_BELOW ? 'fte' : 'hours';
  return { value: value, givenAs: givenAs };
}

/**
 * Reads the optional `capacity` tab: the hours allocated to each unit over a
 * period, and optionally the hours really booked so far.
 *
 * One row per allocation: Unit, From, To, Hours. A figure under 50 is a
 * number of FTE and is turned into hours over the period (1 FTE for a year is
 * 1580 h), which is how a tab written for the first version keeps working.
 * Rows for one unit add up, so a reinforcement is one more row. Booked holds
 * the hours really booked, from the timesheet, and Booked on the date of that
 * figure; both are optional, and a row may carry a booking with no allocation.
 *
 * Returns {sheet, cols, rows, problems}; `problems` lists what could not be
 * read, by capacity row, for the data check.
 */
function readCapacitySheet_(ss) {
  var sheet = findSheet_(ss, SHEET_NAMES.CAPACITY);
  var out = { sheet: sheet, cols: null, rows: [], problems: [] };
  if (!sheet) return out;
  var cols = describeCapacityColumns_(sheet);
  out.cols = cols;
  if (sheet.getLastRow() < 2) return out;
  var values = readBlock_(sheet, 2, 1, sheet.getLastRow() - 1, sheet.getMaxColumns());

  values.forEach(function (row, i) {
    var rowNum = i + 2;
    var cell = function (key) { return pick_(row, cols[key]); };
    var raw = {};
    var anything = false;
    CAPACITY_FIELDS.forEach(function (key) {
      raw[key] = cell(key);
      if (!isBlankOrNA_(raw[key])) anything = true;
    });
    if (!anything) return;

    var problem = function (what) { out.problems.push({ rowNum: rowNum, what: what }); };
    var unit = cleanString_(raw.unit);
    if (unit === '') {
      problem('no unit');
      return;
    }

    var amount = parseCapacityAmount_(raw.hours);
    if (amount && amount.error) {
      problem('Hours: ' + amount.error);
      amount = null;
    }
    var from = parseDateVal(raw.from);
    var to = parseDateVal(raw.to);
    var badDate = false;
    if (!isBlankOrNA_(raw.from) && !from) { problem('From is not a date'); badDate = true; }
    if (!isBlankOrNA_(raw.to) && !to) { problem('To is not a date'); badDate = true; }
    if (from && to && to.getTime() < from.getTime()) {
      var swap = from; from = to; to = swap;
    }
    var months = (from && to) ? monthsCovered_(from, to) : 0;
    if (amount && !months) {
      if (!badDate) problem('an allocation needs both From and To');
      amount = null;
    }

    var booked = null;
    if (!isBlankOrNA_(raw.booked)) {
      var bookedText = String(raw.booked);
      if (raw.booked instanceof Date || !/\d/.test(bookedText) || toNumber_(raw.booked) < 0) {
        problem('Booked: “' + cleanString_(raw.booked) + '” is not a number of hours');
      } else {
        booked = toNumber_(raw.booked);
      }
    }
    var bookedOn = '';
    if (!isBlankOrNA_(raw.bookedOn)) {
      var on = parseDateVal(raw.bookedOn);
      if (on) bookedOn = formatDateISO(on);
      else problem('Booked on is not a date');
    }
    if (!amount && booked === null) return;

    var hours = 0;
    if (amount) {
      hours = amount.givenAs === 'fte' ? amount.value * HOURS_PER_FTE_MONTH * months : amount.value;
    }
    out.rows.push({
      rowNum: rowNum,
      unit: unit,
      from: from ? formatDateISO(from) : '',
      to: to ? formatDateISO(to) : '',
      value: amount ? amount.value : 0,
      givenAs: amount ? amount.givenAs : '',
      hours: Math.round(hours * 100) / 100,
      months: Math.round(months * 1000) / 1000,
      // The average headcount over the period, for anything still thinking in FTE.
      fte: months ? Math.round((hours / months / HOURS_PER_FTE_MONTH) * 10000) / 10000 : 0,
      booked: booked,
      bookedOn: bookedOn
    });
  });
  return out;
}

function readCapacity_(ss) {
  return readCapacitySheet_(ss).rows;
}

/**
 * Writes what the planner's hours dialog changed in the capacity tab: an
 * allocation, the hours really booked, the date of that figure. Each entry is
 * {rowNum, expect: {unit, from, to}, unit?, from?, to?, hours?, booked?, bookedOn?};
 * only the fields it carries are written, an empty string clears a cell, and
 * rowNum 0 adds a row. A row that no longer holds what the dialog showed -
 * rows inserted or sorted in the sheet since - is found again by its unit and
 * period, and refused if that fails rather than written over another line.
 * The tab, and the Booked / Booked on columns, are created when missing.
 */
function saveCapacityRows(entries, sheetIdOrUrl) {
  var ss = getSpreadsheet(sheetIdOrUrl);
  var list = entries || [];
  if (!list.length) return { success: true, written: 0, kept: [], added: 0 };

  var sheet = findSheet_(ss, SHEET_NAMES.CAPACITY);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAMES.CAPACITY);
    if (sheet.getMaxColumns() < CAPACITY_HEADER.length) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), CAPACITY_HEADER.length - sheet.getMaxColumns());
    }
    sheet.getRange(1, 1, 1, CAPACITY_HEADER.length).setValues([CAPACITY_HEADER]);
  }
  var cols = describeCapacityColumns_(sheet);
  ['unit', 'from', 'to', 'hours'].forEach(function (key) {
    if (cols[key] < 0) {
      throw new Error('The capacity tab has no ' + CAPACITY_LABELS[key] + ' column the planner can recognise. ' +
        'Head its columns Unit, From, To, Hours.');
    }
  });

  // Validate everything before writing anything.
  var prepared = list.map(function (entry) {
    var values = {};
    if (entry.unit !== undefined) {
      values.unit = cleanString_(entry.unit);
      if (values.unit === '') throw new Error('A capacity row needs a unit.');
    }
    ['from', 'to', 'bookedOn'].forEach(function (key) {
      if (entry[key] === undefined) return;
      if (isBlankOrNA_(entry[key])) { values[key] = ''; return; }
      var date = parseDateVal(entry[key]);
      if (!date) throw new Error(CAPACITY_LABELS[key] + ': “' + entry[key] + '” is not a date.');
      values[key] = date;
    });
    if (entry.hours !== undefined) {
      if (isBlankOrNA_(entry.hours)) {
        values.hours = '';
      } else {
        var amount = parseCapacityAmount_(entry.hours);
        if (!amount || amount.error) throw new Error('Hours: “' + entry.hours + '” is not a positive figure.');
        // A bare number is written as a number; "40 h" or "2 FTE" as typed,
        // since the unit is what makes it mean what the person meant.
        values.hours = /^[\s\d.,]+$/.test(String(entry.hours)) ? amount.value : cleanString_(entry.hours);
      }
    }
    if (entry.booked !== undefined) {
      if (isBlankOrNA_(entry.booked)) {
        values.booked = '';
      } else {
        var booked = toNumber_(entry.booked);
        if (!/\d/.test(String(entry.booked)) || booked < 0) {
          throw new Error('Booked: “' + entry.booked + '” is not a number of hours.');
        }
        values.booked = booked;
      }
    }
    var isNew = !(toNumber_(entry.rowNum) >= 2);
    if (isNew) {
      if (!values.unit) throw new Error('A new capacity row needs a unit.');
      if (values.hours !== undefined && values.hours !== '' && (!values.from || !values.to)) {
        throw new Error('An allocation needs a From and a To date: the hours are spread over that period.');
      }
    }
    return { entry: entry, values: values, isNew: isNew };
  });

  // Booked and Booked on get a column of their own when first needed: the
  // first one right of the others that is empty from top to bottom.
  var freshCols = {};
  ['booked', 'bookedOn'].forEach(function (key) {
    if (cols[key] >= 0) return;
    var needed = prepared.some(function (p) { return p.values[key] !== undefined; });
    if (!needed) return;
    var at = freeColumnRightOf_(sheet, cols);
    if (at >= sheet.getMaxColumns()) sheet.insertColumnsAfter(sheet.getMaxColumns(), at - sheet.getMaxColumns() + 1);
    sheet.getRange(1, at + 1).setValue(CAPACITY_LABELS[key]);
    cols[key] = at;
    freshCols[key] = true;
  });

  var lastRow = Math.max(sheet.getLastRow(), 1);
  var grid = lastRow >= 2 ? readBlock_(sheet, 2, 1, lastRow - 1, sheet.getMaxColumns()) : [];
  // The period as the reader reports it: a row typed backwards is swapped.
  var describe = function (row) {
    var from = parseDateVal(pick_(row, cols.from));
    var to = parseDateVal(pick_(row, cols.to));
    if (from && to && to.getTime() < from.getTime()) { var swap = from; from = to; to = swap; }
    return { unit: cleanString_(pick_(row, cols.unit)), from: formatDateISO(from), to: formatDateISO(to) };
  };
  var same = function (a, b) {
    return a.unit === cleanString_(b.unit) && a.from === cleanString_(b.from) && a.to === cleanString_(b.to);
  };
  var locate = function (entry) {
    var expect = entry.expect || {};
    var at = Math.round(toNumber_(entry.rowNum));
    if (at >= 2 && at - 2 < grid.length && same(describe(grid[at - 2]), expect)) return at;
    var found = [];
    grid.forEach(function (row, i) { if (same(describe(row), expect)) found.push(i + 2); });
    if (found.length === 1) return found[0];
    throw new Error(ROW_LOST_MARKER + 'The capacity row “' + (expect.unit || '?') + ' ' + (expect.from || '') +
      ' → ' + (expect.to || '') + '” is no longer where it was in the sheet. Reload and try again.');
  };

  var cells = [];
  var nextRow = lastRow + 1;
  var added = 0;
  prepared.forEach(function (p) {
    var row = p.isNew ? nextRow++ : locate(p.entry);
    if (p.isNew) added++;
    CAPACITY_FIELDS.forEach(function (key) {
      if (p.values[key] === undefined || !(cols[key] >= 0)) return;
      cells.push({ row: row, col: cols[key] + 1, value: p.values[key], field: key, isNew: p.isNew });
    });
  });
  if (nextRow - 1 > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), nextRow - 1 - sheet.getMaxRows());

  var result = writeCells_(sheet, cells);
  // A date lands in a cell nobody formatted only on a new row or in a column
  // the planner just created; anywhere else the sheet's own format stays.
  cells.forEach(function (c) {
    if (c.value instanceof Date && (c.isNew || freshCols[c.field])) {
      sheet.getRange(c.row, c.col).setNumberFormat('yyyy-mm-dd');
    }
  });
  SpreadsheetApp.flush();
  return {
    success: true,
    written: result.written,
    kept: result.kept.map(function (c) { return { rowNum: c.row, field: c.field }; }),
    added: added
  };
}

/**
 * The first column right of the known ones that holds nothing at all, header
 * included, and is not part of a merged block - so a note written beside the
 * table is never written over. May be one past the sheet's last column.
 */
function freeColumnRightOf_(sheet, cols) {
  var rightmost = -1;
  Object.keys(cols).forEach(function (key) { if (cols[key] > rightmost) rightmost = cols[key]; });
  var maxCols = sheet.getMaxColumns();
  var lastRow = Math.max(sheet.getLastRow(), 1);
  var grid = readBlock_(sheet, 1, 1, lastRow, maxCols);
  var merged = {};
  var range = sheet.getRange(1, 1, lastRow, maxCols);
  if (range && typeof range.getMergedRanges === 'function') {
    range.getMergedRanges().forEach(function (m) {
      for (var c = m.getColumn(); c < m.getColumn() + m.getNumColumns(); c++) merged[c - 1] = true;
    });
  }
  for (var c = rightmost + 1; c < maxCols; c++) {
    if (merged[c]) continue;
    var empty = grid.every(function (row) { return row[c] === '' || row[c] === null || row[c] === undefined; });
    if (empty) return c;
  }
  return maxCols;
}

/* ------------------------------------------------------------------ */
/* Baseline                                                            */
/* ------------------------------------------------------------------ */

/**
 * The baseline tab's columns. The ref is appended rather than put first, so a
 * baseline captured before it existed reads exactly as it did.
 */
var BASELINE_HEADER = ['Plan row', 'Track', 'Title', 'Start', 'End', 'Amount', 'Captured at', 'Ref'];
var BASELINE_WIDTH = BASELINE_HEADER.length;

function writeBaselineHeader_(sheet) {
  if (sheet.getMaxColumns() < BASELINE_WIDTH) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), BASELINE_WIDTH - sheet.getMaxColumns());
  }
  sheet.getRange(1, 1, 1, BASELINE_WIDTH).setValues([BASELINE_HEADER]);
}

/**
 * Reads the optional `baseline` tab: the plan as it was committed, so drift
 * can be measured against it. Written by saveBaseline().
 * Row 1 is a header; A = plan row, B = track, C = title, D = start, E = end,
 * F = amount, G = captured at, H = ref.
 *
 * The row in A is where the deliverable was at capture time, which is not
 * necessarily where it is now - see resolveBaseline_.
 */
function readBaseline_(ss) {
  var sheet = findSheet_(ss, SHEET_NAMES.BASELINE);
  if (!sheet || sheet.getLastRow() < 2) return { capturedAt: '', items: [] };
  var values = readBlock_(sheet, 2, 1, sheet.getLastRow() - 1, BASELINE_WIDTH);
  var items = [];
  var capturedAt = '';
  values.forEach(function (row) {
    var rowNum = Math.round(toNumber_(row[0]));
    var start = parseDateVal(row[3]);
    var end = parseDateVal(row[4]);
    if (!(rowNum >= 2) || !start || !end) return;
    if (capturedAt === '') {
      var stamp = parseDateVal(row[6]);
      if (stamp) capturedAt = formatDateISO(stamp);
    }
    items.push({
      rowNum: rowNum,
      capturedRow: rowNum,
      ref: cleanString_(row[7]),
      trackId: cleanString_(row[1]),
      title: cleanString_(row[2]),
      start: formatDateISO(start),
      end: formatDateISO(end),
      amount: toNumber_(row[5])
    });
  });
  return { capturedAt: capturedAt, items: items };
}

/**
 * Points every baseline entry at the row its deliverable is on NOW.
 *
 * Insert a row in the plan tab by hand and every row below moves; a baseline
 * read by row number would then compare each deliverable with the one that
 * used to sit there. So each entry is found again by its ref (by its title for
 * a baseline captured before refs were stored). An entry whose deliverable
 * cannot be found any more keeps rowNum 0 and is flagged, which the drift view
 * counts as "no longer on the chart" - and two entries never claim one row.
 */
function resolveBaseline_(baseline, index) {
  var claimed = {};
  baseline.items.forEach(function (item) {
    var found = locateRow_(index, { row: item.capturedRow, ref: item.ref, title: item.title });
    if (found && !claimed[found.row]) {
      claimed[found.row] = true;
      item.rowNum = found.row;
      item.orphan = false;
    } else {
      item.rowNum = 0;
      item.orphan = true;
    }
  });
  return baseline;
}

/**
 * Freezes the current plan into the `baseline` tab, creating it when missing.
 * Only dated rows are captured, since only those are drawn.
 */
function saveBaseline(sheetIdOrUrl) {
  var ss = getSpreadsheet(sheetIdOrUrl);
  var planSheet = requirePlanSheet_(ss);
  var cols = resolvePlanColumns_(planSheet);
  var lastRow = planSheet.getLastRow();
  if (lastRow < 2) throw new Error('Nothing to capture: the plan sheet is empty.');

  var neededCols = 1;
  for (var key in cols) {
    if (cols.hasOwnProperty(key)) neededCols = Math.max(neededCols, cols[key] + 1);
  }
  var planData = readBlock_(planSheet, 2, 1, lastRow - 1, neededCols);
  var stamp = atMidnight_(new Date());
  var rows = [];

  planData.forEach(function (row, index) {
    var start = parseDateVal(pick_(row, cols.start));
    var end = parseDateVal(pick_(row, cols.end));
    if (!start || !end) return;
    if (end.getTime() < start.getTime()) { var sw = start; start = end; end = sw; }
    var rawId = pick_(row, cols.trackId) || pick_(row, cols.ref);
    rows.push([
      index + 2,
      cleanString_(rawId),
      cleanString_(pick_(row, cols.title)),
      start,
      end,
      toNumber_(pick_(row, cols.amount)),
      stamp,
      cleanString_(pick_(row, cols.ref))
    ]);
  });

  var sheet = findSheet_(ss, SHEET_NAMES.BASELINE);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAMES.BASELINE);
  var keptPrevious = backupBaseline_(ss, sheet);
  sheet.clear();
  writeBaselineHeader_(sheet);
  if (rows.length) {
    if (sheet.getMaxRows() < rows.length + 1) {
      sheet.insertRowsAfter(sheet.getMaxRows(), rows.length + 1 - sheet.getMaxRows());
    }
    sheet.getRange(2, 1, rows.length, BASELINE_WIDTH).setValues(rows);
    sheet.getRange(2, 4, rows.length, 2).setNumberFormat('yyyy-mm-dd');
    sheet.getRange(2, 7, rows.length, 1).setNumberFormat('yyyy-mm-dd');
  }
  SpreadsheetApp.flush();
  return { success: true, count: rows.length, capturedAt: formatDateISO(stamp), keptPrevious: keptPrevious };
}

/**
 * Adds rows to the baseline without touching the entries already there.
 *
 * This is what lets a deliverable created mid-flight join the commitment from
 * today, while everything captured earlier keeps the dates it was committed
 * to - re-capturing the whole plan would quietly adopt every slip that has
 * happened since, which is the opposite of what a baseline is for.
 */
function addToBaseline(rowNums, sheetIdOrUrl) {
  var keys = (rowNums || []).filter(function (k) { return k !== null && k !== undefined && k !== ''; });
  if (!keys.length) return { success: true, added: 0 };

  var ss = getSpreadsheet(sheetIdOrUrl);
  var planSheet = requirePlanSheet_(ss);
  var cols = resolvePlanColumns_(planSheet);
  var index = buildRowIndex_(planSheet, cols);
  // A bare number keeps its old contract: out of range is skipped, not fatal.
  // A row key that names a deliverable nobody can find refuses, like any write.
  var wanted = [];
  keys.forEach(function (k) {
    if (k !== null && typeof k === 'object') {
      wanted.push(resolvePlanRow_(planSheet, k, index).row);
      return;
    }
    var n = Math.round(toNumber_(k));
    if (n >= 2 && n <= planSheet.getMaxRows()) wanted.push(n);
  });
  if (!wanted.length) return { success: true, added: 0 };

  var sheet = findSheet_(ss, SHEET_NAMES.BASELINE);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAMES.BASELINE);
    writeBaselineHeader_(sheet);
  } else if (sheet.getMaxColumns() < BASELINE_WIDTH || cleanString_(sheet.getRange(1, BASELINE_WIDTH).getValue()) === '') {
    // A tab written before refs were stored: give it the column, keep its rows.
    writeBaselineHeader_(sheet);
  }

  // "Already in" is judged on where each entry's deliverable is now, not on
  // the row it was captured at - otherwise a row inserted above would make a
  // brand-new deliverable look committed.
  var already = {};
  resolveBaseline_(readBaseline_(ss), index).items.forEach(function (b) {
    if (!b.orphan) already[b.rowNum] = true;
  });

  var stamp = atMidnight_(new Date());
  var rows = [];
  wanted.forEach(function (rowNum) {
    if (already[rowNum]) return;
    if (rowNum > planSheet.getMaxRows()) return;
    var width = 1;
    for (var key in cols) {
      if (cols.hasOwnProperty(key)) width = Math.max(width, cols[key] + 1);
    }
    var row = readBlock_(planSheet, rowNum, 1, 1, width)[0];
    if (!row) return;
    var start = parseDateVal(pick_(row, cols.start));
    var end = parseDateVal(pick_(row, cols.end));
    if (!start || !end) return;
    if (end.getTime() < start.getTime()) { var sw = start; start = end; end = sw; }
    already[rowNum] = true;   // the same deliverable asked for twice
    rows.push([
      rowNum,
      cleanString_(pick_(row, cols.trackId) || pick_(row, cols.ref)),
      cleanString_(pick_(row, cols.title)),
      start,
      end,
      toNumber_(pick_(row, cols.amount)),
      stamp,
      cleanString_(pick_(row, cols.ref))
    ]);
  });

  if (!rows.length) return { success: true, added: 0 };

  var firstFree = Math.max(2, sheet.getLastRow() + 1);
  if (firstFree + rows.length - 1 > sheet.getMaxRows()) {
    sheet.insertRowsAfter(sheet.getMaxRows(), firstFree + rows.length - 1 - sheet.getMaxRows());
  }
  sheet.getRange(firstFree, 1, rows.length, BASELINE_WIDTH).setValues(rows);
  sheet.getRange(firstFree, 4, rows.length, 2).setNumberFormat('yyyy-mm-dd');
  sheet.getRange(firstFree, 7, rows.length, 1).setNumberFormat('yyyy-mm-dd');

  SpreadsheetApp.flush();
  return { success: true, added: rows.length, capturedAt: formatDateISO(stamp) };
}

/** Removes the baseline so the chart stops drawing drift. */
function clearBaseline(sheetIdOrUrl) {
  var ss = getSpreadsheet(sheetIdOrUrl);
  var sheet = findSheet_(ss, SHEET_NAMES.BASELINE);
  var keptPrevious = false;
  if (sheet) {
    keptPrevious = backupBaseline_(ss, sheet);
    sheet.clear();
    writeBaselineHeader_(sheet);
    SpreadsheetApp.flush();
  }
  return { success: true, keptPrevious: keptPrevious };
}

/**
 * Copies the baseline about to be replaced into a hidden `baseline-previous`
 * tab. A baseline is the one record of what was committed: Re-capture and
 * Clear used to destroy it in a single click, with nothing to go back to but
 * the sheet's version history. One level is kept - enough to undo a misclick.
 * Returns whether there was anything to keep.
 */
function backupBaseline_(ss, baselineSheet) {
  if (!baselineSheet || baselineSheet.getLastRow() < 2) return false;
  var values = readBlock_(baselineSheet, 1, 1, baselineSheet.getLastRow(), BASELINE_WIDTH);
  writeBaselineTab_(ss, SHEET_NAMES.BASELINE_PREVIOUS, values, true);
  return true;
}

/** Replaces a baseline-shaped tab's content, creating (and hiding) it if asked. */
function writeBaselineTab_(ss, name, values, hidden) {
  var sheet = findSheet_(ss, name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (sheet.getMaxColumns() < BASELINE_WIDTH) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), BASELINE_WIDTH - sheet.getMaxColumns());
  }
  if (sheet.getMaxRows() < values.length + 1) {
    sheet.insertRowsAfter(sheet.getMaxRows(), values.length + 1 - sheet.getMaxRows());
  }
  sheet.clear();
  var rows = values.map(function (r) {
    var out = r.slice(0, BASELINE_WIDTH);
    while (out.length < BASELINE_WIDTH) out.push('');
    return out;
  });
  if (rows.length) {
    sheet.getRange(1, 1, rows.length, BASELINE_WIDTH).setValues(rows);
    if (rows.length > 1) {
      sheet.getRange(2, 4, rows.length - 1, 2).setNumberFormat('yyyy-mm-dd');
      sheet.getRange(2, 7, rows.length - 1, 1).setNumberFormat('yyyy-mm-dd');
    }
  }
  if (hidden && sheet.hideSheet) sheet.hideSheet();
  return sheet;
}

/** What the hidden previous baseline holds, for the planner to offer it back. */
function readPreviousBaseline_(ss) {
  var sheet = findSheet_(ss, SHEET_NAMES.BASELINE_PREVIOUS);
  if (!sheet || sheet.getLastRow() < 2) return null;
  var values = readBlock_(sheet, 2, 1, sheet.getLastRow() - 1, BASELINE_WIDTH);
  var count = 0;
  var capturedAt = '';
  values.forEach(function (row) {
    if (!(Math.round(toNumber_(row[0])) >= 2)) return;
    count++;
    if (!capturedAt) {
      var stamp = parseDateVal(row[6]);
      if (stamp) capturedAt = formatDateISO(stamp);
    }
  });
  return count ? { capturedAt: capturedAt, count: count } : null;
}

/**
 * Swaps the baseline with the previous one, so a Re-capture or a Clear made
 * by mistake can be taken back - and taking it back can itself be undone,
 * since the swap keeps the replaced one as the new previous.
 */
function restorePreviousBaseline(sheetIdOrUrl) {
  var ss = getSpreadsheet(sheetIdOrUrl);
  var previous = findSheet_(ss, SHEET_NAMES.BASELINE_PREVIOUS);
  if (!previous || previous.getLastRow() < 2) {
    throw new Error('There is no previous baseline to restore.');
  }
  var previousValues = readBlock_(previous, 1, 1, previous.getLastRow(), BASELINE_WIDTH);
  var current = findSheet_(ss, SHEET_NAMES.BASELINE);
  var currentValues = (current && current.getLastRow() >= 1)
    ? readBlock_(current, 1, 1, Math.max(1, current.getLastRow()), BASELINE_WIDTH)
    : [BASELINE_HEADER.slice()];

  writeBaselineTab_(ss, SHEET_NAMES.BASELINE, previousValues, false);
  writeBaselineTab_(ss, SHEET_NAMES.BASELINE_PREVIOUS, currentValues, true);
  SpreadsheetApp.flush();
  var restored = readBaseline_(ss);
  return { success: true, capturedAt: restored.capturedAt, count: restored.items.length };
}

function readStages_(ss) {
  var stagesSheet = findSheet_(ss, SHEET_NAMES.STAGES);
  var stages = [];
  if (!stagesSheet || stagesSheet.getLastRow() < 1) return stages;
  var values = readBlock_(stagesSheet, 1, 1, stagesSheet.getLastRow(), 1);
  values.forEach(function (row) {
    var val = cleanString_(row[0]);
    if (val !== '' && stages.indexOf(val) === -1) stages.push(val);
  });
  return stages;
}

function readGates_(ss) {
  var gates = [];
  GATE_SOURCES.forEach(function (source) {
    var sheet = findSheet_(ss, source.sheet);
    if (!sheet || sheet.getLastRow() < 2) return;
    var values = readBlock_(sheet, 2, 1, sheet.getLastRow() - 1, 2);
    values.forEach(function (row, index) {
      var name = cleanString_(row[0]);
      var date = parseDateVal(row[1]);
      if (name === '' || !date) return;
      gates.push({
        rowNum: index + 2,
        sheetName: source.sheet,
        name: name,
        date: formatDateISO(date),
        type: source.type,
        isHc: source.isHc
      });
    });
  });
  return gates;
}

/* ------------------------------------------------------------------ */
/* Writing                                                             */
/* ------------------------------------------------------------------ */

/**
 * Moves every task and gate date by `deltaDays`. Reads and writes each tab in
 * a single batched range so a large plan stays within the execution quota.
 */
function shiftAllDates(deltaDays, sheetIdOrUrl) {
  var delta = Math.round(toNumber_(deltaDays));
  if (!delta) return { success: true, count: 0, gateCount: 0, deltaDays: 0, kept: 0 };

  var ss = getSpreadsheet(sheetIdOrUrl);
  var taskRows = {};
  var gateCount = 0;
  var kept = 0;

  // A date computed by a formula is left to its formula: shifting the dates it
  // is computed from moves it anyway, and replacing it with a value would
  // break the chain the user built.
  var planSheet = findSheet_(ss, SHEET_NAMES.PLAN);
  if (planSheet && planSheet.getLastRow() >= 2) {
    var cols = resolvePlanColumns_(planSheet);
    requirePlanColumns_(cols);
    var numRows = planSheet.getLastRow() - 1;
    var cells = [];
    ['start', 'end'].forEach(function (key) {
      var col = cols[key] + 1;
      var values = planSheet.getRange(2, col, numRows, 1).getValues();
      values.forEach(function (v, i) {
        if (isBlankOrNA_(v[0])) return;
        var parsed = parseDateVal(v[0]);
        if (!parsed) return;
        cells.push({ row: i + 2, col: col, value: addDays_(parsed, delta), field: key });
      });
    });
    var planResult = writeCells_(planSheet, cells);
    kept += planResult.kept.length;
    cells.forEach(function (c) { taskRows[c.row] = true; });
    planResult.kept.forEach(function (k) {
      // A row whose two dates are both formulas did not move by our hand.
      if (!cells.some(function (c) { return c.row === k.row && c.field !== k.field; })) delete taskRows[k.row];
    });
  }

  GATE_SOURCES.forEach(function (source) {
    var sheet = findSheet_(ss, source.sheet);
    if (!sheet || sheet.getLastRow() < 2 || sheet.getMaxColumns() < 2) return;
    var values = sheet.getRange(2, 2, sheet.getLastRow() - 1, 1).getValues();
    var cells = [];
    values.forEach(function (v, i) {
      if (isBlankOrNA_(v[0])) return;
      var parsed = parseDateVal(v[0]);
      if (!parsed) return;
      cells.push({ row: i + 2, col: 2, value: addDays_(parsed, delta), field: 'date' });
    });
    var gateResult = writeCells_(sheet, cells);
    gateCount += gateResult.written;
    kept += gateResult.kept.length;
  });

  SpreadsheetApp.flush();
  return { success: true, count: Object.keys(taskRows).length, gateCount: gateCount, deltaDays: delta, kept: kept };
}


function updateGateDate(sheetName, rowNum, dateStr, sheetIdOrUrl) {
  var ss = getSpreadsheet(sheetIdOrUrl);
  var name = String(sheetName || SHEET_NAMES.GATES_SYSTEM);
  var sheet = findSheet_(ss, name);
  if (!sheet) throw new Error('Sheet "' + name + '" not found.');

  var row = Math.round(toNumber_(rowNum));
  if (!(row >= 2)) throw new Error('Invalid gate row number: ' + rowNum);
  if (row > sheet.getMaxRows()) throw new Error('Gate row ' + row + ' is past the end of "' + name + '".');

  var result = writeCells_(sheet, [{ row: row, col: 2, value: coerceDateForCell_(dateStr), field: 'date' }]);
  SpreadsheetApp.flush();
  return {
    success: true, sheetName: name, rowNum: row,
    kept: result.kept.map(function (k) { return { rowNum: k.row, field: k.field }; })
  };
}

/**
 * Updates the editable fields of one deliverable. `undefined` fields are left
 * untouched, so the UI can send a partial patch.
 */
function updateTaskDetails(rowNum, title, trackId, stage, startStr, endStr, comment, sheetIdOrUrl) {
  return updateTaskFields(rowNum, {
    title: title,
    trackId: trackId,
    stage: stage,
    start: startStr,
    end: endStr,
    comment: comment
  }, sheetIdOrUrl);
}

/**
 * Writes an arbitrary set of fields of one deliverable. `fields` keys are the
 * logical column names (title, trackId, stage, amount, start, end, comment,
 * currency, unit); anything absent is left untouched.
 *
 * Cells are written in one batched range rather than one call per field, so a
 * full edit costs a single round trip.
 */
function updateTaskFields(rowNum, fields, sheetIdOrUrl) {
  var ss = getSpreadsheet(sheetIdOrUrl);
  var planSheet = requirePlanSheet_(ss);
  var located = resolvePlanRow_(planSheet, rowNum);
  var row = located.row;
  var cols = resolvePlanColumns_(planSheet);
  var patch = fields || {};

  var DATE_FIELDS = { start: true, end: true };
  var NUMBER_FIELDS = { amount: true, consumed: true };
  var cells = [];
  var missing = [];

  PLAN_FIELDS.forEach(function (key) {
    if (!patch.hasOwnProperty(key)) return;
    if (patch[key] === undefined || patch[key] === null) return;
    if (!(cols[key] >= 0)) {
      missing.push(key);
      return;
    }
    var value = patch[key];
    if (DATE_FIELDS[key]) {
      // 'N/A' is how the planner parks a row, so it must survive as text.
      value = isBlankOrNA_(value) ? 'N/A' : coerceDateForCell_(value);
    } else if (NUMBER_FIELDS[key]) {
      value = toNumber_(value);
    }
    cells.push({ row: row, col: cols[key] + 1, value: value, field: key });
  });

  if (!cells.length && missing.length) {
    throw new Error('The "plan" tab has no ' + missing.map(function (k) { return FIELD_LABELS[k]; }).join(', ') +
      ' column, so this could not be saved. Add a column headed "' + FIELD_LABELS[missing[0]] + '".');
  }
  var result = writeCells_(planSheet, cells);

  SpreadsheetApp.flush();
  return {
    success: true, rowNum: row, written: result.written, moved: located.moved,
    kept: result.kept.map(function (k) { return { rowNum: k.row, field: k.field }; }),
    missing: missing
  };
}

/**
 * Writes fields on several deliverables at once: `updates` is
 * [{rowNum, fields}], each rowNum a plain number or a row key. Every row is
 * found before anything is written, and only the named cells are touched.
 * Used when one edit belongs to a whole line - its stage, for instance.
 */
function updateTaskFieldsBatch(updates, sheetIdOrUrl) {
  var list = updates || [];
  if (!list.length) return { success: true, count: 0 };
  var ss = getSpreadsheet(sheetIdOrUrl);
  var planSheet = requirePlanSheet_(ss);
  var cols = resolvePlanColumns_(planSheet);
  var index = buildRowIndex_(planSheet, cols);
  var NUMBER_FIELDS = { amount: true, consumed: true };
  var DATE_FIELDS = { start: true, end: true };
  var cells = [];
  var missing = [];
  var moved = 0;

  list.forEach(function (u) {
    var located = resolvePlanRow_(planSheet, u.rowNum, index);
    if (located.moved) moved++;
    var fields = u.fields || {};
    PLAN_FIELDS.forEach(function (key) {
      if (!fields.hasOwnProperty(key) || fields[key] === undefined || fields[key] === null) return;
      if (!(cols[key] >= 0)) { if (missing.indexOf(key) === -1) missing.push(key); return; }
      var value = fields[key];
      if (DATE_FIELDS[key]) value = isBlankOrNA_(value) ? 'N/A' : coerceDateForCell_(value);
      else if (NUMBER_FIELDS[key]) value = toNumber_(value);
      cells.push({ row: located.row, col: cols[key] + 1, value: value, field: key });
    });
  });
  if (!cells.length && missing.length) {
    throw new Error('The "plan" tab has no ' + missing.map(function (k) { return FIELD_LABELS[k]; }).join(', ') +
      ' column, so this could not be saved.');
  }
  var result = writeCells_(planSheet, cells);
  SpreadsheetApp.flush();
  return {
    success: true, count: list.length, moved: moved, missing: missing,
    kept: result.kept.map(function (k) { return { rowNum: k.row, field: k.field }; })
  };
}

/**
 * Appends a deliverable to the plan sheet and returns the row it landed on,
 * which is the identity the planner uses from then on.
 */
function addTask(fields, sheetIdOrUrl) {
  var ss = getSpreadsheet(sheetIdOrUrl);
  var planSheet = requirePlanSheet_(ss);
  var cols = resolvePlanColumns_(planSheet);
  var patch = fields || {};

  if (!parseDateVal(patch.start) || !parseDateVal(patch.end)) {
    throw new Error('A new deliverable needs a readable start and end date.');
  }

  var width = 1;
  for (var key in cols) {
    if (cols.hasOwnProperty(key)) width = Math.max(width, cols[key] + 1);
  }
  if (planSheet.getMaxColumns() < width) {
    planSheet.insertColumnsAfter(planSheet.getMaxColumns(), width - planSheet.getMaxColumns());
  }

  var row = planSheet.getLastRow() + 1;
  if (row < 2) row = 2;
  if (row > planSheet.getMaxRows()) {
    planSheet.insertRowsAfter(planSheet.getMaxRows(), row - planSheet.getMaxRows());
  }

  var blank = [];
  for (var i = 0; i < width; i++) blank.push('');
  planSheet.getRange(row, 1, 1, width).setValues([blank]);

  var written = updateTaskFields(row, patch, sheetIdOrUrl);
  ['start', 'end'].forEach(function (key) {
    if (cols[key] >= 0) planSheet.getRange(row, cols[key] + 1).setNumberFormat('yyyy-mm-dd');
  });

  SpreadsheetApp.flush();
  return { success: true, rowNum: row, missing: written.missing };
}

/**
 * Soft delete: the row stays, its dates become 'N/A'. The planner already
 * treats that as "parked", so the deliverable leaves the chart while its
 * title, effort and comment survive - and no row number shifts, which would
 * otherwise invalidate every identity the open clients hold.
 */
function deleteTask(rowNum, sheetIdOrUrl) {
  var ss = getSpreadsheet(sheetIdOrUrl);
  var planSheet = requirePlanSheet_(ss);
  var located = resolvePlanRow_(planSheet, rowNum);
  var row = located.row;
  var cols = resolvePlanColumns_(planSheet);
  requirePlanColumns_(cols);

  // Parking a row means blanking both dates. A date computed by a formula
  // would come straight back, and replacing the formula would destroy the
  // user's own logic - so the row is refused whole rather than half parked.
  var computed = ['start', 'end'].filter(function (key) {
    return planSheet.getRange(row, cols[key] + 1).getFormulas()[0][0] !== '';
  });
  if (computed.length) {
    throw new Error('The ' + computed.map(function (k) { return FIELD_LABELS[k].toLowerCase(); }).join(' and ') +
      ' date of this deliverable is computed by a formula in the sheet, so it cannot be removed from ' +
      'here. Nothing was changed: edit the formula in the sheet.');
  }

  // The dates are about to become N/A. They used to survive only in the
  // undo history of the page that removed them; a note on the cell keeps
  // them in the sheet, where anyone can put them back.
  var startCell = planSheet.getRange(row, cols.start + 1);
  var was = [startCell.getValue(), planSheet.getRange(row, cols.end + 1).getValue()].map(function (v) {
    var d = parseDateVal(v);
    return d ? formatDateISO(d) : cleanString_(v);
  });
  if (startCell.setNote && (was[0] || was[1])) {
    startCell.setNote('Removed from the chart on ' + formatDateISO(new Date()) + '. Its dates were ' +
      was[0] + ' \u2192 ' + was[1] + '.');
  }

  writeCells_(planSheet, [
    { row: row, col: cols.start + 1, value: 'N/A', field: 'start' },
    { row: row, col: cols.end + 1, value: 'N/A', field: 'end' }
  ]);
  SpreadsheetApp.flush();
  return { success: true, rowNum: row, moved: located.moved, previous: { start: was[0], end: was[1] } };
}

/**
 * Applies many date changes at once. Used by the collision resolver, where a
 * cascade can move a dozen deliverables: one call instead of a dozen keeps it
 * inside the execution quota and makes the whole move atomic from the
 * client's point of view.
 */
function updateTaskDatesBatch(updates, sheetIdOrUrl) {
  var list = updates || [];
  if (!list.length) return { success: true, count: 0 };

  var ss = getSpreadsheet(sheetIdOrUrl);
  var planSheet = requirePlanSheet_(ss);
  var cols = resolvePlanColumns_(planSheet);
  requirePlanColumns_(cols);

  // Every row is found BEFORE anything is written, so a deliverable that can
  // no longer be found stops the whole batch rather than half of it.
  var index = buildRowIndex_(planSheet, cols);
  var moved = 0;
  var cells = [];
  var rows = {};
  list.forEach(function (u) {
    var located = resolvePlanRow_(planSheet, u.rowNum, index);
    if (located.moved) moved++;
    rows[located.row] = true;
    if (u.start !== undefined) cells.push({ row: located.row, col: cols.start + 1, value: coerceDateForCell_(u.start), field: 'start' });
    if (u.end !== undefined) cells.push({ row: located.row, col: cols.end + 1, value: coerceDateForCell_(u.end), field: 'end' });
  });

  // Only the cells of the rows being moved are written - never the block
  // between them, which used to flatten the formulas of every row in between.
  var result = writeCells_(planSheet, cells);
  SpreadsheetApp.flush();
  return {
    success: true, count: Object.keys(rows).length, moved: moved,
    kept: result.kept.map(function (k) { return { rowNum: k.row, field: k.field }; })
  };
}

function updateTaskDates(rowNum, startStr, endStr, sheetIdOrUrl) {
  return updateTaskFields(rowNum, { start: startStr, end: endStr }, sheetIdOrUrl);
}

/* ------------------------------------------------------------------ */
/* Writing cells                                                       */
/* ------------------------------------------------------------------ */

/**
 * Writes exactly the cells given, and nothing else.
 *
 * Two rules, both learnt the hard way. Never read a block and write it back:
 * that rewrites every cell in between with its current value, which flattens
 * any formula sitting there - an edited title and start date used to erase
 * the Amount formula between them, and a batch moving rows 2 and 10 the date
 * formulas of rows 3 to 9. And never write over a formula: it is the user's
 * way of saying where a value comes from, so the cell is left alone and
 * reported back, and whatever it computes is what the chart will show.
 *
 * `cells` is [{row, col, value, field}] (1-based). Adjacent cells are grouped
 * into runs, so a typical edit still costs one or two calls.
 * Returns {written, kept}, `kept` being the cells left to their formula.
 */
function writeCells_(sheet, cells) {
  var maxRows = sheet.getMaxRows();
  var maxCols = sheet.getMaxColumns();
  var list = (cells || []).filter(function (c) {
    return c.row >= 1 && c.row <= maxRows && c.col >= 1 && c.col <= maxCols;
  });
  if (!list.length) return { written: 0, kept: [] };

  var minRow = Infinity, maxRow = 0, minCol = Infinity, maxCol = 0;
  list.forEach(function (c) {
    minRow = Math.min(minRow, c.row); maxRow = Math.max(maxRow, c.row);
    minCol = Math.min(minCol, c.col); maxCol = Math.max(maxCol, c.col);
  });
  // Reading formulas is harmless, so one read over the whole box is fine.
  var formulas = sheet.getRange(minRow, minCol, maxRow - minRow + 1, maxCol - minCol + 1).getFormulas();

  var kept = [];
  var toWrite = [];
  list.forEach(function (c) {
    if (formulas[c.row - minRow][c.col - minCol] !== '') kept.push(c);
    else toWrite.push(c);
  });

  // Runs along a row, then identical runs on consecutive rows stacked into a
  // block - so moving five neighbouring rows is still a single call.
  toWrite.sort(function (a, b) { return (a.row - b.row) || (a.col - b.col); });
  var runs = [];
  toWrite.forEach(function (c) {
    var last = runs[runs.length - 1];
    if (last && last.row === c.row && last.col + last.values.length === c.col) last.values.push(c.value);
    else runs.push({ row: c.row, col: c.col, values: [c.value] });
  });
  var blocks = [];
  runs.forEach(function (r) {
    var last = blocks[blocks.length - 1];
    if (last && last.col === r.col && last.width === r.values.length && last.row + last.rows.length === r.row) {
      last.rows.push(r.values);
    } else {
      blocks.push({ row: r.row, col: r.col, width: r.values.length, rows: [r.values] });
    }
  });
  blocks.forEach(function (b) {
    sheet.getRange(b.row, b.col, b.rows.length, b.width).setValues(b.rows);
  });

  return { written: toWrite.length, kept: kept };
}

/**
 * Finds a tab by name, forgiving what a person cannot see or does not think
 * of as a difference: case, spaces, hyphens, underscores. "plan " with a
 * trailing space, "Plan" or "Gates System" for gates-system used to read as a
 * missing tab - for the gates, without a word. An exact match still wins.
 */
function findSheet_(ss, name) {
  var exact = ss.getSheetByName(name);
  if (exact) return exact;
  var wanted = looseName_(name);
  var sheets = ss.getSheets ? ss.getSheets() : [];
  for (var i = 0; i < sheets.length; i++) {
    if (looseName_(sheets[i].getName()) === wanted) return sheets[i];
  }
  return null;
}

function looseName_(name) {
  return String(name || '').toLowerCase().replace(/[\s\-_.]+/g, '');
}

function requirePlanSheet_(ss) {
  var planSheet = findSheet_(ss, SHEET_NAMES.PLAN);
  if (!planSheet) throw new Error('Sheet "' + SHEET_NAMES.PLAN + '" not found.');
  return planSheet;
}

function requirePlanRow_(planSheet, rowNum) {
  var row = Math.round(toNumber_(rowNum));
  if (!(row >= 2)) throw new Error('Invalid plan row number: ' + rowNum);
  if (row > planSheet.getMaxRows()) throw new Error('Plan row ' + row + ' is past the end of the sheet.');
  return row;
}

/* ------------------------------------------------------------------ */
/* Finding a deliverable's row                                         */
/* ------------------------------------------------------------------ */

/**
 * A row number says where a deliverable WAS when somebody last read the sheet.
 * Insert or delete a row in Google Sheets and every row below it moves, so a
 * number alone would write onto the wrong deliverable, and pin a baseline on
 * the wrong one. The Ref is what identifies a deliverable; the title backs it
 * up for rows that have none.
 *
 * Every write therefore accepts a "row key": a plain number, trusted as-is the
 * way the original functions were always called, or {row, ref, title}, which
 * is checked against the sheet and found again if the row has moved.
 */
var ROW_LOST_MARKER = '[row-lost] ';

/** Titles are compared the way the planner shows them: trimmed, brackets dropped. */
function normTitle_(value) {
  return cleanString_(value).replace(/[\[\]]/g, '');
}

/** Ref and title of every plan row, from rows already read (row 2 first). */
function indexPlanRows_(rows, cols) {
  var index = { byRef: {}, byTitle: {}, refAt: {}, titleAt: {} };
  (rows || []).forEach(function (row, i) {
    var rowNum = i + 2;
    var ref = cleanString_(pick_(row, cols.ref));
    var title = normTitle_(pick_(row, cols.title));
    index.refAt[rowNum] = ref;
    index.titleAt[rowNum] = title;
    if (ref) (index.byRef[ref] = index.byRef[ref] || []).push(rowNum);
    if (title) (index.byTitle[title] = index.byTitle[title] || []).push(rowNum);
  });
  return index;
}

function buildRowIndex_(planSheet, cols) {
  var last = planSheet.getLastRow();
  if (last < 2) return indexPlanRows_([], cols);
  var width = Math.max(cols.ref, cols.title) + 1;
  return indexPlanRows_(readBlock_(planSheet, 2, 1, last - 1, width), cols);
}

/**
 * Where a deliverable is now, or null when it cannot be found.
 *
 * The ref decides when there is one. Without a ref the title stands in: the
 * row is kept if it still carries that title, else the one row that does is
 * taken. Two ref-less rows with the same title cannot be told apart by
 * anything - that case behaves as it always did, which is why every
 * deliverable should have a ref, and why the planner gives one to anything it
 * creates.
 */
function locateRow_(index, key) {
  if (key === null || typeof key !== 'object') {
    return { row: Math.round(toNumber_(key)), moved: false };
  }
  var row = Math.round(toNumber_(key.row));
  var ref = cleanString_(key.ref);
  var title = normTitle_(key.title);
  var at = function (r) { return { row: r, moved: r !== row }; };

  if (ref) {
    if (index.refAt[row] === ref) return at(row);
    var byRef = index.byRef[ref] || [];
    if (byRef.length === 1) return at(byRef[0]);
    if (byRef.length > 1) {
      var sameTitle = byRef.filter(function (r) { return index.titleAt[r] === title; });
      return sameTitle.length === 1 ? at(sameTitle[0]) : null;
    }
    // The ref is nowhere in the sheet - edited by hand, most likely - so the
    // title is all that is left to go on.
  }
  if (!title) return ref ? null : at(row);
  if (index.titleAt[row] === title) return at(row);
  var byTitle = index.byTitle[title] || [];
  return byTitle.length === 1 ? at(byTitle[0]) : null;
}

/** Resolves a row key to the row to write, or refuses with nothing written. */
function resolvePlanRow_(planSheet, key, index) {
  if (key === null || typeof key !== 'object') {
    return { row: requirePlanRow_(planSheet, key), moved: false };
  }
  var idx = index || buildRowIndex_(planSheet, resolvePlanColumns_(planSheet));
  var found = locateRow_(idx, key);
  if (!found) {
    var who = cleanString_(key.ref) || ('\u201c' + normTitle_(key.title) + '\u201d');
    throw new Error(ROW_LOST_MARKER + 'The sheet changed since this view was loaded: ' + who +
      ' is no longer on row ' + key.row + ' and could not be told apart from the other rows. ' +
      'Nothing was written.');
  }
  return { row: requirePlanRow_(planSheet, found.row), moved: found.moved };
}

/**
 * Writes real Date values rather than text, so the cell keeps its number
 * format and reads back as a Date. Unparseable input is written verbatim.
 */
function coerceDateForCell_(value) {
  var parsed = parseDateVal(value);
  return parsed ? parsed : value;
}

/* ------------------------------------------------------------------ */
/* Portfolio: several development plans at once                        */
/* ------------------------------------------------------------------ */

/**
 * The registry of plans the portfolio page aggregates, kept in script
 * properties so it is shared by everyone opening the web app rather than
 * living in one person's browser. Each entry is {id, url, person, subject}.
 */
function getPortfolioPlans() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(PORTFOLIO_PROPERTY);
    if (!raw) return [];
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function savePortfolioPlans(plans) {
  var list = normalizePlanRegistry_(plans);
  PropertiesService.getScriptProperties().setProperty(PORTFOLIO_PROPERTY, JSON.stringify(list));
  return { success: true, plans: list };
}

/**
 * One shape for a registry entry, whether it arrives from the live registry
 * or out of a saved configuration. `unit` is the department the person
 * belongs to, which is what lets the portfolio narrow a plan down to that
 * person's own deliverables instead of everything their sheet tracks.
 */
function normalizePlanRegistry_(plans) {
  return (plans || []).filter(function (p) {
    return p && cleanString_(p.url) !== '';
  }).map(function (p, i) {
    return {
      id: cleanString_(p.id) || ('plan_' + (i + 1) + '_' + new Date().getTime()),
      url: cleanString_(p.url),
      person: cleanString_(p.person),
      subject: cleanString_(p.subject),
      unit: cleanString_(p.unit)
    };
  });
}

/* ------------------------------------------------------------------ */
/* Saved portfolio configurations                                      */
/* ------------------------------------------------------------------ */

/**
 * A configuration is a named set of plans. They live in script properties
 * next to the registry, so they follow the person to whatever browser they
 * open the web app from - which a browser-local list could not do - and a
 * team shares the same shortlist.
 */
function getPortfolioConfigs() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(PORTFOLIO_CONFIGS_PROPERTY);
    if (!raw) return [];
    var parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(function (c) {
      return c && cleanString_(c.name) !== '';
    }).map(function (c) {
      return {
        name: cleanString_(c.name),
        plans: normalizePlanRegistry_(c.plans),
        savedAt: cleanString_(c.savedAt)
      };
    });
  } catch (err) {
    return [];
  }
}

/** Creates or replaces one configuration. Names are unique, case-insensitively. */
function savePortfolioConfig(name, plans) {
  var label = cleanString_(name);
  if (label === '') throw new Error('A configuration needs a name.');
  var list = getPortfolioConfigs().filter(function (c) {
    return c.name.toLowerCase() !== label.toLowerCase();
  });
  list.push({
    name: label,
    plans: normalizePlanRegistry_(plans),
    savedAt: formatDateISO(new Date())
  });
  return { success: true, configs: writePortfolioConfigs_(list) };
}

function deletePortfolioConfig(name) {
  var label = cleanString_(name).toLowerCase();
  var list = getPortfolioConfigs().filter(function (c) {
    return c.name.toLowerCase() !== label;
  });
  return { success: true, configs: writePortfolioConfigs_(list) };
}

function renamePortfolioConfig(oldName, newName) {
  var from = cleanString_(oldName).toLowerCase();
  var to = cleanString_(newName);
  if (to === '') throw new Error('A configuration needs a name.');
  var found = false;
  var list = getPortfolioConfigs().filter(function (c) {
    // Drop anything already sitting on the new name, so a rename cannot
    // leave two configurations the page would show as the same one.
    if (c.name.toLowerCase() === to.toLowerCase() && c.name.toLowerCase() !== from) return false;
    return true;
  }).map(function (c) {
    if (c.name.toLowerCase() !== from) return c;
    found = true;
    return { name: to, plans: c.plans, savedAt: c.savedAt };
  });
  if (!found) throw new Error('No saved configuration named "' + cleanString_(oldName) + '".');
  return { success: true, configs: writePortfolioConfigs_(list) };
}

function writePortfolioConfigs_(list) {
  var sorted = list.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
  var payload = JSON.stringify(sorted);
  if (payload.length > PORTFOLIO_CONFIGS_LIMIT) {
    throw new Error('That would not fit in the script\u2019s storage (' + payload.length +
      ' characters of ' + PORTFOLIO_CONFIGS_LIMIT +
      '). Delete a saved configuration before adding another.');
  }
  PropertiesService.getScriptProperties().setProperty(PORTFOLIO_CONFIGS_PROPERTY, payload);
  return sorted;
}

/** Registry and saved configurations in one round trip, for page load. */
function getPortfolioBootstrap() {
  return { plans: getPortfolioPlans(), configs: getPortfolioConfigs() };
}

/**
 * Reads every registered plan and returns them side by side for the portfolio
 * view. A plan that cannot be opened - renamed, moved, or simply not shared
 * with whoever is looking - comes back with its error rather than sinking the
 * whole page, because a portfolio is most useful when one plan is broken.
 */
function getPortfolioData(plansOverride) {
  var plans = (plansOverride && plansOverride.length) ? plansOverride : getPortfolioPlans();
  var out = [];

  plans.forEach(function (entry) {
    var record = {
      id: cleanString_(entry.id),
      url: cleanString_(entry.url),
      person: cleanString_(entry.person) || 'Unassigned',
      subject: cleanString_(entry.subject) || 'Unsorted',
      unit: cleanString_(entry.unit),
      ok: false,
      error: '',
      sheetName: '',
      tasks: [],
      gates: [],
      stages: [],
      units: [],
      yRows: [],
      tracks: [],
      capacity: []
    };
    try {
      var data = getPlannerData(record.url);
      record.ok = true;
      record.sheetName = data.sheetName;
      record.tasks = data.tasks;
      record.gates = data.gates;
      record.stages = data.stages;
      record.units = data.units;
      record.yRows = data.yRows;
      record.tracks = data.tracks;
      record.capacity = data.capacity;
      record.skippedRows = data.skippedRows;
    } catch (err) {
      record.error = (err && err.message) ? err.message : String(err);
    }
    out.push(record);
  });

  return { plans: out, readAt: formatDateISO(new Date()) };
}

/* ------------------------------------------------------------------ */
/* Date & value helpers                                                */
/* ------------------------------------------------------------------ */

/**
 * Accepts Date objects, spreadsheet serial numbers, ISO strings and
 * day/month/year or month/day/year text. Always returns a local-midnight Date
 * (or null), so day arithmetic never drifts across DST.
 */
/** French month names and their usual abbreviations, as zero-based months. */
var FRENCH_MONTHS = {
  'janvier': 0, 'janv': 0,
  'février': 1, 'fevrier': 1, 'févr': 1, 'fevr': 1, 'fév': 1, 'fev': 1,
  'mars': 2,
  'avril': 3, 'avr': 3,
  'mai': 4,
  'juin': 5,
  'juillet': 6, 'juil': 6,
  'août': 7, 'aout': 7,
  'septembre': 8, 'sept': 8,
  'octobre': 9, 'oct': 9,
  'novembre': 10, 'nov': 10,
  'décembre': 11, 'decembre': 11, 'déc': 11, 'dec': 11
};

function parseDateVal(val) {
  if (val === null || val === undefined || val === '') return null;

  if (val instanceof Date) {
    return isNaN(val.getTime()) ? null : atMidnight_(val);
  }

  if (typeof val === 'number') {
    if (!isFinite(val)) return null;
    // Small numbers are spreadsheet serials; very large ones are ms epochs.
    if (Math.abs(val) < 400000) {
      var serial = new Date(SHEETS_EPOCH_UTC + Math.round(val) * MS_PER_DAY);
      return isNaN(serial.getTime())
        ? null
        : new Date(serial.getUTCFullYear(), serial.getUTCMonth(), serial.getUTCDate());
    }
    var fromMs = new Date(val);
    return isNaN(fromMs.getTime()) ? null : atMidnight_(fromMs);
  }

  if (typeof val === 'string') {
    var str = val.replace(/^\s+|\s+$/g, '');
    if (str === '' || str.toUpperCase() === 'N/A') return null;

    var iso = str.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
    if (iso) return makeDate_(+iso[1], +iso[2] - 1, +iso[3]);

    // "5 avril 2026", "1er janv. 2027": the fallback below only knows English
    // month names, and understood French ones only where the two languages
    // share a beginning - janvier, mars, octobre - silently skipping the rest.
    var fr = str.toLowerCase().match(/^(\d{1,2})(?:er)?\s+([a-zéèêëûüôîïàâç]+)\.?\s+(\d{2,4})$/);
    if (fr && FRENCH_MONTHS.hasOwnProperty(fr[2])) {
      return makeDate_(expandYear_(+fr[3]), FRENCH_MONTHS[fr[2]], +fr[1]);
    }

    var parts = str.split(/[\/\-.]/);
    if (parts.length === 3) {
      var p1 = parseInt(parts[0], 10);
      var p2 = parseInt(parts[1], 10);
      var p3 = parseInt(parts[2], 10);
      if (!isNaN(p1) && !isNaN(p2) && !isNaN(p3)) {
        // Day-first unless the first field cannot be a day.
        if (p1 > 12 || p2 <= 12) return makeDate_(expandYear_(p3), p2 - 1, p1);
        return makeDate_(expandYear_(p3), p1 - 1, p2);
      }
    }

    var loose = new Date(str);
    if (!isNaN(loose.getTime())) return atMidnight_(loose);
  }

  return null;
}

function makeDate_(year, monthIdx, day) {
  var d = new Date(year, monthIdx, day);
  if (isNaN(d.getTime())) return null;
  // Reject overflow such as 31/02 silently rolling into March.
  if (d.getFullYear() !== year || d.getMonth() !== monthIdx || d.getDate() !== day) return null;
  return d;
}

function expandYear_(year) {
  if (year >= 100) return year;
  return year < 70 ? 2000 + year : 1900 + year;
}

function atMidnight_(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays_(d, days) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

function formatDateISO(d) {
  if (!d || !(d instanceof Date) || isNaN(d.getTime())) return '';
  var year = d.getFullYear();
  var month = String(d.getMonth() + 1);
  var day = String(d.getDate());
  if (month.length < 2) month = '0' + month;
  if (day.length < 2) day = '0' + day;
  return year + '-' + month + '-' + day;
}

function isBlankOrNA_(value) {
  if (value === null || value === undefined) return true;
  if (value instanceof Date) return false;
  var str = String(value).replace(/^\s+|\s+$/g, '');
  return str === '' || str.toUpperCase() === 'N/A' || str === '-';
}

function isRowEmpty_(row) {
  for (var i = 0; i < row.length; i++) {
    if (row[i] !== '' && row[i] !== null && row[i] !== undefined) return false;
  }
  return true;
}

function pick_(row, idx) {
  return (idx >= 0 && idx < row.length) ? row[idx] : '';
}

function cleanString_(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return formatDateISO(value);
  return String(value).replace(/^\s+|\s+$/g, '');
}

function toNumber_(value) {
  if (typeof value === 'number') return isFinite(value) ? value : 0;
  if (value === null || value === undefined) return 0;
  // Tolerate "1 234,50", "1,234.50" and "€ 1234".
  var str = String(value).replace(/[^\d.,\-]/g, '').replace(/\s/g, '');
  if (str === '') return 0;
  if (str.indexOf(',') !== -1 && str.indexOf('.') !== -1) {
    str = str.lastIndexOf(',') > str.lastIndexOf('.')
      ? str.replace(/\./g, '').replace(',', '.')
      : str.replace(/,/g, '');
  } else if (str.indexOf(',') !== -1) {
    str = str.replace(',', '.');
  }
  var num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}

function isEuroCurrency_(value) {
  return /^(euro|euros|eur|€)$/i.test(cleanString_(value));
}
