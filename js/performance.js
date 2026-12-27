setup("perf", "Barangay Performance Monitoring · rankings, compliance and missing reports", function () {
  const Y = FILTERS.year, Q = FILTERS.quarter, B = FILTERS.barangay;
  const board = scoreboard(Y, Q, FILTERS.area);
  const before = hasData(Y, Q - 1) ? scoreboard(Y, Q - 1, FILTERS.area) : [];
  board.forEach(function (r) {
    const p = before.find(x => x.barangay === r.barangay);
    r.change = p && p.metric !== null && r.metric !== null && before.anyReports === board.anyReports ? r.metric - p.metric : null;
  });
  const shown = board.filter(r => B === "All" || r.barangay === B);
  const scored = shown.filter(r => r.metric !== null);
  const scoreName = board.anyReports ? "Score" : "Utilization %";
  const avg = (list, k) => list.length ? list.reduce((s, r) => s + r[k], 0) / list.length : null;
  const due = shown.reduce((s, r) => s + r.required, 0);
  const missing = shown.reduce((s, r) => s + r.missingCount, 0);
  const late = shown.reduce((s, r) => s + r.late, 0);

  const count = k => shown.filter(r => r.rating === k).length;
  const average = scored.length ? avg(scored, "metric") : null;
  const affected = shown.filter(r => r.missingCount).length;
  $("#cards").innerHTML =
    donut((B === "All" ? "Average " : "") + scoreName, average === null ? "—" : average.toFixed(1),
      average === null ? [] : [{ name: scoreName, value: average, color: "#1d5b8f" }, { name: "Remaining", value: Math.max(0, 100 - average), color: "#dde3ea" }],
      B === "All" ? (board.anyReports ? "Out of 100" : "Percent of appropriation") : scored.length ? "Rank " + scored[0].rank + " of " + board.filter(r => r.rank).length : "") +
    donut("Reports submitted", due ? pct((due - missing) / due * 100) : "—",
      [{ name: "Submitted", value: due - missing, color: "#1d5b8f" }, { name: "Missing", value: missing, color: "#d9542b" }], (due - missing) + " of " + due + " due") +
    donut("Submitted on time", due ? pct((due - missing - late) / due * 100) : "—",
      [{ name: "On time", value: due - missing - late, color: "#1d5b8f" }, { name: "Late", value: late, color: "#f6ad55" }, { name: "Missing", value: missing, color: "#d9542b" }], late + " late") +
    donut("Missing reports", missing,
      [{ name: "Barangays affected", value: due ? affected : 0, color: "#d9542b" }, { name: "Not affected", value: due ? shown.length - affected : 0, color: "#1d5b8f" }],
      affected + " barangay(s) affected") +
    donut("Needs attention", board.anyReports ? count("Needs Attention") : "—", board.anyReports ?
      [{ name: "Needs Attention", value: count("Needs Attention"), color: "#d9542b" }, { name: "Satisfactory", value: count("Satisfactory"), color: "#f6ad55" },
       { name: "High", value: count("High"), color: "#1d5b8f" }, { name: "No data", value: count("No data"), color: "#dde3ea" }] : [], "Score below 70");

  const ranked = board.filter(r => r.rank).sort((a, b) => a.rank - b.rank);
  const series = board.anyReports ? PARTS : PLAIN;
  const columns = list => list.map(r => ({ label: r.rank + ". " + r.barangay, key: r.barangay, total: r.metric,
    parts: board.anyReports ? scoreParts(r) : [Math.min(100, r.metric)] }));
  columnChart("#top", columns(ranked.slice(0, 10)), series, 600, showBarangay);
  columnChart("#bottom", columns(ranked.slice(-10).reverse()), series, 600, showBarangay);

  // A quarter with reports is stacked by score part; one without shows utilization only.
  const trend = QUARTERS.map(function (q) {
    const all = scoreboard(Y, q, FILTERS.area), list = all.filter(r => r.metric !== null && (B === "All" || r.barangay === B));
    const parts = !list.length ? [] : all.anyReports
      ? [0, 1, 2].map(i => list.reduce((s, r) => s + scoreParts(r)[i], 0) / list.length)
      : [Math.min(100, avg(list, "metric"))];
    return { label: "Q" + q + (list.length ? "" : " (no data)"), key: q, total: list.length ? avg(list, "metric") : null, parts: parts, scored: all.anyReports && !!list.length };
  });
  columnChart("#trend", trend, trend.some(t => t.scored) ? PARTS : PLAIN, 1100, q => setFilter("quarter", q));
  $("#trendTitle").textContent = "Performance tracking " + Y + " · " + (B === "All" ? "city average" : B);
  $("#rule").textContent = board.anyReports
    ? "Score = 50% utilization + 30% reports submitted + 20% reports on time. High: 85 and up. Satisfactory: 70 to below 85. Needs Attention: below 70."
    : "No report submissions are entered, so barangays are ranked by utilization rate only and are not rated. Several share 0%, so the lowest 10 is only some of them.";

  const status = $("#status").value;
  const rows = shown.filter(r => status === "All" || r.compliance === status || r.rating === status);
  $("#count").textContent = rows.length + " barangay(s)";
  table("ranking", [
    { key: "rank", label: "Rank", num: true },
    { key: "barangay", label: "Barangay", render: r => brgyLink(r.barangay) },
    { key: "utilization", label: "Utilization %", num: true, render: r => pct(r.utilization) },
    { key: "submittedRate", label: "Submitted %", num: true, render: r => pct(r.submittedRate) },
    { key: "onTimeRate", label: "On time %", num: true, render: r => pct(r.onTimeRate) },
    { key: "score", label: "Score", num: true, render: r => r.score === null ? "—" : r.score.toFixed(1) },
    { key: "change", label: "Change", num: true, render: r => r.change === null ? "—" : (r.change >= 0 ? "▲ +" : "▼ ") + r.change.toFixed(1) },
    { key: "rating", label: "Rating", render: r => badge(r.rating) },
    { key: "compliance", label: "Compliance", render: r => badge(r.compliance) }
  ], rows, "rank");

  table("missing", [
    { key: "barangay", label: "Barangay", render: r => brgyLink(r.barangay) },
    { key: "quarter", label: "Quarter", render: r => "Q" + r.quarter, export: r => "Q" + r.quarter },
    { key: "report", label: "Missing report" }
  ], shown.flatMap(r => r.missing), "barangay");
  $("#missingCount").textContent = missing + " missing";
  document.querySelectorAll("[data-zoom]").forEach(applyZoom);
});
$("#status").onchange = () => refresh();
$("#export").onclick = () => exportCSV("ranking", "barangay_ranking");
$("#exportMissing").onclick = () => exportCSV("missing", "missing_reports");
$("#tplReports").onclick = reportTemplate;
