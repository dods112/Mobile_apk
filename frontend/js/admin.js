// Capsule AI: admin console. Every number comes from /api/admin/dashboard and /api/admin/centers.
(function () {
  function $(id) { return document.getElementById(id); }
  var msgEl = $("admin-msg"), staffList = $("staff-list"), formEl = $("create-form"), centerSel = $("new-center");
  var msgTimer = null, centers = [], dash = { totals: {}, centers: [], medicines: [] };
  var PER_PAGE = 10, DAY = 24 * 60 * 60 * 1000;
  var inv = { type: "medicine", q: "", status: "all", center: "all", sort: "name", page: 1 };
  var STATUS = { in_stock: ["In stock here", "ok"], low_stock: ["Low stock, call first", "low"], out_of_stock: ["Out of stock here", "out"] };
  var TITLES = { dashboard: "Dashboard", medicines: "Medicines", vaccines: "Vaccines", centers: "Health Centers", users: "Users", staff: "Staff", reports: "Reports", logs: "Activity Logs", settings: "Settings" };
  var ICON_DOT = '<span style="width:10px;height:10px;border-radius:3px;display:inline-block;background:%C%"></span>';

  function esc(s) { var d = document.createElement("div"); d.textContent = s == null ? "" : String(s); return d.innerHTML; }
  function st(k) { var s = STATUS[k]; return s ? { t: s[0], c: s[1] } : { t: "Status unknown", c: "none" }; }
  function isVacc(m) { return m.category === "vaccine"; }
  function ts(v) { var d = new Date(String(v || "").replace(" ", "T")); return isNaN(d) ? 0 : d.getTime(); }
  function when(v) {
    if (!v) return "No record";
    var d = new Date(String(v).replace(" ", "T"));
    return isNaN(d) ? String(v) : d.toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  // Stale = confirmed more than 24 hours ago; unconfirmed = never confirmed
  function age(m) {
    if (!m.last_confirmed_at) return "unconfirmed";
    return (Date.now() - ts(m.last_confirmed_at)) > DAY ? "outdated" : "fresh";
  }

  function showMsg(text, isErr) {
    msgEl.textContent = text;
    msgEl.className = "admin-msg " + (isErr ? "err" : "ok");
    msgEl.hidden = false;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(function () { msgEl.hidden = true; }, 4000);
  }

  async function adminFetch(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ "Content-Type": "application/json" }, authHeaders());
    var res;
    try {
      res = await fetch(API_BASE + "/api/admin" + path, {
        method: opts.method || "GET",
        headers: headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
    } catch (e) {
      throw new Error("Cannot reach the server. Check the connection and try again.");
    }
    if (res.status === 401) { location.replace("login.html"); throw new Error("Signed out."); }
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Request failed (" + res.status + ").");
    return data;
  }

  // ---- greeting, date, sync ----
  function greet() {
    var h = new Date().getHours();
    var part = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    $("greet").textContent = part + ", Administrator";
    $("today").textContent = new Date().toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", year: "numeric" }) + ". Here is the current state of your health centers.";
  }
  function markSync(ok) {
    $("sync-text").textContent = ok ? "Synced " + new Date().toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit" }) : "Sync failed";
  }

  // ---- navigation ----
  function sectionFor(page) {
    if (page === "medicines" || page === "vaccines") return "inv";
    if (page === "dashboard" || page === "centers" || page === "staff") return page;
    return "soon";
  }
  function go(page) {
    var sec = sectionFor(page);
    document.querySelectorAll(".sec").forEach(function (s) { s.classList.toggle("on", s.dataset.sec === sec); });
    document.querySelectorAll(".nav button").forEach(function (b) { b.classList.toggle("on", b.dataset.page === page); });
    $("page-title").textContent = TITLES[page] || "Admin";
    $("page-sub").textContent = page === "dashboard" ? "Healthcare inventory overview" : "Manage health information and inventory";
    if (sec === "inv") { inv.type = page === "vaccines" ? "vaccine" : "medicine"; inv.page = 1; renderInv(); }
    if (sec === "soon") $("soon-title").textContent = (TITLES[page] || "Section") + ": coming soon";
    $("app").classList.remove("drawer-open");
    window.scrollTo(0, 0);
  }
  document.querySelectorAll(".nav button").forEach(function (b) { b.addEventListener("click", function () { go(b.dataset.page); }); });
  $("menu-btn").addEventListener("click", function () { $("app").classList.toggle("drawer-open"); });
  $("collapse-btn").addEventListener("click", function () { $("app").classList.toggle("collapsed"); });
  $("scrim").addEventListener("click", function () { $("app").classList.remove("drawer-open"); });
  $("bell").addEventListener("click", function () { go("dashboard"); setTimeout(function () { $("attention").scrollIntoView({ behavior: "smooth", block: "start" }); }, 80); });

  // ---- overview cards ----
  function renderOverview() {
    var t = dash.totals || {}, meds = dash.medicines.filter(function (m) { return !isVacc(m); }), vacc = dash.medicines.filter(isVacc);
    var attention = dash.medicines.filter(function (m) { return m.status === "low_stock" || m.status === "out_of_stock"; }).length;
    var cards = [
      ["Total users", t.users || 0, "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8", false],
      ["Residents", t.residents || 0, "M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z", false],
      ["Staff", t.staff || 0, "M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8", false],
      ["Administrators", t.admins || 0, "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", false],
      ["Health centers", t.centers || 0, "M3 21V8l9-5 9 5v13M9 21v-6h6v6", false],
      ["Medicine records", meds.length, "M3 9h18v6H3zM12 9v6", false],
      ["Vaccine records", vacc.length, "M18 2l4 4M14 6l4 4M4 14l6 6M7 11l6 6", false],
      ["Low or out of stock", attention, "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0", attention > 0]
    ];
    $("overview").innerHTML = cards.map(function (c) {
      return '<div class="stat' + (c[3] ? " alert" : "") + '"><div class="row"><span class="ico"><svg class="i" viewBox="0 0 24 24"><path d="' + c[2] + '"/></svg></span></div>' +
        "<b>" + esc(c[1]) + "</b><span>" + esc(c[0]) + "</span></div>";
    }).join("");
    var n = attention;
    $("bell-count").textContent = n;
    $("bell-count").hidden = n === 0;
  }

  // ---- distribution and per-center bars ----
  function bar(label, counts, total) {
    var segs = [["ok", counts.ok], ["low", counts.low], ["out", counts.out], ["none", counts.none]];
    var colors = { ok: "var(--emerald)", low: "#F59E0B", out: "var(--danger)", none: "#B8C7C4" };
    var track = segs.map(function (s) {
      var w = total ? (s[1] / total * 100) : 0;
      return w > 0 ? '<div class="bar-seg" style="width:' + w.toFixed(2) + "%;background:" + colors[s[0]] + '"></div>' : "";
    }).join("");
    return '<div class="bar-row"><span>' + esc(label) + '</span><div class="bar-track">' + track + "</div><b style=\"color:var(--deep)\">" + total + "</b></div>";
  }
  function countsOf(rows) {
    var c = { ok: 0, low: 0, out: 0, none: 0 };
    rows.forEach(function (m) {
      if (m.status === "in_stock") c.ok++;
      else if (m.status === "low_stock") c.low++;
      else if (m.status === "out_of_stock") c.out++;
      else c.none++;
    });
    return c;
  }
  function renderAnalytics() {
    var meds = dash.medicines.filter(function (m) { return !isVacc(m); }), vacc = dash.medicines.filter(isVacc);
    $("dist").innerHTML = (meds.length ? bar("Medicines", countsOf(meds), meds.length) : '<div class="empty">No medicine records yet.</div>') +
      (vacc.length ? bar("Vaccines", countsOf(vacc), vacc.length) : '<div class="empty">No vaccine records yet.</div>');

    var names = centers.map(function (c) { return c.name; });
    var rows = names.map(function (n) {
      var list = dash.medicines.filter(function (m) { return m.center === n; });
      return bar(n, countsOf(list), list.length);
    });
    $("by-center").innerHTML = rows.length ? rows.join("") : '<div class="empty">No health centers yet.</div>';
  }

  // ---- health centers ----
  function renderCenters() {
    var byName = {}, byId = {};
    dash.medicines.forEach(function (m) {
      var g = byName[m.center] || (byName[m.center] = { meds: 0, vaccines: 0, last: "" });
      if (isVacc(m)) g.vaccines++; else g.meds++;
      if (ts(m.last_confirmed_at) > ts(g.last)) g.last = m.last_confirmed_at;
    });
    (dash.centers || []).forEach(function (c) { byId[c.id] = c; });
    var html = centers.length ? centers.map(function (c) {
      var g = byName[c.name] || { meds: 0, vaccines: 0, last: "" };
      var d = byId[c.id] || { staff: 0 };
      var active = c.is_participating !== 0;
      return '<article class="ccard">' +
        '<div class="ctop"><span class="pill ' + (active ? "ok" : "none") + '">' + (active ? "Active" : "Inactive") + "</span></div>" +
        "<h3>" + esc(c.name) + "</h3>" +
        '<div class="addr">' + esc(c.address || "Address not recorded") + "</div>" +
        '<div class="cstats"><div><b>' + esc(d.staff) + "</b><span>Staff</span></div>" +
        "<div><b>" + g.meds + "</b><span>Medicines</span></div>" +
        "<div><b>" + g.vaccines + "</b><span>Vaccines</span></div></div>" +
        '<div class="muted small">Last updated: ' + esc(when(g.last)) + "</div>" +
        '<div class="actions">' +
          '<button type="button" class="mini" data-inv="' + esc(c.name) + '">View inventory</button>' +
          '<button type="button" class="mini" data-staffgo="1">Manage staff</button>' +
          '<button type="button" class="mini" data-details="' + esc(c.id) + '">View details</button>' +
        "</div></article>";
    }).join("") : '<div class="empty">No health centers yet.</div>';
    document.querySelectorAll(".center-cards").forEach(function (el) { el.innerHTML = html; });
  }

  // ---- needs attention and activity ----
  function renderAttention() {
    var list = dash.medicines.filter(function (m) {
      return m.status === "out_of_stock" || m.status === "low_stock" || age(m) !== "fresh";
    });
    var rank = { out_of_stock: 0, low_stock: 1 };
    list.sort(function (a, b) { return (rank[a.status] == null ? 2 : rank[a.status]) - (rank[b.status] == null ? 2 : rank[b.status]); });
    $("attention").innerHTML = list.length ? list.slice(0, 8).map(function (m) {
      var s = st(m.status), a = age(m);
      var extra = a === "unconfirmed" ? '<span class="pill none">Unconfirmed</span>' : a === "outdated" ? '<span class="pill low">Outdated</span>' : "";
      return '<div class="arow"><div><b>' + esc(m.name) + '</b><div class="muted">' + esc(m.center) + " · " + esc(when(m.last_confirmed_at)) + "</div></div>" +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"><span class="pill ' + s.c + '">' + esc(s.t) + "</span>" + extra +
        '<button type="button" class="mini" data-detail-item="' + esc(m.name) + '|' + esc(m.center) + '">View details</button></div></div>';
    }).join("") + (list.length > 8 ? '<div class="muted small" style="margin-top:10px">Showing 8 of ' + list.length + ". Use View inventory for the rest.</div>" : "")
      : '<div class="empty">Nothing is low, out of stock, outdated, or unconfirmed.</div>';
    $("bell-count").hidden = list.length === 0;
    $("bell-count").textContent = list.length;
  }
  function renderActivity() {
    // The system does not yet store an audit log, so nothing is shown here.
    $("activity").innerHTML = '<div class="empty">No activity log is recorded yet. Inventory updates and staff changes will appear here once the activity log is added.</div>';
  }

  // ---- inventory table ----
  function renderInv() {
    var q = inv.q.trim().toLowerCase();
    var rank = { out_of_stock: 0, low_stock: 1, in_stock: 2 };
    var rows = dash.medicines.filter(function (m) {
      if ((inv.type === "vaccine") !== isVacc(m)) return false;
      if (inv.status !== "all" && (m.status || "unknown") !== inv.status) return false;
      if (inv.center !== "all" && m.center !== inv.center) return false;
      if (q && (m.name + " " + m.center).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    rows.sort(function (a, b) {
      if (inv.sort === "status") {
        var ra = rank[a.status] == null ? 3 : rank[a.status], rb = rank[b.status] == null ? 3 : rank[b.status];
        return (ra - rb) || a.name.localeCompare(b.name);
      }
      if (inv.sort === "updated") return ts(b.last_confirmed_at) - ts(a.last_confirmed_at);
      return a.name.localeCompare(b.name) || a.center.localeCompare(b.center);
    });
    var pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
    if (inv.page > pages) inv.page = pages;
    var slice = rows.slice((inv.page - 1) * PER_PAGE, inv.page * PER_PAGE);

    $("inv-count").textContent = rows.length + " record" + (rows.length === 1 ? "" : "s");
    $("inv-body").innerHTML = slice.length ? slice.map(function (m) {
      var s = st(m.status);
      return "<tr><td><b>" + esc(m.name) + "</b></td><td>" + (isVacc(m) ? "Vaccine" : "Medicine") + "</td><td>" + esc(m.center) +
        '</td><td><span class="pill ' + s.c + '">' + esc(s.t) + "</span></td><td>" + esc(when(m.last_confirmed_at)) +
        '</td><td><button type="button" class="mini" data-filter-center="' + esc(m.center) + '">Only this center</button></td></tr>';
    }).join("") : '<tr><td colspan="6"><div class="empty">No records match these filters.</div></td></tr>';

    $("inv-prev").disabled = inv.page <= 1;
    $("inv-next").disabled = inv.page >= pages;
    $("inv-page").textContent = "Page " + inv.page + " of " + pages;
    $("inv-center").value = inv.center;
  }

  $("inv-q").addEventListener("input", function (e) { inv.q = e.target.value; inv.page = 1; renderInv(); });
  $("inv-status").addEventListener("change", function (e) { inv.status = e.target.value; inv.page = 1; renderInv(); });
  $("inv-center").addEventListener("change", function (e) { inv.center = e.target.value; inv.page = 1; renderInv(); });
  $("inv-sort").addEventListener("change", function (e) { inv.sort = e.target.value; inv.page = 1; renderInv(); });
  $("inv-prev").addEventListener("click", function () { inv.page--; renderInv(); });
  $("inv-next").addEventListener("click", function () { inv.page++; renderInv(); });

  document.addEventListener("click", function (e) {
    var t;
    if ((t = e.target.closest("[data-inv]"))) {
      inv.center = t.getAttribute("data-inv"); inv.q = ""; inv.status = "all"; inv.page = 1;
      $("inv-q").value = ""; $("inv-status").value = "all";
      go("medicines"); return;
    }
    if ((t = e.target.closest("[data-staffgo]"))) { go("staff"); return; }
    if ((t = e.target.closest("[data-page-go]"))) { go(t.getAttribute("data-page-go")); return; }
    if ((t = e.target.closest("[data-details]"))) {
      var c = centers.find(function (x) { return String(x.id) === t.getAttribute("data-details"); });
      if (c) showCenter(c);
      return;
    }
    if ((t = e.target.closest("[data-detail-item]"))) {
      var parts = t.getAttribute("data-detail-item").split("|");
      inv.q = parts[0]; inv.status = "all"; inv.center = parts[1] || "all"; inv.page = 1;
      $("inv-q").value = parts[0]; $("inv-status").value = "all";
      go("medicines"); return;
    }
    if ((t = e.target.closest("[data-filter-center]"))) {
      inv.center = t.getAttribute("data-filter-center"); inv.page = 1; renderInv();
    }
  });

  function showCenter(c) {
    var items = dash.medicines.filter(function (m) { return m.center === c.name; });
    var counts = countsOf(items);
    showMsg(c.name + ": " + items.length + " records (" + counts.ok + " in stock, " + counts.low + " low, " + counts.out + " out, " + counts.none + " unknown). " + (c.address || ""), false);
    window.scrollTo(0, 0);
  }

  // ---- staff accounts ----
  function centerOptions(selectedId) {
    var options = centers.map(function (c) {
      return '<option value="' + c.id + '"' + (c.id === selectedId ? " selected" : "") + ">" + esc(c.name) + "</option>";
    }).join("");
    if (selectedId == null) options = '<option value="" selected disabled>Not assigned</option>' + options;
    return options;
  }
  function staffCard(s) {
    return '<article class="card"><h3>' + esc(s.full_name || s.username) + '</h3>' +
      '<div class="tag">Username: ' + esc(s.username) + " · " + esc(s.center_name || "No center assigned") + "</div>" +
      '<label style="margin-top:10px">Health center</label>' +
      '<select class="center-sel" data-id="' + s.id + '">' + centerOptions(s.center_id) + "</select>" +
      '<div class="actions"><button type="button" class="mini" data-reset="' + s.id + '">Reset password</button>' +
      '<button type="button" class="mini danger" data-remove="' + s.id + '">Remove</button></div></article>';
  }
  async function loadStaff() {
    var staff = await adminFetch("/staff");
    staffList.innerHTML = staff.length ? staff.map(staffCard).join("") : '<div class="empty">No staff accounts yet. Create one above.</div>';
  }

  async function loadAll() {
    try {
      centers = await adminFetch("/centers");
      centerSel.innerHTML = centers.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + "</option>"; }).join("");
      $("inv-center").innerHTML = '<option value="all">All health centers</option>' +
        centers.map(function (c) { return '<option value="' + esc(c.name) + '">' + esc(c.name) + "</option>"; }).join("");
      dash = await adminFetch("/dashboard");
      renderOverview();
      renderAnalytics();
      renderCenters();
      renderAttention();
      renderActivity();
      renderInv();
      await loadStaff();
      markSync(true);
    } catch (e) {
      markSync(false);
      showMsg(e.message, true);
    }
  }

  formEl.addEventListener("submit", async function (e) {
    e.preventDefault();
    var body = {
      full_name: $("new-name").value.trim(),
      username: $("new-user").value.trim(),
      password: $("new-pass").value,
      center_id: Number(centerSel.value),
    };
    try {
      await adminFetch("/staff", { method: "POST", body: body });
      formEl.reset();
      showMsg("Staff account created.", false);
      loadAll();
    } catch (err) { showMsg(err.message, true); }
  });

  staffList.addEventListener("change", async function (e) {
    var sel = e.target.closest(".center-sel");
    if (!sel || !sel.value) return;
    try {
      await adminFetch("/staff/" + sel.dataset.id + "/center", { method: "POST", body: { center_id: Number(sel.value) } });
      showMsg("Center updated. The staff member must sign in again.", false);
      loadAll();
    } catch (err) { showMsg(err.message, true); loadAll(); }
  });

  staffList.addEventListener("click", async function (e) {
    var resetBtn = e.target.closest("[data-reset]");
    if (resetBtn) {
      var pw = prompt("New password (at least 6 characters):");
      if (!pw) return;
      try {
        await adminFetch("/staff/" + resetBtn.dataset.reset + "/password", { method: "POST", body: { password: pw } });
        showMsg("Password reset. The staff member must sign in again.", false);
      } catch (err) { showMsg(err.message, true); }
      return;
    }
    var removeBtn = e.target.closest("[data-remove]");
    if (removeBtn) {
      if (!confirm("Remove this staff account? This cannot be undone.")) return;
      try {
        await adminFetch("/staff/" + removeBtn.dataset.remove, { method: "DELETE" });
        showMsg("Staff account removed.", false);
        loadAll();
      } catch (err) { showMsg(err.message, true); }
    }
  });

  // Profile in the sidebar and header
  try {
    var a = typeof getAuth === "function" ? getAuth() : null;
    var u = a && (a.user || a);
    var name = u && (u.full_name || u.username);
    if (name) {
      $("who-name").textContent = name;
      $("avatar").textContent = String(name).charAt(0).toUpperCase();
    }
  } catch (e) {}

  greet();
  go("dashboard");
  document.addEventListener("tanaw:auth", loadAll);
  loadAll();
})();