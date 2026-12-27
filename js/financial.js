$("#exportArea").onclick = () => exportCSV("areaTable", "utilization_by_area");
$("#exportBrgy").onclick = () => exportCSV("brgyTable", "utilization_by_barangay");
let paramTab = "area";
const LEVELS = [
  { label: "Over 100%",    color: "#c62828", test: v => v > 100 },
  { label: "75% to 100%",  color: "#0d3b66", test: v => v >= 75 },
  { label: "50% to 74%",   color: "#2a78d6", test: v => v >= 50 },
  { label: "Below 50%",    color: "#9cc3ee", test: v => v >= 0 },
  { label: "No data",      color: "#d5dbe3", test: () => true }
];

/* Outline = appropriation, fill = utilized, both on the same scale. Red when over 100%. */
function outlineBars(el, items, onPick) {
  const top = Math.max(1, ...items.flatMap(i => [i.appropriation, i.used]));
  $(el).innerHTML = items.map(function (i, n) {
    const over = i.used > i.appropriation ? " over" : "";
    const tip = esc(i.label + " · Utilized " + peso(i.used) + " of " + peso(i.appropriation));
    return '<button type="button" class="hbar' + over + (i.on ? " on" : "") + '" data-n="' + n + '" title="' + tip + '"' + (onPick ? "" : " disabled") + ">" +
      '<span class="name">' + esc(i.label) + '</span><span class="plot"><span class="plan" style="width:' + (i.appropriation / top * 100) + '%"></span>' +
      '<span class="used" style="width:' + (i.used / top * 100) + '%"></span></span><b>' +
      (i.utilization === null ? "—" : Math.round(i.utilization) + "%") + "</b></button>";
  }).join("");
  if (onPick) $(el).querySelectorAll(".hbar").forEach(b => b.onclick = () => onPick(items[b.dataset.n]));
}

function overTime() {
  const list = years().slice().reverse().map(function (y) {
    return { year: y, quarters: QUARTERS.map(q => Object.assign(sum(fundRows({ year: y, quarter: q })), { q: q })) };
  });
  const top = Math.max(1, ...list.flatMap(y => y.quarters.flatMap(s => [s.appropriation, s.used])));
  $("#overTime").innerHTML = '<div class="timeline">' + list.map(y => '<div class="tyear"><div class="tcols">' + y.quarters.map(function (s) {
    const on = y.year === FILTERS.year && s.q === FILTERS.quarter;
    const over = s.used > s.appropriation ? " over" : "";
    return '<button type="button" class="tcol' + over + (on ? " on" : "") + '" data-y="' + y.year + '" data-q="' + s.q + '" aria-pressed="' + on + '" title="' +
      esc(y.year + " Q" + s.q + (s.count ? " · Utilized " + peso(s.used) + " of " + peso(s.appropriation) : " · No data")) + '">' +
      "<b>" + (s.utilization === null ? "—" : Math.round(s.utilization) + "%") + '</b><span class="plot">' +
      '<span class="plan" style="height:' + (s.appropriation / top * 100) + '%"></span>' +
      '<span class="used" style="height:' + (s.used / top * 100) + '%"></span></span><span>Q' + s.q + "</span></button>";
  }).join("") + '</div><div class="tlabel">' + y.year + "</div></div>").join("") + "</div>" +
    '<div class="key"><span><i class="used"></i>Utilized</span><span><i class="plan"></i>Appropriation</span></div>';
  const line = $("#overTime .timeline"), sel = $("#overTime .tcol.on");
  if (sel) line.scrollLeft = sel.getBoundingClientRect().right - line.getBoundingClientRect().right;
  $("#overTime").querySelectorAll(".tcol").forEach(b => b.onclick = function () {
    FILTERS.year = +b.dataset.y; $("#fYear").value = FILTERS.year;
    setFilter("quarter", +b.dataset.q);
  });
}

function levelDonut(rows) {
  const byBrgy = groupBy(rows, "barangay");
  const counts = LEVELS.map(() => 0);
  const list = BARANGAYS.filter(b => FILTERS.barangay === "All" || b === FILTERS.barangay);
  list.forEach(function (b) {
    const v = sum(byBrgy[b] || []).utilization;
    counts[v === null ? LEVELS.length - 1 : LEVELS.findIndex(l => l.test(v))]++;
  });
  let at = 0;
  const arcs = LEVELS.map(function (l, i) {
    const share = counts[i] / list.length * 100;
    const arc = share ? '<circle r="40" cx="60" cy="60" fill="none" stroke="' + l.color + '" stroke-width="14" pathLength="100" stroke-dasharray="' +
      share + " " + (100 - share) + '" stroke-dashoffset="' + (-at) + '" transform="rotate(-90 60 60)"><title>' + l.label + ": " + counts[i] + "</title></circle>" : "";
    at += share;
    return arc;
  }).join("");
  $("#byLevel").innerHTML = '<svg class="ring" viewBox="0 0 120 120" role="img" aria-label="Barangays by utilization level">' + arcs +
    '<text x="60" y="62" text-anchor="middle">' + list.length + '</text><text class="small" x="60" y="74" text-anchor="middle">' +
    (list.length === 1 ? "barangay" : "barangays") + "</text></svg>" +
    '<ul class="levels">' + LEVELS.map((l, i) => '<li><i style="background:' + l.color + '"></i><span>' + l.label + "</span><b>" + counts[i] +
      " (" + (counts[i] / list.length * 100).toFixed(1) + "%)</b></li>").join("") + "</ul>";
}

setup("fin", "Financial Utilization · appropriations, spending and comparisons", function () {
  const rows0 = fundRows(), t = sum(rows0);
  const areas = AREAS.filter(a => FILTERS.area === "All" || a.code === FILTERS.area);
  const quarters = QUARTERS.map(q => ({ q: q, rows: fundRows({ quarter: q }) }));

  $("#total").innerHTML = '<div class="label">Total utilized (PHP)</div><div class="big" title="' + peso(t.used) + '">' + pesoShort(t.used) +
    '</div><span class="peso" aria-hidden="true">₱</span><dl class="summarybox">' +
    "<div><dt>Total appropriation:</dt><dd>" + peso(t.appropriation) + "</dd></div>" +
    "<div><dt>Utilization rate:</dt><dd>" + pct(t.utilization) + "</dd></div>" +
    "<div><dt>Balance:</dt><dd>" + peso(t.balance) + "</dd></div></dl>";

  overTime();

  $("#paramTabs").innerHTML = [["area", "Thematic area"], ["barangay", "Barangay"]].map(x =>
    '<button type="button" data-tab="' + x[0] + '" aria-pressed="' + (paramTab === x[0]) + '">' + x[1] + "</button>").join("");
  $("#paramTabs").querySelectorAll("button").forEach(b => b.onclick = () => { paramTab = b.dataset.tab; refresh(); });
  if (paramTab === "area") {
    $("#paramHint").textContent = "Click a bar to filter. Each area is compared with the fund it draws on (70% or 30%).";
    outlineBars("#byParam", AREAS.map(a => Object.assign(sum(rows0, a.code), { label: a.name, key: a.code, on: FILTERS.area === a.code })),
      i => setFilter("area", FILTERS.area === i.key ? "All" : i.key));
  } else {
    $("#paramHint").textContent = "Highest rate first. Click a bar for the barangay's details.";
    const by = groupBy(rows0, "barangay");
    outlineBars("#byParam", BARANGAYS.filter(b => FILTERS.barangay === "All" || b === FILTERS.barangay)
      .map(b => Object.assign(sum(by[b] || []), { label: b }))
      .sort((a, b) => (b.utilization === null ? -1 : b.utilization) - (a.utilization === null ? -1 : a.utilization) || a.label.localeCompare(b.label)),
      i => showBarangay(i.label));
  }

  levelDonut(rows0);

  const pool = (code) => areas.some(a => a.pool === code);
  const fund = (label, key, codes) => {
    const appropriation = rows0.reduce((s, d) => s + d[key], 0);
    const used = rows0.reduce((s, d) => s + codes.reduce((n, a) => n + d[a.code], 0), 0);
    return { label: label, appropriation: appropriation, used: used, utilization: appropriation ? used / appropriation * 100 : null };
  };
  outlineBars("#byFund", [["a70", "Thematic (70%)"], ["a30", "QRF (30%)"]].filter(p => pool(p[0]))
    .map(p => fund(p[1], p[0], areas.filter(a => a.pool === p[0]))));

  const line = (label, get, fmt) => Object.assign({ label: label }, ...quarters.map(x => ({ ["q" + x.q]: x.rows.length ? fmt(get(x.rows)) : "—" })));
  table("quarterTable", [{ key: "label", label: "Figure" }].concat(QUARTERS.map(q => ({ key: "q" + q, label: "Q" + q, num: true }))),
    areas.map(a => line(a.name + " utilized", r => sum(r, a.code).used, peso)).concat([
      line("Total utilized", r => sum(r).used, peso), line("Appropriation", r => sum(r).appropriation, peso),
      line("Utilization rate", r => sum(r).utilization, pct)]), "none");

  const compare = years().filter(y => y <= FILTERS.year && hasData(y, FILTERS.quarter)).slice(0, 2).reverse();
  $("#yearPanel").hidden = compare.length < 2;
  barChart("#byYear", compare.map(y => ({ label: y + " Q" + FILTERS.quarter, values: [sum(fundRows({ year: y })).utilization || 0] })),
    ["Utilization rate"], pct, 100);

  table("areaTable", [
    { key: "name", label: "Thematic area" },
    { key: "appropriation", label: "Fund it draws on", num: true, render: r => peso(r.appropriation) },
    { key: "used", label: "Utilized", num: true, render: r => peso(r.used) },
    { key: "utilization", label: "% of that fund", num: true, render: r => meter(r.utilization) }
  ], areas.map(a => Object.assign(sum(rows0, a.code), { name: a.name + (a.pool === "a70" ? " (70%)" : " (30%)") })), "none");

  const byBrgy = groupBy(rows0, "barangay");
  const rows = BARANGAYS.filter(b => FILTERS.barangay === "All" || b === FILTERS.barangay).map(function (b) {
    const r = Object.assign(sum(byBrgy[b] || []), { barangay: b });
    AREAS.forEach(a => r[a.code] = sum(byBrgy[b] || [], a.code).used);
    return r;
  });
  table("brgyTable", [{ key: "barangay", label: "Barangay", render: r => brgyLink(r.barangay) }]
    .concat(areas.map(a => ({ key: a.code, label: a.name, num: true, render: r => peso(r[a.code]) })))
    .concat([
      { key: "appropriation", label: "Appropriation", num: true, render: r => peso(r.appropriation) },
      { key: "used", label: "Total utilized", num: true, render: r => peso(r.used) },
      { key: "utilization", label: "Overall %", num: true, render: r => meter(r.utilization) }
    ]), rows, "barangay");
});
