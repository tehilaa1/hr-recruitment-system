from __future__ import annotations

import asyncio
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi import status as http_status

from app.dependencies import get_firestore_service
from app.models.candidate import CandidateProfile, ReferralReward
from app.services.candidate_search_service import (
    find_person,
    list_people,
    list_referral_rewards,
    list_referrers,
    search_candidates,
)
from app.security import AuthUser
from app.services.firestore_service import FirestoreService

router = APIRouter(prefix="/api/candidates", tags=["Global Candidates"])

DB = Annotated[FirestoreService, Depends(get_firestore_service)]


@router.get("", response_model=list[CandidateProfile])
async def list_all_people(user: AuthUser, db: DB):
    """Every candidate as one person: all job applications and talent-pool entries,
    merged by email or phone, most recently active first.

    Computed on each request from the job candidates and the talent pool (the
    sources of truth), so it never drifts from them.
    """
    candidates, jobs, pool = await _load_all(user.tenant_id, db)
    return list_people(candidates, {j["id"]: j for j in jobs}, pool_candidates=pool)


@router.get("/referrers", response_model=list[str])
async def referrer_suggestions(user: AuthUser, db: DB):
    """Referrer names already used (applications + talent pool), most used first."""
    candidates, pool = await asyncio.gather(
        asyncio.to_thread(db.list_all_candidates, user.tenant_id),
        asyncio.to_thread(db.list_pool_candidates, user.tenant_id),
    )
    return list_referrers(candidates + pool)


@router.get("/referral-rewards", response_model=list[ReferralReward])
async def referral_rewards(user: AuthUser, db: DB):
    """Hired candidates referred by an employee, with the referrer's reward status
    ("טופל" / "לטיפול"). Shared by the Candidates and Jobs pages; the status is
    stored on the application itself, so both always show the same value."""
    candidates, jobs = await asyncio.gather(
        asyncio.to_thread(db.list_all_candidates, user.tenant_id),
        asyncio.to_thread(db.list_jobs, user.tenant_id),
    )
    return list_referral_rewards(candidates, {j["id"]: j for j in jobs})


@router.get("/search", response_model=list[CandidateProfile])
async def global_candidate_search(
    user: AuthUser,
    db: DB,
    q: str = Query(..., min_length=2, max_length=100, description="Name, email or phone"),
    limit: int = Query(20, ge=1, le=100),
):
    """Search candidates across *all* jobs and the talent pool.

    Records sharing an email or phone are merged into one profile that lists
    every position the person applied to (with their status in each) and
    whether they are also in the talent pool.
    """
    candidates, jobs, pool = await _load_all(user.tenant_id, db)
    jobs_by_id = {j["id"]: j for j in jobs}
    return search_candidates(q, candidates, jobs_by_id, limit=limit, pool_candidates=pool)


@router.get("/by-record/{record_id}", response_model=CandidateProfile)
async def person_by_record(record_id: str, user: AuthUser, db: DB):
    """The merged profile of the person owning this record (a job-candidate or talent-pool id).

    Lets the UI refresh one profile after editing, assigning or removing one of its records.
    """
    candidates, jobs, pool = await _load_all(user.tenant_id, db)
    profile = find_person(record_id, candidates, {j["id"]: j for j in jobs}, pool_candidates=pool)
    if profile is None:
        raise HTTPException(http_status.HTTP_404_NOT_FOUND, "המועמד לא נמצא")
    return profile


async def _load_all(tenant_id: str, db: FirestoreService):
    return await asyncio.gather(
        asyncio.to_thread(db.list_all_candidates, tenant_id),
        asyncio.to_thread(db.list_jobs, tenant_id),
        asyncio.to_thread(db.list_pool_candidates, tenant_id),
    )
