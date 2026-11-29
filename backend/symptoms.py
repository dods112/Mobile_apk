import re

from product_tags import TAGS

SYMPTOMS = {
    "cough": {"ask": r"\b(ubo|cough|coughing|sakit sa ubo|naay ubo|ubohan|labad sa ubo|ubo akong|masakit ang ubo)\b", "tags": ["cough"]},
    "fever": {"ask": r"\b(hilanat|lagnat|fever|init|nilagnat|mainit ang lawas|mainit akong lawas|init ko)\b", "tags": ["fever"]},
    "colds": {"ask": r"\b(sipon|sip on|sip-on|colds|cold|trangkaso|flu|hilak|hapdos sa ilong|sipon akong)\b", "tags": ["colds"]},
    "pain": {"ask": r"\b(lubot|tiyan|tiil|kamot|sakit|kasakit|pain|masakit|labad|headache|sakit sa ulo|sakit akong ulo|masakit ang ulo|sakit sa tiyan|sakit sa lawas|sakit akong tiyan)\b", "tags": ["pain", "inflammation"]},
    "diarrhea": {"ask": r"\b(kalibanga|kalibang|kalibangan|libang|diareah|diarea|diarrhoea|dyarya|pagkalibang|gi kalibanga|kalibanga ko|tae|pagkalibang|libang|diarrhea|diarrhoea|dehydration|dehydrated)\b", "tags": ["diarrhea", "dehydration"]},
    "allergy": {"ask": r"\b(alerdyi|allergy|allergic|pangati|itchy|itching)\b", "tags": ["allergy", "itching"]},
    "asthma": {"ask": r"\b(hangno|asthma|kalisod sa pagginhawa|nagginhawa|breathing)\b", "tags": ["asthma", "breathing"]},
    "blood_pressure": {"ask": r"\b(hypertension|presyon|taas nga presyon|blood pressure|high blood)\b", "tags": ["blood pressure"]},
    "diabetes": {"ask": r"\b(diabetes|diabetic|asukal|sugar sa dugo)\b", "tags": ["diabetes"]},
    "anemia": {"ask": r"\b(anemia|anemic|kulang sa dugo|kulang ko sa dugo|pagkapoy|luya)\b", "tags": ["anemia", "iron"]},
    "infection": {"ask": r"\b(impeksyon|infection|bacterial|antibiotic|antibiotics)\b", "tags": ["infection", "bacterial"]},
    "vitamin": {"ask": r"\b(bitamina|vitamin|vitamina|resistensya|immune)\b", "tags": ["vitamin", "immune"]},
    "vaccine": {"ask": r"\b(bakuna|bakunahan|vaccine|vaccines|immunization|immunisasyon|tetanus|hepatitis|tb|tuberculosis)\b", "tags": ["vaccine"]},
}
SAFETY = {
    "en": "I cannot advise on treatment or dosage. These are the products this center lists for that. Please ask a health worker or doctor before taking any medicine.",
    "ceb": "Dili ko makatambag bahin sa pagtambal o dosage. Kini ang mga produkto nga gilista sa center para niini. Palihug pangutana sa health worker o doktor sa dili pa nimo inom ang bisan unsa nga tambal.",
}
NOT_FOUND = {
    "en": "I cannot advise on treatment. This center has no listed product for that. Please visit the health center or ask a doctor.",
    "ceb": "Dili ko makatambag bahin sa pagtambal. Walay gilista nga produkto sa center para niini. Palihug moadto sa health center o pangutana sa doktor.",
}
INTRO = {"en": "For {symptom}, this center lists:", "ceb": "Para sa {symptom}, gilista sa center:"}


def detect_symptom(message):
    text = (message or "").lower()
    for key, rule in SYMPTOMS.items():
        if re.search(rule["ask"], text):
            return key
    return None


def product_matches(name, description, tags):
    # Explicit tags first, then the description as a fallback for new products
    own = TAGS.get(name, [])
    if any(t in own for t in tags):
        return True
    desc = (description or "").lower()
    return any(t in desc for t in tags) and not own


def symptom_reply(message, lang, center_id):
    key = detect_symptom(message)
    if not key:
        return None
    from database import get_connection
    tags = SYMPTOMS[key]["tags"]
    conn = get_connection()
    rows = conn.execute(
        """SELECT i.name, i.description, i.description_en, s.status
           FROM items i
           LEFT JOIN stock_status s ON s.id = (
               SELECT id FROM stock_status WHERE item_id = i.id
               ORDER BY status_changed_at DESC, id DESC LIMIT 1)
           WHERE i.health_center_id = ? AND i.is_active = 1
           ORDER BY i.name""",
        (center_id,),
    ).fetchall()
    conn.close()
    matches = [r for r in rows if product_matches(r["name"], r["description"], tags)]
    lk = "ceb" if lang == "ceb" else "en"
    if not matches:
        return {"result": "text", "message": NOT_FOUND[lk]}
    return {
        "result": "symptom",
        "intro": INTRO[lk].format(symptom=key.replace("_", " ")),
        "items": [
            {
                "name": r["name"],
                "status": r["status"],
                "description": (r["description_en"] if lk == "en" and r["description_en"] else r["description"]) or "",
            }
            for r in matches
        ],
        "safety": SAFETY[lk],
    }