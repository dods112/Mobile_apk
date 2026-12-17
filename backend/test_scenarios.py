from answers import bank_detect

# (message, expected intent). Medicines and centers come from the database, not from this file.
CASES = [
    ("naa pa moy paracetamol", "medicine_availability"),
    ("pila pa kabuok ang paracetamol", "medicine_availability"),
    ("unsay mga tambal nga available karon", "medicine_search"),
    ("what medicines are running low", "medicine_search"),
    ("naa moy bakuna karon", "vaccine_availability"),
    ("what vaccines are offered here", "vaccine_availability"),
    ("unsa oras mag-abli ang health center", "clinic_hours"),
    ("are you open on weekends", "clinic_hours"),
    ("naa bay doktor karon", "health_services"),
    ("what services do you offer", "health_services"),
    ("asa ang pinakaduol nga health center", "find_health_center"),
    ("where is the nearest health center", "find_health_center"),
    ("daghang salamat", "thanks"),
    ("maayong buntag", "greeting"),
]

ok = 0
for text, want in CASES:
    d = bank_detect(text, 1, {}) or {}
    got = d.get("intent")
    good = got == want
    ok += good
    print("PASS" if good else "FAIL", f"{text!r:45}", "->", got, "(want", want + ")")
print(f"\n{ok} of {len(CASES)} passed")