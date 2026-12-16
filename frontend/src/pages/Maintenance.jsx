import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { apiErrorMessage, maintenanceApi } from '../api/client';
import Navbar from '../components/Navbar';
import CatalogManager from '../components/maintenance/CatalogManager';
import IssuesBoard from '../components/maintenance/IssuesBoard';
import LinkCard from '../components/maintenance/LinkCard';
import ShoppingList from '../components/maintenance/ShoppingList';
import { OFFICES } from '../constants/maintenance';

// New reports from the public link show up without reloading the page
const POLL_MS = 30_000;

const OFFICE_FILTERS = [{ key: 'all', label: 'הכל' }, ...OFFICES];

export default function Maintenance() {
  const [tab, setTab] = useState('shopping');
  const [office, setOffice] = useState('all');
  const [link, setLink] = useState(null);
  const [library, setLibrary] = useState(null);
  const [shopping, setShopping] = useState(null);
  const [issues, setIssues] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const loadReports = useCallback(async () => {
    const [s, i] = await Promise.all([maintenanceApi.listShopping(), maintenanceApi.listIssues()]);
    setShopping(s.data);
    setIssues(i.data);
  }, []);
  const loadCatalog = useCallback(async () => {
    setCatalog((await maintenanceApi.listCatalog()).data);
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([loadReports(), loadCatalog()]);
      setError('');
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setRefreshing(false);
    }
  }, [loadReports, loadCatalog]);

  useEffect(() => {
    refresh();
    maintenanceApi.getLink().then((r) => setLink(r.data)).catch((err) => setError(apiErrorMessage(err)));
    maintenanceApi.iconLibrary().then((r) => setLibrary(r.data)).catch(() => {});
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') loadReports().catch(() => {});
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh, loadReports]);

  const inOffice = (list) => (office === 'all' ? list : list.filter((x) => x.office === office));
  const tabs = [
    { key: 'shopping', emoji: '🛒', label: 'רשימת קניות', count: shopping && inOffice(shopping).length },
    { key: 'issues', emoji: '🛠️', label: 'תקלות', count: issues && inOffice(issues).filter((i) => i.status !== 'טופל').length },
    { key: 'catalog', emoji: '📋', label: 'קטלוג פריטים', count: null },
  ];
  const loading = shopping === null || issues === null || catalog === null;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <span aria-hidden="true">🧺</span> תחזוקה שוטפת
            </h1>
            <p className="text-sm text-gray-500 mt-1">קניות ותקלות משרדיות, כדי שאף אחד לא יישאר בלי קפה ☕ הדיווחים מגיעים מהקישור שנשלח לעובדות</p>
          </div>
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            רענון
          </button>
        </div>

        <LinkCard link={link} onChange={setLink} />

        {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl px-4 py-3">{error}</div>}

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <nav className="flex gap-1 bg-white border border-gray-100 shadow-sm rounded-2xl p-1 overflow-x-auto">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors ${
                  tab === t.key ? 'bg-teal-600 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                <span aria-hidden="true">{t.emoji}</span>
                {t.label}
                {t.count > 0 && (
                  <span className={`text-[11px] rounded-full px-1.5 min-w-[20px] ${tab === t.key ? 'bg-white/25' : 'bg-gray-100 text-gray-700'}`}>
                    {t.count}
                  </span>
                )}
              </button>
            ))}
          </nav>
          {tab !== 'catalog' && (
            <div className="flex gap-1 bg-white border border-gray-100 shadow-sm rounded-2xl p-1" role="radiogroup" aria-label="סינון לפי משרד">
              {OFFICE_FILTERS.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  role="radio"
                  aria-checked={office === o.key}
                  onClick={() => setOffice(o.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    office === o.key ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-8 w-8 text-teal-500 animate-spin" />
          </div>
        ) : tab === 'shopping' ? (
          <ShoppingList
            entries={shopping}
            office={office}
            onChange={async () => { await Promise.all([loadReports(), loadCatalog()]); }}
          />
        ) : tab === 'issues' ? (
          <IssuesBoard issues={issues} office={office} onChange={loadReports} />
        ) : (
          <CatalogManager catalog={catalog} library={library} onChange={loadCatalog} />
        )}
      </main>
    </div>
  );
}
