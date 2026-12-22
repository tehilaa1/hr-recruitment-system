"""Data access of the office-maintenance module, isolated from the rest of the system.

The public report link (no login) is served with a ``MaintenanceStore`` only,
never with ``FirestoreService``: this class can reach nothing but its own
``maintenance_*`` collections, so the public endpoints have no code path to
candidates, users, budgets or any other data.

Collections (all records carry ``owner_id`` = the workspace, like everywhere else):
  maintenance_config/{owner}        the workspace's current link token, seeding flag
  maintenance_links/{sha256(token)} token → owner lookup for the public link
  maintenance_catalog/{id}          buttons shown on the public form (supply / issue)
  maintenance_shopping/{owner}__{office}__{hash}
                                    the active shopping list: one document per item
                                    per office, so repeated reports merge into it
  maintenance_issues/{id}           one document per reported issue
  maintenance_photos/{id}           a photo attached to a reported item (bytes in the
                                    document). Uploaded before the report is sent, so it
                                    starts unattached; unattached ones are cleaned up.
"""
from __future__ import annotations

import hashlib
import re
import secrets
import threading
from datetime import datetime, timedelta, timezone
from typing import Optional

from google.cloud.firestore_v1.base_query import FieldFilter

from app.models.maintenance import OFFICES, PublicReport
from app.services.firestore_service import OWNER_FIELD, check_owner_id
from app.services.maintenance_icons import DEFAULT_CATALOG, resolve_icon

TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{20,100}$")
MAX_NOTES_PER_ENTRY = 30
MAX_REPORTERS_PER_ENTRY = 30
MAX_CATALOG_ITEMS = 200
# A photo not attached to a report within this time was abandoned
ORPHAN_PHOTO_AGE = timedelta(hours=6)

_EPOCH = datetime.min.replace(tzinfo=timezone.utc)
# Serializes read-modify-write merges of shopping entries (single server process)
_merge_lock = threading.Lock()
_seed_lock = threading.Lock()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def normalize_item_name(name: str) -> str:
    """Comparison key for item names: case/space-insensitive."""
    return re.sub(r"\s+", " ", (name or "").casefold()).strip()


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


class MaintenanceStore:
    CONFIG = "maintenance_config"
    LINKS = "maintenance_links"
    CATALOG = "maintenance_catalog"
    SHOPPING = "maintenance_shopping"
    ISSUES = "maintenance_issues"
    PHOTOS = "maintenance_photos"
    COLLECTIONS = (CONFIG, LINKS, CATALOG, SHOPPING, ISSUES, PHOTOS)

    def __init__(self, client) -> None:
        self._db = client

    # ------------------------------------------------------------------ #
    # Helpers                                                              #
    # ------------------------------------------------------------------ #

    def _owned(self, ref, owner_id: str):
        check_owner_id(owner_id)
        snap = ref.get()
        if not snap.exists or (snap.to_dict() or {}).get(OWNER_FIELD) != owner_id:
            return None
        return snap

    def _list(self, collection: str, owner_id: str) -> list[dict]:
        query = self._db.collection(collection).where(
            filter=FieldFilter(OWNER_FIELD, "==", check_owner_id(owner_id))
        )
        return [{"id": d.id, **d.to_dict()} for d in query.stream()]

    # ------------------------------------------------------------------ #
    # Public link token                                                    #
    # ------------------------------------------------------------------ #

    def _config_ref(self, owner_id: str):
        return self._db.collection(self.CONFIG).document(check_owner_id(owner_id))

    def tenant_for_token(self, token: str) -> Optional[str]:
        """The workspace a public link belongs to, or None (malformed / revoked token)."""
        if not isinstance(token, str) or not TOKEN_RE.match(token):
            return None
        doc = self._db.collection(self.LINKS).document(token_hash(token)).get()
        if not doc.exists:
            return None
        try:
            return check_owner_id((doc.to_dict() or {}).get(OWNER_FIELD))
        except ValueError:
            return None

    def get_link(self, owner_id: str) -> dict:
        """The workspace's current link token (created on first use)."""
        config = self._config_ref(owner_id).get()
        data = (config.to_dict() or {}) if config.exists else {}
        if data.get("token"):
            return {"token": data["token"], "created_at": data.get("token_created_at")}
        return self.rotate_link(owner_id)

    def rotate_link(self, owner_id: str) -> dict:
        """Issue a new token; the old link stops working immediately."""
        config_ref = self._config_ref(owner_id)
        snap = config_ref.get()
        old = (snap.to_dict() or {}).get("token") if snap.exists else None
        token = secrets.token_urlsafe(24)
        now = _now()
        batch = self._db.batch()
        batch.set(self._db.collection(self.LINKS).document(token_hash(token)),
                  {OWNER_FIELD: owner_id, "created_at": now})
        if snap.exists:
            batch.update(config_ref, {"token": token, "token_created_at": now})
        else:
            batch.set(config_ref, {OWNER_FIELD: owner_id, "token": token, "token_created_at": now})
        if old:
            batch.delete(self._db.collection(self.LINKS).document(token_hash(old)))
        batch.commit()
        return {"token": token, "created_at": now}

    # ------------------------------------------------------------------ #
    # Catalog                                                              #
    # ------------------------------------------------------------------ #

    def ensure_seeded(self, owner_id: str) -> None:
        """Give a workspace the default buttons the first time the module is used."""
        ref = self._config_ref(owner_id)
        snap = ref.get()
        if snap.exists and (snap.to_dict() or {}).get("catalog_seeded"):
            return
        with _seed_lock:
            snap = ref.get()
            if snap.exists and (snap.to_dict() or {}).get("catalog_seeded"):
                return
            batch = self._db.batch()
            now = _now()
            for i, item in enumerate(DEFAULT_CATALOG):
                doc = self._db.collection(self.CATALOG).document()
                batch.set(doc, {
                    OWNER_FIELD: owner_id, "kind": item["kind"], "name": item["name"],
                    "icon": resolve_icon(None, item["name"], item["kind"]),
                    "active": True, "order": i, "created_at": now,
                })
            if snap.exists:
                batch.update(ref, {"catalog_seeded": True})
            else:
                batch.set(ref, {OWNER_FIELD: owner_id, "catalog_seeded": True})
            batch.commit()

    def list_catalog(self, owner_id: str, active_only: bool = False) -> list[dict]:
        items = self._list(self.CATALOG, owner_id)
        if active_only:
            items = [i for i in items if i.get("active", True)]
        return sorted(items, key=lambda i: (i.get("order", 10_000), i.get("created_at") or _EPOCH))

    def _catalog_ref(self, item_id: str):
        return self._db.collection(self.CATALOG).document(item_id)

    def get_catalog_item(self, owner_id: str, item_id: str) -> Optional[dict]:
        snap = self._owned(self._catalog_ref(item_id), owner_id)
        return {"id": snap.id, **snap.to_dict()} if snap else None

    def find_catalog_by_name(self, owner_id: str, kind: str, name: str) -> Optional[dict]:
        key = normalize_item_name(name)
        return next(
            (i for i in self.list_catalog(owner_id)
             if i.get("kind") == kind and normalize_item_name(i.get("name", "")) == key),
            None,
        )

    def create_catalog_item(self, owner_id: str, kind: str, name: str, icon: str = "", name_en: str = "") -> dict:
        """Raises ValueError if the name already exists for that kind or the catalog is full."""
        existing = self.list_catalog(owner_id)
        if len(existing) >= MAX_CATALOG_ITEMS:
            raise ValueError(f"הקטלוג מוגבל ל-{MAX_CATALOG_ITEMS} פריטים")
        key = normalize_item_name(name)
        if any(i.get("kind") == kind and normalize_item_name(i.get("name", "")) == key for i in existing):
            raise ValueError("פריט בשם הזה כבר קיים בקטלוג")
        ref = self._db.collection(self.CATALOG).document()
        data = {
            OWNER_FIELD: check_owner_id(owner_id), "kind": kind, "name": name,
            "icon": resolve_icon(icon, name, kind), "name_en": name_en, "active": True,
            "order": max((i.get("order", 0) for i in existing), default=-1) + 1,
            "created_at": _now(),
        }
        ref.set(data)
        return {"id": ref.id, **data}

    def update_catalog_item(self, owner_id: str, item_id: str, data: dict) -> Optional[dict]:
        """None if missing; raises ValueError on a duplicate name."""
        ref = self._catalog_ref(item_id)
        snap = self._owned(ref, owner_id)
        if snap is None:
            return None
        current = snap.to_dict()
        update = {}
        if "name" in data:
            key = normalize_item_name(data["name"])
            if any(
                i["id"] != item_id and i.get("kind") == current["kind"]
                and normalize_item_name(i.get("name", "")) == key
                for i in self.list_catalog(owner_id)
            ):
                raise ValueError("פריט בשם הזה כבר קיים בקטלוג")
            update["name"] = data["name"]
        if "icon" in data or "name" in data:
            icon = data.get("icon", current.get("icon"))
            update["icon"] = resolve_icon(icon, update.get("name", current["name"]), current["kind"])
        if "name_en" in data:
            update["name_en"] = data["name_en"] or ""
        if "active" in data:
            update["active"] = bool(data["active"])
        if update:
            ref.update(update)
        return {"id": item_id, **current, **update}

    def save_translations(self, owner_id: str, translations: dict[str, tuple[str, str]]) -> None:
        """Cache machine translations: {item_id: (english name, the Hebrew name it translates)}."""
        for item_id, (name_en, source) in translations.items():
            ref = self._catalog_ref(item_id)
            if self._owned(ref, owner_id) is not None:
                ref.update({"name_en_auto": name_en, "name_en_auto_for": source,
                            "name_en_failed_at": None, "name_en_failed_for": None})

    def mark_translation_failed(self, owner_id: str, items: list[dict]) -> None:
        """Remember a failed translation so the next page loads don't retry it right away."""
        now = _now()
        for item in items:
            ref = self._catalog_ref(item["id"])
            if self._owned(ref, owner_id) is not None:
                ref.update({"name_en_failed_at": now, "name_en_failed_for": item.get("name")})

    def delete_catalog_item(self, owner_id: str, item_id: str) -> bool:
        ref = self._catalog_ref(item_id)
        if self._owned(ref, owner_id) is None:
            return False
        ref.delete()
        return True

    # ------------------------------------------------------------------ #
    # Photos                                                               #
    # ------------------------------------------------------------------ #

    def _photo_ref(self, photo_id: str):
        return self._db.collection(self.PHOTOS).document(photo_id)

    def save_photo(self, owner_id: str, content_type: str, data: bytes) -> str:
        """Store an uploaded (already validated) photo, unattached. Returns its id."""
        check_owner_id(owner_id)
        self._delete_orphan_photos(owner_id)
        ref = self._db.collection(self.PHOTOS).document()
        ref.set({
            OWNER_FIELD: owner_id, "content_type": content_type, "data": data,
            "size": len(data), "attached": False, "created_at": _now(),
        })
        return ref.id

    def get_photo(self, owner_id: str, photo_id: str) -> Optional[dict]:
        """An attached photo of the workspace ({"content_type", "data"}), or None."""
        snap = self._owned(self._photo_ref(photo_id), owner_id)
        if snap is None:
            return None
        data = snap.to_dict()
        if not data.get("attached"):
            return None
        return {"content_type": data["content_type"], "data": data["data"]}

    def _attach_photo(self, owner_id: str, photo_id: Optional[str]) -> Optional[str]:
        """Claim an uploaded photo for a report item: the id if it is this workspace's
        and still unattached, else None (the item is saved without it)."""
        if not photo_id:
            return None
        ref = self._photo_ref(photo_id)
        snap = self._owned(ref, owner_id)
        if snap is None or snap.to_dict().get("attached"):
            return None
        ref.update({"attached": True})
        return photo_id

    def _delete_photos(self, photo_ids) -> None:
        for photo_id in {p for p in photo_ids if p}:
            self._photo_ref(photo_id).delete()

    def _delete_orphan_photos(self, owner_id: str) -> None:
        """Photos uploaded but never sent with a report (the person left the page)."""
        cutoff = _now() - ORPHAN_PHOTO_AGE
        query = (self._db.collection(self.PHOTOS)
                 .where(filter=FieldFilter(OWNER_FIELD, "==", owner_id))
                 .where(filter=FieldFilter("attached", "==", False)))
        for doc in query.stream():
            if (doc.to_dict().get("created_at") or _EPOCH) < cutoff:
                doc.reference.delete()

    # ------------------------------------------------------------------ #
    # Public reports                                                       #
    # ------------------------------------------------------------------ #

    def submit_report(self, owner_id: str, report: PublicReport) -> int:
        """Save a public report. Catalog ids are resolved against the workspace's
        *active* catalog (unknown/hidden ones are skipped); free-text supplies that
        match a catalog item by name are merged into it. Returns how many items were saved."""
        check_owner_id(owner_id)
        catalog = {i["id"]: i for i in self.list_catalog(owner_id, active_only=True)}
        by_name = {(i["kind"], normalize_item_name(i["name"])): i for i in catalog.values()}
        saved = 0
        for item in report.items:
            if item.catalog_id:
                cat = catalog.get(item.catalog_id)
                if cat is None or cat.get("kind") != item.kind:
                    continue
            else:
                cat = by_name.get((item.kind, normalize_item_name(item.name)))
            name = cat["name"] if cat else item.name
            icon = cat.get("icon") if cat else resolve_icon(None, name, item.kind)
            photo_id = self._attach_photo(owner_id, item.photo_id)
            if item.kind == "supply":
                self._merge_supply(owner_id, report.office, name=name, icon=icon,
                                   catalog_id=cat["id"] if cat else None,
                                   note=item.note, photo_id=photo_id, reporter=report.reporter_name)
            else:
                self._create_issue(owner_id, report.office, title=name, icon=icon,
                                   catalog_id=cat["id"] if cat else None,
                                   description=item.note, photo_id=photo_id,
                                   reporter=report.reporter_name)
            saved += 1
        return saved

    def _shopping_id(self, owner_id: str, office: str, catalog_id: Optional[str], name: str) -> str:
        key = f"cat:{catalog_id}" if catalog_id else f"txt:{normalize_item_name(name)}"
        digest = hashlib.sha256(key.encode("utf-8")).hexdigest()[:24]
        return f"{check_owner_id(owner_id)}__{office}__{digest}"

    def _merge_supply(self, owner_id: str, office: str, *, name: str, icon: str,
                      catalog_id: Optional[str], note: str, reporter: str,
                      photo_id: Optional[str] = None) -> None:
        if office not in OFFICES:
            raise ValueError(f"Unknown office {office!r}")
        ref = self._db.collection(self.SHOPPING).document(
            self._shopping_id(owner_id, office, catalog_id, name)
        )
        now = _now()
        note_entry = (
            [{"text": note, "photo_id": photo_id, "reporter": reporter, "at": now}]
            if note or photo_id else []
        )
        with _merge_lock:
            snap = ref.get()
            data = snap.to_dict() if snap.exists else None
            if data and data.get(OWNER_FIELD) != owner_id:  # can't happen: id is owner-prefixed
                raise ValueError("owner mismatch")
            if data is None:
                ref.set({
                    OWNER_FIELD: owner_id, "office": office, "name": name, "icon": icon,
                    "catalog_id": catalog_id, "is_custom": catalog_id is None,
                    "count": 1, "reporters": [reporter] if reporter else [],
                    "notes": note_entry, "first_reported_at": now, "last_reported_at": now,
                })
                return
            reporters = list(data.get("reporters") or [])
            if reporter and reporter not in reporters:
                reporters = (reporters + [reporter])[-MAX_REPORTERS_PER_ENTRY:]
            notes = list(data.get("notes") or []) + note_entry
            dropped, notes = notes[:-MAX_NOTES_PER_ENTRY], notes[-MAX_NOTES_PER_ENTRY:]
            ref.update({
                "count": int(data.get("count") or 0) + 1,
                "reporters": reporters,
                "notes": notes,
                "last_reported_at": now,
            })
        self._delete_photos(n.get("photo_id") for n in dropped)

    def _create_issue(self, owner_id: str, office: str, *, title: str, icon: str,
                      catalog_id: Optional[str], description: str, reporter: str,
                      photo_id: Optional[str] = None) -> None:
        now = _now()
        self._db.collection(self.ISSUES).document().set({
            OWNER_FIELD: owner_id, "office": office, "title": title, "icon": icon,
            "catalog_id": catalog_id, "is_custom": catalog_id is None,
            "description": description, "photo_id": photo_id, "reporter": reporter,
            "status": "לא טופל", "admin_note": "", "created_at": now, "updated_at": now,
        })

    # ------------------------------------------------------------------ #
    # Shopping list (admin)                                                #
    # ------------------------------------------------------------------ #

    def list_shopping(self, owner_id: str) -> list[dict]:
        items = self._list(self.SHOPPING, owner_id)
        return sorted(items, key=lambda i: i.get("last_reported_at") or _EPOCH, reverse=True)

    def mark_purchased(self, owner_id: str, entry_id: str) -> bool:
        ref = self._db.collection(self.SHOPPING).document(entry_id)
        with _merge_lock:
            snap = self._owned(ref, owner_id)
            if snap is None:
                return False
            ref.delete()
        self._delete_photos(n.get("photo_id") for n in snap.to_dict().get("notes") or [])
        return True

    def mark_all_purchased(self, owner_id: str, office: Optional[str] = None) -> int:
        """Clear the active list (one office or all): starts a new shopping round."""
        cleared = 0
        with _merge_lock:
            for item in self._list(self.SHOPPING, owner_id):
                if office and item.get("office") != office:
                    continue
                self._db.collection(self.SHOPPING).document(item["id"]).delete()
                self._delete_photos(n.get("photo_id") for n in item.get("notes") or [])
                cleared += 1
        return cleared

    def link_entry_to_catalog(self, owner_id: str, entry_id: str, catalog_item: dict) -> Optional[dict]:
        """After a free-text item was added to the catalog, move its active entry to
        the catalog item's key so new button reports merge with it."""
        old_ref = self._db.collection(self.SHOPPING).document(entry_id)
        with _merge_lock:
            snap = self._owned(old_ref, owner_id)
            if snap is None:
                return None
            data = snap.to_dict()
            new_id = self._shopping_id(owner_id, data["office"], catalog_item["id"], catalog_item["name"])
            new_ref = self._db.collection(self.SHOPPING).document(new_id)
            existing = new_ref.get()
            merged = {**data, "name": catalog_item["name"], "icon": catalog_item["icon"],
                      "catalog_id": catalog_item["id"], "is_custom": False}
            if existing.exists:
                other = existing.to_dict()
                merged["count"] = int(other.get("count") or 0) + int(data.get("count") or 0)
                merged["reporters"] = list(dict.fromkeys(
                    (other.get("reporters") or []) + (data.get("reporters") or [])
                ))[-MAX_REPORTERS_PER_ENTRY:]
                all_notes = sorted(
                    (other.get("notes") or []) + (data.get("notes") or []),
                    key=lambda n: n.get("at") or _EPOCH,
                )
                merged["notes"] = all_notes[-MAX_NOTES_PER_ENTRY:]
                self._delete_photos(n.get("photo_id") for n in all_notes[:-MAX_NOTES_PER_ENTRY])
                merged["first_reported_at"] = min(
                    other.get("first_reported_at") or _now(), data.get("first_reported_at") or _now())
                merged["last_reported_at"] = max(
                    other.get("last_reported_at") or _EPOCH, data.get("last_reported_at") or _EPOCH)
            batch = self._db.batch()
            batch.set(new_ref, merged)
            if new_id != entry_id:
                batch.delete(old_ref)
            batch.commit()
        return {"id": new_id, **merged}

    def get_shopping_entry(self, owner_id: str, entry_id: str) -> Optional[dict]:
        snap = self._owned(self._db.collection(self.SHOPPING).document(entry_id), owner_id)
        return {"id": snap.id, **snap.to_dict()} if snap else None

    # ------------------------------------------------------------------ #
    # Issues (admin)                                                       #
    # ------------------------------------------------------------------ #

    def list_issues(self, owner_id: str) -> list[dict]:
        items = self._list(self.ISSUES, owner_id)
        return sorted(items, key=lambda i: i.get("created_at") or _EPOCH, reverse=True)

    def update_issue(self, owner_id: str, issue_id: str, data: dict) -> Optional[dict]:
        ref = self._db.collection(self.ISSUES).document(issue_id)
        snap = self._owned(ref, owner_id)
        if snap is None:
            return None
        update = {k: v for k, v in data.items() if k in ("status", "admin_note")}
        update["updated_at"] = _now()
        ref.update(update)
        return {"id": issue_id, **snap.to_dict(), **update}

    def delete_issue(self, owner_id: str, issue_id: str) -> bool:
        ref = self._db.collection(self.ISSUES).document(issue_id)
        snap = self._owned(ref, owner_id)
        if snap is None:
            return False
        ref.delete()
        self._delete_photos([snap.to_dict().get("photo_id")])
        return True

    # ------------------------------------------------------------------ #
    # Wiping a workspace (demo reset)                                      #
    # ------------------------------------------------------------------ #

    def delete_tenant(self, owner_id: str) -> int:
        deleted = 0
        for name in self.COLLECTIONS:
            for item in self._list(name, owner_id):
                self._db.collection(name).document(item["id"]).delete()
                deleted += 1
        return deleted
