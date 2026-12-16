/*
 * Office maintenance ("תחזוקה שוטפת") — shared constants.
 * OFFICES, ISSUE_STATUSES and the text limits must match backend/app/models/maintenance.py
 * (enforced by backend/tests/test_maintenance.py).
 */

export const OFFICES = [
  { key: 'big', label: 'המשרד הגדול' },
  { key: 'small', label: 'המשרד הקטן' },
];
export const officeLabel = (key) => OFFICES.find((o) => o.key === key)?.label || key;

export const ISSUE_STATUSES = [
  { value: 'לא טופל', badge: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500' },
  { value: 'בטיפול', badge: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' },
  { value: 'טופל', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' },
];
export const issueStatusStyle = (value) => ISSUE_STATUSES.find((s) => s.value === value) || ISSUE_STATUSES[0];

export const MAX_TEXT_LENGTH = 150; // note / issue description / free-text item
export const MAX_NAME_LENGTH = 40; // catalog item name
export const MAX_REPORTER_LENGTH = 40;
export const MAX_ITEMS_PER_REPORT = 20;

/* Full URL of the public report page for a link token */
export const maintenanceReportUrl = (token) => `${window.location.origin}/m/${token}`;
