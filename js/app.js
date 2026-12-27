/* Shared interface: header, filters, import/export, tables, charts. */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const peso = n => "₱" + Math.round(n).toLocaleString("en-PH");
const pesoShort = n => "₱" + (Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1) + "M" : Math.abs(n) >= 1e3 ? (n / 1e3).toFixed(0) + "K" : Math.round(n));
const pct = n => n === null || n === undefined ? "—" : n.toFixed(1) + "%";
const areaName = c => (AREAS.find(a => a.code === c) || {}).name || "All fund areas";
const brgyLink = b => '<button type="button" class="link" data-brgy="' + esc(b) + '">' + esc(b) + "</button>";

function badge(text) {
  const kind = { "High": "good", "Complete": "good", "Satisfactory": "warn", "Late submissions": "warn",
                 "Needs Attention": "bad", "Missing reports": "bad" }[text] || "none";
  const icon = { good: "✔", warn: "▲", bad: "✖", none: "–" }[kind];
  return '<span class="badge ' + kind + '">' + icon + " " + text + "</span>";
}

const meter = v => v === null ? "—" :
  '<span class="meter"><i style="width:' + Math.min(100, v) + '%"></i></span> ' + pct(v);

function card(label, value, note) {
  return '<div class="card"><div class="label">' + label + '</div><div class="value">' + value +
         '</div><div class="note">' + (note || "") + "</div></div>";
}

/* Sortable table. cols: {key, label, num, render, export} */
const TABLES = {};
function table(id, cols, rows, sortKey, dir) {
  const old = TABLES[id];
  const t = TABLES[id] = { cols: cols, rows: rows, sort: old ? old.sort : sortKey, dir: old ? old.dir : (dir || 1) };
  drawTable(id, t);
}
function drawTable(id, t) {
  const rows = t.rows.slice().sort(function (a, b) {
    const x = a[t.sort], y = b[t.sort];
    if (x === y) return 0;
    if (x === null || x === undefined) return 1;
    if (y === null || y === undefined) return -1;
    return (typeof x === "string" ? x.localeCompare(y) : x - y) * t.dir;
  });
  t.sorted = rows;
  $("#" + id).innerHTML = "<table><thead><tr>" + t.cols.map(c =>
    '<th class="' + (c.num ? "num" : "") + '"><button data-key="' + c.key + '">' + c.label +
    (t.sort === c.key ? (t.dir > 0 ? " ↑" : " ↓") : "") + "</button></th>").join("") + "</tr></thead><tbody>" +
    (rows.length ? rows.map(r => "<tr>" + t.cols.map(c => '<td class="' + (c.num ? "num" : "") + '">' +
      (c.render ? c.render(r) : esc(r[c.key] === undefined ? "—" : r[c.key])) + "</td>").join("") + "</tr>").join("")
      : '<tr><td colspan="' + t.cols.length + '">No matching records.</td></tr>') + "</tbody></table>";
  $("#" + id).querySelectorAll("th button").forEach(btn => btn.onclick = function () {
    t.dir = t.sort === btn.dataset.key ? -t.dir : 1;
    t.sort = btn.dataset.key;
    drawTable(id, t);
  });
}

function exportCSV(id, filename) {
  const t = TABLES[id];
  const cell = v => '"' + String(v === null || v === undefined ? "" : v).replace(/^[=+@]/, "'$&").replace(/"/g, '""') + '"';
  const lines = [t.cols.map(c => cell(c.label)).join(",")].concat(t.sorted.map(r => t.cols.map(function (c) {
    let v = c.export ? c.export(r) : r[c.key];
    if (typeof v === "number") v = Math.round(v * 100) / 100;
    return cell(v);
  }).join(",")));
  download(filename + "_" + FILTERS.year + "_Q" + FILTERS.quarter + ".csv", lines.join("\r\n"));
}
function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* Grouped horizontal bars. groups: [{label, values:[..], key}]. onPick(key) makes rows clickable. */
function barChart(el, groups, series, fmt, max, onPick) {
  const top = max || Math.max(1, ...groups.flatMap(g => g.values));
  $(el).innerHTML = (series.length > 1 ? '<div class="legend">' + series.map((s, i) =>
      '<span><i class="s' + i + '"></i>' + s + "</span>").join("") + "</div>" : "") +
    groups.map(function (g, n) {
      const tag = onPick ? "button" : "div";
      return "<" + tag + (onPick ? ' type="button"' : "") + ' class="bargroup" data-n="' + n + '"><span class="barlabel">' + esc(g.label) + "</span><span>" +
        g.values.map((v, i) => '<span class="barrow" title="' + esc(g.label + " · " + series[i] + ": " + fmt(v)) + '">' +
          '<span class="track"><i class="s' + i + '" style="width:' + Math.min(100, v / top * 100) + '%"></i></span><b>' + fmt(v) + "</b></span>").join("") +
        "</span></" + tag + ">";
    }).join("");
  if (onPick) $(el).querySelectorAll("button.bargroup").forEach(b => b.onclick = () => onPick(groups[b.dataset.n].key));
}

/* ---------- Barangay detail ---------- */
function showBarangay(b) {
  const Y = FILTERS.year, Q = FILTERS.quarter;
  const rows = fundRows({ barangay: b }), d = rows[0];
  const t = sum(rows, "All");
  let html = '<div class="panelhead"><h2>' + esc(b) + '</h2><button type="button" id="dClose">Close</button></div>' +
    '<p class="hint">' + Y + ", as of Q" + Q + "</p>";
  if (!d) html += "<p>No figures entered for this quarter.</p>";
  else {
    html += '<div class="cards">' + card("Appropriation", peso(t.appropriation), "70%: " + peso(d.a70) + "<br>30%: " + peso(d.a30)) +
      card("Utilized", peso(t.used), pct(t.utilization) + " of appropriation") + card("Balance", peso(t.balance)) + "</div>" +
      "<h3>By thematic area</h3><table><tr><th>Area</th><th class=num>Utilized</th><th class=num>% of its fund</th></tr>" +
      AREAS.map(function (a) { const s = sum(rows, a.code);
        return "<tr><td>" + a.name + "</td><td class=num>" + peso(s.used) + "</td><td class=num>" + pct(s.utilization) + "</td></tr>"; }).join("") +
      "</table>" + (d.remarks ? '<h3>Materials procured</h3><p class="remarks">' + esc(d.remarks) + "</p>" : "");
  }
  html += "<h3>Q1 to Q4</h3><table><tr><th>Quarter</th><th class=num>Utilized</th><th class=num>Rate</th></tr>" +
    QUARTERS.map(function (q) { const r = fundRows({ barangay: b, quarter: q }), s = sum(r, "All");
      return "<tr><td>Q" + q + "</td><td class=num>" + (r.length ? peso(s.used) : "No data") + "</td><td class=num>" + pct(r.length ? s.utilization : null) + "</td></tr>"; }).join("") + "</table>";
  const reps = DATA.reports.filter(r => r.barangay === b && r.year === Y && r.quarter <= Q);
  html += "<h3>Reports</h3>" + (reps.length ? "<table>" + reps.map(r => "<tr><td>Q" + r.quarter + "</td><td>" + esc(r.report) +
    "</td><td>" + esc(r.status) + "</td></tr>").join("") + "</table>" : '<p class="hint">No report submissions entered.</p>');
  const dlg = $("#detail");
  dlg.innerHTML = html;
  $("#dClose").onclick = () => dlg.close();
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
document.addEventListener("click", function (e) {
  const b = e.target.closest("[data-brgy]");
  if (b) showBarangay(b.dataset.brgy);
  if (e.target.id === "detail") e.target.close(); // click on the backdrop
});

function reportTemplate() {
  const rows = ["year,quarter,barangay,report,status"];
  BARANGAYS.forEach(b => REPORTS.forEach(n => rows.push([FILTERS.year, "Q" + FILTERS.quarter, b, n, ""].join(","))));
  download("reports_template.csv", rows.join("\r\n"));
}

/* ---------- Page frame ---------- */
let refresh = function () {};
function setFilter(key, value) {
  FILTERS[key] = value;
  const el = $("#f" + key.charAt(0).toUpperCase() + key.slice(1));
  if (el) el.value = value;
  refresh();
}

function setup(page, title, render) {
  const opt = (v, label, sel) => '<option value="' + esc(v) + '"' + (v === sel ? " selected" : "") + ">" + esc(label) + "</option>";
  const link = (href, id, label) => '<a href="' + href + '"' + (page === id ? ' aria-current="page"' : "") + ">" + label + "</a>";
  $("#frame").innerHTML =
    '<header><div class="brand"><img src="img/logo.png" alt="Butuan City CDRRMD logo"><div><h1>Butuan City BDRRM Tracking System</h1><p>' + title + "</p></div></div><nav>" +
    link("index.html", "home", "Home") + link("executive.html", "exec", "Executive") + link("financial.html", "fin", "Financial") + link("performance.html", "perf", "Performance") +
    "</nav></header>" +
    '<div class="toolbar">' +
    (page === "home" ? '<div class="quarters" id="fPeriod" role="group" aria-label="Period"></div>' : "") +
    '<div class="quarters" id="fQuarter" role="group" aria-label="Quarter"></div>' +
    '<label>Year<select id="fYear">' + years().map(y => opt(y, y, FILTERS.year)).join("") + "</select></label>" +
    '<label>Barangay<select id="fBarangay">' + opt("All", "All 86 barangays", FILTERS.barangay) +
      BARANGAYS.map(b => opt(b, b, FILTERS.barangay)).join("") + "</select></label>" +
    '<label' + (page === "home" ? " hidden" : "") + '>Fund area<select id="fArea">' + opt("All", "All fund areas", FILTERS.area) +
      AREAS.map(a => opt(a.code, a.name, FILTERS.area)).join("") + "</select></label>" +
    '<span class="spacer"></span><a class="btn" href="templates/BDRRM_Q1-Q4_template.xlsx" download>Excel template</a>' +
    '<button id="bImport" class="primary">Import Excel</button><button id="bClearData">Clear data</button><button id="bBackup">Backup &amp; restore</button><button id="bPrint">Print</button>' +
    '<input type="file" id="file" accept=".xlsx,.xls,.csv" hidden></div>' +
    '<div class="source" id="source"></div><div class="source" id="cloudStatus">Connecting to the cloud…</div>';
  document.body.insertAdjacentHTML("beforeend", '<dialog id="detail"></dialog>');

  const lastQuarter = () => QUARTERS.filter(q => hasData(FILTERS.year, q)).pop() || FILTERS.quarter;
  refresh = function () {
    if (page === "home") {
      if (FILTERS.annual) FILTERS.quarter = lastQuarter();
      $("#fPeriod").innerHTML = ["Quarterly", "Annual"].map((t, i) =>
        '<button type="button" aria-pressed="' + (!!FILTERS.annual === !!i) + '">' + t + "</button>").join("");
      $("#fPeriod").querySelectorAll("button").forEach((b, i) => b.onclick = () => setFilter("annual", !!i));
    }
    try { localStorage.setItem(KEY + ".filters", JSON.stringify(FILTERS)); } catch (e) {}
    $("#fQuarter").innerHTML = QUARTERS.map(q => '<button type="button" data-q="' + q + '" aria-pressed="' + (q === FILTERS.quarter) + '"' +
      (hasData(FILTERS.year, q) ? "" : ' class="empty" title="No data yet"') + ">Q" + q + "</button>").join("");
    $("#fQuarter").querySelectorAll("button").forEach(b => b.onclick = () => { FILTERS.annual = false; setFilter("quarter", +b.dataset.q); });
    const empty = !hasData(FILTERS.year, FILTERS.quarter);
    $("#source").className = "source" + (empty ? " warn" : "");
    $("#source").innerHTML = (empty ? "<b>No fund data for Q" + FILTERS.quarter + " " + FILTERS.year + " yet.</b> Fill in the Excel template, then import it. "
        : "") +
      "Showing " + FILTERS.year + ", as of Q" + FILTERS.quarter + " · " +
      esc(FILTERS.barangay === "All" ? "All barangays" : FILTERS.barangay) + (page === "home" ? (FILTERS.annual ? " · Annual view (latest quarter entered)" : "") : " · " + areaName(FILTERS.area)) +
      ((page !== "home" && FILTERS.area !== "All") || FILTERS.barangay !== "All" ? ' <button id="bClear">Clear filters</button>' : "");
    if ($("#bClear")) $("#bClear").onclick = () => { setFilter("area", "All"); setFilter("barangay", "All"); };
    render();
  };

  $("#fYear").onchange = e => setFilter("year", +e.target.value);
  $("#fBarangay").onchange = e => setFilter("barangay", e.target.value);
  $("#fArea").onchange = e => setFilter("area", e.target.value);
  $("#bClearData").onclick = function () {
    const dlg = $("#detail"), label = "Q" + FILTERS.quarter + " " + FILTERS.year;
    dlg.innerHTML = "<h2>Clear data</h2><p>This removes figures, reports and PPA entries from view. A copy goes to the recycle bin under Backup &amp; restore.</p>" +
      (cloudOn() ? "<p><b>This clears the shared cloud data on every device.</b></p>" : "") +
      '<p><button type="button" id="cQuarter">Clear ' + label + '</button> <button type="button" id="cAll">Clear all quarters and years</button> <button type="button" id="cCancel">Cancel</button></p>';
    $("#cCancel").onclick = () => dlg.close();
    $("#cQuarter").onclick = () => binAndClear(FILTERS.year, FILTERS.quarter);
    $("#cAll").onclick = () => binAndClear();
    dlg.showModal();
  };
  $("#bBackup").onclick = openBackups;
  $("#bPrint").onclick = () => window.print();
  $("#bImport").onclick = () => $("#file").click();
  $("#file").onchange = e => { if (e.target.files[0]) importFile(e.target.files[0]); e.target.value = ""; };
  refresh();
}
