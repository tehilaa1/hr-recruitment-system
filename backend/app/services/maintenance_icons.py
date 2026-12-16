"""Icon library of the office-maintenance module (emoji, so nothing can be "broken").

Single source of truth: the admin screen downloads this library
(GET /api/maintenance/icon-library) for its one-click picker and runs the same
keyword matching as ``suggest_icon`` while the name is typed. The server also
uses it to validate a chosen icon and to fill one in when none was chosen.

Keyword matching (mirrored in frontend/src/utils/maintenanceIcons.js):
  * the name is split into words (letters/digits only, case-insensitive);
  * a keyword (one or more words) matches consecutive words of the name, where a
    name word may carry one Hebrew prefix letter (ו/ה/ב/ל/מ/ש/כ), and keyword
    words of 3+ letters also match as a word prefix ("שוקולד" → "שוקולדים");
  * the longest matching keyword wins ("נייר טואלט" beats "נייר"), ties go to
    the earlier library entry;
  * no match → the kind's default icon (🛒 supply, 🛠️ issue).
"""
from __future__ import annotations

import re
from typing import Literal

Kind = Literal["supply", "issue"]

DEFAULT_ICONS: dict[str, str] = {"supply": "🛒", "issue": "🛠️"}

# (emoji, Hebrew label, keywords). Order matters only for ties.
ICON_LIBRARY: list[dict] = [
    # --- Drinks ---
    {"emoji": "☕", "label": "קפה", "group": "supply", "keywords": ["קפה", "נס", "נספרסו", "קפסולות", "אספרסו", "coffee"]},
    {"emoji": "🍵", "label": "תה", "group": "supply", "keywords": ["תה", "חליטה", "חליטות", "tea"]},
    {"emoji": "🥛", "label": "חלב", "group": "supply", "keywords": ["חלב", "חלב סויה", "חלב שקדים", "milk"]},
    {"emoji": "🧃", "label": "מיץ", "group": "supply", "keywords": ["מיץ", "פטל", "תרכיז", "juice"]},
    {"emoji": "💧", "label": "מים", "group": "supply", "keywords": ["מים", "מים מינרליים", "בקבוקי מים", "מים בבקבוק", "מי עדן", "water"]},
    {"emoji": "🥤", "label": "שתייה קלה", "group": "supply", "keywords": ["קולה", "סודה", "שתייה", "שתיה", "משקה", "משקאות", "פחיות"]},
    # --- Food ---
    {"emoji": "🍪", "label": "עוגיות", "group": "supply", "keywords": ["עוגיות", "עוגייה", "עוגיה", "ביסקוויט", "ביסקוויטים", "cookies"]},
    {"emoji": "🍫", "label": "שוקולד", "group": "supply", "keywords": ["שוקולד", "ממתקים", "חטיף", "חטיפים", "chocolate"]},
    {"emoji": "🍬", "label": "סוכר / ממתיק", "group": "supply", "keywords": ["סוכר", "סוכרזית", "ממתיק", "סטיביה", "sugar"]},
    {"emoji": "🧂", "label": "מלח", "group": "supply", "keywords": ["מלח", "salt"]},
    {"emoji": "🌶️", "label": "תבלינים", "group": "supply", "keywords": ["תבלין", "תבלינים", "פלפל", "פפריקה", "כורכום", "spices"]},
    {"emoji": "🫒", "label": "שמן", "group": "supply", "keywords": ["שמן", "שמן זית", "oil"]},
    {"emoji": "🥫", "label": "רטבים / שימורים", "group": "supply", "keywords": ["רוטב", "רטבים", "קטשופ", "מיונז", "חרדל", "טחינה", "שימורים", "sauce"]},
    {"emoji": "🍎", "label": "פירות", "group": "supply", "keywords": ["פרי", "פירות", "תפוח", "תפוחים", "בננה", "בננות", "fruit"]},
    {"emoji": "🥒", "label": "ירקות", "group": "supply", "keywords": ["ירק", "ירקות", "מלפפון", "מלפפונים", "עגבנייה", "עגבניות", "vegetables"]},
    {"emoji": "🍞", "label": "לחם", "group": "supply", "keywords": ["לחם", "לחמניות", "פיתות", "פיתה", "קרקרים", "פריכיות", "bread"]},
    {"emoji": "🧀", "label": "גבינה", "group": "supply", "keywords": ["גבינה", "גבינות", "קוטג", "cheese"]},
    {"emoji": "🥚", "label": "ביצים", "group": "supply", "keywords": ["ביצה", "ביצים", "eggs"]},
    {"emoji": "🥣", "label": "דגנים", "group": "supply", "keywords": ["דגנים", "קורנפלקס", "גרנולה", "שיבולת שועל", "cereal"]},
    {"emoji": "🍯", "label": "דבש / ממרחים", "group": "supply", "keywords": ["דבש", "ממרח", "ממרחים", "ריבה", "נוטלה"]},
    {"emoji": "🥜", "label": "אגוזים", "group": "supply", "keywords": ["אגוזים", "בוטנים", "שקדים", "פיצוחים", "nuts"]},
    # --- Paper / cleaning supplies ---
    {"emoji": "🧻", "label": "נייר", "group": "supply", "keywords": ["נייר טואלט", "נייר", "מגבות נייר", "מגבונים", "טישו", "ממחטות", "toilet paper"]},
    {"emoji": "🧼", "label": "סבון", "group": "supply", "keywords": ["סבון", "סבון ידיים", "soap"]},
    {"emoji": "🧽", "label": "סבון כלים / ספוגים", "group": "supply", "keywords": ["סבון כלים", "ספוג", "ספוגים", "פיירי", "סקוטש"]},
    {"emoji": "🧴", "label": "חומרי ניקוי", "group": "supply", "keywords": ["חומרי ניקוי", "אקונומיקה", "מרסס", "אל סבון", "קרם ידיים"]},
    {"emoji": "🗑️", "label": "שקיות זבל", "group": "supply", "keywords": ["שקיות זבל", "שקית זבל", "שקיות אשפה", "פח", "פחים"]},
    {"emoji": "🍽️", "label": "כוסות / חד פעמי", "group": "supply", "keywords": ["כוסות", "כוס", "חד פעמי", "צלחות", "סכו\"ם", "מפיות"]},
    {"emoji": "🖊️", "label": "ציוד משרדי", "group": "supply", "keywords": ["עטים", "עט", "ציוד משרדי", "מחברות", "דפים", "נייר מדפסת", "טונר", "דיו"]},
    # --- Issues ---
    {"emoji": "❄️", "label": "מזגן", "group": "issue", "keywords": ["מזגן", "מיזוג", "קירור", "חימום", "air conditioner"]},
    {"emoji": "💡", "label": "חשמל / תאורה", "group": "issue", "keywords": ["חשמל", "תאורה", "נורה", "נורות", "מנורה", "שקע", "שקעים", "קצר", "light"]},
    {"emoji": "🚰", "label": "מים / מטבח", "group": "issue", "keywords": ["ברז", "דליפה", "נזילה", "סתימה", "כיור", "מטבח", "מים", "מתקן מים", "בר מים"]},
    {"emoji": "🧹", "label": "ניקיון", "group": "issue", "keywords": ["ניקיון", "נקיון", "לכלוך", "מלוכלך", "ניקוי", "cleaning"]},
    {"emoji": "🚽", "label": "שירותים", "group": "issue", "keywords": ["שירותים", "אסלה", "ניאגרה", "toilet"]},
    {"emoji": "🖨️", "label": "מדפסת", "group": "issue", "keywords": ["מדפסת", "מדפסות", "סורק", "צילום", "printer"]},
    {"emoji": "📶", "label": "אינטרנט / רשת", "group": "issue", "keywords": ["אינטרנט", "רשת", "וויפי", "wifi", "ראוטר"]},
    {"emoji": "💻", "label": "מחשב / מסך", "group": "issue", "keywords": ["מחשב", "מסך", "מקלדת", "עכבר", "לפטופ", "computer"]},
    {"emoji": "🪑", "label": "ריהוט", "group": "issue", "keywords": ["כיסא", "כסא", "כיסאות", "שולחן", "ארון", "מגירה", "ריהוט"]},
    {"emoji": "🚪", "label": "דלת / מנעול", "group": "issue", "keywords": ["דלת", "מנעול", "מפתח", "ידית", "חלון"]},
    {"emoji": "🧊", "label": "מקרר", "group": "issue", "keywords": ["מקרר", "מקפיא", "fridge"]},
    {"emoji": "♨️", "label": "מיקרוגל / קומקום", "group": "issue", "keywords": ["מיקרוגל", "קומקום", "מכונת קפה", "טוסטר", "תנור"]},
    {"emoji": "🐜", "label": "מזיקים", "group": "issue", "keywords": ["נמלים", "ג'וקים", "מזיקים", "הדברה"] },
    {"emoji": "🔧", "label": "תיקון כללי", "group": "issue", "keywords": ["תיקון", "שבור", "שבורה", "תקול", "תקולה", "לא עובד"]},
    # --- Neutral defaults (always selectable) ---
    {"emoji": "🛒", "label": "כללי (קניות)", "group": "supply", "keywords": []},
    {"emoji": "🛠️", "label": "כללי (תחזוקה)", "group": "issue", "keywords": []},
    {"emoji": "📦", "label": "חבילה / אחר", "group": "supply", "keywords": ["חבילה", "משלוח"]},
]

ALLOWED_ICONS: frozenset[str] = frozenset(e["emoji"] for e in ICON_LIBRARY)

HEBREW_PREFIXES = "והבלמשכ"
_WORD_RE = re.compile(r"[^\W_]+", re.UNICODE)


def _words(text: str) -> list[str]:
    return _WORD_RE.findall((text or "").casefold())


def _word_matches(name_word: str, kw_word: str) -> bool:
    candidates = [name_word]
    if len(name_word) > 1 and name_word[0] in HEBREW_PREFIXES:
        candidates.append(name_word[1:])
    for w in candidates:
        if w == kw_word or (len(kw_word) >= 3 and w.startswith(kw_word)):
            return True
    return False


def _keyword_matches(name_words: list[str], kw_words: list[str]) -> bool:
    n = len(kw_words)
    return any(
        all(_word_matches(name_words[i + j], kw_words[j]) for j in range(n))
        for i in range(len(name_words) - n + 1)
    )


def _best_match(name_words: list[str], entries) -> str | None:
    best, best_len = None, 0
    for entry in entries:
        for kw in entry["keywords"]:
            kw_words = _words(kw)
            score = sum(len(w) for w in kw_words)
            if kw_words and score > best_len and _keyword_matches(name_words, kw_words):
                best, best_len = entry["emoji"], score
    return best


def suggest_icon(name: str, kind: Kind = "supply") -> str:
    """Best matching emoji for an item name (icons of the same kind first),
    or the kind's default icon."""
    name_words = _words(name)
    best = None
    if name_words:
        best = _best_match(name_words, (e for e in ICON_LIBRARY if e["group"] == kind)) \
            or _best_match(name_words, ICON_LIBRARY)
    return best or DEFAULT_ICONS.get(kind, DEFAULT_ICONS["supply"])


def resolve_icon(icon: str | None, name: str, kind: Kind) -> str:
    """The chosen icon if it's in the library, otherwise an automatic one (never empty)."""
    icon = (icon or "").strip()
    return icon if icon in ALLOWED_ICONS else suggest_icon(name, kind)


# Seeded once per workspace on first use of the module (then fully editable).
DEFAULT_CATALOG: list[dict] = [
    *({"kind": "supply", "name": n} for n in (
        "חלב", "קפה", "תה", "סוכר", "עוגיות", "שמן", "מלח", "תבלינים",
        "רטבים", "מיץ פטל", "פירות", "נייר טואלט", "סבון כלים",
    )),
    *({"kind": "issue", "name": n} for n in (
        "מזגן", "חשמל / תאורה", "מים / מטבח", "ניקיון", "שירותים", "מדפסת",
    )),
]
