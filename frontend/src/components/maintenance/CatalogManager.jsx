import { useState } from 'react';
import { Check, Eye, EyeOff, Loader2, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { apiErrorMessage, maintenanceApi } from '../../api/client';
import { MAX_NAME_LENGTH } from '../../constants/maintenance';
import { suggestIcon } from '../../utils/maintenanceIcons';

const KINDS = [
  { key: 'supply', label: 'אוכל ושתייה', emoji: '🍎' },
  { key: 'issue', label: 'תקלות ותחזוקה', emoji: '🛠️' },
];

/* One-click emoji picker. icon "" = automatic by name */
function IconPicker({ value, onChange, library, kind, name }) {
  const auto = suggestIcon(name, kind, library);
  const icons = library?.icons || [];
  const ordered = [...icons.filter((i) => i.group === kind), ...icons.filter((i) => i.group !== kind)];
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => onChange('')}
        className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
          !value ? 'border-teal-500 bg-teal-50 text-teal-800' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
        }`}
      >
        <Sparkles className="h-3.5 w-3.5" />
        אוטומטי לפי השם
        <span className="text-base leading-none">{auto}</span>
      </button>
      <div className="grid grid-cols-8 sm:grid-cols-12 gap-1 max-h-40 overflow-y-auto p-1 bg-gray-50 rounded-lg border border-gray-100">
        {ordered.map((i) => (
          <button
            key={i.emoji}
            type="button"
            title={i.label}
            onClick={() => onChange(i.emoji)}
            className={`aspect-square flex items-center justify-center text-xl rounded-md transition-all ${
              value === i.emoji ? 'bg-white ring-2 ring-teal-500 shadow-sm' : 'hover:bg-white'
            }`}
          >
            {i.emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

function ItemForm({ initial, kind, library, onSave, onCancel, saving }) {
  const [name, setName] = useState(initial?.name || '');
  // Editing keeps the current icon; a new item starts on "automatic"
  const [icon, setIcon] = useState(initial?.icon || '');
  const shown = icon || suggestIcon(name, kind, library);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSave({ name: name.trim(), icon });
      }}
      className="bg-white border border-teal-200 rounded-xl p-3 space-y-3 animate-fade-in"
    >
      <div className="flex items-center gap-2">
        <span className="text-3xl w-10 text-center" aria-hidden="true">{shown}</span>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={MAX_NAME_LENGTH}
          placeholder={kind === 'supply' ? 'שם המוצר, למשל: קפה' : 'שם התקלה, למשל: מקרר'}
          className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
        />
      </div>
      <IconPicker value={icon} onChange={setIcon} library={library} kind={kind} name={name} />
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 text-xs rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50">
          ביטול
        </button>
        <button
          type="submit"
          disabled={!name.trim() || saving}
          className="flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-50"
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
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-bold text-gray-900 flex items-center gap-2">
          <span>{kind.emoji}</span>
          {kind.label}
          <span className="text-xs font-normal text-gray-400">({items.filter((i) => i.active).length} מוצגים)</span>
        </h3>
        {!adding && (
          <button
            type="button"
            onClick={() => { setAdding(true); setEditing(null); }}
            className="flex items-center gap-1 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg px-2.5 py-1.5"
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
              <span className="text-2xl w-8 text-center">{item.icon}</span>
              <span className="flex-1 text-sm font-medium text-gray-800 truncate">
                {item.name}
                {!item.active && <span className="mr-2 text-[11px] text-gray-400">(מוסתר)</span>}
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
