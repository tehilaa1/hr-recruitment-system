/*
 * Office maintenance ("תחזוקה שוטפת") — shared constants.
 * OFFICES, ISSUE_STATUSES and the text limits must match backend/app/models/maintenance.py
 * (enforced by backend/tests/test_maintenance.py).
 */

export const OFFICES = [
  { key: 'big', label: 'המשרד הגדול', emoji: '🏢' },
  { key: 'small', label: 'המשרד הקטן', emoji: '🏠' },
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

/*
 * Colors of the module. Full class strings (not built dynamically) so Tailwind keeps them.
 *   supply = food & drinks (emerald), issue = issues (orange), other = new item (violet)
 */
export const KIND_THEME = {
  supply: {
    label: 'אוכל ושתייה',
    emoji: '🍎',
    tile: 'bg-emerald-50',
    tileSelected: 'bg-emerald-100',
    card: 'border-emerald-400 bg-emerald-50/50 ring-emerald-100',
    check: 'bg-emerald-500',
    text: 'text-emerald-700',
    tab: 'bg-emerald-500 text-white shadow-emerald-200',
    count: 'bg-emerald-500 text-white',
    soft: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    focus: 'focus:ring-emerald-300',
    ring: 'ring-emerald-500',
    gradient: 'from-emerald-400 to-teal-500',
  },
  issue: {
    label: 'תקלות ותחזוקה',
    emoji: '🛠️',
    tile: 'bg-orange-50',
    tileSelected: 'bg-orange-100',
    card: 'border-orange-400 bg-orange-50/50 ring-orange-100',
    check: 'bg-orange-500',
    text: 'text-orange-700',
    tab: 'bg-orange-500 text-white shadow-orange-200',
    count: 'bg-orange-500 text-white',
    soft: 'bg-orange-50 text-orange-700 border-orange-200',
    focus: 'focus:ring-orange-300',
    ring: 'ring-orange-500',
    gradient: 'from-orange-400 to-amber-500',
  },
  other: {
    label: 'פריט חדש / אחר',
    emoji: '✍️',
    tile: 'bg-violet-50',
    tileSelected: 'bg-violet-100',
    card: 'border-violet-400 bg-violet-50/50 ring-violet-100',
    check: 'bg-violet-500',
    text: 'text-violet-700',
    tab: 'bg-violet-500 text-white shadow-violet-200',
    count: 'bg-violet-500 text-white',
    soft: 'bg-violet-50 text-violet-700 border-violet-200',
    focus: 'focus:ring-violet-300',
    ring: 'ring-violet-500',
    gradient: 'from-violet-400 to-fuchsia-500',
  },
};

export const OFFICE_THEME = {
  big: {
    chip: 'bg-sky-50 text-sky-700 border-sky-200',
    active: 'border-sky-400 bg-sky-50 text-sky-800 ring-sky-100',
    tile: 'bg-sky-100',
    dot: 'bg-sky-500',
  },
  small: {
    chip: 'bg-pink-50 text-pink-700 border-pink-200',
    active: 'border-pink-400 bg-pink-50 text-pink-800 ring-pink-100',
    tile: 'bg-pink-100',
    dot: 'bg-pink-500',
  },
};
export const officeTheme = (key) => OFFICE_THEME[key] || OFFICE_THEME.big;
