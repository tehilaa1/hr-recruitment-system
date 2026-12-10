"""Referral rewards ("חבר מביא חבר"): hired candidates with a referrer, and whether
the referrer already got the reward ("טופל") or it still needs handling ("לטיפול").

Runs the real routers + FirestoreService on an in-memory Firestore stand-in.

Run:  cd backend && python -m pytest tests/test_referral_rewards.py
"""
from __future__ import annotations

import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.dependencies import get_firestore_service  # noqa: E402
from app.models.candidate import HIRED_STATUS  # noqa: E402
from app.routers import candidates, jobs, search  # noqa: E402
from app.services.candidate_search_service import list_referral_rewards  # noqa: E402
from fake_firestore import TENANT, fake_service, member, sign_in  # noqa: E402

FRONTEND_SRC = BACKEND_DIR.parent / "frontend" / "src"


def _setup():
    _, db = fake_service()
    app = FastAPI()
    for r in (jobs, candidates, search):
        app.include_router(r.router)
    app.dependency_overrides[get_firestore_service] = lambda: db
    sign_in(app)
    client = TestClient(app)
    job = client.post(
        "/api/jobs", json={"job_title": "מפתח/ת Python", "description": "x", "interview_type": "יחידני"}
    ).json()["id"]
    return app, client, job


def _add(client, job, name, referred_by="", status=None, **extra):
    body = {"full_name": name, "email": f"{name}@example.com", "referred_by": referred_by, **extra}
    if status:
        body["recruitment_status"] = status
    res = client.post(f"/api/jobs/{job}/candidates", json=body)
    assert res.status_code == 201, res.text
    return res.json()


def _rewards(client):
    res = client.get("/api/candidates/referral-rewards")
    assert res.status_code == 200, res.text
    return res.json()


def _set_reward(client, job, cid, paid):
    return client.patch(
        f"/api/jobs/{job}/candidates/{cid}/referral-reward", json={"referral_reward_paid": paid}
    )


# ------------------------------------------------------------------ #
# Who is listed                                                        #
# ------------------------------------------------------------------ #


def test_only_hired_candidates_with_a_referrer_are_listed():
    _, client, job = _setup()
    _add(client, job, "hired_referred", referred_by="יוסי לוי", status=HIRED_STATUS)
    _add(client, job, "hired_no_referrer", status=HIRED_STATUS)
    _add(client, job, "hired_blank_referrer", referred_by="   ", status=HIRED_STATUS)
    _add(client, job, "referred_not_hired", referred_by="יוסי לוי")

    rows = _rewards(client)
    assert [r["candidate_name"] for r in rows] == ["hired_referred"]
    row = rows[0]
    assert row["referred_by"] == "יוסי לוי"
    assert row["job_title"] == "מפתח/ת Python" and row["job_exists"] is True
    assert row["reward_paid"] is False and row["reward_paid_at"] is None
    assert row["hired_at"] is not None  # created directly as hired


def test_becoming_hired_lists_the_candidate_and_stamps_the_hire_date():
    _, client, job = _setup()
    cid = _add(client, job, "dana", referred_by="מיכל כהן")["id"]
    assert _rewards(client) == []

    res = client.patch(f"/api/jobs/{job}/candidates/{cid}/status", json={"recruitment_status": HIRED_STATUS})
    assert res.status_code == 200
    first_hired_at = res.json()["hired_at"]
    assert first_hired_at
    assert [r["candidate_id"] for r in _rewards(client)] == [cid]

    # Setting "hired" again (e.g. the edit form re-sends the status) keeps the original date
    res = client.patch(f"/api/jobs/{job}/candidates/{cid}", json={"recruitment_status": HIRED_STATUS})
    assert res.json()["hired_at"] == first_hired_at

    # Moving away from hired removes the row and clears the date
    res = client.patch(f"/api/jobs/{job}/candidates/{cid}/status", json={"recruitment_status": "שלילי"})
    assert res.json()["hired_at"] is None
    assert _rewards(client) == []


def test_removing_the_referrer_removes_the_row():
    _, client, job = _setup()
    cid = _add(client, job, "dana", referred_by="מיכל כהן", status=HIRED_STATUS)["id"]
    client.patch(f"/api/jobs/{job}/candidates/{cid}", json={"referred_by": ""})
    assert _rewards(client) == []


# ------------------------------------------------------------------ #
# Reward status                                                        #
# ------------------------------------------------------------------ #


def test_toggle_reward_status_persists():
    _, client, job = _setup()
    cid = _add(client, job, "dana", referred_by="מיכל כהן", status=HIRED_STATUS)["id"]

    res = _set_reward(client, job, cid, True)
    assert res.status_code == 200, res.text
    assert res.json()["referral_reward_paid"] is True
    assert res.json()["referral_reward_paid_at"]
    row = _rewards(client)[0]
    assert row["reward_paid"] is True and row["reward_paid_at"]

    res = _set_reward(client, job, cid, False)
    assert res.json()["referral_reward_paid"] is False
    assert res.json()["referral_reward_paid_at"] is None
    assert _rewards(client)[0]["reward_paid"] is False


def test_reward_status_is_kept_if_hire_is_undone_and_redone():
    _, client, job = _setup()
    cid = _add(client, job, "dana", referred_by="מיכל כהן", status=HIRED_STATUS)["id"]
    _set_reward(client, job, cid, True)
    client.patch(f"/api/jobs/{job}/candidates/{cid}/status", json={"recruitment_status": "שלילי"})
    client.patch(f"/api/jobs/{job}/candidates/{cid}/status", json={"recruitment_status": HIRED_STATUS})
    assert _rewards(client)[0]["reward_paid"] is True  # the referrer was already paid


def test_reward_rejected_for_non_hired_or_unreferred_or_missing():
    _, client, job = _setup()
    not_hired = _add(client, job, "a", referred_by="יוסי")["id"]
    no_referrer = _add(client, job, "b", status=HIRED_STATUS)["id"]

    assert _set_reward(client, job, not_hired, True).status_code == 409
    assert _set_reward(client, job, no_referrer, True).status_code == 409
    assert _set_reward(client, job, "missing", True).status_code == 404
    assert _set_reward(client, "no-such-job", not_hired, True).status_code == 404
    res = client.patch(f"/api/jobs/{job}/candidates/{not_hired}/referral-reward", json={})
    assert res.status_code == 422


def test_other_tenant_cannot_read_or_change_rewards():
    app, client, job = _setup()
    cid = _add(client, job, "dana", referred_by="מיכל כהן", status=HIRED_STATUS)["id"]

    sign_in(app, member(tenant="other-tenant", email="other@example.com"))
    assert _rewards(client) == []
    assert _set_reward(client, job, cid, True).status_code == 404

    sign_in(app)  # back to the owner: unchanged
    assert _rewards(client)[0]["reward_paid"] is False


# ------------------------------------------------------------------ #
# Service: ordering, multiple hires, legacy data                       #
# ------------------------------------------------------------------ #


def test_service_orders_pending_first_and_keeps_every_hire():
    t = datetime(2026, 11, 1, tzinfo=timezone.utc)
    hired = {"recruitment_status": HIRED_STATUS, "job_id": "j"}
    records = [
        {**hired, "id": "old_pending", "full_name": "א", "referred_by": "יוסי  לוי", "created_at": t},
        {**hired, "id": "new_pending", "full_name": "ב", "referred_by": "יוסי לוי", "hired_at": t + timedelta(days=5)},
        {**hired, "id": "paid", "full_name": "ג", "referred_by": "יוסי לוי", "referral_reward_paid": True,
         "hired_at": t + timedelta(days=9)},
        # Legacy record: no hired_at / created_at / reward fields at all
        {**hired, "id": "legacy", "referred_by": "רונית", "job_id": "deleted"},
    ]
    rows = list_referral_rewards(records, {"j": {"job_title": "QA"}})
    assert [r["candidate_id"] for r in rows] == ["new_pending", "old_pending", "legacy", "paid"]
    # Same referrer typed with different spacing -> one normalized name for grouping
    assert {r["referred_by"] for r in rows if r["candidate_id"] != "legacy"} == {"יוסי לוי"}
    legacy = next(r for r in rows if r["candidate_id"] == "legacy")
    assert legacy["job_title"] == "משרה שנמחקה" and legacy["job_exists"] is False
    assert legacy["reward_paid"] is False and legacy["hired_at"] is None and legacy["candidate_name"] == ""


def test_frontend_uses_the_backend_routes():
    client_js = (FRONTEND_SRC / "api" / "client.js").read_text(encoding="utf-8")
    assert "/api/candidates/referral-rewards" in client_js
    assert "/referral-reward`" in client_js
    assert "referral_reward_paid" in client_js


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
    print("TENANT", TENANT)
