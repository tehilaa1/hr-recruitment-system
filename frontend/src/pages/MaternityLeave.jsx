import { useEffect, useMemo, useState } from 'react';
import {
  Baby,
  BellRing,
  CalendarClock,
  CalendarPlus,
  ClipboardX,
  Download,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { apiErrorMessage, maternityApi, saveDownload } from '../api/client';
import CompleteToggle from '../components/CompleteToggle';
import Navbar from '../components/Navbar';
import MaternityActionsModal from '../components/maternity/MaternityActionsModal';
import MaternityFormModal from '../components/maternity/MaternityFormModal';
import MaternitySettingsModal from '../components/maternity/MaternitySettingsModal';
import { MATERNITY_COLUMNS, formatIsoDate } from '../constants/maternityColumns';
import { addDaysIso, localTodayIso, returnFollowupDate } from '../utils/dates';
import { buildMaternityReminderUrl, openInNewTab } from '../utils/outlook';

const RETURN_SOON_DAYS = 30;

/*
 * Quick filters. Dates are compared as local "YYYY-MM-DD" strings, so
 * today / tomorrow / +30 days never shift because of UTC offsets.
 * Only open records count: employees who already returned are done.
 */
const isOpen = (r) => !r.is_completed;
const returnsBetween = (r, from, to) =>
  Boolean(r.expected_return_date) && r.expected_return_date.slice(0, 10) >= from && r.expected_return_date.slice(0, 10) <= to;

const QUICK_FILTERS = [
  {
    key: 'notUpdated',
    label: 'טרם עודכנו בנוכחות',
    icon: ClipboardX,
    match: (r) => isOpen(r) && !r.attendance_updated,
    activeClass: 'bg-amber-500 border-amber-500 text-white',
    idleClass: 'border-amber-200 text-amber-700 hover:bg-amber-50',
  },
  {
    key: 'returningSoon',
    label: `חוזרות ב-${RETURN_SOON_DAYS} הימים הקרובים`,
    icon: CalendarClock,
    match: (r, today) => isOpen(r) && returnsBetween(r, today, addDaysIso(today, RETURN_SOON_DAYS)),
    // Soonest return first
    sort: (a, b) => a.expected_return_date.localeCompare(b.expected_return_date),
    activeClass: 'bg-emerald-600 border-emerald-600 text-white',
    idleClass: 'border-emerald-200 text-emerald-700 hover:bg-emerald-50',
  },
];
const quickFilterByKey = Object.fromEntries(QUICK_FILTERS.map((f) => [f.key, f]));

const Empty = () => <span className="text-gray-300">—</span>;

/* Active records first; completed ("יולדת חזרה") ones sink to the bottom, order otherwise kept */
const activeFirst = (list) =>
  list
    .map((r, i) => [r, i])
    .sort(([a, ai], [b, bi]) => Number(!!a.is_completed) - Number(!!b.is_completed) || ai - bi)
    .map(([r]) => r);

/* Opens a pre-filled Outlook event 13 weeks after the birth (weekends -> Thursday) */
function ReminderButton({ record }) {
  const date = returnFollowupDate(record.birth_date);
  return (
    <button
      type="button"
      disabled={!date}
      onClick={() => openInNewTab(buildMaternityReminderUrl(record))}
      title={
        date
          ? `תזכורת ביומן Outlook ל-${formatIsoDate(date)} (13 שבועות מהלידה) – יצירת קשר לבדיקת מועד החזרה`
          : 'יש להזין תאריך לידה כדי ליצור תזכורת'
      }
      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-violet-200 text-violet-600 hover:bg-violet-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
    >
      <CalendarPlus className="h-3.5 w-3.5" />
      תזכורת ב-Outlook
    </button>
  );
}

/* Banner: who is expected back today / tomorrow. Hidden when nobody is. */
function ReturnsBanner({ today, tomorrow, onSelect }) {
  if (!today.length && !tomorrow.length) return null;
  const groups = [
    { key: 'today', title: 'חוזרות היום', list: today, chip: 'bg-white border-emerald-300 text-emerald-800' },
    { key: 'tomorrow', title: 'חוזרות מחר', list: tomorrow, chip: 'bg-white border-sky-300 text-sky-800' },
  ].filter((g) => g.list.length);

  return (
    <div role="status" className="bg-gradient-to-l from-emerald-50 to-sky-50 border border-emerald-200 rounded-2xl p-4 sm:p-5">
      <div className="flex items-center gap-2 mb-3">
        <div className="rounded-xl p-2 bg-emerald-100 text-emerald-600">
          <BellRing className="h-5 w-5" />
        </div>
        <h2 className="text-sm font-bold text-gray-900">
          חוזרות היום או מחר
          <span className="mr-1 font-normal text-gray-500">({today.length + tomorrow.length})</span>
        </h2>
      </div>
      <div className="space-y-2.5">
        {groups.map((g) => (
          <div key={g.key} className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-gray-600 min-w-[80px]">
              {g.title} · {formatIsoDate(g.list[0].expected_return_date)}
            </span>
            {g.list.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelect(r)}
                title="פתיחת הרשומה לעריכה"
                className={`flex items-center gap-1.5 border rounded-full px-3 py-1 text-xs font-medium hover:shadow-sm transition-shadow ${g.chip}`}
              >
                <span className="font-semibold">{r.name || 'ללא שם'}</span>
                {r.phone && (
                  <span dir="ltr" className="font-mono text-[11px] opacity-70">
                    {r.phone}
                  </span>
                )}
                {!r.attendance_updated && (
                  <span className="text-[10px] bg-amber-100 text-amber-700 rounded-full px-1.5">טרם עודכנה בנוכחות</span>
                )}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* Quick-filter chip with a count badge; clicking the active one clears it */
function QuickFilterChip({ filter, count, active, onClick }) {
  const Icon = filter.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-1.5 border rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
        active ? filter.activeClass : filter.idleClass
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      {filter.label}
      <span
        className={`min-w-[20px] rounded-full px-1.5 text-[11px] font-bold ${
          active ? 'bg-white/25' : 'bg-gray-100 text-gray-600'
        }`}
      >
        {count}
      </span>
      {active && <X className="h-3 w-3" />}
    </button>
  );
}

function StatCard({ title, value, icon: Icon, colorClass, onClick, active }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-pressed={onClick ? active : undefined}
      className={`bg-white rounded-2xl border shadow-sm p-5 flex items-center gap-4 text-right transition-colors ${
        active ? 'border-pink-300 ring-1 ring-pink-200' : 'border-gray-100'
      } ${onClick ? 'hover:border-gray-200 cursor-pointer' : ''}`}
    >
      <div className={`rounded-xl p-3 ${colorClass}`}>
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <p className="text-xs text-gray-500 font-medium">{title}</p>
        <p className="text-2xl font-bold text-gray-900 leading-tight">{value}</p>
      </div>
    </Tag>
  );
}

/* Renders one table cell according to the column type */
function Cell({ col, record, onToggle, toggling }) {
  const value = record[col.key];

  switch (col.type) {
    case 'group': {
      const parts = col.fields.map((f) => record[f.key]).filter(Boolean);
      if (!parts.length) return <Empty />;
      return (
        <div className="leading-tight">
          {parts.map((p, i) => (
            <div key={i} className={i ? 'text-xs text-gray-500 font-mono' : 'text-gray-700'}>
              {p}
            </div>
          ))}
        </div>
      );
    }
    case 'date':
      return value ? <span className="whitespace-nowrap">{formatIsoDate(value)}</span> : <Empty />;
    case 'tel':
      return value ? (
        <a href={`tel:${value}`} className="font-mono text-xs tracking-wider hover:text-pink-600" dir="ltr">
          {value}
        </a>
      ) : (
        <Empty />
      );
    case 'email':
      return value ? (
        <a href={`mailto:${value}`} className="text-blue-600 hover:underline text-xs" title={value}>
          {value}
        </a>
      ) : (
        <Empty />
      );
    case 'choice':
      return value ? (
        <span
          className={`px-2.5 py-1 rounded-full text-xs font-medium border whitespace-nowrap ${
            value === 'בן'
              ? 'bg-sky-50 text-sky-700 border-sky-200'
              : 'bg-pink-50 text-pink-700 border-pink-200'
          }`}
        >
          {value}
        </span>
      ) : (
        <Empty />
      );
    case 'boolean':
      return (
        <button
          type="button"
          disabled={toggling}
          onClick={() => onToggle(record, col.key)}
          title="לחצו לשינוי"
          className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-opacity hover:opacity-80 disabled:opacity-50 ${
            value
              ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
              : 'bg-amber-50 text-amber-700 border-amber-200'
          }`}
        >
          {value ? 'כן' : 'לא'}
        </button>
      );
    default:
      return value ? (
        <span className="block truncate max-w-[220px]" title={value}>
          {value}
        </span>
      ) : (
        <Empty />
      );
  }
}

export default function MaternityLeave() {
  const [records, setRecords] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState('');
  const [quickFilter, setQuickFilter] = useState(null); // null = all, else a QUICK_FILTERS key
  const [togglingId, setTogglingId] = useState(null);
  const [exporting, setExporting] = useState(false);

  const [formRecord, setFormRecord] = useState(undefined); // undefined = closed, null = new
  const [actionsId, setActionsId] = useState(null);
  // Looked up live, so changes saved elsewhere (e.g. notes) show up in the open modal
  const actionsRecord = actionsId ? records.find((r) => r.id === actionsId) ?? null : null;
  const [settingsTab, setSettingsTab] = useState(null); // null = closed, else the tab to open

  const fetchAll = async () => {
    setLoading(true);
    setError(false);
    try {
      const [recRes, setRes] = await Promise.all([maternityApi.list(), maternityApi.getSettings()]);
      setRecords(recRes.data);
      setSettings(setRes.data);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleSaved = (saved, isEdit) =>
    setRecords((prev) => (isEdit ? prev.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...prev]));

  const handleDelete = async (record) => {
    if (!window.confirm(`למחוק את ${record.name} מהטבלה?`)) return;
    try {
      await maternityApi.remove(record.id);
      setRecords((prev) => prev.filter((r) => r.id !== record.id));
    } catch {
      alert('שגיאה במחיקה');
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      saveDownload(await maternityApi.exportExcel(), 'maternity_leaves.xlsx');
    } catch (err) {
      alert(apiErrorMessage(err, 'שגיאה בייצוא לאקסל'));
    } finally {
      setExporting(false);
    }
  };

  /* Optimistic yes/no toggle with rollback */
  const handleToggle = async (record, key) => {
    const previous = Boolean(record[key]);
    const next = !previous;
    setRecords((prev) => prev.map((r) => (r.id === record.id ? { ...r, [key]: next } : r)));
    setTogglingId(record.id);
    try {
      await maternityApi.update(record.id, { [key]: next });
    } catch {
      // Only roll back if nothing newer has replaced our optimistic value meanwhile
      setRecords((prev) =>
        prev.map((r) => (r.id === record.id && Boolean(r[key]) === next ? { ...r, [key]: previous } : r))
      );
      alert('שגיאה בעדכון – הערך הוחזר');
    } finally {
      setTogglingId(null);
    }
  };

  const today = localTodayIso();

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const quick = quickFilterByKey[quickFilter];
    let matching = q
      ? records.filter((r) =>
          [r.name, r.phone, r.company, r.company_email, r.notes].some((v) => String(v || '').toLowerCase().includes(q))
        )
      : records;
    if (quick) {
      matching = matching.filter((r) => quick.match(r, today));
      if (quick.sort) matching = [...matching].sort(quick.sort);
    }
    return activeFirst(matching);
  }, [records, filter, quickFilter, today]);

  const completedCount = useMemo(() => filtered.filter((r) => r.is_completed).length, [filtered]);

  /* Stats count only open records: employees who already returned are done */
  const stats = useMemo(() => {
    const active = records.filter(isOpen);
    const counts = Object.fromEntries(
      QUICK_FILTERS.map((f) => [f.key, records.filter((r) => f.match(r, today)).length])
    );
    return { total: active.length, returned: records.length - active.length, ...counts };
  }, [records, today]);

  const returns = useMemo(() => {
    const tomorrow = addDaysIso(today, 1);
    const active = records.filter(isOpen);
    return {
      today: active.filter((r) => returnsBetween(r, today, today)),
      tomorrow: active.filter((r) => returnsBetween(r, tomorrow, tomorrow)),
    };
  }, [records, today]);

  const toggleQuickFilter = (key) => setQuickFilter((cur) => (cur === key ? null : key));

  return (
    <div className="min-h-dvh bg-gray-50">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">מעקב חופשות לידה</h1>
            <p className="text-sm text-gray-400 mt-1">ניהול עובדים/ות בחופשת לידה ושליחת עדכונים</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleExport}
              disabled={exporting || records.length === 0}
              title="ייצוא כל הרשומות לאקסל — ללא כתובת למשלוח מתנה ופרטי איש קשר למשלוח"
              className="flex items-center gap-2 border border-gray-200 text-gray-600 hover:bg-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              ייצוא Excel
            </button>
            <button
              onClick={() => setSettingsTab('recipients')}
              className="flex items-center gap-2 border border-gray-200 text-gray-600 hover:bg-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors"
            >
              <Settings className="h-4 w-4" />
              הגדרות ותבניות הודעות
            </button>
            <button
              onClick={() => setFormRecord(null)}
              className="flex items-center gap-2 bg-pink-600 hover:bg-pink-700 text-white px-4 py-2.5 rounded-xl font-semibold text-sm transition-colors shadow-sm"
            >
              <Plus className="h-4 w-4" />
              הוספת רשומה
            </button>
          </div>
        </div>

        <ReturnsBanner today={returns.today} tomorrow={returns.tomorrow} onSelect={setFormRecord} />

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard title="בחופשת לידה" value={stats.total} icon={Baby} colorClass="bg-pink-50 text-pink-500" />
          <StatCard
            title="טרם עודכנו בנוכחות"
            value={stats.notUpdated}
            icon={ClipboardX}
            colorClass="bg-amber-50 text-amber-500"
            onClick={() => toggleQuickFilter('notUpdated')}
            active={quickFilter === 'notUpdated'}
          />
          <StatCard
            title={`חוזרים/ות ב-${RETURN_SOON_DAYS} הימים הקרובים`}
            value={stats.returningSoon}
            icon={CalendarClock}
            colorClass="bg-emerald-50 text-emerald-500"
            onClick={() => toggleQuickFilter('returningSoon')}
            active={quickFilter === 'returningSoon'}
          />
        </div>

        {/* Table card */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-gray-100">
            <h2 className="text-base font-bold text-gray-900">
              רשומות {records.length > 0 && <span className="text-gray-400 font-normal">({filtered.length})</span>}
              {stats.returned > 0 && (
                <span className="mr-2 text-xs font-normal text-emerald-600">· {stats.returned} חזרו לעבודה</span>
              )}
            </h2>
            <div className="relative w-full max-w-xs">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="סינון לפי שם, טלפון, מייל..."
                className="w-full bg-gray-100 focus:bg-white border border-transparent focus:border-pink-300 rounded-xl py-2 pr-9 pl-3 text-sm outline-none"
              />
            </div>
          </div>

          {/* Quick filters */}
          <div className="flex flex-wrap items-center gap-2 px-6 py-3 border-b border-gray-100 bg-gray-50/40">
            <button
              type="button"
              onClick={() => setQuickFilter(null)}
              aria-pressed={!quickFilter}
              className={`border rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                !quickFilter ? 'bg-gray-800 border-gray-800 text-white' : 'border-gray-200 text-gray-600 hover:bg-gray-100'
              }`}
            >
              הכל
              <span className="mr-1.5 opacity-70">{records.length}</span>
            </button>
            {QUICK_FILTERS.map((f) => (
              <QuickFilterChip
                key={f.key}
                filter={f}
                count={stats[f.key]}
                active={quickFilter === f.key}
                onClick={() => toggleQuickFilter(f.key)}
              />
            ))}
          </div>

          {loading ? (
            <div className="flex justify-center py-20">
              <Loader2 className="h-7 w-7 text-pink-500 animate-spin" />
            </div>
          ) : error ? (
            <div className="flex flex-col items-center py-20 gap-3">
              <p className="text-gray-500">שגיאה בטעינת הנתונים</p>
              <button onClick={fetchAll} className="flex items-center gap-2 text-sm text-pink-600 hover:underline">
                <RefreshCw className="h-4 w-4" />
                נסה שנית
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center py-20 gap-3 text-center">
              <div className="bg-pink-50 rounded-full p-4">
                <Baby className="h-8 w-8 text-pink-300" />
              </div>
              <p className="text-gray-500 font-medium">
                {records.length ? 'אין רשומות התואמות לסינון' : 'אין רשומות עדיין'}
              </p>
              {records.length > 0 && (quickFilter || filter) && (
                <button
                  onClick={() => {
                    setQuickFilter(null);
                    setFilter('');
                  }}
                  className="text-sm text-pink-600 hover:underline"
                >
                  ניקוי הסינון והצגת כל הרשומות
                </button>
              )}
              {!records.length && (
                <button onClick={() => setFormRecord(null)} className="text-sm text-pink-600 hover:underline">
                  הוספת הרשומה הראשונה
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-gray-50/80 border-b border-gray-200">
                    {MATERNITY_COLUMNS.map((col) => (
                      <th
                        key={col.key}
                        className={`px-4 py-3 text-right text-xs font-semibold text-gray-500 whitespace-nowrap ${col.tableWidth ?? ''}`}
                      >
                        {col.label}
                      </th>
                    ))}
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 whitespace-nowrap min-w-[170px]">
                      סיום טיפול
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 whitespace-nowrap">
                      פעולות
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map((r, idx) => (
                    <tr
                      key={r.id}
                      className={`transition-colors group ${
                        r.is_completed
                          ? 'bg-gray-50/80 [&>td:not(.keep-color)]:opacity-60 hover:bg-gray-100/70'
                          : 'hover:bg-pink-50/30'
                      } ${
                        // Divider between open records and employees who already returned
                        r.is_completed && idx === filtered.length - completedCount && idx > 0
                          ? 'border-t-2 border-t-gray-200'
                          : ''
                      }`}
                    >
                      {MATERNITY_COLUMNS.map((col) => (
                        <td
                          key={col.key}
                          className={`px-4 py-3 text-gray-700 align-middle ${
                            col.key === 'name' ? 'font-semibold text-gray-900 whitespace-nowrap' : ''
                          }`}
                        >
                          <Cell col={col} record={r} onToggle={handleToggle} toggling={togglingId === r.id} />
                        </td>
                      ))}
                      <td className="keep-color px-4 py-3 whitespace-nowrap">
                        <CompleteToggle
                          completed={!!r.is_completed}
                          disabled={togglingId === r.id}
                          onToggle={() => handleToggle(r, 'is_completed')}
                          label="סיום טיפול - יולדת חזרה"
                          doneLabel="חזרה לעבודה"
                          reopenLabel="פתיחה מחדש"
                          title="סמן שהעובדת חזרה לעבודה והטיפול הסתיים"
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <ReminderButton record={r} />
                          <button
                            onClick={() => setActionsId(r.id)}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-pink-600 hover:bg-pink-700 text-white transition-colors"
                          >
                            <Send className="h-3.5 w-3.5" />
                            שליחת עדכונים
                          </button>
                          <button
                            onClick={() => setFormRecord(r)}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
                            title="עריכה"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(r)}
                            className="p-1.5 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-opacity"
                            title="מחיקה"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {formRecord !== undefined && (
        <MaternityFormModal record={formRecord} onClose={() => setFormRecord(undefined)} onSaved={handleSaved} />
      )}
      {actionsRecord && (
        <MaternityActionsModal
          // Rebuild the texts if templates are edited from inside this modal
          key={JSON.stringify(settings?.templates ?? null)}
          record={actionsRecord}
          settings={settings}
          onClose={() => setActionsId(null)}
          onRecordUpdated={(saved) => handleSaved(saved, true)}
          onOpenSettings={(tab) => setSettingsTab(typeof tab === 'string' ? tab : 'recipients')}
        />
      )}
      {settingsTab && (
        <MaternitySettingsModal
          settings={settings}
          initialTab={settingsTab}
          onClose={() => setSettingsTab(null)}
          onSaved={setSettings}
        />
      )}
    </div>
  );
}
