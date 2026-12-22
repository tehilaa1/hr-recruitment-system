import { useEffect, useState } from 'react';
import { ImageOff, Loader2, X } from 'lucide-react';
import { maintenanceApi } from '../../api/client';

/*
 * A photo an employee attached to a reported item. The image endpoint needs the
 * signed-in user's token, so it is fetched as a blob and shown from a local URL.
 * Click the thumbnail to see it full size.
 */
export default function ReportPhoto({ photoId, size = 'h-14 w-14' }) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let objectUrl = null;
    let cancelled = false;
    maintenanceApi
      .photo(photoId)
      .then((res) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(res.data);
        setUrl(objectUrl);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoId]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (failed) {
    return (
      <span className={`${size} flex-shrink-0 rounded-lg bg-gray-100 flex items-center justify-center text-gray-300`} title="התמונה לא זמינה">
        <ImageOff className="h-4 w-4" />
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => url && setOpen(true)}
        className={`${size} flex-shrink-0 rounded-lg overflow-hidden bg-gray-100 ring-1 ring-black/5 flex items-center justify-center hover:ring-2 hover:ring-teal-300 transition`}
        title="הצגת התמונה"
      >
        {url ? <img src={url} alt="תמונה מהדיווח" className="h-full w-full object-cover" /> : <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="absolute top-4 left-4 text-white/80 hover:text-white bg-black/40 rounded-full p-2"
            aria-label="סגירה"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={url}
            alt="תמונה מהדיווח"
            className="max-h-full max-w-full rounded-xl shadow-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
