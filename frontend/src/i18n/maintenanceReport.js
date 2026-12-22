/*
 * Texts of the public maintenance report page (/m/:token) in Hebrew and English.
 * Hebrew is the default; ?lang=en (or the toggle) switches to English.
 *
 * Catalog item names come from the server: each item carries `name_en` (typed by an
 * admin, or translated automatically and cached; see backend/app/services/maintenance_translate.py).
 * When it is empty the Hebrew name is shown.
 */

export const LANGS = ['he', 'en'];
export const LANG_DIR = { he: 'rtl', en: 'ltr' };

export const itemName = (item, lang) => (lang === 'en' && item.name_en) || item.name;

export const STRINGS = {
  he: {
    pageTitle: 'דיווח תחזוקה שוטפת',
    langToggle: 'שפה',
    title: 'תחזוקה שוטפת',
    subtitle: 'נגמר החלב? המזגן שוב עושה פרצופים? ספרו לנו בכמה לחיצות 😉',
    loading: 'מחממים את הקומקום…',
    loadErrorTitle: 'לא ניתן לפתוח את הדיווח',
    loadError: 'לא ניתן לטעון את הדף כרגע. נסו שוב מאוחר יותר.',
    nameLabel: 'איך קוראים לך?',
    namePlaceholder: 'שם פרטי',
    officeLabel: 'באיזה משרד?',
    officeAria: 'משרד',
    offices: { big: 'המשרד הגדול', small: 'המשרד הקטן' },
    tabs: { supply: 'אוכל ושתייה', issue: 'תקלות ותחזוקה', other: 'פריט חדש / אחר' },
    tapIfMissing: 'לחצו אם חסר',
    markedMissing: 'סומן כחסר',
    tapToReport: 'לחצו לדיווח',
    reportedIssue: 'דווח כתקלה',
    notePlaceholder: 'הערה (לא חובה)',
    issuePlaceholder: 'מה קרה ואיפה? (בקצרה, בלי דרמות 🙂)',
    emptyList: 'הרשימה ריקה כרגע 🤷‍♀️ אפשר לדווח בלשונית "פריט חדש / אחר"',
    // photo
    addPhoto: 'צירוף תמונה',
    takePhoto: 'צילום תמונה',
    choosePhoto: 'בחירה מהגלריה / קובץ',
    replacePhoto: 'החלפה',
    removePhoto: 'הסרת התמונה',
    uploadingPhoto: 'מעלים…',
    photoAttached: 'תמונה צורפה',
    photoDecodeError: 'לא הצלחנו לקרוא את התמונה. נסו קובץ JPG או PNG.',
    photoTooLarge: 'התמונה גדולה מדי גם אחרי כיווץ.',
    photoUploadError: 'העלאת התמונה נכשלה. נסו שוב.',
    retry: 'נסו שוב',
    waitForPhotos: 'רגע, התמונות עוד עולות…',
    // other tab
    otherSupply: 'חסר משהו לקנות',
    otherIssue: 'תקלה אחרת',
    whatMissing: 'מה חסר?',
    whatIssue: 'מה התקלה?',
    supplyExample: 'למשל: קפסולות (בלי קפה אין עבודה ☕)',
    issueExample: 'למשל: הנורה במטבח מהבהבת כמו במסיבה 🪩',
    moreDetails: 'פרטים נוספים (לא חובה)',
    moreDetailsPlaceholder: 'כמות, מותג, מיקום…',
    addToReport: 'הוספה לדיווח',
    remove: 'הסרה',
    // footer
    missingName: 'רגע, איך קוראים לך? 🙂',
    missingOffice: 'שכחת לבחור משרד',
    missingItems: 'עוד לא בחרת כלום… הכל באמת בסדר? 😄',
    sending: 'שולחים…',
    send: 'שליחת דיווח',
    sendError: 'השליחה נכשלה. נסו שוב.',
    // done
    thanksTitle: (name) => `תודה רבה, ${name}!`,
    received: (n) => (n === 1 ? 'פריט התקבל' : 'פריטים התקבלו'),
    anotherReport: 'דיווח נוסף',
    thanks: {
      supply: 'נכנס לרשימת הקניות! בקנייה הקרובה זה חוזר למדף.',
      issue: 'התקלה נרשמה ותגיע למי שצריך. תודה שלא עברת בשתיקה!',
      other: 'קיבלנו! נבדוק ונטפל בהקדם.',
      mixed: 'הכל נרשם, נטפל בכל דבר בתורו.',
    },
  },
  en: {
    pageTitle: 'Office maintenance report',
    langToggle: 'Language',
    title: 'Office maintenance',
    subtitle: 'Out of milk? AC acting up again? Tell us in a few taps 😉',
    loading: 'Warming up the kettle…',
    loadErrorTitle: "Can't open the report",
    loadError: "The page can't be loaded right now. Please try again later.",
    nameLabel: "What's your name?",
    namePlaceholder: 'First name',
    officeLabel: 'Which office?',
    officeAria: 'Office',
    offices: { big: 'Big office', small: 'Small office' },
    tabs: { supply: 'Food & drinks', issue: 'Issues & maintenance', other: 'New / other item' },
    tapIfMissing: 'Tap if missing',
    markedMissing: 'Marked as missing',
    tapToReport: 'Tap to report',
    reportedIssue: 'Reported as an issue',
    notePlaceholder: 'Note (optional)',
    issuePlaceholder: 'What happened and where? (briefly 🙂)',
    emptyList: 'The list is empty right now 🤷‍♀️ You can report under "New / other item"',
    addPhoto: 'Add a photo',
    takePhoto: 'Take photo',
    choosePhoto: 'Choose from gallery / file',
    replacePhoto: 'Replace',
    removePhoto: 'Remove photo',
    uploadingPhoto: 'Uploading…',
    photoAttached: 'Photo attached',
    photoDecodeError: "We couldn't read this image. Try a JPG or PNG file.",
    photoTooLarge: 'The image is too large, even after compressing.',
    photoUploadError: 'Photo upload failed. Please try again.',
    retry: 'Retry',
    waitForPhotos: 'Hold on, photos are still uploading…',
    otherSupply: 'Something to buy',
    otherIssue: 'Another issue',
    whatMissing: "What's missing?",
    whatIssue: "What's the issue?",
    supplyExample: 'e.g. coffee capsules (no coffee, no work ☕)',
    issueExample: 'e.g. the kitchen light flickers like a party 🪩',
    moreDetails: 'More details (optional)',
    moreDetailsPlaceholder: 'Amount, brand, location…',
    addToReport: 'Add to report',
    remove: 'Remove',
    missingName: "Wait, what's your name? 🙂",
    missingOffice: 'You forgot to pick an office',
    missingItems: "Nothing selected yet… is everything really fine? 😄",
    sending: 'Sending…',
    send: 'Send report',
    sendError: 'Sending failed. Please try again.',
    thanksTitle: (name) => `Thank you, ${name}!`,
    received: (n) => (n === 1 ? 'item received' : 'items received'),
    anotherReport: 'Another report',
    thanks: {
      supply: "It's on the shopping list! It'll be back on the shelf after the next run.",
      issue: "The issue is logged and will reach the right person. Thanks for speaking up!",
      other: "Got it! We'll look into it soon.",
      mixed: "All logged. We'll take care of each item in turn.",
    },
  },
};

/*
 * English messages by HTTP status for errors from the public endpoints, whose
 * texts come back in Hebrew from the server. Hebrew mode shows the server's own text.
 */
export const EN_HTTP_ERRORS = {
  404: 'This link is no longer valid. Ask HR for the current link.',
  413: 'The image is too large.',
  415: 'Only images can be attached (JPG, PNG or WEBP).',
  422: 'Some selected items are no longer available. Refresh the page and try again.',
  429: 'Too many requests. Please wait a few minutes and try again.',
};
