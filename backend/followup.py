import re
from datetime import datetime, timezone, timedelta
from database import get_connection

OTHER_RE = re.compile(r"\b(other center|another center|other health center|other one|laing (center|health center|sentro)|lain nga center|ibang center|ubang center|pikas nga (center|health center)|sa laing center)\b", re.I)
WHERE_RE = re.compile(r"(where (can|could|do|should) i (get|buy|find|go)|can i get (that|it|this|those)|where to get|which (health )?center|what center|asa ko (makakuha|makapalit|pwede moadto)|asa ko pwede moadto|where can i go|asa nga center|asa ang naay)", re.I)
PRICE_RE = re.compile(r"\b(how much|presyo|magkano|price|bayad|cost)\b", re.I)
QTY_RE = re.compile(r"\b(how many|pila|pila nalang|pila ka|pcs|piraso|pieces|kabuok|ilan)\b", re.I)
TIME_RE = re.compile(r"\b(when was it updated|when updated|last updated|kanus-a|gi-update|last confirmed|unsa ka adlaw)\b", re.I)
GENERIC_RE = re.compile(r"\b(medicine|medicines|tambal|vaccine|vaccines|bakuna|list|lista|available|avail)\b", re.I)
STILL_RE = re.compile(r"\b(still available|pa ba|naa pa)\b", re.I)

LABEL = {
    "in_stock": ("Available", "Naa pa"),
    "low_stock": ("Low Stock, call first", "Gamay na lang"),
    "out_of_stock": ("Out of Stock", "Wala na"),
}

def _date(v):
    if not v:
        return None
    s = str(v).replace(" ", "T")
    try:
        dt = datetime.fromisoformat(s)
    except ValueError:
        return str(v)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone(timedelta(hours=8))).strftime("%b %d, %Y %I:%M %p")

def _outdated(v):
    if not v:
        return False
    try:
        dt = datetime.fromisoformat(str(v).replace(" ", "T"))
    except ValueError:
        return True
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return datetime.now(timezone.utc) - dt > timedelta(hours=24)

def _rows(item):
    conn = get_connection()
    rows = conn.execute(
        """SELECT h.id AS center_id, h.name AS center, s.status AS status, s.last_confirmed_at AS confirmed
           FROM items i
           JOIN health_centers h ON h.id = i.health_center_id
           LEFT JOIN stock_status s ON s.id = (
               SELECT id FROM stock_status WHERE item_id = i.id
               ORDER BY status_changed_at DESC, id DESC LIMIT 1)
           WHERE i.name = ? AND i.is_active = 1
           ORDER BY h.name""",
        (item,),
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]

def _line(r, ceb):
    lbl = LABEL.get(r["status"]) if r["status"] else None
    status = (lbl[1] if ceb else lbl[0]) if lbl else ("Walay rekord" if ceb else "No current record")
    date = _date(r["confirmed"])
    if date:
        out = (" (karaan na, tawag una)" if ceb else " (outdated, call first)") if _outdated(r["confirmed"]) else ""
        when = (" Ni-confirm: " if ceb else " Last confirmed: ") + date + out
    else:
        when = " Wala pa natala ang petsa sa kumpirmasyon." if ceb else " No last-confirmed date is recorded."
    return f"{r['center']}: {status}.{when}"

def _ask(ceb):
    return ("Unsa nga tambal o bakuna ang imong gusto i-check?" if ceb
            else "Which medicine or vaccine do you mean? For example: Paracetamol or Amoxicillin.")

def _names_item(text):
    conn = get_connection()
    rows = conn.execute("SELECT DISTINCT name FROM items WHERE is_active = 1").fetchall()
    conn.close()
    return any(re.search(r"\b" + re.escape(r["name"].split()[0]) + r"\b", text, re.I) for r in rows)

def followup_reply(message, lang, ctx, center):
    text = (message or "").strip()
    ceb = lang == "ceb"
    if not text or len(text.split()) > 10:
        return None
    if _names_item(text):
        return None
    item = ctx.get("last_item")
    last_center = ctx.get("last_center") or center or 1
    generic = bool(GENERIC_RE.search(text))

    if WHERE_RE.search(text):
        if not item:
            return {"result": "text", "message": _ask(ceb)}
        found = [r for r in _rows(item) if r["status"] in ("in_stock", "low_stock")]
        if not found:
            msg = (f"Walay duol nga center nga naay rekord sa {item}. Palihug tawag sa imong health center." if ceb
                   else f"No nearby center currently has a record of {item}. Please call your health center.")
        else:
            lines = "\n".join(_line(r, ceb) for r in found)
            msg = (f"Ang {item} naa sa:\n" if ceb else f"{item} is listed at:\n") + lines
        return {"result": "text", "message": msg}

    if not item:
        if (PRICE_RE.search(text) or QTY_RE.search(text) or TIME_RE.search(text)) and not generic:
            return {"result": "text", "message": _ask(ceb)}
        return None

    if OTHER_RE.search(text):
        others = [r for r in _rows(item) if r["center_id"] != last_center]
        if not others:
            msg = ("Wala nay laing center sa among rekord." if ceb else "There is no other health center in our records.")
        else:
            msg = "\n".join(_line(r, ceb) for r in others)
        reply = {"result": "text", "message": msg}
        if len(others) == 1:
            reply["_center"] = others[0]["center_id"]
        return reply

    if PRICE_RE.search(text) and not generic:
        msg = (f"Wala pa natala ang presyo sa {item} sa sistema. Pangutana sa health center." if ceb
               else f"Prices are not recorded in our system, so I can't tell you the price of {item}. Please ask the health center.")
        return {"result": "text", "message": msg}

    if QTY_RE.search(text) and not generic:
        msg = (f"Wala pa natala ang eksaktong gidaghanon sa {item} sa sistema." if ceb
               else f"The current quantity of {item} is not recorded in our database.")
        return {"result": "text", "message": msg}

    if TIME_RE.search(text) or (STILL_RE.search(text) and not generic and ctx.get("last_intent") == "followup"):
        here = [r for r in _rows(item) if r["center_id"] == last_center]
        if not here:
            return {"result": "text", "message": (f"Walay rekord sa {item} niini nga center." if ceb
                    else f"There is no record of {item} at this center.")}
        return {"result": "text", "message": _line(here[0], ceb)}
    return None
