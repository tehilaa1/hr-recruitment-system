import { formatIsoDate } from '../constants/maternityColumns';

/*
 * Maternity message templates.
 *
 * Templates are plain text with {placeholders}. The defaults below are used
 * unless the user saved their own text in the maternity settings
 * (settings.templates; an empty string there = "use the default").
 */

/* Placeholder -> label shown in the settings screen.
   Keys must match TEMPLATE_PLACEHOLDERS in backend/app/models/maternity.py
   (enforced by backend/tests/test_maternity_fields_sync.py). */
export const TEMPLATE_PLACEHOLDERS = {
  name: 'שם העובדת',
  phone: 'טלפון',
  company: 'שם החברה',
  company_email: 'מייל חברה',
  birth_date: 'תאריך לידה',
  baby_gender: 'בן / בת',
  baby_phrase: '״בנה״ / ״בתה״ / ״התינוק/ת״',
  baby_heart: 'לב בצבע לפי בן/בת (💙 / 💗)',
  expected_return_date: 'תאריך חזרה משוער',
  gift_address: 'כתובת למתנה',
  delivery_contact: 'איש קשר לשליח',
  attendance_updated: 'עודכן בנוכחות (כן/לא)',
  notes: 'הערות',
};

/* The two update-message types the user can choose between */
export const MESSAGE_TYPES = [
  {
    key: 'initial',
    label: 'הודעת עדכון ראשונית',
    description: 'הודעה קצרה: העובדת ילדה, ובימים הקרובים נדבר איתה לקבלת הפרטים',
  },
  {
    key: 'full',
    label: 'הודעה עם הפרטים המלאים',
    description: 'כל הפרטים: תאריך לידה, בן/בת, תאריך חזרה, פרטי קשר ומשלוח מתנה',
  },
];

/* Built-in texts. Keys must match MaternityTemplates in the backend (enforced by test). */
export const DEFAULT_TEMPLATES = {
  initial_subject: 'עדכון: {name} ילדה',
  initial_body: [
    'שלום לכולם,',
    '',
    'שמחים לעדכן ש{name} ילדה. מזל טוב! 🎉',
    'חברה: {company}',
    '',
    'בימים הקרובים נדבר איתה כדי לקבל את כל הפרטים, ונעדכן אתכם בהמשך.',
    '',
    'תודה,',
  ].join('\n'),
  full_subject: 'עדכון חופשת לידה – {name}',
  full_body: [
    'שלום לכולם,',
    '',
    'לעדכונכם, {name} יצאה לחופשת לידה.',
    '',
    'פרטי העובדת:',
    '• שם: {name}',
    '• חברה: {company}',
    '• תאריך לידה: {birth_date}',
    '• הרך הנולד: {baby_gender}',
    '• תאריך חזרה משוער: {expected_return_date}',
    '• טלפון: {phone}',
    '• מייל חברה: {company_email}',
    '• עודכן בנוכחות: {attendance_updated}',
    '',
    'משלוח מתנה:',
    '• כתובת: {gift_address}',
    '• איש קשר לשליח: {delivery_contact}',
    '',
    'הערות: {notes}',
    '',
    'תודה,',
  ].join('\n'),
  teams_announcement: [
    '🎉👶 מזל טוב! 👶🎉',
    '',
    'בשמחה רבה אנו מבשרים על הולדת {baby_phrase} של {name} ({birth_date})!',
    '',
    'מאחלים ל{name} ולכל המשפחה המון מזל טוב, בריאות, נחת ושמחה 💐',
    'מחכים לראותך בחזרה! {baby_heart}',
    'באהבה, מכל הצוות ב{company}',
  ].join('\n'),
};

const orDash = (v) => (v && String(v).trim()) || '—';

/* One-line value: collapse line breaks / repeated spaces (e.g. a pasted company name) */
const oneLine = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

/* "בנה" / "בתה" / "התינוק/ת" — for phrases like "הולדת בנה של דנה" */
const babyPhrase = (gender) => (gender === 'בן' ? 'בנה' : gender === 'בת' ? 'בתה' : 'התינוק/ת');

/* Values for every placeholder, taken from a maternity record */
export function templateValues(record) {
  const r = record ?? {};
  return {
    name: orDash(r.name),
    phone: orDash(r.phone),
    company: orDash(oneLine(r.company)),
    company_email: orDash(r.company_email),
    birth_date: orDash(formatIsoDate(r.birth_date)),
    baby_gender: orDash(r.baby_gender),
    baby_phrase: babyPhrase(r.baby_gender),
    baby_heart: r.baby_gender === 'בן' ? '💙' : r.baby_gender === 'בת' ? '💗' : '💛',
    expected_return_date: orDash(formatIsoDate(r.expected_return_date)),
    gift_address: orDash(r.gift_address),
    delivery_contact: orDash(
      [r.delivery_contact_name, r.delivery_contact_phone].filter((v) => v && String(v).trim()).join(' – ')
    ),
    attendance_updated: r.attendance_updated ? 'כן' : 'לא',
    notes: orDash(r.notes),
  };
}

/* Replace {placeholders}; unknown ones are left as typed so mistakes stay visible */
export function renderTemplate(template, record) {
  const values = templateValues(record);
  return String(template ?? '').replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(values, key) ? values[key] : match
  );
}

/* The saved custom text for a template, or the built-in default */
export const effectiveTemplate = (settings, key) =>
  settings?.templates?.[key]?.trim() ? settings.templates[key] : DEFAULT_TEMPLATES[key];

const NOTES_PLACEHOLDER = '{notes}';
const OTHER_PLACEHOLDER_RE = /\{\w+\}/;

/* Optional fields: shown in messages only when filled in */
const OPTIONAL_FIELDS = ['notes', 'company'];
const isFilled = (v) => Boolean(v && String(v).trim());

/* Drop an empty optional {placeholder}: a line whose only placeholder it is
   (e.g. "חברה: {company}") is removed; on a line with other placeholders too,
   only the placeholder itself is removed, so e.g. "{name} {notes}" keeps the name */
function dropPlaceholder(text, placeholder) {
  const lines = text.split('\n');
  const kept = lines.flatMap((line) => {
    if (!line.includes(placeholder)) return [line];
    const rest = line.split(placeholder).join('');
    return OTHER_PLACEHOLDER_RE.test(rest) ? [rest.trimEnd()] : [];
  });
  if (kept.length === lines.length) return kept.join('\n');
  return kept.join('\n').replace(/\n{3,}/g, '\n\n'); // don't leave a double gap where the line was
}

/*
 * Optional fields (notes "הערות", company "חברה") appear in messages only when
 * filled in:
 *   - empty  -> see dropPlaceholder above
 *   - filled -> rendered where the placeholder is; with appendIfMissing, a
 *               custom template without {notes} gets the notes appended as a
 *               "הערות:" section
 */
export function withOptionalFields(template, record, { appendIfMissing = false } = {}) {
  let text = String(template ?? '');
  for (const key of OPTIONAL_FIELDS) {
    if (!isFilled(record?.[key])) text = dropPlaceholder(text, `{${key}}`);
  }
  if (appendIfMissing && isFilled(record?.notes) && !text.includes(NOTES_PLACEHOLDER)) {
    return `${text.trimEnd()}\n\nהערות: ${NOTES_PLACEHOLDER}`;
  }
  return text;
}

/* "הוספת ההערה להודעה": is the note already in the message text? */
export const messageHasNote = (body, note) =>
  isFilled(note) && String(body ?? '').includes(String(note).trim());

const SIGN_OFF_RE = /^\s*(תודה|בברכה|תודה רבה)[,.!]?\s*$/;

/*
 * Insert the note as a "הערות:" line into an (possibly hand-edited) message:
 * before a trailing sign-off such as "תודה," when there is one, otherwise at
 * the end. A message that already contains the note is returned unchanged.
 */
export function insertNoteIntoMessage(body, note) {
  const text = String(body ?? '');
  if (!isFilled(note) || messageHasNote(text, note)) return text;
  const noteBlock = `הערות: ${String(note).trim()}`;
  const lines = text.replace(/\s+$/, '').split('\n');
  const last = lines.length - 1;
  if (last > 0 && SIGN_OFF_RE.test(lines[last])) {
    const before = lines.slice(0, last).join('\n').replace(/\s+$/, '');
    return `${before}\n\n${noteBlock}\n\n${lines[last]}`;
  }
  return lines.join('\n') ? `${lines.join('\n')}\n\n${noteBlock}` : noteBlock;
}

/* Email for one of MESSAGE_TYPES ("initial" | "full") */
export function buildMaternityMessage(type, record, settings) {
  const notesOpts = { appendIfMissing: type === 'full' };
  return {
    subject: renderTemplate(withOptionalFields(effectiveTemplate(settings, `${type}_subject`), record), record),
    body: renderTemplate(
      withOptionalFields(effectiveTemplate(settings, `${type}_body`), record, notesOpts),
      record
    ),
  };
}

/* Celebratory announcement for the general Teams channel */
export const buildTeamsAnnouncement = (record, settings) =>
  renderTemplate(withOptionalFields(effectiveTemplate(settings, 'teams_announcement'), record), record);

/* Clipboard with a fallback for older browsers / non-secure contexts */
export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}
