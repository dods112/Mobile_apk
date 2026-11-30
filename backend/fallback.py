import re
import time
from collections import defaultdict

from database import get_connection
from llm_client import available, write_reply

DAILY_LIMIT = 40
_calls = defaultdict(list)


def _allowed(key):
    now = time.time()
    _calls[key] = [t for t in _calls[key] if now - t < 86400]
    if len(_calls[key]) >= DAILY_LIMIT:
        return False
    _calls[key].append(now)
    return True


def _center_facts(center_id):
    conn = get_connection()
    rows = conn.execute(
        """SELECT i.name, i.category, i.description, i.description_en, s.status, s.last_confirmed_at
           FROM items i
           LEFT JOIN stock_status s ON s.id = (
               SELECT id FROM stock_status WHERE item_id = i.id
               ORDER BY status_changed_at DESC, id DESC LIMIT 1)
           WHERE i.health_center_id = ? AND i.is_active = 1""",
        (center_id,),
    ).fetchall()
    conn.close()
    return [
        {
            "name": r["name"],
            "type": r["category"] or "medicine",
            "status": r["status"] or "no record",
            "last_confirmed": r["last_confirmed_at"] or "",
            "description": r["description_en"] or r["description"] or "",
        }
        for r in rows
    ]


def _names_ok(text, names):
    # Any capitalized product-like word the model mentions must exist in the database
    known = {n.lower() for n in names}
    for name in re.findall(r"\b[A-Z][A-Za-z0-9]+(?: [A-Z][A-Za-z0-9]+)*", text):
        if len(name) > 3 and name.lower() not in known and not any(name.lower() in k for k in known):
            if name.lower() in {"capsule", "tandag", "health", "center", "english", "bisaya"}:
                continue
            return False
    return True


def llm_reply(message, lang, center_id, user_key):
    if not available() or not _allowed(user_key):
        return None
    products = _center_facts(center_id)
    text = write_reply(message, {"products": products}, lang)
    if not text or not _names_ok(text, [p["name"] for p in products]):
        return None
    return text

def humanize(message, lang, cid, key, reply):
    # The model rewrites on-topic replies in natural wording, using only the facts the rules produced.
    if not isinstance(reply, dict) or not available():
        return reply
    if "availability" in reply:
        facts = reply
    elif reply.get("result") == "text" and reply.get("message") and "?" not in reply["message"]:
        facts = reply["message"]
    else:
        return reply
    if not _allowed(key):
        return reply
    products = _center_facts(cid)
    text = write_reply(message, {"reply_facts": facts, "products": products}, lang)
    if not text or not _names_ok(text, [p["name"] for p in products]):
        return reply
    return {"result": "text", "message": text}