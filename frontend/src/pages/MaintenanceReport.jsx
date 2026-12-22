import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Check, Loader2, Plus, RefreshCw, Send, Trash2, X } from 'lucide-react';
import { apiErrorMessage, publicMaintenanceApi } from '../api/client';
import {
  KIND_THEME,
  MAX_ITEMS_PER_REPORT,
  MAX_REPORTER_LENGTH,
  MAX_TEXT_LENGTH,
  OFFICES,
  officeTheme,
} from '../constants/maintenance';
import { EN_HTTP_ERRORS, LANGS, LANG_DIR, STRINGS, itemName } from '../i18n/maintenanceReport';
import { CameraButton, PhotoMenu, PhotoPreview, PhotoThumb, usePhotoUploads } from '../components/maintenance/PhotoAttach';

/*
 * Public report page for employees: /m/:token — no login.
 * Sees only the catalog buttons; can only send a new report.
 * Hebrew (RTL) by default; the toggle or ?lang=en switches to English (LTR).
 */

const TABS = ['supply', 'issue', 'other'];

/* Idle icon tiles rotate through soft pastels so the grid feels lively; a selected tile takes its tab's color */
const TILE_PALETTE = [
  'bg-emerald-100', 'bg-amber-100', 'bg-sky-100', 'bg-rose-100',
  'bg-violet-100', 'bg-lime-100', 'bg-orange-100', 'bg-cyan-100',
];
const PREFS_KEY = 'maintenance-report-prefs';

/* Thank-you look by what was reported (the report page's tab); the text is in STRINGS[lang].thanks */
const THANKS = {
  supply: { emoji: '🛒', gradient: KIND_THEME.supply.gradient },
  issue: { emoji: '🛠️', gradient: KIND_THEME.issue.gradient },
  other: { emoji: '✍️', gradient: KIND_THEME.other.gradient },
  mixed: { emoji: '🎉', gradient: 'from-teal-400 to-emerald-500' },
};

const loadPrefs = () => {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY)) || {};
  } catch {
    return {};
  }
};

const inputClass =
  'w-full bg-gray-50/70 border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm placeholder:text-gray-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-transparent transition';

const cardClass = 'bg-white/90 backdrop-blur rounded-3xl shadow-sm ring-1 ring-gray-100';

function Counter({ value, max }) {
  if (value.length < max * 0.7) return null;
  return <span className="text-[11px] text-gray-400 tabular-nums">{value.length}/{max}</span>;
}

/* A big catalog button; once selected it shows a short note field with a camera button */
function CatalogButton({ t, lang, item, selected, note, photo, onToggle, onNote, onPhoto, onRemovePhoto, onRetryPhoto, kind, tile }) {
  const theme = KIND_THEME[kind];
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div
      className={`group rounded-2xl border-2 transition-all duration-200 ${
        selected
          ? `${theme.card} ring-4 shadow-md`
          : 'border-transparent bg-white shadow-sm ring-1 ring-gray-100 hover:-translate-y-0.5 hover:shadow-md'
      }`}
    >
      {/* The focus ring is drawn inside the button (ring-inset), so it never spills over the card's border or the note row */}
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={selected}
        className={`w-full flex flex-col items-center gap-2 px-2 pt-4 pb-3 relative [-webkit-tap-highlight-color:transparent] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset ${theme.ring} ${
          selected ? 'rounded-t-[14px]' : 'rounded-[14px]'
        }`}
      >
        {selected && (
          <span className={`absolute top-2 end-2 rounded-full p-0.5 text-white shadow-sm ${theme.check}`}>
            <Check className="h-3.5 w-3.5" strokeWidth={3} />
          </span>
        )}
        <span
          className={`h-14 w-14 rounded-2xl flex items-center justify-center text-3xl leading-none select-none transition-transform duration-200 group-hover:scale-105 ${
            selected ? `${theme.tileSelected} scale-105` : tile
          }`}
          aria-hidden="true"
        >
          {item.icon}
        </span>
        <span className="text-sm font-semibold text-gray-800 text-center leading-tight break-words max-w-full">
          {itemName(item, lang)}
        </span>
        <span className={`text-[11px] font-medium text-center ${selected ? theme.text : 'text-gray-400'}`}>
          {selected ? (kind === 'issue' ? t.reportedIssue : t.markedMissing) : kind === 'issue' ? t.tapToReport : t.tapIfMissing}
        </span>
      </button>
      {selected && (
        // relative: the photo menu opens under this row, as wide as the card, so it never leaves the screen
        <div className="relative mx-2.5 mb-2.5 pt-2.5 border-t border-black/5 animate-fade-in">
          <div className="flex items-center gap-1.5">
            <input
              value={note}
              onChange={(e) => onNote(e.target.value)}
              maxLength={MAX_TEXT_LENGTH}
              placeholder={kind === 'issue' ? t.issuePlaceholder : t.notePlaceholder}
              className={`flex-1 min-w-0 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:border-transparent ${theme.focus}`}
            />
            <PhotoMenu t={t} open={menuOpen} onOpenChange={setMenuOpen} onFile={onPhoto}>
              <CameraButton t={t} theme={theme} hasPhoto={Boolean(photo)} open={menuOpen} onClick={() => setMenuOpen((v) => !v)} />
            </PhotoMenu>
          </div>
          {photo && (
            <PhotoPreview
              t={t}
              photo={photo}
              theme={theme}
              onReplace={() => setMenuOpen(true)}
              onRemove={onRemovePhoto}
              onRetry={onRetryPhoto}
            />
          )}
        </div>
      )}
    </div>
  );
}

/* עברית / English switch */
function LangToggle({ lang, onChange, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex bg-white/80 backdrop-blur rounded-full p-1 shadow-sm ring-1 ring-gray-100 text-xs font-semibold">
      {[
        { key: 'he', text: 'עברית' },
        { key: 'en', text: 'English' },
      ].map((o) => (
        <button
          key={o.key}
          type="button"
          role="radio"
          aria-checked={lang === o.key}
          lang={o.key}
          onClick={() => onChange(o.key)}
          className={`rounded-full px-3 py-1 transition-colors ${
            lang === o.key ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-500 hover:text-gray-800'
          }`}
        >
          {o.text}
        </button>
      ))}
    </div>
  );
}

/* The "new / other" tab's form. Its photo is the parent's draft photo; adding the item takes it along. */
function OtherForm({ t, onAdd, disabled, photo, onPhoto, onRemovePhoto, onRetryPhoto }) {
  const [kind, setKind] = useState('supply');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const add = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAdd({ kind, name: name.trim(), note: note.trim() });
    setName('');
    setNote('');
  };
  return (
    <form onSubmit={add} className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        {[
          { key: 'supply', label: t.otherSupply, emoji: '🛒' },
          { key: 'issue', label: t.otherIssue, emoji: '🛠️' },
        ].map((o) => (
          <button
            key={o.key}
            type="button"
            onClick={() => setKind(o.key)}
            aria-pressed={kind === o.key}
            className={`flex items-center justify-center gap-2 rounded-2xl border-2 py-3 text-sm font-semibold transition-all ${
              kind === o.key
                ? `${KIND_THEME[o.key].card} ring-4 ${KIND_THEME[o.key].text}`
                : 'border-gray-100 bg-white text-gray-600 hover:border-gray-200'
            }`}
          >
            <span className="text-lg" aria-hidden="true">{o.emoji}</span>
            {o.label}
          </button>
        ))}
      </div>
      <div>
        <div className="flex items-center justify-between mb-1">
          <label htmlFor="other-name" className="text-xs font-semibold text-gray-600">
            {kind === 'supply' ? t.whatMissing : t.whatIssue}
          </label>
          <Counter value={name} max={MAX_TEXT_LENGTH} />
        </div>
        <input
          id="other-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={MAX_TEXT_LENGTH}
          placeholder={kind === 'supply' ? t.supplyExample : t.issueExample}
          className={inputClass}
        />
      </div>
      <div>
        <div className="flex items-center justify-between mb-1">
          <label htmlFor="other-note" className="text-xs font-semibold text-gray-600">{t.moreDetails}</label>
          <Counter value={note} max={MAX_TEXT_LENGTH} />
        </div>
        {/* relative: the photo menu opens under this row, as wide as it */}
        <div className="relative">
          <div className="flex items-center gap-2">
            <input
              id="other-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={MAX_TEXT_LENGTH}
              placeholder={t.moreDetailsPlaceholder}
              className={`${inputClass} flex-1 min-w-0`}
            />
            <PhotoMenu t={t} open={menuOpen} onOpenChange={setMenuOpen} onFile={onPhoto}>
              <CameraButton
                t={t}
                theme={KIND_THEME[kind]}
                hasPhoto={Boolean(photo)}
                open={menuOpen}
                size="h-[42px] w-[42px]"
                onClick={() => setMenuOpen((v) => !v)}
              />
            </PhotoMenu>
          </div>
          {photo && (
            <PhotoPreview
              t={t}
              photo={photo}
              theme={KIND_THEME[kind]}
              onReplace={() => setMenuOpen(true)}
              onRemove={onRemovePhoto}
              onRetry={onRetryPhoto}
            />
          )}
        </div>
      </div>
      <button
        type="submit"
        disabled={!name.trim() || disabled}
        className="w-full flex items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-violet-300 bg-violet-50/50 text-violet-700 py-3 text-sm font-semibold hover:bg-violet-50 hover:border-violet-400 disabled:opacity-40 disabled:hover:bg-violet-50/50 transition-colors"
      >
        <Plus className="h-4 w-4" />
        {t.addToReport}
      </button>
    </form>
  );
}

/*
 * Page background: soft colored blobs behind clean white cards.
 * `footer` is a bar that sticks to the bottom of the screen. It is sticky, not fixed, so it
 * takes its own space after the content and never covers it, whatever its height. (Sticky
 * needs the page wrapper without overflow-hidden; only the blobs layer is clipped.)
 */
function Shell({ children, footer, lang, onLang }) {
  return (
    <div dir={LANG_DIR[lang]} lang={lang} className="relative min-h-dvh flex flex-col bg-gray-50">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-24 -right-24 h-80 w-80 rounded-full bg-emerald-300/40 blur-3xl" />
        <div className="absolute top-48 -left-28 h-80 w-80 rounded-full bg-violet-300/35 blur-3xl" />
        <div className="absolute top-[40rem] -right-20 h-72 w-72 rounded-full bg-amber-200/50 blur-3xl" />
        <div className="absolute bottom-10 left-1/4 h-72 w-72 rounded-full bg-sky-200/40 blur-3xl" />
      </div>
      <div className="relative flex-1 w-full max-w-2xl mx-auto px-4 py-6 sm:py-10">
        <div className="flex justify-end mb-4">
          <LangToggle lang={lang} onChange={onLang} label={STRINGS[lang].langToggle} />
        </div>
        {children}
      </div>
      {footer && (
        <div
          data-bottom-bar
          className="sticky bottom-0 z-20 bg-white/85 backdrop-blur-md border-t border-gray-100 shadow-[0_-8px_30px_rgba(0,0,0,0.05)]"
        >
          {footer}
        </div>
      )}
    </div>
  );
}

export default function MaintenanceReport() {
  const { token } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const prefs = useMemo(loadPrefs, []);
  const [lang, setLangState] = useState(() => {
    const fromUrl = searchParams.get('lang');
    if (LANGS.includes(fromUrl)) return fromUrl;
    return LANGS.includes(prefs.lang) ? prefs.lang : 'he';
  });
  const t = STRINGS[lang];
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState(prefs.name || '');
  const [office, setOffice] = useState(OFFICES.some((o) => o.key === prefs.office) ? prefs.office : '');
  const [tab, setTab] = useState('supply');
  const [selected, setSelected] = useState({}); // catalog id -> { kind, note }
  const [custom, setCustom] = useState([]); // [{ kind, name, note, photoKey }]
  // Photos by key: "cat:<catalog id>" for a card, the draft key for the "new / other" form
  // (which moves to the custom item when it is added)
  const newDraftKey = () => `custom:${Date.now()}-${Math.random()}`;
  const [draftKey, setDraftKey] = useState(newDraftKey);
  const [website, setWebsite] = useState(''); // honeypot
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);

  /* Server texts are Hebrew; in English show our own message for the status instead */
  const errorText = useCallback(
    (err, fallback) => (lang === 'en' ? EN_HTTP_ERRORS[err?.response?.status] || fallback : apiErrorMessage(err, fallback)),
    [lang],
  );

  const uploadPhoto = useCallback((blob) => publicMaintenanceApi.uploadPhoto(token, blob), [token]);
  const photos = usePhotoUploads({
    upload: uploadPhoto,
    errorText,
    messages: { tooLarge: t.photoTooLarge, decode: t.photoDecodeError, upload: t.photoUploadError },
  });
  const photoHandlers = (key) => ({
    photo: photos.photos[key],
    onPhoto: (file) => photos.attach(key, file),
    onRemovePhoto: () => photos.remove(key),
    onRetryPhoto: () => photos.retry(key),
  });

  const setLang = (next) => {
    setLangState(next);
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...loadPrefs(), lang: next }));
    setSearchParams(
      (params) => {
        const p = new URLSearchParams(params);
        if (next === 'en') p.set('lang', 'en');
        else p.delete('lang');
        return p;
      },
      { replace: true },
    );
  };

  /* The whole document follows the page's language while it is open (the app itself is Hebrew) */
  useEffect(() => {
    const root = document.documentElement;
    const before = { lang: root.lang, dir: root.dir };
    root.lang = lang;
    root.dir = LANG_DIR[lang];
    document.title = t.pageTitle;
    return () => {
      root.lang = before.lang;
      root.dir = before.dir;
    };
  }, [lang, t.pageTitle]);

  /* Loaded again when the language changes: English names come from the server (and
     may be translated on the first English load). Until then the current list stays. */
  const hasCatalog = useRef(false);
  useEffect(() => {
    let stale = false;
    publicMaintenanceApi
      .catalog(token, lang)
      .then((res) => {
        if (stale) return;
        hasCatalog.current = true;
        setCatalog(res.data);
      })
      .catch((err) => !stale && !hasCatalog.current && setLoadError(err));
    return () => {
      stale = true;
    };
  }, [token, lang]);

  const count = Object.keys(selected).length + custom.length;
  const countByTab = {
    supply: Object.values(selected).filter((s) => s.kind === 'supply').length,
    issue: Object.values(selected).filter((s) => s.kind === 'issue').length,
    other: custom.length,
  };
  const missing = !name.trim()
    ? t.missingName
    : !office
      ? t.missingOffice
      : !count
        ? t.missingItems
        : photos.busy
          ? t.waitForPhotos
          : '';

  const toggle = (item, kind) => {
    if (selected[item.id]) photos.remove(`cat:${item.id}`);
    setSelected((prev) => {
      const next = { ...prev };
      if (next[item.id]) delete next[item.id];
      else if (count < MAX_ITEMS_PER_REPORT) next[item.id] = { kind, note: '' };
      return next;
    });
  };
  const setNote = (id, note) => setSelected((prev) => ({ ...prev, [id]: { ...prev[id], note } }));

  const addCustom = (c) => {
    setCustom((prev) => [...prev, { ...c, photoKey: draftKey }]);
    setDraftKey(newDraftKey());
  };
  const removeCustom = (i) => {
    photos.remove(custom[i].photoKey);
    setCustom((prev) => prev.filter((_, j) => j !== i));
  };

  const reset = () => {
    photos.clear();
    setDraftKey(newDraftKey());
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
      ...Object.entries(selected).map(([id, s]) => ({
        kind: s.kind,
        catalog_id: id,
        note: s.note.trim(),
        photo_id: photos.idFor(`cat:${id}`),
      })),
      ...custom.map((c) => ({ kind: c.kind, name: c.name, note: c.note, photo_id: photos.idFor(c.photoKey) })),
    ];
    try {
      const res = await publicMaintenanceApi.submit(token, {
        reporter_name: name.trim(),
        office,
        items,
        website,
      });
      localStorage.setItem(PREFS_KEY, JSON.stringify({ ...loadPrefs(), name: name.trim(), office }));
      // Which tabs the report came from: catalog supplies / catalog issues / free text
      const types = new Set([
        ...Object.values(selected).map((s) => s.kind),
        ...(custom.length ? ['other'] : []),
      ]);
      setDone({ received: res.data.received, type: types.size === 1 ? [...types][0] : 'mixed' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(errorText(err, t.sendError));
    } finally {
      setSending(false);
    }
  };

  const shellProps = { lang, onLang: setLang };

  if (loadError) {
    return (
      <Shell {...shellProps}>
        <div className={`${cardClass} p-10 text-center mt-6`}>
          <div className="mx-auto mb-4 h-16 w-16 rounded-2xl bg-gray-100 flex items-center justify-center text-3xl">🔒</div>
          <h1 className="text-lg font-bold text-gray-900">{t.loadErrorTitle}</h1>
          <p className="text-sm text-gray-500 mt-2">{errorText(loadError, t.loadError)}</p>
        </div>
      </Shell>
    );
  }
  if (!catalog) {
    return (
      <Shell {...shellProps}>
        <div className="flex flex-col items-center justify-center gap-3 py-32 text-gray-400">
          <Loader2 className="h-8 w-8 animate-spin text-teal-500" />
          <span className="text-sm">{t.loading}</span>
        </div>
      </Shell>
    );
  }
  if (done) {
    const thanks = THANKS[done.type] || THANKS.mixed;
    return (
      <Shell {...shellProps}>
        <div className={`${cardClass} p-10 text-center mt-6 animate-fade-in`}>
          <div
            className={`mx-auto mb-5 h-20 w-20 rounded-3xl bg-gradient-to-br ${thanks.gradient} flex items-center justify-center text-4xl shadow-lg`}
            aria-hidden="true"
          >
            {thanks.emoji}
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{t.thanksTitle(name.trim())}</h1>
          <p className="text-gray-600 mt-2">{t.thanks[done.type] || t.thanks.mixed}</p>
          <p className="text-xs text-gray-400 mt-1">
            ({done.received} {t.received(done.received)})
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-8 inline-flex items-center gap-2 bg-gradient-to-l from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white rounded-2xl px-6 py-3 text-sm font-semibold shadow-md shadow-emerald-200 transition-all"
          >
            <Plus className="h-4 w-4" />
            {t.anotherReport}
          </button>
        </div>
      </Shell>
    );
  }

  const items = tab === 'supply' ? catalog.supplies : catalog.issues;

  return (
    <Shell
      {...shellProps}
      footer={
        <div className="max-w-2xl mx-auto px-4 pt-3 pb-safe-3 space-y-2">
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
            className="w-full flex items-center justify-center gap-2 bg-gradient-to-l from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 disabled:from-gray-300 disabled:to-gray-300 disabled:shadow-none text-white rounded-2xl py-3.5 text-base font-bold shadow-lg shadow-emerald-200 transition-all"
          >
            {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5 rtl:-scale-x-100" />}
            {sending ? t.sending : count ? `${t.send} (${count})` : t.send}
          </button>
          {missing && <p className="text-center text-[11px] text-gray-400">{missing}</p>}
        </div>
      }
    >
      <header className="text-center mb-7">
        <div
          className="mx-auto mb-3 h-16 w-16 rounded-3xl bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center text-3xl shadow-lg shadow-emerald-200 rotate-3"
          aria-hidden="true"
        >
          🧺
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">{t.title}</h1>
        <p className="text-gray-500 mt-1.5 text-sm sm:text-base">{t.subtitle}</p>
      </header>

      {/* Who & where */}
      <section className={`${cardClass} p-5 sm:p-6 space-y-5`}>
        <div>
          <label htmlFor="reporter" className="block text-sm font-semibold text-gray-700 mb-1.5">{t.nameLabel}</label>
          <input
            id="reporter"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_REPORTER_LENGTH}
            autoComplete="given-name"
            placeholder={t.namePlaceholder}
            className={inputClass}
          />
        </div>
        <div>
          <span className="block text-sm font-semibold text-gray-700 mb-1.5">{t.officeLabel}</span>
          <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label={t.officeAria}>
            {OFFICES.map((o) => {
              const theme = officeTheme(o.key);
              const active = office === o.key;
              return (
                <button
                  key={o.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setOffice(o.key)}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-2 rounded-2xl border-2 py-3.5 text-sm font-bold transition-all ${
                    active ? `${theme.active} ring-4` : 'border-gray-100 bg-white text-gray-600 hover:border-gray-200'
                  }`}
                >
                  <span
                    className={`h-10 w-10 rounded-xl flex items-center justify-center text-xl ${theme.tile}`}
                    aria-hidden="true"
                  >
                    {o.emoji}
                  </span>
                  {t.offices[o.key] || o.label}
                </button>
              );
            })}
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

      {/* Tabs: each section has its own color */}
      <nav className="mt-6 grid grid-cols-3 gap-1.5 bg-white/80 backdrop-blur rounded-2xl p-1.5 shadow-sm ring-1 ring-gray-100">
        {TABS.map((key) => {
          const theme = KIND_THEME[key];
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 rounded-xl py-2.5 px-1 text-xs sm:text-sm font-semibold transition-all ${
                active ? `${theme.tab} shadow-md` : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50'
              }`}
            >
              <span className="text-lg sm:text-base" aria-hidden="true">{theme.emoji}</span>
              <span className="text-center leading-tight">{t.tabs[key]}</span>
              {countByTab[key] > 0 && (
                <span
                  className={`absolute -top-1.5 -end-1 sm:static text-[10px] font-bold rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center ${
                    active ? 'bg-white text-gray-800' : theme.count
                  }`}
                >
                  {countByTab[key]}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <section className="mt-4 animate-fade-in" key={tab}>
        {tab !== 'other' ? (
          items.length ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-start">
              {items.map((item, i) => (
                <CatalogButton
                  key={item.id}
                  t={t}
                  lang={lang}
                  item={item}
                  kind={tab}
                  tile={TILE_PALETTE[i % TILE_PALETTE.length]}
                  selected={Boolean(selected[item.id])}
                  note={selected[item.id]?.note || ''}
                  onToggle={() => toggle(item, tab)}
                  onNote={(v) => setNote(item.id, v)}
                  {...photoHandlers(`cat:${item.id}`)}
                />
              ))}
            </div>
          ) : (
            <p className="text-center text-sm text-gray-400 py-10">{t.emptyList}</p>
          )
        ) : (
          <div className={`${cardClass} p-5 sm:p-6 space-y-5`}>
            <OtherForm
              t={t}
              disabled={count >= MAX_ITEMS_PER_REPORT}
              onAdd={addCustom}
              {...photoHandlers(draftKey)}
            />
            {custom.length > 0 && (
              <ul className="space-y-2 border-t border-gray-100 pt-4">
                {custom.map((c, i) => {
                  const photo = photos.photos[c.photoKey];
                  return (
                  <li key={c.photoKey} className="flex items-start gap-3 bg-gray-50 rounded-2xl px-3 py-2.5 animate-fade-in">
                    <span
                      className={`h-9 w-9 flex-shrink-0 rounded-xl flex items-center justify-center text-lg ${KIND_THEME[c.kind].tile}`}
                      aria-hidden="true"
                    >
                      {c.kind === 'issue' ? '🛠️' : '🛒'}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-800 break-words">{c.name}</p>
                      {c.note && <p className="text-xs text-gray-500 break-words">{c.note}</p>}
                      {photo?.status === 'error' && (
                        <p className="text-[11px] text-rose-600 mt-0.5">
                          {photo.error}{' '}
                          {photo.blob && (
                            <button
                              type="button"
                              onClick={() => photos.retry(c.photoKey)}
                              className="inline-flex items-center gap-0.5 font-semibold text-gray-600 hover:text-gray-900"
                            >
                              <RefreshCw className="h-3 w-3" />
                              {t.retry}
                            </button>
                          )}
                        </p>
                      )}
                    </div>
                    {photo && <PhotoThumb photo={photo} size="h-9 w-9" />}
                    <button
                      type="button"
                      onClick={() => removeCustom(i)}
                      className="text-gray-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg p-1.5 transition-colors"
                      title={t.remove}
                      aria-label={t.remove}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>
    </Shell>
  );
}
