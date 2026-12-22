"""Office maintenance module: shopping list (supplies) and facility issues.

Public input (the no-login report link) is strictly validated: unknown fields
are rejected, every text is cleaned to plain text (see ``clean_text``) and
length-limited, list sizes are capped.
"""
from __future__ import annotations

import re
import unicodedata
from datetime import datetime
from typing import Annotated, List, Literal, Optional

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field, model_validator

from app.services.maintenance_icons import Kind

MAX_TEXT_LENGTH = 150        # a note, an issue description, a free-text item
MAX_NAME_LENGTH = 40         # a catalog item name
MAX_REPORTER_LENGTH = 40
MAX_ITEMS_PER_REPORT = 20
MAX_ADMIN_NOTE_LENGTH = 500
# One photo per reported item, compressed in the browser first. Stored as a single
# Firestore document, so it must stay well under the 1 MiB document limit.
MAX_PHOTO_BYTES = 700 * 1024

# Two fixed offices. Keys are stored; labels are for display.
# Must match OFFICES in frontend/src/constants/maintenance.js
# (enforced by tests/test_maintenance.py).
OFFICES: dict[str, str] = {"big": "המשרד הגדול", "small": "המשרד הקטן"}
Office = Literal[tuple(OFFICES)]  # type: ignore[valid-type]

# Must match ISSUE_STATUSES in frontend/src/constants/maintenance.js
ISSUE_STATUSES: tuple[str, ...] = ("לא טופל", "בטיפול", "טופל")
IssueStatus = Literal[ISSUE_STATUSES]  # type: ignore[valid-type]

DOC_ID_PATTERN = r"^[A-Za-z0-9_-]{1,200}$"

_TAG_RE = re.compile(r"<[^>]*>")
_SPACE_RE = re.compile(r"\s+")


def clean_text(value) -> str:
    """Plain, single-line text: no HTML tags or angle brackets, no control /
    invisible formatting characters (incl. bidi overrides), collapsed spaces."""
    if value is None:
        return ""
    if not isinstance(value, str):
        raise ValueError("ערך טקסט לא תקין")
    if len(value) > 2000:  # don't even process absurd payloads
        raise ValueError("טקסט ארוך מדי")
    text = unicodedata.normalize("NFKC", value)
    text = _TAG_RE.sub(" ", text)
    text = "".join(
        " " if ch in "\t\n\r" else ch
        for ch in text
        if ch in "\t\n\r" or unicodedata.category(ch) not in ("Cc", "Cf", "Co", "Cs")
    )
    text = text.replace("<", "").replace(">", "")
    return _SPACE_RE.sub(" ", text).strip()


def _max_len(limit: int):
    def check(v: str) -> str:
        if len(v) > limit:
            raise ValueError(f"עד {limit} תווים")
        return v
    return check


def CleanText(limit: int):  # noqa: N802 — used like a type
    return Annotated[str, BeforeValidator(clean_text), AfterValidator(_max_len(limit))]


DocId = Annotated[str, Field(pattern=DOC_ID_PATTERN)]


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ------------------------------------------------------------------ #
# Public link (no login)                                              #
# ------------------------------------------------------------------ #


class PublicCatalogItem(BaseModel):
    id: str
    name: str
    name_en: str = ""  # "" = no English name (yet): the page shows the Hebrew one
    icon: str


class PublicCatalog(BaseModel):
    """Everything the public form may see: offices and the active catalog. Nothing else."""

    offices: dict[str, str]
    supplies: List[PublicCatalogItem]
    issues: List[PublicCatalogItem]


class PublicReportItem(_Strict):
    kind: Kind
    catalog_id: Optional[DocId] = None   # a catalog button, or ...
    name: CleanText(MAX_TEXT_LENGTH) = ""  # ... free text ("פריט חדש / אחר")
    note: CleanText(MAX_TEXT_LENGTH) = ""
    # From POST /{token}/photos. The server checks it belongs to this workspace and is unused.
    photo_id: Optional[DocId] = None

    @model_validator(mode="after")
    def _catalog_or_name(self):
        if not self.catalog_id and not self.name:
            raise ValueError("יש לבחור פריט מהרשימה או לכתוב מה חסר")
        if self.catalog_id:
            self.name = ""  # the server takes the name from the catalog, never from the client
        return self


class PublicReport(_Strict):
    reporter_name: CleanText(MAX_REPORTER_LENGTH)
    office: Office
    items: List[PublicReportItem] = Field(..., min_length=1, max_length=MAX_ITEMS_PER_REPORT)
    # Honeypot: hidden in the form, so only bots fill it
    website: str = Field("", max_length=200)

    @model_validator(mode="after")
    def _reporter_required(self):
        if not self.reporter_name:
            raise ValueError("נא למלא שם")
        return self


class PublicReportResult(BaseModel):
    received: int


class PublicPhotoResult(BaseModel):
    id: str


# ------------------------------------------------------------------ #
# Admin (signed-in members)                                           #
# ------------------------------------------------------------------ #


class MaintenanceLink(BaseModel):
    token: str
    created_at: Optional[datetime] = None


class IconLibraryEntry(BaseModel):
    emoji: str
    label: str
    group: Kind
    category: str
    keywords: List[str]


class IconLibrary(BaseModel):
    icons: List[IconLibraryEntry]
    categories: List[str]  # picker sections, in display order
    defaults: dict[str, str]
    prefixes: str


class CatalogItem(BaseModel):
    id: str
    kind: Kind
    name: str
    name_en: str = ""       # typed by an admin ("" = use the automatic translation)
    name_en_auto: str = ""  # the automatic translation of the current name, if there is one
    icon: str
    active: bool = True
    created_at: Optional[datetime] = None


class CatalogItemCreate(_Strict):
    kind: Kind
    name: CleanText(MAX_NAME_LENGTH)
    name_en: CleanText(MAX_NAME_LENGTH) = ""
    icon: str = Field("", max_length=16)  # "" = choose automatically by the name

    @model_validator(mode="after")
    def _name_required(self):
        if not self.name:
            raise ValueError("נא להזין שם פריט")
        return self


class CatalogItemUpdate(_Strict):
    name: Optional[CleanText(MAX_NAME_LENGTH)] = None
    name_en: Optional[CleanText(MAX_NAME_LENGTH)] = None  # "" clears it (back to automatic)
    icon: Optional[str] = Field(None, max_length=16)
    active: Optional[bool] = None

    @model_validator(mode="after")
    def _name_not_blank(self):
        if self.name is not None and not self.name:
            raise ValueError("נא להזין שם פריט")
        return self


class ReportNote(BaseModel):
    text: str = ""
    photo_id: Optional[str] = None
    reporter: str = ""
    at: Optional[datetime] = None


class ShoppingEntry(BaseModel):
    """One line of the active shopping list: every report of the same item in the
    same office since it was last bought, merged."""

    id: str
    office: Office
    name: str
    icon: str
    catalog_id: Optional[str] = None
    is_custom: bool = False
    count: int = 1
    reporters: List[str] = Field(default_factory=list)
    notes: List[ReportNote] = Field(default_factory=list)
    first_reported_at: Optional[datetime] = None
    last_reported_at: Optional[datetime] = None


class Issue(BaseModel):
    id: str
    office: Office
    title: str
    icon: str
    catalog_id: Optional[str] = None
    is_custom: bool = False
    description: str = ""
    photo_id: Optional[str] = None
    reporter: str = ""
    status: IssueStatus = "לא טופל"
    admin_note: str = ""
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class IssueUpdate(_Strict):
    status: Optional[IssueStatus] = None
    admin_note: Optional[str] = Field(None, max_length=MAX_ADMIN_NOTE_LENGTH)


class PurchasedResult(BaseModel):
    cleared: int
