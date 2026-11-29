import os
import json
import urllib.request

API_KEY = os.getenv("LLM_API_KEY", "").strip()
MODEL = os.getenv("LLM_MODEL", "gemini-2.5-flash")
URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"

SYSTEM = (
    "You are Capsule AI, a friendly assistant for Tandag City health centers. "
    "You help residents with medicine and vaccine availability, health center hours, services, and referrals ONLY. "
    "Use ONLY the facts in the FACTS block. Never invent stock, hours, prices, phone numbers, or centers. "
    "If the FACTS do not answer the question, say you have no reliable record and suggest calling the health center. "
    "If the question is about anything else, politely say you can only help with this health center information. "
    "Never give dosage, diagnosis, or medical advice; suggest a doctor or pharmacist for those. "
    "Reply in the same language the resident uses (English, Filipino, or Bisaya). "
    "Keep it warm, natural, and to two or three short sentences. Do not use bullet points."
)


def available():
    return bool(API_KEY)


def write_reply(question, facts, lang="en"):
    if not API_KEY:
        return None
    payload = {
        "systemInstruction": {"parts": [{"text": SYSTEM}]},
        "contents": [{
            "role": "user",
            "parts": [{"text": f"Resident language: {lang}\nQuestion: {question}\nFACTS: {json.dumps(facts, ensure_ascii=False)}"}],
        }],
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 220},
    }
    req = urllib.request.Request(
        URL.format(model=MODEL, key=API_KEY),
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        return body["candidates"][0]["content"]["parts"][0]["text"].strip()
    except Exception:
        return None