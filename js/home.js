const BRACKETS = [
  { label: "Below ₱500,000",           test: v => v > 0 && v < 500000,      color: "#2a78d6" },
  { label: "₱500,000 to ₱999,999",     test: v => v >= 500000 && v < 1e6,   color: "#1baf7a" },
  { label: "₱1,000,000 to ₱1,499,999", test: v => v >= 1e6 && v < 1.5e6,    color: "#eda100" },
  { label: "₱1,500,000 to ₱1,999,999", test: v => v >= 1.5e6 && v < 2e6,    color: "#d6568a" },
  { label: "₱2,000,000 and above",     test: v => v >= 2e6,                 color: "#7a5fd0" },
  { label: "None entered",             test: v => v === 0,                  color: "#aab4bf" }
];
let bracket = null;

/* Vertical bars. items: [{label, values, brgy}] */
function columns(el, items, series, colors, max) {
  const top = max || Math.max(1, ...items.flatMap(i => i.values));
  $(el).innerHTML = (series.length > 1 ? '<div class="legend">' + series.map((s, i) =>
      '<span><i style="background:' + colors[i] + '"></i>' + s + "</span>").join("") + "</div>" : "") +
    '<div class="cols' + (items.length > 8 ? " many" : "") + '">' + items.map(function (it) {
      const tag = it.brgy ? "button" : "div";
      return "<" + tag + ' class="col"' + (it.brgy ? ' type="button" data-brgy="' + esc(it.brgy) + '"' : "") + ">" +
        '<span class="bars">' + it.values.map(function (v, i) {
          return '<span class="bar" title="' + esc(it.label + " · " + series[i] + ": " + peso(v)) + '">' +
            (items.length > 8 ? "" : "<b>" + pesoShort(v) + "</b>") +
            '<i style="height:' + (v / top * 150) + "px;background:" + colors[series.length > 1 ? i : items.indexOf(it)] + '"></i></span>';
        }).join("") + '</span><span class="collabel">' + esc(it.label) + "</span></" + tag + ">";
    }).join("") + "</div>";
}

function drawPPA() {
  const list = (DATA.ppa || []).filter(d => d.year === FILTERS.year && d.quarter <= FILTERS.quarter &&
    (FILTERS.barangay === "All" || d.barangay === FILTERS.barangay));
  const items = {};
  list.forEach(function (d) {
    const k = d.item.trim().toLowerCase();
    const x = items[k] = items[k] || { item: d.item.trim(), quantity: 0, amount: 0, brgys: new Set() };
    x.quantity += d.quantity; x.amount += d.amount; x.brgys.add(d.barangay);
  });
  const rows = Object.values(items).sort((a, b) => b.amount - a.amount || b.quantity - a.quantity);
  $("#ppa").innerHTML = rows.length
    ? "<table><tr><th>Item</th><th class=num>Qty</th><th class=num>Amount</th><th class=num>Barangays</th></tr>" +
      rows.map(r => "<tr><td>" + esc(r.item) + "</td><td class=num>" + r.quantity.toLocaleString("en-PH") + "</td><td class=num>" +
        peso(r.amount) + "</td><td class=num>" + r.brgys.size + "</td></tr>").join("") + "</table>"
    : '<p class="hint">No PPA entries yet. Fill in the PPA tab of the Excel template (for example tents, food packs, non-food items or a rescue vehicle), then import it.</p>';
}

$("#order").onchange = () => refresh();
setup("home", "Overview of barangay disaster risk reduction and management funds", function () {
  const rows = fundRows(), t = sum(rows, "All");
  $("#cards").innerHTML =
    card("Appropriated", pesoShort(t.appropriation), peso(t.appropriation)) +
    card("Utilized", pesoShort(t.used), peso(t.used)) +
    card("Utilization rate", pct(t.utilization), '<span class="meter wide"><i style="width:' + Math.min(100, t.utilization || 0) + '%"></i></span>') +
    card("Balance", pesoShort(t.balance), peso(t.balance));
  drawPPA();

  const qrf = sum(rows, "QRF");
  const thematic = ["DP", "DPM", "DR", "DRR"].map(c => ({ label: areaName(c), values: [sum(rows, c).used] }));
  const used70 = thematic.reduce((s, x) => s + x.values[0], 0);
  const colors = ["#2a78d6", "#1baf7a"], series = ["Appropriated", "Utilized"];
  columns("#pools", [{ label: "70% fund", values: [t.appropriation - qrf.appropriation, used70] },
                     { label: "30% (QRF)", values: [qrf.appropriation, qrf.used] }], series, colors);
  barChart("#themes", thematic, ["Utilized"], peso);
  if (!used70) $("#themes").insertAdjacentHTML("beforeend", '<p class="hint">No utilized amounts are entered for Q' + FILTERS.quarter + " " + FILTERS.year +
    ". Fill in the thematic area columns of the Excel template, then import it.</p>");
  columns("#total", [{ label: "DRRM funds", values: [t.appropriation, t.used] }], series, colors);

  const all = groupBy(fundRows({ barangay: "All" }), "barangay");
  const list = Object.keys(all).map(b => Object.assign(sum(all[b], "All"), { barangay: b }));
  const counts = BRACKETS.map(k => list.filter(r => k.test(r.appropriation)).length);
  if (bracket !== null && !counts[bracket]) bracket = null;

  const order = $("#order").value;
  const shown = list.filter(r => (FILTERS.barangay === "All" || r.barangay === FILTERS.barangay) &&
      (bracket === null || BRACKETS[bracket].test(r.appropriation)))
    .sort((a, b) => (order === "used" ? b.used - a.used : order === "rate" ? (b.utilization || 0) - (a.utilization || 0) : 0) ||
      a.barangay.localeCompare(b.barangay));
  $("#chartNote").textContent = shown.length + " barangay(s)" + (bracket === null ? "" : " · " + BRACKETS[bracket].label) +
    (shown.length > 8 ? " · scroll sideways, select a barangay for details" : " · select a barangay for details");
  if (shown.length) columns("#perBrgy", shown.map(r => ({ label: r.barangay.replace(/ Poblacion$/, ""), brgy: r.barangay, values: [r.appropriation, r.used] })), series, colors);
  else $("#perBrgy").innerHTML = "<p>No figures entered for this period.</p>";

  let from = 0;
  const arcs = BRACKETS.map(function (k, i) {
    if (!counts[i]) return "";
    const share = counts[i] / list.length * 100;
    const arc = '<circle data-i="' + i + '" r="40" cx="60" cy="60" pathLength="100" fill="none" stroke="' + k.color + '" stroke-width="' +
      (bracket === i ? 28 : 22) + '" stroke-dasharray="' + share + " " + (100 - share) + '" stroke-dashoffset="' + -from +
      '" transform="rotate(-90 60 60)"><title>' + k.label + ": " + counts[i] + "</title></circle>";
    from += share;
    return arc;
  }).join("");
  $("#donut").innerHTML = !list.length ? "<p>No figures entered for this period.</p>" :
    '<svg class="donut" viewBox="0 0 120 120" role="img" aria-label="Barangays by appropriation bracket">' + arcs +
    '<text x="60" y="62" text-anchor="middle">' + list.length + '</text><text class="small" x="60" y="73" text-anchor="middle">barangays</text></svg>' +
    BRACKETS.map((k, i) => '<button type="button" class="bracket" data-i="' + i + '" aria-pressed="' + (bracket === i) + '"' + (counts[i] ? "" : " disabled") + ">" +
      '<i style="background:' + k.color + '"></i><span>' + k.label + "</span><b>" + counts[i] + "</b></button>").join("");
  $("#donut").querySelectorAll("[data-i]").forEach(el => el.onclick = () => { const i = +el.dataset.i; bracket = bracket === i ? null : i; refresh(); });
});
