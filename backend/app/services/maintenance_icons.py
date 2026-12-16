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

# Picker sections, in display order (each icon has one).
ICON_CATEGORIES: list[str] = [
    "שתייה", "אוכל", "פירות וירקות", "ניקיון ונייר", "משרד ואירועים", "תקלות", "כללי",
]


def _icon(emoji: str, label: str, group: Kind, category: str, keywords: list[str]) -> dict:
    return {"emoji": emoji, "label": label, "group": group, "category": category, "keywords": keywords}


# Order matters only for ties between keywords of equal length.
ICON_LIBRARY: list[dict] = [
    # --- Drinks ---
    _icon("☕", "קפה", "supply", "שתייה", ["קפה", "נס", "נספרסו", "קפסולות", "אספרסו", "coffee"]),
    _icon("🍵", "תה", "supply", "שתייה", ["תה", "חליטה", "חליטות", "tea"]),
    _icon("🥛", "חלב", "supply", "שתייה", ["חלב", "חלב סויה", "חלב שקדים", "milk"]),
    _icon("🧃", "מיץ", "supply", "שתייה", ["מיץ", "פטל", "תרכיז", "juice"]),
    _icon("💧", "מים", "supply", "שתייה", ["מים", "מים מינרליים", "בקבוקי מים", "מים בבקבוק", "מי עדן", "water"]),
    _icon("🥤", "שתייה קלה", "supply", "שתייה", ["קולה", "סודה", "שתייה", "שתיה", "משקה", "משקאות", "פחיות"]),
    _icon("🧋", "אייס / שייק", "supply", "שתייה", ["אייס", "שייק", "קפה קר", "אייס קפה"]),
    _icon("🍋", "לימון / לימונדה", "supply", "שתייה", ["לימון", "לימונים", "לימונדה"]),
    # --- Food ---
    _icon("🍪", "עוגיות", "supply", "אוכל", ["עוגיות", "עוגייה", "עוגיה", "ביסקוויט", "ביסקוויטים", "cookies"]),
    _icon("🍫", "שוקולד", "supply", "אוכל", ["שוקולד", "ממתקים", "חטיף", "חטיפים", "chocolate"]),
    _icon("🍭", "סוכריות", "supply", "אוכל", ["סוכריות", "סוכרייה", "סוכריה", "ליפופים", "מסטיק"]),
    _icon("🍬", "סוכר / ממתיק", "supply", "אוכל", ["סוכר", "סוכרזית", "ממתיק", "סטיביה", "sugar"]),
    _icon("🥨", "חטיפים מלוחים", "supply", "אוכל", ["בייגלה", "במבה", "ביסלי", "צ'יפס", "חטיפים מלוחים"]),
    _icon("🍿", "פופקורן", "supply", "אוכל", ["פופקורן"]),
    _icon("🥐", "מאפים", "supply", "אוכל", ["מאפה", "מאפים", "קרואסון", "רוגלך", "בורקס"]),
    _icon("🍰", "עוגה", "supply", "אוכל", ["עוגה", "עוגות", "עוגת"]),
    _icon("🍩", "סופגניות / דונאטס", "supply", "אוכל", ["סופגניה", "סופגנייה", "סופגניות", "דונאט", "דונאטס"]),
    _icon("🍦", "גלידה", "supply", "אוכל", ["גלידה", "גלידות", "ארטיק", "ארטיקים"]),
    _icon("🧂", "מלח", "supply", "אוכל", ["מלח", "salt"]),
    _icon("🌶️", "תבלינים", "supply", "אוכל", ["תבלין", "תבלינים", "פלפל", "פפריקה", "כורכום", "spices"]),
    _icon("🫒", "שמן", "supply", "אוכל", ["שמן", "שמן זית", "oil"]),
    _icon("🥫", "רטבים / שימורים", "supply", "אוכל", ["רוטב", "רטבים", "קטשופ", "מיונז", "חרדל", "טחינה", "שימורים", "sauce"]),
    _icon("🍞", "לחם", "supply", "אוכל", ["לחם", "לחמניות", "פיתות", "פיתה", "קרקרים", "פריכיות", "bread"]),
    _icon("🧀", "גבינה", "supply", "אוכל", ["גבינה", "גבינות", "קוטג", "cheese"]),
    _icon("🧈", "חמאה", "supply", "אוכל", ["חמאה", "מרגרינה"]),
    _icon("🥚", "ביצים", "supply", "אוכל", ["ביצה", "ביצים", "eggs"]),
    _icon("🥣", "דגנים", "supply", "אוכל", ["דגנים", "קורנפלקס", "גרנולה", "שיבולת שועל", "cereal"]),
    _icon("🍯", "דבש / ממרחים", "supply", "אוכל", ["דבש", "ממרח", "ממרחים", "ריבה", "נוטלה"]),
    _icon("🥜", "אגוזים", "supply", "אוכל", ["אגוזים", "בוטנים", "שקדים", "פיצוחים", "nuts"]),
    _icon("🍝", "פסטה", "supply", "אוכל", ["פסטה", "ספגטי", "אטריות"]),
    _icon("🍚", "אורז", "supply", "אוכל", ["אורז", "קוסקוס", "פתיתים"]),
    _icon("🥗", "סלט", "supply", "אוכל", ["סלט", "סלטים"]),
    _icon("🍕", "פיצה", "supply", "אוכל", ["פיצה", "פיצות"]),
    # --- Fruit & vegetables ---
    _icon("🍎", "פירות", "supply", "פירות וירקות", ["פרי", "פירות", "תפוח", "תפוחים", "fruit"]),
    _icon("🍌", "בננות", "supply", "פירות וירקות", ["בננה", "בננות"]),
    _icon("🍊", "תפוזים / קלמנטינות", "supply", "פירות וירקות", ["תפוז", "תפוזים", "קלמנטינה", "קלמנטינות", "הדרים"]),
    _icon("🍇", "ענבים", "supply", "פירות וירקות", ["ענב", "ענבים"]),
    _icon("🍓", "תותים", "supply", "פירות וירקות", ["תות", "תותים"]),
    _icon("🍉", "אבטיח", "supply", "פירות וירקות", ["אבטיח", "מלון"]),
    _icon("🍐", "אגסים", "supply", "פירות וירקות", ["אגס", "אגסים"]),
    _icon("🥑", "אבוקדו", "supply", "פירות וירקות", ["אבוקדו"]),
    _icon("🥒", "ירקות", "supply", "פירות וירקות", ["ירק", "ירקות", "מלפפון", "מלפפונים", "vegetables"]),
    _icon("🍅", "עגבניות", "supply", "פירות וירקות", ["עגבנייה", "עגבניה", "עגבניות", "שרי"]),
    _icon("🥕", "גזר", "supply", "פירות וירקות", ["גזר"]),
    _icon("🥔", "תפוחי אדמה", "supply", "פירות וירקות", ["תפוח אדמה", "תפוחי אדמה", "בטטה"]),
    _icon("🧅", "בצל", "supply", "פירות וירקות", ["בצל", "שום"]),
    _icon("🥬", "חסה / עלים", "supply", "פירות וירקות", ["חסה", "כרוב", "עלים"]),
    _icon("🌿", "עשבי תיבול", "supply", "פירות וירקות", ["נענע", "פטרוזיליה", "כוסברה", "עשבי תיבול"]),
    # --- Paper & cleaning supplies ---
    _icon("🧻", "נייר", "supply", "ניקיון ונייר", ["נייר טואלט", "נייר", "מגבות נייר", "מגבונים", "טישו", "ממחטות", "toilet paper"]),
    _icon("🧼", "סבון", "supply", "ניקיון ונייר", ["סבון", "סבון ידיים", "soap"]),
    _icon("🧽", "סבון כלים / ספוגים", "supply", "ניקיון ונייר", ["סבון כלים", "ספוג", "ספוגים", "פיירי", "סקוטש"]),
    _icon("🧴", "חומרי ניקוי", "supply", "ניקיון ונייר", ["חומרי ניקוי", "אקונומיקה", "מרסס", "אל סבון", "קרם ידיים"]),
    _icon("🫧", "כביסה / מרכך", "supply", "ניקיון ונייר", ["מרכך", "אבקת כביסה", "ג'ל כביסה", "כביסה"]),
    _icon("🪣", "דלי / סחבה", "supply", "ניקיון ונייר", ["דלי", "סחבה", "מגב", "מטאטא", "יעה"]),
    _icon("🧤", "כפפות", "supply", "ניקיון ונייר", ["כפפות", "כפפה"]),
    _icon("🌸", "מטהר אוויר", "supply", "ניקיון ונייר", ["מטהר אוויר", "ריחני", "בושם", "ספריי"]),
    _icon("🗑️", "שקיות זבל", "supply", "ניקיון ונייר", ["שקיות זבל", "שקית זבל", "שקיות אשפה", "פח", "פחים"]),
    _icon("🍽️", "כוסות / חד פעמי", "supply", "ניקיון ונייר", ["כוסות", "כוס", "חד פעמי", "צלחות", "סכו\"ם", "מפיות"]),
    # --- Office & events ---
    _icon("🖊️", "עטים / ציוד משרדי", "supply", "משרד ואירועים", ["עטים", "עט", "ציוד משרדי", "טונר", "דיו"]),
    _icon("📄", "דפים", "supply", "משרד ואירועים", ["דפים", "נייר מדפסת", "נייר A4", "A4"]),
    _icon("📒", "מחברות", "supply", "משרד ואירועים", ["מחברת", "מחברות", "בלוק", "פנקס"]),
    _icon("🖍️", "טושים / מרקרים", "supply", "משרד ואירועים", ["טוש", "טושים", "מרקר", "מרקרים", "זוהר"]),
    _icon("📎", "מהדקים / אטבים", "supply", "משרד ואירועים", ["מהדק", "מהדקים", "אטב", "אטבים", "סיכות"]),
    _icon("✂️", "מספריים", "supply", "משרד ואירועים", ["מספריים"]),
    _icon("📌", "נעצים", "supply", "משרד ואירועים", ["נעץ", "נעצים"]),
    _icon("🗂️", "קלסרים / תיקיות", "supply", "משרד ואירועים", ["קלסר", "קלסרים", "תיקייה", "תיקיות"]),
    _icon("✉️", "מעטפות", "supply", "משרד ואירועים", ["מעטפה", "מעטפות", "בולים"]),
    _icon("🏷️", "מדבקות", "supply", "משרד ואירועים", ["מדבקה", "מדבקות", "תוויות"]),
    _icon("🔋", "סוללות", "supply", "משרד ואירועים", ["סוללה", "סוללות", "בטריות"]),
    _icon("🩹", "עזרה ראשונה", "supply", "משרד ואירועים", ["פלסטר", "פלסטרים", "עזרה ראשונה", "תחבושת", "תחבושות"]),
    _icon("💊", "תרופות", "supply", "משרד ואירועים", ["תרופות", "אקמול", "כדורים", "אופטלגין"]),
    _icon("🪴", "עציצים", "supply", "משרד ואירועים", ["עציץ", "עציצים", "צמח", "צמחים"]),
    _icon("🎈", "יום הולדת / אירוע", "supply", "משרד ואירועים", ["בלון", "בלונים", "יום הולדת", "מסיבה", "אירוע"]),
    _icon("🎁", "מתנות", "supply", "משרד ואירועים", ["מתנה", "מתנות", "שי"]),
    # --- Issues ---
    _icon("❄️", "מזגן", "issue", "תקלות", ["מזגן", "מיזוג", "קירור", "air conditioner"]),
    _icon("🔥", "חימום", "issue", "תקלות", ["חימום", "תנור חימום", "רדיאטור"]),
    _icon("🌡️", "טמפרטורה", "issue", "תקלות", ["חם מדי", "קר מדי", "טמפרטורה"]),
    _icon("💡", "חשמל / תאורה", "issue", "תקלות", ["חשמל", "תאורה", "נורה", "נורות", "מנורה", "קצר", "light"]),
    _icon("🔌", "שקע / מטען", "issue", "תקלות", ["שקע", "שקעים", "מטען", "כבל", "מפצל"]),
    _icon("🚰", "מים / מטבח", "issue", "תקלות", ["ברז", "דליפה", "נזילה", "סתימה", "כיור", "מטבח", "מים", "מתקן מים", "בר מים"]),
    _icon("🧹", "ניקיון", "issue", "תקלות", ["ניקיון", "נקיון", "לכלוך", "מלוכלך", "ניקוי", "cleaning"]),
    _icon("💨", "ריח / אוורור", "issue", "תקלות", ["ריח", "סירחון", "אוורור", "מאוורר"]),
    _icon("🚽", "שירותים", "issue", "תקלות", ["שירותים", "אסלה", "ניאגרה", "toilet"]),
    _icon("🖨️", "מדפסת", "issue", "תקלות", ["מדפסת", "מדפסות", "סורק", "צילום", "printer"]),
    _icon("📶", "אינטרנט / רשת", "issue", "תקלות", ["אינטרנט", "רשת", "וויפי", "wifi", "ראוטר"]),
    _icon("💻", "מחשב / מסך", "issue", "תקלות", ["מחשב", "מסך", "מקלדת", "עכבר", "לפטופ", "computer"]),
    _icon("📺", "מקרן / טלוויזיה", "issue", "תקלות", ["מקרן", "טלוויזיה", "חדר ישיבות", "זום"]),
    _icon("📞", "טלפון", "issue", "תקלות", ["טלפון", "שלוחה", "מרכזייה"]),
    _icon("🪑", "ריהוט", "issue", "תקלות", ["כיסא", "כסא", "כיסאות", "שולחן", "ארון", "מגירה", "ריהוט"]),
    _icon("🚪", "דלת / מנעול", "issue", "תקלות", ["דלת", "מנעול", "מפתח", "ידית"]),
    _icon("🪟", "חלון / תריס", "issue", "תקלות", ["חלון", "חלונות", "תריס", "תריסים", "וילון"]),
    _icon("🛗", "מעלית", "issue", "תקלות", ["מעלית"]),
    _icon("🧊", "מקרר", "issue", "תקלות", ["מקרר", "מקפיא", "fridge"]),
    _icon("♨️", "מיקרוגל / קומקום", "issue", "תקלות", ["מיקרוגל", "קומקום", "מכונת קפה", "טוסטר", "תנור"]),
    _icon("🐜", "מזיקים", "issue", "תקלות", ["נמלים", "ג'וקים", "מזיקים", "הדברה"]),
    _icon("🔊", "רעש", "issue", "תקלות", ["רעש", "רועש", "רעשים"]),
    _icon("🧯", "בטיחות", "issue", "תקלות", ["מטף", "בטיחות", "אזעקה", "גלאי עשן"]),
    _icon("🚗", "חניה", "issue", "תקלות", ["חניה", "חנייה", "חניון"]),
    _icon("🔧", "תיקון כללי", "issue", "תקלות", ["תיקון", "שבור", "שבורה", "תקול", "תקולה", "לא עובד"]),
    # --- Neutral defaults (always selectable) ---
    _icon("🛒", "כללי (קניות)", "supply", "כללי", []),
    _icon("🛠️", "כללי (תחזוקה)", "issue", "כללי", []),
    _icon("📦", "חבילה / אחר", "supply", "כללי", ["חבילה", "משלוח"]),
    _icon("⭐", "מיוחד", "supply", "כללי", []),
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
