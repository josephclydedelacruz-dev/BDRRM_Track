/* Data layer: starting data, saved imports, calculations.
   Follows the Excel report: appropriation is split 70% (four thematic areas) and 30% (QRF).
   Utilized amounts are treated as CUMULATIVE as of each quarter. */
const AREAS = [
  { code: "DPM", name: "Prevention and Mitigation", pool: "a70" },
  { code: "DP",  name: "Preparedness",              pool: "a70" },
  { code: "DR",  name: "Response",                  pool: "a70" },
  { code: "DRR", name: "Rehabilitation and Recovery",        pool: "a70" },
  { code: "QRF", name: "Quick Response Fund",       pool: "a30" }
];
const REPORTS = ["Fund Utilization Report", "Accomplishment Report", "DRRM Activity Report"];
const WEIGHTS = { utilization: 0.5, submitted: 0.3, onTime: 0.2 };
const QUARTERS = [1, 2, 3, 4];
const KEY = "bdrrmTrak.v2";

const rowKey = (type, d) => [d.year, d.quarter, d.barangay,
  type === "funds" ? "" : String(d.report).toLowerCase().replace(/[^a-z0-9]/g, "")].join("|");

function mergeRows(type, current, incoming) {
  const m = new Map(current.map(d => [rowKey(type, d), d]));
  incoming.forEach(d => m.set(rowKey(type, d), d));
  return [...m.values()];
}

function loadData() {
  const data = { funds: OFFICIAL.funds.slice(), reports: [], ppa: [], imported: false };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY + ".data"));
    if (saved) {
      data.funds = mergeRows("funds", data.funds, saved.funds || []);
      data.reports = mergeRows("reports", data.reports, saved.reports || []);
      data.ppa = saved.ppa || [];
      data.imported = true;
    }
  } catch (e) { /* ignore unreadable saved data */ }
  return data;
}
const DATA = loadData();

const years = () => {
  const list = [...new Set(DATA.funds.concat(DATA.reports, DATA.ppa).map(d => d.year))].sort((a, b) => b - a);
  return list.length ? list : [new Date().getFullYear()];
};

const hasData = (y, q) => DATA.funds.some(d => d.year === y && d.quarter === q);

const FILTERS = (function () {
  let f = {};
  try { f = JSON.parse(localStorage.getItem(KEY + ".filters")) || {}; } catch (e) {}
  if (!years().includes(f.year)) f.year = years()[0];
  if (!QUARTERS.includes(f.quarter)) f.quarter = QUARTERS.filter(q => hasData(f.year, q)).pop() || 1;
  if (f.barangay !== "All" && !BARANGAYS.includes(f.barangay)) f.barangay = "All";
  if (f.area !== "All" && !AREAS.some(a => a.code === f.area)) f.area = "All";
  return f;
})();

function sum(rows, area) {
  area = area || FILTERS.area;
  const a = AREAS.find(x => x.code === area);
  let appropriation = 0, used = 0;
  rows.forEach(function (d) {
    appropriation += a ? d[a.pool] : d.a70 + d.a30;
    used += a ? d[a.code] : AREAS.reduce((s, x) => s + d[x.code], 0);
  });
  return { appropriation: appropriation, used: used, balance: appropriation - used, count: rows.length,
           utilization: appropriation ? used / appropriation * 100 : null };
}

function fundRows(o) {
  const f = Object.assign({}, FILTERS, o || {});
  return DATA.funds.filter(d => d.year === f.year && d.quarter === f.quarter &&
    (f.barangay === "All" || d.barangay === f.barangay));
}

function groupBy(rows, key) {
  const m = {};
  rows.forEach(d => (m[d[key]] = m[d[key]] || []).push(d));
  return m;
}

/* One row per barangay. With reports entered, rank by score; without, rank by utilization. */
function scoreboard(year, quarter, area) {
  const money = groupBy(fundRows({ year: year, quarter: quarter, barangay: "All" }), "barangay");
  const reps = groupBy(DATA.reports.filter(d => d.year === year && d.quarter <= quarter), "barangay");
  const anyReports = Object.keys(reps).length > 0;
  const rows = BARANGAYS.map(function (b) {
    const t = sum(money[b] || [], area), list = reps[b] || [];
    const required = list.length;
    const missing = list.filter(d => d.status === "Missing");
    const late = list.filter(d => d.status === "Late").length;
    const submitted = required - missing.length, onTime = submitted - late;
    const submittedRate = required ? submitted / required * 100 : null;
    const onTimeRate = required ? onTime / required * 100 : null;
    const score = t.utilization === null || !required ? null :
      WEIGHTS.utilization * Math.min(100, t.utilization) + WEIGHTS.submitted * submittedRate + WEIGHTS.onTime * onTimeRate;
    return Object.assign(t, { barangay: b, required: required, submitted: submitted, late: late, missing: missing,
      missingCount: missing.length, submittedRate: submittedRate, onTimeRate: onTimeRate, score: score,
      metric: anyReports ? score : t.utilization, rating: rating(score),
      compliance: !required ? "No data" : missing.length ? "Missing reports" : late ? "Late submissions" : "Complete" });
  });
  rows.filter(r => r.metric !== null).sort((a, b) => b.metric - a.metric || b.used - a.used || a.barangay.localeCompare(b.barangay))
      .forEach((r, i) => r.rank = i + 1);
  rows.anyReports = anyReports;
  return rows;
}

function rating(score) {
  if (score === null) return "No data";
  return score >= 85 ? "High" : score >= 70 ? "Satisfactory" : "Needs Attention";
}

/* Entries that look wrong and should be checked against the source records. */
function dataIssues(rows) {
  const out = [];
  rows.forEach(function (d) {
    const thematic = d.DPM + d.DP + d.DR + d.DRR;
    [["70%", thematic, d.a70], ["30% (QRF)", d.QRF, d.a30]].forEach(function (p) {
      if (p[1] > p[2] + 0.005) out.push({ barangay: d.barangay, fund: p[0], appropriation: p[2], used: p[1],
        issue: p[2] ? "Utilized is more than appropriated" : "Utilized with no appropriation entered" });
    });
    if (!d.a70 && !d.a30 && !thematic && !d.QRF) out.push({ barangay: d.barangay, fund: "All", appropriation: 0, used: 0, issue: "No figures entered" });
  });
  return out;
}
