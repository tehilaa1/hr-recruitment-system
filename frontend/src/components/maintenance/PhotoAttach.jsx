import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Loader2, RefreshCw, X } from 'lucide-react';
import { compressImage } from '../../utils/compressImage';

/*
 * Photos on the public report page: one optional photo per reported item, on a
 * catalog card or on a "new / other" item. A photo is compressed in the browser,
 * uploaded right away and its id sent with the report.
 */

const isBusy = (photo) => photo?.status === 'compressing' || photo?.status === 'uploading';
const dropPreview = (photo) => photo?.preview && URL.revokeObjectURL(photo.preview);

/*
 * The photos of a report, by a key the page chooses (e.g. "cat:<item id>").
 * photo: { token, status: compressing | uploading | done | error, preview, blob, id, error }
 *   upload(blob) → Promise<{ data: { id } }>
 *   messages: { tooLarge, decode, upload } texts in the page's language
 *   errorText(err, fallback) → the message to show for a failed upload
 */
export function usePhotoUploads({ upload, messages, errorText }) {
  const [photos, setPhotos] = useState({});
  const current = useRef(photos);
  current.current = photos;
  // The language can change while a photo is uploading: always use the latest texts
  const texts = useRef({ messages, errorText });
  texts.current = { messages, errorText };

  /* Changes a photo only if it is still the same one (not replaced or removed meanwhile) */
  const patch = useCallback(
    (key, token, changes) =>
      setPhotos((prev) => (prev[key]?.token === token ? { ...prev, [key]: { ...prev[key], ...changes } } : prev)),
    [],
  );

  const send = useCallback(
    async (key, token, blob) => {
      patch(key, token, { status: 'uploading', error: '' });
      try {
        const res = await upload(blob);
        patch(key, token, { status: 'done', id: res.data.id });
      } catch (err) {
        patch(key, token, { status: 'error', error: texts.current.errorText(err, texts.current.messages.upload) });
      }
    },
    [patch, upload],
  );

  const attach = useCallback(
    async (key, file) => {
      const token = `${Date.now()}-${Math.random()}`;
      dropPreview(current.current[key]);
      setPhotos((prev) => ({ ...prev, [key]: { token, status: 'compressing' } }));
      let blob;
      try {
        blob = await compressImage(file);
      } catch (err) {
        const { messages: m } = texts.current;
        patch(key, token, { status: 'error', error: err.message === 'too-large' ? m.tooLarge : m.decode });
        return;
      }
      if (current.current[key]?.token !== token) return; // removed or replaced while compressing
      patch(key, token, { preview: URL.createObjectURL(blob), blob });
      await send(key, token, blob);
    },
    [patch, send],
  );

  const retry = useCallback(
    (key) => {
      const photo = current.current[key];
      if (photo?.blob) send(key, photo.token, photo.blob);
    },
    [send],
  );

  const remove = useCallback((key) => {
    dropPreview(current.current[key]);
    setPhotos((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    Object.values(current.current).forEach(dropPreview);
    setPhotos({});
  }, []);

  useEffect(() => () => Object.values(current.current).forEach(dropPreview), []);

  return useMemo(
    () => ({
      photos,
      attach,
      retry,
      remove,
      clear,
      busy: Object.values(photos).some(isBusy),
      /* The uploaded photo's id, for the report payload (undefined while not uploaded) */
      idFor: (key) => (photos[key]?.status === 'done' ? photos[key].id : undefined),
    }),
    [photos, attach, retry, remove, clear],
  );
}

/*
 * The camera button and its menu: "take photo" (the camera on phones) or
 * "choose from gallery / file". The menu opens under the nearest positioned
 * ancestor, as wide as it, so it stays on screen in either direction.
 */
export function PhotoMenu({ t, open, onOpenChange, onFile, children }) {
  const ref = useRef(null);
  const cameraInput = useRef(null);
  const fileInput = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) onOpenChange(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open, onOpenChange]);

  const pick = (input) => {
    onOpenChange(false);
    input.current?.click();
  };
  const changed = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so picking the same file again still fires
    if (file) onFile(file);
  };

  const option =
    'w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 focus:outline-none focus-visible:bg-gray-100 text-start';
  return (
    <div ref={ref} className="flex-shrink-0">
      {children}
      {open && (
        <div
          role="menu"
          className="absolute top-full mt-1.5 inset-x-0 z-30 bg-white rounded-xl shadow-lg ring-1 ring-black/5 py-1 animate-fade-in"
        >
          <button type="button" role="menuitem" className={option} onClick={() => pick(cameraInput)}>
            <Camera className="h-4 w-4 flex-shrink-0 text-gray-500" />
            {t.takePhoto}
          </button>
          <button type="button" role="menuitem" className={option} onClick={() => pick(fileInput)}>
            <ImageIcon className="h-4 w-4 flex-shrink-0 text-gray-500" />
            {t.choosePhoto}
          </button>
        </div>
      )}
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={changed} />
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={changed} />
    </div>
  );
}

/* The camera icon button that opens PhotoMenu */
export function CameraButton({ t, theme, hasPhoto, open, onClick, size = 'h-[30px] w-[30px]' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="menu"
      aria-expanded={open}
      title={t.addPhoto}
      aria-label={t.addPhoto}
      className={`${size} flex items-center justify-center rounded-lg border transition-colors focus:outline-none focus-visible:ring-2 ${theme.focus} ${
        hasPhoto ? theme.soft : 'border-gray-200 bg-white text-gray-500 hover:text-gray-800 hover:bg-gray-50'
      }`}
    >
      <Camera className="h-4 w-4" />
    </button>
  );
}

/* Thumbnail of an attached photo, with its upload state and replace / retry / remove */
export function PhotoPreview({ t, photo, theme, onReplace, onRemove, onRetry }) {
  const busy = isBusy(photo);
  return (
    <div className="mt-2 flex items-center gap-2 animate-fade-in">
      <PhotoThumb photo={photo} />
      <div className="flex-1 min-w-0 text-[11px] leading-tight">
        {photo.status === 'error' ? (
          <span className="text-rose-600">{photo.error}</span>
        ) : (
          <span className={busy ? 'text-gray-400' : theme.text}>{busy ? t.uploadingPhoto : t.photoAttached}</span>
        )}
        <div className="flex items-center gap-2 mt-0.5">
          {photo.status === 'error' && photo.blob && (
            <button type="button" onClick={onRetry} className="inline-flex items-center gap-0.5 font-semibold text-gray-600 hover:text-gray-900">
              <RefreshCw className="h-3 w-3" />
              {t.retry}
            </button>
          )}
          {onReplace && (
            <button type="button" onClick={onReplace} className="font-semibold text-gray-600 hover:text-gray-900">
              {t.replacePhoto}
            </button>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={onRemove}
        title={t.removePhoto}
        aria-label={t.removePhoto}
        className="flex-shrink-0 p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/* Just the square thumbnail (with a spinner while it uploads) */
export function PhotoThumb({ photo, size = 'h-11 w-11' }) {
  return (
    <div className={`relative ${size} flex-shrink-0 rounded-lg overflow-hidden bg-gray-100 ring-1 ring-black/5`}>
      {photo.preview && <img src={photo.preview} alt="" className="h-full w-full object-cover" />}
      {isBusy(photo) && (
        <span className="absolute inset-0 flex items-center justify-center bg-white/60">
          <Loader2 className="h-4 w-4 animate-spin text-gray-600" />
        </span>
      )}
      {photo.status === 'error' && (
        <span className="absolute inset-0 flex items-center justify-center bg-rose-50/80 text-rose-500">
          <X className="h-4 w-4" />
        </span>
      )}
    </div>
  );
}
