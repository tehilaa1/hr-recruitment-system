import { useState } from 'react';
import { Loader2, Save, Trash2, User } from 'lucide-react';
import { apiErrorMessage, maintenanceApi } from '../../api/client';
import { ISSUE_STATUSES, issueStatusStyle, officeLabel } from '../../constants/maintenance';
import { timeAgo } from '../../utils/timeAgo';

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
    <article className={`bg-white rounded-2xl border shadow-sm p-4 sm:p-5 flex flex-col gap-3 ${issue.status === 'טופל' ? 'border-gray-100 opacity-75' : 'border-gray-100'}`}>
      <div className="flex items-start gap-3">
        <span className="text-3xl leading-none" aria-hidden="true">{issue.icon}</span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold text-gray-900 break-words">{issue.title}</h3>
            <span className={`flex items-center gap-1 text-[11px] font-semibold border rounded-full px-2 py-0.5 ${style.badge}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
              {issue.status}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-gray-500">
            <span className="font-medium text-gray-600">{officeLabel(issue.office)}</span>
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

      {issue.description ? (
        <p className="text-sm text-gray-700 bg-gray-50 rounded-xl px-3 py-2 break-words">{issue.description}</p>
      ) : (
        <p className="text-xs text-gray-400">ללא תיאור</p>
      )}

      <div className="grid grid-cols-3 gap-1 bg-gray-50 rounded-xl p-1" role="radiogroup" aria-label="סטטוס">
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
          className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm resize-y focus:outline-none focus:ring-2 focus:ring-teal-400"
        />
        {noteDirty && (
          <button
            type="button"
            disabled={busy}
            onClick={() => save({ admin_note: note })}
            className="flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-50"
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
              filter === f.key ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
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
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm py-16 text-center">
          <div className="text-5xl mb-3">🧰</div>
          <p className="font-semibold text-gray-700">{filter === 'open' ? 'אין תקלות פתוחות, הכל דופק כמו שעון 🕰️' : 'אין תקלות להצגה'}</p>
        </div>
      )}
    </div>
  );
}
