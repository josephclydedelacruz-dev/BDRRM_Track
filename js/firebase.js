/* Cloud sync with Firebase Realtime Database. A plain script (not a module), so the pages still open from a folder.
   The browser keeps a working copy; the cloud copy at /bdrrm is shared by all devices. */
(function () {
  const config = {
    apiKey: "AIzaSyBDeL5eJrsHYPQF09zr1pXrbIMtSC3qm-Y",
    authDomain: "bdrrm-79a13.firebaseapp.com",
    databaseURL: "https://bdrrm-79a13-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "bdrrm-79a13",
    storageBucket: "bdrrm-79a13.firebasestorage.app",
    messagingSenderId: "473671454334",
    appId: "1:473671454334:web:02e8c6f828de4af621522f",
    measurementId: "G-MYVG7KCKKT"
  };
  const SDK = "https://www.gstatic.com/firebasejs/13.5.1/firebase-";
  const status = (text, warn) => {
    const el = document.querySelector("#cloudStatus");
    el.textContent = text;
    el.className = "source" + (warn ? " warn" : "");
  };
  const tidy = d => ({ funds: (d && d.funds) || [], reports: (d && d.reports) || [], ppa: (d && d.ppa) || [] });
  const stable = v => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x)
    ? Object.keys(x).sort().reduce((o, n) => (o[n] = x[n], o), {}) : x);
  const hasRows = d => d.funds.length + d.reports.length + d.ppa.length > 0;

  /* Make the browser's copy match the cloud. Data that never reached the cloud goes to the recycle bin first. */
  function adopt(cloud) {
    const local = tidy(savedData()), next = tidy(cloud);
    const differs = stable(local) !== stable(next);
    const keep = differs && hasRows(local) && !localStorage.getItem(KEY + ".synced")
      ? store.put("bin", { id: newId(), date: new Date().toISOString(), label: "This browser's data, replaced by cloud data", data: local })
      : Promise.resolve();
    return keep.then(function () {
      localStorage.setItem(KEY + ".data", JSON.stringify(next));
      localStorage.setItem(KEY + ".synced", "1");
      return differs;
    });
  }

  Promise.all(["app", "database"].map(n => import(SDK + n + ".js"))).then(function (sdk) {
    const [A, D] = sdk;
    const app = A.initializeApp(config), db = D.getDatabase(app), node = D.ref(db, "bdrrm");
    let online = false, busy = false, first = true;

    // Analytics is optional: it is unavailable on pages opened from a folder or blocked by the browser.
    import(SDK + "analytics.js").then(m => m.isSupported().then(yes => yes && m.getAnalytics(app))).catch(() => {});

    const CLOUD = window.CLOUD = {
      active: false,
      change: function (change) {
        if (!online) return Promise.reject(new Error("No connection to the cloud. Try again when you are online."));
        busy = true;
        return D.runTransaction(node, now => Object.assign(tidy(change(tidy(now))), { updatedAt: Date.now() }), { applyLocally: false })
          .then(r => adopt(r.snapshot.val()))
          .finally(() => { busy = false; });
      }
    };

    D.onValue(D.ref(db, ".info/connected"), s => { online = s.val() === true; });

    D.onValue(node, function (snap) {
      CLOUD.active = true;
      status("Synced with the cloud");
      if (busy) return;
      const asked = first;
      first = false;
      if (!snap.exists()) { // the cloud has never been used
        const local = tidy(savedData());
        if (asked && hasRows(local) && confirm("The cloud is empty. Upload the data in this browser to it?"))
          CLOUD.change(() => local).catch(e => alert("Upload failed.\n\n" + e.message));
        return;
      }
      adopt(snap.val()).then(differs => { if (differs) location.reload(); })
        .catch(e => status("Cloud data could not be saved in this browser: " + e.message, true));
    }, function (e) {
      CLOUD.active = false;
      status("The database refused access. Publish the rules from database.rules.json in the Firebase console. (" + e.message + ")", true);
    });
  }).catch(function () {
    status("Cloud unavailable (no internet?). Changes stay in this browser only.", true);
  });
})();
