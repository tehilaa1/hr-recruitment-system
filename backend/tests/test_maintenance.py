"""Office maintenance module: public report link (no login) + admin screens.

Runs the real app on the in-memory Firestore; a bearer token "tok:<email>"
verifies as that email (same stub as test_tenant_isolation.py).

Run:  cd backend && python -m pytest tests/test_maintenance.py
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastapi.testclient import TestClient  # noqa: E402

from app.dependencies import get_firestore_service, get_name_translator  # noqa: E402
from app.main import app  # noqa: E402
from app.models.maintenance import ISSUE_STATUSES, OFFICES, clean_text  # noqa: E402
from app.routers import maintenance as maintenance_router  # noqa: E402
from app.services import auth_service  # noqa: E402
from app.services.maintenance_icons import ALLOWED_ICONS, DEFAULT_CATALOG, suggest_icon  # noqa: E402
from fake_firestore import fake_service  # noqa: E402

A, B = "tenant-a", "tenant-b"
FRONTEND_SRC = BACKEND_DIR.parent / "frontend" / "src"
MAINT_COLLECTIONS = {"maintenance_config", "maintenance_links", "maintenance_catalog",
                     "maintenance_shopping", "maintenance_issues", "maintenance_photos"}


def _verify(token: str) -> dict:
    if not token.startswith("tok:"):
        raise auth_service.InvalidTokenError("bad token")
    return {"uid": f"uid-{token[4:]}", "email": token[4:]}


class World:
    def __init__(self):
        self.fake, self.db = fake_service()
        app.dependency_overrides.clear()
        app.dependency_overrides[get_firestore_service] = lambda: self.db
        # Never the real Gemini: a fake that records its calls (set .translate to change behaviour)
        self.translated: list[list[str]] = []
        self.translate = lambda names: [f"EN:{n}" for n in names]

        def translator(names):
            self.translated.append(list(names))
            return self.translate(names)

        app.dependency_overrides[get_name_translator] = lambda: translator
        auth_service.verify_id_token = _verify
        for lim in maintenance_router.limiters().values():
            lim.reset()
        for email, tenant in (("admin@a.com", A), ("editor@a.com", A), ("admin@b.com", B)):
            role = "editor" if email.startswith("editor") else "admin"
            self.db.set_user(email, {"role": role, "uid": f"uid-{email}", "tenant_id": tenant})
        self.public = TestClient(app)  # no Authorization header at all

    def client(self, email: str) -> TestClient:
        return TestClient(app, headers={"Authorization": f"Bearer tok:{email}"})

    def token(self, email="admin@a.com") -> str:
        return self.client(email).get("/api/maintenance/link").json()["token"]

    def catalog(self, token):
        return self.public.get(f"/api/public/maintenance/{token}").json()

    def submit(self, token, items, office="big", name="רחל", **extra):
        return self.public.post(f"/api/public/maintenance/{token}/reports",
                                json={"reporter_name": name, "office": office, "items": items, **extra})


def _supply_id(cat, name):
    return next(i["id"] for i in cat["supplies"] if i["name"] == name)


# ------------------------------------------------------------------ #
# Public link: access                                                  #
# ------------------------------------------------------------------ #


def test_public_link_needs_valid_token_and_no_login():
    w = World()
    token = w.token()
    cat = w.catalog(token)
    assert set(cat) == {"offices", "supplies", "issues"}
    assert cat["offices"] == OFFICES
    assert len(cat["supplies"]) + len(cat["issues"]) == len(DEFAULT_CATALOG)
    # Only id/name/name_en/icon of each button leave the server
    assert all(set(i) == {"id", "name", "name_en", "icon"} for i in cat["supplies"] + cat["issues"])
    for bad in ("x", "a" * 32, "..%2F..%2Fusers", token[:-1] + ("A" if token[-1] != "A" else "B")):
        assert w.public.get(f"/api/public/maintenance/{bad}").status_code == 404
        assert w.submit(bad, [{"kind": "supply", "name": "קפה"}]).status_code == 404


def test_admin_endpoints_require_login():
    w = World()
    for method, url in (("get", "/api/maintenance/link"), ("post", "/api/maintenance/link/rotate"),
                        ("get", "/api/maintenance/catalog"), ("get", "/api/maintenance/shopping"),
                        ("get", "/api/maintenance/issues"), ("get", "/api/maintenance/icon-library"),
                        ("post", "/api/maintenance/shopping/purchase-all")):
        assert getattr(w.public, method)(url).status_code == 401, url


def test_public_router_never_gets_the_full_database():
    """Isolation by construction: the public endpoints only receive MaintenanceStore."""
    import inspect

    src = inspect.getsource(maintenance_router)
    assert "FirestoreService" not in src and "get_firestore_service" not in src
    store_src = (BACKEND_DIR / "app/services/maintenance_store.py").read_text(encoding="utf-8")
    used = set(re.findall(r'collection\((?:self\.)?([A-Z_]+|"[^"]+")\)', store_src))
    assert used <= {"CONFIG", "LINKS", "CATALOG", "SHOPPING", "ISSUES", "PHOTOS", "name"}, used


def test_public_writes_touch_only_maintenance_collections():
    w = World()
    token = w.token()
    before = {p: v for p, v in w.fake.store.items() if p[0] not in MAINT_COLLECTIONS}
    cat = w.catalog(token)
    assert w.submit(token, [{"kind": "supply", "catalog_id": _supply_id(cat, "חלב")},
                            {"kind": "issue", "name": "דלת תקועה", "note": "בכניסה"}]).status_code == 201
    after = {p: v for p, v in w.fake.store.items() if p[0] not in MAINT_COLLECTIONS}
    assert before == after


def test_rotating_the_link_revokes_the_old_one():
    w = World()
    old = w.token()
    assert w.client("editor@a.com").get("/api/maintenance/link").json()["token"] == old
    new = w.client("admin@a.com").post("/api/maintenance/link/rotate").json()["token"]
    assert new != old
    assert w.public.get(f"/api/public/maintenance/{old}").status_code == 404
    assert w.public.get(f"/api/public/maintenance/{new}").status_code == 200
    assert w.token() == new


def test_workspaces_are_isolated():
    w = World()
    ta, tb = w.token("admin@a.com"), w.token("admin@b.com")
    assert ta != tb
    cat_a = w.catalog(ta)
    w.submit(ta, [{"kind": "supply", "catalog_id": _supply_id(cat_a, "קפה")},
                  {"kind": "issue", "name": "נזילה"}])
    # B's link can't use A's catalog ids
    assert w.submit(tb, [{"kind": "supply", "catalog_id": _supply_id(cat_a, "חלב")}]).status_code == 422
    b = w.client("admin@b.com")
    assert b.get("/api/maintenance/shopping").json() == []
    assert b.get("/api/maintenance/issues").json() == []
    entry = w.client("admin@a.com").get("/api/maintenance/shopping").json()[0]
    issue = w.client("admin@a.com").get("/api/maintenance/issues").json()[0]
    assert b.post(f"/api/maintenance/shopping/{entry['id']}/purchased").status_code == 404
    assert b.patch(f"/api/maintenance/issues/{issue['id']}", json={"status": "טופל"}).status_code == 404
    assert b.patch(f"/api/maintenance/catalog/{_supply_id(cat_a, 'חלב')}", json={"active": False}).status_code == 404
    assert b.post("/api/maintenance/shopping/purchase-all").json() == {"cleared": 0}
    assert len(w.client("admin@a.com").get("/api/maintenance/shopping").json()) == 1


# ------------------------------------------------------------------ #
# Public link: validation & sanitization                               #
# ------------------------------------------------------------------ #


def test_report_validation():
    w = World()
    token = w.token()
    ok = [{"kind": "supply", "name": "קפה"}]
    assert w.submit(token, ok).status_code == 201
    assert w.submit(token, ok, office="medium").status_code == 422
    assert w.submit(token, ok, name="").status_code == 422
    assert w.submit(token, ok, name="<b></b>").status_code == 422          # nothing left after cleaning
    assert w.submit(token, ok, name="א" * 41).status_code == 422
    assert w.submit(token, []).status_code == 422
    assert w.submit(token, ok * 21).status_code == 422
    assert w.submit(token, [{"kind": "supply"}]).status_code == 422          # no item at all
    assert w.submit(token, [{"kind": "food", "name": "x"}]).status_code == 422
    assert w.submit(token, [{"kind": "supply", "name": "x" * 151}]).status_code == 422
    assert w.submit(token, [{"kind": "supply", "name": "x", "note": "y" * 151}]).status_code == 422
    assert w.submit(token, [{"kind": "supply", "catalog_id": "../users/x"}]).status_code == 422
    # Unknown fields are rejected, at both levels
    assert w.submit(token, ok, owner_id="tenant-b").status_code == 422
    assert w.submit(token, [{"kind": "supply", "name": "x", "icon": "💣"}]).status_code == 422


def test_text_is_stored_as_clean_plain_text():
    assert clean_text("<script>alert(1)</script>חלב") == "alert(1) חלב"
    assert clean_text("  שתי\n\nשורות\t ") == "שתי שורות"
    assert clean_text("a‮b​c\x00d") == "abcd"           # bidi override, zero-width, NUL
    assert clean_text('"><img src=x onerror=alert(1)>') == '"'
    w = World()
    token = w.token()
    w.submit(token, [{"kind": "supply", "name": "<i>קפה</i> שחור", "note": "<a href=x>עלית</a>"}],
             name="<b>דנה</b>")
    entry = w.client("admin@a.com").get("/api/maintenance/shopping").json()[0]
    assert entry["name"] == "קפה שחור"
    assert entry["notes"][0]["text"] == "עלית" and entry["reporters"] == ["דנה"]


def test_catalog_item_name_and_icon_come_from_the_server():
    w = World()
    token = w.token()
    milk = _supply_id(w.catalog(token), "חלב")
    w.submit(token, [{"kind": "supply", "catalog_id": milk, "name": "פריט מזויף"}])
    entry = w.client("admin@a.com").get("/api/maintenance/shopping").json()[0]
    assert entry["name"] == "חלב" and entry["icon"] == "🥛" and not entry["is_custom"]
    # Hidden catalog items can't be reported through the link anymore
    w.client("admin@a.com").patch(f"/api/maintenance/catalog/{milk}", json={"active": False})
    assert all(i["id"] != milk for i in w.catalog(token)["supplies"])
    assert w.submit(token, [{"kind": "supply", "catalog_id": milk}]).status_code == 422


def test_honeypot_stores_nothing():
    w = World()
    token = w.token()
    r = w.submit(token, [{"kind": "supply", "name": "ספאם"}], website="http://spam")
    assert r.status_code == 201
    assert w.client("admin@a.com").get("/api/maintenance/shopping").json() == []


# ------------------------------------------------------------------ #
# Rate limiting                                                         #
# ------------------------------------------------------------------ #


def test_submissions_are_rate_limited_per_ip():
    w = World()
    token = w.token()
    limit = maintenance_router.limiters()["submit_ip"].limit
    codes = [w.submit(token, [{"kind": "supply", "name": f"פריט {i}"}]).status_code for i in range(limit + 2)]
    assert codes[:limit] == [201] * limit and codes[limit:] == [429, 429]
    # Another IP (behind the trusted proxy) is not affected
    r = w.public.post(f"/api/public/maintenance/{token}/reports", headers={"X-Forwarded-For": "9.9.9.9"},
                      json={"reporter_name": "x", "office": "big", "items": [{"kind": "supply", "name": "y"}]})
    assert r.status_code == 201


def test_spoofed_forwarded_for_does_not_bypass_the_limit():
    from app.services.rate_limit import client_ip

    class Req:
        def __init__(self, xff):
            self.headers = {"x-forwarded-for": xff}
            self.client = None

    # The client prepends a fake address; the proxy appends the real one
    assert client_ip(Req("1.1.1.1, 5.5.5.5")) == "5.5.5.5"
    assert client_ip(Req("2.2.2.2, 5.5.5.5")) == "5.5.5.5"


def test_views_are_rate_limited():
    w = World()
    token = w.token()
    limit = maintenance_router.limiters()["view"].limit
    codes = [w.public.get(f"/api/public/maintenance/{token}").status_code for _ in range(limit + 1)]
    assert codes[-1] == 429 and codes[:-1] == [200] * limit


# ------------------------------------------------------------------ #
# Shopping list: merging, purchasing, catalog promotion                #
# ------------------------------------------------------------------ #


def test_reports_of_the_same_item_and_office_are_merged():
    w = World()
    token = w.token()
    milk = _supply_id(w.catalog(token), "חלב")
    w.submit(token, [{"kind": "supply", "catalog_id": milk, "note": "3% שומן"}], name="רחל")
    w.submit(token, [{"kind": "supply", "catalog_id": milk}], name="לאה")
    w.submit(token, [{"kind": "supply", "name": "  חלב "}], name="רחל")       # free text = same item
    w.submit(token, [{"kind": "supply", "catalog_id": milk}], office="small", name="שרה")
    w.submit(token, [{"kind": "supply", "name": "קפסולות"}, {"kind": "supply", "name": "קפסולות"}])
    shopping = w.client("admin@a.com").get("/api/maintenance/shopping").json()
    big_milk = [e for e in shopping if e["name"] == "חלב" and e["office"] == "big"]
    assert len(big_milk) == 1
    assert big_milk[0]["count"] == 3 and big_milk[0]["reporters"] == ["רחל", "לאה"]
    assert [n["text"] for n in big_milk[0]["notes"]] == ["3% שומן"]
    assert [e["count"] for e in shopping if e["name"] == "חלב" and e["office"] == "small"] == [1]
    caps = [e for e in shopping if e["name"] == "קפסולות"]
    assert len(caps) == 1 and caps[0]["count"] == 2 and caps[0]["is_custom"] and caps[0]["icon"] == "☕"


def test_purchasing_clears_the_item_and_starts_a_new_round():
    w = World()
    token = w.token()
    admin = w.client("admin@a.com")
    w.submit(token, [{"kind": "supply", "name": "סוכר"}], office="big")
    w.submit(token, [{"kind": "supply", "name": "מלח"}], office="small")
    w.submit(token, [{"kind": "supply", "name": "שמן"}], office="small")
    entry = next(e for e in admin.get("/api/maintenance/shopping").json() if e["name"] == "סוכר")
    assert admin.post(f"/api/maintenance/shopping/{entry['id']}/purchased").status_code == 204
    assert admin.post(f"/api/maintenance/shopping/{entry['id']}/purchased").status_code == 404
    w.submit(token, [{"kind": "supply", "name": "סוכר"}], office="big")      # new round: count restarts
    sugar = next(e for e in admin.get("/api/maintenance/shopping").json() if e["name"] == "סוכר")
    assert sugar["count"] == 1
    assert admin.post("/api/maintenance/shopping/purchase-all?office=small").json() == {"cleared": 2}
    assert [e["name"] for e in admin.get("/api/maintenance/shopping").json()] == ["סוכר"]
    assert admin.post("/api/maintenance/shopping/purchase-all?office=x").status_code == 422
    assert admin.post("/api/maintenance/shopping/purchase-all").json() == {"cleared": 1}


def test_free_text_item_can_become_a_catalog_button():
    w = World()
    token = w.token()
    admin = w.client("admin@a.com")
    w.submit(token, [{"kind": "supply", "name": "קפה שחור", "note": "עלית"}], name="רחל")
    entry = admin.get("/api/maintenance/shopping").json()[0]
    promoted = admin.post(f"/api/maintenance/shopping/{entry['id']}/add-to-catalog").json()
    assert not promoted["is_custom"] and promoted["icon"] == "☕" and promoted["count"] == 1
    button = next(i for i in w.catalog(token)["supplies"] if i["name"] == "קפה שחור")
    assert promoted["catalog_id"] == button["id"]
    # New reports through the button merge into the same line
    w.submit(token, [{"kind": "supply", "catalog_id": button["id"]}], name="לאה")
    shopping = admin.get("/api/maintenance/shopping").json()
    assert len(shopping) == 1 and shopping[0]["count"] == 2
    assert shopping[0]["reporters"] == ["רחל", "לאה"] and shopping[0]["notes"][0]["text"] == "עלית"


# ------------------------------------------------------------------ #
# Issues                                                                #
# ------------------------------------------------------------------ #


def test_issue_lifecycle():
    w = World()
    token = w.token()
    admin = w.client("admin@a.com")
    ac = next(i["id"] for i in w.catalog(token)["issues"] if i["name"] == "מזגן")
    w.submit(token, [{"kind": "issue", "catalog_id": ac, "note": "מטפטף בחדר ישיבות"}], office="small", name="דנה")
    w.submit(token, [{"kind": "issue", "catalog_id": ac}], office="small", name="מירי")  # issues aren't merged
    issues = admin.get("/api/maintenance/issues").json()
    assert len(issues) == 2
    issue = next(i for i in issues if i["reporter"] == "דנה")
    assert issue["status"] == "לא טופל" and issue["icon"] == "❄️" and issue["office"] == "small"
    assert issue["description"] == "מטפטף בחדר ישיבות" and issue["title"] == "מזגן"
    r = admin.patch(f"/api/maintenance/issues/{issue['id']}", json={"status": "בטיפול", "admin_note": "הוזמן טכנאי"})
    assert r.status_code == 200 and r.json()["status"] == "בטיפול" and r.json()["admin_note"] == "הוזמן טכנאי"
    assert admin.patch(f"/api/maintenance/issues/{issue['id']}", json={"status": "סגור"}).status_code == 422
    assert admin.patch(f"/api/maintenance/issues/{issue['id']}", json={"reporter": "x"}).status_code == 422
    assert admin.delete(f"/api/maintenance/issues/{issue['id']}").status_code == 204
    assert len(admin.get("/api/maintenance/issues").json()) == 1


# ------------------------------------------------------------------ #
# Catalog & icons                                                       #
# ------------------------------------------------------------------ #


def test_icon_auto_match():
    assert suggest_icon("קפה") == "☕"
    assert suggest_icon("תה") == "🍵"
    assert suggest_icon("נייר טואלט") == "🧻"
    assert suggest_icon("סבון כלים") == "🧽"         # the longer keyword wins over "סבון"
    assert suggest_icon("שוקולדים") == "🍫"           # word prefix
    assert suggest_icon("והחלב") == "🛒" and suggest_icon("החלב") == "🥛"   # one prefix letter
    assert suggest_icon("תהילה") == "🛒"              # short keywords match whole words only
    assert suggest_icon("משהו לא מוכר") == "🛒"
    assert suggest_icon("משהו לא מוכר", "issue") == "🛠️"
    assert suggest_icon("מים", "supply") == "💧" and suggest_icon("מים", "issue") == "🚰"


def test_catalog_management():
    w = World()
    admin = w.client("admin@a.com")
    token = w.token()
    r = admin.post("/api/maintenance/catalog", json={"kind": "supply", "name": "תה ירוק"})
    assert r.status_code == 201 and r.json()["icon"] == "🍵"
    item = r.json()
    # Duplicate names (per kind) are rejected, case/space-insensitive
    assert admin.post("/api/maintenance/catalog", json={"kind": "supply", "name": " תה  ירוק "}).status_code == 409
    assert admin.post("/api/maintenance/catalog", json={"kind": "issue", "name": "תה ירוק"}).status_code == 201
    # Chosen icon must come from the library; anything else falls back to auto-match
    assert admin.post("/api/maintenance/catalog", json={"kind": "supply", "name": "x1", "icon": "💣"}).json()["icon"] == "🛒"
    assert admin.post("/api/maintenance/catalog", json={"kind": "supply", "name": "x2", "icon": "🧀"}).json()["icon"] == "🧀"
    assert admin.post("/api/maintenance/catalog", json={"kind": "supply", "name": "<b></b>"}).status_code == 422
    r = admin.patch(f"/api/maintenance/catalog/{item['id']}", json={"name": "קפה טורקי", "icon": ""})
    assert r.json()["name"] == "קפה טורקי" and r.json()["icon"] == "☕"
    assert admin.patch(f"/api/maintenance/catalog/{item['id']}", json={"icon": "🧀"}).json()["icon"] == "🧀"
    assert admin.patch(f"/api/maintenance/catalog/{item['id']}", json={"name": "חלב"}).status_code == 409
    admin.patch(f"/api/maintenance/catalog/{item['id']}", json={"active": False})
    assert "קפה טורקי" not in [i["name"] for i in w.catalog(token)["supplies"]]
    assert "קפה טורקי" in [i["name"] for i in admin.get("/api/maintenance/catalog").json()]
    assert admin.delete(f"/api/maintenance/catalog/{item['id']}").status_code == 204
    assert admin.delete(f"/api/maintenance/catalog/{item['id']}").status_code == 404
    lib = admin.get("/api/maintenance/icon-library").json()
    assert {i["emoji"] for i in lib["icons"]} == set(ALLOWED_ICONS)
    assert len(lib["icons"]) == len(ALLOWED_ICONS) >= 100          # no duplicates, a rich set
    assert {i["category"] for i in lib["icons"]} <= set(lib["categories"])


def test_catalog_is_seeded_once():
    w = World()
    admin = w.client("admin@a.com")
    first = admin.get("/api/maintenance/catalog").json()
    for item in first:
        admin.delete(f"/api/maintenance/catalog/{item['id']}")
    assert admin.get("/api/maintenance/catalog").json() == []   # deleted defaults don't come back


def test_demo_reset_wipes_maintenance_data():
    w = World()
    token = w.token()
    w.submit(token, [{"kind": "supply", "name": "קפה"}, {"kind": "issue", "name": "נזילה"}])
    w.token("admin@b.com")
    counts = w.db.delete_tenant_data(A)
    assert counts["maintenance"] > 0
    assert not [p for p, v in w.fake.store.items() if p[0] in MAINT_COLLECTIONS and v.get("owner_id") == A]
    assert [p for p, v in w.fake.store.items() if p[0] in MAINT_COLLECTIONS and v.get("owner_id") == B]
    assert w.public.get(f"/api/public/maintenance/{token}").status_code == 404


# ------------------------------------------------------------------ #
# Frontend contracts                                                    #
# ------------------------------------------------------------------ #


def _js_constants() -> str:
    return (FRONTEND_SRC / "constants/maintenance.js").read_text(encoding="utf-8")


def test_frontend_offices_and_statuses_match():
    js = _js_constants()
    offices = dict(re.findall(r"\{\s*key:\s*'(\w+)',\s*label:\s*'([^']+)'", js.split("export const OFFICES =")[1].split("];")[0]))
    assert offices == OFFICES
    statuses = re.findall(r"value:\s*'([^']+)'", js.split("export const ISSUE_STATUSES =")[1].split("];")[0])
    assert tuple(statuses) == ISSUE_STATUSES


def test_frontend_text_limits_match():
    js = _js_constants()
    assert re.search(r"MAX_TEXT_LENGTH\s*=\s*150\b", js)
    assert re.search(r"MAX_NAME_LENGTH\s*=\s*40\b", js)
    assert re.search(r"MAX_REPORTER_LENGTH\s*=\s*40\b", js)


# ------------------------------------------------------------------ #
# Item photos                                                          #
# ------------------------------------------------------------------ #

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 200
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 200


def _upload(w, token, data=JPEG, name="p.jpg"):
    return w.public.post(f"/api/public/maintenance/{token}/photos",
                         files={"file": (name, data, "image/jpeg")})


def _issue_id(cat, name):
    return next(i["id"] for i in cat["issues"] if i["name"] == name)


def test_photo_upload_is_validated():
    w = World()
    token = w.token()
    assert _upload(w, "x" * 30).status_code == 404
    assert _upload(w, token, b"<html>hi</html>", "p.jpg").status_code == 415
    assert _upload(w, token, b"%PDF-1.4 ...", "p.jpg").status_code == 415
    from app.models.maintenance import MAX_PHOTO_BYTES
    assert _upload(w, token, JPEG + b"\x00" * MAX_PHOTO_BYTES).status_code == 413
    assert _upload(w, token, PNG, "p.png").status_code == 201


def test_photo_is_attached_to_the_item_and_served_to_members_only():
    w = World()
    token = w.token()
    cat = w.catalog(token)
    pid_issue = _upload(w, token).json()["id"]
    pid_supply = _upload(w, token, PNG).json()["id"]
    # Unattached photos are not readable even by the workspace
    assert w.client("admin@a.com").get(f"/api/maintenance/photos/{pid_issue}").status_code == 404
    res = w.submit(token, [
        {"kind": "issue", "catalog_id": _issue_id(cat, "מזגן"), "note": "מטפטף", "photo_id": pid_issue},
        {"kind": "supply", "catalog_id": _supply_id(cat, "חלב"), "photo_id": pid_supply},
    ])
    assert res.status_code == 201, res.text
    admin = w.client("admin@a.com")
    issue = admin.get("/api/maintenance/issues").json()[0]
    assert issue["photo_id"] == pid_issue
    entry = admin.get("/api/maintenance/shopping").json()[0]
    assert entry["notes"] == [{"text": "", "photo_id": pid_supply, "reporter": "רחל", "at": entry["notes"][0]["at"]}]
    got = admin.get(f"/api/maintenance/photos/{pid_issue}")
    assert got.status_code == 200 and got.content == JPEG
    assert got.headers["content-type"] == "image/jpeg"
    assert got.headers["x-content-type-options"] == "nosniff"
    assert w.client("admin@b.com").get(f"/api/maintenance/photos/{pid_issue}").status_code == 404
    assert w.public.get(f"/api/maintenance/photos/{pid_issue}").status_code == 401


def test_photo_can_not_be_reused_or_taken_from_another_workspace():
    w = World()
    token_a, token_b = w.token(), w.token("admin@b.com")
    cat_a = w.catalog(token_a)
    pid_b = _upload(w, token_b).json()["id"]
    w.submit(token_a, [{"kind": "issue", "catalog_id": _issue_id(cat_a, "מזגן"), "photo_id": pid_b}])
    assert w.client("admin@a.com").get("/api/maintenance/issues").json()[0]["photo_id"] is None
    pid_a = _upload(w, token_a).json()["id"]
    item = {"kind": "issue", "catalog_id": _issue_id(cat_a, "מדפסת"), "photo_id": pid_a}
    w.submit(token_a, [item, item])
    issues = [i for i in w.client("admin@a.com").get("/api/maintenance/issues").json() if i["title"] == "מדפסת"]
    assert sorted(i["photo_id"] is None for i in issues) == [False, True]


def test_photos_are_deleted_with_their_item():
    w = World()
    token = w.token()
    cat = w.catalog(token)
    pid_issue, pid_supply = _upload(w, token).json()["id"], _upload(w, token).json()["id"]
    w.submit(token, [
        {"kind": "issue", "catalog_id": _issue_id(cat, "מזגן"), "photo_id": pid_issue},
        {"kind": "supply", "catalog_id": _supply_id(cat, "חלב"), "photo_id": pid_supply},
    ])
    admin = w.client("admin@a.com")
    photos = lambda: {p[-1] for p in w.fake.store if p[0] == "maintenance_photos"}  # noqa: E731
    assert photos() == {pid_issue, pid_supply}
    admin.delete(f"/api/maintenance/issues/{admin.get('/api/maintenance/issues').json()[0]['id']}")
    admin.post(f"/api/maintenance/shopping/{admin.get('/api/maintenance/shopping').json()[0]['id']}/purchased")
    assert photos() == set()


def test_abandoned_photos_are_cleaned_up():
    from datetime import timedelta
    from app.services import maintenance_store
    w = World()
    token = w.token()
    old = _upload(w, token).json()["id"]
    path = next(p for p in w.fake.store if p[0] == "maintenance_photos" and p[-1] == old)
    w.fake.store[path]["created_at"] -= maintenance_store.ORPHAN_PHOTO_AGE + timedelta(minutes=1)
    fresh = _upload(w, token).json()["id"]
    assert {p[-1] for p in w.fake.store if p[0] == "maintenance_photos"} == {fresh}


def test_photo_uploads_are_rate_limited():
    w = World()
    token = w.token()
    lim = maintenance_router.limiters()["photo_ip"]
    for _ in range(lim.limit):
        assert _upload(w, token).status_code == 201
    assert _upload(w, token).status_code == 429


# ------------------------------------------------------------------ #
# English names (the public page's English mode)                       #
# ------------------------------------------------------------------ #


def _catalog_en(w, token):
    return w.public.get(f"/api/public/maintenance/{token}", params={"lang": "en"}).json()


def _by_name(cat, name):
    return next(i for i in cat["supplies"] + cat["issues"] if i["name"] == name)


def _add_item(w, name, **extra):
    res = w.client("admin@a.com").post("/api/maintenance/catalog", json={"kind": "supply", "name": name, **extra})
    assert res.status_code == 201, res.text
    return res.json()


def test_default_items_have_built_in_english_names_without_ai():
    w = World()
    cat = _catalog_en(w, w.token())
    assert _by_name(cat, "חלב")["name_en"] == "Milk"
    assert _by_name(cat, "מזגן")["name_en"] == "Air conditioner"
    assert all(i["name_en"] for i in cat["supplies"] + cat["issues"])
    assert w.translated == []


def test_custom_item_is_translated_once_and_cached():
    from app.services import maintenance_translate
    w = World()
    token = w.token()
    translator = app.dependency_overrides[get_name_translator]
    app.dependency_overrides[get_name_translator] = lambda: None  # an item saved while there was no AI
    _add_item(w, "במבה")
    app.dependency_overrides[get_name_translator] = translator
    assert _by_name(_catalog_en(w, token), "במבה")["name_en"] == "EN:במבה"
    assert w.translated == [["במבה"]]
    assert _by_name(_catalog_en(w, token), "במבה")["name_en"] == "EN:במבה"
    assert w.translated == [["במבה"]]  # cached: no second call
    w.public.get(f"/api/public/maintenance/{token}")  # Hebrew page: no translation work at all
    assert w.translated == [["במבה"]]
    assert maintenance_translate._in_flight == set()


def test_admin_save_translates_in_the_background():
    w = World()
    item = _add_item(w, "במבה")
    assert w.translated == [["במבה"]]
    listed = next(i for i in w.client("admin@a.com").get("/api/maintenance/catalog").json() if i["id"] == item["id"])
    assert listed["name_en"] == "" and listed["name_en_auto"] == "EN:במבה"


def test_admin_english_name_wins_and_rename_retranslates():
    w = World()
    token = w.token()
    admin = w.client("admin@a.com")
    item = _add_item(w, "במבה", name_en="Bamba")
    assert w.translated == []  # has an English name: nothing to translate
    assert _by_name(_catalog_en(w, token), "במבה")["name_en"] == "Bamba"
    admin.patch(f"/api/maintenance/catalog/{item['id']}", json={"name_en": ""})  # back to automatic
    assert _by_name(_catalog_en(w, token), "במבה")["name_en"] == "EN:במבה"
    admin.patch(f"/api/maintenance/catalog/{item['id']}", json={"name": "ביסלי"})
    assert _by_name(_catalog_en(w, token), "ביסלי")["name_en"] == "EN:ביסלי"  # old translation not reused
    assert admin.patch(f"/api/maintenance/catalog/{item['id']}", json={"name_en": "<b>Bisli</b>"}).json()["name_en"] == "Bisli"


def test_failed_translation_falls_back_and_retries_later():
    from app.services import maintenance_translate
    w = World()
    token = w.token()

    def broken(names):
        raise RuntimeError("AI down")

    w.translate = broken
    _add_item(w, "במבה")
    assert _by_name(_catalog_en(w, token), "במבה")["name_en"] == ""  # the page shows the Hebrew name
    calls = len(w.translated)
    _catalog_en(w, token)
    assert len(w.translated) == calls  # not retried on every load
    for item in w.fake.store.values():
        if item.get("name_en_failed_at"):
            item["name_en_failed_at"] -= maintenance_translate.RETRY_AFTER
    w.translate = lambda names: ["Bamba"] * len(names)
    assert _by_name(_catalog_en(w, token), "במבה")["name_en"] == "Bamba"


def test_unusable_translations_are_cleaned_or_dropped():
    w = World()
    token = w.token()
    w.translate = lambda names: ["<script>x</script>Bamba " + "y" * 100 if n == "במבה" else "  " for n in names]
    _add_item(w, "במבה")
    _add_item(w, "ביסלי")
    cat = _catalog_en(w, token)
    assert _by_name(cat, "במבה")["name_en"].startswith("x Bamba") and "<" not in _by_name(cat, "במבה")["name_en"]
    assert len(_by_name(cat, "במבה")["name_en"]) <= 40
    assert _by_name(cat, "ביסלי")["name_en"] == ""


def test_no_ai_key_means_hebrew_names_only():
    w = World()
    app.dependency_overrides[get_name_translator] = lambda: None
    token = w.token()
    _add_item(w, "במבה")
    assert _by_name(_catalog_en(w, token), "במבה")["name_en"] == ""
    assert _by_name(_catalog_en(w, token), "חלב")["name_en"] == "Milk"


def test_gemini_translate_names_parses_the_reply():
    import json as _json

    import pytest
    from app.services.gemini_service import GeminiParseError, GeminiService

    svc = GeminiService.__new__(GeminiService)
    sent = []
    svc._call_with_retry = lambda contents, *a, **k: sent.append(contents) or _json.dumps({"translations": ["Bamba", 3]})
    assert svc.translate_names(["במבה", "ביסלי"]) == ["Bamba", ""]
    assert '["במבה", "ביסלי"]' in sent[0][0]
    svc._call_with_retry = lambda *a, **k: _json.dumps({"translations": ["only one"]})
    with pytest.raises(GeminiParseError):
        svc.translate_names(["במבה", "ביסלי"])
