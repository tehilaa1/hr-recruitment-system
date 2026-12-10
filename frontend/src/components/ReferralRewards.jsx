import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, Gift, Loader2, RefreshCw, UserCheck } from 'lucide-react';
import { apiErrorMessage, candidatesApi, searchApi } from '../api/client';
import Modal from './Modal';

/*
 * "חבר מביא חבר" rewards: hired candidates ("גויס/ה") who were referred by an
 * employee, and whether that employee already got the reward.
 *
 * The status is stored on the job application itself (referral_reward_paid),
 * and both the Candidates and Jobs pages read the same endpoint, so they
 * always show the same data. Rows are refetched every time the modal opens.
 */

const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('he-IL', { year: 'numeric', month: 'short', day: 'numeric' }) : '';

// Same person typed with different case is one referrer (spacing is already normalized by the API)
const referrerKey = (name) => name.toLocaleLowerCase('he-IL');

const VIEWS = [
  { value: 'pending', label: 'לטיפול' },
  { value: 'paid', label: 'טופלו' },
  { value: 'all', label: 'הכל' },
];

const rowKey = (r) => `${r.job_id}/${r.candidate_id}`;

function StatusPill({ paid, count }) {
  return paid ? (
    <span className="flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-emerald-100 text-emerald-700 border border-emerald-200">
      <CheckCircle2 className="h-3.5 w-3.5" />
      טופל
    </span>
  ) : (
    <span className="flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-amber-100 text-amber-700 border border-amber-200">
      <Clock className="h-3.5 w-3.5" />
      לטיפול{count > 1 ? ` (${count})` : ''}
    </span>
  );
}

/* One hire: candidate, job, hire date and the reward toggle */
function HireRow({ row, saving, onToggle }) {
  const date = row.hired_at
    ? `גויס/ה ב-${formatDate(row.hired_at)}`
    : row.applied_at
      ? `מועמדות מ-${formatDate(row.applied_at)} (תאריך הגיוס לא נרשם)`
      : 'תאריך הגיוס לא נרשם';
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-gray-900 truncate">{row.candidate_name || 'ללא שם'}</p>
        <p className="text-xs text-gray-500">
          {row.job_exists ? (
            <Link to={`/jobs/${row.job_id}`} className="text-blue-600 hover:underline">
              {row.job_title}
            </Link>
          ) : (
            <span className="text-gray-400">{row.job_title}</span>
          )}
          <span className="mx-1.5 text-gray-300">·</span>
          {date}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onToggle(row)}
        disabled={saving}
        aria-pressed={row.reward_paid}
        title={
          row.reward_paid
            ? `התגמול סומן כטופל${row.reward_paid_at ? ` ב-${formatDate(row.reward_paid_at)}` : ''} – לחצו להחזרה ל"לטיפול"`
            : 'לחצו לסימון שהחבר/ה קיבל/ה את התגמול'
        }
        className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
          row.reward_paid
            ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
            : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
        }`}
      >
        {saving ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : row.reward_paid ? (
          <CheckCircle2 className="h-3.5 w-3.5" />
        ) : (
          <Clock className="h-3.5 w-3.5" />
        )}
        {row.reward_paid ? 'טופל – התגמול התקבל' : 'לטיפול – עדיין לא קיבל/ה'}
      </button>
    </li>
  );
}

function ReferralRewardsModal({ rows, loading, error, onReload, onToggle, savingKeys, saveError, onClose }) {
  const [view, setView] = useState('pending');

  const counts = useMemo(
    () => ({
      pending: rows.filter((r) => !r.reward_paid).length,
      paid: rows.filter((r) => r.reward_paid).length,
      all: rows.length,
    }),
    [rows]
  );

  /* Group by referrer; a group's status reflects *all* their hires, the list shows the current view */
  const groups = useMemo(() => {
    const byKey = new Map();
    for (const r of rows) {
      const key = referrerKey(r.referred_by);
      if (!byKey.has(key)) byKey.set(key, { key, name: r.referred_by, all: [] });
      byKey.get(key).all.push(r);
    }
    return [...byKey.values()]
      .map((g) => ({
        ...g,
        pending: g.all.filter((r) => !r.reward_paid),
        shown: g.all.filter((r) => view === 'all' || (view === 'paid') === r.reward_paid),
      }))
      .filter((g) => g.shown.length)
      .sort((a, b) => b.pending.length - a.pending.length || a.name.localeCompare(b.name, 'he'));
  }, [rows, view]);

  return (
    <Modal
      title="חבר מביא חבר – תגמולים"
      subtitle="עובדים שהביאו מועמדים שגויסו, והאם כבר קיבלו את התגמול"
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="סינון לפי סטטוס">
          {VIEWS.map((v) => (
            <button
              key={v.value}
              type="button"
              role="tab"
              aria-selected={view === v.value}
              onClick={() => setView(v.value)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                view === v.value ? 'bg-indigo-50 text-indigo-700' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-800'
              }`}
            >
              {v.label}
              <span className="mr-1.5 text-xs tabular-nums opacity-70">{counts[v.value]}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={onReload}
            disabled={loading}
            title="רענון"
            className="mr-auto p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {saveError && (
          <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            <AlertTriangle className="h-4 w-4 flex-shrink-0" />
            {saveError}
          </div>
        )}

        {loading && !rows.length ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 text-indigo-500 animate-spin" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center py-12 gap-3">
            <p className="text-gray-500 text-sm">{error}</p>
            <button onClick={onReload} className="flex items-center gap-2 text-sm text-indigo-600 hover:underline">
              <RefreshCw className="h-4 w-4" />
              נסו שנית
            </button>
          </div>
        ) : !groups.length ? (
          <div className="flex flex-col items-center py-12 gap-2 text-center">
            <div className="bg-indigo-50 rounded-full p-4">
              <Gift className="h-7 w-7 text-indigo-300" />
            </div>
            <p className="text-gray-500 text-sm font-medium">
              {!rows.length
                ? 'אין עדיין מועמדים שגויסו ושהובאו על ידי חבר מהחברה'
                : view === 'pending'
                  ? 'כל התגמולים טופלו 🎉'
                  : 'אין רשומות בתצוגה זו'}
            </p>
            {!rows.length && (
              <p className="text-xs text-gray-400 max-w-sm">
                מועמד/ת יופיע/ו כאן כשהסטטוס שלו/ה במשרה הוא "גויס/ה" ומולא השדה "הובא על ידי".
              </p>
            )}
          </div>
        ) : (
          <ul className="space-y-3">
            {groups.map((g) => (
              <li key={g.key} className="border border-gray-100 rounded-2xl px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-gray-50">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserCheck className="h-4 w-4 text-indigo-500 flex-shrink-0" />
                    <span className="font-bold text-gray-900 truncate">{g.name}</span>
                    <span className="text-xs text-gray-400 tabular-nums">
                      {g.all.length === 1 ? 'גיוס אחד' : `${g.all.length} גיוסים`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {g.pending.length > 1 && (
                      <button
                        type="button"
                        onClick={() => g.pending.forEach((r) => onToggle(r))}
                        disabled={g.pending.some((r) => savingKeys.has(rowKey(r)))}
                        className="text-xs text-emerald-700 hover:underline disabled:opacity-50"
                      >
                        סימון הכל כטופל
                      </button>
                    )}
                    <StatusPill paid={!g.pending.length} count={g.pending.length} />
                  </div>
                </div>
                <ul className="divide-y divide-gray-50">
                  {g.shown.map((r) => (
                    <HireRow key={rowKey(r)} row={r} saving={savingKeys.has(rowKey(r))} onToggle={onToggle} />
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/* Header button (Candidates + Jobs pages) with a badge of rewards still to handle */
export default function ReferralRewardsButton() {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [savingKeys, setSavingKeys] = useState(() => new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await searchApi.referralRewards();
      setRows(data);
      setLoaded(true);
    } catch (err) {
      setError(apiErrorMessage(err, 'שגיאה בטעינת רשימת התגמולים'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openModal = () => {
    setSaveError('');
    setOpen(true);
    load(); // statuses may have changed on another page since the badge was loaded
  };

  /* Optimistic toggle; rolled back (with a message) if the save fails */
  const toggle = async (row) => {
    const key = rowKey(row);
    if (savingKeys.has(key)) return;
    const next = !row.reward_paid;
    const patch = (paid, paidAt) =>
      setRows((prev) =>
        prev.map((r) => (rowKey(r) === key ? { ...r, reward_paid: paid, reward_paid_at: paidAt } : r))
      );

    setSaveError('');
    setSavingKeys((prev) => new Set(prev).add(key));
    patch(next, next ? new Date().toISOString() : null);
    try {
      const { data } = await candidatesApi.setReferralReward(row.job_id, row.candidate_id, next);
      patch(data.referral_reward_paid, data.referral_reward_paid_at);
    } catch (err) {
      patch(row.reward_paid, row.reward_paid_at);
      setSaveError(
        `${row.candidate_name || 'המועמד/ת'} (${row.referred_by}): ${apiErrorMessage(err, 'שמירת הסטטוס נכשלה')}`
      );
      // 404/409: the hire/referrer changed elsewhere; refresh so the list is accurate
      if ([404, 409].includes(err?.response?.status)) load();
    } finally {
      setSavingKeys((prev) => {
        const s = new Set(prev);
        s.delete(key);
        return s;
      });
    }
  };

  const pending = rows.filter((r) => !r.reward_paid).length;

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        title="עובדים שהביאו מועמדים שגויסו – מעקב אחר תגמול חבר מביא חבר"
        className="relative flex items-center gap-2 border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors shadow-sm"
      >
        <Gift className="h-4 w-4 text-indigo-500" />
        חבר מביא חבר
        {loaded && pending > 0 && (
          <span
            className="min-w-[20px] rounded-full bg-amber-500 text-white text-[11px] font-bold px-1.5 py-0.5 tabular-nums"
            aria-label={`${pending} לטיפול`}
          >
            {pending}
          </span>
        )}
      </button>
      {open && (
        <ReferralRewardsModal
          rows={rows}
          loading={loading}
          error={loaded ? '' : error}
          onReload={load}
          onToggle={toggle}
          savingKeys={savingKeys}
          saveError={saveError || (loaded && error ? `לא ניתן לרענן: ${error}` : '')}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
