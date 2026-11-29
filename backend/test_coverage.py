from database import get_connection
from symptoms import symptom_reply, SYMPTOMS
from product_tags import TAGS

PROBES = {
    "cough": "may ubo ko", "fever": "hilanat", "colds": "sipon", "pain": "sakit",
    "diarrhea": "pagkalibang", "allergy": "alerdyi", "asthma": "hangno",
    "blood_pressure": "presyon", "diabetes": "diabetes", "anemia": "anemia",
    "infection": "impeksyon", "vitamin": "bitamina", "vaccine": "bakuna",
}

conn = get_connection()
names = [r["name"] for r in conn.execute("SELECT DISTINCT name FROM items WHERE is_active = 1 ORDER BY name").fetchall()]
conn.close()

covered = {n: [] for n in names}
for key, probe in PROBES.items():
    reply = symptom_reply(probe, "en", 1)
    if reply and reply.get("result") == "symptom":
        for item in reply["items"]:
            if item["name"] in covered:
                covered[item["name"]].append(key)

fails = 0
for n in names:
    ok = bool(covered[n]) and n in TAGS
    fails += (not ok)
    print("PASS" if ok else "FAIL", f"{n:24}", "->", ", ".join(covered[n]) if covered[n] else "NOT COVERED")
print(f"\n{len(names) - fails} of {len(names)} products covered by a symptom or category")