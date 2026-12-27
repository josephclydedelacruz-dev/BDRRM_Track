const store = (function () {
  let db;
  const open = () => db || (db = new Promise(function (ok, fail) {
    const r = indexedDB.open("bdrrmTrak.backup", 1);
    r.onupgradeneeded = () => ["files", "bin"].forEach(n => r.result.createObjectStore(n, { keyPath: "id" }));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  }));
  const run = (name, mode, work) => open().then(d => new Promise(function (ok, fail) {
    const t = d.transaction(name, mode), r = work(t.objectStore(name));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => fail(t.error);
  }));
  return {
    all: n => run(n, "readonly", s => s.getAll()).then(l => l.sort((a, b) => b.date.localeCompare(a.date))),
    put: (n, v) => run(n, "readwrite", s => s.put(v)),
    remove: (n, id) => run(n, "readwrite", s => s.delete(id))
  };
})();

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const savedData = () => {
  try { return JSON.parse(localStorage.getItem(KEY + ".data")) || {}; } catch (e) { return {}; }
};

const cloudOn = () => !!(window.CLOUD && window.CLOUD.active);

/* change(saved) returns the new data. Connected: applied to the cloud copy. Otherwise: this browser only. */
function saveChange(change) {
  if (cloudOn()) return window.CLOUD.change(change);
  return new Promise(function (ok) {
    localStorage.setItem(KEY + ".data", JSON.stringify(change(savedData())));
    localStorage.removeItem(KEY + ".synced");
    ok();
  });
}

function addData(incoming) {
  return saveChange(saved => ({
    funds: mergeRows("funds", saved.funds || [], incoming.funds || []),
    reports: mergeRows("reports", saved.reports || [], incoming.reports || []),
    ppa: mergePPA(saved.ppa || [], incoming.ppa || [])
  }));
}

function keepFile(file) {
  return Promise.all([file.arrayBuffer(), store.all("files")]).then(function (r) {
    const bytes = new Uint8Array(r[0]);
    const same = r[1].find(f => f.name === file.name && f.bytes.length === bytes.length && f.bytes.every((b, i) => b === bytes[i]));
    return store.put("files", { id: same ? same.id : newId(), name: file.name, date: new Date().toISOString(), bytes: bytes });
  });
}

function binAndClear(year, quarter) {
  const saved = savedData(), data = {};
  ["funds", "reports", "ppa"].forEach(k => data[k] = (saved[k] || []).filter(d => year === undefined || (d.year === year && d.quarter === quarter)));
  const count = data.funds.length + data.reports.length + data.ppa.length;
  const label = year === undefined ? "All quarters and years" : "Q" + quarter + " " + year;
  const kept = count ? store.put("bin", { id: newId(), date: new Date().toISOString(), label: label, data: data }) : Promise.resolve();
  const without = now => {
    const left = {};
    ["funds", "reports", "ppa"].forEach(k => left[k] = year === undefined ? [] : (now[k] || []).filter(d => d.year !== year || d.quarter !== quarter));
    return left;
  };
  return kept.then(() => saveChange(without)).then(() => location.reload())
    .catch(e => alert("Nothing was cleared.\n\n" + (e && e.message)));
}

function saveBlob(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const toBase64 = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)); return btoa(s); };
const fromBase64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

function downloadBackup() {
  return Promise.all([store.all("files"), store.all("bin")]).then(function (r) {
    const backup = { app: "bdrrmTrak", version: 1, data: savedData(), bin: r[1],
      files: r[0].map(f => Object.assign({}, f, { bytes: toBase64(f.bytes) })) };
    const d = new Date(), pad = n => String(n).padStart(2, "0");
    saveBlob("BDRRM_backup_" + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + ".json",
      new Blob([JSON.stringify(backup)], { type: "application/json" }));
  });
}

function readBackup(text) {
  let b;
  try { b = JSON.parse(text); } catch (e) { throw new Error("This is not a backup file."); }
  const number = v => typeof v === "number" && isFinite(v);
  const rows = (list, numbers) => Array.isArray(list) && list.every(d => d && BARANGAYS.includes(d.barangay) &&
    number(d.year) && QUARTERS.includes(d.quarter) && numbers.every(k => number(d[k])));
  const dataOk = d => d && rows(d.funds || [], ["a70", "a30", "DPM", "DP", "DR", "DRR", "QRF"]) &&
    rows(d.reports || [], []) && rows(d.ppa || [], ["quantity", "amount"]);
  const entry = e => e && typeof e.id === "string" && typeof e.date === "string";
  if (!b || b.app !== "bdrrmTrak" || !dataOk(b.data) ||
      !Array.isArray(b.files) || !b.files.every(f => entry(f) && typeof f.name === "string" && typeof f.bytes === "string") ||
      !Array.isArray(b.bin) || !b.bin.every(e => entry(e) && dataOk(e.data)))
    throw new Error("This is not a backup file, or it is damaged.");
  b.files = b.files.map(f => Object.assign({}, f, { bytes: fromBase64(f.bytes) }));
  return b;
}

function restoreBackup(file) {
  return file.text().then(function (text) {
    const b = readBackup(text);
    if (!confirm("Restore " + file.name + "?\n\nMatching barangay rows are replaced by the backup; other data stays." + (cloudOn() ? " This changes the shared cloud data." : ""))) return;
    return Promise.all(b.files.map(f => store.put("files", f)).concat(b.bin.map(e => store.put("bin", e))))
      .then(() => addData(b.data)).then(() => location.reload());
  }).catch(e => alert("Restore failed.\n\n" + e.message));
}

function openBackups() {
  const dlg = document.querySelector("#detail");
  const when = s => new Date(s).toLocaleString();
  const table = (head, rows, none) => rows.length
    ? '<div class="scroll backups"><table><thead><tr>' + head + "</tr></thead><tbody>" + rows.join("") + "</tbody></table></div>"
    : '<p class="hint">' + none + "</p>";
  return Promise.all([store.all("files"), store.all("bin")]).then(function (r) {
    const files = r[0], bin = r[1];
    dlg.innerHTML = "<h2>Backup and restore</h2>" +
      '<p><button type="button" id="bkSave" class="primary">Download backup</button> <button type="button" id="bkLoad">Restore backup</button> <input type="file" id="bkFile" accept=".json" hidden></p>' +
      '<p class="hint">The lists below are stored in this browser only. Download a backup regularly and keep it on a USB drive or online drive.</p>' +
      "<h3>File repository</h3>" + table("<th>File</th><th>Imported</th><th></th>", files.map((f, i) =>
        "<tr><td>" + esc(f.name) + "</td><td>" + esc(when(f.date)) + '</td><td><button type="button" data-get="' + i + '">Download</button> <button type="button" data-again="' + i + '">Import again</button></td></tr>'),
        "No files yet. Files you import from now on are kept here.") +
      "<h3>Recycle bin</h3>" + table("<th>Cleared</th><th>When</th><th></th>", bin.map((e, i) =>
        "<tr><td>" + esc(e.label) + "</td><td>" + esc(when(e.date)) + '</td><td><button type="button" data-back="' + i + '">Restore</button></td></tr>'),
        "Nothing here. Data removed with Clear data appears here.") +
      '<p><button type="button" id="bkClose">Close</button></p>';
    const on = (sel, fn) => dlg.querySelectorAll(sel).forEach(b => b.onclick = () => fn(b));
    const asFile = f => new File([f.bytes], f.name);
    on("#bkClose", () => dlg.close());
    on("#bkSave", () => downloadBackup().catch(e => alert("Backup failed.\n\n" + e.message)));
    on("#bkLoad", () => dlg.querySelector("#bkFile").click());
    dlg.querySelector("#bkFile").onchange = e => { if (e.target.files[0]) restoreBackup(e.target.files[0]); e.target.value = ""; };
    on("[data-get]", b => saveBlob(files[b.dataset.get].name, asFile(files[b.dataset.get])));
    on("[data-again]", b => importFile(asFile(files[b.dataset.again])));
    on("[data-back]", function (b) {
      const e = bin[b.dataset.back];
      if (!confirm("Restore " + e.label + "?\n\nAny figures entered since then for the same barangays are replaced." + (cloudOn() ? " This changes the shared cloud data." : ""))) return;
      addData(e.data).then(() => store.remove("bin", e.id)).then(() => location.reload())
        .catch(err => alert("Restore failed.\n\n" + err.message));
    });
    if (!dlg.open) dlg.showModal();
  }).catch(e => alert("Backups are not available in this browser.\n\n" + (e && e.message)));
}
