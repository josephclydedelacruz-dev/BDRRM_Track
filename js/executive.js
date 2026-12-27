let ratingPick = "";
$("#search").oninput = () => refresh();
$("#export").onclick = () => exportCSV("summary", "barangay_summary");
setup("exec", "Executive Dashboard · citywide fund performance and barangay summary", function () {
  const rows0 = fundRows(), t = sum(rows0);
  const spending = rows0.filter(d => sum([d]).used > 0).length;
  $("#cards").innerHTML =
    card("Appropriation", pesoShort(t.appropriation), peso(t.appropriation)) +
    card("Utilized", pesoShort(t.used), peso(t.used)) +
    card("Utilization rate", pct(t.utilization), '<span class="meter wide"><i style="width:' + Math.min(100, t.utilization || 0) + '%"></i></span>') +
    card("Balance", pesoShort(t.balance), peso(t.balance)) +
    card("Barangays with spending", spending, "of " + rows0.length + " with figures");

  const sums = AREAS.map(a => sum(rows0, a.code));
  const top = Math.max(1, ...sums.flatMap(s => [s.appropriation, s.used]));
  $("#areas").innerHTML = AREAS.map(function (a, n) {
    const s = sums[n];
    return '<button type="button" class="ecol' + (s.used > s.appropriation ? " over" : "") + '" data-area="' + a.code + '" aria-pressed="' + (FILTERS.area === a.code) + '">' +
      "<b>" + pct(s.utilization) + '</b><span class="plot"><span class="fund" style="height:' + (s.appropriation / top * 100) + '%"></span>' +
      '<span class="used" style="height:' + (s.used / top * 100) + '%"></span></span><span class="name">' + a.name + "</span>" +
      '<span class="note">' + pesoShort(s.used) + " of " + pesoShort(s.appropriation) + (a.pool === "a70" ? " (70% fund)" : " (30% fund)") + "</span></button>";
  }).join("");
  $("#areas").querySelectorAll("button").forEach(b => b.onclick = () => setFilter("area", FILTERS.area === b.dataset.area ? "All" : b.dataset.area));

  const board = scoreboard(FILTERS.year, FILTERS.quarter, FILTERS.area);
  const shown = board.filter(r => FILTERS.barangay === "All" || r.barangay === FILTERS.barangay);
  if (!board.anyReports) ratingPick = "";
  const kinds = ["High", "Satisfactory", "Needs Attention", "No data"];
  const counts = kinds.map(k => shown.filter(r => r.rating === k).length);
  const most = Math.max(1, ...counts);
  $("#ratings").innerHTML = !board.anyReports
    ? '<p class="hint">Ratings need report submissions. Fill in the Reports tab of the Excel template and import it.</p>'
    : kinds.map((k, n) => '<button type="button" class="ecol r' + n + '" data-rating="' + k + '" aria-pressed="' + (ratingPick === k) + '">' +
      "<strong>" + counts[n] + '</strong><span class="plot"><span class="used" style="height:' + (counts[n] / most * 100) + '%"></span></span>' +
      badge(k) + "</button>").join("");
  $("#ratings").querySelectorAll("button").forEach(b => b.onclick = () => { ratingPick = ratingPick === b.dataset.rating ? "" : b.dataset.rating; refresh(); });

  const issues = dataIssues(rows0.filter(d => FILTERS.barangay === "All" || d.barangay === FILTERS.barangay));
  $("#issuePanel").hidden = !issues.length;
  $("#issueTitle").textContent = "⚠ " + issues.length + " entries to check against your records";
  table("issues", [
    { key: "barangay", label: "Barangay", render: r => brgyLink(r.barangay) },
    { key: "issue", label: "Issue" }, { key: "fund", label: "Fund" },
    { key: "appropriation", label: "Appropriated", num: true, render: r => peso(r.appropriation) },
    { key: "used", label: "Utilized", num: true, render: r => peso(r.used) }
  ], issues, "barangay");

  const q = flat($("#search").value);
  const rows = shown.filter(r => flat(r.barangay).includes(q) && (!ratingPick || r.rating === ratingPick));
  $("#count").textContent = rows.length + " of " + BARANGAYS.length + " barangays";
  table("summary", [
    { key: "barangay", label: "Barangay", render: r => brgyLink(r.barangay) },
    { key: "appropriation", label: "Appropriation", num: true, render: r => peso(r.appropriation) },
    { key: "used", label: "Utilized", num: true, render: r => peso(r.used) },
    { key: "balance", label: "Balance", num: true, render: r => peso(r.balance) },
    { key: "utilization", label: "Utilization %", num: true, render: r => meter(r.utilization) },
    { key: "score", label: "Score", num: true, render: r => r.score === null ? "—" : r.score.toFixed(1) },
    { key: "rating", label: "Rating", render: r => badge(r.rating) }
  ], rows, "barangay");
});
