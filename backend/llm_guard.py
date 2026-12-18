import re

from database import get_connection

ON_TOPIC = re.compile(
    r"\b(tambal|gamot|medicine|medicines|medisina|vaccine|vaccines|bakuna|stock|available|avail|naa|wala|"
    r"health center|center|centro|sentro|clinic|oras|hours|open|bukas|sarado|sirado|serbisyo|services|"
    r"referral|kuha|palit|asa|saan|where|nearest|pinakaduol|duol|distance|layo|direction|tawag|call|"
    r"unsa|unsay|nang|ang|sa|ors|mana|pila|ilang|makuha|kaila|amox|tanan|list|lista)\b",
    re.IGNORECASE,
)
MEDICAL = re.compile(
    r"\b(what should i take|what do i take|unsa angay tumaron|dosage|dose|ilang mg|pila ka mg|how many tablet|diagnos\w*|unsa ang sakit|what disease|"
    r"prescri\w*|reseta|buntis|pregnant|makadaot|side effect|allergy|allergic)\b",
    re.IGNORECASE,
)
IDENTITY = re.compile(
    r"\b(unsa ka|unsa man ka|what is this|what are you|who are you|who made|kinsa ang naghimo|"
    r"what can you do|unsa ang mahimo|how do you work|ikaw ba)\b",
    re.IGNORECASE,
)
IDENTITY_REPLY = {
    "en": "I am Capsule AI, a health-center information assistant for Tandag City. I can tell you if a medicine or vaccine is available at a health center, when a center is open, its services, and nearby referrals. Ask me something like \"is amoxicillin available?\"",
    "ceb": "Ako si Capsule AI, usa ka assistant nga nagtambag bahin sa health center sa Tandag City. Mahimo ko nga isulti kung naa ang tambal o bakuna sa center, kung bukas ang center, serbisyo niini, ug referral sa duol nga center. Pangutana ko, pananglitan: \"naa ba ang amoxicillin?\"",
}
REFUSE_OFFTOPIC = {
    "en": "I can only help with medicine and vaccine availability, health center hours, services, and referrals in Tandag City. Do you want to check one of those?",
    "ceb": "Mahimo ko nga motabang lang sa availability sa tambal ug bakuna, oras sa health center, serbisyo, ug referral sa Tandag City. Gusto ba nimo tan-awon ang usa niini?",
}
REFUSE_MEDICAL = {
    "en": "I cannot advise on dosage, diagnosis, or whether a medicine suits you. Please ask a doctor or pharmacist. I can tell you if a medicine is listed as available at a health center.",
    "ceb": "Dili ko makatambag bahin sa dosage, diagnosis, o kung angay ba kanimo ang tambal. Palihug pangutana sa doktor o pharmacist. Mahimo ko nga itug-an kung naa sa health center ang tambal.",
}


def _item_words():
    # Every medicine name and alias in the database counts as on-topic
    conn = get_connection()
    rows = conn.execute(
        "SELECT i.name, a.alias FROM items i LEFT JOIN item_aliases a ON a.item_id = i.id WHERE i.is_active = 1"
    ).fetchall()
    conn.close()
    words = set()
    for r in rows:
        for label in (r["name"], r["alias"]):
            if label:
                words.update(re.findall(r"[a-z0-9]+", label.lower()))
    return {w for w in words if len(w) >= 3}


SYMPTOM_WORDS = re.compile(
    r"\b(kalibanga|kalibang|diareah|diarea|diarrhea|diarrhoea|labad|masakit|sakit|ulo|tiyan|lawas|ubo|sipon|hilanat|init|lagnat|fever|cough|headache|"
    r"pain|dugo|luya|hilak|hapdos|mainit|kulang|pagkalibang|libang|hangno|hinga|presyon|asukal|"
    r"diabetes|impeksyon|bakuna|bitamina)\b",
    re.IGNORECASE,
)

GREETING = re.compile(r"^\s*(hi|hello|hey|hi there|hello there|kumusta|musta|maayong (adlaw|buntag|hapon|gabii)|good (morning|afternoon|evening|day)|salamat|thank you|thanks)\b", re.IGNORECASE)
GREET_REPLY = {
    "en": "Hi! I can help you check medicine and vaccine availability, health center hours, and services. What do you need?",
    "ceb": "Maayong adlaw! Makatabang ko sa availability sa tambal ug bakuna, oras sa health center, ug serbisyo. Unsa ang imong kinahanglan?",
}

YES_RE = re.compile(r"^\s*(yes|yeah|yep|oo|sige|ok|okay|sure)\b", re.IGNORECASE)
TOPICS_REPLY = {
    "en": "Sure. You can ask me about medicine availability, what a medicine is for, symptoms, health center hours, services, or the nearest center. Which one?",
    "ceb": "Sige. Makapangutana ka bahin sa availability sa tambal, unsa ang gamit sa tambal, sintomas, oras sa health center, serbisyo, o pinakaduol nga center. Asa nimo gusto magsugod?",
}

DOSAGE_RE = re.compile(
    r"\b(how many mg|how much mg|pila ka mg|ilang mg|mg ang|dosage|dose|dosis|pila ka tablet|ilang tablet|"
    r"pila ka piraso|unsa nga dosage|unsaon pag-inom|unsaon paginom|how to take|how many tablets|"
    r"how much should|how much paracetamol should|pila ang imnon|pila ka beses|how often|"
    r"ihatag sa bata|para sa bata.*mg|for a \d+.?year|\d+.?year.?old|\d+ year old|kg\b|"
    r"ilang beses|safe ba.*pregnan|buntis.*tambal|pregnan\w*|prescri\w*|reseta)\b",
    re.IGNORECASE,
)
REFUSE_DOSAGE = {
    "en": "I can help you check medicine availability, but I cannot provide medication dosages or treatment instructions. Please consult a qualified healthcare professional or your nearest health center for safe guidance.",
    "ceb": "Makatabang ko sa pag-check sa availability sa tambal, pero dili ko makahatag og dosage o instruksyon sa pagtambal. Palihug pangutana sa usa ka kwalipikado nga healthcare professional o sa pinakaduol nga health center.",
}


SCHEDULE_RE = re.compile(r"\b(schedule|iskedyul|kanus-a ang sunod|next (bcg|vaccine|dose)|sunod nga bakuna|when is the next)\b", re.IGNORECASE)
REFUSE_SCHEDULE = {
    "en": "Vaccination schedules are not recorded in our system yet. I can show you whether the vaccine is available, but please call the health center for the next schedule.",
    "ceb": "Wala pa natala sa sistema ang iskedyul sa bakuna. Makatabang ko sa availability sa bakuna, pero palihug tawag sa health center para sa sunod nga iskedyul.",
}


RUDE_RE = re.compile(r"\b(stupid|dumb|idiot|useless|bobo|buang|ulol|hayop|tanga|yawa)\b|you are (so )?(dumb|stupid|useless)|yo are (so )?dumb", re.IGNORECASE)
RUDE_REPLY = {
    "en": "Sorry about that. I am still learning. Tell me what you need: medicine, vaccines, hours, or the nearest center.",
    "ceb": "Pasensya. Nagkat-on pa ko. Sultihi ko unsa ang imong kinahanglan: tambal, bakuna, oras, o pinakaduol nga center.",
}


EXTRA_ON = re.compile(r"\b(location|lokasyon|address|directions?|status|both|dalawa|losartan|map|where is|nasaan)\b", re.IGNORECASE)


def check(message, lang="en"):
    """Returns None to let the message through, a refusal, or an identity reply prefixed with __identity__."""
    text = (message or "").strip()
    if SCHEDULE_RE.search(text):
        return "__identity__" + REFUSE_SCHEDULE["ceb" if lang == "ceb" else "en"]
    ceb = lang == "ceb"
    if RUDE_RE.search(text):
        return "__identity__" + RUDE_REPLY["ceb" if ceb else "en"]
    if DOSAGE_RE.search(text):
        return REFUSE_DOSAGE["ceb" if lang == "ceb" else "en"]
    ceb = lang == "ceb"
    if re.search(r"^\s*(i want|i need|want|need|gusto|kinahanglan)?\s*(meds|med|medicine|medicines|tambal|gamot)\s*[?.!]*$", text, re.IGNORECASE):
        return None
    if GREETING.search(text) and not re.search(r"\b(meds?|medicines?|medicine|tambal|gamot|available|avail|stock|naa|bakuna|vaccines?|services?|serbisyo|hours|oras|open|bukas|center|doctor|doktor)\b", text, re.IGNORECASE):
        return "__identity__" + GREET_REPLY["ceb" if ceb else "en"]
    if YES_RE.search(text) and len(text.split()) <= 3:
        return "__identity__" + TOPICS_REPLY["ceb" if ceb else "en"]
    if IDENTITY.search(text):
        return "__identity__" + IDENTITY_REPLY["ceb" if ceb else "en"]
    if SYMPTOM_WORDS.search(text):
        return None
    if MEDICAL.search(text):
        return REFUSE_MEDICAL["ceb" if ceb else "en"]
    if ON_TOPIC.search(text) or EXTRA_ON.search(text):
        return None
    lowered = set(re.findall(r"[a-z0-9]+", text.lower()))
    if lowered & _item_words():
        return None
    return REFUSE_OFFTOPIC["ceb" if ceb else "en"]