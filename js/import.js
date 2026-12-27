/* Reads the consolidated Excel report (tabs Q1–Q4, or the single-sheet original) and CSV files. */
const flat = s => String(s).normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");

// Spellings used in the Excel report that differ from the official list.
const ALIASES = { datusilongan: "Silongan Poblacion", fortpoyohon: "Port Poyohon Poblacion",
                  jprizal: "Jose Rizal Poblacion", mladebugabus: "Manila de Bugabus" };
const NAMES = new Map();
BARANGAYS.forEach(function (b) { NAMES.set(flat(b), b); NAMES.set(flat(b.replace(/ Poblacion$/, "")), b); });
Object.keys(ALIASES).forEach(k => NAMES.set(k, ALIASES[k]));
const findBarangay = s => NAMES.get(flat(s));

const MONTHS = { january: 1, april: 2, july: 3, october: 4 };

function amount(v) {
  const s = String(v === undefined ? "" : v).replace(/[₱,\s]/g, "");
  if (s === "" || s === "-") return 0;
  const n = Number(s);
  return isFinite(n) && n >= 0 ? n : null;
}

/* A fund report sheet: a header row with "Barangay" and "Appropriation", a second header row, then data. */
function parseReportSheet(name, grid, errors) {
  const h = grid.findIndex(r => r.some(c => flat(c) === "barangay") && r.some(c => flat(c) === "appropriation"));
  if (h < 0) return null;
  const title = grid.slice(0, h).map(r => r.join(" ")).join(" ").toLowerCase();
  const year = +(title.match(/as of[^0-9]*(20\d\d)/) || [])[1];
  const month = (title.match(/as of\s+(january|april|july|october)/) || [])[1];
  const quarter = /^q[1-4]$/i.test(name) ? +name[1] : MONTHS[month];
  if (!year || !quarter) { errors.push(name + ': the "As of APRIL-JUNE 2026" line is missing or unreadable'); return null; }

  const top = grid[h], sub = grid[h + 1] || [];
  const find = (row, test) => row.findIndex(c => test(String(c).toLowerCase().trim()));
  const col = {
    barangay: find(top, c => c === "barangay"),
    a70: find(sub, c => c === "0.7" || c === "70%"), a30: find(sub, c => c === "0.3" || c === "30%"),
    DPM: find(sub, c => c.startsWith("prevention")), DP: find(sub, c => c.startsWith("preparedness")),
    DR: find(sub, c => c.startsWith("response")), DRR: find(sub, c => c.startsWith("rehab")),
    QRF: find(sub, c => c.startsWith("qrf")), remarks: find(sub, c => c.startsWith("materials"))
  };
  const lacking = Object.keys(col).filter(k => col[k] < 0);
  if (lacking.length) { errors.push(name + ": cannot find column(s) " + lacking.join(", ")); return null; }

  const records = [], seen = new Set();
  let entered = false;
  for (let i = h + 2; i < grid.length; i++) {
    const label = String(grid[i][col.barangay] || "").trim();
    if (flat(label) === "total") break;
    if (!label) continue;
    const where = name + " row " + (i + 1) + " (" + label + ")";
    const rec = { year: year, quarter: quarter, barangay: findBarangay(label) };
    if (!rec.barangay) { errors.push(where + ": unknown barangay"); continue; }
    if (seen.has(rec.barangay)) errors.push(where + ": listed twice");
    seen.add(rec.barangay);
    ["a70", "a30", "DPM", "DP", "DR", "DRR", "QRF"].forEach(function (k) {
      rec[k] = amount(grid[i][col[k]]);
      if (rec[k] === null) errors.push(where + ": " + k + " is not a valid amount");
    });
    rec.remarks = String(grid[i][col.remarks] || "").trim();
    if (rec.DPM || rec.DP || rec.DR || rec.DRR || rec.QRF || rec.remarks) entered = true;
    records.push(rec);
  }
  return { year: year, quarter: quarter, records: records, entered: entered };
}

function parseReports(grid, fallbackYear, errors) {
  const h = grid.findIndex(r => r.some(c => flat(c) === "report") && r.some(c => flat(c) === "status"));
  if (h < 0) return [];
  const head = grid[h].map(flat), out = [], seen = new Set();
  grid.slice(h + 1).forEach(function (row, i) {
    const get = n => String(row[head.indexOf(n)] === undefined ? "" : row[head.indexOf(n)]).trim();
    if (!get("barangay") && !get("report") && !get("status")) return;
    const where = "Reports row " + (h + i + 2);
    const rec = { year: head.includes("year") ? +get("year") : fallbackYear,
      quarter: +get("quarter").replace(/^q/i, ""), barangay: findBarangay(get("barangay")), report: get("report"),
      status: { ontime: "On time", late: "Late", missing: "Missing" }[flat(get("status"))] };
    if (!rec.year) errors.push(where + ": no year");
    if (!QUARTERS.includes(rec.quarter)) errors.push(where + ": quarter must be Q1 to Q4");
    if (!rec.barangay) errors.push(where + ': unknown barangay "' + get("barangay") + '"');
    if (!rec.report) errors.push(where + ": report name is empty");
    if (!rec.status) errors.push(where + ": status must be On time, Late or Missing");
    const key = rowKey("reports", rec);
    if (seen.has(key)) errors.push(where + ": duplicate of an earlier row");
    seen.add(key);
    out.push(rec);
  });
  return out;
}

/* Programs, projects and activities: one row per item bought or done. */
function parsePPA(grid, fallbackYear, errors) {
  const h = grid.findIndex(r => r.some(c => flat(c) === "item") && r.some(c => flat(c) === "quantity"));
  if (h < 0) return [];
  const head = grid[h].map(flat), out = [];
  grid.slice(h + 1).forEach(function (row, i) {
    const get = n => { const k = head.findIndex(x => x.startsWith(n)); return String(k < 0 || row[k] === undefined ? "" : row[k]).trim(); };
    if (!get("barangay") && !get("item")) return;
    const where = "PPA row " + (h + i + 2);
    const rec = { year: fallbackYear, quarter: +get("quarter").replace(/^q/i, ""), barangay: findBarangay(get("barangay")),
                  item: get("item"), quantity: amount(get("quantity")), amount: amount(get("amount")) };
    if (!QUARTERS.includes(rec.quarter)) errors.push(where + ": quarter must be Q1 to Q4");
    if (!rec.barangay) errors.push(where + ': unknown barangay "' + get("barangay") + '"');
    if (!rec.item) errors.push(where + ": item is empty");
    if (rec.quantity === null || rec.amount === null) errors.push(where + ": quantity and amount must be numbers");
    out.push(rec);
  });
  return out;
}

// Imported PPA rows replace everything previously entered for the same barangay and quarter.
function mergePPA(current, incoming) {
  const key = d => [d.year, d.quarter, d.barangay].join("|"), replaced = new Set(incoming.map(key));
  return current.filter(d => !replaced.has(key(d))).concat(incoming);
}

/* sheets: [{name, grid}]. Returns {funds, reports, ppa, periods}; throws with a readable list of problems. */
function convert(sheets) {
  const errors = [], funds = [], periods = [], done = new Set();
  let year = 0;
  sheets.forEach(function (s) {
    if (/^summary$/i.test(s.name)) return;
    const r = parseReportSheet(s.name, s.grid, errors);
    if (!r) return;
    year = year || r.year;
    if (!r.entered) return; // a quarter with nothing utilized is not filled in yet
    const id = r.year + " Q" + r.quarter;
    if (done.has(id)) errors.push(s.name + ": " + id + " appears on two tabs");
    done.add(id);
    periods.push(id);
    funds.push(...r.records);
  });
  const reports = [], ppa = [];
  sheets.forEach(s => ppa.push(...parsePPA(s.grid, year || FILTERS.year, errors)));
  sheets.forEach(s => reports.push(...parseReports(s.grid, year || FILTERS.year, errors)));
  if (errors.length) throw new Error(errors.slice(0, 8).join("\n") + (errors.length > 8 ? "\n…and " + (errors.length - 8) + " more." : ""));
  if (!funds.length && !reports.length && !ppa.length) throw new Error("No filled-in quarter or report rows were found. Use the Excel template.");
  return { funds: funds, reports: reports, ppa: ppa, periods: periods };
}

function parseCSV(text) {
  const rows = [[]];
  let v = "", quoted = false;
  text = text.replace(/^\ufeff/, "");
  const first = text.split(/\r?\n/)[0];
  const sep = first.includes(";") && !first.includes(",") ? ";" : ",";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { v += '"'; i++; }
      else if (c === '"') quoted = false;
      else v += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { rows[rows.length - 1].push(v); v = ""; }
    else if (c === "\n") { rows[rows.length - 1].push(v); v = ""; rows.push([]); }
    else if (c !== "\r") v += c;
  }
  rows[rows.length - 1].push(v);
  return rows;
}

function readFile(file) {
  if (/\.csv$/i.test(file.name)) return file.text().then(t => [{ name: "CSV", grid: parseCSV(t) }]);
  // Excel needs the SheetJS library, fetched from the internet only when used.
  return new Promise(function (ok, fail) {
    if (window.XLSX) return ok();
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
    s.onload = ok;
    s.onerror = () => fail(new Error("Excel import needs an internet connection."));
    document.head.appendChild(s);
  }).then(() => file.arrayBuffer()).then(function (buf) {
    const wb = XLSX.read(buf);
    return wb.SheetNames.map(n => ({ name: n, grid: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: "" }) }));
  });
}

function importFile(file) {
  return readFile(file).then(function (sheets) {
    const res = convert(sheets);
    const what = (res.periods.length ? "fund figures for " + res.periods.join(", ") : "no fund figures") +
      (res.reports.length ? " and " + res.reports.length + " report rows" : "") +
      (res.ppa.length ? " and " + res.ppa.length + " PPA rows" : "");
    if (!confirm("Import " + what + "?\n\nMatching barangay rows are replaced; other data stays.\n" +
      (cloudOn() ? "This updates the shared cloud data." : "You are not connected to the cloud, so this stays in this browser only."))) return;
    return keepFile(file).then(() => true, () => confirm("A copy of this file could not be saved to the repository. Import anyway?")).then(function (go) {
    if (!go) return;
      return addData(res).then(function () {
      if (res.funds.length) {
        const last = res.funds.reduce((a, b) => b.year * 10 + b.quarter > a.year * 10 + a.quarter ? b : a);
        localStorage.setItem(KEY + ".filters", JSON.stringify(Object.assign({}, FILTERS, { year: last.year, quarter: last.quarter })));
      }
      location.reload();
    });
    });
  }).catch(e => alert("Import failed. Nothing was changed.\n\n" + e.message));
}
