import { useState } from 'react';
import { Loader2, Save, Trash2, User } from 'lucide-react';
import { apiErrorMessage, maintenanceApi } from '../../api/client';
import { ISSUE_STATUSES, issueStatusStyle, officeLabel, officeTheme } from '../../constants/maintenance';
import { timeAgo } from '../../utils/timeAgo';
import ReportPhoto from './ReportPhoto';

/* Colored stripe on the card's leading edge, by status */
const STATUS_STRIPE = { 'לא טופל': 'border-s-rose-400', 'בטיפול': 'border-s-amber-400', 'טופל': 'border-s-emerald-400' };

const STATUS_FILTERS = [
  { key: 'open', label: 'פתוחות', match: (i) => i.status !== 'טופל' },
  { key: 'all', label: 'הכל', match: () => true },
  { key: 'done', label: 'טופלו', match: (i) => i.status === 'טופל' },
];

function IssueCard({ issue, onChange, onError }) {
  const [note, setNote] = useState(issue.admin_note || '');
  const [busy, setBusy] = useState(false);
  const style = issueStatusStyle(issue.status);
  const noteDirty = note !== (issue.admin_note || '');

  const save = async (data) => {
    setBusy(true);
    try {
      await maintenanceApi.updateIssue(issue.id, data);
      await onChange();
    } catch (err) {
      onError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`למחוק את התקלה "${issue.title}"?`)) return;
    setBusy(true);
    try {
      await maintenanceApi.removeIssue(issue.id);
      await onChange();
    } catch (err) {
      onError(apiErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <article
      className={`bg-white rounded-2xl ring-1 ring-gray-100 border-s-4 shadow-sm p-4 sm:p-5 flex flex-col gap-3 transition-shadow hover:shadow-md ${
        STATUS_STRIPE[issue.status] || STATUS_STRIPE['לא טופל']
      } ${issue.status === 'טופל' ? 'opacity-75' : ''}`}
    >
      <div className="flex items-start gap-3">
        <span className="h-12 w-12 flex-shrink-0 rounded-2xl bg-orange-50 flex items-center justify-center text-2xl" aria-hidden="true">
          {issue.icon}
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold text-gray-900 break-words">{issue.title}</h3>
            <span className={`flex items-center gap-1 text-[11px] font-semibold border rounded-full px-2 py-0.5 ${style.badge}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
              {issue.status}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-gray-500">
            <span className={`border rounded-full px-2 py-0.5 font-semibold ${officeTheme(issue.office).chip}`}>
              {officeLabel(issue.office)}
            </span>
            {issue.reporter && (
              <span className="flex items-center gap-1"><User className="h-3 w-3" />{issue.reporter}</span>
            )}
            <span>{timeAgo(issue.created_at)}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={remove}
          disabled={busy}
          title="מחיקה"
          className="p-1.5 rounded-lg text-gray-300 hover:text-rose-600 hover:bg-rose-50"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          {issue.description ? (
            <p className="text-sm text-gray-700 bg-gray-50 rounded-xl px-3 py-2 break-words">{issue.description}</p>
          ) : (
            <p className="text-xs text-gray-400">ללא תיאור</p>
          )}
        </div>
        {issue.photo_id && <ReportPhoto photoId={issue.photo_id} />}
      </div>

      <div className="grid grid-cols-3 gap-1 bg-gray-50 rounded-xl p-1 ring-1 ring-gray-100" role="radiogroup" aria-label="סטטוס">
        {ISSUE_STATUSES.map((s) => (
          <button
            key={s.value}
            type="button"
            role="radio"
            aria-checked={issue.status === s.value}
            disabled={busy}
            onClick={() => issue.status !== s.value && save({ status: s.value })}
            className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
              issue.status === s.value ? `bg-white shadow-sm border ${s.badge}` : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            {s.value}
          </button>
        ))}
      </div>

      <div className="flex gap-2 items-start">
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          rows={note ? 2 : 1}
          placeholder="הערת ניהול (פנימית — העובדות לא רואות)"
          className="flex-1 bg-gray-50/70 border border-gray-200 rounded-xl px-3 py-2 text-sm resize-y focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-300"
        />
        {noteDirty && (
          <button
            type="button"
            disabled={busy}
            onClick={() => save({ admin_note: note })}
            className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-orange-500 hover:bg-orange-600 text-white shadow-sm shadow-orange-200 disabled:opacity-50 transition-colors"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            שמירה
          </button>
        )}
      </div>
    </article>
  );
}

/* Reported issues. office: 'all' | 'big' | 'small' */
export default function IssuesBoard({ issues, office, onChange }) {
  const [filter, setFilter] = useState('open');
  const [error, setError] = useState('');
  const byOffice = office === 'all' ? issues : issues.filter((i) => i.office === office);
  const match = STATUS_FILTERS.find((f) => f.key === filter).match;
  // Open first (לא טופל, then בטיפול), newest first within each status
  const rank = Object.fromEntries(ISSUE_STATUSES.map((s, i) => [s.value, i]));
  const visible = byOffice.filter(match).sort((a, b) => (rank[a.status] ?? 0) - (rank[b.status] ?? 0));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              filter === f.key ? 'bg-orange-500 border-orange-500 text-white shadow-sm shadow-orange-200' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            {f.label}
            <span className="mr-1 opacity-70">({byOffice.filter(f.match).length})</span>
          </button>
        ))}
      </div>
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl px-3 py-2" onClick={() => setError('')}>
          {error}
        </div>
      )}
      {visible.length ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {visible.map((i) => (
            <IssueCard key={`${i.id}:${i.updated_at}`} issue={i} onChange={onChange} onError={setError} />
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl ring-1 ring-gray-100 shadow-sm py-16 text-center">
          <div className="mx-auto mb-4 h-16 w-16 rounded-3xl bg-orange-50 flex items-center justify-center text-3xl">🧰</div>
          <p className="font-semibold text-gray-700">{filter === 'open' ? 'אין תקלות פתוחות, הכל דופק כמו שעון 🕰️' : 'אין תקלות להצגה'}</p>
        </div>
      )}
    </div>
  );
}
