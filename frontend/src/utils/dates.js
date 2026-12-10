/*
 * Date-only helpers working on "YYYY-MM-DD" strings.
 * All math is done in UTC so local time zones / DST never shift the day.
 */

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})/;

const parseIso = (iso) => {
  const m = ISO_RE.exec(String(iso || ''));
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
};

const toIso = (d) => d.toISOString().slice(0, 10);

/* "2026-01-01" + 105 -> "2026-04-16"; returns '' for a missing/invalid date */
export function addDaysIso(iso, days) {
  const d = parseIso(iso);
  if (!d) return '';
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

/* 0 = Sunday … 6 = Saturday, or null for an invalid date */
export function weekdayOfIso(iso) {
  const d = parseIso(iso);
  return d ? d.getUTCDay() : null;
}

/*
 * Israeli work week (Sunday–Thursday): Friday and Saturday move back to Thursday.
 */
export function toIsraeliWorkday(iso) {
  const day = weekdayOfIso(iso);
  if (day === 5) return addDaysIso(iso, -1); // Friday -> Thursday
  if (day === 6) return addDaysIso(iso, -2); // Saturday -> Thursday
  return iso;
}

/*
 * A wall-clock time on a date in the *browser's* time zone, as a UTC ISO string:
 * ("2026-05-07", "10:00") in Israel (UTC+3) -> "2026-05-07T07:00:00Z".
 * An explicit "Z" timestamp can't be misread as another zone by Outlook.
 */
export function localDateTimeToUtc(isoDate, hhmm) {
  const m = ISO_RE.exec(String(isoDate || ''));
  const t = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
  if (!m || !t) return '';
  const local = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(t[1]), Number(t[2]));
  return Number.isNaN(local.getTime()) ? '' : local.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/* Maternity leave in Israel: 15 weeks from the birth date */
export const MATERNITY_LEAVE_DAYS = 15 * 7;
/* Follow-up call with the employee about her return: 13 weeks after the birth */
export const RETURN_FOLLOWUP_DAYS = 13 * 7;

export const expectedReturnDate = (birthIso) => addDaysIso(birthIso, MATERNITY_LEAVE_DAYS);

/* 13 weeks after the birth, moved back to Thursday if it lands on a weekend */
export const returnFollowupDate = (birthIso) => {
  const target = addDaysIso(birthIso, RETURN_FOLLOWUP_DAYS);
  return target ? toIsraeliWorkday(target) : '';
};

/* Today's date in the *browser's* local time zone as "YYYY-MM-DD"
   (not toISOString(), which is UTC and can be a day off around midnight) */
export function localTodayIso() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/*
 * "Call her" follow-up reminder: the next day, skipping days the reminder may
 * not land on. Adjust CALL_REMINDER_SKIP_DAYS to change the rule
 * (0 = Sunday … 6 = Saturday). With the Israeli weekend [5, 6]:
 *   Sun→Mon, Mon→Tue, Tue→Wed, Wed→Thu, Thu→Sun, Fri→Sun, Sat→Sun.
 * Add 4 to also move Thursday reminders to Sunday.
 */
export const CALL_REMINDER_SKIP_DAYS = [5, 6];

export function nextCallReminderDate(fromIso = localTodayIso()) {
  let target = addDaysIso(fromIso, 1);
  // Bounded loop: a misconfigured list that skips every day can't hang the page
  for (let i = 0; target && i < 7 && CALL_REMINDER_SKIP_DAYS.includes(weekdayOfIso(target)); i++) {
    target = addDaysIso(target, 1);
  }
  return target;
}

/* "2026-12-13" -> "יום ראשון" (weekday name in Hebrew; '' for an invalid date) */
export function hebrewWeekday(iso) {
  const day = weekdayOfIso(iso);
  if (day === null) return '';
  return ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'].map((d) => `יום ${d}`)[day];
}
