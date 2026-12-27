/* Performance page charts: donuts, stacked columns and zoom. */
const PARTS = [
  { name: "Utilization (50%)", color: "#1d5b8f" },
  { name: "Reports submitted (30%)", color: "#f08a3c" },
  { name: "Reports on time (20%)", color: "#7db8dc" }
];
const PLAIN = [{ name: "Utilization %", color: "#1d5b8f" }];

const scoreParts = r => [WEIGHTS.utilization * Math.min(100, r.utilization),
  WEIGHTS.submitted * r.submittedRate, WEIGHTS.onTime * r.onTimeRate];

const chartKey = series => '<div class="chartkey">' + series.map(s =>
  '<span><i style="background:' + s.color + '"></i>' + s.name + "</span>").join("") + "</div>";

/* slices: [{name, value, color}]. The big text sits in the hole. */
function donut(title, center, slices, note) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  let at = 0;
  const arcs = slices.filter(x => x.value > 0).map(function (x) {
    const share = x.value / total * 100;
    const mid = (at + share / 2) / 100 * 2 * Math.PI;
    const arc = '<circle r="46" cx="70" cy="70" pathLength="100" fill="none" stroke="' + x.color + '" stroke-width="24" stroke-dasharray="' +
      share + " " + (100 - share) + '" stroke-dashoffset="' + -at + '" transform="rotate(-90 70 70)"><title>' + esc(x.name + ": " + x.value.toFixed(x.value % 1 ? 1 : 0)) + "</title></circle>" +
      (share >= 7 ? '<text class="slice" x="' + (70 + 46 * Math.sin(mid)) + '" y="' + (73 - 46 * Math.cos(mid)) + '">' + Math.round(share) + "%</text>" : "");
    at += share;
    return arc;
  }).join("");
  return '<div class="card donutcard"><div class="label">' + title + '</div><svg viewBox="0 0 140 140" role="img" aria-label="' + esc(title + ": " + center) + '">' +
    (arcs || '<circle r="46" cx="70" cy="70" fill="none" stroke="#e3e6ea" stroke-width="24"/>') +
    '<text class="center" x="70" y="76">' + center + "</text></svg>" + chartKey(slices) + '<div class="note">' + note + "</div></div>";
}

/* Stacked columns on a 0 to 100 scale. cols: [{label, key, total, parts:[..]}] */
function columnChart(el, cols, series, width, onPick) {
  const tilt = width < 800, left = tilt ? 96 : 34, top = 22, plot = 230;
  const height = top + plot + (tilt ? 140 : 34), slot = (width - left - 6) / Math.max(1, cols.length);
  const y = v => top + plot - v / 100 * plot;
  let svg = [0, 20, 40, 60, 80, 100].map(v => '<line class="' + (v ? "grid" : "base") + '" x1="' + left + '" x2="' + width +
    '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="tick" x="' + (left - 6) + '" y="' + (y(v) + 4) + '">' + v + "</text>").join("");
  cols.forEach(function (c, n) {
    const w = Math.min(slot * 0.82, 130), x = left + n * slot + (slot - w) / 2, mid = x + w / 2;
    let sum = 0;
    const stack = c.parts.map(function (v, i) {
      const from = sum;
      sum += v;
      return '<rect x="' + x + '" y="' + y(sum) + '" width="' + w + '" height="' + (y(from) - y(sum)) + '" fill="' + series[i].color +
        '"><title>' + esc(c.label + " · " + series[i].name + ": " + v.toFixed(1)) + "</title></rect>";
    }).join("");
    svg += '<g class="col"' + (onPick ? ' tabindex="0" role="button" data-n="' + n + '"' : "") +
      ' aria-label="' + esc(c.label + (c.total === null ? "" : ": " + c.total.toFixed(1))) + '">' +
      '<rect class="hit" x="' + (left + n * slot) + '" y="' + top + '" width="' + slot + '" height="' + plot + '"/>' + stack +
      (c.total === null ? "" : '<text class="val" x="' + mid + '" y="' + (y(sum) - 5) + '">' + c.total.toFixed(1) + "</text>") +
      (tilt ? '<text class="name tilt" transform="translate(' + (mid + 4) + " " + (top + plot + 12) + ') rotate(-45)">'
            : '<text class="name" x="' + mid + '" y="' + (top + plot + 20) + '">') + esc(c.label) + "</text></g>";
  });
  $(el).innerHTML = cols.length ? chartKey(series) + '<div class="zoomarea"><svg class="columnchart" viewBox="0 0 ' + width + " " + height + '">' + svg + "</svg></div>"
    : '<p class="hint">No data yet.</p>';
  if (onPick) $(el).querySelectorAll("g[data-n]").forEach(function (g) {
    g.onclick = () => onPick(cols[g.dataset.n].key);
    g.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); g.onclick(); } };
  });
  applyZoom($(el).closest(".panel"));
}

/* Zoom: every panel with a data-zoom attribute gets its own − / + / reset buttons; Ctrl + scroll also works. */
const ZOOM = {};
function applyZoom(panel) {
  if (!panel.dataset.zoom) return;
  const z = ZOOM[panel.dataset.zoom] || 1;
  panel.querySelectorAll(".zoomarea > svg").forEach(s => s.style.width = z * 100 + "%");
  panel.querySelectorAll(".zoomarea > .tablezoom").forEach(t => t.style.zoom = z);
  panel.querySelector(".zoomval").textContent = Math.round(z * 100) + "%";
}
function setZoom(panel, z) {
  ZOOM[panel.dataset.zoom] = Math.min(3, Math.max(0.5, Math.round(z * 4) / 4));
  applyZoom(panel);
}
document.querySelectorAll("[data-zoom]").forEach(function (panel) {
  panel.querySelector(".panelhead").insertAdjacentHTML("beforeend", '<span class="zoom" role="group" aria-label="Zoom">' +
    '<button type="button" data-step="-0.25" aria-label="Zoom out">−</button><button type="button" class="zoomval" title="Reset zoom">100%</button>' +
    '<button type="button" data-step="0.25" aria-label="Zoom in">+</button></span>');
  const now = () => ZOOM[panel.dataset.zoom] || 1;
  panel.querySelectorAll("[data-step]").forEach(b => b.onclick = () => setZoom(panel, now() + +b.dataset.step));
  panel.querySelector(".zoomval").onclick = () => setZoom(panel, 1);
  panel.addEventListener("wheel", function (e) {
    if (!e.ctrlKey || !e.target.closest(".zoomarea")) return;
    e.preventDefault();
    setZoom(panel, now() + (e.deltaY < 0 ? 0.25 : -0.25));
  }, { passive: false });
});

/* Minimize: folds the Top 10 and Lowest 10 charts together so the sections below move up. */
(function () {
  const row = document.querySelector("#leaders"), buttons = row.querySelectorAll(".minimize"), saved = "bdrrmTrak.v2.minimized";
  function show(minimized) {
    row.classList.toggle("minimized", minimized);
    buttons.forEach(function (b) {
      b.textContent = minimized ? "Show ▼" : "Minimize ▲";
      b.setAttribute("aria-expanded", !minimized);
    });
    try { localStorage.setItem(saved, minimized ? "1" : ""); } catch (e) {}
  }
  buttons.forEach(b => b.onclick = () => show(!row.classList.contains("minimized")));
  try { if (localStorage.getItem(saved)) show(true); } catch (e) {}
})();
