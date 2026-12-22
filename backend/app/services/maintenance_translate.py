"""English names of the office-maintenance catalog (the public page has an English mode).

An item's English name, in order:
  1. ``name_en``         typed by an admin; always wins
  2. ``name_en_auto``    a cached machine translation, valid only while
                         ``name_en_auto_for`` equals the item's current Hebrew name
  3. the built-in name of a default catalog item (no AI needed)
  4. ""                  not translated (yet): the page shows the Hebrew name

Missing translations are filled in one batched Gemini call, when an admin saves an
item (in the background) or when the public page is opened in English. The result
is stored on the item, so a name is translated once, not on every page load. After
a failure the item is retried only after ``RETRY_AFTER``.
"""
from __future__ import annotations

import logging
import threading
from datetime import timedelta
from typing import Callable, Iterable, Optional

from app.models.maintenance import MAX_NAME_LENGTH, clean_text

logger = logging.getLogger(__name__)

# Hebrew names → English, Hebrew name list in -> English name list (same order) out
Translator = Callable[[list[str]], list[str]]

RETRY_AFTER = timedelta(hours=1)
MAX_PER_CALL = 50

# English names of DEFAULT_CATALOG (backend/app/services/maintenance_icons.py)
DEFAULT_NAMES_EN: dict[str, str] = {
    "חלב": "Milk",
    "קפה": "Coffee",
    "תה": "Tea",
    "סוכר": "Sugar",
    "עוגיות": "Cookies",
    "שמן": "Oil",
    "מלח": "Salt",
    "תבלינים": "Spices",
    "רטבים": "Sauces",
    "מיץ פטל": "Raspberry syrup",
    "פירות": "Fruit",
    "נייר טואלט": "Toilet paper",
    "סבון כלים": "Dish soap",
    "מזגן": "Air conditioner",
    "חשמל / תאורה": "Electricity / lighting",
    "מים / מטבח": "Water / kitchen",
    "ניקיון": "Cleaning",
    "שירותים": "Restrooms",
    "מדפסת": "Printer",
}


def auto_name_en(item: dict) -> str:
    """The machine (or built-in) English name for the item's current Hebrew name, or ""."""
    name = item.get("name", "")
    if item.get("name_en_auto") and item.get("name_en_auto_for") == name:
        return item["name_en_auto"]
    return DEFAULT_NAMES_EN.get(name.strip(), "")


def english_name(item: dict) -> str:
    return item.get("name_en") or auto_name_en(item)


def needs_translation(item: dict, now) -> bool:
    if english_name(item):
        return False
    failed = item.get("name_en_failed_at")
    return not (failed and item.get("name_en_failed_for") == item.get("name") and now - failed < RETRY_AFTER)


def clean_translation(value) -> str:
    """A translation the model returned, as safe plain text within the name limit ("" if unusable)."""
    try:
        text = clean_text(value)
    except ValueError:
        return ""
    return text[:MAX_NAME_LENGTH].strip()


# Workspaces with a translation running: a second request doesn't start another one
_in_flight: set[str] = set()
_in_flight_lock = threading.Lock()


def translate_missing(store, owner_id: str, items: Iterable[dict], translator: Optional[Translator]) -> dict[str, str]:
    """Translate the items that have no English name, store the results and return
    {item_id: english name}. Blocking (runs the AI call); never raises."""
    from app.services.maintenance_store import _now  # circular import otherwise

    now = _now()
    todo = [i for i in items if needs_translation(i, now)][:MAX_PER_CALL]
    if not todo or translator is None:
        return {}
    with _in_flight_lock:
        if owner_id in _in_flight:
            return {}
        _in_flight.add(owner_id)
    try:
        names = [i["name"] for i in todo]
        try:
            result = translator(names)
            if not isinstance(result, list) or len(result) != len(names):
                raise ValueError("translation count mismatch")
        except Exception:  # noqa: BLE001 — any AI failure falls back to the Hebrew name
            logger.warning("Maintenance catalog translation failed (tenant %s)", owner_id, exc_info=True)
            store.mark_translation_failed(owner_id, todo)
            return {}
        done: dict[str, str] = {}
        failed: list[dict] = []
        for item, en in zip(todo, result):
            en = clean_translation(en)
            if en:
                done[item["id"]] = en
            else:
                failed.append(item)
        store.save_translations(owner_id, {i["id"]: (done[i["id"]], i["name"]) for i in todo if i["id"] in done})
        if failed:
            store.mark_translation_failed(owner_id, failed)
        return done
    finally:
        with _in_flight_lock:
            _in_flight.discard(owner_id)
