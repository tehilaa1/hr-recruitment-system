import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { RECRUITMENT_STATUSES, STATUS_STYLES } from '../constants/statuses';

const EDGE = 8; // min distance from the screen edges
const GAP = 4; // between the badge and the menu

/*
 * The menu is rendered in <body> with a fixed position: inside the table it would be cut off
 * by the table's overflow in the last rows. Opens upwards when there is more room there.
 */
export default function StatusSelect({ value, onChange, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const containerRef = useRef(null);
  const menuRef = useRef(null);
  const style = STATUS_STYLES[value] ?? STATUS_STYLES['לא טופל'];

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    const button = containerRef.current.getBoundingClientRect();
    const menu = menuRef.current;
    const { clientWidth } = document.documentElement;
    const below = window.innerHeight - button.bottom - GAP - EDGE;
    const above = button.top - GAP - EDGE;
    const openUp = menu.scrollHeight > below && above > below;
    const maxRight = clientWidth - menu.offsetWidth - EDGE;
    setPosition({
      right: Math.max(EDGE, Math.min(clientWidth - button.right, maxRight)),
      maxHeight: openUp ? above : below,
      ...(openUp ? { bottom: window.innerHeight - button.top + GAP } : { top: button.bottom + GAP }),
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const isInside = (target) =>
      containerRef.current?.contains(target) || menuRef.current?.contains(target);
    const handler = (e) => {
      if (!isInside(e.target)) setOpen(false);
    };
    // The menu doesn't move with the page, so scrolling anything but the menu closes it
    const scrollHandler = (e) => {
      if (!menuRef.current?.contains(e.target)) setOpen(false);
    };
    const close = () => setOpen(false);
    const keyHandler = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('keydown', keyHandler);
    window.addEventListener('scroll', scrollHandler, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('keydown', keyHandler);
      window.removeEventListener('scroll', scrollHandler, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const handleSelect = (status) => {
    onChange(status);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((p) => !p)}
        className={`
          flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium
          transition-opacity select-none
          ${style.badge}
          ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:opacity-80'}
        `}
      >
        <span className={`h-1.5 w-1.5 rounded-full flex-shrink-0 ${style.dot}`} />
        <span className="whitespace-nowrap">{value}</span>
        <ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && createPortal(
        <div
          ref={menuRef}
          style={position ?? { top: 0, right: 0, visibility: 'hidden' }}
          className="fixed bg-white border border-gray-200 rounded-xl shadow-xl z-50 min-w-[160px] overflow-y-auto overscroll-contain animate-fade-in"
        >
          {RECRUITMENT_STATUSES.map((status) => {
            const s = STATUS_STYLES[status];
            return (
              <button
                key={status}
                type="button"
                onClick={() => handleSelect(status)}
                className={`
                  w-full flex items-center gap-2 px-3 py-2.5 text-sm text-right
                  transition-colors
                  ${status === value ? 'bg-gray-50 font-semibold' : 'hover:bg-gray-50'}
                `}
              >
                <span className={`h-2 w-2 rounded-full flex-shrink-0 ${s.dot}`} />
                <span className="text-gray-800">{status}</span>
                {status === value && (
                  <span className="mr-auto text-blue-500 text-xs">✓</span>
                )}
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
}
