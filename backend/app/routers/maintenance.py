"""Office maintenance ("תחזוקה שוטפת"): shopping list and facility issues.

Public — no login, identified only by the workspace's link token:
    GET  /api/public/maintenance/{token}           offices + active catalog buttons
    POST /api/public/maintenance/{token}/reports   submit a report (write-only)

The public endpoints are rate-limited per IP and per link, return no stored
data besides the catalog, and use only MaintenanceStore (maintenance_*
collections). A wrong or rotated token answers 404.

Members only (mounted with require_member in main.py):
    /api/maintenance/link, /link/rotate
    /api/maintenance/icon-library
    /api/maintenance/catalog[/{id}]
    /api/maintenance/shopping[/{id}/purchased | /{id}/add-to-catalog | /purchase-all]
    /api/maintenance/issues[/{id}]
"""
from __future__ import annotations

import asyncio
import logging
from functools import lru_cache
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request
from fastapi import status as http_status

from app.config import get_settings
from app.dependencies import get_maintenance_store
from app.models.maintenance import (
    DOC_ID_PATTERN,
    OFFICES,
    CatalogItem,
    CatalogItemCreate,
    CatalogItemUpdate,
    IconLibrary,
    Issue,
    IssueUpdate,
    MaintenanceLink,
    Office,
    PublicCatalog,
    PublicReport,
    PublicReportResult,
    PurchasedResult,
    ShoppingEntry,
)
from app.security import AuthUser
from app.services import rate_limit
from app.services.maintenance_icons import DEFAULT_ICONS, HEBREW_PREFIXES, ICON_CATEGORIES, ICON_LIBRARY
from app.services.maintenance_store import MaintenanceStore

logger = logging.getLogger(__name__)

Store = Annotated[MaintenanceStore, Depends(get_maintenance_store)]
DocIdPath = Annotated[str, Path(pattern=DOC_ID_PATTERN)]
# Loose check only; the real validation is the lookup (unknown → 404)
TokenPath = Annotated[str, Path(min_length=1, max_length=200)]

_INVALID_LINK = "הקישור אינו תקף. בקשו מצוות משאבי אנוש את הקישור העדכני."


# ------------------------------------------------------------------ #
# Public (no login)                                                    #
# ------------------------------------------------------------------ #

public_router = APIRouter(prefix="/api/public/maintenance", tags=["Maintenance (public)"])


@lru_cache()
def limiters() -> dict[str, rate_limit.SlidingWindowLimiter]:
    s = get_settings()
    return {
        "view": rate_limit.SlidingWindowLimiter(s.MAINTENANCE_VIEWS_PER_IP_PER_MINUTE, 60),
        "submit_ip": rate_limit.SlidingWindowLimiter(
            s.MAINTENANCE_SUBMITS_PER_IP, s.MAINTENANCE_SUBMIT_WINDOW_SECONDS),
        "submit_link": rate_limit.SlidingWindowLimiter(s.MAINTENANCE_SUBMITS_PER_LINK_DAILY, 24 * 3600),
    }


async def _tenant_for(store: MaintenanceStore, token: str) -> str:
    tenant = await asyncio.to_thread(store.tenant_for_token, token)
    if tenant is None:
        raise HTTPException(http_status.HTTP_404_NOT_FOUND, _INVALID_LINK)
    return tenant


@public_router.get("/{token}", response_model=PublicCatalog)
async def public_catalog(token: TokenPath, request: Request, store: Store):
    rate_limit.enforce(limiters()["view"], rate_limit.client_ip(request))
    tenant = await _tenant_for(store, token)
    await asyncio.to_thread(store.ensure_seeded, tenant)
    items = await asyncio.to_thread(store.list_catalog, tenant, True)
    pick = lambda kind: [  # noqa: E731 — only id/name/icon leave the server
        {"id": i["id"], "name": i["name"], "icon": i["icon"]} for i in items if i.get("kind") == kind
    ]
    return {"offices": OFFICES, "supplies": pick("supply"), "issues": pick("issue")}


@public_router.post("/{token}/reports", response_model=PublicReportResult,
                    status_code=http_status.HTTP_201_CREATED)
async def public_submit(token: TokenPath, payload: PublicReport, request: Request, store: Store):
    ip = rate_limit.client_ip(request)
    rate_limit.enforce(limiters()["view"], ip)
    tenant = await _tenant_for(store, token)
    rate_limit.enforce(limiters()["submit_ip"], ip)
    rate_limit.enforce(limiters()["submit_link"], tenant)
    if payload.website:  # honeypot filled → a bot; pretend success, store nothing
        logger.info("Maintenance report dropped (honeypot) from %s", ip)
        return {"received": len(payload.items)}
    saved = await asyncio.to_thread(store.submit_report, tenant, payload)
    if not saved:
        raise HTTPException(http_status.HTTP_422_UNPROCESSABLE_ENTITY,
                            "הפריטים שנבחרו כבר אינם זמינים. רעננו את הדף ונסו שוב.")
    return {"received": saved}


# ------------------------------------------------------------------ #
# Admin (any signed-in member of the workspace)                        #
# ------------------------------------------------------------------ #

router = APIRouter(prefix="/api/maintenance", tags=["Maintenance"])


@router.get("/link", response_model=MaintenanceLink)
async def get_link(user: AuthUser, store: Store):
    return await asyncio.to_thread(store.get_link, user.tenant_id)


@router.post("/link/rotate", response_model=MaintenanceLink)
async def rotate_link(user: AuthUser, store: Store):
    logger.info("Maintenance link rotated by %s (tenant %s)", user.email, user.tenant_id)
    return await asyncio.to_thread(store.rotate_link, user.tenant_id)


@router.get("/icon-library", response_model=IconLibrary)
async def icon_library(user: AuthUser):
    return {"icons": ICON_LIBRARY, "categories": ICON_CATEGORIES,
            "defaults": DEFAULT_ICONS, "prefixes": HEBREW_PREFIXES}


# --- Catalog ---


@router.get("/catalog", response_model=list[CatalogItem])
async def list_catalog(user: AuthUser, store: Store):
    await asyncio.to_thread(store.ensure_seeded, user.tenant_id)
    return await asyncio.to_thread(store.list_catalog, user.tenant_id)


@router.post("/catalog", response_model=CatalogItem, status_code=http_status.HTTP_201_CREATED)
async def create_catalog_item(payload: CatalogItemCreate, user: AuthUser, store: Store):
    await asyncio.to_thread(store.ensure_seeded, user.tenant_id)
    try:
        return await asyncio.to_thread(
            store.create_catalog_item, user.tenant_id, payload.kind, payload.name, payload.icon)
    except ValueError as exc:
        raise HTTPException(http_status.HTTP_409_CONFLICT, str(exc))


@router.patch("/catalog/{item_id}", response_model=CatalogItem)
async def update_catalog_item(item_id: DocIdPath, payload: CatalogItemUpdate, user: AuthUser, store: Store):
    data = payload.model_dump(exclude_unset=True)
    if not data:
        raise HTTPException(http_status.HTTP_422_UNPROCESSABLE_ENTITY, "No fields to update")
    try:
        result = await asyncio.to_thread(store.update_catalog_item, user.tenant_id, item_id, data)
    except ValueError as exc:
        raise HTTPException(http_status.HTTP_409_CONFLICT, str(exc))
    if result is None:
        raise HTTPException(http_status.HTTP_404_NOT_FOUND, "Item not found")
    return result


@router.delete("/catalog/{item_id}", status_code=http_status.HTTP_204_NO_CONTENT)
async def delete_catalog_item(item_id: DocIdPath, user: AuthUser, store: Store):
    if not await asyncio.to_thread(store.delete_catalog_item, user.tenant_id, item_id):
        raise HTTPException(http_status.HTTP_404_NOT_FOUND, "Item not found")


# --- Shopping list ---


@router.get("/shopping", response_model=list[ShoppingEntry])
async def list_shopping(user: AuthUser, store: Store):
    return await asyncio.to_thread(store.list_shopping, user.tenant_id)


# Declared before /shopping/{entry_id}/... so "purchase-all" is never read as an id
@router.post("/shopping/purchase-all", response_model=PurchasedResult)
async def purchase_all(user: AuthUser, store: Store, office: Optional[Office] = Query(None)):
    cleared = await asyncio.to_thread(store.mark_all_purchased, user.tenant_id, office)
    return {"cleared": cleared}


@router.post("/shopping/{entry_id}/purchased", status_code=http_status.HTTP_204_NO_CONTENT)
async def mark_purchased(entry_id: DocIdPath, user: AuthUser, store: Store):
    if not await asyncio.to_thread(store.mark_purchased, user.tenant_id, entry_id):
        raise HTTPException(http_status.HTTP_404_NOT_FOUND, "הפריט כבר לא ברשימה")


@router.post("/shopping/{entry_id}/add-to-catalog", response_model=ShoppingEntry)
async def add_entry_to_catalog(entry_id: DocIdPath, user: AuthUser, store: Store):
    """Turn a free-text item into a permanent catalog button (icon chosen automatically)."""
    entry = await asyncio.to_thread(store.get_shopping_entry, user.tenant_id, entry_id)
    if entry is None:
        raise HTTPException(http_status.HTTP_404_NOT_FOUND, "הפריט כבר לא ברשימה")
    name = (entry.get("name") or "")[:40].strip()
    item = await asyncio.to_thread(store.find_catalog_by_name, user.tenant_id, "supply", name)
    if item is None:
        try:
            item = await asyncio.to_thread(store.create_catalog_item, user.tenant_id, "supply", name)
        except ValueError as exc:
            raise HTTPException(http_status.HTTP_409_CONFLICT, str(exc))
    elif not item.get("active", True):
        item = await asyncio.to_thread(store.update_catalog_item, user.tenant_id, item["id"], {"active": True})
    result = await asyncio.to_thread(store.link_entry_to_catalog, user.tenant_id, entry_id, item)
    if result is None:
        raise HTTPException(http_status.HTTP_404_NOT_FOUND, "הפריט כבר לא ברשימה")
    return result


# --- Issues ---


@router.get("/issues", response_model=list[Issue])
async def list_issues(user: AuthUser, store: Store):
    return await asyncio.to_thread(store.list_issues, user.tenant_id)


@router.patch("/issues/{issue_id}", response_model=Issue)
async def update_issue(issue_id: DocIdPath, payload: IssueUpdate, user: AuthUser, store: Store):
    data = payload.model_dump(exclude_unset=True, exclude_none=True)
    if not data:
        raise HTTPException(http_status.HTTP_422_UNPROCESSABLE_ENTITY, "No fields to update")
    result = await asyncio.to_thread(store.update_issue, user.tenant_id, issue_id, data)
    if result is None:
        raise HTTPException(http_status.HTTP_404_NOT_FOUND, "Issue not found")
    return result


@router.delete("/issues/{issue_id}", status_code=http_status.HTTP_204_NO_CONTENT)
async def delete_issue(issue_id: DocIdPath, user: AuthUser, store: Store):
    if not await asyncio.to_thread(store.delete_issue, user.tenant_id, issue_id):
        raise HTTPException(http_status.HTTP_404_NOT_FOUND, "Issue not found")
