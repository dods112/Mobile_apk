// Capsule AI: admin console. Overview, health centers, inventory table, staff accounts.
(function () {
  function $(id) { return document.getElementById(id); }
  var msgEl = $("admin-msg"), staffList = $("staff-list"), formEl = $("create-form"), centerSel = $("new-center");
  var msgTimer = null, centers = [], dash = { totals: {}, centers: [], medicines: [] };
  var PER_PAGE = 10;
  var inv = { type: "medicine", q: "", status: "all", center: "all", sort: "name", page: 1 };
  var STATUS = { in_stock: ["In stock here", "ok"], low_stock: ["Low Stock, Call First", "low"], out_of_stock: ["Out of Stock Here", "out"] };
  var TITLES = { dashboard: "Dashboard", medicines: "Medicines", vaccines: "Vaccines", centers: "Health Centers", users: "Users", staff: "Staff", reports: "Reports", logs: "Activity Logs", settings: "Settings" };

  function esc(s) { var d = document.createElement("div"); d.textContent = s == null ? "" : String(s); return d.innerHTML; }
  function st(k) { var s = STATUS[k]; return s ? { t: s[0], c: s[1] } : { t: "Status Unknown", c: "none" }; }
  function isVacc(m) { return m.category === "vaccine"; }
  function ts(v) { var d = new Date(String(v || "").replace(" ", "T")); return isNaN(d) ? 0 : d.getTime(); }
  function when(v) {
    if (!v) return "No record";
    var d = new Date(String(v).replace(" ", "T"));
    return isNaN(d) ? String(v) : d.toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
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
    if (res.status === 401) {
      location.replace("login.html");
      throw new Error("Signed out.");
    }
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      throw new Error(typeof data.detail === "string" ? data.detail : "Request failed (" + res.status + ").");
    }
    return data;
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
    if (sec === "inv") { inv.type = page === "vaccines" ? "vaccine" : "medicine"; inv.page = 1; renderInv(); }
    if (sec === "soon") $("soon-title").textContent = (TITLES[page] || "Section") + ": coming soon";
    $("app").classList.remove("drawer-open");
    window.scrollTo(0, 0);
  }
  document.querySelectorAll(".nav button").forEach(function (b) {
    b.addEventListener("click", function () { go(b.dataset.page); });
  });
  $("menu-btn").addEventListener("click", function () { $("app").classList.toggle("drawer-open"); });
  $("collapse-btn").addEventListener("click", function () { $("app").classList.toggle("collapsed"); });
  $("scrim").addEventListener("click", function () { $("app").classList.remove("drawer-open"); });
  $("bell").addEventListener("click", function () { go("dashboard"); });

  // ---- overview and attention ----
  function renderOverview() {
    var t = dash.totals || {}, low = 0, out = 0;
    dash.medicines.forEach(function (m) {
      if (m.status === "low_stock") low++;
      if (m.status === "out_of_stock") out++;
    });
    var cards = [
      ["Total users", t.users || 0],
      ["Residents", t.residents || 0],
      ["Staff", t.staff || 0],
      ["Admins", t.admins || 0],
      ["Health centers", t.centers || 0],
      ["Medicine records", dash.medicines.filter(function (m) { return !isVacc(m); }).length],
      ["Vaccine records", dash.medicines.filter(isVacc).length],
      ["Low or out of stock", low + out]
    ];
    $("overview").innerHTML = cards.map(function (c) {
      return '<div class="stat"><b>' + esc(c[1]) + "</b><span>" + esc(c[0]) + "</span></div>";
    }).join("");

    $("bell-count").textContent = low + out;
    $("bell-count").hidden = low + out === 0;

    var att = dash.medicines.filter(function (m) { return m.status === "low_stock" || m.status === "out_of_stock"; }).slice(0, 8);
    $("attention").innerHTML = att.length ? att.map(function (m) {
      var s = st(m.status);
      return '<div class="arow"><div><b>' + esc(m.name) + '</b><div class="muted small">' + esc(m.center) + "</div></div>" +
        '<span class="pill ' + s.c + '">' + esc(s.t) + "</span></div>";
    }).join("") : '<div class="empty">Nothing is low or out of stock.</div>';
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
        '<div class="muted small">' + esc(c.address || "Address not recorded") + "</div>" +
        '<div class="cstats"><div><b>' + esc(d.staff) + "</b><span>Staff</span></div>" +
        "<div><b>" + g.meds + "</b><span>Medicines</span></div>" +
        "<div><b>" + g.vaccines + "</b><span>Vaccines</span></div></div>" +
        '<div class="muted small">Last updated: ' + esc(when(g.last)) + "</div>" +
        '<div class="actions"><button type="button" class="mini" data-inv="' + esc(c.name) + '">View inventory</button>' +
        '<button type="button" class="mini" data-staffgo="' + esc(c.id) + '">Manage staff</button></div>' +
        "</article>";
    }).join("") : '<div class="empty">No health centers yet.</div>';
    document.querySelectorAll(".center-cards").forEach(function (el) { el.innerHTML = html; });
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
        var ra = rank[a.status] == null ? 3 : rank[a.status];
        var rb = rank[b.status] == null ? 3 : rank[b.status];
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
      return "<tr><td><b>" + esc(m.name) + "</b></td>" +
        "<td>" + (isVacc(m) ? "Vaccine" : "Medicine") + "</td>" +
        "<td>" + esc(m.center) + "</td>" +
        '<td><span class="pill ' + s.c + '">' + esc(s.t) + "</span></td>" +
        "<td>" + esc(when(m.last_confirmed_at)) + "</td>" +
        '<td><button type="button" class="mini" data-filter-center="' + esc(m.center) + '">Only this center</button></td></tr>';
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

  // Buttons that jump between sections
  document.addEventListener("click", function (e) {
    var invBtn = e.target.closest("[data-inv]");
    if (invBtn) {
      inv.center = invBtn.getAttribute("data-inv");
      inv.q = ""; inv.status = "all"; inv.page = 1;
      $("inv-q").value = ""; $("inv-status").value = "all";
      go("medicines");
      return;
    }
    var staffBtn = e.target.closest("[data-staffgo]");
    if (staffBtn) { go("staff"); return; }
    var fc = e.target.closest("[data-filter-center]");
    if (fc) {
      inv.center = fc.getAttribute("data-filter-center");
      inv.page = 1;
      renderInv();
    }
  });

  // ---- staff accounts ----
  function centerOptions(selectedId) {
    var options = centers.map(function (c) {
      return '<option value="' + c.id + '"' + (c.id === selectedId ? " selected" : "") + ">" + esc(c.name) + "</option>";
    }).join("");
    if (selectedId == null) {
      options = '<option value="" selected disabled>Not assigned</option>' + options;
    }
    return options;
  }

  function staffCard(s) {
    return '<article class="card">' +
      "<h3>" + esc(s.full_name || s.username) + "</h3>" +
      '<div class="tag">Username: ' + esc(s.username) + " · " + esc(s.center_name || "No center assigned") + "</div>" +
      '<label style="margin-top:10px">Health center</label>' +
      '<select class="center-sel" data-id="' + s.id + '">' + centerOptions(s.center_id) + "</select>" +
      '<div class="actions">' +
        '<button type="button" class="mini" data-reset="' + s.id + '">Reset password</button>' +
        '<button type="button" class="mini danger" data-remove="' + s.id + '">Remove</button>' +
      "</div>" +
    "</article>";
  }

  async function loadStaff() {
    var staff = await adminFetch("/staff");
    staffList.innerHTML = staff.length
      ? staff.map(staffCard).join("")
      : '<div class="empty">No staff accounts yet. Create one above.</div>';
  }

  async function loadAll() {
    try {
      centers = await adminFetch("/centers");
      var options = centers.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + "</option>"; }).join("");
      centerSel.innerHTML = options;
      $("inv-center").innerHTML = '<option value="all">All health centers</option>' +
        centers.map(function (c) { return '<option value="' + esc(c.name) + '">' + esc(c.name) + "</option>"; }).join("");
      dash = await adminFetch("/dashboard");
      renderOverview();
      renderCenters();
      renderInv();
      await loadStaff();
    } catch (e) {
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
    } catch (err) {
      showMsg(err.message, true);
    }
  });

  staffList.addEventListener("change", async function (e) {
    var sel = e.target.closest(".center-sel");
    if (!sel || !sel.value) return;
    try {
      await adminFetch("/staff/" + sel.dataset.id + "/center", {
        method: "POST",
        body: { center_id: Number(sel.value) },
      });
      showMsg("Center updated. The staff member must sign in again.", false);
      loadAll();
    } catch (err) {
      showMsg(err.message, true);
      loadAll();
    }
  });

  staffList.addEventListener("click", async function (e) {
    var resetBtn = e.target.closest("[data-reset]");
    if (resetBtn) {
      var pw = prompt("New password (at least 6 characters):");
      if (!pw) return;
      try {
        await adminFetch("/staff/" + resetBtn.dataset.reset + "/password", {
          method: "POST",
          body: { password: pw },
        });
        showMsg("Password reset. The staff member must sign in again.", false);
      } catch (err) {
        showMsg(err.message, true);
      }
      return;
    }

    var removeBtn = e.target.closest("[data-remove]");
    if (removeBtn) {
      if (!confirm("Remove this staff account? This cannot be undone.")) return;
      try {
        await adminFetch("/staff/" + removeBtn.dataset.remove, { method: "DELETE" });
        showMsg("Staff account removed.", false);
        loadAll();
      } catch (err) {
        showMsg(err.message, true);
      }
    }
  });

  // Signed-in name in the sidebar
  try {
    var a = typeof getAuth === "function" ? getAuth() : null;
    var u = a && (a.user || a);
    if (u && (u.full_name || u.username)) $("who-name").textContent = u.full_name || u.username;
  } catch (e) {}

  go("dashboard");
  document.addEventListener("tanaw:auth", loadAll);
  loadAll();
})();