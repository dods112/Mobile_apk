import re
from database import get_connection
from answers import _items, _find_item, _find_center, norm
import followup as fu

BOTH_RE = re.compile(r"\b(both|dalawa|all|every|each|tanan|all centers?|both centers?|both center)\b", re.I)
LOC_RE = re.compile(r"\b(location|lokasyon|address|directions?|map|where is|nasaan|asa man|saan naa)\b", re.I)
STATUS_RE = re.compile(r"\b(status|stock|available|avail|naa|wala|check|pila)\b", re.I)
NEAREST_RE = re.compile(r"\b(nearest|nearby|pinakaduol|duol)\b", re.I)

def _named_center(clean):
    if re.search(r"\bmain\b", clean):
        conn = get_connection()
        r = conn.execute("SELECT id FROM health_centers ORDER BY id LIMIT 1").fetchone()
        conn.close()
        return r["id"] if r else None
    return _find_center(clean)

def _center(cid):
    conn = get_connection()
    r = conn.execute("SELECT id, name, address, contact_number, latitude, longitude FROM health_centers WHERE id = ?", (cid,)).fetchone()
    conn.close()
    return dict(r) if r else None

def _location(cid, ceb):
    c = _center(cid)
    if not c:
        return None
    link = f"https://www.google.com/maps/dir/?api=1&destination={c['latitude']},{c['longitude']}"
    if ceb:
        head = f"{c['name']}\n{c['address']}\nTawag: {c['contact_number']}\nDirections: {link}"
    else:
        head = f"{c['name']}\n{c['address']}\nCall: {c['contact_number']}\nDirections: {link}"
    return {"result": "location", "name": c["name"], "address": c["address"], "phone": c["contact_number"], "maps": link}

def status_reply(message, lang, ctx, center):
    clean = norm(message)
    ceb = lang == "ceb"
    items = _items()
    item, _cat = _find_item(clean, items)
    named = _named_center(clean)

    if item:
        if LOC_RE.search(clean) and named and not STATUS_RE.search(clean):
            r = _location(named, ceb)
            if r:
                return r
        rows = fu._rows(item)
        home = named or 1
        here = [r for r in rows if r["center_id"] == home]
        if here and here[0]["status"] not in ("in_stock", "low_stock") and not BOTH_RE.search(clean):
            return None
        if named and not BOTH_RE.search(clean):
            rows = [r for r in rows if r["center_id"] == named]
        if not rows:
            msg = (f"Walay rekord sa {item}." if ceb else f"There is no record of {item}.")
        else:
            head = (f"Ang {item} naa sa:" if ceb else f"{item} is listed at:")
            msg = head + "\n" + "\n".join(fu._line(r, ceb) for r in rows)
        return {"result": "text", "message": msg, "_item": item}

    if LOC_RE.search(clean) and not NEAREST_RE.search(clean):
        cid = named or ctx.get("last_center")
        if cid:
            return _location(cid, ceb)
    return None
