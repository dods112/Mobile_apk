import re
from pathlib import Path

NEW = r'''function highlightCenters(text) {
  const row = /^(.+?(?:Center|Clinic)): (.+?)\. ?(?:(Last confirmed|Ni-confirm): (.+?))?\.?$/;
  return String(text || "").split("\n").map(line => {
    const m = line.trim().match(row);
    if (!m) return line.trim() ? `<div class="bot-line">${esc(line)}</div>` : "";
    let date = m[4] || "";
    const warn = date.match(/\s*\((outdated, call first|karaan na, tawag una)\)/);
    if (warn) date = date.replace(warn[0], "");
    return `<div class="bot-card"><div class="bot-card-name">${esc(m[1])}</div>`
      + `<div class="bot-card-status">${esc(m[2])}</div>`
      + (date ? `<div class="bot-card-date">${esc(m[3])}: ${esc(date)}</div>` : "")
      + (warn ? `<div class="bot-card-warn">${esc(warn[1])}</div>` : "")
      + `</div>`;
  }).join("");
}
'''

CSS = '''
/* bot reply cards */
.bot-line { margin: 2px 0; }
.bot-card { margin-top: 8px; padding: 10px 12px; border: 1px solid rgba(15,118,110,.25); border-radius: 12px; background: rgba(15,118,110,.07); }
.bot-card-name { font-weight: 700; line-height: 1.3; }
.bot-card-status { margin-top: 4px; font-weight: 600; }
.bot-card-date { font-size: .85em; opacity: .75; }
.bot-card-warn { margin-top: 4px; font-size: .85em; color: #b45309; }
'''

js = Path("js/chat.js"); css = Path("css/responsive.css"); html = Path("index.html")
j = js.read_text(encoding="utf-8")
j, n = re.subn(r"function highlightCenters\(text\) \{.*?\n\}\n", lambda m: NEW, j, count=1, flags=re.S)
if not n:
    raise SystemExit("highlightCenters not found, nothing changed")
for p in (js, css, html):
    Path(str(p) + ".bak").write_bytes(p.read_bytes())
js.write_text(j, encoding="utf-8")
c = css.read_text(encoding="utf-8")
if "bot reply cards" not in c:
    css.write_text(c + CSS, encoding="utf-8")
h = html.read_text(encoding="utf-8")
h = h.replace("chat.js?v=140", "chat.js?v=141").replace("responsive.css?v=108", "responsive.css?v=109")
html.write_text(h, encoding="utf-8")
print("chat cards applied")
