import { useState } from 'react';
import { BookmarkPlus, Check, CheckCheck, ClipboardCopy, Loader2, MessageSquare, Users } from 'lucide-react';
import { apiErrorMessage, maintenanceApi } from '../../api/client';
import { OFFICES, officeLabel, officeTheme } from '../../constants/maintenance';
import { timeAgo } from '../../utils/timeAgo';
import ReportPhoto from './ReportPhoto';

function EntryRow({ entry, onPurchased, onAddToCatalog, busy }) {
  return (
    <li className="flex items-start gap-3 sm:gap-4 py-3.5">
      <span
        className={`h-12 w-12 flex-shrink-0 rounded-2xl flex items-center justify-center text-2xl ${entry.is_custom ? 'bg-violet-50' : 'bg-emerald-50'}`}
        aria-hidden="true"
      >
        {entry.icon}
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-gray-900 break-words">{entry.name}</span>
          {entry.count > 1 && (
            <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 rounded-full px-2 py-0.5" title="מספר הדיווחים בסבב הזה">
              ×{entry.count} דיווחים
            </span>
          )}
          {entry.is_custom && (
            <span className="text-[11px] bg-violet-50 text-violet-700 border border-violet-200 rounded-full px-2 py-0.5">פריט חדש</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-gray-500">
          {entry.reporters.length > 0 && (
            <span className="flex items-center gap-1">
              <Users className="h-3 w-3" />
              {entry.reporters.join(', ')}
            </span>
          )}
          <span>{timeAgo(entry.last_reported_at)}</span>
        </div>
        {entry.notes.length > 0 && (
          <ul className="mt-2 space-y-1">
            {entry.notes.map((n, i) => (
              <li key={i} className="flex items-start gap-1.5 text-xs text-gray-700 bg-amber-50 rounded-lg px-2 py-1">
                <MessageSquare className="h-3 w-3 mt-0.5 text-amber-500 flex-shrink-0" />
                <span className="flex-1 min-w-0 break-words">
                  {n.text || (n.photo_id && <span className="text-gray-500">צורפה תמונה</span>)}
                  {n.reporter && <span className="text-gray-400"> — {n.reporter}</span>}
                </span>
                {n.photo_id && <ReportPhoto photoId={n.photo_id} size="h-10 w-10" />}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-col sm:flex-row gap-1.5 flex-shrink-0">
        {entry.is_custom && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onAddToCatalog(entry)}
            title="הפריט יופיע מעכשיו ככפתור קבוע בקישור לעובדות"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-violet-200 bg-violet-50/50 text-violet-700 hover:bg-violet-100 disabled:opacity-50 transition-colors"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">הוסף לקטלוג הקבוע</span>
            <span className="sm:hidden">לקטלוג</span>
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => onPurchased(entry)}
          className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm shadow-emerald-200 disabled:opacity-50 transition-colors"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          סומן כנקנה
        </button>
      </div>
    </li>
  );
}

const listAsText = (entries) =>
  OFFICES.map((o) => {
    const items = entries.filter((e) => e.office === o.key);
    if (!items.length) return '';
    const lines = items.map((e) => {
      const notes = e.notes.map((n) => n.text).filter(Boolean).join('; ');
      return `• ${e.name}${e.count > 1 ? ` (×${e.count})` : ''}${notes ? ` — ${notes}` : ''}`;
    });
    return `🛒 ${o.label}:\n${lines.join('\n')}`;
  })
    .filter(Boolean)
    .join('\n\n');

/* The active shopping list. office: 'all' | 'big' | 'small' */
export default function ShoppingList({ entries, office, onChange }) {
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const visible = office === 'all' ? entries : entries.filter((e) => e.office === office);

  const act = async (id, fn) => {
    setBusyId(id);
    setError('');
    try {
      await fn();
      await onChange();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const clearAll = () => {
    const where = office === 'all' ? 'בכל המשרדים' : `ב${officeLabel(office)}`;
    if (!window.confirm(`סיימת סיבוב בסופר? 🛒\nלסמן את כל ${visible.length} הפריטים ${where} כנקנו ולהתחיל סבב קנייה חדש?`)) return;
    act('all', () => maintenanceApi.purchaseAll(office === 'all' ? undefined : office));
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(listAsText(visible));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('ההעתקה נכשלה');
    }
  };

  if (!visible.length) {
    return (
      <div className="bg-white rounded-2xl ring-1 ring-gray-100 shadow-sm py-16 text-center">
        <div className="mx-auto mb-4 h-16 w-16 rounded-3xl bg-emerald-50 flex items-center justify-center text-3xl">✨</div>
        <p className="font-semibold text-gray-700">אין חוסרים פתוחים, המזווה מלא 🎉</p>
        <p className="text-sm text-gray-400 mt-1">כשמשהו ייגמר, הדיווח יופיע כאן לבד. בינתיים אפשר לנוח</p>
      </div>
    );
  }

  const groups = office === 'all'
    ? OFFICES.map((o) => ({ ...o, items: visible.filter((e) => e.office === o.key) })).filter((g) => g.items.length)
    : [{ key: office, label: officeLabel(office), items: visible }];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <p className="text-sm text-gray-500">
          <strong className="text-gray-900">{visible.length}</strong> פריטים לקנייה הקרובה
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={copy}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition-colors"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
            {copied ? 'הועתק' : 'העתקת הרשימה'}
          </button>
          <button
            type="button"
            onClick={clearAll}
            disabled={busyId !== null}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 transition-colors"
          >
            {busyId === 'all' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCheck className="h-3.5 w-3.5" />}
            הכל נקנה — סבב חדש
          </button>
        </div>
      </div>
      {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl px-3 py-2">{error}</div>}
      {groups.map((g) => (
        <section key={g.key} className="bg-white rounded-2xl ring-1 ring-gray-100 shadow-sm px-4 sm:px-5">
          <h3 className="pt-4 pb-1">
            <span className={`inline-flex items-center gap-1.5 border rounded-full px-3 py-1 text-xs font-bold ${officeTheme(g.key).chip}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${officeTheme(g.key).dot}`} />
              {g.label}
              <span className="font-normal opacity-70">({g.items.length})</span>
            </span>
          </h3>
          <ul className="divide-y divide-gray-50">
            {g.items.map((e) => (
              <EntryRow
                key={e.id}
                entry={e}
                busy={busyId === e.id}
                onPurchased={(x) => act(x.id, () => maintenanceApi.markPurchased(x.id))}
                onAddToCatalog={(x) => act(x.id, () => maintenanceApi.addToCatalog(x.id))}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
