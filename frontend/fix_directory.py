from pathlib import Path

js = Path("js/medicines.js"); css = Path("css/adaptive.css"); html = Path("medicines.html")
j = js.read_text(encoding="utf-8")
if "md-badge" in j:
    raise SystemExit("Already patched")

edits = [
    ('  function rowHtml(r) {', '''  function badgeHtml(g) {
    var low = g.rows.some(function (r) { return r.status_key === "low_stock"; });
    var cls = g.available === 0 ? "out" : (g.available < g.total || low ? "low" : "ok");
    var text = g.available === 0 ? "Not available" : g.available + " of " + g.total + " centers" + (low ? " \u00b7 low stock" : "");
    return '<span class="md-pill md-badge md-' + cls + '">' + esc(text) + "</span>";
  }

  function rowHtml(r) {'''),
    ('" + esc(summaryLine(g)) + "</span></span>"', '" + "</span>" + badgeHtml(g) + "</span>"'),
    ('(open ? "&#8963;" : "&#8964;")',
     """'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>'"""),
]
for old, new in edits:
    if j.count(old) != 1:
        raise SystemExit("Anchor not found, nothing changed: " + old)
    j = j.replace(old, new)
j = j.replace('esc(label) + " \u00b7 " + "</span>"', 'esc(label) + "</span>"')

for p in (js, css, html):
    Path(str(p) + ".bak").write_bytes(p.read_bytes())
js.write_text(j, encoding="utf-8")
css.write_text(css.read_text(encoding="utf-8") + '''
/* directory cards */
.md-badge { align-self: flex-start; margin-top: 6px; font-size: .74rem; font-weight: 600; padding: 3px 10px; border-radius: 999px; }
.md-chev { display: inline-flex; transition: transform .2s; }
.md-card.open .md-chev { transform: rotate(180deg); }
''', encoding="utf-8")
h = html.read_text(encoding="utf-8")
h = h.replace("medicines.js?v=124", "medicines.js?v=125").replace("adaptive.css?v=147", "adaptive.css?v=148")
html.write_text(h, encoding="utf-8")
print("directory updated")
