import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Check, Loader2, Plus, Send, Trash2, X } from 'lucide-react';
import { apiErrorMessage, publicMaintenanceApi } from '../api/client';
import {
  MAX_ITEMS_PER_REPORT,
  MAX_REPORTER_LENGTH,
  MAX_TEXT_LENGTH,
  OFFICES,
} from '../constants/maintenance';

/*
 * Public report page for employees: /m/:token — no login.
 * Sees only the catalog buttons; can only send a new report.
 */

const TABS = [
  { key: 'supply', emoji: '🍎', label: 'אוכל ושתייה' },
  { key: 'issue', emoji: '🛠️', label: 'תקלות ותחזוקה' },
  { key: 'other', emoji: '✍️', label: 'פריט חדש / אחר' },
];
const OFFICE_EMOJI = { big: '🏢', small: '🏠' };
const PREFS_KEY = 'maintenance-report-prefs';

/* Thank-you line by what was reported (the report page's tab). Mixed reports get the general one. */
const THANKS = {
  supply: { emoji: '🛒', text: 'נכנס לרשימת הקניות! בקנייה הקרובה זה חוזר למדף.' },
  issue: { emoji: '🛠️', text: 'התקלה נרשמה ותגיע למי שצריך. תודה שלא עברת בשתיקה!' },
  other: { emoji: '✍️', text: 'קיבלנו! נבדוק ונטפל בהקדם.' },
  mixed: { emoji: '🎉', text: 'הכל נרשם, נטפל בכל דבר בתורו.' },
};

const loadPrefs = () => {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY)) || {};
  } catch {
    return {};
  }
};

const inputClass =
  'w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-transparent transition';

function Counter({ value, max }) {
  if (value.length < max * 0.7) return null;
  return <span className="text-[11px] text-gray-400 tabular-nums">{value.length}/{max}</span>;
}

/* A big catalog button; once selected it shows a short note field */
function CatalogButton({ item, selected, note, onToggle, onNote, kind }) {
  const accent = kind === 'issue'
    ? 'border-orange-400 bg-orange-50 ring-orange-200'
    : 'border-teal-500 bg-teal-50 ring-teal-200';
  return (
    <div
      className={`rounded-2xl border-2 transition-all ${
        selected ? `${accent} ring-4 shadow-sm` : 'border-gray-100 bg-white hover:border-gray-200 hover:shadow-sm'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={selected}
        className="w-full flex flex-col items-center gap-1.5 px-2 pt-4 pb-3 relative"
      >
        {selected && (
          <span className={`absolute top-2 left-2 rounded-full p-0.5 text-white ${kind === 'issue' ? 'bg-orange-500' : 'bg-teal-500'}`}>
            <Check className="h-3.5 w-3.5" />
          </span>
        )}
        <span className="text-4xl leading-none select-none" aria-hidden="true">{item.icon}</span>
        <span className="text-sm font-semibold text-gray-800 text-center leading-tight">{item.name}</span>
        <span className={`text-[11px] font-medium ${selected ? (kind === 'issue' ? 'text-orange-600' : 'text-teal-600') : 'text-gray-400'}`}>
          {selected ? (kind === 'issue' ? 'דווח כתקלה' : 'סומן כחסר') : kind === 'issue' ? 'לחצו לדיווח' : 'לחצו אם חסר'}
        </span>
      </button>
      {selected && (
        <div className="px-2.5 pb-2.5 animate-fade-in">
          <input
            value={note}
            onChange={(e) => onNote(e.target.value)}
            maxLength={MAX_TEXT_LENGTH}
            placeholder={kind === 'issue' ? 'מה קרה ואיפה? (בקצרה, בלי דרמות 🙂)' : 'הערה (לא חובה)'}
            className="w-full bg-white/90 border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-teal-300"
          />
        </div>
      )}
    </div>
  );
}

function OtherForm({ onAdd, disabled }) {
  const [kind, setKind] = useState('supply');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const add = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAdd({ kind, name: name.trim(), note: note.trim() });
    setName('');
    setNote('');
  };
  return (
    <form onSubmit={add} className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {[
          { key: 'supply', label: '🛒 חסר משהו לקנות' },
          { key: 'issue', label: '🛠️ תקלה אחרת' },
        ].map((o) => (
          <button
            key={o.key}
            type="button"
            onClick={() => setKind(o.key)}
            className={`rounded-xl border-2 py-2.5 text-sm font-semibold transition-colors ${
              kind === o.key ? 'border-teal-500 bg-teal-50 text-teal-800' : 'border-gray-100 bg-white text-gray-600 hover:border-gray-200'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <div>
        <div className="flex items-center justify-between mb-1">
          <label htmlFor="other-name" className="text-xs font-medium text-gray-600">
            {kind === 'supply' ? 'מה חסר?' : 'מה התקלה?'}
          </label>
          <Counter value={name} max={MAX_TEXT_LENGTH} />
        </div>
        <input
          id="other-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={MAX_TEXT_LENGTH}
          placeholder={kind === 'supply' ? 'למשל: קפסולות (בלי קפה אין עבודה ☕)' : 'למשל: הדלת בכניסה חורקת כמו בסרט אימה'}
          className={inputClass}
        />
      </div>
      <div>
        <div className="flex items-center justify-between mb-1">
          <label htmlFor="other-note" className="text-xs font-medium text-gray-600">פרטים נוספים (לא חובה)</label>
          <Counter value={note} max={MAX_TEXT_LENGTH} />
        </div>
        <input
          id="other-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={MAX_TEXT_LENGTH}
          placeholder="כמות, מותג, מיקום…"
          className={inputClass}
        />
      </div>
      <button
        type="submit"
        disabled={!name.trim() || disabled}
        className="w-full flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-teal-300 text-teal-700 py-2.5 text-sm font-semibold hover:bg-teal-50 disabled:opacity-40 disabled:hover:bg-transparent transition-colors"
      >
        <Plus className="h-4 w-4" />
        הוספה לדיווח
      </button>
    </form>
  );
}

function Shell({ children }) {
  return (
    <div dir="rtl" className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-amber-50">
      <div className="max-w-2xl mx-auto px-4 py-6 sm:py-10 pb-32">{children}</div>
    </div>
  );
}

export default function MaintenanceReport() {
  const { token } = useParams();
  const prefs = useMemo(loadPrefs, []);
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState(prefs.name || '');
  const [office, setOffice] = useState(OFFICES.some((o) => o.key === prefs.office) ? prefs.office : '');
  const [tab, setTab] = useState('supply');
  const [selected, setSelected] = useState({}); // catalog id -> { kind, note }
  const [custom, setCustom] = useState([]); // [{ kind, name, note }]
  const [website, setWebsite] = useState(''); // honeypot
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);

  useEffect(() => {
    document.title = 'דיווח תחזוקה שוטפת';
    publicMaintenanceApi
      .catalog(token)
      .then((res) => setCatalog(res.data))
      .catch((err) => setLoadError(apiErrorMessage(err, 'לא ניתן לטעון את הדף כרגע. נסו שוב מאוחר יותר.')));
  }, [token]);

  const count = Object.keys(selected).length + custom.length;
  const countByTab = {
    supply: Object.values(selected).filter((s) => s.kind === 'supply').length,
    issue: Object.values(selected).filter((s) => s.kind === 'issue').length,
    other: custom.length,
  };
  const missing = !name.trim() ? 'רגע, איך קוראים לך? 🙂' : !office ? 'שכחת לבחור משרד' : !count ? 'עוד לא בחרת כלום… הכל באמת בסדר? 😄' : '';

  const toggle = (item, kind) =>
    setSelected((prev) => {
      const next = { ...prev };
      if (next[item.id]) delete next[item.id];
      else if (count < MAX_ITEMS_PER_REPORT) next[item.id] = { kind, note: '' };
      return next;
    });
  const setNote = (id, note) => setSelected((prev) => ({ ...prev, [id]: { ...prev[id], note } }));

  const reset = () => {
    setSelected({});
    setCustom([]);
    setDone(null);
    setError('');
    setTab('supply');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = async () => {
    if (missing || sending) return;
    setSending(true);
    setError('');
    const items = [
      ...Object.entries(selected).map(([id, s]) => ({ kind: s.kind, catalog_id: id, note: s.note.trim() })),
      ...custom.map((c) => ({ kind: c.kind, name: c.name, note: c.note })),
    ];
    try {
      const res = await publicMaintenanceApi.submit(token, {
        reporter_name: name.trim(),
        office,
        items,
        website,
      });
      localStorage.setItem(PREFS_KEY, JSON.stringify({ name: name.trim(), office }));
      // Which tabs the report came from: catalog supplies / catalog issues / free text
      const types = new Set([
        ...Object.values(selected).map((s) => s.kind),
        ...(custom.length ? ['other'] : []),
      ]);
      setDone({ received: res.data.received, type: types.size === 1 ? [...types][0] : 'mixed' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(apiErrorMessage(err, 'השליחה נכשלה. נסו שוב.'));
    } finally {
      setSending(false);
    }
  };

  if (loadError) {
    return (
      <Shell>
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-10 text-center mt-10">
          <div className="text-5xl mb-4">🔒</div>
          <h1 className="text-lg font-bold text-gray-900">לא ניתן לפתוח את הדיווח</h1>
          <p className="text-sm text-gray-500 mt-2">{loadError}</p>
        </div>
      </Shell>
    );
  }
  if (!catalog) {
    return (
      <Shell>
        <div className="flex flex-col items-center justify-center gap-3 py-32 text-gray-400">
          <Loader2 className="h-8 w-8 animate-spin text-teal-500" />
          <span className="text-sm">מחממים את הקומקום…</span>
        </div>
      </Shell>
    );
  }
  if (done) {
    return (
      <Shell>
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-10 text-center mt-6 animate-fade-in">
          <div className="text-6xl mb-4" aria-hidden="true">{(THANKS[done.type] || THANKS.mixed).emoji}</div>
          <h1 className="text-2xl font-bold text-gray-900">תודה רבה, {name.trim()}!</h1>
          <p className="text-gray-500 mt-2">
            {(THANKS[done.type] || THANKS.mixed).text}
          </p>
          <p className="text-xs text-gray-400 mt-1">
            ({done.received} {done.received === 1 ? 'פריט התקבל' : 'פריטים התקבלו'})
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-8 inline-flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white rounded-2xl px-6 py-3 text-sm font-semibold transition-colors"
          >
            <Plus className="h-4 w-4" />
            דיווח נוסף
          </button>
        </div>
      </Shell>
    );
  }

  const items = tab === 'supply' ? catalog.supplies : catalog.issues;

  return (
    <Shell>
      <header className="text-center mb-7">
        <div className="text-5xl mb-2" aria-hidden="true">🧺</div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">תחזוקה שוטפת</h1>
        <p className="text-gray-500 mt-1.5 text-sm sm:text-base">נגמר החלב? המזגן שוב עושה פרצופים? ספרו לנו בכמה לחיצות 😉</p>
      </header>

      {/* Who & where */}
      <section className="bg-white rounded-3xl shadow-sm border border-gray-100 p-5 sm:p-6 space-y-4">
        <div>
          <label htmlFor="reporter" className="block text-sm font-semibold text-gray-700 mb-1.5">איך קוראים לך?</label>
          <input
            id="reporter"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_REPORTER_LENGTH}
            autoComplete="given-name"
            placeholder="שם פרטי"
            className={inputClass}
          />
        </div>
        <div>
          <span className="block text-sm font-semibold text-gray-700 mb-1.5">באיזה משרד?</span>
          <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="משרד">
            {OFFICES.map((o) => (
              <button
                key={o.key}
                type="button"
                role="radio"
                aria-checked={office === o.key}
                onClick={() => setOffice(o.key)}
                className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 rounded-2xl border-2 py-3.5 text-sm font-bold transition-all ${
                  office === o.key
                    ? 'border-teal-500 bg-teal-50 text-teal-800 ring-4 ring-teal-100'
                    : 'border-gray-100 text-gray-600 hover:border-gray-200'
                }`}
              >
                <span className="text-2xl" aria-hidden="true">{OFFICE_EMOJI[o.key]}</span>
                {o.label}
              </button>
            ))}
          </div>
        </div>
        {/* Honeypot: invisible to people, bots fill it in */}
        <input
          type="text"
          name="website"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="absolute -left-[9999px] h-0 w-0 opacity-0"
        />
      </section>

      {/* Tabs */}
      <nav className="mt-6 grid grid-cols-3 gap-1.5 bg-white/70 backdrop-blur rounded-2xl p-1.5 border border-gray-100 shadow-sm">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 rounded-xl py-2.5 px-1 text-xs sm:text-sm font-semibold transition-all ${
              tab === t.key ? 'bg-white text-gray-900 shadow' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            <span className="text-lg sm:text-base" aria-hidden="true">{t.emoji}</span>
            {t.label}
            {countByTab[t.key] > 0 && (
              <span className="absolute -top-1.5 -left-1 sm:static bg-teal-600 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center">
                {countByTab[t.key]}
              </span>
            )}
          </button>
        ))}
      </nav>

      <section className="mt-4 animate-fade-in" key={tab}>
        {tab !== 'other' ? (
          items.length ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-start">
              {items.map((item) => (
                <CatalogButton
                  key={item.id}
                  item={item}
                  kind={tab}
                  selected={Boolean(selected[item.id])}
                  note={selected[item.id]?.note || ''}
                  onToggle={() => toggle(item, tab)}
                  onNote={(v) => setNote(item.id, v)}
                />
              ))}
            </div>
          ) : (
            <p className="text-center text-sm text-gray-400 py-10">
              הרשימה ריקה כרגע 🤷‍♀️ אפשר לדווח בלשונית "פריט חדש / אחר"
            </p>
          )
        ) : (
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-5 sm:p-6 space-y-5">
            <OtherForm
              disabled={count >= MAX_ITEMS_PER_REPORT}
              onAdd={(c) => setCustom((prev) => [...prev, c])}
            />
            {custom.length > 0 && (
              <ul className="space-y-2 border-t border-gray-100 pt-4">
                {custom.map((c, i) => (
                  <li key={i} className="flex items-start gap-3 bg-gray-50 rounded-xl px-3 py-2.5">
                    <span className="text-xl leading-none mt-0.5">{c.kind === 'issue' ? '🛠️' : '🛒'}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-800 break-words">{c.name}</p>
                      {c.note && <p className="text-xs text-gray-500 break-words">{c.note}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCustom((prev) => prev.filter((_, j) => j !== i))}
                      className="text-gray-400 hover:text-rose-500 p-1"
                      title="הסרה"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Sticky send bar */}
      <div className="fixed bottom-0 inset-x-0 z-20 bg-white/90 backdrop-blur border-t border-gray-100 shadow-[0_-4px_20px_rgba(0,0,0,0.04)]">
        <div className="max-w-2xl mx-auto px-4 py-3 space-y-2">
          {error && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl px-3 py-2">
              <span className="flex-1">{error}</span>
              <button type="button" onClick={() => setError('')}><X className="h-3.5 w-3.5" /></button>
            </div>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={Boolean(missing) || sending}
            className="w-full flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 disabled:bg-gray-300 text-white rounded-2xl py-3.5 text-base font-bold transition-colors"
          >
            {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5 -scale-x-100" />}
            {sending ? 'שולחים…' : count ? `שליחת דיווח (${count})` : 'שליחת דיווח'}
          </button>
          {missing && <p className="text-center text-[11px] text-gray-400">{missing}</p>}
        </div>
      </div>
    </Shell>
  );
}
