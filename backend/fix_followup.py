from pathlib import Path
if "_names_item" in Path("followup.py").read_text(encoding="utf-8-sig"):
    raise SystemExit("Already patched, nothing changed")
import re, shutil, time

stamp = time.strftime("%Y%m%d-%H%M%S")

def patch(name, edits):
    text = Path(name).read_text(encoding="utf-8-sig")
    for old, new in edits:
        if not re.search(old, text, re.M):
            raise SystemExit(f"{name}: anchor not found, nothing changed")
        text = re.sub(old, new, text, count=1, flags=re.M)
    return name, text

f = patch("followup.py", [
    (r"^def followup_reply\(", lambda m: '''def _names_item(text):
    conn = get_connection()
    rows = conn.execute("SELECT DISTINCT name FROM items WHERE is_active = 1").fetchall()
    conn.close()
    return any(re.search(r"\\b" + re.escape(r["name"].split()[0]) + r"\\b", text, re.I) for r in rows)

def followup_reply('''),
    (r"^    item = ctx\.get\(\"last_item\"\)\n", lambda m: '''    if _names_item(text):
        return None
''' + m.group(0)),
    (r"^        return \{\"result\": \"text\", \"message\": msg\}\n(?=\n    if PRICE_RE)", lambda m: '''        reply = {"result": "text", "message": msg}
        if len(others) == 1:
            reply["_center"] = others[0]["center_id"]
        return reply
'''),
])

g = patch("main.py", [
    (r"^    if fr:\n        return fr\n", lambda m: '''    if fr:
        new_center = fr.pop("_center", None)
        if new_center:
            save_context(key, last_item=ctx.get("last_item"), last_center=new_center,
                         last_intent=ctx.get("last_intent"))
        return fr
'''),
])

for name, text in (f, g):
    shutil.copy(name, f"_backup_{stamp}_{name}")
    Path(name).write_text(text, encoding="utf-8")
print("patched")

name, text = "main.py", Path("main.py").read_text(encoding="utf-8")
text = text.replace("    refusal = scope_check(message, lang)\n",
    "    ctx_now = load_context(user_key(x_auth_token, x_anon_id))\n"
    "    from followup import followup_reply\n"
    "    is_followup = ctx_now.get(\"last_item\") and followup_reply(message, lang, ctx_now, center)\n"
    "    refusal = None if is_followup else scope_check(message, lang)\n", 1)
Path(name).write_text(text, encoding="utf-8")
print("scope check: follow-ups allowed")
