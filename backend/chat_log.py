from pathlib import Path
import json
from datetime import datetime, timezone
from database import get_connection

def log_turn(user_key, lang, question, reply):
    try:
        c = get_connection()
        c.execute(
            "CREATE TABLE IF NOT EXISTS chat_turns (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT, user_key TEXT, lang TEXT, question TEXT, reply TEXT)"
        )
        c.execute(
            "INSERT INTO chat_turns (created_at, user_key, lang, question, reply) VALUES (?,?,?,?,?)",
            (datetime.now(timezone.utc).isoformat(), user_key or "anon", lang, question,
             json.dumps(reply, ensure_ascii=False)[:4000]),
        )
        c.commit()
        c.close()
    except Exception as e:
        print("[chat_turns] log failed:", e)
