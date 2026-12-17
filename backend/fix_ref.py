from pathlib import Path
p = Path("referral.py")
t = p.read_text(encoding="utf-8-sig")
if "stale_hits" in t:
    raise SystemExit("Already patched")
edits = [
    ("        best_distance = None\n", "        best_distance = None\n        stale_hits = []\n"),
    ('            if f["state"] == "stale":\n                continue\n',
     '            if f["state"] == "stale":\n                stale_hits.append(c)\n                continue\n'),
    ("        if best is None:\n",
     '''        if best is None and stale_hits:
            names = ", ".join(f"{c['name']} ({c['contact_number'] or 'no number recorded'})" for c in stale_hits)
            if lang == "ceb":
                note = f"Wala kini dinhi. Nakalista kini sa {names}, apan karaan na ang rekord. Tawag una."
            else:
                note = f"This item is out of stock here. It was listed at {names}, but that record is outdated. Please call first."
            return {"found": False, "note": note}

        if best is None:
'''),
]
for old, new in edits:
    if t.count(old) != 1:
        raise SystemExit("Anchor not found, nothing changed")
    t = t.replace(old, new)
Path("referral.py.bak").write_bytes(p.read_bytes())
p.write_text(t, encoding="utf-8")
print("referral.py patched")
