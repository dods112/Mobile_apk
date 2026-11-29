// Tan-aw: admin dashboard. Read-only summary above the existing admin tools.
(function () {
  var box = document.getElementById("dash");
  if (!box) return;
  var base = (typeof API_BASE !== "undefined") ? API_BASE : "http://127.0.0.1:8000";

  function token() {
    try {
      var a = JSON.parse(localStorage.getItem("tanaw_auth") || "null");
      return a && a.token ? a.token : "";
    } catch (e) { return ""; }
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function label(s) {
    return { in_stock: "In stock", low_stock: "Low stock", out_of_stock: "Out of stock" }[s] || "No record";
  }
  function tone(s) {
    return s === "in_stock" ? "#166534" : s === "low_stock" ? "#9A3412" : s === "out_of_stock" ? "#991B1B" : "#475569";
  }
  function stat(n, l) {
    return '<div class="dash-stat"><b>' + esc(n) + "</b><span>" + esc(l) + "</span></div>";
  }

  async function load() {
    box.innerHTML = '<div class="empty">Loading dashboard...</div>';
    try {
      var res = await fetch(base + "/api/admin/dashboard", { headers: { "x-auth-token": token() } });
      if (!res.ok) throw new Error(res.status);
      var d = await res.json();
      var t = d.totals;
      var centers = d.centers.map(function (c) {
        return '<div class="dash-row"><div><b>' + esc(c.name) + '</b><div class="tag">' + c.staff +
          " staff · " + c.items + ' products</div></div></div>';
      }).join("") || '<div class="empty">No centers yet.</div>';
      var meds = d.medicines.map(function (m) {
        return '<div class="dash-row"><div><b>' + esc(m.name) + '</b><div class="tag">' + esc(m.center) +
          '</div></div><span class="dash-pill" style="color:' + tone(m.status) + '">' + label(m.status) + "</span></div>";
      }).join("") || '<div class="empty">No medicines yet.</div>';
      box.innerHTML =
        '<h2>Dashboard</h2>' +
        '<div class="dash-stats">' +
          stat(t.users, "Users") + stat(t.residents, "Residents") +
          stat(t.staff, "Staff") + stat(t.admins, "Admins") + stat(t.centers, "Centers") +
        "</div>" +
        '<h3 class="dash-h">Health centers</h3>' + centers +
        '<h3 class="dash-h">Medicines and vaccines</h3>' + meds;
    } catch (e) {
      box.innerHTML = '<div class="empty">Could not load the dashboard (' + esc(e.message) +
        "). Check that you are signed in as admin.</div>";
    }
  }
  load();
})();