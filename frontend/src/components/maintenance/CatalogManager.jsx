import { useState } from 'react';
import { Check, Eye, EyeOff, Languages, Loader2, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { apiErrorMessage, maintenanceApi } from '../../api/client';
import { KIND_THEME, MAX_NAME_LENGTH } from '../../constants/maintenance';
import { suggestIcon } from '../../utils/maintenanceIcons';

const KINDS = [
  { key: 'supply', ...KIND_THEME.supply },
  { key: 'issue', ...KIND_THEME.issue },
];

/* One-click emoji picker, in category sections. icon "" = automatic by name */
function IconPicker({ value, onChange, library, kind, name }) {
  const [category, setCategory] = useState('all');
  const theme = KIND_THEME[kind];
  const auto = suggestIcon(name, kind, library);
  // An older backend sends no categories: then everything is one section
  const icons = (library?.icons || []).map((i) => ({ ...i, category: i.category || 'כל האייקונים' }));
  const allCategories = library?.categories?.length ? library.categories : [...new Set(icons.map((i) => i.category))];
  // Sections of this kind first (food sections for a supply, issues for an issue)
  const categories = allCategories.filter((c) => icons.some((i) => i.category === c));
  const ownFirst = [
    ...categories.filter((c) => icons.some((i) => i.category === c && i.group === kind)),
    ...categories.filter((c) => !icons.some((i) => i.category === c && i.group === kind)),
  ];
  const sections = (category === 'all' ? ownFirst : [category]).map((c) => ({
    name: c,
    icons: icons.filter((i) => i.category === c),
  }));

  const chip = (key, label) => (
    <button
      key={key}
      type="button"
      onClick={() => setCategory(key)}
      className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
        category === key ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => onChange('')}
        className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
          !value ? `${theme.soft}` : 'border-gray-200 text-gray-600 hover:bg-gray-50'
        }`}
      >
        <Sparkles className="h-3.5 w-3.5" />
        אוטומטי לפי השם
        <span className="text-base leading-none">{auto}</span>
      </button>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {chip('all', `הכל (${icons.length})`)}
        {ownFirst.map((c) => chip(c, c))}
      </div>
      <div className="max-h-56 overflow-y-auto p-2 bg-gray-50 rounded-xl ring-1 ring-gray-100 space-y-3">
        {sections.map((sec) => (
          <div key={sec.name}>
            {category === 'all' && (
              <p className="text-[11px] font-semibold text-gray-400 mb-1 px-1">{sec.name}</p>
            )}
            <div className="grid grid-cols-8 sm:grid-cols-10 gap-1">
              {sec.icons.map((i) => (
                <button
                  key={i.emoji}
                  type="button"
                  title={i.label}
                  aria-label={i.label}
                  aria-pressed={value === i.emoji}
                  onClick={() => onChange(i.emoji)}
                  className={`aspect-square flex items-center justify-center text-xl rounded-lg transition-all ${
                    value === i.emoji ? `bg-white ring-2 ${theme.ring} shadow-sm scale-110` : 'hover:bg-white hover:scale-110'
                  }`}
                >
                  {i.emoji}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ItemForm({ initial, kind, library, onSave, onCancel, saving }) {
  const [name, setName] = useState(initial?.name || '');
  // English name on the employees' page; empty = translated automatically from the Hebrew name
  const [nameEn, setNameEn] = useState(initial?.name_en || '');
  // The current automatic translation only fits while the Hebrew name is unchanged
  const autoEn = initial && name.trim() === initial.name ? initial.name_en_auto : '';
  // Editing keeps the current icon; a new item starts on "automatic"
  const [icon, setIcon] = useState(initial?.icon || '');
  const shown = icon || suggestIcon(name, kind, library);
  const theme = KIND_THEME[kind];
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSave({ name: name.trim(), name_en: nameEn.trim(), icon });
      }}
      className={`border-2 rounded-2xl p-3 space-y-3 animate-fade-in ${theme.card}`}
    >
      <div className="flex items-center gap-2">
        <span className={`h-12 w-12 flex-shrink-0 rounded-2xl flex items-center justify-center text-2xl bg-white shadow-sm`} aria-hidden="true">
          {shown}
        </span>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={MAX_NAME_LENGTH}
          placeholder={kind === 'supply' ? 'שם המוצר, למשל: קפה' : 'שם התקלה, למשל: מקרר'}
          className={`flex-1 bg-white border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 ${theme.focus}`}
        />
      </div>
      <div>
        <label className="flex items-center gap-1 text-[11px] font-semibold text-gray-500 mb-1">
          <Languages className="h-3.5 w-3.5" />
          שם באנגלית (לא חובה)
        </label>
        <input
          dir="ltr"
          lang="en"
          value={nameEn}
          onChange={(e) => setNameEn(e.target.value)}
          maxLength={MAX_NAME_LENGTH}
          placeholder={autoEn || 'Translated automatically'}
          className={`w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-left placeholder:text-gray-400 focus:outline-none focus:ring-2 ${theme.focus}`}
        />
        <p className="text-[11px] text-gray-400 mt-1">
          {autoEn
            ? 'משאירים ריק? יוצג התרגום האוטומטי שמופיע בשדה.'
            : 'משאירים ריק? השם יתורגם אוטומטית לעובדות שבוחרות באנגלית.'}
        </p>
      </div>
      <IconPicker value={icon} onChange={setIcon} library={library} kind={kind} name={name} />
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 text-xs rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50">
          ביטול
        </button>
        <button
          type="submit"
          disabled={!name.trim() || saving}
          className={`flex items-center gap-1 px-3.5 py-1.5 text-xs rounded-xl text-white font-semibold shadow-sm disabled:opacity-50 transition-opacity ${theme.check} hover:opacity-90`}
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          שמירה
        </button>
      </div>
    </form>
  );
}

function KindColumn({ kind, items, library, onCreate, onUpdate, onRemove }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const run = async (fn, done) => {
    setSaving(true);
    try {
      await fn();
      done?.();
    } catch {
      // error already shown above the columns; keep the form open
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl ring-1 ring-gray-100 shadow-sm p-4 sm:p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-bold text-gray-900 flex items-center gap-2.5">
          <span className={`h-10 w-10 rounded-xl flex items-center justify-center text-xl ${kind.tile}`} aria-hidden="true">{kind.emoji}</span>
          <span>
            {kind.label}
            <span className="block text-xs font-normal text-gray-400">{items.filter((i) => i.active).length} מוצגים לעובדות</span>
          </span>
        </h3>
        {!adding && (
          <button
            type="button"
            onClick={() => { setAdding(true); setEditing(null); }}
            className={`flex items-center gap-1 text-xs font-semibold border rounded-xl px-3 py-1.5 transition-colors hover:brightness-95 ${kind.soft}`}
          >
            <Plus className="h-3.5 w-3.5" />
            הוספה
          </button>
        )}
      </div>
      {adding && (
        <div className="mb-3">
          <ItemForm
            kind={kind.key}
            library={library}
            saving={saving}
            onCancel={() => setAdding(false)}
            onSave={(data) => run(() => onCreate({ kind: kind.key, ...data }), () => setAdding(false))}
          />
        </div>
      )}
      <ul className="divide-y divide-gray-50">
        {items.map((item) =>
          editing === item.id ? (
            <li key={item.id} className="py-2">
              <ItemForm
                initial={item}
                kind={kind.key}
                library={library}
                saving={saving}
                onCancel={() => setEditing(null)}
                onSave={(data) => run(() => onUpdate(item.id, data), () => setEditing(null))}
              />
            </li>
          ) : (
            <li key={item.id} className={`flex items-center gap-3 py-2 ${item.active ? '' : 'opacity-50'}`}>
              <span className={`h-10 w-10 flex-shrink-0 rounded-xl flex items-center justify-center text-xl ${item.active ? kind.tile : 'bg-gray-100 grayscale'}`}>
                {item.icon}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium text-gray-800 truncate">
                  {item.name}
                  {!item.active && <span className="mr-2 text-[11px] text-gray-400">(מוסתר)</span>}
                </span>
                {(item.name_en || item.name_en_auto) && (
                  <span
                    dir="ltr"
                    className="block text-[11px] text-gray-400 truncate text-right"
                    title={item.name_en ? 'שם באנגלית' : 'תרגום אוטומטי'}
                  >
                    {item.name_en || item.name_en_auto}
                    {!item.name_en && ' ✨'}
                  </span>
                )}
              </span>
              <button
                type="button"
                title={item.active ? 'הסתרה מהעובדות' : 'הצגה לעובדות'}
                onClick={() => onUpdate(item.id, { active: !item.active }).catch(() => {})}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
              >
                {item.active ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              </button>
              <button
                type="button"
                title="עריכה"
                onClick={() => { setEditing(item.id); setAdding(false); }}
                className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="מחיקה"
                onClick={() => window.confirm(`למחוק את "${item.name}" מהקטלוג?`) && onRemove(item.id).catch(() => {})}
                className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          )
        )}
        {!items.length && <li className="py-6 text-center text-sm text-gray-400">אין עדיין פריטים, הקטלוג מחכה לך ✨</li>}
      </ul>
    </div>
  );
}

/* The buttons employees see on the public page: add / edit / hide / delete */
export default function CatalogManager({ catalog, library, onChange }) {
  const [error, setError] = useState('');

  const wrap = (fn) => async (...args) => {
    setError('');
    try {
      await fn(...args);
      await onChange();
    } catch (err) {
      setError(apiErrorMessage(err));
      throw err;
    }
  };
  // These reject on failure (after showing the error), so a form stays open
  const create = wrap((data) => maintenanceApi.createCatalogItem(data));
  const update = wrap((id, data) => maintenanceApi.updateCatalogItem(id, data));
  const remove = wrap((id) => maintenanceApi.removeCatalogItem(id));

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500">
        אלה הכפתורים שהעובדות רואות בקישור. אפשר להוסיף מוצר בכל רגע — האייקון נבחר אוטומטית לפי השם, או בלחיצה מתוך הסט.
      </p>
      {error && (
        <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl px-3 py-2">
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError('')}><X className="h-4 w-4" /></button>
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {KINDS.map((k) => (
          <KindColumn
            key={k.key}
            kind={k}
            items={catalog.filter((i) => i.kind === k.key)}
            library={library}
            onCreate={create}
            onUpdate={update}
            onRemove={remove}
          />
        ))}
      </div>
    </div>
  );
}
