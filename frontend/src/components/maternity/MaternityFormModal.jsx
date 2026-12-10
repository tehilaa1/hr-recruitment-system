import { useState } from 'react';
import { CalendarPlus, Wand2 } from 'lucide-react';
import { apiErrorMessage, maternityApi } from '../../api/client';
import {
  MATERNITY_COLUMNS,
  emptyMaternityRecord,
  formatIsoDate,
  toMaternityPayload,
} from '../../constants/maternityColumns';
import { expectedReturnDate, hebrewWeekday, localTodayIso, nextCallReminderDate, weekdayOfIso } from '../../utils/dates';
import { buildMaternityCallReminderUrl, openPendingTab } from '../../utils/outlook';
import Modal, { inputClass, primaryButtonClass, secondaryButtonClass } from '../Modal';

function FieldInput({ field, value, onChange, autoFocus }) {
  const common = {
    id: `mat-${field.key}`,
    placeholder: field.placeholder,
    autoFocus,
    className: inputClass,
  };

  switch (field.type) {
    case 'boolean':
      return (
        <div className="flex gap-2">
          {[
            [true, 'כן'],
            [false, 'לא'],
          ].map(([val, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => onChange(val)}
              className={`flex-1 border rounded-lg py-2 text-sm font-medium transition-colors ${
                Boolean(value) === val
                  ? val
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-700'
                    : 'border-gray-400 bg-gray-50 text-gray-700'
                  : 'border-gray-200 text-gray-500 hover:border-gray-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      );
    case 'choice':
      // Segmented buttons; clicking the selected option again clears it
      return (
        <div className="flex gap-2" role="radiogroup" aria-label={field.formLabel ?? field.label}>
          {field.options.map((opt) => (
            <button
              key={opt}
              type="button"
              role="radio"
              aria-checked={value === opt}
              onClick={() => onChange(value === opt ? '' : opt)}
              className={`flex-1 border rounded-lg py-2 text-sm font-medium transition-colors ${
                value === opt
                  ? opt === 'בן'
                    ? 'border-sky-400 bg-sky-50 text-sky-700'
                    : 'border-pink-400 bg-pink-50 text-pink-700'
                  : 'border-gray-200 text-gray-500 hover:border-gray-300'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      );
    case 'textarea':
      return (
        <textarea
          {...common}
          rows={3}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputClass} resize-none`}
        />
      );
    default:
      return (
        <input
          {...common}
          type={field.type === 'tel' ? 'tel' : field.type}
          dir={['tel', 'email'].includes(field.type) ? 'ltr' : undefined}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
}

/* Fills expected_return_date with birth_date + 15 weeks; the date input stays editable */
function AutoReturnDate({ birthDate, value, onFill }) {
  const computed = expectedReturnDate(birthDate);
  const applied = Boolean(computed) && value === computed;
  return (
    <div className="mt-1.5 flex items-center gap-2 flex-wrap">
      <button
        type="button"
        onClick={() => onFill(computed)}
        disabled={!computed}
        title={computed ? `ימולא ${formatIsoDate(computed)} — ניתן לשנות ידנית` : 'יש להזין קודם תאריך לידה'}
        className="flex items-center gap-1 text-xs font-medium text-pink-600 hover:text-pink-700 hover:underline disabled:text-gray-300 disabled:no-underline disabled:cursor-not-allowed"
      >
        <Wand2 className="h-3.5 w-3.5" />
        חשב אוטומטית (15 שבועות מתאריך הלידה)
      </button>
      {applied && <span className="text-[11px] text-emerald-600">✓ חושב לפי תאריך הלידה</span>}
    </div>
  );
}

/*
 * "תזמון באאוטלוק": after saving, open a pre-filled Outlook event to call her.
 * Date defaults to the next workday (nextCallReminderDate) and can be changed.
 */
function CallReminderOption({ enabled, onToggle, date, onDate }) {
  const weekend = [5, 6].includes(weekdayOfIso(date));
  return (
    <div className="sm:col-span-2 rounded-xl border border-violet-200 bg-violet-50/50 px-4 py-3 space-y-2">
      <label className="flex items-center gap-2 text-sm font-medium text-violet-800 cursor-pointer">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onToggle(e.target.checked)}
          className="h-4 w-4 accent-violet-600"
        />
        <CalendarPlus className="h-4 w-4" />
        תזמון שיחת מעקב ב-Outlook לאחר השמירה
      </label>
      {enabled && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600 pr-6">
          <span>תאריך:</span>
          <input
            type="date"
            value={date}
            min={localTodayIso()}
            onChange={(e) => onDate(e.target.value)}
            className="border border-gray-200 rounded-lg px-2 py-1 text-xs bg-white"
          />
          <span className="font-medium">{hebrewWeekday(date)}, 10:00–10:30</span>
          {date === nextCallReminderDate() ? (
            <span className="text-gray-400">(ברירת מחדל: מחר; חמישי–שבת עוברים ליום ראשון)</span>
          ) : (
            <button type="button" onClick={() => onDate(nextCallReminderDate())} className="text-violet-600 hover:underline">
              איפוס לברירת המחדל
            </button>
          )}
          {weekend && <span className="text-amber-700">שימו לב: התאריך שנבחר חל בסוף השבוע</span>}
        </div>
      )}
    </div>
  );
}

function Label({ field }) {
  return (
    <label htmlFor={`mat-${field.key}`} className="block text-sm font-medium text-gray-700 mb-1.5">
      {field.formLabel ?? field.label}
      {field.required && <span className="text-red-500"> *</span>}
    </label>
  );
}

/* Add / edit a maternity-leave record. `record` = null for a new one. */
export default function MaternityFormModal({ record, onClose, onSaved }) {
  const isEdit = Boolean(record?.id);
  const [form, setForm] = useState(() => ({ ...emptyMaternityRecord(), ...(record ?? {}) }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [remind, setRemind] = useState(false);
  const [reminderDate, setReminderDate] = useState(() => nextCallReminderDate());

  const set = (key, value) => setForm((p) => ({ ...p, [key]: value }));

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!form.name?.trim()) {
      setError('שם הוא שדה חובה');
      return;
    }
    if (
      form.birth_date &&
      form.expected_return_date &&
      form.expected_return_date < form.birth_date
    ) {
      setError('תאריך החזרה המשוער לא יכול להיות לפני תאריך הלידה');
      return;
    }
    if (remind && !reminderDate) {
      setError('יש לבחור תאריך לתזכורת ב-Outlook');
      return;
    }
    if (remind && reminderDate < localTodayIso()) {
      setError('תאריך התזכורת ב-Outlook כבר עבר');
      return;
    }
    setError('');
    setSaving(true);
    // Opened now, while still inside the click, so the popup blocker allows it
    const outlookTab = remind ? openPendingTab() : null;
    try {
      const payload = toMaternityPayload(form);
      const { data } = isEdit
        ? await maternityApi.update(record.id, payload)
        : await maternityApi.create(payload);
      outlookTab?.go(buildMaternityCallReminderUrl({ ...form, ...data }, reminderDate));
      onSaved(data, isEdit);
      onClose();
    } catch (err) {
      outlookTab?.cancel();
      setError(apiErrorMessage(err, 'שגיאה בשמירה. נסה שנית.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={isEdit ? `עריכת פרטים – ${record.name}` : 'הוספת עובד/ת לחופשת לידה'}
      onClose={onClose}
      maxWidth="max-w-2xl"
      footer={
        <>
          <button type="button" onClick={onClose} className={secondaryButtonClass}>
            ביטול
          </button>
          <button type="button" onClick={handleSubmit} disabled={saving} className={primaryButtonClass}>
            {saving
              ? 'שומר...'
              : `${isEdit ? 'שמירת שינויים' : 'הוספה לטבלה'}${remind ? ' ותזמון ב-Outlook' : ''}`}
          </button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {MATERNITY_COLUMNS.map((col, i) =>
          col.type === 'group' ? (
            <fieldset key={col.key} className="sm:col-span-2">
              <legend className="text-sm font-medium text-gray-700 mb-1.5">{col.label}</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {col.fields.map((f) => (
                  <FieldInput key={f.key} field={f} value={form[f.key]} onChange={(v) => set(f.key, v)} />
                ))}
              </div>
            </fieldset>
          ) : (
            <div key={col.key} className={col.wide ? 'sm:col-span-2' : ''}>
              <Label field={col} />
              <FieldInput
                field={col}
                value={form[col.key]}
                onChange={(v) => set(col.key, v)}
                autoFocus={i === 0}
              />
              {col.key === 'expected_return_date' && (
                <AutoReturnDate
                  birthDate={form.birth_date}
                  value={form.expected_return_date}
                  onFill={(v) => set('expected_return_date', v)}
                />
              )}
            </div>
          )
        )}

        <CallReminderOption
          enabled={remind}
          onToggle={setRemind}
          date={reminderDate}
          onDate={setReminderDate}
        />

        {error && (
          <p className="sm:col-span-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}
        {/* Enables Enter-to-submit */}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
