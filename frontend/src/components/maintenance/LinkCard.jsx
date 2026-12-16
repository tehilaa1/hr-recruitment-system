import { useState } from 'react';
import { Check, Copy, ExternalLink, Link2, Loader2, RefreshCw } from 'lucide-react';
import { apiErrorMessage, maintenanceApi } from '../../api/client';
import { maintenanceReportUrl } from '../../constants/maintenance';

/* The public report link for employees: copy / open / replace (if it leaked) */
export default function LinkCard({ link, onChange }) {
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [error, setError] = useState('');
  const url = link ? maintenanceReportUrl(link.token) : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('ההעתקה נכשלה — סמני את הקישור והעתיקי ידנית');
    }
  };

  const rotate = async () => {
    if (!window.confirm('ליצור קישור חדש?\nהקישור הנוכחי יפסיק לעבוד מיד, ויהיה צורך לשלוח לעובדות את הקישור החדש.')) return;
    setRotating(true);
    setError('');
    try {
      const res = await maintenanceApi.rotateLink();
      onChange(res.data);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setRotating(false);
    }
  };

  return (
    <div className="bg-gradient-to-l from-teal-50 to-white border border-teal-100 rounded-2xl p-4 sm:p-5">
      <div className="flex items-center gap-2 mb-2">
        <div className="rounded-xl p-2 bg-teal-100 text-teal-700">
          <Link2 className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-gray-900">קישור הדיווח לעובדות</h2>
          <p className="text-xs text-gray-500">ללא התחברות. העובדות יכולות רק לשלוח דיווח — לא לראות דיווחים קודמים.</p>
        </div>
      </div>
      <div className="flex flex-col sm:flex-row gap-2 mt-3">
        <input
          readOnly
          dir="ltr"
          value={url || 'טוען…'}
          onFocus={(e) => e.target.select()}
          className="flex-1 min-w-0 bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs text-gray-600 font-mono"
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={copy}
            disabled={!url}
            className="flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-50"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'הועתק' : 'העתקה'}
          </button>
          <a
            href={url || undefined}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 rounded-lg px-3 py-2 text-xs font-medium"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            פתיחה
          </a>
          <button
            type="button"
            onClick={rotate}
            disabled={rotating || !url}
            title="אם הקישור הגיע למי שלא צריך — צרי קישור חדש והישן יבוטל"
            className="flex items-center gap-1.5 border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 rounded-lg px-3 py-2 text-xs font-medium disabled:opacity-50"
          >
            {rotating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            החלפת קישור
          </button>
        </div>
      </div>
      {error && <p className="text-xs text-rose-600 mt-2">{error}</p>}
    </div>
  );
}
